/* ============================================================
   Facturación — el escritor único de `Facturas`
   ============================================================

   **Rango de códigos: `519xx`**, el siguiente libre después de ventas
   (`518xx`). Confirmado contra `docs/GUIA-TECNICA.md` §4.3.

   ------------------------------------------------------------
   POR QUÉ ESTE ARCHIVO NACE EN EL #102 Y NO EN EL #106
   ------------------------------------------------------------

   El #106 es el dueño del módulo de facturación, pero **el #102 va
   antes en el orden de trabajo** y también necesita crear facturas
   —la conversión venta -> comprobante—.

   Los dos insertando en `Facturas` es exactamente el problema que
   costó tres tiquetes desenredar con `ExistenciasProductos`. Así que:

     - **`sp_Facturas_Insertar` es el único procedimiento que inserta
       en `Facturas`**, y vive acá, en el archivo del módulo dueño;
     - el **#102** lo invoca desde `sp_Ventas_GenerarComprobante`;
     - el **#106** lo extiende en este mismo archivo en vez de escribir
       el suyo.

   Es la decisión del #63 con `sp_OrdenesTrabajo_Insertar`: la
   conversión no escribió su propio `INSERT`, reusó el del dueño.

   ------------------------------------------------------------
   EL NOMBRE DE LA COLUMNA QUE ROMPE LOS `JOIN`
   ------------------------------------------------------------

   Medido: **`EstadosFactura(EstadoFactura, Nombre, Estado)`** — la
   llave se llama `EstadoFactura`, **sin `ID`**, mientras que
   `Facturas.EstadoFacturaID` sí lo lleva.

   Es otro de la familia de nombres desalineados de §11.7, como
   `CategoriasVehiculos.CatVehiculoID`. Un `JOIN` escrito por analogía
   —`e.EstadoFacturaID = f.EstadoFacturaID`— falla con `Msg 207`.
   **No se renombra nada**: se escribe bien y se deja anotado.
   ============================================================ */

/* ------------------------------------------------------------
   La semilla de `EstadosFactura`

   Está **vacía**. Los tres mínimos son los que usan el #102, el #107
   —que marca la factura pagada— y el #108 —que la anula—.

   `NOT EXISTS` y **estos nombres**: si el #107 siembra otros, la
   factura pagada por un tiquete no la reconoce el otro.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Facturas_SembrarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_SembrarEstados;
GO

CREATE PROCEDURE dbo.sp_Facturas_SembrarEstados
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.EstadosFactura (Nombre, Estado)
    SELECT e.Nombre, 1
    FROM (VALUES
            ('Pendiente de pago'),
            ('Pagada'),
            ('Anulada')
         ) AS e(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosFactura x WHERE LOWER(x.Nombre) = LOWER(e.Nombre));

    /* `EstadoFactura`, no `EstadoFacturaID`. Ver el encabezado. */
    SELECT EstadoFactura, Nombre, Estado FROM dbo.EstadosFactura ORDER BY EstadoFactura;
END;
GO

EXEC dbo.sp_Facturas_SembrarEstados;
GO

/* ------------------------------------------------------------
   El permiso que falta

   Medido: el módulo tiene **`facturas/consultar` y `facturas/anular`**,
   y **no tiene `facturas/registrar`**.

   Se crea **y se asigna**: una clave sin fila en `PermisosXRoles` da
   403 hasta al administrador — el defecto del #44 y el criterio T4 de
   `docs/DUDAS-66-90.md`.

   Va a quien ya puede registrar ventas, más Administrador y Cajero:
   emitir una factura es el cierre del mostrador.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Nombre, Descripcion, Modulo, Estado)
SELECT 'facturas/registrar', 'Emitir facturas y comprobantes', 'facturas', 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = 'facturas/registrar');
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'facturas/registrar') AS nuevo
WHERE (r.Nombre IN ('Administrador', 'Cajero')
       OR EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr
                  INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
                  WHERE pr.RolID = r.RolID AND p.Nombre = 'ventas/registrar'))
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Facturas_ListarEstados  (§11.5 de la guía)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Facturas_ListarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_ListarEstados;
GO

CREATE PROCEDURE dbo.sp_Facturas_ListarEstados
AS
BEGIN
    SET NOCOUNT ON;

    SELECT EstadoFacturaID = EstadoFactura, Nombre, Estado
    FROM dbo.EstadosFactura
    WHERE Estado = 1
    ORDER BY EstadoFactura;
END;
GO

/* ------------------------------------------------------------
   sp_Facturas_Listar

   `@FacturaID` opcional para que el detalle delegue. Las dos listas de
   detalle —productos y servicios— viajan como JSON: el driver entrega
   sólo el primer recordset (§5.5).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Facturas_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_Listar;
GO

CREATE PROCEDURE dbo.sp_Facturas_Listar
    @FacturaID INT = NULL,
    @VentaID   INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        f.FacturaID,
        f.CodigoFactura,
        f.ClienteID,
        Cliente = c.Nombre,
        f.OrdenTrabajoID,
        OrdenTrabajo = ot.CodigoOrdenTrabajo,
        f.VentaID,
        Venta = v.CodigoVenta,
        f.FechaHora,
        f.Subtotal,
        f.Impuestos,
        f.Descuentos,
        f.Total,
        f.SaldoPendiente,
        f.EstadoFacturaID,
        Estado = e.Nombre,
        f.UsuarioEmiteID,
        UsuarioEmite = ISNULL(em.Nombre, u.NombreUsuario),
        Productos = ISNULL((
            SELECT
                d.DetalleProductoFacturaID,
                d.ProductoID,
                Producto = p.Nombre,
                CodigoInterno = p.CodigoInterno,
                d.Cantidad,
                d.PrecioUnitario,
                Importe = d.Cantidad * d.PrecioUnitario
            FROM dbo.DetalleProductosXFacturas d
            INNER JOIN dbo.Productos p ON p.ProductoID = d.ProductoID
            WHERE d.FacturaID = f.FacturaID
            ORDER BY d.DetalleProductoFacturaID
            FOR JSON PATH
        ), '[]'),
        Servicios = ISNULL((
            SELECT
                d.DetalleServicioFacturaID,
                d.ServicioID,
                Servicio = s.Nombre,
                d.Cantidad,
                d.PrecioUnitario,
                Importe = d.Cantidad * d.PrecioUnitario
            FROM dbo.DetalleServiciosXFacturas d
            INNER JOIN dbo.Servicios s ON s.ServicioID = d.ServicioID
            WHERE d.FacturaID = f.FacturaID
            ORDER BY d.DetalleServicioFacturaID
            FOR JSON PATH
        ), '[]')
    FROM dbo.Facturas f
    INNER JOIN dbo.Clientes c ON c.ClienteID = f.ClienteID
    /* **`e.EstadoFactura`, no `e.EstadoFacturaID`.** Ver el encabezado: por analogía da `Msg 207`. */
    LEFT  JOIN dbo.EstadosFactura e ON e.EstadoFactura = f.EstadoFacturaID
    LEFT  JOIN dbo.OrdenesTrabajo ot ON ot.OrdenTrabajoID = f.OrdenTrabajoID
    LEFT  JOIN dbo.Ventas v ON v.VentaID = f.VentaID
    LEFT  JOIN dbo.Usuarios u ON u.UsuarioID = f.UsuarioEmiteID
    LEFT  JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    WHERE (@FacturaID IS NULL OR f.FacturaID = @FacturaID)
      AND (@VentaID   IS NULL OR f.VentaID   = @VentaID)
    ORDER BY f.FechaHora DESC, f.FacturaID DESC;
END;
GO

/* ------------------------------------------------------------
   sp_Facturas_Insertar  — **EL ÚNICO ESCRITOR DE `Facturas`**

   Lo llaman el #102 (`sp_Ventas_GenerarComprobante`) y el #106. Nadie
   más inserta en esta tabla.

   Los detalles llegan como JSON en un parámetro, no en N llamadas: un
   fallo en la tercera línea dejaría dos guardadas (§5.4).

   ------------------------------------------------------------
   EL CONSECUTIVO Y LA CARRERA
   ------------------------------------------------------------

   `FAC-<año>-<4 dígitos>` con `WITH (UPDLOCK, HOLDLOCK)`, igual que el
   #65, el #97 y el #101.

   Y **la carrera del criterio 3 del #102**: `Facturas.VentaID` **no
   tiene índice único** (medido), así que dos clics rápidos crearían dos
   facturas de la misma venta. La comprobación va **dentro de la
   transacción y con el mismo candado**, no antes de llamar.

   ------------------------------------------------------------
   QUÉ SALDO NACE LA FACTURA
   ------------------------------------------------------------

   `SaldoPendiente = Total` y estado `Pendiente de pago`.

   `Ventas` tiene `FormaPagoID` pero **no dice si se cobró** (§2.e del
   #102), así que dar por pagada una venta de contado sería inventar un
   cobro que nadie registró. El cobro es el #111, y ahí el saldo baja
   por el camino correcto.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Facturas_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_Insertar;
GO

CREATE PROCEDURE dbo.sp_Facturas_Insertar
    @ClienteID      INT,
    @UsuarioEmiteID INT,
    /** `[{ productoId, cantidad, precioUnitario }]` */
    @Productos      NVARCHAR(MAX) = NULL,
    /** `[{ servicioId, cantidad, precioUnitario }]` */
    @Servicios      NVARCHAR(MAX) = NULL,
    @VentaID        INT = NULL,
    @OrdenTrabajoID INT = NULL,
    @FechaHora      DATETIME2 = NULL,
    /** Montos ya calculados por quien llama; si vienen nulos se derivan del detalle. */
    @Subtotal       DECIMAL(12, 2) = NULL,
    @Impuestos      DECIMAL(12, 2) = NULL,
    @Descuentos     DECIMAL(12, 2) = NULL,
    @Total          DECIMAL(12, 2) = NULL,
    @FacturaID      INT = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Propia BIT = CASE WHEN @@TRANCOUNT = 0 THEN 1 ELSE 0 END;

    BEGIN TRY
        IF @Propia = 1
        BEGIN
            BEGIN TRANSACTION;
        END

        SET @FechaHora = ISNULL(@FechaHora, SYSUTCDATETIME());

        IF @ClienteID IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID)
        BEGIN
            THROW 51901, 'El cliente indicado no existe.', 1;
        END

        /*
         * Criterio 3 del #102 — **la comprobación va acá, dentro de la transacción y con candado.**
         * Puesta en el llamador, dos peticiones simultáneas la pasarían las dos.
         */
        IF @VentaID IS NOT NULL
        BEGIN
            DECLARE @Existente INT =
                (SELECT TOP 1 FacturaID FROM dbo.Facturas WITH (UPDLOCK, HOLDLOCK) WHERE VentaID = @VentaID);

            IF @Existente IS NOT NULL
            BEGIN
                THROW 51902, 'La venta ya tiene un comprobante generado.', 1;
            END
        END

        DECLARE @DetProductos TABLE (ProductoID INT, Cantidad DECIMAL(9, 2), PrecioUnitario DECIMAL(12, 2));
        DECLARE @DetServicios TABLE (ServicioID INT, Cantidad DECIMAL(9, 2), PrecioUnitario DECIMAL(12, 2));

        IF @Productos IS NOT NULL AND LTRIM(RTRIM(@Productos)) <> ''
        BEGIN
            INSERT INTO @DetProductos (ProductoID, Cantidad, PrecioUnitario)
            SELECT j.ProductoID, j.Cantidad, j.PrecioUnitario
            FROM OPENJSON(@Productos)
            WITH (ProductoID INT '$.productoId', Cantidad DECIMAL(9, 2) '$.cantidad', PrecioUnitario DECIMAL(12, 2) '$.precioUnitario') j;
        END

        IF @Servicios IS NOT NULL AND LTRIM(RTRIM(@Servicios)) <> ''
        BEGIN
            INSERT INTO @DetServicios (ServicioID, Cantidad, PrecioUnitario)
            SELECT j.ServicioID, j.Cantidad, j.PrecioUnitario
            FROM OPENJSON(@Servicios)
            WITH (ServicioID INT '$.servicioId', Cantidad DECIMAL(9, 2) '$.cantidad', PrecioUnitario DECIMAL(12, 2) '$.precioUnitario') j;
        END

        IF NOT EXISTS (SELECT 1 FROM @DetProductos) AND NOT EXISTS (SELECT 1 FROM @DetServicios)
        BEGIN
            THROW 51903, 'La factura debe tener al menos un producto o servicio.', 1;
        END

        /* Los totales: los que mandó quien llama, o derivados del detalle si no los mandó. */
        DECLARE @SubtotalCalculado DECIMAL(12, 2) =
            ISNULL((SELECT SUM(Cantidad * PrecioUnitario) FROM @DetProductos), 0)
          + ISNULL((SELECT SUM(Cantidad * PrecioUnitario) FROM @DetServicios), 0);

        SET @Subtotal   = ISNULL(@Subtotal, @SubtotalCalculado);
        SET @Descuentos = ISNULL(@Descuentos, 0);
        SET @Impuestos  = ISNULL(@Impuestos, 0);
        SET @Total      = ISNULL(@Total, @Subtotal - @Descuentos + @Impuestos);

        DECLARE @Pendiente INT =
            (SELECT TOP 1 EstadoFactura FROM dbo.EstadosFactura
             WHERE LOWER(Nombre) = N'pendiente de pago' AND Estado = 1 ORDER BY EstadoFactura);

        IF @Pendiente IS NULL
        BEGIN
            THROW 51904, 'Falta el estado ''Pendiente de pago'' en el catálogo. Aplique sql/procedimientos/facturacion.sql.', 1;
        END

        DECLARE @Anio CHAR(4) = CAST(YEAR(@FechaHora) AS CHAR(4));
        DECLARE @Prefijo VARCHAR(12) = CONCAT('FAC-', @Anio, '-');

        DECLARE @Siguiente INT =
            ISNULL((SELECT MAX(CAST(RIGHT(x.CodigoFactura, 4) AS INT))
                    FROM dbo.Facturas x WITH (UPDLOCK, HOLDLOCK)
                    WHERE x.CodigoFactura LIKE @Prefijo + '[0-9][0-9][0-9][0-9]'), 0) + 1;

        DECLARE @Codigo VARCHAR(20) = CONCAT(@Prefijo, RIGHT('0000' + CAST(@Siguiente AS VARCHAR(10)), 4));

        INSERT INTO dbo.Facturas
            (CodigoFactura, ClienteID, OrdenTrabajoID, VentaID, FechaHora, Subtotal, Impuestos, Descuentos, Total, SaldoPendiente, EstadoFacturaID, UsuarioEmiteID)
        VALUES
            (@Codigo, @ClienteID, @OrdenTrabajoID, @VentaID, @FechaHora, @Subtotal, @Impuestos, @Descuentos, @Total, @Total, @Pendiente, @UsuarioEmiteID);

        SET @FacturaID = SCOPE_IDENTITY();

        /* **Los precios se copian**, no se referencian: la factura es un documento congelado. */
        INSERT INTO dbo.DetalleProductosXFacturas (FacturaID, ProductoID, Cantidad, PrecioUnitario)
        SELECT @FacturaID, ProductoID, Cantidad, PrecioUnitario FROM @DetProductos;

        INSERT INTO dbo.DetalleServiciosXFacturas (FacturaID, ServicioID, Cantidad, PrecioUnitario)
        SELECT @FacturaID, ServicioID, Cantidad, PrecioUnitario FROM @DetServicios;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END
    END TRY
    BEGIN CATCH
        IF @Propia = 1 AND XACT_STATE() <> 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        /* El `;` de arriba no es decorativo: `THROW` sin argumentos exige la sentencia anterior terminada. */
        THROW;
    END CATCH
END;
GO
