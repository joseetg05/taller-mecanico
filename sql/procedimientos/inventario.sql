/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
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
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'inventario', 1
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

/* ============================================================
   Movimientos de inventario — #87
   ============================================================

   **Es el corazón del inventario.** Todo lo demás —los ajustes del
   #88, los traslados del #89, la actualización automática del #90 y
   el consumo de repuestos del #70— **termina llamando a
   `sp_MovimientosInventario_Insertar`**. Si acá la existencia y el
   movimiento se pueden desincronizar, todo el módulo miente.

   Y por eso el bloque que sigue **ya existía**: el #70 lo escribió
   —el consumo de repuestos de la orden no podía esperar a este
   tiquete— con el candado, el `MERGE` y el patrón de transacción
   anidada resueltos. Acá se **conserva tal cual**, renumerado al
   rango del módulo (`515xx`), y se le agrega lo que el #87 pide y
   el #70 no necesitaba: **la lectura con filtros**.

   Repetir el procedimiento en vez de reusarlo habría dejado dos
   caminos a `ExistenciasProductos`, que es exactamente lo que este
   tiquete existe para evitar.

   Recordatorio de la decisión del #86, que sigue valiendo:
   **`ExistenciasProductos` es la verdad** sobre dónde está un
   producto; `Productos.BodegaID` es su bodega por omisión.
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

   La columna `Factor smallint` (-1/0/1) ya existe en el esquema
   oficial: reemplaza la petición que este comentario pedía antes.
   La función de abajo sigue resolviendo por id porque ya estaba
   escrita y probada así, pero el signo real vive en `Factor`.

   Idempotente por nombre: la semilla se corre más de una vez.
   ------------------------------------------------------------ */
IF NOT EXISTS (SELECT 1 FROM dbo.TiposMovimientosInventario)
BEGIN
    SET IDENTITY_INSERT dbo.TiposMovimientosInventario ON;

    INSERT INTO dbo.TiposMovimientosInventario (TipoMovInventarioID, Codigo, Nombre, Factor, Estado)
    VALUES (1, 'COMPRA', 'Compra', 1, 1),
           (2, 'VENTA', 'Venta', -1, 1),
           (3, 'USO_OT', 'Uso en orden de trabajo', -1, 1),
           (4, 'DEV_CLIENTE', N'Devolución de cliente', 1, 1),
           (5, 'DEV_PROVEEDOR', N'Devolución a proveedor', -1, 1),
           (6, 'AJUSTE_POS', 'Ajuste positivo', 1, 1),
           (7, 'AJUSTE_NEG', 'Ajuste negativo', -1, 1),
           (8, 'DANADO', N'Producto dañado', -1, 1),
           (9, 'TRASLADO', 'Traslado entre bodegas', 0, 1);

    SET IDENTITY_INSERT dbo.TiposMovimientosInventario OFF;
END
ELSE
BEGIN
    /*
     * Si ya había filas, se completan **por nombre** las que falten, sin tocar los ids existentes:
     * forzar `IDENTITY_INSERT` sobre una tabla que ya tiene datos podría chocar con un id ocupado.
     */
    INSERT INTO dbo.TiposMovimientosInventario (Codigo, Nombre, Factor, Estado)
    SELECT t.Codigo, t.Nombre, t.Factor, 1
    FROM (VALUES ('COMPRA', 'Compra', 1), ('VENTA', 'Venta', -1), ('USO_OT', 'Uso en orden de trabajo', -1),
                 ('DEV_CLIENTE', N'Devolución de cliente', 1), ('DEV_PROVEEDOR', N'Devolución a proveedor', -1),
                 ('AJUSTE_POS', 'Ajuste positivo', 1), ('AJUSTE_NEG', 'Ajuste negativo', -1),
                 ('DANADO', N'Producto dañado', -1), ('TRASLADO', 'Traslado entre bodegas', 0)) AS t(Codigo, Nombre, Factor)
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
    /**
     * §2.d del #88 — **el mensaje del negativo lo elige quien llama.**
     *
     * El criterio 4 del #87 dice «La operación dejaría la existencia en negativo.» y el criterio 5 del
     * #88 «El ajuste supera la existencia disponible.»: **es la misma validación con dos textos**. En vez
     * de escribir tres validaciones paralelas que se van a desincronizar, el literal viaja: el ajuste
     * manda el suyo, el consumo del #70 el suyo y el traslado del #89 el del criterio 3 de ese tiquete.
     */
    @MensajeNegativo     VARCHAR(200) = NULL,
    /**
     * #93 — **el motivo de la excepción.** Obligatorio cuando `@PermiteNegativo = 1` **y** la operación
     * deja realmente la existencia por debajo de cero; en cualquier otro caso se ignora.
     *
     * Va en `_Insertar` y no en cada llamador porque éste es el único que escribe existencias: acá
     * cierra los cuatro caminos de una vez y ninguno puede olvidarse de pedirlo.
     */
    @MotivoAutorizacion  VARCHAR(300) = NULL,
    /**
     * §2.c del #89 — **el único caso en que el signo no lo pone el tipo.**
     *
     * El traslado usa **un solo tipo** para sus **dos** filas —una salida del origen y una entrada al
     * destino—, así que `fn_SignoMovimientoInventario` no puede resolverlo: devuelve `0` a propósito. El
     * traslado manda `-1` para la salida y `+1` para la entrada.
     *
     * **Sólo `sp_MovimientosInventario_Trasladar` lo usa.** Cualquier otro llamador tiene que dejarlo en
     * `NULL`: con el signo forzado desde la API, una compra podría restar, que es exactamente lo que la
     * regla del signo-por-tipo evita.
     */
    @SignoForzado        SMALLINT     = NULL,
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
        THROW 51511, 'La cantidad del movimiento debe ser mayor que cero.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID AND Estado = 1)
    BEGIN
        THROW 51512, 'El producto seleccionado no existe o está inactivo.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Bodegas WHERE BodegaID = @BodegaID)
    BEGIN
        THROW 51513, 'La bodega indicada no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.TiposMovimientosInventario WHERE TipoMovInventarioID = @TipoMovInventarioID AND Estado = 1)
    BEGIN
        THROW 51514, 'El tipo de movimiento indicado no existe o está inactivo.', 1;
    END

    DECLARE @Signo SMALLINT = ISNULL(@SignoForzado, dbo.fn_SignoMovimientoInventario(@TipoMovInventarioID));

    /*
     * §2.d del #87: el traslado toca **dos** bodegas y por lo tanto son **dos** movimientos. Acá se
     * rechaza en vez de registrar medio traslado, igual que el #71 rechaza `'Entregada'` en su endpoint
     * genérico. El #89 es el que lo hace bien, y **es el único que llega con `@SignoForzado`**: por eso
     * el rechazo mira el signo resuelto y no el tipo.
     */
    IF @Signo = 0
    BEGIN
        THROW 51515, 'Para un traslado entre bodegas use la acción de traslado.', 1;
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
            /* El literal por omisión es el del criterio 4 del #87; el llamador puede cambiarlo (§2.d del #88). */
            DECLARE @Literal VARCHAR(200) = ISNULL(NULLIF(LTRIM(RTRIM(ISNULL(@MensajeNegativo, ''))), ''), 'La operación dejaría la existencia en negativo.');

            THROW 51516, @Literal, 1;
        END

        /*
         * ------------------------------------------------------------
         * #93 — LA AUTORIZACIÓN NO PASA MÁS EN SILENCIO
         * ------------------------------------------------------------
         *
         * Hasta el #93, `@PermiteNegativo = 1` alcanzaba por sí solo: quien tenía el permiso dejaba la
         * existencia en negativo **sin explicar por qué**, y en la bitácora se veía un consumo normal.
         *
         * La validación va **acá y no en cada llamador** a propósito. `_Insertar` es el único que
         * escribe existencias, así que exigir el motivo en este punto cierra **todos** los caminos de
         * una vez —el consumo del #70, el ajuste y la baja del #88, y el endpoint nuevo del #93—. Puesta
         * en los llamadores habría que acordarse en cada uno que se agregue, y el que se olvide vuelve a
         * autorizar en silencio.
         *
         * Se exige **sólo cuando la existencia queda realmente negativa**: pedir motivo a una operación
         * autorizada que no llegó a usar la autorización sería pedirlo casi siempre y sin razón.
         */
        IF @ExistenciaPosterior < 0 AND ISNULL(@PermiteNegativo, 0) = 1
        BEGIN
            SET @MotivoAutorizacion = NULLIF(LTRIM(RTRIM(ISNULL(@MotivoAutorizacion, ''))), '');

            IF @MotivoAutorizacion IS NULL
            BEGIN
                THROW 51517, 'Debe indicar el motivo de la autorización de existencia negativa.', 1;
            END

            /*
             * El motivo queda **en el movimiento**, no sólo en la bitácora: `MovimientosInventario` es
             * lo que mira quien audita el inventario, y la observación propia del llamador —«Consumo de
             * repuestos de la orden»— no dice nada de la excepción. Se antepone para que se lea primero
             * y se recorta a la columna, que es `varchar(300)` (§11.7).
             */
            SET @Observaciones = LEFT(
                CONCAT('Existencia negativa autorizada. Motivo: ', @MotivoAutorizacion,
                       ' (déficit real: ', CAST(@ExistenciaPosterior AS VARCHAR(20)), ')',
                       CASE WHEN @Observaciones IS NULL THEN '' ELSE CONCAT(' | ', @Observaciones) END),
                300);

            /*
             * **Topa en 0 acá, no antes.** El esquema oficial exige `>= 0` en **las dos** tablas que
             * este procedimiento escribe —`CH_ExistenciasProductos_ExistenciaActual` y
             * `CH_MovimientosInventario_Existencias`— desde el primer commit del schema; no es un
             * `CHECK` que este proyecto pueda relajar (§4.2: "la base manda"). Escribir el valor
             * negativo real revienta con un 547 crudo **incluso ya autorizado con motivo**: es el
             * defecto que encontró el #93 al verificar la autorización de punta a punta, no un caso
             * hipotético. El déficit real queda igual, sólo que en la observación (arriba) en vez de
             * en la columna — y sigue siendo reconstruible como `ExistenciaAnterior - Cantidad` para
             * quien audite el movimiento.
             */
            SET @ExistenciaPosterior = 0;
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

        /*
         * ------------------------------------------------------------
         * La alerta de existencia mínima  (#90, criterio 5)
         * ------------------------------------------------------------
         *
         * *«En la misma operación»* dice el criterio, así que va acá y no en un proceso aparte. Pero es
         * **best-effort**, no transaccional: que una alerta no se pueda escribir **no debe tumbar un
         * consumo de repuestos**. De ahí el `TRY/CATCH` propio que se come el error — es lo contrario de
         * la bitácora del #88, y la razón es la regla del §7.3 de la guía: el dato de la existencia ya
         * quedó guardado en otro lado.
         *
         * Tres decisiones que se ven raras si no están escritas (§2.d del #90):
         *
         * **1. Se compara contra la suma de todas las bodegas**, no contra la de la bodega del
         * movimiento. `Productos.ExistenciaMinima` es **una sola por producto** mientras la existencia
         * vive por bodega: mirando una sola, un producto repartido en dos alertaría sin motivo.
         *
         * **2. Sólo cuando cruza.** Si el total ya estaba en o por debajo del mínimo antes de este
         * movimiento, no se genera otra alerta — o el buzón se llena de la misma en cada salida.
         *
         * **3. Una notificación por usuario con `inventario/consultar`.** `UsuarioDestinoID` es una sola
         * columna, así que no hay notificación «por rol»: la alerta de inventario no es de nadie en
         * particular, así que le llega a todos los que pueden mirar el inventario.
         */
        BEGIN TRY
            DECLARE @Minimo DECIMAL(9, 2) = (SELECT ExistenciaMinima FROM dbo.Productos WHERE ProductoID = @ProductoID);

            IF ISNULL(@Minimo, 0) > 0
            BEGIN
                DECLARE @TotalPosterior DECIMAL(9, 2) =
                    ISNULL((SELECT SUM(ex.ExistenciaActual) FROM dbo.ExistenciasProductos ex WHERE ex.ProductoID = @ProductoID), 0);

                /* El total de antes: el actual menos lo que este movimiento acaba de mover. */
                DECLARE @TotalAnterior DECIMAL(9, 2) = @TotalPosterior - (@Signo * @Cantidad);

                IF @TotalPosterior <= @Minimo AND @TotalAnterior > @Minimo
                BEGIN
                    DECLARE @TipoAlerta INT =
                        (SELECT TOP 1 TipoNotificacionID FROM dbo.TiposNotificaciones
                         WHERE LOWER(Nombre) = N'existencia mínima' AND Estado = 1
                         ORDER BY TipoNotificacionID);

                    IF @TipoAlerta IS NOT NULL
                    BEGIN
                        DECLARE @Mensaje VARCHAR(400) =
                            CONCAT('El producto ', (SELECT Nombre FROM dbo.Productos WHERE ProductoID = @ProductoID),
                                   ' quedó en ', CAST(@TotalPosterior AS VARCHAR(20)),
                                   ', en o por debajo de su existencia mínima (', CAST(@Minimo AS VARCHAR(20)), ').');

                        /*
                         * #118 — **acá había un `INSERT` directo a `Notificaciones`.**
                         *
                         * Lo reemplaza la llamada al escritor único, en `notificaciones.sql`. Con dos
                         * módulos escribiendo la misma tabla se repetía la historia de
                         * `ExistenciasProductos`, que necesitó tres tiquetes para volver a tener uno.
                         *
                         * El comportamiento no cambia: mismos destinatarios —los de
                         * `inventario/consultar`, activos— y la misma guarda de «no repetir mientras no
                         * se haya leído», que acá es la correcta porque un producto **puede volver a
                         * caer** bajo el mínimo después de reponerse.
                         */
                        EXEC dbo.sp_Notificaciones_Insertar
                            @TipoNotificacionID = @TipoAlerta,
                            @Mensaje = @Mensaje,
                            @TablaReferencia = 'Productos',
                            @RegistroReferenciaID = @ProductoID,
                            @ClavePermiso = 'inventario/consultar';
                    END
                END
            END
        END TRY
        BEGIN CATCH
            /*
             * Se traga el error a propósito: la alerta es un aviso, no el dato. **Nada de `THROW` acá.**
             * Si se relanzara, una tabla de notificaciones mal configurada haría fallar todos los
             * movimientos del taller.
             */
        END CATCH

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
   El permiso de la existencia negativa  (#87, §2.c)

   El criterio 4 rechaza el negativo *«salvo autorización expresa»*
   sin decir cómo se autoriza. La respuesta del proyecto es **un
   permiso, no una casilla**: si el front manda `permitirNegativo` y
   la API lo pasa tal cual, el control no existe.

   **Y la clave es `inventario/autorizar-negativo`, no
   `inventario/existencia-negativa`.** El documento de este tiquete
   propone el segundo nombre, pero el #68 ya creó el primero —lo
   necesitaba para el criterio 4 de las líneas de la orden— y el #70
   lo usa. **Dos claves para autorizar lo mismo dejarían la mitad de
   los roles autorizando y la otra mitad no**, así que se reusa la
   que existe. El #93 (INV-09) es el que define la definitiva; si
   elige otro nombre, es un renombre en un solo lugar.

   Se asigna sólo a los roles que ya podían aprobar órdenes, que es
   como el #68 la repartió: Administrador y Supervisor.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'inventario', 1
FROM (VALUES ('inventario/autorizar-negativo', 'Autorizar trabajo por encima de la existencia disponible')) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'inventario/autorizar-negativo') AS nuevo
WHERE r.Nombre IN ('Administrador', 'Supervisor')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_TiposMovimientosInventario_Listar  (#87, criterio 2)

   El desplegable de los nueve tipos, **desde el servidor**.

   §11.5 de la guía: si un id viaja al servidor, tiene que venir del
   servidor. Y acá hay un motivo extra —los ids **son** el signo del
   movimiento (§2.a), así que una lista escrita en el front podría
   convertir una compra en una salida—.

   `Naturaleza` viaja resuelta con la función, para que la pantalla
   pueda decir «entrada» o «salida» sin volver a saberlo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposMovimientosInventario_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposMovimientosInventario_Listar;
GO

CREATE PROCEDURE dbo.sp_TiposMovimientosInventario_Listar
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        t.TipoMovInventarioID,
        t.Nombre,
        t.Estado,
        Signo = dbo.fn_SignoMovimientoInventario(t.TipoMovInventarioID),
        /*
         * El traslado tiene signo `0` porque toca **dos** bodegas: no es una entrada ni una salida, son
         * dos movimientos. La pantalla lo usa para no ofrecerlo en el alta general (§2.d).
         */
        DisponibleEnAltaGeneral = CAST(CASE WHEN dbo.fn_SignoMovimientoInventario(t.TipoMovInventarioID) = 0 THEN 0 ELSE 1 END AS BIT)
    FROM dbo.TiposMovimientosInventario t
    WHERE t.Estado = 1
    ORDER BY t.TipoMovInventarioID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_MovimientosInventario_Listar  (#87)

   La lectura del módulo, con los filtros que el tiquete pide:
   producto, bodega, tipo y rango de fechas.

   **Los días llegan como días del taller y se traducen a UTC**:
   `FechaHora` se guarda con `SYSUTCDATETIME()` y el contenedor de la
   base corre en UTC, así que comparar el día tal cual tomaría las
   00:00 UTC como borde —las 18:00 del día anterior en hora del
   taller— y seis horas de movimientos caerían en el día equivocado.
   Es el defecto que el #64 pagó y que el #72 volvió a encontrar.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MovimientosInventario_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MovimientosInventario_Listar;
GO

CREATE PROCEDURE dbo.sp_MovimientosInventario_Listar
    @MovInventarioID     INT = NULL,
    @ProductoID          INT = NULL,
    @BodegaID            INT = NULL,
    @TipoMovInventarioID INT = NULL,
    @Desde               DATETIME2 = NULL,
    @Hasta               DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
                                       ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    /* El día `Hasta` es **inclusivo**, con la misma convención del #64, del #65 y del #72. */
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
                                       ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        mi.MovInventarioID,
        mi.ProductoID,
        Producto = p.Nombre,
        CodigoProducto = p.CodigoInterno,
        mi.BodegaID,
        Bodega = b.Nombre,
        mi.TipoMovInventarioID,
        TipoMovimiento = t.Nombre,
        Signo = dbo.fn_SignoMovimientoInventario(mi.TipoMovInventarioID),
        mi.Cantidad,
        mi.FechaHora,
        mi.UsuarioID,
        Usuario = ISNULL(em.Nombre, u.NombreUsuario),
        mi.DocumentoReferencia,
        mi.ExistenciaAnterior,
        mi.ExistenciaPosterior,
        mi.Observaciones
    FROM dbo.MovimientosInventario mi
    INNER JOIN dbo.Productos p ON p.ProductoID = mi.ProductoID
    INNER JOIN dbo.Bodegas b ON b.BodegaID = mi.BodegaID
    INNER JOIN dbo.TiposMovimientosInventario t ON t.TipoMovInventarioID = mi.TipoMovInventarioID
    LEFT  JOIN dbo.Usuarios u ON u.UsuarioID = mi.UsuarioID
    LEFT  JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    WHERE (@MovInventarioID     IS NULL OR mi.MovInventarioID     = @MovInventarioID)
      AND (@ProductoID          IS NULL OR mi.ProductoID          = @ProductoID)
      AND (@BodegaID            IS NULL OR mi.BodegaID            = @BodegaID)
      AND (@TipoMovInventarioID IS NULL OR mi.TipoMovInventarioID = @TipoMovInventarioID)
      AND (@DesdeUtc            IS NULL OR mi.FechaHora >= @DesdeUtc)
      AND (@HastaUtc            IS NULL OR mi.FechaHora <  @HastaUtc)
    ORDER BY mi.FechaHora DESC, mi.MovInventarioID DESC;
END;
GO

/* ------------------------------------------------------------
   sp_ExistenciasProductos_Listar  (#87, criterio 5)

   La existencia por producto y bodega, que es lo que el diálogo de
   alta necesita **antes** de confirmar —y lo que hay que poder ver
   después—.

   Con `@BodegaID` devuelve la de esa bodega; sin él, **la suma entre
   bodegas**, que es el criterio del #55 y del #68.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ExistenciasProductos_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ExistenciasProductos_Listar;
GO

CREATE PROCEDURE dbo.sp_ExistenciasProductos_Listar
    @ProductoID INT = NULL,
    @BodegaID   INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        p.ProductoID,
        Producto = p.Nombre,
        CodigoProducto = p.CodigoInterno,
        p.ExistenciaMinima,
        b.BodegaID,
        Bodega = b.Nombre,
        /*
         * `LEFT JOIN` y `ISNULL(..., 0)`: **la fila puede no existir** (§2.b). Un `INNER JOIN` dejaría
         * fuera al producto que nunca estuvo en esa bodega, que es justo el que hay que poder ver antes
         * de meterle una entrada.
         */
        ExistenciaActual = ISNULL(ex.ExistenciaActual, 0),
        BajoMinimo = CAST(CASE WHEN ISNULL(ex.ExistenciaActual, 0) <= ISNULL(p.ExistenciaMinima, 0) THEN 1 ELSE 0 END AS BIT)
    FROM dbo.Productos p
    CROSS JOIN dbo.Bodegas b
    LEFT  JOIN dbo.ExistenciasProductos ex ON ex.ProductoID = p.ProductoID AND ex.BodegaID = b.BodegaID
    WHERE p.Estado = 1
      AND b.Estado = 1
      AND (@ProductoID IS NULL OR p.ProductoID = @ProductoID)
      AND (@BodegaID   IS NULL OR b.BodegaID   = @BodegaID)
    ORDER BY p.Nombre ASC, b.Nombre ASC;
END;
GO

/* ============================================================
   Ajustes y producto dañado — #88
   ============================================================

   ------------------------------------------------------------
   NO DUPLICAN AL #87: DELEGAN
   ------------------------------------------------------------

   La tentación es copiar el cuerpo de
   `sp_MovimientosInventario_Insertar` tres veces. Acá cada
   procedimiento hace **sólo lo suyo** —exigir el motivo y elegir el
   tipo correcto— y **delega** el candado, el `MERGE`, la existencia
   anterior y posterior y la validación del negativo. Es lo que el
   #46 y el #59 hicieron con `_Obtener` sobre `_Listar`.

   **El tipo lo elige el procedimiento, no el cliente.** Si llegara
   desde la petición, un «ajuste» podría registrarse como «compra» y
   la bitácora quedaría diciendo otra cosa. `_RegistrarAjuste` recibe
   la cantidad **con dirección** y resuelve si es «ajuste positivo» o
   «ajuste negativo»; `_RegistrarDanio` usa siempre «producto
   dañado».

   ------------------------------------------------------------
   LA TRANSACCIÓN ANIDADA — Y POR QUÉ NO SE ABRE ACÁ
   ------------------------------------------------------------

   `_Insertar` ya resuelve el patrón: abre transacción **sólo si
   `@@TRANCOUNT = 0`**, hace `COMMIT` sólo si la abrió él, y ante un
   error relanza para que el llamador decida. Está escrito una vez y
   comentado allá.

   Estos dos procedimientos **no abren transacción propia**: la abre
   **el servicio**, porque la bitácora obligatoria del criterio 4 la
   escribe la API —el usuario y la IP los conoce la petición, no la
   base— y tiene que caer en la misma. Así que la cadena es:

       servicio (BEGIN TRAN)
         └─ _RegistrarAjuste
              └─ _Insertar   ← ve @@TRANCOUNT > 0 y no abre otra
         └─ Bitacoras         ← si falla, ROLLBACK de todo

   ------------------------------------------------------------
   EL MOTIVO
   ------------------------------------------------------------

   La columna es `MovimientosInventario.Observaciones varchar(300)`,
   **nullable**. El criterio 1 lo exige «siempre», así que la regla
   es de aplicación y va **acá además del DTO**: un `curl` no pasa
   por el DTO. Y se exige **algo más que espacios**.
   ============================================================ */

/* ------------------------------------------------------------
   sp_MovimientosInventario_RegistrarAjuste
     (#88, criterios 1, 5 y 6)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MovimientosInventario_RegistrarAjuste', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MovimientosInventario_RegistrarAjuste;
GO

CREATE PROCEDURE dbo.sp_MovimientosInventario_RegistrarAjuste
    @ProductoID      INT,
    @BodegaID        INT,
    /** **Con dirección**: positiva es un ajuste positivo, negativa uno negativo. El tipo lo elige acá. */
    @Cantidad        DECIMAL(9, 2),
    @UsuarioID       INT,
    /** Criterio 1: **siempre obligatorio**, aunque la columna admita nulos. */
    @Motivo          VARCHAR(300),
    @PermiteNegativo BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Motivo = NULLIF(LTRIM(RTRIM(ISNULL(@Motivo, ''))), '');

    IF @Motivo IS NULL
    BEGIN
        THROW 51521, 'Debe indicar el motivo del ajuste.', 1;
    END

    IF ISNULL(@Cantidad, 0) = 0
    BEGIN
        THROW 51522, 'El ajuste debe ser distinto de cero.', 1;
    END

    /*
     * El tipo sale de la dirección de la cantidad, y **por nombre**: los ids son fijos por semilla
     * (§2.a del #87), pero buscarlos por nombre deja el procedimiento legible y sobrevive a una base
     * donde la semilla se corrió distinto.
     */
    DECLARE @Nombre VARCHAR(100) = CASE WHEN @Cantidad > 0 THEN 'ajuste positivo' ELSE 'ajuste negativo' END;

    /*
     * La cantidad se pasa **en valor absoluto**: `_Insertar` la exige `> 0` porque el signo lo pone el
     * tipo. Mandar `-3` con el tipo «ajuste negativo» sería restar dos veces —o, con el tipo positivo,
     * una salida disfrazada de entrada—.
     */
    DECLARE @CantidadPositiva DECIMAL(9, 2) = ABS(@Cantidad);

    DECLARE @TipoID INT =
        (SELECT TOP 1 TipoMovInventarioID FROM dbo.TiposMovimientosInventario
         WHERE LOWER(Nombre) = @Nombre AND Estado = 1
         ORDER BY TipoMovInventarioID);

    IF @TipoID IS NULL
    BEGIN
        THROW 51523, 'Falta el tipo de movimiento de ajuste en el catálogo. Aplique sql/procedimientos/inventario.sql.', 1;
    END

    /*
     * `MovimientosInventario.DocumentoReferencia` es `NOT NULL` desde el primer commit del esquema
     * (no es drift del #198) — hallazgo de la revisión general en vivo: este procedimiento le mandaba
     * `NULL` desde que se escribió el #88, y como nunca se había ejercitado de punta a punta contra
     * hosting, el 515 crudo nunca se había visto. Un ajuste no tiene documento real; se genera uno
     * sintético con el mismo prefijo `AJU-` y timestamp para que quede identificable en el kárdex.
     */
    DECLARE @DocumentoAjuste VARCHAR(50) = CONCAT('AJU-', FORMAT(SYSUTCDATETIME(), 'yyyyMMddHHmmssfff'));

    /*
     * **La cantidad viaja en positivo**: el signo lo pone el tipo (§2.e del #87). Mandarla negativa
     * convertiría un «ajuste positivo» en una salida sin rastro de que lo fue.
     *
     * Y el literal del criterio 5 viaja con ella (§2.d): es la misma validación del #87 con otro texto.
     */
    EXEC dbo.sp_MovimientosInventario_Insertar
            @ProductoID          = @ProductoID,
            @BodegaID            = @BodegaID,
            @TipoMovInventarioID = @TipoID,
            /* **En positivo**: el signo ya está en el tipo elegido arriba (§2.e del #87). */
            @Cantidad            = @CantidadPositiva,
            @UsuarioID           = @UsuarioID,
            @DocumentoReferencia = @DocumentoAjuste,
            @Observaciones       = @Motivo,
            @PermiteNegativo     = @PermiteNegativo,
            /*
             * #93. El motivo del ajuste/la baja **es** el motivo de la excepción: ya es obligatorio
             * desde el #88, así que este camino nunca autorizó del todo en silencio. Pasándolo,
             * `_Insertar` lo deja escrito en la observación cuando la existencia queda negativa.
             */
            @MotivoAutorizacion  = @Motivo,
            @MensajeNegativo     = 'El ajuste supera la existencia disponible.';
END;
GO

/* ------------------------------------------------------------
   sp_MovimientosInventario_RegistrarDanio  (#88, criterios 3 y 6)

   Siempre **una salida** de tipo «producto dañado»: la cantidad
   viaja en positivo y el tipo pone el signo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MovimientosInventario_RegistrarDanio', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MovimientosInventario_RegistrarDanio;
GO

CREATE PROCEDURE dbo.sp_MovimientosInventario_RegistrarDanio
    @ProductoID      INT,
    @BodegaID        INT,
    @Cantidad        DECIMAL(9, 2),
    @UsuarioID       INT,
    /** Criterio 3: *«dejar el motivo registrado»*. Obligatorio. */
    @Motivo          VARCHAR(300),
    @PermiteNegativo BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Motivo = NULLIF(LTRIM(RTRIM(ISNULL(@Motivo, ''))), '');

    IF @Motivo IS NULL
    BEGIN
        THROW 51521, 'Debe indicar el motivo de la baja.', 1;
    END

    IF ISNULL(@Cantidad, 0) <= 0
    BEGIN
        THROW 51522, 'La cantidad de la baja debe ser mayor que cero.', 1;
    END

    DECLARE @TipoID INT =
        (SELECT TOP 1 TipoMovInventarioID FROM dbo.TiposMovimientosInventario
         WHERE LOWER(Nombre) = N'producto dañado' AND Estado = 1
         ORDER BY TipoMovInventarioID);

    IF @TipoID IS NULL
    BEGIN
        THROW 51523, 'Falta el tipo de movimiento ''Producto dañado'' en el catálogo. Aplique sql/procedimientos/inventario.sql.', 1;
    END

    /* Mismo hallazgo y misma solución que en `sp_MovimientosInventario_RegistrarAjuste` de arriba:
       `DocumentoReferencia` es `NOT NULL` desde el esquema original. */
    DECLARE @DocumentoDanio VARCHAR(50) = CONCAT('DAN-', FORMAT(SYSUTCDATETIME(), 'yyyyMMddHHmmssfff'));

    EXEC dbo.sp_MovimientosInventario_Insertar
            @ProductoID          = @ProductoID,
            @BodegaID            = @BodegaID,
            @TipoMovInventarioID = @TipoID,
            @Cantidad            = @Cantidad,
            @UsuarioID           = @UsuarioID,
            @DocumentoReferencia = @DocumentoDanio,
            @Observaciones       = @Motivo,
            @PermiteNegativo     = @PermiteNegativo,
            /*
             * #93. El motivo del ajuste/la baja **es** el motivo de la excepción: ya es obligatorio
             * desde el #88, así que este camino nunca autorizó del todo en silencio. Pasándolo,
             * `_Insertar` lo deja escrito en la observación cuando la existencia queda negativa.
             */
            @MotivoAutorizacion  = @Motivo,
            /* La baja también usa el literal del criterio 5: es el mismo caso desde el punto de vista del usuario. */
            @MensajeNegativo     = 'El ajuste supera la existencia disponible.';
END;
GO

/* ------------------------------------------------------------
   La asignación de `inventario/ajustar`  (#88, §2.b)

   **La clave ya existe** —está sembrada desde el #22— así que **no
   se crea otra**: el criterio 2 habla de «el permiso de registrar
   ajustes de inventario», y esa es.

   Lo que sí hay que revisar es **a qué roles está**: si quedó sólo
   en un rol operativo, el criterio 2 no se cumple. Se asegura que
   Administrador y Supervisor la tengan, sin quitársela a nadie
   —quitar un permiso que alguien ya usa no es de este tiquete—.
   ------------------------------------------------------------ */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'inventario/ajustar') AS nuevo
WHERE r.Nombre IN ('Administrador', 'Supervisor')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ============================================================
   Traslados entre bodegas — #89
   ============================================================

   Un traslado son **cuatro escrituras**: resta en la existencia del
   origen, suma en la del destino y **dos filas** en
   `MovimientosInventario`. Las cuatro o ninguna.

   ------------------------------------------------------------
   DOS FILAS, UN TIPO, Y CÓMO SE RECONOCE EL PAR
   ------------------------------------------------------------

   Los nueve tipos del #87 incluyen **uno**: «traslado entre
   bodegas». Pero el traslado necesita dos filas —salida y entrada—
   y las dos con el mismo tipo, así que **no hay forma de saber por
   el tipo cuál es cuál**.

   Se resuelve con dos cosas:

     - **`DocumentoReferencia` liga el par**: el mismo
       `TRA-<año>-<4 dígitos>` en las dos filas. Sin eso la lista de
       movimientos muestra dos filas idénticas salvo la bodega y
       nadie puede reconstruir el traslado;
     - **`Observaciones` dice a dónde y desde dónde**, que es lo que
       hace legible la pantalla del #87.

   La alternativa —dos tipos, «traslado salida» y «traslado
   entrada»— es más limpia pero **contradice la enumeración del
   criterio 2 del #87**, que lista nueve. Se eligió un tipo y el
   documento de referencia.

   ------------------------------------------------------------
   ACÁ NO HAY AUTORIZACIÓN QUE SALTE LA VALIDACIÓN
   ------------------------------------------------------------

   El #87 y el #88 permiten la existencia negativa con permiso. **Un
   traslado, no**: si el material no estaba en el origen, no se
   movió. No es una decisión de negocio, es aritmética.

   Por eso `_Insertar` se llama **siempre con `@PermiteNegativo = 0`**
   y este procedimiento **no tiene** ese parámetro. Está escrito acá
   para que nadie lo «unifique» con los otros dos después.

   ------------------------------------------------------------
   EL ORDEN DE LOS CANDADOS EVITA UN DEADLOCK REAL
   ------------------------------------------------------------

   Si los candados se tomaran en orden origen→destino, dos traslados
   cruzados simultáneos —A→B y B→A— bloquearían cada uno la fila que
   el otro necesita: *deadlock*. Tomándolos **siempre por `BodegaID`
   ascendente**, uno espera al otro y los dos terminan.

   Es una línea de código y es la clase de error que sólo aparece en
   producción.

   Y una decisión que ya estaba tomada y este tiquete respeta
   (§2.d del #86): **`Productos.BodegaID` no se toca.** Es la bodega
   por omisión del producto, no dónde está; cambiarla dejaría un
   producto que existe en dos bodegas diciendo que está en una.
   ============================================================ */

IF OBJECT_ID('dbo.sp_MovimientosInventario_Trasladar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MovimientosInventario_Trasladar;
GO

CREATE PROCEDURE dbo.sp_MovimientosInventario_Trasladar
    @ProductoID      INT,
    @BodegaOrigenID  INT,
    @BodegaDestinoID INT,
    @Cantidad        DECIMAL(9, 2),
    @UsuarioID       INT,
    @Observaciones   VARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Observaciones = NULLIF(LTRIM(RTRIM(ISNULL(@Observaciones, ''))), '');

    /* Criterio 2, con el literal exacto. Es una comparación de dos enteros: no hay excusa para el front. */
    IF @BodegaOrigenID = @BodegaDestinoID
    BEGIN
        THROW 51531, 'La bodega de origen y destino no pueden ser la misma.', 1;
    END

    IF ISNULL(@Cantidad, 0) <= 0
    BEGIN
        THROW 51532, 'La cantidad del traslado debe ser mayor que cero.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID AND Estado = 1)
    BEGIN
        THROW 51533, 'El producto seleccionado no existe o está inactivo.', 1;
    END

    /* Las dos bodegas activas: trasladar a una bodega dada de baja es mover material a la nada. */
    IF NOT EXISTS (SELECT 1 FROM dbo.Bodegas WHERE BodegaID = @BodegaOrigenID AND Estado = 1)
       OR NOT EXISTS (SELECT 1 FROM dbo.Bodegas WHERE BodegaID = @BodegaDestinoID AND Estado = 1)
    BEGIN
        THROW 51534, 'La bodega indicada no existe o está inactiva.', 1;
    END

    DECLARE @TipoID INT =
        (SELECT TOP 1 TipoMovInventarioID FROM dbo.TiposMovimientosInventario
         WHERE LOWER(Nombre) = 'traslado entre bodegas' AND Estado = 1
         ORDER BY TipoMovInventarioID);

    IF @TipoID IS NULL
    BEGIN
        THROW 51535, 'Falta el tipo de movimiento ''Traslado entre bodegas'' en el catálogo. Aplique sql/procedimientos/inventario.sql.', 1;
    END

    DECLARE @NombreOrigen  VARCHAR(100) = (SELECT Nombre FROM dbo.Bodegas WHERE BodegaID = @BodegaOrigenID);
    DECLARE @NombreDestino VARCHAR(100) = (SELECT Nombre FROM dbo.Bodegas WHERE BodegaID = @BodegaDestinoID);

    BEGIN TRANSACTION;

    /*
     * §2.a — **los candados en orden fijo, por `BodegaID` ascendente**, y no en orden origen→destino.
     * Dos traslados cruzados simultáneos (A→B y B→A) se bloquearían mutuamente; con el orden fijo, uno
     * espera al otro.
     *
     * Se toman **antes** de comprobar la existencia: comprobar primero y bloquear después deja pasar dos
     * traslados simultáneos que juntos vacían más de lo que hay.
     */
    DECLARE @Primera INT = CASE WHEN @BodegaOrigenID < @BodegaDestinoID THEN @BodegaOrigenID ELSE @BodegaDestinoID END;
    DECLARE @Segunda INT = CASE WHEN @BodegaOrigenID < @BodegaDestinoID THEN @BodegaDestinoID ELSE @BodegaOrigenID END;

    DECLARE @Descartar DECIMAL(9, 2);

    SELECT @Descartar = ex.ExistenciaActual
    FROM dbo.ExistenciasProductos ex WITH (UPDLOCK, HOLDLOCK)
    WHERE ex.ProductoID = @ProductoID AND ex.BodegaID = @Primera;

    SELECT @Descartar = ex.ExistenciaActual
    FROM dbo.ExistenciasProductos ex WITH (UPDLOCK, HOLDLOCK)
    WHERE ex.ProductoID = @ProductoID AND ex.BodegaID = @Segunda;

    /*
     * Criterio 3, con el literal exacto. **Por bodega, no total** (§2.b): el producto puede tener 50
     * unidades y sólo 2 en la bodega de la que se quiere sacar.
     *
     * `ISNULL(..., 0)` porque la fila del origen también puede no existir — y entonces no hay nada que
     * trasladar.
     */
    DECLARE @EnOrigen DECIMAL(9, 2) =
        ISNULL((SELECT ex.ExistenciaActual FROM dbo.ExistenciasProductos ex
                WHERE ex.ProductoID = @ProductoID AND ex.BodegaID = @BodegaOrigenID), 0);

    IF @EnOrigen < @Cantidad
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 51536, 'La bodega de origen no tiene existencia suficiente.', 1;
    END

    /*
     * El consecutivo que **liga las dos filas** (§2.c), centralizado desde el #133 en
     * `sp_Consecutivos_Generar` (sql/procedimientos/transversales.sql).
     */
    DECLARE @Documento VARCHAR(50);
    EXEC dbo.sp_Consecutivos_Generar @TipoDocumento = 'MOVIMIENTO_INVENTARIO', @Fecha = NULL, @Codigo = @Documento OUTPUT;

    /*
     * Las dos filas, **delegando en `_Insertar`** (§2.a): el `MERGE`, la existencia anterior y posterior
     * y el candado por par (producto, bodega) ya están resueltos allá. Copiarlos acá sería la cuarta
     * versión del mismo código.
     *
     * `@SignoForzado` es el único caso del proyecto en que el signo no lo pone el tipo: el traslado usa
     * un tipo para las dos direcciones (§2.c).
     *
     * **`@PermiteNegativo = 0` siempre**: acá no hay autorización que salte la validación.
     */
    EXEC dbo.sp_MovimientosInventario_Insertar
            @ProductoID          = @ProductoID,
            @BodegaID            = @BodegaOrigenID,
            @TipoMovInventarioID = @TipoID,
            @Cantidad            = @Cantidad,
            @UsuarioID           = @UsuarioID,
            @DocumentoReferencia = @Documento,
            @Observaciones       = @Observaciones,
            @PermiteNegativo     = 0,
            @SignoForzado        = -1;

    EXEC dbo.sp_MovimientosInventario_Insertar
            @ProductoID          = @ProductoID,
            @BodegaID            = @BodegaDestinoID,
            @TipoMovInventarioID = @TipoID,
            @Cantidad            = @Cantidad,
            @UsuarioID           = @UsuarioID,
            @DocumentoReferencia = @Documento,
            @Observaciones       = @Observaciones,
            @PermiteNegativo     = 0,
            @SignoForzado        = 1;

    /*
     * Las observaciones de cada fila dicen la dirección: es lo único que hace legible el par en la lista
     * del #87, porque el tipo es el mismo en las dos. Se escriben acá y no en el `_Insertar` para no
     * ensuciar la vía general con un concepto que sólo existe en el traslado.
     */
    UPDATE dbo.MovimientosInventario
    SET Observaciones = LEFT(CONCAT('Traslado a ', @NombreDestino, CASE WHEN @Observaciones IS NULL THEN '' ELSE CONCAT('. ', @Observaciones) END), 300)
    WHERE DocumentoReferencia = @Documento AND BodegaID = @BodegaOrigenID;

    UPDATE dbo.MovimientosInventario
    SET Observaciones = LEFT(CONCAT('Traslado desde ', @NombreOrigen, CASE WHEN @Observaciones IS NULL THEN '' ELSE CONCAT('. ', @Observaciones) END), 300)
    WHERE DocumentoReferencia = @Documento AND BodegaID = @BodegaDestinoID;

    COMMIT TRANSACTION;

    /* Las dos filas del par, para que el llamador pueda mostrar el traslado completo. */
    EXEC dbo.sp_MovimientosInventario_Listar @MovInventarioID = NULL, @ProductoID = @ProductoID;
END;
GO

/* ============================================================
   Actualización automática de existencias — #90
   ============================================================

   Es el tiquete **transversal** del módulo: dice que las existencias
   se muevan solas cuando se confirma una compra, una venta o un
   consumo. Y lo primero que hay que decir en voz alta es que **de
   las tres fuentes, dos no existen todavía**.

   ------------------------------------------------------------
   QUÉ SE PUEDE Y QUÉ NO
   ------------------------------------------------------------

   **Criterio 1 (la compra suma) y criterio 2 (la venta resta): el
   módulo de compras es el #96 en adelante y el de ventas el #101.**
   `Compras` y `Ventas` están vacías y no hay `compras.sql` ni
   `ventas.sql`. Así que este tiquete **no construye los tres
   llamadores: construye el contrato** que esos dos van a usar, y lo
   deja escrito acá abajo.

   **Criterio 3 (el consumo en la orden): ya está hecho, y por el
   camino correcto.** `sp_OrdenesTrabajo_ConsumirRepuestos` (#70)
   **no escribe `ExistenciasProductos`**: abre su transacción, recorre
   las líneas pendientes y llama a `sp_MovimientosInventario_Insertar`
   con **el código de la orden** —`ORD-<año>-<4 dígitos>`— como
   `DocumentoReferencia`. Medido: `ordenes.sql` no toca la tabla de
   existencias por ningún otro lado.

   **Criterio 4 (el `ROLLBACK` de punta a punta): es lo verificable
   de verdad**, y sale del patrón de transacción anidada que
   `_Insertar` ya tiene. Ver abajo.

   ------------------------------------------------------------
   EL CONTRATO PARA COMPRAS (#96) Y VENTAS (#101)
   ------------------------------------------------------------

   Cuando esos módulos existan, **así se conectan** —y no de otra
   forma—:

     1. **Al confirmar el documento, nunca al crear el borrador.** Un
        borrador que ya movió existencias es un faltante que nadie
        puede explicar.
     2. **Dentro de la propia transacción del documento**: el
        procedimiento de la compra abre `BEGIN TRAN`, inserta su
        cabecera y sus detalles, y **por cada línea** llama a

            EXEC dbo.sp_ExistenciasProductos_Actualizar
                    @ProductoID          = <línea>,
                    @BodegaID            = <la del detalle, o la del producto>,
                    @TipoMovInventarioID = <1 Compra | 2 Venta>,
                    @Cantidad            = <positiva>,
                    @UsuarioID           = <quien confirma>,
                    @DocumentoReferencia = <el código del documento>;

        `_Actualizar` **no** hace `COMMIT` propio si ya hay
        transacción abierta, así que el `ROLLBACK` del documento
        deshace también sus movimientos. **Eso es el criterio 4.**
     3. **La cantidad siempre positiva**: el signo lo pone el tipo.
     4. **El documento de referencia es el código legible**
        (`FAC-…`, `COM-…`), no el id: es lo que alguien va a buscar
        en la lista de movimientos.
     5. **No repitan la validación de la existencia negativa ni el
        `MERGE`**: ya están adentro.

   Lo que **no** hay que hacer, y conviene decirlo: que compras o
   ventas escriban `ExistenciasProductos` por su cuenta. Sería el
   segundo camino a la misma tabla, y el módulo entero está armado
   para que haya uno.
   ============================================================ */

/* ------------------------------------------------------------
   La semilla de `TiposNotificaciones`  (#90, criterio 5, §2.d)

   La tabla estaba **vacía**. Se siembra el tipo que la alerta de
   existencia mínima necesita —y sólo ése: los tipos del módulo de
   notificaciones son del #118/#119, y adelantarme a nombrarlos
   sería inventar un catálogo que otro tiquete va a definir.

   Idempotente por nombre.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_TiposNotificaciones_SembrarInventario', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_TiposNotificaciones_SembrarInventario;
GO

CREATE PROCEDURE dbo.sp_TiposNotificaciones_SembrarInventario
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.TiposNotificaciones (Nombre, Estado)
    SELECT t.Nombre, 1
    FROM (VALUES (N'Existencia mínima')) AS t(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposNotificaciones x WHERE LOWER(x.Nombre) = LOWER(t.Nombre));

    SELECT TipoNotificacionID, Nombre, Estado FROM dbo.TiposNotificaciones ORDER BY TipoNotificacionID;
END;
GO

EXEC dbo.sp_TiposNotificaciones_SembrarInventario;
GO

/* ------------------------------------------------------------
   sp_ExistenciasProductos_Actualizar  (#90, criterio 6)

   **El procedimiento que el criterio 6 nombra, como envoltorio
   delgado de `sp_MovimientosInventario_Insertar`.**

   El #87 ya construyó lo que este criterio describe: actualizar la
   existencia y registrar el movimiento en una transacción. Crear un
   segundo procedimiento que escribiera `ExistenciasProductos` sería
   **exactamente** lo que el criterio 4 quiere evitar —dos caminos a
   la misma tabla, desincronizándose—.

   Así que este envoltorio cumple el criterio **al pie de la letra**
   y deja **un solo lugar** que escribe existencias. Es el nombre
   que compras (#96) y ventas (#101) van a invocar, y por eso vale
   que exista: leyendo el código de una compra, `_Actualizar` dice
   qué hace mejor que `_Insertar`.

   No abre transacción: la hereda del llamador si la hay, y si no la
   abre `_Insertar`. **Ese es el criterio 4.**
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ExistenciasProductos_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ExistenciasProductos_Actualizar;
GO

CREATE PROCEDURE dbo.sp_ExistenciasProductos_Actualizar
    @ProductoID          INT,
    @BodegaID            INT,
    @TipoMovInventarioID INT,
    /** Siempre **positiva**: el signo lo pone el tipo. */
    @Cantidad            DECIMAL(9, 2),
    @UsuarioID           INT,
    /** El **código legible** del documento (`ORD-…`, `COM-…`, `FAC-…`), no el id. */
    @DocumentoReferencia VARCHAR(50)  = NULL,
    @Observaciones       VARCHAR(300) = NULL,
    /** Sólo en `1` cuando la API comprobó `inventario/autorizar-negativo`. */
    @PermiteNegativo     BIT          = 0
AS
BEGIN
    SET NOCOUNT ON;

    /*
     * Diez líneas y ninguna lógica propia: el candado, el `MERGE`, la existencia anterior y posterior, la
     * validación del negativo y la alerta de mínimo viven **una sola vez**, en `_Insertar`.
     */
    EXEC dbo.sp_MovimientosInventario_Insertar
            @ProductoID          = @ProductoID,
            @BodegaID            = @BodegaID,
            @TipoMovInventarioID = @TipoMovInventarioID,
            @Cantidad            = @Cantidad,
            @UsuarioID           = @UsuarioID,
            @DocumentoReferencia = @DocumentoReferencia,
            @Observaciones       = @Observaciones,
            @PermiteNegativo     = @PermiteNegativo;
END;
GO

/* ------------------------------------------------------------
   sp_Notificaciones_ListarInventario  (#90, criterio 5)

   Las alertas de existencia mínima del usuario, para que la señal
   que el criterio 5 genera **se pueda ver**. Sin esto, la
   notificación existiría en una tabla que ninguna pantalla lee.

   La bandeja completa de notificaciones es el #118/#119; acá va
   sólo lo del tipo de inventario.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Notificaciones_ListarInventario', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Notificaciones_ListarInventario;
GO

/**
 * #118 — **este listado ya no filtra por su cuenta.**
 *
 * La bandeja completa vive en `sp_Notificaciones_Listar` (`notificaciones.sql`). Este procedimiento
 * queda como envoltorio del tipo de inventario para no romper a quien ya lo llamaba, y **delega**: dos
 * consultas con el mismo propósito se desincronizan a la primera columna nueva.
 */
CREATE PROCEDURE dbo.sp_Notificaciones_ListarInventario
    @UsuarioID    INT,
    @SoloNoLeidas BIT = 0
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Tipo INT = (SELECT TOP 1 TipoNotificacionID FROM dbo.TiposNotificaciones
                         WHERE LOWER(Nombre) = N'existencia mínima' ORDER BY TipoNotificacionID);

    EXEC dbo.sp_Notificaciones_Listar
        @UsuarioID = @UsuarioID,
        @SoloNoLeidas = @SoloNoLeidas,
        @TipoNotificacionID = @Tipo,
        @Pagina = 1,
        @TamanioPagina = 200;
END;
GO

/* ------------------------------------------------------------
   `sp_Notificaciones_MarcarLeida` **se mudó a `notificaciones.sql`**
   (#118, §2.a).

   Lo creó el #90 acá, y el #119 lo necesita para todas las
   notificaciones y no sólo las de inventario. Dejarlo en dos
   archivos habría dejado dos versiones del mismo procedimiento, que
   es la misma trampa que el `INSERT` de arriba.
   ------------------------------------------------------------ */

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

/* ------------------------------------------------------------
   sp_Productos_ListarBajoMinimo  (#91, criterios 5 y 6)

   La lista que alimenta **el indicador del panel y su detalle**:
   un solo procedimiento para los dos, porque el conteo es el
   largo de la lista. Dos consultas para el mismo dato se
   desincronizan (§2.a del documento del #91).

   ------------------------------------------------------------
   «PROVEEDOR PRINCIPAL» NO EXISTE EN EL ESQUEMA
   ------------------------------------------------------------

   Medido: `ProductosXProveedores(ProductoID, ProveedorID,
   PrecioCompra)`. **No hay columna de principal, ni de
   preferencia, ni fecha de última compra.**

   Lo que se hizo, que es la recomendación de §2.c: se devuelve el
   proveedor **de menor `PrecioCompra`**, y se llama **sugerido**,
   no principal. Es una regla explicable —a quién le compraría— y
   no promete un dato que la base no tiene.

   El desempate por `ProveedorID` no es cosmético: sin él, dos
   proveedores con el mismo precio harían que la lista cambiara de
   fila entre dos llamadas iguales.

   Petición de esquema anotada: `ProductosXProveedores.EsPrincipal
   bit`. El día que llegue, esto es cambiar el `ORDER BY`.

   Ojo: la tabla está **vacía** hasta que el #94 y el #95 carguen
   proveedores, así que la columna sale nula. **No es un error**;
   la pantalla dice «sin proveedor registrado».
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Productos_ListarBajoMinimo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Productos_ListarBajoMinimo;
GO

CREATE PROCEDURE dbo.sp_Productos_ListarBajoMinimo
AS
BEGIN
    SET NOCOUNT ON;

    /*
     * `ExistenciaMinima = 0` se excluye: un producto sin mínimo definido no tiene faltante que
     * reportar, y con `<=` entrarían **todos** los productos agotados sin mínimo. Es el mismo
     * `ISNULL(@Minimo, 0) > 0` que usa la alerta del #90, para que el indicador y el aviso hablen
     * del mismo conjunto.
     *
     * Sólo productos activos: uno dado de baja no es un faltante que haya que comprar.
     */
    SELECT
        p.ProductoID,
        p.CodigoInterno,
        p.Nombre,
        ExistenciaActual  = ISNULL(ex.Total, 0),
        p.ExistenciaMinima,
        /* La diferencia la calcula el procedimiento, no el front: es lo que ordena la lista. */
        Diferencia        = p.ExistenciaMinima - ISNULL(ex.Total, 0),
        ProveedorSugeridoID     = prov.ProveedorID,
        ProveedorSugerido       = prov.RazonSocial,
        ProveedorSugeridoPrecio = prov.PrecioCompra
    FROM dbo.Productos p
    OUTER APPLY (
        SELECT Total = SUM(e.ExistenciaActual)
        FROM dbo.ExistenciasProductos e
        WHERE e.ProductoID = p.ProductoID
    ) ex
    /*
     * `OUTER APPLY`, no `INNER JOIN`: un producto bajo mínimo **sin proveedor cargado** tiene que
     * salir igual en la lista. Con `INNER JOIN` desaparecería sin error — la trampa de §11.6 — y
     * hoy, con la tabla vacía, la lista saldría entera en blanco.
     */
    OUTER APPLY (
        SELECT TOP 1 pv.ProveedorID, pr.RazonSocial, pv.PrecioCompra
        FROM dbo.ProductosXProveedores pv
        INNER JOIN dbo.Proveedores pr ON pr.ProveedorID = pv.ProveedorID
        WHERE pv.ProductoID = p.ProductoID
          AND pr.Estado = 1
        ORDER BY pv.PrecioCompra ASC, pv.ProveedorID ASC
    ) prov
    WHERE p.Estado = 1
      AND p.ExistenciaMinima > 0
      AND ISNULL(ex.Total, 0) <= p.ExistenciaMinima
    /* Lo más grave primero: es lo que se compra antes. */
    ORDER BY Diferencia DESC, p.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_MovimientosInventario_ListarKardex  (#92, criterios 1, 2, 3 y 6)

   **No es el listado del #87 con un filtro más.** Son dos lecturas
   distintas de la misma tabla (§2.a del documento del #92):

     - `sp_MovimientosInventario_Listar` es **el registro de
       operaciones**: todo, descendente, lo último primero.
     - el kardex es **la vida de un producto**: uno solo, en orden
       **cronológico ascendente**, para que `ExistenciaPosterior` se
       lea como un saldo que avanza.

   Por eso `@ProductoID` es **obligatorio** y el orden es `ASC`. Si se
   pagina, la primera página es la **más antigua**: un kardex leído de
   atrás para adelante no se puede leer.

   ------------------------------------------------------------
   POR QUÉ DEVUELVE UNA SOLA FILA CON JSON ADENTRO
   ------------------------------------------------------------

   El driver entrega **sólo el primer recordset** (§5.5 de la guía), así
   que el total de la paginación y el cuadre del criterio 3 no pueden
   ir en un segundo `SELECT`: se perderían en silencio.

   Y no pueden ir repetidos en cada fila del movimiento, porque **con
   un filtro que no devuelve nada no habría ninguna fila** donde
   colgarlos — y el descuadre hay que advertirlo igual.

   ------------------------------------------------------------
   EL CUADRE ES POR PRODUCTO **Y BODEGA**
   ------------------------------------------------------------

   El error más probable de este tiquete (§2.b). `ExistenciaAnterior` y
   `ExistenciaPosterior` son de **la bodega del movimiento**, no del
   producto entero: comparar el último movimiento contra la suma de
   todas las bodegas da un descuadre falso en cuanto haya dos.

   El cuadre se calcula sobre **todos** los movimientos del producto,
   sin aplicar los filtros de la consulta: es una auditoría de
   integridad del producto, no del recorte que se esté mirando. Un
   filtro por fecha no puede «arreglar» ni inventar un descuadre.

   Detecta exactamente lo que el #87 quiso evitar: alguien escribiendo
   `ExistenciasProductos` por fuera del procedimiento.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MovimientosInventario_ListarKardex', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MovimientosInventario_ListarKardex;
GO

CREATE PROCEDURE dbo.sp_MovimientosInventario_ListarKardex
    @ProductoID          INT,
    @BodegaID            INT = NULL,
    @TipoMovInventarioID INT = NULL,
    @Desde               DATETIME2 = NULL,
    @Hasta               DATETIME2 = NULL,
    /** Página 1-based. Con `@SinPaginar = 1` se ignoran los dos. */
    @Pagina              INT = 1,
    @TamanioPagina       INT = 25,
    /**
     * §2.c: la exportación baja **lo filtrado**, no la página. Exportar 20 filas cuando la consulta
     * tiene 800 es una trampa silenciosa, así que el export pide el mismo filtro sin paginar.
     */
    @SinPaginar          BIT = 0
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID)
    BEGIN
        THROW 51592, 'El producto indicado no existe.', 1;
    END

    /* Los bordes del día del taller, con la misma traducción del #64, del #72 y del #87. */
    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
                                       ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    /* `Hasta` inclusivo: el día siguiente, exclusivo. Misma convención que el resto del proyecto. */
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
                                       ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    DECLARE @Pag  INT = CASE WHEN ISNULL(@Pagina, 1) < 1 THEN 1 ELSE @Pagina END;
    DECLARE @Tam  INT = CASE WHEN ISNULL(@TamanioPagina, 25) < 1 THEN 25 ELSE @TamanioPagina END;
    DECLARE @Salto INT = (@Pag - 1) * @Tam;

    /* El universo filtrado, una sola vez: lo usan el total y la página. */
    DECLARE @Filtrados TABLE (MovInventarioID INT PRIMARY KEY);

    INSERT INTO @Filtrados (MovInventarioID)
    SELECT mi.MovInventarioID
    FROM dbo.MovimientosInventario mi
    WHERE mi.ProductoID = @ProductoID
      AND (@BodegaID            IS NULL OR mi.BodegaID            = @BodegaID)
      AND (@TipoMovInventarioID IS NULL OR mi.TipoMovInventarioID = @TipoMovInventarioID)
      AND (@DesdeUtc            IS NULL OR mi.FechaHora >= @DesdeUtc)
      AND (@HastaUtc            IS NULL OR mi.FechaHora <  @HastaUtc);

    DECLARE @Total INT = (SELECT COUNT(*) FROM @Filtrados);

    SELECT
        Total      = @Total,
        Pagina     = CASE WHEN ISNULL(@SinPaginar, 0) = 1 THEN 1 ELSE @Pag END,
        TamanioPagina = CASE WHEN ISNULL(@SinPaginar, 0) = 1 THEN @Total ELSE @Tam END,

        /*
         * El cuadre del criterio 3, **una fila por bodega con movimientos**. `Cuadra` lo decide la
         * base y no el front: es la misma comparación para la pantalla, para el export y para
         * cualquier otro cliente.
         *
         * `ISNULL(..., '[]')`: `FOR JSON PATH` devuelve `NULL` —no un arreglo vacío— cuando no hay
         * filas, y el `JSON.parse` del servicio reventaría con un producto sin movimientos.
         */
        Cuadre = ISNULL((
            SELECT
                ult.BodegaID,
                Bodega = b.Nombre,
                ExistenciaSegunKardex = ult.ExistenciaPosterior,
                ExistenciaActual      = ISNULL(ex.ExistenciaActual, 0),
                Diferencia            = ISNULL(ex.ExistenciaActual, 0) - ult.ExistenciaPosterior,
                Cuadra                = CASE WHEN ISNULL(ex.ExistenciaActual, 0) = ult.ExistenciaPosterior
                                             THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END
            FROM (
                /*
                 * El último movimiento **de cada bodega**, sin los filtros de la consulta: el cuadre
                 * es del producto, no del recorte que se esté mirando.
                 */
                SELECT mi.BodegaID, mi.ExistenciaPosterior,
                       Puesto = ROW_NUMBER() OVER (PARTITION BY mi.BodegaID
                                                   ORDER BY mi.FechaHora DESC, mi.MovInventarioID DESC)
                FROM dbo.MovimientosInventario mi
                WHERE mi.ProductoID = @ProductoID
            ) ult
            INNER JOIN dbo.Bodegas b ON b.BodegaID = ult.BodegaID
            LEFT  JOIN dbo.ExistenciasProductos ex
                   ON ex.ProductoID = @ProductoID AND ex.BodegaID = ult.BodegaID
            WHERE ult.Puesto = 1
            ORDER BY b.Nombre
            FOR JSON PATH
        ), '[]'),

        Movimientos = ISNULL((
            SELECT
                mi.MovInventarioID,
                mi.ProductoID,
                Producto = p.Nombre,
                CodigoProducto = p.CodigoInterno,
                mi.BodegaID,
                Bodega = b.Nombre,
                mi.TipoMovInventarioID,
                TipoMovimiento = t.Nombre,
                Signo = dbo.fn_SignoMovimientoInventario(mi.TipoMovInventarioID),
                mi.Cantidad,
                mi.FechaHora,
                mi.UsuarioID,
                Usuario = ISNULL(em.Nombre, u.NombreUsuario),
                mi.DocumentoReferencia,
                mi.ExistenciaAnterior,
                mi.ExistenciaPosterior,
                mi.Observaciones
            FROM dbo.MovimientosInventario mi
            INNER JOIN @Filtrados f ON f.MovInventarioID = mi.MovInventarioID
            INNER JOIN dbo.Productos p ON p.ProductoID = mi.ProductoID
            INNER JOIN dbo.Bodegas b ON b.BodegaID = mi.BodegaID
            INNER JOIN dbo.TiposMovimientosInventario t ON t.TipoMovInventarioID = mi.TipoMovInventarioID
            LEFT  JOIN dbo.Usuarios u ON u.UsuarioID = mi.UsuarioID
            LEFT  JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
            /* **Ascendente**: el saldo se lee hacia adelante, y la primera página es la más antigua. */
            ORDER BY mi.FechaHora ASC, mi.MovInventarioID ASC
            OFFSET (CASE WHEN ISNULL(@SinPaginar, 0) = 1 THEN 0 ELSE @Salto END) ROWS
            FETCH NEXT (CASE WHEN ISNULL(@SinPaginar, 0) = 1 THEN @Total + 1 ELSE @Tam END) ROWS ONLY
            FOR JSON PATH
        ), '[]');
END;
GO

/* ------------------------------------------------------------
   sp_MovimientosInventario_AutorizarNegativo  (#93, criterios 3, 5 y 6)

   **Envoltorio delgado**, como el `sp_ExistenciasProductos_Actualizar`
   del #90 y por la misma razón: el que sabe mover existencias es
   `sp_MovimientosInventario_Insertar`, con su candado, su `MERGE` y su
   alerta de mínimo. Duplicar ese núcleo acá sería el segundo escritor
   de `ExistenciasProductos` — justo lo que el módulo evita desde el #86.

   Lo que este procedimiento agrega es **el motivo obligatorio** y el
   `@PermiteNegativo = 1` explícito. La bitácora de excepción la escribe
   el servicio dentro de la misma transacción (§7.4 de la guía), que es
   el patrón del #77 y del #88.

   ------------------------------------------------------------
   POR QUÉ EL MOTIVO SE EXIGE DOS VECES
   ------------------------------------------------------------

   Acá se exige **siempre**, aunque `_Insertar` lo exija también.

   No es redundancia: `_Insertar` sólo puede pedirlo **cuando la
   existencia queda realmente negativa**, y este endpoint existe
   precisamente para autorizar una excepción. Pedirlo desde el vamos
   deja el error en el borde —«te falta el motivo»— en vez de dejar que
   la petición avance y falle adentro por una razón que el usuario no
   escribió.

   Transacción: la abre `_Insertar` si nadie la abrió antes; cuando
   llama el servicio, la abrió el servicio y el `ROLLBACK` es uno solo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_MovimientosInventario_AutorizarNegativo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MovimientosInventario_AutorizarNegativo;
GO

CREATE PROCEDURE dbo.sp_MovimientosInventario_AutorizarNegativo
    @ProductoID          INT,
    @BodegaID            INT,
    @TipoMovInventarioID INT,
    /** Siempre **positiva**: el signo lo pone el tipo (§2.e del #87). */
    @Cantidad            DECIMAL(9, 2),
    @UsuarioID           INT,
    /** Criterio 3: **obligatorio**, y con algo más que espacios. */
    @Motivo              VARCHAR(300),
    @DocumentoReferencia VARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Motivo = NULLIF(LTRIM(RTRIM(ISNULL(@Motivo, ''))), '');

    IF @Motivo IS NULL
    BEGIN
        THROW 51517, 'Debe indicar el motivo de la autorización de existencia negativa.', 1;
    END

    /*
     * **`@PermiteNegativo = 1` fijo, no un parámetro.** Es lo que este procedimiento significa: si
     * viniera de afuera, el endpoint de autorizar podría llamarse sin autorizar y el nombre mentiría.
     *
     * La comprobación del permiso la hace la API con la sesión (`@RequierePermiso`), no el cuerpo de la
     * petición: una bandera enviada por el cliente no autoriza nada.
     */
    EXEC dbo.sp_MovimientosInventario_Insertar
            @ProductoID          = @ProductoID,
            @BodegaID            = @BodegaID,
            @TipoMovInventarioID = @TipoMovInventarioID,
            @Cantidad            = @Cantidad,
            @UsuarioID           = @UsuarioID,
            @DocumentoReferencia = @DocumentoReferencia,
            @Observaciones       = NULL,
            @PermiteNegativo     = 1,
            @MotivoAutorizacion  = @Motivo;
END;
GO
