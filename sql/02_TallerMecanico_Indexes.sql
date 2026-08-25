/* ============================================================================
   SCRIPT DE ÍNDICES NO CLÚSTER
   Base de datos: tiusr23pl_TallerMecanicoDB
   Script de Creación de INDICES para campos de búsqueda frecuentes
   ============================================================================ */

USE tiusr23pl_TallerMecanicoDB;
GO



/* ============================================================
   1. CATÁLOGOS DE SEGURIDAD
   ============================================================ */

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_RolesXUsuarios_RolID' AND object_id = OBJECT_ID('dbo.RolesXUsuarios'))
BEGIN
    -- Índice para FK RolesXUsuarios.RolID -> Roles
    CREATE NONCLUSTERED INDEX IX_RolesXUsuarios_RolID
        ON dbo.RolesXUsuarios (RolID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_PermisosXRoles_PermisoID' AND object_id = OBJECT_ID('dbo.PermisosXRoles'))
BEGIN
    -- Índice para FK PermisosXRoles.PermisoID -> Permisos
    CREATE NONCLUSTERED INDEX IX_PermisosXRoles_PermisoID
        ON dbo.PermisosXRoles (PermisoID);
END
GO



/* ============================================================
   2. CATÁLOGOS DE VEHÍCULOS
   ============================================================ */
-- ModelosVehiculos.MarcaID ya está cubierto por UQ_ModelosVehiculos_Marca_Nombre
-- y UQ_ModelosVehiculos_MarcaID_ModeloID (ambas inician con MarcaID). El resto
-- de catálogos de este módulo (MarcasVehiculos, TiposCombustibles,
-- CategoriasVehiculos, TiposVehiculos) son tablas pequeñas sin FK propias;
-- su PK clúster y sus UNIQUE de Nombre son suficientes.



/* ============================================================
   3. CATÁLOGOS DE PROCESOS Y ESTADOS
   ============================================================ */
-- Todas las tablas de este módulo (EstadosCitas, EstadosOrdenesTrabajo,
-- EstadosDiagnosticos, EstadosFacturas, EstadosCotizaciones,
-- TiposMovimientosInventario, EstadosVentas, EstadosCompras, EstadosGarantias,
-- EstadosReclamosGarantias, EstadosActividadesOrdenesTrabajo, EstadosPagos)
-- son catálogos de muy pocas filas (decenas), sin FK entrantes propias y ya
-- indexadas por UQ_..._Codigo / UQ_..._Nombre. No requieren índices adicionales.



/* ============================================================
   4. CATÁLOGOS COMERCIALES
   ============================================================ */
-- CategoriasServicios, Bodegas, CategoriasProductos, UnidadesMedida,
-- TiposProductos, Impuestos, FormasPago, MarcasProductos y
-- TiposCoberturasGarantias no tienen FK propias y son catálogos pequeños.
-- Su PK clúster y su UNIQUE de Nombre bastan; no se agregan índices aquí.



/* ============================================================
   5. TABLAS CENTRALES
   ============================================================ */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Empleados_TipoIdentificacionID' AND object_id = OBJECT_ID('dbo.Empleados'))
BEGIN
    -- Índice para FK Empleados.TipoIdentificacionID -> TiposIdentificaciones
    CREATE NONCLUSTERED INDEX IX_Empleados_TipoIdentificacionID
        ON dbo.Empleados (TipoIdentificacionID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Empleados_PuestoEmpleadoID' AND object_id = OBJECT_ID('dbo.Empleados'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_Empleados_PuestoEmpleadoID
        ON dbo.Empleados (PuestoEmpleadoID)
        WHERE EstadoLaboral = 1;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Empleados_EstadoLaboral_Filtrado' AND object_id = OBJECT_ID('dbo.Empleados'))
BEGIN
    -- Índice filtrado: la mayoría de consultas operativas (asignar citas, diagnósticos,
    -- órdenes de trabajo) solo necesitan empleados activos.
    CREATE NONCLUSTERED INDEX IX_Empleados_EstadoLaboral_Filtrado
        ON dbo.Empleados (Nombre)
        INCLUDE (PuestoEmpleadoID)
        WHERE EstadoLaboral = 1;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Clientes_TipoIdentificacionID' AND object_id = OBJECT_ID('dbo.Clientes'))
BEGIN
    -- Índice para FK Clientes.TipoIdentificacionID -> TiposIdentificaciones
    CREATE NONCLUSTERED INDEX IX_Clientes_TipoIdentificacionID
        ON dbo.Clientes (TipoIdentificacionID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Clientes_Estado_Filtrado' AND object_id = OBJECT_ID('dbo.Clientes'))
BEGIN
    -- Índice filtrado para búsquedas rápidas de clientes activos por nombre
    -- (pantallas de facturación, citas y recepción). Identificacion ya está
    -- cubierta por UQ_Clientes_Identificacion.
    CREATE NONCLUSTERED INDEX IX_Clientes_Estado_Filtrado
        ON dbo.Clientes (Nombre)
        INCLUDE (Telefono, Correo)
        WHERE Estado = 1;
END
GO

-- Nota: no se crea IX_Vehiculos_ClienteID por separado; la FK ClienteID
-- queda cubierta como columna líder del índice compuesto
-- IX_Vehiculos_ClienteID_Estado (definido más abajo), que es más útil.

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Vehiculos_MarcaID_ModeloID' AND object_id = OBJECT_ID('dbo.Vehiculos'))
BEGIN
    -- Índice para FK Vehiculos.MarcaID, ModeloID -> ModelosVehiculos
    CREATE NONCLUSTERED INDEX IX_Vehiculos_MarcaID_ModeloID
        ON dbo.Vehiculos (MarcaID, ModeloID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Vehiculos_TipoVehiculoID' AND object_id = OBJECT_ID('dbo.Vehiculos'))
BEGIN
    -- Índice para FK Vehiculos.TipoVehiculoID -> TiposVehiculos
    CREATE NONCLUSTERED INDEX IX_Vehiculos_TipoVehiculoID
        ON dbo.Vehiculos (TipoVehiculoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Vehiculos_TipoCombustibleID' AND object_id = OBJECT_ID('dbo.Vehiculos'))
BEGIN
    -- Índice para FK Vehiculos.TipoCombustibleID -> TiposCombustibles
    CREATE NONCLUSTERED INDEX IX_Vehiculos_TipoCombustibleID
        ON dbo.Vehiculos (TipoCombustibleID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Vehiculos_CategoriaVehiculoID' AND object_id = OBJECT_ID('dbo.Vehiculos'))
BEGIN
    -- Índice para FK Vehiculos.CategoriaVehiculoID -> CategoriasVehiculos
    CREATE NONCLUSTERED INDEX IX_Vehiculos_CategoriaVehiculoID
        ON dbo.Vehiculos (CategoriaVehiculoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Vehiculos_ClienteID_Estado' AND object_id = OBJECT_ID('dbo.Vehiculos'))
BEGIN
    -- Cubre el patrón "listar vehículos activos de un cliente" sin key lookup;
    -- complementa (no reemplaza) IX_Vehiculos_ClienteID, que sirve para JOINs simples.
    CREATE NONCLUSTERED INDEX IX_Vehiculos_ClienteID_Estado
        ON dbo.Vehiculos (ClienteID, Estado)
        INCLUDE (Placa, MarcaID, ModeloID, Anio);
END
GO



/* ============================================================
   6. CATÁLOGOS COMERCIALES DEPENDIENTES
   ============================================================ */

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Servicios_CategoriaServicioID' AND object_id = OBJECT_ID('dbo.Servicios'))
BEGIN
    -- Índice para FK Servicios.CategoriaServicioID -> CategoriasServicios
    CREATE NONCLUSTERED INDEX IX_Servicios_CategoriaServicioID
        ON dbo.Servicios (CategoriaServicioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Servicios_ImpuestoID' AND object_id = OBJECT_ID('dbo.Servicios'))
BEGIN
    -- Índice para FK Servicios.ImpuestoID -> Impuestos
    CREATE NONCLUSTERED INDEX IX_Servicios_ImpuestoID
        ON dbo.Servicios (ImpuestoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Servicios_Estado_Filtrado' AND object_id = OBJECT_ID('dbo.Servicios'))
BEGIN
    -- Índice filtrado: catálogo de servicios activos
    CREATE NONCLUSTERED INDEX IX_Servicios_Estado_Filtrado
        ON dbo.Servicios (Nombre)
        INCLUDE (CodigoInterno, PrecioBase, CategoriaServicioID, ImpuestoID)
        WHERE Estado = 1;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Productos_MarcaProductoID' AND object_id = OBJECT_ID('dbo.Productos'))
BEGIN
    -- Índice para FK Productos.MarcaProductoID -> MarcasProductos
    CREATE NONCLUSTERED INDEX IX_Productos_MarcaProductoID
        ON dbo.Productos (MarcaProductoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Productos_CategoriaProductoID' AND object_id = OBJECT_ID('dbo.Productos'))
BEGIN
    -- Índice para FK Productos.CategoriaProductoID -> CategoriasProductos
    CREATE NONCLUSTERED INDEX IX_Productos_CategoriaProductoID
        ON dbo.Productos (CategoriaProductoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Productos_TipoProductoID' AND object_id = OBJECT_ID('dbo.Productos'))
BEGIN
    -- Índice para FK Productos.TipoProductoID -> TiposProductos
    CREATE NONCLUSTERED INDEX IX_Productos_TipoProductoID
        ON dbo.Productos (TipoProductoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Productos_UnidadMedidaID' AND object_id = OBJECT_ID('dbo.Productos'))
BEGIN
    -- Índice para FK Productos.UnidadMedidaID -> UnidadesMedida
    CREATE NONCLUSTERED INDEX IX_Productos_UnidadMedidaID
        ON dbo.Productos (UnidadMedidaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Productos_ImpuestoID' AND object_id = OBJECT_ID('dbo.Productos'))
BEGIN
    -- Índice para FK Productos.ImpuestoID -> Impuestos
    CREATE NONCLUSTERED INDEX IX_Productos_ImpuestoID
        ON dbo.Productos (ImpuestoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Productos_BodegaID' AND object_id = OBJECT_ID('dbo.Productos'))
BEGIN
    -- Índice para FK Productos.BodegaID -> Bodegas
    CREATE NONCLUSTERED INDEX IX_Productos_BodegaID
        ON dbo.Productos (BodegaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Productos_BodegaID_Categoria' AND object_id = OBJECT_ID('dbo.Productos'))
BEGIN
    -- Productos por bodega + categoría
    CREATE NONCLUSTERED INDEX IX_Productos_BodegaID_Categoria
        ON dbo.Productos (BodegaID, CategoriaProductoID)
        INCLUDE (Nombre, CodigoInterno, PrecioVenta, ExistenciaMinima);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Productos_Estado_Filtrado' AND object_id = OBJECT_ID('dbo.Productos'))
BEGIN
    -- Índice filtrado: catálogo de productos activos (ventas)
    CREATE NONCLUSTERED INDEX IX_Productos_Estado_Filtrado
        ON dbo.Productos (Nombre)
        INCLUDE (CodigoInterno, CodigoBarras, PrecioVenta, CategoriaProductoID, MarcaProductoID)
        WHERE Estado = 1;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ExistenciasProductos_BodegaID' AND object_id = OBJECT_ID('dbo.ExistenciasProductos'))
BEGIN
    -- Índice para FK ExistenciasProductos.BodegaID -> Bodegas
    CREATE NONCLUSTERED INDEX IX_ExistenciasProductos_BodegaID
        ON dbo.ExistenciasProductos (BodegaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ProductosXProveedores_ProveedorID' AND object_id = OBJECT_ID('dbo.ProductosXProveedores'))
BEGIN
    -- Índice para FK ProductosXProveedores.ProveedorID -> Proveedores
    CREATE NONCLUSTERED INDEX IX_ProductosXProveedores_ProveedorID
        ON dbo.ProductosXProveedores (ProveedorID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ProductosXVehiculosCompatibles_MarcaVehiculoID_ModeloVehiculoID' AND object_id = OBJECT_ID('dbo.ProductosXVehiculosCompatibles'))
BEGIN
    -- Índice para FK ProductosXVehiculosCompatibles.MarcaVehiculoID, ModeloVehiculoID -> ModelosVehiculos
    CREATE NONCLUSTERED INDEX IX_ProductosXVehiculosCompatibles_MarcaVehiculoID_ModeloVehiculoID
        ON dbo.ProductosXVehiculosCompatibles (MarcaVehiculoID, ModeloVehiculoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MovimientosInventario_FechaHora' AND object_id = OBJECT_ID('dbo.MovimientosInventario'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_MovimientosInventario_FechaHora
        ON dbo.MovimientosInventario (FechaHora)
        INCLUDE (ProductoID, BodegaID, TipoMovInventarioID, Cantidad, ExistenciaPosterior);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MovimientosInventario_BodegaID' AND object_id = OBJECT_ID('dbo.MovimientosInventario'))
BEGIN
    -- Índice para FK MovimientosInventario.BodegaID -> Bodegas
    CREATE NONCLUSTERED INDEX IX_MovimientosInventario_BodegaID
        ON dbo.MovimientosInventario (BodegaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MovimientosInventario_TipoMovInventarioID' AND object_id = OBJECT_ID('dbo.MovimientosInventario'))
BEGIN
    -- Índice para FK MovimientosInventario.TipoMovInventarioID -> TiposMovimientosInventario
    CREATE NONCLUSTERED INDEX IX_MovimientosInventario_TipoMovInventarioID
        ON dbo.MovimientosInventario (TipoMovInventarioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MovimientosInventario_UsuarioID' AND object_id = OBJECT_ID('dbo.MovimientosInventario'))
BEGIN
    -- Índice para FK MovimientosInventario.UsuarioID -> Usuarios
    CREATE NONCLUSTERED INDEX IX_MovimientosInventario_UsuarioID
        ON dbo.MovimientosInventario (UsuarioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MovimientosInventario_ProductoID_BodegaID_FechaHora' AND object_id = OBJECT_ID('dbo.MovimientosInventario'))
BEGIN
    -- Índice compuesto para el reporte de "kardex": historial de movimientos de
    -- un producto en una bodega ordenado por fecha. Cubre también la FK ProductoID
    -- como columna líder, por lo que no se crea un índice simple aparte para ella.
    CREATE NONCLUSTERED INDEX IX_MovimientosInventario_ProductoID_BodegaID_FechaHora
        ON dbo.MovimientosInventario (ProductoID, BodegaID, FechaHora)
        INCLUDE (TipoMovInventarioID, Cantidad, ExistenciaPosterior);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Compras_EstadoCompraID' AND object_id = OBJECT_ID('dbo.Compras'))
BEGIN
    -- Índice para FK Compras.EstadoCompraID -> EstadosCompras
    CREATE NONCLUSTERED INDEX IX_Compras_EstadoCompraID
        ON dbo.Compras (EstadoCompraID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Compras_UsuarioID' AND object_id = OBJECT_ID('dbo.Compras'))
BEGIN
    -- Índice para FK Compras.UsuarioID -> Usuarios
    CREATE NONCLUSTERED INDEX IX_Compras_UsuarioID
        ON dbo.Compras (UsuarioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Compras_Fecha' AND object_id = OBJECT_ID('dbo.Compras'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_Compras_Fecha
        ON dbo.Compras (Fecha)
        INCLUDE (ProveedorID, Total, EstadoCompraID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Compras_ProveedorID_Estado' AND object_id = OBJECT_ID('dbo.Compras'))
BEGIN
    -- Compras por proveedor + estado
    CREATE NONCLUSTERED INDEX IX_Compras_ProveedorID_Estado
        ON dbo.Compras (ProveedorID, EstadoCompraID)
        INCLUDE (Fecha, Total, CodigoCompra, SaldoPendiente);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DetallesCompras_CompraID' AND object_id = OBJECT_ID('dbo.DetallesCompras'))
BEGIN
    -- Índice para FK DetallesCompras.CompraID -> Compras
    CREATE NONCLUSTERED INDEX IX_DetallesCompras_CompraID
        ON dbo.DetallesCompras (CompraID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DetallesCompras_ProductoID' AND object_id = OBJECT_ID('dbo.DetallesCompras'))
BEGIN
    -- Índice para FK DetallesCompras.ProductoID -> Productos
    CREATE NONCLUSTERED INDEX IX_DetallesCompras_ProductoID
        ON dbo.DetallesCompras (ProductoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_PagosCompras_CompraID' AND object_id = OBJECT_ID('dbo.PagosCompras'))
BEGIN
    -- Índice para FK PagosCompras.CompraID -> Compras
    CREATE NONCLUSTERED INDEX IX_PagosCompras_CompraID
        ON dbo.PagosCompras (CompraID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_PagosCompras_FormaPagoID' AND object_id = OBJECT_ID('dbo.PagosCompras'))
BEGIN
    -- Índice para FK PagosCompras.FormaPagoID -> FormasPago
    CREATE NONCLUSTERED INDEX IX_PagosCompras_FormaPagoID
        ON dbo.PagosCompras (FormaPagoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_PagosCompras_UsuarioID' AND object_id = OBJECT_ID('dbo.PagosCompras'))
BEGIN
    -- Índice para FK PagosCompras.UsuarioID -> Usuarios
    CREATE NONCLUSTERED INDEX IX_PagosCompras_UsuarioID
        ON dbo.PagosCompras (UsuarioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Proveedores_TipoIdentificacionID' AND object_id = OBJECT_ID('dbo.Proveedores'))
BEGIN
    -- Índice para FK Proveedores.TipoIdentificacionID -> TiposIdentificaciones
    CREATE NONCLUSTERED INDEX IX_Proveedores_TipoIdentificacionID
        ON dbo.Proveedores (TipoIdentificacionID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Proveedores_Estado_Filtrado' AND object_id = OBJECT_ID('dbo.Proveedores'))
BEGIN
    -- Índice filtrado: proveedores activos
    CREATE NONCLUSTERED INDEX IX_Proveedores_Estado_Filtrado
        ON dbo.Proveedores (RazonSocial)
        INCLUDE (Identificacion, Telefono, Correo)
        WHERE Estado = 1;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ContactosProveedor_ProveedorID' AND object_id = OBJECT_ID('dbo.ContactosProveedor'))
BEGIN
    -- Índice para FK ContactosProveedor.ProveedorID -> Proveedores
    -- (listado de contactos por proveedor).
    CREATE NONCLUSTERED INDEX IX_ContactosProveedor_ProveedorID
        ON dbo.ContactosProveedor (ProveedorID)
        INCLUDE (Nombre, Telefono, Correo, Cargo);
END
GO


/* ============================================================
   7. PROCESO OPERATIVO DEL TALLER
   ============================================================ */

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Citas_ClienteID' AND object_id = OBJECT_ID('dbo.Citas'))
BEGIN
    -- Índice para FK Citas.ClienteID -> Clientes
    CREATE NONCLUSTERED INDEX IX_Citas_ClienteID
        ON dbo.Citas (ClienteID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Citas_VehiculoID' AND object_id = OBJECT_ID('dbo.Citas'))
BEGIN
    -- Índice para FK Citas.VehiculoID -> Vehiculos
    CREATE NONCLUSTERED INDEX IX_Citas_VehiculoID
        ON dbo.Citas (VehiculoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Citas_ServicioID' AND object_id = OBJECT_ID('dbo.Citas'))
BEGIN
    -- Índice para FK Citas.ServicioID -> Servicios
    CREATE NONCLUSTERED INDEX IX_Citas_ServicioID
        ON dbo.Citas (ServicioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Citas_EmpleadoAsignadoID' AND object_id = OBJECT_ID('dbo.Citas'))
BEGIN
    -- Índice para FK Citas.EmpleadoAsignadoID -> Empleados
    CREATE NONCLUSTERED INDEX IX_Citas_EmpleadoAsignadoID
        ON dbo.Citas (EmpleadoAsignadoID);
END
GO

-- Nota: no se crea IX_Citas_EstadoCitaID por separado; queda cubierta como
-- columna líder del índice compuesto IX_Citas_EstadoCitaID_FechaHora (abajo),
-- pensado para la agenda del taller.

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Citas_EstadoCitaID_FechaHora' AND object_id = OBJECT_ID('dbo.Citas'))
BEGIN
    -- Agenda del taller: filtrar citas por estado (pendiente/confirmada/etc.)
    -- y recorrerlas en orden cronológico es el patrón de consulta más frecuente.
    CREATE NONCLUSTERED INDEX IX_Citas_EstadoCitaID_FechaHora
        ON dbo.Citas (EstadoCitaID, FechaHora)
        INCLUDE (ClienteID, VehiculoID, EmpleadoAsignadoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Citas_FechaHora' AND object_id = OBJECT_ID('dbo.Citas'))
BEGIN
    -- Reportes / agenda por rango de fechas sin filtrar por estado.
    CREATE NONCLUSTERED INDEX IX_Citas_FechaHora
        ON dbo.Citas (FechaHora)
        INCLUDE (ClienteID, VehiculoID, EmpleadoAsignadoID, EstadoCitaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Recepciones_ClienteID' AND object_id = OBJECT_ID('dbo.Recepciones'))
BEGIN
    -- Índice para FK Recepciones.ClienteID -> Clientes
    CREATE NONCLUSTERED INDEX IX_Recepciones_ClienteID
        ON dbo.Recepciones (ClienteID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Recepciones_VehiculoID' AND object_id = OBJECT_ID('dbo.Recepciones'))
BEGIN
    -- Índice para FK Recepciones.VehiculoID -> Vehiculos
    CREATE NONCLUSTERED INDEX IX_Recepciones_VehiculoID
        ON dbo.Recepciones (VehiculoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Recepciones_EmpleadoRecibeID' AND object_id = OBJECT_ID('dbo.Recepciones'))
BEGIN
    -- Índice para FK Recepciones.EmpleadoRecibeID -> Empleados
    CREATE NONCLUSTERED INDEX IX_Recepciones_EmpleadoRecibeID
        ON dbo.Recepciones (EmpleadoRecibeID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Recepciones_FechaHoraIngreso' AND object_id = OBJECT_ID('dbo.Recepciones'))
BEGIN
    -- Reportes de recepciones por rango de fechas (ingresos del día/semana).
    CREATE NONCLUSTERED INDEX IX_Recepciones_FechaHoraIngreso
        ON dbo.Recepciones (FechaHoraIngreso)
        INCLUDE (ClienteID, VehiculoID, EmpleadoRecibeID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_RecepcionesAccesorios_RecepcionID' AND object_id = OBJECT_ID('dbo.RecepcionesAccesorios'))
BEGIN
    -- Índice para FK RecepcionesAccesorios.RecepcionID -> Recepciones
    CREATE NONCLUSTERED INDEX IX_RecepcionesAccesorios_RecepcionID
        ON dbo.RecepcionesAccesorios (RecepcionID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_RecepcionesFotos_RecepcionID' AND object_id = OBJECT_ID('dbo.RecepcionesFotos'))
BEGIN
    -- Índice para FK RecepcionesFotos.RecepcionID -> Recepciones
    CREATE NONCLUSTERED INDEX IX_RecepcionesFotos_RecepcionID
        ON dbo.RecepcionesFotos (RecepcionID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_RecepcionesDanios_RecepcionID' AND object_id = OBJECT_ID('dbo.RecepcionesDanios'))
BEGIN
    -- Índice para FK RecepcionesDanios.RecepcionID -> Recepciones
    CREATE NONCLUSTERED INDEX IX_RecepcionesDanios_RecepcionID
        ON dbo.RecepcionesDanios (RecepcionID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Diagnosticos_EmpleadoResponsableID' AND object_id = OBJECT_ID('dbo.Diagnosticos'))
BEGIN
    -- Índice para FK Diagnosticos.EmpleadoResponsableID -> Empleados
    CREATE NONCLUSTERED INDEX IX_Diagnosticos_EmpleadoResponsableID
        ON dbo.Diagnosticos (EmpleadoResponsableID);
END
GO

-- Nota: no se crea IX_Diagnosticos_EstadoDiagnosticoID por separado; queda
-- cubierta como columna líder del índice compuesto
-- IX_Diagnosticos_EstadoDiagnosticoID_FechaHora (definido más abajo).

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Diagnosticos_EstadoDiagnosticoID_FechaHora' AND object_id = OBJECT_ID('dbo.Diagnosticos'))
BEGIN
    -- Cola de trabajo de diagnósticos pendientes/en curso, ordenados por fecha.
    CREATE NONCLUSTERED INDEX IX_Diagnosticos_EstadoDiagnosticoID_FechaHora
        ON dbo.Diagnosticos (EstadoDiagnosticoID, FechaHora)
        INCLUDE (RecepcionID, EmpleadoResponsableID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_MecanicosXDiagnosticos_EmpleadoID' AND object_id = OBJECT_ID('dbo.MecanicosXDiagnosticos'))
BEGIN
    -- Índice para FK MecanicosXDiagnosticos.EmpleadoID -> Empleados
    CREATE NONCLUSTERED INDEX IX_MecanicosXDiagnosticos_EmpleadoID
        ON dbo.MecanicosXDiagnosticos (EmpleadoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_RepuestosXDiagnosticos_ProductoID' AND object_id = OBJECT_ID('dbo.RepuestosXDiagnosticos'))
BEGIN
    -- Índice para FK RepuestosXDiagnosticos.ProductoID -> Productos
    CREATE NONCLUSTERED INDEX IX_RepuestosXDiagnosticos_ProductoID
        ON dbo.RepuestosXDiagnosticos (ProductoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ServiciosXDiagnosticos_ServicioID' AND object_id = OBJECT_ID('dbo.ServiciosXDiagnosticos'))
BEGIN
    -- Índice para FK ServiciosXDiagnosticos.ServicioID -> Servicios
    CREATE NONCLUSTERED INDEX IX_ServiciosXDiagnosticos_ServicioID
        ON dbo.ServiciosXDiagnosticos (ServicioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Cotizaciones_DiagnosticoID' AND object_id = OBJECT_ID('dbo.Cotizaciones'))
BEGIN
    -- Índice para FK Cotizaciones.DiagnosticoID -> Diagnosticos
    CREATE NONCLUSTERED INDEX IX_Cotizaciones_DiagnosticoID
        ON dbo.Cotizaciones (DiagnosticoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Cotizaciones_ClienteID' AND object_id = OBJECT_ID('dbo.Cotizaciones'))
BEGIN
    -- Índice para FK Cotizaciones.ClienteID -> Clientes
    CREATE NONCLUSTERED INDEX IX_Cotizaciones_ClienteID
        ON dbo.Cotizaciones (ClienteID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Cotizaciones_VehiculoID' AND object_id = OBJECT_ID('dbo.Cotizaciones'))
BEGIN
    -- Índice para FK Cotizaciones.VehiculoID -> Vehiculos
    CREATE NONCLUSTERED INDEX IX_Cotizaciones_VehiculoID
        ON dbo.Cotizaciones (VehiculoID);
END
GO

-- Nota: no se crea IX_Cotizaciones_EstadoCotizacionID por separado; queda
-- cubierta como columna líder del índice compuesto
-- IX_Cotizaciones_EstadoCotizacionID_FechaEmision (definido más abajo).

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Cotizaciones_UsuarioResuelveID' AND object_id = OBJECT_ID('dbo.Cotizaciones'))
BEGIN
    -- Índice para FK Cotizaciones.UsuarioResuelveID -> Usuarios
    CREATE NONCLUSTERED INDEX IX_Cotizaciones_UsuarioResuelveID
        ON dbo.Cotizaciones (UsuarioResuelveID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Cotizaciones_EstadoCotizacionID_FechaEmision' AND object_id = OBJECT_ID('dbo.Cotizaciones'))
BEGIN
    -- Seguimiento de cotizaciones pendientes de aprobación por fecha de emisión.
    CREATE NONCLUSTERED INDEX IX_Cotizaciones_EstadoCotizacionID_FechaEmision
        ON dbo.Cotizaciones (EstadoCotizacionID, FechaEmision)
        INCLUDE (ClienteID, VehiculoID, Total);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Cotizaciones_ClienteID_Estado' AND object_id = OBJECT_ID('dbo.Cotizaciones'))
BEGIN
    -- Cotizaciones por cliente + estado
    CREATE NONCLUSTERED INDEX IX_Cotizaciones_ClienteID_Estado
        ON dbo.Cotizaciones (ClienteID, EstadoCotizacionID)
        INCLUDE (FechaEmision, Total, CodigoCotizacion);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ServiciosXCotizaciones_ServicioID' AND object_id = OBJECT_ID('dbo.ServiciosXCotizaciones'))
BEGIN
    -- Índice para FK ServiciosXCotizaciones.ServicioID -> Servicios
    CREATE NONCLUSTERED INDEX IX_ServiciosXCotizaciones_ServicioID
        ON dbo.ServiciosXCotizaciones (ServicioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ProductosXCotizaciones_ProductoID' AND object_id = OBJECT_ID('dbo.ProductosXCotizaciones'))
BEGIN
    -- Índice para FK ProductosXCotizaciones.ProductoID -> Productos
    CREATE NONCLUSTERED INDEX IX_ProductosXCotizaciones_ProductoID
        ON dbo.ProductosXCotizaciones (ProductoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_OrdenesTrabajo_CotizacionID' AND object_id = OBJECT_ID('dbo.OrdenesTrabajo'))
BEGIN
    -- Índice para FK OrdenesTrabajo.CotizacionID -> Cotizaciones
    CREATE NONCLUSTERED INDEX IX_OrdenesTrabajo_CotizacionID
        ON dbo.OrdenesTrabajo (CotizacionID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_OrdenesTrabajo_ClienteID' AND object_id = OBJECT_ID('dbo.OrdenesTrabajo'))
BEGIN
    -- Índice para FK OrdenesTrabajo.ClienteID -> Clientes
    CREATE NONCLUSTERED INDEX IX_OrdenesTrabajo_ClienteID
        ON dbo.OrdenesTrabajo (ClienteID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_OrdenesTrabajo_VehiculoID' AND object_id = OBJECT_ID('dbo.OrdenesTrabajo'))
BEGIN
    -- Índice para FK OrdenesTrabajo.VehiculoID -> Vehiculos
    CREATE NONCLUSTERED INDEX IX_OrdenesTrabajo_VehiculoID
        ON dbo.OrdenesTrabajo (VehiculoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_OrdenesTrabajo_Prioridad_Estado' AND object_id = OBJECT_ID('dbo.OrdenesTrabajo'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_OrdenesTrabajo_Prioridad_Estado
        ON dbo.OrdenesTrabajo (Prioridad, EstadoOrdenTrabajoID)
        INCLUDE (FechaApertura, ClienteID, VehiculoID);
END
GO

-- Nota: no se crea IX_OrdenesTrabajo_EstadoOrdenTrabajoID por separado; queda
-- cubierta como columna líder del índice compuesto
-- IX_OrdenesTrabajo_EstadoOrdenTrabajoID_FechaApertura (abajo), pensado para
-- el tablero de órdenes de trabajo en curso.

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_OrdenesTrabajo_EstadoOrdenTrabajoID_FechaApertura' AND object_id = OBJECT_ID('dbo.OrdenesTrabajo'))
BEGIN
    -- Tablero de órdenes de trabajo activas (taller físico), agrupadas por
    -- estado y ordenadas por antigüedad; es la consulta más repetida del sistema.
    CREATE NONCLUSTERED INDEX IX_OrdenesTrabajo_EstadoOrdenTrabajoID_FechaApertura
        ON dbo.OrdenesTrabajo (EstadoOrdenTrabajoID, FechaApertura)
        INCLUDE (ClienteID, VehiculoID, FechaEstimadaEntrega);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_OrdenesTrabajo_ClienteID_Estado' AND object_id = OBJECT_ID('dbo.OrdenesTrabajo'))
BEGIN
    -- OTs por cliente + estado (historial de cliente)
    CREATE NONCLUSTERED INDEX IX_OrdenesTrabajo_ClienteID_Estado
        ON dbo.OrdenesTrabajo (ClienteID, EstadoOrdenTrabajoID)
        INCLUDE (FechaApertura, CodigoOrdenTrabajo, FechaEstimadaEntrega);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_EmpleadosXOrdenesTrabajo_OrdenTrabajoID' AND object_id = OBJECT_ID('dbo.EmpleadosXOrdenesTrabajo'))
BEGIN
    -- Índice para FK EmpleadosXOrdenesTrabajo.OrdenTrabajoID -> OrdenesTrabajo
    CREATE NONCLUSTERED INDEX IX_EmpleadosXOrdenesTrabajo_OrdenTrabajoID
        ON dbo.EmpleadosXOrdenesTrabajo (OrdenTrabajoID);
END
GO

-- Nota: no se crea IX_EmpleadosXOrdenesTrabajo_EmpleadoID por separado; queda
-- cubierta como columna líder del índice compuesto
-- IX_EmpleadosXOrdenesTrabajo_EmpleadoID_FechaInicio (definido más abajo).

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_EmpleadosXOrdenesTrabajo_EstadoActividadOrdenTrabajoID' AND object_id = OBJECT_ID('dbo.EmpleadosXOrdenesTrabajo'))
BEGIN
    -- Índice para FK EmpleadosXOrdenesTrabajo.EstadoActividadOrdenTrabajoID -> EstadosActividadesOrdenesTrabajo
    CREATE NONCLUSTERED INDEX IX_EmpleadosXOrdenesTrabajo_EstadoActividadOrdenTrabajoID
        ON dbo.EmpleadosXOrdenesTrabajo (EstadoActividadOrdenTrabajoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_EmpleadosXOrdenesTrabajo_EmpleadoID_FechaInicio' AND object_id = OBJECT_ID('dbo.EmpleadosXOrdenesTrabajo'))
BEGIN
    -- Carga de trabajo por mecánico: actividades asignadas a un empleado
    -- ordenadas por fecha de inicio (agenda individual del mecánico).
    CREATE NONCLUSTERED INDEX IX_EmpleadosXOrdenesTrabajo_EmpleadoID_FechaInicio
        ON dbo.EmpleadosXOrdenesTrabajo (EmpleadoID, FechaInicio)
        INCLUDE (OrdenTrabajoID, EstadoActividadOrdenTrabajoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_EmpleadosXOrdenesTrabajo_OT_Empleado' AND object_id = OBJECT_ID('dbo.EmpleadosXOrdenesTrabajo'))
BEGIN
    -- Actividades por OT + Empleado
    CREATE NONCLUSTERED INDEX IX_EmpleadosXOrdenesTrabajo_OT_Empleado
        ON dbo.EmpleadosXOrdenesTrabajo (OrdenTrabajoID, EmpleadoID)
        INCLUDE (ActividadRealizada, FechaInicio, FechaFin, HorasTrabajadas, EstadoActividadOrdenTrabajoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_HistorialEstadosOrdenesTrabajo_EstadoOrdenTrabajoID' AND object_id = OBJECT_ID('dbo.HistorialEstadosOrdenesTrabajo'))
BEGIN
    -- Índice para FK HistorialEstadosOrdenesTrabajo.EstadoOrdenTrabajoID -> EstadosOrdenesTrabajo
    CREATE NONCLUSTERED INDEX IX_HistorialEstadosOrdenesTrabajo_EstadoOrdenTrabajoID
        ON dbo.HistorialEstadosOrdenesTrabajo (EstadoOrdenTrabajoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_HistorialEstadosOrdenesTrabajo_UsuarioID' AND object_id = OBJECT_ID('dbo.HistorialEstadosOrdenesTrabajo'))
BEGIN
    -- Índice para FK HistorialEstadosOrdenesTrabajo.UsuarioID -> Usuarios
    CREATE NONCLUSTERED INDEX IX_HistorialEstadosOrdenesTrabajo_UsuarioID
        ON dbo.HistorialEstadosOrdenesTrabajo (UsuarioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_HistorialEstadosOrdenesTrabajo_OrdenTrabajoID_FechaHora' AND object_id = OBJECT_ID('dbo.HistorialEstadosOrdenesTrabajo'))
BEGIN
    -- Línea de tiempo de estados de una orden de trabajo específica, en orden
    -- cronológico (pantalla de detalle/trazabilidad de la orden).
    CREATE NONCLUSTERED INDEX IX_HistorialEstadosOrdenesTrabajo_OrdenTrabajoID_FechaHora
        ON dbo.HistorialEstadosOrdenesTrabajo (OrdenTrabajoID, FechaHora)
        INCLUDE (EstadoOrdenTrabajoID, UsuarioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_RepuestosXOrdenTrabajo_OrdenTrabajoID' AND object_id = OBJECT_ID('dbo.RepuestosXOrdenTrabajo'))
BEGIN
    -- Índice para FK RepuestosXOrdenTrabajo.OrdenTrabajoID -> OrdenesTrabajo
    CREATE NONCLUSTERED INDEX IX_RepuestosXOrdenTrabajo_OrdenTrabajoID
        ON dbo.RepuestosXOrdenTrabajo (OrdenTrabajoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_RepuestosXOrdenTrabajo_ProductoID' AND object_id = OBJECT_ID('dbo.RepuestosXOrdenTrabajo'))
BEGIN
    -- Índice para FK RepuestosXOrdenTrabajo.ProductoID -> Productos
    CREATE NONCLUSTERED INDEX IX_RepuestosXOrdenTrabajo_ProductoID
        ON dbo.RepuestosXOrdenTrabajo (ProductoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ServiciosXOrdenesTrabajo_OrdenTrabajoID' AND object_id = OBJECT_ID('dbo.ServiciosXOrdenesTrabajo'))
BEGIN
    -- Índice para FK ServiciosXOrdenesTrabajo.OrdenTrabajoID -> OrdenesTrabajo
    CREATE NONCLUSTERED INDEX IX_ServiciosXOrdenesTrabajo_OrdenTrabajoID
        ON dbo.ServiciosXOrdenesTrabajo (OrdenTrabajoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ServiciosXOrdenesTrabajo_ServicioID' AND object_id = OBJECT_ID('dbo.ServiciosXOrdenesTrabajo'))
BEGIN
    -- Índice para FK ServiciosXOrdenesTrabajo.ServicioID -> Servicios
    CREATE NONCLUSTERED INDEX IX_ServiciosXOrdenesTrabajo_ServicioID
        ON dbo.ServiciosXOrdenesTrabajo (ServicioID);
END
GO



/* ============================================================
   8. VENTAS, FACTURACIÓN, PAGOS Y GARANTÍAS
   ============================================================ */

-- Nota: no se crea IX_Ventas_ClienteID por separado; queda cubierta como
-- columna líder del índice compuesto IX_Ventas_ClienteID_FechaHora (abajo),
-- para el historial de compras de un cliente.

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Ventas_OrdenTrabajoID' AND object_id = OBJECT_ID('dbo.Ventas'))
BEGIN
    -- Índice para FK Ventas.OrdenTrabajoID -> OrdenesTrabajo
    CREATE NONCLUSTERED INDEX IX_Ventas_OrdenTrabajoID
        ON dbo.Ventas (OrdenTrabajoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Ventas_EmpleadoVendedorID' AND object_id = OBJECT_ID('dbo.Ventas'))
BEGIN
    -- Índice para FK Ventas.EmpleadoVendedorID -> Empleados
    CREATE NONCLUSTERED INDEX IX_Ventas_EmpleadoVendedorID
        ON dbo.Ventas (EmpleadoVendedorID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Ventas_EmpleadoCajeroID' AND object_id = OBJECT_ID('dbo.Ventas'))
BEGIN
    -- Índice para FK Ventas.EmpleadoCajeroID -> Empleados
    CREATE NONCLUSTERED INDEX IX_Ventas_EmpleadoCajeroID
        ON dbo.Ventas (EmpleadoCajeroID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Ventas_FormaPagoID' AND object_id = OBJECT_ID('dbo.Ventas'))
BEGIN
    -- Índice para FK Ventas.FormaPagoID -> FormasPago
    CREATE NONCLUSTERED INDEX IX_Ventas_FormaPagoID
        ON dbo.Ventas (FormaPagoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Ventas_EstadoVentaID' AND object_id = OBJECT_ID('dbo.Ventas'))
BEGIN
    -- Índice para FK Ventas.EstadoVentaID -> EstadosVentas
    CREATE NONCLUSTERED INDEX IX_Ventas_EstadoVentaID
        ON dbo.Ventas (EstadoVentaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Ventas_FechaHora' AND object_id = OBJECT_ID('dbo.Ventas'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_Ventas_FechaHora
        ON dbo.Ventas (FechaHora)
        INCLUDE (Total, EstadoVentaID, ClienteID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Ventas_ClienteID_FechaHora' AND object_id = OBJECT_ID('dbo.Ventas'))
BEGIN
    -- Historial de ventas por cliente, ordenado por fecha (pantalla de cliente
    -- y reportes de ventas por período).
    CREATE NONCLUSTERED INDEX IX_Ventas_ClienteID_FechaHora
        ON dbo.Ventas (ClienteID, FechaHora)
        INCLUDE (Total, EstadoVentaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Ventas_ClienteID_Estado' AND object_id = OBJECT_ID('dbo.Ventas'))
BEGIN
    -- Ventas por cliente + estado
    CREATE NONCLUSTERED INDEX IX_Ventas_ClienteID_Estado
        ON dbo.Ventas (ClienteID, EstadoVentaID)
        INCLUDE (FechaHora, Total, CodigoVenta);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DetallesVentas_VentaID' AND object_id = OBJECT_ID('dbo.DetallesVentas'))
BEGIN
    -- Índice para FK DetallesVentas.VentaID -> Ventas
    CREATE NONCLUSTERED INDEX IX_DetallesVentas_VentaID
        ON dbo.DetallesVentas (VentaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DetallesVentas_ProductoID' AND object_id = OBJECT_ID('dbo.DetallesVentas'))
BEGIN
    -- Índice para FK DetallesVentas.ProductoID -> Productos
    CREATE NONCLUSTERED INDEX IX_DetallesVentas_ProductoID
        ON dbo.DetallesVentas (ProductoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DevolucionesVentas_DetalleVentaID' AND object_id = OBJECT_ID('dbo.DevolucionesVentas'))
BEGIN
    -- Índice para FK DevolucionesVentas.DetalleVentaID -> DetallesVentas
    CREATE NONCLUSTERED INDEX IX_DevolucionesVentas_DetalleVentaID
        ON dbo.DevolucionesVentas (DetalleVentaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DevolucionesVentas_UsuarioID' AND object_id = OBJECT_ID('dbo.DevolucionesVentas'))
BEGIN
    -- Índice para FK DevolucionesVentas.UsuarioID -> Usuarios
    CREATE NONCLUSTERED INDEX IX_DevolucionesVentas_UsuarioID
        ON dbo.DevolucionesVentas (UsuarioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Facturas_FechaHora' AND object_id = OBJECT_ID('dbo.Facturas'))
BEGIN
    CREATE NONCLUSTERED INDEX IX_Facturas_FechaHora
        ON dbo.Facturas (FechaHora)
        INCLUDE (Total, SaldoPendiente, EstadoFacturaID, ClienteID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Facturas_OrdenTrabajoID' AND object_id = OBJECT_ID('dbo.Facturas'))
BEGIN
    -- Índice para FK Facturas.OrdenTrabajoID -> OrdenesTrabajo
    CREATE NONCLUSTERED INDEX IX_Facturas_OrdenTrabajoID
        ON dbo.Facturas (OrdenTrabajoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Facturas_VentaID' AND object_id = OBJECT_ID('dbo.Facturas'))
BEGIN
    -- Índice para FK Facturas.VentaID -> Ventas
    CREATE NONCLUSTERED INDEX IX_Facturas_VentaID
        ON dbo.Facturas (VentaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Facturas_EstadoFacturaID' AND object_id = OBJECT_ID('dbo.Facturas'))
BEGIN
    -- Índice para FK Facturas.EstadoFacturaID -> EstadosFacturas
    CREATE NONCLUSTERED INDEX IX_Facturas_EstadoFacturaID
        ON dbo.Facturas (EstadoFacturaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Facturas_UsuarioEmiteID' AND object_id = OBJECT_ID('dbo.Facturas'))
BEGIN
    -- Índice para FK Facturas.UsuarioEmiteID -> Usuarios
    CREATE NONCLUSTERED INDEX IX_Facturas_UsuarioEmiteID
        ON dbo.Facturas (UsuarioEmiteID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Facturas_ClienteID_FechaHora' AND object_id = OBJECT_ID('dbo.Facturas'))
BEGIN
    -- Historial de facturación por cliente, ordenado por fecha.
    CREATE NONCLUSTERED INDEX IX_Facturas_ClienteID_FechaHora
        ON dbo.Facturas (ClienteID, FechaHora)
        INCLUDE (Total, SaldoPendiente, EstadoFacturaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Facturas_SaldoPendiente_Filtrado' AND object_id = OBJECT_ID('dbo.Facturas'))
BEGIN
    -- Índice filtrado para cuentas por cobrar: solo facturas con saldo
    -- pendiente > 0, usado en el reporte de antigüedad de saldos por cliente.
    CREATE NONCLUSTERED INDEX IX_Facturas_SaldoPendiente_Filtrado
        ON dbo.Facturas (ClienteID, FechaHora)
        INCLUDE (SaldoPendiente, Total)
        WHERE SaldoPendiente > 0;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DetalleServiciosXFacturas_FacturaID' AND object_id = OBJECT_ID('dbo.DetalleServiciosXFacturas'))
BEGIN
    -- Índice para FK DetalleServiciosXFacturas.FacturaID -> Facturas
    CREATE NONCLUSTERED INDEX IX_DetalleServiciosXFacturas_FacturaID
        ON dbo.DetalleServiciosXFacturas (FacturaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DetalleServiciosXFacturas_ServicioID' AND object_id = OBJECT_ID('dbo.DetalleServiciosXFacturas'))
BEGIN
    -- Índice para FK DetalleServiciosXFacturas.ServicioID -> Servicios
    CREATE NONCLUSTERED INDEX IX_DetalleServiciosXFacturas_ServicioID
        ON dbo.DetalleServiciosXFacturas (ServicioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DetalleProductosXFacturas_FacturaID' AND object_id = OBJECT_ID('dbo.DetalleProductosXFacturas'))
BEGIN
    -- Índice para FK DetalleProductosXFacturas.FacturaID -> Facturas
    CREATE NONCLUSTERED INDEX IX_DetalleProductosXFacturas_FacturaID
        ON dbo.DetalleProductosXFacturas (FacturaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_DetalleProductosXFacturas_ProductoID' AND object_id = OBJECT_ID('dbo.DetalleProductosXFacturas'))
BEGIN
    -- Índice para FK DetalleProductosXFacturas.ProductoID -> Productos
    CREATE NONCLUSTERED INDEX IX_DetalleProductosXFacturas_ProductoID
        ON dbo.DetalleProductosXFacturas (ProductoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_PagosFacturas_FacturaID' AND object_id = OBJECT_ID('dbo.PagosFacturas'))
BEGIN
    -- Índice para FK PagosFacturas.FacturaID -> Facturas
    CREATE NONCLUSTERED INDEX IX_PagosFacturas_FacturaID
        ON dbo.PagosFacturas (FacturaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_PagosFacturas_FormaPagoID' AND object_id = OBJECT_ID('dbo.PagosFacturas'))
BEGIN
    -- Índice para FK PagosFacturas.FormaPagoID -> FormasPago
    CREATE NONCLUSTERED INDEX IX_PagosFacturas_FormaPagoID
        ON dbo.PagosFacturas (FormaPagoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_PagosFacturas_UsuarioRecibeID' AND object_id = OBJECT_ID('dbo.PagosFacturas'))
BEGIN
    -- Índice para FK PagosFacturas.UsuarioRecibeID -> Usuarios
    CREATE NONCLUSTERED INDEX IX_PagosFacturas_UsuarioRecibeID
        ON dbo.PagosFacturas (UsuarioRecibeID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_EntregasVehiculos_EstadoPagoID' AND object_id = OBJECT_ID('dbo.EntregasVehiculos'))
BEGIN
    -- Índice para FK EntregasVehiculos.EstadoPagoID -> EstadosPagos
    CREATE NONCLUSTERED INDEX IX_EntregasVehiculos_EstadoPagoID
        ON dbo.EntregasVehiculos (EstadoPagoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Garantias_OrdenTrabajoID' AND object_id = OBJECT_ID('dbo.Garantias'))
BEGIN
    -- Índice para FK Garantias.OrdenTrabajoID -> OrdenesTrabajo
    CREATE NONCLUSTERED INDEX IX_Garantias_OrdenTrabajoID
        ON dbo.Garantias (OrdenTrabajoID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Garantias_VentaID' AND object_id = OBJECT_ID('dbo.Garantias'))
BEGIN
    -- Índice para FK Garantias.VentaID -> Ventas
    CREATE NONCLUSTERED INDEX IX_Garantias_VentaID
        ON dbo.Garantias (VentaID);
END
GO

-- Nota: no se crea IX_Garantias_EstadoGarantiaID por separado; queda cubierta
-- como columna líder de IX_Garantias_EstadoGarantiaID_FechaVencimiento (abajo).

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Garantias_EstadoGarantiaID_FechaVencimiento' AND object_id = OBJECT_ID('dbo.Garantias'))
BEGIN
    -- Garantías agrupadas por estado y ordenadas por fecha de vencimiento,
    -- para el reporte de vencimientos próximos. Se usa el estado como columna
    -- líder en lugar de un índice filtrado, porque el valor de
    -- EstadoGarantiaID que corresponde a "vigente" depende de los datos
    -- semilla de EstadosGarantias y no debe asumirse fijo en el script de índices.
    -- Sustituye al índice simple de la FK EstadoGarantiaID.
    CREATE NONCLUSTERED INDEX IX_Garantias_EstadoGarantiaID_FechaVencimiento
        ON dbo.Garantias (EstadoGarantiaID, FechaVencimiento)
        INCLUDE (OrdenTrabajoID, VentaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_TiposCoberturaXGarantias_TipoCoberturaGarantiaID' AND object_id = OBJECT_ID('dbo.TiposCoberturaXGarantias'))
BEGIN
    -- Índice para FK TiposCoberturaXGarantias.TipoCoberturaGarantiaID -> TiposCoberturasGarantias
    CREATE NONCLUSTERED INDEX IX_TiposCoberturaXGarantias_TipoCoberturaGarantiaID
        ON dbo.TiposCoberturaXGarantias (TipoCoberturaGarantiaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ReclamosGarantias_GarantiaID' AND object_id = OBJECT_ID('dbo.ReclamosGarantias'))
BEGIN
    -- Índice para FK ReclamosGarantias.GarantiaID -> Garantias
    CREATE NONCLUSTERED INDEX IX_ReclamosGarantias_GarantiaID
        ON dbo.ReclamosGarantias (GarantiaID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ReclamosGarantias_UsuarioRegistroID' AND object_id = OBJECT_ID('dbo.ReclamosGarantias'))
BEGIN
    -- Índice para FK ReclamosGarantias.UsuarioRegistroID -> Usuarios
    CREATE NONCLUSTERED INDEX IX_ReclamosGarantias_UsuarioRegistroID
        ON dbo.ReclamosGarantias (UsuarioRegistroID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ReclamosGarantias_EstadoReclamoGarantiaID' AND object_id = OBJECT_ID('dbo.ReclamosGarantias'))
BEGIN
    -- Índice para FK ReclamosGarantias.EstadoReclamoGarantiaID -> EstadosReclamosGarantias
    CREATE NONCLUSTERED INDEX IX_ReclamosGarantias_EstadoReclamoGarantiaID
        ON dbo.ReclamosGarantias (EstadoReclamoGarantiaID);
END
GO



/* ============================================================
   9. NOTIFICACIONES, AUDITORÍA Y CONFIGURACIÓN
   ============================================================ */

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Notificaciones_TipoNotificacionID' AND object_id = OBJECT_ID('dbo.Notificaciones'))
BEGIN
    -- Índice para FK Notificaciones.TipoNotificacionID -> TiposNotificaciones
    CREATE NONCLUSTERED INDEX IX_Notificaciones_TipoNotificacionID
        ON dbo.Notificaciones (TipoNotificacionID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Notificaciones_UsuarioDestinoID_Leida_Filtrado' AND object_id = OBJECT_ID('dbo.Notificaciones'))
BEGIN
    -- Índice filtrado: la consulta más frecuente es "notificaciones no leídas
    -- de un usuario", ordenadas por fecha de generación (campanita de la UI).
    -- También cubre la FK UsuarioDestinoID como columna líder.
    CREATE NONCLUSTERED INDEX IX_Notificaciones_UsuarioDestinoID_Leida_Filtrado
        ON dbo.Notificaciones (UsuarioDestinoID, FechaGeneracion)
        INCLUDE (Mensaje, TipoNotificacionID)
        WHERE NotificacionLeida = 0;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Bitacoras_UsuarioID' AND object_id = OBJECT_ID('dbo.Bitacoras'))
BEGIN
    -- Índice para FK Bitacoras.UsuarioID -> Usuarios (auditoría de acciones por usuario)
    CREATE NONCLUSTERED INDEX IX_Bitacoras_UsuarioID
        ON dbo.Bitacoras (UsuarioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Bitacoras_TablaAfectada_RegistroAfectadoID' AND object_id = OBJECT_ID('dbo.Bitacoras'))
BEGIN
    -- Trazabilidad de auditoría: "todos los cambios sobre un registro específico
    -- de una tabla" (por ejemplo, historial de cambios de una Orden de Trabajo).
    CREATE NONCLUSTERED INDEX IX_Bitacoras_TablaAfectada_RegistroAfectadoID
        ON dbo.Bitacoras (TablaAfectada, RegistroAfectadoID)
        INCLUDE (FechaHora, TipoOperacion, UsuarioID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Bitacoras_FechaHora' AND object_id = OBJECT_ID('dbo.Bitacoras'))
BEGIN
    -- Reportes de auditoría por rango de fechas (revisión periódica de bitácora).
    CREATE NONCLUSTERED INDEX IX_Bitacoras_FechaHora
        ON dbo.Bitacoras (FechaHora)
        INCLUDE (UsuarioID, Modulo, TipoOperacion);
END
GO

-- ConfiguracionesGenerales es una tabla de una sola fila (parámetros del
-- taller); no requiere índices adicionales a su PK clúster.