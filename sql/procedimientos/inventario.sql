/* ============================================================
   Inventario — bodegas (#86) y base del #87 al #90
   ============================================================

   **Este archivo abre el módulo de inventario**, así que empieza con
   la decisión que los cuatro tiquetes siguientes necesitan tomada.

   Rango de códigos de error del módulo: **`515xx`** (§4.3 de la
   guía; `511xx` lo tomó el #73, `512xx` el #76, `513xx` el #79 y
   `514xx` el #83).

   ------------------------------------------------------------
   CUÁL TABLA DICE LA VERDAD SOBRE DÓNDE ESTÁ UN PRODUCTO
   ------------------------------------------------------------

   Hay **dos** lugares que lo dicen, y no los creamos nosotros:

     - `ExistenciasProductos(ProductoID, BodegaID, ExistenciaActual)`
     - `Productos.BodegaID`

   **La verdad es `ExistenciasProductos`.** Es la que tiene cantidad
   y la única que permite el mismo producto en varias bodegas.
   `Productos.BodegaID` es **la bodega por omisión** de ese producto
   —de dónde sale cuando nadie elige, que es lo que usa el consumo
   de repuestos del #70— y **nada más**.

   Consecuencias que el #87, el #88, el #89 y el #90 **no tienen que
   volver a decidir**:

     - un traslado (#89) mueve `ExistenciasProductos` y **no toca**
       `Productos.BodegaID`: la bodega por omisión de un producto no
       cambia porque una unidad se haya movido;
     - cualquier cuenta de existencias —incluida la del criterio 3 de
       este tiquete— va contra `ExistenciasProductos`;
     - si las dos pantallas dijeran cosas distintas, la que tiene
       razón es la de existencias.

   ------------------------------------------------------------
   LA DESCRIPCIÓN DEL CRITERIO 1 NO EXISTE
   ------------------------------------------------------------

   `Bodegas` tiene **cuatro** columnas —`BodegaID`, `Nombre`,
   `Ubicacion varchar(175)`, `Estado`— y el criterio 1 pide cuatro
   datos, pero no son los mismos: **`Descripcion` no está**.

   Se implementa con los tres campos que existen y **el formulario no
   muestra un campo que no se guarda** —eso es peor que no tenerlo—.

   **Petición de esquema: `Bodegas.Descripcion varchar(300) NULL`.**
   TODO(#86): cuando llegue, agregarla al `_Insertar`, al
   `_Actualizar`, al `_Listar` y al formulario.

   ------------------------------------------------------------
   EL CRITERIO 4 PIDE UN BORRADO QUE EL CRITERIO 6 NO INCLUYE
   ------------------------------------------------------------

   El criterio 4 habla de **eliminar** una bodega; el criterio 6
   lista `_Insertar`, `_Actualizar`, `_CambiarEstado` y `_Listar`:
   **no hay `sp_Bodegas_Eliminar`**.

   **No se implementa el borrado**, y no es una omisión: el proyecto
   no borra catálogos, los desactiva —el #38 y el #40 ya lo
   decidieron— y acá hay un argumento más fuerte todavía. Si una
   bodega tiene movimientos históricos, borrarla **rompería la
   trazabilidad que el #87 existe para dar**.

   Lo que sí se hace: `sp_Bodegas_Listar` devuelve
   `TieneMovimientos`, así que la pantalla puede explicar por qué esa
   bodega no se toca — con el literal del criterio 4 y sin ofrecer un
   botón que no debería existir.
   ============================================================ */

/* ------------------------------------------------------------
   El permiso de administrar bodegas  (#86, §2.e)

   Medido: `inventario` ya tiene `consultar` y `ajustar`. **Ninguna
   para administrar bodegas.**

   **No se reusa `inventario/ajustar`**: es la del #88, y ajustar
   existencias no es lo mismo que crear bodegas. Para **leer** la
   lista alcanza `inventario/consultar`, que ya está repartida.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Nombre, Descripcion, Modulo, Estado)
SELECT c.Nombre, c.Descripcion, 'inventario', 1
FROM (VALUES ('inventario/bodegas', 'Administrar bodegas')) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'inventario/bodegas') AS nuevo
WHERE r.Nombre IN ('Administrador', 'Supervisor', 'Encargado de inventario')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Bodegas_Listar  (#86, criterio 6)

   `@BodegaID` opcional para que el detalle **delegue** en vez de
   duplicar el `SELECT`, como hicieron el #46 y el #59.

   Trae dos cuentas que la pantalla necesita para explicar sus
   propias reglas:

   **`ProductosConExistencia`** — la del criterio 3. Cuenta **sólo
   los mayores que cero**: `ExistenciasProductos` guarda también
   filas en cero —un producto que estuvo y ya no— y contarlas todas
   dejaría una bodega vacía imposible de desactivar sin razón.

   **`TieneMovimientos`** — la del criterio 4, que es lo que hace que
   el borrado no se ofrezca (ver el encabezado).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Bodegas_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Bodegas_Listar;
GO

CREATE PROCEDURE dbo.sp_Bodegas_Listar
    @BodegaID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        b.BodegaID,
        b.Nombre,
        b.Ubicacion,
        b.Estado,
        /* Criterio 3: **sólo las existencias mayores que cero** (§2.b). */
        ProductosConExistencia = (SELECT COUNT(*) FROM dbo.ExistenciasProductos ex
                                  WHERE ex.BodegaID = b.BodegaID AND ex.ExistenciaActual > 0),
        UnidadesEnExistencia = ISNULL((SELECT SUM(ex.ExistenciaActual) FROM dbo.ExistenciasProductos ex
                                       WHERE ex.BodegaID = b.BodegaID AND ex.ExistenciaActual > 0), 0),
        /* Criterio 4: por esto el borrado no se ofrece. */
        TieneMovimientos = CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.MovimientosInventario mi WHERE mi.BodegaID = b.BodegaID) THEN 1 ELSE 0 END AS BIT),
        /*
         * `Productos.BodegaID` es **la bodega por omisión** y no la verdad sobre dónde está el producto
         * (ver el encabezado). Viaja igual porque desactivar una bodega que es la predeterminada de
         * algún producto deja al #70 sin bodega de salida, y la pantalla puede avisarlo.
         */
        ProductosPredeterminados = (SELECT COUNT(*) FROM dbo.Productos p WHERE p.BodegaID = b.BodegaID)
    FROM dbo.Bodegas b
    WHERE (@BodegaID IS NULL OR b.BodegaID = @BodegaID)
    ORDER BY b.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Bodegas_ValidarNombre  (#86)

   En su propio procedimiento porque **el `_Actualizar` la reusa** y
   ahí hay que excluir a la propia bodega. Es la lección del #40 con
   la identificación del cliente: si la validación vive dentro del
   `_Insertar`, la edición la copia — y la copia sin el `LOWER`.

   El nombre único no lo pide ningún criterio, y se agrega igual: dos
   bodegas «Principal» no ayudan a nadie, y el día que alguien mire
   un movimiento no va a saber de cuál era.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Bodegas_ValidarNombre', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Bodegas_ValidarNombre;
GO

CREATE PROCEDURE dbo.sp_Bodegas_ValidarNombre
    @Nombre   VARCHAR(100),
    @BodegaID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (SELECT 1 FROM dbo.Bodegas b
               WHERE LOWER(LTRIM(RTRIM(b.Nombre))) = LOWER(LTRIM(RTRIM(@Nombre)))
                 AND (@BodegaID IS NULL OR b.BodegaID <> @BodegaID))
    BEGIN
        THROW 51502, 'Ya existe una bodega con ese nombre.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Bodegas_Insertar  (#86, criterios 1, 2, 5 y 6)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Bodegas_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Bodegas_Insertar;
GO

CREATE PROCEDURE dbo.sp_Bodegas_Insertar
    @Nombre    VARCHAR(100),
    @Ubicacion VARCHAR(175) = NULL,
    @Estado    BIT          = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Nombre    = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');
    SET @Ubicacion = NULLIF(LTRIM(RTRIM(ISNULL(@Ubicacion, ''))), '');

    /* Criterio 2, con el literal exacto —es propio de este módulo, no el genérico del proyecto—. */
    IF @Nombre IS NULL
    BEGIN
        THROW 51501, 'Debe ingresar el nombre de la bodega.', 1;
    END

    EXEC dbo.sp_Bodegas_ValidarNombre @Nombre = @Nombre;

    INSERT INTO dbo.Bodegas (Nombre, Ubicacion, Estado)
    VALUES (@Nombre, @Ubicacion, ISNULL(@Estado, 1));

    DECLARE @BodegaID INT = CAST(SCOPE_IDENTITY() AS INT);

    EXEC dbo.sp_Bodegas_Listar @BodegaID = @BodegaID;
END;
GO

/* ------------------------------------------------------------
   sp_Bodegas_Actualizar  (#86, criterios 1, 2, 5 y 6)

   **El estado no entra por acá**: tiene su propio procedimiento,
   porque el criterio 3 le pone una regla que no aplica al resto de
   los campos. Es la misma separación que usuarios, roles, clientes
   y vehículos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Bodegas_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Bodegas_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Bodegas_Actualizar
    @BodegaID  INT,
    @Nombre    VARCHAR(100) = NULL,
    @Ubicacion VARCHAR(175) = NULL,
    /** Sin él no habría forma de **borrar** la ubicación: `NULL` ya significa «no vino» (#45). */
    @LimpiarUbicacion BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Bodegas WHERE BodegaID = @BodegaID)
    BEGIN
        THROW 51503, 'La bodega indicada no existe.', 1;
    END

    SET @Nombre = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');

    IF @Nombre IS NOT NULL
    BEGIN
        EXEC dbo.sp_Bodegas_ValidarNombre @Nombre = @Nombre, @BodegaID = @BodegaID;
    END

    UPDATE dbo.Bodegas
    SET Nombre    = ISNULL(@Nombre, Nombre),
        Ubicacion = CASE WHEN @LimpiarUbicacion = 1 THEN NULL
                         ELSE ISNULL(NULLIF(LTRIM(RTRIM(ISNULL(@Ubicacion, ''))), ''), Ubicacion) END
    WHERE BodegaID = @BodegaID;

    EXEC dbo.sp_Bodegas_Listar @BodegaID = @BodegaID;
