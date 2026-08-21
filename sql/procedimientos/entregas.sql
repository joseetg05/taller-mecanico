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

/* ============================================================
   Autorización de entrega con pendientes — #77
   ============================================================

   ------------------------------------------------------------
   QUÉ ES «UN REQUISITO PENDIENTE» — Y UNA SOLA LISTA
   ------------------------------------------------------------

   El criterio 1 dice *«está en proceso o tiene requisitos
   pendientes»* **sin enumerarlos**, así que la lista se define acá,
   en `sp_OrdenesTrabajo_ListarPendientes`, y **la usan las dos
   rutas**: la entrega normal del #76 y la autorización de este
   tiquete.

   Eso no es un detalle de estilo. Si el #76 comprobara una lista y
   el #77 otra, **la autorización podría saltarse cosas que el
   camino normal bloquea** —o al revés, bloquear cosas que nadie
   autoriza—.

   Con lo que la base tiene hoy los pendientes verificables son
   tres:

     1. **la orden no está terminada** —no llegó a `'Finalizada'`
        ni a `'Facturada'`—, que es el «en proceso» del criterio;
     2. **actividades sin cerrar**: un mecánico con `FechaInicio` y
        sin `FechaFin`, o con `EstadoActividad` distinto de
        `'Finalizada'`. Ojo: el documento habla de una tabla
        `ActividadesOrdenesTrabajo` que **no existe** —medido—; la
        actividad vive en `EmpleadosXOrdenTrabajo` (#67 y #69);
     3. **la factura con saldo** (§2.d), que hoy **no encuentra
        nada** porque `Facturas` está vacía y la facturación es el
        #105 en adelante. Está escrito para que el día que exista
        funcione sin tocar nada, y **hoy no advierte**: eso es
        correcto, no un olvido.

   Y devuelve **la lista, no un `bit`**: el diálogo de autorización
   tiene que decir qué se está autorizando. Un literal fijo sin el
   detalle hace que quien firma no sepa qué firma.

   ------------------------------------------------------------
   EL MOTIVO NO TIENE DÓNDE GUARDARSE
   ------------------------------------------------------------

   `EntregasVehiculos` **no tiene** columna de motivo ni marca de
   autorización, y el criterio 3 exige registrar el motivo *«junto
   con el usuario, la fecha y la hora»*.

   Así que la excepción se guarda **sólo en `Bitacoras`**, y por eso
   acá la bitácora **no es best-effort**: es *el* registro. La
   transacción la abre el servicio y el `INSERT` de la bitácora
   entra en ella —si falla, `ROLLBACK` completo: **sin registro no
   hay autorización**—. Es el molde del #29, #57, #58 y #61.

   Con bitácora sola, el criterio 3 queda cumplido **en lo esencial
   y no en lo visible**: la excepción no se puede mostrar en el
   detalle de la orden, porque la bitácora no se consulta desde una
   pantalla.

   **Petición de esquema**: `EntregasVehiculos.AutorizadaConPendientes bit`,
   `MotivoAutorizacion varchar(300)`, `UsuarioAutorizaID`,
   `FechaHoraAutorizacion`. TODO(#77) cuando lleguen: mover el dato
   de la bitácora a esas columnas y mostrarlo en el detalle.
   ============================================================ */

/* ------------------------------------------------------------
   sp_OrdenesTrabajo_ListarPendientes  (#77, §2.a)

   **La única lista de pendientes**, compartida por la entrega
   normal y la autorizada.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_OrdenesTrabajo_ListarPendientes', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_OrdenesTrabajo_ListarPendientes;
GO

CREATE PROCEDURE dbo.sp_OrdenesTrabajo_ListarPendientes
    @OrdenTrabajoID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.OrdenesTrabajo WHERE OrdenTrabajoID = @OrdenTrabajoID)
    BEGIN
        THROW 51201, 'La orden de trabajo no existe.', 1;
    END

    /* 1. El estado. `'Entregada'` y `'Cancelada'` no entran: ésas no se están entregando. */
    SELECT Clave = 'estado',
           Detalle = CONCAT('La orden está en estado ', eo.Nombre, ': todavía no está terminada.')
    FROM dbo.OrdenesTrabajo ot
    INNER JOIN dbo.EstadosOrdenTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenID
    WHERE ot.OrdenTrabajoID = @OrdenTrabajoID
      AND LOWER(eo.Nombre) NOT IN ('finalizada', 'facturada')

    UNION ALL

    /*
     * 2. Actividades sin cerrar. Se cuenta como pendiente el mecánico que **empezó y no cerró** o el
     * que tiene un estado de actividad que no es `'Finalizada'`. Las asignaciones **sin ninguna
     * actividad** no cuentan: asignar un mecánico que no llegó a trabajar no impide entregar.
     *
     * Las retiradas del #67 (`EstadoActividad = 'Retirado'`) tampoco: ya no están en la orden.
     */
    SELECT Clave = 'actividad',
           Detalle = CONCAT(em.Nombre, ': la actividad no está finalizada.')
    FROM dbo.EmpleadosXOrdenTrabajo exo
    INNER JOIN dbo.Empleados em ON em.EmpleadoID = exo.EmpleadoID
    WHERE exo.OrdenTrabajoID = @OrdenTrabajoID
      AND ISNULL(exo.EstadoActividad, '') <> 'Retirado'
      AND (exo.ActividadRealizada IS NOT NULL OR exo.FechaInicio IS NOT NULL)
      AND (exo.FechaFin IS NULL OR ISNULL(exo.EstadoActividad, '') <> 'Finalizada')

    UNION ALL

    /*
     * 3. §2.d: la factura con saldo. **Hoy no encuentra nada** —`Facturas` está vacía y la facturación
     * es el #105 en adelante—, y eso es lo correcto: el día que exista, este `SELECT` empieza a
     * advertir sin que haya que tocar nada. Inventar la advertencia con datos falsos sería peor.
     */
    SELECT Clave = 'factura',
           Detalle = CONCAT('La factura ', f.CodigoFactura, ' tiene un saldo pendiente de ', CAST(f.SaldoPendiente AS VARCHAR(30)), '.')
    FROM dbo.Facturas f
    WHERE f.OrdenTrabajoID = @OrdenTrabajoID
      AND ISNULL(f.SaldoPendiente, 0) > 0;
END;
GO

/* ------------------------------------------------------------
   sp_EntregasVehiculos_Insertar  (#76 + el bloqueo del #77)

   Se **reemplaza** el del #76 para agregarle el criterio 1: la
   entrega normal ahora consulta la lista de pendientes y se
   detiene. La autorización es el otro procedimiento.

   Todo lo demás es idéntico al #76 —el kilometraje que rechaza, las
   dos confirmaciones, la entrega única, el estado, el historial y
   el kilometraje del vehículo, en una transacción—, y se conserva
   el patrón de transacción anidada para que la autorización pueda
   envolverlo.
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
    @AceptacionCliente    BIT,
    @TrabajosConfirmados  BIT,
    @FechaHoraEntrega     DATETIME2    = NULL,
    @Observaciones        VARCHAR(300) = NULL,
    @Recomendaciones      VARCHAR(300) = NULL,
    @ProximaFechaServicio DATE         = NULL,
    /**
     * #77. `1` **sólo** cuando la llamada viene de
     * `sp_EntregasVehiculos_AutorizarConPendientes`, que a su vez exige el permiso
     * `ordenes/autorizar-entrega` y el motivo. Nunca desde la API directo: si el front pudiera mandar
     * esta marca, el criterio 1 no existiría.
     */
    @OmitirPendientes     BIT          = 0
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
     * **El criterio 1 del #77.** La lista de pendientes es la misma que consulta la autorización, y por
     * eso se materializa en una tabla temporal en vez de repetir las tres consultas: dos definiciones
     * distintas de «pendiente» dejarían un hueco por el que se cuela una entrega sin autorizar.
     */
    IF ISNULL(@OmitirPendientes, 0) = 0
    BEGIN
        DECLARE @Pendientes TABLE (Clave VARCHAR(30), Detalle VARCHAR(400));

        INSERT INTO @Pendientes (Clave, Detalle)
        EXEC dbo.sp_OrdenesTrabajo_ListarPendientes @OrdenTrabajoID = @OrdenTrabajoID;

        IF EXISTS (SELECT 1 FROM @Pendientes)
        BEGIN
            THROW 51206, 'No se puede entregar el vehículo: la orden tiene requisitos pendientes.', 1;
        END
    END

    DECLARE @KilometrajeIngreso INT;

    SELECT @KilometrajeIngreso = ISNULL(r.KilometrajeActual, v.KilometrajeActual)
    FROM dbo.OrdenesTrabajo ot
    INNER JOIN dbo.Vehiculos v ON v.VehiculoID = ot.VehiculoID
    LEFT  JOIN dbo.Cotizacion co ON co.CotizacionID = ot.CotizacionID
    LEFT  JOIN dbo.Diagnosticos d ON d.DiagnosticoID = co.DiagnosticoID
    LEFT  JOIN dbo.Recepciones r ON r.RecepcionID = d.RecepcionID
    WHERE ot.OrdenTrabajoID = @OrdenTrabajoID;

    /* Acá **rechaza**, no advierte: no es la regla del #53. Ver el encabezado del archivo. */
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

    /*
     * El patrón de transacción anidada, igual que en `inventario.sql`: **la autorización del #77 abre su
     * propia transacción** —para que la bitácora obligatoria entre en ella— y llama a este
     * procedimiento. Un `COMMIT` interno no confirmaría nada y un `ROLLBACK` interno le arrebataría el
     * control al llamador.
     */
    DECLARE @Propia BIT = CASE WHEN @@TRANCOUNT = 0 THEN 1 ELSE 0 END;

    BEGIN TRY
        IF @Propia = 1
        BEGIN
            BEGIN TRANSACTION;
        END

        /* §2.e del #76: una entrega por orden, y la base no lo impide. */
        IF EXISTS (SELECT 1 FROM dbo.EntregasVehiculos WITH (UPDLOCK, HOLDLOCK) WHERE OrdenTrabajoID = @OrdenTrabajoID)
        BEGIN
            THROW 51205, 'La orden ya tiene una entrega registrada.', 1;
        END

        INSERT INTO dbo.EntregasVehiculos
            (OrdenTrabajoID, KilometrajeSalida, FechaHoraEntrega, PersonaRecibe, Observaciones,
             Recomendaciones, ProximaFechaServicio, EstadoPagoID, AceptacionCliente)
        VALUES
            (@OrdenTrabajoID, @KilometrajeSalida, ISNULL(@FechaHoraEntrega, SYSUTCDATETIME()), @PersonaRecibe, @Observaciones,
             @Recomendaciones, @ProximaFechaServicio, @EstadoPagoID, 1);

        DECLARE @EntregaVehiculoID INT = CAST(SCOPE_IDENTITY() AS INT);

        UPDATE dbo.OrdenesTrabajo
        SET EstadoOrdenID = @Entregada
        WHERE OrdenTrabajoID = @OrdenTrabajoID;

        INSERT INTO dbo.HistorialEstadosOrdenesTrabajo
            (OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID, FechaHora, Observaciones)
        VALUES
            (@OrdenTrabajoID, @Entregada, @UsuarioID, SYSDATETIME(),
             CONCAT('Vehículo entregado a ', @PersonaRecibe, '. Kilometraje de salida: ', @KilometrajeSalida, '.',
                    CASE WHEN ISNULL(@OmitirPendientes, 0) = 1 THEN ' Autorizada con pendientes.' ELSE '' END));

        UPDATE dbo.Vehiculos
        SET KilometrajeActual = @KilometrajeSalida
        WHERE VehiculoID = @VehiculoID AND ISNULL(KilometrajeActual, 0) < @KilometrajeSalida;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        EXEC dbo.sp_EntregasVehiculos_Listar @EntregaVehiculoID = @EntregaVehiculoID;
    END TRY
    BEGIN CATCH
        IF @Propia = 1 AND @@TRANCOUNT > 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_EntregasVehiculos_AutorizarConPendientes
     (#77, criterios 3, 5 y 6)

   **No duplica la entrega**: exige el motivo, deja constancia en el
   historial y **delega** en `sp_EntregasVehiculos_Insertar` con
   `@OmitirPendientes = 1`. Es lo mismo que el #88 hace con los
   ajustes sobre el movimiento general.

   La transacción **la abre el servicio**, no este procedimiento:
   la bitácora obligatoria del criterio 5 tiene que entrar en la
   misma, y la bitácora la escribe la API —el usuario y la IP los
   conoce la petición, no la base—.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_EntregasVehiculos_AutorizarConPendientes', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_EntregasVehiculos_AutorizarConPendientes;
GO

CREATE PROCEDURE dbo.sp_EntregasVehiculos_AutorizarConPendientes
    @OrdenTrabajoID       INT,
    @UsuarioID            INT,
    @KilometrajeSalida    INT,
    @PersonaRecibe        VARCHAR(150),
    @EstadoPagoID         INT,
    @AceptacionCliente    BIT,
    @TrabajosConfirmados  BIT,
    /** Criterio 3: **obligatorio**. No tiene columna, así que su registro es la bitácora (§2.c). */
    @MotivoAutorizacion   VARCHAR(300),
    @FechaHoraEntrega     DATETIME2    = NULL,
    @Observaciones        VARCHAR(300) = NULL,
    @Recomendaciones      VARCHAR(300) = NULL,
    @ProximaFechaServicio DATE         = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @MotivoAutorizacion = NULLIF(LTRIM(RTRIM(ISNULL(@MotivoAutorizacion, ''))), '');

    IF @MotivoAutorizacion IS NULL
    BEGIN
        THROW 51207, 'Debe indicar el motivo de la autorización.', 1;
    END

    /*
     * **La entrega la hace el procedimiento del #76**, con la marca de omitir pendientes. Si acá se
     * copiara su cuerpo, el día que cambie una validación de la entrega —el kilometraje, la entrega
     * única— la autorización se quedaría con la versión vieja.
     */
    EXEC dbo.sp_EntregasVehiculos_Insertar
            @OrdenTrabajoID       = @OrdenTrabajoID,
            @UsuarioID            = @UsuarioID,
            @KilometrajeSalida    = @KilometrajeSalida,
            @PersonaRecibe        = @PersonaRecibe,
            @EstadoPagoID         = @EstadoPagoID,
            @AceptacionCliente    = @AceptacionCliente,
            @TrabajosConfirmados  = @TrabajosConfirmados,
            @FechaHoraEntrega     = @FechaHoraEntrega,
            @Observaciones        = @Observaciones,
            @Recomendaciones      = @Recomendaciones,
            @ProximaFechaServicio = @ProximaFechaServicio,
            @OmitirPendientes     = 1;

    /*
     * El motivo queda además en el historial de la orden, que **sí** se ve desde la pantalla. No
     * reemplaza a la bitácora —el historial no guarda al autorizante como tal— pero evita que la
     * excepción sea invisible en el detalle mientras las columnas no existan (§2.c).
     */
    INSERT INTO dbo.HistorialEstadosOrdenesTrabajo
        (OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID, FechaHora, Observaciones)
    SELECT TOP 1 @OrdenTrabajoID, ot.EstadoOrdenID, @UsuarioID, SYSDATETIME(),
           LEFT(CONCAT('Entrega autorizada con pendientes. Motivo: ', @MotivoAutorizacion), 300)
    FROM dbo.OrdenesTrabajo ot
    WHERE ot.OrdenTrabajoID = @OrdenTrabajoID;
END;
GO

/* ------------------------------------------------------------
   El permiso del criterio 2  (#77, §2.b)

   **`ordenes/autorizar-entrega` no existía**: el módulo tenía
   `consultar`, `registrar`, `aprobar` y `cerrar`.

   Y **no se reusa `ordenes/cerrar`**: quien puede registrar una
   entrega normal no es por eso quien puede autorizar la excepción,
   y si compartieran clave el criterio 2 sería indistinguible del
   #76.

   Se asigna **sólo a Administrador y Supervisor**. La historia dice
   *«como Supervisor o Gerente»* y el rol Gerente no existe en la
   semilla; el equivalente sembrado es Supervisor.

   Y el control es **por clave de permiso, no por nombre de rol**:
   validar por nombre repetiría el acoplamiento que el #69 dejó
   anotado.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Nombre, Descripcion, Modulo, Estado)
SELECT c.Nombre, c.Descripcion, 'ordenes', 1
FROM (VALUES ('ordenes/autorizar-entrega', 'Autorizar la entrega de un vehículo con requisitos pendientes')) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'ordenes/autorizar-entrega') AS nuevo
WHERE r.Nombre IN ('Administrador', 'Supervisor')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO
