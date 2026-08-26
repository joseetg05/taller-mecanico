import {
    CategoriaDeOrdenes,
    ClienteConVisitas,
    VehiculoPorMarcaYModelo,
    VentaPorCategoria,
    ServicioMasSolicitado,
    FacturaPendiente,
    VentaPorPeriodo,
    IngresoPorServicio,
    IngresoPorProducto,
    VehiculosEnTaller,
    ReporteDelCatalogo,
    FilaDeReporte,
    FiltroDeReporte,
    HistorialCompletoVehiculo,
    ConversionEnOrden,
    FiltrosDeOrdenes,
    FiltrosDeOrdenesPaginados,
    PaginaDeOrdenes,
    MecanicoAsignable,
    OrdenDeTrabajo,
    OrdenDeTrabajoNueva,
    ResolucionDeCotizacion,
    CambiosDeCotizacion,
    Cotizaciones,
    CotizacionNueva,
    FiltrosDeCotizaciones,
    PrecargaDeCotizacion,
    CambiosDeDiagnostico,
    EventoDeDiagnostico,
    Diagnostico,
    DiagnosticoNuevo,
    FiltrosDeDiagnosticos,
    FiltrosDeDiagnosticosPaginados,
    PaginaDeDiagnosticos,
    FotoDeRecepcion,
    FiltrosDeRecepciones,
    FiltrosDeRecepcionesPaginados,
    PaginaDeRecepciones,
    Recepcion,
    RecepcionNueva,
    UltimoKilometraje,
    DisponibilidadDelMecanico,
    CambiosDeCita,
    CambioDeEstadoDeCita,
    CatalogosDeCitas,
    Cita,
    CitaNueva,
    FiltrosDeCitas,
    FiltrosDeCitasPaginados,
    PaginaDeCitas,
    CambiosDeElemento,
    ClaveDeCatalogo,
    DefinicionDeCatalogo,
    ElementoDeCatalogo,
    ElementoNuevo,
    CatalogosDeVehiculos,
    Cliente,
    HistorialDelVehiculo,
    ClienteNuevo,
    CompraDelCliente,
    Vehiculo,
    VehiculoNuevo,
    ConsultaPermisos,
    FacturaDelCliente,
    FacturacionDelCliente,
    ReparacionDelCliente,
    VehiculoDelCliente,
    Empleado,
    PuestoEmpleado,
    PuestoEmpleadoNuevo,
    CambiosDePuestoEmpleado,
    PaginaDePermisos,
    Permiso,
    PermisoNuevo,
    Rol,
    RolNuevo,
    TipoIdentificacion,
    TipoIdentificacionNuevo,
    Usuario,
    UsuarioNuevo,
    CatalogoDeLineasDeOrden,
    LineaDeRepuestoNueva,
    LineaDeServicioNueva,
    ActividadDeOrden,
    CambioDeEstadoDeOrden,
    CambioDeEstadoDeOrdenNuevo,
    EstadoDeOrden,
    ContextoDeEntrega,
    EntregaDeVehiculo,
    EntregaNueva,
    AutorizacionDeEntrega,
    PendienteDeOrden,
    EmpleadoNuevo,
    PuestoDeEmpleado,
    CambiosDeEmpleado,
    CambioDeEstadoLaboral,
    Servicio,
    Producto,
    ProductoNuevo,
    CambiosDeProducto,
    CompatibilidadDeProducto,
    CompatibilidadNueva,
    Bodega,
    BodegaNueva,
    CambiosDeBodega,
    TipoDeMovimiento,
    MovimientoDeInventario,
    ExistenciaDeProducto,
    MovimientoNuevo,
    FiltrosDeMovimientos,
    AjusteDeInventario,
    BajaPorDanio,
    TrasladoEntreBodegas,
    AlertaDeInventario,
    ProductoBajoMinimo,
    KardexDeProducto,
    FiltrosDeKardex,
    AutorizacionDeNegativo,
    Proveedor,
    ProveedorNuevo,
    ProductoDelProveedor,
    ContactoDelProveedor,
    ContactoNuevo,
    PaginaDeCompras,
    SaldosDelProveedor,
    FiltrosDeComprasDeProveedor,
    Compra,
    CompraNueva,
    LineaDeCompraNueva,
    EstadoDeCompra,
    FormaDePago,
    FiltrosDeCompras,
    PaginaDeComprasLista,
    Venta,
    VentaNueva,
    LineaDeVentaNueva,
    EstadoDeVenta,
    ConfiguracionDeVentas,
    FacturaDeVenta,
    DevolucionDeVenta,
    DevolucionNueva,
    MotivoDeAnulacion,
    FiltrosDeVentas,
    PaginaDeVentas,
    Factura,
    FacturaNueva,
    EstadoDeFactura,
    DatosDelTaller,
    MotivoDeAnulacionFactura,
    FacturaParaImpresion,
    FiltrosDeFacturas,
    PaginaDeFacturas,
    PagoNuevo,
    CuadreDeFactura,
    CatalogosDeGarantias,
    Garantia,
    GarantiaNueva,
    ReclamoDeGarantia,
    ReclamoNuevo,
    ContextoDeOrdenDeGarantia,
    ResolucionDeReclamoNueva,
    ResolucionDeReclamo,
    PaginaDeNotificaciones,
    ResultadoDelBarrido,
    FiltrosDeGarantias,
    PaginaDeGarantias,
    FiltrosDePagos,
    PaginaDePagos,
    CajeroConPagos,
    CategoriaProducto,
    CategoriaProductoNuevo,
    CambiosDeCategoriaProducto,
    UnidadMedida,
    UnidadMedidaNueva,
    CambiosDeUnidadMedida,
    MarcaProducto,
    TipoProducto,
    Impuesto,
    ServicioNuevo,
    CambiosDeServicio,
    CategoriaServicio,
    CategoriaServicioNuevo,
    CambiosDeCategoriaServicio
} from '@/types';

/**
 * Contrato que consumen los componentes. Hoy lo implementa el mock de `localStorage`
 * y mañana la API NestJS: mientras la interfaz no cambie, las pantallas no se tocan.
 * Todo es async desde ya, justamente para que ese reemplazo sea transparente.
 */
export interface UsuariosService {
    listar(): Promise<Usuario[]>;
    obtener(id: number): Promise<Usuario | null>;
    crear(datos: UsuarioNuevo): Promise<Usuario>;
    actualizar(id: number, cambios: Partial<UsuarioNuevo>): Promise<Usuario>;
    cambiarEstado(id: number, activo: boolean): Promise<Usuario>;
    eliminar(id: number): Promise<void>;
    /**
     * Cambio de la contraseña propia (#28, SEG-03). No es administración: cambia la
     * contraseña del usuario de la sesión y sólo si la actual coincide.
     *
     * Contra la API el `id` se ignora — el servidor lo toma de la cookie `httpOnly` y
     * jamás del cuerpo, o cualquiera cambiaría la contraseña de otro. Se pide igual
     * porque el mock no tiene servidor que recuerde quién es quién.
     */
    cambiarContraseniaPropia(id: number, contraseniaActual: string, contraseniaNueva: string): Promise<void>;
    /**
     * Restablecimiento administrativo (#29, SEG-04): reemplaza la contraseña de otro
     * usuario por una temporal, sin conocer la actual. Pide el permiso
     * `usuarios/modificar`.
     *
     * La temporal viene en la respuesta y es la **única** vez que existe en claro: no
     * se guarda en ningún lado y no hay forma de volver a leerla. Si se pierde, se
     * restablece otra vez.
     */
    restablecerContrasenia(id: number): Promise<ContraseniaTemporal>;
}

/** Lo que devuelve un restablecimiento (#29). Se muestra una sola vez. */
export interface ContraseniaTemporal {
    contraseniaTemporal: string;
}

/**
 * Sólo lectura: alimenta el desplegable de empleados en la pantalla de usuarios.
 * `Usuarios.EmpleadoID` es NOT NULL y el nombre de la persona sale de `Empleados.Nombre`.
 */
export interface EmpleadosService {
    listar(): Promise<Empleado[]>;
    obtener(id: number): Promise<Empleado | null>;

    /** #73. La identificación es única **por procedimiento**: la tabla no tiene índice. */
    crear(datos: EmpleadoNuevo): Promise<Empleado>;

    /**
     * El catálogo de puestos (`PuestosEmpleados`), alineado con el esquema oficial del hosting
     * (fase 2). Los ids **salen de acá** (§11.5 de la guía), no de una lista escrita a mano.
     */
    listarPuestos(): Promise<PuestoDeEmpleado[]>;

    /** #74. **Parcial**: lo que no viaja no se toca; `null` o `''` borran un opcional. */
    actualizar(id: number, cambios: CambiosDeEmpleado): Promise<Empleado>;

    /**
     * #74, criterios 2 y 4. **Endpoint aparte**: el estado tiene un solo camino, y el `PATCH` general
     * responde 400 si se le manda.
     *
     * Devuelve la señal de **si el empleado tiene usuario activo**; desactivar el acceso es una segunda
     * llamada a `usuariosService.cambiarEstado`, que ya tiene la regla del #33 de que nadie puede
     * desactivarse a sí mismo.
     *
     * §2.a: **dos estados, no tres.** `EstadoLaboral` es `bit`, así que «Suspendido» espera la columna.
     */
    /**
     * `situacion` y `motivo` son **obligatorios al desactivar** y viven sólo en la bitácora:
     * `EstadoLaboral` es un `bit`, así que «Inactivo» y «Suspendido» se guardan igual y sin el texto no
     * queda forma de separarlos después. Reactivar no los pide.
     */
    cambiarEstadoLaboral(id: number, activo: boolean, situacion?: string, motivo?: string): Promise<CambioDeEstadoLaboral>;
}

export interface PuestosEmpleadosService {
    listar(): Promise<PuestoEmpleado[]>;
    obtener(id: number): Promise<PuestoEmpleado | null>;
    crear(datos: PuestoEmpleadoNuevo): Promise<PuestoEmpleado>;
    actualizar(id: number, cambios: CambiosDePuestoEmpleado): Promise<PuestoEmpleado>;
    cambiarEstado(id: number, activo: boolean): Promise<PuestoEmpleado>;
    eliminar(id: number): Promise<void>;
}

export interface CategoriasProductosService {
    listar(): Promise<CategoriaProducto[]>;
    obtener(id: number): Promise<CategoriaProducto | null>;
    crear(datos: CategoriaProductoNuevo): Promise<CategoriaProducto>;
    actualizar(id: number, cambios: CambiosDeCategoriaProducto): Promise<CategoriaProducto>;
    cambiarEstado(id: number, activo: boolean): Promise<CategoriaProducto>;
    eliminar(id: number): Promise<void>;
}

export interface UnidadesMedidaService {
    listar(): Promise<UnidadMedida[]>;
    obtener(id: number): Promise<UnidadMedida | null>;
    crear(datos: UnidadMedidaNueva): Promise<UnidadMedida>;
    actualizar(id: number, cambios: CambiosDeUnidadMedida): Promise<UnidadMedida>;
    cambiarEstado(id: number, activo: boolean): Promise<UnidadMedida>;
    eliminar(id: number): Promise<void>;
}

/**
 * Catálogos de sólo lectura que necesitan los formularios de productos y
 * servicios (#78/#80/#81/#82/#84/#85). No tienen alta/edición/eliminación:
 * ningún ticket la pide.
 */
export interface MarcasProductosService {
    listar(): Promise<MarcaProducto[]>;
}

export interface TiposProductosService {
    listar(): Promise<TipoProducto[]>;
}

export interface ImpuestosService {
    listar(): Promise<Impuesto[]>;
}

/**
 * Catálogo de servicios (#79).
 *
 * Sólo lo que el cambio de tarifa necesita: la lectura y el precio. **El alta y la edición general son
 * el #78**, que extiende este contrato.
 */
export interface ServiciosService {
    listar(): Promise<Servicio[]>;
    obtener(id: number): Promise<Servicio | null>;

    /**
     * #78. Alta general del servicio. **Sin `precioBase` obligatorio distinto**: el alta sí lleva el
     * precio inicial —lo exige el DTO de la API—, pero la edición posterior de la tarifa es
     * `actualizarPrecio`, no este método.
     */
    crear(datos: ServicioNuevo): Promise<Servicio>;

    /**
     * #78. Edición general —código, nombre, descripción, categoría, impuesto—. **Sin `precioBase`**: el
     * precio tiene su propio camino (`actualizarPrecio`, #79) porque `servicios/modificar` y
     * `servicios/modificar-precio` son permisos distintos a propósito.
     */
    actualizar(id: number, cambios: CambiosDeServicio): Promise<Servicio>;

    /** #78. Activar o desactivar. Pide `servicios/modificar`. */
    cambiarEstado(id: number, activo: boolean): Promise<Servicio>;

    /** #78. Borrado físico. Pide `servicios/modificar`. */
    eliminar(id: number): Promise<void>;

    /**
     * #79. Pide `servicios/modificar-precio`, que **no es `servicios/modificar`**: se puede poder
     * corregir el nombre de un servicio sin poder cambiar su tarifa.
     *
     * El cambio queda en la bitácora **dentro de la misma transacción**: es el único registro del precio
     * anterior.
     */
    actualizarPrecio(id: number, precioBase: number): Promise<Servicio>;
}

/**
 * Categorías de servicios (#80). Mismo shape que `CategoriasProductosService`.
 *
 * Lectura con `servicios/consultar`, escritura con `servicios/categorias/modificar`.
 */
export interface CategoriasServiciosService {
    listar(): Promise<CategoriaServicio[]>;
    obtener(id: number): Promise<CategoriaServicio | null>;
    crear(datos: CategoriaServicioNuevo): Promise<CategoriaServicio>;
    actualizar(id: number, cambios: CambiosDeCategoriaServicio): Promise<CategoriaServicio>;
    cambiarEstado(id: number, activo: boolean): Promise<CategoriaServicio>;
    eliminar(id: number): Promise<void>;
}

/**
 * Productos y su compatibilidad con vehículos (#83).
 *
 * Sólo lo que la compatibilidad necesita. **El alta y la edición del producto son el #82.**
 */
export interface ProductosService {
    /**
     * `vehiculoId` **marca** cada producto como compatible o no; `soloCompatibles` además **filtra**.
     *
     * Están separados a propósito: hoy la tabla de compatibilidades está vacía, así que filtrar de una
     * dejaría la búsqueda de repuestos de la orden sin resultados y parecería rota.
     */
    listar(vehiculoId?: number, soloCompatibles?: boolean): Promise<Producto[]>;
    obtener(id: number): Promise<Producto | null>;

    /* Alta, edición, estado y eliminación del producto (#82). */
    crear(datos: ProductoNuevo): Promise<Producto>;
    actualizar(id: number, cambios: CambiosDeProducto): Promise<Producto>;
    cambiarEstado(id: number, activo: boolean): Promise<Producto>;
    eliminar(id: number): Promise<void>;

    listarCompatibilidades(productoId: number): Promise<CompatibilidadDeProducto[]>;
    agregarCompatibilidad(productoId: number, datos: CompatibilidadNueva): Promise<CompatibilidadDeProducto[]>;

    /** **Las tres claves**, porque la tabla no tiene id propio (§2.a del #83). */
    eliminarCompatibilidad(productoId: number, marcaVehiculoId: number, modeloVehiculoId: number): Promise<CompatibilidadDeProducto[]>;
}

/**
 * Inventario — bodegas (#86).
 *
 * **Sin `eliminar`**: el criterio 6 no lo lista y el proyecto no borra catálogos, los desactiva. Borrar
 * una bodega con movimientos rompería la trazabilidad del #87.
 */
export interface BodegasService {
    listar(): Promise<Bodega[]>;
    obtener(id: number): Promise<Bodega | null>;
    crear(datos: BodegaNueva): Promise<Bodega>;
    actualizar(id: number, cambios: CambiosDeBodega): Promise<Bodega>;

    /** Criterio 3: **no se desactiva con existencias**. La regla la impone la API. */
    cambiarEstado(id: number, activo: boolean): Promise<Bodega>;
}

