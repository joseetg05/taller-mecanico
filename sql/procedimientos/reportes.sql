/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER".
   Este archivo es de sólo lectura (los reportes no escriben nada), pero se deja el SET por
   consistencia con el resto de los archivos nuevos de este bloque (#264). */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Reportes (#121 al #125, RF-068/RF-069)

   #121 no trae procedimientos propios: es el catálogo (servido desde la API,
   apps/api/src/modules/reportes/catalogo-reportes.ts) y la exportación
   (apps/api/src/common/exportacion-csv.ts). Los procedimientos de los 21
   reportes los agregan el #122 al #125, cada uno debajo de su propio
   comentario con el código REP-xx que resuelve.

   Convenciones para todos los reportes de este archivo:
     - SQL Server 2019: STRING_AGG sin WITHIN GROUP, nada de GREATEST/LEAST/
       DATE_BUCKET/GENERATE_SERIES/IS DISTINCT FROM (regla del bloque, la
       trampa más probable acá porque los reportes agregan mucho).
     - Fechas de filtro en hora del taller, traducidas a UTC dentro del
       procedimiento (mismo patrón que sp_Facturas_Listar/sp_Bitacoras_Listar,
       §11.3 de la guía técnica).
     - "Excluyendo anuladas" se filtra por el nombre del estado
       (LOWER(Nombre) <> N'anulada'), nunca por un ID hardcodeado: los ID de
       catálogo no son estables entre bases (§11.5 de la guía técnica).

   Ejecutar DESPUÉS de sql/01_TallerMecanico_Schema.sql, sobre la misma base.
   ============================================================ */

/* ============================================================
   #122 — REP-01 a REP-04: trabajos, mecánicos, horas y servicios
   ============================================================ */

