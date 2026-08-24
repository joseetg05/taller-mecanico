import { CambiosDeEmpleado, Empleado, EmpleadoNuevo, PuestoDeEmpleado } from '@/types';
import { EmpleadosService, ErrorDeNegocio } from '../contratos';
import { demora, leerEmpleados } from './almacen';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_EMPLEADO_INEXISTENTE, MENSAJE_IDENTIFICACION_REPETIDA, MENSAJE_MOTIVO_REQUERIDO } from '../../data/empleados';

/**
 * El mismo catálogo de puestos que siembra `sql/procedimientos/empleados.sql` (`PuestosEmpleados`),
 * alineado con el esquema oficial del hosting. El mock no tiene tabla propia: es una constante.
 */
const PUESTOS_MOCK: PuestoDeEmpleado[] = [
    { id: 1, nombre: 'Gerente general' },
    { id: 2, nombre: 'Supervisor de taller' },
    { id: 3, nombre: 'Recepcionista' },
    { id: 4, nombre: 'Mecánico general' },
    { id: 5, nombre: 'Mecánico especialista' },
    { id: 6, nombre: 'Técnico electricista' },
    { id: 7, nombre: 'Encargado de inventario' },
    { id: 8, nombre: 'Vendedor' },
    { id: 9, nombre: 'Cajero' },
    { id: 10, nombre: 'Asistente administrativo' }
];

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
        const puestoElegido = PUESTOS_MOCK.find((puesto) => puesto.id === datos.puestoEmpleadoId);

        if (!identificacion || !nombre || !puestoElegido || !datos.fechaContratacion) {
            throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        /* `toLowerCase` **y** `trim`, como el `LOWER(LTRIM(RTRIM(...)))` del procedimiento. */
        if (lista().some((empleado) => empleado.identificacion.trim().toLowerCase() === identificacion.toLowerCase())) {
            throw new ErrorDeNegocio(MENSAJE_IDENTIFICACION_REPETIDA);
        }

        const nuevo: Empleado = {
            id: lista().reduce((maximo, empleado) => Math.max(maximo, empleado.id), 0) + 1,
            identificacion,
            tipoIdentificacionId: datos.tipoIdentificacionId,
            nombre,
            puesto: puestoElegido.nombre,
            puestoEmpleadoId: puestoElegido.id,
            telefono: datos.telefono?.trim() || null,
            correo: datos.correo?.trim() || null,
            direccion: datos.direccion?.trim() || null,
            fechaContratacion: datos.fechaContratacion,
            activo: datos.activo ?? true,
            /* El vínculo con el usuario no se puede reproducir acá: ver el comentario del módulo. */
            usuarioId: null,
            nombreUsuario: null
        };

        empleados = [...lista(), nuevo];

        return demora(nuevo);
    },

    /**
     * Edición (#74, criterios 1 y 5). **Parcial**, con las mismas reglas del procedimiento:
     *
     *   - lo que no viaja no se toca;
     *   - `null` o cadena vacía en un opcional **lo borran**;
     *   - los obligatorios no se pueden vaciar;
     *   - la identificación repetida se rechaza **excluyendo al propio empleado**.
     */
    async actualizar(id: number, cambios: CambiosDeEmpleado) {
        const actual = lista().find((empleado) => empleado.id === id);

        if (!actual) {
            throw new ErrorDeNegocio(MENSAJE_EMPLEADO_INEXISTENTE);
        }

        const obligatorio = (nuevo: string | undefined, previo: string): string => {
            if (nuevo === undefined) {
                return previo;
            }

            if (!nuevo.trim()) {
                throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            return nuevo.trim();
        };

        /** `undefined` conserva; `null` o `''` borran. Es lo que hacen los interruptores del SP. */
        const opcional = (nuevo: string | null | undefined, previo: string | null | undefined): string | null => {
            if (nuevo === undefined) {
                return previo ?? null;
            }

            return nuevo === null || nuevo.trim() === '' ? null : nuevo.trim();
        };

        const identificacion = obligatorio(cambios.identificacion, actual.identificacion);

        /* §2.d: **excluyendo al propio empleado**, o guardar sin cambiarla fallaría. */
        if (lista().some((empleado) => empleado.id !== id && empleado.identificacion.trim().toLowerCase() === identificacion.toLowerCase())) {
            throw new ErrorDeNegocio(MENSAJE_IDENTIFICACION_REPETIDA);
        }

        const puestoElegido = cambios.puestoEmpleadoId === undefined ? null : PUESTOS_MOCK.find((puesto) => puesto.id === cambios.puestoEmpleadoId);

        if (cambios.puestoEmpleadoId !== undefined && !puestoElegido) {
            throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        const actualizado: Empleado = {
            ...actual,
            identificacion,
            nombre: obligatorio(cambios.nombre, actual.nombre),
            puesto: puestoElegido ? puestoElegido.nombre : actual.puesto,
            puestoEmpleadoId: puestoElegido ? puestoElegido.id : actual.puestoEmpleadoId,
            telefono: opcional(cambios.telefono, actual.telefono),
            correo: opcional(cambios.correo, actual.correo),
            direccion: opcional(cambios.direccion, actual.direccion),
            /* NOT NULL en el esquema oficial: no admite el patrón `opcional()` de borrar con `null`. */
            fechaContratacion: cambios.fechaContratacion ?? actual.fechaContratacion
        };

        empleados = lista().map((empleado) => (empleado.id === id ? actualizado : empleado));

        return demora(actualizado);
    },

    /**
     * Estado laboral (#74, criterios 2 y 4).
     *
     * **Más pobre que la API y anotado**: el mock de empleados no ve los usuarios del mock de usuarios
     * —son dos almacenes—, así que **`tieneUsuarioActivo` siempre es `false`** y el aviso del criterio 4
     * no aparece sin API. No es más permisivo: la señal sólo abre una pregunta.
     */
    async cambiarEstadoLaboral(id: number, activo: boolean, situacion?: string, motivo?: string) {
        /* La misma regla que la API: sin motivo no se desactiva. El mock no tiene bitácora, y lo dice. */
        if (!activo && !motivo?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_MOTIVO_REQUERIDO);
        }

        const actual = lista().find((empleado) => empleado.id === id);

        if (!actual) {
            throw new ErrorDeNegocio(MENSAJE_EMPLEADO_INEXISTENTE);
        }

        const actualizado: Empleado = { ...actual, activo };
        empleados = lista().map((empleado) => (empleado.id === id ? actualizado : empleado));

        return demora({ empleado: actualizado, tieneUsuarioActivo: false, usuarioId: null, nombreUsuario: null });
    },

    /** El catálogo de puestos, igual que `sp_Empleados_ListarPuestos` contra `PuestosEmpleados`. */
    async listarPuestos() {
        return demora([...PUESTOS_MOCK].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    }
};