/**
 * Movimientos de inventario (#87).
 *
 * **Es el único camino a las existencias**: los ajustes del #88, los traslados del #89, el automático
 * del #90 y el consumo del #70 terminan todos en el mismo procedimiento.
 */
export interface MovimientosService {
    /** Los nueve tipos, **del servidor**: los ids son el signo del movimiento (§2.a del #87). */
    listarTipos(): Promise<TipoDeMovimiento[]>;

    /**
     * Los productos bajo mínimo (#91, criterios 2 y 5).
     *
     * **Un solo método alimenta el indicador del panel y su detalle**: el conteo es `length`. Dos
     * llamadas para el mismo dato se desincronizan.
     */
    listarBajoMinimo(): Promise<ProductoBajoMinimo[]>;

    /**
     * El kardex de un producto (#92). **No es `listar` con un filtro más**: viene ascendente, con el
     * saldo que avanza, y trae el cuadre de integridad del criterio 3.
     */
    consultarKardex(filtros: FiltrosDeKardex): Promise<KardexDeProducto>;

    /**
     * #93. Autoriza una salida que deja la existencia en negativo, **con motivo obligatorio**.
     *
     * No lleva bandera de autorización: la concede el permiso de la sesión
     * (`inventario/autorizar-negativo`), y la excepción queda en la bitácora.
     */
    autorizarNegativo(datos: AutorizacionDeNegativo): Promise<MovimientoDeInventario>;

    listar(filtros?: FiltrosDeMovimientos): Promise<MovimientoDeInventario[]>;

    /** La existencia por producto y bodega, **incluidos los pares sin fila** (§2.b del #87). */
    listarExistencias(productoId?: number, bodegaId?: number): Promise<ExistenciaDeProducto[]>;

    /**
     * Registra el movimiento y actualiza la existencia **en la misma transacción**.
     *
     * El negativo se rechaza salvo que el usuario tenga `inventario/autorizar-negativo`, y **el traslado
     * se rechaza siempre**: toca dos bodegas y son dos movimientos (#89).
     */
    registrar(datos: MovimientoNuevo): Promise<MovimientoDeInventario>;

    /**
     * #88, criterios 1 y 5. **La cantidad va con signo** y el tipo lo elige el servidor.
     *
     * El motivo es obligatorio, y el registro en la bitácora entra en la **misma transacción**: sin él no
     * hay ajuste.
     */
    registrarAjuste(datos: AjusteDeInventario): Promise<MovimientoDeInventario>;

    /** #88, criterio 3. Siempre una salida de tipo `Producto dañado`, con su motivo. */
    registrarDanio(datos: BajaPorDanio): Promise<MovimientoDeInventario>;

    /**
     * #89. **Devuelve las dos filas del par** —la salida y la entrada, ligadas por su documento—: mostrar
     * sólo una haría creer que el material desapareció.
     *
     * La existencia **total del producto no cambia**: es la diferencia entre un traslado y un ajuste.
     */
    registrarTraslado(datos: TrasladoEntreBodegas): Promise<MovimientoDeInventario[]>;

    /**
     * Las alertas de existencia mínima del usuario (#90, criterio 5).
     *
     * Sin esta lectura la notificación existiría en una tabla que ninguna pantalla lee. La bandeja
     * completa de notificaciones es el #118/#119.
     */
    listarAlertas(soloNoLeidas?: boolean): Promise<AlertaDeInventario[]>;

    /** Sólo las propias: la API filtra por el usuario de la sesión. */
    marcarAlertaLeida(id: number): Promise<AlertaDeInventario[]>;
}

export interface TiposIdentificacionesService {
    listar(): Promise<TipoIdentificacion[]>;
    obtener(id: number): Promise<TipoIdentificacion | null>;
    crear(datos: TipoIdentificacionNuevo): Promise<TipoIdentificacion>;
    actualizar(id: number, cambios: Partial<Omit<TipoIdentificacionNuevo, 'activo'>>): Promise<TipoIdentificacion>;
    cambiarEstado(id: number, activo: boolean): Promise<TipoIdentificacion>;
    eliminar(id: number): Promise<void>;
}

export interface RolesService {
    listar(): Promise<Rol[]>;
    obtener(id: number): Promise<Rol | null>;
    crear(datos: RolNuevo): Promise<Rol>;
    /**
     * Los datos del rol. **No** el estado: desde la #36 `activo` tiene su propio método,
     * porque la API lo pasó a `PATCH /roles/:id/estado` → `sp_Roles_CambiarEstado` y el
     * PATCH general responde 400 si le llega.
     */
    actualizar(id: number, cambios: Partial<Omit<RolNuevo, 'activo'>>): Promise<Rol>;
    /** Activar o desactivar (#36). Desactivar un rol propio lo rechaza la API. */
    cambiarEstado(id: number, activo: boolean): Promise<Rol>;
    eliminar(id: number): Promise<void>;
}

/**
 * Catálogo de permisos (#22). `listar` devuelve una página, no la lista completa:
 * la búsqueda, el orden y la paginación se resuelven en la base (RF-078).
 */
export interface PermisosService {
    listar(consulta?: ConsultaPermisos): Promise<PaginaDePermisos>;
    obtener(id: number): Promise<Permiso | null>;
    crear(datos: PermisoNuevo): Promise<Permiso>;
    actualizar(id: number, cambios: Partial<PermisoNuevo>): Promise<Permiso>;
    eliminar(id: number): Promise<void>;
}

/**
 * Clientes (#40 a #43). Mismo reparto que roles: los datos van por `actualizar` y el
 * estado por su propio método, porque la API los separó en dos endpoints y el PATCH
 * general responde 400 si le llega `activo`.
 */
export interface ClientesService {
    /**
     * La lista completa, **sin filtrar por estado**: un cliente inactivo sigue visible con
     * su tag, porque desactivar no es borrar y su historial se conserva (criterio 3 de la
     * #41). Los selectores de cliente de las pantallas futuras —citas, recepciones, ventas
     * y facturas— son los que deben ofrecer sólo activos; ver `docs/CONTEXTO-DESARROLLO.md`.
     */
    listar(): Promise<Cliente[]>;
    obtener(id: number): Promise<Cliente | null>;
    crear(datos: ClienteNuevo): Promise<Cliente>;
    /**
     * Los datos del cliente (#41, criterio 1). **No** el estado: `activo` queda fuera del
     * tipo porque la API lo pasó a `PATCH /clientes/:id/estado` y el PATCH general responde
     * 400 si le llega. Es `Partial`: lo que no viaja no se toca.
     */
    actualizar(id: number, cambios: Partial<Omit<ClienteNuevo, 'activo'>>): Promise<Cliente>;
    /** Activar o desactivar (#41, criterio 2). La pantalla confirma antes de llamar. */
    cambiarEstado(id: number, activo: boolean): Promise<Cliente>;
    /**
     * Borrado físico (#41, criterio 4). Lanza `ErrorDeNegocio` con el literal del criterio
     * cuando el cliente tiene información asociada en cualquiera de las siete tablas que
     * lo referencian.
     */
    eliminar(id: number): Promise<void>;

    /* --- Historial del cliente (#43). Sólo lectura: una llamada por pestaña. --- */

    /**
     * Cada pestaña es su propio método y su propio endpoint, y **cada endpoint exige el
     * permiso de su módulo** —`vehiculos/consultar`, `ordenes/consultar`,
     * `ventas/consultar`, `facturas/consultar`—, no `clientes/consultar`. El criterio 5
     * sólo nombra facturación, pero si las otras no pidieran nada, quien tiene sólo
     * `clientes/consultar` vería todo el historial de módulos que no puede consultar.
     *
     * Por eso también se piden **por separado y no en un `Promise.all`**: un 403 en una
     * pestaña no puede tumbar las otras tres. Es la lección del #34, donde los catálogos
     * en un mismo `Promise.all` dejaban la grilla vacía a quien le faltaba un permiso.
     */
    listarVehiculos(id: number): Promise<VehiculoDelCliente[]>;
    listarReparaciones(id: number): Promise<ReparacionDelCliente[]>;
    /** «Compras» en la pantalla, `Ventas` en la base — ver `CompraDelCliente`. */
    listarCompras(id: number): Promise<CompraDelCliente[]>;
    /** Las facturas con sus pagos, y el total adeudado ya sumado por la API. */
    listarFacturacion(id: number): Promise<FacturacionDelCliente>;
}

