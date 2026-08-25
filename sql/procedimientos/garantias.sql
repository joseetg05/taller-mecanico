/* QUOTED_IDENTIFIER ON: hosting tiene indices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesion ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con indice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Garantías
   ============================================================

   **Rango de códigos: `521xx`**, el siguiente libre después de pagos
   (`520xx`). Confirmado contra `docs/GUIA-TECNICA.md` §4.3.

   ------------------------------------------------------------
   NOMBRES ALINEADOS CON EL ESQUEMA OFICIAL DEL HOSTING
   ------------------------------------------------------------

   `TiposCoberturasGarantias` tiene la PK `TipoCoberturaGarantiaID`, y
   `EstadosGarantias` usa `EstadoGarantiaID` — las dos con `ID`, y las
   dos conviven en este archivo. El Docker local tenía la tabla
   `TiposCuberturasGarantias` (con el typo «Cubertura») y su PK sin
   `ID`, que rompía los `JOIN` escritos por analogía con `Msg 207`;
   se corrigió al alinear con el esquema oficial.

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
   cobertura **por tipo** en `TiposCoberturaXGarantias`.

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
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(v.Nombre, '/', '_'), '-', '_')), v.Nombre, v.Descripcion, 'garantias', 1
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

/*
 * `garantias/resolver` también para Supervisor: el criterio 1 del #117 dice explícitamente
 * "Como Supervisor o Gerente, quiero registrar la resolución...". Sin esta asignación quedaba
 * sólo para Administrador -- el mismo defecto del #44 que este mismo archivo cita como razón
 * para sembrar y asignar juntos. No hay rol "Gerente" en el catálogo (medido); "Supervisor" es
 * el que corresponde.
 */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, p.PermisoID
FROM dbo.Roles r
CROSS JOIN dbo.Permisos p
WHERE p.Nombre = 'garantias/resolver'
  AND r.Nombre = 'Supervisor'
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = p.PermisoID);
GO

/* ------------------------------------------------------------
   Semillas. `NOT EXISTS` en las dos, porque el archivo se aplica más
   de una vez a lo largo del bloque.
   ------------------------------------------------------------ */
INSERT INTO dbo.TiposCoberturasGarantias (Nombre, Estado)
SELECT v.Nombre, 1
FROM (VALUES ('Servicios realizados'), ('Mano de obra'), ('Repuestos instalados'), ('Productos vendidos')) AS v(Nombre)
WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposCoberturasGarantias t WHERE t.Nombre = v.Nombre);
GO

/*
 * `Vigente` y `Vencida` son **el contrato del #115**, que las diferencia; `Anulada` para dar de baja una
 * garantía sin borrarla. Los nombres no se cambian sin revisar esos tiquetes.
 */
INSERT INTO dbo.EstadosGarantias (Codigo, Nombre, Estado)
SELECT v.Codigo, v.Nombre, 1
FROM (VALUES ('VIGENTE', 'Vigente'), ('VENCIDA', 'Vencida'), ('ANULADA', 'Anulada')) AS v(Codigo, Nombre)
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
            SELECT TipoCoberturaGarantiaID, Nombre
            FROM dbo.TiposCoberturasGarantias
            WHERE Estado = 1
            ORDER BY TipoCoberturaGarantiaID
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
 * **Tolerante al duplicado**: la PK compuesta `(GarantiaID, TipoCoberturaGarantiaID)` ya lo impide, pero un
 * error de clave primaria en la cara del usuario no dice nada. Acá el repetido simplemente no se inserta.
 *
 * Usa el patrón de transacción anidada para que, llamado desde `sp_Garantias_Insertar`, el `ROLLBACK` de
 * aquél lo arrastre.
 */
CREATE PROCEDURE dbo.sp_TiposCuberturaXGarantias_Asignar
    @GarantiaID            INT,
    @TipoCoberturaGarantiaID INT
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
        IF NOT EXISTS (SELECT 1 FROM dbo.TiposCoberturasGarantias
                       WHERE TipoCoberturaGarantiaID = @TipoCoberturaGarantiaID AND Estado = 1)
        BEGIN
            THROW 52105, 'El tipo de cobertura indicado no existe.', 1;
        END

        INSERT INTO dbo.TiposCoberturaXGarantias (GarantiaID, TipoCoberturaGarantiaID)
        SELECT @GarantiaID, @TipoCoberturaGarantiaID
        WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposCoberturaXGarantias
                          WHERE GarantiaID = @GarantiaID AND TipoCoberturaGarantiaID = @TipoCoberturaGarantiaID);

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
            DECLARE @Tipos TABLE (TipoCoberturaGarantiaID INT PRIMARY KEY);

            /* `DISTINCT`: el duplicado del DTO se descarta acá, no revienta contra la PK compuesta. */
            INSERT INTO @Tipos (TipoCoberturaGarantiaID)
            SELECT DISTINCT CAST(valor.value AS INT)
            FROM OPENJSON(@Coberturas) AS valor
            WHERE ISNUMERIC(valor.value) = 1;

            DECLARE @Tipo INT;
            DECLARE cobertura CURSOR LOCAL FAST_FORWARD FOR SELECT TipoCoberturaGarantiaID FROM @Tipos;

            OPEN cobertura;
            FETCH NEXT FROM cobertura INTO @Tipo;

            WHILE @@FETCH_STATUS = 0
            BEGIN
                EXEC dbo.sp_TiposCuberturaXGarantias_Asignar @GarantiaID = @GarantiaID, @TipoCoberturaGarantiaID = @Tipo;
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
            SELECT t.TipoCoberturaGarantiaID, t.Nombre
            FROM dbo.TiposCoberturaXGarantias x
            INNER JOIN dbo.TiposCoberturasGarantias t ON t.TipoCoberturaGarantiaID = x.TipoCoberturaGarantiaID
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