/* ------------------------------------------------------------
   sp_Reportes_TrabajosPorPeriodo (REP-01)

   Un "trabajo" es una orden de trabajo. "Realizado" excluye las órdenes
   `Cancelada` — una orden cancelada no es un trabajo que se hizo.
   `@Desde`/`@Hasta` filtran por `FechaApertura` (la única fecha de cabecera
   que tiene `OrdenesTrabajo`; no hay `FechaCierre`).

   Paginado desde el #135 (criterio 6, aplicado porque es un SP nuevo de este
   bloque): a diferencia de los reportes agregados por categoría/empleado/
   producto (que quedan chicos por naturaleza, acotados por cuántas categorías
   o empleados hay), éste lista una fila **por orden**, y las órdenes sí
   crecen sin límite con el tiempo. Sin `@Busqueda`: no hay texto libre que
   filtrar acá que no sea ya `@Desde`/`@Hasta` (misma decisión que
   `clientes.sql`, trampa 6 de la guía técnica — no meter un parámetro que
   nadie va a usar).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_TrabajosPorPeriodo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_TrabajosPorPeriodo;
GO

CREATE PROCEDURE dbo.sp_Reportes_TrabajosPorPeriodo
    @Desde         DATETIME2    = NULL,
    @Hasta         DATETIME2    = NULL,
    @Pagina        INT          = 1,
    @TamanioPagina INT          = 25,
    @Orden         VARCHAR(30)  = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @Pagina IS NULL OR @Pagina < 1 SET @Pagina = 1;
    IF @TamanioPagina IS NULL OR @TamanioPagina < 1 SET @TamanioPagina = 25;
    IF @TamanioPagina > 200 SET @TamanioPagina = 200;

    SET @Orden = LOWER(NULLIF(LTRIM(RTRIM(ISNULL(@Orden, ''))), ''));

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        o.OrdenTrabajoID,
        o.CodigoOrdenTrabajo,
        o.FechaApertura,
        c.Nombre AS Cliente,
        v.Placa,
        e.Nombre AS Estado,
        COUNT(*) OVER () AS TotalRegistros
    FROM dbo.OrdenesTrabajo o
    JOIN dbo.Clientes c ON c.ClienteID = o.ClienteID
    JOIN dbo.Vehiculos v ON v.VehiculoID = o.VehiculoID
    JOIN dbo.EstadosOrdenesTrabajo e ON e.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
    WHERE LOWER(e.Nombre) <> N'cancelada'
      AND (@DesdeUtc IS NULL OR o.FechaApertura >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR o.FechaApertura < @HastaUtc)
    ORDER BY
        CASE WHEN @Orden = 'fecha_asc' THEN o.FechaApertura END ASC,
        CASE WHEN @Orden IS NULL OR @Orden NOT IN ('fecha_asc') THEN o.FechaApertura END DESC,
        o.OrdenTrabajoID DESC
    OFFSET (@Pagina - 1) * @TamanioPagina ROWS
    FETCH NEXT @TamanioPagina ROWS ONLY;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_TrabajosPorMecanico (REP-02)

   Cuenta órdenes DISTINTAS por mecánico —un mecánico con tres actividades
   en la misma orden hizo un trabajo, no tres— excluyendo la orden
   `Cancelada` y la actividad `Cancelada` (dos catálogos de estado
   distintos: el de la orden y el de la actividad del mecánico dentro de
   ella, `EstadosActividadesOrdenesTrabajo`).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_TrabajosPorMecanico', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_TrabajosPorMecanico;
GO

CREATE PROCEDURE dbo.sp_Reportes_TrabajosPorMecanico
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        emp.EmpleadoID,
        emp.Nombre AS Mecanico,
        COUNT(DISTINCT exo.OrdenTrabajoID) AS TrabajosRealizados
    FROM dbo.EmpleadosXOrdenesTrabajo exo
    JOIN dbo.Empleados emp ON emp.EmpleadoID = exo.EmpleadoID
    JOIN dbo.OrdenesTrabajo o ON o.OrdenTrabajoID = exo.OrdenTrabajoID
    JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
    JOIN dbo.EstadosActividadesOrdenesTrabajo ea ON ea.EstadoActividadOrdenTrabajoID = exo.EstadoActividadOrdenTrabajoID
    WHERE LOWER(eo.Nombre) <> N'cancelada'
      AND LOWER(ea.Nombre) <> N'cancelada'
      AND (@DesdeUtc IS NULL OR exo.FechaInicio >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR exo.FechaInicio < @HastaUtc)
    GROUP BY emp.EmpleadoID, emp.Nombre
    ORDER BY TrabajosRealizados DESC, emp.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_HorasPorEmpleado (REP-03)

   Suma `HorasTrabajadas`, excluyendo la actividad `Cancelada` — una
   actividad cancelada no representa horas de trabajo realmente hechas,
   aunque el campo tenga un valor puesto.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_HorasPorEmpleado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_HorasPorEmpleado;
GO

CREATE PROCEDURE dbo.sp_Reportes_HorasPorEmpleado
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        emp.EmpleadoID,
        emp.Nombre AS Empleado,
        SUM(exo.HorasTrabajadas) AS HorasTrabajadas
    FROM dbo.EmpleadosXOrdenesTrabajo exo
    JOIN dbo.Empleados emp ON emp.EmpleadoID = exo.EmpleadoID
    JOIN dbo.EstadosActividadesOrdenesTrabajo ea ON ea.EstadoActividadOrdenTrabajoID = exo.EstadoActividadOrdenTrabajoID
    WHERE LOWER(ea.Nombre) <> N'cancelada'
      AND (@DesdeUtc IS NULL OR exo.FechaInicio >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR exo.FechaInicio < @HastaUtc)
    GROUP BY emp.EmpleadoID, emp.Nombre
    ORDER BY HorasTrabajadas DESC, emp.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_ServiciosMasSolicitados (REP-04)

   Cuenta líneas (no cantidad): "más solicitado" es cuántas órdenes
   pidieron el servicio, no cuántas unidades — un servicio no tiene
   "cantidad" de verdad (§`ServiciosXOrdenesTrabajo.Cantidad` existe en el
   esquema pero los servicios de este proyecto son por evento, no por
   unidad; se informa de todas formas como columna aparte, para no
   esconder el dato). Excluye las líneas de una orden `Cancelada`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_ServiciosMasSolicitados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_ServiciosMasSolicitados;
GO

CREATE PROCEDURE dbo.sp_Reportes_ServiciosMasSolicitados
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        s.ServicioID,
        s.Nombre AS Servicio,
        COUNT(*) AS VecesSolicitado,
        SUM(sxo.Cantidad) AS CantidadTotal
    FROM dbo.ServiciosXOrdenesTrabajo sxo
    JOIN dbo.Servicios s ON s.ServicioID = sxo.ServicioID
    JOIN dbo.OrdenesTrabajo o ON o.OrdenTrabajoID = sxo.OrdenTrabajoID
    JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
    WHERE LOWER(eo.Nombre) <> N'cancelada'
      AND (@DesdeUtc IS NULL OR o.FechaApertura >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR o.FechaApertura < @HastaUtc)
    GROUP BY s.ServicioID, s.Nombre
    ORDER BY VecesSolicitado DESC, s.Nombre;
END;
GO

/* ============================================================
   #123 — REP-05, REP-06, REP-07 y REP-21: vehículos, clientes e
   historial de vehículo
   ============================================================ */

/* ------------------------------------------------------------
   sp_Reportes_VehiculosPorMarcaYModelo (REP-05)

   Cuenta vehículos activos (`Estado = 1`): un vehículo desactivado no
   está "en operación", y volver a contarlo desviaría el reporte hacia
   flotas que ya no se atienden.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_VehiculosPorMarcaYModelo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_VehiculosPorMarcaYModelo;
GO

CREATE PROCEDURE dbo.sp_Reportes_VehiculosPorMarcaYModelo
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        ma.MarcaVehiculoID,
        ma.Nombre AS Marca,
        mo.ModeloVehiculoID,
        mo.Nombre AS Modelo,
        COUNT(*) AS CantidadVehiculos
    FROM dbo.Vehiculos v
    JOIN dbo.MarcasVehiculos ma ON ma.MarcaVehiculoID = v.MarcaID
    JOIN dbo.ModelosVehiculos mo ON mo.ModeloVehiculoID = v.ModeloID
    WHERE v.Estado = 1
    GROUP BY ma.MarcaVehiculoID, ma.Nombre, mo.ModeloVehiculoID, mo.Nombre
    ORDER BY CantidadVehiculos DESC, ma.Nombre, mo.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_ClientesConMasVisitas (REP-06)

   Una "visita" suma dos fuentes: Recepciones (el vehículo entró de
   verdad al taller, §8 de la guía técnica) y Citas (el cliente agendó,
   se haya presentado o no — decisión confirmada con el usuario en el
   cierre de dudas del bloque #121-#136, docs/DUDAS-121-136.md sección
   #123).

   **No se deduplica una cita que sí se presentó contra su recepción**:
   el esquema no tiene ningún vínculo entre `Citas` y `Recepciones`
   (ni `CitaID` en `Recepciones` ni lo inverso) para saber cuál cita
   generó cuál recepción — intentar adivinarlo por
   cliente+vehículo+fecha cercana sería frágil (dos citas del mismo
   cliente en la misma semana se confundirían). Es una decisión
   consciente, no un descuido: un cliente que agenda y se presenta
   siempre queda contado dos veces (como cita y como recepción). La
   solución limpia —agregar el vínculo al esquema— queda fuera de
   alcance de este bloque.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_ClientesConMasVisitas', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_ClientesConMasVisitas;
GO

CREATE PROCEDURE dbo.sp_Reportes_ClientesConMasVisitas
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        c.ClienteID,
        c.Nombre AS Cliente,
        COUNT(*) AS Visitas
    FROM (
        SELECT ClienteID, FechaHoraIngreso AS Fecha FROM dbo.Recepciones
        UNION ALL
        SELECT ClienteID, FechaHora AS Fecha FROM dbo.Citas
    ) todas
    JOIN dbo.Clientes c ON c.ClienteID = todas.ClienteID
    WHERE (@DesdeUtc IS NULL OR todas.Fecha >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR todas.Fecha < @HastaUtc)
    GROUP BY c.ClienteID, c.Nombre
    ORDER BY Visitas DESC, c.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_ClientesConMayorFacturacion (REP-07)

   Suma `Facturas.Total`, excluyendo `Anulada`: una factura anulada no
   es facturación real, es la que se deshizo. `Reembolsada` SÍ cuenta
   —el servicio se prestó y se facturó; que después se reembolsara es
   un hecho posterior, no borra que hubo facturación—.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_ClientesConMayorFacturacion', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_ClientesConMayorFacturacion;
GO

CREATE PROCEDURE dbo.sp_Reportes_ClientesConMayorFacturacion
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        c.ClienteID,
        c.Nombre AS Cliente,
        SUM(f.Total) AS TotalFacturado,
        COUNT(*) AS CantidadFacturas
    FROM dbo.Facturas f
    JOIN dbo.Clientes c ON c.ClienteID = f.ClienteID
    JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
    WHERE LOWER(e.Nombre) <> N'anulada'
      AND (@DesdeUtc IS NULL OR f.FechaHora >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR f.FechaHora < @HastaUtc)
    GROUP BY c.ClienteID, c.Nombre
    ORDER BY TotalFacturado DESC, c.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_HistorialVehiculo (REP-21)

   Una fila por vehículo, con cuatro listas anidadas por `FOR JSON
   PATH` (§5.5 de la guía técnica: el driver sólo entrega el primer
   recordset, así que todo va en uno). El kilometraje "histórico" que
   pide el criterio es la serie de recepciones —cada una anota el
   kilometraje del momento—, no una tabla de kilometrajes aparte que
   el esquema no tiene.

   Servicios y repuestos se DISTINCT por línea (`ServicioXOrdenTrabajoID`)
   y no por tipo: dos reparaciones del mismo servicio en fechas
   distintas son dos hechos del historial, no uno.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_HistorialVehiculo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_HistorialVehiculo;
GO

CREATE PROCEDURE dbo.sp_Reportes_HistorialVehiculo
    @VehiculoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID)
    BEGIN
        THROW 52101, 'El vehículo no existe.', 1;
    END

    SELECT
        v.VehiculoID,
        v.Placa,
        ma.Nombre AS Marca,
        mo.Nombre AS Modelo,
        v.KilometrajeActual,
        cl.Nombre AS Cliente,

        Recepciones = (
            SELECT r.RecepcionID, r.CodigoRecepcion, r.FechaHoraIngreso, r.KilometrajeActual, r.MotivoVisita
            FROM dbo.Recepciones r
            WHERE r.VehiculoID = @VehiculoID
            ORDER BY r.FechaHoraIngreso
            FOR JSON PATH
        ),

        Diagnosticos = (
            SELECT d.DiagnosticoID, d.FechaHora, d.ProblemasEncontrados, ed.Nombre AS Estado
            FROM dbo.Diagnosticos d
            JOIN dbo.Recepciones r ON r.RecepcionID = d.RecepcionID
            JOIN dbo.EstadosDiagnosticos ed ON ed.EstadoDiagnosticoID = d.EstadoDiagnosticoID
            WHERE r.VehiculoID = @VehiculoID
            ORDER BY d.FechaHora
            FOR JSON PATH
        ),

        Servicios = (
            SELECT sxo.ServicioXOrdenTrabajoID, s.ServicioID, s.Nombre, o.CodigoOrdenTrabajo, o.FechaApertura
            FROM dbo.ServiciosXOrdenesTrabajo sxo
            JOIN dbo.OrdenesTrabajo o ON o.OrdenTrabajoID = sxo.OrdenTrabajoID
            JOIN dbo.Servicios s ON s.ServicioID = sxo.ServicioID
            WHERE o.VehiculoID = @VehiculoID
            ORDER BY o.FechaApertura
            FOR JSON PATH
        ),

        Repuestos = (
            SELECT rxo.RepuestoXOrdenTrabajoID, p.ProductoID, p.Nombre, rxo.Cantidad, o.CodigoOrdenTrabajo, o.FechaApertura
            FROM dbo.RepuestosXOrdenTrabajo rxo
            JOIN dbo.OrdenesTrabajo o ON o.OrdenTrabajoID = rxo.OrdenTrabajoID
            JOIN dbo.Productos p ON p.ProductoID = rxo.ProductoID
            WHERE o.VehiculoID = @VehiculoID
            ORDER BY o.FechaApertura
            FOR JSON PATH
        )
    FROM dbo.Vehiculos v
    JOIN dbo.MarcasVehiculos ma ON ma.MarcaVehiculoID = v.MarcaID
    JOIN dbo.ModelosVehiculos mo ON mo.ModeloVehiculoID = v.ModeloID
    JOIN dbo.Clientes cl ON cl.ClienteID = v.ClienteID
    WHERE v.VehiculoID = @VehiculoID;
END;
GO

/* ============================================================
   #124 — REP-08 a REP-13: ventas y productos
   ============================================================ */

