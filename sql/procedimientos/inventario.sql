/* ============================================================
   Inventario — el núcleo de movimientos y existencias
   ============================================================

   **Este archivo lo crea el #70** (consumir repuestos en la orden)
   porque es el primer tiquete que mueve inventario, pero lo que
   hay acá **no es del #70**: es la pieza que el #86, el #87, el
   #88, el #89, el #90, las compras y las ventas van a usar.

   El #70 §2 y el #87 §2 lo dicen con letra: si cada tiquete
   escribe su propio descuento, van a existir varios caminos a
   `ExistenciasProductos` y se van a desincronizar. Así que el
   camino es **uno**:

       sp_MovimientosInventario_Insertar

   Todo lo que mueva existencias pasa por ahí. El #87 —que es el
   dueño de este procedimiento— tiene que **extenderlo, no
   reescribirlo**; lo mismo el #88 (ajustes y daño), el #89
   (traslados) y el #90 (automático).

   ------------------------------------------------------------
   LO QUE LA BASE NO GARANTIZA, Y ACÁ SÍ
   ------------------------------------------------------------

   Medido: **no hay ningún `CHECK`** en `MovimientosInventario` ni
   en `ExistenciasProductos`. La base **no** impide una existencia
   negativa, ni una cantidad negativa, ni un movimiento sin su
   contrapartida. Todo el control es de este procedimiento, y por
   eso el criterio 6 pide que la escritura no tenga otra puerta.

   Tres cosas que son la razón de ser del código de abajo:

   **1. `ExistenciasProductos` no tiene fila para todo par
   (producto, bodega).** La `PK` es `(ProductoID, BodegaID)` y hay
   8 filas para 8 productos en 1 bodega: si entra un producto a una
   bodega donde nunca estuvo, **no hay fila que actualizar**. Un
   `UPDATE` no falla —simplemente no afecta nada— y la existencia se
   queda en cero mientras el movimiento dice que entraron diez. De
   ahí el `MERGE`, y **dentro del candado**.

   **2. Sin `UPDLOCK, HOLDLOCK` hay carrera.** Dos salidas
   simultáneas del mismo producto leen la misma
   `ExistenciaAnterior`, y la segunda sobreescribe a la primera: la
   existencia queda alta y los dos movimientos dicen lo mismo. El
   candado se toma **antes** de calcular.

   **3. El signo lo pone el tipo, no el llamador.** Si el signo
   viniera en la petición, una «compra» podría restar. La cantidad
   siempre es positiva y se valida `> 0`.
   ============================================================ */

/* ------------------------------------------------------------
   Los nueve tipos de movimiento  (#87, criterio 2)

   La tabla estaba **vacía**. Se siembran los nueve del criterio 2
   del #87 —no sólo el que usa el #70— porque el problema real es
   otro: si el #70 siembra «Uso en orden», el #88 «Ajuste +» y el
   #89 «Traslado», el sistema termina con nombres distintos para lo
   mismo y el kardex del #92, que filtra por nombre, no encuentra
   nada.

   **Los ids son fijos, del 1 al 9, por `SET IDENTITY_INSERT`.**
   No es un lujo: la tabla **no tiene columna que diga si el tipo
   suma o resta** —sólo `Nombre` y `Estado`—, así que el signo se
   resuelve por id en `fn_SignoMovimientoInventario`. Con ids
   automáticos, una base sembrada en otro orden invertiría los
   signos en silencio.

   **Petición de esquema abierta**: `TiposMovimientosInventario`
   necesita una columna `Naturaleza char(1)` (`'E'`/`'S'`). El día
   que llegue, la función de abajo la lee y los ids dejan de
   importar.

   Idempotente por nombre: la semilla se corre más de una vez.
   ------------------------------------------------------------ */
IF NOT EXISTS (SELECT 1 FROM dbo.TiposMovimientosInventario)
BEGIN
    SET IDENTITY_INSERT dbo.TiposMovimientosInventario ON;

    INSERT INTO dbo.TiposMovimientosInventario (TipoMovInventarioID, Nombre, Estado)
    VALUES (1, 'Compra', 1),
           (2, 'Venta', 1),
           (3, 'Uso en orden de trabajo', 1),
           (4, N'Devolución de cliente', 1),
           (5, N'Devolución a proveedor', 1),
           (6, 'Ajuste positivo', 1),
           (7, 'Ajuste negativo', 1),
           (8, N'Producto dañado', 1),
           (9, 'Traslado entre bodegas', 1);

    SET IDENTITY_INSERT dbo.TiposMovimientosInventario OFF;
END
ELSE
BEGIN
    /*
     * Si ya había filas, se completan **por nombre** las que falten, sin tocar los ids existentes:
     * forzar `IDENTITY_INSERT` sobre una tabla que ya tiene datos podría chocar con un id ocupado.
     */
    INSERT INTO dbo.TiposMovimientosInventario (Nombre, Estado)
    SELECT t.Nombre, 1
    FROM (VALUES ('Compra'), ('Venta'), ('Uso en orden de trabajo'), (N'Devolución de cliente'),
                 (N'Devolución a proveedor'), ('Ajuste positivo'), ('Ajuste negativo'),
                 (N'Producto dañado'), ('Traslado entre bodegas')) AS t(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposMovimientosInventario x WHERE LOWER(x.Nombre) = LOWER(t.Nombre));
END
GO

/* ------------------------------------------------------------
   fn_SignoMovimientoInventario  (#87, §2.a)

   **El único lugar del proyecto que traduce tipo → signo.**

   El #88, el #89, el #90, las compras y las ventas lo van a usar.
   Si cada uno copiara el `CASE`, el día que cambie un id se
   rompen cinco tiquetes y ninguno avisa.

   Devuelve `+1` (entrada), `-1` (salida) o `0` —el traslado, que
   toca **dos** bodegas y por eso no se resuelve con un signo:
   es el #89, con sus dos movimientos—.

   El `NULL` de un tipo desconocido también sale `0`, y el
   procedimiento lo rechaza: mejor negarse que adivinar el signo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.fn_SignoMovimientoInventario', 'FN') IS NOT NULL
    DROP FUNCTION dbo.fn_SignoMovimientoInventario;
GO

CREATE FUNCTION dbo.fn_SignoMovimientoInventario(@TipoMovInventarioID INT)
RETURNS SMALLINT
AS
BEGIN
    RETURN CASE @TipoMovInventarioID
               WHEN 1 THEN  1   /* Compra                  */
               WHEN 2 THEN -1   /* Venta                   */
               WHEN 3 THEN -1   /* Uso en orden de trabajo */
               WHEN 4 THEN  1   /* Devolución de cliente   */
               WHEN 5 THEN -1   /* Devolución a proveedor  */
               WHEN 6 THEN  1   /* Ajuste positivo         */
               WHEN 7 THEN -1   /* Ajuste negativo         */
               WHEN 8 THEN -1   /* Producto dañado         */
               ELSE 0           /* Traslado (#89) o tipo desconocido */
           END;
END;
GO

/* ------------------------------------------------------------
   sp_MovimientosInventario_Insertar
     (#87 criterios 1, 3 y 4 — usado por el #70)

   **El único procedimiento que escribe `ExistenciasProductos`.**

   ------------------------------------------------------------
   EL PATRÓN DE TRANSACCIÓN ANIDADA — leer antes de tocar
   ------------------------------------------------------------

   Este procedimiento lo llaman **otros procedimientos** que ya
   abrieron su propia transacción: el consumo del #70, los ajustes
   del #88, los dos movimientos del traslado del #89, la compra y
   la venta del #90.

   En SQL Server las transacciones anidadas **no son
   independientes**: `@@TRANCOUNT` se incrementa, pero un
   `ROLLBACK` interno **deshace todo, incluida la externa**, y un
   `COMMIT` interno **no confirma nada**. Escribirlo mal rompe
   exactamente lo que el criterio 3 del #70 y el criterio 4 del #90
   piden.

   El patrón, y está escrito **una sola vez acá**:

     - `@Propia = 1` sólo si `@@TRANCOUNT = 0` al entrar;
     - se abre transacción **sólo** en ese caso;
     - se hace `COMMIT` **sólo** si la abrió este procedimiento;
     - ante un error, se hace `ROLLBACK` **sólo** si la abrió éste;
       si la abrió el llamador, se **relanza** y el llamador
       decide. Así el `ROLLBACK` completo del #70 y del #90 sigue
       siendo posible.

   Con `SET XACT_ABORT ON` un error de motor aborta y deshace la
   transacción completa igual, que es justamente lo que el criterio
   3 quiere; el `TRY/CATCH` está para los `THROW` propios y para no
   dejar una transacción abierta.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MovimientosInventario_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MovimientosInventario_Insertar;
GO

CREATE PROCEDURE dbo.sp_MovimientosInventario_Insertar
    @ProductoID          INT,
    @BodegaID            INT,
    @TipoMovInventarioID INT,
    /** Siempre **positiva**: el signo lo pone el tipo (§2.e del #87). */
    @Cantidad            DECIMAL(9, 2),
    @UsuarioID           INT,
    @DocumentoReferencia VARCHAR(50)  = NULL,
    @Observaciones       VARCHAR(300) = NULL,
    /**
     * `1` **sólo** cuando la API comprobó que el usuario tiene `inventario/autorizar-negativo`.
     * Nunca se copia de la petición sin comprobar: si el front manda la marca y la API la pasa tal
     * cual, el control no existe.
     */
    @PermiteNegativo     BIT          = 0,
    /** Para que el llamador sepa qué escribió sin volver a leer. */
    @MovInventarioID     INT          = NULL OUTPUT,
    @ExistenciaAnterior  DECIMAL(9,2) = NULL OUTPUT,
    @ExistenciaPosterior DECIMAL(9,2) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Observaciones       = NULLIF(LTRIM(RTRIM(ISNULL(@Observaciones, ''))), '');
    SET @DocumentoReferencia = NULLIF(LTRIM(RTRIM(ISNULL(@DocumentoReferencia, ''))), '');

    /* §2.e del #87: la cantidad siempre positiva, o un «ajuste positivo» de -5 sería una salida oculta. */
    IF ISNULL(@Cantidad, 0) <= 0
    BEGIN
        THROW 51101, 'La cantidad del movimiento debe ser mayor que cero.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID AND Estado = 1)
    BEGIN
        THROW 51102, 'El producto seleccionado no existe o está inactivo.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Bodegas WHERE BodegaID = @BodegaID)
    BEGIN
        THROW 51103, 'La bodega indicada no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.TiposMovimientosInventario WHERE TipoMovInventarioID = @TipoMovInventarioID AND Estado = 1)
    BEGIN
        THROW 51104, 'El tipo de movimiento indicado no existe o está inactivo.', 1;
    END

    DECLARE @Signo SMALLINT = dbo.fn_SignoMovimientoInventario(@TipoMovInventarioID);

    /*
     * §2.d del #87: el traslado toca **dos** bodegas y por lo tanto son **dos** movimientos. Acá se
     * rechaza en vez de registrar medio traslado, igual que el #71 rechaza `'Entregada'` en su endpoint
     * genérico. El #89 es el que lo hace bien.
     */
    IF @Signo = 0
    BEGIN
        THROW 51105, 'Para un traslado entre bodegas use la acción de traslado.', 1;
    END

    DECLARE @Propia BIT = CASE WHEN @@TRANCOUNT = 0 THEN 1 ELSE 0 END;

    BEGIN TRY
        IF @Propia = 1
        BEGIN
            BEGIN TRANSACTION;
        END

        /*
         * §2.b del #87, las dos mitades del mismo problema:
         *
         *   - `UPDLOCK, HOLDLOCK` **antes de calcular**, o dos salidas simultáneas leen la misma
         *     existencia anterior y una se pierde;
         *   - `ISNULL(..., 0)` porque **la fila puede no existir**: producto nuevo en una bodega. En ese
         *     caso la existencia anterior es `0`, no `NULL` — es trazabilidad, no un dato faltante.
         */
        SET @ExistenciaAnterior = ISNULL((
            SELECT ex.ExistenciaActual
            FROM dbo.ExistenciasProductos ex WITH (UPDLOCK, HOLDLOCK)
            WHERE ex.ProductoID = @ProductoID AND ex.BodegaID = @BodegaID), 0);

        SET @ExistenciaPosterior = @ExistenciaAnterior + (@Signo * @Cantidad);

        /*
         * Criterio 4 del #87 y criterio 2 del #70, con sus literales. La autorización **no evita el
         * registro**: si se permite, el movimiento queda igual y con su observación, porque una
         * existencia negativa es una anomalía que alguien va a tener que explicar.
         */
        IF @ExistenciaPosterior < 0 AND ISNULL(@PermiteNegativo, 0) = 0
        BEGIN
            THROW 51106, 'La operación dejaría la existencia en negativo.', 1;
        END

        /*
         * **`MERGE` y no `UPDATE`** (§2.b del #87): sin esto, el producto que nunca estuvo en la bodega
         * no tiene fila, el `UPDATE` no afecta nada **y no falla**, y la existencia se queda en cero
         * mientras el movimiento dice que entraron diez. Es el defecto más probable del módulo.
         *
         * Va **dentro del candado** que se tomó arriba: si se tomara después, dos altas simultáneas del
         * mismo par podrían intentar insertar las dos.
         */
        MERGE dbo.ExistenciasProductos AS destino
        USING (SELECT @ProductoID AS ProductoID, @BodegaID AS BodegaID) AS origen
            ON destino.ProductoID = origen.ProductoID AND destino.BodegaID = origen.BodegaID
        WHEN MATCHED THEN
            UPDATE SET ExistenciaActual = @ExistenciaPosterior
        WHEN NOT MATCHED THEN
            INSERT (ProductoID, BodegaID, ExistenciaActual)
            VALUES (@ProductoID, @BodegaID, @ExistenciaPosterior);

        /* Criterio 1: los once datos, con anterior y posterior **siempre** llenas. */
        INSERT INTO dbo.MovimientosInventario
            (ProductoID, BodegaID, TipoMovInventarioID, Cantidad, FechaHora, UsuarioID,
             DocumentoReferencia, ExistenciaAnterior, ExistenciaPosterior, Observaciones)
        VALUES
            (@ProductoID, @BodegaID, @TipoMovInventarioID, @Cantidad, SYSUTCDATETIME(), @UsuarioID,
             @DocumentoReferencia, @ExistenciaAnterior, @ExistenciaPosterior, @Observaciones);

        SET @MovInventarioID = CAST(SCOPE_IDENTITY() AS INT);

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END
    END TRY
    BEGIN CATCH
        /*
         * `ROLLBACK` **sólo si la transacción es de este procedimiento**. Si la abrió el llamador —el
         * consumo del #70, el ajuste del #88, el traslado del #89—, deshacerla acá le arrebataría el
         * control y su propio `ROLLBACK` fallaría después. Se relanza y el llamador decide.
         */
        IF @Propia = 1 AND @@TRANCOUNT > 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        /* El `;` de arriba no es decorativo: `THROW` sin argumentos exige que la sentencia anterior esté terminada. */
        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_ExistenciasProductos_ObtenerDisponible  (#70)

   La existencia **sumada entre bodegas**, con el mismo criterio
   que el #55 y el #68: decir «hay 4» cuando hay 3 en una bodega y
   1 en otra es cierto; elegir una escondería el resto.

   Devuelve además el mínimo, que es lo que el criterio 5 del #70
   necesita comparar.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ExistenciasProductos_ObtenerDisponible', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ExistenciasProductos_ObtenerDisponible;
GO

CREATE PROCEDURE dbo.sp_ExistenciasProductos_ObtenerDisponible
    @ProductoID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        p.ProductoID,
        p.Nombre,
        p.ExistenciaMinima,
        p.BodegaID,
        Disponible = ISNULL((SELECT SUM(ex.ExistenciaActual) FROM dbo.ExistenciasProductos ex
                             WHERE ex.ProductoID = p.ProductoID), 0)
    FROM dbo.Productos p
    WHERE p.ProductoID = @ProductoID;
END;
GO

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
