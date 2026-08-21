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

    /*
     * Los seis primeros los sembró el #65. Los cuatro últimos los agrega el #66 (§2.a de su
     * documento): el criterio 3 nombra 'Pendiente de aprobación' y el criterio 4 exige 'Aprobada',
     * y ninguno de los dos existía. 'Suspendida' y 'Facturada' completan el ciclo que el #71
     * enumera: sembrarlos dos veces sería peor que sembrarlos una.
     *
     * El `NOT EXISTS` por nombre mantiene la semilla idempotente, así que aplicar este archivo
     * sobre una base que ya tenía los seis **no duplica nada**.
     */
    INSERT INTO dbo.EstadosOrdenTrabajo (Nombre, Estado)
    SELECT e.Nombre, 1
    FROM (VALUES ('Registrada'), ('En proceso'), ('En espera de repuestos'),
                 ('Finalizada'), ('Entregada'), ('Cancelada'),
                 (N'Pendiente de aprobación'), ('Aprobada'), ('Suspendida'), ('Facturada')) AS e(Nombre)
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
         * Los mecánicos asignados (#67). Van acá y no en un endpoint aparte por lo mismo que las
         * otras dos listas: el detalle los tiene que mostrar sin una segunda llamada, y el criterio 5
         * del #67 pide que el cambio se refleje.
         *
         * **Incluye las filas retiradas** (`EstadoActividad = 'Retirado'`), con su marca: son las que
         * ya tenían horas cuando se quitó al mecánico y **el #69 les suma el costo al total de la
         * orden**. Borrarlas habría perdido plata (§2.c del #67).
         */
        Mecanicos = ISNULL((
            SELECT exo.EmpleadoXOrdenTrabajoID AS id, exo.EmpleadoID AS empleadoId,
                   em.Nombre AS nombre, em.Especialidad AS especialidad,
                   exo.ActividadRealizada AS actividad, exo.FechaInicio AS fechaInicio,
                   exo.FechaFin AS fechaFin, exo.HorasTrabajadas AS horasTrabajadas,
                   exo.CostoHora AS costoHora, exo.EstadoActividad AS estadoActividad,
                   exo.Observaciones AS observaciones
            FROM dbo.EmpleadosXOrdenTrabajo exo
            INNER JOIN dbo.Empleados em ON em.EmpleadoID = exo.EmpleadoID
            WHERE exo.OrdenTrabajoID = ot.OrdenTrabajoID
            ORDER BY exo.EmpleadoXOrdenTrabajoID ASC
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
   Mecánicos de la orden — #67
   ============================================================

   ------------------------------------------------------------
   TRES COSAS QUE EL ESQUEMA NO DICE Y HUBO QUE DECIDIR
   ------------------------------------------------------------

   **1. «Mecánico» no es un dato, es una convención** (§2.a del
   #67). `Empleados.Especialidad` es `varchar(100) NULL` sin CHECK
   y sin catálogo, así que hoy «es mecánico» significa **«tiene
   especialidad y está activo»**. Es exactamente el filtro que usa
   `sp_Citas_ListarCatalogos` (#49), y se reusa tal cual —con su
   cláusula de respaldo incluida— para que los dos desplegables del
   sistema no muestren gente distinta.

   Si el negocio quiere especialidades de verdad, es un tiquete
   propio y toca el DDL.

   **2. `EstadoLaboral` es `bit` y el criterio 2 nombra tres
   estados** (§2.b). Con dos valores no hay «suspendido»: se trata
   el `0` como «no disponible» y **los dos casos se rechazan con el
   mismo literal**, que es lo único que este criterio necesita. El
   sistema **no promete distinguir suspendido**; la columna que
   haría falta se pide en el #74.

   **3. Qué pasa con la actividad del mecánico que se quita**
   (§2.c). El issue no lo define y la decisión cuesta dinero: el
   #69 suma `HorasTrabajadas * CostoHora` al total de la orden.

     - una asignación **sin actividad** se **borra**;
     - una asignación **con actividad** no se borra nunca: se marca
       `EstadoActividad = 'Retirado'`, y sólo si el llamador
       confirma.

   Así el mecánico deja de estar asignado, el criterio 3 se cumple
   —advertir y permitir continuar— y **las horas trabajadas no se
   pierden**. El #69 y el #72 tienen que **excluir las retiradas al
   listar asignaciones e incluirlas al sumar costos**.
   ============================================================ */

/* ------------------------------------------------------------
   sp_EmpleadosXOrdenTrabajo_ListarMecanicos  (#67, criterio 1)

   El desplegable de la pantalla. **El mismo filtro que el #49**,
   copiado a propósito y no reinventado (§2.a).

   `@OrdenTrabajoID` marca los que ya están asignados, para que la
   pantalla no ofrezca duplicar una asignación que existe.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_EmpleadosXOrdenTrabajo_ListarMecanicos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_EmpleadosXOrdenTrabajo_ListarMecanicos;
GO

CREATE PROCEDURE dbo.sp_EmpleadosXOrdenTrabajo_ListarMecanicos
    @OrdenTrabajoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        em.EmpleadoID,
        em.Nombre,
        em.Puesto,
        em.Especialidad,
        em.EstadoLaboral,
        Asignado = CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.EmpleadosXOrdenTrabajo x
                                          WHERE x.OrdenTrabajoID = @OrdenTrabajoID
                                            AND x.EmpleadoID = em.EmpleadoID
                                            AND ISNULL(x.EstadoActividad, '') <> 'Retirado')
                             THEN 1 ELSE 0 END AS BIT)
    FROM dbo.Empleados em
    /*
     * La cláusula de respaldo es la del #49: si **nadie** tiene especialidad, el desplegable no puede
     * quedar vacío o la pantalla sería inusable en una base recién sembrada.
     */
    WHERE em.EstadoLaboral = 1
      AND (em.Especialidad IS NOT NULL
           OR NOT EXISTS (SELECT 1 FROM dbo.Empleados WHERE Especialidad IS NOT NULL AND EstadoLaboral = 1))
    ORDER BY em.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_ValidarAsignable  (#67, criterio 4)

   La máquina de estados del criterio 4, en un solo lugar: los
   cuatro estados finales **por nombre y no por id** (§2.d), porque
   los ids de este catálogo arrancan en 1002 y `'Facturada'` recién
   se sembró en el #66. Si un nombre no existiera todavía, la
   comparación simplemente no lo encuentra y no rompe nada.

   Es la misma forma que `sp_Citas_ValidarTransicion` (#50): la
   regla vive en un procedimiento, no en un `if` del servicio.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_ValidarAsignable', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_ValidarAsignable;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_ValidarAsignable
    @OrdenTrabajoID INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Estado VARCHAR(50);

    SELECT @Estado = eo.Nombre
    FROM dbo.OrdenesTrabajo ot
    LEFT JOIN dbo.EstadosOrdenTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenID
    WHERE ot.OrdenTrabajoID = @OrdenTrabajoID;

    IF NOT EXISTS (SELECT 1 FROM dbo.OrdenesTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        THROW 51005, 'La orden de trabajo no existe.', 1;
    END

    IF LOWER(ISNULL(@Estado, '')) IN ('finalizada', 'facturada', 'entregada', 'cancelada')
    BEGIN
        THROW 51007, 'No se pueden cambiar las asignaciones de una orden finalizada, facturada, entregada o cancelada.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_EmpleadosXOrdenTrabajo_Asignar  (#67, criterios 1, 2, 4 y 6)

   **Aditivo, no reemplaza.** La tabla guarda también las horas
   trabajadas, así que un «reemplazar la lista» borraría actividad
   sin que nadie lo pidiera. Quitar es la otra operación, y tiene
   su propia confirmación.

   `EmpleadosXOrdenTrabajo` **no tiene clave única sobre el par**
   (OrdenTrabajoID, EmpleadoID) — medido—, así que la duplicación
   la evita este procedimiento con un `NOT EXISTS`. Es la misma
   situación que los consecutivos: la garantía es el código, no el
   esquema. Índice único pedido en el documento de dudas.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_EmpleadosXOrdenTrabajo_Asignar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_EmpleadosXOrdenTrabajo_Asignar;
GO

CREATE PROCEDURE dbo.sp_EmpleadosXOrdenTrabajo_Asignar
    @OrdenTrabajoID INT,
    /** `[{"empleadoId":2003},{"empleadoId":2004}]` */
    @Mecanicos      NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.sp_OrdenesTrabajo_ValidarAsignable @OrdenTrabajoID = @OrdenTrabajoID;

    /*
     * La lista se materializa una vez: se recorre tres veces —validar, deduplicar, insertar— y
     * `OPENJSON` sobre el mismo texto en cada una haría el trabajo tres veces.
     *
     * `DISTINCT` es lo que hace que mandar el mismo empleado dos veces en la misma petición no
     * duplique la fila.
     */
    DECLARE @Pedidos TABLE (EmpleadoID INT PRIMARY KEY);

    INSERT INTO @Pedidos (EmpleadoID)
    SELECT DISTINCT j.empleadoId
    FROM OPENJSON(ISNULL(@Mecanicos, '[]')) WITH (empleadoId INT '$.empleadoId') j
    WHERE j.empleadoId IS NOT NULL;

    IF EXISTS (SELECT 1 FROM @Pedidos p WHERE NOT EXISTS (SELECT 1 FROM dbo.Empleados e WHERE e.EmpleadoID = p.EmpleadoID))
    BEGIN
        THROW 51008, 'El empleado indicado no existe.', 1;
    END

    /*
     * Criterio 2, con el literal exacto. **Un solo empleado inactivo rechaza toda la petición**: si se
     * guardaran los válidos y se ignorara el resto, la pantalla mostraría «asignados correctamente»
     * con gente que no quedó asignada. Es la lección de la trampa §11.6 de la guía.
     *
     * §2.b: `EstadoLaboral` es `bit`, así que inactivo y suspendido caen los dos acá y el mensaje no
     * promete distinguirlos.
     */
    IF EXISTS (SELECT 1 FROM @Pedidos p INNER JOIN dbo.Empleados e ON e.EmpleadoID = p.EmpleadoID WHERE e.EstadoLaboral = 0)
    BEGIN
        THROW 51008, 'No se puede asignar un empleado inactivo.', 1;
    END

    BEGIN TRANSACTION;

    /*
     * Reactivar en vez de insertar cuando la fila existe pero está retirada: si se insertara otra, la
     * orden tendría dos filas del mismo mecánico y el #69 sumaría su costo dos veces.
     */
    UPDATE exo
    SET EstadoActividad = NULL
    FROM dbo.EmpleadosXOrdenTrabajo exo
    INNER JOIN @Pedidos p ON p.EmpleadoID = exo.EmpleadoID
    WHERE exo.OrdenTrabajoID = @OrdenTrabajoID AND ISNULL(exo.EstadoActividad, '') = 'Retirado';

    INSERT INTO dbo.EmpleadosXOrdenTrabajo (OrdenTrabajoID, EmpleadoID)
    SELECT @OrdenTrabajoID, p.EmpleadoID
    FROM @Pedidos p
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EmpleadosXOrdenTrabajo x
                      WHERE x.OrdenTrabajoID = @OrdenTrabajoID AND x.EmpleadoID = p.EmpleadoID);

    COMMIT TRANSACTION;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   sp_EmpleadosXOrdenTrabajo_Quitar  (#67, criterios 3, 4 y 6)

   **El criterio 3 advierte, no rechaza** (§2.c), y una advertencia
   que sólo vive en la pantalla no es una regla: un `curl` la
   evade. Así que la confirmación **viaja en la petición** —igual
   que el kilometraje menor del #53 y la cotización vencida del
   #62— y sin ella, con actividad registrada, el procedimiento
   responde con el literal del criterio.

   Y con la confirmación **no borra**: marca. Ver el encabezado de
   este bloque.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_EmpleadosXOrdenTrabajo_Quitar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_EmpleadosXOrdenTrabajo_Quitar;
GO

CREATE PROCEDURE dbo.sp_EmpleadosXOrdenTrabajo_Quitar
    @OrdenTrabajoID INT,
    @EmpleadoID     INT,
    /** La marca explícita del criterio 3. Sin ella, una asignación con actividad no se toca. */
    @Confirmado     BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.sp_OrdenesTrabajo_ValidarAsignable @OrdenTrabajoID = @OrdenTrabajoID;

    DECLARE @AsignacionID INT, @ConActividad BIT;

    SELECT TOP 1
        @AsignacionID = exo.EmpleadoXOrdenTrabajoID,
        /*
         * «Ya registró actividad» es más que horas: una actividad descrita o una fecha de inicio
         * también son trabajo hecho, y el #69 los escribe juntos. Preguntar sólo por
         * `HorasTrabajadas` dejaría pasar el caso «empezó y no cerró».
         */
        @ConActividad = CAST(CASE WHEN ISNULL(exo.HorasTrabajadas, 0) > 0
                                    OR exo.FechaInicio IS NOT NULL
                                    OR exo.ActividadRealizada IS NOT NULL
                                  THEN 1 ELSE 0 END AS BIT)
    FROM dbo.EmpleadosXOrdenTrabajo exo
    WHERE exo.OrdenTrabajoID = @OrdenTrabajoID
      AND exo.EmpleadoID = @EmpleadoID
      AND ISNULL(exo.EstadoActividad, '') <> 'Retirado'
    ORDER BY exo.EmpleadoXOrdenTrabajoID ASC;

    IF @AsignacionID IS NULL
    BEGIN
        THROW 51009, 'El mecánico no está asignado a esta orden.', 1;
    END

    /* Criterio 3, con el literal exacto —signos de interrogación incluidos—. */
    IF @ConActividad = 1 AND ISNULL(@Confirmado, 0) = 0
    BEGIN
        THROW 51010, 'Este mecánico ya registró actividad. ¿Desea quitarlo de todos modos?', 1;
    END

    BEGIN TRANSACTION;

    IF @ConActividad = 1
    BEGIN
        /* Se marca, no se borra: las horas y su costo son plata que el #69 suma (§2.c). */
        UPDATE dbo.EmpleadosXOrdenTrabajo
        SET EstadoActividad = 'Retirado'
        WHERE EmpleadoXOrdenTrabajoID = @AsignacionID;
    END
    ELSE
    BEGIN
        /* Sin actividad no hay nada que conservar: la fila se va y la orden queda limpia. */
        DELETE FROM dbo.EmpleadosXOrdenTrabajo
        WHERE EmpleadoXOrdenTrabajoID = @AsignacionID;
    END

    COMMIT TRANSACTION;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_Aprobar  (#66, criterios 3, 4 y 6)

   La tercera aprobación del proyecto, después del diagnóstico
   (#57) y de la cotización (#62). El molde es el mismo; lo que
   cambia es **de dónde sale el «quién y cuándo»**.

   ------------------------------------------------------------
   DESDE QUÉ ESTADO SE APRUEBA (§2.a del #66)
   ------------------------------------------------------------

   El criterio 3 exige el estado `'Pendiente de aprobación'`, que
   **no existía** en el catálogo y al que **ninguna transición
   llegaba**: el #65 crea las órdenes en `'Registrada'`. Aplicar el
   criterio al pie de la letra habría dejado un botón que nunca se
   puede usar.

   Lo que se hizo, que es la recomendación del documento:

     - se siembran los cuatro estados que faltaban (arriba, en
       `sp_OrdenesTrabajo_SembrarEstados`);
     - **se aprueba desde `'Registrada'` o desde
       `'Pendiente de aprobación'`**, y el literal del criterio 3
       responde para todos los demás estados;
     - cuando el #71 agregue la transición
       `Registrada → Pendiente de aprobación`, **no hay que
       reescribir nada**: se quita `'registrada'` de la lista de
       estados de partida y el resto queda igual.

   ------------------------------------------------------------
   EL HISTORIAL VA ADENTRO; LA BITÁCORA, AFUERA (§2.b)
   ------------------------------------------------------------

   `HistorialEstadosOrdenesTrabajo` **existe** y `UsuarioID` es
   `NOT NULL`, así que acá el «quién y cuándo» **es el dato**, no la
   auditoría: se escribe en la misma transacción que la cabecera.

   Por eso este tiquete **no** repite la auditoría obligatoria del
   #57 —donde `Diagnosticos` no tenía columnas y el dato sólo vivía
   en `Bitacoras`—: la bitácora queda best-effort, como en el #62.
   No es una incoherencia; depende de si el dato tiene dónde vivir.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_Aprobar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_Aprobar;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_Aprobar
    @OrdenTrabajoID INT,
    /** `NOT NULL` en `HistorialEstadosOrdenesTrabajo`: sin usuario no hay registro que escribir. */
    @UsuarioID      INT,
    @Observaciones  VARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Observaciones = NULLIF(LTRIM(RTRIM(ISNULL(@Observaciones, ''))), '');

    DECLARE @EstadoActual INT, @NombreActual VARCHAR(50);

    SELECT @EstadoActual = ot.EstadoOrdenID, @NombreActual = eo.Nombre
    FROM dbo.OrdenesTrabajo ot
    LEFT JOIN dbo.EstadosOrdenTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenID
    WHERE ot.OrdenTrabajoID = @OrdenTrabajoID;

    IF @EstadoActual IS NULL
    BEGIN
        THROW 51005, 'La orden de trabajo no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 51001, 'El usuario que aprueba la orden no existe.', 1;
    END

    /*
     * Criterio 3, con el literal exacto. `'Registrada'` entra en la lista por §2.a: es el estado en
     * el que el #65 deja las órdenes, y sin él el botón no se podría usar nunca.
     *
     * Aprobar dos veces cae acá: la segunda vez el estado ya es `'Aprobada'`, que no está en la
     * lista.
     */
    IF LOWER(ISNULL(@NombreActual, '')) NOT IN ('registrada', N'pendiente de aprobación')
    BEGIN
        THROW 51006, 'Solo se puede aprobar una orden pendiente de aprobación.', 1;
    END

    DECLARE @Aprobada INT =
        (SELECT TOP 1 EstadoOrdenTrabajoID FROM dbo.EstadosOrdenTrabajo WHERE LOWER(Nombre) = 'aprobada' ORDER BY EstadoOrdenTrabajoID);

    IF @Aprobada IS NULL
    BEGIN
        THROW 51004, 'Falta el estado ''Aprobada'' en el catálogo. Ejecute sp_OrdenesTrabajo_SembrarEstados.', 1;
    END

    BEGIN TRANSACTION;

    /*
     * El `AND EstadoOrdenID = @EstadoActual` no es decorativo: si dos usuarios aprueban a la vez, el
     * segundo `UPDATE` afecta cero filas y el `ROLLBACK` evita un segundo registro de historial para
     * un cambio que no ocurrió. Es el mismo candado optimista del #62.
     */
    UPDATE dbo.OrdenesTrabajo
    SET EstadoOrdenID = @Aprobada
    WHERE OrdenTrabajoID = @OrdenTrabajoID AND EstadoOrdenID = @EstadoActual;

    IF @@ROWCOUNT = 0
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 51006, 'Solo se puede aprobar una orden pendiente de aprobación.', 1;
    END

    /* Criterio 4: el «quién, cuándo y qué» **es el dato**, así que va en la misma transacción (§2.b). */
    INSERT INTO dbo.HistorialEstadosOrdenesTrabajo
        (OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID, FechaHora, Observaciones)
    VALUES
        (@OrdenTrabajoID, @Aprobada, @UsuarioID, SYSDATETIME(),
         ISNULL(@Observaciones, 'Orden aprobada.'));

    COMMIT TRANSACTION;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   La semilla, al aplicar el archivo  (#66)

   El catálogo de estados no se siembra solo en el arranque de la
   API —no está en `semilla.service.ts`—, así que aplicar este
   archivo tiene que dejar los diez estados listos. Es idempotente
   por nombre: correrlo dos veces no duplica nada.
   ------------------------------------------------------------ */
EXEC dbo.sp_OrdenesTrabajo_SembrarEstados;
GO