/* ------------------------------------------------------------
   sp_Reportes_VentasPorPeriodo (REP-08)

   Excluye `Anulada`: una venta anulada no es una venta que ocurrió,
   es la que se deshizo (mismo criterio que REP-07 con facturas).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_VentasPorPeriodo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_VentasPorPeriodo;
GO

CREATE PROCEDURE dbo.sp_Reportes_VentasPorPeriodo
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        v.VentaID,
        v.CodigoVenta,
        v.FechaHora,
        c.Nombre AS Cliente,
        v.Total,
        COUNT(*) OVER () AS TotalRegistros,
        SUM(v.Total) OVER () AS TotalGeneral
    FROM dbo.Ventas v
    JOIN dbo.Clientes c ON c.ClienteID = v.ClienteID
    JOIN dbo.EstadosVentas e ON e.EstadoVentaID = v.EstadoVentaID
    WHERE LOWER(e.Nombre) <> N'anulada'
      AND (@DesdeUtc IS NULL OR v.FechaHora >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR v.FechaHora < @HastaUtc)
    ORDER BY v.FechaHora DESC;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_VentasPorVendedor (REP-09)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_VentasPorVendedor', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_VentasPorVendedor;
GO

CREATE PROCEDURE dbo.sp_Reportes_VentasPorVendedor
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        emp.EmpleadoID,
        emp.Nombre AS Vendedor,
        COUNT(*) AS CantidadVentas,
        SUM(v.Total) AS TotalVendido
    FROM dbo.Ventas v
    JOIN dbo.Empleados emp ON emp.EmpleadoID = v.EmpleadoVendedorID
    JOIN dbo.EstadosVentas e ON e.EstadoVentaID = v.EstadoVentaID
    WHERE LOWER(e.Nombre) <> N'anulada'
      AND (@DesdeUtc IS NULL OR v.FechaHora >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR v.FechaHora < @HastaUtc)
    GROUP BY emp.EmpleadoID, emp.Nombre
    ORDER BY TotalVendido DESC, emp.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_VentasPorCategoria (REP-10)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_VentasPorCategoria', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_VentasPorCategoria;
GO

CREATE PROCEDURE dbo.sp_Reportes_VentasPorCategoria
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        cat.CategoriaProductoID,
        cat.Nombre AS Categoria,
        SUM(dv.Cantidad) AS CantidadVendida,
        SUM(dv.Cantidad * dv.PrecioUnitario - dv.Descuentos) AS TotalVendido
    FROM dbo.DetallesVentas dv
    JOIN dbo.Ventas v ON v.VentaID = dv.VentaID
    JOIN dbo.Productos p ON p.ProductoID = dv.ProductoID
    JOIN dbo.CategoriasProductos cat ON cat.CategoriaProductoID = p.CategoriaProductoID
    JOIN dbo.EstadosVentas e ON e.EstadoVentaID = v.EstadoVentaID
    WHERE LOWER(e.Nombre) <> N'anulada'
      AND (@DesdeUtc IS NULL OR v.FechaHora >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR v.FechaHora < @HastaUtc)
    GROUP BY cat.CategoriaProductoID, cat.Nombre
    ORDER BY TotalVendido DESC, cat.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_ProductosMasVendidos (REP-11)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_ProductosMasVendidos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_ProductosMasVendidos;
GO

CREATE PROCEDURE dbo.sp_Reportes_ProductosMasVendidos
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        p.ProductoID,
        p.Nombre AS Producto,
        SUM(dv.Cantidad) AS CantidadVendida,
        SUM(dv.Cantidad * dv.PrecioUnitario - dv.Descuentos) AS TotalVendido
    FROM dbo.DetallesVentas dv
    JOIN dbo.Ventas v ON v.VentaID = dv.VentaID
    JOIN dbo.Productos p ON p.ProductoID = dv.ProductoID
    JOIN dbo.EstadosVentas e ON e.EstadoVentaID = v.EstadoVentaID
    WHERE LOWER(e.Nombre) <> N'anulada'
      AND (@DesdeUtc IS NULL OR v.FechaHora >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR v.FechaHora < @HastaUtc)
    GROUP BY p.ProductoID, p.Nombre
    ORDER BY CantidadVendida DESC, p.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_ProductosConPocaExistencia (REP-12)

   Suma la existencia entre TODAS las bodegas del producto: la
   pantalla de compra decide reabastecer por producto, no por bodega
   (no hay ningún criterio de bodegas en este bloque), y un producto
   puede estar bajo el mínimo en total aunque una bodega puntual tenga
   de más. Sólo productos activos: uno desactivado no se va a
   reabastecer.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_ProductosConPocaExistencia', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_ProductosConPocaExistencia;
GO

CREATE PROCEDURE dbo.sp_Reportes_ProductosConPocaExistencia
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        p.ProductoID,
        p.Nombre AS Producto,
        p.ExistenciaMinima,
        ISNULL(SUM(e.ExistenciaActual), 0) AS ExistenciaTotal
    FROM dbo.Productos p
    LEFT JOIN dbo.ExistenciasProductos e ON e.ProductoID = p.ProductoID
    WHERE p.Estado = 1
    GROUP BY p.ProductoID, p.Nombre, p.ExistenciaMinima
    HAVING ISNULL(SUM(e.ExistenciaActual), 0) <= p.ExistenciaMinima
    ORDER BY ExistenciaTotal ASC, p.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_ProductosSinMovimiento (REP-13)

   "Sin movimiento" es no tener ninguna fila en `MovimientosInventario`
   dentro del rango (o nunca, si no se manda rango): ventas, compras,
   consumos de orden, ajustes y devoluciones pasan todos por esa tabla
   (§8 de la guía técnica), así que es la única fuente que puede
   decir "no se tocó". Sólo productos activos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_ProductosSinMovimiento', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_ProductosSinMovimiento;
GO

CREATE PROCEDURE dbo.sp_Reportes_ProductosSinMovimiento
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        p.ProductoID,
        p.Nombre AS Producto
    FROM dbo.Productos p
    WHERE p.Estado = 1
      AND NOT EXISTS (
          SELECT 1 FROM dbo.MovimientosInventario m
          WHERE m.ProductoID = p.ProductoID
            AND (@DesdeUtc IS NULL OR m.FechaHora >= @DesdeUtc)
            AND (@HastaUtc IS NULL OR m.FechaHora < @HastaUtc)
      )
    ORDER BY p.Nombre;
END;
GO

/* ============================================================
   #125 — REP-14 a REP-20: compras, ingresos, facturas pendientes,
   utilidad estimada y estado de órdenes
   ============================================================ */

/* ------------------------------------------------------------
   sp_Reportes_ComprasPorProveedor (REP-14)

   Excluye `Anulada` (mismo criterio que compras/ventas/facturas en
   todo este bloque).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_ComprasPorProveedor', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_ComprasPorProveedor;
GO

CREATE PROCEDURE dbo.sp_Reportes_ComprasPorProveedor
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        pr.ProveedorID,
        pr.RazonSocial AS Proveedor,
        COUNT(*) AS CantidadCompras,
        SUM(c.Total) AS TotalComprado
    FROM dbo.Compras c
    JOIN dbo.Proveedores pr ON pr.ProveedorID = c.ProveedorID
    JOIN dbo.EstadosCompras e ON e.EstadoCompraID = c.EstadoCompraID
    WHERE LOWER(e.Nombre) <> N'anulada'
      AND (@DesdeUtc IS NULL OR c.Fecha >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR c.Fecha < @HastaUtc)
    GROUP BY pr.ProveedorID, pr.RazonSocial
    ORDER BY TotalComprado DESC, pr.RazonSocial;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_IngresosPorServicios (REP-15)

   Ingreso facturado por servicios, excluyendo facturas `Anulada`
   (`Reembolsada` sí cuenta, mismo criterio que REP-07).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_IngresosPorServicios', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_IngresosPorServicios;
GO

CREATE PROCEDURE dbo.sp_Reportes_IngresosPorServicios
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        s.ServicioID,
        s.Nombre AS Servicio,
        SUM(dsf.Cantidad) AS CantidadFacturada,
        SUM(dsf.Cantidad * dsf.PrecioUnitario) AS TotalIngresos
    FROM dbo.DetalleServiciosXFacturas dsf
    JOIN dbo.Facturas f ON f.FacturaID = dsf.FacturaID
    JOIN dbo.Servicios s ON s.ServicioID = dsf.ServicioID
    JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
    WHERE LOWER(e.Nombre) <> N'anulada'
      AND (@DesdeUtc IS NULL OR f.FechaHora >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR f.FechaHora < @HastaUtc)
    GROUP BY s.ServicioID, s.Nombre
    ORDER BY TotalIngresos DESC, s.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_IngresosPorVentaDeProductos (REP-16)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_IngresosPorVentaDeProductos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_IngresosPorVentaDeProductos;
GO

CREATE PROCEDURE dbo.sp_Reportes_IngresosPorVentaDeProductos
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    SELECT
        p.ProductoID,
        p.Nombre AS Producto,
        SUM(dpf.Cantidad) AS CantidadFacturada,
        SUM(dpf.Cantidad * dpf.PrecioUnitario) AS TotalIngresos
    FROM dbo.DetalleProductosXFacturas dpf
    JOIN dbo.Facturas f ON f.FacturaID = dpf.FacturaID
    JOIN dbo.Productos p ON p.ProductoID = dpf.ProductoID
    JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
    WHERE LOWER(e.Nombre) <> N'anulada'
      AND (@DesdeUtc IS NULL OR f.FechaHora >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR f.FechaHora < @HastaUtc)
    GROUP BY p.ProductoID, p.Nombre
    ORDER BY TotalIngresos DESC, p.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_FacturasPendientesDePago (REP-17)

   Mismo criterio de "tiene saldo" que ya calcula `sp_Facturas_Listar`
   desde el #110: `SaldoPendiente > 0` y el estado no es `Anulada` ni
   `Reembolsada` (esas dos no admiten un pago pendiente real).

   Paginado desde el #135 (criterio 6): las facturas pendientes también
   crecen sin límite natural, a diferencia de un reporte agregado por
   categoría. `@TamanioPagina` por omisión sube a 200 (no 25, como en las
   grillas de pantalla): el panel (#127) usa este mismo procedimiento sólo
   para **contar** cuántas hay, y un tope de 25 le mentiría el conteo a
   cualquier taller con más de 25 facturas pendientes. Quien sí pagine de
   verdad (una futura pantalla del reporte) manda su propio `@TamanioPagina`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_FacturasPendientesDePago', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_FacturasPendientesDePago;
GO

CREATE PROCEDURE dbo.sp_Reportes_FacturasPendientesDePago
    @Pagina        INT         = 1,
    @TamanioPagina INT         = 200,
    @Orden         VARCHAR(30) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @Pagina IS NULL OR @Pagina < 1 SET @Pagina = 1;
    IF @TamanioPagina IS NULL OR @TamanioPagina < 1 SET @TamanioPagina = 200;
    IF @TamanioPagina > 500 SET @TamanioPagina = 500;

    SET @Orden = LOWER(NULLIF(LTRIM(RTRIM(ISNULL(@Orden, ''))), ''));

    SELECT
        f.FacturaID,
        f.CodigoFactura,
        f.FechaHora,
        c.Nombre AS Cliente,
        f.Total,
        f.SaldoPendiente,
        e.Nombre AS Estado,
        DATEDIFF(DAY, f.FechaHora, SYSUTCDATETIME()) AS DiasDesdeEmision,
        COUNT(*) OVER () AS TotalRegistros
    FROM dbo.Facturas f
    JOIN dbo.Clientes c ON c.ClienteID = f.ClienteID
    JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
    WHERE f.SaldoPendiente > 0
      AND LOWER(e.Nombre) NOT IN (N'anulada', N'reembolsada')
    ORDER BY
        CASE WHEN @Orden = 'fecha_desc' THEN f.FechaHora END DESC,
        CASE WHEN @Orden IS NULL OR @Orden NOT IN ('fecha_desc') THEN f.FechaHora END ASC,
        f.FacturaID ASC
    OFFSET (@Pagina - 1) * @TamanioPagina ROWS
    FETCH NEXT @TamanioPagina ROWS ONLY;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_UtilidadEstimadaPorProducto (REP-18)

   [esquema] docs/DUDAS-121-136.md, bloqueo (b): no existe costo
   histórico en ninguna tabla de detalle de venta/factura. La utilidad
   se estima contra el costo de la compra MÁS RECIENTE del producto
   (`DetallesCompras.CostoUnitario`, vía la última `Compras.Fecha` no
   anulada) — es una aproximación, no el costo real de cada operación,
   y así se lo llama en toda la respuesta ("estimada").

   Sin compra registrada para un producto, `CostoUnitarioEstimado` y
   `UtilidadEstimada` salen `NULL`: no hay con qué estimar, y devolver
   `0` habría escondido que falta el dato, no que la utilidad sea cero.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_UtilidadEstimadaPorProducto', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_UtilidadEstimadaPorProducto;
GO

CREATE PROCEDURE dbo.sp_Reportes_UtilidadEstimadaPorProducto
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    /* El costo de la compra más reciente NO anulada, por producto. */
    ;WITH UltimoCosto AS (
        SELECT
            dc.ProductoID,
            dc.CostoUnitario,
            ROW_NUMBER() OVER (PARTITION BY dc.ProductoID ORDER BY c.Fecha DESC, dc.DetalleCompraID DESC) AS Orden
        FROM dbo.DetallesCompras dc
        JOIN dbo.Compras c ON c.CompraID = dc.CompraID
        JOIN dbo.EstadosCompras ec ON ec.EstadoCompraID = c.EstadoCompraID
        WHERE LOWER(ec.Nombre) <> N'anulada'
    )
    SELECT
        p.ProductoID,
        p.Nombre AS Producto,
        SUM(dpf.Cantidad) AS CantidadFacturada,
        SUM(dpf.Cantidad * dpf.PrecioUnitario) AS TotalPrecioAplicado,
        uc.CostoUnitario AS CostoUnitarioEstimado,
        CASE WHEN uc.CostoUnitario IS NULL THEN NULL
             ELSE SUM(dpf.Cantidad * dpf.PrecioUnitario) - SUM(dpf.Cantidad) * uc.CostoUnitario
        END AS UtilidadEstimada
    FROM dbo.DetalleProductosXFacturas dpf
    JOIN dbo.Facturas f ON f.FacturaID = dpf.FacturaID
    JOIN dbo.Productos p ON p.ProductoID = dpf.ProductoID
    JOIN dbo.EstadosFacturas e ON e.EstadoFacturaID = f.EstadoFacturaID
    LEFT JOIN UltimoCosto uc ON uc.ProductoID = p.ProductoID AND uc.Orden = 1
    WHERE LOWER(e.Nombre) <> N'anulada'
      AND (@DesdeUtc IS NULL OR f.FechaHora >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR f.FechaHora < @HastaUtc)
    GROUP BY p.ProductoID, p.Nombre, uc.CostoUnitario
    ORDER BY UtilidadEstimada DESC, p.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_UtilidadEstimadaPorOrden (REP-19)

   Ingreso = mano de obra (`ServiciosXOrdenesTrabajo`) + repuestos
   (`RepuestosXOrdenTrabajo`), a los precios que quedaron en la orden
   (esos SÍ son históricos — es el criterio TRV-04 ya cumplido).

   Costo = horas × `CostoHora` de `EmpleadosXOrdenesTrabajo` (ese
   costo de mano de obra SÍ es histórico, columna propia) + repuestos
   consumidos al costo de compra MÁS RECIENTE del producto (igual
   aproximación que REP-18, mismo `[esquema]`: no hay costo histórico
   de repuesto por orden).

   Una orden sin ninguna actividad de mecánico con horas no tiene
   costo de mano de obra que sumar (queda en 0, no en NULL: la
   ausencia de actividad es un dato real, no una falta de información
   como el costo de producto).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_UtilidadEstimadaPorOrden', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_UtilidadEstimadaPorOrden;
