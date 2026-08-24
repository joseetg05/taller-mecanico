import { OrdenesService, CotizacionesService, CatalogosVehiculosService, CitasService, DiagnosticosService, RecepcionesService, ClientesService, EmpleadosService, PermisosService, RolesService, TiposIdentificacionesService, UsuariosService, VehiculosService } from './contratos';
import { cotizacionesApi } from './api/cotizacionesApi';
import { ordenesApi } from './api/ordenesApi';
import { catalogosVehiculosApi } from './api/catalogosVehiculosApi';
import { citasApi } from './api/citasApi';
import { diagnosticosApi } from './api/diagnosticosApi';
import { recepcionesApi } from './api/recepcionesApi';
import { clientesApi } from './api/clientesApi';
import { empleadosApi } from './api/empleadosApi';
import { permisosApi } from './api/permisosApi';
import { rolesApi } from './api/rolesApi';
import { usuariosApi } from './api/usuariosApi';
import { vehiculosApi } from './api/vehiculosApi';
import { tiposIdentificacionesApi } from './api/tiposIdentificacionesApi';
import { cotizacionesLocal } from './local/cotizacionesLocal';
import { ordenesLocal } from './local/ordenesLocal';
import { catalogosVehiculosLocal } from './local/catalogosVehiculosLocal';
import { citasLocal } from './local/citasLocal';
import { diagnosticosLocal } from './local/diagnosticosLocal';
import { recepcionesLocal } from './local/recepcionesLocal';
import { clientesLocal } from './local/clientesLocal';
import { empleadosLocal } from './local/empleadosLocal';
import { permisosLocal } from './local/permisosLocal';
import { rolesLocal } from './local/rolesLocal';
import { usuariosLocal } from './local/usuariosLocal';
import { vehiculosLocal } from './local/vehiculosLocal';
import { tiposIdentificacionesLocal } from './local/tiposIdentificacionesLocal';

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

export { ErrorDeNegocio } from './contratos';
export { ErrorHttp } from './api/cliente';
export type { OrdenesService, CotizacionesService, CambiosDeVehiculo, CatalogosVehiculosService, CitasService, DiagnosticosService, RecepcionesService, ClientesService, EmpleadosService, PermisosService, RolesService, TiposIdentificacionesService, UsuariosService, VehiculosService } from './contratos';
