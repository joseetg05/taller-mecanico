import { DiagnosticoDelHistorial, KilometrajeRegistrado, OrdenDelHistorial } from '@/types';

/**
 * Semilla del historial del vehículo para el modo mock (#47).
 *
 * Armada con la **misma forma** que el fixture de la API (`sql/pruebas/historial-43-47.sql`)
 * para que las dos versiones de la pantalla se vean iguales y los casos raros se puedan ver
 * sin base:
 *
 * - una orden **con** detalle (total = servicios + repuestos) y otra **sin** (`total: null`,
 *   que es un guion y nunca un `0`);
 * - un repuesto cuyo **precio aplicado difiere del precio de hoy** — el criterio 4;
 * - dos puntos de kilometraje, de más reciente a más antiguo, y **una recepción sin
 *   kilometraje que no aparece** en la serie;
 * - y un vehículo **sin nada**, que es el caso normal (criterio 3).
 *
 * Sólo el vehículo 1 tiene historial. El 2 lo tiene vacío, a propósito.
 */

const ORDENES: Record<number, OrdenDelHistorial[]> = {
    1: [
        {
            id: 2,
            codigo: 'OT-2026-002',
            fechaApertura: '2026-08-15T14:30:00.000Z',
            fechaEstimadaEntrega: null,
            prioridad: 'Media',
            observaciones: null,
            estado: 'En proceso',
            // Sin detalle cargado: null, no 0.
            total: null,
            servicios: [],
            repuestos: [],
            estados: [{ id: 3, estado: 'En proceso', fecha: '2026-08-15T14:30:00.000Z', observaciones: 'Orden abierta' }]
        },
        {
            id: 1,
            codigo: 'OT-2026-001',
            fechaApertura: '2026-07-21T09:00:00.000Z',
            fechaEstimadaEntrega: '2026-07-24T17:00:00.000Z',
            prioridad: 'Alta',
            observaciones: 'Cambio de aceite y filtro.',
            estado: 'Cerrada',
            // 50000 de servicios + 45000 de repuestos.
            total: 95000,
            servicios: [{ id: 1, descripcion: 'Cambio de aceite', cantidad: 2, precioUnitario: 25000, subtotal: 50000 }],
            /*
             * `precioUnitario: 15000` es **el precio aplicado en julio**. Hoy ese filtro
             * cuesta otra cosa, y la pantalla tiene que seguir mostrando 15000: es el criterio
             * 4, y la trampa es "corregirlo" al precio vigente.
             */
            repuestos: [{ id: 1, descripcion: 'Filtro de aceite', codigoInterno: 'PRD-0001', cantidad: 3, precioUnitario: 15000, subtotal: 45000 }],
            estados: [
                { id: 2, estado: 'Cerrada', fecha: '2026-07-24T16:10:00.000Z', observaciones: 'Trabajo entregado' },
                { id: 1, estado: 'En proceso', fecha: '2026-07-21T09:05:00.000Z', observaciones: 'Orden abierta' }
            ]
        }
    ]
};

const DIAGNOSTICOS: Record<number, DiagnosticoDelHistorial[]> = {
    1: [
        {
            id: 1,
            fecha: '2026-07-17T10:20:00.000Z',
            problemasEncontrados: 'Filtro de aceite saturado.',
            pruebasRealizadas: 'Inspección visual y prueba de ruta.',
            posiblesCausas: null,
            recomendaciones: 'Cambio de aceite y filtro.',
            manoObraEstimadaHoras: 2,
            tiempoEstimadoReparacion: '1 día',
            costoEstimado: 100000,
            estado: 'Aprobado',
            responsable: 'Mecánico de prueba',
            codigoRecepcion: 'REC-2026-001'
        }
    ]
};

/**
 * Dos puntos, de más reciente a más antiguo. La tercera recepción de la semilla de la API no
 * tiene kilometraje y **no está acá**, que es el comportamiento correcto.
 */
const KILOMETRAJES: Record<number, KilometrajeRegistrado[]> = {
    1: [
        { recepcionId: 2, codigoRecepcion: 'REC-2026-002', fecha: '2026-08-14T08:00:00.000Z', kilometraje: 84500 },
        { recepcionId: 1, codigoRecepcion: 'REC-2026-001', fecha: '2026-07-16T08:30:00.000Z', kilometraje: 78000 }
    ]
};

export const ordenesDelVehiculo = (id: number): OrdenDelHistorial[] => ORDENES[id] ?? [];
export const diagnosticosDelVehiculo = (id: number): DiagnosticoDelHistorial[] => DIAGNOSTICOS[id] ?? [];
export const kilometrajesDelVehiculo = (id: number): KilometrajeRegistrado[] => KILOMETRAJES[id] ?? [];
