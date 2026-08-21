import { CatalogosDeVehiculos, HistorialDelVehiculo, Vehiculo } from '@/types';
import { VehiculosService } from '../contratos';
import { pedir } from './cliente';

export const vehiculosApi: VehiculosService = {
    listar: (clienteId) => pedir<Vehiculo[]>(`/vehiculos${clienteId ? `?clienteId=${clienteId}` : ''}`),
    obtener: (id) => pedir<Vehiculo | null>(`/vehiculos/${id}`),
    crear: (datos) => pedir<Vehiculo>('/vehiculos', { method: 'POST', body: JSON.stringify(datos) }),
    // `?vehiculoId=` sólo al editar: es lo que devuelve también el catálogo ya asignado.
    listarCatalogos: (vehiculoId) => pedir<CatalogosDeVehiculos>(`/vehiculos/catalogos${vehiculoId ? `?vehiculoId=${vehiculoId}` : ''}`),

    /*
     * #45. El estado va por su propio endpoint y no por el PATCH general: la API los separó
     * —`sp_Vehiculos_CambiarEstado` sólo puede tocar `Estado`— y el PATCH general responde
     * 400 si le llega `activo`.
     *
     * `JSON.stringify` conserva el `null` explícito de `anio` y `kilometrajeActual`, que es lo
     * que el procedimiento traduce a «bórralo»; un `undefined` desaparece del JSON, que es lo
     * que significa «no lo toques». Los dos casos viajan bien sin hacer nada.
     */
    actualizar: (id, cambios) => pedir<Vehiculo>(`/vehiculos/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, activo) => pedir<Vehiculo>(`/vehiculos/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }),
    // 204 sin cuerpo: `pedir` ya devuelve undefined en ese caso.
    eliminar: (id) => pedir<void>(`/vehiculos/${id}`, { method: 'DELETE' }),

    // #47. Un 403 acá es «falta `ordenes/consultar`», no un fallo: la pantalla lo distingue.
    listarHistorial: (id) => pedir<HistorialDelVehiculo>(`/vehiculos/${id}/historial`)
};
