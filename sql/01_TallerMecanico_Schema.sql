/* ============================================================
   Credenciales de la base de datos en Plesk (Hosting)
   Servidor: tiusr23pl.cuc-carrera-ti.ac.cr
   Usuario: AdminTallerMecanico
   Contraseña: TallerMecanico123
   ============================================================*/ 

/* ============================================================
   BASE DE DATOS: tiusr23pl_TallerMecanicoDB
   Script de creación de estructura
   ============================================================ */

IF DB_ID('tiusr23pl_TallerMecanicoDB') IS NULL
BEGIN
    CREATE DATABASE tiusr23pl_TallerMecanicoDB;
END
GO

USE tiusr23pl_TallerMecanicoDB;
GO

/* ============================================================
   1. CATÁLOGOS DE SEGURIDAD
   ============================================================ */

CREATE TABLE Roles (
    RolID       INT IDENTITY(1,1) PRIMARY KEY,
    Nombre      VARCHAR(100) NOT NULL,
    Descripcion VARCHAR(200) NULL,
    Estado      BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE Permisos (
    PermisoID   INT IDENTITY(1,1) PRIMARY KEY,
    Nombre      VARCHAR(100) NOT NULL,
    Descripcion VARCHAR(200) NULL,
    Modulo      VARCHAR(100) NULL,
    Estado      BIT NOT NULL DEFAULT 1
);
GO

/* ============================================================
   2. CATÁLOGOS DE VEHÍCULOS
   ============================================================ */

CREATE TABLE MarcasVehiculos (
    MarcaVehiculoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre          VARCHAR(100) NOT NULL,
    Estado          BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE TiposCombustible (
    TipoCombustibleID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre             VARCHAR(100) NOT NULL,
    Estado             BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE ModelosVehiculos (
    ModeloVehiculoID INT IDENTITY(1,1) PRIMARY KEY,
    MarcaID          INT NOT NULL,
    Nombre           VARCHAR(100) NOT NULL,
    Estado           BIT NOT NULL DEFAULT 1,
    CONSTRAINT FK_ModelosVehiculos_Marca 
    FOREIGN KEY (MarcaID) 
    REFERENCES MarcasVehiculos(MarcaVehiculoID)
);
GO

CREATE TABLE CategoriasVehiculos (
    CatVehiculoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre        VARCHAR(100) NOT NULL,
    Estado        BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE TiposVehiculos (
    TipoVehiculoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre         VARCHAR(100) NOT NULL,
    Estado         BIT NOT NULL DEFAULT 1
);
GO

/* ============================================================
   3. CATÁLOGOS DE PROCESOS Y ESTADOS
   ============================================================ */

CREATE TABLE EstadosCitas (
    EstadoCitaID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre       VARCHAR(100) NOT NULL,
    Estado       BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE EstadosOrdenTrabajo (
    EstadoOrdenTrabajoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre               VARCHAR(100) NOT NULL,
    Estado               BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE EstadosDiagnosticos (
    EstadoDiagnosticoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre              VARCHAR(100) NOT NULL,
    Estado              BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE EstadosFactura (
    EstadoFactura INT IDENTITY(1,1) PRIMARY KEY,
    Nombre        VARCHAR(100) NOT NULL,
    Estado        BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE EstadosCotizaciones (
    EstadoCotizacionID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre             VARCHAR(100) NOT NULL,
    Estado             BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE TiposMovimientosInventario (
    TipoMovInventarioID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre               VARCHAR(100) NOT NULL,
    Estado               BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE EstadosVentas (
    EstadoVentaID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre        VARCHAR(100) NOT NULL,
    Estado        BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE EstadosCompras (
    EstadoCompraID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre         VARCHAR(100) NOT NULL,
    Estado         BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE EstadosGarantias (
    EstadoGarantiaID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre           VARCHAR(100) NOT NULL,
    Estado           BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE EstadosReclamosGarantias (
    EstadoReclamoGarantiaID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre                  VARCHAR(100) NOT NULL,
    Estado                  BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE EstadosPagos (
    EstadoPagoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre       VARCHAR(100) NOT NULL,
    Estado       BIT NOT NULL DEFAULT 1
);
GO

/* ============================================================
   4. CATÁLOGOS COMERCIALES
   ============================================================ */

CREATE TABLE CategoriasServicios (
    CatServicioID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre        VARCHAR(100) NOT NULL,
    Estado        BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE Bodegas (
    BodegaID  INT IDENTITY(1,1) PRIMARY KEY,
    Nombre    VARCHAR(100) NOT NULL,
    Ubicacion VARCHAR(175) NULL,
    Estado    BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE CategoriasProductos (
    CatProductoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre        VARCHAR(100) NOT NULL,
    Estado        BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE UnidadesMedida (
    UnidadMedidaID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre         VARCHAR(100) NOT NULL,
    Abreviatura    VARCHAR(5) NULL,
    Estado         BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE TiposProductos (
    TipoProductoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre         VARCHAR(100) NOT NULL,
    Estado         BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE Impuestos (
    ImpuestoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre     VARCHAR(100) NOT NULL,
    Porcentaje DECIMAL(5,2) NOT NULL,
    Estado     BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE FormasPago (
    FormaPagoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre      VARCHAR(100) NOT NULL,
    Estado      BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE MarcasProductos (
    MarcaProductoID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre          VARCHAR(100) NOT NULL,
    Estado          BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE TiposCuberturasGarantias (
    TipoCuberturaGarantia INT IDENTITY(1,1) PRIMARY KEY,
    Nombre                VARCHAR(100) NOT NULL,
    Estado                BIT NOT NULL DEFAULT 1
);
GO

/* ============================================================
   5. TABLAS CENTRALES
   ============================================================ */

CREATE TABLE Empleados (
    EmpleadoID       INT IDENTITY(1,1) PRIMARY KEY,
    Identificacion   VARCHAR(20) NOT NULL,
    Nombre           VARCHAR(150) NOT NULL,
    Telefono         VARCHAR(20) NULL,
    Correo           VARCHAR(100) NULL,
    Direccion        VARCHAR(200) NULL,
    FechaContratacion DATE NULL,
    Puesto           VARCHAR(50) NULL,
    Especialidad     VARCHAR(100) NULL,
    EstadoLaboral    BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE Usuarios (
    UsuarioID        INT IDENTITY(1,1) PRIMARY KEY,
    NombreUsuario    VARCHAR(50) NOT NULL,
    Correo           VARCHAR(100) NULL,
    ContraseniaHash  VARCHAR(256) NOT NULL,
    Sal              VARBINARY(64) NOT NULL,
    Estado           BIT NOT NULL DEFAULT 1,
    FechaCreacion    DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    UltimoAcceso     DATETIME2 NULL,
    IntentosFallidos INT NOT NULL DEFAULT 0,
    BloqueadoHasta   DATETIME2 NULL,
    EmpleadoID       INT NOT NULL,
    CONSTRAINT FK_Usuarios_Empleado FOREIGN KEY (EmpleadoID) REFERENCES Empleados(EmpleadoID)
);
GO

CREATE TABLE RolesXUsuarios (
    UsuarioID INT NOT NULL,
    RolID     INT NOT NULL,
    CONSTRAINT PK_RolesXUsuarios PRIMARY KEY (UsuarioID, RolID),
    CONSTRAINT FK_RolesXUsuarios_Usuario FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID),
    CONSTRAINT FK_RolesXUsuarios_Rol FOREIGN KEY (RolID) REFERENCES Roles(RolID)
);
GO

CREATE TABLE PermisosXRoles (
    RolID     INT NOT NULL,
    PermisoID INT NOT NULL,
    CONSTRAINT PK_PermisosXRoles PRIMARY KEY (RolID, PermisoID),
    CONSTRAINT FK_PermisosXRoles_Rol FOREIGN KEY (RolID) REFERENCES Roles(RolID),
    CONSTRAINT FK_PermisosXRoles_Permiso FOREIGN KEY (PermisoID) REFERENCES Permisos(PermisoID)
);
GO

CREATE TABLE Clientes (
    ClienteID      INT IDENTITY(1,1) PRIMARY KEY,
    TipoCliente    VARCHAR(10) NOT NULL,
    Identificacion VARCHAR(20) NOT NULL,
    Nombre         VARCHAR(150) NOT NULL,
    Telefono       VARCHAR(20) NULL,
    Correo         VARCHAR(100) NULL,
    Direccion      VARCHAR(200) NULL,
    Estado         BIT NOT NULL DEFAULT 1,
    FechaRegistro  DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT CK_Clientes_TipoCliente CHECK (TipoCliente IN ('Fisico','Juridico'))
);
GO

CREATE TABLE Vehiculos (
    VehiculoID           INT IDENTITY(1,1) PRIMARY KEY,
    ClienteID            INT NOT NULL,
    Placa                VARCHAR(15) NOT NULL,
    VIN                  VARCHAR(30) NULL,
    MarcaID              INT NOT NULL,
    ModeloID             INT NOT NULL,
    Anio                 INT NULL,
    TipoVehiculoID       INT NOT NULL,
    TipoCombustibleID    INT NOT NULL,
    CategoriaVehiculoID  INT NOT NULL,
    Color                VARCHAR(30) NULL,
    Cilindraje           VARCHAR(15) NULL,
    KilometrajeActual    INT NULL,
    FechaIngresoRegistro DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    Observaciones        VARCHAR(300) NULL,
    Estado               BIT NOT NULL DEFAULT 1,
    CONSTRAINT FK_Vehiculos_Cliente FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    CONSTRAINT FK_Vehiculos_Marca FOREIGN KEY (MarcaID) REFERENCES MarcasVehiculos(MarcaVehiculoID),
    CONSTRAINT FK_Vehiculos_Modelo FOREIGN KEY (ModeloID) REFERENCES ModelosVehiculos(ModeloVehiculoID),
    CONSTRAINT FK_Vehiculos_TipoVehiculo FOREIGN KEY (TipoVehiculoID) REFERENCES TiposVehiculos(TipoVehiculoID),
    CONSTRAINT FK_Vehiculos_TipoCombustible FOREIGN KEY (TipoCombustibleID) REFERENCES TiposCombustible(TipoCombustibleID),
    CONSTRAINT FK_Vehiculos_CategoriaVehiculo FOREIGN KEY (CategoriaVehiculoID) REFERENCES CategoriasVehiculos(CatVehiculoID)
);
GO

/* ============================================================
   6. CATÁLOGOS COMERCIALES DEPENDIENTES (Servicios / Productos / Proveedores)
   ============================================================ */

CREATE TABLE Servicios (
    ServicioID        INT IDENTITY(1,1) PRIMARY KEY,
    CodigoInterno     VARCHAR(15) NOT NULL,
    Nombre            VARCHAR(100) NOT NULL,
    Descripcion       VARCHAR(300) NULL,
    CategoriaServicioID INT NOT NULL,
    PrecioBase        DECIMAL(12,2) NOT NULL,
    ImpuestoID        INT NOT NULL,
    Estado            BIT NOT NULL DEFAULT 1,
    CONSTRAINT FK_Servicios_Categoria FOREIGN KEY (CategoriaServicioID) REFERENCES CategoriasServicios(CatServicioID),
    CONSTRAINT FK_Servicios_Impuesto FOREIGN KEY (ImpuestoID) REFERENCES Impuestos(ImpuestoID)
);
GO

CREATE TABLE Proveedores (
    ProveedorID       INT IDENTITY(1,1) PRIMARY KEY,
    TipoIdentificacion VARCHAR(15) NULL,
    Identificacion    VARCHAR(20) NOT NULL,
    RazonSocial       VARCHAR(150) NOT NULL,
    Telefono          VARCHAR(20) NULL,
    Correo            VARCHAR(100) NULL,
    Direccion         VARCHAR(200) NULL,
    CondicionesPago   VARCHAR(100) NULL,
    Estado            BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE ContactosProveedor (
    ContactoProveedorID INT IDENTITY(1,1) PRIMARY KEY,
    ProveedorID         INT NOT NULL,
    Nombre              VARCHAR(100) NOT NULL,
    Telefono            VARCHAR(20) NULL,
    Correo              VARCHAR(100) NULL,
    Cargo               VARCHAR(50) NULL,
    CONSTRAINT FK_ContactosProveedor_Proveedor FOREIGN KEY (ProveedorID) REFERENCES Proveedores(ProveedorID)
);
GO

CREATE TABLE Productos (
    ProductoID        INT IDENTITY(1,1) PRIMARY KEY,
    CodigoInterno     VARCHAR(20) NOT NULL,
    CodigoBarras      VARCHAR(30) NULL,
    Nombre            VARCHAR(150) NOT NULL,
    Descripcion       VARCHAR(300) NULL,
    MarcaProductoID   INT NOT NULL,
    CategoriaProductoID INT NOT NULL,
    TipoProductoID    INT NOT NULL,
    UnidadMedidaID    INT NOT NULL,
    PrecioVenta       DECIMAL(12,2) NOT NULL,
    ImpuestoID        INT NOT NULL,
    ExistenciaMinima  DECIMAL(10,2) NOT NULL DEFAULT 0,
    ExistenciaMaxima  DECIMAL(10,2) NULL,
    BodegaID          INT NOT NULL,
    UbicacionBodega   VARCHAR(100) NULL,
    Estado            BIT NOT NULL DEFAULT 1,
    CONSTRAINT FK_Productos_Marca FOREIGN KEY (MarcaProductoID) REFERENCES MarcasProductos(MarcaProductoID),
    CONSTRAINT FK_Productos_Categoria FOREIGN KEY (CategoriaProductoID) REFERENCES CategoriasProductos(CatProductoID),
    CONSTRAINT FK_Productos_Tipo FOREIGN KEY (TipoProductoID) REFERENCES TiposProductos(TipoProductoID),
    CONSTRAINT FK_Productos_UnidadMedida FOREIGN KEY (UnidadMedidaID) REFERENCES UnidadesMedida(UnidadMedidaID),
    CONSTRAINT FK_Productos_Impuesto FOREIGN KEY (ImpuestoID) REFERENCES Impuestos(ImpuestoID),
    CONSTRAINT FK_Productos_Bodega FOREIGN KEY (BodegaID) REFERENCES Bodegas(BodegaID)
);
GO

CREATE TABLE ExistenciasProductos (
    ProductoID       INT NOT NULL,
    BodegaID         INT NOT NULL,
    ExistenciaActual DECIMAL(10,2) NOT NULL DEFAULT 0,
    CONSTRAINT PK_ExistenciasProductos PRIMARY KEY (ProductoID, BodegaID),
    CONSTRAINT FK_ExistenciasProductos_Producto FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    CONSTRAINT FK_ExistenciasProductos_Bodega FOREIGN KEY (BodegaID) REFERENCES Bodegas(BodegaID)
);
GO

CREATE TABLE ProductosXProveedores (
    ProductoID   INT NOT NULL,
    ProveedorID  INT NOT NULL,
    PrecioCompra DECIMAL(12,2) NOT NULL,
    CONSTRAINT PK_ProductosXProveedores PRIMARY KEY (ProductoID, ProveedorID),
    CONSTRAINT FK_ProductosXProveedores_Producto FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    CONSTRAINT FK_ProductosXProveedores_Proveedor FOREIGN KEY (ProveedorID) REFERENCES Proveedores(ProveedorID)
);
GO

CREATE TABLE ProductosXVehiculosCompatibles (
    ProductoID      INT NOT NULL,
    MarcaVehiculoID INT NOT NULL,
    ModeloVehiculoID INT NOT NULL,
    AnioDesde       INT NULL,
    AnioHasta       INT NULL,
    CONSTRAINT PK_ProductosXVehiculosCompatibles PRIMARY KEY (ProductoID, MarcaVehiculoID, ModeloVehiculoID),
    CONSTRAINT FK_PXVC_Producto FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    CONSTRAINT FK_PXVC_Marca FOREIGN KEY (MarcaVehiculoID) REFERENCES MarcasVehiculos(MarcaVehiculoID),
    CONSTRAINT FK_PXVC_Modelo FOREIGN KEY (ModeloVehiculoID) REFERENCES ModelosVehiculos(ModeloVehiculoID)
);
GO

CREATE TABLE MovimientosInventario (
    MovInventarioID    INT IDENTITY(1,1) PRIMARY KEY,
    ProductoID         INT NOT NULL,
    BodegaID           INT NOT NULL,
    TipoMovInventarioID INT NOT NULL,
    Cantidad           DECIMAL(10,2) NOT NULL,
    FechaHora          DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    UsuarioID          INT NOT NULL,
    DocumentoReferencia VARCHAR(50) NULL,
    ExistenciaAnterior DECIMAL(10,2) NULL,
    ExistenciaPosterior DECIMAL(10,2) NULL,
    Observaciones      VARCHAR(300) NULL,
    CONSTRAINT FK_MovInv_Producto FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    CONSTRAINT FK_MovInv_Bodega FOREIGN KEY (BodegaID) REFERENCES Bodegas(BodegaID),
    CONSTRAINT FK_MovInv_Tipo FOREIGN KEY (TipoMovInventarioID) REFERENCES TiposMovimientosInventario(TipoMovInventarioID),
    CONSTRAINT FK_MovInv_Usuario FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID)
);
GO

CREATE TABLE Compras (
    CompraID          INT IDENTITY(1,1) PRIMARY KEY,
    CodigoCompra      VARCHAR(20) NOT NULL,
    ProveedorID       INT NOT NULL,
    NumFacturaProveedor VARCHAR(30) NULL,
    Fecha             DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    Subtotal          DECIMAL(12,2) NOT NULL DEFAULT 0,
    Impuestos         DECIMAL(12,2) NOT NULL DEFAULT 0,
    Descuentos        DECIMAL(12,2) NOT NULL DEFAULT 0,
    Total             DECIMAL(12,2) NOT NULL DEFAULT 0,
    SaldoPendiente    DECIMAL(12,2) NOT NULL DEFAULT 0,
    EstadoCompraID    INT NOT NULL,
    UsuarioID         INT NOT NULL,
    CONSTRAINT FK_Compras_Proveedor FOREIGN KEY (ProveedorID) REFERENCES Proveedores(ProveedorID),
    CONSTRAINT FK_Compras_Estado FOREIGN KEY (EstadoCompraID) REFERENCES EstadosCompras(EstadoCompraID),
    CONSTRAINT FK_Compras_Usuario FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID)
);
GO

CREATE TABLE DetallesCompras (
    DetalleCompraID INT IDENTITY(1,1) PRIMARY KEY,
    CompraID        INT NOT NULL,
    ProductoID      INT NOT NULL,
    Cantidad        DECIMAL(10,2) NOT NULL,
    CostoUnitario   DECIMAL(12,2) NOT NULL,
    CONSTRAINT FK_DetallesCompras_Compra FOREIGN KEY (CompraID) REFERENCES Compras(CompraID),
    CONSTRAINT FK_DetallesCompras_Producto FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID)
);
GO

CREATE TABLE PagosCompras (
    PagoCompraID    INT IDENTITY(1,1) PRIMARY KEY,
    CompraID        INT NOT NULL,
    Monto           DECIMAL(12,2) NOT NULL,
    FormaPagoID     INT NOT NULL,
    NumeroReferencia VARCHAR(50) NULL,
    FechaHora       DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    UsuarioID       INT NOT NULL,
    Observaciones   VARCHAR(300) NULL,
    CONSTRAINT FK_PagosCompras_Compra FOREIGN KEY (CompraID) REFERENCES Compras(CompraID),
    CONSTRAINT FK_PagosCompras_FormaPago FOREIGN KEY (FormaPagoID) REFERENCES FormasPago(FormaPagoID),
    CONSTRAINT FK_PagosCompras_Usuario FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID)
);
GO

/* ============================================================
   7. PROCESO OPERATIVO DEL TALLER
   ============================================================ */

CREATE TABLE Citas (
    CitaID              INT IDENTITY(1,1) PRIMARY KEY,
    CodigoCita          VARCHAR(20) NOT NULL,
    ClienteID           INT NOT NULL,
    VehiculoID          INT NOT NULL,
    ServicioID          INT NOT NULL,
    EmpleadoAsignadoID  INT NOT NULL,
    FechaHora           DATETIME2 NOT NULL,
    DuracionEstimadaMin INT NULL,
    EstadoCitaID        INT NOT NULL,
    Observaciones        VARCHAR(300) NULL,
    CONSTRAINT FK_Citas_Cliente FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    CONSTRAINT FK_Citas_Vehiculo FOREIGN KEY (VehiculoID) REFERENCES Vehiculos(VehiculoID),
    CONSTRAINT FK_Citas_Servicio FOREIGN KEY (ServicioID) REFERENCES Servicios(ServicioID),
    CONSTRAINT FK_Citas_Empleado FOREIGN KEY (EmpleadoAsignadoID) REFERENCES Empleados(EmpleadoID),
    CONSTRAINT FK_Citas_Estado FOREIGN KEY (EstadoCitaID) REFERENCES EstadosCitas(EstadoCitaID)
);
GO

CREATE TABLE Recepciones (
    RecepcionID          INT IDENTITY(1,1) PRIMARY KEY,
    CodigoRecepcion      VARCHAR(20) NOT NULL,
    ClienteID            INT NOT NULL,
    VehiculoID           INT NOT NULL,
    FechaHoraIngreso     DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    KilometrajeActual    INT NULL,
    NivelCombustible     VARCHAR(10) NULL,
    MotivoVisita         VARCHAR(200) NULL,
    DescripcionProblema  VARCHAR(500) NULL,
    EmpleadoRecibeID     INT NOT NULL,
    FechaEstimadaEntrega DATETIME2 NULL,
    Observaciones        VARCHAR(300) NULL,
    CONSTRAINT FK_Recepciones_Cliente FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    CONSTRAINT FK_Recepciones_Vehiculo FOREIGN KEY (VehiculoID) REFERENCES Vehiculos(VehiculoID),
    CONSTRAINT FK_Recepciones_Empleado FOREIGN KEY (EmpleadoRecibeID) REFERENCES Empleados(EmpleadoID)
);
GO

CREATE TABLE RecepcionesAccesorios (
    RecepcionAccesorioID INT IDENTITY(1,1) PRIMARY KEY,
    RecepcionID           INT NOT NULL,
    Descripcion            VARCHAR(150) NULL,
    CONSTRAINT FK_RecepcionesAccesorios_Recepcion FOREIGN KEY (RecepcionID) REFERENCES Recepciones(RecepcionID)
);
GO

CREATE TABLE RecepcionesFotos (
    RecepcionFotoID INT IDENTITY(1,1) PRIMARY KEY,
    RecepcionID      INT NOT NULL,
    RutaArchivo      VARCHAR(300) NOT NULL,
    FechaCarga       DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    CONSTRAINT FK_RecepcionesFotos_Recepcion FOREIGN KEY (RecepcionID) REFERENCES Recepciones(RecepcionID)
);
GO

CREATE TABLE RecepcionesDanios (
    RecepcionDaniosID INT IDENTITY(1,1) PRIMARY KEY,
    RecepcionID        INT NOT NULL,
    Descripcion         VARCHAR(200) NULL,
    ZonaVehiculo        VARCHAR(100) NULL,
    CONSTRAINT FK_RecepcionesDanios_Recepcion FOREIGN KEY (RecepcionID) REFERENCES Recepciones(RecepcionID)
);
GO

CREATE TABLE Diagnosticos (
    DiagnosticoID              INT IDENTITY(1,1) PRIMARY KEY,
    RecepcionID                INT NOT NULL,
    EmpleadoResponsableID      INT NOT NULL,
    FechaHora                  DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    ProblemasEncontrados       VARCHAR(500) NULL,
    PruebasRealizadas          VARCHAR(500) NULL,
    PosiblesCausas             VARCHAR(500) NULL,
    Recomendaciones            VARCHAR(500) NULL,
    ManoObraEstimadaHoras      DECIMAL(5,2) NULL,
    TiempoEstimadoReparacion   VARCHAR(50) NULL,
    CostoEstimado              DECIMAL(12,2) NULL,
    EstadoDiagnosticoID        INT NOT NULL,
    CONSTRAINT FK_Diagnosticos_Recepcion FOREIGN KEY (RecepcionID) REFERENCES Recepciones(RecepcionID),
    CONSTRAINT FK_Diagnosticos_Empleado FOREIGN KEY (EmpleadoResponsableID) REFERENCES Empleados(EmpleadoID),
    CONSTRAINT FK_Diagnosticos_Estado FOREIGN KEY (EstadoDiagnosticoID) REFERENCES EstadosDiagnosticos(EstadoDiagnosticoID)
);
GO

CREATE TABLE MecanicosXDiagnosticos (
    DiagnosticoID INT NOT NULL,
    EmpleadoID    INT NOT NULL,
    CONSTRAINT PK_MecanicosXDiagnosticos PRIMARY KEY (DiagnosticoID, EmpleadoID),
    CONSTRAINT FK_MecXDiag_Diagnostico FOREIGN KEY (DiagnosticoID) REFERENCES Diagnosticos(DiagnosticoID),
    CONSTRAINT FK_MecXDiag_Empleado FOREIGN KEY (EmpleadoID) REFERENCES Empleados(EmpleadoID)
);
GO

CREATE TABLE RepuestosXDiagnosticos (
    DiagnosticoID INT NOT NULL,
    ProductoID    INT NOT NULL,
    Cantidad      DECIMAL(10,2) NOT NULL,
    CONSTRAINT PK_RepuestosXDiagnosticos PRIMARY KEY (DiagnosticoID, ProductoID),
    CONSTRAINT FK_RepXDiag_Diagnostico FOREIGN KEY (DiagnosticoID) REFERENCES Diagnosticos(DiagnosticoID),
    CONSTRAINT FK_RepXDiag_Producto FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID)
);
GO

CREATE TABLE ServiciosXDiagnosticos (
    DiagnosticoID INT NOT NULL,
    ServicioID    INT NOT NULL,
    CONSTRAINT PK_ServiciosXDiagnosticos PRIMARY KEY (DiagnosticoID, ServicioID),
    CONSTRAINT FK_SXD_Diagnostico FOREIGN KEY (DiagnosticoID) REFERENCES Diagnosticos(DiagnosticoID),
    CONSTRAINT FK_SXD_Servicio FOREIGN KEY (ServicioID) REFERENCES Servicios(ServicioID)
);
GO

CREATE TABLE Cotizacion (
    CotizacionID       INT IDENTITY(1,1) PRIMARY KEY,
    CodigoCotizacion   VARCHAR(20) NOT NULL,
    DiagnosticoID      INT NOT NULL,
    ClienteID          INT NOT NULL,
    VehiculoID         INT NOT NULL,
    FechaEmision       DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    FechaVencimiento   DATETIME2 NULL,
    Subtotal           DECIMAL(12,2) NOT NULL DEFAULT 0,
    Impuestos          DECIMAL(12,2) NOT NULL DEFAULT 0,
    Descuentos         DECIMAL(12,2) NOT NULL DEFAULT 0,
    Total              DECIMAL(12,2) NOT NULL DEFAULT 0,
    Condiciones        VARCHAR(300) NULL,
    EstadoCotizacionID INT NOT NULL,
    UsuarioResuelveID  INT NULL,
    FechaResolucion    DATETIME2 NULL,
    CONSTRAINT FK_Cotizacion_Diagnostico FOREIGN KEY (DiagnosticoID) REFERENCES Diagnosticos(DiagnosticoID),
    CONSTRAINT FK_Cotizacion_Cliente FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    CONSTRAINT FK_Cotizacion_Vehiculo FOREIGN KEY (VehiculoID) REFERENCES Vehiculos(VehiculoID),
    CONSTRAINT FK_Cotizacion_Estado FOREIGN KEY (EstadoCotizacionID) REFERENCES EstadosCotizaciones(EstadoCotizacionID),
    CONSTRAINT FK_Cotizacion_Usuario FOREIGN KEY (UsuarioResuelveID) REFERENCES Usuarios(UsuarioID)
);
GO

CREATE TABLE ServiciosXCotizaciones (
    ServicioXCotizacionID INT IDENTITY(1,1) PRIMARY KEY,
    CotizacionID           INT NOT NULL,
    ServicioID              INT NOT NULL,
    HorasManoObra          DECIMAL(5,2) NULL,
    CostoManoObra          DECIMAL(12,2) NULL,
    Aprobado               BIT NOT NULL DEFAULT 0,
    CONSTRAINT FK_SXC_Cotizacion FOREIGN KEY (CotizacionID) REFERENCES Cotizacion(CotizacionID),
    CONSTRAINT FK_SXC_Servicio FOREIGN KEY (ServicioID) REFERENCES Servicios(ServicioID)
);
GO

CREATE TABLE ProductosXCotizaciones (
    ProductoXCotizacionID INT IDENTITY(1,1) PRIMARY KEY,
    CotizacionID           INT NOT NULL,
    ProductoID              INT NOT NULL,
    Cantidad                DECIMAL(10,2) NOT NULL,
    PrecioUnitario          DECIMAL(12,2) NOT NULL,
    Aprobado                BIT NOT NULL DEFAULT 0,
    CONSTRAINT FK_PXC_Cotizacion FOREIGN KEY (CotizacionID) REFERENCES Cotizacion(CotizacionID),
    CONSTRAINT FK_PXC_Producto FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID)
);
GO

CREATE TABLE OrdenesTrabajo (
    OrdenTrabajoID       INT IDENTITY(1,1) PRIMARY KEY,
    CodigoOrdenTrabajo   VARCHAR(20) NOT NULL,
    CotizacionID         INT NOT NULL,
    ClienteID            INT NOT NULL,
    VehiculoID           INT NOT NULL,
    FechaApertura        DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    FechaEstimadaEntrega DATETIME2 NULL,
    Prioridad            VARCHAR(15) NOT NULL,
    EstadoOrdenID        INT NOT NULL,
    Observaciones         VARCHAR(300) NULL,
    CONSTRAINT FK_OT_Cotizacion FOREIGN KEY (CotizacionID) REFERENCES Cotizacion(CotizacionID),
    CONSTRAINT FK_OT_Cliente FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    CONSTRAINT FK_OT_Vehiculo FOREIGN KEY (VehiculoID) REFERENCES Vehiculos(VehiculoID),
    CONSTRAINT FK_OT_Estado FOREIGN KEY (EstadoOrdenID) REFERENCES EstadosOrdenTrabajo(EstadoOrdenTrabajoID),
    CONSTRAINT CK_OT_Prioridad CHECK (Prioridad IN ('Alta','Media','Baja'))
);
GO

CREATE TABLE EmpleadosXOrdenTrabajo (
    EmpleadoXOrdenTrabajoID INT IDENTITY(1,1) PRIMARY KEY,
    OrdenTrabajoID           INT NOT NULL,
    EmpleadoID               INT NOT NULL,
    ActividadRealizada       VARCHAR(200) NULL,
    FechaInicio              DATETIME2 NULL,
    FechaFin                 DATETIME2 NULL,
    HorasTrabajadas          DECIMAL(6,2) NULL,
    CostoHora                DECIMAL(10,2) NULL,
    EstadoActividad          VARCHAR(20) NULL,
    Observaciones            VARCHAR(300) NULL,
    CONSTRAINT FK_EXOT_OrdenTrabajo FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    CONSTRAINT FK_EXOT_Empleado FOREIGN KEY (EmpleadoID) REFERENCES Empleados(EmpleadoID)
);
GO

CREATE TABLE HistorialEstadosOrdenesTrabajo (
    HistorialEstadoOTID  INT IDENTITY(1,1) PRIMARY KEY,
    OrdenTrabajoID        INT NOT NULL,
    EstadoOrdenTrabajoID  INT NOT NULL,
    UsuarioID             INT NOT NULL,
    FechaHora             DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    Observaciones          VARCHAR(300) NULL,
    CONSTRAINT FK_HEOT_OrdenTrabajo FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    CONSTRAINT FK_HEOT_Estado FOREIGN KEY (EstadoOrdenTrabajoID) REFERENCES EstadosOrdenTrabajo(EstadoOrdenTrabajoID),
    CONSTRAINT FK_HEOT_Usuario FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID)
);
GO

CREATE TABLE RepuestosXOrdenTrabajo (
    RepuestoXOrdenTrabajoID INT IDENTITY(1,1) PRIMARY KEY,
    OrdenTrabajoID           INT NOT NULL,
    ProductoID               INT NOT NULL,
    Cantidad                 DECIMAL(10,2) NOT NULL,
    PrecioUnitario           DECIMAL(12,2) NOT NULL,
    CONSTRAINT FK_RXOT_OrdenTrabajo FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    CONSTRAINT FK_RXOT_Producto FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID)
);
GO

CREATE TABLE ServiciosXOrdenTrabajo (
    ServicioXOrdenTrabajoID INT IDENTITY(1,1) PRIMARY KEY,
    OrdenTrabajoID           INT NOT NULL,
    ServicioID               INT NOT NULL,
    Cantidad                 DECIMAL(10,2) NOT NULL DEFAULT 1,
    PrecioUnitario           DECIMAL(12,2) NOT NULL,
    CONSTRAINT FK_SXOT_OrdenTrabajo FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    CONSTRAINT FK_SXOT_Servicio FOREIGN KEY (ServicioID) REFERENCES Servicios(ServicioID)
);
GO

/* ============================================================
   8. VENTAS, FACTURACIÓN, PAGOS Y GARANTÍAS
   ============================================================ */

CREATE TABLE Ventas (
    VentaID           INT IDENTITY(1,1) PRIMARY KEY,
    CodigoVenta       VARCHAR(20) NOT NULL,
    ClienteID         INT NOT NULL,
    OrdenTrabajoID    INT NULL,
    EmpleadoVendedorID INT NOT NULL,
    EmpleadoCajeroID  INT NULL,
    FechaHora         DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    Subtotal          DECIMAL(12,2) NOT NULL DEFAULT 0,
    Impuestos         DECIMAL(12,2) NOT NULL DEFAULT 0,
    Descuentos        DECIMAL(12,2) NOT NULL DEFAULT 0,
    Total             DECIMAL(12,2) NOT NULL DEFAULT 0,
    FormaPagoID       INT NOT NULL,
    EstadoVentaID     INT NOT NULL,
    CONSTRAINT FK_Ventas_Cliente FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    CONSTRAINT FK_Ventas_OrdenTrabajo FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    CONSTRAINT FK_Ventas_EmpleadoVendedor FOREIGN KEY (EmpleadoVendedorID) REFERENCES Empleados(EmpleadoID),
    CONSTRAINT FK_Ventas_EmpleadoCajero FOREIGN KEY (EmpleadoCajeroID) REFERENCES Empleados(EmpleadoID),
    CONSTRAINT FK_Ventas_FormaPago FOREIGN KEY (FormaPagoID) REFERENCES FormasPago(FormaPagoID),
    CONSTRAINT FK_Ventas_Estado FOREIGN KEY (EstadoVentaID) REFERENCES EstadosVentas(EstadoVentaID)
);
GO

CREATE TABLE DetallesVentas (
    DetalleVentaID INT IDENTITY(1,1) PRIMARY KEY,
    VentaID        INT NOT NULL,
    ProductoID     INT NOT NULL,
    Cantidad       DECIMAL(10,2) NOT NULL,
    PrecioUnitario DECIMAL(10,2) NOT NULL,
    Descuentos     DECIMAL(12,2) NOT NULL DEFAULT 0,
    CONSTRAINT FK_DetallesVentas_Venta FOREIGN KEY (VentaID) REFERENCES Ventas(VentaID),
    CONSTRAINT FK_DetallesVentas_Producto FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID)
);
GO

CREATE TABLE DevolucionesVentas (
    DevolucionVentaID INT IDENTITY(1,1) PRIMARY KEY,
    DetalleVentaID     INT NOT NULL,
    Motivo             VARCHAR(200) NULL,
    Fecha              DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    UsuarioID          INT NOT NULL,
    CONSTRAINT FK_DevolucionesVentas_Detalle FOREIGN KEY (DetalleVentaID) REFERENCES DetallesVentas(DetalleVentaID),
    CONSTRAINT FK_DevolucionesVentas_Usuario FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID)
);
GO

CREATE TABLE Facturas (
    FacturaID        INT IDENTITY(1,1) PRIMARY KEY,
    CodigoFactura    VARCHAR(20) NOT NULL,
    ClienteID        INT NOT NULL,
    OrdenTrabajoID   INT NULL,
    VentaID          INT NULL,
    FechaHora        DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    Subtotal         DECIMAL(12,2) NOT NULL DEFAULT 0,
    Impuestos        DECIMAL(12,2) NOT NULL DEFAULT 0,
    Descuentos       DECIMAL(12,2) NOT NULL DEFAULT 0,
    Total            DECIMAL(12,2) NOT NULL DEFAULT 0,
    SaldoPendiente   DECIMAL(12,2) NOT NULL DEFAULT 0,
    EstadoFacturaID  INT NOT NULL,
    UsuarioEmiteID   INT NOT NULL,
    CONSTRAINT FK_Facturas_Cliente FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    CONSTRAINT FK_Facturas_OrdenTrabajo FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    CONSTRAINT FK_Facturas_Venta FOREIGN KEY (VentaID) REFERENCES Ventas(VentaID),
    CONSTRAINT FK_Facturas_Estado FOREIGN KEY (EstadoFacturaID) REFERENCES EstadosFactura(EstadoFactura),
    CONSTRAINT FK_Facturas_Usuario FOREIGN KEY (UsuarioEmiteID) REFERENCES Usuarios(UsuarioID)
);
GO

CREATE TABLE DetalleServiciosXFacturas (
    DetalleServicioFacturaID INT IDENTITY(1,1) PRIMARY KEY,
    FacturaID                 INT NOT NULL,
    ServicioID                 INT NOT NULL,
    Cantidad                   DECIMAL(10,2) NOT NULL DEFAULT 1,
    PrecioUnitario             DECIMAL(12,2) NOT NULL,
    CONSTRAINT FK_DSXF_Factura FOREIGN KEY (FacturaID) REFERENCES Facturas(FacturaID),
    CONSTRAINT FK_DSXF_Servicio FOREIGN KEY (ServicioID) REFERENCES Servicios(ServicioID)
);
GO

CREATE TABLE DetalleProductosXFacturas (
    DetalleProductoFacturaID INT IDENTITY(1,1) PRIMARY KEY,
    FacturaID                 INT NOT NULL,
    ProductoID                 INT NOT NULL,
    Cantidad                   DECIMAL(10,2) NOT NULL,
    PrecioUnitario             DECIMAL(12,2) NOT NULL,
    CONSTRAINT FK_DPXF_Factura FOREIGN KEY (FacturaID) REFERENCES Facturas(FacturaID),
    CONSTRAINT FK_DPXF_Producto FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID)
);
GO

CREATE TABLE PagosFacturas (
    PagoFacturaID    INT IDENTITY(1,1) PRIMARY KEY,
    FacturaID        INT NOT NULL,
    Monto            DECIMAL(12,2) NOT NULL,
    FormaPagoID      INT NOT NULL,
    NumeroReferencia VARCHAR(50) NULL,
    FechaHora        DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    UsuarioRecibeID  INT NOT NULL,
    Observaciones    VARCHAR(300) NULL,
    CONSTRAINT FK_PagosFacturas_Factura FOREIGN KEY (FacturaID) REFERENCES Facturas(FacturaID),
    CONSTRAINT FK_PagosFacturas_FormaPago FOREIGN KEY (FormaPagoID) REFERENCES FormasPago(FormaPagoID),
    CONSTRAINT FK_PagosFacturas_Usuario FOREIGN KEY (UsuarioRecibeID) REFERENCES Usuarios(UsuarioID)
);
GO

CREATE TABLE EntregasVehiculos (
    EntregaVehiculoID  INT IDENTITY(1,1) PRIMARY KEY,
    OrdenTrabajoID      INT NOT NULL,
    KilometrajeSalida   INT NULL,
    FechaHoraEntrega    DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    PersonaRecibe       VARCHAR(150) NULL,
    Observaciones        VARCHAR(300) NULL,
    Recomendaciones      VARCHAR(300) NULL,
    ProximaFechaServicio DATE NULL,
    EstadoPagoID         INT NOT NULL,
    AceptacionCliente    BIT NOT NULL DEFAULT 0,
    CONSTRAINT FK_EntregasVehiculos_OrdenTrabajo FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    CONSTRAINT FK_EntregasVehiculos_EstadoPago FOREIGN KEY (EstadoPagoID) REFERENCES EstadosPagos(EstadoPagoID)
);
GO

CREATE TABLE Garantias (
    GarantiaID        INT IDENTITY(1,1) PRIMARY KEY,
    OrdenTrabajoID    INT NULL,
    VentaID           INT NULL,
    FechaInicio       DATE NOT NULL,
    FechaVencimiento  DATE NOT NULL,
    Condiciones       VARCHAR(300) NULL,
    EstadoGarantiaID  INT NOT NULL,
    Observaciones      VARCHAR(300) NULL,
    CONSTRAINT FK_Garantias_OrdenTrabajo FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    CONSTRAINT FK_Garantias_Venta FOREIGN KEY (VentaID) REFERENCES Ventas(VentaID),
    CONSTRAINT FK_Garantias_Estado FOREIGN KEY (EstadoGarantiaID) REFERENCES EstadosGarantias(EstadoGarantiaID)
);
GO

CREATE TABLE TiposCuberturaXGarantias (
    GarantiaID            INT NOT NULL,
    TipoCuberturaGarantia INT NOT NULL,
    CONSTRAINT PK_TiposCuberturaXGarantias PRIMARY KEY (GarantiaID, TipoCuberturaGarantia),
    CONSTRAINT FK_TCXG_Garantia FOREIGN KEY (GarantiaID) REFERENCES Garantias(GarantiaID),
    CONSTRAINT FK_TCXG_TipoCubertura FOREIGN KEY (TipoCuberturaGarantia) REFERENCES TiposCuberturasGarantias(TipoCuberturaGarantia)
);
GO

CREATE TABLE ReclamosGarantias (
    ReclamoGarantiaID       INT IDENTITY(1,1) PRIMARY KEY,
    GarantiaID               INT NOT NULL,
    FechaReclamo             DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    DescripcionProblema      VARCHAR(300) NULL,
    Resolucion               VARCHAR(300) NULL,
    FechaResolucion          DATETIME2 NULL,
    UsuarioRegistroID        INT NOT NULL,
    EstadoReclamoGarantiaID  INT NOT NULL,
    CONSTRAINT FK_ReclamosGarantias_Garantia FOREIGN KEY (GarantiaID) REFERENCES Garantias(GarantiaID),
    CONSTRAINT FK_ReclamosGarantias_Usuario FOREIGN KEY (UsuarioRegistroID) REFERENCES Usuarios(UsuarioID),
    CONSTRAINT FK_ReclamosGarantias_Estado FOREIGN KEY (EstadoReclamoGarantiaID) REFERENCES EstadosReclamosGarantias(EstadoReclamoGarantiaID)
);
GO

/* ============================================================
   9. NOTIFICACIONES, AUDITORÍA Y CONFIGURACIÓN
   ============================================================ */

CREATE TABLE TiposNotificaciones (
    TipoNotificacionID INT IDENTITY(1,1) PRIMARY KEY,
    Nombre              VARCHAR(150) NOT NULL,
    Estado              BIT NOT NULL DEFAULT 1
);
GO

CREATE TABLE Notificaciones (
    NotificacionID      INT IDENTITY(1,1) PRIMARY KEY,
    TipoNotificacionID  INT NOT NULL,
    Mensaje             VARCHAR(300) NOT NULL,
    UsuarioDestinoID    INT NOT NULL,
    TablaReferencia     VARCHAR(50) NULL,
    RegistroReferenciaID INT NULL,
    FechaGeneracion     DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    NotificacionLeida   BIT NOT NULL DEFAULT 0,
    EnviadaPorCorreo    BIT NOT NULL DEFAULT 0,
    CONSTRAINT FK_Notificaciones_Tipo FOREIGN KEY (TipoNotificacionID) REFERENCES TiposNotificaciones(TipoNotificacionID),
    CONSTRAINT FK_Notificaciones_Usuario FOREIGN KEY (UsuarioDestinoID) REFERENCES Usuarios(UsuarioID)
);
GO

CREATE TABLE Bitacoras (
    BitacoraID        INT IDENTITY(1,1) PRIMARY KEY,
    UsuarioID         INT NOT NULL,
    FechaHora         DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    DireccionIP       VARCHAR(45) NULL,
    Modulo            VARCHAR(50) NULL,
    Accion            VARCHAR(100) NULL,
    TipoOperacion     VARCHAR(20) NULL,
    TablaAfectada     VARCHAR(50) NULL,
    RegistroAfectadoID INT NULL,
    ValoresAnteriores VARCHAR(MAX) NULL,
    ValoresNuevos     VARCHAR(MAX) NULL,
    Descripcion       VARCHAR(300) NULL,
    CONSTRAINT FK_Bitacoras_Usuario FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID),
    CONSTRAINT CK_Bitacoras_TipoOperacion CHECK (TipoOperacion IN ('INSERT','UPDATE','DELETE') OR TipoOperacion IS NULL)
);
GO

CREATE TABLE ConfiguracionesGenerales (
    ConfiguracionID          INT IDENTITY(1,1) PRIMARY KEY,
    NombreTaller             VARCHAR(150) NOT NULL,
    IdentificacionJuridica   VARCHAR(20) NULL,
    Direccion                VARCHAR(200) NULL,
    Telefono                 VARCHAR(20) NULL,
    Correo                   VARCHAR(100) NULL,
    RutaLogotipo             VARCHAR(300) NULL,
    Moneda                   VARCHAR(10) NULL,
    FormatoCodigos           VARCHAR(20) NULL,
    LimiteDescuentos         DECIMAL(5,2) NULL,
    PorcentajeImpuestoDefault DECIMAL(5,2) NULL,
    HorarioApertura          TIME NULL,
    HorarioCierre            TIME NULL,
    PlazoGarantiasDefault    INT NULL,
    ExistenciaMinimaDefault  DECIMAL(10,2) NULL
);
GO

PRINT 'Estructura de la base de datos TallerMecanico creada exitosamente.';
GO
