import { CatalogosDeCitas, Cita } from '@/types';

/**
 * Semilla del módulo de citas para el modo mock (#49).
 *
 * Los catálogos replican **los mismos nombres** que siembran `sp_Citas_SembrarEstados` y
 * `sp_Citas_SembrarServiciosYMecanicos`, así que las dos versiones de la pantalla se ven
 * iguales. Los ids son estables para que la semilla de citas pueda referenciarlos.
 *
 * Los seis estados son los del #50: sembrar sólo `'Programada'` —el único que el #49 necesita—
 * habría obligado a sembrar cinco más después.
 */

const SERVICIOS = [
    { id: 1, nombre: 'Cambio de aceite y filtro', precioBase: 25000 },
    { id: 2, nombre: 'Alineado y balanceo', precioBase: 30000 },
    { id: 3, nombre: 'Revisión de frenos', precioBase: 45000 },
    { id: 4, nombre: 'Diagnóstico por escáner', precioBase: 20000 },
    { id: 5, nombre: 'Cambio de batería', precioBase: 15000 },
    { id: 6, nombre: 'Mantenimiento preventivo', precioBase: 55000 }
];

/*
 * `puesto`, no `especialidad` (columna eliminada, fase 2 de la alineación con el esquema oficial):
 * mismos nombres que siembra `PuestosEmpleados` en el hosting.
 */
const MECANICOS = [
    { id: 1, nombre: 'Luis Mora', puesto: 'Mecánico general' },
    { id: 2, nombre: 'Ana Solís', puesto: 'Mecánico general' },
    { id: 3, nombre: 'Carlos Jiménez', puesto: 'Técnico electricista' }
];

/** Los seis del #50, en el orden en que los siembra el procedimiento. */
const ESTADOS = ['Programada', 'Confirmada', 'Atendida', 'Cancelada', 'Reprogramada', 'Cliente ausente'];

export const CATALOGOS_DE_CITAS: CatalogosDeCitas = {
    servicios: SERVICIOS.map((servicio) => ({ ...servicio, activo: true })),
    mecanicos: MECANICOS.map((mecanico) => ({ ...mecanico, activo: true })),
    estados: ESTADOS.map((nombre, indice) => ({ id: indice + 1, nombre, activo: true }))
};

/**
 * Dos citas sembradas, sobre los vehículos de la semilla de `almacen.ts`.
 *
 * Están **el mismo día y con el mismo mecánico a horas que no se solapan**, a propósito: el #51
 * necesita ese escenario para poder ver que una tercera cita en el medio sí se rechaza.
 */
export const CITAS_SEMILLA: Cita[] = [
    {
        id: 1,
        codigo: 'CIT-2026-0001',
        clienteId: 1,
        clienteNombre: 'José Pérez',
        vehiculoId: 1,
        placa: 'BCD-123',
        marca: 'Toyota',
        modelo: 'Corolla',
        servicioId: 1,
        servicio: 'Cambio de aceite y filtro',
        empleadoAsignadoId: 1,
        empleadoNombre: 'Luis Mora',
        puesto: 'Mecánico general',
        fechaHora: '2026-09-01T14:00:00.000Z',
        duracionEstimadaMin: 60,
        estadoCitaId: 1,
        estado: 'Programada',
        observaciones: null
    },
    {
        id: 2,
        codigo: 'CIT-2026-0002',
        clienteId: 2,
        clienteNombre: 'Taller Hermanos S.A.',
        vehiculoId: 2,
        placa: 'CL-987654',
        marca: 'Mitsubishi',
        modelo: 'L200',
        servicioId: 3,
        servicio: 'Revisión de frenos',
        empleadoAsignadoId: 1,
        empleadoNombre: 'Luis Mora',
        puesto: 'Mecánico general',
        // Dos horas después de la primera: el mismo mecánico, sin solaparse.
        fechaHora: '2026-09-01T16:00:00.000Z',
        duracionEstimadaMin: 90,
        estadoCitaId: 2,
        estado: 'Confirmada',
        observaciones: 'Cliente confirmó por teléfono.'
    }
];
