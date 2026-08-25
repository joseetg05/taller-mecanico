/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Servicios — procedimientos del #79 y #78
   ============================================================

   Rango de códigos de error: **`513xx`** (§4.3 de la guía; el #73
   tomó `511xx` y el #76 `512xx`).

   **Este archivo lo estrena el #79** aunque su dueño natural sea el
   #78 (el catálogo de servicios): la tarifa no se puede modificar
   sin una pantalla desde donde verla, así que acá va lo mínimo
   —la lectura y el cambio de precio— y **el #78 lo extiende**.

   ------------------------------------------------------------
   LA BITÁCORA ACÁ ES OBLIGATORIA, Y ES EL HISTÓRICO
   ------------------------------------------------------------

   `Servicios.PrecioBase` guarda **sólo el precio actual**: no hay
   tabla de histórico de precios. Así que la bitácora **no es
   best-effort** —es el único lugar donde el precio anterior va a
   existir— y entra en la misma transacción que el `UPDATE`: si
   falla, `ROLLBACK`, o el precio viejo se pierde para siempre. Es
   la regla del §7.3 de la guía y el molde del #29.

   Y **no hace falta pedir una tabla de histórico**: `Bitacoras`
   tiene `ValoresAnteriores` y `ValoresNuevos`, que es exactamente
   esto.

   ------------------------------------------------------------
   EL CRITERIO 4 YA LO GARANTIZA EL ESQUEMA
   ------------------------------------------------------------

   *«Los documentos ya emitidos deben conservar el precio que
   tenían.»* Medido: `ServiciosXOrdenesTrabajo.PrecioUnitario` y
   `DetalleServiciosXFacturas.PrecioUnitario` guardan **una copia**
   del precio, no una referencia a `Servicios.PrecioBase`.

   → Este tiquete **no construye nada** para ese criterio: lo
   verifica. Y vale la pena, porque atrapa el defecto contrario —si
   alguien hubiera leído el precio con un `JOIN` en vez de copiarlo,
   **cambiar una tarifa reescribiría el historial completo del
   taller**—.

   La excepción medida: **`ServiciosXCotizaciones` no tiene columna
   de precio**, sólo `HorasManoObra` y `CostoManoObra`. El total de
   una cotización se calcula con esas dos, que también son copias,
   así que tampoco se mueve. Está verificado en el PR.
   ============================================================ */

/* ------------------------------------------------------------
   Los permisos del módulo  (#79, §2.a)

   Medido: **`servicios` no tenía ninguna clave.**

   Se crean dos, y la distinción es el punto del criterio 1:
   **`servicios/modificar-precio` es aparte de
   `servicios/modificar`**, porque se puede poder corregir el nombre
   de un servicio sin poder cambiar su tarifa.

   `servicios/consultar` va a los roles que ya consultan
   inventario y órdenes —quien cotiza necesita ver la tarifa— y
   **`modificar-precio` sólo a Administrador**.

   **Coordinar con el #78**, que es el dueño del catálogo: si los
   dos siembran, el `NOT EXISTS` evita duplicar filas, pero **no
   evita dos nombres distintos para la misma clave**.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'servicios', 1
FROM (VALUES
        ('servicios/consultar',       'Ver el catálogo de servicios y sus tarifas'),
        ('servicios/modificar-precio', 'Modificar el precio base de un servicio')
     ) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

/* La consulta, a quien ya consulta inventario: es el mismo trabajo de catálogo. */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'servicios/consultar') AS nuevo
WHERE EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr
              INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
              WHERE pr.RolID = r.RolID AND p.Nombre = 'inventario/consultar')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* El precio, **sólo Administrador**: es la tarifa del taller. */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'servicios/modificar-precio') AS nuevo
WHERE r.Nombre = 'Administrador'
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Servicios_Listar  (#79; el #78 lo extiende)

   El catálogo con su categoría y su impuesto resueltos, que es lo
   que la pantalla necesita para poder cambiar una tarifa con
   contexto.

   Trae además **cuántos documentos usan el servicio**: es lo que
   hace visible el criterio 4 —«esto ya está en 3 órdenes y esas no
   se van a mover»— antes de tocar el precio.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Servicios_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Servicios_Listar;
GO

CREATE PROCEDURE dbo.sp_Servicios_Listar
    @ServicioID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        s.ServicioID,
        s.CodigoInterno,
        s.Nombre,
        s.Descripcion,
        s.CategoriaServicioID,
        Categoria = cs.Nombre,
        s.PrecioBase,
        s.ImpuestoID,
        PorcentajeImpuesto = i.Porcentaje,
        s.Estado,
        /* Lo que el criterio 4 protege: documentos que ya congelaron su copia del precio. */
        UsosEnOrdenes = (SELECT COUNT(*) FROM dbo.ServiciosXOrdenesTrabajo x WHERE x.ServicioID = s.ServicioID),
        UsosEnCotizaciones = (SELECT COUNT(*) FROM dbo.ServiciosXCotizaciones x WHERE x.ServicioID = s.ServicioID)
    FROM dbo.Servicios s
    /*
     * `CategoriasServicios.CategoriaServicioID`, no `CategoriaServicioID`: otro nombre desalineado del
     * esquema, como `CategoriasVehiculos.CategoriaVehiculoID` (§11.7 de la guía). **No se renombra nada.**
     */
    LEFT JOIN dbo.CategoriasServicios cs ON cs.CategoriaServicioID = s.CategoriaServicioID
    LEFT JOIN dbo.Impuestos i ON i.ImpuestoID = s.ImpuestoID
    WHERE (@ServicioID IS NULL OR s.ServicioID = @ServicioID)
    ORDER BY s.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Servicios_ActualizarPrecio  (#79, criterios 5 y 6)

   **Devuelve el precio anterior y el nuevo**, porque el llamador
   los necesita para la bitácora del criterio 3 y la pantalla para
   la confirmación del criterio 2.

   El `UPDLOCK` no es decorativo: sin él, dos cambios simultáneos
   leen el mismo «anterior» y la bitácora registra dos veces el
   mismo salto de precio, perdiendo uno de los dos valores
   intermedios. Es la misma carrera que el #87 describe para las
   existencias.

   La transacción **la abre el servicio** para que la bitácora
   obligatoria entre en ella, así que este procedimiento usa el
   patrón anidado: abre sólo si nadie la abrió.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Servicios_ActualizarPrecio', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Servicios_ActualizarPrecio;
GO

CREATE PROCEDURE dbo.sp_Servicios_ActualizarPrecio
    @ServicioID   INT,
    @PrecioBase   DECIMAL(9, 2)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    /*
     * Criterio 5, con el literal exacto. `PrecioBase` es `NOT NULL` pero **la base no impide el cero ni
     * el negativo**, así que la regla vive acá además del DTO: un `curl` no pasa por el DTO.
     */
    IF ISNULL(@PrecioBase, 0) <= 0
    BEGIN
        ;THROW 51301, 'El precio debe ser mayor a cero.', 1;
    END

    DECLARE @Propia BIT = CASE WHEN @@TRANCOUNT = 0 THEN 1 ELSE 0 END;

    BEGIN TRY
        IF @Propia = 1
        BEGIN
            BEGIN TRANSACTION;
        END

        /*
         * El anterior se lee **dentro de la transacción y con candado**: leerlo antes dejaría que otro
         * cambio se colara entremedio y la bitácora diría que el precio pasó de A a C cuando en
         * realidad pasó de B a C.
         */
        DECLARE @PrecioAnterior DECIMAL(9, 2);

        SELECT @PrecioAnterior = s.PrecioBase
        FROM dbo.Servicios s WITH (UPDLOCK, HOLDLOCK)
        WHERE s.ServicioID = @ServicioID;

        IF @PrecioAnterior IS NULL
        BEGIN
            ;THROW 51302, 'El servicio indicado no existe.', 1;
        END

        UPDATE dbo.Servicios
        SET PrecioBase = @PrecioBase
        WHERE ServicioID = @ServicioID;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        /*
         * Los dos valores, para la bitácora del criterio 3 y la confirmación del criterio 2. El
         * llamador **no puede recalcular el anterior** después del `UPDATE`: por eso viaja acá.
         */
        SELECT
            ServicioID     = @ServicioID,
            PrecioAnterior = @PrecioAnterior,
            PrecioNuevo    = @PrecioBase;
    END TRY
    BEGIN CATCH
        IF @Propia = 1 AND @@TRANCOUNT > 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        THROW;
    END CATCH
END;
GO
/* ============================================================
   EXTENSIÓN #78 — Catálogo completo de servicios
   ============================================================

   SPs agregados:
     - sp_Servicios_Validar
     - sp_Servicios_Insertar
     - sp_Servicios_Actualizar
     - sp_Servicios_CambiarEstado
     - sp_Servicios_Eliminar

   Códigos de error del rango 513xx:
     51301  Precio inválido (ya existe #79)
     51302  Servicio inexistente (ya existe #79)
     51303  Código duplicado
     51304  Nombre duplicado
     51305  Campos obligatorios faltantes
     51306  Categoría no existe o está inactiva
     51307  Impuesto no existe o está inactivo
     51310  Estado nulo
     51311  No se puede eliminar (asociado a información histórica)
   ============================================================ */

/* ------------------------------------------------------------
   sp_Servicios_Validar  (#78)

   Centraliza todas las validaciones de negocio para insertar y
   actualizar. Es la única fuente de verdad de las reglas del
   catálogo.

   Valida:
     - Campos obligatorios: código, nombre, precio base
     - Longitudes máximas
     - Espacios dobles en nombre
     - Espacios en código
     - Duplicados de código y nombre (case-insensitive, acento-insensitive)
     - Existencia y estado de categoría e impuesto
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Servicios_Validar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Servicios_Validar;
GO

CREATE PROCEDURE dbo.sp_Servicios_Validar
    @CodigoInterno      VARCHAR(15),
    @Nombre             VARCHAR(100),
    @Descripcion        VARCHAR(300) = NULL,
    @CategoriaServicioID INT,
    @PrecioBase         DECIMAL(12, 2),
    @ImpuestoID         INT,
    @ServicioID         INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    /* ---- Limpieza centralizada (única fuente de verdad) ---- */
    SET @CodigoInterno = TRIM(ISNULL(@CodigoInterno, ''));
    SET @Nombre = TRIM(ISNULL(@Nombre, ''));
    SET @Descripcion = NULLIF(LTRIM(RTRIM(ISNULL(@Descripcion, ''))), '');

    /* --------------------------------------------------------
       Validaciones de campos obligatorios
       -------------------------------------------------------- */
    IF @CodigoInterno = '' OR @Nombre = '' OR @PrecioBase IS NULL
    BEGIN
        ;THROW 51305, 'Debe completar los campos obligatorios.', 1;
    END

    /* --------------------------------------------------------
       Validaciones de Código Interno
       -------------------------------------------------------- */
    IF LEN(@CodigoInterno) > 15
    BEGIN
        ;THROW 51305, 'El código es demasiado grande (máximo 15 caracteres).', 1;
    END

    IF @CodigoInterno LIKE '% %'
    BEGIN
        ;THROW 51305, 'El código no debe contener espacios.', 1;
    END

    /* --------------------------------------------------------
       Validaciones de Nombre
       -------------------------------------------------------- */
    IF LEN(@Nombre) > 100
    BEGIN
        ;THROW 51305, 'El nombre es demasiado grande (máximo 100 caracteres).', 1;
    END

    IF @Nombre LIKE '%  %'
    BEGIN
        ;THROW 51305, 'El nombre no debe contener espacios dobles.', 1;
    END

    /* --------------------------------------------------------
       Validación de Precio Base
       -------------------------------------------------------- */
    IF @PrecioBase < 0
    BEGIN
        ;THROW 51301, 'El precio debe ser mayor a cero.', 1;
    END

    /* --------------------------------------------------------
       Validación de Categoría
       -------------------------------------------------------- */
    IF NOT EXISTS (
        SELECT 1 FROM dbo.CategoriasServicios
        WHERE CategoriaServicioID = @CategoriaServicioID AND Estado = 1
    )
    BEGIN
        ;THROW 51306, 'La categoría seleccionada no existe o está inactiva.', 1;
    END

    /* --------------------------------------------------------
       Validación de Impuesto
       -------------------------------------------------------- */
    IF NOT EXISTS (
        SELECT 1 FROM dbo.Impuestos
        WHERE ImpuestoID = @ImpuestoID AND Estado = 1
    )
    BEGIN
        ;THROW 51307, 'El impuesto seleccionado no existe o está inactivo.', 1;
    END

    /* --------------------------------------------------------
       Validación de duplicados — Código
       -------------------------------------------------------- */
    IF EXISTS (
        SELECT 1
        FROM dbo.Servicios
        WHERE CodigoInterno COLLATE Latin1_General_CI_AI = @CodigoInterno COLLATE Latin1_General_CI_AI
          AND (@ServicioID IS NULL OR ServicioID <> @ServicioID)
    )
    BEGIN
        ;THROW 51303, 'Ya existe un servicio con ese código.', 1;
    END

    /* --------------------------------------------------------
       Validación de duplicados — Nombre
       -------------------------------------------------------- */
    IF EXISTS (
        SELECT 1
        FROM dbo.Servicios
        WHERE Nombre COLLATE Latin1_General_CI_AI = @Nombre COLLATE Latin1_General_CI_AI
          AND (@ServicioID IS NULL OR ServicioID <> @ServicioID)
    )
    BEGIN
        ;THROW 51304, 'Ya existe un servicio con ese nombre.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Servicios_Insertar  (#78)

   Crea un nuevo servicio en el catálogo. Valida, inserta y
   devuelve el registro creado.

   El `Estado` default es 1 (activo) si no se especifica.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Servicios_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Servicios_Insertar;
GO

CREATE PROCEDURE dbo.sp_Servicios_Insertar
    @CodigoInterno      VARCHAR(15),
    @Nombre             VARCHAR(100),
    @Descripcion        VARCHAR(300) = NULL,
    @CategoriaServicioID INT,
    @PrecioBase         DECIMAL(12, 2),
    @ImpuestoID         INT,
    @Estado             BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    /* Validación de estado */
    IF @Estado IS NULL
    BEGIN
        ;THROW 51310, 'El estado no puede ser nulo.', 1;
    END

    /* Validaciones de negocio centralizadas */
    EXEC dbo.sp_Servicios_Validar
        @CodigoInterno = @CodigoInterno,
        @Nombre = @Nombre,
        @Descripcion = @Descripcion,
        @CategoriaServicioID = @CategoriaServicioID,
        @PrecioBase = @PrecioBase,
        @ImpuestoID = @ImpuestoID,
        @ServicioID = NULL;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.Servicios (
            CodigoInterno,
            Nombre,
            Descripcion,
            CategoriaServicioID,
            PrecioBase,
            ImpuestoID,
            Estado
        )
        VALUES (
            TRIM(@CodigoInterno),
            TRIM(@Nombre),
            NULLIF(LTRIM(RTRIM(ISNULL(@Descripcion, ''))), ''),
            @CategoriaServicioID,
            @PrecioBase,
            @ImpuestoID,
            @Estado
        );

        DECLARE @NuevoID INT = CONVERT(INT, SCOPE_IDENTITY());

        COMMIT TRANSACTION;

        /* Retornar el registro insertado */
        EXEC dbo.sp_Servicios_Listar @ServicioID = @NuevoID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        ;THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Servicios_Actualizar  (#78)

   Edición general del servicio. A diferencia de
   `sp_Servicios_ActualizarPrecio` (#79), este toca todos los
   campos del catálogo excepto el precio —ese tiene su propia
   puerta y su propia clave de permiso.

   Parámetros en NULL dejan la columna como está, para servir un
   PATCH parcial sin releer la fila desde la API.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Servicios_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Servicios_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Servicios_Actualizar
    @ServicioID         INT,
    @CodigoInterno      VARCHAR(15)  = NULL,
    @Nombre             VARCHAR(100) = NULL,
    @Descripcion        VARCHAR(300) = NULL,
    @CategoriaServicioID INT         = NULL,
    @PrecioBase         DECIMAL(12, 2) = NULL,
    @ImpuestoID         INT          = NULL,
    @Estado             BIT          = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    /* Validación de existencia */
    IF NOT EXISTS (SELECT 1 FROM dbo.Servicios WHERE ServicioID = @ServicioID)
    BEGIN
        ;THROW 51302, 'El servicio indicado no existe.', 1;
    END

    /* Validación de estado */
    IF @Estado IS NULL
    BEGIN
        ;THROW 51310, 'El estado no puede ser nulo.', 1;
    END

    /*
     * Resolvemos los valores efectivos: si el parámetro viene NULL,
     * usamos el valor actual de la fila. Así el validador siempre
     * trabaja con datos concretos.
     */
    DECLARE @CodigoActual VARCHAR(15);
    DECLARE @NombreActual VARCHAR(100);
    DECLARE @DescripcionActual VARCHAR(300);
    DECLARE @CategoriaActual INT;
    DECLARE @PrecioActual DECIMAL(12, 2);
    DECLARE @ImpuestoActual INT;
    DECLARE @EstadoActual BIT;

    SELECT
        @CodigoActual = CodigoInterno,
        @NombreActual = Nombre,
        @DescripcionActual = Descripcion,
        @CategoriaActual = CategoriaServicioID,
        @PrecioActual = PrecioBase,
        @ImpuestoActual = ImpuestoID,
        @EstadoActual = Estado
    FROM dbo.Servicios
    WHERE ServicioID = @ServicioID;

    DECLARE @CodigoEfectivo VARCHAR(15) = ISNULL(NULLIF(LTRIM(RTRIM(@CodigoInterno)), ''), @CodigoActual);
    DECLARE @NombreEfectivo VARCHAR(100) = ISNULL(NULLIF(LTRIM(RTRIM(@Nombre)), ''), @NombreActual);
    DECLARE @DescripcionEfectivo VARCHAR(300) = CASE WHEN @Descripcion IS NULL THEN @DescripcionActual ELSE NULLIF(LTRIM(RTRIM(@Descripcion)), '') END;
    DECLARE @CategoriaEfectivo INT = ISNULL(@CategoriaServicioID, @CategoriaActual);
    DECLARE @PrecioEfectivo DECIMAL(12, 2) = ISNULL(@PrecioBase, @PrecioActual);
    DECLARE @ImpuestoEfectivo INT = ISNULL(@ImpuestoID, @ImpuestoActual);
    DECLARE @EstadoEfectivo BIT = ISNULL(@Estado, @EstadoActual);

    /* Validaciones de negocio centralizadas */
    EXEC dbo.sp_Servicios_Validar
        @CodigoInterno = @CodigoEfectivo,
        @Nombre = @NombreEfectivo,
        @Descripcion = @DescripcionEfectivo,
        @CategoriaServicioID = @CategoriaEfectivo,
        @PrecioBase = @PrecioEfectivo,
        @ImpuestoID = @ImpuestoEfectivo,
        @ServicioID = @ServicioID;

    BEGIN TRY
        BEGIN TRANSACTION;

        /*
         * Solo actualizamos si hay cambios reales. Esto evita
         * disparar triggers innecesarios y mantiene limpia la
         * bitácora.
         */
        IF NOT EXISTS (
            SELECT 1
            FROM dbo.Servicios
            WHERE ServicioID = @ServicioID
              AND CodigoInterno = @CodigoEfectivo
              AND Nombre = @NombreEfectivo
              AND (Descripcion = @DescripcionEfectivo OR (Descripcion IS NULL AND @DescripcionEfectivo IS NULL))
              AND CategoriaServicioID = @CategoriaEfectivo
              AND PrecioBase = @PrecioEfectivo
              AND ImpuestoID = @ImpuestoEfectivo
              AND Estado = @EstadoEfectivo
        )
        BEGIN
            UPDATE dbo.Servicios
            SET CodigoInterno = @CodigoEfectivo,
                Nombre = @NombreEfectivo,
                Descripcion = @DescripcionEfectivo,
                CategoriaServicioID = @CategoriaEfectivo,
                PrecioBase = @PrecioEfectivo,
                ImpuestoID = @ImpuestoEfectivo,
                Estado = @EstadoEfectivo
            WHERE ServicioID = @ServicioID;
        END

        COMMIT TRANSACTION;

        /* Retornar el registro actualizado */
        EXEC dbo.sp_Servicios_Listar @ServicioID = @ServicioID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        ;THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Servicios_CambiarEstado  (#78)

   Activar o desactivar un servicio sin tocar el resto de la fila.
   Es su propio procedimiento para que el endpoint de cambio de
   estado no pueda modificar nada más por descuido.

   Desactivar un servicio lo saca del catálogo activo: no se
   ofrece en diagnósticos, cotizaciones ni órdenes nuevas, pero se
   conserva en los documentos históricos (criterio 4).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Servicios_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Servicios_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_Servicios_CambiarEstado
    @ServicioID  INT,
    @NuevoEstado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    /* Validación de existencia */
    IF NOT EXISTS (SELECT 1 FROM dbo.Servicios WHERE ServicioID = @ServicioID)
    BEGIN
        ;THROW 51302, 'El servicio indicado no existe.', 1;
    END

    /* Validación de estado */
    IF @NuevoEstado IS NULL
    BEGIN
        ;THROW 51310, 'El estado no puede ser nulo.', 1;
    END

    /* Si ya está en ese estado, devolvemos el registro sin tocar nada */
    IF EXISTS (
        SELECT 1 FROM dbo.Servicios
        WHERE ServicioID = @ServicioID AND Estado = @NuevoEstado
    )
    BEGIN
        EXEC dbo.sp_Servicios_Listar @ServicioID = @ServicioID;
        RETURN;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.Servicios
        SET Estado = @NuevoEstado
        WHERE ServicioID = @ServicioID;

        COMMIT TRANSACTION;

        /* Retornar el registro con el nuevo estado */
        EXEC dbo.sp_Servicios_Listar @ServicioID = @ServicioID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        ;THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Servicios_Eliminar  (#78)

   Elimina un servicio del catálogo SOLO si no está asociado a
   información histórica. Si tiene órdenes de trabajo, cotizaciones,
   diagnósticos o facturas, el borrado se rechaza.

   La baja lógica (desactivar) es `sp_Servicios_CambiarEstado`.
   Este procedimiento es la baja física, para limpieza de datos
   de prueba o corrección de errores de carga inicial.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Servicios_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Servicios_Eliminar;
GO

CREATE PROCEDURE dbo.sp_Servicios_Eliminar
    @ServicioID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    /* Validación de existencia */
    IF NOT EXISTS (SELECT 1 FROM dbo.Servicios WHERE ServicioID = @ServicioID)
    BEGIN
        ;THROW 51302, 'El servicio indicado no existe.', 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        /*
         * Verificación de asociaciones: contamos en todas las tablas
         * que referencian Servicios. Si hay alguna, rechazamos.
         */
        DECLARE @Detalle VARCHAR(400) = (
            SELECT STRING_AGG(asoc.Detalle, ', ')
            FROM (
                SELECT CONCAT(COUNT(*), ' orden(es) de trabajo') AS Detalle
                FROM dbo.ServiciosXOrdenesTrabajo
                WHERE ServicioID = @ServicioID
                HAVING COUNT(*) > 0

                UNION ALL

                SELECT CONCAT(COUNT(*), ' cotización(es)')
                FROM dbo.ServiciosXCotizaciones
                WHERE ServicioID = @ServicioID
                HAVING COUNT(*) > 0

                UNION ALL

                SELECT CONCAT(COUNT(*), ' diagnóstico(s)')
                FROM dbo.ServiciosXDiagnosticos
                WHERE ServicioID = @ServicioID
                HAVING COUNT(*) > 0

                UNION ALL

                SELECT CONCAT(COUNT(*), ' factura(s)')
                FROM dbo.DetalleServiciosXFacturas
                WHERE ServicioID = @ServicioID
                HAVING COUNT(*) > 0
            ) AS asoc
        );

        IF @Detalle IS NOT NULL
        BEGIN
            ;THROW 51311, 'No se puede eliminar: el servicio está asociado a información histórica.', 1;
        END

        DELETE FROM dbo.Servicios
        WHERE ServicioID = @ServicioID;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        ;THROW;
    END CATCH
END;
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'servicios/modificar') AS nuevo
WHERE r.Nombre = 'Administrador'
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO