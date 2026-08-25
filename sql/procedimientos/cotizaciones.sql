/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Procedimientos almacenados de `Cotizaciones` (#60 a #64)

   Toda escritura pasa por acá: la API no emite INSERT, UPDATE ni
   DELETE directos (RNF-004, criterio 6). Las lecturas también.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la
   misma base. No lleva `USE`. La tabla se llama **`Cotizaciones`**, en
   singular: es la única del esquema que rompe esa convención.

   Códigos de error de negocio — el módulo estrena el rango 509xx:
     50901  faltan campos obligatorios
     50902  la cotización no existe
     50903  el diagnóstico no existe
     50904  transición de estado no permitida (#62)
     50905  el descuento supera el límite y no viene autorizado
     50906  el estado de cotización no existe
     50907  la cotización ya no admite cambios (#61, #62)
     50908  el servicio o el producto no existe o está inactivo (nombre en desuso: ver 50910)
     50909  la cotización ya generó una orden de trabajo (#63)
     50910  el servicio o el repuesto de la cotización no existe o está inactivo, al crearla
            (50908 ya significa otra cosa en este archivo desde el #63 — ver la nota en
            sp_Cotizaciones_Insertar)

   ============================================================
   ACÁ ES DONDE EL PRECIO SE CONGELA — leer antes de tocar nada
   ============================================================

   El #55 dedujo esto y el esquema lo confirma:

     ServiciosXCotizaciones   ..., HorasManoObra, CostoManoObra, Aprobado
     ProductosXCotizaciones   ..., Cantidad, PrecioUnitario, Aprobado

   **El diagnóstico dice qué hace falta; la cotización pone precio.**
   Y ese `PrecioUnitario` de la línea es el mismo que el #47 mostró
   como «precio aplicado en ese momento» en las órdenes de trabajo:
   **la cotización es donde el precio deja de moverse.**

   Consecuencia práctica, y es la regla que sostiene toda la
   trazabilidad de precios del sistema:

   - al precargar desde el diagnóstico (criterio 1), los precios
     salen del **catálogo vigente** —`Servicios.PrecioBase`,
     `Productos.PrecioVenta`— y **se copian** a las líneas;
   - de ahí en adelante son de la cotización, y **no cambian si
     cambia el catálogo**;
   - por eso las lecturas de este archivo **nunca** hacen `JOIN` con
     el catálogo para traer el precio. El `JOIN` con `Servicios` y
     `Productos` es sólo para el **nombre**. Es la misma trampa que
     el #47 documentó.

   ============================================================
   `Aprobado` ES `bit NOT NULL` — y eso decide el diseño del #62
   ============================================================

   Las dos tablas de líneas tienen `Aprobado bit **NOT NULL**`. O sea
   que **no hay un tercer valor para «todavía no resuelto»**.

   Así que este tiquete lo inicializa en **`0`**, y el #62 —que hace
   la aprobación parcial— **no puede distinguir «no aprobado» de «sin
   resolver» mirando la línea**. Tiene que mirar **el estado de la
   cotización**: mientras esté en `'Pendiente'` o `'Enviada'`, ningún
   `Aprobado = 0` significa «rechazado», significa «sin resolver».

   Está anotado también en el #62. Si se quisiera el tercer valor,
   habría que hacer la columna nullable — y eso cambia el DDL.
   ============================================================ */

/* ------------------------------------------------------------
   Semilla de `EstadosCotizaciones` y de la configuración (#60)

   Dos tablas vacías que bloquean este tiquete:

     EstadosCotizaciones      0 filas
     ConfiguracionesGenerales 0 filas  ← y ahí vive `LimiteDescuentos`

   Los estados que el módulo necesita, mirando los cuatro tiquetes:

     Pendiente   ← nace acá (#60)
     Enviada     ← el #61
     Aprobada, Rechazada, Vencida  ← el #62

   Se siembran los cinco, por lo mismo que el #49 y el #55: sembrar
   uno ahora obligaría a sembrar cuatro después.

   Y `ConfiguracionesGenerales`, que es de donde sale el
   **`LimiteDescuentos`** del criterio 3 — la columna existe, así que
   el «límite configurado» tiene dónde vivir y no hay que inventarlo.
   Se siembra una fila con valores razonables si la tabla está vacía;
   si ya hay una, no se toca.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_SembrarCatalogos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_SembrarCatalogos;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_SembrarCatalogos
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.EstadosCotizaciones (Codigo, Nombre, Estado)
    SELECT e.Codigo, e.Nombre, 1
    /*
     * `'Aprobada parcialmente'` la agrega el **#62** (§2.a de su documento): la aprobación puede ser
     * parcial y `'Aprobada'` a secas perdería el matiz — y el #63 necesita saber que sólo parte del
     * documento está autorizada antes de copiarlo a una orden de trabajo.
     */
    FROM (VALUES ('PENDIENTE', 'Pendiente'), ('ENVIADA', 'Enviada'), ('APROBADA', 'Aprobada'),
                 ('APROBADA_PARCIAL', 'Aprobada parcialmente'), ('RECHAZADA', 'Rechazada'), ('VENCIDA', 'Vencida')) AS e(Codigo, Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosCotizaciones x WHERE LOWER(x.Nombre) = LOWER(e.Nombre));

    /*
     * La configuración general. Una sola fila: es la configuración del taller, no una lista.
     *
     * `LimiteDescuentos = 10` (por ciento) es un valor de arranque, **no un dato del enunciado**:
     * el criterio 3 habla del «límite configurado» y esto le da uno. Se cambia desde la base o
     * desde la pantalla de configuración que corresponda.
     *
     * `FormatoCodigos` es `varchar(20)`, así que la plantilla va corta: `'XXX-AAAA-0000'` describe
     * el formato que el #49 dejó como patrón (prefijo, año, cuatro dígitos).
     */
    IF NOT EXISTS (SELECT 1 FROM dbo.ConfiguracionesGenerales)
    BEGIN
        INSERT INTO dbo.ConfiguracionesGenerales
            (NombreTaller, IdentificacionJuridica, Direccion, Telefono, Correo, Moneda,
             FormatoCodigos, LimiteDescuentos, PorcentajeImpuestoDefault,
             HorarioApertura, HorarioCierre, PlazoGarantiasDefault, ExistenciaMinimaDefault)
        VALUES
            ('Taller Mecánico', '3101000000', 'San José, Costa Rica', '2222-0000', 'info@taller.cr', 'CRC',
             'XXX-AAAA-0000', 10, 13,
             '08:00', '17:00', 90, 2);
    END

    /* El IVA, que el cálculo de impuestos necesita. El #55 ya lo siembra; esto lo respeta. */
    INSERT INTO dbo.Impuestos (Nombre, Porcentaje, Estado)
    SELECT 'IVA', 13, 1 WHERE NOT EXISTS (SELECT 1 FROM dbo.Impuestos WHERE LOWER(Nombre) = 'iva');

    SELECT
        Estados          = (SELECT COUNT(*) FROM dbo.EstadosCotizaciones),
        Configuraciones  = (SELECT COUNT(*) FROM dbo.ConfiguracionesGenerales),
        LimiteDescuentos = (SELECT TOP 1 LimiteDescuentos FROM dbo.ConfiguracionesGenerales ORDER BY ConfiguracionID),
        Impuestos        = (SELECT COUNT(*) FROM dbo.Impuestos);
END;
GO

/* ------------------------------------------------------------
   Los permisos que faltaban  (#60, §2.c y decisión T1)

   Dos problemas distintos:

   1. **El catálogo no tiene módulo `cotizaciones`.** Los de
      `ordenes` sí existen, pero del #60 al #64 no hay ninguna clave.
   2. **El criterio 3 nombra un permiso `'Aplicar descuentos'` que no
      existe.** Séptima vez en estas fases que un criterio nombra un
      permiso inexistente.

   Se agregan cuatro, con el formato `modulo/pantalla` del catálogo:

     cotizaciones/consultar          ver y listar (#64)
     cotizaciones/registrar          generar y modificar (#60, #61)
     cotizaciones/resolver           aprobar o rechazar (#62)
     cotizaciones/aplicar-descuento  el permiso del criterio 3

   El nombre del cuarto sigue el de **`ventas/aplicar-descuento`**,
   que ya estaba en el catálogo: el proyecto ya tenía una clave para
   esa misma capacidad en otro módulo, y usar otro formato habría
   dejado dos convenciones.

   Asignación, medida y no supuesta:
   - `consultar` y `registrar` a quien ya tiene
     `diagnosticos/registrar` (quien cotiza es quien diagnosticó);
   - `resolver` y `aplicar-descuento` a quien ya tiene
     `ventas/aplicar-descuento` **o** `diagnosticos/aprobar`, que son
     los roles de decisión.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'cotizaciones', 1
FROM (VALUES
        ('cotizaciones/consultar',         'Ver y consultar cotizaciones'),
        ('cotizaciones/registrar',         'Generar y modificar cotizaciones'),
        ('cotizaciones/resolver',          'Aprobar o rechazar cotizaciones'),
        ('cotizaciones/aplicar-descuento', 'Autorizar descuentos sobre el límite configurado')
     ) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre IN ('cotizaciones/consultar', 'cotizaciones/registrar')) AS nuevo
WHERE EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
        WHERE pr.RolID = r.RolID AND p.Nombre = 'diagnosticos/registrar')
  AND NOT EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre IN ('cotizaciones/resolver', 'cotizaciones/aplicar-descuento')) AS nuevo
WHERE EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
        WHERE pr.RolID = r.RolID AND p.Nombre IN ('ventas/aplicar-descuento', 'diagnosticos/aprobar'))
  AND NOT EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Cotizaciones_PrecargarDesdeDiagnostico  (#60, criterio 1)

   Lo que el diálogo necesita para abrirse: los datos del cliente y
   del vehículo, y **las líneas del diagnóstico con su precio del
   catálogo vigente**.

   Es una **lectura**, no una escritura: devuelve la propuesta y el
   usuario la ajusta antes de guardar. Los precios que salen de acá
   son los que se van a **congelar** al insertar (ver el encabezado).

   Los servicios traen `HorasManoObra` sugerida desde
   `Diagnosticos.ManoObraEstimadaHoras` **repartida entre ellos**: el
   diagnóstico estima las horas del trabajo completo y
   `ServiciosXDiagnosticos` no las desglosa —no tiene columna—, así
   que repartir en partes iguales es la única propuesta honesta. El
   usuario las corrige.

   Valida la precondición **antes** de devolver nada
   (`sp_Diagnosticos_ValidarCotizable`, del #58): abrir el diálogo de
   un diagnóstico que no se puede cotizar sería ofrecer algo que va a
   fallar al guardar.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_PrecargarDesdeDiagnostico', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_PrecargarDesdeDiagnostico;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_PrecargarDesdeDiagnostico
    @DiagnosticoID INT
AS
BEGIN
    SET NOCOUNT ON;

    /* Criterio 5 del #60 y criterio 3 del #58, los dos en un solo lugar. */
    EXEC dbo.sp_Diagnosticos_ValidarCotizable @DiagnosticoID = @DiagnosticoID;

    DECLARE @Servicios INT = (SELECT COUNT(*) FROM dbo.ServiciosXDiagnosticos WHERE DiagnosticoID = @DiagnosticoID);
    DECLARE @Horas DECIMAL(18, 2) = (SELECT ManoObraEstimadaHoras FROM dbo.Diagnosticos WHERE DiagnosticoID = @DiagnosticoID);

    SELECT
        d.DiagnosticoID,
        re.ClienteID,
        cl.Nombre AS ClienteNombre,
        re.VehiculoID,
        v.Placa,
        ma.Nombre AS Marca,
        mo.Nombre AS Modelo,
        re.CodigoRecepcion,
        d.ProblemasEncontrados,
        d.Recomendaciones,
        d.ManoObraEstimadaHoras,
        d.CostoEstimado,
        /* El límite de descuento vigente, para que la pantalla sepa cuándo pedir autorización. */
        LimiteDescuentos = (SELECT TOP 1 LimiteDescuentos FROM dbo.ConfiguracionesGenerales ORDER BY ConfiguracionID),
        /*
         * Los servicios recomendados con su **precio del catálogo vigente** y las horas repartidas.
         * `NULLIF(@Servicios, 0)` evita la división por cero cuando el diagnóstico no tiene
         * servicios.
         */
        Servicios = ISNULL((
            SELECT sv.ServicioID AS servicioId, sv.Nombre AS nombre, sv.CodigoInterno AS codigoInterno,
                   horasSugeridas = CAST(ISNULL(@Horas, 0) / NULLIF(@Servicios, 0) AS DECIMAL(18, 2)),
                   precioCatalogo = sv.PrecioBase,
                   porcentajeImpuesto = ISNULL(im.Porcentaje, 0)
            FROM dbo.ServiciosXDiagnosticos sxd
            INNER JOIN dbo.Servicios sv ON sv.ServicioID = sxd.ServicioID
            LEFT  JOIN dbo.Impuestos im ON im.ImpuestoID = sv.ImpuestoID
            WHERE sxd.DiagnosticoID = d.DiagnosticoID
            ORDER BY sv.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        /* Los repuestos, con su cantidad del diagnóstico y su precio del catálogo vigente. */
        Repuestos = ISNULL((
            SELECT pr.ProductoID AS productoId, pr.Nombre AS nombre, pr.CodigoInterno AS codigoInterno,
                   rxd.Cantidad AS cantidad, precioCatalogo = pr.PrecioVenta,
                   porcentajeImpuesto = ISNULL(im.Porcentaje, 0),
                   existenciaDisponible = ISNULL((SELECT SUM(ex.ExistenciaActual)
                                                  FROM dbo.ExistenciasProductos ex
                                                  WHERE ex.ProductoID = pr.ProductoID), 0)
            FROM dbo.RepuestosXDiagnosticos rxd
            INNER JOIN dbo.Productos pr ON pr.ProductoID = rxd.ProductoID
            LEFT  JOIN dbo.Impuestos im ON im.ImpuestoID = pr.ImpuestoID
            WHERE rxd.DiagnosticoID = d.DiagnosticoID
            ORDER BY pr.Nombre ASC
            FOR JSON PATH
        ), '[]')
    FROM dbo.Diagnosticos d
    INNER JOIN dbo.Recepciones      re ON re.RecepcionID       = d.RecepcionID
    INNER JOIN dbo.Clientes         cl ON cl.ClienteID         = re.ClienteID
    INNER JOIN dbo.Vehiculos        v  ON v.VehiculoID         = re.VehiculoID
    LEFT  JOIN dbo.MarcasVehiculos  ma ON ma.MarcaVehiculoID   = v.MarcaID
    LEFT  JOIN dbo.ModelosVehiculos mo ON mo.ModeloVehiculoID  = v.ModeloID
    WHERE d.DiagnosticoID = @DiagnosticoID;
END;
GO

/* ------------------------------------------------------------
   sp_Cotizaciones_ListarEstados  (#64)

   El catálogo de estados **con los ids de la base**, para el
   filtro del criterio 2.

   Sin esto la pantalla los tomaba de una constante del front
   numerada 1..5, y en la base son los IDENTITY que quedaron al
   sembrarlos —4..8, más el sexto que agregó el #62—: filtrar
   'Pendiente' consultaba el id 1, que no existe, y la lista
   salía vacía sin ningún error. Y 'Aprobada parcialmente' no se
   podía filtrar porque la constante no lo tenía.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_ListarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_ListarEstados;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_ListarEstados
AS
BEGIN
    SET NOCOUNT ON;

    SELECT EstadoCotizacionID AS Id, Nombre, Estado
    FROM dbo.EstadosCotizaciones
    ORDER BY EstadoCotizacionID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Cotizaciones_Listar  (#60 y #64)

   La lectura del módulo, con las dos listas anidadas como JSON.

   **El precio sale de la línea, no del catálogo.** El `JOIN` con
   `Servicios` y `Productos` es sólo para el nombre y el código: si
   trajera el precio de ahí, la cotización mostraría el precio de hoy
   y no el que se congeló. Es la misma trampa que el #47 documentó
   para las órdenes, y acá es todavía más importante porque **esta es
   la tabla donde el precio se congela**.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_Listar;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_Listar
    @CotizacionID        INT       = NULL,
    @DiagnosticoID       INT       = NULL,
    @ClienteID           INT       = NULL,
    @VehiculoID          INT       = NULL,
    @EstadoCotizacionID  INT       = NULL,
    @Desde               DATETIME2 = NULL,
    @Hasta               DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        co.CotizacionID,
        co.CodigoCotizacion,
        co.DiagnosticoID,
        re.CodigoRecepcion,
        co.ClienteID,
        cl.Nombre AS ClienteNombre,
        co.VehiculoID,
        v.Placa,
        ma.Nombre AS Marca,
        mo.Nombre AS Modelo,
        co.FechaEmision,
        co.FechaVencimiento,
        co.Subtotal,
        co.Impuestos,
        co.Descuentos,
        co.Total,
        co.Condiciones,
        co.EstadoCotizacionID,
        ec.Nombre AS Estado,
        co.UsuarioResuelveID,
        UsuarioResuelveNombre = ISNULL(em.Nombre, u.NombreUsuario),
        co.FechaResolucion,
        /*
         * `Vencida` es un estado del catálogo, pero también una condición del reloj: una cotización
         * `'Enviada'` cuya `FechaVencimiento` ya pasó **está vencida de hecho**, aunque nadie haya
         * cambiado su estado. Se devuelve como bandera para que la pantalla lo muestre sin que haga
         * falta un proceso que recorra la tabla cambiando estados.
         *
         * **«Sin resolución» se mide con `UsuarioResuelveID IS NULL`, no con los nombres de los
         * estados** (§2.c del #64): la columna la llena el #62 y no depende de que alguien renombre
         * `'Enviada'` algún día. Y así una vencida **ya resuelta no se destaca**, que es lo que el
         * criterio 3 pide — dice *sin resolución*.
         *
         * El «hoy» es el del servidor de base, no el del navegador del usuario.
         */
        EstaVencida = CAST(CASE
            WHEN co.FechaVencimiento IS NOT NULL
                 AND co.FechaVencimiento < SYSDATETIME()
                 AND co.UsuarioResuelveID IS NULL
            THEN 1 ELSE 0 END AS BIT),
        Servicios = ISNULL((
            SELECT sxc.ServicioID AS id, sxc.ServicioID AS servicioId,
                   sv.Nombre AS nombre, sv.CodigoInterno AS codigoInterno,
                   sxc.HorasManoObra AS horasManoObra, sxc.CostoManoObra AS costoManoObra,
                   sxc.Aprobado AS aprobado
            FROM dbo.ServiciosXCotizaciones sxc
            LEFT JOIN dbo.Servicios sv ON sv.ServicioID = sxc.ServicioID
            WHERE sxc.CotizacionID = co.CotizacionID
            ORDER BY sxc.ServicioID ASC
            FOR JSON PATH
        ), '[]'),
        Repuestos = ISNULL((
            SELECT pxc.ProductoID AS id, pxc.ProductoID AS productoId,
                   pr.Nombre AS nombre, pr.CodigoInterno AS codigoInterno,
                   pxc.Cantidad AS cantidad, pxc.PrecioUnitario AS precioUnitario,
                   pxc.Aprobado AS aprobado
            FROM dbo.ProductosXCotizaciones pxc
            LEFT JOIN dbo.Productos pr ON pr.ProductoID = pxc.ProductoID
            WHERE pxc.CotizacionID = co.CotizacionID
            ORDER BY pxc.ProductoID ASC
            FOR JSON PATH
        ), '[]')
    FROM dbo.Cotizaciones co
    INNER JOIN dbo.Diagnosticos         d  ON d.DiagnosticoID       = co.DiagnosticoID
    INNER JOIN dbo.Recepciones          re ON re.RecepcionID        = d.RecepcionID
    INNER JOIN dbo.Clientes             cl ON cl.ClienteID          = co.ClienteID
    INNER JOIN dbo.Vehiculos            v  ON v.VehiculoID          = co.VehiculoID
    LEFT  JOIN dbo.MarcasVehiculos      ma ON ma.MarcaVehiculoID    = v.MarcaID
    LEFT  JOIN dbo.ModelosVehiculos     mo ON mo.ModeloVehiculoID   = v.ModeloID
    LEFT  JOIN dbo.EstadosCotizaciones  ec ON ec.EstadoCotizacionID = co.EstadoCotizacionID
    LEFT  JOIN dbo.Usuarios             u  ON u.UsuarioID           = co.UsuarioResuelveID
    LEFT  JOIN dbo.Empleados            em ON em.EmpleadoID         = u.EmpleadoID
    WHERE (@CotizacionID       IS NULL OR co.CotizacionID       = @CotizacionID)
      AND (@DiagnosticoID      IS NULL OR co.DiagnosticoID      = @DiagnosticoID)
      AND (@ClienteID          IS NULL OR co.ClienteID          = @ClienteID)
      AND (@VehiculoID         IS NULL OR co.VehiculoID         = @VehiculoID)
      AND (@EstadoCotizacionID IS NULL OR co.EstadoCotizacionID = @EstadoCotizacionID)
      /*
       * **El rango se interpreta en hora del taller, no en UTC.**
       *
       * El filtro es un calendario: el usuario elige el día 20 y espera lo emitido el 20 *para él*.
       * Pero `FechaEmision` la pone `SYSDATETIME()` y el contenedor de la base corre en UTC, así que
       * comparar contra la medianoche cruda del parámetro corría el corte seis horas: una cotización
       * emitida a las 20:00 del día 20 en Costa Rica se guarda como 02:00 del 21 en UTC y **no
       * aparecía** al filtrar el 20. Medido antes de tocar nada.
       *
       * `AT TIME ZONE` traduce el borde del día del taller a UTC y deja la comparación del lado
       * correcto. Costa Rica no tiene horario de verano, así que la conversión es exacta todo el año.
       */
      AND (@Desde              IS NULL OR co.FechaEmision      >= CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2))
      /*
       * **La frontera del último día** (§2.b del #64). `@Hasta` se interpreta como un **día
       * inclusivo**: `FechaEmision` es `datetime2`, así que `< @Hasta` con la fecha a medianoche
       * dejaría fuera todo el último día. `DATEADD(DAY, 1, CAST(@Hasta AS DATE))` lo incluye
       * completo.
       *
       * Difiere de la convención cerrado-abierto del #52 y del #59, donde el front mandaba el
       * límite exclusivo. Acá el límite lo cierra el procedimiento, y queda anotado en
       * `docs/DUDAS-41-65.md` porque es una inconsistencia deliberada: es la lectura que un usuario
       * espera de «hasta el 31».
       */
      AND (@Hasta              IS NULL OR co.FechaEmision      <  CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2) AT TIME ZONE 'Central America Standard Time' AT TIME ZONE 'UTC' AS DATETIME2))
    ORDER BY co.FechaEmision DESC, co.CotizacionID DESC;
END;
GO

/* ------------------------------------------------------------
   Los dos procedimientos de línea  (#60, criterio 6)

   El criterio 6 los nombra, así que existen. Los dos corren **dentro
   de la transacción** de `sp_Cotizaciones_Insertar` y **no abren una
   propia**: si cada uno abriera la suya, un fallo en la tercera línea
   dejaría las dos primeras guardadas.

   El alta las inserta por lote (`OPENJSON`) por lo mismo que el #53 y
   el #55; existen igual porque el #61 necesita agregar una línea a
   una cotización ya creada.

   **`Aprobado` se inicializa en `0`**, que es lo único que la columna
   admite (`bit NOT NULL`). Ver el encabezado: eso obliga al #62 a
   mirar el estado de la cotización para saber si un `0` significa
   «rechazado» o «sin resolver».
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ServiciosXCotizaciones_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ServiciosXCotizaciones_Insertar;
GO

CREATE PROCEDURE dbo.sp_ServiciosXCotizaciones_Insertar
    @CotizacionID  INT,
    @ServicioID    INT,
    @HorasManoObra DECIMAL(18, 2) = NULL,
    @CostoManoObra DECIMAL(18, 2) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Cotizaciones WHERE CotizacionID = @CotizacionID)
    BEGIN
        THROW 50902, 'La cotización no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Servicios WHERE ServicioID = @ServicioID AND Estado = 1)
    BEGIN
        THROW 50908, 'El servicio seleccionado no existe o está inactivo.', 1;
    END

    /*
     * A diferencia del diagnóstico, acá el mismo servicio **dos veces sí tiene sentido**: la tabla
     * tiene clave propia (`ServicioID`) y horas por línea, así que dos líneas del mismo
     * servicio con horas distintas son dos trabajos distintos. No se deduplica.
     */
    INSERT INTO dbo.ServiciosXCotizaciones (CotizacionID, ServicioID, HorasManoObra, CostoManoObra, Aprobado)
    VALUES (@CotizacionID, @ServicioID, @HorasManoObra, @CostoManoObra, 0);
END;
GO

IF OBJECT_ID('dbo.sp_ProductosXCotizaciones_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ProductosXCotizaciones_Insertar;
GO

CREATE PROCEDURE dbo.sp_ProductosXCotizaciones_Insertar
    @CotizacionID   INT,
    @ProductoID     INT,
    @Cantidad       DECIMAL(18, 2),
    @PrecioUnitario DECIMAL(18, 2)
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Cotizaciones WHERE CotizacionID = @CotizacionID)
    BEGIN
        THROW 50902, 'La cotización no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID AND Estado = 1)
    BEGIN
        THROW 50908, 'El repuesto seleccionado no existe o está inactivo.', 1;
    END

    IF ISNULL(@Cantidad, 0) <= 0
    BEGIN
        THROW 50901, 'La cantidad del repuesto debe ser mayor que cero.', 1;
    END

    IF @PrecioUnitario IS NULL OR @PrecioUnitario < 0
    BEGIN
        THROW 50901, 'El precio unitario del repuesto es obligatorio y no puede ser negativo.', 1;
    END

    INSERT INTO dbo.ProductosXCotizaciones (CotizacionID, ProductoID, Cantidad, PrecioUnitario, Aprobado)
    VALUES (@CotizacionID, @ProductoID, @Cantidad, @PrecioUnitario, 0);
END;
GO

/* ------------------------------------------------------------
   sp_Cotizaciones_Recalcular  (#60, criterios 2 y 3)

   **Quien calcula los totales es el procedimiento, no el llamador**
   (§2.b). Es la única forma de que subtotal, impuestos y total sean
   consistentes con el detalle sin importar quién llame a la API: si
   vinieran del front, cualquiera podría mandar un total que no
   corresponde a sus líneas — y este documento es el que el cliente
   firma.

   Lo llaman el alta (#60) y la edición (#61), así que vive aparte.

   **El impuesto se calcula por línea**, con el porcentaje del
   catálogo de cada servicio y producto. Un repuesto exento y uno
   gravado en la misma cotización dan impuestos distintos, y aplicar
   un porcentaje único sobre el subtotal los mezclaría.

   **El descuento se resta del total, después de los impuestos.** Es
   la interpretación conservadora: descontar antes de calcular el
   impuesto **reduciría el impuesto**, y eso es una decisión fiscal
   que no me corresponde tomar. Queda anotado en el PR.

   Criterio 3: el descuento sobre el límite exige autorización. El
   límite sale de `ConfiguracionesGenerales.LimiteDescuentos` —una
   columna que **sí existe**— y se interpreta como **porcentaje del
   subtotal más impuestos**, que es lo que un límite de descuento
   significa en un taller. Si `@DescuentoAutorizado` no viene, se
   rechaza con el 50905.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_Recalcular', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_Recalcular;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_Recalcular
    @CotizacionID        INT,
    /** NULL conserva el descuento que ya tiene la cotización. */
    @Descuentos          DECIMAL(18, 2) = NULL,
    @DescuentoAutorizado BIT            = 0
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Cotizaciones WHERE CotizacionID = @CotizacionID)
    BEGIN
        THROW 50902, 'La cotización no existe.', 1;
    END

    SET @Descuentos = ISNULL(@Descuentos, (SELECT Descuentos FROM dbo.Cotizaciones WHERE CotizacionID = @CotizacionID));
    SET @Descuentos = ISNULL(@Descuentos, 0);

    /* El subtotal: la mano de obra de los servicios más los repuestos por su cantidad. */
    DECLARE @SubtotalServicios DECIMAL(18, 2) =
        ISNULL((SELECT SUM(ISNULL(CostoManoObra, 0)) FROM dbo.ServiciosXCotizaciones WHERE CotizacionID = @CotizacionID), 0);

    DECLARE @SubtotalRepuestos DECIMAL(18, 2) =
        ISNULL((SELECT SUM(Cantidad * PrecioUnitario) FROM dbo.ProductosXCotizaciones WHERE CotizacionID = @CotizacionID), 0);

    DECLARE @Subtotal DECIMAL(18, 2) = @SubtotalServicios + @SubtotalRepuestos;

    /* El impuesto, **por línea**: cada servicio y cada producto con el porcentaje de su impuesto. */
    DECLARE @ImpuestoServicios DECIMAL(18, 2) =
        ISNULL((SELECT SUM(ISNULL(sxc.CostoManoObra, 0) * ISNULL(im.Porcentaje, 0) / 100.0)
                FROM dbo.ServiciosXCotizaciones sxc
                LEFT JOIN dbo.Servicios sv ON sv.ServicioID = sxc.ServicioID
                LEFT JOIN dbo.Impuestos im ON im.ImpuestoID = sv.ImpuestoID
                WHERE sxc.CotizacionID = @CotizacionID), 0);

    DECLARE @ImpuestoRepuestos DECIMAL(18, 2) =
        ISNULL((SELECT SUM(pxc.Cantidad * pxc.PrecioUnitario * ISNULL(im.Porcentaje, 0) / 100.0)
                FROM dbo.ProductosXCotizaciones pxc
                LEFT JOIN dbo.Productos pr ON pr.ProductoID = pxc.ProductoID
                LEFT JOIN dbo.Impuestos im ON im.ImpuestoID = pr.ImpuestoID
                WHERE pxc.CotizacionID = @CotizacionID), 0);

    DECLARE @Impuestos DECIMAL(18, 2) = @ImpuestoServicios + @ImpuestoRepuestos;

    /*
     * Criterio 3. El límite es un **porcentaje** sobre subtotal + impuestos, que es lo que un
     * límite de descuento significa en un taller. Con la base en cero no hay descuento posible que
     * validar, así que sólo se compara si hay algo que descontar.
     */
    DECLARE @Base DECIMAL(18, 2) = @Subtotal + @Impuestos;
    DECLARE @Limite DECIMAL(18, 2) =
        ISNULL((SELECT TOP 1 LimiteDescuentos FROM dbo.ConfiguracionesGenerales ORDER BY ConfiguracionID), 0);

    /*
     * El descuento no puede dejar el total en negativo: un descuento mayor que la base es un error
     * de tipeo, no una cortesía.
     */
    IF @Descuentos > @Base
    BEGIN
        THROW 50901, 'El descuento no puede ser mayor que el total del documento.', 1;
    END

    IF @Descuentos > 0 AND @Base > 0
    BEGIN
        DECLARE @Porcentaje DECIMAL(18, 4) = @Descuentos * 100.0 / @Base;

        IF @Porcentaje > @Limite AND ISNULL(@DescuentoAutorizado, 0) = 0
        BEGIN
            DECLARE @Mensaje VARCHAR(400) =
                CONCAT('El descuento de ', CAST(CAST(@Porcentaje AS DECIMAL(18, 2)) AS VARCHAR),
                       '% supera el límite configurado de ', CAST(CAST(@Limite AS DECIMAL(18, 2)) AS VARCHAR),
                       '%. Requiere autorización de un usuario con el permiso de aplicar descuentos.');

            THROW 50905, @Mensaje, 1;
        END
    END

    UPDATE dbo.Cotizaciones
    SET Subtotal   = @Subtotal,
        Impuestos  = @Impuestos,
        Descuentos = @Descuentos,
        Total      = @Base - @Descuentos
    WHERE CotizacionID = @CotizacionID;
END;
GO

/* ------------------------------------------------------------
   sp_Cotizaciones_Insertar  (#60, criterios 2 a 6)

   El alta completa, **en una transacción**: la cabecera, las dos
   listas de líneas y el recálculo de los totales. `ROLLBACK` completo
   ante cualquier error (criterio 6).

   **Los totales los calcula el procedimiento** (§2.b), no el
   llamador. Es la única forma de que subtotal, impuestos y total sean
   consistentes con el detalle sin importar quién llame a la API: si
   vinieran del front, cualquiera podría mandar un total que no
   corresponde a sus líneas — y este documento es el que el cliente
   firma.

   El impuesto se calcula **por línea**, con el porcentaje del
   catálogo de cada servicio y producto: un repuesto exento y uno
   gravado en la misma cotización dan impuestos distintos, y un
   porcentaje único sobre el subtotal los mezclaría.

   **El descuento se resta después de los impuestos** y se aplica al
   total, no al subtotal. Es la interpretación conservadora: descontar
   antes de calcular el impuesto reduciría el impuesto, y eso es una
   decisión fiscal que no me corresponde tomar. Queda anotado.

   El consecutivo usa el patrón del #49 —cuarto de cinco— con prefijo
   `COT-`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_Insertar;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_Insertar
    @DiagnosticoID          INT,
    @FechaVencimiento       DATETIME2      = NULL,
    @Condiciones            VARCHAR(500)   = NULL,
    @Descuentos             DECIMAL(18, 2) = 0,
    /** `[{"servicioId":1,"horasManoObra":2,"costoManoObra":50000}]` */
    @Servicios              NVARCHAR(MAX)  = NULL,
    /** `[{"productoId":1,"cantidad":2,"precioUnitario":32000}]` */
    @Repuestos              NVARCHAR(MAX)  = NULL,
    /**
     * Criterio 3: `1` cuando el descuento supera el límite **y quien opera tiene el permiso**
     * `cotizaciones/aplicar-descuento`. La API lo pone según el permiso del usuario; el
     * procedimiento sólo comprueba que venga.
     */
    @DescuentoAutorizado    BIT            = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Condiciones = NULLIF(LTRIM(RTRIM(ISNULL(@Condiciones, ''))), '');
    SET @Descuentos  = ISNULL(@Descuentos, 0);

    IF @DiagnosticoID IS NULL
    BEGIN
        THROW 50901, 'Debe indicar el diagnóstico que se va a cotizar.', 1;
    END

    IF @Descuentos < 0
    BEGIN
        THROW 50901, 'El descuento no puede ser negativo.', 1;
    END

    /* Criterio 5 del #60 y criterio 3 del #58, los dos en el mismo procedimiento del #58. */
    EXEC dbo.sp_Diagnosticos_ValidarCotizable @DiagnosticoID = @DiagnosticoID;

    DECLARE @ClienteID INT, @VehiculoID INT;

    SELECT @ClienteID = re.ClienteID, @VehiculoID = re.VehiculoID
    FROM dbo.Diagnosticos d
    INNER JOIN dbo.Recepciones re ON re.RecepcionID = d.RecepcionID
    WHERE d.DiagnosticoID = @DiagnosticoID;

    DECLARE @EstadoPendiente INT =
        (SELECT TOP 1 EstadoCotizacionID FROM dbo.EstadosCotizaciones WHERE LOWER(Nombre) = 'pendiente' ORDER BY EstadoCotizacionID);

    IF @EstadoPendiente IS NULL
    BEGIN
        THROW 50906, 'Falta el estado ''Pendiente'' en el catálogo. Ejecute sp_Cotizaciones_SembrarCatalogos.', 1;
    END

    /*
     * `FechaVencimiento`: el issue no dice cuántos días y `ConfiguracionesGenerales` no tiene un
     * plazo de cotización (tiene `PlazoGarantiasDefault`, que es otra cosa). Se usan **15 días**
     * como valor de arranque, y el parámetro es opcional para que la pantalla lo deje editar — que
     * es mejor que esconder el número en el código.
     */
    SET @FechaVencimiento = ISNULL(@FechaVencimiento, DATEADD(DAY, 15, SYSDATETIME()));

    BEGIN TRANSACTION;

    /* El consecutivo, centralizado desde el #133 (sql/procedimientos/transversales.sql). */
    DECLARE @Codigo VARCHAR(20);
    EXEC dbo.sp_Consecutivos_Generar @TipoDocumento = 'COTIZACION', @Fecha = NULL, @Codigo = @Codigo OUTPUT;

    /* La cabecera se inserta con totales en cero y se recalcula después de las líneas. */
    INSERT INTO dbo.Cotizaciones
        (CodigoCotizacion, DiagnosticoID, ClienteID, VehiculoID, FechaEmision, FechaVencimiento,
         Subtotal, Impuestos, Descuentos, Total, Condiciones, EstadoCotizacionID)
    VALUES
        (@Codigo, @DiagnosticoID, @ClienteID, @VehiculoID, SYSDATETIME(), @FechaVencimiento,
         0, 0, @Descuentos, 0, @Condiciones, @EstadoPendiente);

    DECLARE @CotizacionID INT = CAST(SCOPE_IDENTITY() AS INT);

    /*
     * Las dos listas se **validan antes de insertarlas**, y no se dejan filtrar por el
     * `INNER JOIN` de más abajo — mismo criterio y mismo bug ya corregido en
     * `sp_Diagnosticos_Insertar`: sin esto, un `servicioId`/`productoId` que no existe o está
     * inactivo desaparecía en silencio (la cotización se creaba con `201` y esa línea, sin más,
     * no estaba — indistinguible de un guardado correcto para quien la mandó).
     *
     * **`50910`, no `50908`**: el header de este archivo documenta `50908` como "el servicio o el
     * producto no existe o está inactivo", pero el #63 reusó ese mismo número para un significado
     * distinto ("el documento no está aprobado", mapeado a 409 en el service) sin actualizar el
     * header — un desfase de código/documentación ya existente, ajeno a este fix. Se usa el
     * primer número libre del rango (`50910`) para no volver a chocar.
     */
    IF @Servicios IS NOT NULL AND EXISTS (
        SELECT 1
        FROM OPENJSON(@Servicios) WITH (servicioId INT '$.servicioId') j
        WHERE NOT EXISTS (SELECT 1 FROM dbo.Servicios sv WHERE sv.ServicioID = j.servicioId AND sv.Estado = 1))
    BEGIN
        THROW 50910, 'El servicio seleccionado no existe o está inactivo.', 1;
    END

    IF @Repuestos IS NOT NULL AND EXISTS (
        SELECT 1
        FROM OPENJSON(@Repuestos) WITH (productoId INT '$.productoId') j
        WHERE NOT EXISTS (SELECT 1 FROM dbo.Productos pr WHERE pr.ProductoID = j.productoId AND pr.Estado = 1))
    BEGIN
        THROW 50910, 'El repuesto seleccionado no existe o está inactivo.', 1;
    END

    /*
     * Las líneas. El precio **viene del llamador** —que lo tomó de la precarga— y se guarda tal
     * cual: es el momento en que el precio se congela. El `JOIN` con el catálogo es sólo para
     * comprobar que el servicio o el producto exista y esté activo.
     */
    IF @Servicios IS NOT NULL
    BEGIN
        INSERT INTO dbo.ServiciosXCotizaciones (CotizacionID, ServicioID, HorasManoObra, CostoManoObra, Aprobado)
        SELECT @CotizacionID, j.servicioId, j.horasManoObra, j.costoManoObra, 0
        FROM OPENJSON(@Servicios) WITH (
                servicioId    INT            '$.servicioId',
                horasManoObra DECIMAL(18, 2) '$.horasManoObra',
                costoManoObra DECIMAL(18, 2) '$.costoManoObra') j
        INNER JOIN dbo.Servicios sv ON sv.ServicioID = j.servicioId AND sv.Estado = 1;
    END

    IF @Repuestos IS NOT NULL
    BEGIN
        INSERT INTO dbo.ProductosXCotizaciones (CotizacionID, ProductoID, Cantidad, PrecioUnitario, Aprobado)
        SELECT @CotizacionID, j.productoId, j.cantidad, j.precioUnitario, 0
        FROM OPENJSON(@Repuestos) WITH (
                productoId     INT            '$.productoId',
                cantidad       DECIMAL(18, 2) '$.cantidad',
                precioUnitario DECIMAL(18, 2) '$.precioUnitario') j
        INNER JOIN dbo.Productos pr ON pr.ProductoID = j.productoId AND pr.Estado = 1
        WHERE ISNULL(j.cantidad, 0) > 0 AND ISNULL(j.precioUnitario, -1) >= 0;
    END

    /* Criterio 2 y criterio 3: los totales y el control del descuento. */
    EXEC dbo.sp_Cotizaciones_Recalcular
        @CotizacionID = @CotizacionID, @Descuentos = @Descuentos,
        @DescuentoAutorizado = @DescuentoAutorizado;

    COMMIT TRANSACTION;

    EXEC dbo.sp_Cotizaciones_Listar @CotizacionID = @CotizacionID;
END;
GO

/* ============================================================
   #61 — Modificar y enviar la cotización
   ============================================================

   Dos reglas nuevas y una decisión de esquema.

   **Los estados.** §2.a del documento habla de `'Borrador'`, pero
   el #60 ya sembró el catálogo con **`'Pendiente'`** como estado
   inicial, y renombrarlo ahora obligaría a migrar filas ya
   guardadas para no ganar nada: `'Pendiente'` **es** el borrador.
   Queda anotado en `docs/DUDAS-41-65.md`.

   Editable: `'Pendiente'` y `'Enviada'`. No editable: `'Aprobada'`,
   `'Rechazada'` —las dos resueltas, criterio 4— y `'Vencida'`.

   **La fecha de envío no tiene columna.** `Cotizaciones` tiene
   `FechaEmision`, `FechaVencimiento` y `FechaResolucion`, pero
   **no `FechaEnvio`**. Se registra en `Bitacoras`, como el resto de
   los «quién y cuándo» de esta fase (#50, #56, #57, #58). **No se
   reusa `FechaEmision`**: la fija el #60 al generar y son cosas
   distintas.

   Y **«enviar» no es mandar un correo.** El criterio 3 pide
   registrar la fecha, cambiar el estado y mostrar un mensaje. Un
   servicio de correo es una integración que el proyecto no tiene y
   que nadie pidió; si se quiere, es otro tiquete.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Cotizaciones_ValidarEditable  (#61, criterios 1 y 4)

   Vive aparte porque la llaman la edición y el envío, y porque el
   #62 necesita la misma lectura del estado. Misma forma que
   `sp_Diagnosticos_ValidarEditable` del #56.

   **La regla está en el procedimiento, no en el botón** (trampa 5):
   esconder el botón es cortesía; lo que impide editar es esto.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_ValidarEditable', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_ValidarEditable;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_ValidarEditable
    @CotizacionID INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Estado VARCHAR(50), @Resuelta INT;

    SELECT @Estado = ec.Nombre, @Resuelta = CASE WHEN co.UsuarioResuelveID IS NULL THEN 0 ELSE 1 END
    FROM dbo.Cotizaciones co
    LEFT JOIN dbo.EstadosCotizaciones ec ON ec.EstadoCotizacionID = co.EstadoCotizacionID
    WHERE co.CotizacionID = @CotizacionID;

    IF @Estado IS NULL AND @Resuelta IS NULL
    BEGIN
        THROW 50902, 'La cotización no existe.', 1;
    END

    /*
     * El literal exacto del criterio 4. Se mira **el estado y también `UsuarioResuelveID`**: el
     * documento (§2.a) pide que los dos queden consistentes, y si por alguna razón no lo están, la
     * lectura más segura es la que **impide** editar.
     */
    IF LOWER(@Estado) IN ('aprobada', 'rechazada') OR @Resuelta = 1
    BEGIN
        THROW 50903, 'No se puede modificar una cotización ya resuelta.', 1;
    END

    /*
     * Vencida: **no es «resuelta»**, así que no lleva el literal del criterio 4. El criterio 1 sólo
     * habilita `'Pendiente'` y `'Enviada'`, y editar una vencida sería revivir un precio que ya
     * caducó sin dejar rastro de que caducó. Lo correcto es generar una nueva.
     */
    IF LOWER(@Estado) NOT IN ('pendiente', 'enviada')
    BEGIN
        DECLARE @Aviso VARCHAR(300) =
            CONCAT('Solo se puede modificar una cotización pendiente o enviada. Esta está en ''', @Estado, '''.');

        THROW 50903, @Aviso, 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Cotizaciones_Actualizar  (#61, criterios 1, 2, 4 y 6)

   La edición **reemplaza el detalle completo**: mismo patrón que
   `sp_PermisosXRoles_Asignar` (#23) y `sp_RolesXUsuarios_Asignar`
   (#24) — borrar lo que no viene e insertar lo nuevo, en la misma
   transacción que el recálculo.

   `NULL` en una lista **conserva** la que está; `'[]'` la vacía.
   Sin esa distinción no habría forma de quitar el último repuesto,
   y mandar sólo el descuento borraría las líneas.

   **Los precios llegan del llamador y se guardan tal cual.** El
   procedimiento **no** vuelve a leer el catálogo (§2.c): si lo
   hiciera, editar la cantidad de un repuesto «refrescaría» de paso
   su precio y rompería la trazabilidad que el #47 verifica. Un
   precio editado a mano es tan válido como el del catálogo — esto
   es una cotización, no una factura.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_Actualizar
    @CotizacionID        INT,
    /** NULL conserva la que está. */
    @FechaVencimiento    DATETIME2      = NULL,
    /** NULL conserva; cadena vacía limpia. */
    @Condiciones         VARCHAR(500)   = NULL,
    /** NULL conserva el descuento actual. */
    @Descuentos          DECIMAL(18, 2) = NULL,
    /** NULL conserva la lista; '[]' la vacía. */
    @Servicios           NVARCHAR(MAX)  = NULL,
    @Repuestos           NVARCHAR(MAX)  = NULL,
    @DescuentoAutorizado BIT            = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    /* Criterios 1 y 4, antes de tocar nada. */
    EXEC dbo.sp_Cotizaciones_ValidarEditable @CotizacionID = @CotizacionID;

    IF @Descuentos IS NOT NULL AND @Descuentos < 0
    BEGIN
        THROW 50901, 'El descuento no puede ser negativo.', 1;
    END

    BEGIN TRANSACTION;

    UPDATE dbo.Cotizaciones
    SET FechaVencimiento = ISNULL(@FechaVencimiento, FechaVencimiento),
        Condiciones      = CASE WHEN @Condiciones IS NULL THEN Condiciones
                                ELSE NULLIF(LTRIM(RTRIM(@Condiciones)), '') END
    WHERE CotizacionID = @CotizacionID;

    /*
     * Las líneas. **Se borran y se insertan**, no se hace un `MERGE`: las tablas puente no tienen
     * más datos que los que vienen, y un reemplazo completo es la única forma de que quitar una
     * línea signifique quitarla.
     *
     * Se pierde el `Aprobado` que el #62 hubiera marcado — y está bien: el criterio 4 impide editar
     * una cotización resuelta, así que no hay aprobaciones que pisar (§2.d).
     */
    IF @Servicios IS NOT NULL
    BEGIN
        DELETE FROM dbo.ServiciosXCotizaciones WHERE CotizacionID = @CotizacionID;

        INSERT INTO dbo.ServiciosXCotizaciones (CotizacionID, ServicioID, HorasManoObra, CostoManoObra, Aprobado)
        SELECT @CotizacionID, j.servicioId, j.horasManoObra, j.costoManoObra, 0
        FROM OPENJSON(@Servicios) WITH (
                servicioId    INT            '$.servicioId',
                horasManoObra DECIMAL(18, 2) '$.horasManoObra',
                costoManoObra DECIMAL(18, 2) '$.costoManoObra') j
        INNER JOIN dbo.Servicios sv ON sv.ServicioID = j.servicioId AND sv.Estado = 1;
    END

    IF @Repuestos IS NOT NULL
    BEGIN
        DELETE FROM dbo.ProductosXCotizaciones WHERE CotizacionID = @CotizacionID;

        INSERT INTO dbo.ProductosXCotizaciones (CotizacionID, ProductoID, Cantidad, PrecioUnitario, Aprobado)
        SELECT @CotizacionID, j.productoId, j.cantidad, j.precioUnitario, 0
        FROM OPENJSON(@Repuestos) WITH (
                productoId     INT            '$.productoId',
                cantidad       DECIMAL(18, 2) '$.cantidad',
                precioUnitario DECIMAL(18, 2) '$.precioUnitario') j
        INNER JOIN dbo.Productos pr ON pr.ProductoID = j.productoId AND pr.Estado = 1
        WHERE ISNULL(j.cantidad, 0) > 0 AND ISNULL(j.precioUnitario, -1) >= 0;
    END

    /* Criterio 2: el recálculo, con el mismo procedimiento del #60. */
    EXEC dbo.sp_Cotizaciones_Recalcular
        @CotizacionID = @CotizacionID, @Descuentos = @Descuentos,
        @DescuentoAutorizado = @DescuentoAutorizado;

    COMMIT TRANSACTION;

    EXEC dbo.sp_Cotizaciones_Listar @CotizacionID = @CotizacionID;
END;
GO

/* ------------------------------------------------------------
   sp_Cotizaciones_RegistrarEnvio  (#61, criterios 3, 5 y 6)

   Cambia el estado a `'Enviada'`. **La fecha de envío la registra
   la API en `Bitacoras`**, dentro de la misma transacción que este
   `UPDATE`: es el único lugar donde ese dato existe, así que
   perderlo dejaría una cotización «enviada» sin saber cuándo ni por
   quién. Misma decisión que la aprobación del #57.

   Por eso **este procedimiento no abre transacción propia**: corre
   dentro de la que abre el servicio.

   Se puede enviar desde `'Pendiente'` y **también desde
   `'Enviada'`**: reenviar una cotización que el cliente dice no
   haber recibido es normal, y cada envío deja su propio registro.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_RegistrarEnvio', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_RegistrarEnvio;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_RegistrarEnvio
    @CotizacionID INT
AS
BEGIN
    SET NOCOUNT ON;

    /* Las mismas dos reglas que la edición: una resuelta o vencida no se envía. */
    EXEC dbo.sp_Cotizaciones_ValidarEditable @CotizacionID = @CotizacionID;

    DECLARE @Enviada INT =
        (SELECT TOP 1 EstadoCotizacionID FROM dbo.EstadosCotizaciones WHERE LOWER(Nombre) = 'enviada' ORDER BY EstadoCotizacionID);

    IF @Enviada IS NULL
    BEGIN
        THROW 50906, 'Falta el estado ''Enviada'' en el catálogo. Ejecute sp_Cotizaciones_SembrarCatalogos.', 1;
    END

    /*
     * Una cotización con el vencimiento ya pasado **no se envía**: mandarle al cliente un documento
     * que nació vencido es peor que no mandarlo. Se corrige la fecha y se envía.
     */
    IF EXISTS (SELECT 1 FROM dbo.Cotizaciones
               WHERE CotizacionID = @CotizacionID
                 AND FechaVencimiento IS NOT NULL
                 AND FechaVencimiento < SYSDATETIME())
    BEGIN
        THROW 50904, 'La cotización ya venció. Actualice la fecha de vencimiento antes de enviarla.', 1;
    END

    UPDATE dbo.Cotizaciones
    SET EstadoCotizacionID = @Enviada
    WHERE CotizacionID = @CotizacionID;

    EXEC dbo.sp_Cotizaciones_Listar @CotizacionID = @CotizacionID;
END;
GO

/* ============================================================
   #62 — Resolver la cotización: aprobar total, parcial o rechazar
   ============================================================

   La **segunda aprobación** del sistema y la más compleja: el #57
   aprobaba un registro entero; acá se aprueba **línea por línea**.

   Tres cosas que conviene tener claras antes de leer el código.

   **1. `Aprobado` tiene dos valores y el flujo tiene tres.**
   `ServiciosXCotizaciones.Aprobado` y
   `ProductosXCotizaciones.Aprobado` son `bit NOT NULL`, así que un
   `0` significa **«sin resolver»** *o* **«no aprobado»**. Lo que los
   distingue es **el estado de la cabecera**: mientras la cotización
   esté `'Pendiente'` o `'Enviada'`, todos los `0` son «sin
   resolver»; una vez resuelta, los `0` son «no aprobado».
   No hay tercer valor disponible; lo correcto sería que la columna
   fuera nullable. Anotado en `docs/DUDAS-41-65.md` para pedírselo al
   dueño del esquema.

   **2. Acá sí hay columnas de resolución.** `Cotizaciones` tiene
   `UsuarioResuelveID` y `FechaResolucion`, así que el criterio 2 se
   cumple **en la tabla** y la bitácora es auditoría **además** del
   dato — al contrario del #57, donde `Diagnosticos` no las tenía y
   la bitácora era el único lugar. Inconsistencia del esquema, no
   nuestra.

   **3. Las líneas no aprobadas se conservan** (§2.e). El documento
   guarda lo que se ofreció **y** lo que se aceptó; el #63 copia sólo
   las aprobadas.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Cotizaciones_RegistrarResolucion  (#62, criterios 1 a 6)

   **Uno para las tres operaciones**, que es lo que el criterio 6
   nombra: aprobar total, aprobar parcial y rechazar. Una sola
   transacción que toca la cabecera y las dos tablas de líneas.

   `@Tipo`:
     - `'total'`    — todas las líneas aprobadas, estado `'Aprobada'`
     - `'parcial'`  — sólo las de las listas, estado
                      `'Aprobada parcialmente'`
     - `'rechazo'`  — ninguna, estado `'Rechazada'`, motivo obligatorio

   Las listas son **arreglos de identificadores de línea**
   (`ServicioID` y `ProductoID`), no de
   servicio ni de producto: la misma cotización puede tener dos
   líneas del mismo repuesto, y aprobar «el repuesto 5» sería
   ambiguo.

   **La advertencia de vencimiento no rechaza** (§2.c, criterio 4):
   el criterio permite continuar, así que lo único que el
   procedimiento puede hacer es exigir una **confirmación explícita**
   —`@ConfirmaVencida`—. Sin ella, el criterio se cumpliría sólo
   mientras nadie llame a la API directo. Es la misma solución que el
   #53 usó con el kilometraje.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_RegistrarResolucion', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_RegistrarResolucion;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_RegistrarResolucion
    @CotizacionID     INT,
    /** `'total'`, `'parcial'` o `'rechazo'`. */
    @Tipo             VARCHAR(20),
    @UsuarioID        INT,
    /** `[3,4]` con los `ServicioID` aprobados. Sólo se lee en `'parcial'`. */
    @Servicios        NVARCHAR(MAX) = NULL,
    /** `[7]` con los `ProductoID` aprobados. Sólo se lee en `'parcial'`. */
    @Repuestos        NVARCHAR(MAX) = NULL,
    /** Obligatorio en `'rechazo'` (criterio 3). */
    @Motivo           VARCHAR(500)  = NULL,
    /** Criterio 4: `1` cuando el usuario ya vio la advertencia y decidió continuar. */
    @ConfirmaVencida  BIT           = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Tipo   = LOWER(LTRIM(RTRIM(ISNULL(@Tipo, ''))));
    SET @Motivo = NULLIF(LTRIM(RTRIM(ISNULL(@Motivo, ''))), '');

    IF @Tipo NOT IN ('total', 'parcial', 'rechazo')
    BEGIN
        THROW 50901, 'El tipo de resolución debe ser total, parcial o rechazo.', 1;
    END

    DECLARE @Estado VARCHAR(50), @Resuelta INT, @Vence DATETIME2, @Existe INT = 0;

    SELECT @Existe   = 1,
           @Estado   = ec.Nombre,
           @Resuelta = CASE WHEN co.UsuarioResuelveID IS NULL THEN 0 ELSE 1 END,
           @Vence    = co.FechaVencimiento
    FROM dbo.Cotizaciones co
    LEFT JOIN dbo.EstadosCotizaciones ec ON ec.EstadoCotizacionID = co.EstadoCotizacionID
    WHERE co.CotizacionID = @CotizacionID;

    IF @Existe = 0
    BEGIN
        THROW 50902, 'La cotización no existe.', 1;
    END

    /*
     * **Resolver dos veces, no** (trampa 5). Se usa el mismo literal que el #61 usa para bloquear la
     * edición: para quien opera es la misma situación —el documento ya está cerrado— y dos textos
     * distintos para la misma causa sólo confunden.
     */
    IF @Resuelta = 1 OR LOWER(@Estado) IN ('aprobada', 'aprobada parcialmente', 'rechazada')
    BEGIN
        THROW 50903, 'No se puede modificar una cotización ya resuelta.', 1;
    END

    IF @Tipo = 'rechazo' AND @Motivo IS NULL
    BEGIN
        /* Criterio 3: el motivo. Mismo criterio que el rechazo del cliente en el #58. */
        THROW 50901, 'Debe indicar el motivo del rechazo.', 1;
    END

    /*
     * Criterio 4. **Una advertencia, no un rechazo**: si el llamador confirma, sigue. La vencida se
     * detecta por fecha **y** por estado, porque las dos cosas significan lo mismo para quien lee.
     */
    IF ISNULL(@ConfirmaVencida, 0) = 0
       AND ((@Vence IS NOT NULL AND @Vence < SYSDATETIME()) OR LOWER(@Estado) = 'vencida')
    BEGIN
        THROW 50907, 'La cotización está vencida. ¿Desea registrar la resolución de todos modos?', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50901, 'El usuario que resuelve no existe.', 1;
    END

    /* En `'parcial'` tiene que quedar aprobada **al menos una línea**: si no, es un rechazo. */
    DECLARE @Aprobables INT = 0;

    IF @Tipo = 'parcial'
    BEGIN
        SELECT @Aprobables =
            (SELECT COUNT(*) FROM OPENJSON(ISNULL(@Servicios, '[]')) j
             INNER JOIN dbo.ServiciosXCotizaciones sxc
                     ON sxc.ServicioID = CAST(j.value AS INT)
                    AND sxc.CotizacionID = @CotizacionID) +
            (SELECT COUNT(*) FROM OPENJSON(ISNULL(@Repuestos, '[]')) j
             INNER JOIN dbo.ProductosXCotizaciones pxc
                     ON pxc.ProductoID = CAST(j.value AS INT)
                    AND pxc.CotizacionID = @CotizacionID);

        IF @Aprobables = 0
        BEGIN
            THROW 50901, 'Debe seleccionar al menos una línea para aprobar parcialmente. Si no se aprueba nada, registre un rechazo.', 1;
        END
    END

    DECLARE @Lineas INT =
        (SELECT COUNT(*) FROM dbo.ServiciosXCotizaciones WHERE CotizacionID = @CotizacionID) +
        (SELECT COUNT(*) FROM dbo.ProductosXCotizaciones WHERE CotizacionID = @CotizacionID);

    /*
     * Una parcial que abarca **todas** las líneas es una aprobación total, y decir lo contrario le
     * mentiría al #63. El tipo que manda la pantalla es una intención; el estado que queda describe
     * el hecho.
     */
    DECLARE @Nombre VARCHAR(30) =
        CASE WHEN @Tipo = 'rechazo' THEN 'Rechazada'
             WHEN @Tipo = 'total' THEN 'Aprobada'
             WHEN @Aprobables >= @Lineas THEN 'Aprobada'
             ELSE 'Aprobada parcialmente' END;

    DECLARE @EstadoID INT =
        (SELECT TOP 1 EstadoCotizacionID FROM dbo.EstadosCotizaciones WHERE LOWER(Nombre) = LOWER(@Nombre) ORDER BY EstadoCotizacionID);

    IF @EstadoID IS NULL
    BEGIN
        DECLARE @Falta VARCHAR(200) =
            CONCAT('Falta el estado ''', @Nombre, ''' en el catálogo. Ejecute sp_Cotizaciones_SembrarCatalogos.');

        THROW 50906, @Falta, 1;
    END

    BEGIN TRANSACTION;

    /*
     * Las líneas. **Se marcan todas**, no sólo las aprobadas: poner explícitamente el `0` es lo que
     * convierte «sin resolver» en «no aprobado» junto con el estado de la cabecera. Y las no
     * aprobadas **se conservan** (§2.e): el documento guarda lo que se ofreció y lo que se aceptó.
     */
    UPDATE sxc
    SET Aprobado = CASE
            WHEN @Tipo = 'total' THEN 1
            WHEN @Tipo = 'rechazo' THEN 0
            WHEN EXISTS (SELECT 1 FROM OPENJSON(ISNULL(@Servicios, '[]')) j
                         WHERE CAST(j.value AS INT) = sxc.ServicioID) THEN 1
            ELSE 0 END
    FROM dbo.ServiciosXCotizaciones sxc
    WHERE sxc.CotizacionID = @CotizacionID;

    UPDATE pxc
    SET Aprobado = CASE
            WHEN @Tipo = 'total' THEN 1
            WHEN @Tipo = 'rechazo' THEN 0
            WHEN EXISTS (SELECT 1 FROM OPENJSON(ISNULL(@Repuestos, '[]')) j
                         WHERE CAST(j.value AS INT) = pxc.ProductoID) THEN 1
            ELSE 0 END
    FROM dbo.ProductosXCotizaciones pxc
    WHERE pxc.CotizacionID = @CotizacionID;

    /* Criterio 2: el usuario y la fecha, **en la tabla**. Acá sí hay columnas (§2.b). */
    UPDATE dbo.Cotizaciones
    SET EstadoCotizacionID = @EstadoID,
        UsuarioResuelveID  = @UsuarioID,
        FechaResolucion    = SYSDATETIME()
    WHERE CotizacionID = @CotizacionID;

    COMMIT TRANSACTION;

    EXEC dbo.sp_Cotizaciones_Listar @CotizacionID = @CotizacionID;
END;
GO

/* ------------------------------------------------------------
   sp_Cotizaciones_Obtener  (#64, criterios 4 y 6)

   **Delega en `sp_Cotizaciones_Listar`.** El criterio 6 lo nombra
   porque cada tiquete lista sus procedimientos, no porque haya que
   duplicar la consulta (§2.d): el `Listar` ya devuelve el desglose
   completo con sus dos listas anidadas, así que el detalle es la
   misma consulta con el identificador puesto.

   Existe igual porque un `GET /cotizaciones/:id` que ejecuta
   `sp_Cotizaciones_Listar` se lee mal, y porque si algún día el
   detalle necesita algo que la lista no trae, este es el lugar
   donde agregarlo sin volver más caro el listado. Mismo patrón que
   `sp_Vehiculos_Obtener` (#44) y `sp_Diagnosticos_Obtener` (#59).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Cotizaciones_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_Obtener;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_Obtener
    @CotizacionID INT
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_Cotizaciones_Listar @CotizacionID = @CotizacionID;
END;
GO

/* ============================================================
   #63 — Convertir la cotización aprobada en orden de trabajo
   ============================================================

   **Este procedimiento no inserta en `OrdenesTrabajo`.** Valida lo
   suyo, arma las líneas aprobadas y llama a
   `sp_OrdenesTrabajo_Insertar` (#65), que es el único que escribe en
   esa tabla. Así el consecutivo, el estado inicial y el primer
   registro del historial se generan **en un solo lugar** — §2.b del
   #65. Por eso el #65 se implementó antes, aunque tenga número
   mayor.

   Tres decisiones que valen leerse.

   **1. Sólo las líneas con `Aprobado = 1`.** Es lo que le da sentido
   al #62: si se copiaran todas, la aprobación parcial no habría
   servido para nada (trampa 1).

   **2. El mapeo de servicios no es 1 a 1.** En la cotización un
   servicio tiene `HorasManoObra` y `CostoManoObra` **total**; en la
   orden tiene `Cantidad` y `PrecioUnitario`. Se usa
   **`Cantidad ← HorasManoObra`** y
   **`PrecioUnitario ← CostoManoObra / HorasManoObra`**, que conserva
   las horas — el dato que las órdenes por horas van a necesitar.

   Con `HorasManoObra` nula o en cero —las dos son posibles— la
   división no existe, así que la línea cae a **cantidad 1 con el
   costo completo como precio unitario**, que conserva **el importe**.
   Perder el importe sería peor que perder el detalle de las horas: el
   importe es lo que el cliente aprobó.

   **3. La carrera queda abierta, y es un riesgo conocido.** El
   criterio 4 se valida leyendo `OrdenesTrabajo WHERE CotizacionID =
   @CotizacionID`, pero **no hay índice único** en esa columna: dos
   conversiones simultáneas podrían pasar las dos. Cerrarlo de verdad
   es un `UNIQUE` de una línea, y **`sql/esquema` no es nuestro**. Lo
   que sí se hizo: leer con `UPDLOCK, HOLDLOCK` dentro de la
   transacción, que serializa a los que compiten por la misma
   cotización. Anotado en `docs/DUDAS-41-65.md`.
   ============================================================ */
IF OBJECT_ID('dbo.sp_Cotizaciones_ConvertirEnOrden', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Cotizaciones_ConvertirEnOrden;
GO

CREATE PROCEDURE dbo.sp_Cotizaciones_ConvertirEnOrden
    @CotizacionID         INT,
    @UsuarioID            INT,
    /** §2.e: la cotización no tiene prioridad, así que la conversión pone una. */
    @Prioridad            VARCHAR(15)  = 'Media',
    /**
     * **Obligatoria**, aunque la columna sea nullable.
     *
     * §2.e de este documento decía que podía quedar vacía y completarse después; el **criterio 3 del
     * #65** dice que ninguna orden se guarda sin fecha estimada de entrega. Es la misma tabla, así
     * que gana la regla más estricta: dos puertas a `OrdenesTrabajo` con obligatorios distintos
     * dejarían órdenes a medio llenar según por dónde entraron. El diálogo de conversión la pide.
     */
    @FechaEstimadaEntrega DATETIME2    = NULL,
    @Observaciones        VARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Estado VARCHAR(50), @Resuelta INT, @VehiculoID INT, @Codigo VARCHAR(20), @Existe INT = 0;

    SELECT @Existe     = 1,
           @Estado     = ec.Nombre,
           @Resuelta   = CASE WHEN co.UsuarioResuelveID IS NULL THEN 0 ELSE 1 END,
           @VehiculoID = co.VehiculoID,
           @Codigo     = co.CodigoCotizacion
    FROM dbo.Cotizaciones co
    LEFT JOIN dbo.EstadosCotizaciones ec ON ec.EstadoCotizacionID = co.EstadoCotizacionID
    WHERE co.CotizacionID = @CotizacionID;

    IF @Existe = 0
    BEGIN
        THROW 50902, 'La cotización no existe.', 1;
    END

    /*
     * Criterio 3. **`'Aprobada'` y `'Aprobada parcialmente'`**, las dos: el criterio 1 dice «aprobada
     * total o parcialmente», y el #62 distingue los dos estados justamente para que acá se sepa.
     */
    IF LOWER(@Estado) NOT IN ('aprobada', 'aprobada parcialmente')
    BEGIN
        THROW 50908, 'Solo se puede convertir una cotización aprobada.', 1;
    END

    /*
     * El criterio 3 del #65 vale también por esta puerta: el mensaje se da **acá** y no se deja para
     * que lo lance `sp_OrdenesTrabajo_Insertar`, porque el literal genérico de los obligatorios no
     * diría *qué* falta cuando el usuario cree que sólo está convirtiendo un documento.
     */
    IF @FechaEstimadaEntrega IS NULL
    BEGIN
        THROW 50901, 'Debe indicar la fecha estimada de entrega de la orden.', 1;
    END

    BEGIN TRANSACTION;

    /*
     * Criterio 4. El `UPDLOCK, HOLDLOCK` es lo único que tenemos contra dos conversiones simultáneas
     * de la misma cotización, porque no hay índice único en `CotizacionID` (ver el encabezado).
     */
    DECLARE @OrdenExistente INT =
        (SELECT TOP 1 OrdenTrabajoID
         FROM dbo.OrdenesTrabajo WITH (UPDLOCK, HOLDLOCK)
         WHERE CotizacionID = @CotizacionID
         ORDER BY OrdenTrabajoID);

    IF @OrdenExistente IS NOT NULL
    BEGIN
        /*
         * El criterio pide **ofrecer abrirla**, así que el mensaje lleva el código de la orden: sin
         * él, la pantalla tendría que hacer una segunda consulta para poder ofrecer el enlace.
         */
        DECLARE @CodigoExistente VARCHAR(20) =
            (SELECT CodigoOrdenTrabajo FROM dbo.OrdenesTrabajo WHERE OrdenTrabajoID = @OrdenExistente);

        DECLARE @Aviso VARCHAR(300) =
            CONCAT('Esta cotización ya tiene una orden de trabajo asociada. Orden ', @CodigoExistente, '.');

        ROLLBACK TRANSACTION;

        THROW 50909, @Aviso, 1;
    END

    /*
     * Criterio 2: **sólo lo autorizado.** El mapeo de servicios va acá, con la guarda de horas nulas
     * o en cero descrita en el encabezado.
     */
    DECLARE @Servicios NVARCHAR(MAX) =
        (SELECT sxc.ServicioID AS servicioId,
                cantidad = CASE WHEN ISNULL(sxc.HorasManoObra, 0) > 0 THEN sxc.HorasManoObra ELSE 1 END,
                precioUnitario = CASE WHEN ISNULL(sxc.HorasManoObra, 0) > 0
                                      THEN CAST(ISNULL(sxc.CostoManoObra, 0) / sxc.HorasManoObra AS DECIMAL(18, 2))
                                      ELSE ISNULL(sxc.CostoManoObra, 0) END
         FROM dbo.ServiciosXCotizaciones sxc
         WHERE sxc.CotizacionID = @CotizacionID AND sxc.Aprobado = 1
         FOR JSON PATH);

    DECLARE @Repuestos NVARCHAR(MAX) =
        (SELECT pxc.ProductoID AS productoId, pxc.Cantidad AS cantidad, pxc.PrecioUnitario AS precioUnitario
         FROM dbo.ProductosXCotizaciones pxc
         WHERE pxc.CotizacionID = @CotizacionID AND pxc.Aprobado = 1
         FOR JSON PATH);

    IF @Servicios IS NULL AND @Repuestos IS NULL
    BEGIN
        ROLLBACK TRANSACTION;

        /*
         * Una cotización aprobada sin ninguna línea autorizada no debería existir —el #62 rechaza la
         * parcial sin líneas— pero si llega, una orden vacía no le sirve a nadie.
         */
        THROW 50908, 'La cotización no tiene servicios ni repuestos autorizados: no hay nada que convertir en orden.', 1;
    END

    /*
     * **El insert lo hace el #65.** Corre dentro de esta transacción, así que el `ROLLBACK` de acá
     * también deshace la cabecera, las líneas y el historial que ese procedimiento escribe.
     *
     * `INSERT ... EXEC` no se usa: el procedimiento del #65 devuelve la orden con sus listas JSON, y
     * lo que necesitamos acá es sólo saber que funcionó. El identificador se lee después por la
     * llave, que es única para esta cotización porque acabamos de comprobarlo bajo lock.
     */
    EXEC dbo.sp_OrdenesTrabajo_Insertar
        @VehiculoID           = @VehiculoID,
        @FechaEstimadaEntrega = @FechaEstimadaEntrega,
        @Prioridad            = @Prioridad,
        @UsuarioID            = @UsuarioID,
        @CotizacionID         = @CotizacionID,
        @Observaciones        = @Observaciones,
        @Servicios            = @Servicios,
        @Repuestos            = @Repuestos,
        @ObservacionHistorial = 'Orden generada desde la cotización aprobada.';

    COMMIT TRANSACTION;

    /* Se devuelve **la orden**, no la cotización: el criterio 5 redirige a su detalle. */
    DECLARE @OrdenTrabajoID INT =
        (SELECT TOP 1 OrdenTrabajoID FROM dbo.OrdenesTrabajo WHERE CotizacionID = @CotizacionID ORDER BY OrdenTrabajoID DESC);

    EXEC dbo.sp_OrdenesTrabajo_Listar @OrdenTrabajoID = @OrdenTrabajoID;
END;
GO
