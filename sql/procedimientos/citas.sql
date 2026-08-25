/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Procedimientos almacenados de `Citas` (#49 a #52)

   Toda escritura sobre `Citas` pasa por acá: la API no emite
   INSERT, UPDATE ni DELETE directos (RNF-004, criterio 6 de los
   cuatro tiquetes del módulo). Las lecturas también.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la
   misma base. No lleva `USE`.

   Códigos de error de negocio — el módulo estrena el rango 506xx,
   después de permisos (500xx), roles (501xx), usuarios (502xx),
   clientes (503xx), vehículos (504xx) y catálogos (505xx):
     50601  faltan campos obligatorios
     50602  la cita no existe
     50603  el cliente no existe o está inactivo
     50604  el vehículo no existe, está inactivo o no es del cliente
     50605  el servicio no existe o está inactivo
     50606  el empleado asignado no existe o no está activo
     50607  el estado de cita no existe
     50608  el mecánico ya tiene una cita en ese horario (#51)
     50609  transición de estado no permitida (#50)

   ============================================================
   EL CÓDIGO CONSECUTIVO (RF-074) — leer antes de copiar
   ============================================================

   `Citas.CodigoCita` es `varchar(20) NOT NULL` y **nadie lo
   generaba**: hasta este tiquete todo se identificaba por
   `IDENTITY`. Y no es sólo de acá —`OrdenesTrabajo.CodigoOrdenTrabajo`,
   `Facturas.CodigoFactura` y `Cotizaciones.CodigoCotizacion` tienen lo
   mismo—, así que **esta decisión se repite cinco veces** y conviene
   que las cinco la copien igual.

   Tres cosas que la hacen correcta:

   1. **Se genera en el procedimiento, no en la API.** Dos peticiones
      simultáneas que lean el último código y sumen uno en JavaScript
      producen el mismo número. Acá el `SELECT` del máximo va con
      `WITH (UPDLOCK, HOLDLOCK)` dentro de la transacción del
      `INSERT`, así que la segunda petición espera a la primera.
   2. **La base no impone la unicidad**: `Citas` tiene un solo
      índice, el de la clave primaria. Así que la garantía es del
      procedimiento y del candado, no de una restricción.
   3. **El formato sale de `ConfiguracionesGenerales.FormatoCodigos`
      si está configurado**, y del valor por omisión si no. Esa
      columna existe en el esquema y la tabla está **vacía** (0
      filas), así que hoy manda el valor por omisión: `CIT-<año>-<4
      dígitos>`, que entra en los 20 caracteres.

      El contador es **por año**: `CIT-2026-0001` arranca de nuevo en
      enero. Es lo que se espera de un consecutivo legible, y evita
      que el cuarto dígito se agote a los diez mil.
   ============================================================ */

/* ------------------------------------------------------------
   Semilla de `EstadosCitas`  (#49, criterio 4)

   `EstadosCitas` estaba en **cero filas**, y el criterio 4 exige
   que la cita nazca en `'Programada'`: sin esto el alta no se puede
   ni probar.

   Se siembran los **seis** que el #50 enumera, no sólo el que este
   tiquete necesita: el #50 los va a pedir todos y sembrar uno ahora
   obligaría a sembrar cinco después. `NOT EXISTS` por nombre, así
   que correrlo dos veces no duplica y respeta lo que ya esté.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_SembrarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_SembrarEstados;
GO

CREATE PROCEDURE dbo.sp_Citas_SembrarEstados
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.EstadosCitas (Codigo, Nombre, Estado)
    SELECT e.Codigo, e.Nombre, 1
    FROM (VALUES ('PROGRAMADA', 'Programada'), ('CONFIRMADA', 'Confirmada'), ('ATENDIDA', 'Atendida'),
                 ('CANCELADA', 'Cancelada'), ('REPROGRAMADA', 'Reprogramada'), ('AUSENTE', 'Cliente ausente')) AS e(Codigo, Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosCitas x WHERE LOWER(x.Nombre) = LOWER(e.Nombre));

    SELECT EstadoCitaID AS Id, Nombre, Estado FROM dbo.EstadosCitas ORDER BY EstadoCitaID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Citas_ValidarReferencias  (#49 a #52)

   Las cinco referencias de una cita. Existir **y estar activo**, con
   la regla que el #41 dejó escrita: nada inactivo se ofrece para
   operaciones nuevas.

   Y una regla que **ninguna llave foránea impone**: el vehículo
   tiene que ser **del cliente elegido**. El desplegable del criterio
   2 ya lo filtra, pero un POST directo podría mandar el vehículo de
   otro cliente y las dos FK serían válidas por separado. Es
   exactamente la misma clase de agujero que el par marca/modelo del
   #44.

   Es un procedimiento propio porque el #50 y el #52 lo necesitan
   igual en la edición y la reprogramación.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_ValidarReferencias', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_ValidarReferencias;
GO

CREATE PROCEDURE dbo.sp_Citas_ValidarReferencias
    @ClienteID          INT = NULL,
    @VehiculoID         INT = NULL,
    @ServicioID         INT = NULL,
    @EmpleadoAsignadoID INT = NULL,
    @EstadoCitaID       INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @ClienteID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID AND Estado = 1)
    BEGIN
        THROW 50603, 'El cliente no existe o está inactivo.', 1;
    END

    IF @VehiculoID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID AND Estado = 1)
    BEGIN
        THROW 50604, 'El vehículo no existe o está inactivo.', 1;
    END

    /* La regla que ninguna FK impone (regla de negocio 2 del criterio 2). */
    IF @VehiculoID IS NOT NULL AND @ClienteID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID AND ClienteID = @ClienteID)
    BEGIN
        THROW 50604, 'El vehículo seleccionado no pertenece al cliente elegido.', 1;
    END

    IF @ServicioID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Servicios WHERE ServicioID = @ServicioID AND Estado = 1)
    BEGIN
        THROW 50605, 'El servicio seleccionado no existe o está inactivo.', 1;
    END

    /*
     * `Empleados` no tiene `Estado` sino **`EstadoLaboral`**, que es la trampa que el #32 ya
     * encontró: el nombre no sigue la convención del resto del esquema.
     */
    IF @EmpleadoAsignadoID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoAsignadoID AND EstadoLaboral = 1)
    BEGIN
        THROW 50606, 'El empleado asignado no existe o no está activo.', 1;
    END

    IF @EstadoCitaID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.EstadosCitas WHERE EstadoCitaID = @EstadoCitaID)
    BEGIN
        THROW 50607, 'El estado de cita seleccionado no existe.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Citas_Listar  (#49 y #52)
   La lectura del módulo, con el mismo criterio que las otras: NULL
   devuelve la lista, un id devuelve esa fila, así hay un solo
   mapeo en el servicio.

   Devuelve **texto ya resuelto** —cliente, vehículo, servicio,
   mecánico y estado— con sus `JOIN`: seis nombres por fila que el
   front no tiene que ir a buscar.

   Los filtros opcionales son los que el #52 (agenda) necesita: por
   rango de fechas, por mecánico y por estado. Van acá y no en el
   front porque una agenda no se filtra trayendo el año completo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_Listar;