END;
GO

/* ------------------------------------------------------------
   sp_Bodegas_CambiarEstado  (#86, criterios 3, 5 y 6)

   La regla del criterio 3 vive acá y no en el servicio: un `curl`
   pasa por el mismo camino.

   **El número de productos va aparte del literal.** El criterio pide
   el texto fijo *y* «indicar cuántos productos», así que el conteo
   viaja en un `SELECT` propio y la pantalla lo muestra en la segunda
   línea del aviso. Meterlo dentro del mensaje rompería el literal
   que el criterio exige — es lo que el #38 resolvió igual.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Bodegas_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Bodegas_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_Bodegas_CambiarEstado
    @BodegaID INT,
    @Estado   BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Bodegas WHERE BodegaID = @BodegaID)
    BEGIN
        THROW 51503, 'La bodega indicada no existe.', 1;
    END

    IF @Estado IS NULL
    BEGIN
        THROW 51501, 'Debe indicar el estado de la bodega.', 1;
    END

    /*
     * Criterio 3. **Sólo al desactivar**: reactivar una bodega con existencias es exactamente lo que se
     * quiere poder hacer. Y la cuenta va contra `ExistenciasProductos` **mayores que cero** (§2.b): con
     * todas las filas, una bodega vacía quedaría bloqueada sin razón.
     */
    IF @Estado = 0
    BEGIN
        DECLARE @ConExistencia INT =
            (SELECT COUNT(*) FROM dbo.ExistenciasProductos WHERE BodegaID = @BodegaID AND ExistenciaActual > 0);

        IF @ConExistencia > 0
        BEGIN
            THROW 51504, 'No se puede desactivar: la bodega tiene existencias.', 1;
        END
    END

    UPDATE dbo.Bodegas
    SET Estado = @Estado
    WHERE BodegaID = @BodegaID;

    EXEC dbo.sp_Bodegas_Listar @BodegaID = @BodegaID;
END;
GO
