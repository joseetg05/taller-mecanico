/* ============================================================
   Pagos — el cobro de las facturas
   ============================================================

   **Rango de códigos: `520xx`**, el siguiente libre después de
   facturación (`519xx`). Confirmado contra `docs/GUIA-TECNICA.md`
   §4.3: la tabla de la guía llega hasta `510xx`, y en este bloque
   se asignaron `516xx` proveedores, `517xx` compras, `518xx`
   ventas y `519xx` facturación. Dos módulos con el mismo rango ya
   causaron un defecto real (#70 contra #87), así que el rango se
   verifica antes del primer THROW y no después.

   ------------------------------------------------------------
   ESTE ARCHIVO NO CALCULA EL SALDO
   ------------------------------------------------------------

   `Facturas.SaldoPendiente` y `Facturas.EstadoFacturaID` los escribe
   **un solo procedimiento en todo el proyecto**:
   `sp_Facturas_ActualizarEstadoYSaldo`, del #107, en
   `sql/procedimientos/facturas.sql`.

   El #111 lo **llama**; el #112 lo **lee**. Ninguno de los dos
   reimplementa el cálculo. Es la lección de `ExistenciasProductos`,
   que necesitó tres tiquetes para volver a tener un solo escritor.

   Comprobable:

       grep -rn "SaldoPendiente[[:space:]]*=" en los .sql de sql/procedimientos

   Una sola línea debe ser un `UPDATE`, y está en `facturas.sql`.
   (El patrón no se escribe con la barra y el asterisco juntos porque
    dentro de un comentario SQL eso abre un comentario anidado —trampa
    §11.7 de la guía, que ya costó un `Msg 113` en este mismo bloque.)

   ------------------------------------------------------------
   EL PAGO COMBINADO SON N FILAS, Y NO QUEDAN AGRUPADAS
   ------------------------------------------------------------

   Cada fila de `PagosFacturas` tiene **una** `FormaPagoID`. Un cobro
   de ₡50 000 en efectivo más ₡30 000 con tarjeta son **dos filas
   insertadas en la misma transacción**.

   Lo que el esquema no puede representar es *«estas dos filas son el
   mismo pago»*: no hay columna agrupadora. El #113 las va a listar por
   separado, y para cuadrar caja eso alcanza —lo que importa es el total
   por forma de pago—, pero **no se puede reconstruir el acto de cobro**.

   Pedido de esquema: `PagosFacturas.GrupoPagoID UNIQUEIDENTIFIER NULL`.
   ============================================================ */

/* ------------------------------------------------------------
   Las formas de pago (#111 §2.d)
   ------------------------------------------------------------

   La tabla es **compartida** con compras (#97) y ventas (#101), que
   ya sembraron cuatro filas. El documento del #111 la daba por vacía;
   **la base manda**, así que acá sólo se agregan las que faltan, con
   `NOT EXISTS` y sin tocar las existentes.

   Del criterio 2 faltaban `Sinpe Móvil` y `Crédito`. `Cheque`, que
   sembró el #97, se queda: borrarla rompería las compras que la usan.

   Ojo con la `ó` de `Sinpe Móvil`: la columna es `varchar` (CP1252) y
   **sí** la soporta —a diferencia de `->`—, pero el archivo tiene que
   aplicarse en la codificación correcta o queda `Sinpe M?vil`. Se
   verifica con un SELECT después de sembrar, no se asume.
   ------------------------------------------------------------ */
INSERT INTO dbo.FormasPago (Nombre, Estado)
SELECT v.Nombre, 1
FROM (VALUES ('Efectivo'), ('Tarjeta'), ('Transferencia'), ('Sinpe Móvil'), ('Crédito')) AS v(Nombre)
WHERE NOT EXISTS (SELECT 1 FROM dbo.FormasPago fp WHERE fp.Nombre = v.Nombre);
GO

/* ------------------------------------------------------------
   `pagos/registrar` ya está sembrada (PermisoID 42) y asignada a
   Administrador y Cajero. Se deja la asignación defensiva igual:
   una clave sin fila en `PermisosXRoles` da 403 hasta al
   administrador (defecto #44).
   ------------------------------------------------------------ */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, p.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'pagos/registrar') AS p
WHERE r.Nombre IN ('Administrador', 'Cajero')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = p.PermisoID);
GO

IF OBJECT_ID('dbo.sp_FormasPago_ListarActivas', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_FormasPago_ListarActivas;
GO
/**
 * Las formas de pago para el diálogo de cobro.
 *
 * Los ids **vienen de acá** y no de `apps/web/data/` (guía §11.5).
 */
CREATE PROCEDURE dbo.sp_FormasPago_ListarActivas
AS
BEGIN
    SET NOCOUNT ON;

    SELECT FormaPagoID, Nombre, Estado
    FROM dbo.FormasPago
    WHERE Estado = 1
    ORDER BY Nombre;
END;
GO

IF OBJECT_ID('dbo.sp_PagosFacturas_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_PagosFacturas_Insertar;
GO
/**
 * Registra un pago —simple o combinado— contra una factura (#111).
 *
 * `@Formas` es un JSON con la repartición del monto:
 *
 *     [{"formaPagoId":1004,"monto":50000,"numeroReferencia":"AUT-1"}, ...]
 *
 * Se usa JSON y no un TVP porque es lo que el proyecto ya usa para las
 * listas de detalle (compras, ventas, facturas) y porque un TVP es un
 * **tipo nuevo en el esquema**, que este bloque no puede crear.
 *
 * Del criterio 2, la forma `Crédito`: un pago con esa forma **baja el
 * saldo igual que los demás**. `PagosFacturas` no tiene cómo marcar una
 * fila como «no cobrada», así que la única lectura representable es la
 * que el documento del tiquete llama defendible: el cliente firmó un
 * documento y la factura queda saldada contra ese documento.
 */
CREATE PROCEDURE dbo.sp_PagosFacturas_Insertar
    @FacturaID       INT,
    @Monto           DECIMAL(12, 2),
    @UsuarioRecibeID INT,
    @Formas          NVARCHAR(MAX),
    @FechaHora       DATETIME2(3) = NULL,
    @Observaciones   VARCHAR(300) = NULL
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

        IF @Monto IS NULL OR @Monto <= 0
        BEGIN
            THROW 52001, 'El monto del pago debe ser mayor que cero.', 1;
        END

        IF ISJSON(@Formas) <> 1
        BEGIN
            THROW 52002, 'Debe indicar al menos una forma de pago.', 1;
        END

        DECLARE @Lineas TABLE (
            FormaPagoID      INT,
            Monto            DECIMAL(12, 2),
            NumeroReferencia VARCHAR(100) NULL,
            Observaciones    VARCHAR(300) NULL
        );

        INSERT INTO @Lineas (FormaPagoID, Monto, NumeroReferencia, Observaciones)
        SELECT j.FormaPagoID, j.Monto, NULLIF(LTRIM(RTRIM(j.NumeroReferencia)), ''), NULLIF(LTRIM(RTRIM(j.Observaciones)), '')
        FROM OPENJSON(@Formas)
        WITH (
            FormaPagoID      INT          '$.formaPagoId',
            Monto            DECIMAL(12,2) '$.monto',
            NumeroReferencia VARCHAR(100) '$.numeroReferencia',
            Observaciones    VARCHAR(300) '$.observaciones'
        ) AS j;

        IF NOT EXISTS (SELECT 1 FROM @Lineas)
        BEGIN
            THROW 52002, 'Debe indicar al menos una forma de pago.', 1;
        END

        IF EXISTS (SELECT 1 FROM @Lineas WHERE Monto IS NULL OR Monto <= 0)
        BEGIN
            THROW 52003, 'Cada forma de pago debe llevar un monto mayor que cero.', 1;
        END

        IF EXISTS (SELECT 1 FROM @Lineas l
                   WHERE NOT EXISTS (SELECT 1 FROM dbo.FormasPago fp
                                     WHERE fp.FormaPagoID = l.FormaPagoID AND fp.Estado = 1))
        BEGIN
            THROW 52004, 'Debe indicar una forma de pago válida.', 1;
        END

        /*
         * Criterio 3 — la suma tiene que cuadrar. Con `decimal` la comparación es exacta y **no lleva
         * tolerancia**: una tolerancia escondería justo el error que el criterio busca.
         */
        IF (SELECT SUM(Monto) FROM @Lineas) <> @Monto
        BEGIN
            THROW 52005, 'La suma de las formas de pago no coincide con el monto.', 1;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioRecibeID)
        BEGIN
            THROW 52006, 'El usuario que recibe el pago no existe.', 1;
        END

        /*
         * Criterio 4 — el saldo se lee **con candado** (§2.b). Sin `UPDLOCK, HOLDLOCK` dos cajeros
         * cobrando la misma factura leen el mismo saldo, los dos pasan la validación y la sobrepagan.
         * Es la misma mecánica que el proyecto ya usa para los consecutivos.
         */
        DECLARE @Saldo  DECIMAL(12, 2);
        DECLARE @Estado VARCHAR(100);

        SELECT @Saldo = f.SaldoPendiente, @Estado = e.Nombre
        FROM dbo.Facturas f WITH (UPDLOCK, HOLDLOCK)
        LEFT JOIN dbo.EstadosFactura e ON e.EstadoFactura = f.EstadoFacturaID
        WHERE f.FacturaID = @FacturaID;

        IF @Saldo IS NULL AND NOT EXISTS (SELECT 1 FROM dbo.Facturas WHERE FacturaID = @FacturaID)
        BEGIN
            THROW 52007, 'La factura indicada no existe.', 1;
        END

        /*
         * Ningún criterio lo pide, pero el #108 deja facturas anuladas y cobrar una es un error real.
         * No destruye nada rechazarlo: la factura sigue igual.
         */
        IF LOWER(ISNULL(@Estado, '')) IN (N'anulada', N'reembolsada')
        BEGIN
            THROW 52008, 'La factura está anulada y no admite pagos.', 1;
        END

        IF @Monto > ISNULL(@Saldo, 0)
        BEGIN
            THROW 52009, 'El monto supera el saldo pendiente de la factura.', 1;
        END

        /* Una fila por forma; todas en esta transacción (§2.a). */
        INSERT INTO dbo.PagosFacturas (FacturaID, FormaPagoID, Monto, NumeroReferencia, FechaHora, UsuarioRecibeID, Observaciones)
        SELECT @FacturaID, l.FormaPagoID, l.Monto, l.NumeroReferencia,
               ISNULL(@FechaHora, SYSUTCDATETIME()), @UsuarioRecibeID,
               ISNULL(l.Observaciones, @Observaciones)
        FROM @Lineas l;

        /*
         * Criterio 5 — el saldo y el estado, **en esta misma transacción**, llamando al #107. Ese
         * procedimiento usa el patrón anidado (`IF @@TRANCOUNT = 0 BEGIN TRAN`), así que no abre ni
         * cierra la suya: el `ROLLBACK` de acá lo arrastra. Verificado, no supuesto.
         */
        EXEC dbo.sp_Facturas_ActualizarEstadoYSaldo @FacturaID = @FacturaID;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        SELECT FacturasAfectadas = @FacturaID, Registrados = (SELECT COUNT(*) FROM @Lineas);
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
   #112 — el saldo, de sólo lectura
   ============================================================

   El criterio 6 nombra `sp_Facturas_CalcularSaldo`. El #107 ya creó
   `sp_Facturas_ActualizarEstadoYSaldo` con **el mismo cálculo**, y los
   criterios 1 y 3 de este tiquete son, palabra por palabra, los
   criterios 3 y 2 de aquel.

   Así que este procedimiento existe con el nombre que pide el tiquete
   pero **no escribe nada**: devuelve facturado, pagado, el saldo
   almacenado y el saldo calculado. El que escribe sigue siendo uno
   solo, y está en `facturas.sql`.

   Es la opción 2 del documento de arranque: se cumple el criterio 6
   sin crear una segunda fuente de verdad.
   ============================================================ */

IF OBJECT_ID('dbo.sp_Facturas_CalcularSaldo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Facturas_CalcularSaldo;
GO
/**
 * El cuadre de una factura (#112, criterios 1, 2 y 5). **Sólo lectura.**
 *
 * `HayDiscrepancia` compara el saldo almacenado con el calculado **sin tolerancia**: los dos son
 * `decimal` y la comparación es exacta. Una tolerancia escondería justamente el error que el criterio 5
 * busca atrapar.
 *
 * El total pagado lo suma **el servidor sobre todos los pagos**, no el navegador sobre la página que
 * tiene a mano: ahí es donde un saldo correcto se convierte en uno inventado.
 */
CREATE PROCEDURE dbo.sp_Facturas_CalcularSaldo
    @FacturaID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Facturas WHERE FacturaID = @FacturaID)
    BEGIN
        THROW 52010, 'La factura indicada no existe.', 1;
    END

    SELECT
        FacturaID       = f.FacturaID,
        Codigo          = f.CodigoFactura,
        Facturado       = f.Total,
        Pagado          = ISNULL(p.Pagado, 0),
        SaldoAlmacenado = ISNULL(f.SaldoPendiente, 0),
        /* El saldo nunca es negativo: un sobrepago deja cero, igual que en el #107. */
        SaldoCalculado  = CASE WHEN f.Total - ISNULL(p.Pagado, 0) < 0 THEN 0 ELSE f.Total - ISNULL(p.Pagado, 0) END,
        CantidadPagos   = ISNULL(p.Cantidad, 0),
        Estado          = e.Nombre,
        HayDiscrepancia = CASE
                              WHEN ISNULL(f.SaldoPendiente, 0) <>
                                   CASE WHEN f.Total - ISNULL(p.Pagado, 0) < 0 THEN 0 ELSE f.Total - ISNULL(p.Pagado, 0) END
                              THEN CAST(1 AS BIT)
                              ELSE CAST(0 AS BIT)
                          END
    FROM dbo.Facturas f
    /* `LEFT JOIN` al estado: una factura sin estado sembrado no debe desaparecer del cuadre. */
    LEFT JOIN dbo.EstadosFactura e ON e.EstadoFactura = f.EstadoFacturaID
    OUTER APPLY (
        SELECT Pagado = SUM(pf.Monto), Cantidad = COUNT(*)
        FROM dbo.PagosFacturas pf
        WHERE pf.FacturaID = f.FacturaID
    ) AS p
    WHERE f.FacturaID = @FacturaID;
END;
GO
