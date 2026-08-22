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
