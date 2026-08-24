/* ============================================================
   Datos de prueba de los dos historiales (#43 y #47)

   **Esto NO es la semilla de datos de prueba del proyecto.** Esa
   es el criterio 4 del #38 y la escribe la otra persona; escribir
   una segunda que compita con ella es justo lo que §2.c del
   documento del #43 dice que hay que evitar.

   Esto es un **fixture de verificación**: fabrica el historial
   mínimo para poder ver y probar las cinco pestañas del #43, y
   sabe borrarse. Nada de acá tiene que quedar en la base.

   Por qué hace falta: al cerrar el #43 la base tenía
   `Vehiculos = 0`, `OrdenesTrabajo = 0`, `Facturas = 0`,
   `Ventas = 0` y hasta los catálogos vacíos. Sin fabricar datos
   el tiquete no se puede verificar y quien revise el PR no ve
   nada en ninguna pestaña.

   Todo lo que inserta lleva el prefijo `QA43` en su nombre o
   código, que es lo que usa el bloque de limpieza.

   Uso:
     -- fabricar (imprime el ClienteID y los totales esperados):
     sqlcmd ... -i sql/pruebas/historial-43-47.sql
     -- borrar:
     sqlcmd ... -i sql/pruebas/historial-43-47-limpiar.sql

   Son dos archivos y no uno con un parámetro porque `sqlcmd` no
   deja darle un valor por omisión a una variable de script: sin
   `-v` el `$(...)` es un error, no una cadena vacía.

   NO crea ni borra tablas: `sys.tables` sigue en 76.
   ============================================================ */

SET NOCOUNT ON;
GO

/* ------------------------------------------------------------
   Limpieza. Va primero y siempre: correr el script dos veces no
   duplica nada. El orden es el inverso de las llaves foráneas.
   ------------------------------------------------------------ */
DELETE p FROM dbo.PagosFacturas p
    INNER JOIN dbo.Facturas f ON f.FacturaID = p.FacturaID
    WHERE f.CodigoFactura LIKE 'QA43%';
DELETE FROM dbo.Facturas       WHERE CodigoFactura      LIKE 'QA43%';
DELETE FROM dbo.Ventas         WHERE CodigoVenta        LIKE 'QA43%';
DELETE h FROM dbo.HistorialEstadosOrdenesTrabajo h
    INNER JOIN dbo.OrdenesTrabajo o ON o.OrdenTrabajoID = h.OrdenTrabajoID
    WHERE o.CodigoOrdenTrabajo LIKE 'QA43%';
DELETE r FROM dbo.RepuestosXOrdenTrabajo r
    INNER JOIN dbo.OrdenesTrabajo o ON o.OrdenTrabajoID = r.OrdenTrabajoID
    WHERE o.CodigoOrdenTrabajo LIKE 'QA43%';
DELETE s FROM dbo.ServiciosXOrdenesTrabajo s
    INNER JOIN dbo.OrdenesTrabajo o ON o.OrdenTrabajoID = s.OrdenTrabajoID
    WHERE o.CodigoOrdenTrabajo LIKE 'QA43%';
DELETE FROM dbo.OrdenesTrabajo WHERE CodigoOrdenTrabajo LIKE 'QA43%';
DELETE FROM dbo.Cotizaciones     WHERE CodigoCotizacion   LIKE 'QA43%';
DELETE d FROM dbo.Diagnosticos d
    INNER JOIN dbo.Recepciones re ON re.RecepcionID = d.RecepcionID
    WHERE re.CodigoRecepcion LIKE 'QA43%';
DELETE FROM dbo.Recepciones    WHERE CodigoRecepcion    LIKE 'QA43%';
DELETE FROM dbo.Vehiculos      WHERE Placa              LIKE 'QA43%';
DELETE FROM dbo.Clientes       WHERE Identificacion     LIKE 'QA43%';

/*
 * Los catálogos también: estaban vacíos, así que las filas 'QA43'
 * son nuestras. Ojo con `EstadosOrdenesTrabajo`: su semilla de
 * verdad la hace el #65, y este fixture NO se la adelanta — mete
 * la suya con nombre 'QA43 ...' y se la lleva.
 */