/* ============================================================
   #115 — la consulta de garantías
   ============================================================

   ------------------------------------------------------------
   LA VIGENCIA SE **CALCULA**, NO SE LEE
   ------------------------------------------------------------

   `EstadosGarantias` tiene `Vigente` y `Vencida`, pero **nada
   actualiza el estado cuando pasa la fecha**: una garantía que venció
   ayer sigue diciendo `Vigente` hasta que alguien la toque.

   Así que la vigencia real se calcula comparando `FechaVencimiento`
   contra **la fecha del taller** —no `GETUTCDATE()`, que cerca de
   medianoche da otro día—, y se devuelven **las dos cosas**: el estado
   guardado y la vigencia calculada. Si difieren, la pantalla lo dice.

   Mantener el estado al día sería un proceso aparte, y es un tiquete
   propio.

   ------------------------------------------------------------
   «PRÓXIMA A VENCER» SON 30 DÍAS, DEFINIDOS **ACÁ**
   ------------------------------------------------------------

   Ningún criterio dice cuántos días. `PlazoGarantiasDefault` no sirve:
   es el plazo total, no la antesala del vencimiento.

   El umbral es un parámetro con valor por omisión **30**, y la API y
   la pantalla lo reciben del procedimiento en vez de repetirlo. Un
   umbral repartido entre el SQL y el front se desincroniza.
   ============================================================ */

IF OBJECT_ID('dbo.sp_Garantias_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Garantias_Listar;
GO
/**
 * El listado de garantías (#115). **Sólo lectura**: no notifica (ver
 * `sp_Garantias_NotificarProximasAVencer` y por qué está separado).
 *
 * El cliente y el vehículo se derivan por **dos caminos**: la orden lleva a vehículo y cliente; la venta
 * sólo al cliente. **El vehículo queda vacío en las garantías de venta** —una venta de mostrador no tiene
 * vehículo— y eso es correcto, no un dato faltante.
 *
 * Todos los `JOIN` son `LEFT`: con `INNER` desaparecería la mitad de las garantías.
 */
CREATE PROCEDURE dbo.sp_Garantias_Listar
    @EstadoGarantiaID INT = NULL,
    @ClienteID        INT = NULL,
    /* Sobre la fecha de **vencimiento**: es la que se consulta cuando se buscan garantías por caducar. */
    @Desde            DATE = NULL,
    @Hasta            DATE = NULL,
    @SoloPorVencer    BIT = 0,
    @DiasPorVencer    INT = 30,
    @Pagina           INT = 1,
    @TamanioPagina    INT = 25
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Pag INT = CASE WHEN ISNULL(@Pagina, 1) < 1 THEN 1 ELSE @Pagina END;
    DECLARE @Tam INT = CASE WHEN ISNULL(@TamanioPagina, 25) BETWEEN 1 AND 200 THEN @TamanioPagina ELSE 25 END;
    DECLARE @Dias INT = CASE WHEN ISNULL(@DiasPorVencer, 30) < 0 THEN 30 ELSE @DiasPorVencer END;

    /* **La fecha del taller**, no la UTC: son columnas `date` y cerca de medianoche el día cambia. */
    DECLARE @Hoy DATE = CAST(SYSUTCDATETIME() AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time' AS DATE);

    SELECT
        GarantiaID       = g.GarantiaID,
        OrdenTrabajoID   = g.OrdenTrabajoID,
        OrdenTrabajo     = ot.CodigoOrdenTrabajo,
        VentaID          = g.VentaID,
        Venta            = v.CodigoVenta,
        Documento        = COALESCE(ot.CodigoOrdenTrabajo, v.CodigoVenta),
        ClienteID        = COALESCE(veh.ClienteID, v.ClienteID),
        Cliente          = COALESCE(cl.Nombre, clv.Nombre),
        VehiculoID       = veh.VehiculoID,
        /* Vacío en las garantías de venta: no hay vehículo que mostrar. */
        Vehiculo         = veh.Placa,
        FechaInicio      = g.FechaInicio,
        FechaVencimiento = g.FechaVencimiento,
        EstadoGarantiaID = g.EstadoGarantiaID,
        EstadoGuardado   = e.Nombre,
        /* Criterio 4 — la vigencia **calculada**, que siempre es verdad. */
        Vigencia = CASE
                       WHEN LOWER(ISNULL(e.Nombre, '')) = N'anulada' THEN 'Anulada'
                       WHEN g.FechaVencimiento < @Hoy THEN 'Vencida'
                       WHEN DATEDIFF(DAY, @Hoy, g.FechaVencimiento) <= @Dias THEN 'Por vencer'
                       ELSE 'Vigente'
                   END,
        DiasParaVencer = DATEDIFF(DAY, @Hoy, g.FechaVencimiento),
        /* Si el estado guardado no coincide con la vigencia real, la pantalla muestra las dos. */
        EstadoDesactualizado = CASE
                                   WHEN LOWER(ISNULL(e.Nombre, '')) = N'anulada' THEN CAST(0 AS BIT)
                                   WHEN g.FechaVencimiento < @Hoy AND LOWER(ISNULL(e.Nombre, '')) <> N'vencida' THEN CAST(1 AS BIT)
                                   WHEN g.FechaVencimiento >= @Hoy AND LOWER(ISNULL(e.Nombre, '')) = N'vencida' THEN CAST(1 AS BIT)
                                   ELSE CAST(0 AS BIT)
                               END,
        /*
         * La cobertura del criterio 1: N filas concatenadas para la lista.
         *
         * `STRING_AGG`, no `FOR XML PATH ... .value(...)`: ese método de tipo XML exige
         * `QUOTED_IDENTIFIER ON` al compilar, y el procedimiento se crea con esa opción en `OFF`
         * (convención del proyecto). Compilaba pero **cualquier ejecución** reventaba con `Msg 1934`.
         *
         * **Sin `WITHIN GROUP`**: el destino real es SQL Server 2019 (hosting), y esa cláusula de
         * `STRING_AGG` es exclusiva de 2022. El orden alfabético no es crítico para una lista corta
         * de tipos de cobertura.
         */
        Coberturas = (
            SELECT STRING_AGG(t.Nombre, ', ')
            FROM dbo.TiposCoberturaXGarantias x
            INNER JOIN dbo.TiposCoberturasGarantias t ON t.TipoCoberturaGarantiaID = x.TipoCoberturaGarantiaID
            WHERE x.GarantiaID = g.GarantiaID
        ),
        Condiciones    = g.Condiciones,
        Observaciones  = g.Observaciones,
        DiasUmbral     = @Dias,
        TotalRegistros = COUNT(*) OVER()
    FROM dbo.Garantias g
    LEFT JOIN dbo.EstadosGarantias e  ON e.EstadoGarantiaID = g.EstadoGarantiaID
    LEFT JOIN dbo.OrdenesTrabajo ot   ON ot.OrdenTrabajoID = g.OrdenTrabajoID
    LEFT JOIN dbo.Vehiculos veh       ON veh.VehiculoID = ot.VehiculoID
    LEFT JOIN dbo.Clientes cl         ON cl.ClienteID = veh.ClienteID
    LEFT JOIN dbo.Ventas v            ON v.VentaID = g.VentaID
    LEFT JOIN dbo.Clientes clv        ON clv.ClienteID = v.ClienteID
    WHERE (@EstadoGarantiaID IS NULL OR g.EstadoGarantiaID = @EstadoGarantiaID)
      /* El filtro es sobre el cliente **derivado**: si se hiciera antes de los JOIN se perderían las de venta. */
      AND (@ClienteID IS NULL OR COALESCE(veh.ClienteID, v.ClienteID) = @ClienteID)
      AND (@Desde IS NULL OR g.FechaVencimiento >= @Desde)
      AND (@Hasta IS NULL OR g.FechaVencimiento <= @Hasta)
      AND (@SoloPorVencer = 0
           OR (g.FechaVencimiento >= @Hoy
               AND DATEDIFF(DAY, @Hoy, g.FechaVencimiento) <= @Dias
               AND LOWER(ISNULL(e.Nombre, '')) <> N'anulada'))
    ORDER BY g.FechaVencimiento ASC, g.GarantiaID ASC
    OFFSET ((@Pag - 1) * @Tam) ROWS FETCH NEXT @Tam ROWS ONLY;
END;
GO

IF OBJECT_ID('dbo.sp_Garantias_NotificarProximasAVencer', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Garantias_NotificarProximasAVencer;
GO
/**
 * Genera las notificaciones de garantías próximas a vencer (#115, criterio 3).
 *
 * **Está separado del listado a propósito.** Si la notificación se generara al abrir la pantalla, cada
 * recarga crearía filas nuevas y la campana se llenaría de duplicados: es el defecto que el #91 documentó.
 * Este procedimiento se dispara una vez al día —o desde el módulo de notificaciones del #118—.
 *
 * **No escribe `Notificaciones` directo**: llama a `sp_Notificaciones_Insertar`, el escritor único.
 *
 * Reinserta **cuando la garantía cambia de ventana** (30 -> 7 días) y no antes: el mensaje lleva la
 * ventana —y **no** los días que faltan, que cambiarían a diario—, así que la guarda de idempotencia lo
 * distingue solo. Una garantía que sigue en la misma ventana no vuelve a avisar **aunque el usuario ya
 * haya leído el aviso**: para eso se pasa `@SoloSiNoLeida = 0`.
 */
CREATE PROCEDURE dbo.sp_Garantias_NotificarProximasAVencer
    @Ventanas   VARCHAR(100) = '30,7',
    @Generadas  INT = NULL OUTPUT,
    /**
     * `1` cuando se llama directo (por omisión); `0` cuando lo llama `sp_Notificaciones_GenerarPendientes`,
     * que ya devuelve su propio conjunto de resultados.
     *
     * **No es `@@NESTLEVEL`, a propósito** — mismo motivo que `sp_TiposNotificaciones_Sembrar`: el
     * driver de la API ejecuta cada `.query()` vía `sp_executesql`, que ya suma un nivel de anidamiento
     * por sí solo. Medido: `POST /garantias/notificar-por-vencer` llegaba a este procedimiento en
     * `@@NESTLEVEL = 2`, no `1`, así que la guarda vieja (`IF @@NESTLEVEL <= 1`) nunca era cierta desde
     * la API — el `SELECT` final no salía nunca, el driver devolvía ningún `recordset`, y el servicio
     * reventaba con `TypeError: Cannot read properties of undefined (reading '0')` al leer `filas[0]`.
     * Por `sqlcmd` sí funcionaba (batch plano, sin `sp_executesql`), que es por qué pasó desapercibido
     * hasta que se probó el botón real de la pantalla.
     */
    @ConSelect  BIT = 1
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

        SET @Generadas = 0;

        /* El tipo se siembra acá con `NOT EXISTS`, coordinado con el #90 para no duplicar nombres. */
        INSERT INTO dbo.TiposNotificaciones (Nombre, Estado)
        SELECT N'Garantía por vencer', 1
        WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposNotificaciones WHERE LOWER(Nombre) = N'garantía por vencer');

        DECLARE @Tipo INT = (SELECT TOP 1 TipoNotificacionID FROM dbo.TiposNotificaciones
                             WHERE LOWER(Nombre) = N'garantía por vencer' AND Estado = 1
                             ORDER BY TipoNotificacionID);

        IF @Tipo IS NULL
        BEGIN
            THROW 52110, 'Falta el tipo de notificación de garantías.', 1;
        END

        DECLARE @Hoy DATE = CAST(SYSUTCDATETIME() AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time' AS DATE);

        /* La ventana **más chica** que cada garantía alcanza: primero «faltan 7», después «faltan 30». */
        DECLARE @Pendientes TABLE (GarantiaID INT PRIMARY KEY, Ventana INT, Documento VARCHAR(50), Vence DATE);

        INSERT INTO @Pendientes (GarantiaID, Ventana, Documento, Vence)
        SELECT g.GarantiaID,
               MIN(CAST(v.value AS INT)),
               COALESCE(ot.CodigoOrdenTrabajo, ve.CodigoVenta, CONCAT('Garantía ', g.GarantiaID)),
               g.FechaVencimiento
        FROM dbo.Garantias g
        LEFT JOIN dbo.EstadosGarantias e ON e.EstadoGarantiaID = g.EstadoGarantiaID
        LEFT JOIN dbo.OrdenesTrabajo ot  ON ot.OrdenTrabajoID = g.OrdenTrabajoID
        LEFT JOIN dbo.Ventas ve          ON ve.VentaID = g.VentaID
        CROSS APPLY STRING_SPLIT(@Ventanas, ',') AS v
        WHERE LOWER(ISNULL(e.Nombre, '')) <> N'anulada'
          AND g.FechaVencimiento >= @Hoy
          AND DATEDIFF(DAY, @Hoy, g.FechaVencimiento) <= CAST(v.value AS INT)
        GROUP BY g.GarantiaID, g.FechaVencimiento, ot.CodigoOrdenTrabajo, ve.CodigoVenta;

        DECLARE @GarantiaID INT, @Ventana INT, @Documento VARCHAR(50), @Vence DATE, @Insertadas INT;
        DECLARE aviso CURSOR LOCAL FAST_FORWARD FOR SELECT GarantiaID, Ventana, Documento, Vence FROM @Pendientes;

        OPEN aviso;
        FETCH NEXT FROM aviso INTO @GarantiaID, @Ventana, @Documento, @Vence;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            /*
             * El mensaje **no lleva los días que faltan**: cambiaría todos los días y la guarda de
             * idempotencia dejaría de reconocerlo, con lo que el proceso diario duplicaría el aviso.
             * Lleva la ventana, que es justo lo que distingue «faltan menos de 30» de «faltan menos de 7».
             */
            DECLARE @Mensaje VARCHAR(400) =
                CONCAT('La garantía de ', @Documento, ' vence el ', FORMAT(@Vence, 'dd/MM/yyyy'),
                       ' (aviso de ', CAST(@Ventana AS VARCHAR(10)), ' días).');

            EXEC dbo.sp_Notificaciones_Insertar
                @TipoNotificacionID = @Tipo,
                @Mensaje = @Mensaje,
                @TablaReferencia = 'Garantias',
                @RegistroReferenciaID = @GarantiaID,
                @ClavePermiso = 'garantias/consultar',
                /* El aviso es **único por ventana**, leído o no: la garantía sigue siendo la misma. */
                @SoloSiNoLeida = 0,
                @Insertadas = @Insertadas OUTPUT;

            SET @Generadas = @Generadas + ISNULL(@Insertadas, 0);
            FETCH NEXT FROM aviso INTO @GarantiaID, @Ventana, @Documento, @Vence;
        END

        CLOSE aviso;
        DEALLOCATE aviso;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        /*
         * El conjunto de resultados sólo cuando se llama directo. Llamado desde
         * `sp_Notificaciones_GenerarPendientes` (#118) ensuciaría su salida: el driver entrega el primer
         * conjunto y el del barrido dejaría de ser el primero.
         */
        IF @ConSelect = 1
        BEGIN
            SELECT Generadas = @Generadas;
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

/* ============================================================
   #116 — el reclamo de garantía
   ============================================================

   `EstadosReclamosGarantias` estaba vacía. Los tres nombres —`Pendiente`,
   `Procede`, `No procede`— **son el contrato del #117**, que cierra el
   reclamo con los dos últimos.

   Y otra trampa de nombres: `EstadoReclamoGarantiaID` **sí** lleva
   `ID`, a diferencia de `TipoCoberturaGarantiaID` del #114. En el mismo
   archivo hay de las dos formas.
   ============================================================ */
INSERT INTO dbo.EstadosReclamosGarantias (Codigo, Nombre, Estado)
SELECT v.Codigo, v.Nombre, 1
FROM (VALUES ('PENDIENTE', 'Pendiente'), ('PROCEDE', 'Procede'), ('NO_PROCEDE', 'No procede')) AS v(Codigo, Nombre)
WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosReclamosGarantias e WHERE e.Nombre = v.Nombre);
GO

IF OBJECT_ID('dbo.sp_ReclamosGarantias_ListarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ReclamosGarantias_ListarEstados;
GO
CREATE PROCEDURE dbo.sp_ReclamosGarantias_ListarEstados
AS
BEGIN
    SET NOCOUNT ON;

    SELECT EstadoReclamoGarantiaID, Nombre
    FROM dbo.EstadosReclamosGarantias
    WHERE Estado = 1
    ORDER BY EstadoReclamoGarantiaID;
END;
GO

IF OBJECT_ID('dbo.sp_ReclamosGarantias_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ReclamosGarantias_Insertar;
GO
/**
 * Registra un reclamo de garantía (#116).
 *
 * **El criterio 2 vive acá, no sólo en el front.** Si la garantía está vencida y no viene
 * `@ConfirmadoVencida = 1`, el procedimiento rechaza con el literal del criterio: una advertencia que
 * sólo existe en la pantalla la saltea cualquier `curl`. Con la confirmación, **guarda**: el criterio
 * pide advertir, no bloquear.
 *
 * La vigencia se **calcula por fecha** contra el día del taller, no se le cree al estado guardado, que
 * nadie actualiza al vencer (#115 §2.c). Consultarlo daría una advertencia que no aparece nunca.
 *
 * `DescripcionProblema` es `varchar(300)` y **nullable en la base**: la obligatoriedad del criterio 3 la
 * ponen el DTO y este `THROW`. Que la tabla lo permita no significa que el sistema deba.
 *
 * Criterio 4 — la notificación es **best-effort**: va dentro de la transacción pero con su propio
 * `TRY/CATCH`, así que un problema con las notificaciones **no** hace perder el reclamo. El criterio 6 de
 * este tiquete, a diferencia del resto del rango, no pide transacción; se abre igual porque no cuesta
 * nada, y el reclamo es el dato que importa: vive en su tabla, no en la campana.
 */
CREATE PROCEDURE dbo.sp_ReclamosGarantias_Insertar
    @GarantiaID          INT,
    @DescripcionProblema VARCHAR(300),
    @UsuarioRegistroID   INT,
    @FechaReclamo        DATETIME2(3) = NULL,
    @ConfirmadoVencida   BIT = 0,
    @ReclamoGarantiaID   INT = NULL OUTPUT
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

        /* Criterio 3, literal exacto. */
        IF @DescripcionProblema IS NULL OR LTRIM(RTRIM(@DescripcionProblema)) = ''
        BEGIN
            THROW 52111, 'Debe describir el problema reportado.', 1;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.Garantias WHERE GarantiaID = @GarantiaID)
        BEGIN
            THROW 52106, 'La garantía indicada no existe.', 1;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioRegistroID)
        BEGIN
            THROW 52112, 'El usuario que registra el reclamo no existe.', 1;
        END

        DECLARE @Hoy DATE = CAST(SYSUTCDATETIME() AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time' AS DATE);
        DECLARE @Vence DATE = (SELECT FechaVencimiento FROM dbo.Garantias WHERE GarantiaID = @GarantiaID);

        /* Criterio 2, literal exacto. Advertencia, **no bloqueo**: con la confirmación sigue de largo. */
        IF @Vence < @Hoy AND ISNULL(@ConfirmadoVencida, 0) = 0
        BEGIN
            THROW 52113, 'La garantía está vencida. ¿Desea registrar el reclamo de todos modos?', 1;
        END

        DECLARE @EstadoPendiente INT =
            (SELECT TOP 1 EstadoReclamoGarantiaID FROM dbo.EstadosReclamosGarantias
             WHERE Nombre = 'Pendiente' AND Estado = 1 ORDER BY EstadoReclamoGarantiaID);

        IF @EstadoPendiente IS NULL
        BEGIN
            THROW 52114, 'Falta sembrar los estados de reclamo de garantía.', 1;
        END

        /* Criterio 4 — nace **pendiente**, siempre. El estado inicial no lo elige quien reclama. */
        INSERT INTO dbo.ReclamosGarantias
            (GarantiaID, FechaReclamo, DescripcionProblema, Resolucion, FechaResolucion, UsuarioRegistroID, EstadoReclamoGarantiaID)
        VALUES (@GarantiaID, ISNULL(@FechaReclamo, SYSUTCDATETIME()), LTRIM(RTRIM(@DescripcionProblema)),
                NULL, NULL, @UsuarioRegistroID, @EstadoPendiente);

        SET @ReclamoGarantiaID = SCOPE_IDENTITY();

        BEGIN TRY
            /*
             * Criterio 4 — «los usuarios con permiso para resolverlo» son los de la clave
             * `garantias/resolver`, que creó el #114. Si **nadie** la tiene, no es un error: cero
             * notificaciones y el reclamo queda igual.
             */
            INSERT INTO dbo.TiposNotificaciones (Nombre, Estado)
            SELECT N'Reclamo de garantía', 1
            WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposNotificaciones WHERE LOWER(Nombre) = N'reclamo de garantía');

            DECLARE @Tipo INT = (SELECT TOP 1 TipoNotificacionID FROM dbo.TiposNotificaciones
                                 WHERE LOWER(Nombre) = N'reclamo de garantía' AND Estado = 1
                                 ORDER BY TipoNotificacionID);

            DECLARE @Documento VARCHAR(50) =
                (SELECT COALESCE(ot.CodigoOrdenTrabajo, v.CodigoVenta, CONCAT('Garantía ', g.GarantiaID))
                 FROM dbo.Garantias g
                 LEFT JOIN dbo.OrdenesTrabajo ot ON ot.OrdenTrabajoID = g.OrdenTrabajoID
                 LEFT JOIN dbo.Ventas v ON v.VentaID = g.VentaID
                 WHERE g.GarantiaID = @GarantiaID);

            DECLARE @MensajeReclamo VARCHAR(400) =
                CONCAT('Nuevo reclamo de garantía (', @Documento, '): ',
                       LEFT(LTRIM(RTRIM(@DescripcionProblema)), 200));

            /* **No se escribe `Notificaciones` directo**: el escritor único vive en `notificaciones.sql`. */
            EXEC dbo.sp_Notificaciones_Insertar
                @TipoNotificacionID = @Tipo,
                @Mensaje = @MensajeReclamo,
                @TablaReferencia = 'ReclamosGarantias',
                @RegistroReferenciaID = @ReclamoGarantiaID,
                @ClavePermiso = 'garantias/resolver';
        END TRY
        BEGIN CATCH
            /*
             * Se traga el error a propósito: la notificación es un aviso, no el dato. **Nada de `THROW`
             * acá.** Es la misma decisión que la alerta de existencia mínima del #90.
             */
            DECLARE @Ignorado VARCHAR(200) = ERROR_MESSAGE();
        END CATCH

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

IF OBJECT_ID('dbo.sp_ReclamosGarantias_ListarPorGarantia', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ReclamosGarantias_ListarPorGarantia;
GO
/** Los reclamos de una garantía, para el detalle. Sólo lectura. */
CREATE PROCEDURE dbo.sp_ReclamosGarantias_ListarPorGarantia
    @GarantiaID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        ReclamoGarantiaID   = r.ReclamoGarantiaID,
        GarantiaID          = r.GarantiaID,
        /* `datetime2`: **sí** es un instante y sale con `enIsoUtc`, al revés que las fechas `date`. */
        FechaReclamo        = r.FechaReclamo,
        DescripcionProblema = r.DescripcionProblema,
        Resolucion          = r.Resolucion,
        FechaResolucion     = r.FechaResolucion,
        UsuarioRegistroID   = r.UsuarioRegistroID,
        Registro            = ISNULL(emp.Nombre, u.NombreUsuario),
        EstadoReclamoGarantiaID = r.EstadoReclamoGarantiaID,
        Estado              = e.Nombre
    FROM dbo.ReclamosGarantias r
    LEFT JOIN dbo.EstadosReclamosGarantias e ON e.EstadoReclamoGarantiaID = r.EstadoReclamoGarantiaID
    LEFT JOIN dbo.Usuarios u  ON u.UsuarioID = r.UsuarioRegistroID
    LEFT JOIN dbo.Empleados emp ON emp.EmpleadoID = u.EmpleadoID
    WHERE r.GarantiaID = @GarantiaID
    ORDER BY r.FechaReclamo DESC, r.ReclamoGarantiaID DESC;
END;
GO

/* ============================================================
   #117 — resolver el reclamo
   ============================================================

   ------------------------------------------------------------
   EL «RESULTADO» ES EL ESTADO, Y EL USUARIO NO TIENE COLUMNA
   ------------------------------------------------------------

   `ReclamosGarantias` no tiene `Resultado` ni `Procede bit`: lo que hay
   es `EstadoReclamoGarantiaID` + `Resolucion` + `FechaResolucion`. El
   resultado del criterio 1 se representa con el estado —`Procede` o
   `No procede`, los que sembró el #116— y no hace falta pedir nada.

   Lo que **sí** falta es `UsuarioResuelveID`. Sólo está
   `UsuarioRegistroID`, que es **quien abrió** el reclamo: pisarlo sería
   borrar un dato. Así que quién resolvió queda **sólo en la bitácora**,
   y por eso ese registro es **obligatorio y transaccional** —no
   best-effort—, igual que el motivo de anulación del #104.

   Pedido de esquema: `ReclamosGarantias.UsuarioResuelveID int NULL`.

   ------------------------------------------------------------
   `FechaResolucion` ES `datetime2`, NO `date`
   ------------------------------------------------------------

   Al revés que las fechas de `Garantias`: acá **sí** aplica todo lo de
   UTC. En el mismo módulo conviven columnas con reglas opuestas.
   ============================================================ */

IF OBJECT_ID('dbo.sp_ReclamosGarantias_Resolver', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ReclamosGarantias_Resolver;
GO
/**
 * Resuelve un reclamo (#117).
 *
 * `@EstadoReclamoGarantiaID` tiene que ser un estado de cierre —`Procede` o `No procede`—: dejarlo en
 * `Pendiente` no es resolver.
 *
 * **Un reclamo resuelto no se resuelve otra vez.** El estado se lee con `UPDLOCK, HOLDLOCK` dentro de la
 * transacción: sin eso, dos clics dejan dos resoluciones y la última gana sin dejar rastro de la primera.
 *
 * La bitácora de quién resolvió es **parte de la transacción**, no un aviso: es el único lugar donde ese
 * dato existe.
 */
CREATE PROCEDURE dbo.sp_ReclamosGarantias_Resolver
    @ReclamoGarantiaID       INT,
    @EstadoReclamoGarantiaID INT,
    @Resolucion              VARCHAR(300),
    @UsuarioResuelveID       INT,
    @FechaResolucion         DATETIME2(3) = NULL,
    @DireccionIp             VARCHAR(45) = NULL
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

        /* Criterio 1: la descripción es obligatoria aunque la columna admita nulos. */
        IF @Resolucion IS NULL OR LTRIM(RTRIM(@Resolucion)) = ''
        BEGIN
            THROW 52115, 'Debe describir la resolución del reclamo.', 1;
        END

        DECLARE @EstadoActual INT, @NombreActual VARCHAR(100);

        SELECT @EstadoActual = r.EstadoReclamoGarantiaID, @NombreActual = e.Nombre
        FROM dbo.ReclamosGarantias r WITH (UPDLOCK, HOLDLOCK)
        LEFT JOIN dbo.EstadosReclamosGarantias e ON e.EstadoReclamoGarantiaID = r.EstadoReclamoGarantiaID
        WHERE r.ReclamoGarantiaID = @ReclamoGarantiaID;

        IF @EstadoActual IS NULL
        BEGIN
            THROW 52116, 'El reclamo indicado no existe.', 1;
        END

        IF LOWER(ISNULL(@NombreActual, '')) <> 'pendiente'
        BEGIN
            THROW 52117, 'El reclamo ya fue resuelto.', 1;
        END

        DECLARE @NombreNuevo VARCHAR(100) =
            (SELECT Nombre FROM dbo.EstadosReclamosGarantias WHERE EstadoReclamoGarantiaID = @EstadoReclamoGarantiaID AND Estado = 1);

        IF @NombreNuevo IS NULL
        BEGIN
            THROW 52118, 'El resultado indicado no existe.', 1;
        END

        IF LOWER(@NombreNuevo) = 'pendiente'
        BEGIN
            THROW 52119, 'Debe indicar si el reclamo procede o no procede.', 1;
        END

        /* `datetime2`: acá **sí** se guarda el instante UTC. */
        UPDATE dbo.ReclamosGarantias
        SET EstadoReclamoGarantiaID = @EstadoReclamoGarantiaID,
            Resolucion              = LTRIM(RTRIM(@Resolucion)),
            FechaResolucion         = ISNULL(@FechaResolucion, SYSUTCDATETIME())
        WHERE ReclamoGarantiaID = @ReclamoGarantiaID;

        /*
         * Criterio 4 — **quién resolvió**. `ReclamosGarantias` no tiene `UsuarioResuelveID`, así que este
         * `INSERT` es el único registro del dato: va **dentro de la transacción** y sin `TRY/CATCH`. Si
         * falla, se cae toda la resolución, que es lo correcto: resolver sin saber quién no sirve.
         *
         * `Descripcion` es `varchar(300)` CP1252: se recorta contando el prefijo y se escribe `->`,
         * **nunca la flecha**, que se guarda como `?`.
         */
        DECLARE @Descripcion VARCHAR(300) =
            LEFT(CONCAT('Reclamo ', @ReclamoGarantiaID, ' resuelto: ', @NombreActual, ' -> ', @NombreNuevo,
                        '. ', LTRIM(RTRIM(@Resolucion))), 300);

        INSERT INTO dbo.Bitacoras (UsuarioID, Modulo, Accion, TipoOperacion, TablaAfectada, RegistroAfectadoID,
                                   ValoresAnteriores, ValoresNuevos, Descripcion, DireccionIP, FechaHora)
        VALUES (@UsuarioResuelveID, 'Garantias', 'Reclamo resuelto', 'UPDATE', 'ReclamosGarantias', @ReclamoGarantiaID,
                CONCAT('{"estado":"', @NombreActual, '"}'),
                CONCAT('{"estado":"', @NombreNuevo, '"}'),
                @Descripcion, @DireccionIp, SYSUTCDATETIME());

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

IF OBJECT_ID('dbo.sp_ReclamosGarantias_ObtenerContextoOrden', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ReclamosGarantias_ObtenerContextoOrden;
GO
/**
 * Lo que hace falta para la orden de garantía del criterio 2, y **si se puede hacer**.
 *
 * Tres cosas que el esquema decide:
 *
 * - **no hay marca de «sin costo»** ni en `OrdenesTrabajo` ni en sus líneas: la orden se genera con las
 *   líneas en **precio cero**, que da total cero, pero **no queda registrada la razón**;
 * - **`OrdenesTrabajo.CotizacionID` es `NOT NULL`**: no se puede crear una orden sin cotización, así que
 *   se reusa la de la orden original de la garantía;
 * - **una garantía de venta no tiene vehículo** (#115 §2.a), y una orden lo exige → para esas garantías
 *   **el criterio 2 no aplica**, y la opción se oculta.
 */
CREATE PROCEDURE dbo.sp_ReclamosGarantias_ObtenerContextoOrden
    @ReclamoGarantiaID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        ReclamoGarantiaID = r.ReclamoGarantiaID,
        GarantiaID        = g.GarantiaID,
        OrdenOrigenID     = g.OrdenTrabajoID,
        OrdenOrigen       = ot.CodigoOrdenTrabajo,
        VehiculoID        = ot.VehiculoID,
        Vehiculo          = veh.Placa,
        CotizacionID      = ot.CotizacionID,
        ClienteID         = ot.ClienteID,
        /* Sin orden de origen no hay vehículo ni cotización: el criterio 2 no se puede cumplir. */
        PuedeGenerarOrden = CASE WHEN ot.OrdenTrabajoID IS NOT NULL THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END
    FROM dbo.ReclamosGarantias r
    INNER JOIN dbo.Garantias g ON g.GarantiaID = r.GarantiaID
    LEFT JOIN dbo.OrdenesTrabajo ot ON ot.OrdenTrabajoID = g.OrdenTrabajoID
    LEFT JOIN dbo.Vehiculos veh ON veh.VehiculoID = ot.VehiculoID
    WHERE r.ReclamoGarantiaID = @ReclamoGarantiaID;
END;
GO
