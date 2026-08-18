import { EmpleadosService } from '../contratos';
import { demora, leerEmpleados } from './almacen';

/** Sólo consulta: el alta de empleados es de la fase de personal, no de #147. */
export const empleadosLocal: EmpleadosService = {
    async listar() {
        return demora(leerEmpleados());
    },

    async obtener(id) {
        return demora(leerEmpleados().find((empleado) => empleado.id === id) ?? null);
    }
};
