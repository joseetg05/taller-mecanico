import { CompraDelCliente, FacturaDelCliente, ReparacionDelCliente, VehiculoDelCliente } from '@/types';

/**
 * Semilla del historial del cliente para el modo mock (#43).
 *
 * Va en su propio archivo y no en `data/clientes.ts` porque no son literales: son datos, y
 * el módulo de literales se lee para buscar un mensaje.
 *
 * Está armada con la **misma forma** que el fixture de verificación de la API
 * (`sql/pruebas/historial-cliente-43.sql`), a propósito, para que las dos versiones de la
 * pantalla se vean iguales y los casos raros se puedan ver sin base:
 *
 * - un vehículo **sin año** → la pantalla muestra un guion, no un año inventado;
 * - una orden **sin detalle** → `total: null`, que es un guion y no un `0`;
 * - una factura **sin pagos** → arreglo vacío, no `undefined`;
 * - y un cliente **sin nada** → cada pestaña con su mensaje propio, que es el caso normal.
 *
 * Sólo el cliente 1 tiene historial. Los otros lo tienen vacío, que es exactamente lo que
 * hay que poder ver: lo habitual va a ser un cliente sin historial, y una pantalla que
 * parece rota en el caso habitual es una pantalla rota.
 */

const VEHICULOS: Record<number, VehiculoDelCliente[]> = {
    1: [
        { id: 1, placa: 'BCD-123', marca: 'Toyota', modelo: 'Corolla', anio: 2019, activo: true },
        // Sin año y desactivado: los dos casos que la grilla tiene que saber mostrar.
        { id: 2, placa: 'EFG-456', marca: 'Nissan', modelo: 'Sentra', anio: null, activo: false }
    ]
};

const REPARACIONES: Record<number, ReparacionDelCliente[]> = {
    1: [
        {
            id: 2,
            codigo: 'OT-2026-002',
            fechaApertura: '2026-08-15T14:30:00.000Z',
            fechaEstimadaEntrega: null,
            prioridad: 'Media',
            vehiculoId: 2,
            placa: 'EFG-456',
            marca: 'Nissan',
            modelo: 'Sentra',
            estado: 'En proceso',
            // Sin detalle cargado: null, no 0.
            total: null
        },
        {
            id: 1,
            codigo: 'OT-2026-001',
            fechaApertura: '2026-07-21T09:00:00.000Z',
            fechaEstimadaEntrega: '2026-07-24T17:00:00.000Z',
            prioridad: 'Alta',
            vehiculoId: 1,
            placa: 'BCD-123',
            marca: 'Toyota',
            modelo: 'Corolla',
            estado: 'Cerrada',
            // 2 x 25000 de servicios + 3 x 15000 de repuestos.
            total: 95000
        }
    ]
};

const FACTURAS: Record<number, FacturaDelCliente[]> = {
    1: [
        {
            id: 2,
            codigo: 'FAC-2026-002',
            fecha: '2026-08-18T12:00:00.000Z',
            subtotal: 17699,
            impuestos: 2301,
            descuentos: 0,
            total: 20000,
            saldoPendiente: 20000,
            estado: 'Pendiente',
            pagos: []
        },
        {
            id: 1,
            codigo: 'FAC-2026-001',
            fecha: '2026-07-26T12:00:00.000Z',
            subtotal: 100000,
            impuestos: 13000,
            descuentos: 0,
            total: 113000,
            saldoPendiente: 33000,
            estado: 'Pendiente',
            pagos: [
                { id: 1, monto: 50000, fecha: '2026-07-27T10:15:00.000Z', numeroReferencia: 'REF-0001', formaPago: 'Efectivo' },
                { id: 2, monto: 30000, fecha: '2026-08-10T16:40:00.000Z', numeroReferencia: 'REF-0002', formaPago: 'Transferencia' }
            ]
        }
    ]
};

const COMPRAS: Record<number, CompraDelCliente[]> = {
    1: [
        {
            id: 1,
            codigo: 'VTA-2026-001',
            fecha: '2026-08-05T11:20:00.000Z',
            subtotal: 8850,
            impuestos: 1150,
            descuentos: 0,
            total: 10000,
            estado: 'Completada',
            formaPago: 'Efectivo'
        }
    ]
};

export const vehiculosDelCliente = (id: number): VehiculoDelCliente[] => VEHICULOS[id] ?? [];
export const reparacionesDelCliente = (id: number): ReparacionDelCliente[] => REPARACIONES[id] ?? [];
export const comprasDelCliente = (id: number): CompraDelCliente[] => COMPRAS[id] ?? [];
export const facturasDelCliente = (id: number): FacturaDelCliente[] => FACTURAS[id] ?? [];
