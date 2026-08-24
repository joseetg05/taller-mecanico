import { Cliente, ClienteNuevo } from '@/types';
import { comprasDelCliente, facturasDelCliente, reparacionesDelCliente, vehiculosDelCliente } from '../../data/historial-cliente';
import { ClientesService, ErrorDeNegocio } from '../contratos';
import { demora, escribirClientes, leerClientes, leerTiposIdentificaciones, siguienteId } from './almacen';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CLIENTE_CON_INFORMACION, MENSAJE_CLIENTE_INEXISTENTE, MENSAJE_IDENTIFICACION_REPETIDA } from '../../data/clientes';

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
export function validarObligatorios(datos: Pick<ClienteNuevo, 'tipoIdentificacionId' | 'identificacion' | 'nombre'>, permitirInactivo = false): void {
    if (!datos.tipoIdentificacionId || !datos.identificacion?.trim() || !datos.nombre?.trim()) {
        throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
    }

    const tipo = leerTiposIdentificaciones().find((item) => item.id === datos.tipoIdentificacionId);
    if (!tipo || (!tipo.activo && !permitirInactivo)) {
        throw new ErrorDeNegocio('El tipo de identificación no existe o está inactivo.');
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
            tipoIdentificacionId: datos.tipoIdentificacionId,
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
    },

    /**
     * Criterio 1 de la #41, con las mismas reglas que `sp_Clientes_Actualizar`: lo que no
     * viaja no se toca (`undefined` conserva la columna) y una cadena vacía **borra** el
     * dato opcional, que es la única forma de quitarle el teléfono a un cliente que ya lo
     * tenía.
     *
     * La identificación repetida se valida también acá —excluyendo al propio cliente—, o
     * el mock queda más permisivo que la API y el agujero que la #40 cerró en el alta
     * sigue abierto por la edición.
     *
     * `activo` no es parte de `cambios`: el estado va por `cambiarEstado`.
     */
    async actualizar(id, cambios) {
        const clientes = leerClientes();
        const actual = clientes.find((cliente) => cliente.id === id);

        if (!actual) {
            throw clienteInexistente();
        }

        const fusionado: Cliente = {
            ...actual,
            tipoIdentificacionId: cambios.tipoIdentificacionId ?? actual.tipoIdentificacionId,
            identificacion: cambios.identificacion?.trim() ?? actual.identificacion,
            nombre: cambios.nombre?.trim() ?? actual.nombre,
            telefono: cambios.telefono === undefined ? actual.telefono : opcional(cambios.telefono),
            correo: cambios.correo === undefined ? actual.correo : opcional(cambios.correo),
            direccion: cambios.direccion === undefined ? actual.direccion : opcional(cambios.direccion)
        };

        validarObligatorios(fusionado, true);
        validarIdentificacionLibre(clientes, fusionado.identificacion, id);

        escribirClientes(clientes.map((cliente) => (cliente.id === id ? fusionado : cliente)));

        return demora(fusionado);
    },

    /**
     * Criterio 2 de la #41. Sólo el estado, igual que `sp_Clientes_CambiarEstado`: acá no
     * hay regla de «no sobre uno mismo» —un cliente no tiene sesión—, así que el único
     * rechazo posible es que no exista.
     */
    async cambiarEstado(id, activo) {
        const clientes = leerClientes();
        const actual = clientes.find((cliente) => cliente.id === id);

        if (!actual) {
            throw clienteInexistente();
        }

        const cambiado: Cliente = { ...actual, activo };

        escribirClientes(clientes.map((cliente) => (cliente.id === id ? cambiado : cliente)));

        return demora(cambiado);
    },

    /**
     * Criterio 4 de la #41: el borrado se rechaza cuando el cliente tiene información
     * asociada. Contra la API eso lo cuenta `sp_Clientes_Eliminar` sobre las siete tablas
     * que referencian a `Clientes`; en `localStorage` esas siete tablas no existen todavía
     * —vehículos es la #44—, así que la regla se simula con la semilla (§4.c del
     * documento) y **el mock no es más permisivo**: los clientes sembrados se comportan
     * como los que tienen historial, y los que se crean desde la pantalla se pueden
     * borrar.
     *
     * Cuando exista el módulo de vehículos, esta función pasa a contar sobre su almacén.
     */
    async eliminar(id) {
        const clientes = leerClientes();
        const actual = clientes.find((cliente) => cliente.id === id);

        if (!actual) {
            throw clienteInexistente();
        }

        if (tieneInformacionAsociada(id)) {
            throw new ErrorDeNegocio(MENSAJE_CLIENTE_CON_INFORMACION);
        }

        escribirClientes(clientes.filter((cliente) => cliente.id !== id));

        await demora(undefined);
    },

    /*
     * Historial (#43). Las cuatro salen de `data/historial-cliente.ts`, con la misma forma
     * que el fixture de la API, y **todas verifican que el cliente exista primero**: contra
     * la API el 404 lo lanza el `THROW 50303` de cada procedimiento, y si el mock devolviera
     * un arreglo vacío en vez de fallar sería más permisivo que la API.
     *
     * Lo que el mock **no** puede replicar es el 403 por pestaña: los permisos los resuelve
     * el guard de la API, y en modo mock `usePermisos` decide sólo qué se muestra.
     */
    async listarVehiculos(id) {
        exigirCliente(id);

        return demora(vehiculosDelCliente(id));
    },

    async listarReparaciones(id) {
        exigirCliente(id);

        return demora(reparacionesDelCliente(id));
    },

    async listarCompras(id) {
        exigirCliente(id);

        return demora(comprasDelCliente(id));
    },

    async listarFacturacion(id) {
        exigirCliente(id);

        const facturas = facturasDelCliente(id);

        // El mismo cálculo que hace la API: un solo total, no uno por fila.
        return demora({
            facturas,
            totalAdeudado: facturas.reduce((suma, factura) => suma + factura.saldoPendiente, 0)
        });
    }
};

/** El 404 de los cuatro procedimientos del historial, antes de devolver nada. */
const exigirCliente = (id: number): void => {
    if (!leerClientes().some((cliente) => cliente.id === id)) {
        throw clienteInexistente();
    }
};

/**
 * Los clientes de la semilla, que son los que en la base tendrían vehículos, órdenes o
 * facturas. Es la sustitución honesta de las siete consultas del procedimiento mientras
 * los módulos que las llenan no existen: lo importante del criterio 4 es que el rechazo se
 * vea y que la pantalla ofrezca desactivar, y con esto se ve.
 */
const IDS_CON_HISTORIAL_SEMBRADO = [1, 2, 3];

const tieneInformacionAsociada = (id: number): boolean => IDS_CON_HISTORIAL_SEMBRADO.includes(id);

/** El 50303 del procedimiento, para que la edición y el estado (#41) lo compartan. */
export const clienteInexistente = () => new ErrorDeNegocio(MENSAJE_CLIENTE_INEXISTENTE);
