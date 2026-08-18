import { Empleado } from '@/types';
import { EmpleadosService } from '../contratos';
import { pedir } from './cliente';

export const empleadosApi: EmpleadosService = {
    listar: () => pedir<Empleado[]>('/empleados'),
    obtener: (id) => pedir<Empleado | null>(`/empleados/${id}`)
};
