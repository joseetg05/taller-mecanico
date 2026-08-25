/* QUOTED_IDENTIFIER ON: hosting tiene indices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesion ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con indice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Notificaciones — el escritor único de `Notificaciones`
   ============================================================

   **Rango de códigos: `522xx`**, el siguiente libre después de
   garantías (`521xx`). Confirmado contra `docs/GUIA-TECNICA.md` §4.3.

   ------------------------------------------------------------
   POR QUÉ ESTE ARCHIVO NACE EN EL #115 Y NO EN EL #118
   ------------------------------------------------------------

   El #118 es el dueño del módulo, pero **el #115 va antes en el orden
   de trabajo** y su criterio 3 pide generar una notificación cuando
   una garantía está por vencer.

   Dos módulos insertando en `Notificaciones` es el problema que costó
   tres tiquetes desenredar con `ExistenciasProductos`. Así que:

     - **`sp_Notificaciones_Insertar` es el único procedimiento que
       inserta en `Notificaciones`**, y vive acá;
     - el **#115** lo invoca desde `sp_Garantias_NotificarProximasAVencer`;
     - el **#118** lo extiende en este mismo archivo y **reemplaza el
       INSERT directo que el #90 dejó en `inventario.sql`**.

   Es la misma decisión que `sp_Facturas_Insertar`, que nació en el
   #102 y el #106 extendió.
   ============================================================ */

IF OBJECT_ID('dbo.sp_Notificaciones_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_Insertar;
GO
/**
 * Inserta una notificación para **todos los usuarios activos con una clave de permiso**.
 *
 * `@ClavePermiso` decide a quién le llega: notificar a todo el mundo llena campanas ajenas.
 *
 * **Es idempotente**: no vuelve a insertar mientras exista una notificación **no leída** del mismo tipo
 * para el mismo registro y el mismo usuario. Sin eso, un proceso diario duplica la campana en una semana
 * —es el defecto que el #91 documentó para la alerta de existencia mínima—.
 *
 * `@Ventana` distingue avisos sucesivos del mismo hecho: «faltan 30 días» y «faltan 7» son notificaciones
 * distintas aunque hablen de la misma garantía. Viaja dentro del mensaje, que es lo que el esquema
 * permite comparar; `Notificaciones` no tiene una columna para esto.
 */
CREATE PROCEDURE dbo.sp_Notificaciones_Insertar
    @TipoNotificacionID INT,
    @Mensaje            VARCHAR(400),
    @TablaReferencia    VARCHAR(100) = NULL,
    @RegistroReferenciaID INT = NULL,
    @ClavePermiso       VARCHAR(100) = NULL,
    @UsuarioDestinoID   INT = NULL,
    /**
     * Con `1` —el valor por omisión, el del #90— se puede volver a avisar lo mismo una vez que el
     * usuario leyó el aviso anterior: sirve para hechos que **vuelven a ocurrir**, como un producto que
     * cae otra vez bajo el mínimo.
     *
     * Con `0` el aviso es **único por mensaje**, leído o no: sirve para hechos que siguen siendo el
     * mismo, como una garantía que sigue por vencer. Sin esto, el proceso diario del #115 vuelve a
     * llenar la campana en cuanto alguien marca la notificación como leída.
     */
    @SoloSiNoLeida      BIT = 1,
    @Insertadas         INT = NULL OUTPUT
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

        IF NOT EXISTS (SELECT 1 FROM dbo.TiposNotificaciones WHERE TipoNotificacionID = @TipoNotificacionID AND Estado = 1)
        BEGIN
            THROW 52201, 'El tipo de notificación indicado no existe.', 1;
        END

        IF @ClavePermiso IS NULL AND @UsuarioDestinoID IS NULL
        BEGIN
            THROW 52202, 'Debe indicar el usuario destino o la clave de permiso que decide a quién notificar.', 1;
        END

        DECLARE @Destinos TABLE (UsuarioID INT PRIMARY KEY);

        IF @UsuarioDestinoID IS NOT NULL
        BEGIN
            INSERT INTO @Destinos (UsuarioID)
            SELECT UsuarioID FROM dbo.Usuarios WHERE UsuarioID = @UsuarioDestinoID AND Estado = 1;
        END
        ELSE
        BEGIN
            INSERT INTO @Destinos (UsuarioID)
            SELECT DISTINCT u.UsuarioID
            FROM dbo.Usuarios u
            INNER JOIN dbo.RolesXUsuarios ru ON ru.UsuarioID = u.UsuarioID
            INNER JOIN dbo.PermisosXRoles pr ON pr.RolID = ru.RolID
            INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
            WHERE u.Estado = 1 AND p.Nombre = @ClavePermiso;
        END

        INSERT INTO dbo.Notificaciones
            (TipoNotificacionID, Mensaje, UsuarioDestinoID, TablaReferencia, RegistroReferenciaID, FechaGeneracion, NotificacionLeida, EnviadaPorCorreo)
        SELECT @TipoNotificacionID, @Mensaje, d.UsuarioID, @TablaReferencia, @RegistroReferenciaID, SYSUTCDATETIME(), 0, 0
        FROM @Destinos d
        /* La guarda de idempotencia: mismo tipo, mismo registro y mismo mensaje (ver `@SoloSiNoLeida`). */
        WHERE NOT EXISTS (
            SELECT 1 FROM dbo.Notificaciones n
            WHERE n.TipoNotificacionID = @TipoNotificacionID
              AND n.UsuarioDestinoID = d.UsuarioID
              AND ISNULL(n.TablaReferencia, '') = ISNULL(@TablaReferencia, '')
              AND ISNULL(n.RegistroReferenciaID, -1) = ISNULL(@RegistroReferenciaID, -1)
              AND n.Mensaje = @Mensaje
              AND (@SoloSiNoLeida = 0 OR n.NotificacionLeida = 0)
        );

        SET @Insertadas = @@ROWCOUNT;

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
   #118 — la consolidación y los eventos automáticos
   ============================================================

   ------------------------------------------------------------
   LO PRIMERO ERA CONSOLIDAR, NO CONSTRUIR
   ------------------------------------------------------------

   El #90 había dejado dentro de `inventario.sql` un `INSERT` directo
   a `Notificaciones` y tres procedimientos del módulo. Con este
   tiquete:

     - el `INSERT` de `sp_MovimientosInventario_Insertar` **llama a
       `sp_Notificaciones_Insertar`**;
     - `sp_Notificaciones_MarcarLeida` y el listado **viven acá**, ya
       generalizados: el #119 los necesita para todas las
       notificaciones, no sólo las de inventario;
     - la semilla de tipos pasa a `sp_TiposNotificaciones_Sembrar`.

   Sin eso quedaban **dos escritores de `Notificaciones`**, que es
   exactamente lo que costó tres tiquetes desenredar con
   `ExistenciasProductos`.

   ------------------------------------------------------------
   OCHO DE LOS NUEVE EVENTOS
   ------------------------------------------------------------

   **«Saldos vencidos» no se puede generar**: `Facturas` no tiene
   fecha de vencimiento ni plazo de crédito. Es la misma columna que
   pide el #96 para compras y el #110 para el listado de facturas —la
   tercera vez que aparece en el rango—.

   No se inventa un vencimiento a N días de la emisión: el usuario le
   creería. El evento queda **pendiente de la columna**, y ni siquiera
   se siembra su tipo, para que no aparezca un filtro que nunca trae
   nada.
   ============================================================ */

IF OBJECT_ID('dbo.sp_TiposNotificaciones_Sembrar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposNotificaciones_Sembrar;
GO
/**
 * Los tipos de los ocho eventos implementables.
 *
 * `Existencia mínima` **reusa el nombre que sembró el #90**: cambiarlo dejaría huérfanas las
 * notificaciones ya generadas. `Garantía por vencer` y `Reclamo de garantía` los estrenaron el #115 y el
 * #116; están acá para que el archivo alcance por sí solo.
 */
CREATE PROCEDURE dbo.sp_TiposNotificaciones_Sembrar
    /**
     * `1` cuando se llama directo (por omisión); `0` cuando lo llama otro procedimiento que ya va a
     * devolver su propio conjunto de resultados.
     *
     * **No es `@@NESTLEVEL`, a propósito.** Ese fue el diseño original y se veía bien en `sqlcmd`, pero
     * el driver de la API (`mssql`/TypeORM) ejecuta cada `.query()` **vía `sp_executesql`**, que ya
     * suma un nivel de anidamiento por sí solo — medido: una llamada "directa" desde la API llega a
     * este procedimiento en `@@NESTLEVEL = 2`, no `1`. Con la guarda vieja, `IF @@NESTLEVEL <= 1`
     * nunca era cierto llamado desde la API, así que el `SELECT` final no salía nunca y
     * `GET /notificaciones/tipos` reventaba con un 500 (`filas` quedaba `undefined`). Por `sqlcmd` sí
     * funcionaba, que es por qué pasó desapercibido hasta que se probó vía HTTP real.
     */
    @ConSelect BIT = 1
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.TiposNotificaciones (Nombre, Estado)
    SELECT v.Nombre, 1
    FROM (VALUES
            (N'Existencia mínima'),
            (N'Cotización pendiente'),
            (N'Vehículo listo para entrega'),
            (N'Cita próxima'),
            (N'Factura pendiente'),
            (N'Garantía por vencer'),
            (N'Reclamo de garantía'),
            (N'Orden atrasada'),
            (N'Repuestos pendientes de recibir')
         ) AS v(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposNotificaciones t WHERE LOWER(t.Nombre) = LOWER(v.Nombre));

    /*
     * El conjunto de resultados sólo cuando se llama directo. Desde
     * `sp_Notificaciones_GenerarPendientes` este `SELECT` sería **el primero**, y el driver de la API
     * entrega sólo ése: el barrido reportaría cero generadas aunque hubiera insertado. Pasó, y por eso
     * está la guarda.
     */
    IF @ConSelect = 1
    BEGIN
        SELECT TipoNotificacionID, Nombre, Estado FROM dbo.TiposNotificaciones ORDER BY TipoNotificacionID;
    END
END;
GO

IF OBJECT_ID('dbo.sp_Notificaciones_ExistePendiente', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_ExistePendiente;
GO
/**
 * ¿Ya hay una notificación viva de este evento para este usuario? (#118, criterio 3.)
 *
 * Existe como procedimiento porque el criterio 6 lo nombra, pero **la comprobación de verdad la hace
 * `sp_Notificaciones_Insertar` en el mismo `INSERT`**: un `SELECT` desde la API y un `INSERT` en SQL son
 * una carrera, y con nueve eventos por barrido la carrera se pierde seguido.
 */
CREATE PROCEDURE dbo.sp_Notificaciones_ExistePendiente
    @TipoNotificacionID   INT,
    @UsuarioDestinoID     INT,
    @TablaReferencia      VARCHAR(100) = NULL,
    @RegistroReferenciaID INT = NULL,
    @Existe               BIT = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;

    SET @Existe = CASE WHEN EXISTS (
        SELECT 1 FROM dbo.Notificaciones n
        WHERE n.TipoNotificacionID = @TipoNotificacionID
          AND n.UsuarioDestinoID = @UsuarioDestinoID
          AND ISNULL(n.TablaReferencia, '') = ISNULL(@TablaReferencia, '')
          AND ISNULL(n.RegistroReferenciaID, -1) = ISNULL(@RegistroReferenciaID, -1)
          AND n.NotificacionLeida = 0
    ) THEN 1 ELSE 0 END;

    SELECT Existe = @Existe;
END;
GO

IF OBJECT_ID('dbo.sp_Notificaciones_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_Listar;
GO
/**
 * La bandeja del usuario (#119). Generaliza `sp_Notificaciones_ListarInventario`, que sólo miraba un tipo.
 *
 * **Cada quien ve las suyas**: el filtro por `UsuarioDestinoID` no es opcional ni configurable.
 */
CREATE PROCEDURE dbo.sp_Notificaciones_Listar
    @UsuarioID          INT,
    @SoloNoLeidas       BIT = 0,
    @TipoNotificacionID INT = NULL,
    @Pagina             INT = 1,
    @TamanioPagina      INT = 25
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Pag INT = CASE WHEN ISNULL(@Pagina, 1) < 1 THEN 1 ELSE @Pagina END;
    DECLARE @Tam INT = CASE WHEN ISNULL(@TamanioPagina, 25) BETWEEN 1 AND 200 THEN @TamanioPagina ELSE 25 END;

    SELECT
        NotificacionID       = n.NotificacionID,
        TipoNotificacionID   = n.TipoNotificacionID,
        Tipo                 = t.Nombre,
        Mensaje              = n.Mensaje,
        UsuarioDestinoID     = n.UsuarioDestinoID,
        TablaReferencia      = n.TablaReferencia,
        RegistroReferenciaID = n.RegistroReferenciaID,
        /* `datetime2` en UTC: sale con `enIsoUtc` (§11.3). */
        FechaGeneracion      = n.FechaGeneracion,
        NotificacionLeida    = n.NotificacionLeida,
        EnviadaPorCorreo     = n.EnviadaPorCorreo,
        /* Los dos contadores, **sin filtrar por tipo ni por leídas**: son de la campana entera. */
        TotalRegistros       = COUNT(*) OVER(),
        NoLeidas             = (SELECT COUNT(*) FROM dbo.Notificaciones x
                                WHERE x.UsuarioDestinoID = @UsuarioID AND x.NotificacionLeida = 0)
    FROM dbo.Notificaciones n
    /* `LEFT JOIN`: un tipo desactivado no puede hacer desaparecer la notificación del buzón. */
    LEFT JOIN dbo.TiposNotificaciones t ON t.TipoNotificacionID = n.TipoNotificacionID
    WHERE n.UsuarioDestinoID = @UsuarioID
      AND (ISNULL(@SoloNoLeidas, 0) = 0 OR n.NotificacionLeida = 0)
      AND (@TipoNotificacionID IS NULL OR n.TipoNotificacionID = @TipoNotificacionID)
    ORDER BY n.NotificacionLeida ASC, n.FechaGeneracion DESC, n.NotificacionID DESC
    OFFSET ((@Pag - 1) * @Tam) ROWS FETCH NEXT @Tam ROWS ONLY;
END;
GO

IF OBJECT_ID('dbo.sp_Notificaciones_GenerarPendientes', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_GenerarPendientes;
GO
/**
 * El barrido de los eventos que dependen del paso del tiempo (#118, criterio 1).
 *
 * **Cómo se dispara**: un endpoint protegido (`POST /notificaciones/generar`). No hay programador de
 * tareas en el proyecto, así que **queda pendiente el cron o el job que lo llame**; sin eso, alguien
 * tiene que apretar el botón. Está dicho en el PR y en la pantalla.
 *
 * Cada bloque es **idempotente** por la guarda de `sp_Notificaciones_Insertar`: mismo tipo, mismo
 * registro y mismo mensaje sin leer no se repite. El mensaje **no lleva datos que cambien a diario**
 * —días que faltan, montos— porque eso rompería la guarda; lleva el hecho.
 *
 * Los destinatarios salen de la clave de permiso del módulo de cada evento (criterio 4). Si una clave no
 * existe o no está asignada, el evento genera **cero notificaciones en silencio**: por eso
 * `@ClavesFaltantes` lo devuelve, en vez de dejarlo pasar.
 */
CREATE PROCEDURE dbo.sp_Notificaciones_GenerarPendientes
    /* Días de antelación para citas próximas. */
    @DiasCita       INT = 2,
    @Generadas      INT = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_TiposNotificaciones_Sembrar @ConSelect = 0;

    SET @Generadas = 0;

    DECLARE @Hoy DATE = CAST(SYSUTCDATETIME() AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time' AS DATE);
    DECLARE @Insertadas INT;

    /*
     * Las claves que el mapa de eventos necesita y que **no existen o no están asignadas a nadie**.
     *
     * `STRING_AGG`, no `FOR XML PATH ... .value(...)`: ese metodo de tipo XML exige
     * `QUOTED_IDENTIFIER ON` al compilar. Cuando se escribio el #118 los procedimientos se creaban
     * con esa opcion en `OFF`, asi que `FOR XML` compilaba pero cualquier ejecucion reventaba con
     * `Msg 1934` y el barrido entero quedaba inutilizable. Hoy el archivo ya se aplica con
     * `QUOTED_IDENTIFIER ON`, pero `STRING_AGG` se queda: es mas simple y no depende de la opcion.
     * Sin `WITHIN GROUP`, que es exclusiva de SQL Server 2022 y el destino es 2019.
     */
    DECLARE @ClavesFaltantes VARCHAR(400) =
        (SELECT STRING_AGG(v.Clave, ', ')
         FROM (VALUES ('cotizaciones/consultar'), ('ordenes/consultar'), ('citas/consultar'),
                      ('facturas/consultar'), ('compras/consultar'), ('inventario/consultar')) AS v(Clave)
         WHERE NOT EXISTS (
             SELECT 1 FROM dbo.Permisos p
             INNER JOIN dbo.PermisosXRoles pr ON pr.PermisoID = p.PermisoID
             WHERE p.Nombre = v.Clave));

    DECLARE @Tipo INT, @Mensaje VARCHAR(400), @Id INT, @Codigo VARCHAR(50);

    /* ---- 1. Cotizaciones pendientes de aprobación ---- */
    SET @Tipo = (SELECT TOP 1 TipoNotificacionID FROM dbo.TiposNotificaciones WHERE LOWER(Nombre) = N'cotización pendiente' ORDER BY TipoNotificacionID);

    DECLARE cotiza CURSOR LOCAL FAST_FORWARD FOR
        SELECT c.CotizacionID, c.CodigoCotizacion
        FROM dbo.Cotizaciones c
        INNER JOIN dbo.EstadosCotizaciones e ON e.EstadoCotizacionID = c.EstadoCotizacionID
        WHERE LOWER(e.Nombre) IN (N'pendiente', N'enviada');

    OPEN cotiza;
    FETCH NEXT FROM cotiza INTO @Id, @Codigo;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @Mensaje = CONCAT('La cotización ', @Codigo, ' está pendiente de aprobación.');
        EXEC dbo.sp_Notificaciones_Insertar @TipoNotificacionID = @Tipo, @Mensaje = @Mensaje,
             @TablaReferencia = 'Cotizaciones', @RegistroReferenciaID = @Id,
             @ClavePermiso = 'cotizaciones/consultar', @SoloSiNoLeida = 0, @Insertadas = @Insertadas OUTPUT;
        SET @Generadas = @Generadas + ISNULL(@Insertadas, 0);
        FETCH NEXT FROM cotiza INTO @Id, @Codigo;
    END

    CLOSE cotiza;
    DEALLOCATE cotiza;

    /* ---- 2. Vehículos listos para entrega: orden finalizada y sin entrega ---- */
    SET @Tipo = (SELECT TOP 1 TipoNotificacionID FROM dbo.TiposNotificaciones WHERE LOWER(Nombre) = N'vehículo listo para entrega' ORDER BY TipoNotificacionID);

    DECLARE listos CURSOR LOCAL FAST_FORWARD FOR
        SELECT o.OrdenTrabajoID, o.CodigoOrdenTrabajo
        FROM dbo.OrdenesTrabajo o
        INNER JOIN dbo.EstadosOrdenesTrabajo e ON e.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
        WHERE LOWER(e.Nombre) = N'finalizada'
          AND NOT EXISTS (SELECT 1 FROM dbo.EntregasVehiculos ev WHERE ev.OrdenTrabajoID = o.OrdenTrabajoID);

    OPEN listos;
    FETCH NEXT FROM listos INTO @Id, @Codigo;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @Mensaje = CONCAT('El vehículo de la orden ', @Codigo, ' está listo para entrega.');
        /* No hay clave `entregas/consultar`: la entrega vive dentro del módulo de órdenes. */
        EXEC dbo.sp_Notificaciones_Insertar @TipoNotificacionID = @Tipo, @Mensaje = @Mensaje,
             @TablaReferencia = 'OrdenesTrabajo', @RegistroReferenciaID = @Id,
             @ClavePermiso = 'ordenes/consultar', @SoloSiNoLeida = 0, @Insertadas = @Insertadas OUTPUT;
        SET @Generadas = @Generadas + ISNULL(@Insertadas, 0);
        FETCH NEXT FROM listos INTO @Id, @Codigo;
    END

    CLOSE listos;
    DEALLOCATE listos;

    /* ---- 3. Citas próximas ---- */
    SET @Tipo = (SELECT TOP 1 TipoNotificacionID FROM dbo.TiposNotificaciones WHERE LOWER(Nombre) = N'cita próxima' ORDER BY TipoNotificacionID);

    DECLARE citas CURSOR LOCAL FAST_FORWARD FOR
        SELECT c.CitaID, c.CodigoCita
        FROM dbo.Citas c
        INNER JOIN dbo.EstadosCitas e ON e.EstadoCitaID = c.EstadoCitaID
        WHERE LOWER(e.Nombre) IN (N'programada', N'confirmada')
          /* **El día del taller**, no el UTC: una cita de las 7 a. m. no puede caer en el día anterior. */
          AND CAST(c.FechaHora AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time' AS DATE)
              BETWEEN @Hoy AND DATEADD(DAY, @DiasCita, @Hoy);

    OPEN citas;
    FETCH NEXT FROM citas INTO @Id, @Codigo;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @Mensaje = CONCAT('La cita ', @Codigo, ' está próxima.');
        EXEC dbo.sp_Notificaciones_Insertar @TipoNotificacionID = @Tipo, @Mensaje = @Mensaje,
             @TablaReferencia = 'Citas', @RegistroReferenciaID = @Id,
             @ClavePermiso = 'citas/consultar', @SoloSiNoLeida = 0, @Insertadas = @Insertadas OUTPUT;
        SET @Generadas = @Generadas + ISNULL(@Insertadas, 0);
        FETCH NEXT FROM citas INTO @Id, @Codigo;
    END

    CLOSE citas;
    DEALLOCATE citas;

    /* ---- 4. Facturas pendientes: con saldo y no anuladas ---- */
    SET @Tipo = (SELECT TOP 1 TipoNotificacionID FROM dbo.TiposNotificaciones WHERE LOWER(Nombre) = N'factura pendiente' ORDER BY TipoNotificacionID);

    DECLARE facturas CURSOR LOCAL FAST_FORWARD FOR
        SELECT f.FacturaID, f.CodigoFactura
        FROM dbo.Facturas f
        LEFT JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
        WHERE ISNULL(f.SaldoPendiente, 0) > 0
          AND LOWER(ISNULL(e.Nombre, '')) NOT IN (N'anulada', N'reembolsada');

    OPEN facturas;
    FETCH NEXT FROM facturas INTO @Id, @Codigo;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        /*
         * **Sin el monto en el mensaje**: el saldo baja con cada abono y la guarda de idempotencia
         * dejaría de reconocer el aviso, con lo que la campana se llenaría de una fila por pago.
         */
        SET @Mensaje = CONCAT('La factura ', @Codigo, ' tiene saldo pendiente.');
        EXEC dbo.sp_Notificaciones_Insertar @TipoNotificacionID = @Tipo, @Mensaje = @Mensaje,
             @TablaReferencia = 'Facturas', @RegistroReferenciaID = @Id,
             @ClavePermiso = 'facturas/consultar', @SoloSiNoLeida = 0, @Insertadas = @Insertadas OUTPUT;
        SET @Generadas = @Generadas + ISNULL(@Insertadas, 0);
        FETCH NEXT FROM facturas INTO @Id, @Codigo;
    END

    CLOSE facturas;
    DEALLOCATE facturas;

    /* ---- 5. Órdenes atrasadas: fecha estimada pasada y sin entregar ---- */
    SET @Tipo = (SELECT TOP 1 TipoNotificacionID FROM dbo.TiposNotificaciones WHERE LOWER(Nombre) = N'orden atrasada' ORDER BY TipoNotificacionID);

    DECLARE atrasadas CURSOR LOCAL FAST_FORWARD FOR
        SELECT o.OrdenTrabajoID, o.CodigoOrdenTrabajo
        FROM dbo.OrdenesTrabajo o
        INNER JOIN dbo.EstadosOrdenesTrabajo e ON e.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
        WHERE o.FechaEstimadaEntrega IS NOT NULL
          AND CAST(o.FechaEstimadaEntrega AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time' AS DATE) < @Hoy
          AND LOWER(e.Nombre) NOT IN (N'entregada', N'cancelada', N'facturada');

    OPEN atrasadas;
    FETCH NEXT FROM atrasadas INTO @Id, @Codigo;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @Mensaje = CONCAT('La orden ', @Codigo, ' pasó su fecha estimada de entrega.');
        EXEC dbo.sp_Notificaciones_Insertar @TipoNotificacionID = @Tipo, @Mensaje = @Mensaje,
             @TablaReferencia = 'OrdenesTrabajo', @RegistroReferenciaID = @Id,
             @ClavePermiso = 'ordenes/consultar', @SoloSiNoLeida = 0, @Insertadas = @Insertadas OUTPUT;
        SET @Generadas = @Generadas + ISNULL(@Insertadas, 0);
        FETCH NEXT FROM atrasadas INTO @Id, @Codigo;
    END

    CLOSE atrasadas;
    DEALLOCATE atrasadas;

    /* ---- 6. Repuestos pendientes de recibir: compras sin confirmar ---- */
    SET @Tipo = (SELECT TOP 1 TipoNotificacionID FROM dbo.TiposNotificaciones WHERE LOWER(Nombre) = N'repuestos pendientes de recibir' ORDER BY TipoNotificacionID);

    DECLARE compras CURSOR LOCAL FAST_FORWARD FOR
        SELECT c.CompraID, c.CodigoCompra
        FROM dbo.Compras c
        INNER JOIN dbo.EstadosCompras e ON e.EstadoCompraID = c.EstadoCompraID
        /* La confirmación es la que mete el inventario (#98): sin confirmar, la mercadería no llegó. */
        WHERE LOWER(e.Nombre) LIKE N'pendiente%';

    OPEN compras;
    FETCH NEXT FROM compras INTO @Id, @Codigo;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @Mensaje = CONCAT('La compra ', @Codigo, ' tiene repuestos pendientes de recibir.');
        EXEC dbo.sp_Notificaciones_Insertar @TipoNotificacionID = @Tipo, @Mensaje = @Mensaje,
             @TablaReferencia = 'Compras', @RegistroReferenciaID = @Id,
             @ClavePermiso = 'compras/consultar', @SoloSiNoLeida = 0, @Insertadas = @Insertadas OUTPUT;
        SET @Generadas = @Generadas + ISNULL(@Insertadas, 0);
        FETCH NEXT FROM compras INTO @Id, @Codigo;
    END

    CLOSE compras;
    DEALLOCATE compras;

    /* ---- 7. Garantías próximas a vencer: **el del #115**, no una copia ---- */
    IF OBJECT_ID('dbo.sp_Garantias_NotificarProximasAVencer', 'P') IS NOT NULL
    BEGIN
        DECLARE @Garantias INT;

        EXEC dbo.sp_Garantias_NotificarProximasAVencer @Generadas = @Garantias OUTPUT, @ConSelect = 0;
        SET @Generadas = @Generadas + ISNULL(@Garantias, 0);
    END

    /*
     * ---- 8. Productos con existencia mínima ----
     *
     * **Se genera por evento, no por barrido**: lo hace
     * `sp_MovimientosInventario_Insertar` (#90) cuando la existencia cruza el mínimo. Repetirlo acá
     * duplicaría el aviso con otro mensaje.
     */

    SELECT Generadas = @Generadas, ClavesFaltantes = @ClavesFaltantes;
END;
GO

IF OBJECT_ID('dbo.sp_Notificaciones_MarcarLeida', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_MarcarLeida;
GO
/**
 * Marca una notificación como leída (#119, criterio 3).
 *
 * **Se mudó desde `inventario.sql`**, donde lo creó el #90: el #119 lo necesita para todas las
 * notificaciones y no sólo las de inventario. Dejarlo en los dos archivos habría dejado dos versiones
 * del mismo procedimiento.
 *
 * `THROW 51541` se conserva **a propósito**, aunque el rango de este archivo sea `522xx`: ese número ya
 * está traducido en el servicio de inventario que lo llama desde el #90, y cambiarlo rompería ese
 * módulo por una cuestión de prolijidad. El `522xx` es para los códigos **nuevos**.
 */
CREATE PROCEDURE dbo.sp_Notificaciones_MarcarLeida
    @NotificacionID INT,
    @UsuarioID      INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    /* El `AND UsuarioDestinoID` evita que alguien marque como leída la notificación de otro. */
    IF NOT EXISTS (SELECT 1 FROM dbo.Notificaciones WHERE NotificacionID = @NotificacionID AND UsuarioDestinoID = @UsuarioID)
    BEGIN
        THROW 51541, 'La notificación indicada no existe.', 1;
    END

    UPDATE dbo.Notificaciones
    SET NotificacionLeida = 1
    WHERE NotificacionID = @NotificacionID AND UsuarioDestinoID = @UsuarioID;
END;
GO

/* ============================================================
   #119 — la bandeja del usuario
   ============================================================ */

IF OBJECT_ID('dbo.sp_Notificaciones_ListarPorUsuario', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_ListarPorUsuario;
GO
/**
 * El nombre que pide el criterio 6 del #119.
 *
 * **Delega en `sp_Notificaciones_Listar`**, que el #118 creó con la misma consulta: dos procedimientos
 * que listan lo mismo se desincronizan a la primera columna nueva. Es la misma decisión que el #112 tomó
 * con `sp_Facturas_CalcularSaldo`.
 */
CREATE PROCEDURE dbo.sp_Notificaciones_ListarPorUsuario
    @UsuarioID          INT,
    @SoloNoLeidas       BIT = 0,
    @TipoNotificacionID INT = NULL,
    @Pagina             INT = 1,
    @TamanioPagina      INT = 25
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_Notificaciones_Listar
        @UsuarioID = @UsuarioID,
        @SoloNoLeidas = @SoloNoLeidas,
        @TipoNotificacionID = @TipoNotificacionID,
        @Pagina = @Pagina,
        @TamanioPagina = @TamanioPagina;
END;
GO

IF OBJECT_ID('dbo.sp_Notificaciones_MarcarTodasLeidas', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_MarcarTodasLeidas;
GO
/**
 * Marca todas las del usuario como leídas (#119, criterio 5).
 *
 * **Sólo las suyas.** El `WHERE UsuarioDestinoID` no es opcional: sin él, un usuario le vacía la campana
 * a todo el taller.
 */
CREATE PROCEDURE dbo.sp_Notificaciones_MarcarTodasLeidas
    @UsuarioID INT,
    @Marcadas  INT = NULL OUTPUT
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

        UPDATE dbo.Notificaciones
        SET NotificacionLeida = 1
        WHERE UsuarioDestinoID = @UsuarioID AND NotificacionLeida = 0;

        SET @Marcadas = @@ROWCOUNT;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        SELECT Marcadas = @Marcadas;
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
   #120 — el envío por correo
   ============================================================

   ------------------------------------------------------------
   «UN TIPO MARCADO PARA ENVÍO POR CORREO» NO EXISTE EN LA TABLA
   ------------------------------------------------------------

   `TiposNotificaciones` tiene `TipoNotificacionID`, `Nombre` y
   `Estado`. **Nada que distinga «este va por correo».**

   `Estado` **no** se reinterpreta: significa activo/inactivo en todas
   las tablas del proyecto, y darle otro sentido en una sola es un
   defecto esperando.

   Puente implementado: la lista de tipos que se envían vive en **la
   configuración de la API** (`CORREO_TIPOS`), en un solo lugar.
   Funciona hoy, pero mover un tipo a correo pasa a ser un despliegue
   en vez de un dato.

   Pedido de esquema:
   `TiposNotificaciones.EnviarPorCorreo bit NOT NULL DEFAULT 0`.

   ------------------------------------------------------------
   LA SELECCIÓN DE PENDIENTES TIENE QUE SER ATÓMICA
   ------------------------------------------------------------

   Con un `SELECT` y después un `UPDATE`, dos instancias del proceso
   mandan el mismo correo dos veces. `sp_Notificaciones_TomarPendientesDeCorreo`
   usa `UPDATE ... OUTPUT` con `READPAST`: **una sola pasada**, y el
   que llega segundo no ve lo que el primero ya tomó.

   El costo es que una notificación tomada y no enviada queda marcada
   como enviada. Se compensa devolviendo la marca con
   `sp_Notificaciones_DesmarcarEnviadaPorCorreo` cuando el envío falla
   definitivamente — es lo que `Notificaciones` permite sin columnas
   nuevas.
   ============================================================ */

IF OBJECT_ID('dbo.sp_Notificaciones_TomarPendientesDeCorreo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_TomarPendientesDeCorreo;
GO
/**
 * Toma hasta `@Cantidad` notificaciones pendientes de envío **y las marca en el mismo paso**.
 *
 * `@Tipos` es la lista de tipos que se envían por correo, separada por comas: la marca no está en la
 * tabla (ver la cabecera). Sin la lista, no se toma nada — que es lo correcto: mejor no mandar que mandar
 * lo que no se pidió.
 *
 * Devuelve además el correo del **usuario destino**. `Usuarios.Correo` y `Empleados.Correo` son dos
 * direcciones distintas que el negocio mantiene por separado: **no se cae al del empleado** como respaldo
 * silencioso. Si el usuario no tiene correo, la fila sale con `Correo` nulo y el proceso la omite sin
 * error (criterio 2).
 */
CREATE PROCEDURE dbo.sp_Notificaciones_TomarPendientesDeCorreo
    @Tipos    VARCHAR(500),
    @Cantidad INT = 20
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Lote INT = CASE WHEN ISNULL(@Cantidad, 20) BETWEEN 1 AND 200 THEN @Cantidad ELSE 20 END;

    IF @Tipos IS NULL OR LTRIM(RTRIM(@Tipos)) = ''
    BEGIN
        SELECT TOP 0 NotificacionID = 0, Tipo = CAST(NULL AS VARCHAR(200)), Mensaje = CAST(NULL AS VARCHAR(400)),
               Correo = CAST(NULL AS VARCHAR(200)), TablaReferencia = CAST(NULL AS VARCHAR(100)),
               RegistroReferenciaID = CAST(NULL AS INT), UsuarioDestinoID = 0;
        RETURN;
    END

    DECLARE @Tomadas TABLE (NotificacionID INT PRIMARY KEY);

    /*
     * `UPDATE ... OUTPUT` en una sola pasada: entre el `SELECT` y el `UPDATE` separados cabe otra
     * instancia del proceso, y el correo sale dos veces. `READPAST` deja que dos procesos avancen sin
     * pisarse en vez de bloquearse.
     */
    UPDATE TOP (@Lote) n
    SET EnviadaPorCorreo = 1
    OUTPUT inserted.NotificacionID INTO @Tomadas(NotificacionID)
    FROM dbo.Notificaciones n WITH (READPAST, UPDLOCK)
    INNER JOIN dbo.TiposNotificaciones t ON t.TipoNotificacionID = n.TipoNotificacionID
    WHERE n.EnviadaPorCorreo = 0
      AND t.Estado = 1
      AND EXISTS (SELECT 1 FROM STRING_SPLIT(@Tipos, ',') AS s WHERE LOWER(LTRIM(RTRIM(s.value))) = LOWER(t.Nombre));

    SELECT
        NotificacionID       = n.NotificacionID,
        Tipo                 = t.Nombre,
        Mensaje              = n.Mensaje,
        /* **El correo del usuario destino**, no el del empleado: son dos direcciones distintas. */
        Correo               = u.Correo,
        TablaReferencia      = n.TablaReferencia,
        RegistroReferenciaID = n.RegistroReferenciaID,
        UsuarioDestinoID     = n.UsuarioDestinoID
    FROM @Tomadas x
    INNER JOIN dbo.Notificaciones n ON n.NotificacionID = x.NotificacionID
    LEFT JOIN dbo.TiposNotificaciones t ON t.TipoNotificacionID = n.TipoNotificacionID
    LEFT JOIN dbo.Usuarios u ON u.UsuarioID = n.UsuarioDestinoID
    ORDER BY n.NotificacionID;
END;
GO

IF OBJECT_ID('dbo.sp_Notificaciones_MarcarEnviadaPorCorreo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_MarcarEnviadaPorCorreo;
GO
/**
 * Marca una notificación como enviada por correo (#120, criterio 6).
 *
 * Con el flujo de `sp_Notificaciones_TomarPendientesDeCorreo` la marca ya viene puesta, así que este
 * procedimiento es **idempotente y sirve para el envío puntual**: reenviar una notificación suelta, o
 * marcarla desde otro camino.
 */
CREATE PROCEDURE dbo.sp_Notificaciones_MarcarEnviadaPorCorreo
    @NotificacionID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Notificaciones WHERE NotificacionID = @NotificacionID)
    BEGIN
        THROW 52203, 'La notificación indicada no existe.', 1;
    END

    UPDATE dbo.Notificaciones
    SET EnviadaPorCorreo = 1
    WHERE NotificacionID = @NotificacionID;
END;
GO

IF OBJECT_ID('dbo.sp_Notificaciones_DesmarcarEnviadaPorCorreo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_DesmarcarEnviadaPorCorreo;
GO
/**
 * Devuelve la marca cuando el envío **falló definitivamente** (#120, criterio 3).
 *
 * Existe porque la toma es atómica: se marca al tomar para que dos procesos no manden lo mismo, y si el
 * envío no salió después de los reintentos, la marca vuelve atrás para que el próximo barrido lo intente.
 *
 * `Notificaciones` **no tiene contador de intentos ni campo de error**, así que la constancia del fallo
 * va al log y a `Bitacoras`. Con `IntentosEnvio` y `UltimoErrorEnvio` esto sería prolijo y además
 * evitaría reintentar para siempre.
 */
CREATE PROCEDURE dbo.sp_Notificaciones_DesmarcarEnviadaPorCorreo
    @NotificacionID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    UPDATE dbo.Notificaciones
    SET EnviadaPorCorreo = 0
    WHERE NotificacionID = @NotificacionID;
END;
GO
