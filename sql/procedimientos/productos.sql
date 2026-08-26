/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Productos — compatibilidad con vehículos (#83)
   ============================================================

   Rango de códigos de error: **`514xx`** (§4.3 de la guía; `511xx`
   lo tomó el #73, `512xx` el #76 y `513xx` el #79).

   **Este archivo lo estrena el #83** aunque su dueño natural sea el
   #82 (el catálogo de productos): la compatibilidad no se puede
   administrar sin una pantalla de productos desde donde llegar. Acá
   va lo mínimo —la lectura del catálogo y las tres operaciones de
   compatibilidad— y **el #82 lo extiende**.

   ------------------------------------------------------------
   LA LLAVE PRIMARIA PERMITE UN SOLO RANGO POR MODELO
   ------------------------------------------------------------

   Medido: la `PK` de `ProductosXVehiculosCompatibles` es
   **`(ProductoID, MarcaVehiculoID, ModeloVehiculoID)`** — **los años
   no son parte de la clave**.

   O sea que un producto tiene **una** fila por modelo y por lo tanto
   **un solo rango de años**. Y eso choca con un caso real: una pieza
   que sirve para el Corolla 2005–2010 y otra vez para el 2015–2020,
   pero no en medio. **Con este esquema no se puede expresar.**

   Lo que se hizo: **no cambiar la clave** —es esquema ajeno— y **no
   dejar que el choque salga como un 500**. El duplicado se detecta
   antes del `INSERT` y se traduce a un mensaje que dice qué hacer.

   **Petición de esquema**: mover los años a la clave, o darle a la
   tabla un `ID` propio, para poder registrar dos rangos separados
   del mismo modelo.

   Y una consecuencia de no tener columna de ID: **el `_Eliminar`
   recibe las tres claves**, no un identificador. Es distinto de
   todos los `_Eliminar` que el proyecto tiene hasta hoy.

   ------------------------------------------------------------
   `MarcaVehiculoID` ESTÁ DE MÁS, Y ESO ES UN RIESGO
   ------------------------------------------------------------

   La tabla guarda marca **y** modelo, pero `ModelosVehiculos` ya
   sabe a qué marca pertenece cada modelo. O sea que **se puede
   insertar una fila inconsistente** —modelo Corolla con marca
   Nissan— y las dos `FK` la aceptan.

   El desplegable dependiente del front lo evita por la interfaz,
   pero la API es pública para quien tenga sesión: **la validación va
   en el procedimiento**.

   ------------------------------------------------------------
   LOS DOS AÑOS SON NULLABLE, Y ESO SIGNIFICA ALGO
   ------------------------------------------------------------

     - los dos nulos → **sirve para cualquier año**;
     - uno solo → «desde X en adelante» / «hasta X»;
     - los dos con valor y `Desde > Hasta` → se rechaza.

   El criterio 3 **no aplica** cuando alguno es nulo, y eso sale
   gratis: `NULL > 2020` no es verdadero ni falso, así que el `IF` no
   dispara. Es el comportamiento que se quiere, y conviene saber que
   es deliberado y no un descuido.
   ============================================================ */

/* ------------------------------------------------------------
   Los permisos del módulo  (#83)

   Medido: **`productos` no tenía ninguna clave.** Las crea el #82;
   acá se siembran las dos que este tiquete necesita para no quedar
   inaccesible, con `NOT EXISTS` para que el #82 no las duplique.

   **Coordinar los nombres con el #82**: el `NOT EXISTS` evita filas
   repetidas, no evita dos nombres para la misma capacidad.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'productos', 1
FROM (VALUES
        ('productos/consultar', 'Ver el catálogo de productos y repuestos'),
        ('productos/modificar', 'Modificar productos y su compatibilidad con vehículos')
     ) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

/* Consultar, a quien ya consulta inventario. Modificar, a quien ya ajusta inventario. */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID, Nombre FROM dbo.Permisos WHERE ModuloRuta = 'productos') AS nuevo
WHERE EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr
              INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
              WHERE pr.RolID = r.RolID
                AND p.Nombre = CASE WHEN nuevo.Nombre = 'productos/consultar' THEN 'inventario/consultar' ELSE 'inventario/ajustar' END)
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Productos_Listar  (#83, criterio 4)

   El catálogo, con **el filtro de compatibilidad del criterio 4**.

   Dos cuidados que el documento marca y que son la diferencia entre
   una función útil y una que rompe otra pantalla:

   **El filtro es opcional.** Hoy `ProductosXVehiculosCompatibles`
   está **vacía**: si la búsqueda de productos filtrara por
   compatibilidad siempre, **no devolvería ningún producto** y el #68
   parecería roto. Con `@VehiculoID = NULL` no filtra nada.

   **Un producto sin compatibilidades no es incompatible**: es un
   producto sin datos. Por eso `EsCompatible` viaja como columna
   —para poder advertir— y el filtro es una elección del llamador,
   no una regla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Productos_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Productos_Listar;
GO

CREATE PROCEDURE dbo.sp_Productos_Listar
    @ProductoID INT = NULL,
    /** Para marcar y, si se pide, filtrar por compatibilidad. `NULL` = no se evalúa. */
    @VehiculoID INT = NULL,
    /** `1` = **sólo** los compatibles. Apagado por omisión, y a propósito (arriba). */
    @SoloCompatibles BIT = 0,
    /**
     * #95, criterio 4 — **filtra por el proveedor que los suministra.** Lo consume la compra del #97.
     *
     * `NULL` = no filtra, y es la misma advertencia del filtro de compatibilidad de arriba:
     * `ProductosXProveedores` está **vacía** hasta que se carguen asociaciones, así que filtrar
     * siempre dejaría la compra sin productos que elegir y parecería rota. Y **un producto sin
     * proveedor asociado no es un producto que no se pueda comprar**.
     */
    @ProveedorID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MarcaID INT, @ModeloID INT, @Anio INT;

    SELECT @MarcaID = v.MarcaID, @ModeloID = v.ModeloID, @Anio = v.Anio
    FROM dbo.Vehiculos v
    WHERE v.VehiculoID = @VehiculoID;

    SELECT
        p.ProductoID,
        p.CodigoInterno,
        p.CodigoBarras,
        p.Nombre,
        p.Descripcion,
        p.MarcaProductoID,
        p.CategoriaProductoID,
        p.TipoProductoID,
        p.UnidadMedidaID,
        p.PrecioVenta,
        p.ImpuestoID,
        p.ExistenciaMinima,
        p.ExistenciaMaxima,
        p.BodegaID,
        p.UbicacionBodega,
        p.Estado,
        Marca = mp.Nombre,
        Categoria = cp.Nombre,
        /* La existencia **sumada entre bodegas**, con el criterio del #55 y del #68. */
        Existencia = ISNULL((SELECT SUM(ex.ExistenciaActual) FROM dbo.ExistenciasProductos ex WHERE ex.ProductoID = p.ProductoID), 0),
        Compatibilidades = (SELECT COUNT(*) FROM dbo.ProductosXVehiculosCompatibles pc WHERE pc.ProductoID = p.ProductoID),
        /*
         * #95. El costo de referencia **del proveedor consultado**, para que la compra del #97 no
         * tenga que pedirlo aparte. `NULL` cuando no se preguntó por proveedor.
         */
        PrecioCompraProveedor = CASE
            WHEN @ProveedorID IS NULL THEN NULL
            ELSE (SELECT pv.PrecioCompra FROM dbo.ProductosXProveedores pv
                  WHERE pv.ProductoID = p.ProductoID AND pv.ProveedorID = @ProveedorID)
        END,
        /*
         * `NULL` cuando no se pasó vehículo: **es distinto de `0`**. `0` significa «este producto no
         * sirve para ese vehículo»; `NULL`, «no se preguntó».
         */
        EsCompatible = CASE
            WHEN @VehiculoID IS NULL THEN NULL
            WHEN EXISTS (SELECT 1 FROM dbo.ProductosXVehiculosCompatibles pc
                         WHERE pc.ProductoID = p.ProductoID
                           AND pc.MarcaVehiculoID = @MarcaID
                           AND pc.ModeloVehiculoID = @ModeloID
                           AND (pc.AnioDesde IS NULL OR @Anio IS NULL OR @Anio >= pc.AnioDesde)
                           AND (pc.AnioHasta IS NULL OR @Anio IS NULL OR @Anio <= pc.AnioHasta))
                THEN CAST(1 AS BIT)
            ELSE CAST(0 AS BIT)
        END
    FROM dbo.Productos p
    LEFT JOIN dbo.MarcasProductos mp ON mp.MarcaProductoID = p.MarcaProductoID
    /*
     * `CategoriasProductos.CategoriaProductoID`, no `CategoriaProductoID`: el tercer nombre desalineado de la
     * familia —`CategoriaVehiculoID` y `CategoriaServicioID` son los otros dos (§11.7 de la guía)—. **No se renombra
     * nada.**
     */
    LEFT JOIN dbo.CategoriasProductos cp ON cp.CategoriaProductoID = p.CategoriaProductoID
    WHERE (@ProductoID IS NULL OR p.ProductoID = @ProductoID)
      /* #95, criterio 4. Opcional: con `NULL` no filtra nada. */
      AND (@ProveedorID IS NULL
           OR EXISTS (SELECT 1 FROM dbo.ProductosXProveedores pv
                      WHERE pv.ProductoID = p.ProductoID AND pv.ProveedorID = @ProveedorID))
      AND (ISNULL(@SoloCompatibles, 0) = 0 OR @VehiculoID IS NULL
           OR EXISTS (SELECT 1 FROM dbo.ProductosXVehiculosCompatibles pc
                      WHERE pc.ProductoID = p.ProductoID
                        AND pc.MarcaVehiculoID = @MarcaID
                        AND pc.ModeloVehiculoID = @ModeloID
                        AND (pc.AnioDesde IS NULL OR @Anio IS NULL OR @Anio >= pc.AnioDesde)
                        AND (pc.AnioHasta IS NULL OR @Anio IS NULL OR @Anio <= pc.AnioHasta)))
    ORDER BY p.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_ProductosXVehiculosCompatibles_ListarPorProducto
     (#83, criterio 6)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ProductosXVehiculosCompatibles_ListarPorProducto', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ProductosXVehiculosCompatibles_ListarPorProducto;
GO

CREATE PROCEDURE dbo.sp_ProductosXVehiculosCompatibles_ListarPorProducto
    @ProductoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID)
    BEGIN
        ;THROW 51401, 'El producto indicado no existe.', 1;
    END

    SELECT
        pc.ProductoID,
        pc.MarcaVehiculoID,
        Marca = ma.Nombre,
        pc.ModeloVehiculoID,
        Modelo = mo.Nombre,
        pc.AnioDesde,
        pc.AnioHasta
    FROM dbo.ProductosXVehiculosCompatibles pc
    INNER JOIN dbo.MarcasVehiculos ma ON ma.MarcaVehiculoID = pc.MarcaVehiculoID
    INNER JOIN dbo.ModelosVehiculos mo ON mo.ModeloVehiculoID = pc.ModeloVehiculoID
    WHERE pc.ProductoID = @ProductoID
    ORDER BY ma.Nombre ASC, mo.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_ProductosXVehiculosCompatibles_Insertar
     (#83, criterios 1, 2, 3 y 6)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ProductosXVehiculosCompatibles_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ProductosXVehiculosCompatibles_Insertar;
GO

CREATE PROCEDURE dbo.sp_ProductosXVehiculosCompatibles_Insertar
    @ProductoID       INT,
    @MarcaVehiculoID  INT,
    @ModeloVehiculoID INT,
    @AnioDesde        INT = NULL,
    @AnioHasta        INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID)
    BEGIN
        ;THROW 51401, 'El producto indicado no existe.', 1;
    END

    /*
     * §2.b: **que el modelo pertenezca a la marca.** Las dos `FK` aceptan la combinación cruzada
     * —modelo Corolla con marca Nissan— porque cada una mira su tabla por separado. Y el `Estado = 1`
     * porque no tiene sentido registrar compatibilidad con un modelo dado de baja.
     */
    IF NOT EXISTS (SELECT 1 FROM dbo.ModelosVehiculos mo
                   WHERE mo.ModeloVehiculoID = @ModeloVehiculoID AND mo.MarcaID = @MarcaVehiculoID AND mo.Estado = 1)
    BEGIN
        ;THROW 51402, 'El modelo seleccionado no pertenece a la marca indicada.', 1;
    END

    /*
     * Criterio 3, con el literal exacto. **Sólo cuando los dos vienen**: con un nulo no hay nada que
     * comparar —«desde 2015 en adelante» es un rango válido— y `NULL > 2020` no dispararía el `IF` de
     * todos modos. Está escrito así a propósito.
     */
    IF @AnioDesde IS NOT NULL AND @AnioHasta IS NOT NULL AND @AnioDesde > @AnioHasta
    BEGIN
        ;THROW 51403, 'El año inicial no puede ser mayor al año final.', 1;
    END

    /*
     * Un año fuera de rango es un error de dedo, y **con su propio mensaje**: usar el literal del
     * criterio 3 para esto haría que el usuario buscara un problema de orden que no existe.
     */
    DECLARE @AnioMaximo INT = YEAR(SYSUTCDATETIME()) + 1;

    IF (@AnioDesde IS NOT NULL AND (@AnioDesde < 1950 OR @AnioDesde > @AnioMaximo))
       OR (@AnioHasta IS NOT NULL AND (@AnioHasta < 1950 OR @AnioHasta > @AnioMaximo))
    BEGIN
        ;THROW 51404, 'El año debe estar entre 1950 y el año próximo.', 1;
    END

    /*
     * §2.a: **la `PK` no incluye los años**, así que un segundo rango del mismo modelo choca. Se
     * detecta acá para responder qué hacer, en vez de dejar salir el error 2627 de la base como un 500.
     */
    IF EXISTS (SELECT 1 FROM dbo.ProductosXVehiculosCompatibles
               WHERE ProductoID = @ProductoID AND MarcaVehiculoID = @MarcaVehiculoID AND ModeloVehiculoID = @ModeloVehiculoID)
    BEGIN
        ;THROW 51405, 'Ese modelo ya tiene una compatibilidad registrada para este producto; modifíquela en lugar de agregar otra.', 1;
    END

    INSERT INTO dbo.ProductosXVehiculosCompatibles (ProductoID, MarcaVehiculoID, ModeloVehiculoID, AnioDesde, AnioHasta)
    VALUES (@ProductoID, @MarcaVehiculoID, @ModeloVehiculoID, @AnioDesde, @AnioHasta);

    EXEC dbo.sp_ProductosXVehiculosCompatibles_ListarPorProducto @ProductoID = @ProductoID;
END;
GO

/* ------------------------------------------------------------
   sp_ProductosXVehiculosCompatibles_Eliminar
     (#83, criterios 5 y 6)

   **Recibe las tres claves y no un id**, porque la tabla no tiene
   columna de identificador propio (§2.a). Es el único `_Eliminar`
   del proyecto con esta forma.

   No hay borrado lógico: la tabla no tiene columna de estado, así
   que la fila se borra de verdad. Una compatibilidad equivocada no
   es historia que valga conservar.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ProductosXVehiculosCompatibles_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ProductosXVehiculosCompatibles_Eliminar;
GO

CREATE PROCEDURE dbo.sp_ProductosXVehiculosCompatibles_Eliminar
    @ProductoID       INT,
    @MarcaVehiculoID  INT,
    @ModeloVehiculoID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.ProductosXVehiculosCompatibles
                   WHERE ProductoID = @ProductoID AND MarcaVehiculoID = @MarcaVehiculoID AND ModeloVehiculoID = @ModeloVehiculoID)
    BEGIN
        ;THROW 51406, 'La compatibilidad indicada no existe.', 1;
    END

    DELETE FROM dbo.ProductosXVehiculosCompatibles
    WHERE ProductoID = @ProductoID AND MarcaVehiculoID = @MarcaVehiculoID AND ModeloVehiculoID = @ModeloVehiculoID;

    EXEC dbo.sp_ProductosXVehiculosCompatibles_ListarPorProducto @ProductoID = @ProductoID;
END;
GO

/* ============================================================
   Productos — alta, edición, cambio de estado y eliminación (#82)
   ============================================================

   Rango de códigos de error: **`516xx`**.

   Estos procedimientos extienden el catálogo que el #83 estrenó.
   El `sp_Productos_Listar` ya existe y se reutiliza; acá van las
   cuatro operaciones de escritura que el #82 necesita.

   ------------------------------------------------------------
   PROVEEDOR PRINCIPAL Y PRECIO DE COMPRA
   ------------------------------------------------------------

   La tabla `Productos` no tiene columna de precio de compra ni de
   proveedor principal. Ambos viven en `ProductosXProveedores`,
   que es una relación de muchos a muchos.

   El criterio del #82 pide «proveedor principal» y «precio de
   compra» en el mismo formulario del producto. La API los envía
   como parámetros opcionales; el `_Insertar` y el `_Actualizar`
   sincronizan la tabla puente. Si no se envía proveedor, se
   eliminan todas las asociaciones existentes.

   ------------------------------------------------------------
   EXISTENCIAS
   ------------------------------------------------------------

   `Productos` guarda `ExistenciaMinima` y `ExistenciaMaxima`
   (límites), pero la existencia real vive en
   `ExistenciasProductos`. Al crear un producto se inicializa el
   registro en cero para la bodega indicada. Al cambiar de bodega
   en una actualización, se asegura que exista el registro en la
   nueva bodega (sin mover existencia: eso es inventario, no
   catálogo).
   ============================================================ */

/* ------------------------------------------------------------
   sp_Productos_Validar  (#82)

   Validaciones centralizadas que usan `_Insertar` y `_Actualizar`.
   No toca la base de datos: solo lanza `THROW` cuando algo falla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Productos_Validar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Productos_Validar;
GO

CREATE PROCEDURE dbo.sp_Productos_Validar
    @CodigoInterno       VARCHAR(20),
    @CodigoBarras        VARCHAR(30),
    @Nombre              VARCHAR(150),
    @Descripcion         VARCHAR(300)    = NULL,
    @MarcaProductoID     INT,
    @CategoriaProductoID INT,
    @TipoProductoID      INT,
    @UnidadMedidaID      INT,
    @PrecioVenta         DECIMAL(12,2),
    @ImpuestoID          INT,
    @ExistenciaMinima    DECIMAL(10,2)   = 0,
    @ExistenciaMaxima    DECIMAL(10,2)   = NULL,
    @BodegaID            INT,
    @UbicacionBodega     VARCHAR(100),
    @Estado              BIT             = 1,
    @ProveedorID         INT             = NULL,
    @PrecioCompra        DECIMAL(12,2)   = NULL,
    @ProductoID          INT             = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @CodigoInterno   = TRIM(ISNULL(@CodigoInterno,   ''));
    SET @CodigoBarras    = TRIM(ISNULL(@CodigoBarras,    ''));
    SET @Nombre          = TRIM(ISNULL(@Nombre,          ''));
    SET @Descripcion     = NULLIF(TRIM(ISNULL(@Descripcion, '')), '');
    SET @UbicacionBodega = TRIM(ISNULL(@UbicacionBodega, ''));

    /* --------------------------------------------------------
       Campos obligatorios (#82, criterio 2)
       -------------------------------------------------------- */
    IF @CodigoInterno = ''
    BEGIN
        ;THROW 51601, 'Debe completar los campos obligatorios.', 1;
    END

    IF @Nombre = ''
    BEGIN
        ;THROW 51601, 'Debe completar los campos obligatorios.', 1;
    END

    IF @CategoriaProductoID IS NULL
    BEGIN
        ;THROW 51601, 'Debe completar los campos obligatorios.', 1;
    END

    IF @PrecioVenta IS NULL OR @PrecioVenta < 0
    BEGIN
        ;THROW 51601, 'Debe completar los campos obligatorios.', 1;
    END

    /* --------------------------------------------------------
       Longitud y formato
       -------------------------------------------------------- */
    IF LEN(@CodigoInterno) > 20
    BEGIN
        ;THROW 51602, 'El código interno es demasiado grande (máximo 20 caracteres).', 1;
    END

    IF @CodigoInterno LIKE '% %'
    BEGIN
        ;THROW 51602, 'El código interno no debe contener espacios.', 1;
    END

    IF LEN(@CodigoBarras) > 30
    BEGIN
        ;THROW 51603, 'El código de barras es demasiado grande (máximo 30 caracteres).', 1;
    END

    IF @CodigoBarras LIKE '% %'
    BEGIN
        ;THROW 51603, 'El código de barras no debe contener espacios.', 1;
    END

    IF LEN(@Nombre) > 150
    BEGIN
        ;THROW 51604, 'El nombre es demasiado grande (máximo 150 caracteres).', 1;
    END

    IF @Nombre LIKE '%  %'
    BEGIN
        ;THROW 51604, 'El nombre no debe contener espacios dobles.', 1;
    END

    IF LEN(@UbicacionBodega) > 100
    BEGIN
        ;THROW 51605, 'La ubicación en bodega es demasiado grande (máximo 100 caracteres).', 1;
    END

    IF @UbicacionBodega LIKE '%  %'
    BEGIN
        ;THROW 51605, 'La ubicación en bodega no debe contener espacios dobles.', 1;
    END

    /* --------------------------------------------------------
       Catálogos relacionados
       -------------------------------------------------------- */
    IF NOT EXISTS (SELECT 1 FROM dbo.MarcasProductos     WHERE MarcaProductoID     = @MarcaProductoID)
    BEGIN
        ;THROW 51606, 'La marca de producto seleccionada no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasProductos WHERE CategoriaProductoID = @CategoriaProductoID)
    BEGIN
        ;THROW 51607, 'La categoría de producto seleccionada no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.TiposProductos      WHERE TipoProductoID      = @TipoProductoID)
    BEGIN
        ;THROW 51608, 'El tipo de producto seleccionado no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.UnidadesMedida      WHERE UnidadMedidaID      = @UnidadMedidaID)
    BEGIN
        ;THROW 51609, 'La unidad de medida seleccionada no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Impuestos           WHERE ImpuestoID          = @ImpuestoID)
    BEGIN
        ;THROW 51610, 'El impuesto seleccionado no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Bodegas             WHERE BodegaID            = @BodegaID)
    BEGIN
        ;THROW 51611, 'La bodega seleccionada no existe.', 1;
    END

    /* --------------------------------------------------------
       Proveedor principal
       -------------------------------------------------------- */
    IF @ProveedorID IS NOT NULL
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM dbo.Proveedores WHERE ProveedorID = @ProveedorID)
        BEGIN
            ;THROW 51612, 'El proveedor principal seleccionado no existe.', 1;
        END

        IF @PrecioCompra IS NULL OR @PrecioCompra < 0
        BEGIN
            ;THROW 51613, 'Debe indicar un precio de compra válido para el proveedor principal.', 1;
        END
    END

    /* --------------------------------------------------------
       Existencias
       -------------------------------------------------------- */
    IF @ExistenciaMinima < 0
    BEGIN
        ;THROW 51614, 'La existencia mínima no puede ser negativa.', 1;
    END

    IF @ExistenciaMaxima IS NOT NULL AND @ExistenciaMaxima < @ExistenciaMinima
    BEGIN
        ;THROW 51615, 'La existencia máxima no puede ser menor que la existencia mínima.', 1;
    END

    /* --------------------------------------------------------
       Duplicados: código interno (#82, criterio 3)
       -------------------------------------------------------- */
    IF EXISTS (
        SELECT 1
        FROM dbo.Productos
        WHERE CodigoInterno COLLATE Latin1_General_CI_AI = @CodigoInterno COLLATE Latin1_General_CI_AI
          AND (@ProductoID IS NULL OR ProductoID <> @ProductoID)
    )
    BEGIN
        ;THROW 51616, 'Ya existe un producto con ese código.', 1;
    END

    /* --------------------------------------------------------
       Duplicados: código de barras (#82, criterio 3)
       -------------------------------------------------------- */
    IF EXISTS (
        SELECT 1
        FROM dbo.Productos
        WHERE CodigoBarras COLLATE Latin1_General_CI_AI = @CodigoBarras COLLATE Latin1_General_CI_AI
          AND (@ProductoID IS NULL OR ProductoID <> @ProductoID)
    )
    BEGIN
        ;THROW 51617, 'Ya existe un producto con ese código.', 1;
    END

    /* --------------------------------------------------------
       Duplicados: nombre
       -------------------------------------------------------- */
    IF EXISTS (
        SELECT 1
        FROM dbo.Productos
        WHERE Nombre COLLATE Latin1_General_CI_AI = @Nombre COLLATE Latin1_General_CI_AI
          AND (@ProductoID IS NULL OR ProductoID <> @ProductoID)
    )
    BEGIN
        ;THROW 51618, 'Ya existe un producto con ese nombre.', 1;
    END

    /* --------------------------------------------------------
       Precio de venta (#82, criterio 4)
       
       El SP no bloquea precio venta < precio compra. La
       advertencia se maneja en la API / frontend.
       -------------------------------------------------------- */
    IF @PrecioVenta < 0
    BEGIN
        ;THROW 51619, 'El precio de venta no puede ser negativo.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Productos_Insertar  (#82)

   Inserta el producto, inicializa existencia en bodega y
   vincula el proveedor principal si se proporcionó.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Productos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Productos_Insertar;
GO

CREATE PROCEDURE dbo.sp_Productos_Insertar
    @CodigoInterno       VARCHAR(20),
    @CodigoBarras        VARCHAR(30),
    @Nombre              VARCHAR(150),
    @Descripcion         VARCHAR(300)    = NULL,
    @MarcaProductoID     INT,
    @CategoriaProductoID INT,
    @TipoProductoID      INT,
    @UnidadMedidaID      INT,
    @PrecioVenta         DECIMAL(12,2),
    @ImpuestoID          INT,
    @ExistenciaMinima    DECIMAL(10,2)   = 0,
    @ExistenciaMaxima    DECIMAL(10,2)   = NULL,
    @BodegaID            INT,
    @UbicacionBodega     VARCHAR(100),
    @Estado              BIT             = 1,
    @ProveedorID         INT             = NULL,
    @PrecioCompra        DECIMAL(12,2)   = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @Estado IS NULL
    BEGIN
        ;THROW 51620, 'El estado no puede ser nulo.', 1;
    END

    EXEC dbo.sp_Productos_Validar
        @CodigoInterno       = @CodigoInterno,
        @CodigoBarras        = @CodigoBarras,
        @Nombre              = @Nombre,
        @Descripcion         = @Descripcion,
        @MarcaProductoID     = @MarcaProductoID,
        @CategoriaProductoID = @CategoriaProductoID,
        @TipoProductoID      = @TipoProductoID,
        @UnidadMedidaID      = @UnidadMedidaID,
        @PrecioVenta         = @PrecioVenta,
        @ImpuestoID          = @ImpuestoID,
        @ExistenciaMinima    = @ExistenciaMinima,
        @ExistenciaMaxima    = @ExistenciaMaxima,
        @BodegaID            = @BodegaID,
        @UbicacionBodega     = @UbicacionBodega,
        @Estado              = @Estado,
        @ProveedorID         = @ProveedorID,
        @PrecioCompra        = @PrecioCompra,
        @ProductoID          = NULL;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.Productos (
            CodigoInterno, CodigoBarras, Nombre, Descripcion,
            MarcaProductoID, CategoriaProductoID, TipoProductoID,
            UnidadMedidaID, PrecioVenta, ImpuestoID,
            ExistenciaMinima, ExistenciaMaxima,
            BodegaID, UbicacionBodega, Estado
        )
        VALUES (
            TRIM(@CodigoInterno), TRIM(@CodigoBarras), TRIM(@Nombre), NULLIF(TRIM(@Descripcion), ''),
            @MarcaProductoID, @CategoriaProductoID, @TipoProductoID,
            @UnidadMedidaID, @PrecioVenta, @ImpuestoID,
            ISNULL(@ExistenciaMinima, 0), @ExistenciaMaxima,
            @BodegaID, TRIM(@UbicacionBodega), @Estado
        );

        DECLARE @NuevoProductoID INT = SCOPE_IDENTITY();

        INSERT INTO dbo.ExistenciasProductos (ProductoID, BodegaID, ExistenciaActual)
        VALUES (@NuevoProductoID, @BodegaID, 0);

        IF @ProveedorID IS NOT NULL
        BEGIN
            INSERT INTO dbo.ProductosXProveedores (ProductoID, ProveedorID, PrecioCompra)
            VALUES (@NuevoProductoID, @ProveedorID, @PrecioCompra);
        END

        COMMIT TRANSACTION;

        EXEC dbo.sp_Productos_Listar @ProductoID = @NuevoProductoID, @VehiculoID = NULL, @SoloCompatibles = 0, @ProveedorID = NULL;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Productos_Actualizar  (#82)

   Actualiza el producto, sincroniza cambio de bodega en
   existencias y gestiona el proveedor principal.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Productos_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Productos_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Productos_Actualizar
    @ProductoID          INT,
    @CodigoInterno       VARCHAR(20),
    @CodigoBarras        VARCHAR(30),
    @Nombre              VARCHAR(150),
    @Descripcion         VARCHAR(300)    = NULL,
    @MarcaProductoID     INT,
    @CategoriaProductoID INT,
    @TipoProductoID      INT,
    @UnidadMedidaID      INT,
    @PrecioVenta         DECIMAL(12,2),
    @ImpuestoID          INT,
    @ExistenciaMinima    DECIMAL(10,2)   = 0,
    @ExistenciaMaxima    DECIMAL(10,2)   = NULL,
    @BodegaID            INT,
    @UbicacionBodega     VARCHAR(100),
    @Estado              BIT,
    @ProveedorID         INT             = NULL,
    @PrecioCompra        DECIMAL(12,2)   = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID)
    BEGIN
        ;THROW 51621, 'El producto no existe.', 1;
    END

    IF @Estado IS NULL
    BEGIN
        ;THROW 51620, 'El estado no puede ser nulo.', 1;
    END

    EXEC dbo.sp_Productos_Validar
        @CodigoInterno       = @CodigoInterno,
        @CodigoBarras        = @CodigoBarras,
        @Nombre              = @Nombre,
        @Descripcion         = @Descripcion,
        @MarcaProductoID     = @MarcaProductoID,
        @CategoriaProductoID = @CategoriaProductoID,
        @TipoProductoID      = @TipoProductoID,
        @UnidadMedidaID      = @UnidadMedidaID,
        @PrecioVenta         = @PrecioVenta,
        @ImpuestoID          = @ImpuestoID,
        @ExistenciaMinima    = @ExistenciaMinima,
        @ExistenciaMaxima    = @ExistenciaMaxima,
        @BodegaID            = @BodegaID,
        @UbicacionBodega     = @UbicacionBodega,
        @Estado              = @Estado,
        @ProveedorID         = @ProveedorID,
        @PrecioCompra        = @PrecioCompra,
        @ProductoID          = @ProductoID;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.Productos
            WHERE ProductoID          = @ProductoID
              AND CodigoInterno       = TRIM(@CodigoInterno)
              AND CodigoBarras        = TRIM(@CodigoBarras)
              AND Nombre              = TRIM(@Nombre)
              AND ISNULL(Descripcion, '') = ISNULL(NULLIF(TRIM(@Descripcion), ''), '')
              AND MarcaProductoID     = @MarcaProductoID
              AND CategoriaProductoID = @CategoriaProductoID
              AND TipoProductoID      = @TipoProductoID
              AND UnidadMedidaID      = @UnidadMedidaID
              AND PrecioVenta         = @PrecioVenta
              AND ImpuestoID          = @ImpuestoID
              AND ExistenciaMinima    = ISNULL(@ExistenciaMinima, 0)
              AND ISNULL(ExistenciaMaxima, -1) = ISNULL(@ExistenciaMaxima, -1)
              AND BodegaID            = @BodegaID
              AND UbicacionBodega     = TRIM(@UbicacionBodega)
              AND Estado              = @Estado
        )
        BEGIN
            UPDATE dbo.Productos
            SET CodigoInterno       = TRIM(@CodigoInterno),
                CodigoBarras        = TRIM(@CodigoBarras),
                Nombre              = TRIM(@Nombre),
                Descripcion         = NULLIF(TRIM(@Descripcion), ''),
                MarcaProductoID     = @MarcaProductoID,
                CategoriaProductoID = @CategoriaProductoID,
                TipoProductoID      = @TipoProductoID,
                UnidadMedidaID      = @UnidadMedidaID,
                PrecioVenta         = @PrecioVenta,
                ImpuestoID          = @ImpuestoID,
                ExistenciaMinima    = ISNULL(@ExistenciaMinima, 0),
                ExistenciaMaxima    = @ExistenciaMaxima,
                BodegaID            = @BodegaID,
                UbicacionBodega     = TRIM(@UbicacionBodega),
                Estado              = @Estado
            WHERE ProductoID = @ProductoID;
        END

        DECLARE @BodegaAnterior INT;
        SELECT @BodegaAnterior = BodegaID FROM dbo.Productos WHERE ProductoID = @ProductoID;

        IF @BodegaAnterior <> @BodegaID
        BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM dbo.ExistenciasProductos
                WHERE ProductoID = @ProductoID AND BodegaID = @BodegaID
            )
            BEGIN
                INSERT INTO dbo.ExistenciasProductos (ProductoID, BodegaID, ExistenciaActual)
                VALUES (@ProductoID, @BodegaID, 0);
            END
        END

        IF @ProveedorID IS NOT NULL
        BEGIN
            IF EXISTS (
                SELECT 1 FROM dbo.ProductosXProveedores
                WHERE ProductoID = @ProductoID AND ProveedorID = @ProveedorID
            )
            BEGIN
                UPDATE dbo.ProductosXProveedores
                SET PrecioCompra = @PrecioCompra
                WHERE ProductoID = @ProductoID AND ProveedorID = @ProveedorID;
            END
            ELSE
            BEGIN
                INSERT INTO dbo.ProductosXProveedores (ProductoID, ProveedorID, PrecioCompra)
                VALUES (@ProductoID, @ProveedorID, @PrecioCompra);
            END
        END
        ELSE
        BEGIN
            DELETE FROM dbo.ProductosXProveedores WHERE ProductoID = @ProductoID;
        END

        COMMIT TRANSACTION;

        EXEC dbo.sp_Productos_Listar @ProductoID = @ProductoID, @VehiculoID = NULL, @SoloCompatibles = 0, @ProveedorID = NULL;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Productos_CambiarEstado  (#82)

   Activa o desactiva un producto. Al desactivar, deja de
   ofrecerse en ventas y órdenes nuevas pero se conserva en
   documentos históricos (#82, criterio 5).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Productos_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Productos_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_Productos_CambiarEstado
    @ProductoID  INT,
    @NuevoEstado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID)
    BEGIN
        ;THROW 51622, 'El producto no existe.', 1;
    END

    IF @NuevoEstado IS NULL
    BEGIN
        ;THROW 51620, 'El estado no puede ser nulo.', 1;
    END

    IF EXISTS (
        SELECT 1
        FROM dbo.Productos
        WHERE ProductoID = @ProductoID
          AND Estado = @NuevoEstado
    )
    BEGIN
        EXEC dbo.sp_Productos_Listar @ProductoID = @ProductoID, @VehiculoID = NULL, @SoloCompatibles = 0, @ProveedorID = NULL;
        RETURN;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.Productos
        SET Estado = @NuevoEstado
        WHERE ProductoID = @ProductoID;

        COMMIT TRANSACTION;

        EXEC dbo.sp_Productos_Listar @ProductoID = @ProductoID, @VehiculoID = NULL, @SoloCompatibles = 0, @ProveedorID = NULL;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Productos_Eliminar  (#82)

   Elimina el producto solo si no tiene registros históricos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Productos_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Productos_Eliminar;
GO

CREATE PROCEDURE dbo.sp_Productos_Eliminar
    @ProductoID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID)
    BEGIN
        ;THROW 51623, 'El producto no existe.', 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Detalle VARCHAR(400) = (
            SELECT STRING_AGG(asoc.Detalle, ', ')
            FROM (
                SELECT CONCAT(COUNT(*), ' detalle(s) de compra') AS Detalle
                FROM dbo.DetallesCompras
                WHERE ProductoID = @ProductoID
                HAVING COUNT(*) > 0

                UNION ALL

                SELECT CONCAT(COUNT(*), ' detalle(s) de venta')
                FROM dbo.DetallesVentas
                WHERE ProductoID = @ProductoID
                HAVING COUNT(*) > 0

                UNION ALL

                SELECT CONCAT(COUNT(*), ' repuesto(s) en diagnóstico(s)')
                FROM dbo.RepuestosXDiagnosticos
                WHERE ProductoID = @ProductoID
                HAVING COUNT(*) > 0

                UNION ALL

                SELECT CONCAT(COUNT(*), ' repuesto(s) en orden(es) de trabajo')
                FROM dbo.RepuestosXOrdenTrabajo
                WHERE ProductoID = @ProductoID
                HAVING COUNT(*) > 0

                UNION ALL

                SELECT CONCAT(COUNT(*), ' producto(s) en cotización(es)')
                FROM dbo.ProductosXCotizaciones
                WHERE ProductoID = @ProductoID
                HAVING COUNT(*) > 0

                UNION ALL

                SELECT CONCAT(COUNT(*), ' detalle(s) de factura')
                FROM dbo.DetalleProductosXFacturas
                WHERE ProductoID = @ProductoID
                HAVING COUNT(*) > 0

                UNION ALL

                SELECT CONCAT(COUNT(*), ' movimiento(s) de inventario')
                FROM dbo.MovimientosInventario
                WHERE ProductoID = @ProductoID
                HAVING COUNT(*) > 0
            ) AS asoc
        );

        IF @Detalle IS NOT NULL
        BEGIN
            DECLARE @MensajeEnUso VARCHAR(500) =
                CONCAT('No se puede eliminar: el producto está asociado a información histórica. Tiene ', @Detalle, '.');

            THROW 51624, @MensajeEnUso, 1;
        END

        DELETE FROM dbo.ProductosXVehiculosCompatibles WHERE ProductoID = @ProductoID;
        DELETE FROM dbo.ProductosXProveedores          WHERE ProductoID = @ProductoID;
        DELETE FROM dbo.ExistenciasProductos           WHERE ProductoID = @ProductoID;
        DELETE FROM dbo.Productos                      WHERE ProductoID = @ProductoID;

        COMMIT TRANSACTION;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   Permisos adicionales del módulo productos (#82)

   El #83 sembró `productos/consultar` y `productos/modificar`.
   El #82 necesita `productos/registrar` y `productos/desactivar`
   para los endpoints de alta, edición, cambio de estado y
   eliminación del catálogo de productos.
   ------------------------------------------------------------ */

/* Registrar productos */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT 'PRODUCTOS_REGISTRAR', 'productos/registrar', 'Registrar productos y repuestos', 'productos', 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos WHERE Nombre = 'productos/registrar');
GO

/* Desactivar o eliminar productos */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT 'PRODUCTOS_DESACTIVAR', 'productos/desactivar', 'Desactivar o eliminar productos', 'productos', 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos WHERE Nombre = 'productos/desactivar');
GO

/* Asignar a quienes ya tienen inventario/ajustar (mismo criterio del #83) */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, p.PermisoID
FROM dbo.Roles r
CROSS JOIN dbo.Permisos p
WHERE p.Nombre IN ('productos/registrar', 'productos/desactivar')
  AND EXISTS (
      SELECT 1 FROM dbo.PermisosXRoles pr
      INNER JOIN dbo.Permisos pp ON pp.PermisoID = pr.PermisoID
      WHERE pr.RolID = r.RolID AND pp.Nombre = 'inventario/ajustar'
  )
  AND NOT EXISTS (
      SELECT 1 FROM dbo.PermisosXRoles pr2
      WHERE pr2.RolID = r.RolID AND pr2.PermisoID = p.PermisoID
  );
GO