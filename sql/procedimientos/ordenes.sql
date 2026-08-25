/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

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

   La columna de la cabecera y la llave del catálogo se llaman las dos
   **`EstadoOrdenTrabajoID`** — alineado con el esquema oficial del
   hosting. El Docker local tenía `OrdenesTrabajo.EstadoOrdenID` (sin
   `TrabajoID`), desalineado con la PK de `EstadosOrdenesTrabajo`
   como `CategoriasVehiculos` en el #44; se corrigió al alinear.
   ============================================================ */

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_SembrarEstados  (#65, criterio 4)

   `EstadosOrdenesTrabajo` estaba **vacía** y el criterio 4 exige dejar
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
    INSERT INTO dbo.EstadosOrdenesTrabajo (Codigo, Nombre, Estado)
    SELECT e.Codigo, e.Nombre, 1
    FROM (VALUES ('REGISTRADA', 'Registrada'), ('EN_PROCESO', 'En proceso'), ('ESPERA_REPUESTOS', 'En espera de repuestos'),
                 ('FINALIZADA', 'Finalizada'), ('ENTREGADA', 'Entregada'), ('CANCELADA', 'Cancelada'),
                 ('PENDIENTE_APROBACION', N'Pendiente de aprobación'), ('APROBADA', 'Aprobada'), ('SUSPENDIDA', 'Suspendida'), ('FACTURADA', 'Facturada')) AS e(Codigo, Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosOrdenesTrabajo x WHERE LOWER(x.Nombre) = LOWER(e.Nombre));

    SELECT EstadoOrdenTrabajoID, Nombre, Estado FROM dbo.EstadosOrdenesTrabajo ORDER BY EstadoOrdenTrabajoID;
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
    @EstadoOrdenTrabajoID  INT       = NULL,
    @Prioridad      VARCHAR(15) = NULL,
    @Desde          DATETIME2 = NULL,
    @Hasta          DATETIME2 = NULL,
    /**
     * #72, §2.b. **La orden no tiene mecánico responsable**: el filtro va por
     * `EmpleadosXOrdenesTrabajo`. Filtrar por un responsable inexistente dejaría afuera a todos los
     * asignados — es el caso que el #59 resolvió igual con los diagnósticos.
     */
    @EmpleadoID     INT       = NULL,
    /*
     * #292 (RF-078/TRV-03): mismo molde de `sp_Permisos_Listar`. `@Busqueda` cubre las mismas
     * columnas que ya usaba el buscador del front (`codigo`, `clienteNombre`, `placa`,
     * `codigoCotizacion`, `estado`, `prioridad`) — no es un parámetro sin uso real (criterio 3).
     *
     * `TotalRegistros` y no `Total`: el procedimiento ya usa `Total` para el monto de la orden
     * (líneas + mano de obra), así que un `COUNT(*) OVER()` con ese mismo nombre pisaría la
     * columna de dinero.
     */
    @Busqueda       VARCHAR(150) = NULL,
    @Pagina         INT          = 1,
    @TamanioPagina  INT          = 25,
    @Orden          VARCHAR(30)  = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @Pagina IS NULL OR @Pagina < 1
        SET @Pagina = 1;

    IF @TamanioPagina IS NULL OR @TamanioPagina < 1
        SET @TamanioPagina = 25;

    IF @TamanioPagina > 5000
        SET @TamanioPagina = 5000;

    SET @Busqueda = NULLIF(LTRIM(RTRIM(ISNULL(@Busqueda, ''))), '');
    SET @Orden = LOWER(NULLIF(LTRIM(RTRIM(ISNULL(@Orden, ''))), ''));

    /*
     * #72, §2.b — **el rango de fechas y las seis horas.**
     *
     * La pantalla manda días sueltos (`desde=2026-08-20`), y `FechaApertura` se guarda en UTC porque el
     * contenedor de la base corre en UTC. Comparar el día tal cual toma las 00:00 **UTC** como borde,
     * que en hora del taller son las 18:00 del día anterior: seis horas de órdenes en el día
     * equivocado. Es el defecto que el #64 pagó.
     *
     * `AT TIME ZONE` traduce el borde del día **del taller** a UTC. El día `Hasta` sigue siendo
     * **inclusivo**, con la misma convención del #64 y del #65.
     */
    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
                                       ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
                                       ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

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
        ot.EstadoOrdenTrabajoID,
        eo.Nombre AS Estado,
        ot.Observaciones,
        Servicios = ISNULL((
            SELECT sxo.ServicioXOrdenTrabajoID AS id, sxo.ServicioID AS servicioId,
                   sv.Nombre AS nombre, sv.CodigoInterno AS codigoInterno,
                   sxo.Cantidad AS cantidad, sxo.PrecioUnitario AS precioUnitario
            FROM dbo.ServiciosXOrdenesTrabajo sxo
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
        /*
         * Los mecánicos asignados (#67). Van acá y no en un endpoint aparte por lo mismo que las
         * otras dos listas: el detalle los tiene que mostrar sin una segunda llamada, y el criterio 5
         * del #67 pide que el cambio se refleje.
         *
         * **Incluye las filas retiradas** (`EstadoActividadOrdenTrabajoID = Cancelada`, ver el
         * encabezado del bloque de mecánicos): son las que ya tenían horas cuando se quitó al mecánico
         * y **el #69 les suma el costo al total de la orden**. Borrarlas habría perdido plata (§2.c del
         * #67).
         */
        Mecanicos = ISNULL((
            SELECT exo.EmpleadoXOrdenTrabajoID AS id, exo.EmpleadoID AS empleadoId,
                   em.Nombre AS nombre, pe.Nombre AS puesto,
                   exo.ActividadRealizada AS actividad, exo.FechaInicio AS fechaInicio,
                   exo.FechaFin AS fechaFin, exo.HorasTrabajadas AS horasTrabajadas,
                   exo.CostoHora AS costoHora, ea.Nombre AS estadoActividad,
                   exo.Observaciones AS observaciones,
                   /* #69: el costo ya resuelto, para no recalcularlo en el front. */
                   costoManoObra = ISNULL(exo.HorasTrabajadas, 0) * ISNULL(exo.CostoHora, 0)
            FROM dbo.EmpleadosXOrdenesTrabajo exo
            INNER JOIN dbo.Empleados em ON em.EmpleadoID = exo.EmpleadoID
            INNER JOIN dbo.PuestosEmpleados pe ON pe.PuestoEmpleadoID = em.PuestoEmpleadoID
            INNER JOIN dbo.EstadosActividadesOrdenesTrabajo ea ON ea.EstadoActividadOrdenTrabajoID = exo.EstadoActividadOrdenTrabajoID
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
         *
         * El criterio 1 del #72 pide este mismo número en la lista, y por eso sale de acá: si la
         * grilla lo sumara por su cuenta, la misma orden mostraría dos totales según la pantalla.
         */
        Total = (SELECT CASE WHEN t.Repuestos IS NULL AND t.Servicios IS NULL AND t.ManoObra IS NULL
                             THEN NULL ELSE ISNULL(t.Repuestos, 0) + ISNULL(t.Servicios, 0) + ISNULL(t.ManoObra, 0) END
                 FROM (SELECT
                          (SELECT SUM(r.Cantidad * r.PrecioUnitario) FROM dbo.RepuestosXOrdenTrabajo r WHERE r.OrdenTrabajoID = ot.OrdenTrabajoID) AS Repuestos,
                          (SELECT SUM(sx.Cantidad * sx.PrecioUnitario) FROM dbo.ServiciosXOrdenesTrabajo sx WHERE sx.OrdenTrabajoID = ot.OrdenTrabajoID) AS Servicios,
                          (SELECT SUM(e.HorasTrabajadas * e.CostoHora) FROM dbo.EmpleadosXOrdenesTrabajo e WHERE e.OrdenTrabajoID = ot.OrdenTrabajoID) AS ManoObra) t),
        /* Desglosado, además del total: es lo que hace revisable el número de arriba. */
        TotalManoObra = (SELECT SUM(e.HorasTrabajadas * e.CostoHora)
                         FROM dbo.EmpleadosXOrdenesTrabajo e WHERE e.OrdenTrabajoID = ot.OrdenTrabajoID),

        /*
         * #72, criterio 3 — **la marca de atrasada, calculada.**
         *
         * Tres cuidados que el criterio no dice:
         *
         *   - `FechaEstimadaEntrega` es **nullable**: una orden sin fecha **no está atrasada**. Sin el
         *     `IS NOT NULL`, `NULL < GETDATE()` no es verdadero pero tampoco es falso de forma obvia, y
         *     la intención se pierde al leer.
         *   - «sin estar finalizada» son **cuatro** estados cerrados, en una lista explícita: comparar
         *     por un nombre suelto se rompe en silencio el día que alguien agrega un estado (§2.c).
         *   - el «hoy» es **el del servidor de base**, no el del navegador, y en UTC como la columna.
         *
         * Se devuelve como bandera y no como color para que el resaltado y cualquier filtro futuro
         * usen **la misma definición**, igual que `EstaVencida` del #60.
         */
        EstaAtrasada = CAST(CASE WHEN ot.FechaEstimadaEntrega IS NOT NULL
                                  AND ot.FechaEstimadaEntrega < SYSUTCDATETIME()
                                  AND LOWER(ISNULL(eo.Nombre, '')) NOT IN ('finalizada', 'facturada', 'entregada', 'cancelada')
                                 THEN 1 ELSE 0 END AS BIT),
        /* El historial del criterio 4, para que el detalle lo muestre sin una segunda llamada. */
        Historial = ISNULL((
            SELECT h.HistorialEstadoOrdenTrabajoID AS id, h.EstadoOrdenTrabajoID AS estadoOrdenId,
                   eh.Nombre AS estado, h.UsuarioID AS usuarioId,
                   usuarioNombre = ISNULL(em.Nombre, u.NombreUsuario),
                   h.FechaHora AS fechaHora, h.Observaciones AS observaciones
            FROM dbo.HistorialEstadosOrdenesTrabajo h
            LEFT JOIN dbo.EstadosOrdenesTrabajo eh ON eh.EstadoOrdenTrabajoID = h.EstadoOrdenTrabajoID
            LEFT JOIN dbo.Usuarios u ON u.UsuarioID = h.UsuarioID
            LEFT JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
            WHERE h.OrdenTrabajoID = ot.OrdenTrabajoID
            ORDER BY h.FechaHora ASC, h.HistorialEstadoOrdenTrabajoID ASC
            FOR JSON PATH
        ), '[]'),
        COUNT(*) OVER () AS TotalRegistros
    FROM dbo.OrdenesTrabajo ot
    INNER JOIN dbo.Clientes            cl ON cl.ClienteID          = ot.ClienteID
    INNER JOIN dbo.Vehiculos           v  ON v.VehiculoID          = ot.VehiculoID
    LEFT  JOIN dbo.MarcasVehiculos     ma ON ma.MarcaVehiculoID    = v.MarcaID
    LEFT  JOIN dbo.ModelosVehiculos    mo ON mo.ModeloVehiculoID   = v.ModeloID
    LEFT  JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenTrabajoID
    LEFT  JOIN dbo.Cotizaciones          co ON co.CotizacionID       = ot.CotizacionID
    WHERE (@OrdenTrabajoID IS NULL OR ot.OrdenTrabajoID = @OrdenTrabajoID)
      AND (@ClienteID      IS NULL OR ot.ClienteID      = @ClienteID)
      AND (@VehiculoID     IS NULL OR ot.VehiculoID     = @VehiculoID)
      AND (@CotizacionID   IS NULL OR ot.CotizacionID   = @CotizacionID)
      AND (@EstadoOrdenTrabajoID  IS NULL OR ot.EstadoOrdenTrabajoID  = @EstadoOrdenTrabajoID)
      AND (@Prioridad      IS NULL OR ot.Prioridad      = @Prioridad)
      AND (@DesdeUtc       IS NULL OR ot.FechaApertura >= @DesdeUtc)
      AND (@HastaUtc       IS NULL OR ot.FechaApertura <  @HastaUtc)
      /* §2.b del #72: por asignación, no por un responsable que la tabla no tiene. */
      AND (@EmpleadoID     IS NULL OR EXISTS (SELECT 1 FROM dbo.EmpleadosXOrdenesTrabajo exo
                                              WHERE exo.OrdenTrabajoID = ot.OrdenTrabajoID
                                                AND exo.EmpleadoID = @EmpleadoID))
      AND (@Busqueda IS NULL
           OR ot.CodigoOrdenTrabajo LIKE '%' + @Busqueda + '%'
           OR cl.Nombre             LIKE '%' + @Busqueda + '%'
           OR v.Placa               LIKE '%' + @Busqueda + '%'
           OR co.CodigoCotizacion   LIKE '%' + @Busqueda + '%'
           OR eo.Nombre             LIKE '%' + @Busqueda + '%'
           OR ot.Prioridad          LIKE '%' + @Busqueda + '%')
    ORDER BY
        CASE WHEN @Orden = 'fecha'        THEN ot.FechaApertura END ASC,
        CASE WHEN @Orden = 'fecha_desc'   THEN ot.FechaApertura END DESC,
        CASE WHEN @Orden = 'cliente'      THEN cl.Nombre END ASC,
        CASE WHEN @Orden = 'cliente_desc' THEN cl.Nombre END DESC,
        CASE WHEN @Orden = 'estado'       THEN eo.Nombre END ASC,
        CASE WHEN @Orden = 'estado_desc'  THEN eo.Nombre END DESC,
        CASE WHEN @Orden IS NULL OR @Orden NOT IN ('fecha','fecha_desc','cliente','cliente_desc','estado','estado_desc')
             THEN ot.FechaApertura END DESC,
        ot.OrdenTrabajoID DESC
    OFFSET (@Pagina - 1) * @TamanioPagina ROWS
    FETCH NEXT @TamanioPagina ROWS ONLY;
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

    IF NOT EXISTS (SELECT 1 FROM dbo.Cotizaciones WHERE CotizacionID = @CotizacionID)
    BEGIN
        THROW 51003, 'La cotización indicada no existe.', 1;
    END

    /* El vehículo de la orden y el de la cotización tienen que ser el mismo. */
    IF EXISTS (SELECT 1 FROM dbo.Cotizaciones WHERE CotizacionID = @CotizacionID AND VehiculoID <> @VehiculoID)
    BEGIN
        THROW 51003, 'La cotización corresponde a otro vehículo.', 1;
    END

    DECLARE @Registrada INT =
        (SELECT TOP 1 EstadoOrdenTrabajoID FROM dbo.EstadosOrdenesTrabajo WHERE LOWER(Nombre) = 'registrada' ORDER BY EstadoOrdenTrabajoID);

    IF @Registrada IS NULL
    BEGIN
        THROW 51004, 'Falta el estado ''Registrada'' en el catálogo. Ejecute sp_OrdenesTrabajo_SembrarEstados.', 1;
    END

    BEGIN TRANSACTION;

    /* El consecutivo, centralizado desde el #133 (sql/procedimientos/transversales.sql). */
    DECLARE @Codigo VARCHAR(20);
    EXEC dbo.sp_Consecutivos_Generar @TipoDocumento = 'ORDEN', @Fecha = NULL, @Codigo = @Codigo OUTPUT;

    INSERT INTO dbo.OrdenesTrabajo
        (CodigoOrdenTrabajo, CotizacionID, ClienteID, VehiculoID, FechaApertura,
         FechaEstimadaEntrega, Prioridad, EstadoOrdenTrabajoID, Observaciones)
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
        INSERT INTO dbo.ServiciosXOrdenesTrabajo (OrdenTrabajoID, ServicioID, Cantidad, PrecioUnitario)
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
     * Esta es la diferencia con `Diagnosticos` y `Cotizaciones`: acá el historial de estados **tiene su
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
   #67). Al alinear el esquema local con el oficial del hosting
   (fase 2), `Empleados.Especialidad` se eliminó y `Puesto` pasó a
   `PuestoEmpleadoID`, FK contra el catálogo `PuestosEmpleados`. Hoy
   «es mecánico» significa **«su puesto es `MECANICO_GENERAL`,
   `MECANICO_ESPECIALISTA` o `TECNICO_ELECTRICO`»**. Es el mismo
   filtro que usa `sp_Citas_ListarCatalogos` (#49) —con su cláusula
   de respaldo incluida—, para que los dos desplegables del sistema
   no muestren gente distinta.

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
       con el estado **`Cancelada`** del catálogo
       `EstadosActividadesOrdenesTrabajo`, y sólo si el llamador
       confirma.

   Así el mecánico deja de estar asignado, el criterio 3 se cumple
   —advertir y permitir continuar— y **las horas trabajadas no se
   pierden**. El #69 y el #72 tienen que **excluir las canceladas al
   listar asignaciones e incluirlas al sumar costos**.

   **4. `FechaInicio` y `ActividadRealizada` son `NOT NULL` en el
   esquema oficial**, sin default (medido). Al asignar un mecánico
   —sin actividad todavía— se completan con **`SYSDATETIME()`** y
   **`'Por definir'`**: el #69 los sobrescribe cuando registra la
   actividad real. La pantalla no cambia; sólo cambia qué guarda la
   fila mientras tanto.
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

    DECLARE @Cancelada INT = (SELECT EstadoActividadOrdenTrabajoID FROM dbo.EstadosActividadesOrdenesTrabajo WHERE Codigo = 'CANCELADA');

    SELECT
        em.EmpleadoID,
        em.Nombre,
        pe.Nombre AS Puesto,
        em.EstadoLaboral,
        Asignado = CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.EmpleadosXOrdenesTrabajo x
                                          WHERE x.OrdenTrabajoID = @OrdenTrabajoID
                                            AND x.EmpleadoID = em.EmpleadoID
                                            AND x.EstadoActividadOrdenTrabajoID <> @Cancelada)
                             THEN 1 ELSE 0 END AS BIT)
    FROM dbo.Empleados em
    INNER JOIN dbo.PuestosEmpleados pe ON pe.PuestoEmpleadoID = em.PuestoEmpleadoID
    /*
     * La cláusula de respaldo es la del #49: si **nadie** tiene un puesto de mecánico, el desplegable
     * no puede quedar vacío o la pantalla sería inusable en una base recién sembrada.
     */
    WHERE em.EstadoLaboral = 1
      AND (pe.Codigo IN ('MECANICO_GENERAL', 'MECANICO_ESPECIALISTA', 'TECNICO_ELECTRICO')
           OR NOT EXISTS (
               SELECT 1 FROM dbo.Empleados x
               INNER JOIN dbo.PuestosEmpleados px ON px.PuestoEmpleadoID = x.PuestoEmpleadoID
               WHERE px.Codigo IN ('MECANICO_GENERAL', 'MECANICO_ESPECIALISTA', 'TECNICO_ELECTRICO') AND x.EstadoLaboral = 1
           ))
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
    LEFT JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenTrabajoID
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

   `EmpleadosXOrdenesTrabajo` **no tiene clave única sobre el par**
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

    DECLARE @Pendiente INT = (SELECT EstadoActividadOrdenTrabajoID FROM dbo.EstadosActividadesOrdenesTrabajo WHERE Codigo = 'PENDIENTE');
    DECLARE @Cancelada INT = (SELECT EstadoActividadOrdenTrabajoID FROM dbo.EstadosActividadesOrdenesTrabajo WHERE Codigo = 'CANCELADA');

    BEGIN TRANSACTION;

    /*
     * Reactivar en vez de insertar cuando la fila existe pero está cancelada: si se insertara otra, la
     * orden tendría dos filas del mismo mecánico y el #69 sumaría su costo dos veces. Vuelve a
     * `Pendiente`; no se tocan `FechaInicio`/`HorasTrabajadas`, que ya traían valor de antes de
     * retirarlo.
     */
    UPDATE exo
    SET EstadoActividadOrdenTrabajoID = @Pendiente
    FROM dbo.EmpleadosXOrdenesTrabajo exo
    INNER JOIN @Pedidos p ON p.EmpleadoID = exo.EmpleadoID
    WHERE exo.OrdenTrabajoID = @OrdenTrabajoID AND exo.EstadoActividadOrdenTrabajoID = @Cancelada;

    /*
     * `FechaInicio` y `ActividadRealizada` son `NOT NULL` en el esquema oficial, sin default (§2.c del
     * encabezado): se completan con el momento de la asignación y un texto neutro; el #69 los
     * sobrescribe cuando registra la actividad real.
     */
    INSERT INTO dbo.EmpleadosXOrdenesTrabajo (OrdenTrabajoID, EmpleadoID, ActividadRealizada, FechaInicio, EstadoActividadOrdenTrabajoID)
    SELECT @OrdenTrabajoID, p.EmpleadoID, 'Por definir', SYSDATETIME(), @Pendiente
    FROM @Pedidos p
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EmpleadosXOrdenesTrabajo x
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

    DECLARE @Cancelada INT = (SELECT EstadoActividadOrdenTrabajoID FROM dbo.EstadosActividadesOrdenesTrabajo WHERE Codigo = 'CANCELADA');

    SELECT TOP 1
        @AsignacionID = exo.EmpleadoXOrdenTrabajoID,
        /*
         * «Ya registró actividad» es más que horas: una actividad descrita o una fecha de fin también
         * son trabajo hecho, y el #69 los escribe juntos. Preguntar sólo por `HorasTrabajadas` dejaría
         * pasar el caso «empezó y no cerró».
         *
         * **`FechaInicio` ya no sirve como señal**: es `NOT NULL` desde la asignación (§2.c del
         * encabezado), así que toda fila la tiene. `ActividadRealizada` tampoco: nace en `'Por
         * definir'`. Lo que distingue «con actividad real» de «recién asignado» es que ese texto haya
         * cambiado, o que haya horas, o que se haya cerrado.
         */
        @ConActividad = CAST(CASE WHEN ISNULL(exo.HorasTrabajadas, 0) > 0
                                    OR exo.ActividadRealizada <> 'Por definir'
                                    OR exo.FechaFin IS NOT NULL
                                  THEN 1 ELSE 0 END AS BIT)
    FROM dbo.EmpleadosXOrdenesTrabajo exo
    WHERE exo.OrdenTrabajoID = @OrdenTrabajoID
      AND exo.EmpleadoID = @EmpleadoID
      AND exo.EstadoActividadOrdenTrabajoID <> @Cancelada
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
        UPDATE dbo.EmpleadosXOrdenesTrabajo
        SET EstadoActividadOrdenTrabajoID = @Cancelada
        WHERE EmpleadoXOrdenTrabajoID = @AsignacionID;
    END
    ELSE
    BEGIN
        /* Sin actividad no hay nada que conservar: la fila se va y la orden queda limpia. */
        DELETE FROM dbo.EmpleadosXOrdenesTrabajo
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

    SELECT @EstadoActual = ot.EstadoOrdenTrabajoID, @NombreActual = eo.Nombre
    FROM dbo.OrdenesTrabajo ot
    LEFT JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenTrabajoID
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
        (SELECT TOP 1 EstadoOrdenTrabajoID FROM dbo.EstadosOrdenesTrabajo WHERE LOWER(Nombre) = 'aprobada' ORDER BY EstadoOrdenTrabajoID);

    IF @Aprobada IS NULL
    BEGIN
        THROW 51004, 'Falta el estado ''Aprobada'' en el catálogo. Ejecute sp_OrdenesTrabajo_SembrarEstados.', 1;
    END

    BEGIN TRANSACTION;

    /*
     * El `AND EstadoOrdenTrabajoID = @EstadoActual` no es decorativo: si dos usuarios aprueban a la vez, el
     * segundo `UPDATE` afecta cero filas y el `ROLLBACK` evita un segundo registro de historial para
     * un cambio que no ocurrió. Es el mismo candado optimista del #62.
     */
    UPDATE dbo.OrdenesTrabajo
    SET EstadoOrdenTrabajoID = @Aprobada
    WHERE OrdenTrabajoID = @OrdenTrabajoID AND EstadoOrdenTrabajoID = @EstadoActual;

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
   `ServiciosXOrdenesTrabajo` tiene exactamente `Cantidad` y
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
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'inventario', 1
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
    @Cantidad       DECIMAL(18, 2),
    /** #71, criterio 3: `1` **sólo** si la API comprobó `ordenes/cerrar`. Sin eso, `Finalizada` no se edita. */
    @PermiteEdicion BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.sp_OrdenesTrabajo_ValidarEditable @OrdenTrabajoID = @OrdenTrabajoID, @PermiteEdicion = @PermiteEdicion;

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

    IF EXISTS (SELECT 1 FROM dbo.ServiciosXOrdenesTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID AND ServicioID = @ServicioID)
    BEGIN
        /* Se suma la cantidad y **no se toca el precio**: el de la línea es el del momento del alta. */
        UPDATE dbo.ServiciosXOrdenesTrabajo
        SET Cantidad = ISNULL(Cantidad, 0) + @Cantidad
        WHERE OrdenTrabajoID = @OrdenTrabajoID AND ServicioID = @ServicioID;
    END
    ELSE
    BEGIN
        INSERT INTO dbo.ServiciosXOrdenesTrabajo (OrdenTrabajoID, ServicioID, Cantidad, PrecioUnitario)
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
    @AutorizaExcedente  BIT = 0,
    /** #71, criterio 3: `1` **sólo** si la API comprobó `ordenes/cerrar`. Sin eso, `Finalizada` no se edita. */
    @PermiteEdicion BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.sp_OrdenesTrabajo_ValidarEditable @OrdenTrabajoID = @OrdenTrabajoID, @PermiteEdicion = @PermiteEdicion;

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
    @ServicioXOrdenTrabajoID INT,
    /** #71, criterio 3: `1` **sólo** si la API comprobó `ordenes/cerrar`. Sin eso, `Finalizada` no se edita. */
    @PermiteEdicion BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.sp_OrdenesTrabajo_ValidarEditable @OrdenTrabajoID = @OrdenTrabajoID, @PermiteEdicion = @PermiteEdicion;

    /* El `AND OrdenTrabajoID` evita que un id de línea de otra orden borre lo que no le toca. */
    IF NOT EXISTS (SELECT 1 FROM dbo.ServiciosXOrdenesTrabajo
                   WHERE ServicioXOrdenTrabajoID = @ServicioXOrdenTrabajoID AND OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        THROW 51014, 'La línea indicada no pertenece a esta orden.', 1;
    END

    DELETE FROM dbo.ServiciosXOrdenesTrabajo
    WHERE ServicioXOrdenTrabajoID = @ServicioXOrdenTrabajoID AND OrdenTrabajoID = @OrdenTrabajoID;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

IF OBJECT_ID('dbo.sp_RepuestosXOrdenTrabajo_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RepuestosXOrdenTrabajo_Eliminar;
GO

CREATE PROCEDURE dbo.sp_RepuestosXOrdenTrabajo_Eliminar
    @OrdenTrabajoID          INT,
    @RepuestoXOrdenTrabajoID INT,
    /** #71, criterio 3: `1` **sólo** si la API comprobó `ordenes/cerrar`. Sin eso, `Finalizada` no se edita. */
    @PermiteEdicion BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.sp_OrdenesTrabajo_ValidarEditable @OrdenTrabajoID = @OrdenTrabajoID, @PermiteEdicion = @PermiteEdicion;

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

/* ============================================================
   Actividad y horas del empleado — #69
   ============================================================

   La **segunda mitad de `EmpleadosXOrdenesTrabajo`**: el #67 pone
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
    /**
     * El **nombre** viaja, no el id —mismo patrón que `@EstadoForzado` en
     * `sp_Facturas_ActualizarEstadoYSaldo` (#107)—: el id depende de la semilla y el DTO/front ya
     * mandan el nombre (`'Pendiente'`, `'En proceso'`, `'Finalizada'`). Se resuelve acá adentro.
     */
    @EstadoActividad    VARCHAR(50)    = NULL,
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

    /* `Cancelada` es interno —lo pone `_Quitar`—; nunca llega por nombre desde esta puerta. */
    DECLARE @EstadoActividadOrdenTrabajoID INT = (
        SELECT EstadoActividadOrdenTrabajoID FROM dbo.EstadosActividadesOrdenesTrabajo
        WHERE Nombre = @EstadoActividad AND Codigo <> 'CANCELADA' AND Estado = 1
    );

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
         FROM dbo.EmpleadosXOrdenesTrabajo exo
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
    /*
     * **`'Finalizada'` exige fecha de fin.**
     *
     * Lo encontró la prueba de humo del recorrido completo: la lista de pendientes del #77 cuenta como
     * abierta la actividad **sin `FechaFin`**, aunque el estado diga `'Finalizada'`. Con la fecha
     * opcional, el mecánico marcaba la actividad como terminada, la entrega respondía «la orden tiene
     * requisitos pendientes» y no había nada que corregir en la pantalla de entrega.
     *
     * Se valida acá, donde se escribe el dato, y no relajando la regla del #77: una actividad terminada
     * sin cuándo no sirve para liquidar mano de obra ni para reconstruir una jornada.
     */
    /*
     * §2.d: `@EstadoActividad` viaja como nombre; si vino algo y no resolvió a un id válido y **no**
     * cancelado —`Cancelada` es el estado reservado para «retirado» por `_Quitar`, nunca llega por
     * esta puerta—, es que el nombre no es de los tres que el DTO permite.
     */
    IF @EstadoActividad IS NOT NULL AND @EstadoActividadOrdenTrabajoID IS NULL
    BEGIN
        THROW 51018, 'El estado de la actividad debe ser Pendiente, En proceso o Finalizada.', 1;
    END

    DECLARE @Finalizada INT = (SELECT EstadoActividadOrdenTrabajoID FROM dbo.EstadosActividadesOrdenesTrabajo WHERE Codigo = 'FINALIZADA');

    IF @EstadoActividadOrdenTrabajoID = @Finalizada AND @FechaFin IS NULL
       AND NOT EXISTS (SELECT 1 FROM dbo.EmpleadosXOrdenesTrabajo
                       WHERE EmpleadoXOrdenTrabajoID = @AsignacionID AND FechaFin IS NOT NULL)
    BEGIN
        THROW 51019, 'Para marcar la actividad como finalizada debe indicar la fecha de finalización.', 1;
    END

    IF ISNULL(@HorasTrabajadas, 0) <= 0
    BEGIN
        THROW 51016, 'Las horas trabajadas deben ser mayores a cero.', 1;
    END

    IF ISNULL(@CostoHora, -1) < 0
    BEGIN
        THROW 51016, 'El costo de la hora no puede ser negativo.', 1;
    END

    /*
     * **`UPDATE` y no `INSERT`** (§2.a): la asignación y la actividad son la misma fila.
     *
     * ------------------------------------------------------------
     * LAS HORAS SE ACUMULAN, NO SE REEMPLAZAN
     * ------------------------------------------------------------
     *
     * Antes esta columna se sobreescribía, y por el esquema —un mecánico tiene **una** fila por orden—
     * eso significaba que la segunda jornada **borraba la primera en silencio**: registrar 3 horas el
     * lunes y 4 el martes dejaba 4, y el costo de mano de obra del total bajaba sin que nadie lo
     * pidiera.
     *
     * Ahora suma. Con eso:
     *
     *   - `@HorasTrabajadas` es **lo que se agrega**, no el total de la orden;
     *   - `FechaInicio` conserva **la más temprana** y `FechaFin` **la más tardía**, que es el rango
     *     real de la intervención;
     *   - la actividad y las observaciones se quedan con lo último que mandó el usuario.
     *
     * Lo que se pierde es el detalle por jornada: para eso hace falta la tabla que el documento de
     * dudas pide como petición de esquema 5.
     */
    UPDATE dbo.EmpleadosXOrdenesTrabajo
    SET ActividadRealizada = @ActividadRealizada,
        FechaInicio        = CASE
                                 WHEN @FechaInicio IS NULL THEN FechaInicio
                                 WHEN FechaInicio IS NULL THEN @FechaInicio
                                 WHEN @FechaInicio < FechaInicio THEN @FechaInicio
                                 ELSE FechaInicio
                             END,
        FechaFin           = CASE
                                 WHEN @FechaFin IS NULL THEN FechaFin
                                 WHEN FechaFin IS NULL THEN @FechaFin
                                 WHEN @FechaFin > FechaFin THEN @FechaFin
                                 ELSE FechaFin
                             END,
        HorasTrabajadas    = ISNULL(HorasTrabajadas, 0) + @HorasTrabajadas,
        CostoHora          = @CostoHora,
        EstadoActividadOrdenTrabajoID = ISNULL(@EstadoActividadOrdenTrabajoID, EstadoActividadOrdenTrabajoID),
        Observaciones      = ISNULL(@Observaciones, Observaciones)
    WHERE EmpleadoXOrdenTrabajoID = @AsignacionID;

    /*
     * Criterio 4: **no hay nada que sumar**. El costo entra en la fórmula del total, que vive en la
     * lectura; devolver la orden completa es lo que hace visible el número nuevo.
     */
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
    @PermiteNegativo BIT = 0,
    /**
     * #93 — **el motivo de la excepción.**
     *
     * Hasta el #93 este camino autorizaba en silencio: quien tenía el permiso consumía repuestos que no
     * existían y en la bitácora se veía un consumo normal. Ahora el motivo viaja hasta `_Insertar`, que
     * lo exige **si alguna línea deja la existencia realmente negativa** y lo deja escrito en la
     * observación del movimiento.
     *
     * Sigue siendo opcional en la firma: el consumo normal —el que no toca el negativo— no tiene por
     * qué pedir un motivo que no aplica.
     */
    @MotivoAutorizacion VARCHAR(300) = NULL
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
                @PermiteNegativo     = @PermiteNegativo,
                /* #93: si esta línea deja la existencia en negativo, `_Insertar` exige este motivo. */
                @MotivoAutorizacion  = @MotivoAutorizacion,
                /*
                 * §2.d del #88: **el literal del negativo lo elige quien llama.** El procedimiento
                 * general diría «dejaría la existencia en negativo»; el criterio 2 del #70 pide «La
                 * existencia disponible es insuficiente.», que es lo que el mecánico tiene que leer.
                 */
                @MensajeNegativo     = 'La existencia disponible es insuficiente.';

        FETCH NEXT FROM lineas INTO @ProductoID, @Cantidad, @Bodega;
    END

    CLOSE lineas;
    DEALLOCATE lineas;

    COMMIT TRANSACTION;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ============================================================
   Máquina de estados e historial — #71
   ============================================================

   La **tercera máquina de estados** del proyecto, después de las
   citas (#50) y los diagnósticos (#56), y la más grande: diez
   estados. El molde está resuelto; lo que cambia acá es que **el
   historial tiene tabla propia** y que dos tiquetes reclaman
   transiciones que este endpoint **no** debe hacer.

   ------------------------------------------------------------
   ESTE ENDPOINT NO APRUEBA NI ENTREGA — Y ES A PROPÓSITO
   ------------------------------------------------------------

   `'Aprobada'` es del #66 y `'Entregada'` del #76, cada uno con su
   permiso, su confirmación y sus datos obligatorios. Si el `PATCH`
   genérico los aceptara, **todo eso se evade con una línea de
   `curl`** — es exactamente lo que el #56 tuvo que cerrar para que
   el #57 y el #58 no fueran decorativos.

   Así que los dos se rechazan **diciendo por dónde va cada uno**.
   Un «no se puede» sin la alternativa manda al usuario a buscar un
   botón que sí existe.

   `'Facturada'` probablemente sea del módulo de facturación
   (#106); hoy el genérico la permite desde `'Finalizada'`, y ese
   hueco queda anotado.

   ------------------------------------------------------------
   EL ESTADO ANTERIOR NO SE GUARDA: SE DERIVA
   ------------------------------------------------------------

   Cada fila del historial tiene **un** estado —el de destino— y el
   criterio 4 pide mostrar anterior y nuevo. El anterior es el de la
   fila previa del mismo historial, y se saca con `LAG`. Guardarlo
   duplicado permitiría que las dos versiones se contradigan.

   Y el orden **desempata por `HistorialEstadoOrdenTrabajoID`**: `FechaHora`
   sola no alcanza cuando un procedimiento hace dos transiciones en
   el mismo segundo, y entonces `LAG` devolvería el anterior
   equivocado.
   ============================================================ */

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_ValidarTransicion  (#71, criterio 1)

   **La tabla de transiciones vive acá**, no en `if` del servicio ni
   en el front: la pantalla espeja los botones, pero un `curl` pasa
   por este procedimiento igual. Es la forma de
   `sp_Citas_ValidarTransicion` (#50).

   Por nombre y no por id: el catálogo arranca en 1002 y los ids
   dependen del orden de la semilla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_ValidarTransicion', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_ValidarTransicion;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_ValidarTransicion
    @Origen  VARCHAR(50),
    @Destino VARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @o VARCHAR(50) = LOWER(LTRIM(RTRIM(ISNULL(@Origen, ''))));
    DECLARE @d VARCHAR(50) = LOWER(LTRIM(RTRIM(ISNULL(@Destino, ''))));

    /* Quedarse en el mismo estado no es una transición: es un clic de más. */
    IF @o = @d
    BEGIN
        THROW 51022, 'La orden ya está en ese estado.', 1;
    END

    /*
     * §2.e: los dos destinos que **tienen su propio proceso**. El mensaje dice por dónde va cada uno,
     * porque un «no se puede» sin alternativa deja al usuario buscando.
     */
    IF @d = 'aprobada'
    BEGIN
        THROW 51023, 'Para aprobar la orden use la acción de aprobar.', 1;
    END

    IF @d = 'entregada'
    BEGIN
        THROW 51023, 'Para entregar el vehículo use la acción de registrar la entrega.', 1;
    END

    /* Los dos estados terminales: de ahí no se sale. */
    IF @o IN ('entregada', 'cancelada')
    BEGIN
        THROW 51022, 'La orden está en un estado final y no admite más cambios.', 1;
    END

    /*
     * La tabla de transiciones. `Cancelada` sale de todos los estados no terminales —cancelar es
     * siempre posible mientras el trabajo no se haya entregado—, así que se resuelve aparte en vez de
     * repetirla nueve veces.
     */
    IF @d = 'cancelada'
    BEGIN
        RETURN;
    END

    IF NOT EXISTS (
        SELECT 1
        FROM (VALUES
                ('registrada',             N'pendiente de aprobación'),
                (N'pendiente de aprobación', 'en proceso'),
                ('aprobada',               'en proceso'),
                ('aprobada',               'suspendida'),
                ('en proceso',             'en espera de repuestos'),
                ('en proceso',             'suspendida'),
                ('en proceso',             'finalizada'),
                ('en espera de repuestos', 'en proceso'),
                ('en espera de repuestos', 'suspendida'),
                ('suspendida',             'en proceso'),
                ('finalizada',             'facturada'),
                /* El hueco del #106: hoy el genérico lleva de `Facturada` a nada más que `Cancelada`. */
                ('facturada',              'finalizada')
             ) AS t(Origen, Destino)
        WHERE t.Origen = @o AND t.Destino = @d)
    BEGIN
        THROW 51022, 'La orden no puede pasar a ese estado desde el actual.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_ValidarEditable  (#71, criterio 3)

   **La regla del criterio 3 vive acá para que el #68 y el #69 la
   llamen**, no en este módulo solamente: si se quedara acá, el #68
   la reinventaría distinta y una orden finalizada sería editable
   por un lado y no por el otro. Es lo que el #56 hizo con
   `sp_Diagnosticos_ValidarEditable`.

   «Permisos especiales» es **`ordenes/cerrar`**, la clave de
   supervisión del cierre, que ya existe y ya está asignada a
   Administrador y Supervisor. No se inventa una clave nueva: el
   proyecto lleva seis tiquetes agregando claves y cada una hay que
   asignarla a mano o da 403 hasta al administrador.

   Y ojo con lo que el criterio **no** pide: **no** hay motivo ni
   registro de por qué se modificó una orden finalizada. Si el
   negocio lo quiere, es el patrón del #77 —motivo + bitácora— y es
   otro tiquete.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_ValidarEditable', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_ValidarEditable;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_ValidarEditable
    @OrdenTrabajoID INT,
    /** `1` **sólo** si la API comprobó que el usuario tiene `ordenes/cerrar`. */
    @PermiteEdicion BIT = 0
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Estado VARCHAR(50);

    SELECT @Estado = LOWER(eo.Nombre)
    FROM dbo.OrdenesTrabajo ot
    LEFT JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenTrabajoID
    WHERE ot.OrdenTrabajoID = @OrdenTrabajoID;

    IF NOT EXISTS (SELECT 1 FROM dbo.OrdenesTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        THROW 51005, 'La orden de trabajo no existe.', 1;
    END

    /*
     * `'Finalizada'` es la que el criterio 3 nombra, y **la autorización la levanta**.
     *
     * `'Facturada'`, `'Entregada'` y `'Cancelada'` van también, y **ésas no se levantan con el
     * permiso**: cambiar el detalle de una orden ya facturada o entregada cambiaría lo que el cliente
     * pagó, y eso no es una edición, es una nota de crédito.
     */
    IF @Estado IN ('facturada', 'entregada', 'cancelada')
    BEGIN
        THROW 51025, 'No se puede modificar una orden facturada, entregada o cancelada.', 1;
    END

    IF @Estado = 'finalizada' AND ISNULL(@PermiteEdicion, 0) = 0
    BEGIN
        THROW 51025, 'La orden está finalizada: se necesita autorización para modificar sus servicios, repuestos o actividades.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_CambiarEstado  (#71, criterios 1, 2, 5 y 6)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_CambiarEstado
    @OrdenTrabajoID INT,
    @EstadoOrdenTrabajoID  INT,
    @UsuarioID      INT,
    /** Criterio 2: **obligatoria por criterio, no por columna** —`Observaciones` admite `NULL`—. */
    @Observaciones  VARCHAR(300)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Observaciones = NULLIF(LTRIM(RTRIM(ISNULL(@Observaciones, ''))), '');

    DECLARE @EstadoActual INT, @NombreActual VARCHAR(50);

    SELECT @EstadoActual = ot.EstadoOrdenTrabajoID, @NombreActual = eo.Nombre
    FROM dbo.OrdenesTrabajo ot
    LEFT JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenTrabajoID
    WHERE ot.OrdenTrabajoID = @OrdenTrabajoID;

    IF @EstadoActual IS NULL
    BEGIN
        THROW 51005, 'La orden de trabajo no existe.', 1;
    END

    /*
     * Criterio 2. Se valida acá **además** del DTO: un `curl` no pasa por el DTO, y sin esto el
     * historial se llenaría de cambios sin justificación —que es justo lo que la regla de negocio 18
     * quiere evitar—.
     */
    IF @Observaciones IS NULL
    BEGIN
        THROW 51021, 'Debe indicar una observación para el cambio de estado.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 51021, 'El usuario que cambia el estado no existe.', 1;
    END

    DECLARE @NombreDestino VARCHAR(50) =
        (SELECT Nombre FROM dbo.EstadosOrdenesTrabajo WHERE EstadoOrdenTrabajoID = @EstadoOrdenTrabajoID AND Estado = 1);

    IF @NombreDestino IS NULL
    BEGIN
        THROW 51024, 'El estado indicado no existe o está inactivo.', 1;
    END

    /* La máquina, en su propio procedimiento: acá sólo se la consulta. */
    EXEC dbo.sp_OrdenesTrabajo_ValidarTransicion @Origen = @NombreActual, @Destino = @NombreDestino;

    BEGIN TRANSACTION;

    /*
     * El `AND EstadoOrdenTrabajoID = @EstadoActual` es el candado optimista del #62 y del #66: si dos usuarios
     * cambian el estado a la vez, el segundo afecta cero filas y el `ROLLBACK` evita un registro de
     * historial para un cambio que no ocurrió.
     */
    UPDATE dbo.OrdenesTrabajo
    SET EstadoOrdenTrabajoID = @EstadoOrdenTrabajoID
    WHERE OrdenTrabajoID = @OrdenTrabajoID AND EstadoOrdenTrabajoID = @EstadoActual;

    IF @@ROWCOUNT = 0
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 51022, 'El estado de la orden cambió mientras se aplicaba el cambio: vuelva a intentarlo.', 1;
    END

    /* Criterio 2: el historial **es el dato**, así que va en la misma transacción (§2.b del #66). */
    INSERT INTO dbo.HistorialEstadosOrdenesTrabajo
        (OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID, FechaHora, Observaciones)
    VALUES
        (@OrdenTrabajoID, @EstadoOrdenTrabajoID, @UsuarioID, SYSDATETIME(), @Observaciones);

    COMMIT TRANSACTION;

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   sp_HistorialEstadosOrdenesTrabajo_Listar  (#71, criterios 4 y 6)

   El **estado anterior derivado** con `LAG` (§2.c). Para la primera
   fila —el `'Registrada'` que escribe el #65— no hay anterior, y
   eso es correcto: no viene de ningún estado.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_HistorialEstadosOrdenesTrabajo_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_HistorialEstadosOrdenesTrabajo_Listar;
GO

CREATE PROCEDURE dbo.sp_HistorialEstadosOrdenesTrabajo_Listar
    @OrdenTrabajoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.OrdenesTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        THROW 51005, 'La orden de trabajo no existe.', 1;
    END

    SELECT
        h.HistorialEstadoOrdenTrabajoID,
        h.OrdenTrabajoID,
        h.EstadoOrdenTrabajoID,
        Estado = eo.Nombre,
        /*
         * §2.c: el anterior **se deriva**, no se guarda. Y el `ORDER BY` de la ventana desempata por
         * `HistorialEstadoOrdenTrabajoID`: con `FechaHora` sola, dos cambios del mismo segundo devolverían el
         * anterior equivocado.
         */
        EstadoAnterior = LAG(eo.Nombre) OVER (ORDER BY h.FechaHora ASC, h.HistorialEstadoOrdenTrabajoID ASC),
        h.UsuarioID,
        UsuarioNombre = ISNULL(em.Nombre, u.NombreUsuario),
        h.FechaHora,
        h.Observaciones
    FROM dbo.HistorialEstadosOrdenesTrabajo h
    LEFT JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = h.EstadoOrdenTrabajoID
    LEFT JOIN dbo.Usuarios u ON u.UsuarioID = h.UsuarioID
    LEFT JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    WHERE h.OrdenTrabajoID = @OrdenTrabajoID
    ORDER BY h.FechaHora ASC, h.HistorialEstadoOrdenTrabajoID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_ListarEstados  (#71, criterio 1)

   El desplegable **desde el servidor**. §11.5 de la guía: dos
   pantallas ya mandaron ids de una constante del front numerada
   1..5 mientras la base los tenía en 3..7, y el filtro consultaba
   otro estado sin ningún error. Este catálogo arranca en **1002**.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_ListarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_ListarEstados;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_ListarEstados
AS
BEGIN
    SET NOCOUNT ON;

    SELECT EstadoOrdenTrabajoID, Nombre, Estado
    FROM dbo.EstadosOrdenesTrabajo
    WHERE Estado = 1
    ORDER BY EstadoOrdenTrabajoID ASC;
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
