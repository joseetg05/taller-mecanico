/* ============================================================
   Entrega del vehículo — procedimientos del #76 (y base del #77)
   ============================================================

   Rango de códigos de error: **`512xx`** (§4.3 de la guía; el #73
   tomó el `511xx`).

   ------------------------------------------------------------
   EL KILOMETRAJE ACÁ **RECHAZA** — NO ES LA REGLA DEL #53
   ------------------------------------------------------------

   En la recepción (#53) un kilometraje menor al anterior
   **advierte y permite continuar**, porque el odómetro puede
   haberse reiniciado o el dato viejo puede estar mal.

   Acá **no**: el criterio 2 dice *«y no guardar»*, y tiene sentido
   —el vehículo estuvo en el taller, no puede salir con menos
   kilómetros de los que entró—. Así que es una **validación dura,
   sin marca de confirmación**.

   **Está escrito acá para que nadie «unifique» las dos reglas.**
   Son dos tiquetes con la misma forma y decisiones opuestas, a
   propósito.

   Y de dónde sale el kilometraje de ingreso: la base **no lo da
   directo** —`OrdenesTrabajo` no apunta a `Recepciones`—, así que
   el camino es
   `OrdenesTrabajo → Cotizacion → Diagnosticos → Recepciones`,
   medido y funcionando. Los tres saltos son por columnas
   nullables, así que si alguno falta se cae a
   `Vehiculos.KilometrajeActual`, que el #53 mantiene al día.

   ------------------------------------------------------------
   DOS DE LOS ONCE DATOS DEL CRITERIO 1 NO TIENEN COLUMNA
   ------------------------------------------------------------

   **La confirmación de trabajos realizados** no existe como
   columna. El criterio 3 la exige **para poder guardar**, así que
   se trata como **condición de la operación y no como dato**: si
   la entrega existe, es porque se confirmó. La marca viaja en la
   petición, igual que `kilometrajeConfirmado` del #53.

   → **No queda registro de quién confirmó los trabajos** más allá
   de la bitácora. Si el negocio lo necesita, es una columna
   (`TrabajosConfirmados bit`) y es petición de esquema.

   **La garantía de los trabajos** sí tiene tabla —`Garantias`— pero
   su alta es el **#114**. Este tiquete **muestra** el plazo por
   omisión (`ConfiguracionesGenerales.PlazoGarantiasDefault`) y
   **no registra la garantía**: crearla acá dejaría dos caminos al
   mismo registro el día que el #114 llegue.

   ------------------------------------------------------------
   UNA ENTREGA POR ORDEN, Y LA BASE NO LO IMPIDE
   ------------------------------------------------------------

   **No hay índice único** en `EntregasVehiculos.OrdenTrabajoID`
   (medido): nada impide registrar dos entregas de la misma orden.
   Lo sostiene este procedimiento con `UPDLOCK, HOLDLOCK` dentro de
   la transacción, como el #63 hizo con la conversión de la
   cotización.

   **Petición de esquema: índice único sobre `OrdenTrabajoID`.**
   ============================================================ */

/* ------------------------------------------------------------
   La semilla de `EstadosPagos`  (#76, §2.f)

   `EntregasVehiculos.EstadoPagoID` es **`NOT NULL` con FK** a
   `EstadosPagos`, y esa tabla tiene **cero filas**: sin sembrarla,
   el `INSERT` de la entrega **no puede funcionar**. Es la misma
   situación que el #49 con `EstadosCitas` y el #65 con
   `EstadosOrdenTrabajo`.

   Tres estados, los mínimos que la entrega necesita. **Los nombres
   hay que coordinarlos con el módulo de pagos (#111–#113)**, que va
   a usar la misma tabla: si allá se siembra `'Pagada'` y acá
   `'Pagado'`, quedan dos filas para lo mismo.

   Idempotente por nombre.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_EstadosPagos_Sembrar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_EstadosPagos_Sembrar;
GO

CREATE PROCEDURE dbo.sp_EstadosPagos_Sembrar
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.EstadosPagos (Nombre, Estado)
    SELECT e.Nombre, 1
    FROM (VALUES ('Pendiente'), ('Pagado parcial'), ('Pagado')) AS e(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosPagos x WHERE LOWER(x.Nombre) = LOWER(e.Nombre));

    SELECT EstadoPagoID, Nombre, Estado FROM dbo.EstadosPagos ORDER BY EstadoPagoID;
END;
GO

/* ------------------------------------------------------------
   sp_EntregasVehiculos_ObtenerContexto  (#76, criterio 1)

   Lo que el formulario necesita **antes** de abrirse: el
   kilometraje de ingreso contra el que se va a validar, el plazo de
   garantía que se muestra (§2.d), y si la orden ya tiene entrega.

   Existe para que la pantalla **no tenga que adivinar** el mínimo
   del campo de kilometraje: si lo dejara libre, el usuario
   descubriría el rechazo después de llenar once campos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_EntregasVehiculos_ObtenerContexto', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_EntregasVehiculos_ObtenerContexto;
GO

CREATE PROCEDURE dbo.sp_EntregasVehiculos_ObtenerContexto
    @OrdenTrabajoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.OrdenesTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        THROW 51201, 'La orden de trabajo no existe.', 1;
    END

    SELECT
        ot.OrdenTrabajoID,
        ot.CodigoOrdenTrabajo,
        Estado = eo.Nombre,
        v.Placa,
        /*
         * §2.b: el kilometraje de ingreso sale de la **recepción** de esa orden, por el camino
         * `Cotizacion → Diagnosticos → Recepciones`. Los `LEFT JOIN` son a propósito: los tres saltos
         * son por columnas nullables, y si alguno falta se usa el del vehículo, que el #53 mantiene.
         */
        KilometrajeIngreso = ISNULL(r.KilometrajeActual, v.KilometrajeActual),
        /* De dónde salió el número, para que la pantalla lo pueda decir. */
        OrigenKilometraje = CASE WHEN r.KilometrajeActual IS NOT NULL THEN 'recepcion' ELSE 'vehiculo' END,
        /* §2.d: se **muestra**, no se registra. La garantía es el #114. */
        PlazoGarantiaDias = (SELECT TOP 1 PlazoGarantiasDefault FROM dbo.ConfiguracionesGenerales ORDER BY ConfiguracionID),
        YaTieneEntrega = CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.EntregasVehiculos e WHERE e.OrdenTrabajoID = @OrdenTrabajoID) THEN 1 ELSE 0 END AS BIT),
        EstadosPago = ISNULL((
            SELECT ep.EstadoPagoID AS estadoPagoId, ep.Nombre AS nombre
            FROM dbo.EstadosPagos ep
            WHERE ep.Estado = 1
            ORDER BY ep.EstadoPagoID
            FOR JSON PATH
        ), '[]')
    FROM dbo.OrdenesTrabajo ot
    INNER JOIN dbo.Vehiculos v ON v.VehiculoID = ot.VehiculoID
    LEFT  JOIN dbo.EstadosOrdenTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenID
    LEFT  JOIN dbo.Cotizacion co ON co.CotizacionID = ot.CotizacionID
    LEFT  JOIN dbo.Diagnosticos d ON d.DiagnosticoID = co.DiagnosticoID
    LEFT  JOIN dbo.Recepciones r ON r.RecepcionID = d.RecepcionID
    WHERE ot.OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   sp_EntregasVehiculos_Listar  (#76)

   La entrega de una orden, o todas. El #77 la extiende con lo suyo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_EntregasVehiculos_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_EntregasVehiculos_Listar;
GO

CREATE PROCEDURE dbo.sp_EntregasVehiculos_Listar
    @EntregaVehiculoID INT = NULL,
    @OrdenTrabajoID    INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        e.EntregaVehiculoID,
        e.OrdenTrabajoID,
        ot.CodigoOrdenTrabajo,
        cl.Nombre AS ClienteNombre,
        v.Placa,
        e.KilometrajeSalida,
        e.FechaHoraEntrega,
        e.PersonaRecibe,
        e.Observaciones,
        e.Recomendaciones,
        e.ProximaFechaServicio,
        e.EstadoPagoID,
        ep.Nombre AS EstadoPago,
        e.AceptacionCliente
    FROM dbo.EntregasVehiculos e
    INNER JOIN dbo.OrdenesTrabajo ot ON ot.OrdenTrabajoID = e.OrdenTrabajoID
    INNER JOIN dbo.Vehiculos v ON v.VehiculoID = ot.VehiculoID
    INNER JOIN dbo.Clientes cl ON cl.ClienteID = ot.ClienteID
    LEFT  JOIN dbo.EstadosPagos ep ON ep.EstadoPagoID = e.EstadoPagoID
    WHERE (@EntregaVehiculoID IS NULL OR e.EntregaVehiculoID = @EntregaVehiculoID)
      AND (@OrdenTrabajoID    IS NULL OR e.OrdenTrabajoID    = @OrdenTrabajoID)
    ORDER BY e.FechaHoraEntrega DESC, e.EntregaVehiculoID DESC;
END;
GO

/* ------------------------------------------------------------
   sp_EntregasVehiculos_Insertar  (#76, criterios 1 a 6)

   **Una transacción para las tres escrituras**: la entrega, el
   estado de la orden y el registro del historial. Si el historial
   falla, la orden **no** queda entregada — que es exactamente lo
   que el criterio 6 pide con letra explícita.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_EntregasVehiculos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_EntregasVehiculos_Insertar;
GO

CREATE PROCEDURE dbo.sp_EntregasVehiculos_Insertar
    @OrdenTrabajoID       INT,
    @UsuarioID            INT,
    @KilometrajeSalida    INT,
    @PersonaRecibe        VARCHAR(150),
    @EstadoPagoID         INT,
    /** Criterio 3: los dos tienen que venir en `1`. */
    @AceptacionCliente    BIT,
    /** §2.a: **no tiene columna.** Es una condición de la operación, no un dato guardado. */
    @TrabajosConfirmados  BIT,
    @FechaHoraEntrega     DATETIME2    = NULL,
    @Observaciones        VARCHAR(300) = NULL,
    @Recomendaciones      VARCHAR(300) = NULL,
    @ProximaFechaServicio DATE         = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @PersonaRecibe   = NULLIF(LTRIM(RTRIM(ISNULL(@PersonaRecibe, ''))), '');
    SET @Observaciones   = NULLIF(LTRIM(RTRIM(ISNULL(@Observaciones, ''))), '');
    SET @Recomendaciones = NULLIF(LTRIM(RTRIM(ISNULL(@Recomendaciones, ''))), '');

    DECLARE @VehiculoID INT;

    SELECT @VehiculoID = ot.VehiculoID
    FROM dbo.OrdenesTrabajo ot
    WHERE ot.OrdenTrabajoID = @OrdenTrabajoID;

    IF @VehiculoID IS NULL
    BEGIN
        THROW 51201, 'La orden de trabajo no existe.', 1;
    END

    /*
     * Criterio 3, con el literal exacto. **Los dos juntos**: el criterio los nombra en la misma frase,
     * así que separarlos en dos mensajes distintos sería inventar literales que nadie pidió.
     */
    IF ISNULL(@TrabajosConfirmados, 0) = 0 OR ISNULL(@AceptacionCliente, 0) = 0
    BEGIN
        THROW 51202, 'Debe confirmar los trabajos realizados y la aceptación del cliente.', 1;
    END

    IF @PersonaRecibe IS NULL OR @KilometrajeSalida IS NULL
    BEGIN
        THROW 51203, 'Debe completar los campos obligatorios.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.EstadosPagos WHERE EstadoPagoID = @EstadoPagoID AND Estado = 1)
    BEGIN
        THROW 51203, 'El estado de pago indicado no existe. Ejecute sp_EstadosPagos_Sembrar.', 1;
    END

    /*
     * Criterio 2, con el literal exacto. **Rechaza, no advierte** —al revés del #53—: el vehículo
     * estuvo en el taller y no puede salir con menos kilómetros de los que entró.
     */
    DECLARE @KilometrajeIngreso INT;

    SELECT @KilometrajeIngreso = ISNULL(r.KilometrajeActual, v.KilometrajeActual)
    FROM dbo.OrdenesTrabajo ot
    INNER JOIN dbo.Vehiculos v ON v.VehiculoID = ot.VehiculoID
    LEFT  JOIN dbo.Cotizacion co ON co.CotizacionID = ot.CotizacionID
    LEFT  JOIN dbo.Diagnosticos d ON d.DiagnosticoID = co.DiagnosticoID
    LEFT  JOIN dbo.Recepciones r ON r.RecepcionID = d.RecepcionID
    WHERE ot.OrdenTrabajoID = @OrdenTrabajoID;

    IF @KilometrajeIngreso IS NOT NULL AND @KilometrajeSalida < @KilometrajeIngreso
    BEGIN
        THROW 51204, 'El kilometraje de salida no puede ser menor al de ingreso.', 1;
    END

    DECLARE @Entregada INT =
        (SELECT TOP 1 EstadoOrdenTrabajoID FROM dbo.EstadosOrdenTrabajo WHERE LOWER(Nombre) = 'entregada' ORDER BY EstadoOrdenTrabajoID);

    IF @Entregada IS NULL
    BEGIN
        THROW 51203, 'Falta el estado ''Entregada'' en el catálogo de estados de orden.', 1;
    END

    BEGIN TRANSACTION;

    /*
     * §2.e: **una entrega por orden**, y la base no lo impide —no hay índice único—. El candado se toma
     * **dentro** de la transacción y sobre la tabla de entregas, así que dos peticiones simultáneas se
     * serializan y la segunda encuentra la fila de la primera. Es el patrón que el #63 usó para no
     * convertir dos veces la misma cotización.
     */
    IF EXISTS (SELECT 1 FROM dbo.EntregasVehiculos WITH (UPDLOCK, HOLDLOCK) WHERE OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 51205, 'La orden ya tiene una entrega registrada.', 1;
    END

    INSERT INTO dbo.EntregasVehiculos
        (OrdenTrabajoID, KilometrajeSalida, FechaHoraEntrega, PersonaRecibe, Observaciones,
         Recomendaciones, ProximaFechaServicio, EstadoPagoID, AceptacionCliente)
    VALUES
        (@OrdenTrabajoID, @KilometrajeSalida, ISNULL(@FechaHoraEntrega, SYSUTCDATETIME()), @PersonaRecibe, @Observaciones,
         @Recomendaciones, @ProximaFechaServicio, @EstadoPagoID, 1);

    DECLARE @EntregaVehiculoID INT = CAST(SCOPE_IDENTITY() AS INT);

    /* Criterio 4: el estado y el historial, **en la misma transacción** que la entrega. */
    UPDATE dbo.OrdenesTrabajo
    SET EstadoOrdenID = @Entregada
    WHERE OrdenTrabajoID = @OrdenTrabajoID;

    INSERT INTO dbo.HistorialEstadosOrdenesTrabajo
        (OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID, FechaHora, Observaciones)
    VALUES
        (@OrdenTrabajoID, @Entregada, @UsuarioID, SYSDATETIME(),
         CONCAT('Vehículo entregado a ', @PersonaRecibe, '. Kilometraje de salida: ', @KilometrajeSalida, '.'));

    /*
     * Y el kilometraje del vehículo queda al día: el de salida es el último dato real que el taller
     * tiene del odómetro, y el #53 lo usa como «anterior» en la próxima recepción. Sin esto, la próxima
     * recepción advertiría un retroceso que no ocurrió.
     */
    UPDATE dbo.Vehiculos
    SET KilometrajeActual = @KilometrajeSalida
    WHERE VehiculoID = @VehiculoID AND ISNULL(KilometrajeActual, 0) < @KilometrajeSalida;

    COMMIT TRANSACTION;

    EXEC dbo.sp_EntregasVehiculos_Listar @EntregaVehiculoID = @EntregaVehiculoID;
END;
GO

/* La semilla, al aplicar el archivo: sin ella el `INSERT` de la entrega no puede funcionar. */
EXEC dbo.sp_EstadosPagos_Sembrar;
GO
