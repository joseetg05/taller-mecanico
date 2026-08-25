/* QUOTED_IDENTIFIER ON: hosting tiene indices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesion ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con indice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Ventas — procedimientos del #101 (y base del #102 al #105)
   ============================================================

   **Rango de códigos: `518xx`**, el siguiente libre después de compras
   (`517xx`). Confirmado contra `docs/GUIA-TECNICA.md` §4.3 y T3 de
   `docs/DUDAS-66-90.md`.

   ------------------------------------------------------------
   «CLIENTE CUANDO CORRESPONDA» CHOCA CON LA COLUMNA
   ------------------------------------------------------------

   El criterio 1 dice «cliente **cuando corresponda**», o sea que una
   venta de mostrador podría no tener cliente. Medido:
   `Ventas.ClienteID` es **`NOT NULL`** y con `FK`.

   Es el mismo problema que el #73 tuvo con `Usuarios.EmpleadoID`.

   Lo que se hizo, que es la recomendación de §2.a: **un cliente
   genérico**, «Cliente de contado», sembrado con `NOT EXISTS` y
   preseleccionado en la pantalla. Se puede hacer hoy, no requiere
   negociar esquema, y tiene una ventaja real: **el historial del
   cliente (#43) sigue funcionando sin ramas para el caso nulo**.

   Petición anotada: `Ventas.ClienteID` nullable, para cuando el
   negocio lo decida.

   ------------------------------------------------------------
   ESTE MÓDULO **NO** ESCRIBE `ExistenciasProductos`
   ------------------------------------------------------------

   Es el **tercer** módulo que mueve inventario —después del consumo
   del #70 y la compra del #98— y la regla del #90 no cambia: el único
   escritor es `sp_MovimientosInventario_Insertar`. Acá se delega, con
   el tipo `Venta` y `CodigoVenta` como documento de referencia.

   La bodega: `DetallesVentas` **no tiene `BodegaID`**. Misma decisión
   que el #98 — bodega por omisión del producto, con `@BodegaID`
   opcional— y la misma petición anotada.

   ------------------------------------------------------------
   EL DESCUENTO TIENE LÍMITE, Y LA CLAVE YA EXISTE
   ------------------------------------------------------------

   Ningún criterio lo pide, pero **las dos piezas están en la base**
   (§2.d): `ConfiguracionesGenerales.LimiteDescuentos` —hoy `10.00`— y
   la clave **`ventas/aplicar-descuento`**, sembrada y asignada a tres
   roles.

   Implementarlo ahora es lo que **deja el camino abierto**: agregar el
   límite después obligaría a rehacer la pantalla. Un descuento por
   encima del límite exige la clave; por debajo, no.

   `DetallesVentas.Descuentos` existe **por línea** —al contrario de
   `ServiciosXOrdenesTrabajo` y `RepuestosXOrdenTrabajo`, que fue la
   petición 7 descartada en la ronda anterior—, así que el descuento se
   guarda donde corresponde y no disuelto en el precio.
   ============================================================ */

/* ------------------------------------------------------------
   Las tres semillas  (#101, §2.e)

   `FormasPago` **la comparte con el #97**: mismos nombres y
   `NOT EXISTS`. Dos grafías de «Transferencia» dejarían los reportes
   de pagos partidos en dos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Ventas_SembrarCatalogos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Ventas_SembrarCatalogos;
GO

CREATE PROCEDURE dbo.sp_Ventas_SembrarCatalogos
AS
BEGIN
    SET NOCOUNT ON;

    /* Los dos que usan el #104 y el #105. */
    INSERT INTO dbo.EstadosVentas (Codigo, Nombre, Estado)
    SELECT e.Codigo, e.Nombre, 1
    FROM (VALUES ('CONFIRMADA', 'Confirmada'), ('ANULADA', 'Anulada')) AS e(Codigo, Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosVentas x WHERE LOWER(x.Nombre) = LOWER(e.Nombre));

    /* Compartida con el #97. **Los mismos cuatro nombres**, ni uno más. */
    INSERT INTO dbo.FormasPago (Nombre, Estado)
    SELECT f.Nombre, 1
    FROM (VALUES ('Efectivo'), ('Transferencia'), ('Tarjeta'), ('Cheque')) AS f(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.FormasPago x WHERE LOWER(x.Nombre) = LOWER(f.Nombre));

    /*
     * §2.a — el cliente genérico para la venta de mostrador. `Identificacion` lo identifica de forma
     * estable: el nombre podría editarse desde la pantalla de clientes y la venta seguiría funcionando.
     *
     * **`TipoIdentificacionID` (no `TipoCliente`)**: el #198, mergeado a `main` después de escrito
     * este bloque, reemplazó `Clientes.TipoCliente VARCHAR(10)` (CHECK `'Fisico'|'Juridico'`) por una
     * FK a `TiposIdentificaciones`. Se usa el id de `'CEDULA'` (persona física) resuelto por
     * subconsulta contra el catálogo en vez de un número hardcodeado, para no depender de que el
     * `IDENTITY` arranque siempre en 1 en cada entorno.
     *
     * **`'CONTADO'` (7 caracteres) tampoco pasaba.** Medido contra hosting: `CH_Clientes_Identificacion_Formato`
     * exige 9 o más, y `CH_Clientes_Telefono_Correo` exige teléfono o correo — ninguno de los dos lo
     * traía. `'CONTADO0000'` (11, alfanumérico) y un teléfono de relleno resuelven los dos sin
     * inventar un dato real.
     */
    INSERT INTO dbo.Clientes (TipoIdentificacionID, Identificacion, Nombre, Telefono, Estado, FechaRegistro)
    SELECT (SELECT TipoIdentificacionID FROM dbo.TiposIdentificaciones WHERE Codigo = 'CEDULA'),
           'CONTADO0000', 'Cliente de contado', '00000000', 1, SYSUTCDATETIME()
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Clientes WHERE Identificacion = 'CONTADO0000')
      AND EXISTS (SELECT 1 FROM dbo.TiposIdentificaciones WHERE Codigo = 'CEDULA');

    SELECT EstadoVentaID, Nombre, Estado FROM dbo.EstadosVentas ORDER BY EstadoVentaID;
END;
GO

EXEC dbo.sp_Ventas_SembrarCatalogos;
GO

/* ------------------------------------------------------------
   Los permisos del módulo  (#101)

   Medido: **las cuatro claves ya existen y están asignadas** —
   `ventas/consultar` (4 roles), `ventas/registrar` (2),
   `ventas/anular` (2) y `ventas/aplicar-descuento` (3).

   **No se crea ninguna.**
   ------------------------------------------------------------ */

/* ------------------------------------------------------------
   sp_Ventas_ListarEstados  (§11.5 de la guía)

   Los ids del catálogo **salen del servidor**: dos pantallas mandaron
   ids de una constante del front y consultaron otro estado, y la lista
   salía vacía sin ningún error.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Ventas_ListarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Ventas_ListarEstados;
GO

CREATE PROCEDURE dbo.sp_Ventas_ListarEstados
AS
BEGIN
    SET NOCOUNT ON;

    SELECT EstadoVentaID, Nombre, Estado
    FROM dbo.EstadosVentas
    WHERE Estado = 1
    ORDER BY EstadoVentaID;
END;
GO

/* ------------------------------------------------------------
   sp_Ventas_ObtenerConfiguracion  (#101, §2.d)

   El límite de descuento y el impuesto por omisión, **del servidor**.
   La pantalla los necesita para avisar antes de mandar, pero **quien
   decide es el procedimiento**: un `curl` no pasa por la pantalla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Ventas_ObtenerConfiguracion', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Ventas_ObtenerConfiguracion;
GO

CREATE PROCEDURE dbo.sp_Ventas_ObtenerConfiguracion
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP 1
        LimiteDescuentos          = ISNULL(LimiteDescuentos, 0),
        PorcentajeImpuestoDefault = ISNULL(PorcentajeImpuestoDefault, 0),
        Moneda                    = ISNULL(Moneda, 'CRC'),
        /* El cliente genérico, para que la pantalla lo preseleccione sin adivinar su id. */
        ClienteContadoID          = (SELECT TOP 1 ClienteID FROM dbo.Clientes WHERE Identificacion = 'CONTADO0000')
    FROM dbo.ConfiguracionesGenerales
    ORDER BY ConfiguracionID;
END;
GO

/* ------------------------------------------------------------
   sp_Ventas_Listar  (#101, y base del #105)

   `@VentaID` opcional para que el detalle **delegue**. Las líneas
   viajan como JSON: el driver entrega sólo el primer recordset (§5.5).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Ventas_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Ventas_Listar;
GO

CREATE PROCEDURE dbo.sp_Ventas_Listar
    @VentaID       INT = NULL,
    /* #105 — los filtros del criterio 2. Todos opcionales: con `NULL` no filtran. */
    @ClienteID     INT = NULL,
    @VendedorID    INT = NULL,
    @EstadoVentaID INT = NULL,
    /** Días **del taller**, no instantes: el borde se traduce acá (§11.3). */
    @Desde         DATETIME2 = NULL,
    @Hasta         DATETIME2 = NULL,
    @Pagina        INT = 1,
    @TamanioPagina INT = 25
AS
BEGIN
    SET NOCOUNT ON;

    /*
     * #105 §2.b — **la paginación se hace acá, no en el navegador.** La lista de ventas es la tabla
     * que más rápido va a crecer de todo el sistema; traerla entera para que el `DataTable` la recorte
     * es el defecto que más se cuela.
     *
     * Devuelve **filas**, no un envoltorio, por lo mismo que el #100: `_Insertar`, `_Anular`,
     * `_DevolucionesVentas_Insertar` y `_DetallesVentas_Insertar` la llaman con `@VentaID` para
     * devolver la venta que acaban de escribir. El total viaja como columna con `COUNT(*) OVER()`.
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
        v.VentaID,
        v.CodigoVenta,
        v.ClienteID,
        Cliente = c.Nombre,
        v.OrdenTrabajoID,
        OrdenTrabajo = ot.CodigoOrdenTrabajo,
        v.EmpleadoVendedorID,
        Vendedor = ev.Nombre,
        v.EmpleadoCajeroID,
        Cajero = ec.Nombre,
        v.FechaHora,
        v.Subtotal,
        v.Impuestos,
        v.Descuentos,
        v.Total,
        v.FormaPagoID,
        FormaPago = fp.Nombre,
        v.EstadoVentaID,
        Estado = ev2.Nombre,
        /* #105, criterio 4 — la marca que la pantalla usa para diferenciar la venta anulada. */
        EstaAnulada = CASE WHEN LOWER(ev2.Nombre) = N'anulada' THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END,
        TotalRegistros = COUNT(*) OVER(),
        Lineas = ISNULL((
            SELECT
                d.DetalleVentaID,
                d.ProductoID,
                Producto = p.Nombre,
                CodigoInterno = p.CodigoInterno,
                d.Cantidad,
                /*
                 * #105 §2.c — **el precio sale de `DetallesVentas`, no de `Productos`.** De `Productos`
                 * salen sólo el nombre y el código. Mostrar `p.PrecioVenta` sería mostrar el precio de
                 * hoy en una venta vieja: el mismo error que el #98 advierte para el costo.
                 */
                d.PrecioUnitario,
                d.Descuentos,
                /* El importe **con el descuento de la línea ya aplicado**: es lo que se cobró. */
                Importe = (d.Cantidad * d.PrecioUnitario) - d.Descuentos
            FROM dbo.DetallesVentas d
            INNER JOIN dbo.Productos p ON p.ProductoID = d.ProductoID
            WHERE d.VentaID = v.VentaID
            ORDER BY d.DetalleVentaID
            FOR JSON PATH
        ), '[]')
    FROM dbo.Ventas v
    INNER JOIN dbo.Clientes c ON c.ClienteID = v.ClienteID
    /* `LEFT JOIN` en todo lo opcional y en los catálogos: una venta no puede desaparecer de la lista. */
    LEFT  JOIN dbo.OrdenesTrabajo ot ON ot.OrdenTrabajoID = v.OrdenTrabajoID
    LEFT  JOIN dbo.Empleados ev ON ev.EmpleadoID = v.EmpleadoVendedorID
    LEFT  JOIN dbo.Empleados ec ON ec.EmpleadoID = v.EmpleadoCajeroID
    LEFT  JOIN dbo.FormasPago fp ON fp.FormaPagoID = v.FormaPagoID
    LEFT  JOIN dbo.EstadosVentas ev2 ON ev2.EstadoVentaID = v.EstadoVentaID
    WHERE (@VentaID       IS NULL OR v.VentaID            = @VentaID)
      AND (@ClienteID     IS NULL OR v.ClienteID          = @ClienteID)
      AND (@VendedorID    IS NULL OR v.EmpleadoVendedorID = @VendedorID)
      AND (@EstadoVentaID IS NULL OR v.EstadoVentaID      = @EstadoVentaID)
      AND (@DesdeUtc      IS NULL OR v.FechaHora >= @DesdeUtc)
      AND (@HastaUtc      IS NULL OR v.FechaHora <  @HastaUtc)
    ORDER BY v.FechaHora DESC, v.VentaID DESC
    OFFSET ((@Pag - 1) * @Tam) ROWS FETCH NEXT @Tam ROWS ONLY;
END;
GO

