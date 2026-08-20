import { Cliente, CompraDelCliente, FacturacionDelCliente, ReparacionDelCliente, VehiculoDelCliente } from '@/types';
import { ClientesService } from '../contratos';
import { pedir } from './cliente';

/**
 * El estado va por su propio endpoint y no por el PATCH general: la API los separó en la
 * #41 —`sp_Clientes_CambiarEstado` sólo puede tocar `Estado`— y el PATCH general responde
 * 400 si le llega `activo`. Un solo camino para cada cosa.
 */
export const clientesApi: ClientesService = {
    listar: () => pedir<Cliente[]>('/clientes'),
    obtener: (id) => pedir<Cliente | null>(`/clientes/${id}`),
    crear: (datos) => pedir<Cliente>('/clientes', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios) => pedir<Cliente>(`/clientes/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, activo) => pedir<Cliente>(`/clientes/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }),
    // 204 sin cuerpo: `pedir` ya devuelve undefined en ese caso.
    eliminar: (id) => pedir<void>(`/clientes/${id}`, { method: 'DELETE' }),

    /*
     * Historial (#43). Cuatro endpoints, cuatro permisos: el guard responde 403 en el que
     * el usuario no pueda ver, y la pantalla trata ese 403 como «esta pestaña no está
     * disponible» en vez de dejarlas todas vacías.
     */
    listarVehiculos: (id) => pedir<VehiculoDelCliente[]>(`/clientes/${id}/vehiculos`),
    listarReparaciones: (id) => pedir<ReparacionDelCliente[]>(`/clientes/${id}/reparaciones`),
    listarCompras: (id) => pedir<CompraDelCliente[]>(`/clientes/${id}/compras`),
    listarFacturacion: (id) => pedir<FacturacionDelCliente>(`/clientes/${id}/facturas`)
};
