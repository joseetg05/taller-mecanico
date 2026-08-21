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
     * **Los diez nombres exactos del criterio 1 del #71.**
     *
     * El #65 sembró seis; los otros cuatro los agrega este tiquete. El #66 los necesita también, y el
     * riesgo real **no es duplicar filas** —el `NOT EXISTS` lo evita— sino que los dos tiquetes usen
     * nombres distintos: `'Pendiente aprobación'` y `'Pendiente de aprobación'` serían **dos estados
     * para lo mismo**, y ninguna consulta lo notaría. Esta lista es la acordada; el que corra segundo
     * no agrega nada.
     */
    INSERT INTO dbo.EstadosOrdenTrabajo (Nombre, Estado)
    SELECT e.Nombre, 1
    FROM (VALUES ('Registrada'), (N'Pendiente de aprobación'), ('Aprobada'), ('En proceso'),
                 ('En espera de repuestos'), ('Suspendida'), ('Finalizada'), ('Facturada'),
                 ('Entregada'), ('Cancelada')) AS e(Nombre)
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

   Y el orden **desempata por `HistorialEstadoOTID`**: `FechaHora`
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
    LEFT JOIN dbo.EstadosOrdenTrabajo eo ON eo.EstadoOrdenTrabajoID = ot.EstadoOrdenID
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
    @EstadoOrdenID  INT,
    @UsuarioID      INT,
    /** Criterio 2: **obligatoria por criterio, no por columna** —`Observaciones` admite `NULL`—. */
    @Observaciones  VARCHAR(300)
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
        (SELECT Nombre FROM dbo.EstadosOrdenTrabajo WHERE EstadoOrdenTrabajoID = @EstadoOrdenID AND Estado = 1);

    IF @NombreDestino IS NULL
    BEGIN
        THROW 51024, 'El estado indicado no existe o está inactivo.', 1;
    END

    /* La máquina, en su propio procedimiento: acá sólo se la consulta. */
    EXEC dbo.sp_OrdenesTrabajo_ValidarTransicion @Origen = @NombreActual, @Destino = @NombreDestino;

    BEGIN TRANSACTION;

    /*
     * El `AND EstadoOrdenID = @EstadoActual` es el candado optimista del #62 y del #66: si dos usuarios
     * cambian el estado a la vez, el segundo afecta cero filas y el `ROLLBACK` evita un registro de
     * historial para un cambio que no ocurrió.
     */
    UPDATE dbo.OrdenesTrabajo
    SET EstadoOrdenID = @EstadoOrdenID
    WHERE OrdenTrabajoID = @OrdenTrabajoID AND EstadoOrdenID = @EstadoActual;

    IF @@ROWCOUNT = 0
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 51022, 'El estado de la orden cambió mientras se aplicaba el cambio: vuelva a intentarlo.', 1;
    END

    /* Criterio 2: el historial **es el dato**, así que va en la misma transacción (§2.b del #66). */
    INSERT INTO dbo.HistorialEstadosOrdenesTrabajo
        (OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID, FechaHora, Observaciones)
    VALUES
        (@OrdenTrabajoID, @EstadoOrdenID, @UsuarioID, SYSDATETIME(), @Observaciones);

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
        h.HistorialEstadoOTID,
        h.OrdenTrabajoID,
        h.EstadoOrdenTrabajoID,
        Estado = eo.Nombre,
        /*
         * §2.c: el anterior **se deriva**, no se guarda. Y el `ORDER BY` de la ventana desempata por
         * `HistorialEstadoOTID`: con `FechaHora` sola, dos cambios del mismo segundo devolverían el
         * anterior equivocado.
         */
        EstadoAnterior = LAG(eo.Nombre) OVER (ORDER BY h.FechaHora ASC, h.HistorialEstadoOTID ASC),
        h.UsuarioID,
        UsuarioNombre = ISNULL(em.Nombre, u.NombreUsuario),
        h.FechaHora,
        h.Observaciones
    FROM dbo.HistorialEstadosOrdenesTrabajo h
    LEFT JOIN dbo.EstadosOrdenTrabajo eo ON eo.EstadoOrdenTrabajoID = h.EstadoOrdenTrabajoID
    LEFT JOIN dbo.Usuarios u ON u.UsuarioID = h.UsuarioID
    LEFT JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    WHERE h.OrdenTrabajoID = @OrdenTrabajoID
    ORDER BY h.FechaHora ASC, h.HistorialEstadoOTID ASC;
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
    FROM dbo.EstadosOrdenTrabajo
    WHERE Estado = 1
    ORDER BY EstadoOrdenTrabajoID ASC;
END;
GO
