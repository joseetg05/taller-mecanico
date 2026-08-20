import { CatalogosDeVehiculos, Vehiculo } from '@/types';
import { VehiculosService } from '../contratos';
import { pedir } from './cliente';

export const vehiculosApi: VehiculosService = {
    listar: (clienteId) => pedir<Vehiculo[]>(`/vehiculos${clienteId ? `?clienteId=${clienteId}` : ''}`),
    obtener: (id) => pedir<Vehiculo | null>(`/vehiculos/${id}`),
    crear: (datos) => pedir<Vehiculo>('/vehiculos', { method: 'POST', body: JSON.stringify(datos) }),
    // `?vehiculoId=` sólo al editar: es lo que devuelve también el catálogo ya asignado.
    listarCatalogos: (vehiculoId) => pedir<CatalogosDeVehiculos>(`/vehiculos/catalogos${vehiculoId ? `?vehiculoId=${vehiculoId}` : ''}`)
};
