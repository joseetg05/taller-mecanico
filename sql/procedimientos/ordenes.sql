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
                    * #70: lo que la pantalla necesita **antes y después** del consumo.
                    *
                    * `existencia` sumada entre bodegas, con el criterio del #55 y del #68.
                    * `bajoMinimo` es **la alerta del criterio 5**, que no tiene tabla donde vivir
                    * (§2.d): viaja en la respuesta y la pantalla la muestra; **no se persiste** hasta
                    * que exista el #91.
                    * `consumido` es la marca que el esquema no tiene (§2.e): se deriva de que ya haya
                    * un movimiento de «uso en orden de trabajo» con el código de esta orden.
                    */
                   existencia = ISNULL((SELECT SUM(ex.ExistenciaActual) FROM dbo.ExistenciasProductos ex
                                        WHERE ex.ProductoID = rxo.ProductoID), 0),
                   existenciaMinima = pr.ExistenciaMinima,
                   bajoMinimo = CAST(CASE WHEN ISNULL((SELECT SUM(ex.ExistenciaActual) FROM dbo.ExistenciasProductos ex
                                                       WHERE ex.ProductoID = rxo.ProductoID), 0) <= ISNULL(pr.ExistenciaMinima, 0)
                                          THEN 1 ELSE 0 END AS BIT),
                   consumido = CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.MovimientosInventario mi
                                                      INNER JOIN dbo.TiposMovimientosInventario tm ON tm.TipoMovInventarioID = mi.TipoMovInventarioID
                                                      WHERE mi.DocumentoReferencia = ot.CodigoOrdenTrabajo
                                                        AND mi.ProductoID = rxo.ProductoID
                                                        AND LOWER(tm.Nombre) = 'uso en orden de trabajo')
                                         THEN 1 ELSE 0 END AS BIT)
            FROM dbo.RepuestosXOrdenTrabajo rxo
            LEFT JOIN dbo.Productos pr ON pr.ProductoID = rxo.ProductoID
            WHERE rxo.OrdenTrabajoID = ot.OrdenTrabajoID
            ORDER BY rxo.RepuestoXOrdenTrabajoID ASC
            FOR JSON PATH
        ), '[]'),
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
   Consumo de repuestos — #70
   ============================================================

   El #68 **anota** los repuestos que la orden va a llevar; este
   tiquete es el que los **descuenta**. Son dos operaciones
   distintas a propósito: si agregar la línea descontara, el
   consumo descontaría por segunda vez.

   ------------------------------------------------------------
   NO ESCRIBE SU PROPIO DESCUENTO
   ------------------------------------------------------------

   Trampa 1 del #70: el descuento vive en
   `sp_MovimientosInventario_Insertar`
   (`sql/procedimientos/inventario.sql`), que es **el único
   procedimiento que toca `ExistenciasProductos`** en todo el
   proyecto. Acá se abre la transacción, se recorren las líneas y
   **se delega**: el candado, el `MERGE`, la existencia anterior y
   posterior y la validación del negativo son de allá.

   El patrón de transacción anidada está explicado en
   `inventario.sql`, y es lo que hace posible el `ROLLBACK`
   completo del criterio 3: si la línea número tres falla, las dos
   primeras se deshacen **junto con sus movimientos**.

   ------------------------------------------------------------
   TRES DECISIONES QUE EL ISSUE NO TOMA
   ------------------------------------------------------------

   **1. De qué bodega sale el repuesto** (§2.b). La orden no tiene
   bodega: `RepuestosXOrdenTrabajo` guarda producto, cantidad y
   precio. Se usa **`Productos.BodegaID`**, la bodega propia del
   producto, y el procedimiento acepta `@BodegaID` opcional para el
   día que la pantalla quiera elegir. Hoy hay **una sola bodega**,
   así que cualquier otra cosa sería trabajo que no se puede ni
   probar. El #89 (traslados) es donde esto empieza a importar.

   **2. Qué pasa si se consume dos veces** (§2.e). La tabla **no
   tiene columna que diga si la línea ya se consumió**, así que se
   **deriva de `MovimientosInventario`**: si ya hay un movimiento de
   tipo «uso en orden de trabajo» con `DocumentoReferencia` = el
   código de la orden **para ese producto**, esa línea está
   consumida y se saltea. Consumir dos veces no descuenta dos veces
   —y el rastro queda donde alguien lo va a buscar—.

   Petición de esquema si se prefiere lo correcto:
   `RepuestosXOrdenTrabajo.Consumido bit` o `FechaConsumo`.

   **3. La alerta del criterio 5 no tiene dónde vivir** (§2.d). No
   hay tabla de alertas: `Notificaciones` está vacía y es del
   #118/#119, y la alerta de mínimo es el #91. Así que el
   procedimiento **devuelve la señal** —qué productos quedaron en o
   bajo `ExistenciaMinima`— y la pantalla la muestra. **No persiste
   nada.** Cuando el #91 llegue, el dato que necesita ya está
   saliendo de acá.
   ============================================================ */

IF OBJECT_ID('dbo.sp_OrdenesTrabajo_ConsumirRepuestos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_ConsumirRepuestos;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_ConsumirRepuestos
    @OrdenTrabajoID  INT,
    @UsuarioID       INT,
    /** Opcional (§2.b): con `NULL` cada línea sale de la bodega propia de su producto. */
    @BodegaID        INT = NULL,
    /** `1` **sólo** si la API comprobó `inventario/autorizar-negativo` (§2.c). */
    @PermiteNegativo BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Codigo VARCHAR(20) = (SELECT CodigoOrdenTrabajo FROM dbo.OrdenesTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID);

    IF @Codigo IS NULL
    BEGIN
        THROW 51005, 'La orden de trabajo no existe.', 1;
    END

    DECLARE @TipoUso INT =
        (SELECT TOP 1 TipoMovInventarioID FROM dbo.TiposMovimientosInventario
         WHERE LOWER(Nombre) = 'uso en orden de trabajo' AND Estado = 1
         ORDER BY TipoMovInventarioID);

    IF @TipoUso IS NULL
    BEGIN
        THROW 51019, 'Falta el tipo de movimiento ''Uso en orden de trabajo''. Aplique sql/procedimientos/inventario.sql.', 1;
    END

    /*
     * Las líneas **que faltan consumir** (§2.e). El `NOT EXISTS` contra `MovimientosInventario` es la
     * marca que el esquema no tiene: mismo producto, mismo documento, mismo tipo.
     *
     * Se materializa antes de la transacción porque el cursor la recorre mientras inserta movimientos
     * —y esos movimientos cambiarían la condición del `NOT EXISTS` a mitad del recorrido—.
     */
    DECLARE @Pendientes TABLE (
        ProductoID INT PRIMARY KEY,
        Cantidad   DECIMAL(9, 2),
        BodegaID   INT
    );

    INSERT INTO @Pendientes (ProductoID, Cantidad, BodegaID)
    SELECT rxo.ProductoID, SUM(rxo.Cantidad), ISNULL(@BodegaID, MIN(pr.BodegaID))
    FROM dbo.RepuestosXOrdenTrabajo rxo
    INNER JOIN dbo.Productos pr ON pr.ProductoID = rxo.ProductoID
    WHERE rxo.OrdenTrabajoID = @OrdenTrabajoID
      AND NOT EXISTS (SELECT 1 FROM dbo.MovimientosInventario mi
                      WHERE mi.DocumentoReferencia = @Codigo
                        AND mi.ProductoID = rxo.ProductoID
                        AND mi.TipoMovInventarioID = @TipoUso)
    GROUP BY rxo.ProductoID;

    IF NOT EXISTS (SELECT 1 FROM @Pendientes)
    BEGIN
        /*
         * Nada que consumir **no es un error**: puede ser una orden sin repuestos o una que ya se
         * consumió. La orden vuelve igual y la pantalla dice que no había nada pendiente. Lanzar un
         * error acá haría que el segundo clic pareciera una falla.
         */
        EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM @Pendientes WHERE BodegaID IS NULL)
    BEGIN
        THROW 51020, 'Uno de los repuestos no tiene bodega asignada: indique la bodega de salida.', 1;
    END

    DECLARE @ProductoID INT, @Cantidad DECIMAL(9, 2), @Bodega INT;

    BEGIN TRANSACTION;

    /*
     * Criterio 3: **una sola transacción para todas las líneas.** El cursor no es una elegancia —el
     * `MERGE` y el candado por producto están dentro de `sp_MovimientosInventario_Insertar`, y hay que
     * llamarlo una vez por producto—, pero el `ROLLBACK` es uno: si la tercera línea falla, las dos
     * primeras se deshacen con sus movimientos.
     *
     * `LOCAL FAST_FORWARD`: sólo hacia adelante y sólo lectura, que es lo que hace falta.
     */
    DECLARE lineas CURSOR LOCAL FAST_FORWARD FOR
        SELECT ProductoID, Cantidad, BodegaID FROM @Pendientes ORDER BY ProductoID;

    OPEN lineas;
    FETCH NEXT FROM lineas INTO @ProductoID, @Cantidad, @Bodega;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        /*
         * Criterios 1 y 2: **el descuento y el movimiento los hace el procedimiento del inventario**.
         * Acá no hay ningún `UPDATE` a `ExistenciasProductos`, y eso es a propósito (trampa 1).
         *
         * El literal del criterio 2 del #70 —`'La existencia disponible es insuficiente.'`— se traduce
         * en el servicio desde el 51106 de `_Insertar`, que dice lo mismo con las palabras del #87.
         */
        EXEC dbo.sp_MovimientosInventario_Insertar
                @ProductoID          = @ProductoID,
                @BodegaID            = @Bodega,
                @TipoMovInventarioID = @TipoUso,
                @Cantidad            = @Cantidad,
                @UsuarioID           = @UsuarioID,
                @DocumentoReferencia = @Codigo,
                @Observaciones       = 'Consumo de repuestos de la orden de trabajo.',
                @PermiteNegativo     = @PermiteNegativo;

        FETCH NEXT FROM lineas INTO @ProductoID, @Cantidad, @Bodega;
    END

    CLOSE lineas;
    DEALLOCATE lineas;

    COMMIT TRANSACTION;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO
