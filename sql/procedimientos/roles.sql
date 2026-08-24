/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Procedimientos almacenados de roles y de la relación
   `PermisosXRoles` (#23)

   Toda escritura sobre `Roles` y `PermisosXRoles` pasa por acá: la
   API no emite INSERT, UPDATE ni DELETE directos (RNF-004,
   criterio 6 del tiquete).

   Los parámetros son siempre parámetros: no hay SQL dinámico por
   concatenación en ningún procedimiento de este archivo. La lista
   de permisos viaja como CSV y se abre con `STRING_SPLIT`.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql` y de
   `sql/procedimientos/permisos.sql`, sobre la misma base
   (sqlcmd ... -d <base> -i sql/procedimientos/roles.sql). No lleva
   `USE`: el nombre de la base lo elige quien lo ejecuta.

   Códigos de error de negocio que devuelve este archivo:
     50101  faltan campos obligatorios
     50102  ya existe un rol con ese nombre
     50103  el rol no existe
     50104  el rol está asignado a usuarios (el mensaje trae la cantidad)
     50105  el rol quedaría sin ningún permiso
     50106  la lista trae permisos inexistentes o inactivos
   ============================================================ */

/* ------------------------------------------------------------
   sp_PermisosXRoles_ListarPorRol
   Los permisos otorgados a un rol, en orden estable (módulo,
   nombre) para que dos lecturas devuelvan siempre lo mismo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_PermisosXRoles_ListarPorRol', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_PermisosXRoles_ListarPorRol;
GO

CREATE PROCEDURE dbo.sp_PermisosXRoles_ListarPorRol
    @RolID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE RolID = @RolID)
    BEGIN
        THROW 50103, 'El rol no existe.', 1;
    END

    SELECT
        p.PermisoID,
        p.Nombre,
        p.Descripcion,
        p.ModuloRuta,
        p.Estado
    FROM dbo.PermisosXRoles AS pxr
        INNER JOIN dbo.Permisos AS p ON p.PermisoID = pxr.PermisoID
    WHERE pxr.RolID = @RolID
    ORDER BY p.ModuloRuta ASC, p.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_PermisosXRoles_Asignar
   Reemplaza el conjunto completo de permisos del rol: borra los
   que ya no vienen en la lista e inserta los nuevos.

   @Permisos es un CSV de nombres del catálogo
   (`usuarios/consultar,citas/cancelar`). Se valida que todos
   existan y estén activos antes de tocar una sola fila: no se
   asigna «lo que se pudo» y se ignora el resto.

   Todo ocurre en una transacción propia con ROLLBACK completo
   ante cualquier error (criterio 6): el rol nunca queda con los
   permisos a medio asignar.

   No devuelve conjuntos: el estado resultante lo lee
   `sp_PermisosXRoles_ListarPorRol`, así los procedimientos que lo
   invocan no arrastran recordsets ajenos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_PermisosXRoles_Asignar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_PermisosXRoles_Asignar;
GO

CREATE PROCEDURE dbo.sp_PermisosXRoles_Asignar
    @RolID    INT,
    @Permisos VARCHAR(4000)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE RolID = @RolID)
    BEGIN
        THROW 50103, 'El rol no existe.', 1;
    END

    -- Nombres pedidos, sin espacios, sin vacíos y sin repetidos.
    DECLARE @Pedidos TABLE (Nombre VARCHAR(100) NOT NULL PRIMARY KEY);

    INSERT INTO @Pedidos (Nombre)
    SELECT DISTINCT LTRIM(RTRIM(valor.value))
    FROM STRING_SPLIT(ISNULL(@Permisos, ''), ',') AS valor
    WHERE LTRIM(RTRIM(valor.value)) <> '';

    -- Criterio 4: el rol sin permisos se rechaza también en la base, no sólo en la UI.
    IF NOT EXISTS (SELECT 1 FROM @Pedidos)
    BEGIN
        THROW 50105, 'Debe asignar al menos un permiso al rol.', 1;
    END

    DECLARE @Invalidos VARCHAR(2000) =
        (SELECT STRING_AGG(pedido.Nombre, ', ')
         FROM @Pedidos AS pedido
         WHERE NOT EXISTS (
             SELECT 1 FROM dbo.Permisos AS p
             WHERE p.Nombre = pedido.Nombre AND p.Estado = 1
         ));

    IF @Invalidos IS NOT NULL
    BEGIN
        DECLARE @Mensaje VARCHAR(2100) =
            'Hay permisos que no existen en el catálogo o están inactivos: ' + @Invalidos + '.';

        THROW 50106, @Mensaje, 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        -- Los que ya no vienen en la lista.
        DELETE pxr
        FROM dbo.PermisosXRoles AS pxr
            INNER JOIN dbo.Permisos AS p ON p.PermisoID = pxr.PermisoID
        WHERE pxr.RolID = @RolID
          AND p.Nombre NOT IN (SELECT Nombre FROM @Pedidos);

        -- Los nuevos. La PK compuesta ya impide duplicados; el NOT EXISTS evita el error.
        INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
        SELECT @RolID, p.PermisoID
        FROM dbo.Permisos AS p
            INNER JOIN @Pedidos AS pedido ON pedido.Nombre = p.Nombre
        WHERE NOT EXISTS (
            SELECT 1 FROM dbo.PermisosXRoles AS pxr
            WHERE pxr.RolID = @RolID AND pxr.PermisoID = p.PermisoID
        );

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Roles_Insertar
   Crea el rol y le asigna sus permisos en una sola transacción:
   un rol sin permisos no llega a existir (criterio 4).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Roles_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Roles_Insertar;
GO

CREATE PROCEDURE dbo.sp_Roles_Insertar
    @Nombre      VARCHAR(100),
    @Descripcion VARCHAR(200) = NULL,
    @Permisos    VARCHAR(4000),
    @Estado      BIT          = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Nombre = LTRIM(RTRIM(ISNULL(@Nombre, '')));
    SET @Descripcion = NULLIF(LTRIM(RTRIM(ISNULL(@Descripcion, ''))), '');

    IF @Nombre = ''
    BEGIN
        THROW 50101, 'Debe completar los campos obligatorios.', 1;
    END

    IF EXISTS (SELECT 1 FROM dbo.Roles WHERE LOWER(Nombre) = LOWER(@Nombre))
    BEGIN
        THROW 50102, 'Ya existe un rol con ese nombre.', 1;
    END

    DECLARE @RolID INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.Roles (Nombre, Descripcion, Estado)
        VALUES (@Nombre, @Descripcion, ISNULL(@Estado, 1));

        SET @RolID = CAST(SCOPE_IDENTITY() AS INT);

        -- Valida la lista y arma la relación. Si algo falla, el rol tampoco queda.
        EXEC dbo.sp_PermisosXRoles_Asignar @RolID, @Permisos;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH

    SELECT RolID, Nombre, Descripcion, Estado
    FROM dbo.Roles
    WHERE RolID = @RolID;
END;
GO

/* ------------------------------------------------------------
   sp_Roles_Actualizar
   Los parámetros en NULL dejan la columna como está, para servir
   un PATCH parcial sin releer la fila desde la API. `@Permisos`
   en NULL no toca la relación; una lista vacía se rechaza.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Roles_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Roles_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Roles_Actualizar
    @RolID       INT,
    @Nombre      VARCHAR(100)  = NULL,
    @Descripcion VARCHAR(200)  = NULL,
    @Permisos    VARCHAR(4000) = NULL,
    @Estado      BIT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE RolID = @RolID)
    BEGIN
        THROW 50103, 'El rol no existe.', 1;
    END

    SET @Nombre = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');

    IF @Nombre IS NOT NULL AND EXISTS (
        SELECT 1 FROM dbo.Roles WHERE LOWER(Nombre) = LOWER(@Nombre) AND RolID <> @RolID
    )
    BEGIN
        THROW 50102, 'Ya existe un rol con ese nombre.', 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.Roles
        SET Nombre      = ISNULL(@Nombre, Nombre),
            Descripcion = CASE WHEN @Descripcion IS NULL THEN Descripcion
                               ELSE NULLIF(LTRIM(RTRIM(@Descripcion)), '') END,
            Estado      = ISNULL(@Estado, Estado)
        WHERE RolID = @RolID;

        IF @Permisos IS NOT NULL
            EXEC dbo.sp_PermisosXRoles_Asignar @RolID, @Permisos;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH

    SELECT RolID, Nombre, Descripcion, Estado
    FROM dbo.Roles
    WHERE RolID = @RolID;
END;
GO

/* ------------------------------------------------------------
   sp_Roles_CambiarEstado
   Activar o desactivar sin tocar el resto de la fila. Es su
   propio procedimiento —y no un `sp_Roles_Actualizar` con un
   solo parámetro— por la misma razón que
   `sp_Usuarios_CambiarEstado`: es la operación que expone la
   grilla, y así el endpoint de desactivar no puede cambiar de
   paso el nombre, la descripción ni los 43 permisos del rol.

   Desde la #36 es el ÚNICO camino que escribe `Roles.Estado`:
   `sp_Roles_Actualizar` sigue aceptando `@Estado` para no
   romper a quien lo invoque desde SQL, pero el `PATCH` general
   de la API ya no lo manda — la regla del rol propio se impone
   en un solo lugar y no en dos (trampa 2).

   Desactivar corta los permisos que aporta el rol en la
   petición siguiente: `sp_Permisos_ListarPorUsuario` filtra por
   `Roles.Estado` (#25).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Roles_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Roles_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_Roles_CambiarEstado
    @RolID  INT,
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE RolID = @RolID)
    BEGIN
        THROW 50103, 'El rol no existe.', 1;
    END

    UPDATE dbo.Roles
    SET Estado = ISNULL(@Estado, Estado)
    WHERE RolID = @RolID;

    SELECT RolID, Nombre, Descripcion, Estado
    FROM dbo.Roles
    WHERE RolID = @RolID;
END;
GO

/* ------------------------------------------------------------
   sp_Roles_Eliminar
   Borra el rol y sus filas de `PermisosXRoles` en una
   transacción, para no dejar la relación huérfana. Un rol
   asignado a usuarios no se borra: el error incluye la cantidad
   para que la API arme el mensaje.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Roles_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Roles_Eliminar;
GO

CREATE PROCEDURE dbo.sp_Roles_Eliminar
    @RolID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE RolID = @RolID)
    BEGIN
        THROW 50103, 'El rol no existe.', 1;
    END

    DECLARE @UsuariosConElRol INT =
        (SELECT COUNT(*) FROM dbo.RolesXUsuarios WHERE RolID = @RolID);

    IF @UsuariosConElRol > 0
    BEGIN
        -- Criterio 4 de la #36: el mensaje lleva la cantidad, y la cantidad ya está
        -- calculada acá. La API pasa este texto tal cual, como ya hace con el 50106, en
        -- vez de repetir la consulta desde el servicio (trampa 3).
        DECLARE @MensajeEnUso VARCHAR(200) =
            CONCAT('No se puede eliminar: hay ', @UsuariosConElRol, ' usuario(s) con este rol.');

        THROW 50104, @MensajeEnUso, 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        DELETE FROM dbo.PermisosXRoles WHERE RolID = @RolID;
        DELETE FROM dbo.Roles WHERE RolID = @RolID;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH

    SELECT @UsuariosConElRol AS UsuariosConElRol;
END;
GO

/* ============================================================
   LECTURAS PÚBLICAS (#37)

   `sp_Roles_Listar` y `sp_Roles_Obtener` devuelven la MISMA
   forma a propósito: la API tiene una sola traducción de fila a
   respuesta, así que no hay dos mapeos que puedan divergir. Es
   la decisión que ya tomó la #34 para usuarios.

   Los permisos viajan como JSON en la propia fila
   (`FOR JSON PATH`) y no como CSV ni como segundo recordset: el
   CSV se rompe con una coma en el valor y el segundo recordset
   no llega, porque `query()` entrega sólo el primero. Acá las
   claves son `modulo/accion` y no traen comas, pero el
   mecanismo es el mismo por consistencia — y porque la cuenta
   de usuarios viaja al lado.

   La subconsulta la resuelve el motor en la MISMA consulta:
   `sp_Roles_Listar` es una sola lectura para N roles, no una
   consulta de permisos por rol (trampa 4).

   Las columnas se enumeran una por una en vez de `SELECT *`,
   igual que en usuarios: agregar una columna a `Roles` no la
   publica sin que nadie lo decida (trampa 7).
   ============================================================ */

/* ------------------------------------------------------------
   sp_Roles_Listar
   Todos los roles, con sus permisos y la cantidad de usuarios
   asignados.

   `ORDER BY RolID ASC` es el mismo orden que traía el
   repositorio: la grilla ordena y pagina en el cliente, así que
   cambiar el orden base cambiaría lo que se ve al entrar sin
   que nadie lo haya pedido.

   `UsuariosAsignados` es la misma subconsulta que
   `sp_Roles_Eliminar` usa para rechazar el borrado, y la que
   necesita la columna del criterio 1: se cuenta en la base, una
   vez, y no en el front trayendo los usuarios.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Roles_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Roles_Listar;
GO

CREATE PROCEDURE dbo.sp_Roles_Listar
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        r.RolID,
        r.Nombre,
        r.Descripcion,
        r.Estado,
        (SELECT COUNT(*) FROM dbo.RolesXUsuarios AS rxu WHERE rxu.RolID = r.RolID) AS UsuariosAsignados,
        (
            SELECT p.Nombre AS nombre
            FROM dbo.PermisosXRoles AS pxr
                INNER JOIN dbo.Permisos AS p ON p.PermisoID = pxr.PermisoID
            WHERE pxr.RolID = r.RolID
            ORDER BY p.Nombre ASC
            FOR JSON PATH
        ) AS PermisosJson
    FROM dbo.Roles AS r
    ORDER BY r.RolID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Roles_Obtener
   Un rol por identificador, con la misma forma que
   `sp_Roles_Listar`.

   El `THROW 50103` no es un detalle: la API lo traduce al 404
   'El rol no existe.', y este método es el más caliente del
   módulo — el login y `GET /auth/sesion` lo ejecutan una vez
   por rol del usuario, y el `.catch(() => null)` de
   `AuthService.rolesDelUsuario` está para que un rol que ya no
   existe degrade en vez de tumbar la sesión. Devolver cero
   filas en vez de lanzar convertiría ese 404 en un 500
   (trampas 2 y 3).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Roles_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Roles_Obtener;
GO

CREATE PROCEDURE dbo.sp_Roles_Obtener
    @RolID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE RolID = @RolID)
    BEGIN
        THROW 50103, 'El rol no existe.', 1;
    END

    SELECT
        r.RolID,
        r.Nombre,
        r.Descripcion,
        r.Estado,
        (SELECT COUNT(*) FROM dbo.RolesXUsuarios AS rxu WHERE rxu.RolID = r.RolID) AS UsuariosAsignados,
        (
            SELECT p.Nombre AS nombre
            FROM dbo.PermisosXRoles AS pxr
                INNER JOIN dbo.Permisos AS p ON p.PermisoID = pxr.PermisoID
            WHERE pxr.RolID = r.RolID
            ORDER BY p.Nombre ASC
            FOR JSON PATH
        ) AS PermisosJson
    FROM dbo.Roles AS r
    WHERE r.RolID = @RolID;
END;
GO

/* ------------------------------------------------------------
   sp_PermisosXRoles_MigrarClavesLegado
   Criterio 3: convierte los permisos con la nomenclatura vieja
   (`modulo/ver`, `modulo/editar`) a la del catálogo
   (`modulo/consultar`, `modulo/modificar`).

   Es idempotente: corrido dos veces, la segunda no encuentra
   nada que migrar y no cambia una sola fila. Ningún rol pierde
   accesos — sólo se borra el vínculo viejo después de haber
   insertado el nuevo, y todo ocurre en una transacción.

   Devuelve el detalle de lo convertido y, en un segundo
   conjunto, los vínculos viejos que quedaron sin equivalente en
   el catálogo (no se borran: se informan para revisarlos a mano).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_PermisosXRoles_MigrarClavesLegado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_PermisosXRoles_MigrarClavesLegado;
GO

CREATE PROCEDURE dbo.sp_PermisosXRoles_MigrarClavesLegado
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    -- Vínculos con clave vieja y su equivalente nuevo, si el catálogo lo tiene.
    DECLARE @Equivalencias TABLE (
        RolID          INT NOT NULL,
        PermisoIDViejo INT NOT NULL,
        NombreViejo    VARCHAR(100) NOT NULL,
        NombreNuevo    VARCHAR(100) NOT NULL,
        PermisoIDNuevo INT NULL,
        PRIMARY KEY (RolID, PermisoIDViejo)
    );

    INSERT INTO @Equivalencias (RolID, PermisoIDViejo, NombreViejo, NombreNuevo, PermisoIDNuevo)
    SELECT
        pxr.RolID,
        viejo.PermisoID,
        viejo.Nombre,
        equivalente.Nombre,
        nuevo.PermisoID
    FROM dbo.PermisosXRoles AS pxr
        INNER JOIN dbo.Permisos AS viejo ON viejo.PermisoID = pxr.PermisoID
        CROSS APPLY (
            SELECT LEFT(viejo.Nombre, CHARINDEX('/', viejo.Nombre)) +
                   CASE WHEN viejo.Nombre LIKE '%/ver' THEN 'consultar' ELSE 'modificar' END AS Nombre
        ) AS equivalente
        LEFT JOIN dbo.Permisos AS nuevo ON nuevo.Nombre = equivalente.Nombre
    WHERE viejo.Nombre LIKE '%/ver' OR viejo.Nombre LIKE '%/editar';

    BEGIN TRY
        BEGIN TRANSACTION;

        -- Primero el vínculo nuevo: si esto falla, el viejo sigue intacto.
        INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
        SELECT DISTINCT eq.RolID, eq.PermisoIDNuevo
        FROM @Equivalencias AS eq
        WHERE eq.PermisoIDNuevo IS NOT NULL
          AND NOT EXISTS (
              SELECT 1 FROM dbo.PermisosXRoles AS pxr
              WHERE pxr.RolID = eq.RolID AND pxr.PermisoID = eq.PermisoIDNuevo
          );

        -- Y sólo entonces se suelta el viejo.
        DELETE pxr
        FROM dbo.PermisosXRoles AS pxr
            INNER JOIN @Equivalencias AS eq
                ON eq.RolID = pxr.RolID AND eq.PermisoIDViejo = pxr.PermisoID
        WHERE eq.PermisoIDNuevo IS NOT NULL;

        -- El permiso viejo que ya no usa ningún rol deja de ofrecerse en el catálogo.
        UPDATE p
        SET Estado = 0
        FROM dbo.Permisos AS p
        WHERE (p.Nombre LIKE '%/ver' OR p.Nombre LIKE '%/editar')
          AND p.Estado = 1
          AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles AS pxr WHERE pxr.PermisoID = p.PermisoID);

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH

    SELECT RolID, NombreViejo, NombreNuevo
    FROM @Equivalencias
    WHERE PermisoIDNuevo IS NOT NULL
    ORDER BY RolID, NombreViejo;

    SELECT RolID, NombreViejo, NombreNuevo AS NombreEsperado
    FROM @Equivalencias
    WHERE PermisoIDNuevo IS NULL
    ORDER BY RolID, NombreViejo;
END;
GO