GO

CREATE PROCEDURE dbo.sp_Citas_Listar
    @CitaID       INT      = NULL,
    @Desde        DATETIME2 = NULL,
    @Hasta        DATETIME2 = NULL,
    @EmpleadoID   INT      = NULL,
    @EstadoCitaID INT      = NULL,
    @ClienteID    INT      = NULL,
    /*
     * #292 (RF-078/TRV-03): búsqueda, orden y paginación resueltos en la base, mismo molde de
     * `sp_Permisos_Listar`. El texto busca en las mismas columnas que ya usaba el buscador del
     * front (`codigo`, `clienteNombre`, `placa`, `servicio`, `empleadoNombre`, `estado`), así que no
     * es un parámetro sin uso real (criterio 3).
     *
     * El tope de `@TamanioPagina` es alto a propósito: la agenda (#52) sigue pidiendo el rango de
     * fechas completo sin paginar —lo acota el propio rango, no esto—, y sólo la pestaña de lista
     * pagina de verdad.
     */
    @Busqueda      VARCHAR(150) = NULL,
    @Pagina        INT          = 1,
    @TamanioPagina INT          = 25,
    @Orden         VARCHAR(30)  = NULL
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

    SELECT
        ci.CitaID,
        ci.CodigoCita,
        ci.ClienteID,
        cl.Nombre AS ClienteNombre,
        ci.VehiculoID,
        v.Placa,
        ma.Nombre AS Marca,
        mo.Nombre AS Modelo,
        ci.ServicioID,
        sv.Nombre AS Servicio,
        ci.EmpleadoAsignadoID,
        em.Nombre AS EmpleadoNombre,
        /*
         * Ya no es `Especialidad` (columna eliminada, fase 2 de la alineación con el esquema oficial):
         * el puesto del empleado, que ahora es un catálogo real (`PuestosEmpleados`).
         */
        pe.Nombre AS Puesto,
        ci.FechaHora,
        ci.DuracionEstimadaMin,
        ci.EstadoCitaID,
        ec.Nombre AS Estado,
        ci.Observaciones,
        COUNT(*) OVER () AS TotalRegistros
    FROM dbo.Citas ci
    INNER JOIN dbo.Clientes           cl ON cl.ClienteID        = ci.ClienteID
    INNER JOIN dbo.Vehiculos          v  ON v.VehiculoID        = ci.VehiculoID
    LEFT  JOIN dbo.MarcasVehiculos    ma ON ma.MarcaVehiculoID  = v.MarcaID
    LEFT  JOIN dbo.ModelosVehiculos   mo ON mo.ModeloVehiculoID = v.ModeloID
    LEFT  JOIN dbo.Servicios          sv ON sv.ServicioID       = ci.ServicioID
    LEFT  JOIN dbo.Empleados          em ON em.EmpleadoID       = ci.EmpleadoAsignadoID
    LEFT  JOIN dbo.PuestosEmpleados   pe ON pe.PuestoEmpleadoID = em.PuestoEmpleadoID
    LEFT  JOIN dbo.EstadosCitas       ec ON ec.EstadoCitaID     = ci.EstadoCitaID
    WHERE (@CitaID       IS NULL OR ci.CitaID             = @CitaID)
      AND (@Desde        IS NULL OR ci.FechaHora          >= @Desde)
      AND (@Hasta        IS NULL OR ci.FechaHora          <  @Hasta)
      AND (@EmpleadoID   IS NULL OR ci.EmpleadoAsignadoID = @EmpleadoID)
      AND (@EstadoCitaID IS NULL OR ci.EstadoCitaID       = @EstadoCitaID)
      AND (@ClienteID    IS NULL OR ci.ClienteID          = @ClienteID)
      AND (@Busqueda IS NULL
           OR ci.CodigoCita LIKE '%' + @Busqueda + '%'
           OR cl.Nombre     LIKE '%' + @Busqueda + '%'
           OR v.Placa       LIKE '%' + @Busqueda + '%'
           OR sv.Nombre     LIKE '%' + @Busqueda + '%'
           OR em.Nombre     LIKE '%' + @Busqueda + '%'
           OR ec.Nombre     LIKE '%' + @Busqueda + '%')
    ORDER BY
        CASE WHEN @Orden = 'fecha'         THEN ci.FechaHora END ASC,
        CASE WHEN @Orden = 'fecha_desc'    THEN ci.FechaHora END DESC,
        CASE WHEN @Orden = 'cliente'       THEN cl.Nombre END ASC,
        CASE WHEN @Orden = 'cliente_desc'  THEN cl.Nombre END DESC,
        CASE WHEN @Orden = 'estado'        THEN ec.Nombre END ASC,
        CASE WHEN @Orden = 'estado_desc'   THEN ec.Nombre END DESC,
        CASE WHEN @Orden IS NULL OR @Orden NOT IN ('fecha','fecha_desc','cliente','cliente_desc','estado','estado_desc')
             THEN ci.FechaHora END ASC,
        ci.CitaID ASC
    OFFSET (@Pagina - 1) * @TamanioPagina ROWS
    FETCH NEXT @TamanioPagina ROWS ONLY;
END;
GO

/* ------------------------------------------------------------
   sp_Citas_Insertar  (#49, criterios 4 y 6)

   Genera el código consecutivo, valida, inserta y devuelve la fila
   creada con su texto resuelto.

   **Todo dentro de una transacción**, y el máximo se lee con
   `WITH (UPDLOCK, HOLDLOCK)`: es lo que impide que dos altas
   simultáneas saquen el mismo `CodigoCita`. Ver el bloque del
   encabezado.

   El estado **no es parámetro**: el criterio 4 dice que la cita nace
   en `'Programada'` y punto. Dejarlo elegir sería un segundo camino
   para algo que el criterio fija, y el #50 es el que lo cambia.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_Insertar;
GO

CREATE PROCEDURE dbo.sp_Citas_Insertar
    @ClienteID           INT,
    @VehiculoID          INT,
    @ServicioID          INT,
    @EmpleadoAsignadoID  INT,
    @FechaHora           DATETIME2,
    @DuracionEstimadaMin INT          = NULL,
    @Observaciones       VARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Observaciones = NULLIF(LTRIM(RTRIM(ISNULL(@Observaciones, ''))), '');

    /* Criterio 3: cliente, vehículo, fecha y hora, y servicio. */
    IF @ClienteID IS NULL OR @VehiculoID IS NULL OR @ServicioID IS NULL OR @FechaHora IS NULL
       OR @EmpleadoAsignadoID IS NULL
    BEGIN
        THROW 50601, 'Debe completar los campos obligatorios.', 1;
    END

    /* Criterio 4: el estado inicial lo fija el criterio, no el llamador. */
    DECLARE @EstadoProgramada INT =
        (SELECT TOP 1 EstadoCitaID FROM dbo.EstadosCitas WHERE LOWER(Nombre) = 'programada' ORDER BY EstadoCitaID);

    IF @EstadoProgramada IS NULL
    BEGIN
        /*
         * Si falta el estado, el problema es de instalación y no del usuario: hay que correr
         * `sp_Citas_SembrarEstados`. Se dice, en vez de fallar con una FK incomprensible.
         */
        THROW 50607, 'Falta el estado ''Programada'' en el catálogo. Ejecute sp_Citas_SembrarEstados.', 1;
    END

    EXEC dbo.sp_Citas_ValidarReferencias
        @ClienteID = @ClienteID, @VehiculoID = @VehiculoID, @ServicioID = @ServicioID,
        @EmpleadoAsignadoID = @EmpleadoAsignadoID, @EstadoCitaID = @EstadoProgramada;

    /*
     * Criterio 1 del #51: «cuando se **guarda** o reprograma». El #49 dejó el alta sin esta
     * validación —era del #51— y acá se agrega: sin esto se puede crear una cita encima de
     * otra del mismo mecánico y el criterio 4 (la regla en el servidor) quedaría a medias
     * justo en la operación más común.
     */
    EXEC dbo.sp_Citas_ValidarDisponibilidad
        @EmpleadoAsignadoID = @EmpleadoAsignadoID, @FechaHora = @FechaHora,
        @DuracionEstimadaMin = @DuracionEstimadaMin, @CitaID = NULL;

    BEGIN TRANSACTION;

    /*
     * El consecutivo, centralizado desde el #133 en `sp_Consecutivos_Generar`
     * (sql/procedimientos/transversales.sql): mismo mecanismo MAX+1 con
     * `UPDLOCK, HOLDLOCK` que había acá, ahora en un solo lugar.
     */
    DECLARE @Codigo VARCHAR(20);
    EXEC dbo.sp_Consecutivos_Generar @TipoDocumento = 'CITA', @Fecha = @FechaHora, @Codigo = @Codigo OUTPUT;

    INSERT INTO dbo.Citas
        (CodigoCita, ClienteID, VehiculoID, ServicioID, EmpleadoAsignadoID, FechaHora,
         DuracionEstimadaMin, EstadoCitaID, Observaciones)
    VALUES
        (@Codigo, @ClienteID, @VehiculoID, @ServicioID, @EmpleadoAsignadoID, @FechaHora,
         @DuracionEstimadaMin, @EstadoProgramada, @Observaciones);

    DECLARE @CitaID INT = CAST(SCOPE_IDENTITY() AS INT);

    COMMIT TRANSACTION;

    EXEC dbo.sp_Citas_Listar @CitaID = @CitaID;
END;
GO

/* ------------------------------------------------------------
   Semilla de servicios y mecánicos  (#49, §2.b)

   Los otros dos bloqueos que impedían insertar una sola cita:

     Servicios  0 filas   ← `ServicioID` es NOT NULL
     Empleados  1 fila    ← y era el Administrador, sin Especialidad

   **Ninguno de los dos es un catálogo de este módulo.** `Servicios`
   es de negocio y su administración no tiene tiquete en esta fase;
   `Empleados` es del #32. Se siembra lo mínimo para que el módulo
   arranque usable —y para que el **#51** tenga mecánicos con los que
   probar solapamientos, que sin ellos no puede—, y queda anotado que
   la administración es de otro lado.

   `NOT EXISTS` por código y por identificación: correrlo dos veces no
   duplica, y si alguien ya cargó sus servicios los respeta.

   `Servicios` arrastra `CategoriaServicioID` e `ImpuestoID`, que
   también estaban vacíos: se siembra uno de cada.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_SembrarServiciosYMecanicos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_SembrarServiciosYMecanicos;
GO

CREATE PROCEDURE dbo.sp_Citas_SembrarServiciosYMecanicos
AS
BEGIN
    SET NOCOUNT ON;

    /* El impuesto y la categoría que `Servicios` exige. */
    INSERT INTO dbo.Impuestos (Nombre, Porcentaje, Estado)
    SELECT 'IVA', 13, 1
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Impuestos WHERE LOWER(Nombre) = 'iva');

    INSERT INTO dbo.CategoriasServicios (Nombre, Estado)
    SELECT c.Nombre, 1
    FROM (VALUES ('Mantenimiento'), ('Reparación'), ('Diagnóstico'), ('Enderezado y pintura')) AS c(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.CategoriasServicios x WHERE LOWER(x.Nombre) = LOWER(c.Nombre));

    DECLARE @Impuesto INT = (SELECT TOP 1 ImpuestoID FROM dbo.Impuestos WHERE LOWER(Nombre) = 'iva' ORDER BY ImpuestoID);

    INSERT INTO dbo.Servicios (CodigoInterno, Nombre, Descripcion, CategoriaServicioID, PrecioBase, ImpuestoID, Estado)
    SELECT s.Codigo, s.Nombre, s.Descripcion, cs.CategoriaServicioID, s.Precio, @Impuesto, 1
    FROM (VALUES
            ('SRV-001', 'Cambio de aceite y filtro', 'Aceite, filtro de aceite y revisión de niveles.', 'Mantenimiento',        25000),
            ('SRV-002', 'Alineado y balanceo',       'Alineación de dirección y balanceo de las cuatro ruedas.', 'Mantenimiento', 30000),
            ('SRV-003', 'Revisión de frenos',        'Pastillas, discos y purga del sistema.',        'Reparación',           45000),
            ('SRV-004', 'Diagnóstico por escáner',   'Lectura de códigos y reporte.',                 'Diagnóstico',          20000),
            ('SRV-005', 'Cambio de batería',         'Retiro, instalación y prueba de carga.',        'Reparación',           15000),
            ('SRV-006', 'Mantenimiento preventivo',  'Revisión de 30 puntos.',                        'Mantenimiento',        55000)
         ) AS s(Codigo, Nombre, Descripcion, Categoria, Precio)
    INNER JOIN dbo.CategoriasServicios cs ON LOWER(cs.Nombre) = LOWER(s.Categoria)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Servicios x WHERE x.CodigoInterno = s.Codigo);

    /*
     * Los mecánicos. `Empleados` usa **`EstadoLaboral`** y no `Estado`: es la trampa que el
     * #32 ya encontró, y el nombre no sigue la convención del resto del esquema.
     *
     * `PuestoEmpleadoID` reemplaza a `Especialidad` (columna eliminada, fase 2 de la alineación con el
     * esquema oficial): «es mecánico» ahora significa «su puesto es uno de los tres códigos de
     * mecánico del catálogo `PuestosEmpleados`», no «tiene un texto libre en Especialidad».
     */
    DECLARE @PuestoMecanicoGeneral INT = (SELECT PuestoEmpleadoID FROM dbo.PuestosEmpleados WHERE Codigo = 'MECANICO_GENERAL');
    DECLARE @PuestoTecnicoElectrico INT = (SELECT PuestoEmpleadoID FROM dbo.PuestosEmpleados WHERE Codigo = 'TECNICO_ELECTRICO');

    INSERT INTO dbo.Empleados (Identificacion, Nombre, Telefono, Correo, FechaContratacion, PuestoEmpleadoID, EstadoLaboral)
    SELECT e.Identificacion, e.Nombre, e.Telefono, e.Correo, e.Ingreso, e.PuestoEmpleadoID, 1
    FROM (VALUES
            ('301110111', 'Luis Mora',      '88110011', 'luis.mora@taller.cr',      CAST('2024-02-01' AS DATE), @PuestoMecanicoGeneral),
            ('302220222', 'Ana Solís',      '88220022', 'ana.solis@taller.cr',      CAST('2024-06-15' AS DATE), @PuestoMecanicoGeneral),
            ('303330333', 'Carlos Jiménez', '88330033', 'carlos.jimenez@taller.cr', CAST('2025-01-20' AS DATE), @PuestoTecnicoElectrico)
         ) AS e(Identificacion, Nombre, Telefono, Correo, Ingreso, PuestoEmpleadoID)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Empleados x WHERE x.Identificacion = e.Identificacion);

    SELECT
        Servicios = (SELECT COUNT(*) FROM dbo.Servicios),
        Mecanicos = (SELECT COUNT(*) FROM dbo.Empleados e
                     INNER JOIN dbo.PuestosEmpleados pe ON pe.PuestoEmpleadoID = e.PuestoEmpleadoID
                     WHERE pe.Codigo IN ('MECANICO_GENERAL', 'MECANICO_ESPECIALISTA', 'TECNICO_ELECTRICO')
                       AND e.EstadoLaboral = 1),
        Estados   = (SELECT COUNT(*) FROM dbo.EstadosCitas);
END;
GO

