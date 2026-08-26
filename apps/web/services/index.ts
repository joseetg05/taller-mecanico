import {
    EntregasService,
    OrdenesService,
    CotizacionesService,
    CatalogosVehiculosService,
    CitasService,
    DiagnosticosService,
    RecepcionesService,
    ClientesService,
    EmpleadosService,
    PuestosEmpleadosService,
    PermisosService,
    RolesService,
    TiposIdentificacionesService,
    UsuariosService,
    VehiculosService,
    ServiciosService,
    ProductosService,
    BodegasService,
    MovimientosService,
    ProveedoresService,
    ComprasService,
    VentasService,
    FacturasService,
    PagosService,
    GarantiasService,
    NotificacionesService,
    ReportesService
} from './contratos';
import { cotizacionesApi } from './api/cotizacionesApi';
import { ordenesApi } from './api/ordenesApi';
import { entregasApi } from './api/entregasApi';
import { serviciosApi } from './api/serviciosApi';
import { productosApi } from './api/productosApi';
import { bodegasApi } from './api/bodegasApi';
import { movimientosApi } from './api/movimientosApi';
import { proveedoresApi } from './api/proveedoresApi';
import { comprasApi } from './api/comprasApi';
import { ventasApi } from './api/ventasApi';
import { facturasApi } from './api/facturasApi';
import { pagosApi } from './api/pagosApi';
import { garantiasApi } from './api/garantiasApi';
import { notificacionesApi } from './api/notificacionesApi';
import { reportesApi } from './api/reportesApi';
import { catalogosVehiculosApi } from './api/catalogosVehiculosApi';
import { citasApi } from './api/citasApi';
import { diagnosticosApi } from './api/diagnosticosApi';
import { recepcionesApi } from './api/recepcionesApi';
import { clientesApi } from './api/clientesApi';
import { empleadosApi } from './api/empleadosApi';
import { puestosEmpleadosApi } from './api/puestosEmpleadosApi';
import { permisosApi } from './api/permisosApi';
import { rolesApi } from './api/rolesApi';
import { usuariosApi } from './api/usuariosApi';
import { vehiculosApi } from './api/vehiculosApi';
import { tiposIdentificacionesApi } from './api/tiposIdentificacionesApi';
import { cotizacionesLocal } from './local/cotizacionesLocal';
import { ordenesLocal } from './local/ordenesLocal';
import { entregasLocal } from './local/entregasLocal';
import { serviciosLocal } from './local/serviciosLocal';
import { productosLocal } from './local/productosLocal';
import { bodegasLocal } from './local/bodegasLocal';
import { movimientosLocal } from './local/movimientosLocal';
import { proveedoresLocal } from './local/proveedoresLocal';
import { comprasLocal } from './local/comprasLocal';
import { ventasLocal } from './local/ventasLocal';
import { facturasLocal } from './local/facturasLocal';
import { pagosLocal } from './local/pagosLocal';
import { garantiasLocal } from './local/garantiasLocal';
import { notificacionesLocal } from './local/notificacionesLocal';
import { reportesLocal } from './local/reportesLocal';
import { catalogosVehiculosLocal } from './local/catalogosVehiculosLocal';
import { citasLocal } from './local/citasLocal';
import { diagnosticosLocal } from './local/diagnosticosLocal';
import { recepcionesLocal } from './local/recepcionesLocal';
import { clientesLocal } from './local/clientesLocal';
import { empleadosLocal } from './local/empleadosLocal';
import { puestosEmpleadosLocal } from './local/puestosEmpleadosLocal';
import { permisosLocal } from './local/permisosLocal';
import { rolesLocal } from './local/rolesLocal';
import { usuariosLocal } from './local/usuariosLocal';
import { vehiculosLocal } from './local/vehiculosLocal';
import { tiposIdentificacionesLocal } from './local/tiposIdentificacionesLocal';
import { CategoriasProductosService, UnidadesMedidaService, MarcasProductosService, TiposProductosService, ImpuestosService, CategoriasServiciosService } from './contratos';
import { categoriasProductosApi } from './api/categoriasProductosApi';
import { unidadesMedidaApi } from './api/unidadesMedidaApi';
import { categoriasProductosLocal } from './local/categoriasProductosLocal';
import { unidadesMedidaLocal } from './local/unidadesMedidaLocal';
import { marcasProductosApi } from './api/marcasProductosApi';
import { tiposProductosApi } from './api/tiposProductosApi';
import { impuestosApi } from './api/impuestosApi';
import { marcasProductosLocal } from './local/marcasProductosLocal';
import { tiposProductosLocal } from './local/tiposProductosLocal';
import { impuestosLocal } from './local/impuestosLocal';
import { categoriasServiciosApi } from './api/categoriasServiciosApi';
import { categoriasServiciosLocal } from './local/categoriasServiciosLocal';

/**
 * Punto único de entrada a los datos: las pantallas importan siempre desde acá.
 *
 * Mientras `NEXT_PUBLIC_API_URL` no esté definida se usa el mock de `localStorage`.
 * Cuando la API NestJS esté lista, alcanza con setear esa variable en `.env.local`
 * para que todas las pantallas pasen a HTTP sin tocar un solo componente.
 */
export const usaApi = Boolean(process.env.NEXT_PUBLIC_API_URL);

export const usuariosService: UsuariosService = usaApi ? usuariosApi : usuariosLocal;
export const rolesService: RolesService = usaApi ? rolesApi : rolesLocal;
export const empleadosService: EmpleadosService = usaApi ? empleadosApi : empleadosLocal;
export const puestosEmpleadosService: PuestosEmpleadosService = usaApi ? puestosEmpleadosApi : puestosEmpleadosLocal;
export const permisosService: PermisosService = usaApi ? permisosApi : permisosLocal;
export const clientesService: ClientesService = usaApi ? clientesApi : clientesLocal;
export const vehiculosService: VehiculosService = usaApi ? vehiculosApi : vehiculosLocal;
export const tiposIdentificacionesService: TiposIdentificacionesService = usaApi ? tiposIdentificacionesApi : tiposIdentificacionesLocal;
export const catalogosVehiculosService: CatalogosVehiculosService = usaApi ? catalogosVehiculosApi : catalogosVehiculosLocal;
export const citasService: CitasService = usaApi ? citasApi : citasLocal;
export const recepcionesService: RecepcionesService = usaApi ? recepcionesApi : recepcionesLocal;
export const diagnosticosService: DiagnosticosService = usaApi ? diagnosticosApi : diagnosticosLocal;
export const cotizacionesService: CotizacionesService = usaApi ? cotizacionesApi : cotizacionesLocal;
export const ordenesService: OrdenesService = usaApi ? ordenesApi : ordenesLocal;

/** Entrega del vehículo (#76). Cuelga de la orden: no hay entrega sin orden. */
export const entregasService: EntregasService = usaApi ? entregasApi : entregasLocal;

/** Catálogo de servicios (#79). El alta y la edición general son el #78. */
export const serviciosService: ServiciosService = usaApi ? serviciosApi : serviciosLocal;

/** Productos y su compatibilidad con vehículos (#83). El alta del producto es el #82. */
export const productosService: ProductosService = usaApi ? productosApi : productosLocal;

/** Inventario — bodegas (#86). Sin borrado: las bodegas se desactivan. */
export const bodegasService: BodegasService = usaApi ? bodegasApi : bodegasLocal;

/** Movimientos de inventario (#87). **El único camino a las existencias.** */
export const movimientosService: MovimientosService = usaApi ? movimientosApi : movimientosLocal;

/* #94. */
export const proveedoresService: ProveedoresService = usaApi ? proveedoresApi : proveedoresLocal;

/* #97. */
export const comprasService: ComprasService = usaApi ? comprasApi : comprasLocal;

/* #101. */
export const ventasService: VentasService = usaApi ? ventasApi : ventasLocal;

/* #106. */
export const facturasService: FacturasService = usaApi ? facturasApi : facturasLocal;
/* #111 — el cobro tiene su propia clave (`pagos/registrar`) y su propio servicio. */
export const pagosService: PagosService = usaApi ? pagosApi : pagosLocal;
export const garantiasService: GarantiasService = usaApi ? garantiasApi : garantiasLocal;
export const notificacionesService: NotificacionesService = usaApi ? notificacionesApi : notificacionesLocal;
export const categoriasProductosService: CategoriasProductosService = usaApi ? categoriasProductosApi : categoriasProductosLocal;
export const unidadesMedidaService: UnidadesMedidaService = usaApi ? unidadesMedidaApi : unidadesMedidaLocal;
export const marcasProductosService: MarcasProductosService = usaApi ? marcasProductosApi : marcasProductosLocal;
export const tiposProductosService: TiposProductosService = usaApi ? tiposProductosApi : tiposProductosLocal;
export const impuestosService: ImpuestosService = usaApi ? impuestosApi : impuestosLocal;

/** Categorías de servicios (#80). Lectura con `servicios/consultar`, escritura con `servicios/categorias/modificar`. */
export const categoriasServiciosService: CategoriasServiciosService = usaApi ? categoriasServiciosApi : categoriasServiciosLocal;

/* #126 — sólo los tres reportes con gráfico; ver docs/DUDAS-121-136.md, sección #126. */
export const reportesService: ReportesService = usaApi ? reportesApi : reportesLocal;

export { ErrorDeNegocio } from './contratos';
export { ErrorHttp } from './api/cliente';
export type {
    OrdenesService,
    CotizacionesService,
    CambiosDeVehiculo,
    CatalogosVehiculosService,
    CitasService,
    DiagnosticosService,
    RecepcionesService,
    ClientesService,
    EmpleadosService,
    PuestosEmpleadosService,
    PermisosService,
    RolesService,
    TiposIdentificacionesService,
    UsuariosService,
    VehiculosService,
    CategoriasProductosService,
    UnidadesMedidaService,
    MarcasProductosService,
    TiposProductosService,
    ImpuestosService,
    CategoriasServiciosService,
    ServiciosService
} from './contratos';
