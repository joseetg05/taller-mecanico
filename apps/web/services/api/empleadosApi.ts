import { CambioDeEstadoLaboral, Empleado, SugerenciasDeEmpleado } from '@/types';
import { EmpleadosService } from '../contratos';
import { pedir } from './cliente';

export const empleadosApi: EmpleadosService = {
    listar: () => pedir<Empleado[]>('/empleados'),
    obtener: (id) => pedir<Empleado | null>(`/empleados/${id}`),

    /* #73. El vínculo con el usuario lo escribe la API en `Usuarios`, en la misma transacción. */
    crear: (datos) => pedir<Empleado>('/empleados', { method: 'POST', body: JSON.stringify(datos) }),

    /* `catalogos/sugerencias` y no `sugerencias`: una ruta de un segmento competiría con `/empleados/:id`. */
    listarSugerencias: () => pedir<SugerenciasDeEmpleado>('/empleados/catalogos/sugerencias'),

    actualizar: (id, cambios) => pedir<Empleado>(`/empleados/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),

    /* #74. La respuesta trae la señal del criterio 4; desactivar el acceso lo hace la pantalla aparte. */
    cambiarEstadoLaboral: (id, activo, situacion, motivo) =>
        pedir<CambioDeEstadoLaboral>(`/empleados/${id}/estado-laboral`, {
            method: 'PATCH',
            body: JSON.stringify(activo ? { activo } : { activo, situacion, motivo })
        })
};