GO

CREATE PROCEDURE dbo.sp_Reportes_UtilidadEstimadaPorOrden
    @Desde DATETIME2 = NULL,
    @Hasta DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
        ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
        ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2) END;

    ;WITH UltimoCosto AS (
        SELECT
            dc.ProductoID,
            dc.CostoUnitario,
            ROW_NUMBER() OVER (PARTITION BY dc.ProductoID ORDER BY c.Fecha DESC, dc.DetalleCompraID DESC) AS Orden
        FROM dbo.DetallesCompras dc
        JOIN dbo.Compras c ON c.CompraID = dc.CompraID
        JOIN dbo.EstadosCompras ec ON ec.EstadoCompraID = c.EstadoCompraID
        WHERE LOWER(ec.Nombre) <> N'anulada'
    )
    SELECT
        o.OrdenTrabajoID,
        o.CodigoOrdenTrabajo,
        IngresoManoObra = ISNULL((SELECT SUM(sxo.Cantidad * sxo.PrecioUnitario) FROM dbo.ServiciosXOrdenesTrabajo sxo WHERE sxo.OrdenTrabajoID = o.OrdenTrabajoID), 0),
        IngresoRepuestos = ISNULL((SELECT SUM(rxo.Cantidad * rxo.PrecioUnitario) FROM dbo.RepuestosXOrdenTrabajo rxo WHERE rxo.OrdenTrabajoID = o.OrdenTrabajoID), 0),
        /* Excluye la actividad Cancelada (mismo criterio que REP-03): una actividad cancelada no
           es costo de mano de obra que de verdad se pagó. */
        CostoManoObra = ISNULL((
            SELECT SUM(exo.HorasTrabajadas * exo.CostoHora)
            FROM dbo.EmpleadosXOrdenesTrabajo exo
            JOIN dbo.EstadosActividadesOrdenesTrabajo ea ON ea.EstadoActividadOrdenTrabajoID = exo.EstadoActividadOrdenTrabajoID
            WHERE exo.OrdenTrabajoID = o.OrdenTrabajoID AND LOWER(ea.Nombre) <> N'cancelada'
        ), 0),
        CostoRepuestosEstimado = (
            SELECT SUM(rxo.Cantidad * uc.CostoUnitario)
            FROM dbo.RepuestosXOrdenTrabajo rxo
            LEFT JOIN UltimoCosto uc ON uc.ProductoID = rxo.ProductoID AND uc.Orden = 1
            WHERE rxo.OrdenTrabajoID = o.OrdenTrabajoID
        ),
        /* NULL si algún repuesto de la orden no tiene ninguna compra registrada: no se puede
           afirmar una utilidad completa faltando ese costo. */
        TieneRepuestosSinCosto = CAST(CASE WHEN EXISTS (
            SELECT 1 FROM dbo.RepuestosXOrdenTrabajo rxo
            LEFT JOIN UltimoCosto uc ON uc.ProductoID = rxo.ProductoID AND uc.Orden = 1
            WHERE rxo.OrdenTrabajoID = o.OrdenTrabajoID AND uc.CostoUnitario IS NULL
        ) THEN 1 ELSE 0 END AS BIT)
    FROM dbo.OrdenesTrabajo o
    JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
    WHERE LOWER(eo.Nombre) <> N'cancelada'
      AND (@DesdeUtc IS NULL OR o.FechaApertura >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR o.FechaApertura < @HastaUtc)
    ORDER BY o.FechaApertura DESC;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_EstadoDeOrdenes (REP-20)

   Resumen por las tres categorías del criterio: "atrasada" con la
   misma definición exacta que ya usa `sp_OrdenesTrabajo_Listar`
   (`EstaAtrasada`), "finalizada" agrupa `Finalizada`/`Entregada`/
   `Facturada` (son estados terminales exitosos), y "pendiente" es
   todo lo demás que no está atrasado. `Cancelada` no es ninguna de
   las tres —no es un trabajo pendiente de nada— y se excluye.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_EstadoDeOrdenes', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_EstadoDeOrdenes;
GO

CREATE PROCEDURE dbo.sp_Reportes_EstadoDeOrdenes
AS
BEGIN
    SET NOCOUNT ON;

    ;WITH Categorizadas AS (
        SELECT
            o.OrdenTrabajoID,
            Categoria = CASE
                WHEN o.FechaEstimadaEntrega IS NOT NULL
                     AND o.FechaEstimadaEntrega < SYSUTCDATETIME()
                     AND LOWER(eo.Nombre) NOT IN (N'finalizada', N'facturada', N'entregada', N'cancelada')
                    THEN N'Atrasada'
                WHEN LOWER(eo.Nombre) IN (N'finalizada', N'facturada', N'entregada')
                    THEN N'Finalizada'
                ELSE N'Pendiente'
            END
        FROM dbo.OrdenesTrabajo o
        JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
        WHERE LOWER(eo.Nombre) <> N'cancelada'
    )
    SELECT Categoria, COUNT(*) AS Cantidad
    FROM Categorizadas
    GROUP BY Categoria
    ORDER BY CASE Categoria WHEN N'Atrasada' THEN 1 WHEN N'Pendiente' THEN 2 ELSE 3 END;
END;
GO

/* ------------------------------------------------------------
   sp_Reportes_VehiculosEnTaller (#291, PAN-02)

   "Vehículo en taller" = tiene una OrdenTrabajo en estado no terminal
   (no Cancelada/Entregada/Facturada) que todavía no tiene fila en
   EntregasVehiculos. Definición acordada en docs/DUDAS-289-292.md
   sección #291: cuenta desde que existe la orden (cotización aprobada),
   no desde la recepción -no hay vínculo Recepciones->Orden en el esquema.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_VehiculosEnTaller', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_VehiculosEnTaller;
GO

CREATE PROCEDURE dbo.sp_Reportes_VehiculosEnTaller
AS
BEGIN
    SET NOCOUNT ON;

    SELECT COUNT(DISTINCT o.VehiculoID) AS Cantidad
    FROM dbo.OrdenesTrabajo o
    LEFT JOIN dbo.EntregasVehiculos ev ON ev.OrdenTrabajoID = o.OrdenTrabajoID
    JOIN dbo.EstadosOrdenesTrabajo eo ON eo.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
    WHERE ev.EntregaVehiculoID IS NULL
      AND LOWER(eo.Nombre) NOT IN (N'cancelada', N'entregada', N'facturada');
END;
GO
