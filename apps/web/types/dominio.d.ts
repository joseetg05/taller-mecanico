/* Entidades del dominio. Se mapearán 1:1 con las tablas de SQL Server en la fase de API. */

export interface Rol {
    id: number;
    nombre: string;
    descripcion: string;
    /**
     * Claves del catálogo otorgadas al rol (`Permisos.Nombre`), tal cual salen de
     * `PermisosXRoles`: `['usuarios/consultar', 'citas/cancelar']`.
     * Ver `data/permisos.ts`.
     */
    permisos: string[];
    activo: boolean;
    /**
     * Usuarios que tienen el rol asignado (criterio 1 de la #37). Lo cuenta
     * `sp_Roles_Listar` en `RolesXUsuarios` y viaja en la misma fila; el mock lo cuenta
     * sobre los usuarios de `localStorage`.
     *
     * No es parte de `RolNuevo`: es un dato derivado, no algo que se escriba.
     */
    usuariosAsignados: number;
}

/** Tabla `Permisos`: el catálogo de acciones que un rol puede tener otorgadas. */
export interface Permiso {
    id: number;
    /** Clave con formato `modulo/accion`, ej. `usuarios/modificar`. */
    nombre: string;
    descripcion: string;
    modulo: string;
    activo: boolean;
}

export type PermisoNuevo = Omit<Permiso, 'id'>;

/** Filtros del listado de permisos. Los resuelve `sp_Permisos_Listar` en la base. */
export interface ConsultaPermisos {
    busqueda?: string;
    pagina?: number;
    tamanioPagina?: number;
    orden?: string;
}

/** Página devuelta por `GET /api/permisos`: la grilla pagina contra el servidor. */
export interface PaginaDePermisos {
    items: Permiso[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

/** Tabla `Empleados`. El nombre de una persona usuaria vive acá, no en `Usuarios`. */
/**
 * Una bodega (#86).
 *
 * **Sin `descripcion`**: la columna no existe (§2.a). Y las tres cuentas son las que hacen que la
 * pantalla pueda explicar sus propias reglas: `productosConExistencia` es la del criterio 3 —cuenta
 * **sólo los mayores que cero**—, `tieneMovimientos` es la del criterio 4 —por eso el borrado no se
 * ofrece— y `productosPredeterminados` avisa de un efecto que el criterio no menciona.
 */
export interface Bodega {
    id: number;
    nombre: string;
    ubicacion: string | null;
    activo: boolean;
    productosConExistencia: number;
    unidadesEnExistencia: number;
    tieneMovimientos: boolean;
    productosPredeterminados: number;
}

export interface BodegaNueva {
    nombre: string;
    ubicacion?: string;
    activo?: boolean;
}

/** **Parcial**: lo que no viaja no se toca. `null` o `''` borran la ubicación. */
export interface CambiosDeBodega {
    nombre?: string;
    ubicacion?: string | null;
}

/** Un tipo de movimiento de inventario (#87). **El id es el signo** (§2.a): sale del servidor. */
export interface TipoDeMovimiento {
    tipoMovimientoId: number;
    nombre: string;
    /** `+1` entrada, `-1` salida, `0` el traslado —que son dos movimientos y va por el #89—. */
    signo: number;
    disponibleEnAltaGeneral: boolean;
}

/** Un movimiento registrado (#87, criterio 1: los once datos). */
export interface MovimientoDeInventario {
    id: number;
    productoId: number;
    producto: string;
    codigoProducto: string;
    bodegaId: number;
    bodega: string;
    tipoMovimientoId: number;
    tipoMovimiento: string;
    signo: number;
    cantidad: number | null;
    fechaHora: string | null;
    usuarioId: number;
    usuario: string | null;
    documentoReferencia: string | null;
    /** Siempre llenas: son la trazabilidad por la que existe la tabla. */
    existenciaAnterior: number | null;
    existenciaPosterior: number | null;
    observaciones: string | null;
}

/** La existencia de un producto en una bodega (#87, criterio 5). Incluye los pares **sin fila**. */
export interface ExistenciaDeProducto {
    productoId: number;
    producto: string;
    codigoProducto: string;
    existenciaMinima: number | null;
    bodegaId: number;
    bodega: string;
    existenciaActual: number;
    bajoMinimo: boolean;
}

/**
 * Lo que la pantalla manda para registrar un movimiento (#87).
 *
 * **Sin marca de «permitir negativo»**: la autorización del criterio 4 la resuelve el servidor con los
 * permisos de la sesión. Una bandera que manda el cliente no autoriza nada.
 */
export interface MovimientoNuevo {
    productoId: number;
    bodegaId: number;
    tipoMovimientoId: number;
    /** **Siempre positiva**: el signo lo pone el tipo (§2.e). */
    cantidad: number;
    documentoReferencia?: string;
    observaciones?: string;
}

/**
 * Lo que la pantalla manda para un ajuste (#88).
 *
 * **La cantidad va con signo** —positiva suma, negativa resta— y **el tipo lo elige el servidor**: si
 * viajara en la petición, un «ajuste» podría registrarse como «compra».
 */
export interface AjusteDeInventario {
    productoId: number;
    bodegaId: number;
    cantidad: number;
    /** Criterio 1: **siempre** obligatorio, aunque la columna admita nulos. */
    motivo: string;
}

/** Lo que la pantalla manda para una baja por daño (#88, criterio 3). Cantidad **en positivo**. */
export interface BajaPorDanio {
    productoId: number;
    bodegaId: number;
    cantidad: number;
    motivo: string;
}

/**
 * Lo que la pantalla manda para un traslado (#89).
 *
 * **Sin marca de «permitir negativo»**, y no por olvido: un traslado que deja el origen en negativo no
 * tiene sentido —si el material no estaba, no se movió—.
 */
export interface TrasladoEntreBodegas {
    productoId: number;
    bodegaOrigenId: number;
    bodegaDestinoId: number;
    cantidad: number;
    observaciones?: string;
}

/**
 * Una alerta de existencia mínima (#90, criterio 5).
 *
 * `UsuarioDestinoID` es una sola columna, así que la alerta se genera **una por usuario** con
 * `inventario/consultar`: no hay notificación «por rol». Es una limitación del esquema.
 */
export interface AlertaDeInventario {
    id: number;
    tipo: string;
    mensaje: string;
    tablaReferencia: string | null;
    registroReferenciaId: number | null;
    fechaGeneracion: string | null;
    leida: boolean;
}

/**
 * Un producto en o por debajo de su existencia mínima (#91, criterio 5).
 *
 * **`proveedorSugerido`, no «principal».** `ProductosXProveedores` no tiene con qué decir cuál es el
 * principal, así que la API devuelve el de **menor precio de compra**. Los tres campos son `null`
 * mientras no haya proveedores cargados (hasta el #94/#95) y la pantalla muestra «sin proveedor
 * registrado»: no es un error.
 */
export interface ProductoBajoMinimo {
    productoId: number;
    codigoInterno: string;
    nombre: string;
    existenciaActual: number;
    existenciaMinima: number;
    /** La calcula el procedimiento, no el front: es lo que ordena la lista. */
    diferencia: number;
    proveedorSugeridoId: number | null;
    proveedorSugerido: string | null;
    proveedorSugeridoPrecio: number | null;
}

/**
 * El cuadre de integridad del kardex (#92, criterio 3), **una entrada por bodega con movimientos**.
 *
 * La comparación es por producto **y bodega**: `existenciaSegunKardex` es la existencia posterior del
 * último movimiento de esa bodega, y contra la suma de todas daría un descuadre falso.
 */
export interface CuadreDeKardex {
    bodegaId: number;
    bodega: string;
    existenciaSegunKardex: number;
    existenciaActual: number;
    diferencia: number;
    cuadra: boolean;
}

/** La respuesta del kardex de un producto (#92). Los movimientos vienen **ascendentes**. */
export interface KardexDeProducto {
    total: number;
    pagina: number;
    tamanioPagina: number;
    cuadre: CuadreDeKardex[];
    movimientos: MovimientoDeInventario[];
}

export interface FiltrosDeKardex {
    /** Obligatorio: sin producto el kardex no significa nada. */
    productoId: number;
    bodegaId?: number;
    tipoMovimientoId?: number;
    /** Días del taller (`2026-08-20`): la API traduce el borde a UTC. */
    desde?: string;
    hasta?: string;
    pagina?: number;
    tamanioPagina?: number;
    /** Para la exportación: baja **lo filtrado**, no la página. */
    sinPaginar?: boolean;
}

/**
 * El cuerpo de la autorización de existencia negativa (#93).
 *
 * **Sin bandera de autorización**: la concede el permiso de la sesión, no el cuerpo.
 */
export interface AutorizacionDeNegativo {
    productoId: number;
    bodegaId: number;
    tipoMovimientoId: number;
    /** Siempre positiva: el signo lo pone el tipo. */
    cantidad: number;
    /** Obligatorio. Queda en el movimiento y en la bitácora. */
    motivo: string;
    documentoReferencia?: string;
}

export interface FiltrosDeMovimientos {
    productoId?: number;
    bodegaId?: number;
    tipoMovimientoId?: number;
    /** Días del taller (`2026-08-20`): la API traduce el borde a UTC. */
    desde?: string;
    hasta?: string;
}

export interface Empleado {
    id: number;
    identificacion: string;
    /** FK contra `TiposIdentificaciones` (#198). Espejo del mismo campo en `Cliente`/`Proveedor`. */
    tipoIdentificacionId: number;
    nombre: string;
    correo?: string | null;
    telefono?: string | null;
    puesto?: string | null;
    /** FK contra `PuestosEmpleados` (alineación con el esquema oficial del hosting, fase 2). */
    puestoEmpleadoId: number;
    activo: boolean;
    /* Los cuatro campos que el #73 agrega al contrato: la tabla ya los tenía. */
    direccion?: string | null;
    fechaContratacion: string;
    /**
     * El «usuario asociado» del criterio 1 del #73. **No es una columna de `Empleados`**: el vínculo
     * vive en `Usuarios.EmpleadoID` y la API lo resuelve.
     */
    usuarioId?: number | null;
    nombreUsuario?: string | null;
}

/** Catálogo de puestos de empleados (#220). */
export interface PuestoEmpleado {
    id: number;
    codigo: string;
    nombre: string;
    activo: boolean;
}

export interface PuestoEmpleadoNuevo {
    codigo: string;
    nombre: string;
    activo?: boolean;
}

export interface CambiosDePuestoEmpleado {
    codigo: string;
    nombre: string;
    activo: boolean;
}

/** Tabla `Empleados`. El nombre de una persona usuaria vive acá, no en `Usuarios`. */
/**
 * Un servicio del catálogo (#79).
 *
 * `usosEnOrdenes` y `usosEnCotizaciones` son **lo que el criterio 4 protege**: documentos que ya
 * congelaron su copia del precio y no se van a mover al cambiar la tarifa.
 */
export interface Servicio {
    id: number;
    codigoInterno: string;
    nombre: string;
    descripcion: string | null;
    categoriaId: number | null;
    categoria: string | null;
    precioBase: number | null;
    impuestoId: number | null;
    porcentajeImpuesto: number | null;
    activo: boolean;
    usosEnOrdenes: number;
    usosEnCotizaciones: number;
}

/**
 * Alta de un servicio (#78). Mismos campos que `CrearServicioDto` de la API.
 *
 * **Sin `tiempoEstimado`**: la tabla `Servicios` no tiene esa columna — el comentario del
 * ticket que la menciona es un error del comentario, no del esquema.
 */
export interface ServicioNuevo {
    codigoInterno: string;
    nombre: string;
    descripcion?: string;
    categoriaServicioId: number;
    precioBase: number;
    impuestoId: number;
    estado?: boolean;
}

/**
 * Edición general de un servicio (#78). Mismos campos que `ActualizarServicioDto`, todos
 * opcionales (PATCH parcial). **Sin `precioBase`**: el precio se cambia por el diálogo
 * separado del #79 (`servicios/modificar-precio`), no por esta edición general.
 */
export interface CambiosDeServicio {
    codigoInterno?: string;
    nombre?: string;
    descripcion?: string;
    categoriaServicioId?: number;
    impuestoId?: number;
    estado?: boolean;
}

/**
 * Categoría de servicio (#80). Mismo shape que `CategoriaProducto`.
 */
export interface CategoriaServicio {
    id: number;
    nombre: string;
    activo: boolean;
}

export interface CategoriaServicioNuevo {
    nombre: string;
    activo?: boolean;
}

export interface CambiosDeCategoriaServicio {
    nombre: string;
    activo: boolean;
}

/** Tabla `Empleados`. El nombre de una persona usuaria vive acá, no en `Usuarios`. */
/** Un producto del catálogo (#83). */
export interface Producto {
    id: number;
    codigoInterno: string;
    nombre: string;
    descripcion: string | null;
    precioVenta: number | null;
    existenciaMinima: number | null;
    existenciaMaxima: number | null;
    bodegaId: number | null;
    marca: string | null;
    categoria: string | null;
    /** Sumada entre bodegas, con el criterio del #55 y del #68. */
    existencia: number | null;
    compatibilidades: number;
    /**
     * Criterio 4 del #83. **`null` no es `false`**: `null` significa «no se preguntó por ningún
     * vehículo»; `false`, «este producto no sirve para ese vehículo».
     *
     * Y `false` con `compatibilidades: 0` **no es un producto incompatible**: es un producto sin datos.
     * La pantalla advierte, no bloquea.
     */
    esCompatible: boolean | null;
    activo: boolean;

    /*
     * Campos "crudos" del #82, para precargar el diálogo de edición. **Opcionales a propósito**: hoy
     * `sp_Productos_Listar` (y por lo tanto `obtener`) no los devuelve todavía —sólo trae los nombres
     * ya resueltos (`marca`, `categoria`)—, así que en la API real llegan `undefined` hasta que el
     * procedimiento se actualice; el mock local sí los completa.
     */
    codigoBarras?: string;
    marcaProductoId?: number | null;
    categoriaProductoId?: number | null;
    tipoProductoId?: number | null;
    unidadMedidaId?: number | null;
    impuestoId?: number | null;
    ubicacionBodega?: string | null;
    proveedorId?: number | null;
    precioCompra?: number | null;
}

/**
 * Alta de producto (#82). Mismo cuerpo que `CrearProductoDto` de la API.
 */
export interface ProductoNuevo {
    codigoInterno: string;
    codigoBarras: string;
    nombre: string;
    descripcion?: string;
    marcaProductoId: number;
    categoriaProductoId: number;
    tipoProductoId: number;
    unidadMedidaId: number;
    precioVenta: number;
    impuestoId: number;
    existenciaMinima?: number;
    existenciaMaxima?: number;
    bodegaId: number;
    ubicacionBodega: string;
    estado?: boolean;
    proveedorId?: number;
    precioCompra?: number;
}

/**
 * Cambios de un producto (#82). **Reemplazo completo**, como `ActualizarProductoDto`: todos los
 * campos son obligatorios salvo `descripcion`, `proveedorId` y `precioCompra`.
 */
export interface CambiosDeProducto {
    codigoInterno: string;
    codigoBarras: string;
    nombre: string;
    descripcion?: string;
    marcaProductoId: number;
    categoriaProductoId: number;
    tipoProductoId: number;
    unidadMedidaId: number;
    precioVenta: number;
    impuestoId: number;
    existenciaMinima?: number;
    existenciaMaxima?: number;
    bodegaId: number;
    ubicacionBodega: string;
    estado: boolean;
    proveedorId?: number;
    precioCompra?: number;
}

/**
 * Una compatibilidad registrada (#83).
 *
 * **Sin id propio**: la clave son las tres columnas, porque la tabla no tiene columna de identificador
 * (§2.a). Por eso el borrado viaja con marca y modelo en la ruta.
 */
export interface CompatibilidadDeProducto {
    productoId: number;
    marcaVehiculoId: number;
    marca: string;
    modeloVehiculoId: number;
    modelo: string;
    anioDesde: number | null;
    anioHasta: number | null;
}

/**
 * Lo que la pantalla manda para agregar una compatibilidad (#83).
 *
 * Los dos años son opcionales **y eso significa algo**: los dos ausentes son «sirve para cualquier
 * año»; uno solo, «desde X en adelante» o «hasta X».
 */
export interface CompatibilidadNueva {
    marcaVehiculoId: number;
    modeloVehiculoId: number;
    anioDesde?: number;
    anioHasta?: number;
}

export interface Empleado {
    id: number;
    identificacion: string;
    /** FK contra `TiposIdentificaciones` (#198). Espejo del mismo campo en `Cliente`/`Proveedor`. */
    tipoIdentificacionId: number;
    nombre: string;
    correo?: string | null;
    telefono?: string | null;
    puesto?: string | null;
    /** FK contra `PuestosEmpleados` (alineación con el esquema oficial del hosting, fase 2). */
    puestoEmpleadoId: number;
    activo: boolean;
    /* Los cuatro campos que el #73 agrega al contrato: la tabla ya los tenía. */
    direccion?: string | null;
    fechaContratacion: string;
    /**
     * El «usuario asociado» del criterio 1 del #73. **No es una columna de `Empleados`**: el vínculo
     * vive en `Usuarios.EmpleadoID` y la API lo resuelve.
     */
    usuarioId?: number | null;
    nombreUsuario?: string | null;
}

/**
 * Alta de empleado (#73).
 *
 * `puesto` es obligatorio **por criterio**, aunque la columna admita nulos.
 *
 * `usuarioId` es **opcional por diseño**: hoy `Usuarios.EmpleadoID` es `NOT NULL`, así que no existe
 * ningún usuario sin empleado y el vínculo desde acá **siempre se rechaza**. Ver `data/empleados.ts`.
 */
export interface EmpleadoNuevo {
    identificacion: string;
    tipoIdentificacionId: number;
    nombre: string;
    puestoEmpleadoId: number;
    telefono?: string;
    correo?: string;
    direccion?: string;
    fechaContratacion: string;
    activo?: boolean;
    usuarioId?: number;
}

/**
 * Cambios de un empleado (#74). **Parcial**: lo que no viaja no se toca.
 *
 * `null` o cadena vacía en un opcional significa **borrarlo**. Los obligatorios no se pueden vaciar.
 */
export interface CambiosDeEmpleado {
    identificacion?: string;
    tipoIdentificacionId?: number;
    nombre?: string;
    puestoEmpleadoId?: number;
    telefono?: string | null;
    correo?: string | null;
    direccion?: string | null;
    fechaContratacion?: string;
}

/**
 * El resultado del cambio de estado laboral (#74, criterios 2 y 4).
 *
 * `tieneUsuarioActivo` es **la señal del criterio 4**: la pantalla pregunta si además hay que desactivar
 * el acceso, y si el usuario acepta llama al endpoint de usuarios del #33. El módulo de empleados **no
 * toca `Usuarios`**.
 */
export interface CambioDeEstadoLaboral {
    empleado: Empleado;
    tieneUsuarioActivo: boolean;
    usuarioId: number | null;
    nombreUsuario: string | null;
}

/** El catálogo de puestos (`PuestosEmpleados`), alineado con el esquema oficial del hosting. */
export interface PuestoDeEmpleado {
    id: number;
    nombre: string;
}

/**
 * Rol tal como viene dentro de un usuario: el id para escribir y el nombre para
 * mostrar. La API lo resuelve desde `RolesXUsuarios`, así que la grilla no tiene que
 * cruzar la lista de roles por su cuenta.
 */
export interface RolAsignado {
    id: number;
    nombre: string;
}

export interface Usuario {
    id: number;
    usuario: string;
    /**
     * Sólo lectura: `Usuarios` no tiene columna de nombre, la API lo resuelve desde
     * `Empleados.Nombre`. Se elige el empleado, no se escribe el nombre.
     */
    nombre: string;
    correo: string;
    /**
     * Opcional porque la API **nunca la devuelve**: la columna se guarda hasheada
     * con bcrypt y está marcada `select: false`. Sólo viaja del cliente al servidor.
     * El mock de `localStorage` sí la conserva en claro, a propósito.
     */
    contrasenia?: string;
    /** `Usuarios.EmpleadoID` es NOT NULL: no hay usuario sin empleado. */
    empleadoId: number;
    /**
     * Uno o varios roles (RF-009, issue #24). Sólo lectura: para escribir se manda
     * `rolesIds` — ver `UsuarioNuevo`. La relación vive en `RolesXUsuarios`, no en una
     * columna de rol único.
     */
    roles: RolAsignado[];
    activo: boolean;
    /**
     * Último ingreso exitoso en ISO 8601 con `Z`, o `null` si nunca ingresó (issue #31).
     *
     * Sólo lectura, como `nombre`: lo sella `sp_Usuarios_RegistrarAcceso` en cada login
     * y no se escribe desde la UI — por eso queda fuera de `UsuarioNuevo`, o el
     * `whitelist` del ValidationPipe rechazaría el payload.
     */
    ultimoAcceso?: string | null;
}

/**
 * Payload de alta: el id lo asigna el almacenamiento, la contraseña es obligatoria y
 * `nombre` no viaja porque lo determina el empleado elegido.
 *
 * Los roles se escriben con sus identificadores (`rolesIds`) y se leen con el nombre
 * ya resuelto (`roles`): son dos formas distintas a propósito.
 */
export type UsuarioNuevo = Omit<Usuario, 'id' | 'contrasenia' | 'nombre' | 'roles' | 'ultimoAcceso'> & {
    contrasenia: string;
    rolesIds: number[];
};
export type RolNuevo = Omit<Rol, 'id' | 'usuariosAsignados'>;

/** Catálogo `TiposIdentificaciones` administrado desde el API. */
export interface TipoIdentificacion {
    id: number;
    codigo: string;
    nombre: string;
    activo: boolean;
}

export type TipoIdentificacionNuevo = Omit<TipoIdentificacion, 'id'>;

/** Tabla `Clientes` (#40), asociada al catálogo de tipos de identificación. */
export interface Cliente {
    id: number;
    tipoIdentificacionId: number;
    identificacion: string;
    /** Nombre de la persona o razón social: es el mismo campo para los dos tipos. */
    nombre: string;
    telefono: string | null;
    correo: string | null;
    direccion: string | null;
    activo: boolean;
    /**
     * ISO 8601 con `Z`, o `null` si la fila no la trae. Sólo lectura: la pone la base con
     * su DEFAULT y no se escribe desde la UI — por eso queda fuera de `ClienteNuevo`, o el
     * `whitelist` del ValidationPipe rechazaría el payload.
     */
    fechaRegistro?: string | null;
}

export type ClienteNuevo = Omit<Cliente, 'id' | 'fechaRegistro'>;

/* ------------------------------------------------------------------
   Historial del cliente (#43). Una forma por pestaña, y las cuatro
   son de **sólo lectura**: esta pantalla no escribe nada.

   Los importes llegan como `number` ya convertidos por la API: el
   driver entrega los `decimal` de SQL Server como cadena y el
   servicio los pasa por `Number()`, así que acá no hay que volver a
   hacerlo.
   ------------------------------------------------------------------ */

/** Criterio 2. `marca` y `modelo` son texto: los `JOIN` los resolvió el procedimiento. */
export interface VehiculoDelCliente {
    id: number;
    placa: string;
    marca: string;
    modelo: string;
    /** Admite NULL en la tabla; la pantalla muestra un guion. */
    anio: number | null;
    activo: boolean;
}

/** Criterio 3: las órdenes de trabajo del cliente. */
export interface ReparacionDelCliente {
    id: number;
    codigo: string;
    /** ISO 8601 con `Z`. */
    fechaApertura: string | null;
    fechaEstimadaEntrega: string | null;
    prioridad: string;
    vehiculoId: number;
    placa: string;
    marca: string;
    modelo: string;
    estado: string;
    /**
     * La suma del detalle de la orden —repuestos + servicios—, no el total de la factura.
     *
     * **`null` no es `0`**: significa que la orden todavía no tiene detalle cargado, y la
     * pantalla muestra un guion. Un cero diría que el trabajo no cuesta nada.
     */
    total: number | null;
}

export interface PagoDeFactura {
    id: number;
    monto: number;
    fecha: string | null;
    numeroReferencia: string | null;
    formaPago: string | null;
}

/** Criterio 4, con sus pagos anidados en la misma fila. */
export interface FacturaDelCliente {
    id: number;
    codigo: string;
    fecha: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estado: string;
    pagos: PagoDeFactura[];
}

/**
 * La pestaña «Compras» del criterio 1. **En la base son `Ventas`**: la tabla `Compras` es a
 * proveedores y no tiene `ClienteID`. «Compras» es la etiqueta del mostrador —lo que el
 * cliente compró—; `Ventas` es el nombre de la tabla.
 */
export interface CompraDelCliente {
    id: number;
    codigo: string;
    fecha: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    estado: string;
    formaPago: string | null;
}

/** Lo que devuelve el endpoint de facturación: las facturas y el total adeudado ya sumado. */
export interface FacturacionDelCliente {
    facturas: FacturaDelCliente[];
    /** `SUM(SaldoPendiente)`. Lo calcula la API para que haya un solo número, no N. */
    totalAdeudado: number;
}

/* ------------------------------------------------------------------
   Vehículos (#44 a #48). Tabla `Vehiculos`.

   Cada catálogo viaja **dos veces**: el `...Id` para el desplegable
   al editar y el nombre para la grilla. Si sólo fuera el id, la
   grilla tendría que resolver seis nombres por fila.
   ------------------------------------------------------------------ */

export interface Vehiculo {
    id: number;
    clienteId: number;
    /** Resuelto por el `JOIN` del procedimiento, para no pedir el cliente por fila. */
    clienteNombre: string;
    placa: string;
    /**
     * Opcional en la tabla. **Dos vehículos sin VIN no son un duplicado**: la validación de
     * la regla de negocio 1 sólo lo compara si viene.
     */
    vin: string | null;
    marcaId: number;
    marca: string | null;
    modeloId: number;
    modelo: string | null;
    anio: number | null;
    tipoVehiculoId: number;
    tipoVehiculo: string | null;
    tipoCombustibleId: number;
    tipoCombustible: string | null;
    categoriaVehiculoId: number;
    categoriaVehiculo: string | null;
    color: string | null;
    /** Texto y no número: en la tabla es `varchar` ('1.8L', '2000cc'). */
    cilindraje: string | null;
    kilometrajeActual: number | null;
    observaciones: string | null;
    activo: boolean;
    /**
     * ISO 8601 con `Z`. Sólo lectura: la pone la base con su DEFAULT, así que queda fuera
     * de `VehiculoNuevo` o el `whitelist` del ValidationPipe rechazaría el payload.
     */
    fechaIngresoRegistro?: string | null;
}

/**
 * Lo que viaja al crear. Sin los nombres de los catálogos —los devuelve la API resueltos—
 * y sin `clienteNombre` ni la fecha.
 */
export type VehiculoNuevo = Omit<Vehiculo, 'id' | 'fechaIngresoRegistro' | 'clienteNombre' | 'marca' | 'modelo' | 'tipoVehiculo' | 'tipoCombustible' | 'categoriaVehiculo'>;

/** Una opción de desplegable. La misma forma para los cinco catálogos. */
export interface OpcionDeCatalogo {
    id: number;
    nombre: string;
    activo: boolean;
}

/** Un modelo además sabe de qué marca es: es lo que el criterio 2 del #44 filtra. */
export interface OpcionDeModelo extends OpcionDeCatalogo {
    marcaId: number;
}

/**
 * Los cinco desplegables en una sola respuesta, porque el procedimiento los trae juntos:
 * cinco recordsets no llegan a la API, así que viajan como cinco columnas JSON.
 */
export interface CatalogosDeVehiculos {
    marcas: OpcionDeCatalogo[];
    modelos: OpcionDeModelo[];
    tipos: OpcionDeCatalogo[];
    combustibles: OpcionDeCatalogo[];
    categorias: OpcionDeCatalogo[];
}

/* ------------------------------------------------------------------
   Historial del vehículo (#47). Cinco bloques, todos de sólo lectura
   y de más reciente a más antiguo.

   Los importes llegan como `number` ya convertidos por la API.
   ------------------------------------------------------------------ */

/**
 * Una línea de servicio o de repuesto de una orden.
 *
 * **`precioUnitario` es el de la línea, no el del catálogo de hoy.** Es el criterio 4 del
 * #47 (RF-076, TRV-04) y sale gratis porque la base ya lo guarda así en
 * `RepuestosXOrdenTrabajo.PrecioUnitario`. Lo que **no** hay que hacer es "mejorarlo"
 * trayendo `Productos.PrecioVenta`: eso mostraría el precio actual y rompería el criterio en
 * silencio.
 */
export interface LineaDeOrden {
    id: number;
    /** Nombre del servicio o del repuesto, resuelto por el `JOIN` del procedimiento. */
    descripcion: string | null;
    /** Sólo los repuestos lo traen. */
    codigoInterno?: string | null;
    cantidad: number;
    /** **El precio aplicado en ese momento.** La pantalla lo rotula así, no 'Precio'. */
    precioUnitario: number;
    subtotal: number;
}

export interface CambioDeEstado {
    id: number;
    estado: string | null;
    fecha: string | null;
    observaciones: string | null;
}

/** Una orden del historial, **con su detalle completo** ya cargado (criterio 2). */
export interface OrdenDelHistorial {
    id: number;
    codigo: string;
    fechaApertura: string | null;
    fechaEstimadaEntrega: string | null;
    prioridad: string;
    observaciones: string | null;
    estado: string | null;
    /** Suma del detalle. `null` cuando la orden no tiene ninguno — **no es `0`**. */
    total: number | null;
    servicios: LineaDeOrden[];
    repuestos: LineaDeOrden[];
    estados: CambioDeEstado[];
}

export interface DiagnosticoDelHistorial {
    id: number;
    fecha: string | null;
    problemasEncontrados: string | null;
    pruebasRealizadas: string | null;
    posiblesCausas: string | null;
    recomendaciones: string | null;
    manoObraEstimadaHoras: number | null;
    tiempoEstimadoReparacion: string | null;
    costoEstimado: number | null;
    estado: string | null;
    responsable: string | null;
    /** El diagnóstico llega al vehículo por su recepción, no por la orden. */
    codigoRecepcion: string;
}

/**
 * Un punto de la serie de kilometraje.
 *
 * **Derivado de `Recepciones`**: no hay tabla de historial de kilometraje en el esquema y
 * `Vehiculos.KilometrajeActual` se sobrescribe. Sólo las recepciones que anotaron el dato son
 * puntos de la serie — una sin kilometraje no es un punto, es un dato que no se tomó.
 */
export interface KilometrajeRegistrado {
    recepcionId: number;
    codigoRecepcion: string;
    fecha: string | null;
    kilometraje: number;
}

/** Los cinco bloques del criterio 1 del #47, en una sola respuesta. */
export interface HistorialDelVehiculo {
    ordenes: OrdenDelHistorial[];
    diagnosticos: DiagnosticoDelHistorial[];
    kilometrajes: KilometrajeRegistrado[];
    /** El de la ficha: el único que existe cuando no hay recepciones. */
    kilometrajeActual: number | null;
}

/* ------------------------------------------------------------------
   Catálogos de vehículos (#48). Cinco catálogos con la misma forma:
   los procedimientos devuelven la PK como `Id` justamente para eso
   —cada tabla la llama distinto, y `CategoriasVehiculos` usa
   `CategoriaVehiculoID`—, así que el front no sabe el nombre de ninguna.
   ------------------------------------------------------------------ */

/** Las cinco claves que acepta la ruta. Son de la API, no de la base. */
export type ClaveDeCatalogo = 'marcas' | 'modelos' | 'tipos' | 'combustibles' | 'categorias';

/** Una pestaña, tal cual la describe `GET /catalogos-vehiculos`. */
export interface DefinicionDeCatalogo {
    clave: ClaveDeCatalogo;
    /** El plural de la pestaña. */
    titulo: string;
    /** El singular, para los diálogos y los toasts. */
    etiqueta: string;
    /** Sólo `modelos`. Decide si el diálogo pide marca (criterio 2). */
    exigeMarca: boolean;
}

/** Un elemento de cualquiera de los cinco catálogos. */
export interface ElementoDeCatalogo {
    id: number;
    nombre: string;
    activo: boolean;
    /** Sólo los modelos. */
    marcaId?: number;
    /** Sólo los modelos: el nombre de la marca, resuelto por el `JOIN`. */
    marca?: string | null;
}

/** Lo que viaja al crear. En modelos `marcaId` es obligatorio (criterio 2). */
export interface ElementoNuevo {
    nombre: string;
    marcaId?: number;
    activo?: boolean;
}

/**
 * Lo que viaja al editar. **Sin `activo`**: el estado tiene su propio método, porque la API lo
 * separó en dos endpoints y el PATCH general responde 400 si le llega.
 */
export interface CambiosDeElemento {
    nombre?: string;
    /** Mover un modelo a otra marca. La unicidad se revalida en la de destino. */
    marcaId?: number;
}

/* ------------------------------------------------------------------
   Citas (#49 a #52). Tabla `Citas`.

   Cada referencia viaja **dos veces**: el `...Id` para el desplegable
   al editar y el texto para la grilla y la agenda. Sin los textos, la
   agenda resolvería seis nombres por cita.
   ------------------------------------------------------------------ */

export interface Cita {
    id: number;
    /**
     * El consecutivo legible (RF-074), tipo `CIT-2026-0001`. **Lo genera el procedimiento**
     * dentro de su transacción: calcularlo en el front o en la API haría que dos altas
     * simultáneas sacaran el mismo número.
     */
    codigo: string;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    servicioId: number;
    servicio: string | null;
    /** «Mecánico o área asignada» del criterio 1. */
    empleadoAsignadoId: number;
    empleadoNombre: string | null;
    puesto: string | null;
    /** ISO 8601 con `Z`. */
    fechaHora: string | null;
    /**
     * Admite NULL en la tabla pero **la API la exige** (§2.d del #49): el #51 la necesita para
     * calcular solapamientos, y con `NULL` no puede validar nada.
     */
    duracionEstimadaMin: number | null;
    estadoCitaId: number;
    estado: string | null;
    observaciones: string | null;
}

/**
 * Lo que viaja al crear. **Sin `codigo` ni `estadoCitaId`**: el criterio 4 dice que la cita
 * nace en `'Programada'` con su consecutivo, y los dos los pone el procedimiento. Mandarlos
 * responde 400.
 */
export interface CitaNueva {
    clienteId: number;
    vehiculoId: number;
    servicioId: number;
    empleadoAsignadoId: number;
    fechaHora: string;
    duracionEstimadaMin: number;
    observaciones?: string | null;
}

/** Una opción de desplegable del diálogo de citas. */
export interface OpcionDeCita {
    id: number;
    nombre: string;
    activo: boolean;
    /** Sólo servicios. */
    precioBase?: number;
    /** Sólo mecánicos. */
    puesto?: string | null;
}

/**
 * Los tres desplegables **propios** del módulo. Clientes y vehículos no están acá: los sirven
 * sus módulos, y el criterio 2 pide los vehículos *después* de elegir el cliente.
 */
export interface CatalogosDeCitas {
    servicios: OpcionDeCita[];
    mecanicos: OpcionDeCita[];
    estados: OpcionDeCita[];
}

/** Los filtros de la agenda (#52). Todos opcionales; el rango es cerrado-abierto. */
export interface FiltrosDeCitas {
    desde?: string;
    hasta?: string;
    empleadoId?: number;
    estadoCitaId?: number;
    clienteId?: number;
}

/** Órdenes que entiende `sp_Citas_Listar` (#292). */
export type OrdenDeCitas = 'fecha' | 'fecha_desc' | 'cliente' | 'cliente_desc' | 'estado' | 'estado_desc';

/** Filtros de la grilla lazy de la pestaña de lista (#292): búsqueda, orden y página, resueltos en la base. */
export interface FiltrosDeCitasPaginados extends FiltrosDeCitas {
    busqueda?: string;
    pagina?: number;
    tamanioPagina?: number;
    orden?: OrdenDeCitas;
}

/** Página devuelta por `GET /citas` cuando se pide paginada: la pestaña de lista pagina contra el servidor. */
export interface PaginaDeCitas {
    items: Cita[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

/**
 * Lo que acepta el PATCH general de una cita (#50). **Sin `estadoCitaId` ni `codigo`**: el
 * estado tiene su propio método —es el que valida la máquina de estados— y el código lo generó
 * el procedimiento.
 */
export interface CambiosDeCita {
    clienteId?: number;
    vehiculoId?: number;
    servicioId?: number;
    empleadoAsignadoId?: number;
    /** Moverla por acá revalida la disponibilidad del mecánico. */
    fechaHora?: string;
    duracionEstimadaMin?: number;
    observaciones?: string;
}

/**
 * Lo que acepta `PATCH /citas/:id/estado` (#50).
 *
 * Los dos campos extra son **condicionales**, y el que los exige es el procedimiento —no el
 * tipo—: `fechaHora` al reprogramar (criterio 2) y `motivo` al cancelar (criterio 3). Duplicar
 * esa lógica acá es cómo se desincroniza, porque depende del estado que la cita tenga *ahora*.
 */
export interface CambioDeEstadoDeCita {
    estadoCitaId: number;
    fechaHora?: string;
    motivo?: string;
}

/**
 * Una cita que se solapa con el rango consultado (#51, criterio 2).
 *
 * El endpoint devuelve **filas y no un sí/no** porque el criterio pide indicar **con cuál**
 * choca: un `boolean` no alcanza para eso.
 */
export interface ConflictoDeAgenda {
    id: number;
    codigo: string;
    fechaHora: string | null;
    duracionEstimadaMin: number;
    estado: string;
    clienteNombre: string;
    placa: string;
}

/**
 * La respuesta de la consulta de disponibilidad (#51).
 *
 * Es **comodidad, no la regla**: sirve para avisar antes de guardar. La regla la imponen los
 * procedimientos de alta y de cambio de estado, que rechazan con 409 aunque nadie haya
 * consultado esto — es el criterio 4, y no llamar a este endpoint no evade nada.
 */
export interface DisponibilidadDelMecanico {
    disponible: boolean;
    conflictos: ConflictoDeAgenda[];
}

/* ------------------------------------------------------------------
   Recepciones (#53 y #54). Tabla `Recepciones` más sus dos listas.
   ------------------------------------------------------------------ */

/** Un accesorio entregado. **Texto libre**: no hay catálogo en el esquema. */
export interface AccesorioDeRecepcion {
    id: number;
    descripcion: string;
}

/** Un daño visible. `zona` también es texto: no hay tabla de zonas. */
export interface DanioDeRecepcion {
    id: number;
    descripcion: string;
    zona: string | null;
}

/** Los doce campos del criterio 1, con el texto ya resuelto y las dos listas anidadas. */
export interface Recepcion {
    id: number;
    /**
     * El consecutivo legible (RF-074), tipo `REC-2026-0001`. **Lo genera el procedimiento** con
     * el mismo patrón que el #49 dejó escrito: dentro de la transacción, con candado.
     */
    codigo: string;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    /** ISO 8601 con `Z`. */
    fechaHoraIngreso: string | null;
    /**
     * **Esta columna es la serie histórica de kilometraje** que el #47 buscó: la ficha del
     * vehículo se sobrescribe en cada recepción, y esto no.
     */
    kilometrajeActual: number | null;
    /** «Nivel aproximado»: texto, no número. `'1/2'`, `'Reserva'`. */
    nivelCombustible: string | null;
    motivoVisita: string | null;
    descripcionProblema: string | null;
    empleadoRecibeId: number;
    empleadoRecibeNombre: string | null;
    fechaEstimadaEntrega: string | null;
    observaciones: string | null;
    accesorios: AccesorioDeRecepcion[];
    danios: DanioDeRecepcion[];
    /**
     * Sólo el detalle (`obtener`) las trae; la lista no, para no pesar de más. `undefined` y no
     * `[]` a propósito: «no se pidieron» es distinto de «no tiene».
     */
    fotos?: FotoDeRecepcion[];
}

/**
 * Una fotografía de la recepción (#54).
 *
 * `ruta` es **relativa** —`'5/uuid.jpg'`— y la sirve el estático de la API en `/fotos/`. La base
 * guarda la ruta, no la imagen: los archivos viven en disco del servidor.
 */
export interface FotoDeRecepcion {
    id: number;
    ruta: string;
    fechaCarga: string | null;
}

/**
 * Lo que viaja al crear. **Sin `codigo`**: lo genera el procedimiento (criterio 2).
 *
 * `kilometrajeConfirmado` es la marca del criterio 4: `true` significa «vi la advertencia y
 * confirmo». Sin ella el criterio se cumpliría sólo si nadie llama a la API directo.
 */
export interface RecepcionNueva {
    clienteId: number;
    vehiculoId: number;
    empleadoRecibeId: number;
    kilometrajeActual: number;
    fechaHoraIngreso?: string;
    /**
     * `NivelCombustible`, `MotivoVisita`, `DescripcionProblema` y `FechaEstimadaEntrega` son
     * `NOT NULL` en la tabla (corregido en la revisión general en vivo).
     */
    nivelCombustible: string;
    motivoVisita: string;
    descripcionProblema: string;
    fechaEstimadaEntrega: string;
    observaciones?: string | null;
    accesorios?: { descripcion: string }[];
    danios?: { descripcion: string; zona?: string }[];
    kilometrajeConfirmado?: boolean;
}

/** El último kilometraje conocido, para poder advertir antes de guardar (criterio 4). */
export interface UltimoKilometraje {
    vehiculoId: number;
    /** `null` si el vehículo nunca tuvo kilometraje: ahí no hay nada con qué comparar. */
    ultimoKilometraje: number | null;
}

export interface FiltrosDeRecepciones {
    clienteId?: number;
    vehiculoId?: number;
    desde?: string;
    hasta?: string;
}

/** Órdenes que entiende `sp_Recepciones_Listar` (#292). */
export type OrdenDeRecepciones = 'fecha' | 'fecha_desc' | 'cliente' | 'cliente_desc';

/** Filtros de la grilla lazy de recepciones (#292): búsqueda, orden y página, resueltos en la base. */
export interface FiltrosDeRecepcionesPaginados extends FiltrosDeRecepciones {
    busqueda?: string;
    pagina?: number;
    tamanioPagina?: number;
    orden?: OrdenDeRecepciones;
}

/** Página devuelta por `GET /recepciones` cuando se pide paginada: la grilla pagina contra el servidor. */
export interface PaginaDeRecepciones {
    items: Recepcion[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

/* ------------------------------------------------------------------
   Diagnósticos (#55 a #59). Tabla `Diagnosticos` más tres puentes.

   **Los criterios 2 y 3 piden precios que el esquema no guarda.**
   `ServiciosXDiagnosticos` sólo tiene `DiagnosticoID` y `ServicioID`;
   `RepuestosXDiagnosticos` agrega `Cantidad` y nada más. El esquema
   pone los precios en la **cotización** (#60), que es la que los
   congela.

   Así que `precioVigente` **no está guardado**: se calcula del
   catálogo en cada lectura. Si el catálogo cambia, ese número cambia
   con él — el precio que no se mueve es el de la cotización y el de
   la orden (#47).
   ------------------------------------------------------------------ */

/** Un servicio requerido. **Sin cantidad**: la tabla puente no la tiene. */
export interface ServicioDelDiagnostico {
    id: number;
    nombre: string;
    codigoInterno: string;
    /** Del catálogo, no guardado. Ver el comentario del bloque. */
    precioVigente: number;
}

/** Un repuesto necesario. **Con cantidad** —la tabla la tiene— y con su existencia. */
export interface RepuestoDelDiagnostico {
    id: number;
    nombre: string;
    codigoInterno: string;
    cantidad: number;
    /** Del catálogo, no guardado. */
    precioVigente: number;
    /**
     * Criterio 3. **Suma de todas las bodegas**: `ExistenciasProductos` la guarda por bodega, y
     * elegir una escondería el resto.
     */
    existenciaDisponible: number;
}

/** Un mecánico asignado (criterio 4). El responsable siempre está en la lista. */
export interface MecanicoDelDiagnostico {
    id: number;
    nombre: string;
    puesto: string | null;
}

export interface Diagnostico {
    id: number;
    /** El diagnóstico cuelga de la **recepción**, no del vehículo directo. */
    recepcionId: number;
    codigoRecepcion: string;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    empleadoResponsableId: number;
    empleadoResponsableNombre: string | null;
    /** ISO 8601 con `Z`. */
    fechaHora: string | null;
    problemasEncontrados: string | null;
    pruebasRealizadas: string | null;
    posiblesCausas: string | null;
    recomendaciones: string | null;
    manoObraEstimadaHoras: number | null;
    /** Texto: `'1 día'`, `'2 a 3 horas'`. No un número de minutos. */
    tiempoEstimadoReparacion: string | null;
    /**
     * **La única columna de dinero del diagnóstico.** Es un estimado que la pantalla propone
     * sumando los precios vigentes; el precio congelado lo pone la cotización (#60).
     */
    costoEstimado: number | null;
    estadoDiagnosticoId: number;
    estado: string | null;
    servicios: ServicioDelDiagnostico[];
    repuestos: RepuestoDelDiagnostico[];
    mecanicos: MecanicoDelDiagnostico[];
}

/**
 * Lo que viaja al crear. **Sin `estadoDiagnosticoId`**: el criterio 5 dice que nace en
 * `'Pendiente'` y mandarlo responde 400.
 *
 * Las líneas no llevan precio porque las tablas puente no lo tienen.
 */
export interface DiagnosticoNuevo {
    recepcionId: number;
    empleadoResponsableId: number;
    problemasEncontrados: string;
    fechaHora?: string;
    pruebasRealizadas?: string | null;
    posiblesCausas?: string | null;
    recomendaciones?: string | null;
    manoObraEstimadaHoras?: number | null;
    tiempoEstimadoReparacion?: string | null;
    costoEstimado?: number | null;
    servicios?: { servicioId: number }[];
    repuestos?: { productoId: number; cantidad: number }[];
    mecanicos?: { empleadoId: number }[];
}

export interface FiltrosDeDiagnosticos {
    recepcionId?: number;
    estadoDiagnosticoId?: number;
    vehiculoId?: number;
    desde?: string;
    hasta?: string;
    /**
     * El mecánico (#59, criterio 2). Filtra por **el responsable o cualquiera de los asignados**: si
     * sólo mirara al responsable, «los diagnósticos de Ana» dejaría afuera los que Ana trabajó sin ser
     * la responsable — y el criterio 4 del #55 existe justamente porque puede haber varios.
     */
    empleadoId?: number;
}

/** Órdenes que entiende `sp_Diagnosticos_Listar` (#292). */
export type OrdenDeDiagnosticos = 'fecha' | 'fecha_desc' | 'cliente' | 'cliente_desc' | 'estado' | 'estado_desc';

/** Filtros de la grilla lazy de diagnósticos (#292): búsqueda, orden y página, resueltos en la base. */
export interface FiltrosDeDiagnosticosPaginados extends FiltrosDeDiagnosticos {
    busqueda?: string;
    pagina?: number;
    tamanioPagina?: number;
    orden?: OrdenDeDiagnosticos;
}

/** Página devuelta por `GET /diagnosticos` cuando se pide paginada: la grilla pagina contra el servidor. */
export interface PaginaDeDiagnosticos {
    items: Diagnostico[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

/**
 * Lo que acepta el PATCH general de un diagnóstico (#56). **Sin `estadoDiagnosticoId`**: el estado
 * tiene su propio método, que es el que valida la máquina de estados.
 *
 * **Las tres listas son `undefined` o completas**, no incrementales: mandarlas reemplaza la lista
 * entera y `[]` la vacía. Ausentes las dejan como están — sin esa distinción no habría forma de
 * quitar el último repuesto.
 */
export interface CambiosDeDiagnostico {
    empleadoResponsableId?: number;
    problemasEncontrados?: string;
    pruebasRealizadas?: string;
    posiblesCausas?: string;
    recomendaciones?: string;
    manoObraEstimadaHoras?: number;
    tiempoEstimadoReparacion?: string;
    costoEstimado?: number;
    servicios?: { servicioId: number }[];
    repuestos?: { productoId: number; cantidad: number }[];
    mecanicos?: { empleadoId: number }[];
}

/**
 * Un evento del historial de un diagnóstico (#56, criterio 4).
 *
 * **Sale de `Bitacoras`, no de `Diagnosticos`**: la tabla no tiene columnas de «quién cambió el
 * estado» ni «cuándo». `Cotizaciones` sí las tiene, así que el esquema lo previó para una y no para la
 * otra.
 */
export interface EventoDeDiagnostico {
    id: number;
    fecha: string | null;
    accion: string | null;
    descripcion: string | null;
    usuarioId: number;
    usuarioNombre: string | null;
}

/* ------------------------------------------------------------------
   Cotizaciones (#60 a #64)
   ------------------------------------------------------------------ */

/**
 * Una línea de mano de obra de la cotización.
 *
 * `costoManoObra` es el **total de la línea**, no el precio por hora: así se llama la columna en la
 * base y así lo suma el subtotal.
 *
 * `aprobado` lo resuelve el #62. Hoy nace en `false` y **un `false` no distingue «rechazada» de
 * «sin resolver»**: la columna es `bit NOT NULL`. Para saberlo hay que mirar el estado de la
 * cotización.
 */
export interface ServicioDeCotizacion {
    id: number;
    servicioId: number;
    nombre: string | null;
    codigoInterno: string | null;
    horasManoObra: number | null;
    costoManoObra: number | null;
    aprobado: boolean;
}

export interface RepuestoDeCotizacion {
    id: number;
    productoId: number;
    nombre: string | null;
    codigoInterno: string | null;
    cantidad: number | null;
    precioUnitario: number | null;
    aprobado: boolean;
}

/** La cotización con sus totales calculados y sus dos listas (criterio 2 del #60). */
export interface Cotizaciones {
    id: number;
    codigo: string;
    diagnosticoId: number;
    codigoRecepcion: string;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    fechaEmision: string | null;
    fechaVencimiento: string | null;
    subtotal: number | null;
    impuestos: number | null;
    descuentos: number | null;
    total: number | null;
    condiciones: string | null;
    estadoCotizacionId: number;
    estado: string | null;
    usuarioResuelveId: number | null;
    usuarioResuelveNombre: string | null;
    fechaResolucion: string | null;
    /** Vencida **de hecho**: la fecha pasó y el estado sigue en `'Pendiente'` o `'Enviada'`. */
    estaVencida: boolean;
    servicios: ServicioDeCotizacion[];
    repuestos: RepuestoDeCotizacion[];
}

/** Una línea de mano de obra que se manda al guardar. El precio va **congelado** en el cuerpo. */
export interface ServicioDeCotizacionNuevo {
    servicioId: number;
    horasManoObra: number;
    costoManoObra: number;
}

export interface RepuestoDeCotizacionNuevo {
    productoId: number;
    cantidad: number;
    precioUnitario: number;
}

/**
 * El alta (#60).
 *
 * **Sin subtotal, impuestos ni total**: los calcula el procedimiento a partir de las líneas. La API
 * rechaza el cuerpo con un 400 si vienen, así que la pantalla los muestra pero no los manda.
 *
 * **Sin cliente ni vehículo**: salen del diagnóstico.
 */
export interface CotizacionNueva {
    diagnosticoId: number;
    fechaVencimiento?: string;
    condiciones?: string;
    /** En **monto**, no en porcentaje: así es la columna. El límite configurado sí es porcentaje. */
    descuentos?: number;
    servicios?: ServicioDeCotizacionNuevo[];
    repuestos?: RepuestoDeCotizacionNuevo[];
}

/** Un servicio propuesto por la precarga, con el precio del catálogo **todavía sin congelar**. */
export interface ServicioPrecargado {
    servicioId: number;
    nombre: string;
    codigoInterno: string;
    /** Las horas del diagnóstico repartidas entre sus servicios. Una sugerencia editable. */
    horasSugeridas: number | null;
    precioCatalogo: number | null;
    porcentajeImpuesto: number | null;
}

export interface RepuestoPrecargado {
    productoId: number;
    nombre: string;
    codigoInterno: string;
    cantidad: number | null;
    precioCatalogo: number | null;
    porcentajeImpuesto: number | null;
    existenciaDisponible: number | null;
}

/** Lo que la pantalla necesita para armar la cotización antes de guardarla (criterio 1 del #60). */
export interface PrecargaDeCotizacion {
    diagnosticoId: number;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    codigoRecepcion: string;
    problemasEncontrados: string | null;
    recomendaciones: string | null;
    manoObraEstimadaHoras: number | null;
    costoEstimado: number | null;
    /** El límite vigente, para avisar **antes** de mandar el descuento. */
    limiteDescuentos: number | null;
    servicios: ServicioPrecargado[];
    repuestos: RepuestoPrecargado[];
}

export interface FiltrosDeCotizaciones {
    diagnosticoId?: number;
    clienteId?: number;
    vehiculoId?: number;
    estadoCotizacionId?: number;
    desde?: string;
    hasta?: string;
}

/**
 * Los cambios del #61. **Todos opcionales**: `undefined` conserva lo que está.
 *
 * Las dos listas siguen la convención del #56: ausente deja la lista como está y `[]` la vacía.
 * Sin esa distinción, mandar sólo el descuento borraría el detalle.
 *
 * **Sin totales** —los recalcula el servidor— y **sin estado**: el envío tiene su propio endpoint y
 * la resolución es del #62.
 */
export interface CambiosDeCotizacion {
    fechaVencimiento?: string;
    /** `''` limpia las condiciones; ausente las conserva. */
    condiciones?: string;
    descuentos?: number;
    servicios?: ServicioDeCotizacionNuevo[];
    repuestos?: RepuestoDeCotizacionNuevo[];
}

/** Las tres operaciones del #62. */
export type TipoDeResolucion = 'total' | 'parcial' | 'rechazo';

/**
 * La resolución del #62.
 *
 * **Las listas son identificadores de línea** (`ServicioDeCotizacion.id`), no de servicio ni de
 * producto: la misma cotización puede tener dos líneas del mismo repuesto.
 */
export interface ResolucionDeCotizacion {
    tipo: TipoDeResolucion;
    /** Sólo se leen en `'parcial'`. */
    servicios?: number[];
    repuestos?: number[];
    /** Obligatorio en `'rechazo'` (criterio 3). */
    motivo?: string;
    /**
     * Criterio 4: `true` cuando el usuario ya vio la advertencia de vencimiento y decidió seguir.
     * **La advertencia no rechaza**; sin esta marca la API se niega, y con ella continúa.
     */
    confirmaVencida?: boolean;
}

/* ------------------------------------------------------------------
   Órdenes de trabajo (#65 y #63)
   ------------------------------------------------------------------ */

/**
 * Una línea de mano de obra de la orden.
 *
 * **`cantidad` y `precioUnitario`**, no «horas» y «costo»: así se llaman las columnas de
 * `ServiciosXOrdenesTrabajo`. La diferencia con `ServiciosXCotizaciones` —que guarda `HorasManoObra` y
 * `CostoManoObra`— es la que obliga al #63 a mapear en vez de copiar.
 */
export interface ServicioDeOrden {
    id: number;
    servicioId: number;
    nombre: string | null;
    codigoInterno: string | null;
    cantidad: number | null;
    precioUnitario: number | null;
}

export interface RepuestoDeOrden {
    id: number;
    productoId: number;
    nombre: string | null;
    codigoInterno: string | null;
    cantidad: number | null;
    precioUnitario: number | null;
    /** #68, criterio 2: la existencia **sumada entre bodegas** al momento de la consulta. */
    existencia: number | null;

    /** #70: la existencia **sumada entre bodegas**, para verla antes y después del consumo. */
    existencia: number | null;
    existenciaMinima: number | null;
    /**
     * **La alerta del criterio 5 del #70**, que hoy **no se persiste**: no hay tabla de alertas
     * —`Notificaciones` es del #118/#119 y el mínimo es el #91—, así que la señal viaja en la respuesta
     * y la pantalla la muestra. Cuando el #91 exista, el dato ya sale de la API.
     */
    bajoMinimo: boolean;
    /**
     * #70 §2.e: la marca que el esquema no tiene. Se **deriva** de que ya exista un movimiento de «uso
     * en orden de trabajo» con el código de la orden, así que consumir dos veces no descuenta dos veces.
     */
    consumido: boolean;
}

/**
 * Un evento del historial de estados (criterio 4 del #65).
 *
 * **Sale de `HistorialEstadosOrdenesTrabajo`**, una tabla propia — a diferencia de los diagnósticos
 * (#56) y las cotizaciones (#61), donde el «quién y cuándo» hay que leerlo de `Bitacoras` porque el
 * esquema no previó columnas.
 */
export interface EventoDeOrden {
    id: number;
    estadoOrdenId: number;
    estado: string | null;
    usuarioId: number;
    usuarioNombre: string | null;
    fechaHora: string | null;
    observaciones: string | null;
}

/** Los ocho campos del criterio 1 del #65, con el texto resuelto y las tres listas. */
export interface OrdenDeTrabajo {
    id: number;
    codigo: string;
    /** Nullable en el tipo **por diseño**, aunque la columna sea `NOT NULL` hoy (§2.a del #65). */
    cotizacionId: number | null;
    codigoCotizacion: string | null;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    fechaApertura: string | null;
    fechaEstimadaEntrega: string | null;
    prioridad: string;
    estadoOrdenId: number;
    estado: string | null;
    observaciones: string | null;
    /**
     * #69, criterio 4. **No es una columna**: la API lo calcula sumando servicios, repuestos **y la
     * mano de obra**. La misma fórmula está en el historial del cliente (#43) y del vehículo (#47).
     * `null` cuando no hay nada que sumar — que no es lo mismo que `0`.
     */
    total: number | null;
    /** El desglose de la mano de obra, que es lo que hace revisable el total. */
    totalManoObra: number | null;
    /**
     * #72, criterio 3. **La calcula la base**: una orden sin fecha estimada no está atrasada, y las
     * finalizadas, facturadas, entregadas y canceladas tampoco. El «hoy» es el del servidor.
     */
    estaAtrasada: boolean;
    servicios: ServicioDeOrden[];
    repuestos: RepuestoDeOrden[];
    /**
     * La asignación (#67) **y su actividad** (#69): el esquema las puso en la misma fila; incluye las
     * retiradas. El #72 los muestra como chips en la grilla y filtra por ellos.
     */
    mecanicos: MecanicoDeOrden[];
    historial: EventoDeOrden[];
}

/**
 * Un mecánico asignado a la orden (#67).
 *
 * Los campos de actividad son de la **misma fila** y los llena el #69; acá viajan porque el criterio 3
 * necesita saber si hay actividad registrada antes de quitar a alguien.
 *
 * `estadoActividad === 'Retirado'` es una asignación que se quitó **conservando las horas** (§2.c del
 * #67): no cuenta como asignación vigente, pero su costo sigue siendo de la orden.

 * La asignación de un mecánico a la orden **con su actividad**.
 *
 * §2.a del #69: registrar actividad **actualiza** esta fila en vez de agregar otra, así que un mecánico
 * tiene **una** actividad por orden. Varias jornadas por mecánico pedirían una tabla de detalle.
 */
export interface MecanicoDeOrden {
    id: number;
    empleadoId: number;
    nombre: string;
    puesto: string | null;
    actividad: string | null;
    fechaInicio: string | null;
    fechaFin: string | null;
    horasTrabajadas: number | null;
    costoHora: number | null;
    /** `'Pendiente'`, `'En proceso'` o `'Finalizada'`: la columna es `varchar(20)` sin CHECK. */
    estadoActividad: string | null;
    observaciones: string | null;
    /** `horasTrabajadas * costoHora`, ya resuelto por la base: es lo que entra en el total. */
    costoManoObra: number | null;
}

/** Una fila del desplegable de mecánicos asignables (#67, criterio 1). */
export interface MecanicoAsignable {
    empleadoId: number;
    nombre: string;
    puesto: string | null;
    asignado: boolean;
}

/** Una opción del desplegable de servicios (#68, criterio 1). */
export interface OpcionDeServicioDeOrden {
    servicioId: number;
    codigoInterno: string | null;
    nombre: string;
    precio: number | null;
}

/** Una opción del desplegable de repuestos, **con su existencia** (#68, criterio 2). */
export interface OpcionDeProductoDeOrden {
    productoId: number;
    codigoInterno: string | null;
    nombre: string;
    precio: number | null;
    /** Sumada entre bodegas (§2.b del #68): el desglose por bodega es del #89. */
    existencia: number | null;
}

export interface CatalogoDeLineasDeOrden {
    servicios: OpcionDeServicioDeOrden[];
    productos: OpcionDeProductoDeOrden[];
}

/** Lo que la pantalla manda para agregar una línea. **Sin precio**: lo pone el servidor (criterio 3). */
export interface LineaDeServicioNueva {
    servicioId: number;
    cantidad: number;
}

export interface LineaDeRepuestoNueva {
    productoId: number;
    cantidad: number;
}

/** Lo que la pantalla manda para registrar actividad (#69, criterio 1). */
export interface ActividadDeOrden {
    empleadoId: number;
    actividadRealizada: string;
    fechaInicio?: string;
    fechaFin?: string;
    horasTrabajadas: number;
    costoHora: number;
    estadoActividad?: string;
    observaciones?: string;
}

/** Un mecánico como lo muestra la grilla del #72: sólo lo que el chip necesita. */
export interface MecanicoAsignadoALaOrden {
    empleadoId: number;
    nombre: string;
    puesto: string | null;
}

export interface LineaDeOrdenNueva {
    /** Uno de los dos según la lista. */
    servicioId?: number;
    productoId?: number;
    cantidad: number;
    precioUnitario: number;
}

/**
 * El alta del #65.
 *
 * **Sin cliente** —se deriva del vehículo—, **sin estado** —nace en `'Registrada'`— y **sin código**
 * —el consecutivo lo genera el procedimiento—.
 */
export interface OrdenDeTrabajoNueva {
    vehiculoId: number;
    /** Obligatoria por criterio 3, **nullable en la base**: la regla es de aplicación. */
    fechaEstimadaEntrega: string;
    /** `'Baja'`, `'Media'` o `'Alta'`, exactos: la columna tiene un CHECK. */
    prioridad: string;
    /** Opcional por diseño; hoy la API la exige porque la columna es `NOT NULL`. */
    cotizacionId?: number;
    observaciones?: string;
    servicios?: { servicioId: number; cantidad: number; precioUnitario: number }[];
    repuestos?: { productoId: number; cantidad: number; precioUnitario: number }[];
}

/** Un estado del catálogo de órdenes (#71). **Sale del servidor**: los ids arrancan en 1002. */
export interface EstadoDeOrden {
    estadoOrdenId: number;
    nombre: string;
    activo: boolean;
}

/**
 * Una fila del historial con **el estado anterior derivado** (#71, criterio 4).
 *
 * `estadoAnterior` es `null` en la primera fila: el `'Registrada'` que escribe el #65 no viene de
 * ningún estado.
 */
export interface CambioDeEstadoDeOrden {
    id: number;
    estadoOrdenId: number;
    estado: string | null;
    estadoAnterior: string | null;
    usuarioId: number;
    usuarioNombre: string | null;
    fechaHora: string | null;
    observaciones: string | null;
}

/** Lo que la pantalla manda para cambiar el estado (#71). La observación es **obligatoria**. */
export interface CambioDeEstadoDeOrdenNuevo {
    estadoOrdenId: number;
    observaciones: string;
}

/** Una entrega registrada (#76). */
export interface EntregaDeVehiculo {
    id: number;
    ordenTrabajoId: number;
    codigoOrden: string;
    clienteNombre: string;
    placa: string;
    kilometrajeSalida: number | null;
    fechaHoraEntrega: string | null;
    personaRecibe: string | null;
    observaciones: string | null;
    recomendaciones: string | null;
    proximaFechaServicio: string | null;
    estadoPagoId: number;
    estadoPago: string | null;
    aceptacionCliente: boolean;
}

/**
 * Lo que el formulario de entrega necesita **antes** de abrirse (#76, criterio 1).
 *
 * `kilometrajeIngreso` es contra lo que el criterio 2 valida: con el campo libre, el usuario descubriría
 * el rechazo después de llenar once campos.
 *
 * `plazoGarantiaDias` **se muestra y no se registra**: la garantía es el #114.
 */
export interface ContextoDeEntrega {
    ordenTrabajoId: number;
    codigoOrden: string;
    estado: string | null;
    placa: string;
    kilometrajeIngreso: number | null;
    /** `'recepcion'` o `'vehiculo'`: la pantalla dice de dónde salió el número. */
    origenKilometraje: string;
    plazoGarantiaDias: number | null;
    yaTieneEntrega: boolean;
    estadosPago: { estadoPagoId: number; nombre: string }[];
}

/**
 * Lo que la pantalla manda para registrar la entrega (#76).
 *
 * `trabajosConfirmados` **no es un dato que se guarde**: no hay columna. Es una condición de la
 * operación, como el `kilometrajeConfirmado` del #53.
 */
export interface EntregaNueva {
    kilometrajeSalida: number;
    personaRecibe: string;
    estadoPagoId: number;
    aceptacionCliente: boolean;
    trabajosConfirmados: boolean;
    fechaHoraEntrega?: string;
    observaciones?: string;
    recomendaciones?: string;
    proximaFechaServicio?: string;
}

/**
 * Un requisito pendiente de la orden (#77).
 *
 * La lista es **la misma** que bloquea la entrega normal: dos definiciones distintas de «pendiente»
 * dejarían un hueco por el que se cuela una entrega sin autorizar.
 */
export interface PendienteDeOrden {
    clave: string;
    detalle: string;
}

/** Lo que la pantalla manda para autorizar la entrega con pendientes (#77). */
export interface AutorizacionDeEntrega extends EntregaNueva {
    /** Criterio 3: obligatorio. **Su único registro es la bitácora**: no hay columna. */
    motivoAutorizacion: string;
}

export interface FiltrosDeOrdenes {
    clienteId?: number;
    vehiculoId?: number;
    cotizacionId?: number;
    estadoOrdenId?: number;
    prioridad?: string;
    /** Días del taller (`2026-08-20`), no instantes: la API traduce el borde a UTC (§2.b del #72). */
    desde?: string;
    hasta?: string;
    /** #72: el mecánico **asignado**. Es también el filtro del atajo «mis órdenes». */
    empleadoId?: number;
}

/** Órdenes (de ordenamiento) que entiende `sp_OrdenesTrabajo_Listar` (#292). */
export type OrdenDeOrdenes = 'fecha' | 'fecha_desc' | 'cliente' | 'cliente_desc' | 'estado' | 'estado_desc';

/** Filtros de la grilla lazy de órdenes de trabajo (#292): búsqueda, orden y página, resueltos en la base. */
export interface FiltrosDeOrdenesPaginados extends FiltrosDeOrdenes {
    busqueda?: string;
    pagina?: number;
    tamanioPagina?: number;
    orden?: OrdenDeOrdenes;
}

/** Página devuelta por `GET /ordenes` cuando se pide paginada: la grilla pagina contra el servidor. */
export interface PaginaDeOrdenes {
    items: OrdenDeTrabajo[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

/**
 * La conversión del #63.
 *
 * **Nada del contenido de la orden viaja acá**: los servicios y los repuestos salen de la cotización
 * —sólo los aprobados— y el cliente y el vehículo también. Lo único que se pide es lo que la
 * cotización **no tiene**: prioridad y fecha de entrega.
 */
export interface ConversionEnOrden {
    /** Obligatoria, aunque la columna sea nullable: es el criterio 3 del #65 y es la misma tabla. */
    fechaEstimadaEntrega: string;
    /** `'Baja'`, `'Media'` o `'Alta'`. Si no viene, la API pone `'Media'`. */
    prioridad?: string;
    observaciones?: string;
}

/* ============================================================
   Proveedores, compras, ventas, facturas, pagos, garantias y
   notificaciones (#94 al #120)
   ============================================================ */

/**
 * Un proveedor (#94, criterio 1).
 *
 * **El contacto principal viene con el proveedor**, no en una llamada aparte: el criterio 1 lo pide
 * como un dato más. `ContactosProveedor` existe en la base —los documentos del #94 y del #95 dicen que
 * no— pero **no tiene `EsPrincipal`**, así que «principal» es el contacto de menor id: el primero que
 * se cargó.
 */
export interface Proveedor {
    id: number;
    tipoIdentificacionId: number;
    identificacion: string;
    razonSocial: string;
    telefono: string | null;
    correo: string | null;
    direccion: string | null;
    condicionesPago: string | null;
    activo: boolean;
    /** Criterio 5. Hoy siempre `false`: `Compras` está vacía hasta el #97. */
    tieneCompras: boolean;
    compras: number;
    contactoPrincipalId: number | null;
    contactoPrincipal: string | null;
    contactoPrincipalCargo: string | null;
    contactoPrincipalTelefono: string | null;
    contactoPrincipalCorreo: string | null;
    contactos: number;
}

export interface ProveedorNuevo {
    identificacion: string;
    razonSocial: string;
    tipoIdentificacionId: number;
    telefono?: string;
    correo?: string;
    direccion?: string;
    condicionesPago?: string;
    /** Vacío **quita** el contacto: `Nombre` es `NOT NULL`, así que no hay «vaciarlo». */
    contactoNombre?: string;
    contactoCargo?: string;
    contactoTelefono?: string;
    contactoCorreo?: string;
}

/** Un producto suministrado por un proveedor (#95, criterio 1). */
export interface ProductoDelProveedor {
    productoId: number;
    proveedorId: number;
    /** Costo de referencia. Se corrige con su propio endpoint, sin borrar la asociación (§2.b). */
    precioCompra: number;
    producto: string;
    codigoInterno: string;
    precioVenta: number;
    activo: boolean;
}

/**
 * Un contacto del proveedor (#95, criterio 2).
 *
 * `esPrincipal` es **derivado**: `ContactosProveedor` no tiene la columna, así que el principal es el
 * de menor id — el primero que se cargó.
 */
export interface ContactoDelProveedor {
    id: number;
    proveedorId: number;
    nombre: string;
    cargo: string | null;
    telefono: string | null;
    correo: string | null;
    esPrincipal: boolean;
}

export interface ContactoNuevo {
    nombre: string;
    cargo?: string;
    telefono?: string;
    correo?: string;
}

/** Una compra del proveedor (#96, criterio 1). */
export interface CompraDelProveedor {
    id: number;
    codigo: string;
    numeroFacturaProveedor: string | null;
    fecha: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estadoId: number | null;
    estado: string | null;
    /** Antigüedad en días. **Contexto, no veredicto**: el sistema no dice si venció. */
    diasDesdeLaCompra: number;
}

export interface PaginaDeCompras {
    total: number;
    pagina: number;
    tamanioPagina: number;
    compras: CompraDelProveedor[];
}

/** Los saldos del proveedor (#96, criterio 2). **El total lo suma la base**, no el front. */
export interface SaldosDelProveedor {
    totalAdeudado: number;
    comprasConSaldo: number;
    /** Texto libre, sin interpretar. */
    condicionesPago: string | null;
    detalle: CompraDelProveedor[];
}

export interface FiltrosDeComprasDeProveedor {
    estadoCompraId?: number;
    /** Días del taller (`2026-08-20`). */
    desde?: string;
    hasta?: string;
    soloConSaldo?: boolean;
    pagina?: number;
    tamanioPagina?: number;
}

/** Una línea de la compra (#97). El costo queda **congelado** al registrar (§2.c). */
export interface LineaDeCompra {
    id: number;
    productoId: number;
    producto: string;
    codigoInterno: string;
    cantidad: number;
    costoUnitario: number;
    importe: number;
}

/** Un pago de la compra (#97). **Acá vive la forma de pago**, no en la cabecera. */
export interface PagoDeCompra {
    id: number;
    monto: number;
    formaPagoId: number;
    formaPago: string | null;
    numeroReferencia: string | null;
    fechaHora: string | null;
    observaciones: string | null;
}

export type ModalidadDeCompra = 'contado' | 'credito' | 'parcial';

export interface Compra {
    id: number;
    codigo: string;
    proveedorId: number;
    proveedor: string;
    numFacturaProveedor: string | null;
    fecha: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estadoId: number | null;
    estado: string | null;
    usuarioId: number;
    usuario: string | null;
    /** **Derivada del saldo**, no almacenada. */
    modalidad: ModalidadDeCompra;
    totalPagado: number;
    /** Criterio 4 del #100. **Lo calcula la base**, y una anulada con saldo no se marca. */
    tieneSaldo: boolean;
    lineas: LineaDeCompra[];
    pagos: PagoDeCompra[];
}

export interface LineaDeCompraNueva {
    productoId: number;
    cantidad: number;
    costoUnitario: number;
}

export interface CompraNueva {
    proveedorId: number;
    lineas: LineaDeCompraNueva[];
    numFacturaProveedor?: string;
    /** Día del taller. La API lo normaliza a UTC. */
    fecha?: string;
    /** **Porcentajes**, no montos: el procedimiento calcula los importes. */
    impuestos?: number;
    descuentos?: number;
    modalidad?: ModalidadDeCompra;
    montoAbonado?: number;
    formaPagoId?: number;
    numeroReferencia?: string;
}

export interface FiltrosDeCompras {
    proveedorId?: number;
    estadoCompraId?: number;
    /** Días del taller (`2026-08-20`). */
    desde?: string;
    hasta?: string;
    soloConSaldo?: boolean;
    pagina?: number;
    tamanioPagina?: number;
}

export interface PaginaDeComprasLista {
    total: number;
    pagina: number;
    tamanioPagina: number;
    compras: Compra[];
}

export interface EstadoDeCompra {
    estadoCompraId: number;
    nombre: string;
}

/** Catálogo **compartido** con ventas (#101) y pagos (#111). Los ids vienen del servidor (§11.5). */
export interface FormaDePago {
    formaPagoId: number;
    nombre: string;
}

/** Una línea de la venta (#101). El precio **se conserva** al registrar. */
export interface LineaDeVenta {
    id: number;
    productoId: number;
    producto: string;
    codigoInterno: string;
    cantidad: number;
    precioUnitario: number;
    /** Monto, no porcentaje. `DetallesVentas.Descuentos` existe por línea. */
    descuentos: number;
    importe: number;
}

export interface Venta {
    id: number;
    codigo: string;
    clienteId: number;
    cliente: string;
    ordenTrabajoId: number | null;
    ordenTrabajo: string | null;
    empleadoVendedorId: number;
    vendedor: string | null;
    empleadoCajeroId: number | null;
    cajero: string | null;
    fechaHora: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    formaPagoId: number;
    formaPago: string | null;
    estadoId: number;
    estado: string | null;
    /** Criterio 4 del #105: la marca con la que la pantalla la diferencia. */
    estaAnulada: boolean;
    lineas: LineaDeVenta[];
}

export interface FiltrosDeVentas {
    clienteId?: number;
    vendedorId?: number;
    estadoVentaId?: number;
    /** Días del taller (`2026-08-20`). */
    desde?: string;
    hasta?: string;
    pagina?: number;
    tamanioPagina?: number;
}

export interface PaginaDeVentas {
    total: number;
    pagina: number;
    tamanioPagina: number;
    ventas: Venta[];
}

export interface LineaDeVentaNueva {
    productoId: number;
    cantidad: number;
    precioUnitario: number;
    descuentos?: number;
}

export interface VentaNueva {
    lineas: LineaDeVentaNueva[];
    empleadoVendedorId: number;
    formaPagoId: number;
    /** Omitido, la venta va al cliente genérico de contado. */
    clienteId?: number;
    ordenTrabajoId?: number;
    empleadoCajeroId?: number;
    fechaHora?: string;
    /** Porcentaje. Omitido, el de la configuración. */
    impuestos?: number;
    bodegaId?: number;
    /** Obligatorio **sólo** si la venta deja una existencia bajo cero y hay autorización. */
    motivoAutorizacion?: string;
}

export interface EstadoDeVenta {
    estadoVentaId: number;
    nombre: string;
}

/** Lo que la pantalla necesita del servidor: el límite, el impuesto y el cliente genérico. */
export interface ConfiguracionDeVentas {
    limiteDescuentos: number;
    porcentajeImpuestoDefault: number;
    moneda: string;
    clienteContadoId: number | null;
}

/** La factura generada desde una venta (#102). La escribe el escritor único del módulo de facturación. */
export interface FacturaDeVenta {
    id: number;
    codigo: string;
    clienteId: number;
    cliente: string;
    ventaId: number | null;
    venta: string | null;
    ordenTrabajoId: number | null;
    fechaHora: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    /** Nace igual al total: el cobro es el #111. */
    saldoPendiente: number;
    estadoId: number;
    estado: string | null;
    productos: { id: number; productoId: number; producto: string; codigoInterno: string; cantidad: number; precioUnitario: number; importe: number }[];
    servicios: { id: number; servicioId: number; servicio: string; cantidad: number; precioUnitario: number; importe: number }[];
}

/** Una devolución de venta (#103). **Sin cantidad propia**: la tabla no la tiene. */
export interface DevolucionDeVenta {
    id: number;
    detalleVentaId: number;
    productoId: number;
    producto: string;
    /** La de la línea de venta: se devuelve completa. */
    cantidad: number;
    precioUnitario: number;
    motivo: string | null;
    fecha: string | null;
    usuarioId: number;
    usuario: string | null;
}

export interface DevolucionNueva {
    detalleVentaId: number;
    motivo: string;
    /** No se guarda: sólo valida el criterio 2. Hoy la pantalla no la manda. */
    cantidad?: number;
    bodegaId?: number;
}

/** El motivo de la anulación de una venta (#104). **Leído de la bitácora**: no hay columna propia. */
export interface MotivoDeAnulacion {
    bitacoraId: number;
    usuarioId: number;
    usuario: string | null;
    fechaHora: string | null;
    descripcion: string | null;
    motivo: string | null;
}

/** Una línea de la factura (#106). El precio **se copia** al emitir (criterio 4). */
export interface LineaDeFactura {
    id: number;
    referenciaId: number;
    nombre: string;
    codigoInterno: string | null;
    cantidad: number;
    precioUnitario: number;
    importe: number;
}

export interface Factura {
    id: number;
    codigo: string;
    clienteId: number;
    cliente: string;
    ordenTrabajoId: number | null;
    ordenTrabajo: string | null;
    ventaId: number | null;
    venta: string | null;
    fechaHora: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estadoId: number;
    estado: string | null;
    usuarioEmiteId: number;
    usuarioEmite: string | null;
    /** Calculado de las dos columnas nullable (#110, criterio 1). */
    origen: string;
    /** #110, criterio 3 — la mitad computable: «vencida» no lo es. */
    tieneSaldo: boolean;
    diasDesdeEmision: number;
    productos: LineaDeFactura[];
    servicios: LineaDeFactura[];
    /** #110, criterio 4. */
    pagos: PagoAplicado[];
}

/**
 * Un pago aplicado a una factura (#110, criterio 4).
 *
 * **No se llama `PagoDeFactura`**: ese nombre ya lo usa el historial del cliente (#43) con otra forma,
 * y reusarlo rompería esa pantalla.
 */
export interface PagoAplicado {
    id: number;
    monto: number;
    formaPagoId: number;
    formaPago: string | null;
    numeroReferencia: string | null;
    fechaHora: string | null;
    observaciones: string | null;
    recibio: string | null;
}

/** Una línea del cobro: el combinado son varias (#111, criterio 2). */
export interface LineaDeCobro {
    formaPagoId: number | null;
    monto: number | null;
    numeroReferencia: string;
}

export interface PagoNuevo {
    monto: number;
    formas: { formaPagoId: number; monto: number; numeroReferencia?: string }[];
    fechaHora?: string;
    observaciones?: string;
}

/** Una fila del listado de pagos (#113, criterio 1). */
export interface PagoListado {
    id: number;
    fechaHora: string | null;
    facturaId: number;
    factura: string;
    clienteId: number | null;
    cliente: string | null;
    monto: number;
    formaPagoId: number;
    formaPago: string | null;
    numeroReferencia: string | null;
    usuarioRecibeId: number;
    recibio: string | null;
    observaciones: string | null;
}

/** El arqueo del criterio 3: **de todo el rango filtrado**, no de la página. */
export interface ArqueoPorForma {
    formaPagoId: number;
    formaPago: string;
    monto: number;
    cantidad: number;
}

export interface FiltrosDePagos {
    formaPagoId?: number;
    usuarioId?: number;
    clienteId?: number;
    /** Día del taller (`YYYY-MM-DD`): el procedimiento traduce el límite a UTC. */
    desde?: string;
    hasta?: string;
    pagina?: number;
    tamanioPagina?: number;
}

export interface PaginaDePagos {
    total: number;
    pagina: number;
    tamanioPagina: number;
    pagos: PagoListado[];
    resumen: ArqueoPorForma[];
}

export interface CajeroConPagos {
    usuarioId: number;
    nombre: string;
}

/** El cuadre de una factura (#112): el saldo guardado **y** el calculado. */
export interface CuadreDeFactura {
    facturaId: number;
    codigo: string;
    facturado: number;
    pagado: number;
    saldoAlmacenado: number;
    saldoCalculado: number;
    cantidadPagos: number;
    estado: string | null;
    hayDiscrepancia: boolean;
    aviso: string | null;
}

export interface FiltrosDeFacturas {
    clienteId?: number;
    estadoFacturaId?: number;
    desde?: string;
    hasta?: string;
    soloConSaldo?: boolean;
    pagina?: number;
    tamanioPagina?: number;
}

export interface PaginaDeFacturas {
    total: number;
    pagina: number;
    tamanioPagina: number;
    facturas: Factura[];
}

export interface FacturaNueva {
    clienteId: number;
    productos?: { productoId: number; cantidad: number; precioUnitario: number }[];
    servicios?: { servicioId: number; cantidad: number; precioUnitario: number }[];
    ordenTrabajoId?: number;
    ventaId?: number;
    fechaHora?: string;
    /** **Montos**, no porcentajes. */
    impuestos?: number;
    descuentos?: number;
}

export interface EstadoDeFactura {
    estadoFacturaId: number;
    nombre: string;
}

/** Los datos del taller del criterio 2, desde `ConfiguracionesGenerales`. */
export interface DatosDelTaller {
    nombreTaller: string | null;
    identificacionJuridica: string | null;
    direccion: string | null;
    telefono: string | null;
    correo: string | null;
    moneda: string | null;
    limiteDescuentos: number;
    porcentajeImpuestoDefault: number;
}

/** El motivo de la anulación de una factura (#108). **De la bitácora**: no hay columna. */
export interface MotivoDeAnulacionFactura {
    bitacoraId: number;
    usuarioId: number;
    usuario: string | null;
    fechaHora: string | null;
    descripcion: string | null;
    motivo: string | null;
}

/** La factura lista para imprimir (#109). Sale de **una sola consulta**. */
export interface FacturaParaImpresion {
    id: number;
    codigo: string;
    fechaHora: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estado: string | null;
    /** Criterio 2. */
    estaAnulada: boolean;
    motivoAnulacion: string | null;
    usuarioEmite: string | null;
    cliente: { nombre: string; identificacion: string | null; telefono: string | null; correo: string | null; direccion: string | null };
    taller: { nombre: string | null; identificacion: string | null; direccion: string | null; telefono: string | null; correo: string | null; moneda: string | null; logotipo: string | null };
    origen: { venta: string | null; ordenTrabajo: string | null };
    /** `null` mientras la factura no tenga pagos. */
    formasDePago: string | null;
    servicios: { referenciaId: number; nombre: string; cantidad: number; precioUnitario: number; importe: number }[];
    productos: { referenciaId: number; nombre: string; codigoInterno: string | null; cantidad: number; precioUnitario: number; importe: number }[];
}

/** Los valores ya usados de puesto y especialidad, como sugerencia (§2.d del #73). */
export interface SugerenciasDeEmpleado {
    puestos: string[];
    especialidades: string[];
}

export interface CoberturaDeGarantia {
    id: number;
    nombre: string;
}

export interface EstadoDeGarantia {
    id: number;
    nombre: string;
}

export interface CatalogosDeGarantias {
    coberturas: CoberturaDeGarantia[];
    estados: EstadoDeGarantia[];
    /** `int NULL`: sin plazo configurado, el vencimiento es obligatorio (criterio 4 del #114). */
    plazoGarantiasDefault: number | null;
}

/**
 * Una garantía.
 *
 * Las fechas son **días** (`YYYY-MM-DD`), no instantes: las columnas son `date` y convertirlas de zona
 * las correría un día.
 */
export interface Garantia {
    id: number;
    ordenTrabajoId: number | null;
    ordenTrabajo: string | null;
    ventaId: number | null;
    venta: string | null;
    clienteId: number | null;
    cliente: string | null;
    fechaInicio: string | null;
    fechaVencimiento: string | null;
    condiciones: string | null;
    observaciones: string | null;
    estadoId: number;
    estado: string | null;
    coberturas: CoberturaDeGarantia[];
}

export interface GarantiaNueva {
    fechaInicio: string;
    fechaVencimiento?: string;
    ordenTrabajoId?: number;
    ventaId?: number;
    estadoGarantiaId?: number;
    condiciones?: string;
    observaciones?: string;
    coberturas?: number[];
}

/** Una fila del listado de garantías (#115). */
export interface GarantiaListada {
    id: number;
    documento: string | null;
    ordenTrabajoId: number | null;
    ordenTrabajo: string | null;
    ventaId: number | null;
    venta: string | null;
    clienteId: number | null;
    cliente: string | null;
    vehiculoId: number | null;
    /** **Vacío en las garantías de venta**: no hay vehículo que mostrar. */
    vehiculo: string | null;
    fechaInicio: string | null;
    fechaVencimiento: string | null;
    estadoId: number;
    estadoGuardado: string | null;
    /** `Vigente`, `Por vencer`, `Vencida` o `Anulada`, calculada contra la fecha del taller. */
    vigencia: string;
    diasParaVencer: number;
    estadoDesactualizado: boolean;
    coberturas: string | null;
    condiciones: string | null;
    observaciones: string | null;
}

export interface FiltrosDeGarantias {
    estadoGarantiaId?: number;
    clienteId?: number;
    desde?: string;
    hasta?: string;
    soloPorVencer?: boolean;
    pagina?: number;
    tamanioPagina?: number;
}

export interface PaginaDeGarantias {
    total: number;
    pagina: number;
    tamanioPagina: number;
    /** El umbral de «por vencer» **lo define el procedimiento**, no el front. */
    diasUmbral: number;
    garantias: GarantiaListada[];
}

/** Un reclamo de garantía (#116 y #117). */
export interface ReclamoDeGarantia {
    id: number;
    garantiaId: number;
    /** `datetime2`: **sí** es un instante, al revés que las fechas de la garantía. */
    fechaReclamo: string | null;
    descripcionProblema: string | null;
    resolucion: string | null;
    fechaResolucion: string | null;
    usuarioRegistroId: number;
    registro: string | null;
    estadoId: number;
    estado: string | null;
}

export interface ReclamoNuevo {
    garantiaId: number;
    descripcionProblema: string;
    /** Criterio 2 del #116: la confirmación de que la garantía venció y se registra igual. */
    confirmadoVencida?: boolean;
    fechaReclamo?: string;
}

/** Lo que hace falta —y si se puede— para la orden de garantía (#117, criterio 2). */
export interface ContextoDeOrdenDeGarantia {
    reclamoGarantiaId: number;
    garantiaId: number;
    ordenOrigenId: number | null;
    ordenOrigen: string | null;
    vehiculoId: number | null;
    vehiculo: string | null;
    cotizacionId: number | null;
    clienteId: number | null;
    puedeGenerarOrden: boolean;
}

export interface ResolucionDeReclamoNueva {
    estadoReclamoGarantiaId: number;
    resolucion: string;
    fechaResolucion?: string;
    generarOrden?: boolean;
    observacionesOrden?: string;
}

export interface ResolucionDeReclamo {
    reclamo: ReclamoDeGarantia;
    ordenGenerada: string | null;
    /** Se resolvió, pero la orden no salió. Se muestra, no se esconde. */
    avisoDeOrden: string | null;
}

/* ------------------------------------------------------------------
   Notificaciones (#118 al #120)
   ------------------------------------------------------------------ */

export interface Notificacion {
    id: number;
    tipoId: number;
    tipo: string | null;
    mensaje: string;
    usuarioDestinoId: number;
    /** Con `registroReferenciaId`, arma el destino del criterio 3 del #119. */
    tablaReferencia: string | null;
    registroReferenciaId: number | null;
    fechaGeneracion: string | null;
    leida: boolean;
    enviadaPorCorreo: boolean;
}

export interface PaginaDeNotificaciones {
    total: number;
    pagina: number;
    tamanioPagina: number;
    /** El contador de la campana: **todas** las no leídas, no las de esta página. */
    noLeidas: number;
    notificaciones: Notificacion[];
}

export interface ResultadoDelBarrido {
    generadas: number;
    /** Claves de permiso que el mapa de eventos usa y que no existen o no están asignadas. */
    clavesFaltantes: string[];
}

/* ============================================================
   Categorías de Productos y Unidades de Medida (#84)
   ============================================================ */
export interface CategoriaProducto {
    id: number;
    nombre: string;
    activo: boolean; 
}

export interface CategoriaProductoNuevo {
    nombre: string;
    activo?: boolean;
}

export interface CambiosDeCategoriaProducto {
    nombre: string;
    activo: boolean;
}

export interface UnidadMedida {
    id: number;
    nombre: string;
    abreviatura: string;
    activo: boolean;
}

export interface UnidadMedidaNueva {
    nombre: string;
    abreviatura: string;
    activo?: boolean;
}

export interface CambiosDeUnidadMedida {
    nombre: string;
    abreviatura: string;
    activo: boolean;
}

/* ============================================================
   Marcas y Tipos de Productos, e Impuestos — catálogos de sólo
   lectura que necesitan los formularios de productos y servicios
   (#78/#80/#81/#82/#84/#85).
   ============================================================ */
export interface MarcaProducto {
    id: number;
    nombre: string;
    activo: boolean;
}

export interface TipoProducto {
    id: number;
    nombre: string;
    activo: boolean;
}

export interface Impuesto {
    id: number;
    nombre: string;
    porcentaje: number;
    activo: boolean;
}

/**
 * Los tres reportes con gráfico del #126 (RF-069: "al menos tres reportes deberán incluir
 * gráficos"). Son los únicos tres del catálogo de 21 que tienen pantalla propia en este bloque;
 * el resto queda como deuda declarada (docs/DUDAS-121-136.md, sección #126).
 */
export interface CategoriaDeOrdenes {
    categoria: string;
    cantidad: number;
}

export interface ClienteConVisitas {
    clienteId: number;
    cliente: string;
    visitas: number;
}

export interface VehiculoPorMarcaYModelo {
    marcaId: number;
    marca: string;
    modeloId: number;
    modelo: string;
    cantidadVehiculos: number;
}

/** #127: los dos gráficos del panel (PAN-03) y el indicador de facturas pendientes (PAN-02). */
export interface VentaPorCategoria {
    categoriaId: number;
    categoria: string;
    cantidadVendida: number;
    totalVendido: number;
}

export interface ServicioMasSolicitado {
    servicioId: number;
    servicio: string;
    vecesSolicitado: number;
    cantidadTotal: number;
}

export interface FacturaPendiente {
    facturaId: number;
    codigo: string;
    fechaHora: string | null;
    cliente: string;
    total: number;
    saldoPendiente: number;
    estado: string;
    diasDesdeEmision: number;
}

/** REP-08: ventas por período (#291, PAN-02 lo reusa para "ventas del día"). */
export interface VentaPorPeriodo {
    ventaId: number;
    codigo: string;
    fechaHora: string | null;
    cliente: string;
    total: number;
}

/** REP-15: ingresos por servicios (#291, PAN-02 lo reusa para "ingresos del mes"). */
export interface IngresoPorServicio {
    servicioId: number;
    servicio: string;
    cantidadFacturada: number;
    totalIngresos: number;
}

/** REP-16: ingresos por venta de productos (#291, PAN-02 lo reusa para "ingresos del mes"). */
export interface IngresoPorProducto {
    productoId: number;
    producto: string;
    cantidadFacturada: number;
    totalIngresos: number;
}

/** #291, PAN-02: "vehículos en taller" — ver `docs/DUDAS-289-292.md` sección #291. */
export interface VehiculosEnTaller {
    cantidad: number;
}

/**
 * #290: catálogo completo de los 21 reportes de RF-068 (`GET /reportes/catalogo`), tal cual lo
 * describe `apps/api/src/modules/reportes/catalogo-reportes.ts`. `ruta` es `null` mientras el
 * reporte no tenga endpoint todavía (hoy los 21 ya lo tienen).
 */
export interface ReporteDelCatalogo {
    codigo: string;
    nombre: string;
    descripcion: string;
    tiquete: number;
    ruta: string | null;
    tieneGrafico: boolean;
}

/**
 * #290: una fila de cualquiera de los 18 reportes sin pantalla propia (no REP-05/06/20, que
 * tienen gráfico, ni REP-21, que es una ficha con listas anidadas, no una tabla). El valor de
 * cada campo lo decide el `codigo` del reporte —no hay una forma común entre los 18— así que la
 * pantalla genérica lee las claves que le describe `CONFIG_FILTROS_REPORTES`/`CONFIG_COLUMNAS_REPORTES`
 * (`apps/web/app/(main)/reportes/config-reportes.ts`) en vez de tipar cada reporte por separado.
 */
export type FilaDeReporte = Record<string, string | number | boolean | null>;

/** #290: filtros que la pantalla genérica manda — subconjunto de `FiltroReporteDto` (API). */
export interface FiltroDeReporte {
    desde?: string;
    hasta?: string;
    pagina?: number;
    tamanioPagina?: number;
}

/** #290, REP-21: ficha de historial completo de un vehículo (`GET /reportes/historial-vehiculo/:id`). */
export interface HistorialCompletoVehiculo {
    vehiculoId: number;
    placa: string;
    marca: string;
    modelo: string;
    kilometrajeActual: number;
    cliente: string;
    recepciones: {
        recepcionId: number;
        codigo: string;
        fechaHoraIngreso: string | null;
        kilometraje: number;
        motivoVisita: string;
    }[];
    diagnosticos: {
        diagnosticoId: number;
        fechaHora: string | null;
        problemasEncontrados: string;
        estado: string;
    }[];
    servicios: {
        servicioId: number;
        nombre: string;
        ordenTrabajo: string;
        fecha: string | null;
    }[];
    repuestos: {
        productoId: number;
        nombre: string;
        cantidad: number;
        ordenTrabajo: string;
        fecha: string | null;
    }[];
}

/**
 * #289: datos del taller para el encabezado de las vistas de impresión de reportes —
 * mismos campos que devuelve `GET /api/configuracion` (#130). Sólo se leen los de encabezado;
 * el resto (horarios, límites, etc.) no importa para esta pantalla, pero se tipan igual porque
 * es la misma respuesta.
 */
export interface ConfiguracionRespuesta {
    id: number;
    nombreTaller: string;
    identificacionJuridica: string | null;
    direccion: string;
    telefono: string;
    correo: string;
    rutaLogotipo: string | null;
    moneda: string;
    formatoCodigos: string;
    limiteDescuentos: number | null;
    porcentajeImpuestoDefault: number | null;
    horarioApertura: string;
    horarioCierre: string;
    plazoGarantiasDefault: number | null;
    existenciaMinimaDefault: number | null;
    costoManoObraHoraDefault: number | null;
    maxIntentosFallidosSesion: number | null;
    minutosBloqueoSesion: number | null;
}