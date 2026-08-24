/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Procedimientos almacenados de `Vehiculos` (#44 a #48)

   Toda escritura sobre `Vehiculos` pasa por acá: la API no emite
   INSERT, UPDATE ni DELETE directos (RNF-004, criterio 6 de los
   tiquetes del módulo). Las lecturas también, desde el #46.

   Los parámetros son siempre parámetros: no hay SQL dinámico por
   concatenación en ningún procedimiento de este archivo.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la
   misma base. No lleva `USE`: el nombre de la base lo elige quien
   lo ejecuta.

   Códigos de error de negocio — el módulo estrena el rango 504xx,
   después de permisos (500xx), roles (501xx), usuarios (502xx) y
   clientes (503xx):
     50401  faltan campos obligatorios
     50402  ya existe un vehículo con esa placa o VIN
     50403  el vehículo no existe
     50404  el cliente no existe o está inactivo
     50405  un catálogo referenciado no existe o está inactivo
     50406  el vehículo tiene información asociada (#45)

   Tres reglas que valen para todo el archivo:

   - **Placa y VIN no son únicos en la base.** `Vehiculos` tiene un
     solo índice, el de la clave primaria. El criterio 4 del #44 lo
     impone acá, y por eso el chequeo está en `sp_Vehiculos_Insertar`
     **y** en `sp_Vehiculos_Actualizar` (#45) excluyendo al propio
     vehículo. Es la tercera vez que aparece este patrón —el correo
     en usuarios (#32) y la identificación en clientes (#40)—.
   - **El VIN es obligatorio, no opcional.** `Vehiculos.VIN` es
     `VARCHAR(30) NOT NULL` en el esquema oficial desde el primer
     commit del schema (medido, no es drift ni cambio del #198): la
     premisa original de este archivo —"VIN admite nulos"— era
     incorrecta y hacía que el alta rompiera con un 515 crudo en
     cuanto alguien probaba el formulario en vivo sin VIN. Corregido
     en el cierre de dudas de la revisión general en vivo: `VIN`,
     `Anio`, `Color`, `Cilindraje` y `KilometrajeActual` son todos
     `NOT NULL` en la tabla y ahora también obligatorios acá — el
     chequeo de unicidad de VIN sigue igual (siempre corre, porque
     siempre hay valor).
   - **Las cinco FK tienen que existir Y estar activas.** Un
     vehículo no puede nacer con una marca desactivada. Y ojo con
     el nombre: la PK de `CategoriasVehiculos` se llama
     **`CategoriaVehiculoID`**, no `CategoriaVehiculoID` como la columna
     de `Vehiculos` que la referencia.
   ============================================================ */

/* ------------------------------------------------------------
   Semilla de los catálogos de vehículos  (#44, §2.a)

   Los cinco catálogos que `Vehiculos` exige estaban en **cero
   filas**, así que sin esto el alta del #44 no se puede ni probar:
   el criterio 1 pide cinco desplegables que no tendrían nada que
   mostrar.

   Su pantalla de administración es el **#48**, que el tablero pone
   cuatro tiquetes después. Esto no la reemplaza: siembra un juego
   mínimo y creíble para que el módulo arranque usable, y el #48
   administra lo sembrado.

   **No pisa nada.** Cada INSERT va con `NOT EXISTS` por nombre, así
   que correrlo dos veces no duplica, y si alguien ya cargó sus
   marcas, las respeta. Es el patrón de la semilla de roles (#35).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_SembrarCatalogos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_SembrarCatalogos;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_SembrarCatalogos
AS
BEGIN
    SET NOCOUNT ON;

    /* Marcas. */
    INSERT INTO dbo.MarcasVehiculos (Nombre, Estado)
    SELECT m.Nombre, 1
    FROM (VALUES ('Toyota'), ('Nissan'), ('Hyundai'), ('Kia'), ('Mitsubishi'),
                 ('Honda'), ('Ford'), ('Chevrolet'), ('Suzuki'), ('Mazda')) AS m(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.MarcasVehiculos x WHERE LOWER(x.Nombre) = LOWER(m.Nombre));

    /*
     * Modelos, cada uno colgado de su marca por nombre. El criterio 2
     * del #44 filtra el desplegable por `MarcaID`, así que la semilla
     * tiene que dar **varios modelos por marca** o el filtro no se
     * puede ver funcionando.
     */
    INSERT INTO dbo.ModelosVehiculos (MarcaID, Nombre, Estado)
    SELECT ma.MarcaVehiculoID, d.Modelo, 1
    FROM (VALUES
            ('Toyota',     'Corolla'),  ('Toyota',     'Hilux'),    ('Toyota', 'RAV4'),
            ('Toyota',     'Yaris'),    ('Nissan',     'Sentra'),   ('Nissan', 'Frontier'),
            ('Nissan',     'Versa'),    ('Nissan',     'X-Trail'),  ('Hyundai', 'Elantra'),
            ('Hyundai',    'Tucson'),   ('Hyundai',    'Accent'),   ('Kia', 'Rio'),
            ('Kia',        'Sportage'), ('Kia',        'Picanto'),  ('Mitsubishi', 'L200'),
            ('Mitsubishi', 'Montero'),  ('Honda',      'Civic'),    ('Honda', 'CR-V'),
            ('Ford',       'Ranger'),   ('Ford',       'Escape'),   ('Chevrolet', 'Aveo'),
            ('Chevrolet',  'Spark'),    ('Suzuki',     'Swift'),    ('Suzuki', 'Vitara'),
            ('Mazda',      'Mazda 3'),  ('Mazda',      'CX-5')
         ) AS d(Marca, Modelo)
    INNER JOIN dbo.MarcasVehiculos ma ON LOWER(ma.Nombre) = LOWER(d.Marca)
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.ModelosVehiculos x
        WHERE x.MarcaID = ma.MarcaVehiculoID AND LOWER(x.Nombre) = LOWER(d.Modelo)
    );

    /* Tipos de vehículo. */
    INSERT INTO dbo.TiposVehiculos (Nombre, Estado)
    SELECT t.Nombre, 1
    FROM (VALUES ('Sedán'), ('Hatchback'), ('SUV'), ('Pick-up'), ('Panel'),
                 ('Microbús'), ('Camión'), ('Motocicleta')) AS t(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposVehiculos x WHERE LOWER(x.Nombre) = LOWER(t.Nombre));

    /* Tipos de combustible. */
    INSERT INTO dbo.TiposCombustibles (Nombre, Estado)
    SELECT c.Nombre, 1
    FROM (VALUES ('Gasolina'), ('Diésel'), ('Híbrido'), ('Eléctrico'), ('Gas LPG')) AS c(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposCombustibles x WHERE LOWER(x.Nombre) = LOWER(c.Nombre));

    /* Categorías. */
    INSERT INTO dbo.CategoriasVehiculos (Nombre, Estado)
    SELECT g.Nombre, 1
    FROM (VALUES ('Liviano'), ('Pesado'), ('Carga'), ('Transporte público'), ('Especial')) AS g(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.CategoriasVehiculos x WHERE LOWER(x.Nombre) = LOWER(g.Nombre));

    SELECT
        Marcas       = (SELECT COUNT(*) FROM dbo.MarcasVehiculos),
        Modelos      = (SELECT COUNT(*) FROM dbo.ModelosVehiculos),
        Tipos        = (SELECT COUNT(*) FROM dbo.TiposVehiculos),
        Combustibles = (SELECT COUNT(*) FROM dbo.TiposCombustibles),
        Categorias   = (SELECT COUNT(*) FROM dbo.CategoriasVehiculos);
END;
GO

/* ------------------------------------------------------------
   sp_Vehiculos_ListarCatalogos  (#44, criterios 1 y 2)
   Los cinco desplegables del diálogo, en **una sola llamada**:
   cinco recordsets no llegan a la API —`query()` entrega sólo el
   primero, lección del #34— así que van como cinco columnas JSON
   de una sola fila.

   **Sólo los activos.** Es la regla que el #41 dejó escrita en
   `CONTEXTO-DESARROLLO.md`: un catálogo desactivado no se ofrece
   para operaciones nuevas. El `@IncluirID` agrega de vuelta el
   valor **ya asignado** al editar (#45), que es la otra mitad de
   esa regla: sin él, editar un vehículo cuya marca se desactivó
   después abriría el formulario en blanco.

   Los modelos vienen **con su `MarcaID`**, para que el criterio 2
   filtre en el cliente sin una segunda llamada por cada marca que
   el usuario prueba.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_ListarCatalogos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_ListarCatalogos;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_ListarCatalogos
    /** El vehículo que se está editando, para no perder sus valores desactivados. */
    @VehiculoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Marca INT, @Modelo INT, @Tipo INT, @Combustible INT, @Categoria INT;

    SELECT @Marca = MarcaID, @Modelo = ModeloID, @Tipo = TipoVehiculoID,
           @Combustible = TipoCombustibleID, @Categoria = CategoriaVehiculoID
    FROM dbo.Vehiculos
    WHERE VehiculoID = @VehiculoID;

    SELECT
        Marcas = ISNULL((
            SELECT ma.MarcaVehiculoID AS id, ma.Nombre AS nombre, ma.Estado AS activo
            FROM dbo.MarcasVehiculos ma
            WHERE ma.Estado = 1 OR ma.MarcaVehiculoID = @Marca
            ORDER BY ma.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        Modelos = ISNULL((
            SELECT mo.ModeloVehiculoID AS id, mo.Nombre AS nombre, mo.MarcaID AS marcaId, mo.Estado AS activo
            FROM dbo.ModelosVehiculos mo
            WHERE mo.Estado = 1 OR mo.ModeloVehiculoID = @Modelo
            ORDER BY mo.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        Tipos = ISNULL((
            SELECT tv.TipoVehiculoID AS id, tv.Nombre AS nombre, tv.Estado AS activo
            FROM dbo.TiposVehiculos tv
            WHERE tv.Estado = 1 OR tv.TipoVehiculoID = @Tipo
            ORDER BY tv.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        Combustibles = ISNULL((
            SELECT tc.TipoCombustibleID AS id, tc.Nombre AS nombre, tc.Estado AS activo
            FROM dbo.TiposCombustibles tc
            WHERE tc.Estado = 1 OR tc.TipoCombustibleID = @Combustible
            ORDER BY tc.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        Categorias = ISNULL((
            SELECT cv.CategoriaVehiculoID AS id, cv.Nombre AS nombre, cv.Estado AS activo
            FROM dbo.CategoriasVehiculos cv
            WHERE cv.Estado = 1 OR cv.CategoriaVehiculoID = @Categoria
            ORDER BY cv.Nombre ASC
            FOR JSON PATH
        ), '[]');
END;
GO

/* ------------------------------------------------------------
   sp_Vehiculos_ValidarReferencias  (#44 y #45)
   Las seis referencias del vehículo: el cliente y los cinco
   catálogos. Existir **y estar activo** — un vehículo no puede
   nacer con una marca desactivada, y el #41 dejó escrita la regla
   de que un cliente inactivo no se ofrece para operaciones nuevas.

   Es un procedimiento propio y no código repetido porque el #45 lo
   necesita igual en la edición: las mismas seis reglas en dos
   lugares se desincronizan en el tercero.

   Cada parámetro se valida **sólo si viene**, para que la edición
   parcial del #45 pueda mandar únicamente lo que cambió.

   El modelo lleva una regla extra: tiene que ser **de la marca
   elegida**. El desplegable del criterio 2 ya lo filtra, pero un
   POST directo podría mandar un modelo de otra marca y el par
   quedaría inconsistente sin que ninguna FK lo note.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_ValidarReferencias', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_ValidarReferencias;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_ValidarReferencias
    @ClienteID           INT = NULL,
    @MarcaID             INT = NULL,
    @ModeloID            INT = NULL,
    @TipoVehiculoID      INT = NULL,
    @TipoCombustibleID   INT = NULL,
    @CategoriaVehiculoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @ClienteID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID AND Estado = 1)
    BEGIN
        THROW 50404, 'El cliente no existe o está inactivo.', 1;
    END

    IF @MarcaID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.MarcasVehiculos WHERE MarcaVehiculoID = @MarcaID AND Estado = 1)
    BEGIN
        THROW 50405, 'La marca seleccionada no existe o está inactiva.', 1;
    END

    IF @ModeloID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.ModelosVehiculos WHERE ModeloVehiculoID = @ModeloID AND Estado = 1)
    BEGIN
        THROW 50405, 'El modelo seleccionado no existe o está inactivo.', 1;
    END

    -- El modelo tiene que ser de la marca: ninguna FK lo impone.
    IF @ModeloID IS NOT NULL AND @MarcaID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.ModelosVehiculos WHERE ModeloVehiculoID = @ModeloID AND MarcaID = @MarcaID)
    BEGIN
        THROW 50405, 'El modelo seleccionado no corresponde a la marca elegida.', 1;
    END

    IF @TipoVehiculoID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.TiposVehiculos WHERE TipoVehiculoID = @TipoVehiculoID AND Estado = 1)
    BEGIN
        THROW 50405, 'El tipo de vehículo seleccionado no existe o está inactivo.', 1;
    END

    IF @TipoCombustibleID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.TiposCombustibles WHERE TipoCombustibleID = @TipoCombustibleID AND Estado = 1)
    BEGIN
        THROW 50405, 'El tipo de combustible seleccionado no existe o está inactivo.', 1;
    END

    -- `CategoriaVehiculoID`, no `CategoriaVehiculoID`: la PK no se llama como la columna que la referencia.
    IF @CategoriaVehiculoID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.CategoriasVehiculos WHERE CategoriaVehiculoID = @CategoriaVehiculoID AND Estado = 1)
    BEGIN
        THROW 50405, 'La categoría seleccionada no existe o está inactiva.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Vehiculos_ValidarPlacaYVin  (#44 criterio 4, y #45)

   `Vehiculos` tiene **un solo índice: la PK**. No hay restricción
   única sobre `Placa` ni sobre `VIN`, así que la regla de negocio 1
   la impone este procedimiento — en el alta y en la edición, que es
   donde el #32 aprendió que si sólo se valida el alta el agujero
   queda abierto por el otro lado.

   **El VIN se chequea sólo si viene.** Es opcional en la tabla, y
   dos vehículos sin VIN no son un duplicado: sin este `IS NOT NULL`
   el segundo vehículo sin VIN se rechazaría contra el primero.

   Comparación con `LOWER(...)`: 'abc123' y 'ABC123' son la misma
   placa.

   Un solo código (50402) y un solo mensaje para los dos casos,
   porque es el literal que pide el criterio 4: 'Ya existe un
   vehículo con esa placa o VIN.'
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_ValidarPlacaYVin', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_ValidarPlacaYVin;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_ValidarPlacaYVin
    @Placa      VARCHAR(20) = NULL,
    @VIN        VARCHAR(50) = NULL,
    /** El propio vehículo, para excluirlo en la edición (#45). */
    @VehiculoID INT         = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @Placa IS NOT NULL AND EXISTS (
        SELECT 1 FROM dbo.Vehiculos
        WHERE LOWER(Placa) = LOWER(@Placa)
          AND (@VehiculoID IS NULL OR VehiculoID <> @VehiculoID))
    BEGIN
        THROW 50402, 'Ya existe un vehículo con esa placa o VIN.', 1;
    END

    IF @VIN IS NOT NULL AND EXISTS (
        SELECT 1 FROM dbo.Vehiculos
        WHERE VIN IS NOT NULL AND LOWER(VIN) = LOWER(@VIN)
          AND (@VehiculoID IS NULL OR VehiculoID <> @VehiculoID))
    BEGIN
        THROW 50402, 'Ya existe un vehículo con esa placa o VIN.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Vehiculos_Listar  (#44 y #46)
   La lectura del módulo, con el mismo criterio que
   `sp_Clientes_Listar`: `@VehiculoID` en NULL devuelve la lista y
   con un id devuelve esa fila, así hay **un solo mapeo** en el
   servicio.

   Devuelve el **texto** de los cinco catálogos y el nombre del
   cliente, resueltos por sus `JOIN`: si el front tuviera que
   buscarlos, la grilla dispararía seis consultas por fila.

   No filtra ni pagina —el buscador es del cliente, por lo del
   *collation* que explicó el #42— y **no filtra por estado**: un
   vehículo desactivado sigue visible con su tag.

   `LEFT JOIN` en los catálogos y no `INNER`: son FK NOT NULL, así
   que un `INNER` daría lo mismo hoy, pero con `LEFT` una fila
   inconsistente se ve con el catálogo en blanco en vez de
   desaparecer del listado sin que nadie se entere.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_Listar;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_Listar
    @VehiculoID INT = NULL,
    /** Para el historial del cliente y la pantalla filtrada por cliente (#47). */
    @ClienteID  INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        v.VehiculoID,
        v.ClienteID,
        c.Nombre AS ClienteNombre,
        v.Placa,
        v.VIN,
        v.MarcaID,
        ma.Nombre AS Marca,
        v.ModeloID,
        mo.Nombre AS Modelo,
        v.Anio,
        v.TipoVehiculoID,
        tv.Nombre AS TipoVehiculo,
        v.TipoCombustibleID,
        tc.Nombre AS TipoCombustible,
        v.CategoriaVehiculoID,
        cv.Nombre AS CategoriaVehiculo,
        v.Color,
        v.Cilindraje,
        v.KilometrajeActual,
        v.Observaciones,
        v.FechaIngresoRegistro,
        v.Estado
    FROM dbo.Vehiculos v
    INNER JOIN dbo.Clientes             c  ON c.ClienteID          = v.ClienteID
    LEFT  JOIN dbo.MarcasVehiculos      ma ON ma.MarcaVehiculoID   = v.MarcaID
    LEFT  JOIN dbo.ModelosVehiculos     mo ON mo.ModeloVehiculoID  = v.ModeloID
    LEFT  JOIN dbo.TiposVehiculos       tv ON tv.TipoVehiculoID    = v.TipoVehiculoID
    LEFT  JOIN dbo.TiposCombustibles     tc ON tc.TipoCombustibleID = v.TipoCombustibleID
    LEFT  JOIN dbo.CategoriasVehiculos  cv ON cv.CategoriaVehiculoID     = v.CategoriaVehiculoID
    WHERE (@VehiculoID IS NULL OR v.VehiculoID = @VehiculoID)
      AND (@ClienteID  IS NULL OR v.ClienteID  = @ClienteID)
    ORDER BY v.VehiculoID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Vehiculos_Insertar  (#44, criterio 6)
   Valida, inserta y devuelve la fila creada con el texto de sus
   cinco catálogos ya resuelto, para que el servicio responda el
   vehículo sin una segunda lectura.

   `FechaIngresoRegistro` NO es parámetro: la pone el DEFAULT de la
   tabla, como `Clientes.FechaRegistro`. Mandarla desde la API es
   pedir el desfase de zona que costó el #31.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_Insertar;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_Insertar
    @ClienteID           INT,
    @Placa               VARCHAR(20),
    @MarcaID             INT,
    @ModeloID            INT,
    @TipoVehiculoID      INT,
    @TipoCombustibleID   INT,
    @CategoriaVehiculoID INT,
    @VIN                 VARCHAR(30),
    @Anio                INT,
    @Color               VARCHAR(30),
    @Cilindraje          VARCHAR(15),
    @KilometrajeActual   INT,
    @Observaciones       VARCHAR(500) = NULL,
    @Estado              BIT          = 1
AS
BEGIN
    SET NOCOUNT ON;

    SET @Placa         = LTRIM(RTRIM(ISNULL(@Placa, '')));
    SET @VIN           = LTRIM(RTRIM(ISNULL(@VIN, '')));
    SET @Color         = LTRIM(RTRIM(ISNULL(@Color, '')));
    SET @Cilindraje    = LTRIM(RTRIM(ISNULL(@Cilindraje, '')));
    SET @Observaciones = NULLIF(LTRIM(RTRIM(ISNULL(@Observaciones, ''))), '');

    /*
     * Criterio 3: cliente, placa, marca y modelo. Los demás son NOT NULL en la tabla
     * (`VIN`, `Anio`, `Color`, `Cilindraje`, `KilometrajeActual`, y los tres catálogos de
     * tipo/combustible/categoría), así que también se exigen acá — si no, el INSERT
     * fallaría con un error crudo del motor en vez del literal del criterio.
     */
    IF @ClienteID IS NULL OR @Placa = '' OR @MarcaID IS NULL OR @ModeloID IS NULL
       OR @TipoVehiculoID IS NULL OR @TipoCombustibleID IS NULL OR @CategoriaVehiculoID IS NULL
       OR @VIN = '' OR @Anio IS NULL OR @Color = '' OR @Cilindraje = '' OR @KilometrajeActual IS NULL
    BEGIN
        THROW 50401, 'Debe completar los campos obligatorios.', 1;
    END

    EXEC dbo.sp_Vehiculos_ValidarReferencias
        @ClienteID = @ClienteID, @MarcaID = @MarcaID, @ModeloID = @ModeloID,
        @TipoVehiculoID = @TipoVehiculoID, @TipoCombustibleID = @TipoCombustibleID,
        @CategoriaVehiculoID = @CategoriaVehiculoID;

    EXEC dbo.sp_Vehiculos_ValidarPlacaYVin @Placa = @Placa, @VIN = @VIN, @VehiculoID = NULL;

    INSERT INTO dbo.Vehiculos
        (ClienteID, Placa, VIN, MarcaID, ModeloID, Anio, TipoVehiculoID, TipoCombustibleID,
         CategoriaVehiculoID, Color, Cilindraje, KilometrajeActual, Observaciones, Estado)
    VALUES
        (@ClienteID, @Placa, @VIN, @MarcaID, @ModeloID, @Anio, @TipoVehiculoID, @TipoCombustibleID,
         @CategoriaVehiculoID, @Color, @Cilindraje, @KilometrajeActual, @Observaciones, ISNULL(@Estado, 1));

    DECLARE @VehiculoID INT = CAST(SCOPE_IDENTITY() AS INT);

    EXEC dbo.sp_Vehiculos_Listar @VehiculoID = @VehiculoID;
END;
GO

/* ------------------------------------------------------------
   El permiso que faltaba  (#44, §2.d)

   El catálogo de `Permisos` traía `vehiculos/consultar`,
   `vehiculos/registrar` y `vehiculos/modificar`, pero **no
   `vehiculos/desactivar`** — y el #45 pide cambiar estado y
   eliminar.

   Se agrega la clave en vez de reusar `vehiculos/modificar`, para
   que el módulo tenga las mismas cuatro que usuarios, roles y
   clientes: un rol que puede corregir una placa mal escrita no
   necesariamente puede sacar un vehículo de circulación. Esa
   separación es la que el #23 puso como criterio.

   `NOT EXISTS` por nombre: correrlo dos veces no duplica, y si
   alguien ya lo agregó a mano lo respeta.

   Este INSERT toca `Permisos`, que es de otro módulo. Va acá y no
   en `permisos.sql` porque es **el tiquete que lo necesita** el
   que lo agrega, que es la convención del proyecto: los
   procedimientos van con su tiquete.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT 'VEHICULOS_DESACTIVAR', 'vehiculos/desactivar', 'Desactivar o eliminar vehículos', 'vehiculos', 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos WHERE Nombre = 'vehiculos/desactivar');
GO

/*
 * Y asignarlo, o la clave existe y no la tiene nadie: `Permisos` es el catálogo,
 * `PermisosXRoles` es quién puede.
 *
 * **A los roles que ya tienen `clientes/desactivar`**, que hoy es sólo `Administrador`. Es
 * la distribución que ya eligió el proyecto para la misma capacidad en otro módulo, medida y
 * no supuesta: `Recepcionista` tiene `vehiculos/modificar` y `vehiculos/registrar` pero
 * **no** `clientes/desactivar`, así que darle el de vehículos sería ampliarle el alcance por
 * la ventana.
 *
 * Colgarlo de `vehiculos/modificar` habría sido más fácil y habría incluido a
 * `Recepcionista` — justo lo que el #23 separó: corregir una placa mal escrita no es lo
 * mismo que sacar un vehículo de circulación.
 *
 * Si querés que `Recepcionista` también lo tenga, es una fila en `PermisosXRoles` desde la
 * pantalla de roles: no hace falta tocar esto.
 */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'vehiculos/desactivar') AS nuevo
WHERE EXISTS (
        SELECT 1
        FROM dbo.PermisosXRoles pr
        INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
        WHERE pr.RolID = r.RolID AND p.Nombre = 'clientes/desactivar')
  AND NOT EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Vehiculos_Actualizar  (#45, criterios 1 y 6)
   Los parámetros en NULL dejan la columna como está, para servir
   un PATCH parcial sin releer la fila desde la API. El molde es
   `sp_Clientes_Actualizar`.

   **`VIN`, `Color`, `Cilindraje`, `Anio` y `KilometrajeActual` son NOT NULL en la tabla**
   (corregido en la revisión general en vivo: la premisa original de este archivo —que
   admitían nulos y por eso se podían "borrar"— era incorrecta, medida contra el esquema
   real). Se tratan igual que `Placa`: si viajan, se actualizan (rechazando vacío); si no
   viajan, se conserva lo que ya había. No existe "borrarlos" — nunca existió una forma
   válida de hacerlo sin violar el NOT NULL.

   `@Estado` NO es parámetro: el estado tiene un solo camino,
   `sp_Vehiculos_CambiarEstado`. Si viajara también por acá habría
   dos lugares donde poner cada regla futura, y el `PATCH` general
   de la API ya rechaza `activo`.

   Reusa `sp_Vehiculos_ValidarReferencias` y
   `sp_Vehiculos_ValidarPlacaYVin` del #44: las mismas reglas del
   alta, con el propio vehículo excluido de la unicidad. Validarlas
   sólo en el alta deja el agujero abierto por la edición, que es lo
   que le pasó al correo de usuarios en el #32.

   Ojo con la validación cruzada marca/modelo: si sólo viaja uno de
   los dos, hay que comparar contra **el que ya está en la fila**, o
   cambiar de marca sin cambiar de modelo pasaría sin que nadie
   note que el par quedó inconsistente.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_Actualizar
    @VehiculoID          INT,
    @ClienteID           INT          = NULL,
    @Placa               VARCHAR(20)  = NULL,
    @MarcaID             INT          = NULL,
    @ModeloID            INT          = NULL,
    @TipoVehiculoID      INT          = NULL,
    @TipoCombustibleID   INT          = NULL,
    @CategoriaVehiculoID INT          = NULL,
    @VIN                 VARCHAR(30)  = NULL,
    @Anio                INT          = NULL,
    @Color               VARCHAR(30)  = NULL,
    @Cilindraje          VARCHAR(15)  = NULL,
    @KilometrajeActual   INT          = NULL,
    @Observaciones       VARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID)
    BEGIN
        THROW 50403, 'El vehículo no existe.', 1;
    END

    /*
     * La placa **no se puede vaciar**: es obligatoria, así que `''` y «no vino» colapsan al
     * mismo NULL y el `ISNULL(@Placa, Placa)` del UPDATE conserva la que había. Eso es
     * deliberado y distinto de los opcionales, donde `''` sí significa «bórralo»: dejar un
     * vehículo sin placa no es un caso de uso, es un dato perdido.
     */
    SET @Placa = NULLIF(LTRIM(RTRIM(ISNULL(@Placa, ''))), '');

    /*
     * Marca y modelo se validan **como par**, contra lo que quede después del UPDATE: si
     * sólo viaja la marca, el modelo a comparar es el que ya está en la fila.
     */
    DECLARE @MarcaFinal INT, @ModeloFinal INT;

    SELECT @MarcaFinal  = ISNULL(@MarcaID, MarcaID),
           @ModeloFinal = ISNULL(@ModeloID, ModeloID)
    FROM dbo.Vehiculos
    WHERE VehiculoID = @VehiculoID;

    /*
     * El cliente y los cinco catálogos: sólo se valida lo que viaja, salvo el par
     * marca/modelo, que se valida completo por lo de arriba.
     */
    EXEC dbo.sp_Vehiculos_ValidarReferencias
        @ClienteID = @ClienteID, @MarcaID = @MarcaFinal, @ModeloID = @ModeloFinal,
        @TipoVehiculoID = @TipoVehiculoID, @TipoCombustibleID = @TipoCombustibleID,
        @CategoriaVehiculoID = @CategoriaVehiculoID;

    /*
     * VIN, Color y Cilindraje: NOT NULL en la tabla, tratados igual que Placa — si viajan
     * en blanco después de recortar espacios, es un dato ausente, y la API (`@VacioEsAusente`
     * en el DTO) nunca debería mandar una cadena vacía a propósito para estos tres, porque no
     * hay una forma válida de "borrarlos". Si igual llega vacía, se conserva el valor
     * existente en vez de intentar guardar NULL (que rompería el NOT NULL sin avisar).
     */
    SET @VIN        = NULLIF(LTRIM(RTRIM(@VIN)), '');
    SET @Color      = NULLIF(LTRIM(RTRIM(@Color)), '');
    SET @Cilindraje = NULLIF(LTRIM(RTRIM(@Cilindraje)), '');

    /* Placa y VIN, excluyendo al propio vehículo. */
    EXEC dbo.sp_Vehiculos_ValidarPlacaYVin @Placa = @Placa, @VIN = @VIN, @VehiculoID = @VehiculoID;

    UPDATE dbo.Vehiculos
    SET ClienteID           = ISNULL(@ClienteID, ClienteID),
        Placa               = ISNULL(@Placa, Placa),
        MarcaID             = ISNULL(@MarcaID, MarcaID),
        ModeloID            = ISNULL(@ModeloID, ModeloID),
        TipoVehiculoID      = ISNULL(@TipoVehiculoID, TipoVehiculoID),
        TipoCombustibleID   = ISNULL(@TipoCombustibleID, TipoCombustibleID),
        CategoriaVehiculoID = ISNULL(@CategoriaVehiculoID, CategoriaVehiculoID),
        VIN                 = ISNULL(@VIN, VIN),
        Color               = ISNULL(@Color, Color),
        Cilindraje          = ISNULL(@Cilindraje, Cilindraje),
        Observaciones       = CASE WHEN @Observaciones IS NULL THEN Observaciones
                                   ELSE NULLIF(LTRIM(RTRIM(@Observaciones)), '') END,
        Anio                = ISNULL(@Anio, Anio),
        KilometrajeActual   = ISNULL(@KilometrajeActual, KilometrajeActual)
    WHERE VehiculoID = @VehiculoID;

    EXEC dbo.sp_Vehiculos_Listar @VehiculoID = @VehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_Vehiculos_CambiarEstado  (#45, criterios 2 y 6)
   Sólo `Estado`, sin tocar el resto de la fila. Es su propio
   procedimiento —y no un `sp_Vehiculos_Actualizar` con un solo
   parámetro— por la misma razón que en clientes y roles: es la
   operación que expone la grilla, y así el endpoint de desactivar
   no puede cambiarle de paso la placa al vehículo.

   Desactivar **no borra nada**: las órdenes, recepciones y citas
   del vehículo siguen existiendo y visibles (#47). Lo único que
   cambia es que no se lo ofrece para operaciones nuevas —criterio
   3—, y eso lo tienen que respetar los selectores de vehículo de
   las pantallas que vienen: ver `docs/CONTEXTO-DESARROLLO.md` §4.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_CambiarEstado
    @VehiculoID INT,
    @Estado     BIT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID)
    BEGIN
        THROW 50403, 'El vehículo no existe.', 1;
    END

    UPDATE dbo.Vehiculos
    SET Estado = ISNULL(@Estado, Estado)
    WHERE VehiculoID = @VehiculoID;

    EXEC dbo.sp_Vehiculos_Listar @VehiculoID = @VehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_Vehiculos_Eliminar  (#45, criterio 4)
   El tiquete no lo nombra, pero hace falta: el criterio 4
   restringe un borrado que tiene que existir para restringirse.

   **Cuenta en las CUATRO tablas que referencian a `Vehiculos`**, no
   en las dos que nombra el criterio. Medido sobre el schema:

     Citas    Recepciones    OrdenesTrabajo    Cotizaciones

   El criterio habla de «órdenes o recepciones», pero la llave
   foránea rechaza el DELETE por cualquiera de las cuatro: contando
   dos, un vehículo con una cita o una cotización fallaría con un
   547 crudo en vez del mensaje del criterio. Es el mismo hallazgo
   que el #41 hizo con las siete tablas de `Clientes`, repetido.

   El mensaje cumple el literal del criterio **y** agrega el detalle
   de qué hay asociado, igual que `sp_Clientes_Eliminar`: el
   procedimiento ya cuenta para decidir, así que no decir el
   resultado sería tirar un dato calculado. El literal va primero y
   completo, así que quien busque el texto exacto lo encuentra.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_Eliminar;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_Eliminar
    @VehiculoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID)
    BEGIN
        THROW 50403, 'El vehículo no existe.', 1;
    END

    DECLARE @Asociaciones TABLE (Etiqueta VARCHAR(30) NOT NULL, Cantidad INT NOT NULL);

    INSERT INTO @Asociaciones (Etiqueta, Cantidad)
    SELECT 'orden(es) de trabajo', (SELECT COUNT(*) FROM dbo.OrdenesTrabajo WHERE VehiculoID = @VehiculoID)
    UNION ALL SELECT 'recepción(es)',   (SELECT COUNT(*) FROM dbo.Recepciones WHERE VehiculoID = @VehiculoID)
    UNION ALL SELECT 'cita(s)',         (SELECT COUNT(*) FROM dbo.Citas       WHERE VehiculoID = @VehiculoID)
    UNION ALL SELECT 'cotización(es)',  (SELECT COUNT(*) FROM dbo.Cotizaciones  WHERE VehiculoID = @VehiculoID);

    DECLARE @Detalle VARCHAR(400) =
        (SELECT STRING_AGG(CONCAT(Cantidad, ' ', Etiqueta), ', ')
         FROM @Asociaciones
         WHERE Cantidad > 0);

    IF @Detalle IS NOT NULL
    BEGIN
        DECLARE @MensajeEnUso VARCHAR(500) =
            CONCAT('No se puede eliminar: el vehículo tiene información asociada. Tiene ', @Detalle, '.');

        THROW 50406, @MensajeEnUso, 1;
    END

    DELETE FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_Vehiculos_Obtener  (#46, criterio 6)

   El criterio 6 nombra **dos** procedimientos de lectura:
   `sp_Vehiculos_Listar` y `sp_Vehiculos_Obtener`. La fila suelta ya
   la servía `sp_Vehiculos_Listar @VehiculoID`, así que había dos
   salidas: no crear este —incumpliendo el criterio— o duplicar el
   `SELECT` con sus seis `JOIN`.

   Ninguna de las dos. Este existe con el nombre que el criterio
   pide y **delega**: una sola consulta, un solo lugar donde
   agregar una columna, y las dos lecturas siguen devolviendo la
   misma forma —que es lo que §4 del documento pide y lo que el
   #34 aprendió a fuerza de tenerlas distintas—.

   Que sea de una línea es la señal de que está bien: si mañana la
   lista y la fila suelta necesitan formas distintas, este
   procedimiento es donde se separan sin tocar a quien lo llama.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_Obtener;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_Obtener
    @VehiculoID INT
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_Vehiculos_Listar @VehiculoID = @VehiculoID;
END;
GO

/* ------------------------------------------------------------
   sp_Vehiculos_ListarHistorial  (#47, criterio 6)

   **Un solo procedimiento para los cinco bloques** del criterio 1:
   servicios, diagnósticos, reparaciones, repuestos y kilometrajes.
   Devuelve **una fila con tres columnas JSON**, por lo mismo que el
   #43: `query()` del driver entrega sólo el primer recordset, así
   que varios `SELECT` se perderían en silencio (lección del #34).

     Ordenes       — una por orden de trabajo, con sus servicios,
                     repuestos y cambios de estado anidados
     Diagnosticos  — los del vehículo, que llegan por `Recepciones`
     Kilometrajes  — la serie, derivada de `Recepciones`

   Y trae **el detalle completo en la lectura inicial**, no un
   resumen: eso hace que el criterio 2 —«ver el detalle sin salir
   del contexto»— salga gratis, sin un segundo procedimiento que
   contradiga el criterio 6. Si algún día un vehículo con años de
   historia trae demasiado, paginar el historial es un tiquete
   propio.

   Todo ordenado de **más reciente a más antiguo** (criterio 1).

   Tres cosas medidas en el schema que deciden el diseño:

   - **`RepuestosXOrdenTrabajo.PrecioUnitario` está en la línea.**
     El criterio 4 pide «el precio aplicado en ese momento, aunque
     hoy el producto tenga otro precio», y eso **ya está guardado**:
     se lee de la línea y punto. Lo importante es **no** hacer
     `JOIN` con `Productos` para traer `PrecioVenta` — eso mostraría
     el precio de hoy y rompería el criterio en silencio. El `JOIN`
     con `Productos` está sólo para el **nombre** del repuesto.
     Idem `ServiciosXOrdenesTrabajo`.
   - **Los diagnósticos no cuelgan del vehículo ni de la orden**:
     `Diagnosticos.RecepcionID -> Recepciones.VehiculoID`. Se llega
     por ahí, no por `OrdenesTrabajo`.
   - **No hay tabla de historial de kilometraje.**
     `Vehiculos.KilometrajeActual` es un solo valor que se
     sobrescribe. Pero `Recepciones.KilometrajeActual` sí guarda el
     de cada ingreso, así que **la serie se deriva de las
     recepciones** — que es lo que §2.b del documento proponía
     revisar primero. No es una tabla dedicada, pero es el dato
     real y no un invento.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Vehiculos_ListarHistorial', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Vehiculos_ListarHistorial;
GO

CREATE PROCEDURE dbo.sp_Vehiculos_ListarHistorial
    @VehiculoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID)
    BEGIN
        THROW 50403, 'El vehículo no existe.', 1;
    END

    SELECT
        /* --- Órdenes de trabajo, con todo su detalle anidado --- */
        Ordenes = ISNULL((
            SELECT
                o.OrdenTrabajoID,
                o.CodigoOrdenTrabajo,
                o.FechaApertura,
                o.FechaEstimadaEntrega,
                o.Prioridad,
                o.Observaciones,
                eo.Nombre AS Estado,
                /*
                 * El total de la orden, con el mismo criterio que el #43: la suma del
                 * detalle —repuestos + servicios— **más la mano de obra** que el #69
                 * registra en `EmpleadosXOrdenesTrabajo`, y NULL cuando no hay ninguno de
                 * los tres. `NULL` no es `0`.
                 *
                 * §2.b del #69: las **tres** fórmulas del total cambian en el mismo
                 * tiquete —acá, en `sp_Clientes_ListarReparaciones` y en
                 * `sp_OrdenesTrabajo_Listar`— o la misma orden muestra dos números
                 * distintos según la pantalla que se abra.
                 */
                Total = (
                    SELECT CASE
                        WHEN r.T IS NULL AND s.T IS NULL AND m.T IS NULL THEN NULL
                        ELSE ISNULL(r.T, 0) + ISNULL(s.T, 0) + ISNULL(m.T, 0)
                    END
                    FROM (SELECT SUM(Cantidad * PrecioUnitario) AS T
                          FROM dbo.RepuestosXOrdenTrabajo WHERE OrdenTrabajoID = o.OrdenTrabajoID) r
                    CROSS JOIN (SELECT SUM(Cantidad * PrecioUnitario) AS T
                          FROM dbo.ServiciosXOrdenesTrabajo WHERE OrdenTrabajoID = o.OrdenTrabajoID) s
                    CROSS JOIN (SELECT SUM(HorasTrabajadas * CostoHora) AS T
                          FROM dbo.EmpleadosXOrdenesTrabajo WHERE OrdenTrabajoID = o.OrdenTrabajoID) m
                ),
                /* Servicios: el precio también es el de la línea, no el `PrecioBase` de hoy. */
                Servicios = ISNULL((
                    SELECT
                        sxo.ServicioXOrdenTrabajoID,
                        sv.Nombre AS Servicio,
                        sxo.Cantidad,
                        sxo.PrecioUnitario,
                        Subtotal = sxo.Cantidad * sxo.PrecioUnitario
                    FROM dbo.ServiciosXOrdenesTrabajo sxo
                    LEFT JOIN dbo.Servicios sv ON sv.ServicioID = sxo.ServicioID
                    WHERE sxo.OrdenTrabajoID = o.OrdenTrabajoID
                    ORDER BY sxo.ServicioXOrdenTrabajoID ASC
                    FOR JSON PATH
                ), '[]'),
                /*
                 * Criterio 4: `PrecioUnitario` sale de **la línea**. El `JOIN` con
                 * `Productos` es para el nombre y nada más — traer `PrecioVenta` de ahí
                 * mostraría el precio de hoy y rompería el criterio sin que nadie lo note.
                 */
                Repuestos = ISNULL((
                    SELECT
                        rxo.RepuestoXOrdenTrabajoID,
                        pr.Nombre AS Repuesto,
                        pr.CodigoInterno,
                        rxo.Cantidad,
                        rxo.PrecioUnitario,
                        Subtotal = rxo.Cantidad * rxo.PrecioUnitario
                    FROM dbo.RepuestosXOrdenTrabajo rxo
                    LEFT JOIN dbo.Productos pr ON pr.ProductoID = rxo.ProductoID
                    WHERE rxo.OrdenTrabajoID = o.OrdenTrabajoID
                    ORDER BY rxo.RepuestoXOrdenTrabajoID ASC
                    FOR JSON PATH
                ), '[]'),
                /* Los cambios de estado, para el detalle del criterio 2. */
                Estados = ISNULL((
                    SELECT
                        h.HistorialEstadoOrdenTrabajoID,
                        he.Nombre AS Estado,
                        h.FechaHora,
                        h.Observaciones
                    FROM dbo.HistorialEstadosOrdenesTrabajo h
                    LEFT JOIN dbo.EstadosOrdenesTrabajo he ON he.EstadoOrdenTrabajoID = h.EstadoOrdenTrabajoID
                    WHERE h.OrdenTrabajoID = o.OrdenTrabajoID
                    ORDER BY h.FechaHora DESC, h.HistorialEstadoOrdenTrabajoID DESC
                    FOR JSON PATH
                ), '[]')
            FROM dbo.OrdenesTrabajo o
            LEFT JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
            WHERE o.VehiculoID = @VehiculoID
            ORDER BY o.FechaApertura DESC, o.OrdenTrabajoID DESC
            FOR JSON PATH
        ), '[]'),

        /* --- Diagnósticos: llegan por `Recepciones`, no por la orden --- */
        Diagnosticos = ISNULL((
            SELECT
                d.DiagnosticoID,
                d.FechaHora,
                d.ProblemasEncontrados,
                d.PruebasRealizadas,
                d.PosiblesCausas,
                d.Recomendaciones,
                d.ManoObraEstimadaHoras,
                d.TiempoEstimadoReparacion,
                d.CostoEstimado,
                ed.Nombre AS Estado,
                em.Nombre AS Responsable,
                re.CodigoRecepcion
            FROM dbo.Diagnosticos d
            INNER JOIN dbo.Recepciones re ON re.RecepcionID = d.RecepcionID
            LEFT  JOIN dbo.EstadosDiagnosticos ed ON ed.EstadoDiagnosticoID = d.EstadoDiagnosticoID
            LEFT  JOIN dbo.Empleados em ON em.EmpleadoID = d.EmpleadoResponsableID
            WHERE re.VehiculoID = @VehiculoID
            ORDER BY d.FechaHora DESC, d.DiagnosticoID DESC
            FOR JSON PATH
        ), '[]'),

        /*
         * --- Kilometrajes: la serie derivada de las recepciones ---
         *
         * No hay tabla de historial: `Vehiculos.KilometrajeActual` se sobrescribe. Esto es
         * lo que la base **sí** guarda, y sólo las recepciones que anotaron el dato —una
         * recepción sin kilometraje no es un punto de la serie, es un dato que no se tomó—.
         */
        Kilometrajes = ISNULL((
            SELECT
                re.RecepcionID,
                re.CodigoRecepcion,
                re.FechaHoraIngreso AS Fecha,
                re.KilometrajeActual AS Kilometraje
            FROM dbo.Recepciones re
            WHERE re.VehiculoID = @VehiculoID
              AND re.KilometrajeActual IS NOT NULL
            ORDER BY re.FechaHoraIngreso DESC, re.RecepcionID DESC
            FOR JSON PATH
        ), '[]'),

        /* El actual de la ficha, que es el único que existe sin recepciones. */
        KilometrajeActual = (SELECT KilometrajeActual FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID);
END;
GO
