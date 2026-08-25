/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Procedimientos almacenados de `Recepciones` (#53 y #54)

   Toda escritura pasa por acá: la API no emite INSERT, UPDATE ni
   DELETE directos (RNF-004, criterio 6). Las lecturas también.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la
   misma base. No lleva `USE`.

   Códigos de error de negocio — el módulo estrena el rango 507xx,
   después de permisos (500xx), roles (501xx), usuarios (502xx),
   clientes (503xx), vehículos (504xx), catálogos (505xx) y citas
   (506xx):
     50701  faltan campos obligatorios
     50702  la recepción no existe
     50703  el cliente no existe o está inactivo
     50704  el vehículo no existe, está inactivo o no es del cliente
     50705  el empleado que recibe no existe o no está activo
     50706  el kilometraje es menor al último y no viene confirmado

   ============================================================
   TRES COSAS QUE ESTE ARCHIVO RESUELVE Y CONVIENE LEER
   ============================================================

   1. **El consecutivo se reusa, no se reinventa.**
      `CodigoRecepcion` es el **segundo de cinco** consecutivos del
      sistema, y el #49 ya decidió cómo se generan: dentro del
      procedimiento, con `WITH (UPDLOCK, HOLDLOCK)` en la
      transacción, contador por año derivado de los códigos
      existentes. El patrón completo está en
      `docs/CONTEXTO-DESARROLLO.md` §4 y acá se aplica igual con el
      prefijo `REC-`. Lo que no puede pasar es que cada módulo
      invente su forma.

   2. **El criterio 4 es una ADVERTENCIA, no un rechazo.**
      «debe advertir … y permitir confirmar». Así que el
      procedimiento **no puede rechazar sin más** un kilometraje
      menor: rechaza sólo si viene **sin confirmar**.

      `@KilometrajeConfirmado` es esa marca. Sin ella el criterio se
      cumpliría sólo si nadie llama a la API directo, y este
      proyecto ya aprendió tres veces que eso no alcanza (#33, #36,
      #51). Con ella, la diferencia entre «el usuario aceptó el
      aviso» y «el aviso no se mostró» queda registrada en la
      petición.

   3. **La operación toca CUATRO tablas y por eso hay transacción.**
      `Recepciones`, `RecepcionesAccesorios`, `RecepcionesDanios` y
      —criterio 5— **`Vehiculos`**, para actualizar su kilometraje.
      Si la recepción se guardara y el kilometraje no, el historial
      quedaría inconsistente. El criterio 6 pide `ROLLBACK` completo
      y `XACT_ABORT ON` lo garantiza ante cualquier error del motor.

      **El kilometraje del vehículo se actualiza SIEMPRE con lo
      recibido**, incluso si es menor. El issue no lo dice y había
      dos salidas —conservar el mayor, o guardar el real—; se eligió
      el real, porque es el dato de **este** ingreso y el historial
      del #47 muestra la serie completa. Si el odómetro se cambió o
      se reinició, el valor menor es el correcto.

   Y un dato para el #47: ahí se buscó una serie histórica de
   kilometraje y no existe una tabla dedicada.
   **`Recepciones.KilometrajeActual` ES esa serie** — el #47 ya la
   usa así.
   ============================================================ */

/* ------------------------------------------------------------
   Los permisos que faltaban  (#53, §2.e)

   El catálogo de `Permisos` no tenía **ninguna clave de
   recepciones**: hay claves de órdenes, de citas y de vehículos,
   pero nada de esto. Es la **cuarta vez** en estas fases que un
   tiquete se topa con eso (#45, #47, #48), así que la nota vale
   repetirla: `Permisos` es el catálogo y `PermisosXRoles` es quién
   puede — **agregar la clave no alcanza, hay que asignarla**.

   Se agregan dos con el formato del catálogo:

     recepciones/consultar   ver las recepciones y su detalle (#54)
     recepciones/registrar   registrar una recepción

   No hay `desactivar`: **una recepción no se desactiva ni se
   borra**. Es un hecho que ocurrió —el vehículo entró al taller— y
   ninguno de los dos tiquetes del módulo pide anularla. Si algún
   día hace falta, será una anulación con motivo, no un borrado, y
   tendrá su propia clave.

   Asignación: a los roles que ya tienen `citas/registrar`, que son
   los que atienden el mostrador. Medido, no supuesto.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'recepciones', 1
FROM (VALUES
        ('recepciones/consultar', 'Ver las recepciones de vehículos'),
        ('recepciones/registrar', 'Registrar la recepción de un vehículo')
     ) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre IN ('recepciones/consultar', 'recepciones/registrar')) AS nuevo
WHERE EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
        WHERE pr.RolID = r.RolID AND p.Nombre = 'citas/registrar')
  AND NOT EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Recepciones_ValidarReferencias  (#53 y #54)

   Las tres referencias: cliente, vehículo y quien recibe. Existir
   **y estar activo**, con la regla del #41.

   Y la que **ninguna llave foránea impone**: el vehículo tiene que
   ser **del cliente**. Es la tercera vez que aparece este patrón
   —marca/modelo en el #44, cliente/vehículo en el #49— y siempre
   por lo mismo: dos FK válidas por separado no garantizan que el
   par tenga sentido.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Recepciones_ValidarReferencias', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Recepciones_ValidarReferencias;
GO

CREATE PROCEDURE dbo.sp_Recepciones_ValidarReferencias
    @ClienteID        INT = NULL,
    @VehiculoID       INT = NULL,
    @EmpleadoRecibeID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @ClienteID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Clientes WHERE ClienteID = @ClienteID AND Estado = 1)
    BEGIN
        THROW 50703, 'El cliente no existe o está inactivo.', 1;
    END

    IF @VehiculoID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID AND Estado = 1)
    BEGIN
        THROW 50704, 'El vehículo no existe o está inactivo.', 1;
    END

    IF @VehiculoID IS NOT NULL AND @ClienteID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID AND ClienteID = @ClienteID)
    BEGIN
        THROW 50704, 'El vehículo seleccionado no pertenece al cliente elegido.', 1;
    END

    /* `Empleados` usa `EstadoLaboral`, no `Estado`: la trampa del #32. */
    IF @EmpleadoRecibeID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoRecibeID AND EstadoLaboral = 1)
    BEGIN
        THROW 50705, 'La persona que recibe no existe o no está activa.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Recepciones_UltimoKilometraje  (#53, criterio 4)

   El último kilometraje conocido del vehículo, para que la pantalla
   pueda **advertir antes de guardar**.

   Sale del mayor entre dos fuentes: la ficha del vehículo
   (`Vehiculos.KilometrajeActual`) y la recepción más reciente. Las
   dos, porque la ficha se actualiza en cada recepción pero pudo
   cargarse a mano con otro valor, y el criterio dice «el último
   registrado» — el mayor de los dos es el que no miente.

   Devuelve NULL si el vehículo nunca tuvo kilometraje: ahí no hay
   nada con qué comparar y no se advierte nada.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Recepciones_UltimoKilometraje', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Recepciones_UltimoKilometraje;
GO

CREATE PROCEDURE dbo.sp_Recepciones_UltimoKilometraje
    @VehiculoID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        VehiculoID = @VehiculoID,
        UltimoKilometraje = (
            SELECT MAX(k.Kilometraje)
            FROM (
                SELECT Kilometraje = KilometrajeActual FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID
                UNION ALL
                SELECT Kilometraje = KilometrajeActual FROM dbo.Recepciones WHERE VehiculoID = @VehiculoID
            ) k
        );
END;
GO

/* ------------------------------------------------------------
   sp_RecepcionesAccesorios_Insertar  (#53, criterio 6)

   Un accesorio entregado. `Descripcion` es **texto libre**: no hay
   catálogo de accesorios en el esquema, así que la lista la escribe
   quien recibe el vehículo.

   Se llama **desde dentro** de la transacción de
   `sp_Recepciones_Insertar`, así que no abre una propia: si abriera
   la suya, un fallo en el tercer accesorio dejaría los dos primeros
   guardados y el criterio 6 pide `ROLLBACK` completo.

   Existe como procedimiento propio porque el criterio 6 lo nombra,
   y porque el #54 puede necesitar agregar un accesorio a una
   recepción ya creada.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_RecepcionesAccesorios_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RecepcionesAccesorios_Insertar;
GO

CREATE PROCEDURE dbo.sp_RecepcionesAccesorios_Insertar
    @RecepcionID INT,
    @Descripcion VARCHAR(200)
AS
BEGIN
    SET NOCOUNT ON;

    SET @Descripcion = NULLIF(LTRIM(RTRIM(ISNULL(@Descripcion, ''))), '');

    IF @RecepcionID IS NULL OR @Descripcion IS NULL
    BEGIN
        /* Un accesorio sin descripción es un renglón vacío del formulario: no se guarda. */
        THROW 50701, 'Debe indicar la descripción del accesorio.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Recepciones WHERE RecepcionID = @RecepcionID)
    BEGIN
        THROW 50702, 'La recepción no existe.', 1;
    END

    INSERT INTO dbo.RecepcionesAccesorios (RecepcionID, Descripcion)
    VALUES (@RecepcionID, @Descripcion);
END;
GO

/* ------------------------------------------------------------
   sp_RecepcionesDanios_Insertar  (#53, criterio 6)

   Un daño visible, con su zona. `ZonaVehiculo` es **texto** en la
   tabla: si la pantalla ofrece un desplegable de zonas, el juego de
   valores lo define la UI y no un catálogo — no hay tabla de zonas
   en el esquema.

   Igual que los accesorios: sin transacción propia, porque corre
   dentro de la del alta.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_RecepcionesDanios_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RecepcionesDanios_Insertar;
GO

CREATE PROCEDURE dbo.sp_RecepcionesDanios_Insertar
    @RecepcionID  INT,
    @Descripcion  VARCHAR(200),
    @ZonaVehiculo VARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @Descripcion  = NULLIF(LTRIM(RTRIM(ISNULL(@Descripcion, ''))), '');
    SET @ZonaVehiculo = NULLIF(LTRIM(RTRIM(ISNULL(@ZonaVehiculo, ''))), '');

    IF @RecepcionID IS NULL OR @Descripcion IS NULL
    BEGIN
        THROW 50701, 'Debe indicar la descripción del daño.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Recepciones WHERE RecepcionID = @RecepcionID)
    BEGIN
        THROW 50702, 'La recepción no existe.', 1;
    END

    INSERT INTO dbo.RecepcionesDanios (RecepcionID, Descripcion, ZonaVehiculo)
    VALUES (@RecepcionID, @Descripcion, @ZonaVehiculo);
END;
GO

/* ------------------------------------------------------------
   sp_Recepciones_Listar  (#53 y #54)

   La lectura del módulo. `@RecepcionID` en NULL devuelve la lista;
   con un id, esa fila.

   Devuelve **texto resuelto** —cliente, vehículo con marca y
   modelo, quien recibe— y los accesorios y daños **anidados como
   JSON**: son dos listas por recepción, y dos recordsets extra no
   llegarían a la API (`query()` entrega sólo el primero, lección
   del #34).

   Así el #54 muestra el detalle completo sin una consulta por
   recepción.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Recepciones_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Recepciones_Listar;
GO

CREATE PROCEDURE dbo.sp_Recepciones_Listar
    @RecepcionID INT      = NULL,
    @ClienteID   INT      = NULL,
    @VehiculoID  INT      = NULL,
    @Desde       DATETIME2 = NULL,
    @Hasta       DATETIME2 = NULL,
    /*
     * #292 (RF-078/TRV-03): mismo molde de `sp_Permisos_Listar`. `@Busqueda` cubre las mismas
     * columnas que ya usaba el buscador del front (`codigo`, `clienteNombre`, `placa`,
     * `motivoVisita`, `empleadoRecibeNombre`) — no es un parámetro sin uso real (criterio 3).
     */
    @Busqueda      VARCHAR(200) = NULL,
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
        re.RecepcionID,
        re.CodigoRecepcion,
        re.ClienteID,
        cl.Nombre AS ClienteNombre,
        re.VehiculoID,
        v.Placa,
        ma.Nombre AS Marca,
        mo.Nombre AS Modelo,
        re.FechaHoraIngreso,
        re.KilometrajeActual,
        re.NivelCombustible,
        re.MotivoVisita,
        re.DescripcionProblema,
        re.EmpleadoRecibeID,
        em.Nombre AS EmpleadoRecibeNombre,
        re.FechaEstimadaEntrega,
        re.Observaciones,
        Accesorios = ISNULL((
            SELECT ac.RecepcionAccesorioID AS id, ac.Descripcion AS descripcion
            FROM dbo.RecepcionesAccesorios ac
            WHERE ac.RecepcionID = re.RecepcionID
            ORDER BY ac.RecepcionAccesorioID ASC
            FOR JSON PATH
        ), '[]'),
        Danios = ISNULL((
            SELECT da.RecepcionDaniosID AS id, da.Descripcion AS descripcion, da.ZonaVehiculo AS zona
            FROM dbo.RecepcionesDanios da
            WHERE da.RecepcionID = re.RecepcionID
            ORDER BY da.RecepcionDaniosID ASC
            FOR JSON PATH
        ), '[]'),
        COUNT(*) OVER () AS TotalRegistros
    FROM dbo.Recepciones re
    INNER JOIN dbo.Clientes         cl ON cl.ClienteID        = re.ClienteID
    INNER JOIN dbo.Vehiculos        v  ON v.VehiculoID        = re.VehiculoID
    LEFT  JOIN dbo.MarcasVehiculos  ma ON ma.MarcaVehiculoID  = v.MarcaID
    LEFT  JOIN dbo.ModelosVehiculos mo ON mo.ModeloVehiculoID = v.ModeloID
    LEFT  JOIN dbo.Empleados        em ON em.EmpleadoID       = re.EmpleadoRecibeID
    WHERE (@RecepcionID IS NULL OR re.RecepcionID = @RecepcionID)
      AND (@ClienteID   IS NULL OR re.ClienteID   = @ClienteID)
      AND (@VehiculoID  IS NULL OR re.VehiculoID  = @VehiculoID)
      AND (@Desde       IS NULL OR re.FechaHoraIngreso >= @Desde)
      AND (@Hasta       IS NULL OR re.FechaHoraIngreso <  @Hasta)
      AND (@Busqueda IS NULL
           OR re.CodigoRecepcion LIKE '%' + @Busqueda + '%'
           OR cl.Nombre          LIKE '%' + @Busqueda + '%'
           OR v.Placa            LIKE '%' + @Busqueda + '%'
           OR re.MotivoVisita    LIKE '%' + @Busqueda + '%'
           OR em.Nombre          LIKE '%' + @Busqueda + '%')
    ORDER BY
        CASE WHEN @Orden = 'fecha'        THEN re.FechaHoraIngreso END ASC,
        CASE WHEN @Orden = 'fecha_desc'   THEN re.FechaHoraIngreso END DESC,
        CASE WHEN @Orden = 'cliente'      THEN cl.Nombre END ASC,
        CASE WHEN @Orden = 'cliente_desc' THEN cl.Nombre END DESC,
        CASE WHEN @Orden IS NULL OR @Orden NOT IN ('fecha','fecha_desc','cliente','cliente_desc')
             THEN re.FechaHoraIngreso END DESC,
        re.RecepcionID DESC
    OFFSET (@Pagina - 1) * @TamanioPagina ROWS
    FETCH NEXT @TamanioPagina ROWS ONLY;
END;
GO

/* ------------------------------------------------------------
   sp_Recepciones_Insertar  (#53, criterios 2 a 6)

   El alta completa, **en una transacción**: la recepción, sus
   accesorios, sus daños y el kilometraje del vehículo. Cuatro
   tablas, un `ROLLBACK` (criterio 6).

   Los accesorios y los daños llegan como **JSON**, no como una
   llamada por renglón: así el `INSERT` de los tres queda dentro de
   la misma transacción sin que la API tenga que abrir una. Si la
   API los insertara uno por uno, un fallo en el tercero dejaría los
   dos primeros guardados.

   `SET XACT_ABORT ON` es lo que garantiza el `ROLLBACK` ante
   cualquier error del motor y no sólo ante los `THROW` propios.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Recepciones_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Recepciones_Insertar;
GO

CREATE PROCEDURE dbo.sp_Recepciones_Insertar
    @ClienteID              INT,
    @VehiculoID             INT,
    @EmpleadoRecibeID       INT,
    @KilometrajeActual      INT,
    @FechaHoraIngreso       DATETIME2    = NULL,
    @NivelCombustible       VARCHAR(20)  = NULL,
    @MotivoVisita           VARCHAR(200) = NULL,
    @DescripcionProblema    VARCHAR(500) = NULL,
    @FechaEstimadaEntrega   DATETIME2    = NULL,
    @Observaciones          VARCHAR(500) = NULL,
    /** `[{"descripcion":"..."}]`. Texto libre: no hay catálogo de accesorios. */
    @Accesorios             NVARCHAR(MAX) = NULL,
    /** `[{"descripcion":"...","zona":"..."}]`. `ZonaVehiculo` es texto en la tabla. */
    @Danios                 NVARCHAR(MAX) = NULL,
    /**
     * La marca del criterio 4. `0` rechaza un kilometraje menor al último; `1` dice que el
     * usuario **vio la advertencia y confirmó**. Sin este parámetro el criterio se cumpliría
     * sólo si nadie llama a la API directo.
     */
    @KilometrajeConfirmado  BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @NivelCombustible    = NULLIF(LTRIM(RTRIM(ISNULL(@NivelCombustible, ''))), '');
    SET @MotivoVisita        = NULLIF(LTRIM(RTRIM(ISNULL(@MotivoVisita, ''))), '');
    SET @DescripcionProblema = NULLIF(LTRIM(RTRIM(ISNULL(@DescripcionProblema, ''))), '');
    SET @Observaciones       = NULLIF(LTRIM(RTRIM(ISNULL(@Observaciones, ''))), '');
    SET @FechaHoraIngreso    = ISNULL(@FechaHoraIngreso, SYSDATETIME());

    /*
     * Criterio 3: cliente, vehículo, kilometraje y persona que recibe. Se agregan acá
     * `NivelCombustible`, `MotivoVisita`, `DescripcionProblema` y `FechaEstimadaEntrega`
     * (encontrado en la revisión general en vivo): son `NOT NULL` en la tabla, pero el DTO y
     * el formulario los trataban como opcionales — el alta rompía con un 515 crudo en cuanto
     * alguno quedaba en blanco. Mismo patrón ya documentado del #53 en
     * `docs/DUDAS-121-136.md`, cerrado acá.
     */
    IF @ClienteID IS NULL OR @VehiculoID IS NULL OR @EmpleadoRecibeID IS NULL OR @KilometrajeActual IS NULL
       OR @NivelCombustible IS NULL OR @MotivoVisita IS NULL OR @DescripcionProblema IS NULL OR @FechaEstimadaEntrega IS NULL
    BEGIN
        THROW 50701, 'Debe completar los campos obligatorios.', 1;
    END

    IF @KilometrajeActual < 0
    BEGIN
        THROW 50701, 'El kilometraje no puede ser negativo.', 1;
    END

    EXEC dbo.sp_Recepciones_ValidarReferencias
        @ClienteID = @ClienteID, @VehiculoID = @VehiculoID, @EmpleadoRecibeID = @EmpleadoRecibeID;

    /*
     * Criterio 4. **Advertencia, no rechazo**: sólo se corta si el kilometraje es menor Y no
     * viene confirmado. Con `@KilometrajeConfirmado = 1` sigue de largo, que es lo que el
     * criterio pide («permitir confirmar»).
     */
    DECLARE @Ultimo INT = (
        SELECT MAX(k.Kilometraje)
        FROM (
            SELECT Kilometraje = KilometrajeActual FROM dbo.Vehiculos WHERE VehiculoID = @VehiculoID
            UNION ALL
            SELECT Kilometraje = KilometrajeActual FROM dbo.Recepciones WHERE VehiculoID = @VehiculoID
        ) k
    );

    IF @Ultimo IS NOT NULL AND @KilometrajeActual < @Ultimo AND ISNULL(@KilometrajeConfirmado, 0) = 0
    BEGIN
        DECLARE @Aviso VARCHAR(300) =
            CONCAT('El kilometraje es menor al último registrado (', @Ultimo, ' km). ¿Desea continuar?');

        THROW 50706, @Aviso, 1;
    END

    BEGIN TRANSACTION;

    /* El consecutivo, centralizado desde el #133 (sql/procedimientos/transversales.sql). */
    DECLARE @Codigo VARCHAR(20);
    EXEC dbo.sp_Consecutivos_Generar @TipoDocumento = 'RECEPCION', @Fecha = @FechaHoraIngreso, @Codigo = @Codigo OUTPUT;

    INSERT INTO dbo.Recepciones
        (CodigoRecepcion, ClienteID, VehiculoID, FechaHoraIngreso, KilometrajeActual,
         NivelCombustible, MotivoVisita, DescripcionProblema, EmpleadoRecibeID,
         FechaEstimadaEntrega, Observaciones)
    VALUES
        (@Codigo, @ClienteID, @VehiculoID, @FechaHoraIngreso, @KilometrajeActual,
         @NivelCombustible, @MotivoVisita, @DescripcionProblema, @EmpleadoRecibeID,
         @FechaEstimadaEntrega, @Observaciones);

    DECLARE @RecepcionID INT = CAST(SCOPE_IDENTITY() AS INT);

    /*
     * Los accesorios y los daños, desde el JSON. `OPENJSON` y no un bucle con
     * `EXEC sp_...Insertar` por renglón: un `INSERT ... SELECT` es una sentencia, entra en la
     * transacción igual, y no paga el costo de N llamadas.
     *
     * Los renglones vacíos se descartan acá —`NULLIF(LTRIM(RTRIM(...)), '')`— porque un
     * formulario con un renglón en blanco es lo normal, no un error.
     */
    IF @Accesorios IS NOT NULL
    BEGIN
        INSERT INTO dbo.RecepcionesAccesorios (RecepcionID, Descripcion)
        SELECT @RecepcionID, LTRIM(RTRIM(j.descripcion))
        FROM OPENJSON(@Accesorios) WITH (descripcion VARCHAR(200) '$.descripcion') j
        WHERE NULLIF(LTRIM(RTRIM(ISNULL(j.descripcion, ''))), '') IS NOT NULL;
    END

    IF @Danios IS NOT NULL
    BEGIN
        INSERT INTO dbo.RecepcionesDanios (RecepcionID, Descripcion, ZonaVehiculo)
        SELECT @RecepcionID, LTRIM(RTRIM(j.descripcion)), NULLIF(LTRIM(RTRIM(ISNULL(j.zona, ''))), '')
        FROM OPENJSON(@Danios) WITH (descripcion VARCHAR(200) '$.descripcion', zona VARCHAR(50) '$.zona') j
        WHERE NULLIF(LTRIM(RTRIM(ISNULL(j.descripcion, ''))), '') IS NOT NULL;
    END

    /*
     * Criterio 5: **el kilometraje del vehículo**. Dentro de la transacción, porque si la
     * recepción se guardara y esto no, el historial quedaría inconsistente.
     *
     * Se actualiza **siempre con lo recibido**, incluso si es menor que el anterior: es el dato
     * de este ingreso, y si el odómetro se cambió o se reinició el valor menor es el correcto.
     * La serie histórica la conserva `Recepciones.KilometrajeActual`, que es de donde el #47 la
     * lee.
     */
    UPDATE dbo.Vehiculos
    SET KilometrajeActual = @KilometrajeActual
    WHERE VehiculoID = @VehiculoID;

    COMMIT TRANSACTION;

    EXEC dbo.sp_Recepciones_Listar @RecepcionID = @RecepcionID;
END;
GO

/* ============================================================
   FOTOGRAFÍAS DE LA RECEPCIÓN (#54)
   ============================================================

   `RecepcionesFotos` guarda `RutaArchivo` (texto), **no la imagen**.
   Y el esquema no dice dónde vive el archivo, así que §2.a del #54
   daba tres caminos:

     - disco del servidor,
     - un servicio externo (S3, Cloudinary),
     - la imagen en la base, en `VARBINARY`.

   El tercero **no se puede sin cambiar el DDL**, y el DDL no es
   nuestro. Se eligió el primero, con la carpeta configurable por
   variable de entorno.

   **La limitación, dicha y no escondida:** los archivos no están en
   git ni en la base, así que si el proyecto se entrega como
   repositorio + script SQL **las fotos no viajan**, y en un hosting
   efímero se pierden en cada despliegue. Es una consecuencia del
   esquema, no un descuido. Queda escrito también en
   `docs/CONTEXTO-DESARROLLO.md`.

   **No hay transacción en este bloque, al revés del alta del #53.**
   El criterio 5 pide subir «sin perder las ya cargadas», o sea que
   cada foto es **una operación independiente**: se sube de a una y
   el fallo de la tercera no toca a las dos primeras. Envolver las
   tres en una transacción sería exactamente lo contrario.
   ============================================================ */

/* ------------------------------------------------------------
   sp_RecepcionesFotos_Insertar  (#54, criterios 1 y 6)

   Asocia **una** foto ya guardada en disco. La API es la que
   escribió el archivo y le pasa la ruta.

   La ruta se valida no vacía: una fila con `RutaArchivo` en blanco
   es una foto que no se puede mostrar ni borrar, y ensucia el
   detalle para siempre.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_RecepcionesFotos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RecepcionesFotos_Insertar;
GO

CREATE PROCEDURE dbo.sp_RecepcionesFotos_Insertar
    @RecepcionID INT,
    @RutaArchivo VARCHAR(300)
AS
BEGIN
    SET NOCOUNT ON;

    SET @RutaArchivo = NULLIF(LTRIM(RTRIM(ISNULL(@RutaArchivo, ''))), '');

    IF @RecepcionID IS NULL OR @RutaArchivo IS NULL
    BEGIN
        THROW 50701, 'Debe indicar la recepción y la ruta de la fotografía.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Recepciones WHERE RecepcionID = @RecepcionID)
    BEGIN
        THROW 50702, 'La recepción no existe.', 1;
    END

    /* `FechaCarga` la pone el DEFAULT de la tabla, como todas las fechas del proyecto. */
    INSERT INTO dbo.RecepcionesFotos (RecepcionID, RutaArchivo)
    VALUES (@RecepcionID, @RutaArchivo);

    DECLARE @RecepcionFotoID INT = CAST(SCOPE_IDENTITY() AS INT);

    SELECT RecepcionFotoID, RecepcionID, RutaArchivo, FechaCarga
    FROM dbo.RecepcionesFotos
    WHERE RecepcionFotoID = @RecepcionFotoID;
END;
GO

/* ------------------------------------------------------------
   sp_RecepcionesFotos_Eliminar  (#54, criterios 4 y 6)

   Borra la fila y **devuelve la ruta** del archivo que quedó
   huérfano, para que la API pueda borrarlo del disco.

   Devolverla es el punto: si el procedimiento sólo borrara la fila,
   la API no sabría qué archivo eliminar y el disco se llenaría de
   huérfanos (§2.e).

   El orden es deliberado: **primero la fila, después el archivo**.
   Al revés, si el borrado de la fila fallara, el detalle mostraría
   una imagen rota — y una imagen rota es peor que un archivo de más
   en el disco.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_RecepcionesFotos_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RecepcionesFotos_Eliminar;
GO

CREATE PROCEDURE dbo.sp_RecepcionesFotos_Eliminar
    @RecepcionFotoID INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Ruta VARCHAR(300) =
        (SELECT RutaArchivo FROM dbo.RecepcionesFotos WHERE RecepcionFotoID = @RecepcionFotoID);

    IF @Ruta IS NULL AND NOT EXISTS (SELECT 1 FROM dbo.RecepcionesFotos WHERE RecepcionFotoID = @RecepcionFotoID)
    BEGIN
        THROW 50707, 'La fotografía no existe.', 1;
    END

    DELETE FROM dbo.RecepcionesFotos WHERE RecepcionFotoID = @RecepcionFotoID;

    /* La ruta del archivo huérfano, para que la API lo borre del disco. */
    SELECT RutaArchivo = @Ruta;
END;
GO

/* ------------------------------------------------------------
   sp_Recepciones_Obtener  (#54, criterios 3 y 6)

   El detalle completo: **cabecera + accesorios + daños + fotos**.
   Cuatro conjuntos en una sola llamada.

   Delega en `sp_Recepciones_Listar` —que ya trae la cabecera con
   accesorios y daños anidados— y le suma las fotos. Es el mismo
   criterio que el #46 usó con `sp_Vehiculos_Obtener`: el
   procedimiento existe con el nombre que el criterio 6 pide, y no
   duplica la consulta de seis `JOIN` que ya está escrita.

   Las tres listas van como **JSON en la fila de la cabecera**,
   porque varios recordsets no llegan a la API: `query()` entrega
   sólo el primero (lección del #34).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Recepciones_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Recepciones_Obtener;
GO

CREATE PROCEDURE dbo.sp_Recepciones_Obtener
    @RecepcionID INT
AS
BEGIN
    SET NOCOUNT ON;

    /*
     * Las fotos van en una tabla temporal y no en un `EXEC` anidado, porque hay que **sumarlas**
     * al recordset de `sp_Recepciones_Listar` y no devolverlas aparte. `INSERT ... EXEC` es la
     * única forma de capturar el resultado de un procedimiento en T-SQL.
     */
    DECLARE @Cabecera TABLE (
        RecepcionID INT, CodigoRecepcion VARCHAR(20), ClienteID INT, ClienteNombre VARCHAR(150),
        VehiculoID INT, Placa VARCHAR(20), Marca VARCHAR(100), Modelo VARCHAR(100),
        FechaHoraIngreso DATETIME2, KilometrajeActual INT, NivelCombustible VARCHAR(20),
        MotivoVisita VARCHAR(200), DescripcionProblema VARCHAR(500), EmpleadoRecibeID INT,
        EmpleadoRecibeNombre VARCHAR(150), FechaEstimadaEntrega DATETIME2,
        Observaciones VARCHAR(500), Accesorios NVARCHAR(MAX), Danios NVARCHAR(MAX)
    );

    INSERT INTO @Cabecera
    EXEC dbo.sp_Recepciones_Listar @RecepcionID = @RecepcionID;

    SELECT
        c.*,
        Fotos = ISNULL((
            SELECT fo.RecepcionFotoID AS id, fo.RutaArchivo AS ruta, fo.FechaCarga AS fechaCarga
            FROM dbo.RecepcionesFotos fo
            WHERE fo.RecepcionID = c.RecepcionID
            ORDER BY fo.RecepcionFotoID ASC
            FOR JSON PATH
        ), '[]')
    FROM @Cabecera c;
END;
GO