/**
 * Vehículos (#44 a #48). Mismo reparto que clientes: los datos por `actualizar` (#45) y el
 * estado por su propio método, porque la API los separa en dos endpoints.
 */
export interface VehiculosService {
    /**
     * Sin `clienteId` trae todos; con él, los de un cliente. **No filtra por estado**: un
     * vehículo desactivado sigue visible con su tag.
     */
    listar(clienteId?: number): Promise<Vehiculo[]>;
    obtener(id: number): Promise<Vehiculo | null>;
    crear(datos: VehiculoNuevo): Promise<Vehiculo>;
    /**
     * Los cinco desplegables del criterio 1, en una sola llamada.
     *
     * `vehiculoId` es el que se está editando: los catálogos vienen **sólo activos, más el
     * valor ya asignado** —la regla `activos ∪ { el ya asignado }` que el #41 dejó
     * escrita—. Sin él, editar un vehículo cuya marca se desactivó después abriría el
     * formulario con el campo en blanco.
     */
    listarCatalogos(vehiculoId?: number): Promise<CatalogosDeVehiculos>;

    /* --- #45 --- */

    /**
     * Los datos del vehículo. **No** el estado: `activo` queda fuera del tipo porque la API
     * lo pasó a `PATCH /vehiculos/:id/estado` y el PATCH general responde 400 si le llega.
     *
     * `anio` y `kilometrajeActual` admiten **`null` explícito** y no sólo `undefined`: son
     * numéricos, no tienen «cadena vacía», y sin ese `null` un kilometraje mal cargado no se
     * podría borrar nunca. `undefined` sigue significando «no lo toques».
     */
    actualizar(id: number, cambios: CambiosDeVehiculo): Promise<Vehiculo>;
    /** Activar o desactivar (#45, criterio 2). La pantalla confirma antes de llamar. */
    cambiarEstado(id: number, activo: boolean): Promise<Vehiculo>;
    /**
     * Borrado físico (#45, criterio 4). Lanza `ErrorDeNegocio` con el literal del criterio
     * cuando el vehículo tiene información asociada en cualquiera de las **cuatro** tablas
     * que lo referencian: citas, recepciones, órdenes y cotizaciones.
     */
    eliminar(id: number): Promise<void>;

    /**
     * Historial del vehículo (#47). **Una sola llamada** para los cinco bloques del criterio
     * 1, con el detalle completo de cada orden ya incluido — eso hace que el criterio 2 (ver
     * el detalle sin salir del contexto) no necesite una segunda petición.
     *
     * Exige **`ordenes/consultar`**, no `vehiculos/consultar`: lo que devuelve son órdenes,
     * diagnósticos y precios. Es la misma respuesta que dio el #43 para el historial del
     * cliente, y el documento del #47 pedía que los dos módulos respondieran igual.
     */
    listarHistorial(id: number): Promise<HistorialDelVehiculo>;
}

/**
 * Lo que acepta `actualizar`. `VIN`, `Color`, `Cilindraje`, `Anio` y `KilometrajeActual` son
 * `NOT NULL` en la tabla: no se pueden vaciar, sólo corregir — por eso son `Partial` simple,
 * sin `| null` (corregido en la revisión general en vivo).
 */
export type CambiosDeVehiculo = Partial<Omit<VehiculoNuevo, 'activo'>>;

/**
 * Los cinco catálogos de vehículos (#48).
 *
 * **Un solo servicio para los cinco**, con la clave como primer parámetro: son cinco CRUD
 * idénticos salvo el `marcaId` de modelos, y cinco servicios habrían sido cinco lugares donde
 * arreglar el mismo bug. Del lado del SQL sí hay veinticinco procedimientos escritos uno por
 * uno, porque ahí la alternativa es SQL dinámico y el criterio 6 del #39 lo prohíbe.
 */
export interface CatalogosVehiculosService {
    /** Las cinco pestañas del criterio 1. La pantalla las arma con esto, no con una lista fija. */
    listarDefiniciones(): Promise<DefinicionDeCatalogo[]>;
    /**
     * Los elementos de un catálogo, **activos e inactivos**: la pantalla de administración
     * tiene que ver los dos para poder reactivar (criterio 5). El que filtra es el desplegable
     * del alta de vehículos, que es otra lectura.
     *
     * `marcaId` sólo aplica a `modelos`.
     */
    listar(catalogo: ClaveDeCatalogo, marcaId?: number): Promise<ElementoDeCatalogo[]>;
    crear(catalogo: ClaveDeCatalogo, datos: ElementoNuevo): Promise<ElementoDeCatalogo>;
    actualizar(catalogo: ClaveDeCatalogo, id: number, cambios: CambiosDeElemento): Promise<ElementoDeCatalogo>;
    cambiarEstado(catalogo: ClaveDeCatalogo, id: number, activo: boolean): Promise<ElementoDeCatalogo>;
    /**
     * Criterio 4: lanza `ErrorDeNegocio` con el literal cuando el elemento está asociado a
     * información histórica. El conteo va sobre las llaves foráneas medidas de cada catálogo.
     */
    eliminar(catalogo: ClaveDeCatalogo, id: number): Promise<void>;
}

/**
 * Citas (#49 a #52).
 *
 * `listar` filtra **en el servidor** y no en el array ya cargado: una agenda de un día no se
 * resuelve trayendo el año completo. El buscador de texto sí es del cliente, por lo del
 * *collation* que explicó el #42.
 */
export interface CitasService {
    listar(filtros?: FiltrosDeCitas): Promise<Cita[]>;
    /**
     * #292 (RF-078/TRV-03): la pestaña de lista. Búsqueda, orden y paginación resueltos en la
     * base — a diferencia de `listar`, que sigue trayendo el rango completo para la agenda.
     */
    listarPaginado(filtros?: FiltrosDeCitasPaginados): Promise<PaginaDeCitas>;
    obtener(id: number): Promise<Cita | null>;
    /**
     * Crea la cita. **No lleva `codigo` ni `estadoCitaId`**: el criterio 4 los fija y los pone
     * el procedimiento —`'Programada'` y el consecutivo, generado dentro de su transacción—.
     */
    crear(datos: CitaNueva): Promise<Cita>;
    /**
     * Los tres desplegables propios: servicios, mecánicos y estados. Sólo activos, más el ya
     * asignado cuando se está editando (`citaId`).
     */
    listarCatalogos(citaId?: number): Promise<CatalogosDeCitas>;

    /* --- #50 --- */

    /**
     * Los datos de la cita. **No** el estado: `estadoCitaId` no está en el tipo porque la API
     * lo separó en su propio endpoint, que es el que valida la máquina de estados. Con dos
     * caminos habría que repetir esa máquina en los dos.
     */
    actualizar(id: number, cambios: CambiosDeCita): Promise<Cita>;
    /**
     * El estado (#50). Valida la **transición** en el servidor: `'Atendida'` y `'Cancelada'`
     * son terminales, y reprogramar desde ellas devuelve el literal del criterio 4.
     *
     * Devuelve la cita actualizada —no `void`— porque el criterio 5 pide reflejar el cambio sin
     * recargar la página.
     */
    cambiarEstado(id: number, datos: CambioDeEstadoDeCita): Promise<Cita>;

    /* --- #51 --- */

    /**
     * Consulta si el mecánico está libre en ese rango, y **con qué citas choca** si no lo está.
     *
     * Es comodidad para avisar antes de guardar: **la regla la impone el servidor** y el alta se
     * rechaza con 409 aunque nadie llame a esto. Es el criterio 4 del #51 —la validación no puede
     * evadirse llamando directamente a la API— y por eso esto no es la única defensa.
     *
     * `citaId` excluye a la propia cita al reprogramar, o se solaparía consigo misma.
     */
    consultarDisponibilidad(empleadoId: number, fechaHora: string, duracionEstimadaMin?: number, citaId?: number): Promise<DisponibilidadDelMecanico>;
}

/**
 * Recepciones (#53 y #54).
 *
 * **No hay `actualizar` ni `eliminar`**: una recepción es un hecho que ocurrió —el vehículo entró
 * al taller— y ninguno de los dos tiquetes del módulo pide modificarla ni anularla. El #54 agrega
 * las fotografías y la consulta.
 */
export interface RecepcionesService {
    listar(filtros?: FiltrosDeRecepciones): Promise<Recepcion[]>;
    /** #292 (RF-078/TRV-03): la grilla lazy. Búsqueda, orden y paginación resueltos en la base. */
    listarPaginado(filtros?: FiltrosDeRecepcionesPaginados): Promise<PaginaDeRecepciones>;
    obtener(id: number): Promise<Recepcion | null>;
    /**
     * Crea la recepción, sus accesorios, sus daños **y actualiza el kilometraje del vehículo**
     * (criterio 5), todo en la misma transacción del procedimiento.
     *
     * Sin `codigo`: lo genera el procedimiento (criterio 2).
     */
    crear(datos: RecepcionNueva): Promise<Recepcion>;
    /**
     * El último kilometraje conocido del vehículo, para **advertir antes de guardar** (criterio 4).
     *
     * Es comodidad: la regla la impone el alta, que rechaza un kilometraje menor sin
     * `kilometrajeConfirmado` aunque nadie consulte esto. Misma separación que el #51 con la
     * disponibilidad.
     */
    ultimoKilometraje(vehiculoId: number): Promise<UltimoKilometraje>;

    /* --- #54: fotografías --- */

    /**
     * Sube **una** fotografía. Una por llamada y no un lote: el criterio 5 pide subir «sin perder
     * las ya cargadas», así que cada foto es una operación independiente y el fallo de la tercera
     * no toca a las dos primeras.
     *
     * El archivo viaja como `multipart/form-data`, así que **no pasa por el `ValidationPipe`**: las
     * verificaciones del criterio 2 —tamaño y **tipo real por los primeros bytes**— están
     * explícitas en la API.
     */
    subirFoto(recepcionId: number, archivo: File): Promise<FotoDeRecepcion>;
    /** Borra la fila **y el archivo del disco**. La confirmación del criterio 4 es de la pantalla. */
    eliminarFoto(fotoId: number): Promise<void>;
}

/**
 * Diagnósticos (#55 a #59).
 *
 * **Los criterios 2 y 3 piden precios que el esquema no guarda**: las tablas puente no tienen
 * columna de precio, y el esquema los pone en la cotización (#60). La lectura devuelve el
 * `precioVigente` del catálogo para que la pantalla estime; el número que queda guardado es
 * `costoEstimado`, que sí es una columna.
 */
export interface DiagnosticosService {
    listar(filtros?: FiltrosDeDiagnosticos): Promise<Diagnostico[]>;
    /** #292 (RF-078/TRV-03): la grilla lazy. Búsqueda, orden y paginación resueltos en la base. */
    listarPaginado(filtros?: FiltrosDeDiagnosticosPaginados): Promise<PaginaDeDiagnosticos>;
    /**
     * El catálogo de estados con **los ids de la base** (#59).
     *
     * La pantalla lo necesita para el filtro por estado y para los botones de transición. Antes lo
     * tomaba de una constante propia numerada 1..5 y la base los tiene en 3..7, así que el filtro
     * consultaba un estado distinto del elegido.
     */
    listarEstadosDeDiagnostico(): Promise<{ id: number; nombre: string; activo: boolean }[]>;
    obtener(id: number): Promise<Diagnostico | null>;
    /**
     * Crea el diagnóstico y sus tres listas —servicios, repuestos y mecánicos— en la misma
     * transacción del procedimiento.
     *
     * Sin `estadoDiagnosticoId`: nace en `'Pendiente'` (criterio 5). Y el **mecánico responsable se
     * agrega solo** a la lista de mecánicos, para que un diagnóstico nunca aparezca «sin mecánicos»
     * teniendo uno.
     */
    crear(datos: DiagnosticoNuevo): Promise<Diagnostico>;

    /* --- #56 --- */

    /**
     * Los datos del diagnóstico. **No** el estado.
     *
     * Sólo se puede en `'Pendiente'` o `'En revisión'`: la API rechaza con 409 y el literal del
     * criterio 2 si el diagnóstico ya está aprobado o rechazado. **Es la primera edición del
     * proyecto que se rechaza por la situación del registro y no por sus datos.**
     */
    actualizar(id: number, cambios: CambiosDeDiagnostico): Promise<Diagnostico>;
    /**
     * El estado. **Sólo entre `Pendiente`, `En revisión` y `Finalizado`**: la aprobación (#57) y el
     * rechazo (#58) tienen su propio proceso, y el intento por acá se rechaza con un mensaje que dice
     * por dónde van.
     */
    cambiarEstado(id: number, estadoDiagnosticoId: number): Promise<Diagnostico>;
    /**
     * El «quién y cuándo» del criterio 4, leído de `Bitacoras` — `Diagnosticos` no tiene esas
     * columnas.
     */
    listarHistorial(id: number): Promise<EventoDeDiagnostico[]>;

    /* --- #57 --- */

    /**
     * Aprueba el diagnóstico. **Es el único camino a `'Aprobado'`**: `cambiarEstado` rechaza ese
     * destino justamente para que la confirmación, el permiso `diagnosticos/aprobar` y la auditoría
     * no se puedan evadir.
     *
     * Sólo desde `'Finalizado'`: la API rechaza con 409 y el literal del criterio 3 en cualquier otro
     * estado.
     */
    aprobar(id: number): Promise<Diagnostico>;

    /* --- #58 --- */

    /**
     * Registra el rechazo del cliente. **El motivo es obligatorio** (criterio 1): es lo único que
     * este método agrega sobre un cambio de estado, y queda en la bitácora como la única explicación
     * de por qué el trabajo no se hizo.
     *
     * Desde `'Finalizado'` o `'Aprobado'` —el cliente puede cambiar de opinión después de aprobar—.
     * Es el único camino a `'Rechazado por el cliente'`.
     */
    registrarRechazo(id: number, motivo: string): Promise<Diagnostico>;
}

/** Error de negocio esperable (nombre duplicado, rol en uso). Se muestra al usuario tal cual. */
export class ErrorDeNegocio extends Error {
    constructor(mensaje: string) {
        super(mensaje);
        this.name = 'ErrorDeNegocio';
    }
}

/**
 * Cotizaciones (#60 a #64).
 *
 * **`precargar` antes de `crear`**: la pantalla se abre desde un diagnóstico aprobado y la precarga
 * es la que trae cliente, vehículo, servicios y repuestos con sus precios del catálogo (criterio 1
 * del #60). También aplica la regla del criterio 5 —si el diagnóstico no está aprobado, falla acá y
 * no cuando el usuario ya llenó el formulario.
 *
 * **`crear` no manda totales**: los calcula el procedimiento a partir de las líneas (criterio 2), y
 * la API rechaza el cuerpo si vienen. La pantalla los muestra calculados en vivo para que el usuario
 * vea lo mismo, pero el número que vale es el que devuelve el servidor.
 */
export interface CotizacionesService {
    /**
     * El catálogo de estados con **los ids de la base** (#64).
     *
     * La pantalla lo usa para el filtro por estado. Antes venía de una constante del front numerada
     * 1..5 mientras la base los tenía en 4..8, así que el filtro consultaba un estado inexistente y
     * la lista salía vacía; y el sexto estado que agregó el #62 no se podía filtrar.
     */
    listarEstadosDeCotizacion(): Promise<{ id: number; nombre: string; activo: boolean }[]>;
    listar(filtros?: FiltrosDeCotizaciones): Promise<Cotizaciones[]>;
    obtener(id: number): Promise<Cotizaciones | null>;
    /** Criterio 1 del #60. Falla con el literal del criterio 5 si el diagnóstico no está aprobado. */
    precargar(diagnosticoId: number): Promise<PrecargaDeCotizacion>;
    /**
     * Criterios 2 a 6 del #60. El consecutivo, los totales y el estado inicial los pone el
     * procedimiento.
     *
     * Si el descuento supera el límite configurado y el usuario **no** tiene
     * `cotizaciones/aplicar-descuento`, responde 409 con el porcentaje y el límite medidos
     * (criterio 3). La autorización se mira sobre **el usuario que opera**.
     */
    crear(datos: CotizacionNueva): Promise<Cotizaciones>;
    /**
     * Criterios 1, 2 y 4 del #61. Sólo en `'Pendiente'` o `'Enviada'`: una resuelta responde 409 con
     * el literal del criterio 4, y una vencida con el suyo.
     *
     * Las listas se mandan completas o no se mandan, y **los precios se guardan tal cual**: editar
     * no refresca el catálogo (§2.c de su documento).
     */
    actualizar(id: number, cambios: CambiosDeCotizacion): Promise<Cotizaciones>;
    /**
     * Criterio 3 del #61: cambia el estado a `'Enviada'` y registra la fecha de envío en la bitácora
     * —`Cotizaciones` no tiene columna para ella—. **No manda ningún correo.**
     */
    registrarEnvio(id: number): Promise<Cotizaciones>;
    /**
     * Criterios 1 a 5 del #62: aprobar total, aprobar parcial o rechazar.
     *
     * Si la cotización está vencida y no viene `confirmaVencida`, **falla con el literal del
     * criterio 4** — que es una pregunta, no un error: la pantalla la muestra y vuelve a llamar con
     * la confirmación.
     */
    resolver(id: number, resolucion: ResolucionDeCotizacion): Promise<Cotizaciones>;
    /**
     * Criterios 1 a 5 del #63. **Devuelve la orden creada**, no la cotización: el criterio 5 redirige
     * a su detalle.
     *
     * Sólo se copian las líneas **aprobadas** (criterio 2). Si la cotización no está aprobada, o ya
     * tiene orden, falla con el literal de los criterios 3 y 4 — y el de la orden existente **trae su
     * código**, para poder ofrecer abrirla.
     */
    convertirEnOrden(id: number, datos: ConversionEnOrden): Promise<OrdenDeTrabajo>;
}

/**
 * Órdenes de trabajo (#65).
 *
 * **`crear` es el único camino a `OrdenesTrabajo`**: el #63 —convertir una cotización en orden— pasa
 * por el mismo procedimiento en el servidor, no por otro insert.
 *
 * Ojo con `cotizacionId`: es **opcional en el contrato** porque el requerimiento habla de «Nueva
 * orden», pero **la API la exige hoy** porque `OrdenesTrabajo.CotizacionID` es `NOT NULL`. Cuando eso
 * cambie, este contrato no cambia. Ver `docs/DUDAS-41-65.md`.
 */
/**
 * Entrega del vehículo (#76).
 *
 * Cuelga de la orden porque **la entrega es de la orden**: no hay entrega sin orden.
 */
export interface EntregasService {
    /** El contexto del formulario: kilometraje de ingreso, plazo de garantía y estados de pago. */
    obtenerContexto(ordenTrabajoId: number): Promise<ContextoDeEntrega>;

    obtenerPorOrden(ordenTrabajoId: number): Promise<EntregaDeVehiculo | null>;

    /**
     * Registra la entrega y deja la orden en `'Entregada'`.
     *
     * El kilometraje de salida menor al de ingreso **se rechaza** —al contrario de la recepción (#53),
     * que advierte y permite continuar—.
     */
    registrar(ordenTrabajoId: number, datos: EntregaNueva): Promise<EntregaDeVehiculo>;

    /**
     * #77. Los requisitos pendientes de la orden: **la misma lista** que bloquea la entrega normal.
     *
     * La pantalla los muestra en el diálogo de autorización porque el criterio 1 pide un literal fijo,
     * pero **quien firma la excepción tiene que ver qué firma**.
     */
    listarPendientes(ordenTrabajoId: number): Promise<PendienteDeOrden[]>;

    /**
     * #77. Registra la entrega **salteando la lista de pendientes**, con el motivo obligatorio.
     *
     * Pide `ordenes/autorizar-entrega`, que **no es `ordenes/cerrar`**: quien registra una entrega
     * normal no es por eso quien autoriza la excepción.
     */
    autorizarConPendientes(ordenTrabajoId: number, datos: AutorizacionDeEntrega): Promise<EntregaDeVehiculo>;
}

export interface OrdenesService {
    listar(filtros?: FiltrosDeOrdenes): Promise<OrdenDeTrabajo[]>;
    /** #292 (RF-078/TRV-03): la grilla lazy. Búsqueda, orden y paginación resueltos en la base. */
    listarPaginado(filtros?: FiltrosDeOrdenesPaginados): Promise<PaginaDeOrdenes>;
    obtener(id: number): Promise<OrdenDeTrabajo | null>;
    crear(datos: OrdenDeTrabajoNueva): Promise<OrdenDeTrabajo>;

    /**
     * Aprobación (#66). Devuelve la orden ya aprobada —con su historial— para que el detalle refleje
     * el estado nuevo **sin recargar la lista** (criterio 4).
     *
     * Sin cuerpo: la observación del historial la pone el procedimiento.
     */
    aprobar(id: number): Promise<OrdenDeTrabajo>;

    /* --- #67 --- */

    /**
     * El desplegable del criterio 1 del #67: **el mismo filtro que la agenda de citas** —activo y con
     * especialidad—, porque «mecánico» no es un dato del esquema sino una convención.
     */
    listarMecanicosAsignables(ordenTrabajoId?: number): Promise<MecanicoAsignable[]>;

    /** #67. **Aditivo**: agrega los que falten y no duplica los que ya están. */
    asignarMecanicos(id: number, empleadoIds: number[]): Promise<OrdenDeTrabajo>;

    /**
     * #67. `confirmado` es la advertencia del criterio 3 hecha regla: sin ella, una asignación **con
     * actividad** se rechaza en vez de tocarse. Con ella la fila se marca retirada, no se borra.
     */
    quitarMecanico(id: number, empleadoId: number, confirmado?: boolean): Promise<OrdenDeTrabajo>;

    /** Los dos desplegables del detalle (#68). Los productos vienen **con su existencia**. */
    listarCatalogoDeLineas(): Promise<CatalogoDeLineasDeOrden>;

    /**
     * #68. **Sin precio**: lo lee el servidor del catálogo y lo congela en la línea (criterio 3).
     * Si la línea ya existe, la API **suma la cantidad** conservando el precio original.
     */
    agregarServicio(id: number, linea: LineaDeServicioNueva): Promise<OrdenDeTrabajo>;

    /**
     * #68. Por encima de la existencia responde con el literal del criterio 4 salvo que el usuario
     * tenga `inventario/autorizar-negativo`: **la autorización es del permiso, no de un parámetro**.
     */
    agregarRepuesto(id: number, linea: LineaDeRepuestoNueva): Promise<OrdenDeTrabajo>;

    /** El id es el de la **línea**, no el del servicio o el producto. */
    quitarServicio(id: number, lineaId: number): Promise<OrdenDeTrabajo>;
    quitarRepuesto(id: number, lineaId: number): Promise<OrdenDeTrabajo>;

    /**
     * Registro de actividad y horas (#69).
     *
     * **Actualiza** la asignación del #67, no agrega una fila. Devuelve la orden completa con el total
     * ya recalculado, para que el detalle muestre el número nuevo sin recargar (criterio 4).
     *
     * Un mecánico sólo puede registrar **la suya y en órdenes que tiene asignadas** (criterio 5); con
     * `ordenes/aprobar` se puede registrar la de otro. **La regla la impone la API**, no la pantalla.
     */
    registrarActividad(id: number, datos: ActividadDeOrden): Promise<OrdenDeTrabajo>;

    /**
     * Consumo de repuestos (#70). **Sin parámetros de línea**: consume lo que falte de la orden.
     *
     * Devuelve la orden con la existencia ya actualizada y la señal de existencia mínima, así que la
     * pantalla no necesita una segunda llamada (criterio 4). **Consumir dos veces no descuenta dos
     * veces.**
     */
    /**
     * `bodegaId` es **de dónde sale el material**: cuando el repuesto está en varias bodegas, el
     * mecánico elige. Omitida, cada línea usa la bodega por omisión de su producto —que es lo que se
     * hacía siempre y dejaba una bodega en negativo teniendo existencia en otra—.
     */
    consumirRepuestos(id: number, bodegaId?: number): Promise<OrdenDeTrabajo>;

    /**
     * El catálogo de estados (#71). **Del servidor**, no de una constante del front: los ids arrancan
     * en 1002 y una lista numerada 1..10 consultaría estados que no existen (§11.5 de la guía).
     */
    listarEstados(): Promise<EstadoDeOrden[]>;

    /** El historial con **estado anterior y nuevo** (#71, criterio 4). */
    listarHistorial(id: number): Promise<CambioDeEstadoDeOrden[]>;

    /**
     * Cambio de estado (#71). La observación es **obligatoria**.
     *
     * `'Aprobada'` y `'Entregada'` **se rechazan**: tienen su propia acción (#66 y #76).
     */
    cambiarEstado(id: number, datos: CambioDeEstadoDeOrdenNuevo): Promise<OrdenDeTrabajo>;
}

/**
 * Proveedores (#94).
 *
 * **Sin `eliminar`**, y es deliberado: el criterio 6 no nombra un `_Eliminar`, el proyecto desactiva en
 * vez de borrar, y borrar un proveedor con compras rompería la trazabilidad (misma decisión del #86).
 */
export interface ProveedoresService {
    /** `soloActivos` es lo que consume el catálogo de compras: un desactivado no se ofrece (criterio 4). */
    listar(soloActivos?: boolean): Promise<Proveedor[]>;
    obtener(id: number): Promise<Proveedor | null>;

    /** Criterio 3, **antes** de que el usuario termine de llenar el formulario. */
    validarIdentificacion(identificacion: string, proveedorId?: number): Promise<{ disponible: boolean }>;

    crear(datos: ProveedorNuevo): Promise<Proveedor>;
    actualizar(id: number, datos: ProveedorNuevo): Promise<Proveedor>;

    /** Criterio 4: desactivar **conserva el historial**. */
    cambiarEstado(id: number, activo: boolean): Promise<Proveedor>;

    /* --- #95: productos suministrados --- */

    listarProductos(proveedorId: number): Promise<ProductoDelProveedor[]>;

    /** **Rechaza** el duplicado con el literal del criterio 3; corregir el precio es otra operación. */
    asignarProducto(proveedorId: number, productoId: number, precioCompra: number): Promise<ProductoDelProveedor[]>;

    /** §2.b: el costo de referencia cambia y se corrige sin borrar la asociación. */
    actualizarPrecioCompra(proveedorId: number, productoId: number, precioCompra: number): Promise<ProductoDelProveedor[]>;

    /** **Las dos claves**: la tabla no tiene id propio. */
    eliminarProducto(proveedorId: number, productoId: number): Promise<ProductoDelProveedor[]>;

    /* --- #95: contactos --- */

    listarContactos(proveedorId: number): Promise<ContactoDelProveedor[]>;
    agregarContacto(proveedorId: number, datos: ContactoNuevo): Promise<ContactoDelProveedor[]>;
    actualizarContacto(proveedorId: number, contactoId: number, datos: ContactoNuevo): Promise<ContactoDelProveedor[]>;

    /** **Borra de verdad**: la tabla no tiene `Estado`. Por eso la pantalla confirma (criterio 5). */
    eliminarContacto(proveedorId: number, contactoId: number): Promise<ContactoDelProveedor[]>;

    /* --- #96: compras y saldos (sólo lectura) --- */

    /** Paginado **en el servidor**, de la compra más vieja a la más nueva. */
    listarCompras(proveedorId: number, filtros?: FiltrosDeComprasDeProveedor): Promise<PaginaDeCompras>;

    /** El total y el detalle **en la misma llamada**: sumarlo en dos lados da distinto. */
    obtenerSaldos(proveedorId: number): Promise<SaldosDelProveedor>;
}

/**
 * Compras (#97, y base del #98 al #100).
 *
 * **No mueve inventario**: la compra nace pendiente de confirmación y las existencias son el #98.
 */
export interface ComprasService {
    /** #100 — paginada **en el servidor**, con los filtros del criterio 2. */
    listar(filtros?: FiltrosDeCompras): Promise<PaginaDeComprasLista>;

    /** #100, criterio 3 — la cabecera con sus líneas **y sus pagos**. */
    obtener(id: number): Promise<Compra | null>;

    /** Del servidor, nunca de una constante del front (§11.5). */
    listarEstados(): Promise<EstadoDeCompra[]>;

    /** Catálogo **compartido** con ventas y pagos. */
    listarFormasDePago(): Promise<FormaDePago[]>;

    /**
     * Registra la compra con sus líneas y, según la modalidad, su primer pago.
     *
     * La modalidad **no se guarda**: decide qué pago se crea y después se deriva del saldo.
     */
    crear(datos: CompraNueva): Promise<Compra>;

    /** Sólo sobre una compra **pendiente de confirmación**. */
    agregarLinea(id: number, datos: LineaDeCompraNueva): Promise<Compra>;

    /**
     * #98 — confirma la compra y **actualiza el inventario**, todo en una transacción.
     *
     * `bodegaId` opcional: sin él cada producto entra a su bodega por omisión.
     */
    confirmar(id: number, bodegaId?: number): Promise<Compra>;

    /**
     * #99 — anula la compra. **El motivo es obligatorio** y queda en la bitácora.
     *
     * Si estaba confirmada, revierte el inventario con un movimiento contrario. La autorización del
     * negativo sale del permiso de la sesión, no del cuerpo.
     */
    anular(id: number, motivo: string): Promise<Compra>;
}

/**
 * Ventas (#101, y base del #102 al #105).
 *
 * **No escribe existencias**: el inventario lo mueve el procedimiento delegando en el único escritor.
 */
export interface VentasService {
    /** #105 — paginada **en el servidor**, con los filtros del criterio 2. */
    listar(filtros?: FiltrosDeVentas): Promise<PaginaDeVentas>;

    obtener(id: number): Promise<Venta | null>;

    /** Del servidor (§11.5). */
    listarEstados(): Promise<EstadoDeVenta[]>;

    /** El límite de descuento, el impuesto por omisión y el id del cliente genérico. */
    obtenerConfiguracion(): Promise<ConfiguracionDeVentas>;

    /**
     * Registra la venta y descuenta el inventario, en una transacción.
     *
     * Las dos autorizaciones —existencia negativa y descuento sobre el límite— salen de los permisos
     * de la sesión, no del cuerpo.
     */
    crear(datos: VentaNueva): Promise<Venta>;

    agregarLinea(id: number, datos: LineaDeVentaNueva & { bodegaId?: number; motivoAutorizacion?: string }): Promise<Venta>;

    /* --- #102: comprobante --- */

    /** Sólo desde una venta confirmada. Si ya tiene comprobante, rechaza. */
    generarComprobante(ventaId: number): Promise<FacturaDeVenta>;

    /** El comprobante ya generado, para poder **ofrecer abrirlo** tras el rechazo. `null` si no hay. */
    obtenerComprobante(ventaId: number): Promise<FacturaDeVenta | null>;

    /* --- #103: devoluciones --- */

    /** **Devuelve la línea completa**: la tabla no tiene columna de cantidad. */
    registrarDevolucion(ventaId: number, datos: DevolucionNueva): Promise<Venta>;

    listarDevoluciones(ventaId: number): Promise<DevolucionDeVenta[]>;

    /* --- #104: anulación --- */

    /** El motivo es obligatorio y **queda sólo en la bitácora**. */
    anular(ventaId: number, motivo: string): Promise<Venta>;

    /** El motivo de la anulación, desde la bitácora: no hay otra fuente. */
    obtenerMotivoAnulacion(ventaId: number): Promise<MotivoDeAnulacion | null>;
}

/**
 * Facturación (#106, y base del #107 al #110).
 *
 * **`sp_Facturas_Insertar` es el escritor único de `Facturas`** y lo comparte con el #102.
 */
/**
 * Pagos (#111).
 *
 * El cobro vive en su propio servicio aunque la ruta cuelgue de la factura: la clave es
 * `pagos/registrar` y no `facturas/registrar`.
 */
export interface PagosService {
    /** Los ids de forma de pago **vienen del servidor** (§11.5). */
    listarFormasDePago(): Promise<FormaDePago[]>;

    /** Devuelve la **factura recargada**, con su saldo y estado nuevos: la pantalla no resta nada. */
    registrar(facturaId: number, datos: PagoNuevo): Promise<Factura>;

    /**
     * #112 — el cuadre: facturado, pagado, saldo guardado y saldo calculado.
     *
     * El total pagado lo suma **el servidor**, no el navegador sobre la página que tiene a mano.
     */
    obtenerCuadre(facturaId: number): Promise<CuadreDeFactura>;

    /* --- #113 --- */

    /** Paginado y filtrado **en el servidor**, con el arqueo del rango completo. */
    listar(filtros?: FiltrosDePagos): Promise<PaginaDePagos>;

    /** Los cajeros que efectivamente recibieron pagos. */
    listarCajeros(): Promise<CajeroConPagos[]>;
}

/** Garantías (#114 al #117). */
export interface GarantiasService {
    listarCatalogos(): Promise<CatalogosDeGarantias>;

    /** #115 — paginado y filtrado **en el servidor**. */
    listar(filtros?: FiltrosDeGarantias): Promise<PaginaDeGarantias>;

    /** #115, criterio 3 — **no se llama al abrir la pantalla**: duplicaría la campana en cada recarga. */
    notificarProximasAVencer(): Promise<{ generadas: number }>;

    obtener(id: number): Promise<Garantia>;

    /** Sin `fechaVencimiento`, la calcula el procedimiento con el plazo configurado. */
    crear(datos: GarantiaNueva): Promise<Garantia>;

    /* --- #116 --- */

    listarEstadosDeReclamo(): Promise<{ id: number; nombre: string }[]>;
    listarReclamos(garantiaId: number): Promise<ReclamoDeGarantia[]>;

    /**
     * Con la garantía vencida y sin `confirmadoVencida`, la API responde **409 con el literal del
     * criterio 2**: la advertencia vive en el servidor, no sólo en la pantalla.
     */
    crearReclamo(datos: ReclamoNuevo): Promise<ReclamoDeGarantia>;

    /* --- #117 --- */

    /** Si se puede generar la orden de garantía y con qué. */
    obtenerContextoDeOrden(reclamoId: number): Promise<ContextoDeOrdenDeGarantia>;

    /** El resultado **es** el estado: `Procede` o `No procede`. */
    resolverReclamo(reclamoId: number, datos: ResolucionDeReclamoNueva): Promise<ResolucionDeReclamo>;
}

/** Notificaciones (#118 al #120). El usuario **sale de la sesión**, nunca de un parámetro. */
export interface NotificacionesService {
    listar(filtros?: { soloNoLeidas?: boolean; tipoNotificacionId?: number; pagina?: number; tamanioPagina?: number }): Promise<PaginaDeNotificaciones>;
    listarTipos(): Promise<{ id: number; nombre: string }[]>;
    marcarLeida(id: number): Promise<{ noLeidas: number }>;

    /** Criterio 5 del #119: la confirmación la pide la pantalla. */
    marcarTodasLeidas(): Promise<{ marcadas: number; noLeidas: number }>;

    /** #118 — el barrido. Requiere una clave de operación, no de consulta. */
    generarPendientes(): Promise<ResultadoDelBarrido>;
}

export interface FacturasService {
    /** #110 — paginada **en el servidor**, con los filtros del criterio 2. */
    listar(filtros?: FiltrosDeFacturas): Promise<PaginaDeFacturas>;
    obtener(id: number): Promise<Factura | null>;
    listarEstados(): Promise<EstadoDeFactura[]>;

    /** Los datos del taller y el límite de descuento, **del servidor** (§11.5). */
    obtenerDatosDelTaller(): Promise<DatosDelTaller>;

    /**
     * Emite la factura. Nace **`Pendiente` y sin forma de pago**: la registra el #111.
     *
     * El descuento sobre el límite exige `ventas/aplicar-descuento`, que sale de la sesión.
     */
    crear(datos: FacturaNueva): Promise<Factura>;

    agregarProducto(id: number, datos: { productoId: number; cantidad: number; precioUnitario: number }): Promise<Factura>;
    agregarServicio(id: number, datos: { servicioId: number; cantidad: number; precioUnitario: number }): Promise<Factura>;

    /* --- #107 y #108 --- */

    /** Recalcula el saldo desde los pagos y deriva el estado. **Único camino** al saldo. */
    actualizarEstadoYSaldo(id: number, estado?: string): Promise<Factura>;

    /** El motivo es obligatorio y queda **sólo en la bitácora**. No toca inventario ni pagos. */
    anular(id: number, motivo: string): Promise<Factura>;

    obtenerMotivoAnulacion(id: number): Promise<MotivoDeAnulacionFactura | null>;

    /* --- #109: impresión --- */

    /** La factura con los datos del taller, en **una sola consulta**. No devuelve un PDF. */
    obtenerParaImpresion(id: number): Promise<FacturaParaImpresion>;
}

/**
 * Reportes (#121 al #126). **No es el contrato de los 21** — sólo los tres que este bloque le da
 * pantalla propia con gráfico (RF-069, #126). El resto del catálogo (`GET /reportes/catalogo`) no
 * tiene service ni pantalla todavía: es deuda declarada, ver docs/DUDAS-121-136.md, sección #126.
 */
export interface ReportesService {
    estadoDeOrdenes(): Promise<CategoriaDeOrdenes[]>;
    clientesConMasVisitas(): Promise<ClienteConVisitas[]>;
    vehiculosPorMarcaYModelo(): Promise<VehiculoPorMarcaYModelo[]>;
    /** #127, PAN-03: los dos gráficos del panel reusan estos dos reportes ya existentes. */
    ventasPorCategoria(): Promise<VentaPorCategoria[]>;
    serviciosMasSolicitados(): Promise<ServicioMasSolicitado[]>;
    /** #127, PAN-02: el indicador de facturas pendientes reusa REP-17 tal cual. */
    facturasPendientesDePago(): Promise<FacturaPendiente[]>;
    /**
     * #291, PAN-02: "ventas del día". REP-08 con `desde=hasta=hoy` (calculado por quien llama,
     * en hora del taller — ver `Dashboard` en `app/(main)/page.tsx`).
     */
    ventasPorPeriodo(desde: string, hasta: string): Promise<VentaPorPeriodo[]>;
    /** #291, PAN-02: "ingresos del mes" — mitad servicios de REP-15. */
    ingresosPorServicios(desde: string, hasta: string): Promise<IngresoPorServicio[]>;
    /** #291, PAN-02: "ingresos del mes" — mitad productos de REP-16. */
    ingresosPorVentaDeProductos(desde: string, hasta: string): Promise<IngresoPorProducto[]>;
    /** #291, PAN-02: "vehículos en taller" — ver docs/DUDAS-289-292.md sección #291. */
    vehiculosEnTaller(): Promise<VehiculosEnTaller>;
    /* --- #290: catálogo completo y pantalla genérica para los 18 reportes sin gráfico --- */
    /** Los 21 reportes de RF-068, con su `ruta` y si ya tiene pantalla con gráfico. */
    obtenerCatalogo(): Promise<ReporteDelCatalogo[]>;
    /**
     * Filas de cualquiera de los 18 reportes sin pantalla propia — `ruta` es el segmento del
     * catálogo (p. ej. `ventas-por-vendedor`). El shape de cada fila lo decide el reporte; por
     * eso la pantalla genérica no tipa el resultado más que `FilaDeReporte[]`.
     */
    obtenerFilas(ruta: string, filtro: FiltroDeReporte): Promise<FilaDeReporte[]>;
    /** Mismo endpoint que `obtenerFilas`, con `?formato=csv` — devuelve el archivo, no JSON. */
    descargarCsv(ruta: string, filtro: FiltroDeReporte): Promise<Blob>;
    /** REP-21: ficha de historial completo de un vehículo (no es una tabla). */
    historialVehiculo(vehiculoId: number): Promise<HistorialCompletoVehiculo>;
}