/* ------------------------------------------------------------
   sp_Citas_ListarCatalogos  (#49, criterio 1)

   Los desplegables del diálogo en **una sola llamada**: servicios,
   mecánicos y estados. Tres recordsets no llegan a la API —`query()`
   entrega sólo el primero—, así que van como tres columnas JSON.

   **Clientes y vehículos no están acá**: ya los sirven sus propios
   módulos, y el criterio 2 necesita pedir los vehículos **después**
   de elegir el cliente (`GET /vehiculos?clienteId=`). Duplicarlos
   sería tener dos listas de clientes que se desincronizan.

   Sólo los **activos**, más el ya asignado al editar (#50): la regla
   `activos ∪ { el ya asignado }` que el #41 dejó escrita.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_ListarCatalogos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_ListarCatalogos;
GO

CREATE PROCEDURE dbo.sp_Citas_ListarCatalogos
    /** La cita que se está editando, para no perder sus valores desactivados. */
    @CitaID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Servicio INT, @Empleado INT, @Estado INT;

    SELECT @Servicio = ServicioID, @Empleado = EmpleadoAsignadoID, @Estado = EstadoCitaID
    FROM dbo.Citas
    WHERE CitaID = @CitaID;

    SELECT
        Servicios = ISNULL((
            SELECT sv.ServicioID AS id, sv.Nombre AS nombre, sv.PrecioBase AS precioBase, sv.Estado AS activo
            FROM dbo.Servicios sv
            WHERE sv.Estado = 1 OR sv.ServicioID = @Servicio
            ORDER BY sv.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        /*
         * «Mecánico o área asignada» (criterio 1). Se ofrecen los empleados cuyo **puesto** es uno de
         * los tres códigos de mecánico del catálogo oficial (`PuestosEmpleados`): un cajero no es a
         * quien se le asigna una cita. Ya no se mira `Especialidad` (columna eliminada, fase 2 de la
         * alineación con el esquema oficial). Si no hubiera ninguno, se ofrecen todos los activos antes
         * que dejar el desplegable vacío.
         */
        Mecanicos = ISNULL((
            SELECT em.EmpleadoID AS id, em.Nombre AS nombre, pe.Nombre AS puesto,
                   em.EstadoLaboral AS activo
            FROM dbo.Empleados em
            INNER JOIN dbo.PuestosEmpleados pe ON pe.PuestoEmpleadoID = em.PuestoEmpleadoID
            WHERE (em.EstadoLaboral = 1 AND (pe.Codigo IN ('MECANICO_GENERAL', 'MECANICO_ESPECIALISTA', 'TECNICO_ELECTRICO')
                   OR NOT EXISTS (
                       SELECT 1 FROM dbo.Empleados x
                       INNER JOIN dbo.PuestosEmpleados px ON px.PuestoEmpleadoID = x.PuestoEmpleadoID
                       WHERE px.Codigo IN ('MECANICO_GENERAL', 'MECANICO_ESPECIALISTA', 'TECNICO_ELECTRICO') AND x.EstadoLaboral = 1
                   )))
               OR em.EmpleadoID = @Empleado
            ORDER BY em.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        Estados = ISNULL((
            SELECT ec.EstadoCitaID AS id, ec.Nombre AS nombre, ec.Estado AS activo
            FROM dbo.EstadosCitas ec
            WHERE ec.Estado = 1 OR ec.EstadoCitaID = @Estado
            ORDER BY ec.EstadoCitaID ASC
            FOR JSON PATH
        ), '[]');
END;
GO

/* ============================================================
   LA MÁQUINA DE ESTADOS (#50) — molde para el #56, #57, #62 y #65
   ============================================================

   §2.a del #50 daba dos caminos: implementar **sólo** la regla del
   criterio 4 (no reprogramar una cita atendida o cancelada), o una
   tabla de transiciones válidas que convierta ese criterio en un
   caso de una regla general.

   Se eligió **la tabla**, chica, y vale explicar por qué: el issue
   prohíbe una transición, pero deja sin responder las que un usuario
   va a intentar igual —¿confirmar una cita cancelada? ¿atender una
   en la que el cliente no vino? ¿cancelar una ya atendida?—. Con
   sólo la regla del criterio 4, las tres pasan.

   Y sobre todo: **el #56, el #57, el #62 y el #65 son máquinas de
   estados también**. Que este archivo tenga el molde ahorra cuatro
   discusiones.

   La regla vive acá y **no en el front**: esconder un botón no
   impide un `PATCH` a mano. Es la lección del #33 y del #36.

   Las transiciones permitidas, por nombre y no por id —los ids
   dependen de en qué orden se sembró el catálogo—:

     Programada      -> Confirmada, Cancelada, Reprogramada,
                        Cliente ausente, Atendida
     Confirmada      -> Atendida, Cancelada, Reprogramada,
                        Cliente ausente
     Reprogramada    -> Confirmada, Cancelada, Reprogramada,
                        Cliente ausente, Atendida
     Cliente ausente -> Reprogramada, Cancelada
     Atendida        -> (ninguna: es terminal)
     Cancelada       -> (ninguna: es terminal)

   Dos decisiones dentro de la tabla:

   - **`Atendida` y `Cancelada` son terminales.** El criterio 4 lo
     dice para reprogramar; extenderlo a todo es lo conservador: una
     cita atendida no vuelve atrás, y una cancelada se reemplaza por
     otra nueva, no se resucita.
   - **`Cliente ausente` no es terminal.** El cliente no vino, pero
     puede volver a agendar: se permite reprogramar y cancelar. Si se
     tratara como terminal, la recepcionista tendría que crear una
     cita nueva y perdería la relación con la original.

   El mismo estado a sí mismo se permite en silencio (no es un
   cambio), salvo desde un terminal.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Citas_ValidarTransicion  (#50, criterios 1 y 4)

   Devuelve sin más si la transición es válida, y lanza el 50609 si
   no. Los mensajes son distintos según el caso porque el criterio 4
   pide **su** literal exacto para el suyo:

     'No se puede reprogramar una cita atendida o cancelada.'

   y para el resto un texto que diga qué pasó.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_ValidarTransicion', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_ValidarTransicion;
GO

CREATE PROCEDURE dbo.sp_Citas_ValidarTransicion
    @EstadoActual VARCHAR(50),
    @EstadoNuevo  VARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Actual VARCHAR(50) = LOWER(LTRIM(RTRIM(ISNULL(@EstadoActual, ''))));
    DECLARE @Nuevo  VARCHAR(50) = LOWER(LTRIM(RTRIM(ISNULL(@EstadoNuevo, ''))));

    /* El mismo estado no es un cambio. Salvo desde un terminal, que ni eso admite. */
    IF @Actual = @Nuevo AND @Actual NOT IN ('atendida', 'cancelada')
    BEGIN
        RETURN;
    END

    /*
     * El literal del criterio 4, exacto, para su caso: reprogramar desde un terminal. Va
     * primero porque es el que el criterio pide palabra por palabra.
     */
    IF @Nuevo = 'reprogramada' AND @Actual IN ('atendida', 'cancelada')
    BEGIN
        THROW 50609, 'No se puede reprogramar una cita atendida o cancelada.', 1;
    END

    /* El resto de las salidas desde un terminal. */
    IF @Actual IN ('atendida', 'cancelada')
    BEGIN
        THROW 50609, 'Una cita atendida o cancelada no admite más cambios de estado.', 1;
    END

    DECLARE @Permitida BIT = 0;

    IF @Actual = 'programada'      AND @Nuevo IN ('confirmada', 'cancelada', 'reprogramada', 'cliente ausente', 'atendida') SET @Permitida = 1;
    IF @Actual = 'confirmada'      AND @Nuevo IN ('atendida', 'cancelada', 'reprogramada', 'cliente ausente')               SET @Permitida = 1;
    IF @Actual = 'reprogramada'    AND @Nuevo IN ('confirmada', 'cancelada', 'reprogramada', 'cliente ausente', 'atendida') SET @Permitida = 1;
    IF @Actual = 'cliente ausente' AND @Nuevo IN ('reprogramada', 'cancelada')                                              SET @Permitida = 1;

    IF @Permitida = 0
    BEGIN
        DECLARE @Mensaje VARCHAR(300) =
            CONCAT('No se puede pasar una cita de ''', @EstadoActual, ''' a ''', @EstadoNuevo, '''.');

        THROW 50609, @Mensaje, 1;
    END
END;
GO

/* ============================================================
   DISPONIBILIDAD DEL MECÁNICO (#51)
   ============================================================

   El #50 necesitaba esto para su criterio 2 y lo dejó en su versión
   mínima. **Este tiquete es el dueño** y lo reescribe con la forma
   que su §2.b pide, que no es la obvia.

   **No devuelve un sí/no: devuelve las citas que se solapan.** El
   criterio 2 no pide sólo rechazar, pide **indicar con cuál choca**,
   así que un `BIT` no alcanza. Por eso hay dos procedimientos:

     sp_Citas_ListarConflictos      — las filas en conflicto (0..n)
     sp_Citas_ValidarDisponibilidad — las consulta y lanza el 50608

   El primero sirve además para que la pantalla pueda **avisar antes
   de guardar**, que es comodidad; el segundo es la regla, y el
   criterio 4 es explícito: la validación va **en el servidor**, no
   sólo en el navegador. La prueba de aceptación de este tiquete es
   un `curl`, no un clic.

   Cinco decisiones, todas medidas:

   1. **Solapamiento con intervalos abiertos.** Dos citas se pisan si
      `inicioA < finB AND inicioB < finA`. Una que termina 10:00 y
      otra que empieza 10:00 **no** se solapan — el borde importa y
      es el error clásico de esta comparación.
   2. **`ISNULL(DuracionEstimadaMin, 60)`.** El #49 hizo la duración
      obligatoria en el DTO, pero **las filas viejas o cargadas a
      mano pueden tener nulos** y sin esto no habría rango que
      comparar. §2.a recomendaba las dos cosas juntas, y así está.
   3. **Los estados que no ocupan se comparan por NOMBRE, no por id.**
      Los ids salen del catálogo que siembra el #49 y dependen de en
      qué orden se sembró.
   4. **`'Reprogramada' SÍ ocupa.`** §2.c dejaba la pregunta abierta y
      la respuesta depende de cómo el #50 la implementó: **el #50
      actualiza `FechaHora` en la misma fila**, así que una cita
      reprogramada está en su horario **nuevo** y ese horario está
      ocupado de verdad. Si el #50 hubiera creado una cita nueva, la
      vieja no debería ocupar.
   5. **`@CitaID` excluye a la propia cita.** Al reprogramar, la cita
      ya está en la base y se solaparía consigo misma. Es el mismo
      patrón de «excluir al propio registro» de las unicidades del
      #32, #40 y #44.

   Lo que **no** valida, y el criterio 5 lo reconoce: **no hay tabla
   de espacios ni áreas de trabajo en el esquema** —verificado—, así
   que la disponibilidad cubre sólo al mecánico. Queda pendiente hasta
   que esa tabla exista.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Citas_ListarConflictos  (#51, criterios 1 a 3)

   Las citas del mecánico que se solapan con el rango dado. Devuelve
   filas, no un bit: el criterio 2 pide saber **con cuál** choca.

   Cero filas significa que el horario está libre.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_ListarConflictos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_ListarConflictos;
GO

CREATE PROCEDURE dbo.sp_Citas_ListarConflictos
    @EmpleadoAsignadoID  INT,
    @FechaHora           DATETIME2,
    @DuracionEstimadaMin INT = NULL,
    /** La cita que se está reprogramando, para que no choque consigo misma. */
    @CitaID              INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @EmpleadoAsignadoID IS NULL OR @FechaHora IS NULL
    BEGIN
        /* Sin mecánico o sin fecha no hay nada que validar: se devuelve vacío. */
        SELECT TOP 0 CitaID = 0, CodigoCita = CAST('' AS VARCHAR(20)), FechaHora = @FechaHora,
                     DuracionEstimadaMin = 0, Estado = CAST('' AS VARCHAR(50)),
                     ClienteNombre = CAST('' AS VARCHAR(150)), Placa = CAST('' AS VARCHAR(20));
        RETURN;
    END

    DECLARE @Duracion INT = ISNULL(NULLIF(@DuracionEstimadaMin, 0), 60);
    DECLARE @Fin DATETIME2 = DATEADD(MINUTE, @Duracion, @FechaHora);

    SELECT
        ci.CitaID,
        ci.CodigoCita,
        ci.FechaHora,
        DuracionEstimadaMin = ISNULL(ci.DuracionEstimadaMin, 60),
        Estado = ec.Nombre,
        ClienteNombre = cl.Nombre,
        v.Placa
    FROM dbo.Citas ci
    INNER JOIN dbo.EstadosCitas ec ON ec.EstadoCitaID = ci.EstadoCitaID
    INNER JOIN dbo.Clientes     cl ON cl.ClienteID    = ci.ClienteID
    INNER JOIN dbo.Vehiculos    v  ON v.VehiculoID    = ci.VehiculoID
    WHERE ci.EmpleadoAsignadoID = @EmpleadoAsignadoID
      AND (@CitaID IS NULL OR ci.CitaID <> @CitaID)
      /*
       * Criterio 3: 'Cancelada' y 'Cliente ausente' no ocupan. Por **nombre**, porque los ids
       * dependen de en qué orden se sembró el catálogo.
       *
       * 'Reprogramada' sí ocupa: el #50 mueve `FechaHora` en la misma fila, así que su horario
       * es el nuevo y está ocupado de verdad.
       */
      AND LOWER(ec.Nombre) NOT IN ('cancelada', 'cliente ausente')
      /* Intervalos abiertos: dos citas pegadas no se pisan. */
      AND ci.FechaHora < @Fin
      AND DATEADD(MINUTE, ISNULL(ci.DuracionEstimadaMin, 60), ci.FechaHora) > @FechaHora
    ORDER BY ci.FechaHora ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Citas_ValidarDisponibilidad  (#51, criterio 6)

   La regla. Consulta los conflictos y lanza el 50608 si hay alguno.

   El mensaje lleva **el literal exacto del criterio 2 primero y
   completo** —`'El mecánico ya tiene una cita asignada en ese
   horario.'`— y el detalle de con cuál choca después. El criterio
   pide ese texto, así que el detalle va **además**, no en lugar de:
   quien busque el literal lo encuentra, y quien lea el mensaje sabe
   qué cita mirar.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_ValidarDisponibilidad', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_ValidarDisponibilidad;
GO

CREATE PROCEDURE dbo.sp_Citas_ValidarDisponibilidad
    @EmpleadoAsignadoID  INT,
    @FechaHora           DATETIME2,
    @DuracionEstimadaMin INT = NULL,
    @CitaID              INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @EmpleadoAsignadoID IS NULL OR @FechaHora IS NULL
    BEGIN
        RETURN;
    END

    DECLARE @Duracion INT = ISNULL(NULLIF(@DuracionEstimadaMin, 0), 60);
    DECLARE @Fin DATETIME2 = DATEADD(MINUTE, @Duracion, @FechaHora);

    /*
     * La misma consulta que `sp_Citas_ListarConflictos`, resumida al primer conflicto. No se
     * llama al otro procedimiento porque `EXEC` devolvería su recordset al cliente en vez de
     * dejarlo en una variable — y esta validación se llama **desde dentro** de
     * `sp_Citas_Insertar` y `sp_Citas_Actualizar`, cuyo recordset es la fila creada.
     *
     * Es la única duplicación del archivo y está acá a propósito: la alternativa era una tabla
     * temporal por cada alta.
     */
    DECLARE @Choque VARCHAR(300) =
        /*
         * Las horas del mensaje van en **hora del taller**, no en la que guarda la columna.
         *
         * `FechaHora` se guarda en UTC —el contenedor de la base corre en UTC y el front manda
         * `toISOString()`—, así que formatearla cruda daba un mensaje que se contradecía con la
         * pantalla: la agenda mostraba la cita a las 14:00 y el aviso decía «de 20:00 a 21:00».
         * `AT TIME ZONE` hace la conversión sin aritmética de offsets a mano; Costa Rica no tiene
         * horario de verano, así que `Central America Standard Time` es exacto todo el año.
         */
        (SELECT TOP 1 CONCAT('Choca con ', ci.CodigoCita, ' (', cl.Nombre, ', ', v.Placa, ') del ',
                             FORMAT(ci.FechaHora AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time', 'dd/MM/yyyy'), ' de ',
                             FORMAT(ci.FechaHora AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time', 'HH:mm'), ' a ',
                             FORMAT(DATEADD(MINUTE, ISNULL(ci.DuracionEstimadaMin, 60), ci.FechaHora) AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time', 'HH:mm'), '.')
         FROM dbo.Citas ci
         INNER JOIN dbo.EstadosCitas ec ON ec.EstadoCitaID = ci.EstadoCitaID
         INNER JOIN dbo.Clientes     cl ON cl.ClienteID    = ci.ClienteID
         INNER JOIN dbo.Vehiculos    v  ON v.VehiculoID    = ci.VehiculoID
         WHERE ci.EmpleadoAsignadoID = @EmpleadoAsignadoID
           AND (@CitaID IS NULL OR ci.CitaID <> @CitaID)
           AND LOWER(ec.Nombre) NOT IN ('cancelada', 'cliente ausente')
           AND ci.FechaHora < @Fin
           AND DATEADD(MINUTE, ISNULL(ci.DuracionEstimadaMin, 60), ci.FechaHora) > @FechaHora
         ORDER BY ci.FechaHora ASC);

    IF @Choque IS NOT NULL
    BEGIN
        /* El literal del criterio 2 primero y completo; el detalle después. */
        DECLARE @Mensaje VARCHAR(400) =
            CONCAT('El mecánico ya tiene una cita asignada en ese horario. ', @Choque);

        THROW 50608, @Mensaje, 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Citas_Actualizar  (#50, criterios 2 y 6)

   Los datos de la cita, con parámetros en NULL que dejan la columna
   como está. Sirve la edición general **y la reprogramación**, que es
   un cambio de fecha con su propia regla.

   `@EstadoCitaID` NO es parámetro: el estado tiene un solo camino,
   `sp_Citas_CambiarEstado`. Es la decisión que el #36 tomó en roles y
   que todos los módulos copiaron desde entonces.

   Revalida lo que corresponde: las referencias que cambien, el par
   cliente/vehículo completo —si sólo viaja uno, se compara contra el
   que queda en la fila— y **la disponibilidad del mecánico** cuando
   se mueve la fecha o se cambia de mecánico.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Citas_Actualizar
    @CitaID              INT,
    @ClienteID           INT          = NULL,
    @VehiculoID          INT          = NULL,
    @ServicioID          INT          = NULL,
    @EmpleadoAsignadoID  INT          = NULL,
    @FechaHora           DATETIME2    = NULL,
    @DuracionEstimadaMin INT          = NULL,
    @Observaciones       VARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Citas WHERE CitaID = @CitaID)
    BEGIN
        THROW 50602, 'La cita no existe.', 1;
    END

    /* Lo que quede después del UPDATE: es contra eso que hay que validar. */
    DECLARE @ClienteFinal INT, @VehiculoFinal INT, @EmpleadoFinal INT, @FechaFinal DATETIME2, @DuracionFinal INT;

    SELECT @ClienteFinal  = ISNULL(@ClienteID, ClienteID),
           @VehiculoFinal = ISNULL(@VehiculoID, VehiculoID),
           @EmpleadoFinal = ISNULL(@EmpleadoAsignadoID, EmpleadoAsignadoID),
           @FechaFinal    = ISNULL(@FechaHora, FechaHora),
           @DuracionFinal = ISNULL(@DuracionEstimadaMin, DuracionEstimadaMin)
    FROM dbo.Citas
    WHERE CitaID = @CitaID;

    /*
     * El par cliente/vehículo se valida **completo**: si sólo viaja el cliente, el vehículo a
     * comparar es el que ya está en la fila. Sin esto, cambiar de cliente sin cambiar de
     * vehículo dejaría la cita con el auto de otra persona y ninguna FK lo notaría.
     */
    EXEC dbo.sp_Citas_ValidarReferencias
        @ClienteID = @ClienteFinal, @VehiculoID = @VehiculoFinal, @ServicioID = @ServicioID,
        @EmpleadoAsignadoID = @EmpleadoAsignadoID;

    /* Criterio 2: la disponibilidad, sólo si se movió la fecha, la duración o el mecánico. */
    IF @FechaHora IS NOT NULL OR @EmpleadoAsignadoID IS NOT NULL OR @DuracionEstimadaMin IS NOT NULL
    BEGIN
        EXEC dbo.sp_Citas_ValidarDisponibilidad
            @EmpleadoAsignadoID = @EmpleadoFinal, @FechaHora = @FechaFinal,
            @DuracionEstimadaMin = @DuracionFinal, @CitaID = @CitaID;
    END

    UPDATE dbo.Citas
    SET ClienteID           = ISNULL(@ClienteID, ClienteID),
        VehiculoID          = ISNULL(@VehiculoID, VehiculoID),
        ServicioID          = ISNULL(@ServicioID, ServicioID),
        EmpleadoAsignadoID  = ISNULL(@EmpleadoAsignadoID, EmpleadoAsignadoID),
        FechaHora           = ISNULL(@FechaHora, FechaHora),
        DuracionEstimadaMin = ISNULL(@DuracionEstimadaMin, DuracionEstimadaMin),
        Observaciones       = CASE WHEN @Observaciones IS NULL THEN Observaciones
                                  ELSE NULLIF(LTRIM(RTRIM(@Observaciones)), '') END
    WHERE CitaID = @CitaID;

    EXEC dbo.sp_Citas_Listar @CitaID = @CitaID;
END;
GO

/* ------------------------------------------------------------
   sp_Citas_CambiarEstado  (#50, criterios 1 a 6)

   Sólo el estado —y la fecha, **si y sólo si** se está
   reprogramando—, con la máquina de estados de arriba.

   Tres cosas que hace además de mover `EstadoCitaID`:

   1. **Valida la transición** (`sp_Citas_ValidarTransicion`), que es
      lo que cumple el criterio 4 y lo que impide las transiciones
      que el issue no nombra.
   2. **Al reprogramar exige la nueva fecha y valida disponibilidad**
      (criterio 2). Reprogramar sin fecha nueva no es reprogramar.
   3. **El motivo de la cancelación se anexa a `Observaciones`**
      (criterio 3, §2.b). `Citas` **no tiene columna de motivo**: el
      esquema no es nuestro, así que el motivo va donde se pueda ver
      —el detalle de la cita— y el evento va a `Bitacoras` desde el
      servicio, que es donde queda auditado con usuario, fecha e IP.

      Se **anexa** y no se reemplaza: las observaciones que ya tenía
      la cita son información que alguien escribió.

   Devuelve **la cita actualizada** y no un 204: el criterio 5 pide
   reflejar el cambio «sin recargar la página», y para eso el front
   necesita la fila nueva.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Citas_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Citas_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_Citas_CambiarEstado
    @CitaID       INT,
    @EstadoCitaID INT,
    /** Obligatoria al reprogramar (criterio 2); se ignora en los otros estados. */
    @FechaHora    DATETIME2    = NULL,
    /** Obligatorio al cancelar (criterio 3). Se anexa a `Observaciones`. */
    @Motivo       VARCHAR(200) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Citas WHERE CitaID = @CitaID)
    BEGIN
        THROW 50602, 'La cita no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.EstadosCitas WHERE EstadoCitaID = @EstadoCitaID)
    BEGIN
        THROW 50607, 'El estado de cita seleccionado no existe.', 1;
    END

    DECLARE @EstadoActual VARCHAR(50), @EstadoNuevo VARCHAR(50);
    DECLARE @Empleado INT, @FechaActual DATETIME2, @Duracion INT, @Observaciones VARCHAR(300);

    SELECT @EstadoActual = ec.Nombre,
           @Empleado     = ci.EmpleadoAsignadoID,
           @FechaActual  = ci.FechaHora,
           @Duracion     = ci.DuracionEstimadaMin,
           @Observaciones = ci.Observaciones
    FROM dbo.Citas ci
    INNER JOIN dbo.EstadosCitas ec ON ec.EstadoCitaID = ci.EstadoCitaID
    WHERE ci.CitaID = @CitaID;

    SELECT @EstadoNuevo = Nombre FROM dbo.EstadosCitas WHERE EstadoCitaID = @EstadoCitaID;

    /* Criterios 1 y 4. */
    EXEC dbo.sp_Citas_ValidarTransicion @EstadoActual = @EstadoActual, @EstadoNuevo = @EstadoNuevo;

    SET @Motivo = NULLIF(LTRIM(RTRIM(ISNULL(@Motivo, ''))), '');

    /* Criterio 3: el motivo es obligatorio al cancelar. */
    IF LOWER(@EstadoNuevo) = 'cancelada' AND @Motivo IS NULL
    BEGIN
        THROW 50601, 'Debe indicar el motivo de la cancelación.', 1;
    END

    /* Criterio 2: reprogramar sin fecha nueva no es reprogramar. */
    IF LOWER(@EstadoNuevo) = 'reprogramada'
    BEGIN
        IF @FechaHora IS NULL
        BEGIN
            THROW 50601, 'Debe indicar la nueva fecha y hora para reprogramar la cita.', 1;
        END

        EXEC dbo.sp_Citas_ValidarDisponibilidad
            @EmpleadoAsignadoID = @Empleado, @FechaHora = @FechaHora,
            @DuracionEstimadaMin = @Duracion, @CitaID = @CitaID;
    END

    /*
     * El motivo, anexado. `Citas` no tiene columna para esto (§2.b del #50) y el DDL no es
     * nuestro, así que va acá para que se vea en el detalle. La auditoría la escribe el
     * servicio en `Bitacoras`.
     *
     * `LEFT(..., 300)` porque la columna es `varchar(300)`: anexar sin truncar fallaría con un
     * error del motor justo en la operación que menos conviene que falle.
     */
    DECLARE @ObservacionesFinal VARCHAR(300) = @Observaciones;

    IF @Motivo IS NOT NULL
    BEGIN
        DECLARE @Nota VARCHAR(300) = CONCAT(@EstadoNuevo, ': ', @Motivo);

        SET @ObservacionesFinal = LEFT(
            CASE WHEN @Observaciones IS NULL OR @Observaciones = '' THEN @Nota
                 ELSE CONCAT(@Observaciones, ' | ', @Nota) END, 300);
    END

    UPDATE dbo.Citas
    SET EstadoCitaID  = @EstadoCitaID,
        /* Sólo la reprogramación mueve la fecha. */
        FechaHora     = CASE WHEN LOWER(@EstadoNuevo) = 'reprogramada' AND @FechaHora IS NOT NULL
                             THEN @FechaHora ELSE FechaHora END,
        Observaciones = @ObservacionesFinal
    WHERE CitaID = @CitaID;

    EXEC dbo.sp_Citas_Listar @CitaID = @CitaID;
END;
GO
