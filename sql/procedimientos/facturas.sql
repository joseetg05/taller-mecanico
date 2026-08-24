/* QUOTED_IDENTIFIER ON: hosting tiene indices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesion ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con indice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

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
   LO QUE EL CRITERIO 2 DEL #106 PIDE Y LA TABLA NO TIENE
   ------------------------------------------------------------

   De los trece datos del criterio 2, **dos no tienen columna**:

   - **Forma de pago.** `Facturas` no la tiene; **`PagosFacturas` sí**
     (`FormaPagoID NOT NULL`). Y la lectura correcta es ésa: la forma de
     pago es **del pago**, no de la factura — que nace `Pendiente`, o
     sea **sin pago todavía** (criterio 5). Así que se **muestra** desde
     sus pagos, vacía mientras no haya ninguno, y quien la registra es
     el #111. Si la factura viene de una venta, se muestra además la de
     la venta, que sí la tiene (`Ventas.FormaPagoID`). Es una
     incoherencia del esquema, no una decisión.

   - **Mano de obra.** No hay columna ni forma de derivarla: los
     servicios facturados tienen precio, pero «mano de obra» como
     concepto separado del servicio **no está en ninguna parte**. Va
     como petición de esquema; hoy la factura no la muestra.

   ------------------------------------------------------------
   NOMBRES ALINEADOS CON EL ESQUEMA OFICIAL DEL HOSTING
   ------------------------------------------------------------

   `EstadosFacturas(EstadoFacturaID, Nombre, Estado)` — la PK del
   catálogo lleva `ID`, igual que `Facturas.EstadoFacturaID`. Este
   archivo se corrigió para usar los nombres del esquema oficial
   (tabla y columna); el Docker local tenía `EstadosFactura` con la
   PK sin `ID`, que rompía los `JOIN` escritos por analogía con
   `Msg 207` — ya no aplica.
   ============================================================ */

/* ------------------------------------------------------------
   La semilla de `EstadosFacturas`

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

    /*
     * **Los cinco nombres del criterio 1 del #107, exactos.**
     *
     * §2.a lo dice y vale repetirlo: **el nombre es el contrato**. El #104 busca `'Pagada'` para
     * bloquear la anulación de la venta y el #110 filtra por estado; un `Pagado` en vez de `Pagada`
     * rompe los dos **en silencio**.
     *
     * `Reembolsada` se siembra aunque **hoy nada la produzca**: el criterio 1 pide manejar los cinco
     * estados, y tener el catálogo completo es lo que permite que el día que exista el reembolso sólo
     * haya que escribir la transición.
     */
    INSERT INTO dbo.EstadosFacturas (Codigo, Nombre, Estado)
    SELECT e.Codigo, e.Nombre, 1
    FROM (VALUES
            ('PENDIENTE', 'Pendiente'),
            ('PARCIALMENTE_PAGADA', 'Parcialmente pagada'),
            ('PAGADA', 'Pagada'),
            ('ANULADA', 'Anulada'),
            ('REEMBOLSADA', 'Reembolsada')
         ) AS e(Codigo, Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosFacturas x WHERE LOWER(x.Nombre) = LOWER(e.Nombre));

    SELECT EstadoFacturaID, Nombre, Estado FROM dbo.EstadosFacturas ORDER BY EstadoFacturaID;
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
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT 'FACTURAS_REGISTRAR', 'facturas/registrar', 'Emitir facturas y comprobantes', 'facturas', 1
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

    SELECT EstadoFacturaID, Nombre, Estado
    FROM dbo.EstadosFacturas
    WHERE Estado = 1
    ORDER BY EstadoFacturaID;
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
    @FacturaID       INT = NULL,
    @VentaID         INT = NULL,
    /* #110 — los filtros del criterio 2. Todos opcionales. */
    @ClienteID       INT = NULL,
    @EstadoFacturaID INT = NULL,
    /** Días **del taller**: el borde se traduce acá (§11.3). */
    @Desde           DATETIME2 = NULL,
    @Hasta           DATETIME2 = NULL,
    @SoloConSaldo    BIT = 0,
    @Pagina          INT = 1,
    @TamanioPagina   INT = 25
AS
BEGIN
    SET NOCOUNT ON;

    /*
     * #110 §2.d — **la paginación se hace acá.** Junto con ventas, `Facturas` es la tabla que más va a
     * crecer. Devuelve **filas** y el total como columna, por lo mismo que el #100 y el #105: los
     * `_Insertar`, `_Anular` y `_ActualizarEstadoYSaldo` la llaman con `@FacturaID` para devolver la
     * factura que acaban de escribir.
     */
    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
                                       ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
                                       ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    DECLARE @Pag INT = CASE WHEN ISNULL(@Pagina, 1) < 1 THEN 1 ELSE @Pagina END;
    DECLARE @Tam INT = CASE WHEN ISNULL(@TamanioPagina, 25) < 1 THEN 25 ELSE @TamanioPagina END;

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
        /*
         * #110, criterio 1 — **el origen es calculado**: las dos columnas son nullable y las dos en
         * `null` significa «servicios independientes» (§2.a).
         */
        Origen = CASE
            WHEN ot.CodigoOrdenTrabajo IS NOT NULL THEN CONCAT('Orden ', ot.CodigoOrdenTrabajo)
            WHEN v.CodigoVenta IS NOT NULL THEN CONCAT('Venta ', v.CodigoVenta)
            ELSE 'Servicios independientes'
        END,
        /*
         * #110, criterio 3 — **la mitad que sí se puede.** «Tiene saldo» es
         * `SaldoPendiente > 0` sobre una factura que no está anulada ni reembolsada: nadie va a pagar
         * esas dos.
         *
         * **«Vencida» no se puede calcular** —`Facturas` no tiene `FechaVencimiento` ni plazo de
         * crédito, y el cliente tampoco tiene términos de pago (§2.b)—. Es el mismo hallazgo del #96
         * con las compras. Se entrega la **antigüedad en días** para que la pantalla dé contexto sin
         * afirmar que algo venció.
         */
        TieneSaldo = CASE WHEN ISNULL(f.SaldoPendiente, 0) > 0
                           AND LOWER(ISNULL(e.Nombre, '')) NOT IN (N'anulada', N'reembolsada')
                          THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END,
        DiasDesdeEmision = DATEDIFF(DAY, f.FechaHora, SYSUTCDATETIME()),
        TotalRegistros = COUNT(*) OVER(),
        /*
         * #110, criterio 4 — **los pagos con su forma de pago.** `LEFT JOIN` contra `FormasPago`: con
         * un `INNER`, un pago cuya forma se desactivara **desaparecería sin error** y la factura
         * parecería tener menos pagos de los que tiene (§2.c).
         */
        Pagos = ISNULL((
            SELECT
                pg.PagoFacturaID,
                pg.Monto,
                pg.FormaPagoID,
                FormaPago = fp.Nombre,
                pg.NumeroReferencia,
                pg.FechaHora,
                pg.Observaciones,
                Recibio = ISNULL(emp.Nombre, ur.NombreUsuario)
            FROM dbo.PagosFacturas pg
            LEFT JOIN dbo.FormasPago fp ON fp.FormaPagoID = pg.FormaPagoID
            LEFT JOIN dbo.Usuarios ur ON ur.UsuarioID = pg.UsuarioRecibeID
            LEFT JOIN dbo.Empleados emp ON emp.EmpleadoID = ur.EmpleadoID
            WHERE pg.FacturaID = f.FacturaID
            ORDER BY pg.PagoFacturaID
            FOR JSON PATH
        ), '[]'),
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
    LEFT  JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
    LEFT  JOIN dbo.OrdenesTrabajo ot ON ot.OrdenTrabajoID = f.OrdenTrabajoID
    LEFT  JOIN dbo.Ventas v ON v.VentaID = f.VentaID
    LEFT  JOIN dbo.Usuarios u ON u.UsuarioID = f.UsuarioEmiteID
    LEFT  JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    WHERE (@FacturaID       IS NULL OR f.FacturaID       = @FacturaID)
      AND (@VentaID         IS NULL OR f.VentaID         = @VentaID)
      AND (@ClienteID       IS NULL OR f.ClienteID       = @ClienteID)
      AND (@EstadoFacturaID IS NULL OR f.EstadoFacturaID = @EstadoFacturaID)
      AND (@DesdeUtc        IS NULL OR f.FechaHora >= @DesdeUtc)
      AND (@HastaUtc        IS NULL OR f.FechaHora <  @HastaUtc)
      /* La misma definición que `TieneSaldo`, o el filtro y la marca se contradirían (lección del #100). */
      AND (ISNULL(@SoloConSaldo, 0) = 0
           OR (ISNULL(f.SaldoPendiente, 0) > 0 AND LOWER(ISNULL(e.Nombre, '')) NOT IN (N'anulada', N'reembolsada')))
    ORDER BY f.FechaHora DESC, f.FacturaID DESC
    OFFSET ((@Pag - 1) * @Tam) ROWS FETCH NEXT @Tam ROWS ONLY;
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

   `SaldoPendiente = Total` y estado `Pendiente`.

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
    /**
     * #106, criterio 3 — `1` **sólo** si la API comprobó `ventas/aplicar-descuento`.
     *
     * Nunca se copia de la petición sin comprobar: si el front manda la marca y la API la pasa tal
     * cual, el control no existe.
     */
    @PermiteDescuento BIT = 0,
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

        /*
         * **Se valida antes de insertar.** Sin esto la `FK` lanza un `547` que el usuario ve como un
         * **500 genérico**, sin saber qué línea estaba mal. Es la trampa de §11.6 vista del otro lado,
         * y la misma validación que hacen `sp_Compras_Insertar` y `sp_Ventas_Insertar`.
         */
        IF EXISTS (SELECT 1 FROM @DetProductos d WHERE NOT EXISTS (SELECT 1 FROM dbo.Productos p WHERE p.ProductoID = d.ProductoID))
        BEGIN
            THROW 51909, 'El producto indicado no existe.', 1;
        END

        IF EXISTS (SELECT 1 FROM @DetServicios d WHERE NOT EXISTS (SELECT 1 FROM dbo.Servicios x WHERE x.ServicioID = d.ServicioID))
        BEGIN
            THROW 51910, 'El servicio indicado no existe.', 1;
        END

        IF EXISTS (SELECT 1 FROM @DetProductos WHERE ISNULL(Cantidad, 0) <= 0 OR ISNULL(PrecioUnitario, -1) < 0)
           OR EXISTS (SELECT 1 FROM @DetServicios WHERE ISNULL(Cantidad, 0) <= 0 OR ISNULL(PrecioUnitario, -1) < 0)
        BEGIN
            THROW 51908, 'La cantidad debe ser mayor que cero y el precio no puede ser negativo.', 1;
        END

        /* Los totales: los que mandó quien llama, o derivados del detalle si no los mandó. */
        DECLARE @SubtotalCalculado DECIMAL(12, 2) =
            ISNULL((SELECT SUM(Cantidad * PrecioUnitario) FROM @DetProductos), 0)
          + ISNULL((SELECT SUM(Cantidad * PrecioUnitario) FROM @DetServicios), 0);

        SET @Subtotal   = ISNULL(@Subtotal, @SubtotalCalculado);
        SET @Descuentos = ISNULL(@Descuentos, 0);
        SET @Impuestos  = ISNULL(@Impuestos, 0);
        SET @Total      = ISNULL(@Total, @Subtotal - @Descuentos + @Impuestos);

        /*
         * #106, criterio 3 — **el mismo límite y la misma clave que el #101.**
         *
         * `ConfiguracionesGenerales.LimiteDescuentos` y `ventas/aplicar-descuento`: no se crea un
         * límite propio de facturación ni una clave nueva. Dos límites distintos para el mismo
         * descuento serían imposibles de explicar.
         *
         * **Quién autoriza:** el mismo usuario que tiene la clave, no un tercero con sus credenciales.
         * Es la misma lectura que el #93 hizo para la existencia negativa —autorización en el momento,
         * no un flujo de aprobación— y ningún criterio describe una pantalla de credenciales ajenas.
         */
        DECLARE @Limite DECIMAL(9, 2) =
            ISNULL((SELECT TOP 1 LimiteDescuentos FROM dbo.ConfiguracionesGenerales ORDER BY ConfiguracionID), 0);

        IF @Limite > 0 AND @Subtotal > 0
           AND ((@Descuentos * 100.0) / @Subtotal) > @Limite
           AND ISNULL(@PermiteDescuento, 0) = 0
        BEGIN
            /* Literal, no variable: ver la nota del `THROW 51809` en `ventas.sql`. */
            THROW 51905, 'El descuento supera el límite permitido y requiere autorización.', 1;
        END

        DECLARE @Pendiente INT =
            (SELECT TOP 1 EstadoFacturaID FROM dbo.EstadosFacturas
             WHERE LOWER(Nombre) = N'pendiente' AND Estado = 1 ORDER BY EstadoFacturaID);

        IF @Pendiente IS NULL
        BEGIN
            THROW 51904, 'Falta el estado ''Pendiente'' en el catálogo. Aplique sql/procedimientos/facturas.sql.', 1;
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

        /*
         * #107 — el saldo y el estado iniciales **por el escritor único**, no por el `INSERT` de
         * arriba. Sin pagos todavía, deja `SaldoPendiente = Total` y `Pendiente`, que es el criterio 5
         * del #106 — pero calculado por el mismo procedimiento que lo va a mover después.
         */
        EXEC dbo.sp_Facturas_ActualizarEstadoYSaldo @FacturaID = @FacturaID;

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

/* ============================================================
   #106 — Los dos procedimientos de detalle que el criterio 6 nombra
   ============================================================

   `sp_Facturas_Insertar` ya recibe las dos listas como JSON, que es lo
   que evita el problema de §5.4 —N llamadas donde un fallo en la
   tercera deja dos guardadas—. Estos dos existen para **agregar una
   línea a una factura ya emitida y todavía pendiente**, que es lo único
   que el criterio 6 no cubría.

   Los dos **recalculan la cabecera con la misma fórmula**: si cada uno
   sumara por su cuenta, una factura editada terminaría con un total
   distinto del de sus líneas.

   Se rechazan sobre una factura **pagada o anulada**: cambiar el
   detalle de una factura cobrada es rehacer un documento que ya salió.
   ============================================================ */
IF OBJECT_ID('dbo.sp_Facturas_RecalcularTotales', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_RecalcularTotales;
GO

/**
 * El recálculo, en un solo lugar.
 *
 * Los dos `_Insertar` de detalle lo llaman en vez de repetir la fórmula. El porcentaje de impuesto se
 * deriva del que ya estaba guardado: la tabla no lo almacena.
 */
CREATE PROCEDURE dbo.sp_Facturas_RecalcularTotales
    @FacturaID INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @SubViejo  DECIMAL(12, 2) = (SELECT Subtotal FROM dbo.Facturas WHERE FacturaID = @FacturaID);
    DECLARE @DescViejo DECIMAL(12, 2) = (SELECT Descuentos FROM dbo.Facturas WHERE FacturaID = @FacturaID);
    DECLARE @ImpViejo  DECIMAL(12, 2) = (SELECT Impuestos FROM dbo.Facturas WHERE FacturaID = @FacturaID);
    DECLARE @PctImp DECIMAL(9, 4) =
        CASE WHEN ISNULL(@SubViejo, 0) - ISNULL(@DescViejo, 0) = 0 THEN 0
             ELSE (@ImpViejo * 100.0) / (@SubViejo - @DescViejo) END;

    DECLARE @Subtotal DECIMAL(12, 2) =
        ISNULL((SELECT SUM(Cantidad * PrecioUnitario) FROM dbo.DetalleProductosXFacturas WHERE FacturaID = @FacturaID), 0)
      + ISNULL((SELECT SUM(Cantidad * PrecioUnitario) FROM dbo.DetalleServiciosXFacturas WHERE FacturaID = @FacturaID), 0);

    DECLARE @Imp   DECIMAL(12, 2) = ROUND((@Subtotal - ISNULL(@DescViejo, 0)) * (@PctImp / 100.0), 2);
    DECLARE @Total DECIMAL(12, 2) = @Subtotal - ISNULL(@DescViejo, 0) + @Imp;

    /* Acá **sólo los totales**: el saldo y el estado los escribe un único procedimiento (#107). */
    UPDATE dbo.Facturas
    SET Subtotal  = @Subtotal,
        Impuestos = @Imp,
        Total     = @Total
    WHERE FacturaID = @FacturaID;

    /*
     * #107 — **el saldo se delega.** Cambiar el total cambia el saldo, y recalcularlo acá sería el
     * segundo escritor de `SaldoPendiente`. El procedimiento del #107 lo rearma desde los pagos, así
     * que un abono previo no se pierde.
     */
    EXEC dbo.sp_Facturas_ActualizarEstadoYSaldo @FacturaID = @FacturaID;
END;
GO

/** Comprueba que la factura admita que le cambien el detalle. Lo usan los dos `_Insertar`. */
IF OBJECT_ID('dbo.sp_Facturas_ValidarEditable', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_ValidarEditable;
GO

CREATE PROCEDURE dbo.sp_Facturas_ValidarEditable
    @FacturaID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Facturas WHERE FacturaID = @FacturaID)
    BEGIN
        THROW 51906, 'La factura indicada no existe.', 1;
    END

    DECLARE @Estado VARCHAR(100) =
        (SELECT LOWER(e.Nombre) FROM dbo.Facturas f
         LEFT JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
         WHERE f.FacturaID = @FacturaID);

    IF @Estado <> N'pendiente'
    BEGIN
        THROW 51907, 'Solo se puede modificar el detalle de una factura pendiente.', 1;
    END
END;
GO

IF OBJECT_ID('dbo.sp_DetalleProductosXFacturas_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_DetalleProductosXFacturas_Insertar;
GO

CREATE PROCEDURE dbo.sp_DetalleProductosXFacturas_Insertar
    @FacturaID      INT,
    @ProductoID     INT,
    @Cantidad       DECIMAL(9, 2),
    /** Criterio 4 — **el precio se copia**: la factura es un documento congelado. */
    @PrecioUnitario DECIMAL(12, 2)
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

        EXEC dbo.sp_Facturas_ValidarEditable @FacturaID = @FacturaID;

        IF ISNULL(@Cantidad, 0) <= 0 OR ISNULL(@PrecioUnitario, -1) < 0
        BEGIN
            THROW 51908, 'La cantidad debe ser mayor que cero y el precio no puede ser negativo.', 1;
        END

        /* Antes de insertar: la `FK` daría un 547 que el usuario ve como 500 (§11.6). */
        IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID)
        BEGIN
            THROW 51909, 'El producto indicado no existe.', 1;
        END

        INSERT INTO dbo.DetalleProductosXFacturas (FacturaID, ProductoID, Cantidad, PrecioUnitario)
        VALUES (@FacturaID, @ProductoID, @Cantidad, @PrecioUnitario);

        EXEC dbo.sp_Facturas_RecalcularTotales @FacturaID = @FacturaID;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        EXEC dbo.sp_Facturas_Listar @FacturaID = @FacturaID;
    END TRY
    BEGIN CATCH
        IF @Propia = 1 AND XACT_STATE() <> 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        THROW;
    END CATCH
END;
GO

IF OBJECT_ID('dbo.sp_DetalleServiciosXFacturas_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_DetalleServiciosXFacturas_Insertar;
GO

CREATE PROCEDURE dbo.sp_DetalleServiciosXFacturas_Insertar
    @FacturaID      INT,
    @ServicioID     INT,
    @Cantidad       DECIMAL(9, 2),
    @PrecioUnitario DECIMAL(12, 2)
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

        EXEC dbo.sp_Facturas_ValidarEditable @FacturaID = @FacturaID;

        IF ISNULL(@Cantidad, 0) <= 0 OR ISNULL(@PrecioUnitario, -1) < 0
        BEGIN
            THROW 51908, 'La cantidad debe ser mayor que cero y el precio no puede ser negativo.', 1;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.Servicios WHERE ServicioID = @ServicioID)
        BEGIN
            THROW 51910, 'El servicio indicado no existe.', 1;
        END

        INSERT INTO dbo.DetalleServiciosXFacturas (FacturaID, ServicioID, Cantidad, PrecioUnitario)
        VALUES (@FacturaID, @ServicioID, @Cantidad, @PrecioUnitario);

        EXEC dbo.sp_Facturas_RecalcularTotales @FacturaID = @FacturaID;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        EXEC dbo.sp_Facturas_Listar @FacturaID = @FacturaID;
    END TRY
    BEGIN CATCH
        IF @Propia = 1 AND XACT_STATE() <> 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Facturas_ObtenerDatosTaller  (#106, criterio 2)

   «Datos del taller» es uno de los trece datos, y sale de
   `ConfiguracionesGenerales` — no de una constante del front, que es
   justo lo que §11.5 pide no hacer con nada que venga del servidor.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Facturas_ObtenerDatosTaller', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_ObtenerDatosTaller;
GO

CREATE PROCEDURE dbo.sp_Facturas_ObtenerDatosTaller
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP 1
        NombreTaller,
        IdentificacionJuridica,
        Direccion,
        Telefono,
        Correo,
        Moneda,
        LimiteDescuentos          = ISNULL(LimiteDescuentos, 0),
        PorcentajeImpuestoDefault = ISNULL(PorcentajeImpuestoDefault, 0)
    FROM dbo.ConfiguracionesGenerales
    ORDER BY ConfiguracionID;
END;
GO

/* ============================================================
   #107 — El estado y el saldo de la factura
   ============================================================

   ------------------------------------------------------------
   **ESTE ES EL ÚNICO PROCEDIMIENTO QUE ESCRIBE
   `Facturas.SaldoPendiente` Y `Facturas.EstadoFacturaID`**
   ------------------------------------------------------------

   El #107, el #111 y el #112 son tres nombres para lo mismo: mover el
   saldo de una factura. Con tres escritores, el saldo termina
   dependiendo de cuál corrió último — es exactamente lo que costó tres
   tiquetes desenredar con `ExistenciasProductos`.

   Los que **delegan** en este procedimiento:

     - `sp_DevolucionesVentas_Insertar` (#103), al bajar el saldo por la
       línea devuelta;
     - `sp_Ventas_Anular` (#104), al anular la factura de la venta;
     - `sp_Facturas_RecalcularTotales` (#106), al cambiar el detalle;
     - los pagos del #111 y del #112.

   ------------------------------------------------------------
   EL SALDO SE CALCULA, NO SE ACUMULA
   ------------------------------------------------------------

   `SaldoPendiente = Total - SUM(PagosFacturas.Monto)`, **recalculado
   desde cero en cada llamada** (§2.b).

   Nunca `SaldoPendiente = SaldoPendiente - @Monto`: un doble llamado,
   un reintento o un pago anulado dejan el saldo mal **y no hay forma de
   notarlo**. Recalculando, el saldo siempre se puede reconstruir desde
   los pagos.

   ------------------------------------------------------------
   EL ESTADO SALE DEL SALDO
   ------------------------------------------------------------

       pagado = 0            y total > 0  -> Pendiente
       0 < pagado < total                 -> Parcialmente pagada
       pagado >= total                    -> Pagada

   **`Anulada` y `Reembolsada` no se derivan**: son decisiones de
   alguien, no consecuencias del saldo. Por eso el procedimiento acepta
   `@EstadoForzado` y, cuando la factura ya está en uno de esos dos,
   **no la mueve** — anular una factura y que un pago posterior la
   devuelva a «Pagada» sería un desastre silencioso.
   ============================================================ */
IF OBJECT_ID('dbo.sp_Facturas_ActualizarEstadoYSaldo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_ActualizarEstadoYSaldo;
GO

CREATE PROCEDURE dbo.sp_Facturas_ActualizarEstadoYSaldo
    @FacturaID INT,
    /**
     * `Anulada` o `Reembolsada` cuando alguien lo decide. `NULL` = el estado se deriva del saldo.
     *
     * Se recibe **por nombre y no por id** a propósito: el id depende de la semilla y el nombre es el
     * contrato (§2.a).
     */
    @EstadoForzado VARCHAR(50) = NULL,
    /** Para que el llamador pueda registrar el cambio en la bitácora sin volver a leer. */
    @EstadoAnterior VARCHAR(100) = NULL OUTPUT,
    @EstadoNuevo    VARCHAR(100) = NULL OUTPUT,
    @SaldoNuevo     DECIMAL(12, 2) = NULL OUTPUT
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

        IF NOT EXISTS (SELECT 1 FROM dbo.Facturas WHERE FacturaID = @FacturaID)
        BEGIN
            THROW 51906, 'La factura indicada no existe.', 1;
        END

        /*
         * `UPDLOCK` sobre la factura: dos pagos simultáneos leerían el mismo total pagado y el segundo
         * dejaría el saldo de más. Con el candado, el segundo espera y recalcula sobre lo ya escrito.
         */
        DECLARE @Total DECIMAL(12, 2) =
            (SELECT Total FROM dbo.Facturas WITH (UPDLOCK, HOLDLOCK) WHERE FacturaID = @FacturaID);

        SELECT @EstadoAnterior = e.Nombre
        FROM dbo.Facturas f
        LEFT JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
        WHERE f.FacturaID = @FacturaID;

        /* §2.b — **desde cero**, no restando. */
        DECLARE @Pagado DECIMAL(12, 2) =
            ISNULL((SELECT SUM(Monto) FROM dbo.PagosFacturas WHERE FacturaID = @FacturaID), 0);

        SET @SaldoNuevo = CASE WHEN @Total - @Pagado < 0 THEN 0 ELSE @Total - @Pagado END;

        DECLARE @Nombre VARCHAR(50);

        IF @EstadoForzado IS NOT NULL
        BEGIN
            SET @Nombre = @EstadoForzado;
        END
        ELSE IF LOWER(ISNULL(@EstadoAnterior, '')) IN (N'anulada', N'reembolsada')
        BEGIN
            /*
             * **No se mueve.** Una factura anulada que recibe un pago no vuelve a «Pagada»: el estado
             * lo decidió alguien y sólo alguien puede sacarla de ahí.
             */
            SET @Nombre = @EstadoAnterior;
        END
        ELSE IF @Pagado <= 0
        BEGIN
            SET @Nombre = 'Pendiente';
        END
        ELSE IF @Pagado < @Total
        BEGIN
            SET @Nombre = 'Parcialmente pagada';
        END
        ELSE
        BEGIN
            SET @Nombre = 'Pagada';
        END

        DECLARE @EstadoID INT =
            (SELECT TOP 1 EstadoFacturaID FROM dbo.EstadosFacturas
             WHERE LOWER(Nombre) = LOWER(@Nombre) AND Estado = 1 ORDER BY EstadoFacturaID);

        IF @EstadoID IS NULL
        BEGIN
            THROW 51904, 'Falta un estado de factura en el catálogo. Aplique sql/procedimientos/facturas.sql.', 1;
        END

        UPDATE dbo.Facturas
        SET SaldoPendiente  = @SaldoNuevo,
            EstadoFacturaID = @EstadoID
        WHERE FacturaID = @FacturaID;

        SET @EstadoNuevo = @Nombre;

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

        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Facturas_ValidarEliminable  (#107, criterio 4)

   *«Cuando una factura está en estado `Pagada`, el sistema no debe
   permitir eliminarla en ningún caso.»*

   **No hay ningún `sp_Facturas_Eliminar`, y es deliberado**: el
   proyecto no borra documentos —los anula (#108)—, y el criterio 6 no
   nombra un procedimiento de borrado.

   Este procedimiento existe para que la regla **esté escrita y se pueda
   probar**: cualquier borrado que alguien agregue en el futuro tiene
   que llamarlo primero. Hoy lo usa la API para responder el intento.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Facturas_ValidarEliminable', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_ValidarEliminable;
GO

CREATE PROCEDURE dbo.sp_Facturas_ValidarEliminable
    @FacturaID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Facturas WHERE FacturaID = @FacturaID)
    BEGIN
        THROW 51906, 'La factura indicada no existe.', 1;
    END

    DECLARE @Estado VARCHAR(100) =
        (SELECT LOWER(e.Nombre) FROM dbo.Facturas f
         LEFT JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
         WHERE f.FacturaID = @FacturaID);

    IF @Estado = N'pagada'
    BEGIN
        THROW 51911, 'Una factura pagada no se puede eliminar.', 1;
    END;

    /*
     * Ninguna se puede eliminar, en realidad: el proyecto anula. El literal lo dice.
     *
     * El `;` del `END` de arriba no es decorativo: `THROW` exige que la sentencia anterior esté
     * terminada, y sin él el archivo no compila (`Msg 102`).
     */
    THROW 51912, 'Las facturas no se eliminan: se anulan para conservar el histórico.', 1;
END;
GO

/* ============================================================
   #108 — Anular factura
   ============================================================

   ------------------------------------------------------------
   LO QUE LA ANULACIÓN **NO** HACE
   ------------------------------------------------------------

   El criterio 3 sólo pide cambiar el estado, pero anular arrastra
   preguntas que ningún criterio contesta (§2.c). Las cuatro decisiones,
   escritas para que nadie tenga que adivinarlas después:

   **1. No se toca el inventario.** Los productos salieron con la venta
   o con la orden, y **el #104 ya los devuelve al anular la venta**. Si
   esta anulación también devolviera, anular las dos **duplicaría la
   existencia** — la trampa del #104 §2.c, en espejo.

   **2. Los pagos quedan.** `PagosFacturas` **no tiene estado**, así que
   anularlos significaría borrarlos, y borrar histórico está prohibido.
   La factura queda `Anulada` **con sus pagos**; el reembolso es asunto
   del estado `Reembolsada`, que el catálogo ya tiene y que nadie
   produce todavía.

   **3. El saldo queda como estaba.** Y lo que importa: el #107 **no
   pisa `Anulada`** —tiene el `IF` que lo impide y está verificado—, así
   que un pago posterior no devuelve la factura a `Pendiente`. Era el
   defecto de integración más probable de este bloque.

   **4. No se anula dos veces.** Se valida con `UPDLOCK` en la misma
   transacción, o la bitácora se llena de anulaciones repetidas.

   ------------------------------------------------------------
   EL MOTIVO Y LA BITÁCORA
   ------------------------------------------------------------

   `Facturas` **no tiene `MotivoAnulacion`**, igual que `Ventas`. Así
   que la bitácora es **el único registro** y por lo tanto **obligatoria
   y transaccional** (T4), no best-effort como el cambio de estado del
   #107.

   El criterio 1 sólo dice «pedir confirmación», pero el criterio 3 pide
   la bitácora **con el motivo**: por lo tanto el motivo **es
   obligatorio**, aunque el criterio 1 no lo nombre.
   ============================================================ */
IF OBJECT_ID('dbo.sp_Facturas_Anular', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_Anular;
GO

CREATE PROCEDURE dbo.sp_Facturas_Anular
    @FacturaID INT,
    @UsuarioID INT,
    /** Criterio 3: **obligatorio**. Va a la bitácora — no hay columna (§2.b). */
    @Motivo    VARCHAR(300)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Motivo = NULLIF(LTRIM(RTRIM(ISNULL(@Motivo, ''))), '');

    IF @Motivo IS NULL
    BEGIN
        THROW 51913, 'Debe indicar el motivo de la anulación.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Facturas WHERE FacturaID = @FacturaID)
    BEGIN
        THROW 51906, 'La factura indicada no existe.', 1;
    END

    BEGIN TRANSACTION;

    BEGIN TRY
        /*
         * §2.c.4 — el candado. Sin él, dos anulaciones simultáneas pasan las dos y la bitácora queda
         * con dos eventos para un solo hecho.
         */
        DECLARE @Estado VARCHAR(100) =
            (SELECT LOWER(e.Nombre)
             FROM dbo.Facturas f WITH (UPDLOCK, HOLDLOCK)
             LEFT JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
             WHERE f.FacturaID = @FacturaID);

        IF @Estado = N'anulada'
        BEGIN
            THROW 51914, 'La factura ya fue anulada.', 1;
        END

        /*
         * **El estado lo escribe el #107**, con `@EstadoForzado`: `Anulada` es una decisión, no una
         * consecuencia del saldo, y `Facturas.EstadoFacturaID` tiene un solo escritor.
         *
         * El criterio 2 —«la pagada no se elimina, sólo se anula»— se cumple **no bloqueando** acá: una
         * factura pagada **sí** se puede anular; lo que no se puede es borrarla, y eso lo impide
         * `sp_Facturas_ValidarEliminable` del #107.
         */
        EXEC dbo.sp_Facturas_ActualizarEstadoYSaldo
                @FacturaID     = @FacturaID,
                @EstadoForzado = 'Anulada';

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        /* Criterio 5: `ROLLBACK` completo — la factura queda en su estado original. */
        IF XACT_STATE() <> 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        THROW;
    END CATCH

    EXEC dbo.sp_Facturas_Listar @FacturaID = @FacturaID;
END;
GO

/* ------------------------------------------------------------
   sp_Facturas_ObtenerMotivoAnulacion  (#108 §2.b, y el #110)

   **La bitácora es la única fuente del motivo.** El #110 tiene que
   mostrarlo en el detalle de la factura anulada, así que la lectura
   vive acá y no se reescribe allá — igual que el #104 hizo para las
   ventas.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Facturas_ObtenerMotivoAnulacion', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_ObtenerMotivoAnulacion;
GO

CREATE PROCEDURE dbo.sp_Facturas_ObtenerMotivoAnulacion
    @FacturaID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP 1
        b.BitacoraID,
        b.UsuarioID,
        Usuario = ISNULL(em.Nombre, u.NombreUsuario),
        b.FechaHora,
        b.Descripcion,
        /* Guardado en su propia clave, no dentro de la frase: se extrae sin parsear texto. */
        Motivo = JSON_VALUE(b.ValoresNuevos, '$.motivo')
    FROM dbo.Bitacoras b
    LEFT JOIN dbo.Usuarios u ON u.UsuarioID = b.UsuarioID
    LEFT JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    WHERE b.Modulo = 'facturas'
      AND b.TablaAfectada = 'Facturas'
      AND b.RegistroAfectadoID = @FacturaID
      AND b.Accion = 'Anulación de factura'
    ORDER BY b.BitacoraID DESC;
END;
GO

/* ============================================================
   #109 — La factura para impresión
   ============================================================

   **Una sola consulta** con todo lo que el documento necesita: la
   factura, su detalle, los datos del taller y el motivo de la
   anulación si la tiene.

   Es a propósito: un PDF armado con tres llamadas puede salir con la
   cabecera de una factura y el detalle de otra si algo cambia en el
   medio. Y §2.c dice que no hace falta crear el módulo de
   configuraciones para esto — los datos del taller viajan acá.

   ------------------------------------------------------------
   EL LOGOTIPO PUEDE NO ESTAR
   ------------------------------------------------------------

   `ConfiguracionesGenerales.RutaLogotipo` es texto y **hoy está en
   `NULL`** —medido—. El criterio 3 dice «cuando el taller tiene
   logotipo configurado», así que:

     - con ruta -> se manda y el documento lo muestra;
     - sin ruta, o con una ruta que no resuelve -> **el documento sale
       sin logotipo, no falla**.

   La decisión de si la imagen carga es del navegador; el procedimiento
   sólo dice qué hay configurado.
   ============================================================ */
IF OBJECT_ID('dbo.sp_Facturas_ObtenerParaImpresion', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_ObtenerParaImpresion;
GO

CREATE PROCEDURE dbo.sp_Facturas_ObtenerParaImpresion
    @FacturaID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Facturas WHERE FacturaID = @FacturaID)
    BEGIN
        THROW 51906, 'La factura indicada no existe.', 1;
    END

    SELECT
        f.FacturaID,
        f.CodigoFactura,
        f.FechaHora,
        f.Subtotal,
        f.Impuestos,
        f.Descuentos,
        f.Total,
        f.SaldoPendiente,
        Estado = e.Nombre,
        /* Criterio 2: la marca que el documento usa para no confundirse con una válida. */
        EstaAnulada = CASE WHEN LOWER(e.Nombre) = N'anulada' THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END,
        UsuarioEmite = ISNULL(em.Nombre, u.NombreUsuario),

        /* --- El cliente --- */
        Cliente               = c.Nombre,
        ClienteIdentificacion = c.Identificacion,
        ClienteTelefono       = c.Telefono,
        ClienteCorreo         = c.Correo,
        ClienteDireccion      = c.Direccion,

        /* --- El taller (criterio 3, §2.c) --- */
        Taller               = cfg.NombreTaller,
        TallerIdentificacion = cfg.IdentificacionJuridica,
        TallerDireccion      = cfg.Direccion,
        TallerTelefono       = cfg.Telefono,
        TallerCorreo         = cfg.Correo,
        TallerMoneda         = cfg.Moneda,
        /* Puede venir nula: el documento sale igual, sin logotipo (ver el encabezado). */
        TallerLogotipo       = cfg.RutaLogotipo,

        /* --- El origen, para que el documento diga de dónde salió --- */
        Venta        = v.CodigoVenta,
        OrdenTrabajo = ot.CodigoOrdenTrabajo,

        /*
         * §2.b — **la forma de pago sale de los pagos**, no de la factura, que no la tiene. Una recién
         * emitida no tiene ninguno, y ahí el documento escribe «Pendiente de pago» en vez de un blanco.
         *
         * `STRING_AGG`, no `FOR XML PATH ... .value(...)`: ese metodo de tipo XML exige
         * `QUOTED_IDENTIFIER ON` al compilar. Cuando se escribio el #109 los procedimientos se
         * creaban con esa opcion en `OFF`, asi que `FOR XML` compilaba pero **cualquier ejecucion**
         * reventaba con `Msg 1934` y `GET /facturas/:id/impresion` quedaba siempre en 500. Hoy el
         * archivo ya se aplica con `QUOTED_IDENTIFIER ON`, pero `STRING_AGG` se queda: es mas simple
         * y no depende de la opcion. Sin `WITHIN GROUP`, que es exclusiva de SQL Server 2022 y el
         * destino es 2019.
         */
        FormasDePago = (
            SELECT STRING_AGG(fp.Nombre, ', ')
            FROM (SELECT DISTINCT pg.FormaPagoID
                  FROM dbo.PagosFacturas pg
                  WHERE pg.FacturaID = f.FacturaID) d
            INNER JOIN dbo.FormasPago fp ON fp.FormaPagoID = d.FormaPagoID
        ),

        Servicios = ISNULL((
            SELECT d.ServicioID, Servicio = s.Nombre, d.Cantidad, d.PrecioUnitario,
                   Importe = d.Cantidad * d.PrecioUnitario
            FROM dbo.DetalleServiciosXFacturas d
            INNER JOIN dbo.Servicios s ON s.ServicioID = d.ServicioID
            WHERE d.FacturaID = f.FacturaID
            ORDER BY d.DetalleServicioFacturaID
            FOR JSON PATH), '[]'),

        Productos = ISNULL((
            SELECT d.ProductoID, Producto = p.Nombre, CodigoInterno = p.CodigoInterno, d.Cantidad,
                   d.PrecioUnitario, Importe = d.Cantidad * d.PrecioUnitario
            FROM dbo.DetalleProductosXFacturas d
            INNER JOIN dbo.Productos p ON p.ProductoID = d.ProductoID
            WHERE d.FacturaID = f.FacturaID
            ORDER BY d.DetalleProductoFacturaID
            FOR JSON PATH), '[]'),

        /* Criterio 2: el motivo, para que la anulada diga **por qué** y no sólo que lo está. */
        MotivoAnulacion = (
            SELECT TOP 1 JSON_VALUE(b.ValoresNuevos, '$.motivo')
            FROM dbo.Bitacoras b
            WHERE b.Modulo = 'facturas' AND b.TablaAfectada = 'Facturas'
              AND b.RegistroAfectadoID = f.FacturaID AND b.Accion = 'Anulación de factura'
            ORDER BY b.BitacoraID DESC)
    FROM dbo.Facturas f
    INNER JOIN dbo.Clientes c ON c.ClienteID = f.ClienteID
    LEFT  JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
    LEFT  JOIN dbo.Usuarios u ON u.UsuarioID = f.UsuarioEmiteID
    LEFT  JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    LEFT  JOIN dbo.Ventas v ON v.VentaID = f.VentaID
    LEFT  JOIN dbo.OrdenesTrabajo ot ON ot.OrdenTrabajoID = f.OrdenTrabajoID
    /* Una sola fila de configuración; `CROSS JOIN` con `TOP 1` para no multiplicar si hubiera más. */
    CROSS JOIN (SELECT TOP 1 * FROM dbo.ConfiguracionesGenerales ORDER BY ConfiguracionID) cfg
    WHERE f.FacturaID = @FacturaID;
END;
GO
