/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Procedimientos almacenados del catálogo de permisos (#22)

   Toda escritura sobre `Permisos` pasa por acá: la API no emite
   INSERT, UPDATE ni DELETE directos (RNF-004).

   Los parámetros son siempre parámetros: no hay SQL dinámico
   por concatenación en ningún procedimiento de este archivo.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la misma base
   (sqlcmd ... -d <base> -i sql/procedimientos/permisos.sql). No lleva `USE`:
   el nombre de la base lo elige quien lo ejecuta.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Permisos_Listar
   Búsqueda, orden y paginación resueltos en la base (RF-078,
   RNF-020): nunca se traen todas las filas a memoria.

   @Orden acepta 'nombre', 'nombre_desc', 'modulo', 'modulo_desc',
   'estado', 'estado_desc'. Cualquier otro valor cae en el orden
   por defecto (módulo, nombre). Se resuelve con CASE sobre
   columnas conocidas, no concatenando el ORDER BY.

   Devuelve un único conjunto: la página pedida más la columna
   `Total` con la cantidad de filas que cumplen el filtro.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Permisos_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Permisos_Listar;
GO

CREATE PROCEDURE dbo.sp_Permisos_Listar
    @Busqueda      VARCHAR(100) = NULL,
    @Pagina        INT          = 1,
    @TamanioPagina INT          = 10,
    @Orden         VARCHAR(30)  = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @Pagina IS NULL OR @Pagina < 1
        SET @Pagina = 1;

    -- 0 o negativo no tiene sentido; un tope alto protege a la API de un OFFSET absurdo.
    IF @TamanioPagina IS NULL OR @TamanioPagina < 1
        SET @TamanioPagina = 10;

    IF @TamanioPagina > 200
        SET @TamanioPagina = 200;

    SET @Busqueda = NULLIF(LTRIM(RTRIM(ISNULL(@Busqueda, ''))), '');
    SET @Orden = LOWER(NULLIF(LTRIM(RTRIM(ISNULL(@Orden, ''))), ''));

    SELECT
        p.PermisoID,
        p.Nombre,
        p.Descripcion,
        p.ModuloRuta,
        p.Estado,
        COUNT(*) OVER () AS Total
    FROM dbo.Permisos AS p
    WHERE @Busqueda IS NULL
       OR p.Nombre LIKE '%' + @Busqueda + '%'
       OR p.Descripcion LIKE '%' + @Busqueda + '%'
       OR p.ModuloRuta LIKE '%' + @Busqueda + '%'
    ORDER BY
        CASE WHEN @Orden = 'nombre'      THEN p.Nombre END ASC,
        CASE WHEN @Orden = 'nombre_desc' THEN p.Nombre END DESC,
        CASE WHEN @Orden = 'modulo'      THEN p.ModuloRuta END ASC,
        CASE WHEN @Orden = 'modulo_desc' THEN p.ModuloRuta END DESC,
        CASE WHEN @Orden = 'estado'      THEN p.Estado END ASC,
        CASE WHEN @Orden = 'estado_desc' THEN p.Estado END DESC,
        CASE WHEN @Orden IS NULL OR @Orden NOT IN ('nombre','nombre_desc','modulo','modulo_desc','estado','estado_desc')
             THEN p.ModuloRuta END ASC,
        p.Nombre ASC
    OFFSET (@Pagina - 1) * @TamanioPagina ROWS
    FETCH NEXT @TamanioPagina ROWS ONLY;
END;
GO

/* ------------------------------------------------------------
   sp_Permisos_Insertar
   Rechaza el nombre duplicado con un error de negocio antes de
   insertar (criterio 3). La unicidad por índice es de la #17.
   Devuelve la fila creada.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Permisos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Permisos_Insertar;
GO

CREATE PROCEDURE dbo.sp_Permisos_Insertar
    @Nombre      VARCHAR(100),
    @Descripcion VARCHAR(200) = NULL,
    @Modulo      VARCHAR(100) = NULL,
    @Estado      BIT          = 1
AS
BEGIN
    SET NOCOUNT ON;

    SET @Nombre = LTRIM(RTRIM(ISNULL(@Nombre, '')));
    SET @Modulo = NULLIF(LTRIM(RTRIM(ISNULL(@Modulo, ''))), '');
    SET @Descripcion = NULLIF(LTRIM(RTRIM(ISNULL(@Descripcion, ''))), '');

    IF @Nombre = '' OR @Modulo IS NULL
    BEGIN
        THROW 50001, 'Debe completar los campos obligatorios.', 1;
    END

    IF EXISTS (SELECT 1 FROM dbo.Permisos WHERE Nombre = @Nombre)
    BEGIN
        THROW 50002, 'Ya existe un permiso con ese nombre.', 1;
    END

    /*
     * `Codigo` no lo pide todavía ningún llamador (no hay campo en el formulario de #34): se
     * deriva del mismo `Nombre` con la regla que usa el resto de las semillas del archivo,
     * para no tener que tocar el DTO ni el frontend por una columna que el esquema exige.
     */
    DECLARE @Codigo VARCHAR(50) = UPPER(REPLACE(REPLACE(@Nombre, '/', '_'), '-', '_'));

    INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
    VALUES (@Codigo, @Nombre, @Descripcion, @Modulo, ISNULL(@Estado, 1));

    SELECT PermisoID, Codigo, Nombre, Descripcion, ModuloRuta, Estado
    FROM dbo.Permisos
    WHERE PermisoID = SCOPE_IDENTITY();
END;
GO

/* ------------------------------------------------------------
   sp_Permisos_Actualizar
   Los parámetros en NULL dejan la columna como está, para poder
   servir un PATCH parcial sin releer la fila desde la API.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Permisos_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Permisos_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Permisos_Actualizar
    @PermisoID   INT,
    @Nombre      VARCHAR(100) = NULL,
    @Descripcion VARCHAR(200) = NULL,
    @Modulo      VARCHAR(100) = NULL,
    @Estado      BIT          = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Permisos WHERE PermisoID = @PermisoID)
    BEGIN
        THROW 50003, 'El permiso no existe.', 1;
    END

    SET @Nombre = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');
    SET @Modulo = NULLIF(LTRIM(RTRIM(ISNULL(@Modulo, ''))), '');

    IF @Nombre IS NOT NULL AND EXISTS (
        SELECT 1 FROM dbo.Permisos WHERE Nombre = @Nombre AND PermisoID <> @PermisoID
    )
    BEGIN
        THROW 50002, 'Ya existe un permiso con ese nombre.', 1;
    END

    UPDATE dbo.Permisos
    SET Nombre      = ISNULL(@Nombre, Nombre),
        -- Si el Nombre cambia, Codigo se recalcula con la misma regla de sp_Permisos_Insertar
        -- para que no quede desincronizado del slug real.
        Codigo      = CASE WHEN @Nombre IS NULL THEN Codigo
                           ELSE UPPER(REPLACE(REPLACE(@Nombre, '/', '_'), '-', '_')) END,
        Descripcion = CASE WHEN @Descripcion IS NULL THEN Descripcion
                           ELSE NULLIF(LTRIM(RTRIM(@Descripcion)), '') END,
        ModuloRuta      = ISNULL(@Modulo, ModuloRuta),
        Estado      = ISNULL(@Estado, Estado)
    WHERE PermisoID = @PermisoID;

    SELECT PermisoID, Codigo, Nombre, Descripcion, ModuloRuta, Estado
    FROM dbo.Permisos
    WHERE PermisoID = @PermisoID;
END;
GO

/* ------------------------------------------------------------
   sp_Permisos_Eliminar
   Un permiso asignado a un rol no se borra: se desactiva
   (criterio 5, RF-077). El error incluye la cantidad de roles
   que lo usan para que la API arme el mensaje.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Permisos_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Permisos_Eliminar;
GO

CREATE PROCEDURE dbo.sp_Permisos_Eliminar
    @PermisoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Permisos WHERE PermisoID = @PermisoID)
    BEGIN
        THROW 50003, 'El permiso no existe.', 1;
    END

    DECLARE @RolesQueLoUsan INT =
        (SELECT COUNT(*) FROM dbo.PermisosXRoles WHERE PermisoID = @PermisoID);

    IF @RolesQueLoUsan > 0
    BEGIN
        THROW 50004, 'No se puede eliminar: el permiso está asignado a uno o más roles.', 1;
    END

    DELETE FROM dbo.Permisos WHERE PermisoID = @PermisoID;

    SELECT @RolesQueLoUsan AS RolesQueLoUsan;
END;
GO
