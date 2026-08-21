/* ============================================================
   Órdenes de trabajo — procedimientos del #65 (y base del #63)
   ============================================================

   **Este archivo tiene el único procedimiento que inserta en
   `OrdenesTrabajo`.** El #63 —convertir una cotización en orden— no
   escribe su propio `INSERT`: valida lo suyo, arma las líneas
   aprobadas y **llama a `sp_OrdenesTrabajo_Insertar`**. Si cada
   tiquete escribiera el suyo, el consecutivo, el estado inicial y el
   historial divergirían (§2.b del #65).

   Por eso este tiquete se implementó **antes** del #63, aunque tenga
   número mayor.

   ------------------------------------------------------------
   EL HALLAZGO QUE HAY QUE LLEVAR AL DUEÑO DEL ESQUEMA
   ------------------------------------------------------------

   **`OrdenesTrabajo.CotizacionID` es `NOT NULL`.**

   El criterio 1 describe una orden creada desde cero —el botón es
   «Nueva orden»— y el criterio 2 trata la cotización como un caso
   *opcional*. Pero en la base **toda orden nace de una cotización**,
   así que el flujo «Nueva orden sin cotización» **no es
   representable hoy**.

   Lo que se hizo, que es la recomendación de §2.a:

     - `@CotizacionID` es un parámetro **opcional por diseño**, y todo
       el camino —DTO, servicio, front, mock— lo trata como opcional;
     - el `INSERT` **exige cotización únicamente porque la columna lo
       exige hoy**, y el mensaje lo dice con esas palabras;
     - el día que la columna admita nulos, **no hay que reescribir
       nada**: se borra una validación.

   Lo que **no** se hizo, y conviene que se sepa: no se crea una
   «cotización mínima automática» para las órdenes directas. Eso
   metería datos falsos en el módulo del dinero para satisfacer una
   llave.

   **Hay que pedirle al dueño del esquema que la columna sea
   nullable.** Anotado en `docs/DUDAS-41-65.md` junto con lo de
   `Aprobado` por línea.

   ------------------------------------------------------------
   OTRAS DOS COSAS QUE LA BASE NO DICE
   ------------------------------------------------------------

   **`FechaEstimadaEntrega` es nullable**, pero el criterio 3 la pide
   obligatoria: es una **regla de aplicación**, no de base, así que se
   valida acá y en el DTO. La base la dejaría pasar.

   **`ClienteID` se deriva del vehículo** (§2.c). No está en la lista
   de obligatorios del criterio 3, y pedirlo permitiría registrar una
   orden cuyo cliente no es el dueño del carro.

   Y un detalle de nombres: la columna de la cabecera es
   **`EstadoOrdenID`**, la llave del catálogo es
   **`EstadoOrdenTrabajoID`**. Están desalineados en el esquema
   oficial, como `CategoriasVehiculos` en el #44.
   ============================================================ */

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_SembrarEstados  (#65, criterio 4)

   `EstadosOrdenTrabajo` estaba **vacía** y el criterio 4 exige dejar
   la orden en `'Registrada'`. Se siembra el ciclo completo que la
   fase necesita, no sólo el primer estado: el #63 consume la misma
   tabla y los tiquetes de seguimiento van a necesitar el resto.

   Idempotente y por nombre, como todas las semillas de esta fase.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_SembrarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_SembrarEstados;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_SembrarEstados
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.EstadosOrdenTrabajo (Nombre, Estado)
    SELECT e.Nombre, 1
    FROM (VALUES ('Registrada'), ('En proceso'), ('En espera de repuestos'),
                 ('Finalizada'), ('Entregada'), ('Cancelada')) AS e(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosOrdenTrabajo x WHERE LOWER(x.Nombre) = LOWER(e.Nombre));

    SELECT EstadoOrdenTrabajoID, Nombre, Estado FROM dbo.EstadosOrdenTrabajo ORDER BY EstadoOrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   Los permisos del módulo  (#65)

   **`ordenes/consultar`, `ordenes/registrar`, `ordenes/aprobar` y
   `ordenes/cerrar` ya existían** en el catálogo desde el #22 — al
   contrario de las claves de cotizaciones, que el #60 tuvo que
   crear (escrito así y no con el comodín porque una barra y un
   asterisco **abren un comentario anidado** en T-SQL y el archivo
   deja de aplicar: la lección del #48). Lo que
   hay que verificar es la otra mitad, la lección del #44: **que
   estén asignadas en `PermisosXRoles`**, porque una clave en
   `Permisos` sin asignación da 403 hasta para el administrador.
   ------------------------------------------------------------ */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, p.PermisoID
FROM dbo.Permisos p
CROSS JOIN dbo.Roles r
WHERE p.Nombre IN ('ordenes/consultar', 'ordenes/registrar')
  /* A los roles que ya pueden registrar diagnósticos: es el mismo trabajo de taller. */
  AND EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr
              INNER JOIN dbo.Permisos px ON px.PermisoID = pr.PermisoID
              WHERE pr.RolID = r.RolID AND px.Nombre = 'diagnosticos/registrar')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles x WHERE x.RolID = r.RolID AND x.PermisoID = p.PermisoID);
GO

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_Listar  (#65)

   La lectura del módulo, con las dos listas anidadas como JSON.

   **Los precios salen de la línea**, no del catálogo: la orden
   hereda los precios que la cotización congeló, y volver a leerlos
   del catálogo mostraría el precio de hoy. Es la misma regla que el
   #47 documentó y que el #60 aplica.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_Listar;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_Listar
    @OrdenTrabajoID INT       = NULL,
    @ClienteID      INT       = NULL,
    @VehiculoID     INT       = NULL,
    @CotizacionID   INT       = NULL,
    @EstadoOrdenID  INT       = NULL,
    @Prioridad      VARCHAR(15) = NULL,
    @Desde          DATETIME2 = NULL,
    @Hasta          DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        ot.OrdenTrabajoID,
        ot.CodigoOrdenTrabajo,
        ot.CotizacionID,
        co.CodigoCotizacion,
        ot.ClienteID,
        cl.Nombre AS ClienteNombre,
        ot.VehiculoID,
        v.Placa,
        ma.Nombre AS Marca,
        mo.Nombre AS Modelo,
        ot.FechaApertura,
        ot.FechaEstimadaEntrega,
        ot.Prioridad,
        ot.EstadoOrdenID,
        eo.Nombre AS Estado,
        ot.Observaciones,
        Servicios = ISNULL((
            SELECT sxo.ServicioXOrdenTrabajoID AS id, sxo.ServicioID AS servicioId,
                   sv.Nombre AS nombre, sv.CodigoInterno AS codigoInterno,
                   sxo.Cantidad AS cantidad, sxo.PrecioUnitario AS precioUnitario
            FROM dbo.ServiciosXOrdenTrabajo sxo
            LEFT JOIN dbo.Servicios sv ON sv.ServicioID = sxo.ServicioID
            WHERE sxo.OrdenTrabajoID = ot.OrdenTrabajoID
            ORDER BY sxo.ServicioXOrdenTrabajoID ASC
            FOR JSON PATH
        ), '[]'),
        Repuestos = ISNULL((
            SELECT rxo.RepuestoXOrdenTrabajoID AS id, rxo.ProductoID AS productoId,
                   pr.Nombre AS nombre, pr.CodigoInterno AS codigoInterno,
                   rxo.Cantidad AS cantidad, rxo.PrecioUnitario AS precioUnitario,
                   /*
                    * Criterio 2 del #68: la existencia **sumada entre bodegas**, con el mismo criterio
                    * que el #55 usó en el diagnóstico. Decir «hay 4» cuando hay 3 en una bodega y 1 en
                    * otra es cierto; elegir una escondería el resto. El desglose por bodega es del #89.
                    */
                   existencia = ISNULL((SELECT SUM(ex.ExistenciaActual) FROM dbo.ExistenciasProductos ex
                                        WHERE ex.ProductoID = rxo.ProductoID), 0)
            FROM dbo.RepuestosXOrdenTrabajo rxo
            LEFT JOIN dbo.Productos pr ON pr.ProductoID = rxo.ProductoID
            WHERE rxo.OrdenTrabajoID = ot.OrdenTrabajoID
            ORDER BY rxo.RepuestoXOrdenTrabajoID ASC
            FOR JSON PATH
        ), '[]'),
        /*
         * El total del criterio 5 del #68. **`OrdenesTrabajo` no tiene columna de total** —lo encontró
         * el #43—, así que se calcula, y **con la misma fórmula que `sp_Clientes_ListarReparaciones`**:
         * `SUM(Cantidad * PrecioUnitario)` de las dos tablas de detalle, y `NULL` cuando no hay
         * ninguna línea. Si acá se sumara distinto, el historial del cliente (#43), el del vehículo
         * (#47) y el detalle de la orden mostrarían tres números para lo mismo.
         *
         * **La mano de obra de `EmpleadosXOrdenTrabajo` no entra en `Total`**, justamente porque el #43
         * no la suma. Viaja aparte en `TotalManoObra` para que el #69 y el #72 decidan si consolidan
         * los dos números —y si lo hacen, tienen que hacerlo en las tres pantallas a la vez—.
         */
        Total = (SELECT CASE WHEN t.Repuestos IS NULL AND t.Servicios IS NULL
                             THEN NULL ELSE ISNULL(t.Repuestos, 0) + ISNULL(t.Servicios, 0) END
                 FROM (SELECT
                          (SELECT SUM(r.Cantidad * r.PrecioUnitario) FROM dbo.RepuestosXOrdenTrabajo r WHERE r.OrdenTrabajoID = ot.OrdenTrabajoID) AS Repuestos,
                          (SELECT SUM(sx.Cantidad * sx.PrecioUnitario) FROM dbo.ServiciosXOrdenTrabajo sx WHERE sx.OrdenTrabajoID = ot.OrdenTrabajoID) AS Servicios) t),
        TotalManoObra = (SELECT SUM(ISNULL(e.HorasTrabajadas, 0) * ISNULL(e.CostoHora, 0))
                         FROM dbo.EmpleadosXOrdenTrabajo e WHERE e.OrdenTrabajoID = ot.OrdenTrabajoID),
        /* El historial del criterio 4, para que el detalle lo muestre sin una segunda llamada. */
        Historial = ISNULL((
            SELECT h.HistorialEstadoOTID AS id, h.EstadoOrdenTrabajoID AS estadoOrdenId,
                   eh.Nombre AS estado, h.UsuarioID AS usuarioId,
                   usuarioNombre = ISNULL(em.Nombre, u.NombreUsuario),
                   h.FechaHora AS fechaHora, h.Observaciones AS observaciones
            FROM dbo.HistorialEstadosOrdenesTrabajo h
            LEFT JOIN dbo.EstadosOrdenTrabajo eh ON eh.EstadoOrdenTrabajoID = h.EstadoOrdenTrabajoID
            LEFT JOIN dbo.Usuarios u ON u.UsuarioID = h.UsuarioID
            LEFT JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
            WHERE h.OrdenTrabajoID = ot.OrdenTrabajoID
            ORDER BY h.FechaHora ASC, h.HistorialEstadoOTID ASC
            FOR JSON PATH
        ), '[]')
    FROM dbo.OrdenesTrabajo ot
    INNER JOIN dbo.Clientes            cl ON cl.ClienteID          = ot.ClienteID
    INNER JOIN dbo.Vehiculos           v  ON v.VehiculoID          = ot.VehiculoID
    LEFT  JOIN dbo.MarcasVehiculos     ma ON ma.MarcaVehiculoID    = v.MarcaID
    LEFT  JOIN dbo.ModelosVehiculos    mo ON mo.ModeloVehiculoID   = v.ModeloID
    LEFT  JOIN dbo.EstadosOrdenTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenID
    LEFT  JOIN dbo.Cotizacion          co ON co.CotizacionID       = ot.CotizacionID
    WHERE (@OrdenTrabajoID IS NULL OR ot.OrdenTrabajoID = @OrdenTrabajoID)
      AND (@ClienteID      IS NULL OR ot.ClienteID      = @ClienteID)
      AND (@VehiculoID     IS NULL OR ot.VehiculoID     = @VehiculoID)
      AND (@CotizacionID   IS NULL OR ot.CotizacionID   = @CotizacionID)
      AND (@EstadoOrdenID  IS NULL OR ot.EstadoOrdenID  = @EstadoOrdenID)
      AND (@Prioridad      IS NULL OR ot.Prioridad      = @Prioridad)
      AND (@Desde          IS NULL OR ot.FechaApertura >= @Desde)
      /* El día `Hasta` es **inclusivo**, con la misma convención del #64. */
      AND (@Hasta          IS NULL OR ot.FechaApertura <  DATEADD(DAY, 1, CAST(@Hasta AS DATE)))
    ORDER BY ot.FechaApertura DESC, ot.OrdenTrabajoID DESC;
END;
GO

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_Obtener  (#65)

   Delega, como `sp_Cotizaciones_Obtener` (#64) y
   `sp_Diagnosticos_Obtener` (#59).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_Obtener;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_Obtener
    @OrdenTrabajoID INT
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_Insertar  (#65, criterios 1 a 6)

   **El único procedimiento que inserta en `OrdenesTrabajo`.** Toca
   cuatro tablas —cabecera, servicios, repuestos e historial— en una
   sola transacción con `ROLLBACK` completo, que es lo que el
   criterio 6 pide con letra explícita.

   El consecutivo `ORD-<año>-<4 dígitos>` se genera **adentro**, bajo
   `UPDLOCK, HOLDLOCK`, con el patrón que el #49 dejó. Quinto y
   último de la fase.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_Insertar;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_Insertar
    @VehiculoID           INT,
    /** Criterio 3: obligatoria por regla de aplicación, **nullable en la base**. */
    @FechaEstimadaEntrega DATETIME2,
    @Prioridad            VARCHAR(15),
    @UsuarioID            INT,
    /**
     * **Opcional por diseño** (§2.a). Hoy el `INSERT` la exige porque
     * `OrdenesTrabajo.CotizacionID` es `NOT NULL`; el día que la columna admita nulos, se borra una
     * validación y nada más.
     */
    @CotizacionID         INT           = NULL,
    @Observaciones        VARCHAR(300)  = NULL,
    /** `[{"servicioId":1,"cantidad":2,"precioUnitario":25000}]` */
    @Servicios            NVARCHAR(MAX) = NULL,
    /** `[{"productoId":1,"cantidad":2,"precioUnitario":32000}]` */
    @Repuestos            NVARCHAR(MAX) = NULL,
    /** Lo que queda en el primer registro del historial (criterio 4). */
    @ObservacionHistorial VARCHAR(300)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Observaciones = NULLIF(LTRIM(RTRIM(ISNULL(@Observaciones, ''))), '');
    SET @Prioridad     = NULLIF(LTRIM(RTRIM(ISNULL(@Prioridad, ''))), '');

    /* Criterio 3, el literal exacto: **vehículo y fecha estimada**. */
    IF @VehiculoID IS NULL OR @FechaEstimadaEntrega IS NULL
    BEGIN
        THROW 51001, 'Debe completar los campos obligatorios.', 1;
    END

    /*
     * §2.f: el CHECK de `Prioridad` rebotaría con un error de base en vez del mensaje del criterio 5.
     * Se valida acá con los tres valores exactos, con mayúscula inicial y sin acentos.
     */
    IF @Prioridad IS NULL OR @Prioridad NOT IN ('Baja', 'Media', 'Alta')
    BEGIN
        THROW 51001, 'La prioridad debe ser Baja, Media o Alta.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 51001, 'El usuario que registra la orden no existe.', 1;
    END

    /* El vehículo, y **de él el cliente** (§2.c): así el dueño del carro y el de la orden coinciden. */
    DECLARE @ClienteID INT;

    SELECT @ClienteID = v.ClienteID
    FROM dbo.Vehiculos v
    WHERE v.VehiculoID = @VehiculoID AND v.Estado = 1;

    IF @ClienteID IS NULL
    BEGIN
        THROW 51002, 'El vehículo seleccionado no existe o está inactivo.', 1;
    END

    /*
     * La cotización. **Este es el bloque que desaparece el día que la columna admita nulos.**
     * El mensaje dice la verdad: la orden necesita cotización porque la base lo exige hoy, no porque
     * el requerimiento lo pida.
     */
    IF @CotizacionID IS NULL
    BEGIN
        THROW 51003, 'Hoy toda orden de trabajo debe partir de una cotización: la columna OrdenesTrabajo.CotizacionID no admite nulos. Genere la cotización primero.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Cotizacion WHERE CotizacionID = @CotizacionID)
    BEGIN
        THROW 51003, 'La cotización indicada no existe.', 1;
    END

    /* El vehículo de la orden y el de la cotización tienen que ser el mismo. */
    IF EXISTS (SELECT 1 FROM dbo.Cotizacion WHERE CotizacionID = @CotizacionID AND VehiculoID <> @VehiculoID)
    BEGIN
        THROW 51003, 'La cotización corresponde a otro vehículo.', 1;
    END

    DECLARE @Registrada INT =
        (SELECT TOP 1 EstadoOrdenTrabajoID FROM dbo.EstadosOrdenTrabajo WHERE LOWER(Nombre) = 'registrada' ORDER BY EstadoOrdenTrabajoID);

    IF @Registrada IS NULL
    BEGIN
        THROW 51004, 'Falta el estado ''Registrada'' en el catálogo. Ejecute sp_OrdenesTrabajo_SembrarEstados.', 1;
    END

    BEGIN TRANSACTION;

    /* El quinto consecutivo de la fase, con el patrón del #49. */
    DECLARE @Anio CHAR(4) = CAST(YEAR(SYSDATETIME()) AS CHAR(4));
    DECLARE @Prefijo VARCHAR(12) = CONCAT('ORD-', @Anio, '-');

    DECLARE @Siguiente INT =
        ISNULL((SELECT MAX(CAST(RIGHT(CodigoOrdenTrabajo, 4) AS INT))
                FROM dbo.OrdenesTrabajo WITH (UPDLOCK, HOLDLOCK)
                WHERE CodigoOrdenTrabajo LIKE @Prefijo + '[0-9][0-9][0-9][0-9]'), 0) + 1;

    DECLARE @Codigo VARCHAR(20) = CONCAT(@Prefijo, RIGHT(CONCAT('000', @Siguiente), 4));

    INSERT INTO dbo.OrdenesTrabajo
        (CodigoOrdenTrabajo, CotizacionID, ClienteID, VehiculoID, FechaApertura,
         FechaEstimadaEntrega, Prioridad, EstadoOrdenID, Observaciones)
    VALUES
        (@Codigo, @CotizacionID, @ClienteID, @VehiculoID, SYSDATETIME(),
         @FechaEstimadaEntrega, @Prioridad, @Registrada, @Observaciones);

    DECLARE @OrdenTrabajoID INT = CAST(SCOPE_IDENTITY() AS INT);

    /*
     * Las líneas. **Los precios vienen del llamador**, que los tomó de la cotización aprobada: la
     * orden hereda el precio congelado y el `JOIN` con el catálogo es sólo para comprobar que el
     * servicio o el producto exista y esté activo.
     */
    IF @Servicios IS NOT NULL
    BEGIN
        INSERT INTO dbo.ServiciosXOrdenTrabajo (OrdenTrabajoID, ServicioID, Cantidad, PrecioUnitario)
        SELECT @OrdenTrabajoID, j.servicioId, j.cantidad, j.precioUnitario
        FROM OPENJSON(@Servicios) WITH (
                servicioId     INT            '$.servicioId',
                cantidad       DECIMAL(18, 2) '$.cantidad',
                precioUnitario DECIMAL(18, 2) '$.precioUnitario') j
        INNER JOIN dbo.Servicios sv ON sv.ServicioID = j.servicioId AND sv.Estado = 1
        WHERE ISNULL(j.cantidad, 0) > 0 AND ISNULL(j.precioUnitario, -1) >= 0;
    END

    IF @Repuestos IS NOT NULL
    BEGIN
        INSERT INTO dbo.RepuestosXOrdenTrabajo (OrdenTrabajoID, ProductoID, Cantidad, PrecioUnitario)
        SELECT @OrdenTrabajoID, j.productoId, j.cantidad, j.precioUnitario
        FROM OPENJSON(@Repuestos) WITH (
                productoId     INT            '$.productoId',
                cantidad       DECIMAL(18, 2) '$.cantidad',
                precioUnitario DECIMAL(18, 2) '$.precioUnitario') j
        INNER JOIN dbo.Productos pr ON pr.ProductoID = j.productoId AND pr.Estado = 1
        WHERE ISNULL(j.cantidad, 0) > 0 AND ISNULL(j.precioUnitario, -1) >= 0;
    END

    /*
     * Criterio 4: **el primer registro del historial**, en la misma transacción. `UsuarioID` es
     * `NOT NULL` en esa tabla, así que el procedimiento necesita el usuario — igual que el #57.
     *
     * Esta es la diferencia con `Diagnosticos` y `Cotizacion`: acá el historial de estados **tiene su
     * propia tabla**, no hay que leerlo de `Bitacoras`.
     */
    INSERT INTO dbo.HistorialEstadosOrdenesTrabajo
        (OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID, FechaHora, Observaciones)
    VALUES
        (@OrdenTrabajoID, @Registrada, @UsuarioID, SYSDATETIME(),
         ISNULL(NULLIF(LTRIM(RTRIM(@ObservacionHistorial)), ''), 'Orden registrada.'));

    COMMIT TRANSACTION;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ============================================================
   Líneas de la orden — #68
   ============================================================

   Estas dos tablas **ya se llenaban**: el #63 las escribe al
   convertir una cotización aprobada. Este tiquete agrega la otra
   puerta —editarlas a mano cuando el trabajo cambia—, y con dos
   puertas a la misma tabla **la regla más estricta gana**.

   ------------------------------------------------------------
   CUATRO COSAS QUE HAY QUE SABER ANTES DE TOCAR ESTO
   ------------------------------------------------------------

   **1. El precio lo pone el servidor, no el cliente** (criterio 3).
   Se lee de `Servicios.PrecioBase` o `Productos.PrecioVenta` **al
   insertar** y se congela en la línea. Si viniera en el cuerpo,
   cualquiera fijaría el precio que quiera; y si se leyera del
   catálogo al mostrar, la orden vieja mostraría el precio de hoy.
   El `JOIN` con el catálogo queda **sólo para el nombre y el
   código**.

   **2. El descuento del criterio 1 no se implementa por línea.**
   `ServiciosXOrdenTrabajo` tiene exactamente `Cantidad` y
   `PrecioUnitario`: **no hay columna de descuento**. Lo que **no**
   se hizo es meterlo en el precio unitario, porque eso haría que el
   historial del vehículo (#47) mintiera sobre lo que costó el
   repuesto. El descuento vive donde el esquema lo puso: en la
   cotización, a nivel documento. Pedido de columna anotado.

   **3. Agregar una línea NO descuenta inventario.** Eso es el #70
   (`ORD-07`), con su propia transacción. Si este tiquete
   descontara, el #70 descontaría dos veces. Acá sólo se anota lo
   que la orden va a llevar.

   **4. El excedente se autoriza con un permiso, no con una bandera
   del cuerpo.** El criterio 4 pide «requerir autorización», y una
   bandera que el cliente manda no autoriza nada: la manda cualquiera.
   El servidor mira `inventario/autorizar-negativo` —la clave que el
   #93 va a reusar— del usuario que opera, igual que el #60 con el
   descuento sobre el límite.
   ============================================================ */

/* ------------------------------------------------------------
   El permiso del criterio 4  (#68, §2.d)

   `inventario/autorizar-negativo` **no existía**: el módulo
   `inventario` tenía sólo `consultar` y `ajustar`. Se agrega en
   `config/catalogo-permisos.ts` (que la API siembra al arrancar) y
   acá se **asigna** a los roles que ya pueden aprobar órdenes:
   autorizar trabajo por encima de la existencia es una decisión del
   mismo nivel.

   La lección del #44: una clave en `Permisos` sin fila en
   `PermisosXRoles` da 403 hasta al administrador.

   **El #93 (INV-09) tiene que reusar esta clave**, no crear otra.
   ------------------------------------------------------------ */
/*
 * La clave, primero. **`config/catalogo-permisos.ts` no alcanza**: `semilla.service.ts` siembra el
 * catálogo **sólo cuando la tabla está vacía**, así que en una base que ya tiene los 55 permisos
 * agregar la constante no crea nada. Es la misma razón por la que el #60 creó las suyas acá.
 */
INSERT INTO dbo.Permisos (Nombre, Descripcion, Modulo, Estado)
SELECT c.Nombre, c.Descripcion, 'inventario', 1
FROM (VALUES ('inventario/autorizar-negativo', 'Autorizar trabajo por encima de la existencia disponible')) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, p.PermisoID
FROM dbo.Permisos p
CROSS JOIN dbo.Roles r
WHERE p.Nombre = 'inventario/autorizar-negativo'
  AND EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr
              INNER JOIN dbo.Permisos px ON px.PermisoID = pr.PermisoID
              WHERE pr.RolID = r.RolID AND px.Nombre = 'ordenes/aprobar')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles x WHERE x.RolID = r.RolID AND x.PermisoID = p.PermisoID);
GO

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_ValidarEditable  (#68)

   El criterio no lo pide, pero editar las líneas de una orden
   **entregada, facturada o cancelada** cambiaría lo que el cliente
   ya pagó. Se bloquea con los mismos cuatro estados terminales que
   usa el resto del módulo, **por nombre y no por id** (el catálogo
   arranca en 1002 y `'Facturada'` la siembra el #66).

   Duplica la lista de `sp_OrdenesTrabajo_ValidarAsignable` (#67):
   cuando las dos ramas entren, conviene dejar una sola.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_ValidarEditable', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_ValidarEditable;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_ValidarEditable
    @OrdenTrabajoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.OrdenesTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        THROW 51005, 'La orden de trabajo no existe.', 1;
    END

    IF EXISTS (SELECT 1
               FROM dbo.OrdenesTrabajo ot
               INNER JOIN dbo.EstadosOrdenTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenID
               WHERE ot.OrdenTrabajoID = @OrdenTrabajoID
                 AND LOWER(eo.Nombre) IN ('finalizada', 'facturada', 'entregada', 'cancelada'))
    BEGIN
        THROW 51013, 'No se pueden cambiar las líneas de una orden finalizada, facturada, entregada o cancelada.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_ServiciosXOrdenTrabajo_Insertar  (#68, criterios 1, 3 y 6)

   Una línea de mano de obra. **El precio sale del catálogo acá
   adentro** y queda congelado en la línea.

   Si el servicio ya está en la orden **suma la cantidad** en vez de
   agregar una segunda línea del mismo servicio: dos líneas iguales
   con precios distintos son imposibles de explicar en la factura.
   Y al sumar **se conserva el precio de la primera vez**, que es lo
   que el criterio 3 pide.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ServiciosXOrdenTrabajo_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ServiciosXOrdenTrabajo_Insertar;
GO

CREATE PROCEDURE dbo.sp_ServiciosXOrdenTrabajo_Insertar
    @OrdenTrabajoID INT,
    @ServicioID     INT,
    @Cantidad       DECIMAL(18, 2)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.sp_OrdenesTrabajo_ValidarEditable @OrdenTrabajoID = @OrdenTrabajoID;

    IF ISNULL(@Cantidad, 0) <= 0
    BEGIN
        THROW 51011, 'La cantidad debe ser mayor que cero.', 1;
    END

    DECLARE @Precio DECIMAL(18, 2);

    /* El `Estado = 1` no es decorativo: un servicio dado de baja no se puede agregar a trabajo nuevo. */
    SELECT @Precio = sv.PrecioBase
    FROM dbo.Servicios sv
    WHERE sv.ServicioID = @ServicioID AND sv.Estado = 1;

    IF @Precio IS NULL
    BEGIN
        THROW 51011, 'El servicio seleccionado no existe o está inactivo.', 1;
    END

    BEGIN TRANSACTION;

    IF EXISTS (SELECT 1 FROM dbo.ServiciosXOrdenTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID AND ServicioID = @ServicioID)
    BEGIN
        /* Se suma la cantidad y **no se toca el precio**: el de la línea es el del momento del alta. */
        UPDATE dbo.ServiciosXOrdenTrabajo
        SET Cantidad = ISNULL(Cantidad, 0) + @Cantidad
        WHERE OrdenTrabajoID = @OrdenTrabajoID AND ServicioID = @ServicioID;
    END
    ELSE
    BEGIN
        INSERT INTO dbo.ServiciosXOrdenTrabajo (OrdenTrabajoID, ServicioID, Cantidad, PrecioUnitario)
        VALUES (@OrdenTrabajoID, @ServicioID, @Cantidad, @Precio);
    END

    COMMIT TRANSACTION;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   sp_RepuestosXOrdenTrabajo_Insertar  (#68, criterios 2, 3, 4 y 6)

   Igual que el de servicios, más **la existencia del criterio 4**.

   La existencia se suma **entre bodegas** (§2.b) y se compara
   contra **la cantidad que quedaría en la orden**, no contra la que
   viene en la petición: pedir 5 tres veces son 15 unidades, y
   mirarlas de a 5 dejaría pasar el excedente en tres pasos.

   `@AutorizaExcedente` **no viene del cuerpo**: el servicio lo
   calcula mirando si el usuario tiene `inventario/autorizar-negativo`.
   Una bandera que manda el cliente no autoriza nada.

   **No toca `ExistenciasProductos`.** El descuento es el #70.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_RepuestosXOrdenTrabajo_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RepuestosXOrdenTrabajo_Insertar;
GO

CREATE PROCEDURE dbo.sp_RepuestosXOrdenTrabajo_Insertar
    @OrdenTrabajoID     INT,
    @ProductoID         INT,
    @Cantidad           DECIMAL(18, 2),
    /** El permiso `inventario/autorizar-negativo` del usuario que opera, resuelto por el servicio. */
    @AutorizaExcedente  BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.sp_OrdenesTrabajo_ValidarEditable @OrdenTrabajoID = @OrdenTrabajoID;

    IF ISNULL(@Cantidad, 0) <= 0
    BEGIN
        THROW 51011, 'La cantidad debe ser mayor que cero.', 1;
    END

    DECLARE @Precio DECIMAL(18, 2);

    SELECT @Precio = pr.PrecioVenta
    FROM dbo.Productos pr
    WHERE pr.ProductoID = @ProductoID AND pr.Estado = 1;

    IF @Precio IS NULL
    BEGIN
        THROW 51011, 'El producto seleccionado no existe o está inactivo.', 1;
    END

    DECLARE @Existencia DECIMAL(18, 2) =
        ISNULL((SELECT SUM(ex.ExistenciaActual) FROM dbo.ExistenciasProductos ex WHERE ex.ProductoID = @ProductoID), 0);

    DECLARE @YaEnLaOrden DECIMAL(18, 2) =
        ISNULL((SELECT SUM(rx.Cantidad) FROM dbo.RepuestosXOrdenTrabajo rx
                WHERE rx.OrdenTrabajoID = @OrdenTrabajoID AND rx.ProductoID = @ProductoID), 0);

    /*
     * Criterio 4, con el literal exacto. **Advierte y exige autorización**, no rechaza para siempre:
     * con el permiso, la misma petición pasa.
     */
    IF (@YaEnLaOrden + @Cantidad) > @Existencia AND ISNULL(@AutorizaExcedente, 0) = 0
    BEGIN
        THROW 51012, 'La cantidad supera la existencia disponible.', 1;
    END

    BEGIN TRANSACTION;

    IF EXISTS (SELECT 1 FROM dbo.RepuestosXOrdenTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID AND ProductoID = @ProductoID)
    BEGIN
        UPDATE dbo.RepuestosXOrdenTrabajo
        SET Cantidad = ISNULL(Cantidad, 0) + @Cantidad
        WHERE OrdenTrabajoID = @OrdenTrabajoID AND ProductoID = @ProductoID;
    END
    ELSE
    BEGIN
        INSERT INTO dbo.RepuestosXOrdenTrabajo (OrdenTrabajoID, ProductoID, Cantidad, PrecioUnitario)
        VALUES (@OrdenTrabajoID, @ProductoID, @Cantidad, @Precio);
    END

    COMMIT TRANSACTION;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   Los dos `_Eliminar`  (#68)

   El criterio 6 nombra sólo los dos `_Insertar`, pero **una
   pantalla que agrega y no quita no sirve**: la línea equivocada se
   corrige quitándola. Anotado en el PR.

   No hay borrado lógico en estas tablas —no tienen columna de
   estado— así que la línea se borra de verdad. Es coherente con el
   #63, que arma el detalle desde cero al convertir.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ServiciosXOrdenTrabajo_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ServiciosXOrdenTrabajo_Eliminar;
GO

CREATE PROCEDURE dbo.sp_ServiciosXOrdenTrabajo_Eliminar
    @OrdenTrabajoID          INT,
    @ServicioXOrdenTrabajoID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.sp_OrdenesTrabajo_ValidarEditable @OrdenTrabajoID = @OrdenTrabajoID;

    /* El `AND OrdenTrabajoID` evita que un id de línea de otra orden borre lo que no le toca. */
    IF NOT EXISTS (SELECT 1 FROM dbo.ServiciosXOrdenTrabajo
                   WHERE ServicioXOrdenTrabajoID = @ServicioXOrdenTrabajoID AND OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        THROW 51014, 'La línea indicada no pertenece a esta orden.', 1;
    END

    DELETE FROM dbo.ServiciosXOrdenTrabajo
    WHERE ServicioXOrdenTrabajoID = @ServicioXOrdenTrabajoID AND OrdenTrabajoID = @OrdenTrabajoID;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

IF OBJECT_ID('dbo.sp_RepuestosXOrdenTrabajo_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RepuestosXOrdenTrabajo_Eliminar;
GO

CREATE PROCEDURE dbo.sp_RepuestosXOrdenTrabajo_Eliminar
    @OrdenTrabajoID          INT,
    @RepuestoXOrdenTrabajoID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.sp_OrdenesTrabajo_ValidarEditable @OrdenTrabajoID = @OrdenTrabajoID;

    IF NOT EXISTS (SELECT 1 FROM dbo.RepuestosXOrdenTrabajo
                   WHERE RepuestoXOrdenTrabajoID = @RepuestoXOrdenTrabajoID AND OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        THROW 51014, 'La línea indicada no pertenece a esta orden.', 1;
    END

    /*
     * **No devuelve nada al inventario**: agregar la línea no descontó (§2.d), así que quitarla no
     * tiene qué reponer. El día que el #70 descuente al consumir, quitar una línea **ya consumida**
     * va a ser otra operación y con su propio movimiento.
     */
    DELETE FROM dbo.RepuestosXOrdenTrabajo
    WHERE RepuestoXOrdenTrabajoID = @RepuestoXOrdenTrabajoID AND OrdenTrabajoID = @OrdenTrabajoID;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_ListarCatalogoDeLineas  (#68, criterios 1 y 2)

   Los dos desplegables de la pantalla, en una sola llamada.

   **La existencia viene con el producto** (criterio 2) y **sumada
   entre bodegas** (§2.b), para que el usuario vea cuánto hay antes
   de escribir la cantidad y no después del 409.

   §11.5 de la guía: los ids viajan al servidor, así que **salen del
   servidor**. Nada de una constante del front.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_ListarCatalogoDeLineas', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_ListarCatalogoDeLineas;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_ListarCatalogoDeLineas
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        Servicios = ISNULL((
            SELECT sv.ServicioID AS servicioId, sv.CodigoInterno AS codigoInterno,
                   sv.Nombre AS nombre, sv.PrecioBase AS precio
            FROM dbo.Servicios sv
            WHERE sv.Estado = 1
            ORDER BY sv.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        Productos = ISNULL((
            SELECT pr.ProductoID AS productoId, pr.CodigoInterno AS codigoInterno,
                   pr.Nombre AS nombre, pr.PrecioVenta AS precio,
                   existencia = ISNULL((SELECT SUM(ex.ExistenciaActual) FROM dbo.ExistenciasProductos ex
                                        WHERE ex.ProductoID = pr.ProductoID), 0)
            FROM dbo.Productos pr
            WHERE pr.Estado = 1
            ORDER BY pr.Nombre ASC
            FOR JSON PATH
        ), '[]');
END;
GO
