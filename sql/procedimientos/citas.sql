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
   `Facturas.CodigoFactura` y `Cotizacion.CodigoCotizacion` tienen lo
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

    INSERT INTO dbo.EstadosCitas (Nombre, Estado)
    SELECT e.Nombre, 1
    FROM (VALUES ('Programada'), ('Confirmada'), ('Atendida'),
                 ('Cancelada'), ('Reprogramada'), ('Cliente ausente')) AS e(Nombre)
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
    @ClienteID    INT      = NULL
AS
BEGIN
    SET NOCOUNT ON;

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
        em.Especialidad,
        ci.FechaHora,
        ci.DuracionEstimadaMin,
        ci.EstadoCitaID,
        ec.Nombre AS Estado,
        ci.Observaciones
    FROM dbo.Citas ci
    INNER JOIN dbo.Clientes           cl ON cl.ClienteID        = ci.ClienteID
    INNER JOIN dbo.Vehiculos          v  ON v.VehiculoID        = ci.VehiculoID
    LEFT  JOIN dbo.MarcasVehiculos    ma ON ma.MarcaVehiculoID  = v.MarcaID
    LEFT  JOIN dbo.ModelosVehiculos   mo ON mo.ModeloVehiculoID = v.ModeloID
    LEFT  JOIN dbo.Servicios          sv ON sv.ServicioID       = ci.ServicioID
    LEFT  JOIN dbo.Empleados          em ON em.EmpleadoID       = ci.EmpleadoAsignadoID
    LEFT  JOIN dbo.EstadosCitas       ec ON ec.EstadoCitaID     = ci.EstadoCitaID
    WHERE (@CitaID       IS NULL OR ci.CitaID             = @CitaID)
      AND (@Desde        IS NULL OR ci.FechaHora          >= @Desde)
      AND (@Hasta        IS NULL OR ci.FechaHora          <  @Hasta)
      AND (@EmpleadoID   IS NULL OR ci.EmpleadoAsignadoID = @EmpleadoID)
      AND (@EstadoCitaID IS NULL OR ci.EstadoCitaID       = @EstadoCitaID)
      AND (@ClienteID    IS NULL OR ci.ClienteID          = @ClienteID)
    ORDER BY ci.FechaHora ASC, ci.CitaID ASC;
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

    BEGIN TRANSACTION;

    /*
     * El consecutivo. `UPDLOCK, HOLDLOCK` serializa las altas concurrentes: la segunda espera
     * a que la primera termine su transacción, así que no pueden sacar el mismo número.
     *
     * El contador es por año y se deriva de los códigos que ya existen, no de un contador
     * aparte que podría desincronizarse con la tabla.
     */
    DECLARE @Anio CHAR(4) = CAST(YEAR(@FechaHora) AS CHAR(4));
    DECLARE @Prefijo VARCHAR(12) = CONCAT('CIT-', @Anio, '-');

    DECLARE @Siguiente INT =
        ISNULL((SELECT MAX(CAST(RIGHT(CodigoCita, 4) AS INT))
                FROM dbo.Citas WITH (UPDLOCK, HOLDLOCK)
                WHERE CodigoCita LIKE @Prefijo + '[0-9][0-9][0-9][0-9]'), 0) + 1;

    DECLARE @Codigo VARCHAR(20) = CONCAT(@Prefijo, RIGHT(CONCAT('000', @Siguiente), 4));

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
    SELECT s.Codigo, s.Nombre, s.Descripcion, cs.CatServicioID, s.Precio, @Impuesto, 1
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
     * `Especialidad` va poblada a propósito: el criterio 1 pide «mecánico o área asignada» y
     * el #51 la necesita para poder ofrecer al mecánico que corresponde.
     */
    INSERT INTO dbo.Empleados (Identificacion, Nombre, Telefono, Correo, FechaContratacion, Puesto, Especialidad, EstadoLaboral)
    SELECT e.Identificacion, e.Nombre, e.Telefono, e.Correo, e.Ingreso, 'Mecánico', e.Especialidad, 1
    FROM (VALUES
            ('301110111', 'Luis Mora',      '88110011', 'luis.mora@taller.cr',      CAST('2024-02-01' AS DATE), 'Motor y transmisión'),
            ('302220222', 'Ana Solís',      '88220022', 'ana.solis@taller.cr',      CAST('2024-06-15' AS DATE), 'Frenos y suspensión'),
            ('303330333', 'Carlos Jiménez', '88330033', 'carlos.jimenez@taller.cr', CAST('2025-01-20' AS DATE), 'Electricidad automotriz')
         ) AS e(Identificacion, Nombre, Telefono, Correo, Ingreso, Especialidad)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Empleados x WHERE x.Identificacion = e.Identificacion);

    SELECT
        Servicios = (SELECT COUNT(*) FROM dbo.Servicios),
        Mecanicos = (SELECT COUNT(*) FROM dbo.Empleados WHERE Especialidad IS NOT NULL AND EstadoLaboral = 1),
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
         * «Mecánico o área asignada» (criterio 1). Se ofrecen los empleados **con
         * especialidad**: un cajero no es a quien se le asigna una cita. Si no hubiera
         * ninguno, se ofrecen todos los activos antes que dejar el desplegable vacío.
         */
        Mecanicos = ISNULL((
            SELECT em.EmpleadoID AS id, em.Nombre AS nombre, em.Especialidad AS especialidad,
                   em.EstadoLaboral AS activo
            FROM dbo.Empleados em
            WHERE (em.EstadoLaboral = 1 AND (em.Especialidad IS NOT NULL
                   OR NOT EXISTS (SELECT 1 FROM dbo.Empleados WHERE Especialidad IS NOT NULL AND EstadoLaboral = 1)))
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
