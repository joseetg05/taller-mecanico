/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Configuración general del taller (#130, #131, #132 — CFG-01 a CFG-06)

   `ConfiguracionesGenerales` ya existe y ya cubre los seis casos de uso completos
   (medido contra la base, docs/TIQUETES-121-136.md §2.g): nombre, identificación,
   dirección, teléfono, correo y logotipo (CFG-01); impuesto y moneda (CFG-02);
   `FormatoCodigos` (CFG-03, con el alcance reducido del #131 — ver abajo);
   `LimiteDescuentos` (CFG-04); horarios y plazo de garantía (CFG-05); existencia
   mínima (CFG-06). Lo que no existía era el CRUD: hasta este tiquete la fila se
   leía inline desde cotizaciones.sql y ventas.sql, y no había manera de editarla.

   Es **una fila única** (no hay múltiples "configuraciones" en este proyecto,
   ni un tiquete que pida administrar varias): `_Obtener` siempre trae la primera
   por `ConfiguracionID`, igual que ya hacían los `SELECT TOP 1 ... ORDER BY
   ConfiguracionID` de cotizaciones.sql y ventas.sql. `_Actualizar` no admite
   `@ConfiguracionID`: no hay elección posible.

   Los tres tiquetes de configuración comparten `sp_ConfiguracionesGenerales_Actualizar`
   completo (todas las columnas en un solo procedimiento, no uno por bloque de
   campos): partirlo en tres `_Actualizar` distintos multiplicaría por tres el
   riesgo de que dos peticiones concurrentes se pisen entre sí sin necesidad —
   son todas columnas de la misma fila única.

   Códigos de error de negocio que devuelve este archivo:
     52401  la configuración no existe (no debería pasar: se siembra con la base)
     52402  faltan campos obligatorios

   Ejecutar DESPUÉS de sql/01_TallerMecanico_Schema.sql, sobre la misma base.
   ============================================================ */

/* ------------------------------------------------------------
   sp_ConfiguracionesGenerales_Obtener
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ConfiguracionesGenerales_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ConfiguracionesGenerales_Obtener;
GO

CREATE PROCEDURE dbo.sp_ConfiguracionesGenerales_Obtener
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP 1
        ConfiguracionID,
        NombreTaller,
        IdentificacionJuridica,
        Direccion,
        Telefono,
        Correo,
        RutaLogotipo,
        Moneda,
        FormatoCodigos,
        LimiteDescuentos,
        PorcentajeImpuestoDefault,
        HorarioApertura,
        HorarioCierre,
        PlazoGarantiasDefault,
        ExistenciaMinimaDefault,
        CostoManoObraHoraDefault,
        MaxIntentosFallidosSesion,
        MinutosBloqueoSesion
    FROM dbo.ConfiguracionesGenerales
    ORDER BY ConfiguracionID;
END;
GO

/* ------------------------------------------------------------
   sp_ConfiguracionesGenerales_Actualizar

   Patrón de `PATCH` parcial, igual que `sp_Permisos_Actualizar`: un parámetro en
   `NULL` **deja la columna como está**, no la vacía. Es obligatorio para las
   columnas `NOT NULL` del esquema (`NombreTaller`, `Direccion`, `Telefono`,
   `Correo`, `Moneda`, `FormatoCodigos`, `HorarioApertura`, `HorarioCierre`): un
   `PATCH` que sólo cambia el teléfono no puede exigir que además se repita el
   nombre del taller.

   Las validaciones (correo con formato, horario de cierre después del de
   apertura, porcentajes entre 0 y 100, etc.) ya existen como `CHECK` en el
   esquema: no se duplican acá. Si el `UPDATE` las viola, SQL Server rechaza con
   el error 547 (constraint) y la API lo traduce, igual que ya hace con otras
   tablas.

   **CFG-03 (#131), alcance reducido:** `FormatoCodigos` es `varchar(20)` y CFG-03
   pide "el formato de cada tipo de documento" (seis documentos distintos). No
   caben seis formatos en 20 caracteres, así que esta columna guarda **un
   formato/prefijo común**, documentado como referencia de cómo se ven los
   consecutivos (`sp_Consecutivos_Generar`, #133, sigue usando sus prefijos fijos
   por tipo — `CIT-`, `COM-`, `COT-`, etc. — no lee esta columna). Un formato por
   tipo de documento necesita una tabla `FormatosDocumento` nueva: es
   `[esquema]`, documentado en docs/DUDAS-121-136.md.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ConfiguracionesGenerales_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ConfiguracionesGenerales_Actualizar;
GO

CREATE PROCEDURE dbo.sp_ConfiguracionesGenerales_Actualizar
    @NombreTaller               VARCHAR(150)  = NULL,
    @IdentificacionJuridica     VARCHAR(20)   = NULL,
    @Direccion                  VARCHAR(200)  = NULL,
    @Telefono                   VARCHAR(20)   = NULL,
    @Correo                     VARCHAR(100)  = NULL,
    @RutaLogotipo               VARCHAR(300)  = NULL,
    @Moneda                     VARCHAR(10)   = NULL,
    @FormatoCodigos             VARCHAR(20)   = NULL,
    @LimiteDescuentos           DECIMAL(5,2)  = NULL,
    @PorcentajeImpuestoDefault  DECIMAL(5,2)  = NULL,
    @HorarioApertura            TIME          = NULL,
    @HorarioCierre              TIME          = NULL,
    @PlazoGarantiasDefault      INT           = NULL,
    @ExistenciaMinimaDefault    DECIMAL(10,2) = NULL,
    @CostoManoObraHoraDefault   DECIMAL(12,2) = NULL,
    @MaxIntentosFallidosSesion  INT           = NULL,
    @MinutosBloqueoSesion       INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @ConfiguracionID INT = (SELECT TOP 1 ConfiguracionID FROM dbo.ConfiguracionesGenerales ORDER BY ConfiguracionID);

    IF @ConfiguracionID IS NULL
    BEGIN
        THROW 52401, 'La configuración general no existe.', 1;
    END

    UPDATE dbo.ConfiguracionesGenerales
    SET NombreTaller              = ISNULL(@NombreTaller, NombreTaller),
        IdentificacionJuridica     = CASE WHEN @IdentificacionJuridica = '' THEN NULL ELSE ISNULL(@IdentificacionJuridica, IdentificacionJuridica) END,
        Direccion                  = ISNULL(@Direccion, Direccion),
        Telefono                   = ISNULL(@Telefono, Telefono),
        Correo                     = ISNULL(@Correo, Correo),
        RutaLogotipo               = CASE WHEN @RutaLogotipo = '' THEN NULL ELSE ISNULL(@RutaLogotipo, RutaLogotipo) END,
        Moneda                     = ISNULL(@Moneda, Moneda),
        FormatoCodigos             = ISNULL(@FormatoCodigos, FormatoCodigos),
        LimiteDescuentos           = ISNULL(@LimiteDescuentos, LimiteDescuentos),
        PorcentajeImpuestoDefault  = ISNULL(@PorcentajeImpuestoDefault, PorcentajeImpuestoDefault),
        HorarioApertura            = ISNULL(@HorarioApertura, HorarioApertura),
        HorarioCierre              = ISNULL(@HorarioCierre, HorarioCierre),
        PlazoGarantiasDefault      = ISNULL(@PlazoGarantiasDefault, PlazoGarantiasDefault),
        ExistenciaMinimaDefault    = ISNULL(@ExistenciaMinimaDefault, ExistenciaMinimaDefault),
        CostoManoObraHoraDefault   = ISNULL(@CostoManoObraHoraDefault, CostoManoObraHoraDefault),
        MaxIntentosFallidosSesion  = ISNULL(@MaxIntentosFallidosSesion, MaxIntentosFallidosSesion),
        MinutosBloqueoSesion       = ISNULL(@MinutosBloqueoSesion, MinutosBloqueoSesion)
    WHERE ConfiguracionID = @ConfiguracionID;

    EXEC dbo.sp_ConfiguracionesGenerales_Obtener;
END;
GO
