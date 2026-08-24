/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER".
   Este archivo sólo lee (AUD-02/AUD-03), pero se deja igual por consistencia con el resto (#264). */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Bitácora de auditoría — consulta y filtros (#129, AUD-02, AUD-03)

   `sp_Bitacoras_Insertar` ya existe desde el #25, en
   sql/procedimientos/usuarios.sql (la regla "un SP se crea una sola
   vez"). Este archivo es sólo lectura.

   Ejecutar DESPUÉS de sql/01_TallerMecanico_Schema.sql y de
   usuarios.sql, sobre la misma base.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Bitacoras_Listar

   Filtros del criterio AUD-03 —usuario, módulo, acción y fecha—,
   todos opcionales, más búsqueda, paginación y orden con el mismo
   patrón que sp_Permisos_Listar (criterio 6 del #135, aplicado
   porque este SP es nuevo de este bloque).

   `@Desde`/`@Hasta` son fechas del taller (Central America Standard
   Time) y se traducen a UTC igual que en facturas.sql (§11.3 de la
   guía técnica): `Bitacoras.FechaHora` se escribe con
   `DEFAULT SYSDATETIME()`, hora del servidor, y el servidor corre en
   UTC.

   `@Busqueda` alcanza Accion, Modulo, TablaAfectada y Descripcion:
   son los campos de texto libre que tiene sentido buscar: NombreUsuario
   se filtra aparte, por `@UsuarioID`, porque no es texto libre.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Bitacoras_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Bitacoras_Listar;
GO

CREATE PROCEDURE dbo.sp_Bitacoras_Listar
    @UsuarioID     INT           = NULL,
    @Modulo        VARCHAR(50)   = NULL,
    @Accion        VARCHAR(100)  = NULL,
    @Desde         DATETIME2     = NULL,
    @Hasta         DATETIME2     = NULL,
    @Busqueda      VARCHAR(100)  = NULL,
    @Pagina        INT           = 1,
    @TamanioPagina INT           = 25,
    @Orden         VARCHAR(30)   = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @Pagina IS NULL OR @Pagina < 1
        SET @Pagina = 1;

    IF @TamanioPagina IS NULL OR @TamanioPagina < 1
        SET @TamanioPagina = 25;

    IF @TamanioPagina > 200
        SET @TamanioPagina = 200;

    SET @Modulo = NULLIF(LTRIM(RTRIM(ISNULL(@Modulo, ''))), '');
    SET @Accion = NULLIF(LTRIM(RTRIM(ISNULL(@Accion, ''))), '');
    SET @Busqueda = NULLIF(LTRIM(RTRIM(ISNULL(@Busqueda, ''))), '');
    SET @Orden = LOWER(NULLIF(LTRIM(RTRIM(ISNULL(@Orden, ''))), ''));

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
                                       ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
                                       ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        b.BitacoraID,
        b.UsuarioID,
        NombreUsuario = u.NombreUsuario,
        b.FechaHora,
        b.DireccionIP,
        b.Modulo,
        b.Accion,
        b.TipoOperacion,
        b.TablaAfectada,
        b.RegistroAfectadoID,
        b.ValoresAnteriores,
        b.ValoresNuevos,
        b.Descripcion,
        Total = COUNT(*) OVER ()
    FROM dbo.Bitacoras AS b
    /* LEFT: un usuario que se desactive o se elimine (no debería, pero el esquema no lo
       impide con un FK ON DELETE) no puede hacer desaparecer el evento que auditó. */
    LEFT JOIN dbo.Usuarios AS u ON u.UsuarioID = b.UsuarioID
    WHERE (@UsuarioID IS NULL OR b.UsuarioID = @UsuarioID)
      AND (@Modulo IS NULL OR b.Modulo = @Modulo)
      AND (@Accion IS NULL OR b.Accion = @Accion)
      AND (@DesdeUtc IS NULL OR b.FechaHora >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR b.FechaHora < @HastaUtc)
      AND (@Busqueda IS NULL
           OR b.Accion LIKE '%' + @Busqueda + '%'
           OR b.Modulo LIKE '%' + @Busqueda + '%'
           OR b.TablaAfectada LIKE '%' + @Busqueda + '%'
           OR b.Descripcion LIKE '%' + @Busqueda + '%')
    ORDER BY
        CASE WHEN @Orden = 'fecha_asc' THEN b.FechaHora END ASC,
        CASE WHEN @Orden IS NULL OR @Orden NOT IN ('fecha_asc') THEN b.FechaHora END DESC,
        b.BitacoraID DESC
    OFFSET (@Pagina - 1) * @TamanioPagina ROWS
    FETCH NEXT @TamanioPagina ROWS ONLY;
END;
GO

/* ------------------------------------------------------------
   sp_Bitacoras_ListarModulos

   Los módulos distintos que ya tiene la bitácora, para poblar el
   filtro del front sin hardcodear la lista (que crece con cada
   tiquete que audita un módulo nuevo).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Bitacoras_ListarModulos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Bitacoras_ListarModulos;
GO

CREATE PROCEDURE dbo.sp_Bitacoras_ListarModulos
AS
BEGIN
    SET NOCOUNT ON;

    SELECT DISTINCT Modulo
    FROM dbo.Bitacoras
    ORDER BY Modulo;
END;
GO

/* ------------------------------------------------------------
   sp_Bitacoras_ListarAcciones

   Igual que el anterior, con las acciones. Van separados porque el
   front puede querer poblar el segundo filtro ya acotado por el
   módulo elegido en el primero (@Modulo opcional).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Bitacoras_ListarAcciones', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Bitacoras_ListarAcciones;
GO

CREATE PROCEDURE dbo.sp_Bitacoras_ListarAcciones
    @Modulo VARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @Modulo = NULLIF(LTRIM(RTRIM(ISNULL(@Modulo, ''))), '');

    SELECT DISTINCT Accion
    FROM dbo.Bitacoras
    WHERE @Modulo IS NULL OR Modulo = @Modulo
    ORDER BY Accion;
END;
GO
