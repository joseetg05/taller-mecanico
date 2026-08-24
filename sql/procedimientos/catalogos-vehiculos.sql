/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* Limpieza del error de nomenclatura encontrado en la revisión general en vivo: los seis
   procedimientos de "tipos de combustible" se habían creado en singular
   (`sp_TiposCombustible_*`), distinto de los otros cuatro catálogos de este mismo archivo
   (todos en plural, como la tabla real `TiposCombustibles`). El servicio de la API siempre
   compuso el nombre en plural (`entidad: 'TiposCombustibles'`), así que
   `GET /catalogos-vehiculos/combustibles` rompía con un 500 crudo ("Could not find stored
   procedure") desde que existe la pantalla. Se borran los seis viejos por si ya están
   creados en esta base; las versiones correctas (en plural) se crean más abajo. */
IF OBJECT_ID('dbo.sp_TiposCombustible_Listar', 'P') IS NOT NULL DROP PROCEDURE dbo.sp_TiposCombustible_Listar;
IF OBJECT_ID('dbo.sp_TiposCombustible_Validar', 'P') IS NOT NULL DROP PROCEDURE dbo.sp_TiposCombustible_Validar;
IF OBJECT_ID('dbo.sp_TiposCombustible_Insertar', 'P') IS NOT NULL DROP PROCEDURE dbo.sp_TiposCombustible_Insertar;
IF OBJECT_ID('dbo.sp_TiposCombustible_Actualizar', 'P') IS NOT NULL DROP PROCEDURE dbo.sp_TiposCombustible_Actualizar;
IF OBJECT_ID('dbo.sp_TiposCombustible_CambiarEstado', 'P') IS NOT NULL DROP PROCEDURE dbo.sp_TiposCombustible_CambiarEstado;
IF OBJECT_ID('dbo.sp_TiposCombustible_Eliminar', 'P') IS NOT NULL DROP PROCEDURE dbo.sp_TiposCombustible_Eliminar;
GO

/* ============================================================
   Procedimientos almacenados de los catálogos de vehículos (#48)

   Cinco catálogos, cuatro operaciones cada uno según el criterio 6
   —`Listar`, `Insertar`, `Actualizar`, `CambiarEstado`— más
   `Eliminar`, que el criterio 4 restringe y por lo tanto tiene que
   existir. Son **veinticinco procedimientos**.

   **Están escritos uno por uno a propósito.** La tentación obvia
   es un procedimiento genérico que reciba el nombre de la tabla por
   parámetro, pero eso es SQL dinámico por concatenación, que el
   criterio 6 del #39 prohíbe explícitamente. Del lado del front sí
   hay **un solo componente** parametrizado con las cinco pestañas:
   ahí la repetición no cuesta seguridad.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la
   misma base. No lleva `USE`.

   Códigos de error de negocio — el módulo estrena el rango 505xx,
   después de permisos (500xx), roles (501xx), usuarios (502xx),
   clientes (503xx) y vehículos (504xx):
     50501  falta el nombre
     50502  ya existe un registro con ese nombre
     50503  el registro no existe
     50504  el registro está asociado a información histórica
     50505  la marca del modelo no existe o está inactiva

   Cuatro cosas que valen para todo el archivo:

   - **Cada PK se llama distinto**, y `CategoriasVehiculos` usa
     **`CategoriaVehiculoID`**, que no coincide con la columna que la
     referencia (`Vehiculos.CategoriaVehiculoID`). Es la trampa que
     el #44 ya se comió una vez.
   - **La unicidad del nombre es por catálogo, salvo en modelos.**
     `'Corolla'` puede existir en Toyota y en Mazda, pero no dos
     veces en Toyota: la comparación de `sp_ModelosVehiculos_*` es
     `LOWER(Nombre)` **más `MarcaID`** (criterio 2). En los otros
     cuatro el nombre es único a secas. Comparación con `LOWER(...)`
     como en todo el proyecto.
   - **Las dependencias del criterio 4 están medidas, no supuestas.**
     El criterio dice «vehículos o productos», y `sys.foreign_keys`
     dice esto:

       MarcasVehiculos      <- Vehiculos, ModelosVehiculos,
                               ProductosXVehiculosCompatibles
       ModelosVehiculos     <- Vehiculos, ProductosXVehiculosCompatibles
       TiposVehiculos       <- Vehiculos
       TiposCombustibles     <- Vehiculos
       CategoriasVehiculos  <- Vehiculos

     O sea que `ProductosXVehiculosCompatibles` **es** el «productos»
     del criterio, y las marcas tienen una dependencia que el
     criterio no nombra: **sus propios modelos**. Contar de menos
     deja pasar el DELETE al error crudo 547 — es el mismo hallazgo
     del #41 (siete tablas donde el criterio decía tres) y del #45
     (cuatro donde decía dos), por tercera vez.
   - **`Listar` no filtra por estado.** Devuelve activos e inactivos:
     la pantalla de administración tiene que ver los dos, y el
     criterio 5 —no ofrecer los inactivos en los **desplegables de
     alta**— lo resuelve `sp_Vehiculos_ListarCatalogos` (#44), que sí
     filtra y agrega el ya asignado. Son dos lecturas con dos
     propósitos y no hay que confundirlas.
   ============================================================ */

/* ============================================================
   MarcasVehiculos
   ============================================================ */

/* ------------------------------------------------------------
   sp_MarcasVehiculos_Listar  (#48, criterio 6)
   La lista completa **sin filtrar por estado**: la pantalla de
   administración tiene que ver los inactivos para poder
   reactivarlos. El criterio 5 —no ofrecerlos en los
   desplegables de alta— lo resuelve
   `sp_Vehiculos_ListarCatalogos` (#44).

   `@MarcaVehiculoID` con un id devuelve esa fila, para que la lectura
   suelta y la lista tengan un solo mapeo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MarcasVehiculos_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MarcasVehiculos_Listar;
GO

CREATE PROCEDURE dbo.sp_MarcasVehiculos_Listar
    @MarcaVehiculoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        c.MarcaVehiculoID AS Id,
        c.Nombre,
        c.Estado
    FROM dbo.MarcasVehiculos c
    WHERE (@MarcaVehiculoID IS NULL OR c.MarcaVehiculoID = @MarcaVehiculoID)
    ORDER BY c.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_MarcasVehiculos_Validar  (#48, criterio 3)
   Las dos reglas del criterio 3 —nombre obligatorio y nombre no
   repetido— en un solo lugar, porque `Insertar` y `Actualizar`
   las necesitan iguales y la misma regla escrita dos veces se
   desincroniza en la tercera.

   El nombre es único en el catálogo.

   `@MarcaVehiculoID` excluye al propio registro en la edición.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MarcasVehiculos_Validar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MarcasVehiculos_Validar;
GO

CREATE PROCEDURE dbo.sp_MarcasVehiculos_Validar
    @Nombre VARCHAR(100),
    @MarcaVehiculoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF LTRIM(RTRIM(ISNULL(@Nombre, ''))) = ''
    BEGIN
        THROW 50501, 'Debe ingresar el nombre.', 1;
    END

    IF EXISTS (
        SELECT 1 FROM dbo.MarcasVehiculos
        WHERE LOWER(Nombre) = LOWER(@Nombre)
          AND (@MarcaVehiculoID IS NULL OR MarcaVehiculoID <> @MarcaVehiculoID)
    )
    BEGIN
        THROW 50502, 'Ya existe un registro con ese nombre.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_MarcasVehiculos_Insertar  (#48, criterio 6)
   Valida, inserta y devuelve la fila creada, para que el
   servicio responda sin una segunda lectura.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MarcasVehiculos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MarcasVehiculos_Insertar;
GO

CREATE PROCEDURE dbo.sp_MarcasVehiculos_Insertar
    @Nombre VARCHAR(100),
    @Estado BIT = 1
AS
BEGIN
    SET NOCOUNT ON;

    SET @Nombre = LTRIM(RTRIM(ISNULL(@Nombre, '')));

    EXEC dbo.sp_MarcasVehiculos_Validar @Nombre = @Nombre, @MarcaVehiculoID = NULL;

    INSERT INTO dbo.MarcasVehiculos (Nombre, Estado)
    VALUES (@Nombre, ISNULL(@Estado, 1));

    DECLARE @Id INT = CAST(SCOPE_IDENTITY() AS INT);

    EXEC dbo.sp_MarcasVehiculos_Listar @MarcaVehiculoID = @Id;
END;
GO

/* ------------------------------------------------------------
   sp_MarcasVehiculos_Actualizar  (#48, criterio 6)
   El nombre en NULL deja la columna como está, para servir un
   PATCH parcial. `@Estado` **no** es parámetro: el estado tiene
   un solo camino, `sp_MarcasVehiculos_CambiarEstado`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MarcasVehiculos_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MarcasVehiculos_Actualizar;
GO

CREATE PROCEDURE dbo.sp_MarcasVehiculos_Actualizar
    @MarcaVehiculoID INT,
    @Nombre VARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.MarcasVehiculos WHERE MarcaVehiculoID = @MarcaVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    SET @Nombre = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');

    /*
     * El nombre se valida siempre, con el que quede: si no viaja, se compara el que ya
     * tiene. Hace falta cuando cambia **la marca** sin cambiar el nombre, porque el modelo
     * podría chocar con uno que ya existe en la marca de destino.
     */
    DECLARE @NombreFinal VARCHAR(100) = ISNULL(@Nombre, (SELECT Nombre FROM dbo.MarcasVehiculos WHERE MarcaVehiculoID = @MarcaVehiculoID));

    EXEC dbo.sp_MarcasVehiculos_Validar @Nombre = @NombreFinal, @MarcaVehiculoID = @MarcaVehiculoID;

    UPDATE dbo.MarcasVehiculos
    SET Nombre = ISNULL(@Nombre, Nombre)
    WHERE MarcaVehiculoID = @MarcaVehiculoID;

    EXEC dbo.sp_MarcasVehiculos_Listar @MarcaVehiculoID = @MarcaVehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_MarcasVehiculos_CambiarEstado  (#48, criterios 5 y 6)
   Sólo `Estado`. Desactivar **no borra**: la marca deja de
   ofrecerse en los desplegables de alta —eso lo hace
   `sp_Vehiculos_ListarCatalogos`— pero sigue visible en los
   registros que ya la usan, y en esta pantalla, para poder
   reactivarla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MarcasVehiculos_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MarcasVehiculos_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_MarcasVehiculos_CambiarEstado
    @MarcaVehiculoID INT,
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.MarcasVehiculos WHERE MarcaVehiculoID = @MarcaVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    UPDATE dbo.MarcasVehiculos
    SET Estado = ISNULL(@Estado, Estado)
    WHERE MarcaVehiculoID = @MarcaVehiculoID;

    EXEC dbo.sp_MarcasVehiculos_Listar @MarcaVehiculoID = @MarcaVehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_MarcasVehiculos_Eliminar  (#48, criterio 4)
   El criterio 6 no lo nombra, pero el criterio 4 restringe un
   borrado que tiene que existir para poder restringirse.

   Cuenta en **3** tabla(s), medidas con
   `sys.foreign_keys` y no supuestas: Vehiculos, ModelosVehiculos, ProductosXVehiculosCompatibles.

   Ojo: **los propios modelos son una dependencia que el
   criterio no nombra.** Borrar una marca con modelos no es
   «información histórica», pero la FK lo rechaza igual, así que
   el conteo lo incluye y el mensaje lo dice.

   `ProductosXVehiculosCompatibles` es el «productos» que el
   criterio menciona.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MarcasVehiculos_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MarcasVehiculos_Eliminar;
GO

CREATE PROCEDURE dbo.sp_MarcasVehiculos_Eliminar
    @MarcaVehiculoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.MarcasVehiculos WHERE MarcaVehiculoID = @MarcaVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    DECLARE @Asociaciones TABLE (Etiqueta VARCHAR(40) NOT NULL, Cantidad INT NOT NULL);

    INSERT INTO @Asociaciones (Etiqueta, Cantidad)
    SELECT 'vehículo(s)', (SELECT COUNT(*) FROM dbo.Vehiculos WHERE MarcaID = @MarcaVehiculoID)
    UNION ALL SELECT 'modelo(s)', (SELECT COUNT(*) FROM dbo.ModelosVehiculos WHERE MarcaID = @MarcaVehiculoID)
    UNION ALL SELECT 'producto(s) compatible(s)', (SELECT COUNT(*) FROM dbo.ProductosXVehiculosCompatibles WHERE MarcaVehiculoID = @MarcaVehiculoID);

    DECLARE @Detalle VARCHAR(400) =
        (SELECT STRING_AGG(CONCAT(Cantidad, ' ', Etiqueta), ', ')
         FROM @Asociaciones
         WHERE Cantidad > 0);

    IF @Detalle IS NOT NULL
    BEGIN
        /*
         * El literal del criterio 4 va primero y completo —así quien busque el texto exacto
         * lo encuentra— y el detalle después, como en el #41 y el #45: el procedimiento ya
         * contó para decidir, y no decir el resultado sería tirar un dato calculado.
         */
        DECLARE @MensajeEnUso VARCHAR(500) =
            CONCAT('No se puede eliminar: el registro está asociado a información histórica. Tiene ', @Detalle, '.');

        THROW 50504, @MensajeEnUso, 1;
    END

    DELETE FROM dbo.MarcasVehiculos WHERE MarcaVehiculoID = @MarcaVehiculoID;
END;
GO

/* ============================================================
   ModelosVehiculos
   ============================================================ */

/* ------------------------------------------------------------
   sp_ModelosVehiculos_Listar  (#48, criterio 6)
   La lista completa **sin filtrar por estado**: la pantalla de
   administración tiene que ver los inactivos para poder
   reactivarlos. El criterio 5 —no ofrecerlos en los
   desplegables de alta— lo resuelve
   `sp_Vehiculos_ListarCatalogos` (#44).

   `@ModeloVehiculoID` con un id devuelve esa fila, para que la lectura
   suelta y la lista tengan un solo mapeo.

   Devuelve además el **nombre de la marca**, resuelto por su
   `JOIN`: la grilla lo muestra y sin él pediría uno por fila.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ModelosVehiculos_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ModelosVehiculos_Listar;
GO

CREATE PROCEDURE dbo.sp_ModelosVehiculos_Listar
    /** Los modelos de una marca. NULL devuelve todos. */
    @MarcaID INT = NULL,
    @ModeloVehiculoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        c.ModeloVehiculoID AS Id,
        c.Nombre,
        c.MarcaID,
        ma.Nombre AS Marca,
        c.Estado
    FROM dbo.ModelosVehiculos c
    LEFT JOIN dbo.MarcasVehiculos ma ON ma.MarcaVehiculoID = c.MarcaID
    WHERE (@ModeloVehiculoID IS NULL OR c.ModeloVehiculoID = @ModeloVehiculoID)
      AND (@MarcaID IS NULL OR c.MarcaID = @MarcaID)
    ORDER BY ma.Nombre ASC, c.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_ModelosVehiculos_Validar  (#48, criterio 3)
   Las dos reglas del criterio 3 —nombre obligatorio y nombre no
   repetido— en un solo lugar, porque `Insertar` y `Actualizar`
   las necesitan iguales y la misma regla escrita dos veces se
   desincroniza en la tercera.

   El nombre se compara **dentro de la marca** (criterio 2):
   'Corolla' puede existir en Toyota y en Mazda, pero no dos
   veces en Toyota.

   `@ModeloVehiculoID` excluye al propio registro en la edición.

   Y valida que la marca exista **y esté activa**: un modelo no
   puede nacer colgado de una marca desactivada.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ModelosVehiculos_Validar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ModelosVehiculos_Validar;
GO

CREATE PROCEDURE dbo.sp_ModelosVehiculos_Validar
    @Nombre VARCHAR(100),
    @MarcaID INT,
    @ModeloVehiculoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF LTRIM(RTRIM(ISNULL(@Nombre, ''))) = ''
    BEGIN
        THROW 50501, 'Debe ingresar el nombre.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.MarcasVehiculos WHERE MarcaVehiculoID = @MarcaID AND Estado = 1)
    BEGIN
        THROW 50505, 'La marca seleccionada no existe o está inactiva.', 1;
    END

    IF EXISTS (
        SELECT 1 FROM dbo.ModelosVehiculos
        WHERE LOWER(Nombre) = LOWER(@Nombre)
          AND MarcaID = @MarcaID
          AND (@ModeloVehiculoID IS NULL OR ModeloVehiculoID <> @ModeloVehiculoID)
    )
    BEGIN
        THROW 50502, 'Ya existe un registro con ese nombre.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_ModelosVehiculos_Insertar  (#48, criterio 6)
   Valida, inserta y devuelve la fila creada, para que el
   servicio responda sin una segunda lectura.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ModelosVehiculos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ModelosVehiculos_Insertar;
GO

CREATE PROCEDURE dbo.sp_ModelosVehiculos_Insertar
    @Nombre VARCHAR(100),
    @MarcaID INT,
    @Estado BIT = 1
AS
BEGIN
    SET NOCOUNT ON;

    SET @Nombre = LTRIM(RTRIM(ISNULL(@Nombre, '')));

    EXEC dbo.sp_ModelosVehiculos_Validar @Nombre = @Nombre, @MarcaID = @MarcaID, @ModeloVehiculoID = NULL;

    INSERT INTO dbo.ModelosVehiculos (Nombre, MarcaID, Estado)
    VALUES (@Nombre, @MarcaID, ISNULL(@Estado, 1));

    DECLARE @Id INT = CAST(SCOPE_IDENTITY() AS INT);

    EXEC dbo.sp_ModelosVehiculos_Listar @MarcaID = NULL, @ModeloVehiculoID = @Id;
END;
GO

/* ------------------------------------------------------------
   sp_ModelosVehiculos_Actualizar  (#48, criterio 6)
   El nombre en NULL deja la columna como está, para servir un
   PATCH parcial. `@Estado` **no** es parámetro: el estado tiene
   un solo camino, `sp_ModelosVehiculos_CambiarEstado`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ModelosVehiculos_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ModelosVehiculos_Actualizar;
GO

CREATE PROCEDURE dbo.sp_ModelosVehiculos_Actualizar
    @ModeloVehiculoID INT,
    @Nombre VARCHAR(100) = NULL,
    @MarcaID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.ModelosVehiculos WHERE ModeloVehiculoID = @ModeloVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    SET @Nombre = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');

    /*
     * La marca a validar es la que quede después del UPDATE: si sólo viaja el nombre, el
     * modelo sigue en su marca actual y la unicidad se compara contra ésa.
     */
    DECLARE @MarcaFinal INT = (SELECT ISNULL(@MarcaID, MarcaID) FROM dbo.ModelosVehiculos WHERE ModeloVehiculoID = @ModeloVehiculoID);

    /*
     * El nombre se valida siempre, con el que quede: si no viaja, se compara el que ya
     * tiene. Hace falta cuando cambia **la marca** sin cambiar el nombre, porque el modelo
     * podría chocar con uno que ya existe en la marca de destino.
     */
    DECLARE @NombreFinal VARCHAR(100) = ISNULL(@Nombre, (SELECT Nombre FROM dbo.ModelosVehiculos WHERE ModeloVehiculoID = @ModeloVehiculoID));

    EXEC dbo.sp_ModelosVehiculos_Validar @Nombre = @NombreFinal, @MarcaID = @MarcaFinal, @ModeloVehiculoID = @ModeloVehiculoID;

    UPDATE dbo.ModelosVehiculos
    SET Nombre = ISNULL(@Nombre, Nombre),
        MarcaID = ISNULL(@MarcaID, MarcaID)
    WHERE ModeloVehiculoID = @ModeloVehiculoID;

    EXEC dbo.sp_ModelosVehiculos_Listar @MarcaID = NULL, @ModeloVehiculoID = @ModeloVehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_ModelosVehiculos_CambiarEstado  (#48, criterios 5 y 6)
   Sólo `Estado`. Desactivar **no borra**: el modelo deja de
   ofrecerse en los desplegables de alta —eso lo hace
   `sp_Vehiculos_ListarCatalogos`— pero sigue visible en los
   registros que ya la usan, y en esta pantalla, para poder
   reactivarla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ModelosVehiculos_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ModelosVehiculos_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_ModelosVehiculos_CambiarEstado
    @ModeloVehiculoID INT,
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.ModelosVehiculos WHERE ModeloVehiculoID = @ModeloVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    UPDATE dbo.ModelosVehiculos
    SET Estado = ISNULL(@Estado, Estado)
    WHERE ModeloVehiculoID = @ModeloVehiculoID;

    EXEC dbo.sp_ModelosVehiculos_Listar @MarcaID = NULL, @ModeloVehiculoID = @ModeloVehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_ModelosVehiculos_Eliminar  (#48, criterio 4)
   El criterio 6 no lo nombra, pero el criterio 4 restringe un
   borrado que tiene que existir para poder restringirse.

   Cuenta en **2** tabla(s), medidas con
   `sys.foreign_keys` y no supuestas: Vehiculos, ProductosXVehiculosCompatibles.

   `ProductosXVehiculosCompatibles` es el «productos» que el
   criterio menciona.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ModelosVehiculos_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ModelosVehiculos_Eliminar;
GO

CREATE PROCEDURE dbo.sp_ModelosVehiculos_Eliminar
    @ModeloVehiculoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.ModelosVehiculos WHERE ModeloVehiculoID = @ModeloVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    DECLARE @Asociaciones TABLE (Etiqueta VARCHAR(40) NOT NULL, Cantidad INT NOT NULL);

    INSERT INTO @Asociaciones (Etiqueta, Cantidad)
    SELECT 'vehículo(s)', (SELECT COUNT(*) FROM dbo.Vehiculos WHERE ModeloID = @ModeloVehiculoID)
    UNION ALL SELECT 'producto(s) compatible(s)', (SELECT COUNT(*) FROM dbo.ProductosXVehiculosCompatibles WHERE ModeloVehiculoID = @ModeloVehiculoID);

    DECLARE @Detalle VARCHAR(400) =
        (SELECT STRING_AGG(CONCAT(Cantidad, ' ', Etiqueta), ', ')
         FROM @Asociaciones
         WHERE Cantidad > 0);

    IF @Detalle IS NOT NULL
    BEGIN
        /*
         * El literal del criterio 4 va primero y completo —así quien busque el texto exacto
         * lo encuentra— y el detalle después, como en el #41 y el #45: el procedimiento ya
         * contó para decidir, y no decir el resultado sería tirar un dato calculado.
         */
        DECLARE @MensajeEnUso VARCHAR(500) =
            CONCAT('No se puede eliminar: el registro está asociado a información histórica. Tiene ', @Detalle, '.');

        THROW 50504, @MensajeEnUso, 1;
    END

    DELETE FROM dbo.ModelosVehiculos WHERE ModeloVehiculoID = @ModeloVehiculoID;
END;
GO

/* ============================================================
   TiposVehiculos
   ============================================================ */

/* ------------------------------------------------------------
   sp_TiposVehiculos_Listar  (#48, criterio 6)
   La lista completa **sin filtrar por estado**: la pantalla de
   administración tiene que ver los inactivos para poder
   reactivarlos. El criterio 5 —no ofrecerlos en los
   desplegables de alta— lo resuelve
   `sp_Vehiculos_ListarCatalogos` (#44).

   `@TipoVehiculoID` con un id devuelve esa fila, para que la lectura
   suelta y la lista tengan un solo mapeo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposVehiculos_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposVehiculos_Listar;
GO

CREATE PROCEDURE dbo.sp_TiposVehiculos_Listar
    @TipoVehiculoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        c.TipoVehiculoID AS Id,
        c.Nombre,
        c.Estado
    FROM dbo.TiposVehiculos c
    WHERE (@TipoVehiculoID IS NULL OR c.TipoVehiculoID = @TipoVehiculoID)
    ORDER BY c.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_TiposVehiculos_Validar  (#48, criterio 3)
   Las dos reglas del criterio 3 —nombre obligatorio y nombre no
   repetido— en un solo lugar, porque `Insertar` y `Actualizar`
   las necesitan iguales y la misma regla escrita dos veces se
   desincroniza en la tercera.

   El nombre es único en el catálogo.

   `@TipoVehiculoID` excluye al propio registro en la edición.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposVehiculos_Validar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposVehiculos_Validar;
GO

CREATE PROCEDURE dbo.sp_TiposVehiculos_Validar
    @Nombre VARCHAR(50),
    @TipoVehiculoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF LTRIM(RTRIM(ISNULL(@Nombre, ''))) = ''
    BEGIN
        THROW 50501, 'Debe ingresar el nombre.', 1;
    END

    IF EXISTS (
        SELECT 1 FROM dbo.TiposVehiculos
        WHERE LOWER(Nombre) = LOWER(@Nombre)
          AND (@TipoVehiculoID IS NULL OR TipoVehiculoID <> @TipoVehiculoID)
    )
    BEGIN
        THROW 50502, 'Ya existe un registro con ese nombre.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_TiposVehiculos_Insertar  (#48, criterio 6)
   Valida, inserta y devuelve la fila creada, para que el
   servicio responda sin una segunda lectura.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposVehiculos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposVehiculos_Insertar;
GO

CREATE PROCEDURE dbo.sp_TiposVehiculos_Insertar
    @Nombre VARCHAR(50),
    @Estado BIT = 1
AS
BEGIN
    SET NOCOUNT ON;

    SET @Nombre = LTRIM(RTRIM(ISNULL(@Nombre, '')));

    EXEC dbo.sp_TiposVehiculos_Validar @Nombre = @Nombre, @TipoVehiculoID = NULL;

    INSERT INTO dbo.TiposVehiculos (Nombre, Estado)
    VALUES (@Nombre, ISNULL(@Estado, 1));

    DECLARE @Id INT = CAST(SCOPE_IDENTITY() AS INT);

    EXEC dbo.sp_TiposVehiculos_Listar @TipoVehiculoID = @Id;
END;
GO

/* ------------------------------------------------------------
   sp_TiposVehiculos_Actualizar  (#48, criterio 6)
   El nombre en NULL deja la columna como está, para servir un
   PATCH parcial. `@Estado` **no** es parámetro: el estado tiene
   un solo camino, `sp_TiposVehiculos_CambiarEstado`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposVehiculos_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposVehiculos_Actualizar;
GO

CREATE PROCEDURE dbo.sp_TiposVehiculos_Actualizar
    @TipoVehiculoID INT,
    @Nombre VARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.TiposVehiculos WHERE TipoVehiculoID = @TipoVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    SET @Nombre = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');

    /*
     * El nombre se valida siempre, con el que quede: si no viaja, se compara el que ya
     * tiene. Hace falta cuando cambia **la marca** sin cambiar el nombre, porque el modelo
     * podría chocar con uno que ya existe en la marca de destino.
     */
    DECLARE @NombreFinal VARCHAR(50) = ISNULL(@Nombre, (SELECT Nombre FROM dbo.TiposVehiculos WHERE TipoVehiculoID = @TipoVehiculoID));

    EXEC dbo.sp_TiposVehiculos_Validar @Nombre = @NombreFinal, @TipoVehiculoID = @TipoVehiculoID;

    UPDATE dbo.TiposVehiculos
    SET Nombre = ISNULL(@Nombre, Nombre)
    WHERE TipoVehiculoID = @TipoVehiculoID;

    EXEC dbo.sp_TiposVehiculos_Listar @TipoVehiculoID = @TipoVehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_TiposVehiculos_CambiarEstado  (#48, criterios 5 y 6)
   Sólo `Estado`. Desactivar **no borra**: el tipo de vehículo deja de
   ofrecerse en los desplegables de alta —eso lo hace
   `sp_Vehiculos_ListarCatalogos`— pero sigue visible en los
   registros que ya la usan, y en esta pantalla, para poder
   reactivarla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposVehiculos_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposVehiculos_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_TiposVehiculos_CambiarEstado
    @TipoVehiculoID INT,
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.TiposVehiculos WHERE TipoVehiculoID = @TipoVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    UPDATE dbo.TiposVehiculos
    SET Estado = ISNULL(@Estado, Estado)
    WHERE TipoVehiculoID = @TipoVehiculoID;

    EXEC dbo.sp_TiposVehiculos_Listar @TipoVehiculoID = @TipoVehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_TiposVehiculos_Eliminar  (#48, criterio 4)
   El criterio 6 no lo nombra, pero el criterio 4 restringe un
   borrado que tiene que existir para poder restringirse.

   Cuenta en **1** tabla(s), medidas con
   `sys.foreign_keys` y no supuestas: Vehiculos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposVehiculos_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposVehiculos_Eliminar;
GO

CREATE PROCEDURE dbo.sp_TiposVehiculos_Eliminar
    @TipoVehiculoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.TiposVehiculos WHERE TipoVehiculoID = @TipoVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    DECLARE @Asociaciones TABLE (Etiqueta VARCHAR(40) NOT NULL, Cantidad INT NOT NULL);

    INSERT INTO @Asociaciones (Etiqueta, Cantidad)
    SELECT 'vehículo(s)', (SELECT COUNT(*) FROM dbo.Vehiculos WHERE TipoVehiculoID = @TipoVehiculoID);

    DECLARE @Detalle VARCHAR(400) =
        (SELECT STRING_AGG(CONCAT(Cantidad, ' ', Etiqueta), ', ')
         FROM @Asociaciones
         WHERE Cantidad > 0);

    IF @Detalle IS NOT NULL
    BEGIN
        /*
         * El literal del criterio 4 va primero y completo —así quien busque el texto exacto
         * lo encuentra— y el detalle después, como en el #41 y el #45: el procedimiento ya
         * contó para decidir, y no decir el resultado sería tirar un dato calculado.
         */
        DECLARE @MensajeEnUso VARCHAR(500) =
            CONCAT('No se puede eliminar: el registro está asociado a información histórica. Tiene ', @Detalle, '.');

        THROW 50504, @MensajeEnUso, 1;
    END

    DELETE FROM dbo.TiposVehiculos WHERE TipoVehiculoID = @TipoVehiculoID;
END;
GO

/* ============================================================
   TiposCombustibles
   ============================================================ */

/* ------------------------------------------------------------
   sp_TiposCombustibles_Listar  (#48, criterio 6)
   La lista completa **sin filtrar por estado**: la pantalla de
   administración tiene que ver los inactivos para poder
   reactivarlos. El criterio 5 —no ofrecerlos en los
   desplegables de alta— lo resuelve
   `sp_Vehiculos_ListarCatalogos` (#44).

   `@TipoCombustibleID` con un id devuelve esa fila, para que la lectura
   suelta y la lista tengan un solo mapeo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposCombustibles_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposCombustibles_Listar;
GO

CREATE PROCEDURE dbo.sp_TiposCombustibles_Listar
    @TipoCombustibleID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        c.TipoCombustibleID AS Id,
        c.Nombre,
        c.Estado
    FROM dbo.TiposCombustibles c
    WHERE (@TipoCombustibleID IS NULL OR c.TipoCombustibleID = @TipoCombustibleID)
    ORDER BY c.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_TiposCombustibles_Validar  (#48, criterio 3)
   Las dos reglas del criterio 3 —nombre obligatorio y nombre no
   repetido— en un solo lugar, porque `Insertar` y `Actualizar`
   las necesitan iguales y la misma regla escrita dos veces se
   desincroniza en la tercera.

   El nombre es único en el catálogo.

   `@TipoCombustibleID` excluye al propio registro en la edición.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposCombustibles_Validar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposCombustibles_Validar;
GO

CREATE PROCEDURE dbo.sp_TiposCombustibles_Validar
    @Nombre VARCHAR(50),
    @TipoCombustibleID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF LTRIM(RTRIM(ISNULL(@Nombre, ''))) = ''
    BEGIN
        THROW 50501, 'Debe ingresar el nombre.', 1;
    END

    IF EXISTS (
        SELECT 1 FROM dbo.TiposCombustibles
        WHERE LOWER(Nombre) = LOWER(@Nombre)
          AND (@TipoCombustibleID IS NULL OR TipoCombustibleID <> @TipoCombustibleID)
    )
    BEGIN
        THROW 50502, 'Ya existe un registro con ese nombre.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_TiposCombustibles_Insertar  (#48, criterio 6)
   Valida, inserta y devuelve la fila creada, para que el
   servicio responda sin una segunda lectura.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposCombustibles_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposCombustibles_Insertar;
GO

CREATE PROCEDURE dbo.sp_TiposCombustibles_Insertar
    @Nombre VARCHAR(50),
    @Estado BIT = 1
AS
BEGIN
    SET NOCOUNT ON;

    SET @Nombre = LTRIM(RTRIM(ISNULL(@Nombre, '')));

    EXEC dbo.sp_TiposCombustibles_Validar @Nombre = @Nombre, @TipoCombustibleID = NULL;

    INSERT INTO dbo.TiposCombustibles (Nombre, Estado)
    VALUES (@Nombre, ISNULL(@Estado, 1));

    DECLARE @Id INT = CAST(SCOPE_IDENTITY() AS INT);

    EXEC dbo.sp_TiposCombustibles_Listar @TipoCombustibleID = @Id;
END;
GO

/* ------------------------------------------------------------
   sp_TiposCombustibles_Actualizar  (#48, criterio 6)
   El nombre en NULL deja la columna como está, para servir un
   PATCH parcial. `@Estado` **no** es parámetro: el estado tiene
   un solo camino, `sp_TiposCombustibles_CambiarEstado`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposCombustibles_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposCombustibles_Actualizar;
GO

CREATE PROCEDURE dbo.sp_TiposCombustibles_Actualizar
    @TipoCombustibleID INT,
    @Nombre VARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.TiposCombustibles WHERE TipoCombustibleID = @TipoCombustibleID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    SET @Nombre = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');

    /*
     * El nombre se valida siempre, con el que quede: si no viaja, se compara el que ya
     * tiene. Hace falta cuando cambia **la marca** sin cambiar el nombre, porque el modelo
     * podría chocar con uno que ya existe en la marca de destino.
     */
    DECLARE @NombreFinal VARCHAR(50) = ISNULL(@Nombre, (SELECT Nombre FROM dbo.TiposCombustibles WHERE TipoCombustibleID = @TipoCombustibleID));

    EXEC dbo.sp_TiposCombustibles_Validar @Nombre = @NombreFinal, @TipoCombustibleID = @TipoCombustibleID;

    UPDATE dbo.TiposCombustibles
    SET Nombre = ISNULL(@Nombre, Nombre)
    WHERE TipoCombustibleID = @TipoCombustibleID;

    EXEC dbo.sp_TiposCombustibles_Listar @TipoCombustibleID = @TipoCombustibleID;
END;
GO

/* ------------------------------------------------------------
   sp_TiposCombustibles_CambiarEstado  (#48, criterios 5 y 6)
   Sólo `Estado`. Desactivar **no borra**: el tipo de combustible deja de
   ofrecerse en los desplegables de alta —eso lo hace
   `sp_Vehiculos_ListarCatalogos`— pero sigue visible en los
   registros que ya la usan, y en esta pantalla, para poder
   reactivarla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposCombustibles_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposCombustibles_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_TiposCombustibles_CambiarEstado
    @TipoCombustibleID INT,
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.TiposCombustibles WHERE TipoCombustibleID = @TipoCombustibleID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    UPDATE dbo.TiposCombustibles
    SET Estado = ISNULL(@Estado, Estado)
    WHERE TipoCombustibleID = @TipoCombustibleID;

    EXEC dbo.sp_TiposCombustibles_Listar @TipoCombustibleID = @TipoCombustibleID;
END;
GO

/* ------------------------------------------------------------
   sp_TiposCombustibles_Eliminar  (#48, criterio 4)
   El criterio 6 no lo nombra, pero el criterio 4 restringe un
   borrado que tiene que existir para poder restringirse.

   Cuenta en **1** tabla(s), medidas con
   `sys.foreign_keys` y no supuestas: Vehiculos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposCombustibles_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposCombustibles_Eliminar;
GO

CREATE PROCEDURE dbo.sp_TiposCombustibles_Eliminar
    @TipoCombustibleID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.TiposCombustibles WHERE TipoCombustibleID = @TipoCombustibleID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    DECLARE @Asociaciones TABLE (Etiqueta VARCHAR(40) NOT NULL, Cantidad INT NOT NULL);

    INSERT INTO @Asociaciones (Etiqueta, Cantidad)
    SELECT 'vehículo(s)', (SELECT COUNT(*) FROM dbo.Vehiculos WHERE TipoCombustibleID = @TipoCombustibleID);

    DECLARE @Detalle VARCHAR(400) =
        (SELECT STRING_AGG(CONCAT(Cantidad, ' ', Etiqueta), ', ')
         FROM @Asociaciones
         WHERE Cantidad > 0);

    IF @Detalle IS NOT NULL
    BEGIN
        /*
         * El literal del criterio 4 va primero y completo —así quien busque el texto exacto
         * lo encuentra— y el detalle después, como en el #41 y el #45: el procedimiento ya
         * contó para decidir, y no decir el resultado sería tirar un dato calculado.
         */
        DECLARE @MensajeEnUso VARCHAR(500) =
            CONCAT('No se puede eliminar: el registro está asociado a información histórica. Tiene ', @Detalle, '.');

        THROW 50504, @MensajeEnUso, 1;
    END

    DELETE FROM dbo.TiposCombustibles WHERE TipoCombustibleID = @TipoCombustibleID;
END;
GO

/* ============================================================
   CategoriasVehiculos
   ============================================================ */

/* ------------------------------------------------------------
   sp_CategoriasVehiculos_Listar  (#48, criterio 6)
   La lista completa **sin filtrar por estado**: la pantalla de
   administración tiene que ver los inactivos para poder
   reactivarlos. El criterio 5 —no ofrecerlos en los
   desplegables de alta— lo resuelve
   `sp_Vehiculos_ListarCatalogos` (#44).

   `@CategoriaVehiculoID` con un id devuelve esa fila, para que la lectura
   suelta y la lista tengan un solo mapeo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_CategoriasVehiculos_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasVehiculos_Listar;
GO

CREATE PROCEDURE dbo.sp_CategoriasVehiculos_Listar
    @CategoriaVehiculoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        c.CategoriaVehiculoID AS Id,
        c.Nombre,
        c.Estado
    FROM dbo.CategoriasVehiculos c
    WHERE (@CategoriaVehiculoID IS NULL OR c.CategoriaVehiculoID = @CategoriaVehiculoID)
    ORDER BY c.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_CategoriasVehiculos_Validar  (#48, criterio 3)
   Las dos reglas del criterio 3 —nombre obligatorio y nombre no
   repetido— en un solo lugar, porque `Insertar` y `Actualizar`
   las necesitan iguales y la misma regla escrita dos veces se
   desincroniza en la tercera.

   El nombre es único en el catálogo.

   `@CategoriaVehiculoID` excluye al propio registro en la edición.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_CategoriasVehiculos_Validar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasVehiculos_Validar;
GO

CREATE PROCEDURE dbo.sp_CategoriasVehiculos_Validar
    @Nombre VARCHAR(50),
    @CategoriaVehiculoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF LTRIM(RTRIM(ISNULL(@Nombre, ''))) = ''
    BEGIN
        THROW 50501, 'Debe ingresar el nombre.', 1;
    END

    IF EXISTS (
        SELECT 1 FROM dbo.CategoriasVehiculos
        WHERE LOWER(Nombre) = LOWER(@Nombre)
          AND (@CategoriaVehiculoID IS NULL OR CategoriaVehiculoID <> @CategoriaVehiculoID)
    )
    BEGIN
        THROW 50502, 'Ya existe un registro con ese nombre.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_CategoriasVehiculos_Insertar  (#48, criterio 6)
   Valida, inserta y devuelve la fila creada, para que el
   servicio responda sin una segunda lectura.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_CategoriasVehiculos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasVehiculos_Insertar;
GO

CREATE PROCEDURE dbo.sp_CategoriasVehiculos_Insertar
    @Nombre VARCHAR(50),
    @Estado BIT = 1
AS
BEGIN
    SET NOCOUNT ON;

    SET @Nombre = LTRIM(RTRIM(ISNULL(@Nombre, '')));

    EXEC dbo.sp_CategoriasVehiculos_Validar @Nombre = @Nombre, @CategoriaVehiculoID = NULL;

    INSERT INTO dbo.CategoriasVehiculos (Nombre, Estado)
    VALUES (@Nombre, ISNULL(@Estado, 1));

    DECLARE @Id INT = CAST(SCOPE_IDENTITY() AS INT);

    EXEC dbo.sp_CategoriasVehiculos_Listar @CategoriaVehiculoID = @Id;
END;
GO

/* ------------------------------------------------------------
   sp_CategoriasVehiculos_Actualizar  (#48, criterio 6)
   El nombre en NULL deja la columna como está, para servir un
   PATCH parcial. `@Estado` **no** es parámetro: el estado tiene
   un solo camino, `sp_CategoriasVehiculos_CambiarEstado`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_CategoriasVehiculos_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasVehiculos_Actualizar;
GO

CREATE PROCEDURE dbo.sp_CategoriasVehiculos_Actualizar
    @CategoriaVehiculoID INT,
    @Nombre VARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasVehiculos WHERE CategoriaVehiculoID = @CategoriaVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    SET @Nombre = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');

    /*
     * El nombre se valida siempre, con el que quede: si no viaja, se compara el que ya
     * tiene. Hace falta cuando cambia **la marca** sin cambiar el nombre, porque el modelo
     * podría chocar con uno que ya existe en la marca de destino.
     */
    DECLARE @NombreFinal VARCHAR(50) = ISNULL(@Nombre, (SELECT Nombre FROM dbo.CategoriasVehiculos WHERE CategoriaVehiculoID = @CategoriaVehiculoID));

    EXEC dbo.sp_CategoriasVehiculos_Validar @Nombre = @NombreFinal, @CategoriaVehiculoID = @CategoriaVehiculoID;

    UPDATE dbo.CategoriasVehiculos
    SET Nombre = ISNULL(@Nombre, Nombre)
    WHERE CategoriaVehiculoID = @CategoriaVehiculoID;

    EXEC dbo.sp_CategoriasVehiculos_Listar @CategoriaVehiculoID = @CategoriaVehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_CategoriasVehiculos_CambiarEstado  (#48, criterios 5 y 6)
   Sólo `Estado`. Desactivar **no borra**: la categoría deja de
   ofrecerse en los desplegables de alta —eso lo hace
   `sp_Vehiculos_ListarCatalogos`— pero sigue visible en los
   registros que ya la usan, y en esta pantalla, para poder
   reactivarla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_CategoriasVehiculos_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasVehiculos_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_CategoriasVehiculos_CambiarEstado
    @CategoriaVehiculoID INT,
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasVehiculos WHERE CategoriaVehiculoID = @CategoriaVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    UPDATE dbo.CategoriasVehiculos
    SET Estado = ISNULL(@Estado, Estado)
    WHERE CategoriaVehiculoID = @CategoriaVehiculoID;

    EXEC dbo.sp_CategoriasVehiculos_Listar @CategoriaVehiculoID = @CategoriaVehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_CategoriasVehiculos_Eliminar  (#48, criterio 4)
   El criterio 6 no lo nombra, pero el criterio 4 restringe un
   borrado que tiene que existir para poder restringirse.

   Cuenta en **1** tabla(s), medidas con
   `sys.foreign_keys` y no supuestas: Vehiculos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_CategoriasVehiculos_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasVehiculos_Eliminar;
GO

CREATE PROCEDURE dbo.sp_CategoriasVehiculos_Eliminar
    @CategoriaVehiculoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasVehiculos WHERE CategoriaVehiculoID = @CategoriaVehiculoID)
    BEGIN
        THROW 50503, 'El registro no existe.', 1;
    END

    DECLARE @Asociaciones TABLE (Etiqueta VARCHAR(40) NOT NULL, Cantidad INT NOT NULL);

    INSERT INTO @Asociaciones (Etiqueta, Cantidad)
    SELECT 'vehículo(s)', (SELECT COUNT(*) FROM dbo.Vehiculos WHERE CategoriaVehiculoID = @CategoriaVehiculoID);

    DECLARE @Detalle VARCHAR(400) =
        (SELECT STRING_AGG(CONCAT(Cantidad, ' ', Etiqueta), ', ')
         FROM @Asociaciones
         WHERE Cantidad > 0);

    IF @Detalle IS NOT NULL
    BEGIN
        /*
         * El literal del criterio 4 va primero y completo —así quien busque el texto exacto
         * lo encuentra— y el detalle después, como en el #41 y el #45: el procedimiento ya
         * contó para decidir, y no decir el resultado sería tirar un dato calculado.
         */
        DECLARE @MensajeEnUso VARCHAR(500) =
            CONCAT('No se puede eliminar: el registro está asociado a información histórica. Tiene ', @Detalle, '.');

        THROW 50504, @MensajeEnUso, 1;
    END

    DELETE FROM dbo.CategoriasVehiculos WHERE CategoriaVehiculoID = @CategoriaVehiculoID;
END;
GO

/* ------------------------------------------------------------
   Los permisos que faltaban  (#48, §2.f)

   El catálogo de `Permisos` tiene claves de `vehiculos` y de
   `inventario`, pero **ninguna de catálogos**.
   (Y sí: escribir `modulo` seguido de asterisco dentro de un
   comentario abre un comentario anidado en T-SQL y rompe el
   archivo. Costó un `Msg 113`.) Y la historia de usuario
   habla de «Administrador o Encargado de inventario», así que
   colgar esta pantalla de `vehiculos/modificar` sería decir que un
   encargado de inventario necesita permiso de vehículos para
   agregar una marca.

   Se agregan tres claves con el formato `modulo/pantalla` del
   catálogo, y con la misma granularidad que el resto del proyecto:

     catalogos/consultar   ver las cinco pestañas
     catalogos/registrar   alta y edición
     catalogos/desactivar  cambiar estado y eliminar

   Es la **cuarta vez** en esta serie que un tiquete se topa con un
   permiso que no existe (el #45, el #47 y el #48 mismo), así que
   vale la nota: agregar la clave **no alcanza**, hay que asignarla
   — `Permisos` es el catálogo y `PermisosXRoles` es quién puede.

   Asignación: **a los roles que ya tienen `vehiculos/registrar`**,
   que son los que hoy administran el módulo (`Administrador` y
   `Recepcionista`), más `Administrador` para `desactivar` siguiendo
   el criterio del #45. Medido, no supuesto.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'catalogos', 1
FROM (VALUES
        ('catalogos/consultar',  'Ver los catálogos de vehículos'),
        ('catalogos/registrar',  'Registrar y editar elementos de catálogo'),
        ('catalogos/desactivar', 'Desactivar o eliminar elementos de catálogo')
     ) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

/* Consultar y registrar: a quien ya administra vehículos. */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre IN ('catalogos/consultar', 'catalogos/registrar')) AS nuevo
WHERE EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
        WHERE pr.RolID = r.RolID AND p.Nombre = 'vehiculos/registrar')
  AND NOT EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* Desactivar: sólo a quien ya tiene esa capacidad en otro módulo (criterio del #45). */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'catalogos/desactivar') AS nuevo
WHERE EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
        WHERE pr.RolID = r.RolID AND p.Nombre = 'vehiculos/desactivar')
  AND NOT EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO
