import { Empleado, EmpleadoNuevo } from '@/types';
import { EmpleadosService, ErrorDeNegocio } from '../contratos';
import { demora, leerEmpleados } from './almacen';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_IDENTIFICACION_REPETIDA } from '../../data/empleados';

/**
 * Empleados en memoria (#73).
 *
 * Arranca con la semilla del almacén —el administrador y un mecánico— y el alta se guarda en la misma
 * lista, así que un empleado creado acá aparece en los desplegables del mock.
 *
 * **Más pobre que la API en dos cosas, y anotado**: no hay bitácora, y **no puede vincular un usuario**
 * —el vínculo vive en `Usuarios.EmpleadoID`, que el mock de usuarios administra por su cuenta—. No es
 * más permisivo: `usuarioId` se ignora y el empleado queda sin usuario, que es lo que la API hace hoy
 * de todos modos porque la columna no admite nulos.
 */
let empleados: Empleado[] | null = null;

const lista = (): Empleado[] => {
    if (empleados === null) {
        empleados = [...leerEmpleados()];
    }

    return empleados;
};

export const empleadosLocal: EmpleadosService = {
    async listar() {
        return demora([...lista()].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    },

    async obtener(id) {
        return demora(lista().find((empleado) => empleado.id === id) ?? null);
    },

    /**
     * Criterios 1 a 5 del #73. **Las mismas reglas que `sp_Empleados_Insertar`**:
     *
     *   - identificación, nombre y **puesto** obligatorios, con el literal del criterio 2;
     *   - identificación única **sin distinguir mayúsculas ni espacios**, con el literal del criterio 3.
     */
    async crear(datos: EmpleadoNuevo) {
        const identificacion = datos.identificacion?.trim() ?? '';
        const nombre = datos.nombre?.trim() ?? '';
        const puesto = datos.puesto?.trim() ?? '';

        if (!identificacion || !nombre || !puesto) {
            throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        /* `toLowerCase` **y** `trim`, como el `LOWER(LTRIM(RTRIM(...)))` del procedimiento. */
        if (lista().some((empleado) => empleado.identificacion.trim().toLowerCase() === identificacion.toLowerCase())) {
            throw new ErrorDeNegocio(MENSAJE_IDENTIFICACION_REPETIDA);
        }

        const nuevo: Empleado = {
            id: lista().reduce((maximo, empleado) => Math.max(maximo, empleado.id), 0) + 1,
            identificacion,
            nombre,
            puesto,
            telefono: datos.telefono?.trim() || null,
            correo: datos.correo?.trim() || null,
            direccion: datos.direccion?.trim() || null,
            fechaContratacion: datos.fechaContratacion ?? null,
            especialidad: datos.especialidad?.trim() || null,
            activo: datos.activo ?? true,
            /* El vínculo con el usuario no se puede reproducir acá: ver el comentario del módulo. */
            usuarioId: null,
            nombreUsuario: null
        };

        empleados = [...lista(), nuevo];

        return demora(nuevo);
    },

    /** Las sugerencias salen de lo que ya hay, igual que `sp_Empleados_ListarPuestos`. */
    async listarSugerencias() {
        const unicos = (valores: (string | null | undefined)[]): string[] =>
            Array.from(new Set(valores.filter((valor): valor is string => Boolean(valor && valor.trim())))).sort((a, b) => a.localeCompare(b));

        return demora({
            puestos: unicos(lista().map((empleado) => empleado.puesto)),
            especialidades: unicos(lista().map((empleado) => empleado.especialidad))
        });
    }
};
