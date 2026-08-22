/* ============================================================
   Garantías
   ============================================================

   **Rango de códigos: `521xx`**, el siguiente libre después de pagos
   (`520xx`). Confirmado contra `docs/GUIA-TECNICA.md` §4.3.

   ------------------------------------------------------------
   TRES TRAMPAS DE NOMBRES EN LAS MISMAS CINCO TABLAS
   ------------------------------------------------------------

   - `TiposCuberturasGarantias` tiene la PK **`TipoCuberturaGarantia`,
     sin `ID`**;
   - `EstadosGarantias` **sí** usa `EstadoGarantiaID`;
   - y las dos conviven en este archivo.

   Un `JOIN` escrito por analogía revienta con `Msg 207`. Ya pasó con
   `EstadosFactura.EstadoFactura` en facturación.

   ------------------------------------------------------------
   LAS FECHAS DE GARANTÍAS SON `date`, Y NO SE CONVIERTEN
   ------------------------------------------------------------

   `FechaInicio` y `FechaVencimiento` son **`date`**. Es la única parte
   del proyecto donde `AT TIME ZONE` **sobra**: convertir un `date`
   corre la fecha un día entero. La comparación del criterio 3 es
   directa.

   ------------------------------------------------------------
   LO QUE EL CRITERIO 1 PIDE Y LA TABLA NO TIENE
   ------------------------------------------------------------

   «Producto o servicio cubierto» **no tiene columna**. `Garantias`
   guarda el **documento** —`OrdenTrabajoID` o `VentaID`— y la
   cobertura **por tipo** en `TiposCuberturaXGarantias`.

   Lo implementado es lo que la tabla sabe decir: la garantía es del
   documento, con uno o varios tipos de cobertura, y el detalle fino va
   en `Observaciones`. Es lo que un taller entrega en papel.

   Pedido de esquema: `Garantias.ProductoID int NULL` y
   `Garantias.ServicioID int NULL`.

   Y **`Garantias` tampoco tiene `ClienteID`**: el cliente sale por la
   orden (orden -> vehículo -> cliente) o por la venta. Por eso se
   exige que **al menos uno de los dos documentos** venga lleno: sin
   eso la garantía queda huérfana y el #115 no la puede listar.
   ============================================================ */

/* ------------------------------------------------------------
   Las tres claves de permiso. **No existía ninguna** clave del
   módulo de garantías en el catálogo. (No se escribe el comodín con la
   barra y el asterisco: dentro de un comentario SQL eso abre un
   comentario anidado — trampa §11.7, que ya costó dos `Msg 113` en
   este bloque.)

   Se crean **y se asignan**: una clave sin fila en `PermisosXRoles`
   da 403 hasta al administrador (defecto #44), o sea que sembrarla
   sola deja la pantalla inaccesible para todos.

   Los tres nombres se acuerdan una sola vez acá y los reusan el #115,
   el #116 y el #117.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Nombre, Descripcion, Modulo, Estado)
SELECT v.Nombre, v.Descripcion, 'garantias', 1
FROM (VALUES
        ('garantias/consultar', 'Consultar garantías y sus reclamos'),
        ('garantias/registrar', 'Registrar garantías y reclamos de garantía'),
        ('garantias/resolver',  'Resolver reclamos de garantía')
     ) AS v(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = v.Nombre);
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, p.PermisoID
FROM dbo.Roles r
CROSS JOIN dbo.Permisos p
WHERE p.Nombre IN ('garantias/consultar', 'garantias/registrar', 'garantias/resolver')
  AND r.Nombre = 'Administrador'
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = p.PermisoID);
GO

/*
 * Consultar y registrar también para los roles que atienden el mostrador; **resolver no**, porque el
 * criterio 4 del #117 pide justamente que sin esa clave no se pueda cerrar un reclamo.
 */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, p.PermisoID
FROM dbo.Roles r
CROSS JOIN dbo.Permisos p
WHERE p.Nombre IN ('garantias/consultar', 'garantias/registrar')
  AND r.Nombre IN ('Recepcionista', 'Cajero')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = p.PermisoID);
GO

/* ------------------------------------------------------------
   Semillas. `NOT EXISTS` en las dos, porque el archivo se aplica más
   de una vez a lo largo del bloque.
   ------------------------------------------------------------ */
INSERT INTO dbo.TiposCuberturasGarantias (Nombre, Estado)
SELECT v.Nombre, 1
FROM (VALUES ('Servicios realizados'), ('Mano de obra'), ('Repuestos instalados'), ('Productos vendidos')) AS v(Nombre)
WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposCuberturasGarantias t WHERE t.Nombre = v.Nombre);
GO

/*
 * `Vigente` y `Vencida` son **el contrato del #115**, que las diferencia; `Anulada` para dar de baja una
 * garantía sin borrarla. Los nombres no se cambian sin revisar esos tiquetes.
 */
INSERT INTO dbo.EstadosGarantias (Nombre, Estado)
SELECT v.Nombre, 1
FROM (VALUES ('Vigente'), ('Vencida'), ('Anulada')) AS v(Nombre)
WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosGarantias e WHERE e.Nombre = v.Nombre);
GO

IF OBJECT_ID('dbo.sp_Garantias_ListarCatalogos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Garantias_ListarCatalogos;
GO
/**
 * Los catálogos del formulario: tipos de cobertura, estados y el plazo configurado.
 *
 * Los ids **salen de acá**, no de `apps/web/data/` (§11.5). El plazo también: la pantalla muestra cuántos
 * días va a durar la garantía antes de guardarla.
 */
CREATE PROCEDURE dbo.sp_Garantias_ListarCatalogos
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        Coberturas = ISNULL((
            SELECT TipoCuberturaGarantia, Nombre
            FROM dbo.TiposCuberturasGarantias
            WHERE Estado = 1
            ORDER BY TipoCuberturaGarantia
            FOR JSON PATH
        ), '[]'),
        Estados = ISNULL((
            SELECT EstadoGarantiaID, Nombre
            FROM dbo.EstadosGarantias
            WHERE Estado = 1
            ORDER BY EstadoGarantiaID
            FOR JSON PATH
        ), '[]'),
        /* `int NULL`: si no está configurado, la pantalla lo dice en vez de calcular cualquier cosa. */
        PlazoGarantiasDefault = (SELECT TOP 1 PlazoGarantiasDefault FROM dbo.ConfiguracionesGenerales);
END;
GO

IF OBJECT_ID('dbo.sp_TiposCuberturaXGarantias_Asignar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposCuberturaXGarantias_Asignar;
GO
/**
 * Asigna una cobertura a una garantía (#114, criterio 2).
 *
 * **Tolerante al duplicado**: la PK compuesta `(GarantiaID, TipoCuberturaGarantia)` ya lo impide, pero un
 * error de clave primaria en la cara del usuario no dice nada. Acá el repetido simplemente no se inserta.
 *
 * Usa el patrón de transacción anidada para que, llamado desde `sp_Garantias_Insertar`, el `ROLLBACK` de
 * aquél lo arrastre.
 */
CREATE PROCEDURE dbo.sp_TiposCuberturaXGarantias_Asignar
    @GarantiaID            INT,
    @TipoCuberturaGarantia INT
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

        IF NOT EXISTS (SELECT 1 FROM dbo.Garantias WHERE GarantiaID = @GarantiaID)
        BEGIN
            THROW 52106, 'La garantía indicada no existe.', 1;
        END

        /* El `Estado = 1` es a propósito: una cobertura desactivada no se puede asignar de nuevo. */
        IF NOT EXISTS (SELECT 1 FROM dbo.TiposCuberturasGarantias
                       WHERE TipoCuberturaGarantia = @TipoCuberturaGarantia AND Estado = 1)
        BEGIN
            THROW 52105, 'El tipo de cobertura indicado no existe.', 1;
        END

        INSERT INTO dbo.TiposCuberturaXGarantias (GarantiaID, TipoCuberturaGarantia)
        SELECT @GarantiaID, @TipoCuberturaGarantia
        WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposCuberturaXGarantias
                          WHERE GarantiaID = @GarantiaID AND TipoCuberturaGarantia = @TipoCuberturaGarantia);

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

IF OBJECT_ID('dbo.sp_Garantias_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Garantias_Insertar;
GO
/**
 * Registra una garantía con sus coberturas (#114).
 *
 * `@Coberturas` es un JSON de ids: `[1,2]`. Se asignan **dentro de esta transacción**, llamando al
 * procedimiento del criterio 6; si una falla, no queda ni la garantía.
 *
 * Criterio 4: sin `@FechaVencimiento`, se calcula `DATEADD(DAY, PlazoGarantiasDefault, @FechaInicio)`.
 * **El plazo se asume en días**; la columna no lo aclara y el negocio tendría que confirmarlo. Si está
 * en `NULL`, el error dice que falta configurarlo en vez de reventar contra el `NOT NULL`.
 */
CREATE PROCEDURE dbo.sp_Garantias_Insertar
    @FechaInicio       DATE,
    @EstadoGarantiaID  INT = NULL,
    @OrdenTrabajoID    INT = NULL,
    @VentaID           INT = NULL,
    @FechaVencimiento  DATE = NULL,
    @Condiciones       VARCHAR(500) = NULL,
    @Observaciones     VARCHAR(500) = NULL,
    @Coberturas        NVARCHAR(MAX) = NULL,
    @GarantiaID        INT = NULL OUTPUT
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

        IF @FechaInicio IS NULL
        BEGIN
            THROW 52101, 'Debe indicar la fecha de inicio de la garantía.', 1;
        END

        /*
         * Ningún criterio lo pide, pero sin documento la garantía **no tiene cliente**: `Garantias` no
         * tiene `ClienteID` y el #115 lo saca por la orden o por la venta. Una garantía huérfana no se
         * podría listar ni reclamar.
         */
        IF @OrdenTrabajoID IS NULL AND @VentaID IS NULL
        BEGIN
            THROW 52102, 'Debe indicar la orden de trabajo o la venta que cubre la garantía.', 1;
        END

        IF @OrdenTrabajoID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.OrdenesTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID)
        BEGIN
            THROW 52103, 'La orden de trabajo indicada no existe.', 1;
        END

        IF @VentaID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Ventas WHERE VentaID = @VentaID)
        BEGIN
            THROW 52104, 'La venta indicada no existe.', 1;
        END

        /* Criterio 4. `date`: **sin `AT TIME ZONE`**, que acá correría la fecha un día. */
        IF @FechaVencimiento IS NULL
        BEGIN
            DECLARE @Plazo INT = (SELECT TOP 1 PlazoGarantiasDefault FROM dbo.ConfiguracionesGenerales);

            IF @Plazo IS NULL OR @Plazo <= 0
            BEGIN
                THROW 52107, 'No hay un plazo de garantía configurado: indique la fecha de vencimiento.', 1;
            END

            SET @FechaVencimiento = DATEADD(DAY, @Plazo, @FechaInicio);
        END

        /* Criterio 3, literal exacto. */
        IF @FechaVencimiento < @FechaInicio
        BEGIN
            THROW 52108, 'La fecha de vencimiento no puede ser anterior a la de inicio.', 1;
        END

        /*
         * El estado por omisión se resuelve **por nombre**, no por un id quemado: el id depende de la
         * semilla y el nombre es el contrato del #115.
         */
        IF @EstadoGarantiaID IS NULL
        BEGIN
            SET @EstadoGarantiaID = (SELECT TOP 1 EstadoGarantiaID FROM dbo.EstadosGarantias WHERE Nombre = 'Vigente');
        END

        IF @EstadoGarantiaID IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.EstadosGarantias WHERE EstadoGarantiaID = @EstadoGarantiaID)
        BEGIN
            THROW 52109, 'Falta sembrar los estados de garantía.', 1;
        END

        INSERT INTO dbo.Garantias (OrdenTrabajoID, VentaID, FechaInicio, FechaVencimiento, Condiciones, EstadoGarantiaID, Observaciones)
        VALUES (@OrdenTrabajoID, @VentaID, @FechaInicio, @FechaVencimiento, NULLIF(LTRIM(RTRIM(@Condiciones)), ''),
                @EstadoGarantiaID, NULLIF(LTRIM(RTRIM(@Observaciones)), ''));

        SET @GarantiaID = SCOPE_IDENTITY();

        /* Criterio 2 — varias coberturas, todas en esta transacción. */
        IF @Coberturas IS NOT NULL AND ISJSON(@Coberturas) = 1
        BEGIN
            DECLARE @Tipos TABLE (TipoCuberturaGarantia INT PRIMARY KEY);

            /* `DISTINCT`: el duplicado del DTO se descarta acá, no revienta contra la PK compuesta. */
            INSERT INTO @Tipos (TipoCuberturaGarantia)
            SELECT DISTINCT CAST(valor.value AS INT)
            FROM OPENJSON(@Coberturas) AS valor
            WHERE ISNUMERIC(valor.value) = 1;

            DECLARE @Tipo INT;
            DECLARE cobertura CURSOR LOCAL FAST_FORWARD FOR SELECT TipoCuberturaGarantia FROM @Tipos;

            OPEN cobertura;
            FETCH NEXT FROM cobertura INTO @Tipo;

            WHILE @@FETCH_STATUS = 0
            BEGIN
                EXEC dbo.sp_TiposCuberturaXGarantias_Asignar @GarantiaID = @GarantiaID, @TipoCuberturaGarantia = @Tipo;
                FETCH NEXT FROM cobertura INTO @Tipo;
            END

            CLOSE cobertura;
            DEALLOCATE cobertura;
        END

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

IF OBJECT_ID('dbo.sp_Garantias_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Garantias_Obtener;
GO
/**
 * Una garantía con sus coberturas y el cliente resuelto.
 *
 * El cliente sale **por dos caminos** —orden -> vehículo -> cliente, o venta -> cliente—, porque
 * `Garantias` no tiene `ClienteID`.
 */
CREATE PROCEDURE dbo.sp_Garantias_Obtener
    @GarantiaID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        GarantiaID       = g.GarantiaID,
        OrdenTrabajoID   = g.OrdenTrabajoID,
        OrdenTrabajo     = ot.CodigoOrdenTrabajo,
        VentaID          = g.VentaID,
        Venta            = v.CodigoVenta,
        ClienteID        = ISNULL(cv.ClienteID, v.ClienteID),
        Cliente          = ISNULL(cl.Nombre, clv.Nombre),
        /* `date`: viaja tal cual, **sin conversión de zona** (§11.3 no aplica a `date`). */
        FechaInicio      = g.FechaInicio,
        FechaVencimiento = g.FechaVencimiento,
        Condiciones      = g.Condiciones,
        Observaciones    = g.Observaciones,
        EstadoGarantiaID = g.EstadoGarantiaID,
        Estado           = e.Nombre,
        Coberturas = ISNULL((
            SELECT t.TipoCuberturaGarantia, t.Nombre
            FROM dbo.TiposCuberturaXGarantias x
            INNER JOIN dbo.TiposCuberturasGarantias t ON t.TipoCuberturaGarantia = x.TipoCuberturaGarantia
            WHERE x.GarantiaID = g.GarantiaID
            ORDER BY t.Nombre
            FOR JSON PATH
        ), '[]')
    FROM dbo.Garantias g
    LEFT JOIN dbo.EstadosGarantias e ON e.EstadoGarantiaID = g.EstadoGarantiaID
    LEFT JOIN dbo.OrdenesTrabajo ot  ON ot.OrdenTrabajoID = g.OrdenTrabajoID
    LEFT JOIN dbo.Vehiculos cv       ON cv.VehiculoID = ot.VehiculoID
    LEFT JOIN dbo.Clientes cl        ON cl.ClienteID = cv.ClienteID
    LEFT JOIN dbo.Ventas v           ON v.VentaID = g.VentaID
    LEFT JOIN dbo.Clientes clv       ON clv.ClienteID = v.ClienteID
    WHERE g.GarantiaID = @GarantiaID;
END;
GO
