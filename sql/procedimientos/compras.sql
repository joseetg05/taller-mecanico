/* QUOTED_IDENTIFIER ON: hosting tiene indices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesion ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con indice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Compras — procedimientos del #97 (y base del #98 al #100)
   ============================================================

   Abre el módulo de compras y es **el primer documento del proyecto
   que suma dinero hacia afuera**. Los otros tres dependen de él:
   confirmar (#98), anular (#99) y consultar (#100).

   **Rango de códigos: `517xx`**, el siguiente libre después de
   proveedores (`516xx`). Confirmado contra `docs/GUIA-TECNICA.md` §4.3
   y T3 de `docs/DUDAS-66-90.md`.

   ------------------------------------------------------------
   LA FORMA DE PAGO NO ESTÁ EN `Compras`
   ------------------------------------------------------------

   Medido: `Compras` **no tiene `FormaPagoID`** —a diferencia de
   `Ventas`, que sí—. Lo que hay es `PagosCompras`, con `FormaPagoID`
   **por pago**.

   Y eso es mejor, no peor: una compra a crédito se paga en varios
   abonos, cada uno con su forma y su número de referencia. Una sola
   columna en la cabecera no podría representarlo.

   Así que el criterio 1 se resuelve con `PagosCompras`:

     - **Contado**  -> la compra y su primer pago por el total, en la
                       misma transacción. `SaldoPendiente = 0`.
     - **Crédito**  -> la compra sin ningún pago.
                       `SaldoPendiente = Total`.
     - **Parcial**  -> la compra y un pago por lo abonado.
                       `SaldoPendiente = Total - abonado`.

   ------------------------------------------------------------
   LA MODALIDAD NO SE GUARDA: SE DERIVA DEL SALDO
   ------------------------------------------------------------

   No hay columna `Modalidad`, y no hace falta pedirla. Sin pagos y
   saldo igual al total es crédito; saldo cero, contado; en medio,
   parcial.

   Guardarla como texto sería peor: el día que alguien registre un
   abono, la etiqueta quedaría mintiendo.

   ------------------------------------------------------------
   EL COSTO SE COPIA A LA LÍNEA
   ------------------------------------------------------------

   `DetallesCompras.CostoUnitario` es el costo **de esa compra**. Es la
   misma regla que el #68 §2.b y el #79 criterio 4 fijaron para los
   precios de venta: **copiar, no referenciar**.

   `ProductosXProveedores.PrecioCompra` es sólo una **sugerencia** que
   la pantalla ofrece. Cambiarlo después **no mueve ninguna compra
   histórica**, y eso se verifica, no se asume.

   ------------------------------------------------------------
   ESTE TIQUETE NO TOCA EL INVENTARIO
   ------------------------------------------------------------

   La compra nace **pendiente de confirmación** y **no mueve
   existencias**. Eso es el #98, y mezclarlo rompería su criterio 3.
   `ExistenciasProductos` sigue teniendo **un solo escritor**:
   `sp_MovimientosInventario_Insertar`.
   ============================================================ */

/* ------------------------------------------------------------
   Las dos semillas  (#97, §2.d)

   `EstadosCompras` y `FormasPago` están **vacías**.

   Los tres estados son los que usan el #98 y el #99, así que se
   siembran acá una sola vez.

   `FormasPago` **la comparten ventas (#101), facturación y pagos
   (#111)**. Se siembra con `NOT EXISTS` y con los cuatro nombres
   mínimos razonables. **Quien llegue después tiene que reusar estos
   nombres**, no sembrar los suyos: dos grafías de «Transferencia»
   dejarían los reportes de pagos partidos en dos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Compras_SembrarCatalogos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Compras_SembrarCatalogos;
GO

CREATE PROCEDURE dbo.sp_Compras_SembrarCatalogos
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.EstadosCompras (Codigo, Nombre, Estado)
    SELECT e.Codigo, e.Nombre, 1
    FROM (VALUES
            ('PENDIENTE_DE_CONFIRMACION', 'Pendiente de confirmación'),
            ('CONFIRMADA', 'Confirmada'),
            ('ANULADA', 'Anulada')
         ) AS e(Codigo, Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosCompras x WHERE LOWER(x.Nombre) = LOWER(e.Nombre));

    /* Compartida. Ver el comentario de arriba antes de agregar una quinta. */
    INSERT INTO dbo.FormasPago (Nombre, Estado)
    SELECT f.Nombre, 1
    FROM (VALUES
            ('Efectivo'),
            ('Transferencia'),
            ('Tarjeta'),
            ('Cheque')
         ) AS f(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.FormasPago x WHERE LOWER(x.Nombre) = LOWER(f.Nombre));

    SELECT EstadoCompraID, Nombre, Estado FROM dbo.EstadosCompras ORDER BY EstadoCompraID;
END;
GO

EXEC dbo.sp_Compras_SembrarCatalogos;
GO

/* ------------------------------------------------------------
   Los permisos del módulo  (#97, §4)

   Medido: **`compras/consultar` y `compras/registrar` ya existen** y
   están asignadas (3 y 2 roles). No se crean de nuevo.

   `compras/anular` **la crea el #99**, que es su dueño: crearla acá la
   dejaría sin uso y sin criterio que la justifique.
   ------------------------------------------------------------ */

/* ------------------------------------------------------------
   sp_Compras_ListarEstados  (#97, §11.5 de la guía)

   Los ids del catálogo **salen del servidor**. Dos pantallas mandaron
   ids tomados de una constante del front y consultaron otro estado, y
   la lista salía vacía **sin ningún error** (§11.5).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Compras_ListarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Compras_ListarEstados;
GO

CREATE PROCEDURE dbo.sp_Compras_ListarEstados
AS
BEGIN
    SET NOCOUNT ON;

    SELECT EstadoCompraID, Nombre, Estado
    FROM dbo.EstadosCompras
    WHERE Estado = 1
    ORDER BY EstadoCompraID;
END;
GO

/* ------------------------------------------------------------
   sp_FormasPago_Listar  (#97, compartido)

   Vive acá porque este tiquete estrena el catálogo, pero **lo usan
   también las ventas (#101) y los pagos (#111)**. Si alguno lo
   necesita distinto, que lo extienda; no que escriba el suyo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_FormasPago_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_FormasPago_Listar;
GO

CREATE PROCEDURE dbo.sp_FormasPago_Listar
AS
BEGIN
    SET NOCOUNT ON;

    SELECT FormaPagoID, Nombre, Estado
    FROM dbo.FormasPago
    WHERE Estado = 1
    ORDER BY FormaPagoID;
END;
GO

/* ------------------------------------------------------------
   sp_Compras_Listar  (#97, y base del #100)

   `@CompraID` opcional para que el detalle **delegue** en la misma
   lectura. Las líneas y los pagos viajan como JSON: el driver entrega
   sólo el primer recordset (§5.5).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Compras_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Compras_Listar;
GO

CREATE PROCEDURE dbo.sp_Compras_Listar
    @CompraID       INT = NULL,
    /* #100 — los filtros del criterio 2. Todos opcionales: con `NULL` no filtran. */
    @ProveedorID    INT = NULL,
    @EstadoCompraID INT = NULL,
    /** Días **del taller**, no instantes: el borde se traduce acá (§11.3). */
    @Desde          DATETIME2 = NULL,
    @Hasta          DATETIME2 = NULL,
    @SoloConSaldo   BIT = 0,
    @Pagina         INT = 1,
    @TamanioPagina  INT = 25
AS
BEGIN
    SET NOCOUNT ON;

    /*
     * #100. **Devuelve filas, no un envoltorio**, a propósito: `_Insertar`, `_Confirmar` y `_Anular`
     * lo llaman con `@CompraID` para devolver la compra que acaban de escribir, y un envoltorio los
     * obligaría a desenvolverla. El total de la paginación viaja como **columna** —`TotalRegistros`,
     * con `COUNT(*) OVER()`— que es lo mismo sin cambiar la forma.
     */
    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
                                       ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    /* `Hasta` inclusivo, con la convención del #64, #72, #87, #92 y #96. */
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
                                       ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    DECLARE @Pag INT = CASE WHEN ISNULL(@Pagina, 1) < 1 THEN 1 ELSE @Pagina END;
    DECLARE @Tam INT = CASE WHEN ISNULL(@TamanioPagina, 25) < 1 THEN 25 ELSE @TamanioPagina END;

    /* El id de `Anulada`, para la marca del criterio 4: una anulada con saldo no se destaca. */
    DECLARE @Anulada INT =
        (SELECT TOP 1 EstadoCompraID FROM dbo.EstadosCompras
         WHERE LOWER(Nombre) = N'anulada' ORDER BY EstadoCompraID);

    SELECT
        c.CompraID,
        c.CodigoCompra,
        c.ProveedorID,
        Proveedor = p.RazonSocial,
        c.NumFacturaProveedor,
        c.Fecha,
        c.Subtotal,
        c.Impuestos,
        c.Descuentos,
        c.Total,
        c.SaldoPendiente,
        c.EstadoCompraID,
        Estado = e.Nombre,
        c.UsuarioID,
        Usuario = ISNULL(em.Nombre, u.NombreUsuario),
        /*
         * **La modalidad es derivada, no almacenada** (§2.b). Se calcula acá y no en el front para
         * que la API, la pantalla y cualquier otro cliente digan lo mismo.
         */
        Modalidad = CASE
            WHEN ISNULL(c.SaldoPendiente, 0) <= 0 THEN 'contado'
            WHEN ISNULL(c.SaldoPendiente, 0) >= c.Total THEN 'credito'
            ELSE 'parcial'
        END,
        /*
         * #100 §2.a — el total pagado **lo suma el procedimiento**, aunque `Total - SaldoPendiente` dé
         * lo mismo. Tenerlos al lado permite ver **si cuadran**, y si no cuadran hay un problema que
         * alguien va a querer ver. Es el mismo espíritu del criterio 3 del #92.
         */
        TotalPagado = ISNULL((SELECT SUM(pg.Monto) FROM dbo.PagosCompras pg WHERE pg.CompraID = c.CompraID), 0),
        /*
         * #100, criterio 4 — **la bandera la calcula la base**, para que la lista y cualquier filtro
         * futuro usen la misma definición.
         *
         * Una compra **anulada** con saldo **no se destaca**: nadie va a pagarla. Es el mismo criterio
         * con el que el #72 excluye los estados cerrados del cálculo de «atrasada».
         *
         * Y ojo: esto **no es «vencida»** —ése es el criterio 4 del #96 y necesita una columna que no
         * existe—. Acá es sólo `SaldoPendiente > 0`.
         */
        TieneSaldo = CASE WHEN ISNULL(c.SaldoPendiente, 0) > 0 AND (@Anulada IS NULL OR c.EstadoCompraID <> @Anulada)
                          THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END,
        TotalRegistros = COUNT(*) OVER(),
        Lineas = ISNULL((
            SELECT
                d.DetalleCompraID,
                d.ProductoID,
                Producto = pr.Nombre,
                CodigoInterno = pr.CodigoInterno,
                d.Cantidad,
                d.CostoUnitario,
                Importe = d.Cantidad * d.CostoUnitario
            FROM dbo.DetallesCompras d
            INNER JOIN dbo.Productos pr ON pr.ProductoID = d.ProductoID
            WHERE d.CompraID = c.CompraID
            ORDER BY d.DetalleCompraID
            FOR JSON PATH
        ), '[]'),
        Pagos = ISNULL((
            SELECT
                pg.PagoCompraID,
                pg.Monto,
                pg.FormaPagoID,
                FormaPago = fp.Nombre,
                pg.NumeroReferencia,
                pg.FechaHora,
                pg.Observaciones
            FROM dbo.PagosCompras pg
            LEFT JOIN dbo.FormasPago fp ON fp.FormaPagoID = pg.FormaPagoID
            WHERE pg.CompraID = c.CompraID
            ORDER BY pg.PagoCompraID
            FOR JSON PATH
        ), '[]')
    FROM dbo.Compras c
    INNER JOIN dbo.Proveedores p ON p.ProveedorID = c.ProveedorID
    /* `LEFT JOIN` por la misma razón del #96: una compra no puede desaparecer por su estado. */
    LEFT  JOIN dbo.EstadosCompras e ON e.EstadoCompraID = c.EstadoCompraID
    LEFT  JOIN dbo.Usuarios u ON u.UsuarioID = c.UsuarioID
    LEFT  JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    WHERE (@CompraID       IS NULL OR c.CompraID       = @CompraID)
      AND (@ProveedorID    IS NULL OR c.ProveedorID    = @ProveedorID)
      AND (@EstadoCompraID IS NULL OR c.EstadoCompraID = @EstadoCompraID)
      AND (@DesdeUtc       IS NULL OR c.Fecha >= @DesdeUtc)
      AND (@HastaUtc       IS NULL OR c.Fecha <  @HastaUtc)
      /*
       * **La misma definición que `TieneSaldo`**, anuladas excluidas. Si el filtro dijera sólo
       * `SaldoPendiente > 0`, «ver sólo con saldo» traería compras que la lista **no marca** como
       * pendientes, y la pantalla se contradiría a sí misma.
       */
      AND (ISNULL(@SoloConSaldo, 0) = 0
           OR (ISNULL(c.SaldoPendiente, 0) > 0 AND (@Anulada IS NULL OR c.EstadoCompraID <> @Anulada)))
    /* La más reciente primero: al revés del #96, porque acá se busca «la última compra», no la deuda vieja. */
    ORDER BY c.Fecha DESC, c.CompraID DESC
    OFFSET ((@Pag - 1) * @Tam) ROWS FETCH NEXT @Tam ROWS ONLY;
END;
GO

/* ------------------------------------------------------------
   sp_Compras_Insertar  (#97, criterios 1 al 6)

   **Una sola transacción** para cabecera, líneas y pago inicial. Si
   algo falla, `ROLLBACK` completo: una compra con la mitad de sus
   líneas es peor que ninguna compra.

   ------------------------------------------------------------
   EL CONSECUTIVO
   ------------------------------------------------------------

   `CodigoCompra varchar(20)` y **sin índice único** (medido). Se
   genera **dentro** del procedimiento con `WITH (UPDLOCK, HOLDLOCK)`,
   formato `COM-<año>-<4 dígitos>`, con la lección del #65: sin el
   candado, dos usuarios registrando a la vez sacan el mismo número.

   Petición de esquema anotada: índice único sobre `CodigoCompra`. El
   candado lo mitiga, no lo garantiza.

   ------------------------------------------------------------
   LOS TOTALES
   ------------------------------------------------------------

   `@Impuestos` y `@Descuentos` llegan como **porcentaje** —es lo que
   la pantalla pide— y el procedimiento calcula los montos. Que el
   cálculo viva acá y no en el front es lo que evita el defecto que el
   #43, el #47 y el #72 pagaron: el mismo número sumado en dos lugares.

       Subtotal   = suma de cantidad * costo
       Descuentos = Subtotal * (@Descuentos / 100)
       Impuestos  = (Subtotal - Descuentos) * (@Impuestos / 100)
       Total      = Subtotal - Descuentos + Impuestos

   El descuento se aplica **antes** del impuesto: es como se factura,
   y al revés cobraría impuesto sobre plata que no se pagó.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Compras_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Compras_Insertar;
GO

CREATE PROCEDURE dbo.sp_Compras_Insertar
    @ProveedorID         INT,
    @UsuarioID           INT,
    /** Las líneas como JSON, **no en N llamadas**: un fallo en la tercera dejaría dos guardadas (§5.4). */
    @Lineas              NVARCHAR(MAX),
    @NumFacturaProveedor VARCHAR(30)   = NULL,
    /** Ya normalizada a UTC por la API (`aUtc`). `NULL` = ahora. */
    @Fecha               DATETIME2     = NULL,
    /** **Porcentajes**, no montos. */
    @Impuestos           DECIMAL(9, 2) = 0,
    @Descuentos          DECIMAL(9, 2) = 0,
    /** `contado` | `credito` | `parcial`. */
    @Modalidad           VARCHAR(20)   = 'credito',
    @MontoAbonado        DECIMAL(12, 2) = NULL,
    @FormaPagoID         INT           = NULL,
    @NumeroReferencia    VARCHAR(50)   = NULL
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

        SET @NumFacturaProveedor = NULLIF(LTRIM(RTRIM(ISNULL(@NumFacturaProveedor, ''))), '');
        SET @NumeroReferencia    = NULLIF(LTRIM(RTRIM(ISNULL(@NumeroReferencia, ''))), '');
        SET @Modalidad           = LOWER(NULLIF(LTRIM(RTRIM(ISNULL(@Modalidad, ''))), ''));
        SET @Fecha               = ISNULL(@Fecha, SYSUTCDATETIME());
        SET @Impuestos           = ISNULL(@Impuestos, 0);
        SET @Descuentos          = ISNULL(@Descuentos, 0);

        /* Criterio 3, con el literal exacto. Regla **de aplicación**: un `curl` no pasa por el DTO. */
        IF @ProveedorID IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.Proveedores WHERE ProveedorID = @ProveedorID)
        BEGIN
            THROW 51701, 'Debe completar los campos obligatorios.', 1;
        END

        /* Las líneas, a una tabla, para poder validarlas y sumarlas sin recorrer el JSON tres veces. */
        DECLARE @Detalle TABLE (
            ProductoID    INT,
            Cantidad      DECIMAL(9, 2),
            CostoUnitario DECIMAL(12, 2)
        );

        IF @Lineas IS NOT NULL AND LTRIM(RTRIM(@Lineas)) <> ''
        BEGIN
            INSERT INTO @Detalle (ProductoID, Cantidad, CostoUnitario)
            SELECT j.ProductoID, j.Cantidad, j.CostoUnitario
            FROM OPENJSON(@Lineas)
            WITH (
                ProductoID    INT            '$.productoId',
                Cantidad      DECIMAL(9, 2)  '$.cantidad',
                CostoUnitario DECIMAL(12, 2) '$.costoUnitario'
            ) j;
        END

        /* Criterio 3: **al menos un producto**. */
        IF NOT EXISTS (SELECT 1 FROM @Detalle)
        BEGIN
            THROW 51701, 'Debe completar los campos obligatorios.', 1;
        END

        IF EXISTS (SELECT 1 FROM @Detalle WHERE ISNULL(Cantidad, 0) <= 0 OR ISNULL(CostoUnitario, -1) < 0)
        BEGIN
            THROW 51702, 'La cantidad debe ser mayor que cero y el costo no puede ser negativo.', 1;
        END

        /*
         * El producto inexistente se valida **antes** de insertar: la `FK` daría un 547 que el usuario
         * ve como 500, y con un `INNER JOIN` la línea desaparecería sin error (§11.6).
         */
        IF EXISTS (SELECT 1 FROM @Detalle d WHERE NOT EXISTS (SELECT 1 FROM dbo.Productos p WHERE p.ProductoID = d.ProductoID))
        BEGIN
            THROW 51703, 'Alguno de los productos indicados no existe.', 1;
        END

        /* Criterio 4 — los cuatro totales, calculados por la base. Ver el encabezado. */
        DECLARE @Subtotal        DECIMAL(12, 2) = (SELECT SUM(Cantidad * CostoUnitario) FROM @Detalle);
        DECLARE @MontoDescuentos DECIMAL(12, 2) = ROUND(@Subtotal * (@Descuentos / 100.0), 2);
        DECLARE @MontoImpuestos  DECIMAL(12, 2) = ROUND((@Subtotal - @MontoDescuentos) * (@Impuestos / 100.0), 2);
        DECLARE @Total           DECIMAL(12, 2) = @Subtotal - @MontoDescuentos + @MontoImpuestos;

        /* ---- La modalidad y el saldo (§2.a y §2.b) ---- */
        DECLARE @Abonado DECIMAL(12, 2) = 0;

        IF @Modalidad = 'contado'
        BEGIN
            SET @Abonado = @Total;
        END
        ELSE IF @Modalidad = 'parcial'
        BEGIN
            SET @Abonado = ISNULL(@MontoAbonado, 0);

            IF @Abonado <= 0
            BEGIN
                THROW 51704, 'El monto abonado debe ser mayor que cero.', 1;
            END

            /*
             * §2.b — la validación que el criterio no dice pero el negocio sí. Sin esto, un abono de
             * más dejaría `SaldoPendiente` **negativo** y el proveedor figuraría debiéndonos plata.
             */
            IF @Abonado > @Total
            BEGIN
                THROW 51705, 'El monto abonado no puede superar el total de la compra.', 1;
            END
        END
        ELSE IF @Modalidad <> 'credito'
        BEGIN
            THROW 51706, 'La modalidad de pago no es válida.', 1;
        END

        /* Con pago, la forma es obligatoria: `PagosCompras.FormaPagoID` es `NOT NULL`. */
        IF @Abonado > 0
        BEGIN
            IF @FormaPagoID IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.FormasPago WHERE FormaPagoID = @FormaPagoID AND Estado = 1)
            BEGIN
                THROW 51707, 'Debe indicar una forma de pago válida.', 1;
            END
        END

        /* ---- El estado inicial (criterio 5) ---- */
        DECLARE @EstadoInicial INT =
            (SELECT TOP 1 EstadoCompraID FROM dbo.EstadosCompras
             WHERE LOWER(Nombre) = N'pendiente de confirmación' AND Estado = 1
             ORDER BY EstadoCompraID);

        IF @EstadoInicial IS NULL
        BEGIN
            THROW 51708, 'Falta el estado ''Pendiente de confirmación'' en el catálogo. Aplique sql/procedimientos/compras.sql.', 1;
        END

        /* ---- El consecutivo, con candado (§2.e) ---- */
        DECLARE @Anio CHAR(4) = CAST(YEAR(@Fecha) AS CHAR(4));
        DECLARE @Prefijo VARCHAR(12) = CONCAT('COM-', @Anio, '-');

        /*
         * `UPDLOCK, HOLDLOCK`: sin esto, dos altas simultáneas leen el mismo máximo y **sacan el mismo
         * código**. Es la lección del #65 §2.d, y sigue siendo una mitigación —no una garantía— porque
         * la columna no tiene índice único.
         */
        DECLARE @Siguiente INT =
            ISNULL((SELECT MAX(CAST(RIGHT(c.CodigoCompra, 4) AS INT))
                    FROM dbo.Compras c WITH (UPDLOCK, HOLDLOCK)
                    WHERE c.CodigoCompra LIKE @Prefijo + '[0-9][0-9][0-9][0-9]'), 0) + 1;

        DECLARE @Codigo VARCHAR(20) = CONCAT(@Prefijo, RIGHT('0000' + CAST(@Siguiente AS VARCHAR(10)), 4));

        INSERT INTO dbo.Compras
            (CodigoCompra, ProveedorID, NumFacturaProveedor, Fecha, Subtotal, Impuestos, Descuentos, Total, SaldoPendiente, EstadoCompraID, UsuarioID)
        VALUES
            (@Codigo, @ProveedorID, @NumFacturaProveedor, @Fecha, @Subtotal, @MontoImpuestos, @MontoDescuentos, @Total, @Total - @Abonado, @EstadoInicial, @UsuarioID);

        DECLARE @CompraID INT = SCOPE_IDENTITY();

        /*
         * Criterio 4 — **el costo se copia**, no se referencia (§2.c). `ProductosXProveedores` es sólo
         * la sugerencia que la pantalla ofrece; cambiarla después no puede mover una compra histórica.
         */
        INSERT INTO dbo.DetallesCompras (CompraID, ProductoID, Cantidad, CostoUnitario)
        SELECT @CompraID, d.ProductoID, d.Cantidad, d.CostoUnitario
        FROM @Detalle d;

        /* El pago inicial, **en la misma transacción** que la compra (§2.a). */
        IF @Abonado > 0
        BEGIN
            INSERT INTO dbo.PagosCompras (CompraID, Monto, FormaPagoID, NumeroReferencia, FechaHora, UsuarioID, Observaciones)
            VALUES (@CompraID, @Abonado, @FormaPagoID, @NumeroReferencia, SYSUTCDATETIME(), @UsuarioID,
                    CASE WHEN @Modalidad = 'contado' THEN 'Pago de contado al registrar la compra.'
                         ELSE 'Abono inicial al registrar la compra.' END);
        END

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        EXEC dbo.sp_Compras_Listar @CompraID = @CompraID;
    END TRY
    BEGIN CATCH
        /* `ROLLBACK` **sólo si la transacción es de este procedimiento** (§2.a del #88). */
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
   sp_DetallesCompras_Insertar  (#97, criterio 6)

   El criterio 6 lo nombra, y existe para **agregar una línea a una
   compra que todavía no se confirmó**.

   **No duplica el cálculo de totales**: recalcula la cabecera con la
   misma fórmula, leyendo los porcentajes que ya están guardados. Si
   cada uno sumara por su cuenta, una compra editada terminaría con un
   total distinto del de sus líneas.

   Se rechaza sobre una compra confirmada o anulada: cambiar las líneas
   después de confirmar movería el inventario que el #98 ya escribió.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_DetallesCompras_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_DetallesCompras_Insertar;
GO

CREATE PROCEDURE dbo.sp_DetallesCompras_Insertar
    @CompraID      INT,
    @ProductoID    INT,
    @Cantidad      DECIMAL(9, 2),
    @CostoUnitario DECIMAL(12, 2)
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

        DECLARE @Estado VARCHAR(100) =
            (SELECT LOWER(e.Nombre) FROM dbo.Compras c
             LEFT JOIN dbo.EstadosCompras e ON e.EstadoCompraID = c.EstadoCompraID
             WHERE c.CompraID = @CompraID);

        IF @Estado IS NULL AND NOT EXISTS (SELECT 1 FROM dbo.Compras WHERE CompraID = @CompraID)
        BEGIN
            THROW 51709, 'La compra indicada no existe.', 1;
        END

        /* **409**: el dato está bien; lo que no admite la operación es el estado de la compra (§4.3). */
        IF @Estado <> N'pendiente de confirmación'
        BEGIN
            THROW 51710, 'Solo se pueden agregar líneas a una compra pendiente de confirmación.', 1;
        END

        IF ISNULL(@Cantidad, 0) <= 0 OR ISNULL(@CostoUnitario, -1) < 0
        BEGIN
            THROW 51702, 'La cantidad debe ser mayor que cero y el costo no puede ser negativo.', 1;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID)
        BEGIN
            THROW 51703, 'Alguno de los productos indicados no existe.', 1;
        END

        INSERT INTO dbo.DetallesCompras (CompraID, ProductoID, Cantidad, CostoUnitario)
        VALUES (@CompraID, @ProductoID, @Cantidad, @CostoUnitario);

        /*
         * Recalcular con **la misma fórmula** del alta. Los porcentajes se recuperan de los montos ya
         * guardados: la tabla no los almacena, así que se derivan del subtotal anterior. Si el subtotal
         * anterior era cero —imposible hoy, porque el alta exige una línea— se toman como cero.
         */
        DECLARE @SubtotalViejo DECIMAL(12, 2) = (SELECT Subtotal FROM dbo.Compras WHERE CompraID = @CompraID);
        DECLARE @DescViejo     DECIMAL(12, 2) = (SELECT Descuentos FROM dbo.Compras WHERE CompraID = @CompraID);
        DECLARE @ImpViejo      DECIMAL(12, 2) = (SELECT Impuestos FROM dbo.Compras WHERE CompraID = @CompraID);

        DECLARE @PctDesc DECIMAL(9, 4) = CASE WHEN ISNULL(@SubtotalViejo, 0) = 0 THEN 0
                                              ELSE (@DescViejo * 100.0) / @SubtotalViejo END;
        DECLARE @PctImp  DECIMAL(9, 4) = CASE WHEN ISNULL(@SubtotalViejo, 0) - ISNULL(@DescViejo, 0) = 0 THEN 0
                                              ELSE (@ImpViejo * 100.0) / (@SubtotalViejo - @DescViejo) END;

        DECLARE @Subtotal DECIMAL(12, 2) = (SELECT SUM(Cantidad * CostoUnitario) FROM dbo.DetallesCompras WHERE CompraID = @CompraID);
        DECLARE @Desc     DECIMAL(12, 2) = ROUND(@Subtotal * (@PctDesc / 100.0), 2);
        DECLARE @Imp      DECIMAL(12, 2) = ROUND((@Subtotal - @Desc) * (@PctImp / 100.0), 2);
        DECLARE @Total    DECIMAL(12, 2) = @Subtotal - @Desc + @Imp;

        DECLARE @Pagado DECIMAL(12, 2) =
            ISNULL((SELECT SUM(Monto) FROM dbo.PagosCompras WHERE CompraID = @CompraID), 0);

        UPDATE dbo.Compras
        SET Subtotal   = @Subtotal,
            Descuentos = @Desc,
            Impuestos  = @Imp,
            Total      = @Total,
            /* El saldo se recalcula contra lo **ya pagado**, o un abono previo se perdería. */
            SaldoPendiente = @Total - @Pagado
        WHERE CompraID = @CompraID;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        EXEC dbo.sp_Compras_Listar @CompraID = @CompraID;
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
   #98 — Confirmar compra y actualizar inventario
   ============================================================

   **El motor del inventario ya existe y no se reescribe.** Este
   procedimiento abre la transacción, recorre el detalle y **delega**
   cada línea en `sp_MovimientosInventario_Insertar`, que sigue siendo
   el único que escribe `ExistenciasProductos` — con su candado, su
   `MERGE`, su existencia anterior y posterior y su alerta de mínimo.

   Es el molde del #70 (`sp_OrdenesTrabajo_ConsumirRepuestos`), cursor
   incluido: el candado está **dentro** de `_Insertar`, así que hay que
   llamarlo una vez por producto. El `ROLLBACK` es uno solo: si la
   tercera línea falla, las dos primeras se deshacen **con sus
   movimientos**.

   ------------------------------------------------------------
   EL CRITERIO 3 SE RESUELVE POR ESTADO, NO POR MOVIMIENTOS
   ------------------------------------------------------------

   La tentación es mirar si ya hay movimientos con el código de la
   compra, como hace el #70 con las líneas ya consumidas. **No sirve
   acá**: una compra confirmada y después anulada (#99) tiene
   movimientos de los dos sentidos, y esa consulta la dejaría «sin
   confirmar» otra vez.

   Se resuelve con el **candado optimista** del #62 y del #66:

       UPDATE ... WHERE CompraID = @X AND EstadoCompraID = @Pendiente

   y si `@@ROWCOUNT = 0`, el literal. Dos usuarios confirmando a la
   vez: uno gana, el otro recibe «La compra ya fue confirmada.».

   El `UPDATE` va **antes** de mover el inventario a propósito: así el
   candado se toma primero y la segunda sesión ni siquiera empieza a
   sumar existencias.

   ------------------------------------------------------------
   LA BODEGA DE ENTRADA
   ------------------------------------------------------------

   `DetallesCompras` **no tiene `BodegaID`** (medido). La mercadería
   entra a la **bodega por omisión del producto** (`Productos.BodegaID`),
   con un `@BodegaID` opcional para que la pantalla pueda forzar otra.

   Petición anotada: `DetallesCompras.BodegaID`, que es donde el dato
   debería vivir — una compra puede repartirse entre bodegas y hoy no
   se puede expresar.

   ------------------------------------------------------------
   «EL COSTO DE REFERENCIA SI CORRESPONDE» (criterio 4)
   ------------------------------------------------------------

   El criterio no dice cuál ni cuándo. Se actualiza
   **`ProductosXProveedores.PrecioCompra` del proveedor de la compra**,
   y sólo cuando el costo pagado es distinto del guardado: la próxima
   compra a ese proveedor sugiere lo último que se pagó.

   **`Productos.PrecioVenta` no se toca.** Cambiar la tarifa al cliente
   porque subió el costo no lo pide ningún criterio, y si el negocio lo
   quisiera sería una regla de precios con margen, redondeo y
   autorización: otro tiquete.

   Si el #95 no asoció el producto a ese proveedor no hay fila que
   actualizar, así que se **crea** con el costo pagado (`MERGE`): la
   asociación se llena sola con el uso, que es mejor que quedar vacía.
   ============================================================ */
IF OBJECT_ID('dbo.sp_Compras_Confirmar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Compras_Confirmar;
GO

CREATE PROCEDURE dbo.sp_Compras_Confirmar
    @CompraID  INT,
    @UsuarioID INT,
    /** Opcional: con `NULL` cada línea entra a la bodega por omisión de su producto. */
    @BodegaID  INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Compras WHERE CompraID = @CompraID)
    BEGIN
        THROW 51709, 'La compra indicada no existe.', 1;
    END

    DECLARE @Pendiente INT =
        (SELECT TOP 1 EstadoCompraID FROM dbo.EstadosCompras
         WHERE LOWER(Nombre) = N'pendiente de confirmación' AND Estado = 1 ORDER BY EstadoCompraID);

    DECLARE @Confirmada INT =
        (SELECT TOP 1 EstadoCompraID FROM dbo.EstadosCompras
         WHERE LOWER(Nombre) = N'confirmada' AND Estado = 1 ORDER BY EstadoCompraID);

    IF @Pendiente IS NULL OR @Confirmada IS NULL
    BEGIN
        THROW 51708, 'Faltan estados de compra en el catálogo. Aplique sql/procedimientos/compras.sql.', 1;
    END

    DECLARE @Codigo VARCHAR(20) = (SELECT CodigoCompra FROM dbo.Compras WHERE CompraID = @CompraID);
    DECLARE @ProveedorID INT = (SELECT ProveedorID FROM dbo.Compras WHERE CompraID = @CompraID);

    /* El tipo **por nombre**: los ids son fijos por semilla y buscarlos así sobrevive a otro orden. */
    DECLARE @TipoCompra INT =
        (SELECT TOP 1 TipoMovInventarioID FROM dbo.TiposMovimientosInventario
         WHERE LOWER(Nombre) = N'compra' AND Estado = 1 ORDER BY TipoMovInventarioID);

    IF @TipoCompra IS NULL
    BEGIN
        THROW 51721, 'Falta el tipo de movimiento ''Compra'' en el catálogo.', 1;
    END

    /* Las líneas, con su bodega resuelta, **antes** de abrir la transacción. */
    DECLARE @Lineas TABLE (ProductoID INT, Cantidad DECIMAL(9, 2), CostoUnitario DECIMAL(12, 2), BodegaID INT);

    INSERT INTO @Lineas (ProductoID, Cantidad, CostoUnitario, BodegaID)
    SELECT d.ProductoID, SUM(d.Cantidad), MAX(d.CostoUnitario), ISNULL(@BodegaID, MAX(p.BodegaID))
    FROM dbo.DetallesCompras d
    INNER JOIN dbo.Productos p ON p.ProductoID = d.ProductoID
    WHERE d.CompraID = @CompraID
    /*
     * **Agrupado por producto.** Dos líneas del mismo producto en una compra son legítimas —dos lotes,
     * dos precios— pero `_Insertar` toma un candado por producto y bodega: llamarlo dos veces para el
     * mismo par funciona, pero deja dos movimientos donde el kardex del #92 espera leer una entrada.
     * Se suma la cantidad y se toma el último costo para la referencia del criterio 4.
     */
    GROUP BY d.ProductoID;

    IF NOT EXISTS (SELECT 1 FROM @Lineas)
    BEGIN
        THROW 51722, 'La compra no tiene líneas que confirmar.', 1;
    END

    IF EXISTS (SELECT 1 FROM @Lineas WHERE BodegaID IS NULL)
    BEGIN
        THROW 51723, 'Uno de los productos no tiene bodega asignada: indique la bodega de entrada.', 1;
    END

    DECLARE @ProductoID INT, @Cantidad DECIMAL(9, 2), @Costo DECIMAL(12, 2), @Bodega INT;

    BEGIN TRANSACTION;

    BEGIN TRY
        /*
         * Criterio 3 — **el candado optimista, y va primero.** Si otra sesión ya confirmó, este
         * `UPDATE` no afecta ninguna fila y salimos antes de tocar una sola existencia.
         */
        UPDATE dbo.Compras
        SET EstadoCompraID = @Confirmada
        WHERE CompraID = @CompraID AND EstadoCompraID = @Pendiente;

        IF @@ROWCOUNT = 0
        BEGIN
            THROW 51724, 'La compra ya fue confirmada.', 1;
        END

        /* Criterios 1 y 2: **el movimiento y la existencia los hace el procedimiento del inventario.** */
        DECLARE lineas CURSOR LOCAL FAST_FORWARD FOR
            SELECT ProductoID, Cantidad, CostoUnitario, BodegaID FROM @Lineas ORDER BY ProductoID;

        OPEN lineas;
        FETCH NEXT FROM lineas INTO @ProductoID, @Cantidad, @Costo, @Bodega;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            /*
             * Acá **no hay ningún `UPDATE` a `ExistenciasProductos`**, y es a propósito: un segundo
             * escritor se desincroniza del primero. `_Insertar` pone el signo por el tipo `Compra`
             * (entrada), así que la cantidad viaja **en positivo**.
             */
            EXEC dbo.sp_MovimientosInventario_Insertar
                    @ProductoID          = @ProductoID,
                    @BodegaID            = @Bodega,
                    @TipoMovInventarioID = @TipoCompra,
                    @Cantidad            = @Cantidad,
                    @UsuarioID           = @UsuarioID,
                    @DocumentoReferencia = @Codigo,
                    @Observaciones       = 'Entrada por confirmación de compra.';

            /*
             * Criterio 4 — el costo de referencia del **proveedor de esta compra**. `MERGE` porque el
             * #95 puede no haber asociado el producto: así la asociación se llena sola con el uso.
             *
             * **`Productos.PrecioVenta` no se toca**: ver el encabezado.
             */
            MERGE dbo.ProductosXProveedores AS destino
            USING (SELECT @ProductoID AS ProductoID, @ProveedorID AS ProveedorID, @Costo AS PrecioCompra) AS origen
               ON destino.ProductoID = origen.ProductoID AND destino.ProveedorID = origen.ProveedorID
            WHEN MATCHED AND destino.PrecioCompra <> origen.PrecioCompra
                THEN UPDATE SET PrecioCompra = origen.PrecioCompra
            WHEN NOT MATCHED
                THEN INSERT (ProductoID, ProveedorID, PrecioCompra)
                     VALUES (origen.ProductoID, origen.ProveedorID, origen.PrecioCompra);

            FETCH NEXT FROM lineas INTO @ProductoID, @Cantidad, @Costo, @Bodega;
        END

        CLOSE lineas;
        DEALLOCATE lineas;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        /* Criterio 5: `ROLLBACK` completo — la compra y el inventario quedan como estaban. */
        IF XACT_STATE() <> 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        THROW;
    END CATCH

    EXEC dbo.sp_Compras_Listar @CompraID = @CompraID;
END;
GO

/* ============================================================
   #99 — Anular compra con autorización
   ============================================================

   ------------------------------------------------------------
   DOS CAMINOS, Y HAY QUE PROBAR LOS DOS
   ------------------------------------------------------------

   - **Compra confirmada** -> se revierte el inventario con un
     movimiento contrario y se marca `Anulada`.
   - **Compra pendiente**  -> nunca sumó existencia, así que anularla es
     **sólo cambiar el estado**.

   Revertir una compra que nunca entró dejaría el inventario en menos
   sin razón: es el defecto más caro que este tiquete puede introducir
   (§2.e).

   ------------------------------------------------------------
   EL MOVIMIENTO CONTRARIO
   ------------------------------------------------------------

   `Devolución a proveedor`, no `Ajuste negativo` (§2.c). Es lo que
   realmente pasó —la mercadería vuelve o nunca llegó— y deja el kardex
   del #92 legible sin abrir la bitácora. `Ajuste negativo` mezclaría
   esto con los conteos físicos del #88.

   El documento de referencia es **el mismo código de la compra**, así
   el kardex muestra la entrada y la salida con el mismo
   `COM-2026-0001` y el par se reconstruye de un vistazo — la misma
   decisión que el #89 tomó para los traslados.

   ------------------------------------------------------------
   EL CRITERIO 4: CUANDO LA MERCADERÍA YA SE USÓ
   ------------------------------------------------------------

   Se compraron 10 bujías, se consumieron 8 en órdenes, y anular la
   compra tendría que sacar 10 de un inventario que tiene 2.

   **El inventario queda en negativo, y es correcto reflejarlo**: la
   compra no existió, pero el consumo sí.

   Se reusa lo que ya está: `@PermiteNegativo` y `@MensajeNegativo` de
   `_Insertar`, que existen exactamente para esto. La autorización es
   **el permiso `inventario/autorizar-negativo`** del #93, no una
   bandera del cuerpo — y desde el #93 el negativo autorizado **exige
   motivo**, que acá es el motivo de la anulación.

   Con lo cual anular una compra ya consumida necesita **dos**
   permisos: `compras/anular` e `inventario/autorizar-negativo`.

   ------------------------------------------------------------
   LOS PAGOS NO SE BORRAN
   ------------------------------------------------------------

   El criterio no los menciona. **Un pago hecho existió**: borrarlo
   descuadra la caja. Se dejan, y lo que corresponde es que la pantalla
   de saldos del #96 no cuente las compras anuladas — anotado para el
   #112, que es quien lee saldos.
   ============================================================ */

/* ------------------------------------------------------------
   El permiso del módulo  (#99, §2.a)

   Medido: **`compras/anular` no existía.** Se crea **y se asigna**,
   sólo a Administrador y Supervisor: anular una compra confirmada
   mueve inventario y plata.

   **No se reusa `compras/registrar`**: quien registra compras todos
   los días no es necesariamente quien puede deshacerlas.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT 'COMPRAS_ANULAR', 'compras/anular', 'Anular compras registradas o confirmadas', 'compras', 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = 'compras/anular');
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'compras/anular') AS nuevo
WHERE r.Nombre IN ('Administrador', 'Supervisor')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

IF OBJECT_ID('dbo.sp_Compras_Anular', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Compras_Anular;
GO

CREATE PROCEDURE dbo.sp_Compras_Anular
    @CompraID  INT,
    @UsuarioID INT,
    /** Criterio 2: **obligatorio**. Va a la bitácora — `Compras` no tiene columna de motivo (§2.b). */
    @Motivo    VARCHAR(300),
    /**
     * `1` **sólo** cuando la API comprobó `inventario/autorizar-negativo` (#93). Nunca se copia de la
     * petición sin comprobar: si el front manda la marca y la API la pasa tal cual, el control no existe.
     */
    @PermiteNegativo BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Motivo = NULLIF(LTRIM(RTRIM(ISNULL(@Motivo, ''))), '');

    IF @Motivo IS NULL
    BEGIN
        THROW 51731, 'Debe indicar el motivo de la anulación.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Compras WHERE CompraID = @CompraID)
    BEGIN
        THROW 51709, 'La compra indicada no existe.', 1;
    END

    DECLARE @Anulada INT =
        (SELECT TOP 1 EstadoCompraID FROM dbo.EstadosCompras
         WHERE LOWER(Nombre) = N'anulada' AND Estado = 1 ORDER BY EstadoCompraID);

    DECLARE @Confirmada INT =
        (SELECT TOP 1 EstadoCompraID FROM dbo.EstadosCompras
         WHERE LOWER(Nombre) = N'confirmada' AND Estado = 1 ORDER BY EstadoCompraID);

    IF @Anulada IS NULL OR @Confirmada IS NULL
    BEGIN
        THROW 51708, 'Faltan estados de compra en el catálogo. Aplique sql/procedimientos/compras.sql.', 1;
    END

    DECLARE @EstadoActual INT = (SELECT EstadoCompraID FROM dbo.Compras WHERE CompraID = @CompraID);
    DECLARE @Codigo VARCHAR(20) = (SELECT CodigoCompra FROM dbo.Compras WHERE CompraID = @CompraID);

    /* Anular dos veces no tiene efecto y no debe parecer que sí. **409**: el estado no lo admite. */
    IF @EstadoActual = @Anulada
    BEGIN
        THROW 51732, 'La compra ya fue anulada.', 1;
    END

    /* §2.e — **sólo si estaba confirmada** hay inventario que revertir. */
    DECLARE @EstabaConfirmada BIT = CASE WHEN @EstadoActual = @Confirmada THEN 1 ELSE 0 END;

    DECLARE @TipoDevolucion INT =
        (SELECT TOP 1 TipoMovInventarioID FROM dbo.TiposMovimientosInventario
         WHERE LOWER(Nombre) = N'devolución a proveedor' AND Estado = 1 ORDER BY TipoMovInventarioID);

    IF @EstabaConfirmada = 1 AND @TipoDevolucion IS NULL
    BEGIN
        THROW 51733, 'Falta el tipo de movimiento ''Devolución a proveedor'' en el catálogo.', 1;
    END

    DECLARE @Lineas TABLE (ProductoID INT, Cantidad DECIMAL(9, 2), BodegaID INT);

    IF @EstabaConfirmada = 1
    BEGIN
        /*
         * **La bodega de la que salió la entrada**, no la de omisión del producto: si la compra entró a
         * una bodega y la reversión saliera de otra, quedarían las dos descuadradas. Se lee del propio
         * movimiento de la confirmación.
         */
        INSERT INTO @Lineas (ProductoID, Cantidad, BodegaID)
        SELECT mi.ProductoID, SUM(mi.Cantidad), mi.BodegaID
        FROM dbo.MovimientosInventario mi
        INNER JOIN dbo.TiposMovimientosInventario t ON t.TipoMovInventarioID = mi.TipoMovInventarioID
        WHERE mi.DocumentoReferencia = @Codigo
          AND LOWER(t.Nombre) = N'compra'
        GROUP BY mi.ProductoID, mi.BodegaID;
    END

    DECLARE @ProductoID INT, @Cantidad DECIMAL(9, 2), @Bodega INT;

    BEGIN TRANSACTION;

    BEGIN TRY
        /* Candado optimista, como en la confirmación: dos anulaciones simultáneas, una gana. */
        UPDATE dbo.Compras
        SET EstadoCompraID = @Anulada
        WHERE CompraID = @CompraID AND EstadoCompraID <> @Anulada;

        IF @@ROWCOUNT = 0
        BEGIN
            THROW 51732, 'La compra ya fue anulada.', 1;
        END

        IF @EstabaConfirmada = 1
        BEGIN
            DECLARE reversas CURSOR LOCAL FAST_FORWARD FOR
                SELECT ProductoID, Cantidad, BodegaID FROM @Lineas ORDER BY ProductoID;

            OPEN reversas;
            FETCH NEXT FROM reversas INTO @ProductoID, @Cantidad, @Bodega;

            WHILE @@FETCH_STATUS = 0
            BEGIN
                /*
                 * Criterio 3 — **un movimiento contrario, no un borrado.** El original queda: el kardex
                 * del #92 tiene que poder mostrar que entró y que salió.
                 *
                 * La cantidad va **en positivo**: el signo lo pone el tipo, que es una salida.
                 */
                EXEC dbo.sp_MovimientosInventario_Insertar
                        @ProductoID          = @ProductoID,
                        @BodegaID            = @Bodega,
                        @TipoMovInventarioID = @TipoDevolucion,
                        @Cantidad            = @Cantidad,
                        @UsuarioID           = @UsuarioID,
                        @DocumentoReferencia = @Codigo,
                        @Observaciones       = 'Reversión por anulación de compra.',
                        @PermiteNegativo     = @PermiteNegativo,
                        /* #93: el negativo autorizado exige motivo, y acá es el de la anulación. */
                        @MotivoAutorizacion  = @Motivo,
                        /* Criterio 4, con su literal exacto (§2.d del #88: el mensaje lo elige quien llama). */
                        @MensajeNegativo     = 'La existencia actual no alcanza para revertir la compra.';

                FETCH NEXT FROM reversas INTO @ProductoID, @Cantidad, @Bodega;
            END

            CLOSE reversas;
            DEALLOCATE reversas;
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

    EXEC dbo.sp_Compras_Listar @CompraID = @CompraID;
END;
GO

/* ------------------------------------------------------------
   sp_Compras_Obtener  (#100, criterios 3 y 6)

   **Delega en `_Listar`**, como el `_Obtener` del #72: una segunda
   consulta con las mismas columnas se desincroniza de la primera en
   cuanto alguien agregue un campo a una sola de las dos.

   El detalle son tres cosas en una llamada —cabecera, líneas y
   pagos—: las dos listas viajan como `FOR JSON PATH` porque el driver
   entrega sólo el primer recordset (§5.5).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Compras_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Compras_Obtener;
GO

CREATE PROCEDURE dbo.sp_Compras_Obtener
    @CompraID INT
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_Compras_Listar @CompraID = @CompraID;
END;
GO
