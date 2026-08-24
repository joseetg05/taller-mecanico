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
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Reportes_TrabajosPorPeriodo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Reportes_TrabajosPorPeriodo;
GO

CREATE PROCEDURE dbo.sp_Reportes_TrabajosPorPeriodo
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
    ORDER BY o.FechaApertura DESC;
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

   Una "visita" es una recepción: es el momento en que el vehículo
   entra de verdad al taller (§8 de la guía técnica, "el vehículo entra
   al taller"). Una cita no es una visita —puede no presentarse— y una
   orden de trabajo ya es consecuencia de una recepción, así que
   contarla también sería contar la misma visita dos veces.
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
    FROM dbo.Recepciones r
    JOIN dbo.Clientes c ON c.ClienteID = r.ClienteID
    WHERE (@DesdeUtc IS NULL OR r.FechaHoraIngreso >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR r.FechaHoraIngreso < @HastaUtc)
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
