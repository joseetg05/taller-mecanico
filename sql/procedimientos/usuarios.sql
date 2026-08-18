/* ============================================================
   Procedimientos almacenados de la autorización por permisos (#25)

   El guard global de la API resuelve los permisos del usuario en
   CADA petición con `sp_Permisos_ListarPorUsuario`, y registra en
   `Bitacoras` cada intento rechazado con `sp_Bitacoras_Insertar`.

   Los parámetros son siempre parámetros: no hay SQL dinámico por
   concatenación en ningún procedimiento de este archivo.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la misma base
   (sqlcmd ... -d <base> -i sql/procedimientos/usuarios.sql). No lleva `USE`:
   el nombre de la base lo elige quien lo ejecuta.

   Códigos de error de negocio que devuelve este archivo:
     50201  el usuario de la bitácora no existe
   ============================================================ */

/* ------------------------------------------------------------
   sp_Permisos_ListarPorUsuario
   Los permisos efectivos de un usuario, recorriendo
   Usuarios -> RolesXUsuarios -> Roles -> PermisosXRoles -> Permisos.

   Los tres estados filtran (criterio 5 del tiquete):
     - Usuarios.Estado = 1  un usuario desactivado no tiene permisos
     - Roles.Estado    = 1  un rol desactivado no aporta permisos
     - Permisos.Estado = 1  un permiso desactivado no cuenta

   Si el usuario está desactivado, no existe o no tiene roles
   activos, devuelve vacío: el guard lee ese vacío como sesión
   inválida y responde 401.

   Funciona igual con uno o con varios roles (DISTINCT), así que no
   depende de la issue #24.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Permisos_ListarPorUsuario', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Permisos_ListarPorUsuario;
GO

CREATE PROCEDURE dbo.sp_Permisos_ListarPorUsuario
    @UsuarioID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT DISTINCT
        p.PermisoID,
        p.Nombre,
        p.Modulo
    FROM dbo.Usuarios       AS u
    INNER JOIN dbo.RolesXUsuarios AS ru ON ru.UsuarioID = u.UsuarioID
    INNER JOIN dbo.Roles          AS r  ON r.RolID      = ru.RolID
    INNER JOIN dbo.PermisosXRoles AS pr ON pr.RolID     = r.RolID
    INNER JOIN dbo.Permisos       AS p  ON p.PermisoID  = pr.PermisoID
    WHERE u.UsuarioID = @UsuarioID
      AND u.Estado = 1
      AND r.Estado = 1
      AND p.Estado = 1
    ORDER BY p.Modulo, p.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Bitacoras_Insertar
   Registro de auditoría (AUD-01). Lo crea este tiquete para poder
   dejar constancia de los intentos rechazados por el guard; la #128
   lo reutiliza y le suma el resto de los eventos, respetando la
   regla de "un SP se crea una sola vez".

   `FechaHora` la pone la base (DEFAULT SYSDATETIME()): la hora del
   registro no la decide el cliente.

   `TipoOperacion` tiene CHECK contra ('INSERT','UPDATE','DELETE') o
   NULL, así que un valor fuera de esa lista se normaliza a NULL en
   vez de romper la petición que se está auditando.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Bitacoras_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Bitacoras_Insertar;
GO

CREATE PROCEDURE dbo.sp_Bitacoras_Insertar
    @UsuarioID          INT,
    @DireccionIP        VARCHAR(45)  = NULL,
    @Modulo             VARCHAR(50)  = NULL,
    @Accion             VARCHAR(100) = NULL,
    @TipoOperacion      VARCHAR(20)  = NULL,
    @TablaAfectada      VARCHAR(50)  = NULL,
    @RegistroAfectadoID INT          = NULL,
    @ValoresAnteriores  VARCHAR(MAX) = NULL,
    @ValoresNuevos      VARCHAR(MAX) = NULL,
    @Descripcion        VARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50201, 'El usuario de la bitácora no existe.', 1;
    END

    SET @TipoOperacion = UPPER(NULLIF(LTRIM(RTRIM(ISNULL(@TipoOperacion, ''))), ''));

    IF @TipoOperacion NOT IN ('INSERT', 'UPDATE', 'DELETE')
        SET @TipoOperacion = NULL;

    INSERT INTO dbo.Bitacoras (
        UsuarioID, DireccionIP, Modulo, Accion, TipoOperacion,
        TablaAfectada, RegistroAfectadoID, ValoresAnteriores, ValoresNuevos, Descripcion
    )
    VALUES (
        @UsuarioID,
        NULLIF(LTRIM(RTRIM(ISNULL(@DireccionIP, ''))), ''),
        NULLIF(LTRIM(RTRIM(ISNULL(@Modulo, ''))), ''),
        NULLIF(LTRIM(RTRIM(ISNULL(@Accion, ''))), ''),
        @TipoOperacion,
        NULLIF(LTRIM(RTRIM(ISNULL(@TablaAfectada, ''))), ''),
        @RegistroAfectadoID,
        @ValoresAnteriores,
        @ValoresNuevos,
        NULLIF(LTRIM(RTRIM(ISNULL(@Descripcion, ''))), '')
    );

    SELECT CAST(SCOPE_IDENTITY() AS INT) AS BitacoraID;
END;
GO