DELETE FROM dbo.EstadosFacturas      WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.EstadosVentas       WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.EstadosOrdenesTrabajo WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.EstadosCotizaciones WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.EstadosDiagnosticos WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.FormasPago          WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.Servicios           WHERE CodigoInterno LIKE 'QA43%';
DELETE FROM dbo.Productos           WHERE CodigoInterno LIKE 'QA43%';
DELETE FROM dbo.CategoriasServicios WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.MarcasProductos     WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.CategoriasProductos WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.TiposProductos      WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.UnidadesMedida      WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.Bodegas             WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.Impuestos           WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.ModelosVehiculos    WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.MarcasVehiculos     WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.TiposVehiculos      WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.TiposCombustibles    WHERE Nombre LIKE 'QA43%';
DELETE FROM dbo.CategoriasVehiculos WHERE Nombre LIKE 'QA43%';
GO

/* ------------------------------------------------------------
   Catálogos. Un vehículo necesita marca, modelo, tipo,
   combustible y categoría; una orden necesita estado; una
   factura, estado y usuario emisor. Nada de esto existía.
   ------------------------------------------------------------ */
DECLARE @Marca INT, @Modelo INT, @TipoVeh INT, @Comb INT, @Categoria INT;
DECLARE @EstadoOrdenCerrada INT, @EstadoOrdenAbierta INT, @EstadoFacturaID INT, @EstadoVenta INT, @FormaPago INT;

INSERT INTO dbo.MarcasVehiculos (Nombre, Estado) VALUES ('QA43 Toyota', 1);
SET @Marca = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.ModelosVehiculos (MarcaID, Nombre, Estado) VALUES (@Marca, 'QA43 Corolla', 1);
SET @Modelo = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.TiposVehiculos (Nombre, Estado) VALUES ('QA43 Sedán', 1);
SET @TipoVeh = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.TiposCombustibles (Nombre, Estado) VALUES ('QA43 Gasolina', 1);
SET @Comb = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.CategoriasVehiculos (Nombre, Estado) VALUES ('QA43 Liviano', 1);
SET @Categoria = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.EstadosOrdenesTrabajo (Nombre, Estado) VALUES ('QA43 Cerrada', 1);
SET @EstadoOrdenCerrada = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.EstadosOrdenesTrabajo (Nombre, Estado) VALUES ('QA43 En proceso', 1);
SET @EstadoOrdenAbierta = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.EstadosFacturas (Nombre, Estado) VALUES ('QA43 Pendiente', 1);
SET @EstadoFacturaID = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.EstadosVentas (Nombre, Estado) VALUES ('QA43 Completada', 1);
SET @EstadoVenta = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.FormasPago (Nombre, Estado) VALUES ('QA43 Efectivo', 1);
SET @FormaPago = CAST(SCOPE_IDENTITY() AS INT);

/*
 * Para el detalle de la orden: `Servicios` y `Productos` también
 * estaban en cero, y cada uno arrastra su cadena de catálogos.
 * Hacen falta los dos porque el total del criterio 3 suma repuestos
 * **y** servicios: con uno solo, la mitad de la fórmula queda sin
 * ejercitar.
 */
DECLARE @Impuesto INT, @CatServicio INT, @Servicio INT;
DECLARE @MarcaProd INT, @CatProd INT, @TipoProd INT, @Unidad INT, @Bodega INT, @Producto INT;

INSERT INTO dbo.Impuestos (Nombre, Porcentaje, Estado) VALUES ('QA43 IVA', 13, 1);
SET @Impuesto = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.CategoriasServicios (Nombre, Estado) VALUES ('QA43 Mecánica', 1);
SET @CatServicio = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.Servicios (CodigoInterno, Nombre, CategoriaServicioID, PrecioBase, ImpuestoID, Estado)
VALUES ('QA43-SRV-1', 'QA43 Cambio de aceite', @CatServicio, 25000, @Impuesto, 1);
SET @Servicio = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.MarcasProductos (Nombre, Estado) VALUES ('QA43 MarcaProd', 1);
SET @MarcaProd = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.CategoriasProductos (Nombre, Estado) VALUES ('QA43 Filtros', 1);
SET @CatProd = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.TiposProductos (Nombre, Estado) VALUES ('QA43 Repuesto', 1);
SET @TipoProd = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.UnidadesMedida (Nombre, Abreviatura, Estado) VALUES ('QA43 Unidad', 'u', 1);
SET @Unidad = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.Bodegas (Nombre, Ubicacion, Estado) VALUES ('QA43 Bodega', 'Central', 1);
SET @Bodega = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.Productos (CodigoInterno, Nombre, MarcaProductoID, CategoriaProductoID, TipoProductoID, UnidadMedidaID, PrecioVenta, ImpuestoID, ExistenciaMinima, BodegaID, Estado)
VALUES ('QA43-PRD-1', 'QA43 Filtro de aceite', @MarcaProd, @CatProd, @TipoProd, @Unidad, 15000, @Impuesto, 1, @Bodega, 1);
SET @Producto = CAST(SCOPE_IDENTITY() AS INT);

/* ------------------------------------------------------------
   El cliente y sus dos vehículos.
   ------------------------------------------------------------ */
DECLARE @Cliente INT, @Vehiculo1 INT, @Vehiculo2 INT;

INSERT INTO dbo.Clientes (TipoCliente, Identificacion, Nombre, Telefono, Correo, Direccion, Estado)
VALUES ('Fisico', 'QA43-001', 'QA43 Ana Ramírez', '88887777', 'qa43.ana@correo.com', 'Alajuela', 1);
SET @Cliente = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.Vehiculos (ClienteID, Placa, MarcaID, ModeloID, Anio, TipoVehiculoID, TipoCombustibleID, CategoriaVehiculoID, Estado)
VALUES (@Cliente, 'QA43-AAA', @Marca, @Modelo, 2019, @TipoVeh, @Comb, @Categoria, 1);
SET @Vehiculo1 = CAST(SCOPE_IDENTITY() AS INT);

-- El segundo sin año, para ver que la pantalla muestra un guion y no inventa nada.
INSERT INTO dbo.Vehiculos (ClienteID, Placa, MarcaID, ModeloID, Anio, TipoVehiculoID, TipoCombustibleID, CategoriaVehiculoID, Estado)
VALUES (@Cliente, 'QA43-BBB', @Marca, @Modelo, NULL, @TipoVeh, @Comb, @Categoria, 0);
SET @Vehiculo2 = CAST(SCOPE_IDENTITY() AS INT);

/* ------------------------------------------------------------
   Las órdenes. `OrdenesTrabajo.CotizacionID` es NOT NULL, así que
   hay que fabricar una cotización aunque este tiquete no la mire
   — es la misma restricción que bloquea el «Nueva orden» del #65.
   ------------------------------------------------------------ */
DECLARE @EstadoCotiz INT, @Cotizaciones INT, @Orden1 INT, @Orden2 INT, @Diagnostico INT;

INSERT INTO dbo.EstadosCotizaciones (Nombre, Estado) VALUES ('QA43 Aprobada', 1);
SET @EstadoCotiz = CAST(SCOPE_IDENTITY() AS INT);

/*
 * `Cotizaciones.DiagnosticoID` también es NOT NULL, así que la cadena
 * sigue para atrás: **cotización -> diagnóstico -> recepción**. Se
 * fabrica la mínima de cada una.
 *
 * Es la medida de cuánto arrastra este schema, y vale saberlo antes
 * del #53 (recepción), del #55 (diagnóstico) y del #60 (cotización):
 * ninguno de esos tres se puede probar sin el anterior.
 */
DECLARE @EstadoDiag INT, @Recepcion INT;
DECLARE @Empleado INT = (SELECT MIN(EmpleadoID) FROM dbo.Empleados);

/*
 * `KilometrajeActual` va poblado: el #47 **deriva de acá** la serie de kilometrajes del
 * criterio 1, porque no hay tabla de historial de kilometraje en el esquema.
 */
INSERT INTO dbo.Recepciones (CodigoRecepcion, ClienteID, VehiculoID, FechaHoraIngreso, KilometrajeActual, MotivoVisita, EmpleadoRecibeID)
VALUES ('QA43-REC-001', @Cliente, @Vehiculo1, DATEADD(DAY, -35, SYSDATETIME()), 78000, 'QA43 revisión general', @Empleado);
SET @Recepcion = CAST(SCOPE_IDENTITY() AS INT);

/*
 * Una segunda recepción, más nueva y con más kilómetros: con una sola no se puede ver que la
 * serie del #47 esté ordenada de más reciente a más antiguo. Y una **tercera sin
 * kilometraje**, que NO debe aparecer en la serie — una recepción sin el dato no es un punto
 * de la serie, es un dato que no se tomó.
 */
INSERT INTO dbo.Recepciones (CodigoRecepcion, ClienteID, VehiculoID, FechaHoraIngreso, KilometrajeActual, MotivoVisita, EmpleadoRecibeID)
VALUES ('QA43-REC-002', @Cliente, @Vehiculo1, DATEADD(DAY, -6, SYSDATETIME()), 84500, 'QA43 ruido en frenos', @Empleado),
       ('QA43-REC-003', @Cliente, @Vehiculo1, DATEADD(DAY, -3, SYSDATETIME()), NULL,  'QA43 sin kilometraje', @Empleado);

INSERT INTO dbo.EstadosDiagnosticos (Nombre, Estado) VALUES ('QA43 Aprobado', 1);
SET @EstadoDiag = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.Diagnosticos (RecepcionID, EmpleadoResponsableID, FechaHora, ProblemasEncontrados, ManoObraEstimadaHoras, CostoEstimado, EstadoDiagnosticoID)
VALUES (@Recepcion, @Empleado, DATEADD(DAY, -34, SYSDATETIME()), 'QA43 filtro saturado', 2, 100000, @EstadoDiag);
SET @Diagnostico = CAST(SCOPE_IDENTITY() AS INT);
INSERT INTO dbo.Cotizaciones (CodigoCotizacion, DiagnosticoID, ClienteID, VehiculoID, FechaEmision, Subtotal, Impuestos, Descuentos, Total, EstadoCotizacionID)
VALUES ('QA43-COT-001', @Diagnostico, @Cliente, @Vehiculo1, SYSDATETIME(), 100000, 13000, 0, 113000, @EstadoCotiz);
SET @Cotizaciones = CAST(SCOPE_IDENTITY() AS INT);

-- Orden CON detalle: el total del criterio 3 sale de sumarlo.
INSERT INTO dbo.OrdenesTrabajo (CodigoOrdenTrabajo, CotizacionID, ClienteID, VehiculoID, FechaApertura, Prioridad, EstadoOrdenTrabajoID, Observaciones)
VALUES ('QA43-OT-001', @Cotizaciones, @Cliente, @Vehiculo1, DATEADD(DAY, -30, SYSDATETIME()), 'Alta', @EstadoOrdenCerrada, 'QA43 con detalle');
SET @Orden1 = CAST(SCOPE_IDENTITY() AS INT);

-- Orden SIN detalle: su total tiene que salir NULL, no 0.
INSERT INTO dbo.OrdenesTrabajo (CodigoOrdenTrabajo, CotizacionID, ClienteID, VehiculoID, FechaApertura, Prioridad, EstadoOrdenTrabajoID, Observaciones)
VALUES ('QA43-OT-002', @Cotizaciones, @Cliente, @Vehiculo2, DATEADD(DAY, -5, SYSDATETIME()), 'Media', @EstadoOrdenAbierta, 'QA43 sin detalle');
SET @Orden2 = CAST(SCOPE_IDENTITY() AS INT);

/*
 * El detalle de la primera. Servicios y repuestos por separado a
 * propósito: el total tiene que sumar los dos lados.
 *   servicios: 2 x 25000 = 50000
 *   repuestos: 3 x 15000 = 45000
 *   total esperado          95000
 */
INSERT INTO dbo.ServiciosXOrdenesTrabajo (OrdenTrabajoID, ServicioID, Cantidad, PrecioUnitario)
VALUES (@Orden1, @Servicio, 2, 25000);

INSERT INTO dbo.RepuestosXOrdenTrabajo (OrdenTrabajoID, ProductoID, Cantidad, PrecioUnitario)
VALUES (@Orden1, @Producto, 3, 15000);

/*
 * Los cambios de estado de la primera orden: es lo que el criterio 2 del #47 muestra al abrir
 * el detalle. Dos, para poder ver que vienen de más reciente a más antiguo.
 */
INSERT INTO dbo.HistorialEstadosOrdenesTrabajo (OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID, FechaHora, Observaciones)
VALUES (@Orden1, @EstadoOrdenAbierta, (SELECT MIN(UsuarioID) FROM dbo.Usuarios), DATEADD(DAY, -30, SYSDATETIME()), 'QA43 orden abierta'),
       (@Orden1, @EstadoOrdenCerrada, (SELECT MIN(UsuarioID) FROM dbo.Usuarios), DATEADD(DAY, -27, SYSDATETIME()), 'QA43 trabajo entregado');

/* ------------------------------------------------------------
   Facturas, un pago parcial y una venta.
   Saldo esperado del cliente: 33000 + 20000 = 53000
   ------------------------------------------------------------ */
DECLARE @Emisor INT = (SELECT MIN(UsuarioID) FROM dbo.Usuarios);
DECLARE @Factura1 INT, @Factura2 INT;

-- Facturada en 113000, pagada 80000 -> saldo 33000
INSERT INTO dbo.Facturas (CodigoFactura, ClienteID, OrdenTrabajoID, FechaHora, Subtotal, Impuestos, Descuentos, Total, SaldoPendiente, EstadoFacturaID, UsuarioEmiteID)
VALUES ('QA43-FAC-001', @Cliente, @Orden1, DATEADD(DAY, -25, SYSDATETIME()), 100000, 13000, 0, 113000, 33000, @EstadoFacturaID, @Emisor);
SET @Factura1 = CAST(SCOPE_IDENTITY() AS INT);

-- Sin pagos: su saldo es el total. Sirve para ver el arreglo vacío de Pagos.
INSERT INTO dbo.Facturas (CodigoFactura, ClienteID, OrdenTrabajoID, FechaHora, Subtotal, Impuestos, Descuentos, Total, SaldoPendiente, EstadoFacturaID, UsuarioEmiteID)
VALUES ('QA43-FAC-002', @Cliente, @Orden2, DATEADD(DAY, -2, SYSDATETIME()), 17699, 2301, 0, 20000, 20000, @EstadoFacturaID, @Emisor);
SET @Factura2 = CAST(SCOPE_IDENTITY() AS INT);

-- Dos pagos sobre la primera, para ver que llegan los dos anidados.
INSERT INTO dbo.PagosFacturas (FacturaID, Monto, FormaPagoID, NumeroReferencia, FechaHora, UsuarioRecibeID)
VALUES (@Factura1, 50000, @FormaPago, 'QA43-REF-1', DATEADD(DAY, -24, SYSDATETIME()), @Emisor),
       (@Factura1, 30000, @FormaPago, 'QA43-REF-2', DATEADD(DAY, -10, SYSDATETIME()), @Emisor);

-- La pestaña «Compras» del criterio 1: en la base son Ventas.
IF @Empleado IS NOT NULL
    INSERT INTO dbo.Ventas (CodigoVenta, ClienteID, EmpleadoVendedorID, FechaHora, Subtotal, Impuestos, Descuentos, Total, FormaPagoID, EstadoVentaID)
    VALUES ('QA43-VTA-001', @Cliente, @Empleado, DATEADD(DAY, -15, SYSDATETIME()), 8850, 1150, 0, 10000, @FormaPago, @EstadoVenta);

/* ------------------------------------------------------------
   Lo que hay que saber para probar los endpoints.
   ------------------------------------------------------------ */
SELECT
    ClienteID          = @Cliente,
    VehiculoID         = @Vehiculo1,   -- el que tiene el historial del #47
    Vehiculos          = 2,
    Ordenes            = 2,
    TotalOrden1Esperado = (SELECT CASE WHEN SUM(x.T) IS NULL THEN NULL ELSE SUM(x.T) END FROM (
                            SELECT SUM(Cantidad * PrecioUnitario) AS T FROM dbo.ServiciosXOrdenesTrabajo WHERE OrdenTrabajoID = @Orden1
                            UNION ALL
                            SELECT SUM(Cantidad * PrecioUnitario) FROM dbo.RepuestosXOrdenTrabajo WHERE OrdenTrabajoID = @Orden1) x),
    AdeudadoEsperado   = (SELECT SUM(SaldoPendiente) FROM dbo.Facturas WHERE ClienteID = @Cliente),
    Ventas             = (SELECT COUNT(*) FROM dbo.Ventas WHERE ClienteID = @Cliente);
GO