/* ------------------------------------------------------------
   sp_Ventas_Insertar  (#101, criterios 1 al 6)

   **Una sola transacción** para cabecera, líneas y movimientos de
   inventario. El `ROLLBACK` es uno: una venta con la mitad de sus
   líneas descontadas es peor que ninguna venta.

   ------------------------------------------------------------
   LOS TOTALES
   ------------------------------------------------------------

       Subtotal   = suma de cantidad * precio
       Descuentos = suma de los descuentos de línea (montos)
       Impuestos  = (Subtotal - Descuentos) * (@Impuestos / 100)
       Total      = Subtotal - Descuentos + Impuestos

   El descuento se aplica **antes** del impuesto, igual que en la
   compra del #97: al revés cobraría impuesto sobre plata que no se
   cobró.

   ------------------------------------------------------------
   EL CONSECUTIVO
   ------------------------------------------------------------

   `VEN-<año>-<4 dígitos>`, generado **dentro** del procedimiento con
   `WITH (UPDLOCK, HOLDLOCK)` — la lección del #65 y del #97. Sin
   índice único en `CodigoVenta` (medido), el candado mitiga pero no
   garantiza: petición anotada.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Ventas_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Ventas_Insertar;
GO

CREATE PROCEDURE dbo.sp_Ventas_Insertar
    @EmpleadoVendedorID INT,
    @FormaPagoID        INT,
    @UsuarioID          INT,
    /** Las líneas como JSON, **no en N llamadas**: un fallo en la tercera dejaría dos guardadas (§5.4). */
    @Lineas             NVARCHAR(MAX),
    /** `NULL` = el cliente genérico de contado (§2.a). */
    @ClienteID          INT = NULL,
    @OrdenTrabajoID     INT = NULL,
    @EmpleadoCajeroID   INT = NULL,
    /** Ya normalizada a UTC por la API. `NULL` = ahora. */
    @FechaHora          DATETIME2 = NULL,
    /** **Porcentaje.** `NULL` = el de `ConfiguracionesGenerales`. */
    @Impuestos          DECIMAL(9, 2) = NULL,
    /** Bodega de salida. `NULL` = la de omisión de cada producto. */
    @BodegaID           INT = NULL,
    /**
     * `1` **sólo** si la API comprobó `inventario/autorizar-negativo` (#93). Nunca se copia de la
     * petición sin comprobar: si el front manda la marca y la API la pasa tal cual, el control no existe.
     */
    @PermiteNegativo    BIT = 0,
    /** #93: el negativo autorizado exige motivo. */
    @MotivoAutorizacion VARCHAR(300) = NULL,
    /** `1` **sólo** si la API comprobó `ventas/aplicar-descuento` (§2.d). */
    @PermiteDescuento   BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Propia BIT = CASE WHEN @@TRANCOUNT = 0 THEN 1 ELSE 0 END;
    DECLARE @ProductoID INT, @Cantidad DECIMAL(9, 2), @Bodega INT;


    BEGIN TRY
        IF @Propia = 1
        BEGIN
            BEGIN TRANSACTION;
        END

        SET @FechaHora = ISNULL(@FechaHora, SYSUTCDATETIME());

        /* §2.a — sin cliente, el genérico. Que exista lo garantiza la semilla de este mismo archivo. */
        IF @ClienteID IS NULL
        BEGIN
            SET @ClienteID = (SELECT TOP 1 ClienteID FROM dbo.Clientes WHERE Identificacion = 'CONTADO0000');
        END

        IF @ClienteID IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID)
        BEGIN
            THROW 51801, 'El cliente indicado no existe.', 1;
        END

        IF @EmpleadoVendedorID IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoVendedorID)
        BEGIN
            THROW 51802, 'Debe indicar el vendedor de la venta.', 1;
        END

        IF @FormaPagoID IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.FormasPago WHERE FormaPagoID = @FormaPagoID AND Estado = 1)
        BEGIN
            THROW 51803, 'Debe indicar una forma de pago válida.', 1;
        END

        DECLARE @Detalle TABLE (
            ProductoID     INT,
            Cantidad       DECIMAL(9, 2),
            PrecioUnitario DECIMAL(12, 2),
            Descuentos     DECIMAL(12, 2),
            BodegaID       INT
        );

        IF @Lineas IS NOT NULL AND LTRIM(RTRIM(@Lineas)) <> ''
        BEGIN
            INSERT INTO @Detalle (ProductoID, Cantidad, PrecioUnitario, Descuentos, BodegaID)
            SELECT j.ProductoID, j.Cantidad, j.PrecioUnitario, ISNULL(j.Descuentos, 0), ISNULL(@BodegaID, p.BodegaID)
            FROM OPENJSON(@Lineas)
            WITH (
                ProductoID     INT            '$.productoId',
                Cantidad       DECIMAL(9, 2)  '$.cantidad',
                PrecioUnitario DECIMAL(12, 2) '$.precioUnitario',
                Descuentos     DECIMAL(12, 2) '$.descuentos'
            ) j
            LEFT JOIN dbo.Productos p ON p.ProductoID = j.ProductoID;
        END

        IF NOT EXISTS (SELECT 1 FROM @Detalle)
        BEGIN
            THROW 51804, 'Debe agregar al menos un producto a la venta.', 1;
        END

        IF EXISTS (SELECT 1 FROM @Detalle WHERE ISNULL(Cantidad, 0) <= 0 OR ISNULL(PrecioUnitario, -1) < 0 OR ISNULL(Descuentos, -1) < 0)
        BEGIN
            THROW 51805, 'La cantidad debe ser mayor que cero y el precio y el descuento no pueden ser negativos.', 1;
        END

        /* Se valida antes de insertar: la `FK` daría un 547 que el usuario ve como 500 (§11.6). */
        IF EXISTS (SELECT 1 FROM @Detalle d WHERE NOT EXISTS (SELECT 1 FROM dbo.Productos p WHERE p.ProductoID = d.ProductoID))
        BEGIN
            THROW 51806, 'Alguno de los productos indicados no existe.', 1;
        END

        IF EXISTS (SELECT 1 FROM @Detalle WHERE BodegaID IS NULL)
        BEGIN
            THROW 51807, 'Uno de los productos no tiene bodega asignada: indique la bodega de salida.', 1;
        END

        /* El descuento de una línea no puede superar lo que esa línea vale. */
        IF EXISTS (SELECT 1 FROM @Detalle WHERE Descuentos > (Cantidad * PrecioUnitario))
        BEGIN
            THROW 51808, 'El descuento de una línea no puede superar su importe.', 1;
        END

        DECLARE @Subtotal   DECIMAL(12, 2) = (SELECT SUM(Cantidad * PrecioUnitario) FROM @Detalle);
        DECLARE @Descuentos DECIMAL(12, 2) = (SELECT SUM(Descuentos) FROM @Detalle);

        /*
         * §2.d — **el límite de descuento.** Ningún criterio lo pide, pero
         * `ConfiguracionesGenerales.LimiteDescuentos` y la clave `ventas/aplicar-descuento` **están en
         * la base**, así que ignorarlo sería dejar dos piezas puestas sin usar y obligar a rehacer la
         * pantalla el día que se conecten.
         */
        DECLARE @Limite DECIMAL(9, 2) =
            ISNULL((SELECT TOP 1 LimiteDescuentos FROM dbo.ConfiguracionesGenerales ORDER BY ConfiguracionID), 0);

        DECLARE @PorcentajeDescuento DECIMAL(9, 4) =
            CASE WHEN @Subtotal = 0 THEN 0 ELSE (@Descuentos * 100.0) / @Subtotal END;

        IF @Limite > 0 AND @PorcentajeDescuento > @Limite AND ISNULL(@PermiteDescuento, 0) = 0
        BEGIN
            /*
             * **Literal, no una variable con el porcentaje adentro.**
             *
             * Medido, y costó un rato: cuando el mensaje de `THROW` es una **variable** y el `CATCH`
             * de este procedimiento hace `ROLLBACK` antes de re-lanzar con `THROW;`, el mensaje llega
             * al cliente **vacío** —`ERROR_MESSAGE()` devuelve cadena vacía— aunque el número de error
             * sea el correcto. Con un literal llega entero, que es como lo escriben todos los demás
             * procedimientos de este proyecto.
             *
             * El valor del límite no se pierde: la pantalla lo tiene por
             * `sp_Ventas_ObtenerConfiguracion` y lo muestra junto al rechazo.
             */
            THROW 51809, 'El descuento supera el límite permitido y requiere autorización.', 1;
        END

        /* El impuesto por omisión sale de la configuración, no de una constante del código. */
        IF @Impuestos IS NULL
        BEGIN
            SET @Impuestos = ISNULL((SELECT TOP 1 PorcentajeImpuestoDefault FROM dbo.ConfiguracionesGenerales ORDER BY ConfiguracionID), 0);
        END

        DECLARE @MontoImpuestos DECIMAL(12, 2) = ROUND((@Subtotal - @Descuentos) * (@Impuestos / 100.0), 2);
        DECLARE @Total DECIMAL(12, 2) = @Subtotal - @Descuentos + @MontoImpuestos;

        /* Criterio 5 — el estado. Una venta nace **confirmada**: no hay borrador en este flujo. */
        DECLARE @Confirmada INT =
            (SELECT TOP 1 EstadoVentaID FROM dbo.EstadosVentas
             WHERE LOWER(Nombre) = N'confirmada' AND Estado = 1 ORDER BY EstadoVentaID);

        IF @Confirmada IS NULL
        BEGIN
            THROW 51810, 'Falta el estado ''Confirmada'' en el catálogo. Aplique sql/procedimientos/ventas.sql.', 1;
        END

        /* El consecutivo, centralizado desde el #133 (sql/procedimientos/transversales.sql). */
        DECLARE @Codigo VARCHAR(20);
        EXEC dbo.sp_Consecutivos_Generar @TipoDocumento = 'VENTA', @Fecha = @FechaHora, @Codigo = @Codigo OUTPUT;

        INSERT INTO dbo.Ventas
            (CodigoVenta, ClienteID, OrdenTrabajoID, EmpleadoVendedorID, EmpleadoCajeroID, FechaHora,
             Subtotal, Impuestos, Descuentos, Total, FormaPagoID, EstadoVentaID)
        VALUES
            (@Codigo, @ClienteID, @OrdenTrabajoID, @EmpleadoVendedorID, @EmpleadoCajeroID, @FechaHora,
             @Subtotal, @MontoImpuestos, @Descuentos, @Total, @FormaPagoID, @Confirmada);

        DECLARE @VentaID INT = SCOPE_IDENTITY();

        /* Criterio 5 — **los precios se conservan** en la línea: copiar, no referenciar. */
        INSERT INTO dbo.DetallesVentas (VentaID, ProductoID, Cantidad, PrecioUnitario, Descuentos)
        SELECT @VentaID, d.ProductoID, d.Cantidad, d.PrecioUnitario, d.Descuentos
        FROM @Detalle d;

        /*
         * Criterio 4 — **el inventario, delegando**, y agrupado por producto y bodega por la misma
         * razón del #98: `_Insertar` toma un candado por par y dos líneas del mismo producto dejarían
         * dos salidas donde el kardex espera leer una.
         */
        DECLARE lineas CURSOR LOCAL FAST_FORWARD FOR
            SELECT ProductoID, SUM(Cantidad), BodegaID FROM @Detalle GROUP BY ProductoID, BodegaID ORDER BY ProductoID;

        OPEN lineas;
        FETCH NEXT FROM lineas INTO @ProductoID, @Cantidad, @Bodega;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            /*
             * Acá **no hay ningún `UPDATE` a `ExistenciasProductos`**. El tipo `Venta` pone el signo
             * (salida), así que la cantidad viaja **en positivo**.
             *
             * El literal del criterio 3 es **el mismo del #70** y viaja como `@MensajeNegativo`, que
             * es para lo que ese parámetro existe (§2.d del #88).
             */
            EXEC dbo.sp_MovimientosInventario_Insertar
                    @ProductoID          = @ProductoID,
                    @BodegaID            = @Bodega,
                    @TipoMovInventarioID = 2,
                    @Cantidad            = @Cantidad,
                    @UsuarioID           = @UsuarioID,
                    @DocumentoReferencia = @Codigo,
                    @Observaciones       = 'Salida por venta.',
                    @PermiteNegativo     = @PermiteNegativo,
                    @MotivoAutorizacion  = @MotivoAutorizacion,
                    @MensajeNegativo     = 'La existencia disponible es insuficiente.';

            FETCH NEXT FROM lineas INTO @ProductoID, @Cantidad, @Bodega;
        END

        CLOSE lineas;
        DEALLOCATE lineas;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        EXEC dbo.sp_Ventas_Listar @VentaID = @VentaID;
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

/* ------------------------------------------------------------
   sp_DetallesVentas_Insertar  (#101, criterio 6)

   El criterio 6 lo nombra. **Agrega una línea a una venta ya
   confirmada**, descuenta su inventario y recalcula la cabecera con la
   misma fórmula.

   Se rechaza sobre una venta anulada: agregarle líneas a algo que ya
   se revirtió dejaría el inventario en un estado que nadie puede
   explicar.

   El tipo de movimiento y el recálculo **no se duplican**: el
   movimiento delega en `_Insertar` y el total se rearma leyendo las
   líneas, no sumando sobre el total anterior.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_DetallesVentas_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_DetallesVentas_Insertar;
GO

CREATE PROCEDURE dbo.sp_DetallesVentas_Insertar
    @VentaID         INT,
    @ProductoID      INT,
    @Cantidad        DECIMAL(9, 2),
    @PrecioUnitario  DECIMAL(12, 2),
    @UsuarioID       INT,
    @Descuentos      DECIMAL(12, 2) = 0,
    @BodegaID        INT = NULL,
    @PermiteNegativo BIT = 0,
    @MotivoAutorizacion VARCHAR(300) = NULL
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

        DECLARE @Codigo VARCHAR(20) = (SELECT CodigoVenta FROM dbo.Ventas WHERE VentaID = @VentaID);

        IF @Codigo IS NULL
        BEGIN
            THROW 51811, 'La venta indicada no existe.', 1;
        END

        DECLARE @Estado VARCHAR(100) =
            (SELECT LOWER(e.Nombre) FROM dbo.Ventas v
             LEFT JOIN dbo.EstadosVentas e ON e.EstadoVentaID = v.EstadoVentaID
             WHERE v.VentaID = @VentaID);

        IF @Estado = N'anulada'
        BEGIN
            THROW 51812, 'No se pueden agregar líneas a una venta anulada.', 1;
        END

        IF ISNULL(@Cantidad, 0) <= 0 OR ISNULL(@PrecioUnitario, -1) < 0 OR ISNULL(@Descuentos, -1) < 0
        BEGIN
            THROW 51805, 'La cantidad debe ser mayor que cero y el precio y el descuento no pueden ser negativos.', 1;
        END

        DECLARE @Bodega INT = ISNULL(@BodegaID, (SELECT BodegaID FROM dbo.Productos WHERE ProductoID = @ProductoID));

        IF @Bodega IS NULL
        BEGIN
            THROW 51807, 'Uno de los productos no tiene bodega asignada: indique la bodega de salida.', 1;
        END

        INSERT INTO dbo.DetallesVentas (VentaID, ProductoID, Cantidad, PrecioUnitario, Descuentos)
        VALUES (@VentaID, @ProductoID, @Cantidad, @PrecioUnitario, ISNULL(@Descuentos, 0));

        EXEC dbo.sp_MovimientosInventario_Insertar
                @ProductoID          = @ProductoID,
                @BodegaID            = @Bodega,
                @TipoMovInventarioID = 2,
                @Cantidad            = @Cantidad,
                @UsuarioID           = @UsuarioID,
                @DocumentoReferencia = @Codigo,
                @Observaciones       = 'Salida por línea agregada a la venta.',
                @PermiteNegativo     = @PermiteNegativo,
                @MotivoAutorizacion  = @MotivoAutorizacion,
                @MensajeNegativo     = 'La existencia disponible es insuficiente.';

        /* Se recalcula **desde las líneas**, con el porcentaje de impuesto derivado del que ya estaba. */
        DECLARE @SubViejo DECIMAL(12, 2) = (SELECT Subtotal FROM dbo.Ventas WHERE VentaID = @VentaID);
        DECLARE @DescViejo DECIMAL(12, 2) = (SELECT Descuentos FROM dbo.Ventas WHERE VentaID = @VentaID);
        DECLARE @ImpViejo DECIMAL(12, 2) = (SELECT Impuestos FROM dbo.Ventas WHERE VentaID = @VentaID);

        DECLARE @PctImp DECIMAL(9, 4) =
            CASE WHEN ISNULL(@SubViejo, 0) - ISNULL(@DescViejo, 0) = 0 THEN 0
                 ELSE (@ImpViejo * 100.0) / (@SubViejo - @DescViejo) END;

        DECLARE @Subtotal DECIMAL(12, 2) = (SELECT SUM(Cantidad * PrecioUnitario) FROM dbo.DetallesVentas WHERE VentaID = @VentaID);
        DECLARE @Desc DECIMAL(12, 2) = (SELECT SUM(Descuentos) FROM dbo.DetallesVentas WHERE VentaID = @VentaID);
        DECLARE @Imp DECIMAL(12, 2) = ROUND((@Subtotal - @Desc) * (@PctImp / 100.0), 2);

        UPDATE dbo.Ventas
        SET Subtotal   = @Subtotal,
            Descuentos = @Desc,
            Impuestos  = @Imp,
            Total      = @Subtotal - @Desc + @Imp
        WHERE VentaID = @VentaID;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        EXEC dbo.sp_Ventas_Listar @VentaID = @VentaID;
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

