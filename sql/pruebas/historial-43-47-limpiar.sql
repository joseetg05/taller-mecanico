/* ============================================================
   Borra el fixture de los historiales (`sql/pruebas/historial-43-47.sql`).

   Todo lo que ese script inserta lleva el prefijo `QA43` en su
   nombre o su código, y esto es exactamente el mismo bloque de
   limpieza que él corre al empezar — por eso el fixture es
   idempotente: correrlo dos veces no duplica nada.

   El orden es el inverso de las llaves foráneas.

   NO borra tablas: `sys.tables` sigue en 76.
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


PRINT 'Fixture de los historiales borrado.';
GO
