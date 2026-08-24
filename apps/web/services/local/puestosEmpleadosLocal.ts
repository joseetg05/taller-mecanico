import { CambiosDePuestoEmpleado, PuestoEmpleado, PuestoEmpleadoNuevo } from '@/types';
import { PuestosEmpleadosService, ErrorDeNegocio } from '../contratos';
import { demora } from './almacen';

let puestos: PuestoEmpleado[] = [
    { id: 1, codigo: 'GERENTE', nombre: 'Gerente general', activo: true },
    { id: 2, codigo: 'SUPERVISOR', nombre: 'Supervisor de taller', activo: true },
    { id: 3, codigo: 'RECEPCIONISTA', nombre: 'Recepcionista', activo: true },
    { id: 4, codigo: 'MECANICO_GENERAL', nombre: 'Mecánico general', activo: true },
    { id: 5, codigo: 'MECANICO_ESPECIALISTA', nombre: 'Mecánico especialista', activo: true },
    { id: 6, codigo: 'TECNICO_ELECTRICO', nombre: 'Técnico electricista', activo: true },
    { id: 7, codigo: 'ENCARGADO_INVENTARIO', nombre: 'Encargado de inventario', activo: true },
    { id: 8, codigo: 'VENDEDOR', nombre: 'Vendedor', activo: true },
    { id: 9, codigo: 'CAJERO', nombre: 'Cajero', activo: true },
    { id: 10, codigo: 'ASISTENTE_ADMIN', nombre: 'Asistente administrativo', activo: true }
];

const normalizar = (valor: string) => valor.trim().toLocaleLowerCase();

function validar(codigo: string, nombre: string, id?: number): void {
    if (!codigo.trim() || !nombre.trim()) {
        throw new ErrorDeNegocio('Debe completar los campos obligatorios.');
    }

    const repetido = puestos.some(
        (puesto) => puesto.id !== id && (normalizar(puesto.codigo) === normalizar(codigo) || normalizar(puesto.nombre) === normalizar(nombre))
    );

    if (repetido) {
        throw new ErrorDeNegocio('Ya existe un puesto con ese código o nombre.');
    }
}

export const puestosEmpleadosLocal: PuestosEmpleadosService = {
    async listar() {
        return demora([...puestos]);
    },

    async obtener(id) {
        return demora(puestos.find((puesto) => puesto.id === id) ?? null);
    },

    async crear(datos: PuestoEmpleadoNuevo) {
        validar(datos.codigo, datos.nombre);
        const nuevo: PuestoEmpleado = {
            id: Math.max(...puestos.map((puesto) => puesto.id), 0) + 1,
            codigo: datos.codigo.trim(),
            nombre: datos.nombre.trim(),
            activo: datos.activo ?? true
        };
        puestos = [...puestos, nuevo];
        return demora(nuevo);
    },

    async actualizar(id: number, cambios: CambiosDePuestoEmpleado) {
        const actual = puestos.find((puesto) => puesto.id === id);
        if (!actual) throw new ErrorDeNegocio('El puesto no existe.');
        validar(cambios.codigo, cambios.nombre, id);
        const actualizado = { ...actual, codigo: cambios.codigo.trim(), nombre: cambios.nombre.trim(), activo: cambios.activo };
        puestos = puestos.map((puesto) => puesto.id === id ? actualizado : puesto);
        return demora(actualizado);
    },

    async cambiarEstado(id: number, activo: boolean) {
        const actual = puestos.find((puesto) => puesto.id === id);
        if (!actual) throw new ErrorDeNegocio('El puesto no existe.');
        const actualizado = { ...actual, activo };
        puestos = puestos.map((puesto) => puesto.id === id ? actualizado : puesto);
        return demora(actualizado);
    },

    async eliminar(id: number) {
        const actual = puestos.find((puesto) => puesto.id === id);
        if (!actual) throw new ErrorDeNegocio('El puesto no existe.');
        if (id <= 10) throw new ErrorDeNegocio('No se puede eliminar: el puesto está asociado a empleados.');
        puestos = puestos.filter((puesto) => puesto.id !== id);
        return demora(undefined);
    }
};
