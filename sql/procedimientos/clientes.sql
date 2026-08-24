/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Procedimientos almacenados de `Clientes` (#40, #41, #42 y #43)

   Toda escritura sobre `Clientes` pasa por acá: la API no emite
   INSERT, UPDATE ni DELETE directos (RNF-004, criterio 6 de los
   cuatro tiquetes del módulo). Desde el #42 **las lecturas
   también**: `sp_Clientes_Listar` sirve la grilla y la fila
   suelta, así que el repositorio de TypeORM ya no se usa para
   consultar.

   Los parámetros son siempre parámetros: no hay SQL dinámico por
   concatenación en ningún procedimiento de este archivo.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la
   misma base (sqlcmd ... -d <base> -i sql/procedimientos/clientes.sql).
   No lleva `USE`: el nombre de la base lo elige quien lo ejecuta.

   Códigos de error de negocio que devuelve este archivo — el módulo
   estrena el rango 503xx, después de permisos (500xx), roles (501xx)
   y usuarios (502xx):
     50301  faltan campos obligatorios
     50302  ya existe un cliente con esa identificación
     50303  el cliente no existe
     50304  el tipo de cliente no es 'Fisico' ni 'Juridico'
     50305  el cliente tiene información asociada y no se puede eliminar

   Dos reglas que valen para todo el archivo:

   - **`TipoCliente` va sin tilde.** La tabla tiene
     `CK_Clientes_TipoCliente CHECK (TipoCliente IN ('Fisico','Juridico'))`,
     así que 'Físico' con tilde rompe el INSERT. La etiqueta acentuada
     es de la pantalla; lo que viaja a la base es el valor sin tilde, y
     el 50304 lo rechaza antes de que lo haga el CHECK con un error
     crudo.
   - **La identificación no es única en la base.** `Clientes` tiene un
     solo índice, el de la clave primaria. El criterio 3 de la #40 lo
     impone acá, y por eso el chequeo está en `sp_Clientes_Insertar`
     **y** en `sp_Clientes_Actualizar` (#41) excluyendo al propio
     cliente: validarlo sólo en el alta deja el agujero abierto por la
     edición, que es exactamente lo que le pasó al correo de usuarios
     en la #32. Comparación con `LOWER(...)`, como en usuarios y roles.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Clientes_Listar  (#42, criterio 6)
   La lectura del módulo. Sirve la grilla y, con `@ClienteID`, la
   fila suelta: **una sola forma para las dos lecturas**, para que
   haya un solo mapeo en el servicio. Es lo que el #34 aprendió a
   fuerza de dejarlas distintas un rato.

   **No filtra ni pagina.** El buscador del criterio 1 es del
   cliente, y no por comodidad: PrimeReact filtra con
   `FilterService.contains`, que aplica `removeAccents` y
   `toLocaleLowerCase` de los dos lados, así que 'jose' encuentra
   'José' —el ejemplo exacto del criterio 2— sin escribir una
   línea. En SQL Server eso dependería del *collation* de la base.
   Agregar un `@Busqueda` que nadie usa deja código muerto que el
   próximo va a creer necesario (trampa 6).

   **Las columnas van enumeradas una por una**, no `SELECT *`: así
   agregar una columna a la tabla no la publica en la API sin que
   alguien lo decida.

   `ORDER BY ClienteID ASC` es el orden base y nada más: la grilla
   ordena por cualquier columna en el cliente (criterio 3).

   A diferencia de usuarios y roles, el cliente **no tiene listas
   asociadas** que resolver en la fila —no hay roles ni permisos—,
   así que no hace falta `FOR JSON PATH`. Es la lectura más simple
   de las tres, y una sola consulta: la grilla no dispara una
   consulta por cliente.

   La cantidad de vehículos **no** se agrega: el criterio 1 de este
   tiquete no la pide. Si el #43 la necesita, sale de acá y no de
   una segunda lectura.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Clientes_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Clientes_Listar;
GO

CREATE PROCEDURE dbo.sp_Clientes_Listar
    /**
     * NULL devuelve la lista completa; un id devuelve esa fila, o
     * ninguna si no existe —el 404 lo decide el servicio, que es
     * quien sabe que la lectura era de una sola fila. Un THROW acá
     * rompería el listado.
     */
    @ClienteID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT ClienteID, TipoCliente, Identificacion, Nombre, Telefono, Correo, Direccion, Estado, FechaRegistro
    FROM dbo.Clientes
    WHERE @ClienteID IS NULL OR ClienteID = @ClienteID
    ORDER BY ClienteID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Clientes_Insertar  (#40, criterio 6)
   Valida, inserta y devuelve la fila creada, para que el servicio
   responda el cliente sin una segunda lectura.

   `FechaRegistro` NO es parámetro: la pone el DEFAULT SYSDATETIME()
   de la tabla, como `Usuarios.FechaCreacion`. Mandarla desde la API
   es pedir el desfase de zona que costó la #31.

   Los tres campos opcionales (teléfono, correo, dirección) pasan a
   NULL cuando llegan vacíos —`NULLIF`—, igual que hace
   `sp_Usuarios_Insertar` con el correo: una cadena vacía en una
   columna que admite NULL es un dato falso.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Clientes_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Clientes_Insertar;
GO

CREATE PROCEDURE dbo.sp_Clientes_Insertar
    @TipoCliente    VARCHAR(10),
    @Identificacion VARCHAR(20),
    @Nombre         VARCHAR(150),
    @Telefono       VARCHAR(20)  = NULL,
    @Correo         VARCHAR(100) = NULL,
    @Direccion      VARCHAR(200) = NULL,
    @Estado         BIT          = 1
AS
BEGIN
    SET NOCOUNT ON;

    SET @TipoCliente    = LTRIM(RTRIM(ISNULL(@TipoCliente, '')));
    SET @Identificacion = LTRIM(RTRIM(ISNULL(@Identificacion, '')));
    SET @Nombre         = LTRIM(RTRIM(ISNULL(@Nombre, '')));
    SET @Telefono       = NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), '');
    SET @Correo         = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');
    SET @Direccion      = NULLIF(LTRIM(RTRIM(ISNULL(@Direccion, ''))), '');

    -- Criterio 2: tipo, identificación y nombre. Los otros tres son opcionales de verdad.
    IF @TipoCliente = '' OR @Identificacion = '' OR @Nombre = ''
    BEGIN
        THROW 50301, 'Debe completar los campos obligatorios.', 1;
    END

    IF @TipoCliente NOT IN ('Fisico', 'Juridico')
    BEGIN
        THROW 50304, 'El tipo de cliente debe ser Físico o Jurídico.', 1;
    END

    -- Criterio 3: la base no lo impide, lo impone este procedimiento.
    IF EXISTS (SELECT 1 FROM dbo.Clientes WHERE LOWER(Identificacion) = LOWER(@Identificacion))
    BEGIN
        THROW 50302, 'Ya existe un cliente con esa identificación.', 1;
    END

    INSERT INTO dbo.Clientes (TipoCliente, Identificacion, Nombre, Telefono, Correo, Direccion, Estado)
    VALUES (@TipoCliente, @Identificacion, @Nombre, @Telefono, @Correo, @Direccion, ISNULL(@Estado, 1));

    DECLARE @ClienteID INT = CAST(SCOPE_IDENTITY() AS INT);

    SELECT ClienteID, TipoCliente, Identificacion, Nombre, Telefono, Correo, Direccion, Estado, FechaRegistro
    FROM dbo.Clientes
    WHERE ClienteID = @ClienteID;
END;
GO

/* ------------------------------------------------------------
   sp_Clientes_Actualizar  (#41, criterio 6)
   Los parámetros en NULL dejan la columna como está, para servir
   un PATCH parcial sin releer la fila desde la API. El molde es
   `sp_Usuarios_Actualizar`.

   Los tres opcionales se distinguen entre «no vino» y «vino
   vacío»: NULL deja la columna como está, y una cadena vacía la
   limpia a NULL. Sin esa distinción no habría forma de borrar un
   teléfono desde la pantalla.

   `@Estado` NO es parámetro: el estado tiene un solo camino desde
   este tiquete, `sp_Clientes_CambiarEstado`. Si viajara también
   por acá habría dos lugares donde poner cada regla futura
   —trampa 5— y el `PATCH` general de la API ya rechaza `activo`.

   Lleva el chequeo de identificación repetida **excluyendo al
   propio cliente**: validarlo sólo en el alta deja el agujero
   abierto por la edición, que es lo que le pasó al correo de
   usuarios en la #32.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Clientes_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Clientes_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Clientes_Actualizar
    @ClienteID      INT,
    @TipoCliente    VARCHAR(10)  = NULL,
    @Identificacion VARCHAR(20)  = NULL,
    @Nombre         VARCHAR(150) = NULL,
    @Telefono       VARCHAR(20)  = NULL,
    @Correo         VARCHAR(100) = NULL,
    @Direccion      VARCHAR(200) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID)
    BEGIN
        THROW 50303, 'El cliente no existe.', 1;
    END

    SET @TipoCliente    = NULLIF(LTRIM(RTRIM(ISNULL(@TipoCliente, ''))), '');
    SET @Identificacion = NULLIF(LTRIM(RTRIM(ISNULL(@Identificacion, ''))), '');
    SET @Nombre         = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');

    IF @TipoCliente IS NOT NULL AND @TipoCliente NOT IN ('Fisico', 'Juridico')
    BEGIN
        THROW 50304, 'El tipo de cliente debe ser Físico o Jurídico.', 1;
    END

    IF @Identificacion IS NOT NULL AND EXISTS (
        SELECT 1 FROM dbo.Clientes
        WHERE LOWER(Identificacion) = LOWER(@Identificacion) AND ClienteID <> @ClienteID
    )
    BEGIN
        THROW 50302, 'Ya existe un cliente con esa identificación.', 1;
    END

    UPDATE dbo.Clientes
    SET TipoCliente    = ISNULL(@TipoCliente, TipoCliente),
        Identificacion = ISNULL(@Identificacion, Identificacion),
        Nombre         = ISNULL(@Nombre, Nombre),
        Telefono       = CASE WHEN @Telefono IS NULL THEN Telefono
                              ELSE NULLIF(LTRIM(RTRIM(@Telefono)), '') END,
        Correo         = CASE WHEN @Correo IS NULL THEN Correo
                              ELSE NULLIF(LTRIM(RTRIM(@Correo)), '') END,
        Direccion      = CASE WHEN @Direccion IS NULL THEN Direccion
                              ELSE NULLIF(LTRIM(RTRIM(@Direccion)), '') END
    WHERE ClienteID = @ClienteID;

    SELECT ClienteID, TipoCliente, Identificacion, Nombre, Telefono, Correo, Direccion, Estado, FechaRegistro
    FROM dbo.Clientes
    WHERE ClienteID = @ClienteID;
END;
GO

/* ------------------------------------------------------------
   sp_Clientes_CambiarEstado  (#41, criterio 6)
   Sólo `Estado`, sin tocar el resto de la fila. Es su propio
   procedimiento —y no un `sp_Clientes_Actualizar` con un solo
   parámetro— por la misma razón que `sp_Roles_CambiarEstado`: es
   la operación que expone la grilla, y así el endpoint de
   desactivar no puede cambiarle de paso la identificación al
   cliente.

   Desactivar **no borra nada**: los vehículos, órdenes y facturas
   del cliente siguen existiendo y visibles (#43). Lo único que
   cambia es que no se lo ofrece para operaciones nuevas.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Clientes_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Clientes_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_Clientes_CambiarEstado
    @ClienteID INT,
    @Estado    BIT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID)
    BEGIN
        THROW 50303, 'El cliente no existe.', 1;
    END

    UPDATE dbo.Clientes
    SET Estado = ISNULL(@Estado, Estado)
    WHERE ClienteID = @ClienteID;

    SELECT ClienteID, TipoCliente, Identificacion, Nombre, Telefono, Correo, Direccion, Estado, FechaRegistro
    FROM dbo.Clientes
    WHERE ClienteID = @ClienteID;
END;
GO

/* ------------------------------------------------------------
   sp_Clientes_Eliminar  (#41, criterio 4)
   El tiquete no nombra este procedimiento, pero hace falta: el
   criterio 4 restringe un borrado que tiene que existir para
   poder restringirse.

   **Cuenta en las SIETE tablas que referencian a `Clientes`**, no
   en las tres que nombra el criterio. Medido sobre el schema:

     Vehiculos    OrdenesTrabajo   Facturas    Ventas
     Citas        Recepciones      Cotizaciones

   El criterio habla de «vehículos, órdenes o facturas», pero la
   llave foránea rechaza el DELETE por cualquiera de las siete: si
   el procedimiento contara sólo tres, un cliente con una cita o
   una cotización fallaría con un error de FK crudo (547) en vez
   del mensaje del criterio.

   El mensaje cumple el literal del criterio **y** agrega el
   detalle de qué hay asociado, como hizo `sp_Roles_Eliminar` en
   la #36: 'No se puede eliminar: el cliente tiene información
   asociada.' es lo que el criterio pide, y saber que son 2
   vehículos y 1 factura es lo que le sirve a quien lo lee. El
   literal va primero y completo, así que quien busque el texto
   exacto lo encuentra.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Clientes_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Clientes_Eliminar;
GO

CREATE PROCEDURE dbo.sp_Clientes_Eliminar
    @ClienteID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID)
    BEGIN
        THROW 50303, 'El cliente no existe.', 1;
    END

    DECLARE @Asociaciones TABLE (Etiqueta VARCHAR(30) NOT NULL, Cantidad INT NOT NULL);

    INSERT INTO @Asociaciones (Etiqueta, Cantidad)
    SELECT 'vehículo(s)',    (SELECT COUNT(*) FROM dbo.Vehiculos      WHERE ClienteID = @ClienteID)
    UNION ALL SELECT 'orden(es) de trabajo', (SELECT COUNT(*) FROM dbo.OrdenesTrabajo WHERE ClienteID = @ClienteID)
    UNION ALL SELECT 'factura(s)',   (SELECT COUNT(*) FROM dbo.Facturas       WHERE ClienteID = @ClienteID)
    UNION ALL SELECT 'venta(s)',     (SELECT COUNT(*) FROM dbo.Ventas         WHERE ClienteID = @ClienteID)
    UNION ALL SELECT 'cita(s)',      (SELECT COUNT(*) FROM dbo.Citas          WHERE ClienteID = @ClienteID)
    UNION ALL SELECT 'recepción(es)',(SELECT COUNT(*) FROM dbo.Recepciones    WHERE ClienteID = @ClienteID)
    UNION ALL SELECT 'cotización(es)',(SELECT COUNT(*) FROM dbo.Cotizaciones    WHERE ClienteID = @ClienteID);

    DECLARE @Detalle VARCHAR(400) =
        (SELECT STRING_AGG(CONCAT(Cantidad, ' ', Etiqueta), ', ')
         FROM @Asociaciones
         WHERE Cantidad > 0);

    IF @Detalle IS NOT NULL
    BEGIN
        DECLARE @MensajeEnUso VARCHAR(500) =
            CONCAT('No se puede eliminar: el cliente tiene información asociada. Tiene ', @Detalle, '.');

        THROW 50305, @MensajeEnUso, 1;
    END

    DELETE FROM dbo.Clientes WHERE ClienteID = @ClienteID;
END;
GO

/* ============================================================
   Historial del cliente (#43, criterio 6)

   Los tres procedimientos que el criterio nombra. Los tres
   reciben `@ClienteID`, lanzan el 50303 si el cliente no existe
   —el servicio lo traduce al 404— y devuelven **texto ya
   resuelto**: marca, modelo y estados salen de sus `JOIN` acá y
   no de más consultas desde el front.

   Ninguno filtra por `Estado` del cliente: el historial de un
   cliente desactivado se conserva completo y visible, que es la
   otra mitad del criterio 3 del #41.

   Dos cosas medidas en el schema que cambian el diseño:

   - **`OrdenesTrabajo` no tiene columna de total.** Se suma el
     detalle (repuestos + servicios). Ver el comentario de
     `sp_Clientes_ListarReparaciones`.
   - **`PagosFacturas` no tiene `ClienteID`**: se llega por
     `Facturas`. Por eso el criterio junta facturas y pagos en un
     solo procedimiento, y por eso los pagos viajan como JSON
     dentro de cada factura: `query()` del driver entrega **sólo
     el primer recordset**, así que devolver dos los perdería
     —lo descubrió el #34—.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Clientes_ListarVehiculos  (#43, criterio 2)
   Placa, marca, modelo, año y estado. Marca y modelo son FK en
   la tabla (`MarcaID`, `ModeloID`), así que el texto lo resuelven
   estos dos `JOIN` y no el front con una consulta por fila.

   `Anio` admite NULL en la tabla; se devuelve tal cual y la
   pantalla muestra un guion. Inventar un año es peor que no
   tenerlo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Clientes_ListarVehiculos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Clientes_ListarVehiculos;
GO

CREATE PROCEDURE dbo.sp_Clientes_ListarVehiculos
    @ClienteID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID)
    BEGIN
        THROW 50303, 'El cliente no existe.', 1;
    END

    SELECT
        v.VehiculoID,
        v.Placa,
        ma.Nombre AS Marca,
        mo.Nombre AS Modelo,
        v.Anio,
        v.Estado
    FROM dbo.Vehiculos v
    INNER JOIN dbo.MarcasVehiculos  ma ON ma.MarcaVehiculoID  = v.MarcaID
    INNER JOIN dbo.ModelosVehiculos mo ON mo.ModeloVehiculoID = v.ModeloID
    WHERE v.ClienteID = @ClienteID
    ORDER BY v.VehiculoID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Clientes_ListarReparaciones  (#43, criterio 3)
   Fecha, vehículo, estado y total de cada orden de trabajo.

   **De dónde sale el total.** `OrdenesTrabajo` no tiene columna
   de total, y había dos candidatos que dan números distintos
   cuando hay descuentos o la orden no se facturó:

     a) la suma del detalle: repuestos + servicios de la orden;
     b) el total de la factura asociada.

   Se eligió **(a)**, y la pantalla rotula la columna
   'Total del trabajo' para que diga qué muestra. Razón: es el
   total **de la orden**, existe desde que se carga el detalle y
   no depende de que alguien haya facturado. El (b) es lo que se
   cobró —otro dato, igual de válido— y vive en la pestaña de
   facturas, que es donde alguien lo va a buscar.

   **NULL no es 0.** Una orden sin ningún detalle devuelve NULL y
   la pantalla muestra un guion: un `0` ahí diría «este trabajo
   no cuesta nada», que es distinto de «todavía no se cargó qué
   lleva». Por eso el CASE en vez de un ISNULL suelto — con una
   sola de las dos sumas presente, esa manda.

   Sin N+1: las dos sumas son subconsultas agregadas por orden,
   una sola pasada.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Clientes_ListarReparaciones', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Clientes_ListarReparaciones;
GO

CREATE PROCEDURE dbo.sp_Clientes_ListarReparaciones
    @ClienteID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID)
    BEGIN
        THROW 50303, 'El cliente no existe.', 1;
    END

    SELECT
        o.OrdenTrabajoID,
        o.CodigoOrdenTrabajo,
        o.FechaApertura,
        o.FechaEstimadaEntrega,
        o.Prioridad,
        v.VehiculoID,
        v.Placa,
        ma.Nombre AS Marca,
        mo.Nombre AS Modelo,
        eo.Nombre AS Estado,
        /*
         * #69, §2.b: **la mano de obra entra en el total.** Antes de ese tiquete esta columna era
         * repuestos + servicios, y sumar las horas acá sin sumarlas en
         * `sp_OrdenesTrabajo_Listar` y `sp_Vehiculos_ListarHistorial` haría que la misma orden
         * mostrara dos totales distintos según la pantalla. Las tres fórmulas cambian juntas.
         *
         * `NULL` sigue significando «sin nada que sumar», que no es lo mismo que `0`.
         */
        CASE
            WHEN d.TotalRepuestos IS NULL AND d.TotalServicios IS NULL AND d.TotalManoObra IS NULL THEN NULL
            ELSE ISNULL(d.TotalRepuestos, 0) + ISNULL(d.TotalServicios, 0) + ISNULL(d.TotalManoObra, 0)
        END AS Total
    FROM dbo.OrdenesTrabajo o
    INNER JOIN dbo.Vehiculos            v  ON v.VehiculoID          = o.VehiculoID
    INNER JOIN dbo.MarcasVehiculos      ma ON ma.MarcaVehiculoID    = v.MarcaID
    INNER JOIN dbo.ModelosVehiculos     mo ON mo.ModeloVehiculoID   = v.ModeloID
    INNER JOIN dbo.EstadosOrdenesTrabajo  eo ON eo.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
    OUTER APPLY (
        SELECT
            (SELECT SUM(r.Cantidad * r.PrecioUnitario)
             FROM dbo.RepuestosXOrdenTrabajo r WHERE r.OrdenTrabajoID = o.OrdenTrabajoID) AS TotalRepuestos,
            (SELECT SUM(s.Cantidad * s.PrecioUnitario)
             FROM dbo.ServiciosXOrdenesTrabajo s WHERE s.OrdenTrabajoID = o.OrdenTrabajoID) AS TotalServicios,
            (SELECT SUM(e.HorasTrabajadas * e.CostoHora)
             FROM dbo.EmpleadosXOrdenesTrabajo e WHERE e.OrdenTrabajoID = o.OrdenTrabajoID) AS TotalManoObra
    ) d
    WHERE o.ClienteID = @ClienteID
    ORDER BY o.FechaApertura DESC, o.OrdenTrabajoID DESC;
END;
GO

/* ------------------------------------------------------------
   sp_Clientes_ListarFacturasYPagos  (#43, criterios 1 y 4)

   Devuelve **una sola fila con dos columnas JSON**: `Facturas`
   —cada una con sus pagos anidados— y `Ventas`. Por qué así:

   - **Los pagos van anidados y no en un segundo recordset.**
     `query()` del driver entrega sólo el primero, así que un
     segundo `SELECT` se perdería en silencio (trampa 5, y lo
     descubrió el #34). `FOR JSON PATH` anidado los trae en la
     misma fila de su factura.
   - **Las ventas viajan acá y no en un cuarto procedimiento.**
     El criterio 1 pide una pestaña de «compras» y el criterio 6
     nombra **exactamente tres** procedimientos, ninguno de
     ventas. Agregar un cuarto contradice el 6; dejar la pestaña
     afuera contradice el 1. Viajan en este, que es el de la
     plata, y `Facturas.VentaID` ya las relaciona.

     Ojo con el nombre: **«Compras» en la pantalla es `Ventas` en
     la base.** La tabla `Compras` es a **proveedores** y no tiene
     `ClienteID`: no es ésta. Lo que el cliente compró son las
     ventas.
   - **El total adeudado no viene como columna repetida** en cada
     fila. Es `SUM(SaldoPendiente)` y lo calcula el servicio sobre
     lo que ya recibió: repetir el mismo número en N filas invita
     a que alguien lea el de una fila cualquiera y lo tome por el
     total.

   `FOR JSON` sin `WITHOUT_ARRAY_WRAPPER` y con `ISNULL(..., '[]')`:
   un cliente sin facturas devuelve un arreglo vacío y no NULL, así
   el servicio no tiene que distinguir los dos casos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Clientes_ListarFacturasYPagos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Clientes_ListarFacturasYPagos;
GO

CREATE PROCEDURE dbo.sp_Clientes_ListarFacturasYPagos
    @ClienteID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID)
    BEGIN
        THROW 50303, 'El cliente no existe.', 1;
    END

    SELECT
        ISNULL((
            SELECT
                f.FacturaID,
                f.CodigoFactura,
                f.FechaHora,
                f.Subtotal,
                f.Impuestos,
                f.Descuentos,
                f.Total,
                f.SaldoPendiente,
                ef.Nombre AS Estado,
                Pagos = ISNULL((
                    SELECT
                        p.PagoFacturaID,
                        p.Monto,
                        p.FechaHora,
                        p.NumeroReferencia,
                        fp.Nombre AS FormaPago
                    FROM dbo.PagosFacturas p
                    LEFT JOIN dbo.FormasPago fp ON fp.FormaPagoID = p.FormaPagoID
                    WHERE p.FacturaID = f.FacturaID
                    ORDER BY p.FechaHora ASC, p.PagoFacturaID ASC
                    FOR JSON PATH
                ), '[]')
            FROM dbo.Facturas f
            INNER JOIN dbo.EstadosFacturas ef ON ef.EstadoFacturaID = f.EstadoFacturaID
            WHERE f.ClienteID = @ClienteID
            ORDER BY f.FechaHora DESC, f.FacturaID DESC
            FOR JSON PATH
        ), '[]') AS Facturas,
        ISNULL((
            SELECT
                vt.VentaID,
                vt.CodigoVenta,
                vt.FechaHora,
                vt.Subtotal,
                vt.Impuestos,
                vt.Descuentos,
                vt.Total,
                ev.Nombre AS Estado,
                fp.Nombre AS FormaPago
            FROM dbo.Ventas vt
            INNER JOIN dbo.EstadosVentas ev ON ev.EstadoVentaID = vt.EstadoVentaID
            LEFT  JOIN dbo.FormasPago    fp ON fp.FormaPagoID   = vt.FormaPagoID
            WHERE vt.ClienteID = @ClienteID
            ORDER BY vt.FechaHora DESC, vt.VentaID DESC
            FOR JSON PATH
        ), '[]') AS Ventas;
END;
GO
