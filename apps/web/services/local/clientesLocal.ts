import { Cliente, ClienteNuevo } from '@/types';
import { ClientesService, ErrorDeNegocio } from '../contratos';
import { demora, escribirClientes, leerClientes, siguienteId } from './almacen';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CLIENTE_INEXISTENTE, MENSAJE_IDENTIFICACION_REPETIDA, TIPOS_DE_CLIENTE } from '../../data/clientes';

const normalizar = (texto: string) => texto.trim().toLowerCase();

/** Una cadena vacía es un campo sin llenar: se guarda como `null`, igual que el `NULLIF` del SP. */
const opcional = (valor: string | null | undefined): string | null => {
    const limpio = (valor ?? '').trim();

    return limpio === '' ? null : limpio;
};

/**
 * Las mismas reglas que `sp_Clientes_Insertar`. El mock replica la validación completa a
 * propósito: si fuera más permisivo, un flujo que anda contra `localStorage` fallaría
 * contra HTTP (trampa 4 del contexto) y los criterios 2 y 3 no se podrían ver sin base.
 */
export function validarObligatorios(datos: Pick<ClienteNuevo, 'tipoCliente' | 'identificacion' | 'nombre'>): void {
    if (!datos.tipoCliente || !datos.identificacion?.trim() || !datos.nombre?.trim()) {
        throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
    }

    if (!TIPOS_DE_CLIENTE.some((tipo) => tipo.valor === datos.tipoCliente)) {
        throw new ErrorDeNegocio('El tipo de cliente debe ser Físico o Jurídico.');
    }
}

/**
 * Criterio 3 de la #40, sin distinguir mayúsculas. `idAExcluir` es para la edición
 * (#41): la unicidad se impone en las dos operaciones, o el agujero queda abierto por el
 * otro lado — que es exactamente lo que le pasó al correo de usuarios en la #32.
 */
export function validarIdentificacionLibre(clientes: Cliente[], identificacion: string, idAExcluir?: number): void {
    const repetida = clientes.some((cliente) => normalizar(cliente.identificacion) === normalizar(identificacion) && cliente.id !== idAExcluir);

    if (repetida) {
        throw new ErrorDeNegocio(MENSAJE_IDENTIFICACION_REPETIDA);
    }
}

export const clientesLocal: ClientesService = {
    async listar() {
        // Sin filtrar por estado: los inactivos siguen visibles con su tag (#41).
        return demora(leerClientes());
    },

    async obtener(id) {
        return demora(leerClientes().find((cliente) => cliente.id === id) ?? null);
    },

    async crear(datos: ClienteNuevo) {
        const clientes = leerClientes();

        validarObligatorios(datos);
        validarIdentificacionLibre(clientes, datos.identificacion);

        const nuevo: Cliente = {
            id: siguienteId(clientes),
            tipoCliente: datos.tipoCliente,
            identificacion: datos.identificacion.trim(),
            nombre: datos.nombre.trim(),
            telefono: opcional(datos.telefono),
            correo: opcional(datos.correo),
            direccion: opcional(datos.direccion),
            activo: datos.activo ?? true,
            // La pone la base contra la API; acá se sella al guardar, que es el equivalente.
            fechaRegistro: new Date().toISOString()
        };

        escribirClientes([...clientes, nuevo]);

        return demora(nuevo);
    }
};

/** El 50303 del procedimiento, para que la edición y el estado (#41) lo compartan. */
export const clienteInexistente = () => new ErrorDeNegocio(MENSAJE_CLIENTE_INEXISTENTE);
