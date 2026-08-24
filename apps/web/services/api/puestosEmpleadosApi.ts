import { CambiosDePuestoEmpleado, PuestoEmpleado, PuestoEmpleadoNuevo } from '@/types';
import { PuestosEmpleadosService } from '../contratos';
import { pedir } from './cliente';

const RAIZ = '/puestos-empleados';

export const puestosEmpleadosApi: PuestosEmpleadosService = {
    listar: () => pedir<PuestoEmpleado[]>(RAIZ),
    obtener: (id) => pedir<PuestoEmpleado>(`${RAIZ}/${id}`),
    crear: (datos: PuestoEmpleadoNuevo) => pedir<PuestoEmpleado>(RAIZ, { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios: CambiosDePuestoEmpleado) => pedir<PuestoEmpleado>(`${RAIZ}/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, activo) => pedir<PuestoEmpleado>(`${RAIZ}/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ estado: activo }) }),
    eliminar: (id) => pedir<void>(`${RAIZ}/${id}`, { method: 'DELETE' })
};
