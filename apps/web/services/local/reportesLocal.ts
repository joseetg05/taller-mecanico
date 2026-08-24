import { CategoriaDeOrdenes, ClienteConVisitas, VehiculoPorMarcaYModelo } from '@/types';
import { ReportesService } from '../contratos';
import { demora } from './almacen';

/**
 * Mock de los tres reportes con gráfico del #126, con datos fijos de ejemplo — el mock no tiene
 * órdenes, clientes ni vehículos con historial suficiente para agregarlos de verdad, así que no
 * intenta derivar estos números de otro `xxxLocal.ts` (sería un cálculo que nadie pide verificar
 * en el mock y que se desincroniza fácil).
 */
const ESTADO_DE_ORDENES: CategoriaDeOrdenes[] = [
    { categoria: 'Pendiente', cantidad: 3 },
    { categoria: 'Atrasada', cantidad: 1 },
    { categoria: 'Finalizada', cantidad: 5 }
];

const CLIENTES_CON_MAS_VISITAS: ClienteConVisitas[] = [
    { clienteId: 1, cliente: 'Taller Hermanos S.A.', visitas: 8 },
    { clienteId: 2, cliente: 'María Fernández', visitas: 3 }
];

const VEHICULOS_POR_MARCA_Y_MODELO: VehiculoPorMarcaYModelo[] = [
    { marcaId: 1, marca: 'Toyota', modeloId: 1, modelo: 'Corolla', cantidadVehiculos: 2 },
    { marcaId: 2, marca: 'Hyundai', modeloId: 2, modelo: 'Tucson', cantidadVehiculos: 1 }
];

export const reportesLocal: ReportesService = {
    estadoDeOrdenes: () => demora(ESTADO_DE_ORDENES),
    clientesConMasVisitas: () => demora(CLIENTES_CON_MAS_VISITAS),
    vehiculosPorMarcaYModelo: () => demora(VEHICULOS_POR_MARCA_Y_MODELO)
};
