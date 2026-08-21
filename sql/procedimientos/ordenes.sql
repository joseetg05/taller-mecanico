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
                   rxo.Cantidad AS cantidad, rxo.PrecioUnitario AS precioUnitario
            FROM dbo.RepuestosXOrdenTrabajo rxo
            LEFT JOIN dbo.Productos pr ON pr.ProductoID = rxo.ProductoID
            WHERE rxo.OrdenTrabajoID = ot.OrdenTrabajoID
            ORDER BY rxo.RepuestoXOrdenTrabajoID ASC
            FOR JSON PATH
        ), '[]'),
        /*
         * La actividad de cada mecánico (#69, criterio 1) y **la asignación del #67 en la misma fila**:
         * el esquema puso las dos mitades juntas, así que registrar actividad **actualiza** la fila de
         * la asignación en vez de insertar otra (§2.a del #69). Un mecánico tiene **una** actividad por
         * orden; varias jornadas por mecánico pedirían una tabla de detalle, y eso es una petición de
         * esquema.
         */
        Mecanicos = ISNULL((
            SELECT exo.EmpleadoXOrdenTrabajoID AS id, exo.EmpleadoID AS empleadoId,
                   em.Nombre AS nombre, em.Especialidad AS especialidad,
                   exo.ActividadRealizada AS actividad, exo.FechaInicio AS fechaInicio,
                   exo.FechaFin AS fechaFin, exo.HorasTrabajadas AS horasTrabajadas,
                   exo.CostoHora AS costoHora, exo.EstadoActividad AS estadoActividad,
                   exo.Observaciones AS observaciones,
                   costoManoObra = ISNULL(exo.HorasTrabajadas, 0) * ISNULL(exo.CostoHora, 0)
            FROM dbo.EmpleadosXOrdenTrabajo exo
            INNER JOIN dbo.Empleados em ON em.EmpleadoID = exo.EmpleadoID
            WHERE exo.OrdenTrabajoID = ot.OrdenTrabajoID
            ORDER BY exo.EmpleadoXOrdenTrabajoID ASC
            FOR JSON PATH
        ), '[]'),
        /*
         * El total del criterio 4 del #69. **No hay columna de total** —lo encontró el #43—, así que
         * «sumar el costo al total de la orden» significa **entrar en la fórmula**: no hay ningún
         * `UPDATE` de cabecera que hacer.
         *
         * Y esto **cambia el número que devuelven tres pantallas**. Antes de este tiquete el «Total del
         * trabajo» era servicios + repuestos; ahora incluye la mano de obra. Por eso este mismo tiquete
         * toca las tres fórmulas:
         *
         *     sp_OrdenesTrabajo_Listar        (acá)
         *     sp_Clientes_ListarReparaciones  (#43)
         *     sp_Vehiculos_ListarHistorial    (#47)
         *
         * Si se toca una sola, la misma orden muestra dos totales distintos según la pantalla.
         *
         * `NULL` cuando no hay **nada** —ni líneas ni horas—: `NULL` no es `0`, y esa distinción ya
         * estaba en el #43.
         */
        Total = (SELECT CASE WHEN t.Repuestos IS NULL AND t.Servicios IS NULL AND t.ManoObra IS NULL
                             THEN NULL ELSE ISNULL(t.Repuestos, 0) + ISNULL(t.Servicios, 0) + ISNULL(t.ManoObra, 0) END
                 FROM (SELECT
                          (SELECT SUM(r.Cantidad * r.PrecioUnitario) FROM dbo.RepuestosXOrdenTrabajo r WHERE r.OrdenTrabajoID = ot.OrdenTrabajoID) AS Repuestos,
                          (SELECT SUM(sx.Cantidad * sx.PrecioUnitario) FROM dbo.ServiciosXOrdenTrabajo sx WHERE sx.OrdenTrabajoID = ot.OrdenTrabajoID) AS Servicios,
                          (SELECT SUM(e.HorasTrabajadas * e.CostoHora) FROM dbo.EmpleadosXOrdenTrabajo e WHERE e.OrdenTrabajoID = ot.OrdenTrabajoID) AS ManoObra) t),
        /* Desglosado, además del total: es lo que hace revisable el número de arriba. */
        TotalManoObra = (SELECT SUM(e.HorasTrabajadas * e.CostoHora)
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
   Actividad y horas del empleado — #69
   ============================================================

   La **segunda mitad de `EmpleadosXOrdenTrabajo`**: el #67 pone
   quién trabaja en la orden; este tiquete pone qué hizo y cuántas
   horas. Las dos mitades **viven en la misma fila**, así que
   registrar actividad **actualiza** la asignación (§2.a):

     - un mecánico tiene **una** actividad por orden;
     - el #67 sigue viendo un solo mecánico por asignación;
     - varias jornadas por mecánico pedirían una tabla de detalle,
       y eso es una petición de esquema, no un `INSERT` extra acá.

   Un revisor que esperara un `INSERT` va a encontrar un `UPDATE`:
   es deliberado.

   ------------------------------------------------------------
   LA PRIMERA AUTORIZACIÓN «POR PERTENENCIA» DEL PROYECTO
   ------------------------------------------------------------

   Hasta acá todos los permisos eran **por capacidad**: tenés la
   clave o no la tenés. El criterio 5 es distinto —depende de
   **quién es el usuario respecto del registro**— y por eso la regla
   va acá adentro y no sólo en la pantalla: un `curl` con la cookie
   de un mecánico tiene que recibir el mismo rechazo.

   Dos detalles que la hacen posible:

   **El puente de usuario a empleado es `Usuarios.EmpleadoID`**, que
   existe y **no tiene índice único** —medido—, así que dos usuarios
   podrían apuntar al mismo empleado. Hoy no cambia el resultado
   (los dos serían «el mismo mecánico»), pero está anotado.

   **La regla no encierra al supervisor.** El criterio nombra al
   Mecánico; un Supervisor que corrige las horas de otro no debería
   quedar bloqueado. Así que la pertenencia se exige **salvo que el
   usuario tenga `ordenes/aprobar`**, que es la clave de supervisión
   que ya existe y ya está asignada a Administrador y Supervisor.
   El servicio la resuelve y la manda como `@EsSupervisor`.
   ============================================================ */

/* ------------------------------------------------------------
   sp_EmpleadosXOrdenTrabajo_RegistrarActividad
     (#69, criterios 1 a 6)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_EmpleadosXOrdenTrabajo_RegistrarActividad', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_EmpleadosXOrdenTrabajo_RegistrarActividad;
GO

CREATE PROCEDURE dbo.sp_EmpleadosXOrdenTrabajo_RegistrarActividad
    @OrdenTrabajoID     INT,
    /** De quién es la actividad. El mecánico sólo puede mandar el suyo; el supervisor, cualquiera. */
    @EmpleadoID         INT,
    /** El usuario de la sesión, para resolver la pertenencia del criterio 5. */
    @UsuarioID          INT,
    @ActividadRealizada VARCHAR(200),
    @FechaInicio        DATETIME2      = NULL,
    @FechaFin           DATETIME2      = NULL,
    @HorasTrabajadas    DECIMAL(18, 2) = NULL,
    @CostoHora          DECIMAL(18, 2) = NULL,
    /** `varchar(20)` en la columna: `'Pendiente'`, `'En proceso'` o `'Finalizada'`. */
    @EstadoActividad    VARCHAR(20)    = NULL,
    @Observaciones      VARCHAR(300)   = NULL,
    /** `1` cuando el usuario tiene `ordenes/aprobar`: entonces la pertenencia no se exige (§2.c). */
    @EsSupervisor       BIT            = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @ActividadRealizada = NULLIF(LTRIM(RTRIM(ISNULL(@ActividadRealizada, ''))), '');
    SET @EstadoActividad    = NULLIF(LTRIM(RTRIM(ISNULL(@EstadoActividad, ''))), '');
    SET @Observaciones      = NULLIF(LTRIM(RTRIM(ISNULL(@Observaciones, ''))), '');

    IF NOT EXISTS (SELECT 1 FROM dbo.OrdenesTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        THROW 51005, 'La orden de trabajo no existe.', 1;
    END

    IF @ActividadRealizada IS NULL
    BEGIN
        THROW 51001, 'Debe completar los campos obligatorios.', 1;
    END

    /*
     * Criterio 5, con el literal exacto. **La pertenencia se mira primero**: si el usuario no tiene
     * nada que hacer en esta orden, no tiene sentido contarle qué más está mal de su petición.
     *
     * `@EsSupervisor = 1` la saltea (§2.c), pero **la asignación se sigue exigiendo abajo**: nadie
     * registra horas de un mecánico que no está en la orden, ni siquiera un supervisor.
     */
    IF ISNULL(@EsSupervisor, 0) = 0
    BEGIN
        DECLARE @EmpleadoDelUsuario INT = (SELECT EmpleadoID FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID);

        IF @EmpleadoDelUsuario IS NULL OR @EmpleadoDelUsuario <> @EmpleadoID
        BEGIN
            THROW 51017, 'No está asignado a esta orden de trabajo.', 1;
        END
    END

    DECLARE @AsignacionID INT =
        (SELECT TOP 1 exo.EmpleadoXOrdenTrabajoID
         FROM dbo.EmpleadosXOrdenTrabajo exo
         WHERE exo.OrdenTrabajoID = @OrdenTrabajoID AND exo.EmpleadoID = @EmpleadoID
         ORDER BY exo.EmpleadoXOrdenTrabajoID ASC);

    IF @AsignacionID IS NULL
    BEGIN
        THROW 51017, 'No está asignado a esta orden de trabajo.', 1;
    END

    /*
     * Criterio 2, con el literal exacto. Se compara **sólo si las dos fechas vinieron**: una actividad
     * empezada y sin cerrar es un caso normal —`FechaFin` es nullable— y rechazarla obligaría a
     * inventar una fecha de fin.
     */
    IF @FechaInicio IS NOT NULL AND @FechaFin IS NOT NULL AND @FechaFin < @FechaInicio
    BEGIN
        THROW 51015, 'La fecha de finalización no puede ser anterior a la de inicio.', 1;
    END

    /* Criterio 3, con el literal exacto. `NULL` cae acá también: no hay actividad sin horas. */
    IF ISNULL(@HorasTrabajadas, 0) <= 0
    BEGIN
        THROW 51016, 'Las horas trabajadas deben ser mayores a cero.', 1;
    END

    IF ISNULL(@CostoHora, -1) < 0
    BEGIN
        THROW 51016, 'El costo de la hora no puede ser negativo.', 1;
    END

    /*
     * §2.d: `EstadoActividad` es `varchar(20)` **sin CHECK y sin catálogo**, así que la lista la
     * sostiene el código —acá y en el DTO— igual que hizo el #65 con `Prioridad`. Sin esto, un `curl`
     * dejaría cualquier texto de 20 caracteres en la columna.
     */
    IF @EstadoActividad IS NOT NULL AND @EstadoActividad NOT IN ('Pendiente', 'En proceso', 'Finalizada')
    BEGIN
        THROW 51018, 'El estado de la actividad debe ser Pendiente, En proceso o Finalizada.', 1;
    END

    /*
     * **`UPDATE` y no `INSERT`** (§2.a): la asignación y la actividad son la misma fila.
     *
     * Los campos opcionales se escriben con `ISNULL(@x, columna)` **sólo donde tiene sentido
     * conservar** lo anterior: la actividad, las horas y el costo se reemplazan porque son el dato que
     * el usuario acaba de mandar; las fechas y las observaciones conservan lo que había si no vinieron,
     * para que una corrección de horas no borre la fecha de inicio que ya estaba.
     */
    UPDATE dbo.EmpleadosXOrdenTrabajo
    SET ActividadRealizada = @ActividadRealizada,
        FechaInicio        = ISNULL(@FechaInicio, FechaInicio),
        FechaFin           = ISNULL(@FechaFin, FechaFin),
        HorasTrabajadas    = @HorasTrabajadas,
        CostoHora          = @CostoHora,
        EstadoActividad    = ISNULL(@EstadoActividad, EstadoActividad),
        Observaciones      = ISNULL(@Observaciones, Observaciones)
    WHERE EmpleadoXOrdenTrabajoID = @AsignacionID;

    /*
     * Criterio 4: **no hay nada que sumar**. El costo entra en la fórmula del total, que vive en la
     * lectura; devolver la orden completa es lo que hace visible el número nuevo.
     */
    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO
