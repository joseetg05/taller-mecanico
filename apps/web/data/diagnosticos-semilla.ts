/**
 * Catálogos del módulo de diagnósticos para el modo mock (#55).
 *
 * Replican **los mismos nombres y precios** que siembran
 * `sp_Citas_SembrarServiciosYMecanicos` (#49) y `sp_Diagnosticos_SembrarProductos` (#55), así que
 * las dos versiones de la pantalla se ven iguales.
 *
 * Los repuestos traen `existenciaDisponible` porque el criterio 3 la pide, y **uno con existencia
 * baja** a propósito: sin eso no se puede ver el aviso de «la existencia no alcanza».
 */

export const CATALOGOS_DE_DIAGNOSTICOS = {
    servicios: [
        { id: 1, nombre: 'Cambio de aceite y filtro', codigoInterno: 'SRV-001', precioBase: 25000 },
        { id: 2, nombre: 'Alineado y balanceo', codigoInterno: 'SRV-002', precioBase: 30000 },
        { id: 3, nombre: 'Revisión de frenos', codigoInterno: 'SRV-003', precioBase: 45000 },
        { id: 4, nombre: 'Diagnóstico por escáner', codigoInterno: 'SRV-004', precioBase: 20000 },
        { id: 5, nombre: 'Cambio de batería', codigoInterno: 'SRV-005', precioBase: 15000 },
        { id: 6, nombre: 'Mantenimiento preventivo', codigoInterno: 'SRV-006', precioBase: 55000 }
    ],
    repuestos: [
        { id: 1, nombre: 'Filtro de aceite', codigoInterno: 'PRD-0001', precioVenta: 8500, existenciaDisponible: 10 },
        { id: 2, nombre: 'Filtro de aire', codigoInterno: 'PRD-0002', precioVenta: 9500, existenciaDisponible: 10 },
        { id: 3, nombre: 'Pastillas de freno', codigoInterno: 'PRD-0003', precioVenta: 32000, existenciaDisponible: 10 },
        { id: 4, nombre: 'Disco de freno', codigoInterno: 'PRD-0004', precioVenta: 45000, existenciaDisponible: 10 },
        { id: 5, nombre: 'Aceite de motor 5W-30', codigoInterno: 'PRD-0005', precioVenta: 7800, existenciaDisponible: 10 },
        { id: 6, nombre: 'Bujía de encendido', codigoInterno: 'PRD-0006', precioVenta: 6200, existenciaDisponible: 10 },
        // Existencia baja a propósito: es el que permite ver el aviso del criterio 3.
        { id: 7, nombre: 'Batería 12V 65Ah', codigoInterno: 'PRD-0007', precioVenta: 92000, existenciaDisponible: 1 },
        { id: 8, nombre: 'Amortiguador delantero', codigoInterno: 'PRD-0008', precioVenta: 58000, existenciaDisponible: 10 }
    ],
    mecanicos: [
        { id: 1, nombre: 'Luis Mora', especialidad: 'Motor y transmisión' as string | null },
        { id: 2, nombre: 'Ana Solís', especialidad: 'Frenos y suspensión' as string | null },
        { id: 3, nombre: 'Carlos Jiménez', especialidad: 'Electricidad automotriz' as string | null }
    ],
    /** Los cinco del módulo, en el orden en que los siembra el procedimiento. */
    estados: ['Pendiente', 'En revisión', 'Finalizado', 'Aprobado', 'Rechazado por el cliente'].map((nombre, indice) => ({
        id: indice + 1,
        nombre,
        activo: true
    }))
};
