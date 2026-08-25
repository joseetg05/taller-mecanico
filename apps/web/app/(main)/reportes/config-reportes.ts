/**
 * #290 — descripción declarativa de los reportes que la pantalla genérica
 * (`apps/web/app/(main)/reportes/[codigo]/page.tsx`) necesita y que `GET /reportes/catalogo`
 * no trae: qué filtros acepta cada uno y qué columnas mostrar.
 *
 * Se construyó leyendo `apps/api/src/modules/reportes/reportes.service.ts` método por método:
 * cada `EXEC sp_Reportes_...` recibe sólo los parámetros que de verdad usa (ningún reporte tiene
 * los seis filtros de `FiltroReporteDto` a la vez — la misma trampa 6 que ya evitó `clientes.sql`
 * con `@Busqueda`, ver `docs/TIQUETE-290.md` §6.1). No hay filtro por cliente, empleado ni
 * producto en ninguno de los 20 endpoints hoy: sólo fecha (`desde`/`hasta`) y, en dos, paginación
 * — así que este archivo sólo declara esos dos tipos de filtro por reporte, no los seis.
 */

export type FiltroDelReporte = 'fechas' | 'paginado';

export interface ColumnaDeReporte {
    campo: string;
    header: string;
    /** Formatea el valor para mostrarlo en la tabla; por omisión se muestra tal cual (o "—" si es null/undefined). */
    formato?: 'moneda' | 'entero' | 'fecha' | 'booleano';
}

export interface ConfigDeReporte {
    /** Filtros que de verdad afectan el `EXEC` del backend para este reporte (ver reportes.service.ts). */
    filtros: FiltroDelReporte[];
    columnas: ColumnaDeReporte[];
}

const M = 'moneda' as const;
const E = 'entero' as const;
const F = 'fecha' as const;
const B = 'booleano' as const;

/**
 * Una entrada por cada uno de los 18 reportes sin pantalla propia (no incluye REP-05/06/20 —
 * gráfico propio del #126— ni REP-21 —ficha de detalle, no tabla, ver `historial-vehiculo/page.tsx`).
 */
export const CONFIG_REPORTES: Record<string, ConfigDeReporte> = {
    'REP-01': {
        filtros: ['fechas', 'paginado'],
        columnas: [
            { campo: 'codigo', header: 'Código' },
            { campo: 'fechaApertura', header: 'Fecha de apertura', formato: F },
            { campo: 'cliente', header: 'Cliente' },
            { campo: 'placa', header: 'Placa' },
            { campo: 'estado', header: 'Estado' }
        ]
    },
    'REP-02': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'mecanico', header: 'Mecánico' },
            { campo: 'trabajosRealizados', header: 'Trabajos realizados', formato: E }
        ]
    },
    'REP-03': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'empleado', header: 'Empleado' },
            { campo: 'horasTrabajadas', header: 'Horas trabajadas' }
        ]
    },
    'REP-04': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'servicio', header: 'Servicio' },
            { campo: 'vecesSolicitado', header: 'Veces solicitado', formato: E },
            { campo: 'cantidadTotal', header: 'Cantidad total', formato: E }
        ]
    },
    'REP-07': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'cliente', header: 'Cliente' },
            { campo: 'totalFacturado', header: 'Total facturado', formato: M },
            { campo: 'cantidadFacturas', header: 'Cantidad de facturas', formato: E }
        ]
    },
    'REP-08': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'codigo', header: 'Código' },
            { campo: 'fechaHora', header: 'Fecha', formato: F },
            { campo: 'cliente', header: 'Cliente' },
            { campo: 'total', header: 'Total', formato: M }
        ]
    },
    'REP-09': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'vendedor', header: 'Vendedor' },
            { campo: 'cantidadVentas', header: 'Cantidad de ventas', formato: E },
            { campo: 'totalVendido', header: 'Total vendido', formato: M }
        ]
    },
    'REP-10': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'categoria', header: 'Categoría' },
            { campo: 'cantidadVendida', header: 'Cantidad vendida', formato: E },
            { campo: 'totalVendido', header: 'Total vendido', formato: M }
        ]
    },
    'REP-11': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'producto', header: 'Producto' },
            { campo: 'cantidadVendida', header: 'Cantidad vendida', formato: E },
            { campo: 'totalVendido', header: 'Total vendido', formato: M }
        ]
    },
    'REP-12': {
        filtros: [],
        columnas: [
            { campo: 'producto', header: 'Producto' },
            { campo: 'existenciaMinima', header: 'Existencia mínima', formato: E },
            { campo: 'existenciaTotal', header: 'Existencia total', formato: E }
        ]
    },
    'REP-13': {
        filtros: ['fechas'],
        columnas: [{ campo: 'producto', header: 'Producto' }]
    },
    'REP-14': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'proveedor', header: 'Proveedor' },
            { campo: 'cantidadCompras', header: 'Cantidad de compras', formato: E },
            { campo: 'totalComprado', header: 'Total comprado', formato: M }
        ]
    },
    'REP-15': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'servicio', header: 'Servicio' },
            { campo: 'cantidadFacturada', header: 'Cantidad facturada', formato: E },
            { campo: 'totalIngresos', header: 'Total de ingresos', formato: M }
        ]
    },
    'REP-16': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'producto', header: 'Producto' },
            { campo: 'cantidadFacturada', header: 'Cantidad facturada', formato: E },
            { campo: 'totalIngresos', header: 'Total de ingresos', formato: M }
        ]
    },
    'REP-17': {
        filtros: ['paginado'],
        columnas: [
            { campo: 'codigo', header: 'Código' },
            { campo: 'cliente', header: 'Cliente' },
            { campo: 'total', header: 'Total', formato: M },
            { campo: 'saldoPendiente', header: 'Saldo pendiente', formato: M },
            { campo: 'estado', header: 'Estado' },
            { campo: 'diasDesdeEmision', header: 'Días desde emisión', formato: E }
        ]
    },
    'REP-18': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'producto', header: 'Producto' },
            { campo: 'cantidadFacturada', header: 'Cantidad facturada', formato: E },
            { campo: 'totalPrecioAplicado', header: 'Precio aplicado', formato: M },
            { campo: 'costoUnitarioEstimado', header: 'Costo unitario estimado', formato: M },
            { campo: 'utilidadEstimada', header: 'Utilidad estimada', formato: M }
        ]
    },
    'REP-19': {
        filtros: ['fechas'],
        columnas: [
            { campo: 'codigo', header: 'Orden' },
            { campo: 'ingresoManoObra', header: 'Ingreso mano de obra', formato: M },
            { campo: 'ingresoRepuestos', header: 'Ingreso repuestos', formato: M },
            { campo: 'costoManoObra', header: 'Costo mano de obra', formato: M },
            { campo: 'costoRepuestosEstimado', header: 'Costo repuestos estimado', formato: M },
            { campo: 'utilidadEstimada', header: 'Utilidad estimada', formato: M },
            { campo: 'tieneRepuestosSinCosto', header: 'Repuestos sin costo', formato: B }
        ]
    },

    /*
     * #289: REP-05/06/20 no tienen entrada arriba porque el #290 les dio pantalla propia con
     * gráfico (`../page.tsx`) y no necesitaban la tabla genérica. La vista de impresión sí
     * necesita columnas para las tres — reusa el mismo `ruta` del catálogo
     * (`vehiculos-por-marca-y-modelo`, `clientes-con-mas-visitas`, `estado-de-ordenes`), que
     * `obtenerFilas` ya sabe consultar igual que cualquier otro reporte tabular.
     */
    'REP-05': {
        filtros: [],
        columnas: [
            { campo: 'marca', header: 'Marca' },
            { campo: 'modelo', header: 'Modelo' },
            { campo: 'cantidadVehiculos', header: 'Cantidad de vehículos', formato: E }
        ]
    },
    'REP-06': {
        filtros: [],
        columnas: [
            { campo: 'cliente', header: 'Cliente' },
            { campo: 'visitas', header: 'Visitas', formato: E }
        ]
    },
    'REP-20': {
        filtros: [],
        columnas: [
            { campo: 'categoria', header: 'Categoría' },
            { campo: 'cantidad', header: 'Cantidad', formato: E }
        ]
    }
};

/**
 * Agrupación del listado de `/reportes` — no hay subgrupos en `docs/CONTEXTO.MD` §"Reportes"
 * (es una sola tabla plana de REP-01 a REP-21), así que se agrupó por el bloque que trajo cada
 * reporte en `catalogo-reportes.ts` (`tiquete` 122 a 125), que es la única división que ya existe
 * en el propio catálogo y separa temas afines (trabajos/personal, vehículos/clientes,
 * ventas/productos, compras/ingresos/utilidad). Decisión documentada en
 * `docs/DUDAS-289-292.md`, sección #290.
 */
export const SECCIONES_REPORTES: { titulo: string; codigos: string[] }[] = [
    { titulo: 'Trabajos y personal', codigos: ['REP-01', 'REP-02', 'REP-03', 'REP-04'] },
    { titulo: 'Vehículos y clientes', codigos: ['REP-05', 'REP-06', 'REP-07', 'REP-21'] },
    { titulo: 'Ventas y productos', codigos: ['REP-08', 'REP-09', 'REP-10', 'REP-11', 'REP-12', 'REP-13'] },
    { titulo: 'Compras, ingresos y utilidad', codigos: ['REP-14', 'REP-15', 'REP-16', 'REP-17', 'REP-18', 'REP-19', 'REP-20'] }
];

/** REP-05/06/20 ya tienen pantalla con gráfico (#126); REP-21 tiene su propia ficha (#290). */
export const RUTA_FRONT_POR_CODIGO: Record<string, string> = {
    'REP-05': '/reportes',
    'REP-06': '/reportes',
    'REP-20': '/reportes',
    'REP-21': '/reportes/historial-vehiculo'
};

export function rutaFrontDelReporte(codigo: string): string {
    return RUTA_FRONT_POR_CODIGO[codigo] ?? `/reportes/${codigo}`;
}
