/* ============================================================
   BASE DE DATOS: tiusr23pl_TallerMecanicoDB
   Script de creación de estructura de tablas y relaciones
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
IF OBJECT_ID('dbo.Roles', 'U') IS NULL
    CREATE TABLE Roles (
        RolID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Descripcion VARCHAR(200) NULL,
        Estado BIT NOT NULL DEFAULT 1,
        
        CONSTRAINT PK_Roles 
            PRIMARY KEY CLUSTERED (RolID),
    
        CONSTRAINT UQ_Roles_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_Roles_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.Permisos', 'U') IS NULL
    CREATE TABLE Permisos (
        PermisoID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(50) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Descripcion VARCHAR(200) NULL,
        ModuloRuta VARCHAR(100) NULL,
        Estado BIT NOT NULL DEFAULT 1,
        
        CONSTRAINT PK_Permisos 
            PRIMARY KEY CLUSTERED (PermisoID),
    
        CONSTRAINT UQ_Permisos_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_Permisos_Codigo_NoVacio 
            CHECK (LEN(TRIM(Codigo)) > 0
                    AND Codigo NOT LIKE ' %'
                    AND Codigo NOT LIKE '% '
                    AND Codigo NOT LIKE '%  %'),
 
        CONSTRAINT CH_Permisos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %'),
 
        CONSTRAINT CH_Permisos_ModuloRuta_Valida
            CHECK (ModuloRuta IS NULL OR 
                   (LEN(TRIM(ModuloRuta)) > 0 
                    AND ModuloRuta NOT LIKE ' %' 
                    AND ModuloRuta NOT LIKE '% '
                    AND ModuloRuta NOT LIKE '%  %'))
    );
GO



/* ============================================================
   2. CATÁLOGOS DE VEHÍCULOS
   ============================================================ */
IF OBJECT_ID('dbo.MarcasVehiculos', 'U') IS NULL
    CREATE TABLE MarcasVehiculos (
        MarcaVehiculoID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_MarcasVehiculos 
            PRIMARY KEY CLUSTERED (MarcaVehiculoID),
    
        CONSTRAINT UQ_MarcasVehiculos_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_MarcasVehiculos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.TiposCombustibles', 'U') IS NULL
    CREATE TABLE TiposCombustibles (
        TipoCombustibleID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_TiposCombustibles
            PRIMARY KEY CLUSTERED (TipoCombustibleID),
    
        CONSTRAINT UQ_TiposCombustibles_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_TiposCombustibles_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.ModelosVehiculos', 'U') IS NULL
    CREATE TABLE ModelosVehiculos (
        ModeloVehiculoID INT IDENTITY(1,1) NOT NULL,
        MarcaID INT NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_ModelosVehiculos 
            PRIMARY KEY CLUSTERED (ModeloVehiculoID),
    
        CONSTRAINT FK_ModelosVehiculos_Marca 
            FOREIGN KEY (MarcaID) REFERENCES MarcasVehiculos(MarcaVehiculoID),

        CONSTRAINT UQ_ModelosVehiculos_Marca_Nombre 
            UNIQUE (MarcaID, Nombre),
    
        CONSTRAINT UQ_ModelosVehiculos_MarcaID_ModeloID 
            UNIQUE (MarcaID, ModeloVehiculoID),

        CONSTRAINT CH_ModelosVehiculos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.CategoriasVehiculos', 'U') IS NULL
    CREATE TABLE CategoriasVehiculos (
        CategoriaVehiculoID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_CategoriasVehiculos 
            PRIMARY KEY CLUSTERED (CategoriaVehiculoID),
    
        CONSTRAINT UQ_CategoriasVehiculos_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_CategoriasVehiculos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.TiposVehiculos', 'U') IS NULL
    CREATE TABLE TiposVehiculos (
        TipoVehiculoID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
        
        CONSTRAINT PK_TiposVehiculos 
            PRIMARY KEY CLUSTERED (TipoVehiculoID),
    
        CONSTRAINT UQ_TiposVehiculos_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_TiposVehiculos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

/* ============================================================
   3. CATÁLOGOS DE PROCESOS Y ESTADOS
   ============================================================ */
IF OBJECT_ID('dbo.EstadosCitas', 'U') IS NULL
    CREATE TABLE EstadosCitas (
        EstadoCitaID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosCitas 
            PRIMARY KEY CLUSTERED (EstadoCitaID),
    
        CONSTRAINT UQ_EstadosCitas_Codigo 
            UNIQUE (Codigo),

        CONSTRAINT UQ_EstadosCitas_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosCitas_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.EstadosOrdenesTrabajo', 'U') IS NULL
    CREATE TABLE EstadosOrdenesTrabajo (
        EstadoOrdenTrabajoID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosOrdenesTrabajo 
            PRIMARY KEY CLUSTERED (EstadoOrdenTrabajoID),
    
        CONSTRAINT UQ_EstadosOrdenesTrabajo_Codigo 
            UNIQUE (Codigo),

        CONSTRAINT UQ_EstadosOrdenesTrabajo_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosOrdenesTrabajo_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.EstadosDiagnosticos', 'U') IS NULL
    CREATE TABLE EstadosDiagnosticos (
        EstadoDiagnosticoID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosDiagnosticos 
            PRIMARY KEY CLUSTERED (EstadoDiagnosticoID),
    
        CONSTRAINT UQ_EstadosDiagnosticos_Codigo 
            UNIQUE (Codigo),

        CONSTRAINT UQ_EstadosDiagnosticos_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosDiagnosticos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.EstadosFacturas', 'U') IS NULL
    CREATE TABLE EstadosFacturas (
        EstadoFacturaID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosFacturas 
            PRIMARY KEY CLUSTERED (EstadoFacturaID),
    
        CONSTRAINT UQ_EstadosFacturas_Codigo 
            UNIQUE (Codigo),

        CONSTRAINT UQ_EstadosFacturas_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosFacturas_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.EstadosCotizaciones', 'U') IS NULL
    CREATE TABLE EstadosCotizaciones (
        EstadoCotizacionID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosCotizaciones 
            PRIMARY KEY CLUSTERED (EstadoCotizacionID),
    
        CONSTRAINT UQ_EstadosCotizaciones_Codigo 
            UNIQUE (Codigo),

        CONSTRAINT UQ_EstadosCotizaciones_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosCotizaciones_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.TiposMovimientosInventario', 'U') IS NULL
    CREATE TABLE TiposMovimientosInventario (
        TipoMovInventarioID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Factor SMALLINT NOT NULL, -- -1: Salida, 0: Neutro/Traslado, 1: Entrada
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_TiposMovimientosInventario 
            PRIMARY KEY CLUSTERED (TipoMovInventarioID),
    
        CONSTRAINT UQ_TiposMovimientosInventario_Codigo 
            UNIQUE (Codigo),

        CONSTRAINT UQ_TiposMovimientosInventario_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_TiposMovimientosInventario_Factor 
            CHECK (Factor IN (-1, 0, 1)),

        CONSTRAINT CH_TiposMovimientosInventario_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.EstadosVentas', 'U') IS NULL
    CREATE TABLE EstadosVentas (
        EstadoVentaID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosVentas 
            PRIMARY KEY CLUSTERED (EstadoVentaID),
    
        CONSTRAINT UQ_EstadosVentas_Codigo 
            UNIQUE (Codigo),

        CONSTRAINT UQ_EstadosVentas_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosVentas_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.EstadosCompras', 'U') IS NULL
    CREATE TABLE EstadosCompras (
        EstadoCompraID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosCompras 
            PRIMARY KEY CLUSTERED (EstadoCompraID),

        CONSTRAINT UQ_EstadosCompras_Codigo 
            UNIQUE (Codigo),
    
        CONSTRAINT UQ_EstadosCompras_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosCompras_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.EstadosGarantias', 'U') IS NULL
    CREATE TABLE EstadosGarantias (
        EstadoGarantiaID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosGarantias 
            PRIMARY KEY CLUSTERED (EstadoGarantiaID),
    
        CONSTRAINT UQ_EstadosGarantias_Codigo 
            UNIQUE (Codigo),

        CONSTRAINT UQ_EstadosGarantias_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosGarantias_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.EstadosReclamosGarantias', 'U') IS NULL
    CREATE TABLE EstadosReclamosGarantias (
        EstadoReclamoGarantiaID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosReclamosGarantias 
            PRIMARY KEY CLUSTERED (EstadoReclamoGarantiaID),
    
        CONSTRAINT UQ_EstadosReclamosGarantias_Codigo 
            UNIQUE (Codigo),

        CONSTRAINT UQ_EstadosReclamosGarantias_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosReclamosGarantias_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.EstadosActividadesOrdenesTrabajo', 'U') IS NULL
    CREATE TABLE EstadosActividadesOrdenesTrabajo (
        EstadoActividadOrdenTrabajoID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosActividadesOrdenesTrabajo 
            PRIMARY KEY CLUSTERED (EstadoActividadOrdenTrabajoID),
    
        CONSTRAINT UQ_EstadosActividadesOrdenesTrabajo_Codigo 
            UNIQUE (Codigo),

        CONSTRAINT UQ_EstadosActividadesOrdenesTrabajo_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosActividadesOrdenesTrabajo_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.EstadosPagos', 'U') IS NULL
    CREATE TABLE EstadosPagos (
        EstadoPagoID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_EstadosPagos 
            PRIMARY KEY CLUSTERED (EstadoPagoID),

        CONSTRAINT UQ_EstadosPagos_Codigo 
            UNIQUE (Codigo),
    
        CONSTRAINT UQ_EstadosPagos_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_EstadosPagos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.TiposIdentificaciones', 'U') IS NULL
   CREATE TABLE TiposIdentificaciones (
       TipoIdentificacionID INT IDENTITY(1,1) NOT NULL,
       Codigo VARCHAR(30) NOT NULL,
       Nombre VARCHAR(100) NOT NULL,
       Estado BIT NOT NULL DEFAULT 1,

       CONSTRAINT PK_TiposIdentificaciones
           PRIMARY KEY CLUSTERED (TipoIdentificacionID),

        CONSTRAINT UQ_TiposIdentificaciones_Codigo
            UNIQUE (Codigo),

       CONSTRAINT UQ_TiposIdentificaciones_Nombre
           UNIQUE (Nombre),

       CONSTRAINT CH_TiposIdentificaciones_Nombre_NoVacio
           CHECK (LEN(TRIM(Nombre)) > 0
                   AND Nombre NOT LIKE ' %'
                   AND Nombre NOT LIKE '% '
                   AND Nombre NOT LIKE '%  %')
   );
GO



IF OBJECT_ID('dbo.PuestosEmpleados', 'U') IS NULL
    CREATE TABLE PuestosEmpleados (
        PuestoEmpleadoID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_PuestosEmpleados 
            PRIMARY KEY CLUSTERED (PuestoEmpleadoID),

        CONSTRAINT UQ_PuestosEmpleados_Codigo UNIQUE (Codigo),
    
        CONSTRAINT UQ_PuestosEmpleados_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_PuestosEmpleados_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

/* ============================================================
   4. CATÁLOGOS COMERCIALES
   ============================================================ */
IF OBJECT_ID('dbo.CategoriasServicios', 'U') IS NULL
    CREATE TABLE CategoriasServicios (
        CategoriaServicioID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_CategoriasServicios 
            PRIMARY KEY CLUSTERED (CategoriaServicioID),
    
        CONSTRAINT UQ_CategoriasServicios_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_CategoriasServicios_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.Bodegas', 'U') IS NULL
    CREATE TABLE Bodegas (
        BodegaID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Ubicacion VARCHAR(175) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_Bodegas 
            PRIMARY KEY CLUSTERED (BodegaID),
    
        CONSTRAINT UQ_Bodegas_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_Bodegas_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %'),

        CONSTRAINT CH_Bodegas_Ubicacion_NoVacio 
            CHECK (LEN(TRIM(Ubicacion)) > 0
                    AND Ubicacion NOT LIKE ' %'
                    AND Ubicacion NOT LIKE '% '
                    AND Ubicacion NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.CategoriasProductos', 'U') IS NULL
    CREATE TABLE CategoriasProductos (
        CategoriaProductoID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_CategoriasProductos 
            PRIMARY KEY CLUSTERED (CategoriaProductoID),
    
        CONSTRAINT UQ_CategoriasProductos_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_CategoriasProductos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.UnidadesMedida', 'U') IS NULL
    CREATE TABLE UnidadesMedida (
        UnidadMedidaID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Abreviatura VARCHAR(5) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_UnidadesMedida 
            PRIMARY KEY CLUSTERED (UnidadMedidaID),
    
        CONSTRAINT UQ_UnidadesMedida_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT UQ_UnidadesMedida_Abreviatura 
            UNIQUE (Abreviatura),
    
        CONSTRAINT CH_UnidadesMedida_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %'),
    
        CONSTRAINT CH_UnidadesMedida_Abreviatura_NoVacio 
            CHECK (LEN(TRIM(Abreviatura)) > 0
                    AND Abreviatura NOT LIKE ' %'
                    AND Abreviatura NOT LIKE '% '
                    AND Abreviatura NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.TiposProductos', 'U') IS NULL
    CREATE TABLE TiposProductos (
        TipoProductoID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_TiposProductos 
            PRIMARY KEY CLUSTERED (TipoProductoID),
    
        CONSTRAINT UQ_TiposProductos_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_TiposProductos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.Impuestos', 'U') IS NULL
    CREATE TABLE Impuestos (
        ImpuestoID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Porcentaje DECIMAL(5,2) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_Impuestos 
            PRIMARY KEY CLUSTERED (ImpuestoID),
    
        CONSTRAINT UQ_Impuestos_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_Impuestos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %'),
    
        CONSTRAINT CH_Impuestos_Porcentaje 
            CHECK (Porcentaje >= 0 AND Porcentaje <= 100)
    );
GO

IF OBJECT_ID('dbo.FormasPago', 'U') IS NULL
    CREATE TABLE FormasPago (
        FormaPagoID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_FormasPago 
            PRIMARY KEY CLUSTERED (FormaPagoID),
    
        CONSTRAINT UQ_FormasPago_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_FormasPago_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.MarcasProductos', 'U') IS NULL
    CREATE TABLE MarcasProductos (
        MarcaProductoID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_MarcasProductos 
            PRIMARY KEY CLUSTERED (MarcaProductoID),
    
        CONSTRAINT UQ_MarcasProductos_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_MarcasProductos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.PuestosEmpleados', 'U') IS NULL
    CREATE TABLE PuestosEmpleados (
        PuestoEmpleadoID INT IDENTITY(1,1) NOT NULL,
        Codigo VARCHAR(30) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,

        CONSTRAINT PK_PuestosEmpleados
            PRIMARY KEY CLUSTERED (PuestoEmpleadoID),

        CONSTRAINT UQ_PuestosEmpleados_Codigo
            UNIQUE (Codigo),

        CONSTRAINT UQ_PuestosEmpleados_Nombre
            UNIQUE (Nombre),

        CONSTRAINT CH_PuestosEmpleados_Nombre_NoVacio
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.TiposCoberturasGarantias', 'U') IS NULL
    CREATE TABLE TiposCoberturasGarantias (
        TipoCoberturaGarantiaID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_TiposCoberturasGarantias 
            PRIMARY KEY CLUSTERED (TipoCoberturaGarantiaID),
    
        CONSTRAINT UQ_TiposCoberturasGarantias_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_TiposCoberturasGarantias_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO



/* ============================================================
   5. TABLAS CENTRALES
   ============================================================ */
IF OBJECT_ID('dbo.Empleados', 'U') IS NULL
    CREATE TABLE Empleados (
        EmpleadoID INT IDENTITY(1,1) NOT NULL,
        TipoIdentificacionID INT NOT NULL,
        Identificacion VARCHAR(20) NOT NULL,
        Nombre VARCHAR(150) NOT NULL,
        Telefono VARCHAR(20) NULL,
        Correo VARCHAR(100) NULL,
        Direccion VARCHAR(200) NULL,
        FechaContratacion DATE NOT NULL,
        PuestoEmpleadoID INT NOT NULL,
        EstadoLaboral BIT NOT NULL DEFAULT 1,

        CONSTRAINT PK_Empleados
            PRIMARY KEY CLUSTERED (EmpleadoID),

        CONSTRAINT FK_Empleados_TipoIdentificacion
            FOREIGN KEY (TipoIdentificacionID) REFERENCES TiposIdentificaciones (TipoIdentificacionID),
    
        CONSTRAINT FK_Empleados_PuestoEmpleado 
            FOREIGN KEY (PuestoEmpleadoID) REFERENCES PuestosEmpleados(PuestoEmpleadoID),

        CONSTRAINT UQ_Empleados_Identificacion
            UNIQUE (Identificacion),

        CONSTRAINT FK_Empleados_PuestoEmpleado
            FOREIGN KEY (PuestoEmpleadoID) REFERENCES PuestosEmpleados(PuestoEmpleadoID),

        CONSTRAINT CH_Empleados_Identificacion_Formato
            CHECK (LEN(TRIM(Identificacion)) >= 9
                    AND Identificacion NOT LIKE ' %'
                    AND Identificacion NOT LIKE '% '
                    AND Identificacion NOT LIKE '% %'
                    AND Identificacion NOT LIKE '%[^A-Za-z0-9]%'),

        CONSTRAINT CH_Empleados_Nombre_NoVacio
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %'),

        CONSTRAINT CH_Empleados_Correo_Formato
            CHECK (Correo IS NULL OR (
                    LEN(TRIM(Correo)) >= 7
                    AND Correo NOT LIKE ' %'
                    AND Correo NOT LIKE '% '
                    AND Correo NOT LIKE '% %'
                    AND Correo LIKE '%_@_%._%'
                    AND Correo NOT LIKE '%@%@%'
                    AND Correo NOT LIKE '%..%'
                    AND Correo NOT LIKE '%@.%'
                    AND Correo NOT LIKE '[.@]%'
                    AND Correo NOT LIKE '%[@.]')),
    
        CONSTRAINT CH_Empleados_Telefono_Correo 
            CHECK (Telefono IS NOT NULL OR Correo IS NOT NULL),
    
            CONSTRAINT CH_Empleados_Telefono_Formato
            CHECK (Telefono IS NULL
                    OR (LEN(TRIM(Telefono)) >= 8
                        AND Telefono NOT LIKE ' %'
                        AND Telefono NOT LIKE '% '
                        AND Telefono NOT LIKE '% %'
                        AND Telefono NOT LIKE '%[^0-9]%')),
    
        CONSTRAINT CH_Empleados_FechaContratacion 
            CHECK (FechaContratacion <= CAST(GETDATE() AS DATE))
    );
GO 

IF OBJECT_ID('dbo.Usuarios', 'U') IS NULL
    CREATE TABLE Usuarios (
        UsuarioID INT IDENTITY(1,1) NOT NULL,
        NombreUsuario VARCHAR(50) NOT NULL,
        Correo VARCHAR(100) NOT NULL,
        ContraseniaHash VARCHAR(256) NOT NULL,
        Sal VARBINARY(64) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
        FechaCreacion DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        UltimoAcceso DATETIME2 NULL,
        IntentosFallidos INT NOT NULL DEFAULT 0,
        BloqueadoHasta DATETIME2 NULL,
        EmpleadoID INT NOT NULL,
    
        CONSTRAINT PK_Usuarios 
            PRIMARY KEY CLUSTERED (UsuarioID),
    
        CONSTRAINT FK_Usuarios_Empleado 
            FOREIGN KEY (EmpleadoID) REFERENCES Empleados(EmpleadoID),

        CONSTRAINT UQ_Usuarios_NombreUsuario 
            UNIQUE (NombreUsuario),
    
        CONSTRAINT UQ_Usuarios_Correo 
            UNIQUE (Correo),
    
        CONSTRAINT UQ_Usuarios_EmpleadoID 
            UNIQUE (EmpleadoID),
    
        CONSTRAINT CH_Usuarios_NombreUsuario_NoVacio 
            CHECK (LEN(TRIM(NombreUsuario)) > 0
                    AND NombreUsuario NOT LIKE ' %'
                    AND NombreUsuario NOT LIKE '% '
                    AND NombreUsuario NOT LIKE '%  %'),
    
        CONSTRAINT CH_Usuarios_Correo_Formato
            CHECK (LEN(TRIM(Correo)) >= 7
                    AND Correo NOT LIKE ' %'
                    AND Correo NOT LIKE '% '
                    AND Correo NOT LIKE '% %'
                    AND Correo LIKE '%_@_%._%'
                    AND Correo NOT LIKE '%@%@%'
                    AND Correo NOT LIKE '%..%'
                    AND Correo NOT LIKE '%@.%'
                    AND Correo NOT LIKE '[.@]%'
                    AND Correo NOT LIKE '%[@.]'),
    
        CONSTRAINT CH_Usuarios_ContraseniaHash_NoVacio 
            CHECK (LEN(TRIM(ContraseniaHash)) > 0
                    AND ContraseniaHash NOT LIKE ' %'
                    AND ContraseniaHash NOT LIKE '% '
                    AND ContraseniaHash NOT LIKE '%  %'),
    
        CONSTRAINT CH_Usuarios_IntentosFallidos 
            CHECK (IntentosFallidos >= 0),
    
        CONSTRAINT CH_Usuarios_Bloqueado 
            CHECK (BloqueadoHasta IS NULL OR BloqueadoHasta > FechaCreacion)
    );
GO

IF OBJECT_ID('dbo.RolesXUsuarios', 'U') IS NULL
    CREATE TABLE RolesXUsuarios (
        UsuarioID INT NOT NULL,
        RolID INT NOT NULL,
    
        CONSTRAINT PK_RolesXUsuarios 
            PRIMARY KEY CLUSTERED (UsuarioID, RolID),
    
        CONSTRAINT FK_RolesXUsuarios_Usuario 
            FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID),
    
        CONSTRAINT FK_RolesXUsuarios_Rol 
            FOREIGN KEY (RolID) REFERENCES Roles(RolID)
    );
GO

IF OBJECT_ID('dbo.PermisosXRoles', 'U') IS NULL
    CREATE TABLE PermisosXRoles (
        RolID INT NOT NULL,
        PermisoID INT NOT NULL,
    
        CONSTRAINT PK_PermisosXRoles 
            PRIMARY KEY CLUSTERED (RolID, PermisoID),
    
        CONSTRAINT FK_PermisosXRoles_Rol 
            FOREIGN KEY (RolID) REFERENCES Roles(RolID),
    
        CONSTRAINT FK_PermisosXRoles_Permiso 
            FOREIGN KEY (PermisoID) REFERENCES Permisos(PermisoID) 
    );
GO

IF OBJECT_ID('dbo.Clientes', 'U') IS NULL
    CREATE TABLE Clientes (
        ClienteID INT IDENTITY(1,1) NOT NULL,
        TipoIdentificacionID INT NOT NULL,
        Identificacion VARCHAR(20) NOT NULL,
        Nombre VARCHAR(150) NOT NULL,
        Telefono VARCHAR(20) NULL,
        Correo VARCHAR(100) NULL,
        Direccion VARCHAR(200) NULL,
        Estado BIT NOT NULL DEFAULT 1,
        FechaRegistro DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    
        CONSTRAINT PK_Clientes 
            PRIMARY KEY CLUSTERED (ClienteID),
    
        CONSTRAINT FK_Clientes_TipoIdentificacion
            FOREIGN KEY (TipoIdentificacionID) REFERENCES TiposIdentificaciones(TipoIdentificacionID),
    
        CONSTRAINT UQ_Clientes_Identificacion 
            UNIQUE (Identificacion),
    
        CONSTRAINT CH_Clientes_Identificacion_Formato
            CHECK (LEN(TRIM(Identificacion)) >= 9
                    AND Identificacion NOT LIKE ' %'
                    AND Identificacion NOT LIKE '% '
                    AND Identificacion NOT LIKE '% %'
                    AND Identificacion NOT LIKE '%[^A-Za-z0-9]%'),
    
        CONSTRAINT CH_Clientes_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %'),
    
        CONSTRAINT CH_Clientes_Correo_Formato
            CHECK (Correo IS NULL OR (
                    LEN(TRIM(Correo)) >= 7
                    AND Correo NOT LIKE ' %'
                    AND Correo NOT LIKE '% '
                    AND Correo NOT LIKE '% %'
                    AND Correo LIKE '%_@_%._%'
                    AND Correo NOT LIKE '%@%@%'
                    AND Correo NOT LIKE '%..%'
                    AND Correo NOT LIKE '%@.%'
                    AND Correo NOT LIKE '[.@]%'
                    AND Correo NOT LIKE '%[@.]')),
    
        CONSTRAINT CH_Clientes_Telefono_Correo 
            CHECK (Telefono IS NOT NULL OR Correo IS NOT NULL),
    
            CONSTRAINT CH_Clientes_Telefono_Formato
            CHECK (Telefono IS NULL OR (
                        LEN(TRIM(Telefono)) >= 8
                        AND Telefono NOT LIKE ' %'
                        AND Telefono NOT LIKE '% '
                        AND Telefono NOT LIKE '% %'
                        AND Telefono NOT LIKE '%[^0-9]%'))
    );
GO

IF OBJECT_ID('dbo.Vehiculos', 'U') IS NULL
    CREATE TABLE Vehiculos (
        VehiculoID INT IDENTITY(1,1) NOT NULL,
        ClienteID INT NOT NULL,
        Placa VARCHAR(15) NOT NULL,
        VIN VARCHAR(30) NOT NULL,
        MarcaID INT NOT NULL,
        ModeloID INT NOT NULL,
        Anio INT NOT NULL,
        TipoVehiculoID INT NOT NULL,
        TipoCombustibleID INT NOT NULL,
        CategoriaVehiculoID INT NOT NULL,
        Color VARCHAR(30) NOT NULL,
        Cilindraje VARCHAR(15) NOT NULL,
        KilometrajeActual INT NOT NULL,
        FechaIngresoRegistro DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        Observaciones VARCHAR(300) NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_Vehiculos 
            PRIMARY KEY CLUSTERED (VehiculoID),
    
        CONSTRAINT FK_Vehiculos_Cliente 
            FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    
        CONSTRAINT FK_Vehiculos_MarcaModelo 
            FOREIGN KEY (MarcaID, ModeloID) REFERENCES ModelosVehiculos(MarcaID, ModeloVehiculoID),
    
        CONSTRAINT FK_Vehiculos_TipoVehiculo 
            FOREIGN KEY (TipoVehiculoID) REFERENCES TiposVehiculos(TipoVehiculoID),
    
        CONSTRAINT FK_Vehiculos_TipoCombustible 
            FOREIGN KEY (TipoCombustibleID) REFERENCES TiposCombustibles(TipoCombustibleID),
    
        CONSTRAINT FK_Vehiculos_CategoriaVehiculo 
            FOREIGN KEY (CategoriaVehiculoID) REFERENCES CategoriasVehiculos(CategoriaVehiculoID),
    
        CONSTRAINT UQ_Vehiculos_Placa 
            UNIQUE (Placa),
    
        CONSTRAINT UQ_Vehiculos_VIN 
            UNIQUE (VIN),
    
        CONSTRAINT CH_Vehiculos_Placa_NoVacio 
            CHECK (LEN(TRIM(Placa)) > 0
                    AND Placa NOT LIKE ' %'
                    AND Placa NOT LIKE '% '
                    AND Placa NOT LIKE '%  %'),
    
        CONSTRAINT CH_Vehiculos_VIN_NoVacio 
            CHECK (LEN(TRIM(VIN)) > 0
                    AND VIN NOT LIKE ' %'
                    AND VIN NOT LIKE '% '
                    AND VIN NOT LIKE '%  %'),
    
        CONSTRAINT CH_Vehiculos_Color_NoVacio 
            CHECK (LEN(TRIM(Color)) > 0
                    AND Color NOT LIKE ' %'
                    AND Color NOT LIKE '% '
                    AND Color NOT LIKE '%  %'),
    
        CONSTRAINT CH_Vehiculos_Cilindraje_NoVacio 
            CHECK (LEN(TRIM(Cilindraje)) > 0
                    AND Cilindraje NOT LIKE ' %'
                    AND Cilindraje NOT LIKE '% '
                    AND Cilindraje NOT LIKE '%  %'),
    
        CONSTRAINT CH_Vehiculos_Anio 
        CHECK (Anio >= 1900 AND Anio <= YEAR(GETDATE()) + 1),
    
        CONSTRAINT CH_Vehiculos_KilometrajeActual 
        CHECK (KilometrajeActual >= 0)
    );
GO



/* ============================================================
   6. CATÁLOGOS COMERCIALES DEPENDIENTES (Servicios / Productos / Proveedores)
   ============================================================ */
IF OBJECT_ID('dbo.Servicios', 'U') IS NULL
    CREATE TABLE Servicios (
        ServicioID INT IDENTITY(1,1) NOT NULL,
        CodigoInterno VARCHAR(15) NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Descripcion VARCHAR(300) NULL,
        CategoriaServicioID INT NOT NULL,
        PrecioBase DECIMAL(12,2) NOT NULL,
        ImpuestoID INT NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_Servicios PRIMARY KEY CLUSTERED (ServicioID),

        CONSTRAINT FK_Servicios_Categoria 
            FOREIGN KEY (CategoriaServicioID) REFERENCES CategoriasServicios(CategoriaServicioID),
    
        CONSTRAINT FK_Servicios_Impuesto 
            FOREIGN KEY (ImpuestoID) REFERENCES Impuestos(ImpuestoID),

        CONSTRAINT UQ_Servicios_CodigoInterno 
            UNIQUE (CodigoInterno),
    
        CONSTRAINT UQ_Servicios_Nombre
            UNIQUE (Nombre),

        CONSTRAINT CH_Servicios_CodigoInterno_NoVacio 
            CHECK (LEN(TRIM(CodigoInterno)) > 0
                    AND CodigoInterno NOT LIKE ' %'
                    AND CodigoInterno NOT LIKE '% '
                    AND CodigoInterno NOT LIKE '%  %'),
    
        CONSTRAINT CH_Servicios_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %'),
    
        CONSTRAINT CH_Servicios_PrecioBase 
            CHECK (PrecioBase >= 0)
    );
GO

IF OBJECT_ID('dbo.Proveedores', 'U') IS NULL
    CREATE TABLE Proveedores (
        ProveedorID INT IDENTITY(1,1) NOT NULL,
        TipoIdentificacionID INT NOT NULL,
        Identificacion VARCHAR(20) NOT NULL,
        RazonSocial VARCHAR(150) NOT NULL,
        Telefono VARCHAR(20) NULL,
        Correo VARCHAR(100) NULL,
        Direccion VARCHAR(200) NULL,
        CondicionesPago VARCHAR(100) NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_Proveedores 
            PRIMARY KEY CLUSTERED (ProveedorID),
    
        CONSTRAINT FK_Proveedores_TipoIdentificacion
            FOREIGN KEY (TipoIdentificacionID) REFERENCES TiposIdentificaciones(TipoIdentificacionID),
    
        CONSTRAINT UQ_Proveedores_Identificacion 
            UNIQUE (Identificacion),
    
        CONSTRAINT UQ_Proveedores_RazonSocial
            UNIQUE (RazonSocial),
 
        CONSTRAINT CH_Proveedores_Identificacion_Formato
            CHECK (LEN(TRIM(Identificacion)) >= 9
                    AND Identificacion NOT LIKE ' %'
                    AND Identificacion NOT LIKE '% '
                    AND Identificacion NOT LIKE '% %'
                    AND Identificacion NOT LIKE '%[^A-Za-z0-9]%'),
    
        CONSTRAINT CH_Proveedores_RazonSocial_NoVacio 
            CHECK (LEN(TRIM(RazonSocial)) > 0
                    AND RazonSocial NOT LIKE ' %'
                    AND RazonSocial NOT LIKE '% '
                    AND RazonSocial NOT LIKE '%  %'),
    
        CONSTRAINT CH_Proveedores_Correo_Formato
            CHECK (Correo IS NULL OR (
                    LEN(TRIM(Correo)) >= 7
                    AND Correo NOT LIKE ' %'
                    AND Correo NOT LIKE '% '
                    AND Correo NOT LIKE '% %'
                    AND Correo LIKE '%_@_%._%'
                    AND Correo NOT LIKE '%@%@%'
                    AND Correo NOT LIKE '%..%'
                    AND Correo NOT LIKE '%@.%'
                    AND Correo NOT LIKE '[.@]%'
                    AND Correo NOT LIKE '%[@.]')),
    
        CONSTRAINT CH_Proveedores_Telefono_Correo 
            CHECK (Telefono IS NOT NULL OR Correo IS NOT NULL),
 
        CONSTRAINT CH_Proveedores_Telefono_Formato
            CHECK (Telefono IS NULL
                    OR (LEN(TRIM(Telefono)) >= 8
                        AND Telefono NOT LIKE ' %'
                        AND Telefono NOT LIKE '% '
                        AND Telefono NOT LIKE '% %'
                        AND Telefono NOT LIKE '%[^0-9]%'))
    );
GO

IF OBJECT_ID('dbo.ContactosProveedor', 'U') IS NULL
    CREATE TABLE ContactosProveedor (
        ContactoProveedorID INT IDENTITY(1,1) NOT NULL,
        ProveedorID INT NOT NULL,
        Nombre VARCHAR(100) NOT NULL,
        Telefono VARCHAR(20) NULL,
        Correo VARCHAR(100) NULL,
        Cargo VARCHAR(50) NULL,
    
        CONSTRAINT PK_ContactosProveedor 
            PRIMARY KEY CLUSTERED (ContactoProveedorID),
    
        CONSTRAINT FK_ContactosProveedor_Proveedor 
            FOREIGN KEY (ProveedorID) REFERENCES Proveedores(ProveedorID),
    
        CONSTRAINT UQ_ContactosProveedor_Proveedor_Nombre
            UNIQUE (ProveedorID, Nombre),

        CONSTRAINT CH_ContactosProveedor_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %'),
    
        CONSTRAINT CH_ContactosProveedor_Correo_Formato
            CHECK (Correo IS NULL OR (
                    LEN(TRIM(Correo)) >= 7
                    AND Correo NOT LIKE ' %'
                    AND Correo NOT LIKE '% '
                    AND Correo NOT LIKE '% %'
                    AND Correo LIKE '%_@_%._%'
                    AND Correo NOT LIKE '%@%@%'
                    AND Correo NOT LIKE '%..%'
                    AND Correo NOT LIKE '%@.%'
                    AND Correo NOT LIKE '[.@]%'
                    AND Correo NOT LIKE '%[@.]')),
    
        CONSTRAINT CH_ContactosProveedor_Telefono_Correo 
            CHECK (Telefono IS NOT NULL OR Correo IS NOT NULL),
    
        CONSTRAINT CH_ContactosProveedor_Telefono_Formato
            CHECK (Telefono IS NULL OR (
                        LEN(TRIM(Telefono)) >= 8
                        AND Telefono NOT LIKE ' %'
                        AND Telefono NOT LIKE '% '
                        AND Telefono NOT LIKE '% %'
                        AND Telefono NOT LIKE '%[^0-9]%'))
    );
GO

IF OBJECT_ID('dbo.Productos', 'U') IS NULL
    CREATE TABLE Productos (
        ProductoID INT IDENTITY(1,1) NOT NULL,
        CodigoInterno VARCHAR(20) NOT NULL,
        CodigoBarras VARCHAR(30) NOT NULL,
        Nombre VARCHAR(150) NOT NULL,
        Descripcion VARCHAR(300) NULL,
        MarcaProductoID INT NOT NULL,
        CategoriaProductoID INT NOT NULL,
        TipoProductoID INT NOT NULL,
        UnidadMedidaID INT NOT NULL,
        PrecioVenta DECIMAL(12,2) NOT NULL,
        ImpuestoID INT NOT NULL,
        ExistenciaMinima DECIMAL(10,2) NOT NULL DEFAULT 0,
        ExistenciaMaxima DECIMAL(10,2) NULL,
        BodegaID INT NOT NULL,
        UbicacionBodega VARCHAR(100) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_Productos 
            PRIMARY KEY CLUSTERED (ProductoID),
    
        CONSTRAINT FK_Productos_Marca 
            FOREIGN KEY (MarcaProductoID) REFERENCES MarcasProductos(MarcaProductoID),
    
        CONSTRAINT FK_Productos_Categoria 
            FOREIGN KEY (CategoriaProductoID) REFERENCES CategoriasProductos(CategoriaProductoID),
    
        CONSTRAINT FK_Productos_Tipo 
            FOREIGN KEY (TipoProductoID) REFERENCES TiposProductos(TipoProductoID),
    
        CONSTRAINT FK_Productos_UnidadMedida 
            FOREIGN KEY (UnidadMedidaID) REFERENCES UnidadesMedida(UnidadMedidaID),
    
        CONSTRAINT FK_Productos_Impuesto 
            FOREIGN KEY (ImpuestoID) REFERENCES Impuestos(ImpuestoID),
    
        CONSTRAINT FK_Productos_Bodega 
            FOREIGN KEY (BodegaID) REFERENCES Bodegas(BodegaID),
    
        CONSTRAINT UQ_Productos_CodigoInterno 
            UNIQUE (CodigoInterno),

        CONSTRAINT UQ_Productos_CodigoBarras
            UNIQUE (CodigoBarras),

        CONSTRAINT UQ_Productos_Nombre
            UNIQUE (Nombre),

        CONSTRAINT CH_Productos_CodigoInterno_NoVacio 
            CHECK (LEN(TRIM(CodigoInterno)) > 0
                    AND CodigoInterno NOT LIKE ' %'
                    AND CodigoInterno NOT LIKE '% '
                    AND CodigoInterno NOT LIKE '%  %'),
    
        CONSTRAINT CH_Productos_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %'),
    
        CONSTRAINT CH_Productos_PrecioVenta 
            CHECK (PrecioVenta >= 0),
    
        CONSTRAINT CH_Productos_ExistenciaMinima 
            CHECK (ExistenciaMinima >= 0),
    
        CONSTRAINT CH_Productos_ExistenciaMaxima 
            CHECK (ExistenciaMaxima IS NULL OR ExistenciaMaxima >= ExistenciaMinima)
    );
GO

IF OBJECT_ID('dbo.ExistenciasProductos', 'U') IS NULL
    CREATE TABLE ExistenciasProductos (
        ProductoID INT NOT NULL,
        BodegaID INT NOT NULL,
        ExistenciaActual DECIMAL(10,2) NOT NULL DEFAULT 0,
    
        CONSTRAINT PK_ExistenciasProductos 
            PRIMARY KEY CLUSTERED (ProductoID, BodegaID),
    
        CONSTRAINT FK_ExistenciasProductos_Producto 
            FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    
        CONSTRAINT FK_ExistenciasProductos_Bodega 
            FOREIGN KEY (BodegaID) REFERENCES Bodegas(BodegaID),
    
        CONSTRAINT CH_ExistenciasProductos_ExistenciaActual 
            CHECK (ExistenciaActual >= 0)
    );
GO

IF OBJECT_ID('dbo.ProductosXProveedores', 'U') IS NULL
    CREATE TABLE ProductosXProveedores (
        ProductoID INT NOT NULL,
        ProveedorID INT NOT NULL,
        PrecioCompra DECIMAL(12,2) NOT NULL,
    
        CONSTRAINT PK_ProductosXProveedores 
            PRIMARY KEY CLUSTERED (ProductoID, ProveedorID),
    
        CONSTRAINT FK_ProductosXProveedores_Producto 
            FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    
        CONSTRAINT FK_ProductosXProveedores_Proveedor 
            FOREIGN KEY (ProveedorID) REFERENCES Proveedores(ProveedorID),
    
        CONSTRAINT CH_ProductosXProveedores_PrecioCompra 
            CHECK (PrecioCompra >= 0)
    );
GO

IF OBJECT_ID('dbo.ProductosXVehiculosCompatibles', 'U') IS NULL
    CREATE TABLE ProductosXVehiculosCompatibles (
        ProductoID INT NOT NULL,
        MarcaVehiculoID INT NOT NULL,
        ModeloVehiculoID INT NOT NULL,
        AnioDesde INT NULL,
        AnioHasta INT NULL,

        CONSTRAINT PK_ProductosXVehiculosCompatibles 
            PRIMARY KEY CLUSTERED (ProductoID, MarcaVehiculoID, ModeloVehiculoID),

        CONSTRAINT FK_ProductosXVehiculosCompatibles_Producto 
            FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),

        CONSTRAINT FK_ProductosXVehiculosCompatibles_MarcaModelo 
            FOREIGN KEY (MarcaVehiculoID, ModeloVehiculoID) REFERENCES ModelosVehiculos(MarcaID, ModeloVehiculoID),

        CONSTRAINT CH_ProductosXVehiculosCompatibles_AnioDesde 
            CHECK (AnioDesde IS NULL OR AnioDesde >= 1900),

        CONSTRAINT CH_ProductosXVehiculosCompatibles_AnioHasta 
            CHECK (AnioHasta IS NULL OR AnioHasta >= 1900),

        CONSTRAINT CH_ProductosXVehiculosCompatibles_AnioRango 
            CHECK (AnioHasta IS NULL OR AnioDesde IS NULL OR AnioHasta >= AnioDesde)
    );
GO

IF OBJECT_ID('dbo.MovimientosInventario', 'U') IS NULL
    CREATE TABLE MovimientosInventario (
        MovInventarioID INT IDENTITY(1,1) NOT NULL,
        ProductoID INT NOT NULL,
        BodegaID INT NOT NULL,
        TipoMovInventarioID INT NOT NULL,
        Cantidad DECIMAL(10,2) NOT NULL,
        FechaHora DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        UsuarioID INT NOT NULL,
        DocumentoReferencia VARCHAR(50) NOT NULL,
        ExistenciaAnterior DECIMAL(10,2) NOT NULL,
        ExistenciaPosterior DECIMAL(10,2) NOT NULL,
        Observaciones VARCHAR(300) NULL,
    
        CONSTRAINT PK_MovimientosInventario 
            PRIMARY KEY CLUSTERED (MovInventarioID),
    
        CONSTRAINT FK_MovimientosInventario_Producto 
            FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    
        CONSTRAINT FK_MovimientosInventario_Bodega 
            FOREIGN KEY (BodegaID) REFERENCES Bodegas(BodegaID),
    
        CONSTRAINT FK_MovimientosInventario_Tipo 
            FOREIGN KEY (TipoMovInventarioID) REFERENCES TiposMovimientosInventario(TipoMovInventarioID),
    
        CONSTRAINT FK_MovimientosInventario_Usuario 
            FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID),
    
        CONSTRAINT CH_MovimientosInventario_Cantidad 
            CHECK (Cantidad > 0),
    
        CONSTRAINT CH_MovimientosInventario_DocumentoReferencia_NoVacio 
            CHECK (LEN(TRIM(DocumentoReferencia)) > 0
                    AND DocumentoReferencia NOT LIKE ' %'
                    AND DocumentoReferencia NOT LIKE '% '
                    AND DocumentoReferencia NOT LIKE '%  %'),
    
        CONSTRAINT CH_MovimientosInventario_Existencias 
            CHECK (ExistenciaAnterior >= 0 AND ExistenciaPosterior >= 0)
    );
GO

IF OBJECT_ID('dbo.Compras', 'U') IS NULL
    CREATE TABLE Compras (
        CompraID INT IDENTITY(1,1) NOT NULL,
        CodigoCompra VARCHAR(20) NOT NULL,
        ProveedorID INT NOT NULL,
        NumFacturaProveedor VARCHAR(30) NOT NULL,
        Fecha DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        Subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
        Impuestos DECIMAL(12,2) NOT NULL DEFAULT 0,
        Descuentos DECIMAL(12,2) NOT NULL DEFAULT 0,
        Total DECIMAL(12,2) NOT NULL DEFAULT 0,
        SaldoPendiente DECIMAL(12,2) NOT NULL DEFAULT 0,
        EstadoCompraID INT NOT NULL,
        UsuarioID INT NOT NULL,
    
        CONSTRAINT PK_Compras 
            PRIMARY KEY CLUSTERED (CompraID),
    
        CONSTRAINT UQ_Compras_CodigoCompra 
            UNIQUE (CodigoCompra),
    
        CONSTRAINT FK_Compras_Proveedor 
            FOREIGN KEY (ProveedorID) REFERENCES Proveedores(ProveedorID),
    
        CONSTRAINT FK_Compras_Estado 
            FOREIGN KEY (EstadoCompraID) REFERENCES EstadosCompras(EstadoCompraID),
    
        CONSTRAINT FK_Compras_Usuario 
            FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID),
    
        CONSTRAINT CH_Compras_CodigoCompra_NoVacio 
            CHECK (LEN(TRIM(CodigoCompra)) > 0
                    AND CodigoCompra NOT LIKE ' %'
                    AND CodigoCompra NOT LIKE '% '
                    AND CodigoCompra NOT LIKE '%  %'),
    
        CONSTRAINT CH_Compras_Subtotal 
            CHECK (Subtotal >= 0),
    
        CONSTRAINT CH_Compras_Impuestos 
            CHECK (Impuestos >= 0),
    
        CONSTRAINT CH_Compras_Descuentos 
            CHECK (Descuentos >= 0),
    
        CONSTRAINT CH_Compras_Total 
            CHECK (Total >= 0),
    
        CONSTRAINT CH_Compras_SaldoPendiente 
            CHECK (SaldoPendiente >= 0 AND SaldoPendiente <= Total),
    
        CONSTRAINT CH_Compras_TotalCalculado 
            CHECK (Total = Subtotal + Impuestos - Descuentos)
    );
GO

IF OBJECT_ID('dbo.DetallesCompras', 'U') IS NULL
    CREATE TABLE DetallesCompras (
        DetalleCompraID INT IDENTITY(1,1) NOT NULL,
        CompraID INT NOT NULL,
        ProductoID INT NOT NULL,
        Cantidad DECIMAL(10,2) NOT NULL,
        CostoUnitario DECIMAL(12,2) NOT NULL,
    
        CONSTRAINT PK_DetallesCompras 
            PRIMARY KEY CLUSTERED (DetalleCompraID),
    
        CONSTRAINT FK_DetallesCompras_Compra 
            FOREIGN KEY (CompraID) REFERENCES Compras(CompraID),
    
        CONSTRAINT FK_DetallesCompras_Producto 
            FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    
        CONSTRAINT CH_DetallesCompras_Cantidad 
            CHECK (Cantidad > 0),
    
        CONSTRAINT CH_DetallesCompras_CostoUnitario 
            CHECK (CostoUnitario >= 0)
    );
GO

IF OBJECT_ID('dbo.PagosCompras', 'U') IS NULL
    CREATE TABLE PagosCompras (
        PagoCompraID INT IDENTITY(1,1) NOT NULL,
        CompraID INT NOT NULL,
        Monto DECIMAL(12,2) NOT NULL,
        FormaPagoID INT NOT NULL,
        NumeroReferencia VARCHAR(50) NULL,
        FechaHora DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        UsuarioID INT NOT NULL,
        Observaciones VARCHAR(300) NULL,
    
        CONSTRAINT PK_PagosCompras 
            PRIMARY KEY CLUSTERED (PagoCompraID),
    
        CONSTRAINT FK_PagosCompras_Compra 
            FOREIGN KEY (CompraID) REFERENCES Compras(CompraID),
    
        CONSTRAINT FK_PagosCompras_FormaPago 
            FOREIGN KEY (FormaPagoID) REFERENCES FormasPago(FormaPagoID),
    
        CONSTRAINT FK_PagosCompras_Usuario 
            FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID),
    
        CONSTRAINT CH_PagosCompras_Monto 
            CHECK (Monto > 0),
    
        CONSTRAINT CH_PagosCompras_NumeroReferencia_NoVacio 
            CHECK (NumeroReferencia IS NULL
                    OR (LEN(TRIM(NumeroReferencia)) > 0
                        AND NumeroReferencia NOT LIKE ' %'
                        AND NumeroReferencia NOT LIKE '% '
                        AND NumeroReferencia NOT LIKE '%  %'))
    );
GO



/* ============================================================
   7. PROCESO OPERATIVO DEL TALLER
   ============================================================ */
IF OBJECT_ID('dbo.Citas', 'U') IS NULL
    CREATE TABLE Citas (
        CitaID INT IDENTITY(1,1) NOT NULL,
        CodigoCita VARCHAR(20) NOT NULL,
        ClienteID INT NOT NULL,
        VehiculoID INT NOT NULL,
        ServicioID INT NOT NULL,
        EmpleadoAsignadoID INT NOT NULL,
        FechaHora DATETIME2 NOT NULL,
        DuracionEstimadaMin INT NULL,
        EstadoCitaID INT NOT NULL,
        Observaciones VARCHAR(300) NULL,
    
        CONSTRAINT PK_Citas 
            PRIMARY KEY CLUSTERED (CitaID),
    
        CONSTRAINT FK_Citas_Cliente 
            FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    
        CONSTRAINT FK_Citas_Vehiculo 
            FOREIGN KEY (VehiculoID) REFERENCES Vehiculos(VehiculoID),
    
        CONSTRAINT FK_Citas_Servicio 
            FOREIGN KEY (ServicioID) REFERENCES Servicios(ServicioID),
    
        CONSTRAINT FK_Citas_Empleado 
            FOREIGN KEY (EmpleadoAsignadoID) REFERENCES Empleados(EmpleadoID),
    
        CONSTRAINT FK_Citas_Estado 
            FOREIGN KEY (EstadoCitaID) REFERENCES EstadosCitas(EstadoCitaID),
    
        CONSTRAINT UQ_Citas_CodigoCita 
            UNIQUE (CodigoCita),
    
        CONSTRAINT CH_Citas_CodigoCita_NoVacio 
            CHECK (LEN(TRIM(CodigoCita)) > 0
                    AND CodigoCita NOT LIKE ' %'
                    AND CodigoCita NOT LIKE '% '
                    AND CodigoCita NOT LIKE '%  %'),
    
        CONSTRAINT CH_Citas_FechaHora 
            CHECK (FechaHora >= CAST(GETDATE() AS DATE)),
    
        CONSTRAINT CH_Citas_DuracionEstimadaMin 
            CHECK (DuracionEstimadaMin IS NULL OR DuracionEstimadaMin > 0)
    );
GO

IF OBJECT_ID('dbo.Recepciones', 'U') IS NULL
    CREATE TABLE Recepciones (
        RecepcionID INT IDENTITY(1,1) NOT NULL,
        CodigoRecepcion VARCHAR(20) NOT NULL,
        ClienteID INT NOT NULL,
        VehiculoID INT NOT NULL,
        FechaHoraIngreso DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        KilometrajeActual INT NOT NULL,
        NivelCombustible VARCHAR(10) NOT NULL,
        MotivoVisita VARCHAR(200) NOT NULL,
        DescripcionProblema VARCHAR(500) NOT NULL,
        EmpleadoRecibeID INT NOT NULL,
        FechaEstimadaEntrega DATETIME2 NOT NULL,
        Observaciones VARCHAR(300) NULL,
    
        CONSTRAINT PK_Recepciones 
            PRIMARY KEY CLUSTERED (RecepcionID),
    
        CONSTRAINT UQ_Recepciones_CodigoRecepcion 
            UNIQUE (CodigoRecepcion),
    
        CONSTRAINT FK_Recepciones_Cliente 
            FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    
        CONSTRAINT FK_Recepciones_Vehiculo 
            FOREIGN KEY (VehiculoID) REFERENCES Vehiculos(VehiculoID),
    
        CONSTRAINT FK_Recepciones_Empleado 
            FOREIGN KEY (EmpleadoRecibeID) REFERENCES Empleados(EmpleadoID),
    
        CONSTRAINT CH_Recepciones_CodigoRecepcion_NoVacio 
            CHECK (LEN(TRIM(CodigoRecepcion)) > 0
                    AND CodigoRecepcion NOT LIKE ' %'
                    AND CodigoRecepcion NOT LIKE '% '
                    AND CodigoRecepcion NOT LIKE '%  %'),
    
        CONSTRAINT CH_Recepciones_KilometrajeActual 
            CHECK (KilometrajeActual >= 0),
    
        CONSTRAINT CH_Recepciones_FechaEstimadaEntrega 
            CHECK (FechaEstimadaEntrega IS NULL OR FechaEstimadaEntrega >= FechaHoraIngreso)
    );
GO

IF OBJECT_ID('dbo.RecepcionesAccesorios', 'U') IS NULL
    CREATE TABLE RecepcionesAccesorios (
        RecepcionAccesorioID INT IDENTITY(1,1) NOT NULL,
        RecepcionID INT NOT NULL,
        Descripcion VARCHAR(150) NOT NULL,
    
        CONSTRAINT PK_RecepcionesAccesorios 
            PRIMARY KEY CLUSTERED (RecepcionAccesorioID),
    
        CONSTRAINT FK_RecepcionesAccesorios_Recepcion 
            FOREIGN KEY (RecepcionID) REFERENCES Recepciones(RecepcionID),
        
        CONSTRAINT CH_RecepcionesAccesorios_Descripcion_NoVacio
            CHECK (LEN(TRIM(Descripcion)) > 0
                    AND Descripcion NOT LIKE ' %'
                    AND Descripcion NOT LIKE '% '
                    AND Descripcion NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.RecepcionesFotos', 'U') IS NULL
    CREATE TABLE RecepcionesFotos (
        RecepcionFotoID INT IDENTITY(1,1) NOT NULL,
        RecepcionID INT NOT NULL,
        RutaArchivo VARCHAR(300) NOT NULL,
        FechaCarga DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    
        CONSTRAINT PK_RecepcionesFotos 
            PRIMARY KEY CLUSTERED (RecepcionFotoID),
    
        CONSTRAINT FK_RecepcionesFotos_Recepcion 
            FOREIGN KEY (RecepcionID) REFERENCES Recepciones(RecepcionID),
    
        CONSTRAINT CH_RecepcionesFotos_RutaArchivo_NoVacio 
            CHECK (LEN(TRIM(RutaArchivo)) > 0
                    AND RutaArchivo NOT LIKE ' %'
                    AND RutaArchivo NOT LIKE '% '
                    AND RutaArchivo NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.RecepcionesDanios', 'U') IS NULL
    CREATE TABLE RecepcionesDanios (
        RecepcionDaniosID INT IDENTITY(1,1) NOT NULL,
        RecepcionID INT NOT NULL,
        Descripcion VARCHAR(200) NOT NULL,
        ZonaVehiculo VARCHAR(100) NOT NULL,
    
        CONSTRAINT PK_RecepcionesDanios 
            PRIMARY KEY CLUSTERED (RecepcionDaniosID),
    
        CONSTRAINT FK_RecepcionesDanios_Recepcion 
            FOREIGN KEY (RecepcionID) REFERENCES Recepciones(RecepcionID),

        CONSTRAINT CH_RecepcionesDanios_Descripcion_NoVacio 
            CHECK (LEN(TRIM(Descripcion)) > 0
                    AND Descripcion NOT LIKE ' %'
                    AND Descripcion NOT LIKE '% '
                    AND Descripcion NOT LIKE '%  %'),
    
        CONSTRAINT CH_RecepcionesDanios_ZonaVehiculo_NoVacio 
            CHECK (LEN(TRIM(ZonaVehiculo)) > 0
                    AND ZonaVehiculo NOT LIKE ' %'
                    AND ZonaVehiculo NOT LIKE '% '
                    AND ZonaVehiculo NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.Diagnosticos', 'U') IS NULL
    CREATE TABLE Diagnosticos (
        DiagnosticoID INT IDENTITY(1,1) NOT NULL,
        RecepcionID INT NOT NULL,
        EmpleadoResponsableID INT NOT NULL,
        FechaHora DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        ProblemasEncontrados VARCHAR(500) NOT NULL,
        PruebasRealizadas VARCHAR(500) NOT NULL,
        PosiblesCausas VARCHAR(500) NOT NULL,
        Recomendaciones VARCHAR(500) NOT NULL,
        ManoObraEstimadaHoras DECIMAL(5,2) NOT NULL,
        TiempoEstimadoReparacion VARCHAR(50) NOT NULL,
        CostoEstimado DECIMAL(12,2) NOT NULL,
        EstadoDiagnosticoID INT NOT NULL,
    
        CONSTRAINT PK_Diagnosticos 
            PRIMARY KEY CLUSTERED (DiagnosticoID),
    
        CONSTRAINT FK_Diagnosticos_Recepcion 
            FOREIGN KEY (RecepcionID) REFERENCES Recepciones(RecepcionID),
    
        CONSTRAINT FK_Diagnosticos_Empleado 
            FOREIGN KEY (EmpleadoResponsableID) REFERENCES Empleados(EmpleadoID),
    
        CONSTRAINT FK_Diagnosticos_Estado 
            FOREIGN KEY (EstadoDiagnosticoID) REFERENCES EstadosDiagnosticos(EstadoDiagnosticoID),
    
        CONSTRAINT UQ_Diagnosticos_Recepcion 
            UNIQUE (RecepcionID),

        CONSTRAINT CH_Diagnosticos_ManoObraEstimadaHoras 
            CHECK (ManoObraEstimadaHoras >= 0),
    
        CONSTRAINT CH_Diagnosticos_CostoEstimado 
            CHECK (CostoEstimado >= 0)
    );
GO

IF OBJECT_ID('dbo.MecanicosXDiagnosticos', 'U') IS NULL
    CREATE TABLE MecanicosXDiagnosticos (
        DiagnosticoID INT NOT NULL,
        EmpleadoID INT NOT NULL,
    
        CONSTRAINT PK_MecanicosXDiagnosticos 
            PRIMARY KEY CLUSTERED (DiagnosticoID, EmpleadoID),
    
        CONSTRAINT FK_MecanicosXDiagnosticos_Diagnostico 
            FOREIGN KEY (DiagnosticoID) REFERENCES Diagnosticos(DiagnosticoID),
    
        CONSTRAINT FK_MecanicosXDiagnosticos_Empleado 
            FOREIGN KEY (EmpleadoID) REFERENCES Empleados(EmpleadoID)
    );
GO

IF OBJECT_ID('dbo.RepuestosXDiagnosticos', 'U') IS NULL
    CREATE TABLE RepuestosXDiagnosticos (
        DiagnosticoID INT NOT NULL,
        ProductoID INT NOT NULL,
        Cantidad DECIMAL(10,2) NOT NULL,
    
        CONSTRAINT PK_RepuestosXDiagnosticos 
            PRIMARY KEY CLUSTERED (DiagnosticoID, ProductoID),
    
        CONSTRAINT FK_RepuestosXDiagnosticos_Diagnostico 
            FOREIGN KEY (DiagnosticoID) REFERENCES Diagnosticos(DiagnosticoID),
    
        CONSTRAINT FK_RepuestosXDiagnosticos_Producto 
            FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    
        CONSTRAINT CH_RepuestosXDiagnosticos_Cantidad 
            CHECK (Cantidad > 0)
    );
GO

IF OBJECT_ID('dbo.ServiciosXDiagnosticos', 'U') IS NULL
    CREATE TABLE ServiciosXDiagnosticos (
        DiagnosticoID INT NOT NULL,
        ServicioID INT NOT NULL,
    
        CONSTRAINT PK_ServiciosXDiagnosticos 
            PRIMARY KEY CLUSTERED (DiagnosticoID, ServicioID),
    
        CONSTRAINT FK_ServiciosXDiagnosticos_Diagnostico 
            FOREIGN KEY (DiagnosticoID) REFERENCES Diagnosticos(DiagnosticoID),
    
        CONSTRAINT FK_ServiciosXDiagnosticos_Servicio 
            FOREIGN KEY (ServicioID) REFERENCES Servicios(ServicioID)
    );
GO

IF OBJECT_ID('dbo.Cotizaciones', 'U') IS NULL
    CREATE TABLE Cotizaciones (
        CotizacionID INT IDENTITY(1,1) NOT NULL,
        CodigoCotizacion VARCHAR(20) NOT NULL,
        DiagnosticoID INT NOT NULL,
        ClienteID INT NOT NULL,
        VehiculoID INT NOT NULL,
        FechaEmision DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        FechaVencimiento DATETIME2 NULL,
        Subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
        Impuestos DECIMAL(12,2) NOT NULL DEFAULT 0,
        Descuentos DECIMAL(12,2) NOT NULL DEFAULT 0,
        Total DECIMAL(12,2) NOT NULL DEFAULT 0,
        Condiciones VARCHAR(300) NULL,
        EstadoCotizacionID INT NOT NULL,
        UsuarioResuelveID INT NULL,
        FechaResolucion DATETIME2 NULL,
    
        CONSTRAINT PK_Cotizaciones 
            PRIMARY KEY CLUSTERED (CotizacionID),

        CONSTRAINT FK_Cotizaciones_Diagnostico 
            FOREIGN KEY (DiagnosticoID) REFERENCES Diagnosticos(DiagnosticoID),
    
        CONSTRAINT FK_Cotizaciones_Cliente 
            FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    
        CONSTRAINT FK_Cotizaciones_Vehiculo 
            FOREIGN KEY (VehiculoID) REFERENCES Vehiculos(VehiculoID),
    
        CONSTRAINT FK_Cotizaciones_Estado 
            FOREIGN KEY (EstadoCotizacionID) REFERENCES EstadosCotizaciones(EstadoCotizacionID),
    
        CONSTRAINT FK_Cotizaciones_Usuario 
            FOREIGN KEY (UsuarioResuelveID) REFERENCES Usuarios(UsuarioID),
    
        CONSTRAINT UQ_Cotizaciones_CodigoCotizacion 
            UNIQUE (CodigoCotizacion),

        CONSTRAINT CH_Cotizaciones_CodigoCotizacion_NoVacio 
            CHECK (LEN(TRIM(CodigoCotizacion)) > 0
                    AND CodigoCotizacion NOT LIKE ' %'
                    AND CodigoCotizacion NOT LIKE '% '
                    AND CodigoCotizacion NOT LIKE '%  %'),
    
        CONSTRAINT CH_Cotizaciones_FechaVencimiento 
            CHECK (FechaVencimiento IS NULL OR FechaVencimiento >= FechaEmision),
    
        CONSTRAINT CH_Cotizaciones_Subtotal 
            CHECK (Subtotal >= 0),
    
        CONSTRAINT CH_Cotizaciones_Impuestos 
            CHECK (Impuestos >= 0),
    
        CONSTRAINT CH_Cotizaciones_Descuentos 
            CHECK (Descuentos >= 0),
    
        CONSTRAINT CH_Cotizaciones_Total 
            CHECK (Total >= 0),
    
        CONSTRAINT CH_Cotizaciones_TotalCalculado 
            CHECK (Total = Subtotal + Impuestos - Descuentos),
    
        CONSTRAINT CH_Cotizaciones_FechaResolucion 
            CHECK (FechaResolucion IS NULL OR FechaResolucion >= FechaEmision)
    );
GO

IF OBJECT_ID('dbo.ServiciosXCotizaciones', 'U') IS NULL
    CREATE TABLE ServiciosXCotizaciones (
        CotizacionID INT NOT NULL,
        ServicioID INT NOT NULL,
        HorasManoObra DECIMAL(5,2) NULL,
        CostoManoObra DECIMAL(12,2) NULL,
        Aprobado BIT NOT NULL DEFAULT 0,
        
        CONSTRAINT PK_ServiciosXCotizaciones
            PRIMARY KEY CLUSTERED (CotizacionID, ServicioID),

        CONSTRAINT FK_ServiciosXCotizaciones_Cotizacion 
            FOREIGN KEY (CotizacionID) REFERENCES Cotizaciones(CotizacionID),
    
        CONSTRAINT FK_ServiciosXCotizaciones_Servicio 
            FOREIGN KEY (ServicioID) REFERENCES Servicios(ServicioID),
    
        CONSTRAINT CH_ServiciosXCotizaciones_HorasManoObra 
            CHECK (HorasManoObra IS NULL OR HorasManoObra >= 0),
    
        CONSTRAINT CH_ServiciosXCotizaciones_CostoManoObra 
            CHECK (CostoManoObra IS NULL OR CostoManoObra >= 0)
    );
GO

IF OBJECT_ID('dbo.ProductosXCotizaciones', 'U') IS NULL
    CREATE TABLE ProductosXCotizaciones (
        CotizacionID INT NOT NULL,
        ProductoID INT NOT NULL,
        Cantidad DECIMAL(10,2) NOT NULL,
        PrecioUnitario DECIMAL(12,2) NOT NULL,
        Aprobado BIT NOT NULL DEFAULT 0,
    
        CONSTRAINT PK_ProductosXCotizaciones 
            PRIMARY KEY CLUSTERED (CotizacionID, ProductoID),
    
        CONSTRAINT FK_ProductosXCotizaciones_Cotizacion 
            FOREIGN KEY (CotizacionID) REFERENCES Cotizaciones(CotizacionID),
    
        CONSTRAINT FK_ProductosXCotizaciones_Producto 
            FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    
        CONSTRAINT CH_ProductosXCotizaciones_Cantidad 
            CHECK (Cantidad > 0),
    
        CONSTRAINT CH_ProductosXCotizaciones_PrecioUnitario 
            CHECK (PrecioUnitario >= 0)
    );
GO

IF OBJECT_ID('dbo.OrdenesTrabajo', 'U') IS NULL
    CREATE TABLE OrdenesTrabajo (
        OrdenTrabajoID INT IDENTITY(1,1) NOT NULL,
        CodigoOrdenTrabajo VARCHAR(20) NOT NULL,
        CotizacionID INT NOT NULL,
        ClienteID INT NOT NULL,
        VehiculoID INT NOT NULL,
        FechaApertura DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        FechaEstimadaEntrega DATETIME2 NULL,
        Prioridad VARCHAR(15) NOT NULL,
        EstadoOrdenTrabajoID INT NOT NULL,
        Observaciones VARCHAR(300) NULL,
    
        CONSTRAINT PK_OrdenesTrabajo 
            PRIMARY KEY CLUSTERED (OrdenTrabajoID),
    
        CONSTRAINT UQ_OrdenesTrabajo_CodigoOrdenTrabajo 
            UNIQUE (CodigoOrdenTrabajo),
    
        CONSTRAINT FK_OrdenesTrabajo_Cotizacion 
            FOREIGN KEY (CotizacionID) REFERENCES Cotizaciones(CotizacionID),
    
        CONSTRAINT FK_OrdenesTrabajo_Cliente 
            FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    
        CONSTRAINT FK_OrdenesTrabajo_Vehiculo 
            FOREIGN KEY (VehiculoID) REFERENCES Vehiculos(VehiculoID),
    
        CONSTRAINT FK_OrdenesTrabajo_Estado 
            FOREIGN KEY (EstadoOrdenTrabajoID) REFERENCES EstadosOrdenesTrabajo(EstadoOrdenTrabajoID),
    
        CONSTRAINT CH_OrdenesTrabajo_CodigoOrdenTrabajo_NoVacio 
            CHECK (LEN(TRIM(CodigoOrdenTrabajo)) > 0
                    AND CodigoOrdenTrabajo NOT LIKE ' %'
                    AND CodigoOrdenTrabajo NOT LIKE '% '
                    AND CodigoOrdenTrabajo NOT LIKE '%  %'),
    
        CONSTRAINT CH_OrdenesTrabajo_Prioridad 
            CHECK (Prioridad IN ('Alta','Media','Baja')),
    
        CONSTRAINT CH_OrdenesTrabajo_FechaEstimadaEntrega 
            CHECK (FechaEstimadaEntrega IS NULL OR FechaEstimadaEntrega >= FechaApertura)
    );
GO

IF OBJECT_ID('dbo.EmpleadosXOrdenesTrabajo', 'U') IS NULL
    CREATE TABLE EmpleadosXOrdenesTrabajo (
        EmpleadoXOrdenTrabajoID INT IDENTITY(1,1) NOT NULL,
        OrdenTrabajoID INT NOT NULL,
        EmpleadoID INT NOT NULL,
        ActividadRealizada VARCHAR(200) NOT NULL,
        FechaInicio DATETIME2 NOT NULL,
        FechaFin DATETIME2 NULL,
        HorasTrabajadas DECIMAL(6,2) NOT NULL DEFAULT 0,
        CostoHora DECIMAL(12,2) NOT NULL DEFAULT 0,
        EstadoActividadOrdenTrabajoID INT NOT NULL,
        Observaciones VARCHAR(300) NULL,
    
        CONSTRAINT PK_EmpleadosXOrdenesTrabajo
            PRIMARY KEY CLUSTERED (EmpleadoXOrdenTrabajoID),
    
        CONSTRAINT FK_EmpleadosXOrdenesTrabajo_OrdenTrabajo 
            FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    
        CONSTRAINT FK_EmpleadosXOrdenesTrabajo_Empleado 
            FOREIGN KEY (EmpleadoID) REFERENCES Empleados(EmpleadoID),
    
        CONSTRAINT FK_EmpleadosXOrdenesTrabajo_EstadoActividad 
            FOREIGN KEY (EstadoActividadOrdenTrabajoID) REFERENCES EstadosActividadesOrdenesTrabajo(EstadoActividadOrdenTrabajoID),
    
        CONSTRAINT CH_EmpleadosXOrdenesTrabajo_Fechas 
            CHECK (FechaFin IS NULL OR FechaFin >= FechaInicio),
    
        CONSTRAINT CH_EmpleadosXOrdenesTrabajo_HorasTrabajadas 
            CHECK (HorasTrabajadas >= 0),
    
        CONSTRAINT CH_EmpleadosXOrdenesTrabajo_CostoHora 
            CHECK (CostoHora >= 0)
    );
GO

IF OBJECT_ID('dbo.HistorialEstadosOrdenesTrabajo', 'U') IS NULL
    CREATE TABLE HistorialEstadosOrdenesTrabajo (
        HistorialEstadoOrdenTrabajoID INT IDENTITY(1,1) NOT NULL,
        OrdenTrabajoID INT NOT NULL,
        EstadoOrdenTrabajoID INT NOT NULL,
        UsuarioID INT NOT NULL,
        FechaHora DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        Observaciones VARCHAR(300) NULL,
    
        CONSTRAINT PK_HistorialEstadosOrdenesTrabajo 
            PRIMARY KEY CLUSTERED (HistorialEstadoOrdenTrabajoID),
    
        CONSTRAINT FK_HistorialEstadosOrdenesTrabajo_OrdenTrabajo 
            FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    
        CONSTRAINT FK_HistorialEstadosOrdenesTrabajo_Estado 
            FOREIGN KEY (EstadoOrdenTrabajoID) REFERENCES EstadosOrdenesTrabajo(EstadoOrdenTrabajoID),
    
        CONSTRAINT FK_HistorialEstadosOrdenesTrabajo_Usuario 
            FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID)
    );
GO

IF OBJECT_ID('dbo.RepuestosXOrdenTrabajo', 'U') IS NULL
    CREATE TABLE RepuestosXOrdenTrabajo (
        RepuestoXOrdenTrabajoID INT IDENTITY(1,1) NOT NULL,
        OrdenTrabajoID INT NOT NULL,
        ProductoID INT NOT NULL,
        Cantidad DECIMAL(10,2) NOT NULL,
        PrecioUnitario DECIMAL(12,2) NOT NULL,
    
        CONSTRAINT PK_RepuestosXOrdenTrabajo 
            PRIMARY KEY CLUSTERED (RepuestoXOrdenTrabajoID),
    
        CONSTRAINT FK_RepuestosXOrdenTrabajo_OrdenTrabajo 
            FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    
        CONSTRAINT FK_RepuestosXOrdenTrabajo_Producto 
            FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    
        CONSTRAINT CH_RepuestosXOrdenTrabajo_Cantidad 
            CHECK (Cantidad > 0),
    
        CONSTRAINT CH_RepuestosXOrdenTrabajo_PrecioUnitario 
            CHECK (PrecioUnitario >= 0)
    );
GO

IF OBJECT_ID('dbo.ServiciosXOrdenesTrabajo', 'U') IS NULL
    CREATE TABLE ServiciosXOrdenesTrabajo (
        ServicioXOrdenTrabajoID INT IDENTITY(1,1) NOT NULL,
        OrdenTrabajoID INT NOT NULL,
        ServicioID INT NOT NULL,
        Cantidad DECIMAL(10,2) NOT NULL DEFAULT 1,
        PrecioUnitario DECIMAL(12,2) NOT NULL,
    
        CONSTRAINT PK_ServiciosXOrdenesTrabajo 
            PRIMARY KEY CLUSTERED (ServicioXOrdenTrabajoID),
    
        CONSTRAINT FK_ServiciosXOrdenesTrabajo_OrdenTrabajo 
            FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    
        CONSTRAINT FK_ServiciosXOrdenesTrabajo_Servicio 
            FOREIGN KEY (ServicioID) REFERENCES Servicios(ServicioID),
    
        CONSTRAINT CH_ServiciosXOrdenesTrabajo_Cantidad 
            CHECK (Cantidad > 0),
    
        CONSTRAINT CH_ServiciosXOrdenesTrabajo_PrecioUnitario 
            CHECK (PrecioUnitario >= 0)
    );
GO 



/* ============================================================
   8. VENTAS, FACTURACIÓN, PAGOS Y GARANTÍAS
   ============================================================ */
IF OBJECT_ID('dbo.Ventas', 'U') IS NULL
    CREATE TABLE Ventas (
        VentaID INT IDENTITY(1,1) NOT NULL,
        CodigoVenta VARCHAR(20) NOT NULL,
        ClienteID INT NOT NULL,
        OrdenTrabajoID INT NULL,
        EmpleadoVendedorID INT NOT NULL,
        EmpleadoCajeroID INT NULL,
        FechaHora DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        Subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
        Impuestos DECIMAL(12,2) NOT NULL DEFAULT 0,
        Descuentos DECIMAL(12,2) NOT NULL DEFAULT 0,
        Total DECIMAL(12,2) NOT NULL DEFAULT 0,
        FormaPagoID INT NOT NULL,
        EstadoVentaID INT NOT NULL,
    
        CONSTRAINT PK_Ventas 
            PRIMARY KEY CLUSTERED (VentaID),
    
        CONSTRAINT FK_Ventas_Cliente 
            FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    
        CONSTRAINT FK_Ventas_OrdenTrabajo 
            FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    
        CONSTRAINT FK_Ventas_EmpleadoVendedor 
            FOREIGN KEY (EmpleadoVendedorID) REFERENCES Empleados(EmpleadoID),
    
        CONSTRAINT FK_Ventas_EmpleadoCajero 
            FOREIGN KEY (EmpleadoCajeroID) REFERENCES Empleados(EmpleadoID),
    
        CONSTRAINT FK_Ventas_FormaPago 
            FOREIGN KEY (FormaPagoID) REFERENCES FormasPago(FormaPagoID),
    
        CONSTRAINT FK_Ventas_Estado 
            FOREIGN KEY (EstadoVentaID) REFERENCES EstadosVentas(EstadoVentaID),
    
        CONSTRAINT UQ_Ventas_CodigoVenta 
            UNIQUE (CodigoVenta),

        CONSTRAINT CH_Ventas_CodigoVenta_NoVacio 
            CHECK (LEN(TRIM(CodigoVenta)) > 0
                    AND CodigoVenta NOT LIKE ' %'
                    AND CodigoVenta NOT LIKE '% '
                    AND CodigoVenta NOT LIKE '%  %'),
    
        CONSTRAINT CH_Ventas_Subtotal 
            CHECK (Subtotal >= 0),
    
        CONSTRAINT CH_Ventas_Impuestos 
            CHECK (Impuestos >= 0),
    
        CONSTRAINT CH_Ventas_Descuentos 
            CHECK (Descuentos >= 0),
    
        CONSTRAINT CH_Ventas_Total 
            CHECK (Total >= 0),
    
        CONSTRAINT CH_Ventas_TotalCalculado 
            CHECK (Total = Subtotal + Impuestos - Descuentos)
    );
GO

IF OBJECT_ID('dbo.DetallesVentas', 'U') IS NULL
    CREATE TABLE DetallesVentas (
        DetalleVentaID INT IDENTITY(1,1) NOT NULL,
        VentaID INT NOT NULL,
        ProductoID INT NOT NULL,
        Cantidad DECIMAL(10,2) NOT NULL,
        PrecioUnitario DECIMAL(12,2) NOT NULL,
        Descuentos DECIMAL(12,2) NOT NULL DEFAULT 0,
    
        CONSTRAINT PK_DetallesVentas 
            PRIMARY KEY CLUSTERED (DetalleVentaID),
    
        CONSTRAINT FK_DetallesVentas_Venta 
            FOREIGN KEY (VentaID) REFERENCES Ventas(VentaID),
    
        CONSTRAINT FK_DetallesVentas_Producto 
            FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    
        CONSTRAINT CH_DetallesVentas_Cantidad 
            CHECK (Cantidad > 0),
    
        CONSTRAINT CH_DetallesVentas_PrecioUnitario 
            CHECK (PrecioUnitario >= 0),
    
        CONSTRAINT CH_DetallesVentas_Descuentos 
            CHECK (Descuentos >= 0)
    );
GO

IF OBJECT_ID('dbo.DevolucionesVentas', 'U') IS NULL
    CREATE TABLE DevolucionesVentas (
        DevolucionVentaID INT IDENTITY(1,1) NOT NULL,
        DetalleVentaID INT NOT NULL,
        Motivo VARCHAR(200) NOT NULL,
        Fecha DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        UsuarioID INT NOT NULL,
    
        CONSTRAINT PK_DevolucionesVentas 
            PRIMARY KEY CLUSTERED (DevolucionVentaID),
    
        CONSTRAINT FK_DevolucionesVentas_Detalle 
            FOREIGN KEY (DetalleVentaID) REFERENCES DetallesVentas(DetalleVentaID),
    
        CONSTRAINT FK_DevolucionesVentas_Usuario 
            FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID)
    );
GO

IF OBJECT_ID('dbo.Facturas', 'U') IS NULL
    CREATE TABLE Facturas (
        FacturaID INT IDENTITY(1,1) NOT NULL,
        CodigoFactura VARCHAR(20) NOT NULL,
        ClienteID INT NOT NULL,
        OrdenTrabajoID INT NULL,
        VentaID INT NULL,
        FechaHora DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        Subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
        Impuestos DECIMAL(12,2) NOT NULL DEFAULT 0,
        Descuentos DECIMAL(12,2) NOT NULL DEFAULT 0,
        Total DECIMAL(12,2) NOT NULL DEFAULT 0,
        SaldoPendiente DECIMAL(12,2) NOT NULL DEFAULT 0,
        EstadoFacturaID INT NOT NULL,
        UsuarioEmiteID INT NOT NULL,
    
        CONSTRAINT PK_Facturas 
            PRIMARY KEY CLUSTERED (FacturaID),
    
        CONSTRAINT FK_Facturas_Cliente 
            FOREIGN KEY (ClienteID) REFERENCES Clientes(ClienteID),
    
        CONSTRAINT FK_Facturas_OrdenTrabajo 
            FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    
        CONSTRAINT FK_Facturas_Venta 
            FOREIGN KEY (VentaID) REFERENCES Ventas(VentaID),
    
        CONSTRAINT FK_Facturas_Estado 
            FOREIGN KEY (EstadoFacturaID) REFERENCES EstadosFacturas(EstadoFacturaID),
    
        CONSTRAINT FK_Facturas_Usuario 
            FOREIGN KEY (UsuarioEmiteID) REFERENCES Usuarios(UsuarioID),
    
        CONSTRAINT UQ_Facturas_CodigoFactura 
            UNIQUE (CodigoFactura),

        CONSTRAINT CH_Facturas_CodigoFactura_NoVacio 
            CHECK (LEN(TRIM(CodigoFactura)) > 0
                    AND CodigoFactura NOT LIKE ' %'
                    AND CodigoFactura NOT LIKE '% '
                    AND CodigoFactura NOT LIKE '%  %'),
    
        CONSTRAINT CH_Facturas_Subtotal 
            CHECK (Subtotal >= 0),
    
        CONSTRAINT CH_Facturas_Impuestos 
            CHECK (Impuestos >= 0),
    
        CONSTRAINT CH_Facturas_Descuentos 
            CHECK (Descuentos >= 0),
    
        CONSTRAINT CH_Facturas_Total 
            CHECK (Total >= 0),
    
        CONSTRAINT CH_Facturas_TotalCalculado 
            CHECK (Total = Subtotal + Impuestos - Descuentos),
    
        CONSTRAINT CH_Facturas_SaldoPendiente 
            CHECK (SaldoPendiente >= 0 AND SaldoPendiente <= Total)
    );
GO

IF OBJECT_ID('dbo.DetalleServiciosXFacturas', 'U') IS NULL
    CREATE TABLE DetalleServiciosXFacturas (
        DetalleServicioFacturaID INT IDENTITY(1,1) NOT NULL,
        FacturaID INT NOT NULL,
        ServicioID INT NOT NULL,
        Cantidad DECIMAL(10,2) NOT NULL DEFAULT 1,
        PrecioUnitario DECIMAL(12,2) NOT NULL,
    
        CONSTRAINT PK_DetalleServiciosXFacturas 
            PRIMARY KEY CLUSTERED (DetalleServicioFacturaID),
    
        CONSTRAINT FK_DetalleServiciosXFacturas_Factura 
            FOREIGN KEY (FacturaID) REFERENCES Facturas(FacturaID),
    
        CONSTRAINT FK_DetalleServiciosXFacturas_Servicio 
            FOREIGN KEY (ServicioID) REFERENCES Servicios(ServicioID),
    
        CONSTRAINT CH_DetalleServiciosXFacturas_Cantidad 
            CHECK (Cantidad > 0),
    
        CONSTRAINT CH_DetalleServiciosXFacturas_PrecioUnitario 
            CHECK (PrecioUnitario >= 0)
    );
GO

IF OBJECT_ID('dbo.DetalleProductosXFacturas', 'U') IS NULL
    CREATE TABLE DetalleProductosXFacturas (
        DetalleProductoFacturaID INT IDENTITY(1,1) NOT NULL,
        FacturaID INT NOT NULL,
        ProductoID INT NOT NULL,
        Cantidad DECIMAL(10,2) NOT NULL,
        PrecioUnitario DECIMAL(12,2) NOT NULL,
    
        CONSTRAINT PK_DetalleProductosXFacturas 
            PRIMARY KEY CLUSTERED (DetalleProductoFacturaID),
    
        CONSTRAINT FK_DetalleProductosXFacturas_Factura 
            FOREIGN KEY (FacturaID) REFERENCES Facturas(FacturaID),
    
        CONSTRAINT FK_DetalleProductosXFacturas_Producto 
            FOREIGN KEY (ProductoID) REFERENCES Productos(ProductoID),
    
        CONSTRAINT CH_DetalleProductosXFacturas_Cantidad 
            CHECK (Cantidad > 0),
    
        CONSTRAINT CH_DetalleProductosXFacturas_PrecioUnitario 
            CHECK (PrecioUnitario >= 0)
    );
GO

IF OBJECT_ID('dbo.PagosFacturas', 'U') IS NULL
    CREATE TABLE PagosFacturas (
        PagoFacturaID INT IDENTITY(1,1) NOT NULL,
        FacturaID INT NOT NULL,
        Monto DECIMAL(12,2) NOT NULL,
        FormaPagoID INT NOT NULL,
        NumeroReferencia VARCHAR(50) NULL,
        FechaHora DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        UsuarioRecibeID INT NOT NULL,
        Observaciones VARCHAR(300) NULL,
    
        CONSTRAINT PK_PagosFacturas 
            PRIMARY KEY CLUSTERED (PagoFacturaID),
    
        CONSTRAINT FK_PagosFacturas_Factura 
            FOREIGN KEY (FacturaID) REFERENCES Facturas(FacturaID),
    
        CONSTRAINT FK_PagosFacturas_FormaPago 
            FOREIGN KEY (FormaPagoID) REFERENCES FormasPago(FormaPagoID),
    
        CONSTRAINT FK_PagosFacturas_Usuario 
            FOREIGN KEY (UsuarioRecibeID) REFERENCES Usuarios(UsuarioID),
    
        CONSTRAINT CH_PagosFacturas_Monto 
            CHECK (Monto > 0),
    
        CONSTRAINT CH_PagosFacturas_NumeroReferencia_NoVacio 
            CHECK (NumeroReferencia IS NULL
                    OR (LEN(TRIM(NumeroReferencia)) > 0
                        AND NumeroReferencia NOT LIKE ' %'
                        AND NumeroReferencia NOT LIKE '% '
                        AND NumeroReferencia NOT LIKE '%  %'))
    );
GO

IF OBJECT_ID('dbo.EntregasVehiculos', 'U') IS NULL
    CREATE TABLE EntregasVehiculos (
        EntregaVehiculoID INT IDENTITY(1,1) NOT NULL,
        OrdenTrabajoID INT NOT NULL,
        KilometrajeSalida INT NOT NULL,
        FechaHoraEntrega DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        PersonaRecibe VARCHAR(150) NOT NULL,
        Observaciones VARCHAR(300) NULL,
        Recomendaciones VARCHAR(300) NULL,
        ProximaFechaServicio DATE NULL,
        EstadoPagoID INT NOT NULL,
        AceptacionCliente BIT NOT NULL DEFAULT 0,
    
        CONSTRAINT PK_EntregasVehiculos 
            PRIMARY KEY CLUSTERED (EntregaVehiculoID),
    
        CONSTRAINT FK_EntregasVehiculos_OrdenTrabajo 
            FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    
        CONSTRAINT FK_EntregasVehiculos_EstadoPago 
            FOREIGN KEY (EstadoPagoID) REFERENCES EstadosPagos(EstadoPagoID),
    
        CONSTRAINT UQ_EntregasVehiculos_OrdenTrabajo 
            UNIQUE (OrdenTrabajoID),

        CONSTRAINT CH_EntregasVehiculos_KilometrajeSalida 
            CHECK (KilometrajeSalida >= 0),
    
        CONSTRAINT CH_EntregasVehiculos_ProximaFechaServicio 
            CHECK (ProximaFechaServicio IS NULL OR ProximaFechaServicio >= CAST(GETDATE() AS DATE))
    );
GO

IF OBJECT_ID('dbo.Garantias', 'U') IS NULL
    CREATE TABLE Garantias (
        GarantiaID INT IDENTITY(1,1) NOT NULL,
        OrdenTrabajoID INT NULL,
        VentaID INT NULL,
        FechaInicio DATE NOT NULL,
        FechaVencimiento DATE NOT NULL,
        Condiciones VARCHAR(300) NULL,
        EstadoGarantiaID INT NOT NULL,
        Observaciones VARCHAR(300) NULL,
    
        CONSTRAINT PK_Garantias 
            PRIMARY KEY CLUSTERED (GarantiaID),
    
        CONSTRAINT FK_Garantias_OrdenTrabajo 
            FOREIGN KEY (OrdenTrabajoID) REFERENCES OrdenesTrabajo(OrdenTrabajoID),
    
        CONSTRAINT FK_Garantias_Venta 
            FOREIGN KEY (VentaID) REFERENCES Ventas(VentaID),
    
        CONSTRAINT FK_Garantias_Estado 
            FOREIGN KEY (EstadoGarantiaID) REFERENCES EstadosGarantias(EstadoGarantiaID),
    
        CONSTRAINT CH_Garantias_FechaVencimiento 
            CHECK (FechaVencimiento >= FechaInicio),
    
        CONSTRAINT CH_Garantias_OrdenTrabajoOVenta 
            CHECK (OrdenTrabajoID IS NOT NULL OR VentaID IS NOT NULL)
    );
GO

IF OBJECT_ID('dbo.TiposCoberturaXGarantias', 'U') IS NULL
    CREATE TABLE TiposCoberturaXGarantias (
        GarantiaID INT NOT NULL,
        TipoCoberturaGarantiaID INT NOT NULL,
    
        CONSTRAINT PK_TiposCoberturaXGarantias 
            PRIMARY KEY CLUSTERED (GarantiaID, TipoCoberturaGarantiaID),
    
        CONSTRAINT FK_TiposCoberturaXGarantias_Garantia 
            FOREIGN KEY (GarantiaID) REFERENCES Garantias(GarantiaID),
    
        CONSTRAINT FK_TiposCoberturaXGarantias_TipoCobertura 
            FOREIGN KEY (TipoCoberturaGarantiaID) REFERENCES TiposCoberturasGarantias(TipoCoberturaGarantiaID)
    );
GO

IF OBJECT_ID('dbo.ReclamosGarantias', 'U') IS NULL
    CREATE TABLE ReclamosGarantias (
        ReclamoGarantiaID INT IDENTITY(1,1) NOT NULL,
        GarantiaID INT NOT NULL,
        FechaReclamo DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        DescripcionProblema VARCHAR(300) NOT NULL,
        Resolucion VARCHAR(300) NULL,
        FechaResolucion DATETIME2 NULL,
        UsuarioRegistroID INT NOT NULL,
        EstadoReclamoGarantiaID INT NOT NULL,
    
        CONSTRAINT PK_ReclamosGarantias 
            PRIMARY KEY CLUSTERED (ReclamoGarantiaID),
    
        CONSTRAINT FK_ReclamosGarantias_Garantia 
            FOREIGN KEY (GarantiaID) REFERENCES Garantias(GarantiaID),
    
        CONSTRAINT FK_ReclamosGarantias_Usuario 
            FOREIGN KEY (UsuarioRegistroID) REFERENCES Usuarios(UsuarioID),
    
        CONSTRAINT FK_ReclamosGarantias_Estado 
            FOREIGN KEY (EstadoReclamoGarantiaID) REFERENCES EstadosReclamosGarantias(EstadoReclamoGarantiaID),
    
        CONSTRAINT CH_ReclamosGarantias_FechaResolucion 
            CHECK (FechaResolucion IS NULL OR FechaResolucion >= FechaReclamo)
    );
GO

/* ============================================================
   9. NOTIFICACIONES, AUDITORÍA Y CONFIGURACIÓN
   ============================================================ */
IF OBJECT_ID('dbo.TiposNotificaciones', 'U') IS NULL
    CREATE TABLE TiposNotificaciones (
        TipoNotificacionID INT IDENTITY(1,1) NOT NULL,
        Nombre VARCHAR(150) NOT NULL,
        Estado BIT NOT NULL DEFAULT 1,
    
        CONSTRAINT PK_TiposNotificaciones 
            PRIMARY KEY CLUSTERED (TipoNotificacionID),
    
        CONSTRAINT UQ_TiposNotificaciones_Nombre 
            UNIQUE (Nombre),
    
        CONSTRAINT CH_TiposNotificaciones_Nombre_NoVacio 
            CHECK (LEN(TRIM(Nombre)) > 0
                    AND Nombre NOT LIKE ' %'
                    AND Nombre NOT LIKE '% '
                    AND Nombre NOT LIKE '%  %')
    );
GO

IF OBJECT_ID('dbo.Notificaciones', 'U') IS NULL
    CREATE TABLE Notificaciones (
        NotificacionID INT IDENTITY(1,1) NOT NULL,
        TipoNotificacionID INT NOT NULL,
        Mensaje VARCHAR(300) NOT NULL,
        UsuarioDestinoID INT NOT NULL,
        TablaReferencia VARCHAR(50) NULL,
        RegistroReferenciaID INT NULL,
        FechaGeneracion DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        NotificacionLeida BIT NOT NULL DEFAULT 0,
        EnviadaPorCorreo BIT NOT NULL DEFAULT 0,
    
        CONSTRAINT PK_Notificaciones 
            PRIMARY KEY CLUSTERED (NotificacionID),
    
        CONSTRAINT FK_Notificaciones_Tipo 
            FOREIGN KEY (TipoNotificacionID) REFERENCES TiposNotificaciones(TipoNotificacionID),
    
        CONSTRAINT FK_Notificaciones_Usuario 
            FOREIGN KEY (UsuarioDestinoID) REFERENCES Usuarios(UsuarioID),
    
        CONSTRAINT CH_Notificaciones_Mensaje_NoVacio 
            CHECK (LEN(TRIM(Mensaje)) > 0
                    AND Mensaje NOT LIKE ' %'
                    AND Mensaje NOT LIKE '% '
                    AND Mensaje NOT LIKE '%  %'),
    
        CONSTRAINT CH_Notificaciones_TablaReferencia_NoVacio 
            CHECK (TablaReferencia IS NULL
                    OR (LEN(TRIM(TablaReferencia)) > 0
                        AND TablaReferencia NOT LIKE ' %'
                        AND TablaReferencia NOT LIKE '% '
                        AND TablaReferencia NOT LIKE '%  %'))
    );
GO

IF OBJECT_ID('dbo.Bitacoras', 'U') IS NULL
    CREATE TABLE Bitacoras (
        BitacoraID INT IDENTITY(1,1) NOT NULL,
        UsuarioID INT NOT NULL,
        FechaHora DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        DireccionIP VARCHAR(45) NOT NULL,
        Modulo VARCHAR(50) NOT NULL,
        Accion VARCHAR(100) NOT NULL,
        TipoOperacion VARCHAR(20) NOT NULL,
        TablaAfectada VARCHAR(50) NOT NULL,
        RegistroAfectadoID INT NOT NULL,
        ValoresAnteriores VARCHAR(MAX) NULL,
        ValoresNuevos VARCHAR(MAX) NULL,
        Descripcion VARCHAR(300) NULL,
    
        CONSTRAINT PK_Bitacoras 
            PRIMARY KEY CLUSTERED (BitacoraID),
    
        CONSTRAINT FK_Bitacoras_Usuario 
            FOREIGN KEY (UsuarioID) REFERENCES Usuarios(UsuarioID),
    
        CONSTRAINT CH_Bitacoras_TipoOperacion 
            CHECK (TipoOperacion IN ('INSERT','UPDATE','DELETE')),
    
        CONSTRAINT CH_Bitacoras_DireccionIP_NoVacio 
            CHECK (LEN(TRIM(DireccionIP)) > 0
                    AND DireccionIP NOT LIKE ' %'
                    AND DireccionIP NOT LIKE '% '
                    AND DireccionIP NOT LIKE '%  %'),
    
        CONSTRAINT CH_Bitacoras_Modulo_NoVacio 
            CHECK (LEN(TRIM(Modulo)) > 0
                    AND Modulo NOT LIKE ' %'
                    AND Modulo NOT LIKE '% '
                    AND Modulo NOT LIKE '%  %'),
    
        CONSTRAINT CH_Bitacoras_Accion_NoVacio 
            CHECK (LEN(TRIM(Accion)) > 0
                    AND Accion NOT LIKE ' %'
                    AND Accion NOT LIKE '% '
                    AND Accion NOT LIKE '%  %'),
    
        CONSTRAINT CH_Bitacoras_TablaAfectada_NoVacio 
            CHECK (LEN(TRIM(TablaAfectada)) > 0
                    AND TablaAfectada NOT LIKE ' %'
                    AND TablaAfectada NOT LIKE '% '
                    AND TablaAfectada NOT LIKE '%  %'),

        CONSTRAINT CH_Bitacoras_CoherenciaValores
            CHECK (
                (TipoOperacion = 'INSERT' 
                    AND ValoresAnteriores IS NULL 
                    AND LEN(TRIM(ISNULL(ValoresNuevos, ''))) > 0)
                OR
                (TipoOperacion = 'DELETE' 
                    AND ValoresNuevos IS NULL 
                    AND LEN(TRIM(ISNULL(ValoresAnteriores, ''))) > 0)
                OR
                (TipoOperacion = 'UPDATE' 
                    AND LEN(TRIM(ISNULL(ValoresAnteriores, ''))) > 0 
                    AND LEN(TRIM(ISNULL(ValoresNuevos, ''))) > 0)
            )
    );
GO

IF OBJECT_ID('dbo.ConfiguracionesGenerales', 'U') IS NULL
    CREATE TABLE ConfiguracionesGenerales (
        ConfiguracionID INT IDENTITY(1,1) NOT NULL,
        NombreTaller VARCHAR(150) NOT NULL,
        IdentificacionJuridica VARCHAR(20) NULL,
        Direccion VARCHAR(200) NOT NULL,
        Telefono VARCHAR(20) NOT NULL,
        Correo VARCHAR(100) NOT NULL,
        RutaLogotipo VARCHAR(300) NULL,
        Moneda VARCHAR(10) NOT NULL,
        FormatoCodigos VARCHAR(20) NOT NULL,
        LimiteDescuentos DECIMAL(5,2) NULL,
        PorcentajeImpuestoDefault DECIMAL(5,2) NULL,
        HorarioApertura TIME NOT NULL,
        HorarioCierre TIME NOT NULL,
        PlazoGarantiasDefault INT NULL,
        ExistenciaMinimaDefault DECIMAL(10,2) NULL,
        CostoManoObraHoraDefault DECIMAL(12,2) NULL,
        MaxIntentosFallidosSesion INT NULL DEFAULT 3,
        MinutosBloqueoSesion INT NULL DEFAULT 30,

        CONSTRAINT PK_ConfiguracionesGenerales 
            PRIMARY KEY CLUSTERED (ConfiguracionID),
    
        CONSTRAINT CH_ConfiguracionesGenerales_NombreTaller_NoVacio 
            CHECK (LEN(TRIM(NombreTaller)) > 0
                    AND NombreTaller NOT LIKE ' %'
                    AND NombreTaller NOT LIKE '% '
                    AND NombreTaller NOT LIKE '%  %'),
    
        CONSTRAINT CH_ConfiguracionesGenerales_Correo_Formato
            CHECK (LEN(TRIM(Correo)) >= 7
                    AND Correo NOT LIKE ' %'
                    AND Correo NOT LIKE '% '
                    AND Correo NOT LIKE '% %'
                    AND Correo LIKE '%_@_%._%'
                    AND Correo NOT LIKE '%@%@%'
                    AND Correo NOT LIKE '%..%'
                    AND Correo NOT LIKE '%@.%'
                    AND Correo NOT LIKE '[.@]%'
                    AND Correo NOT LIKE '%[@.]'),
    
        CONSTRAINT CH_ConfiguracionesGenerales_CostoManoObraHoraDefault 
            CHECK (CostoManoObraHoraDefault IS NULL OR CostoManoObraHoraDefault >= 0),
    
        CONSTRAINT CH_ConfiguracionesGenerales_LimiteDescuentos 
            CHECK (LimiteDescuentos IS NULL OR (LimiteDescuentos >= 0 AND LimiteDescuentos <= 100)),
    
        CONSTRAINT CH_ConfiguracionesGenerales_PorcentajeImpuestoDefault 
            CHECK (PorcentajeImpuestoDefault IS NULL OR (PorcentajeImpuestoDefault >= 0 AND PorcentajeImpuestoDefault <= 100)),
    
        CONSTRAINT CH_ConfiguracionesGenerales_Horario 
            CHECK (HorarioCierre > HorarioApertura),
    
        CONSTRAINT CH_ConfiguracionesGenerales_PlazoGarantiasDefault 
            CHECK (PlazoGarantiasDefault IS NULL OR PlazoGarantiasDefault >= 0),
    
        CONSTRAINT CH_ConfiguracionesGenerales_ExistenciaMinimaDefault 
            CHECK (ExistenciaMinimaDefault IS NULL OR ExistenciaMinimaDefault >= 0),
    
        CONSTRAINT CH_ConfiguracionesGenerales_MaxIntentosFallidos 
            CHECK (MaxIntentosFallidosSesion IS NULL OR MaxIntentosFallidosSesion >= 0),
    
        CONSTRAINT CH_ConfiguracionesGenerales_MinutosBloqueo 
            CHECK (MinutosBloqueoSesion IS NULL OR MinutosBloqueoSesion >= 0)
    );
GO