/* ============================================================
   #102 — Generar el comprobante de la venta
   ============================================================

   **Este procedimiento no inserta en `Facturas`.** Llama a
   `sp_Facturas_Insertar`, que vive en
   `sql/procedimientos/facturas.sql` y es **el único escritor** de
   esa tabla — lo comparte con el #106.

   Es la decisión del #63 con `sp_OrdenesTrabajo_Insertar`: la
   conversión no escribe su propio `INSERT`, reusa el del dueño. Dos
   caminos escribiendo la misma tabla es lo que costó tres tiquetes
   desenredar con `ExistenciasProductos`.

   **Orden de aplicación: `facturas.sql` antes que `ventas.sql`.**

   ------------------------------------------------------------
   EL CRITERIO 3 Y LA CARRERA
   ------------------------------------------------------------

   La comprobación de «ya tiene comprobante» **no está acá**: está
   dentro de `sp_Facturas_Insertar`, con `UPDLOCK, HOLDLOCK` y en la
   misma transacción que inserta. Puesta acá, dos peticiones
   simultáneas la pasarían las dos y crearían dos facturas — el mismo
   riesgo que el #63 documentó para `OrdenesTrabajo.CotizacionID`.

   Lo que sí hace este procedimiento es **devolver la factura existente**
   cuando la hay, para que la pantalla pueda ofrecer abrirla (§2.b): un
   409 sin el id no le sirve a nadie.

   ------------------------------------------------------------
   EL CRITERIO 4 ES EL #109
   ------------------------------------------------------------

   «Visualizar e imprimir en PDF» aparece igual en el **#109
   [FAC-04]**, que es su tiquete. Acá **no se mete ninguna librería de
   PDF**: esa decisión tomada dos veces deja dos librerías o dos
   formatos. Este tiquete deja la factura creada y la devuelve para que
   la pantalla la abra.
   ============================================================ */
IF OBJECT_ID('dbo.sp_Ventas_GenerarComprobante', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Ventas_GenerarComprobante;
GO

CREATE PROCEDURE dbo.sp_Ventas_GenerarComprobante
    @VentaID   INT,
    @UsuarioID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Ventas WHERE VentaID = @VentaID)
    BEGIN
        THROW 51811, 'La venta indicada no existe.', 1;
    END

    DECLARE @Estado VARCHAR(100) =
        (SELECT LOWER(e.Nombre) FROM dbo.Ventas v
         LEFT JOIN dbo.EstadosVentas e ON e.EstadoVentaID = v.EstadoVentaID
         WHERE v.VentaID = @VentaID);

    /*
     * Criterio 1 — **sólo desde una venta confirmada.** Una anulada no genera comprobante: la
     * mercadería volvió y facturarla sería cobrar algo que no se vendió.
     */
    IF @Estado <> N'confirmada'
    BEGIN
        THROW 51820, 'Solo se puede generar el comprobante de una venta confirmada.', 1;
    END

    /*
     * §2.b — si ya existe, se devuelve **la factura existente** en vez de un 409 pelado, para que la
     * pantalla pueda ofrecer abrirla. El rechazo lo decide el servicio con esta lectura.
     */
    IF EXISTS (SELECT 1 FROM dbo.Facturas WHERE VentaID = @VentaID)
    BEGIN
        EXEC dbo.sp_Facturas_Listar @VentaID = @VentaID;
        RETURN;
    END

    DECLARE @ClienteID  INT            = (SELECT ClienteID FROM dbo.Ventas WHERE VentaID = @VentaID);
    DECLARE @Subtotal   DECIMAL(12, 2) = (SELECT Subtotal FROM dbo.Ventas WHERE VentaID = @VentaID);
    DECLARE @Impuestos  DECIMAL(12, 2) = (SELECT Impuestos FROM dbo.Ventas WHERE VentaID = @VentaID);
    DECLARE @Descuentos DECIMAL(12, 2) = (SELECT Descuentos FROM dbo.Ventas WHERE VentaID = @VentaID);
    DECLARE @Total      DECIMAL(12, 2) = (SELECT Total FROM dbo.Ventas WHERE VentaID = @VentaID);

    /*
     * Criterio 2 — **los precios aplicados en la venta**, no los del catálogo de hoy. Se leen de
     * `DetallesVentas`, que ya los tiene congelados desde el #101.
     *
     * El descuento de línea **no viaja** al detalle de la factura: `DetalleProductosXFacturas` no
     * tiene columna de descuento (medido). Va sumado en `Facturas.Descuentos`, a nivel documento —la
     * misma salida que la ronda anterior eligió para el descuento por línea del #68—.
     */
    DECLARE @Productos NVARCHAR(MAX) =
        (SELECT d.ProductoID AS productoId, d.Cantidad AS cantidad, d.PrecioUnitario AS precioUnitario
         FROM dbo.DetallesVentas d
         WHERE d.VentaID = @VentaID
         FOR JSON PATH);

    DECLARE @FacturaID INT;

    /*
     * **Delega.** La transacción la abre `sp_Facturas_Insertar` si nadie la abrió antes; acá no se
     * abre otra para no anidar sin necesidad.
     */
    EXEC dbo.sp_Facturas_Insertar
            @ClienteID      = @ClienteID,
            @UsuarioEmiteID = @UsuarioID,
            @Productos      = @Productos,
            @Servicios      = NULL,
            @VentaID        = @VentaID,
            @OrdenTrabajoID = NULL,
            @FechaHora      = NULL,
            @Subtotal       = @Subtotal,
            @Impuestos      = @Impuestos,
            @Descuentos     = @Descuentos,
            @Total          = @Total,
            @FacturaID      = @FacturaID OUTPUT;

    EXEC dbo.sp_Facturas_Listar @FacturaID = @FacturaID;
END;
GO

/* ============================================================
   #103 — Registrar devolución de venta
   ============================================================

   ------------------------------------------------------------
   EL CRITERIO 1 PIDE CANTIDAD Y LA TABLA NO LA TIENE
   ------------------------------------------------------------

   Medido, y es todo lo que hay:

       DevolucionesVentas(DevolucionVentaID, DetalleVentaID, Motivo,
                          Fecha, UsuarioID)

   **No hay `Cantidad`.** La devolución es *por línea de venta*, no por
   cantidad devuelta. Pero el criterio 1 pide «productos **y
   cantidades**» y el criterio 2 valida «la cantidad a devolver supera
   la vendida» — una comparación que **sólo tiene sentido si se puede
   devolver menos que lo vendido**.

   Lo que se hizo, que es la recomendación de §2.a: **devolución total
   de la línea**. La cantidad se muestra pero **no se edita**, y la
   petición de `Cantidad decimal(12,2) NOT NULL` queda anotada — es una
   columna, no una tabla: barata de conceder.

   Consecuencia honesta: **el criterio 2 no se puede cumplir hoy.** Al
   devolver siempre la línea completa, la cantidad devuelta nunca puede
   superar la vendida, así que ese literal **no se puede disparar**.
   Está implementado igual, para que el día que llegue la columna sólo
   haya que habilitar el campo.

   ------------------------------------------------------------
   LA MISMA LÍNEA NO SE DEVUELVE DOS VECES
   ------------------------------------------------------------

   La `PK` es propia (`DevolucionVentaID`), así que **la tabla no
   impide** dos devoluciones de la misma línea. Sin cantidad, eso
   devolvería al inventario dos veces lo mismo.

   Se valida **dentro del procedimiento y con `UPDLOCK, HOLDLOCK`**,
   en la misma transacción: puesta afuera, dos peticiones simultáneas
   la pasarían las dos.

   ------------------------------------------------------------
   EL CRITERIO 5 TOCA LA FACTURA
   ------------------------------------------------------------

   - Si la venta **no tiene factura**, el criterio no aplica. No es un
     error: es un `IF`.
   - Se baja **sólo `SaldoPendiente`, con piso en cero**, y **no se
     toca `Total`**: bajar el total de una factura emitida es delicado
     contablemente y el esquema **no tiene notas de crédito**.
   - Si la factura ya está **pagada**, la devolución se rechaza y se
     remite a la anulación de factura (#110) — que es exactamente lo
     que hace el criterio 4 del #104 para el caso hermano.
   ============================================================ */
IF OBJECT_ID('dbo.sp_DevolucionesVentas_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_DevolucionesVentas_Insertar;
GO

CREATE PROCEDURE dbo.sp_DevolucionesVentas_Insertar
    @DetalleVentaID INT,
    @UsuarioID      INT,
    /** Criterio 1: **obligatorio**, aunque la columna admita nulos. */
    @Motivo         VARCHAR(300),
    /**
     * Se recibe **sólo para poder validar el criterio 2**; no se guarda porque la tabla no tiene
     * dónde. Con `NULL` se devuelve la línea completa, que es lo que hace la pantalla hoy.
     */
    @Cantidad       DECIMAL(9, 2) = NULL,
    @BodegaID       INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Motivo = NULLIF(LTRIM(RTRIM(ISNULL(@Motivo, ''))), '');

    IF @Motivo IS NULL
    BEGIN
        THROW 51831, 'Debe indicar el motivo de la devolución.', 1;
    END

    DECLARE @VentaID INT, @ProductoID INT, @CantidadVendida DECIMAL(9, 2), @Precio DECIMAL(12, 2), @DescuentoLinea DECIMAL(12, 2);

    SELECT @VentaID = d.VentaID,
           @ProductoID = d.ProductoID,
           @CantidadVendida = d.Cantidad,
           @Precio = d.PrecioUnitario,
           @DescuentoLinea = d.Descuentos
    FROM dbo.DetallesVentas d
    WHERE d.DetalleVentaID = @DetalleVentaID;

    IF @VentaID IS NULL
    BEGIN
        THROW 51832, 'La línea de venta indicada no existe.', 1;
    END

    /*
     * Criterio 2, con su literal. **Hoy no se puede disparar** desde la pantalla, que manda la línea
     * completa; queda implementado para el día que exista `DevolucionesVentas.Cantidad`.
     */
    IF @Cantidad IS NOT NULL AND @Cantidad > @CantidadVendida
    BEGIN
        THROW 51833, 'La cantidad devuelta no puede superar la vendida.', 1;
    END

    IF @Cantidad IS NOT NULL AND @Cantidad <= 0
    BEGIN
        THROW 51834, 'La cantidad devuelta debe ser mayor que cero.', 1;
    END

    /* Criterio 4 — no sobre una venta anulada. La mercadería ya volvió con la anulación. */
    DECLARE @EstadoVenta VARCHAR(100) =
        (SELECT LOWER(e.Nombre) FROM dbo.Ventas v
         LEFT JOIN dbo.EstadosVentas e ON e.EstadoVentaID = v.EstadoVentaID
         WHERE v.VentaID = @VentaID);

    IF @EstadoVenta = N'anulada'
    BEGIN
        THROW 51835, 'No se puede registrar una devolución sobre una venta anulada.', 1;
    END

    DECLARE @Codigo VARCHAR(20) = (SELECT CodigoVenta FROM dbo.Ventas WHERE VentaID = @VentaID);
    DECLARE @Bodega INT = ISNULL(@BodegaID, (SELECT BodegaID FROM dbo.Productos WHERE ProductoID = @ProductoID));

    IF @Bodega IS NULL
    BEGIN
        THROW 51836, 'El producto no tiene bodega asignada: indique la bodega de entrada.', 1;
    END

    DECLARE @TipoDevolucion INT =
        (SELECT TOP 1 TipoMovInventarioID FROM dbo.TiposMovimientosInventario
         WHERE LOWER(Nombre) = N'devolución de cliente' AND Estado = 1 ORDER BY TipoMovInventarioID);

    IF @TipoDevolucion IS NULL
    BEGIN
        THROW 51837, 'Falta el tipo de movimiento ''Devolución de cliente'' en el catálogo.', 1;
    END

    /* La factura de la venta, si existe (criterio 5). */
    DECLARE @FacturaID INT = (SELECT TOP 1 FacturaID FROM dbo.Facturas WHERE VentaID = @VentaID ORDER BY FacturaID);

    BEGIN TRANSACTION;

    BEGIN TRY
        /*
         * **El candado del duplicado.** La `PK` propia no impide devolver dos veces la misma línea, y
         * sin cantidad eso devolvería al inventario dos veces lo mismo.
         */
        IF EXISTS (SELECT 1 FROM dbo.DevolucionesVentas WITH (UPDLOCK, HOLDLOCK) WHERE DetalleVentaID = @DetalleVentaID)
        BEGIN
            THROW 51838, 'Esta línea de la venta ya tiene una devolución registrada.', 1;
        END

        IF @FacturaID IS NOT NULL
        BEGIN
            DECLARE @EstadoFacturaID VARCHAR(100) =
                (SELECT LOWER(e.Nombre) FROM dbo.Facturas f
                 LEFT JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
                 WHERE f.FacturaID = @FacturaID);

            /*
             * §2.c — con la factura pagada, bajar el saldo lo dejaría **negativo**. Eso es una
             * devolución de dinero, no un ajuste de saldo, y el esquema no tiene notas de crédito.
             * Se remite a la anulación de factura (#110), igual que el criterio 4 del #104.
             */
            IF @EstadoFacturaID = N'pagada'
            BEGIN
                THROW 51839, 'La factura de esta venta ya está pagada: la devolución debe tramitarse anulando la factura.', 1;
            END
        END

        INSERT INTO dbo.DevolucionesVentas (DetalleVentaID, Motivo, Fecha, UsuarioID)
        VALUES (@DetalleVentaID, @Motivo, SYSUTCDATETIME(), @UsuarioID);

        /*
         * Criterio 3 — **el aumento lo hace el procedimiento del inventario.** Es el cuarto módulo que
         * quisiera escribir existencias a mano y la respuesta sigue siendo la misma: se delega.
         *
         * `DocumentoReferencia` es el código de la venta, para que el kardex del #92 muestre la salida
         * y la devolución juntas.
         */
        EXEC dbo.sp_MovimientosInventario_Insertar
                @ProductoID          = @ProductoID,
                @BodegaID            = @Bodega,
                @TipoMovInventarioID = @TipoDevolucion,
                @Cantidad            = @CantidadVendida,
                @UsuarioID           = @UsuarioID,
                @DocumentoReferencia = @Codigo,
                @Observaciones       = 'Entrada por devolución de venta.';

        /*
         * Criterio 5 — **sólo `SaldoPendiente`, con piso en cero.** `Total` no se toca: bajar el total
         * de una factura emitida es delicado contablemente.
         */
        IF @FacturaID IS NOT NULL
        BEGIN
            DECLARE @Devuelto DECIMAL(12, 2) = (@CantidadVendida * @Precio) - ISNULL(@DescuentoLinea, 0);

            /*
             * **El total baja acá; el saldo y el estado los escribe el #107.**
             *
             * Éste es el único caso del proyecto en que el total de una factura se mueve, y se hace
             * porque la devolución cambia lo que se debe cobrar. `sp_Facturas_ActualizarEstadoYSaldo`
             * rearma el saldo desde los pagos, así que un abono previo no se pierde y el estado queda
             * consistente con lo pagado.
             *
             * **`Subtotal` baja junto con `Total`, no sólo éste.** `CH_Facturas_TotalCalculado` exige
             * `Total = Subtotal + Impuestos - Descuentos`; tocar sólo `Total` (como hacía antes)
             * rompe ese `CHECK` con un 547 crudo en cualquier devolución sobre una factura ya emitida
             * —no es un caso hipotético, es el primero que se probó de punta a punta—. `Impuestos` y
             * `Descuentos` no se tocan: repartir el impuesto exacto de la línea devuelta exigiría saber
             * qué porción de `Impuestos` corresponde a ese producto, y la factura no lo guarda por
             * línea; se deja como una simplificación, igual que ya declara el comentario de arriba
             * sobre por qué el total es "delicado".
             */
            DECLARE @SubtotalNuevo DECIMAL(12, 2) = (
                SELECT CASE WHEN Subtotal - @Devuelto < 0 THEN 0 ELSE Subtotal - @Devuelto END
                FROM dbo.Facturas WHERE FacturaID = @FacturaID
            );
            DECLARE @TotalNuevo DECIMAL(12, 2) = @SubtotalNuevo + (SELECT Impuestos - Descuentos FROM dbo.Facturas WHERE FacturaID = @FacturaID);

            /*
             * **`SaldoPendiente` también se topa acá, en la misma sentencia.** `CH_Facturas_SaldoPendiente`
             * exige `SaldoPendiente <= Total`: si el `Total` baja por debajo del saldo que ya tenía
             * (factura sin pagos, o con un abono menor a lo devuelto), dejar `SaldoPendiente` como
             * estaba rompe el mismo `CHECK` en esta misma sentencia, antes de que
             * `sp_Facturas_ActualizarEstadoYSaldo` (que corre después) llegue a corregirlo.
             */
            UPDATE dbo.Facturas
            SET Subtotal = @SubtotalNuevo,
                Total = @TotalNuevo,
                SaldoPendiente = CASE WHEN SaldoPendiente > @TotalNuevo THEN @TotalNuevo ELSE SaldoPendiente END
            WHERE FacturaID = @FacturaID;

            EXEC dbo.sp_Facturas_ActualizarEstadoYSaldo @FacturaID = @FacturaID;
        END

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        THROW;
    END CATCH

    EXEC dbo.sp_Ventas_Listar @VentaID = @VentaID;
END;
GO

/* ------------------------------------------------------------
   sp_DevolucionesVentas_ListarPorVenta  (#103)

   Lo que la pantalla necesita para saber **qué líneas ya se
   devolvieron** y no ofrecerlas otra vez.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_DevolucionesVentas_ListarPorVenta', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_DevolucionesVentas_ListarPorVenta;
GO

CREATE PROCEDURE dbo.sp_DevolucionesVentas_ListarPorVenta
    @VentaID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        dv.DevolucionVentaID,
        dv.DetalleVentaID,
        d.ProductoID,
        Producto = p.Nombre,
        /* La cantidad **de la línea**: la tabla de devoluciones no tiene la suya (ver el encabezado). */
        Cantidad = d.Cantidad,
        d.PrecioUnitario,
        dv.Motivo,
        dv.Fecha,
        dv.UsuarioID,
        Usuario = ISNULL(em.Nombre, u.NombreUsuario)
    FROM dbo.DevolucionesVentas dv
    INNER JOIN dbo.DetallesVentas d ON d.DetalleVentaID = dv.DetalleVentaID
    INNER JOIN dbo.Productos p ON p.ProductoID = d.ProductoID
    LEFT  JOIN dbo.Usuarios u ON u.UsuarioID = dv.UsuarioID
    LEFT  JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    WHERE d.VentaID = @VentaID
    ORDER BY dv.DevolucionVentaID;
END;
GO

/* ============================================================
   #104 — Anular venta con autorización
   ============================================================

   Es el hermano del #99 y comparte casi todo su molde. Lo que cambia
   es el sentido del movimiento y dos reglas propias.

   ------------------------------------------------------------
   EL MOTIVO VIVE **SÓLO** EN LA BITÁCORA
   ------------------------------------------------------------

   Medido: `Ventas` **no tiene `MotivoAnulacion`, ni `FechaAnulacion`,
   ni `UsuarioAnulaID`**.

   El criterio 5 pide que el motivo quede en la bitácora, así que el
   requisito **se cumple** — pero con dos consecuencias:

   1. **La bitácora acá es obligatoria y transaccional**, no
      best-effort: si el dato no vive en ningún otro lado, la bitácora
      falla junto con la operación (la regla del #79 y del #77). La
      escribe el servicio dentro de `dataSource.transaction`.
   2. **El criterio 4 del #105** —«mostrar la venta anulada con su
      motivo»— **tiene que leerlo de `Bitacoras`**, porque no hay otra
      fuente. Está resuelto en `sp_Ventas_ObtenerMotivoAnulacion`.

   Petición anotada: las tres columnas en `Ventas`. Es la misma que el
   #99 hizo para `Compras`: si se concede una, se conceden las dos.

   ------------------------------------------------------------
   UNA VENTA CON DEVOLUCIONES NO SE ANULA
   ------------------------------------------------------------

   §2.c pide elegir una salida y escribirla. **Se eligió rechazar.**

   Si la venta ya tuvo devoluciones (#103), esas líneas **ya volvieron
   al inventario**. Anular y devolver todo otra vez **duplicaría la
   existencia** — el defecto más probable de este tiquete.

   Descontar lo ya devuelto sería la otra salida, pero deja una
   anulación parcial que ningún criterio describe y que nadie puede
   auditar después. Rechazar es explicable: «esta venta ya tiene
   devoluciones, tramitala por ahí».
   ============================================================ */
IF OBJECT_ID('dbo.sp_Ventas_Anular', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Ventas_Anular;
GO

CREATE PROCEDURE dbo.sp_Ventas_Anular
    @VentaID   INT,
    @UsuarioID INT,
    /** Criterio 2: **obligatorio**. Va a la bitácora — `Ventas` no tiene columna de motivo. */
    @Motivo    VARCHAR(300)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Motivo = NULLIF(LTRIM(RTRIM(ISNULL(@Motivo, ''))), '');

    IF @Motivo IS NULL
    BEGIN
        THROW 51841, 'Debe indicar el motivo de la anulación.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Ventas WHERE VentaID = @VentaID)
    BEGIN
        THROW 51811, 'La venta indicada no existe.', 1;
    END

    DECLARE @Anulada INT =
        (SELECT TOP 1 EstadoVentaID FROM dbo.EstadosVentas
         WHERE LOWER(Nombre) = N'anulada' AND Estado = 1 ORDER BY EstadoVentaID);

    IF @Anulada IS NULL
    BEGIN
        THROW 51810, 'Falta el estado ''Anulada'' en el catálogo. Aplique sql/procedimientos/ventas.sql.', 1;
    END

    DECLARE @Codigo VARCHAR(20) = (SELECT CodigoVenta FROM dbo.Ventas WHERE VentaID = @VentaID);

    /* §2.c — con devoluciones registradas, la mercadería ya volvió: anular la duplicaría. */
    IF EXISTS (SELECT 1 FROM dbo.DevolucionesVentas dv
               INNER JOIN dbo.DetallesVentas d ON d.DetalleVentaID = dv.DetalleVentaID
               WHERE d.VentaID = @VentaID)
    BEGIN
        THROW 51842, 'Esta venta tiene devoluciones registradas: no se puede anular sin duplicar la existencia.', 1;
    END

    /*
     * Criterio 4 — **la factura pagada bloquea.** Se mira el saldo **y** el estado: el saldo es el dato
     * duro y el estado es lo que la pantalla muestra; si difieren, cualquiera de los dos alcanza para
     * frenar. Anular una venta ya cobrada es una devolución de dinero, no una anulación.
     */
    IF EXISTS (SELECT 1 FROM dbo.Facturas f
               LEFT JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
               WHERE f.VentaID = @VentaID
                 AND (ISNULL(f.SaldoPendiente, 0) <= 0 OR LOWER(e.Nombre) = N'pagada'))
    BEGIN
        THROW 51843, 'La factura de esta venta ya está pagada: debe anularse la factura.', 1;
    END

    DECLARE @TipoDevolucion INT =
        (SELECT TOP 1 TipoMovInventarioID FROM dbo.TiposMovimientosInventario
         WHERE LOWER(Nombre) = N'devolución de cliente' AND Estado = 1 ORDER BY TipoMovInventarioID);

    IF @TipoDevolucion IS NULL
    BEGIN
        THROW 51837, 'Falta el tipo de movimiento ''Devolución de cliente'' en el catálogo.', 1;
    END

    /* Las líneas a reponer, con **la bodega por la que salieron**, leída del propio movimiento. */
    DECLARE @Lineas TABLE (ProductoID INT, Cantidad DECIMAL(9, 2), BodegaID INT);

    INSERT INTO @Lineas (ProductoID, Cantidad, BodegaID)
    SELECT mi.ProductoID, SUM(mi.Cantidad), mi.BodegaID
    FROM dbo.MovimientosInventario mi
    INNER JOIN dbo.TiposMovimientosInventario t ON t.TipoMovInventarioID = mi.TipoMovInventarioID
    WHERE mi.DocumentoReferencia = @Codigo
      AND LOWER(t.Nombre) = N'venta'
    GROUP BY mi.ProductoID, mi.BodegaID;

    DECLARE @ProductoID INT, @Cantidad DECIMAL(9, 2), @Bodega INT;

    BEGIN TRANSACTION;

    BEGIN TRY
        /* Candado optimista: dos anulaciones simultáneas, una gana, y el inventario sube una sola vez. */
        UPDATE dbo.Ventas
        SET EstadoVentaID = @Anulada
        WHERE VentaID = @VentaID AND EstadoVentaID <> @Anulada;

        IF @@ROWCOUNT = 0
        BEGIN
            THROW 51844, 'La venta ya fue anulada.', 1;
        END

        DECLARE reversas CURSOR LOCAL FAST_FORWARD FOR
            SELECT ProductoID, Cantidad, BodegaID FROM @Lineas ORDER BY ProductoID;

        OPEN reversas;
        FETCH NEXT FROM reversas INTO @ProductoID, @Cantidad, @Bodega;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            /*
             * Criterio 3 — **movimiento contrario, no borrado.** El original queda: el kardex del #92
             * tiene que poder mostrar que salió y que volvió.
             */
            EXEC dbo.sp_MovimientosInventario_Insertar
                    @ProductoID          = @ProductoID,
                    @BodegaID            = @Bodega,
                    @TipoMovInventarioID = @TipoDevolucion,
                    @Cantidad            = @Cantidad,
                    @UsuarioID           = @UsuarioID,
                    @DocumentoReferencia = @Codigo,
                    @Observaciones       = 'Entrada por anulación de venta.';

            FETCH NEXT FROM reversas INTO @ProductoID, @Cantidad, @Bodega;
        END

        CLOSE reversas;
        DEALLOCATE reversas;

        /*
         * Si la venta tenía factura **no pagada**, se anula con ella: dejar viva una factura de una
         * venta anulada es dejar una deuda que nadie va a cobrar.
         */
        /*
         * #107 — la anulación de la factura **se delega**: `Anulada` es una decisión, no una
         * consecuencia del saldo, y por eso viaja como `@EstadoForzado`.
         */
        DECLARE @FacturaDeLaVenta INT = (SELECT TOP 1 FacturaID FROM dbo.Facturas WHERE VentaID = @VentaID ORDER BY FacturaID);

        IF @FacturaDeLaVenta IS NOT NULL
        BEGIN
            EXEC dbo.sp_Facturas_ActualizarEstadoYSaldo
                    @FacturaID     = @FacturaDeLaVenta,
                    @EstadoForzado = 'Anulada';
        END

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        THROW;
    END CATCH

    EXEC dbo.sp_Ventas_Listar @VentaID = @VentaID;
END;
GO

/* ------------------------------------------------------------
   sp_Ventas_ObtenerMotivoAnulacion  (#104 §2.b, y el criterio 4 del #105)

   **La bitácora es la única fuente del motivo**, porque `Ventas` no
   tiene la columna. El #105 necesita mostrarlo, así que la lectura vive
   acá y no se reescribe allá.

   Se busca por `TablaAfectada` + `RegistroAfectadoID` + la acción, que
   es lo que identifica el evento sin depender del texto libre.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Ventas_ObtenerMotivoAnulacion', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Ventas_ObtenerMotivoAnulacion;
GO

CREATE PROCEDURE dbo.sp_Ventas_ObtenerMotivoAnulacion
    @VentaID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP 1
        b.BitacoraID,
        b.UsuarioID,
        Usuario = ISNULL(em.Nombre, u.NombreUsuario),
        b.FechaHora,
        b.Descripcion,
        /* El motivo tal cual lo escribió el usuario, guardado aparte del texto de la descripción. */
        Motivo = JSON_VALUE(b.ValoresNuevos, '$.motivo')
    FROM dbo.Bitacoras b
    LEFT JOIN dbo.Usuarios u ON u.UsuarioID = b.UsuarioID
    LEFT JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    WHERE b.Modulo = 'ventas'
      AND b.TablaAfectada = 'Ventas'
      AND b.RegistroAfectadoID = @VentaID
      AND b.Accion = 'Anulación de venta'
    ORDER BY b.BitacoraID DESC;
END;
GO

/* ------------------------------------------------------------
   sp_Ventas_Obtener  (#105, criterios 3 y 6)

   **Delega en `_Listar`**, como el `_Obtener` del #72 y del #100: dos
   consultas con las mismas columnas se desincronizan en cuanto alguien
   agregue un campo a una sola de las dos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Ventas_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Ventas_Obtener;
GO

CREATE PROCEDURE dbo.sp_Ventas_Obtener
    @VentaID INT
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_Ventas_Listar @VentaID = @VentaID;
END;
GO
