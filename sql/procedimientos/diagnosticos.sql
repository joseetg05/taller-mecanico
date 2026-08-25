/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Procedimientos almacenados de `Diagnosticos` (#55 a #59)

   Toda escritura pasa por acá: la API no emite INSERT, UPDATE ni
   DELETE directos (RNF-004, criterio 6). Las lecturas también.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la
   misma base. No lleva `USE`.

   Códigos de error de negocio — el módulo estrena el rango 508xx:
     50801  faltan campos obligatorios
     50802  el diagnóstico no existe
     50803  la recepción no existe
     50804  el empleado no existe o no está activo
     50805  el servicio o el producto no existe o está inactivo
     50806  el estado de diagnóstico no existe
     50807  transición de estado no permitida (#56 a #58)
     50808  el diagnóstico ya no admite cambios (#56)

   ============================================================
   LOS CRITERIOS 2 Y 3 PIDEN COLUMNAS QUE NO EXISTEN — LEER ESTO
   ============================================================

   Medido sobre el esquema:

     ServiciosXDiagnosticos   DiagnosticoID, ServicioID
                              ← sin cantidad, sin precio
     RepuestosXDiagnosticos   DiagnosticoID, ProductoID, Cantidad
                              ← sin precio

   El criterio 2 pide servicios «con su cantidad y precio» y el
   criterio 3 repuestos «con cantidad y precio». **No hay dónde
   guardar la cantidad del servicio ni el precio de ninguno de los
   dos.**

   Y no es un olvido del esquema. Mirá lo que tiene la cotización,
   dos tiquetes después:

     ServiciosXCotizaciones   ..., HorasManoObra, CostoManoObra, Aprobado
     ProductosXCotizaciones   ..., Cantidad, PrecioUnitario, Aprobado

   **El esquema pone los precios en la cotización, no en el
   diagnóstico**, y tiene sentido de negocio: el diagnóstico dice
   *qué hace falta*, la cotización dice *cuánto cuesta* y es la que
   congela el precio — que es exactamente lo que el #47 verificó en
   las órdenes de trabajo.

   Lo que se hizo (§2.a, la salida recomendada):

   - se guarda **qué** servicios y **qué** repuestos, con la cantidad
     de los repuestos, que es la única que la tabla admite;
   - la lectura **calcula** el precio vigente del catálogo
     (`Servicios.PrecioBase`, `Productos.PrecioVenta`) y lo devuelve
     para que la pantalla estime el costo;
   - ese cálculo es lo que alimenta `Diagnosticos.CostoEstimado`, una
     columna que **sí** existe y es donde el esquema quiere el número.

   Lo que **no** se hizo, a propósito: inventar un `VARCHAR` para
   meter el precio adentro, ni pedir columnas nuevas —el DDL no es
   nuestro—.

   Consecuencia honesta: **el precio del diagnóstico es el vigente
   hoy, no uno congelado.** Si el catálogo cambia, el costo estimado
   de un diagnóstico viejo cambia con él. El precio que no se mueve
   es el de la cotización (#60) y el de la orden (#47).
   ============================================================ */

/* ------------------------------------------------------------
   Semilla de `EstadosDiagnosticos`  (#55, criterio 5)

   La tabla estaba en **cero filas** y el criterio 5 exige
   `'Pendiente'`. Se siembran los **cinco** que el módulo entero
   necesita, no sólo el de este tiquete:

     Pendiente                  ← el criterio 5 del #55
     En revisión, Finalizado    ← el #56
     Aprobado                   ← el #57
     Rechazado por el cliente   ← el #58

   Sembrar uno ahora obligaría a sembrar cuatro después, y el #56 se
   quedaría sin poder mover nada.

   `NOT EXISTS` por nombre: correrlo dos veces no duplica.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_SembrarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_SembrarEstados;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_SembrarEstados
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.EstadosDiagnosticos (Codigo, Nombre, Estado)
    SELECT e.Codigo, e.Nombre, 1
    FROM (VALUES ('PENDIENTE', 'Pendiente'), ('EN_REVISION', 'En revisión'), ('FINALIZADO', 'Finalizado'),
                 ('APROBADO', 'Aprobado'), ('RECHAZADO', 'Rechazado por el cliente')) AS e(Codigo, Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstadosDiagnosticos x WHERE LOWER(x.Nombre) = LOWER(e.Nombre));

    SELECT EstadoDiagnosticoID AS Id, Nombre, Estado FROM dbo.EstadosDiagnosticos ORDER BY EstadoDiagnosticoID ASC;
END;
GO

/* ------------------------------------------------------------
   El permiso que faltaba  (#55, §2.d)

   El catálogo tenía `diagnosticos/consultar`, `diagnosticos/registrar`
   y `diagnosticos/aprobar`, pero **no `diagnosticos/modificar`** — y
   el #56 es «modificar diagnóstico».

   Es la **quinta vez** en estas fases que un tiquete se topa con un
   permiso que no existe (#45, #47, #48, #53). Se agrega acá, que es
   el primer tiquete del módulo, para que el módulo entero sea
   coherente y el #56 no arranque tropezando.

   Asignación: a los roles que ya tienen `diagnosticos/registrar` —el
   mecánico que escribe el diagnóstico es el que lo corrige—.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT 'DIAGNOSTICOS_MODIFICAR', 'diagnosticos/modificar', 'Modificar diagnósticos existentes', 'diagnosticos', 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos WHERE Nombre = 'diagnosticos/modificar');
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'diagnosticos/modificar') AS nuevo
WHERE EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
        WHERE pr.RolID = r.RolID AND p.Nombre = 'diagnosticos/registrar')
  AND NOT EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Diagnosticos_Listar  (#55 y #59)

   La lectura del módulo. Devuelve la cabecera con **texto resuelto**
   —recepción, cliente, vehículo, responsable, estado— y las **tres
   listas anidadas como JSON**: servicios, repuestos y mecánicos.

   Tres recordsets extra no llegarían a la API (`query()` entrega
   sólo el primero, lección del #34).

   **Los precios se calculan acá**, del catálogo vigente, porque las
   tablas puente no los guardan (ver el encabezado). Los repuestos
   traen además la **existencia disponible** que pide el criterio 3.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_Listar;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_Listar
    @DiagnosticoID       INT      = NULL,
    @RecepcionID         INT      = NULL,
    @EstadoDiagnosticoID INT      = NULL,
    @VehiculoID          INT      = NULL,
    @Desde               DATETIME2 = NULL,
    @Hasta               DATETIME2 = NULL,
    /**
     * El mecánico, para el criterio 2 del #59. Filtra por **el responsable o cualquiera de los
     * asignados**: si sólo mirara `EmpleadoResponsableID`, «los diagnósticos de Ana» dejaría afuera
     * los que Ana trabajó sin ser la responsable — y el criterio 4 del #55 existe justamente porque
     * un diagnóstico puede tener varios mecánicos.
     */
    @EmpleadoID          INT      = NULL,
    /*
     * #292 (RF-078/TRV-03): mismo molde de `sp_Permisos_Listar`. `@Busqueda` cubre las mismas
     * columnas que ya usaba el buscador del front (`codigoRecepcion`, `clienteNombre`, `placa`,
     * `empleadoResponsableNombre`, `problemasEncontrados`, `estado`) — no es un parámetro sin uso
     * real (criterio 3).
     */
    @Busqueda            VARCHAR(200) = NULL,
    @Pagina              INT          = 1,
    @TamanioPagina       INT          = 25,
    @Orden               VARCHAR(30)  = NULL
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
        d.DiagnosticoID,
        d.RecepcionID,
        re.CodigoRecepcion,
        re.ClienteID,
        cl.Nombre AS ClienteNombre,
        re.VehiculoID,
        v.Placa,
        ma.Nombre AS Marca,
        mo.Nombre AS Modelo,
        d.EmpleadoResponsableID,
        em.Nombre AS EmpleadoResponsableNombre,
        d.FechaHora,
        d.ProblemasEncontrados,
        d.PruebasRealizadas,
        d.PosiblesCausas,
        d.Recomendaciones,
        d.ManoObraEstimadaHoras,
        d.TiempoEstimadoReparacion,
        d.CostoEstimado,
        d.EstadoDiagnosticoID,
        ed.Nombre AS Estado,
        /*
         * Servicios. `ServiciosXDiagnosticos` **no tiene cantidad ni precio**, así que la
         * cantidad no existe y el precio es el `PrecioBase` **vigente** del catálogo. Ver el
         * encabezado del archivo.
         */
        Servicios = ISNULL((
            SELECT sv.ServicioID AS id, sv.Nombre AS nombre, sv.CodigoInterno AS codigoInterno,
                   sv.PrecioBase AS precioVigente
            FROM dbo.ServiciosXDiagnosticos sxd
            INNER JOIN dbo.Servicios sv ON sv.ServicioID = sxd.ServicioID
            WHERE sxd.DiagnosticoID = d.DiagnosticoID
            ORDER BY sv.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        /*
         * Repuestos. La **cantidad sí existe**; el precio es el `PrecioVenta` vigente.
         *
         * Y la **existencia disponible** del criterio 3: `ExistenciasProductos` la guarda **por
         * bodega**, así que se **suman todas**. Es lo simple y lo honesto: decir «hay 4» cuando
         * hay 3 en una bodega y 1 en otra es cierto, y elegir una bodega escondería el resto.
         */
        Repuestos = ISNULL((
            SELECT pr.ProductoID AS id, pr.Nombre AS nombre, pr.CodigoInterno AS codigoInterno,
                   rxd.Cantidad AS cantidad, pr.PrecioVenta AS precioVigente,
                   existenciaDisponible = ISNULL((SELECT SUM(ex.ExistenciaActual)
                                                  FROM dbo.ExistenciasProductos ex
                                                  WHERE ex.ProductoID = pr.ProductoID), 0)
            FROM dbo.RepuestosXDiagnosticos rxd
            INNER JOIN dbo.Productos pr ON pr.ProductoID = rxd.ProductoID
            WHERE rxd.DiagnosticoID = d.DiagnosticoID
            ORDER BY pr.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        /*
         * Criterio 4: varios mecánicos. `MecanicosXDiagnosticos` es un puente simple.
         *
         * `Especialidad` se eliminó (fase 2 de la alineación con el esquema oficial): se muestra el
         * puesto, vía el catálogo `PuestosEmpleados`.
         */
        Mecanicos = ISNULL((
            SELECT me.EmpleadoID AS id, me.Nombre AS nombre, pe.Nombre AS especialidad
            FROM dbo.MecanicosXDiagnosticos mxd
            INNER JOIN dbo.Empleados me ON me.EmpleadoID = mxd.EmpleadoID
            INNER JOIN dbo.PuestosEmpleados pe ON pe.PuestoEmpleadoID = me.PuestoEmpleadoID
            WHERE mxd.DiagnosticoID = d.DiagnosticoID
            ORDER BY me.Nombre ASC
            FOR JSON PATH
        ), '[]'),
        COUNT(*) OVER () AS TotalRegistros
    FROM dbo.Diagnosticos d
    INNER JOIN dbo.Recepciones          re ON re.RecepcionID        = d.RecepcionID
    INNER JOIN dbo.Clientes             cl ON cl.ClienteID          = re.ClienteID
    INNER JOIN dbo.Vehiculos            v  ON v.VehiculoID          = re.VehiculoID
    LEFT  JOIN dbo.MarcasVehiculos      ma ON ma.MarcaVehiculoID    = v.MarcaID
    LEFT  JOIN dbo.ModelosVehiculos     mo ON mo.ModeloVehiculoID   = v.ModeloID
    LEFT  JOIN dbo.Empleados            em ON em.EmpleadoID         = d.EmpleadoResponsableID
    LEFT  JOIN dbo.EstadosDiagnosticos  ed ON ed.EstadoDiagnosticoID = d.EstadoDiagnosticoID
    WHERE (@DiagnosticoID       IS NULL OR d.DiagnosticoID       = @DiagnosticoID)
      AND (@RecepcionID         IS NULL OR d.RecepcionID         = @RecepcionID)
      AND (@EstadoDiagnosticoID IS NULL OR d.EstadoDiagnosticoID = @EstadoDiagnosticoID)
      AND (@VehiculoID          IS NULL OR re.VehiculoID         = @VehiculoID)
      AND (@Desde               IS NULL OR d.FechaHora          >= @Desde)
      AND (@Hasta               IS NULL OR d.FechaHora          <  @Hasta)
      AND (@EmpleadoID          IS NULL
           OR d.EmpleadoResponsableID = @EmpleadoID
           OR EXISTS (SELECT 1 FROM dbo.MecanicosXDiagnosticos mx
                      WHERE mx.DiagnosticoID = d.DiagnosticoID AND mx.EmpleadoID = @EmpleadoID))
      AND (@Busqueda IS NULL
           OR re.CodigoRecepcion LIKE '%' + @Busqueda + '%'
           OR cl.Nombre          LIKE '%' + @Busqueda + '%'
           OR v.Placa            LIKE '%' + @Busqueda + '%'
           OR em.Nombre          LIKE '%' + @Busqueda + '%'
           OR d.ProblemasEncontrados LIKE '%' + @Busqueda + '%'
           OR ed.Nombre          LIKE '%' + @Busqueda + '%')
    ORDER BY
        CASE WHEN @Orden = 'fecha'        THEN d.FechaHora END ASC,
        CASE WHEN @Orden = 'fecha_desc'   THEN d.FechaHora END DESC,
        CASE WHEN @Orden = 'cliente'      THEN cl.Nombre END ASC,
        CASE WHEN @Orden = 'cliente_desc' THEN cl.Nombre END DESC,
        CASE WHEN @Orden = 'estado'       THEN ed.Nombre END ASC,
        CASE WHEN @Orden = 'estado_desc'  THEN ed.Nombre END DESC,
        CASE WHEN @Orden IS NULL OR @Orden NOT IN ('fecha','fecha_desc','cliente','cliente_desc','estado','estado_desc')
             THEN d.FechaHora END DESC,
        d.DiagnosticoID DESC
    OFFSET (@Pagina - 1) * @TamanioPagina ROWS
    FETCH NEXT @TamanioPagina ROWS ONLY;
END;
GO

/* ------------------------------------------------------------
   Los tres procedimientos de las tablas puente  (#55, criterio 6)

   El criterio 6 los nombra, así que existen. Los tres se llaman
   **desde dentro** de la transacción de `sp_Diagnosticos_Insertar`,
   así que **ninguno abre una propia**: si cada uno abriera la suya,
   un fallo en el tercer repuesto dejaría los dos primeros guardados
   y el criterio 6 pide `ROLLBACK` completo.

   El alta los usa por lote (`OPENJSON`) por lo mismo que el #53:
   N llamadas desde la API no caben en una transacción del
   procedimiento. Existen igual porque el #56 los necesita para
   agregar una línea a un diagnóstico ya creado.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ServiciosXDiagnosticos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ServiciosXDiagnosticos_Insertar;
GO

CREATE PROCEDURE dbo.sp_ServiciosXDiagnosticos_Insertar
    @DiagnosticoID INT,
    @ServicioID    INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Diagnosticos WHERE DiagnosticoID = @DiagnosticoID)
    BEGIN
        THROW 50802, 'El diagnóstico no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Servicios WHERE ServicioID = @ServicioID AND Estado = 1)
    BEGIN
        THROW 50805, 'El servicio seleccionado no existe o está inactivo.', 1;
    END

    /*
     * `ServiciosXDiagnosticos` es un puente sin columnas propias, así que el mismo servicio dos
     * veces sería una fila duplicada sin significado. Se ignora en silencio: agregar dos veces el
     * mismo servicio es un doble clic, no un error que valga interrumpir.
     */
    IF NOT EXISTS (SELECT 1 FROM dbo.ServiciosXDiagnosticos WHERE DiagnosticoID = @DiagnosticoID AND ServicioID = @ServicioID)
    BEGIN
        INSERT INTO dbo.ServiciosXDiagnosticos (DiagnosticoID, ServicioID)
        VALUES (@DiagnosticoID, @ServicioID);
    END
END;
GO

IF OBJECT_ID('dbo.sp_RepuestosXDiagnosticos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RepuestosXDiagnosticos_Insertar;
GO

CREATE PROCEDURE dbo.sp_RepuestosXDiagnosticos_Insertar
    @DiagnosticoID INT,
    @ProductoID    INT,
    @Cantidad      DECIMAL(18, 2)
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Diagnosticos WHERE DiagnosticoID = @DiagnosticoID)
    BEGIN
        THROW 50802, 'El diagnóstico no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID AND Estado = 1)
    BEGIN
        THROW 50805, 'El repuesto seleccionado no existe o está inactivo.', 1;
    END

    IF ISNULL(@Cantidad, 0) <= 0
    BEGIN
        THROW 50801, 'La cantidad del repuesto debe ser mayor que cero.', 1;
    END

    /*
     * Acá el duplicado **sí importa**, porque hay cantidad: el mismo repuesto dos veces significa
     * que hacen falta más unidades. Se **suma** en vez de insertar otra fila — el puente no tiene
     * clave propia, así que dos filas del mismo producto serían indistinguibles.
     */
    IF EXISTS (SELECT 1 FROM dbo.RepuestosXDiagnosticos WHERE DiagnosticoID = @DiagnosticoID AND ProductoID = @ProductoID)
    BEGIN
        UPDATE dbo.RepuestosXDiagnosticos
        SET Cantidad = Cantidad + @Cantidad
        WHERE DiagnosticoID = @DiagnosticoID AND ProductoID = @ProductoID;
    END
    ELSE
    BEGIN
        INSERT INTO dbo.RepuestosXDiagnosticos (DiagnosticoID, ProductoID, Cantidad)
        VALUES (@DiagnosticoID, @ProductoID, @Cantidad);
    END
END;
GO

IF OBJECT_ID('dbo.sp_MecanicosXDiagnosticos_Asignar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_MecanicosXDiagnosticos_Asignar;
GO

CREATE PROCEDURE dbo.sp_MecanicosXDiagnosticos_Asignar
    @DiagnosticoID INT,
    @EmpleadoID    INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Diagnosticos WHERE DiagnosticoID = @DiagnosticoID)
    BEGIN
        THROW 50802, 'El diagnóstico no existe.', 1;
    END

    /* `Empleados` usa `EstadoLaboral`, no `Estado`: la trampa del #32. */
    IF NOT EXISTS (SELECT 1 FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoID AND EstadoLaboral = 1)
    BEGIN
        THROW 50804, 'El mecánico seleccionado no existe o no está activo.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.MecanicosXDiagnosticos WHERE DiagnosticoID = @DiagnosticoID AND EmpleadoID = @EmpleadoID)
    BEGIN
        INSERT INTO dbo.MecanicosXDiagnosticos (DiagnosticoID, EmpleadoID)
        VALUES (@DiagnosticoID, @EmpleadoID);
    END
END;
GO

/* ------------------------------------------------------------
   sp_Diagnosticos_ListarEstados  (#59)

   El catálogo de estados, para que la pantalla arme sus filtros
   y sus botones de transición con **los ids reales de la base**.

   Sin esto el front los tomaba de una constante propia numerada
   1..5, mientras la base los tenía en 3..7 —los IDENTITY que
   quedaron al sembrarlos—, así que el filtro por estado pedía uno
   y recibía otro: elegir «Rechazado por el cliente» consultaba
   «Finalizado» y la lista salía vacía.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_ListarEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_ListarEstados;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_ListarEstados
AS
BEGIN
    SET NOCOUNT ON;

    SELECT EstadoDiagnosticoID AS Id, Nombre, Estado
    FROM dbo.EstadosDiagnosticos
    ORDER BY EstadoDiagnosticoID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Diagnosticos_Insertar  (#55, criterios 5 y 6)

   El alta completa, **en una transacción**: la cabecera y los tres
   puentes. Cuatro tablas, un `ROLLBACK`. El molde es el #53.

   El estado **no es parámetro**: el criterio 5 dice que el
   diagnóstico nace en `'Pendiente'` y punto. El #56 y el #57 son los
   que lo mueven.

   Los servicios, los repuestos y los mecánicos llegan como **JSON**,
   no en una llamada por renglón, por lo mismo que el #53: N llamadas
   desde la API no entran en la transacción del procedimiento.

   **El mecánico responsable se agrega solo a la lista de mecánicos.**
   Si el responsable no estuviera en `MecanicosXDiagnosticos`, la
   consulta del #59 mostraría un diagnóstico «sin mecánicos» que sí
   tiene uno. El criterio 4 habla de asociar *varios*; el responsable
   es el primero.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_Insertar;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_Insertar
    @RecepcionID              INT,
    @EmpleadoResponsableID    INT,
    @ProblemasEncontrados     VARCHAR(1000),
    @FechaHora                DATETIME2      = NULL,
    @PruebasRealizadas        VARCHAR(1000)  = NULL,
    @PosiblesCausas           VARCHAR(1000)  = NULL,
    @Recomendaciones          VARCHAR(1000)  = NULL,
    @ManoObraEstimadaHoras    DECIMAL(18, 2) = NULL,
    @TiempoEstimadoReparacion VARCHAR(50)    = NULL,
    @CostoEstimado            DECIMAL(18, 2) = NULL,
    /** `[{"servicioId":1}]` — sin cantidad ni precio: la tabla no los tiene. */
    @Servicios                NVARCHAR(MAX)  = NULL,
    /** `[{"productoId":1,"cantidad":2}]` — sin precio: la tabla no lo tiene. */
    @Repuestos                NVARCHAR(MAX)  = NULL,
    /** `[{"empleadoId":1}]` (criterio 4). El responsable se agrega solo. */
    @Mecanicos                NVARCHAR(MAX)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @ProblemasEncontrados     = NULLIF(LTRIM(RTRIM(ISNULL(@ProblemasEncontrados, ''))), '');
    SET @FechaHora                = ISNULL(@FechaHora, SYSDATETIME());

    /*
     * `PruebasRealizadas`, `PosiblesCausas`, `Recomendaciones`, `ManoObraEstimadaHoras`,
     * `TiempoEstimadoReparacion` y `CostoEstimado` son `NOT NULL` en el esquema oficial, pero el
     * criterio 5 (y el propio DTO, `CrearDiagnosticoDto`) los declara opcionales a propósito: un
     * diagnóstico nace con el problema y el responsable, y estos seis se completan progresivamente
     * a medida que el mecánico investiga — no se pueden pedir todos de entrada sin contradecir esa
     * decisión ya tomada. En vez de forzarlos a obligatorios (que sí correspondería si fueran datos
     * reales que siempre se conocen al momento del alta, como pasó con `Vehiculos`/`Recepciones` en
     * esta misma ronda), se usa un valor por defecto neutro —cadena vacía, `0`— para cumplir el
     * `NOT NULL` sin inventar un dato que no se tiene. Es el mismo criterio que ya usa este archivo
     * para otros casos: la falta de dato no se esconde como un valor real, se representa con el
     * "nada" más literal que el tipo permite.
     */
    SET @PruebasRealizadas        = ISNULL(LTRIM(RTRIM(@PruebasRealizadas)), '');
    SET @PosiblesCausas           = ISNULL(LTRIM(RTRIM(@PosiblesCausas)), '');
    SET @Recomendaciones          = ISNULL(LTRIM(RTRIM(@Recomendaciones)), '');
    SET @TiempoEstimadoReparacion = ISNULL(LTRIM(RTRIM(@TiempoEstimadoReparacion)), '');
    SET @ManoObraEstimadaHoras    = ISNULL(@ManoObraEstimadaHoras, 0);
    SET @CostoEstimado            = ISNULL(@CostoEstimado, 0);

    /* Criterio 5: el problema encontrado y el mecánico responsable. */
    IF @RecepcionID IS NULL OR @EmpleadoResponsableID IS NULL OR @ProblemasEncontrados IS NULL
    BEGIN
        THROW 50801, 'Debe completar los campos obligatorios.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Recepciones WHERE RecepcionID = @RecepcionID)
    BEGIN
        THROW 50803, 'La recepción no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoResponsableID AND EstadoLaboral = 1)
    BEGIN
        THROW 50804, 'El mecánico responsable no existe o no está activo.', 1;
    END

    /* Criterio 5: el estado inicial lo fija el criterio, no el llamador. */
    DECLARE @EstadoPendiente INT =
        (SELECT TOP 1 EstadoDiagnosticoID FROM dbo.EstadosDiagnosticos WHERE LOWER(Nombre) = 'pendiente' ORDER BY EstadoDiagnosticoID);

    IF @EstadoPendiente IS NULL
    BEGIN
        THROW 50806, 'Falta el estado ''Pendiente'' en el catálogo. Ejecute sp_Diagnosticos_SembrarEstados.', 1;
    END

    BEGIN TRANSACTION;

    INSERT INTO dbo.Diagnosticos
        (RecepcionID, EmpleadoResponsableID, FechaHora, ProblemasEncontrados, PruebasRealizadas,
         PosiblesCausas, Recomendaciones, ManoObraEstimadaHoras, TiempoEstimadoReparacion,
         CostoEstimado, EstadoDiagnosticoID)
    VALUES
        (@RecepcionID, @EmpleadoResponsableID, @FechaHora, @ProblemasEncontrados, @PruebasRealizadas,
         @PosiblesCausas, @Recomendaciones, @ManoObraEstimadaHoras, @TiempoEstimadoReparacion,
         @CostoEstimado, @EstadoPendiente);

    DECLARE @DiagnosticoID INT = CAST(SCOPE_IDENTITY() AS INT);

    /*
     * Las tres listas se **validan antes de insertarlas**, y no se dejan filtrar por el
     * `INNER JOIN` de más abajo.
     *
     * Sin esto, un id que no existe —un `productoId` equivocado, un servicio de otra
     * instalación, un empleado dado de baja— desaparecía en silencio: el alta respondía 201 y
     * la lista volvía **sin esa línea**, así que quien la mandó creía que quedó registrada. Un
     * puente sin clave propia no da ningún error por sí solo, de modo que el filtro del JOIN
     * era indistinguible de un guardado correcto.
     *
     * Los códigos son los que el módulo ya tenía declarados: 50805 para catálogos y 50804 para
     * empleados.
     */
    IF @Servicios IS NOT NULL AND EXISTS (
        SELECT 1
        FROM OPENJSON(@Servicios) WITH (servicioId INT '$.servicioId') j
        WHERE NOT EXISTS (SELECT 1 FROM dbo.Servicios sv WHERE sv.ServicioID = j.servicioId AND sv.Estado = 1))
    BEGIN
        THROW 50805, 'El servicio o repuesto seleccionado no existe o está inactivo.', 1;
    END

    IF @Repuestos IS NOT NULL AND EXISTS (
        SELECT 1
        FROM OPENJSON(@Repuestos) WITH (productoId INT '$.productoId') j
        WHERE NOT EXISTS (SELECT 1 FROM dbo.Productos pr WHERE pr.ProductoID = j.productoId AND pr.Estado = 1))
    BEGIN
        THROW 50805, 'El servicio o repuesto seleccionado no existe o está inactivo.', 1;
    END

    IF @Mecanicos IS NOT NULL AND EXISTS (
        SELECT 1
        FROM OPENJSON(@Mecanicos) WITH (empleadoId INT '$.empleadoId') j
        WHERE NOT EXISTS (SELECT 1 FROM dbo.Empleados em WHERE em.EmpleadoID = j.empleadoId AND em.EstadoLaboral = 1))
    BEGIN
        THROW 50804, 'El mecánico seleccionado no existe o no está activo.', 1;
    END

    /*
     * Criterio 2: los servicios. Sin cantidad ni precio, porque la tabla no los tiene. El
     * `DISTINCT` porque el puente no tiene clave propia y el mismo servicio dos veces sería una
     * fila duplicada sin significado.
     */
    IF @Servicios IS NOT NULL
    BEGIN
        INSERT INTO dbo.ServiciosXDiagnosticos (DiagnosticoID, ServicioID)
        SELECT DISTINCT @DiagnosticoID, j.servicioId
        FROM OPENJSON(@Servicios) WITH (servicioId INT '$.servicioId') j
        INNER JOIN dbo.Servicios sv ON sv.ServicioID = j.servicioId AND sv.Estado = 1;
    END

    /*
     * Criterio 3: los repuestos, **con cantidad**. Las cantidades del mismo producto se **suman**
     * (`GROUP BY`) en vez de insertar dos filas indistinguibles.
     */
    IF @Repuestos IS NOT NULL
    BEGIN
        INSERT INTO dbo.RepuestosXDiagnosticos (DiagnosticoID, ProductoID, Cantidad)
        SELECT @DiagnosticoID, j.productoId, SUM(j.cantidad)
        FROM OPENJSON(@Repuestos) WITH (productoId INT '$.productoId', cantidad DECIMAL(18, 2) '$.cantidad') j
        INNER JOIN dbo.Productos pr ON pr.ProductoID = j.productoId AND pr.Estado = 1
        WHERE ISNULL(j.cantidad, 0) > 0
        GROUP BY j.productoId;
    END

    /*
     * Criterio 4: los mecánicos, **más el responsable**. El `UNION` lo agrega sin duplicar si ya
     * venía en la lista: sin esto, la consulta del #59 mostraría un diagnóstico «sin mecánicos»
     * que sí tiene uno.
     */
    INSERT INTO dbo.MecanicosXDiagnosticos (DiagnosticoID, EmpleadoID)
    SELECT DISTINCT @DiagnosticoID, e.EmpleadoID
    FROM (
        SELECT EmpleadoID = @EmpleadoResponsableID
        UNION
        SELECT EmpleadoID = j.empleadoId
        FROM OPENJSON(ISNULL(@Mecanicos, '[]')) WITH (empleadoId INT '$.empleadoId') j
    ) e
    INNER JOIN dbo.Empleados em ON em.EmpleadoID = e.EmpleadoID AND em.EstadoLaboral = 1;

    COMMIT TRANSACTION;

    EXEC dbo.sp_Diagnosticos_Listar @DiagnosticoID = @DiagnosticoID;
END;
GO

/* ------------------------------------------------------------
   Semilla de productos y existencias  (#55, criterio 3)

   El criterio 3 pide elegir repuestos «del catálogo de productos,
   mostrando la existencia disponible». Medido: **`Productos` estaba
   en cero filas** y `ExistenciasProductos` también.

   Es el mismo caso que `Servicios` en el #49: un catálogo de negocio
   **sin tiquete de administración en esta fase**. Se siembra lo
   mínimo para que el módulo arranque usable y quede anotado que su
   administración es de otro lado.

   `Productos` arrastra seis catálogos —marca, categoría, tipo,
   unidad, impuesto y bodega—; los que faltan se siembran también.

   Y se cargan **existencias** en la bodega: sin ellas, el criterio 3
   mostraría «0 disponibles» para todo y no se podría ver funcionando.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_SembrarProductos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_SembrarProductos;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_SembrarProductos
AS
BEGIN
    SET NOCOUNT ON;

    /* Los catálogos que `Productos` exige. Los que el #49 ya sembró se respetan. */
    INSERT INTO dbo.Impuestos (Nombre, Porcentaje, Estado)
    SELECT 'IVA', 13, 1 WHERE NOT EXISTS (SELECT 1 FROM dbo.Impuestos WHERE LOWER(Nombre) = 'iva');

    INSERT INTO dbo.MarcasProductos (Nombre, Estado)
    SELECT m.Nombre, 1
    FROM (VALUES ('Bosch'), ('Denso'), ('NGK'), ('Genérico')) AS m(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.MarcasProductos x WHERE LOWER(x.Nombre) = LOWER(m.Nombre));

    INSERT INTO dbo.CategoriasProductos (Nombre, Estado)
    SELECT c.Nombre, 1
    FROM (VALUES ('Filtros'), ('Frenos'), ('Lubricantes'), ('Eléctrico'), ('Suspensión')) AS c(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.CategoriasProductos x WHERE LOWER(x.Nombre) = LOWER(c.Nombre));

    INSERT INTO dbo.TiposProductos (Nombre, Estado)
    SELECT t.Nombre, 1
    FROM (VALUES ('Repuesto'), ('Insumo')) AS t(Nombre)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposProductos x WHERE LOWER(x.Nombre) = LOWER(t.Nombre));

    INSERT INTO dbo.UnidadesMedida (Nombre, Abreviatura, Estado)
    SELECT u.Nombre, u.Abrev, 1
    FROM (VALUES ('Unidad', 'u'), ('Litro', 'L'), ('Juego', 'jgo')) AS u(Nombre, Abrev)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.UnidadesMedida x WHERE LOWER(x.Nombre) = LOWER(u.Nombre));

    INSERT INTO dbo.Bodegas (Nombre, Ubicacion, Estado)
    SELECT 'Bodega principal', 'Taller', 1
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Bodegas WHERE LOWER(Nombre) = 'bodega principal');

    DECLARE @Impuesto INT = (SELECT TOP 1 ImpuestoID FROM dbo.Impuestos WHERE LOWER(Nombre) = 'iva' ORDER BY ImpuestoID);
    DECLARE @Bodega   INT = (SELECT TOP 1 BodegaID FROM dbo.Bodegas ORDER BY BodegaID);
    DECLARE @Unidad   INT = (SELECT TOP 1 UnidadMedidaID FROM dbo.UnidadesMedida WHERE LOWER(Nombre) = 'unidad' ORDER BY UnidadMedidaID);
    DECLARE @Tipo     INT = (SELECT TOP 1 TipoProductoID FROM dbo.TiposProductos WHERE LOWER(Nombre) = 'repuesto' ORDER BY TipoProductoID);

    INSERT INTO dbo.Productos
        (CodigoInterno, Nombre, Descripcion, MarcaProductoID, CategoriaProductoID, TipoProductoID,
         UnidadMedidaID, PrecioVenta, ImpuestoID, ExistenciaMinima, BodegaID, Estado)
    SELECT p.Codigo, p.Nombre, p.Descripcion, mp.MarcaProductoID, cp.CategoriaProductoID, @Tipo,
           @Unidad, p.Precio, @Impuesto, 2, @Bodega, 1
    FROM (VALUES
            ('PRD-0001', 'Filtro de aceite',        'Filtro de aceite estándar.',        'Bosch',    'Filtros',     8500),
            ('PRD-0002', 'Filtro de aire',          'Filtro de aire de cabina.',         'Bosch',    'Filtros',     9500),
            ('PRD-0003', 'Pastillas de freno',      'Juego delantero.',                  'Bosch',    'Frenos',     32000),
            ('PRD-0004', 'Disco de freno',          'Disco ventilado delantero.',        'Genérico', 'Frenos',     45000),
            ('PRD-0005', 'Aceite de motor 5W-30',   'Sintético, 1 litro.',               'Genérico', 'Lubricantes', 7800),
            ('PRD-0006', 'Bujía de encendido',      'Bujía de iridio.',                  'NGK',      'Eléctrico',   6200),
            ('PRD-0007', 'Batería 12V 65Ah',        'Batería libre de mantenimiento.',   'Bosch',    'Eléctrico',  92000),
            ('PRD-0008', 'Amortiguador delantero',  'Amortiguador de gas.',              'Denso',    'Suspensión', 58000)
         ) AS p(Codigo, Nombre, Descripcion, Marca, Categoria, Precio)
    INNER JOIN dbo.MarcasProductos     mp ON LOWER(mp.Nombre) = LOWER(p.Marca)
    INNER JOIN dbo.CategoriasProductos cp ON LOWER(cp.Nombre) = LOWER(p.Categoria)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Productos x WHERE x.CodigoInterno = p.Codigo);

    /*
     * Existencias en la bodega principal. Sin esto el criterio 3 mostraría «0 disponibles» para
     * todo y no se podría ver funcionando.
     */
    INSERT INTO dbo.ExistenciasProductos (ProductoID, BodegaID, ExistenciaActual)
    SELECT pr.ProductoID, @Bodega, 10
    FROM dbo.Productos pr
    WHERE pr.CodigoInterno LIKE 'PRD-%'
      AND NOT EXISTS (SELECT 1 FROM dbo.ExistenciasProductos ex WHERE ex.ProductoID = pr.ProductoID AND ex.BodegaID = @Bodega);

    SELECT
        Productos   = (SELECT COUNT(*) FROM dbo.Productos),
        Existencias = (SELECT COUNT(*) FROM dbo.ExistenciasProductos),
        Estados     = (SELECT COUNT(*) FROM dbo.EstadosDiagnosticos);
END;
GO

/* ============================================================
   LA MÁQUINA DE ESTADOS DEL DIAGNÓSTICO (#56 a #58)
   ============================================================

   Cinco estados, **repartidos en tres tiquetes**:

     Pendiente, En revisión, Finalizado   ← el #56, por acá
     Aprobado                             ← el #57, con su procedimiento
     Rechazado por el cliente             ← el #58, con el suyo

   Eso significa que `sp_Diagnosticos_CambiarEstado` **tiene que
   rechazar** un intento de pasar a `'Aprobado'` o `'Rechazado por el
   cliente'`, aunque los dos nombres existan en el catálogo. Si no,
   el #57 y el #58 serían una formalidad evitable con el endpoint
   genérico — el mismo problema que el #36 resolvió cerrando el
   `PATCH` general para `activo`, y el #50 con su propia máquina.

   La forma es la del #50: una tabla de transiciones en un `CASE`
   dentro del procedimiento. **La regla vive acá y no en el front**:
   esconder un botón no impide un `PATCH` a mano (#33, #36, #51).

   Las transiciones que este tiquete permite:

     Pendiente    -> En revisión, Finalizado
     En revisión  -> Pendiente, Finalizado
     Finalizado   -> En revisión

   Tres decisiones dentro de esa tabla:

   - **`Finalizado` puede volver a `En revisión`.** No es terminal: un
     diagnóstico finalizado que el cliente no aprobó todavía puede
     necesitar una corrección, y el #57 sólo aprueba desde
     `Finalizado`. Si fuera terminal, un error de tipeo en un
     diagnóstico finalizado no tendría arreglo.
   - **`Aprobado` y `Rechazado por el cliente` son terminales**, y
     entrar en ellos no es de este procedimiento. El #57 y el #58 los
     manejan.
   - **`Pendiente` no se puede volver a poner desde `Finalizado`.**
     Retroceder dos pasos borra el rastro de que el diagnóstico estuvo
     completo; el camino es `Finalizado -> En revisión -> Pendiente`.

   ============================================================
   EL CRITERIO 4 NO TIENE DÓNDE GUARDARSE — Y LA SALIDA
   ============================================================

   `Diagnosticos` **no tiene columnas de «quién cambió el estado» ni
   «cuándo»**. Medido, y el criterio 4 las pide.

   Comparación útil: `Cotizaciones` **sí** tiene `UsuarioResuelveID` y
   `FechaResolucion`. El esquema previó eso para la cotización y no
   para el diagnóstico.

   → El «quién y cuándo» va a **`Bitacoras`**, que existe, tiene
   usuario, fecha, IP y descripción, y es justamente para eso (#25).
   El #57 ya pide explícitamente registrar la aprobación ahí, así que
   el módulo queda coherente.

   Lo que hay que aceptar: **el «quién y cuándo» se consulta en la
   bitácora, no en la fila del diagnóstico.** Por eso este archivo
   agrega `sp_Diagnosticos_ListarHistorialDeEstados`, que lo lee de
   `Bitacoras` para que el detalle lo pueda mostrar — y que además le
   sirve al #59.

   La escritura en `Bitacoras` la hace **el servicio**, no el
   procedimiento: el usuario y la IP los conoce la petición, no la
   base. Es lo mismo que decidió el #50.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Diagnosticos_ValidarEditable  (#56, criterios 1 y 2)

   Los criterios 1 y 2 son la misma regla: **el estado decide si se
   puede editar**.

   Es la primera vez en el proyecto que una edición valida **en qué
   situación está el registro** y no sólo sus datos. Va al principio
   del `Actualizar`, y en un procedimiento propio porque el #57 y el
   #58 lo necesitan igual antes de resolver.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_ValidarEditable', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_ValidarEditable;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_ValidarEditable
    @DiagnosticoID INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Estado VARCHAR(50) =
        (SELECT ed.Nombre
         FROM dbo.Diagnosticos d
         INNER JOIN dbo.EstadosDiagnosticos ed ON ed.EstadoDiagnosticoID = d.EstadoDiagnosticoID
         WHERE d.DiagnosticoID = @DiagnosticoID);

    IF @Estado IS NULL
    BEGIN
        THROW 50802, 'El diagnóstico no existe.', 1;
    END

    /* El literal exacto del criterio 2. */
    IF LOWER(@Estado) IN ('aprobado', 'rechazado por el cliente')
    BEGIN
        THROW 50808, 'No se puede modificar un diagnóstico aprobado o rechazado.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Diagnosticos_Actualizar  (#56, criterios 1, 2 y 6)

   Los parámetros en NULL dejan la columna como está.

   `@EstadoDiagnosticoID` **no es parámetro**: el estado tiene un solo
   camino, `sp_Diagnosticos_CambiarEstado`. Es la decisión que el #36
   tomó en roles y que todos los módulos copiaron.

   Las **tres listas** se reemplazan por completo cuando vienen, y se
   dejan como están cuando no: `NULL` significa «no las toques» y `[]`
   significa «vaciarlas». Sin esa distinción no habría forma de quitar
   el último repuesto de un diagnóstico.

   Todo en una transacción: reemplazar una lista es borrar y volver a
   insertar, y a mitad de camino el diagnóstico quedaría sin líneas.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_Actualizar
    @DiagnosticoID            INT,
    @EmpleadoResponsableID    INT            = NULL,
    @ProblemasEncontrados     VARCHAR(1000)  = NULL,
    @PruebasRealizadas        VARCHAR(1000)  = NULL,
    @PosiblesCausas           VARCHAR(1000)  = NULL,
    @Recomendaciones          VARCHAR(1000)  = NULL,
    @ManoObraEstimadaHoras    DECIMAL(18, 2) = NULL,
    @TiempoEstimadoReparacion VARCHAR(50)    = NULL,
    @CostoEstimado            DECIMAL(18, 2) = NULL,
    /** NULL deja la lista como está; `'[]'` la vacía. */
    @Servicios                NVARCHAR(MAX)  = NULL,
    @Repuestos                NVARCHAR(MAX)  = NULL,
    @Mecanicos                NVARCHAR(MAX)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    /* Criterios 1 y 2: el estado decide si se puede editar. */
    EXEC dbo.sp_Diagnosticos_ValidarEditable @DiagnosticoID = @DiagnosticoID;

    SET @ProblemasEncontrados     = NULLIF(LTRIM(RTRIM(ISNULL(@ProblemasEncontrados, ''))), '');
    SET @TiempoEstimadoReparacion = NULLIF(LTRIM(RTRIM(ISNULL(@TiempoEstimadoReparacion, ''))), '');

    IF @EmpleadoResponsableID IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoResponsableID AND EstadoLaboral = 1)
    BEGIN
        THROW 50804, 'El mecánico responsable no existe o no está activo.', 1;
    END

    BEGIN TRANSACTION;

    UPDATE dbo.Diagnosticos
    SET EmpleadoResponsableID    = ISNULL(@EmpleadoResponsableID, EmpleadoResponsableID),
        ProblemasEncontrados     = ISNULL(@ProblemasEncontrados, ProblemasEncontrados),
        /* Los opcionales de texto: `''` los limpia, NULL los conserva. */
        PruebasRealizadas        = CASE WHEN @PruebasRealizadas IS NULL THEN PruebasRealizadas
                                        ELSE NULLIF(LTRIM(RTRIM(@PruebasRealizadas)), '') END,
        PosiblesCausas           = CASE WHEN @PosiblesCausas IS NULL THEN PosiblesCausas
                                        ELSE NULLIF(LTRIM(RTRIM(@PosiblesCausas)), '') END,
        Recomendaciones          = CASE WHEN @Recomendaciones IS NULL THEN Recomendaciones
                                        ELSE NULLIF(LTRIM(RTRIM(@Recomendaciones)), '') END,
        ManoObraEstimadaHoras    = ISNULL(@ManoObraEstimadaHoras, ManoObraEstimadaHoras),
        TiempoEstimadoReparacion = ISNULL(@TiempoEstimadoReparacion, TiempoEstimadoReparacion),
        CostoEstimado            = ISNULL(@CostoEstimado, CostoEstimado)
    WHERE DiagnosticoID = @DiagnosticoID;

    /*
     * Las tres listas: **se reemplazan enteras**. Borrar y volver a insertar y no un `MERGE`,
     * porque los puentes no tienen clave propia y no hay nada que actualizar en su lugar.
     */
    IF @Servicios IS NOT NULL
    BEGIN
        DELETE FROM dbo.ServiciosXDiagnosticos WHERE DiagnosticoID = @DiagnosticoID;

        INSERT INTO dbo.ServiciosXDiagnosticos (DiagnosticoID, ServicioID)
        SELECT DISTINCT @DiagnosticoID, j.servicioId
        FROM OPENJSON(@Servicios) WITH (servicioId INT '$.servicioId') j
        INNER JOIN dbo.Servicios sv ON sv.ServicioID = j.servicioId AND sv.Estado = 1;
    END

    IF @Repuestos IS NOT NULL
    BEGIN
        DELETE FROM dbo.RepuestosXDiagnosticos WHERE DiagnosticoID = @DiagnosticoID;

        INSERT INTO dbo.RepuestosXDiagnosticos (DiagnosticoID, ProductoID, Cantidad)
        SELECT @DiagnosticoID, j.productoId, SUM(j.cantidad)
        FROM OPENJSON(@Repuestos) WITH (productoId INT '$.productoId', cantidad DECIMAL(18, 2) '$.cantidad') j
        INNER JOIN dbo.Productos pr ON pr.ProductoID = j.productoId AND pr.Estado = 1
        WHERE ISNULL(j.cantidad, 0) > 0
        GROUP BY j.productoId;
    END

    /*
     * Los mecánicos: se reemplazan, **pero el responsable siempre queda**. Si no, cambiar la
     * lista podría dejar al responsable fuera de `MecanicosXDiagnosticos` y el #59 mostraría un
     * diagnóstico «sin mecánicos» teniendo uno. Es la misma regla del alta.
     */
    IF @Mecanicos IS NOT NULL
    BEGIN
        DECLARE @Responsable INT = (SELECT EmpleadoResponsableID FROM dbo.Diagnosticos WHERE DiagnosticoID = @DiagnosticoID);

        DELETE FROM dbo.MecanicosXDiagnosticos WHERE DiagnosticoID = @DiagnosticoID;

        INSERT INTO dbo.MecanicosXDiagnosticos (DiagnosticoID, EmpleadoID)
        SELECT DISTINCT @DiagnosticoID, e.EmpleadoID
        FROM (
            SELECT EmpleadoID = @Responsable
            UNION
            SELECT EmpleadoID = j.empleadoId
            FROM OPENJSON(@Mecanicos) WITH (empleadoId INT '$.empleadoId') j
        ) e
        INNER JOIN dbo.Empleados em ON em.EmpleadoID = e.EmpleadoID AND em.EstadoLaboral = 1;
    END

    COMMIT TRANSACTION;

    EXEC dbo.sp_Diagnosticos_Listar @DiagnosticoID = @DiagnosticoID;
END;
GO

/* ------------------------------------------------------------
   sp_Diagnosticos_CambiarEstado  (#56, criterios 3, 4 y 6)

   Sólo el estado, y **sólo entre los tres de este tiquete**.

   `'Aprobado'` y `'Rechazado por el cliente'` se rechazan acá con un
   mensaje que dice **por dónde va cada uno**: el #57 y el #58 tienen
   su propio proceso, y decir «no permitido» a secas mandaría a
   buscar un bug que no existe.

   El «quién y cuándo» del criterio 4 lo escribe el **servicio** en
   `Bitacoras` —`Diagnosticos` no tiene esas columnas— y este
   procedimiento devuelve la fila actualizada para que la pantalla
   refleje el cambio sin recargar.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_CambiarEstado
    @DiagnosticoID       INT,
    @EstadoDiagnosticoID INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Actual VARCHAR(50) =
        (SELECT ed.Nombre
         FROM dbo.Diagnosticos d
         INNER JOIN dbo.EstadosDiagnosticos ed ON ed.EstadoDiagnosticoID = d.EstadoDiagnosticoID
         WHERE d.DiagnosticoID = @DiagnosticoID);

    IF @Actual IS NULL
    BEGIN
        THROW 50802, 'El diagnóstico no existe.', 1;
    END

    DECLARE @Nuevo VARCHAR(50) =
        (SELECT Nombre FROM dbo.EstadosDiagnosticos WHERE EstadoDiagnosticoID = @EstadoDiagnosticoID);

    IF @Nuevo IS NULL
    BEGIN
        THROW 50806, 'El estado de diagnóstico seleccionado no existe.', 1;
    END

    /*
     * Criterio 3: la aprobación y el rechazo **no pasan por acá**. El mensaje dice por dónde van,
     * porque un «no permitido» a secas mandaría a buscar un bug inexistente.
     */
    IF LOWER(@Nuevo) = 'aprobado'
    BEGIN
        THROW 50807, 'La aprobación del diagnóstico tiene su propio proceso: use la acción de aprobar.', 1;
    END

    IF LOWER(@Nuevo) = 'rechazado por el cliente'
    BEGIN
        THROW 50807, 'El rechazo del cliente tiene su propio proceso: use la acción de registrar el rechazo.', 1;
    END

    /* Criterio 2: un diagnóstico resuelto no se mueve más desde acá. */
    IF LOWER(@Actual) IN ('aprobado', 'rechazado por el cliente')
    BEGIN
        THROW 50808, 'No se puede modificar un diagnóstico aprobado o rechazado.', 1;
    END

    /* El mismo estado no es un cambio. */
    IF LOWER(@Actual) = LOWER(@Nuevo)
    BEGIN
        EXEC dbo.sp_Diagnosticos_Listar @DiagnosticoID = @DiagnosticoID;
        RETURN;
    END

    DECLARE @Permitida BIT = 0;

    IF LOWER(@Actual) = 'pendiente'   AND LOWER(@Nuevo) IN ('en revisión', 'finalizado') SET @Permitida = 1;
    IF LOWER(@Actual) = 'en revisión' AND LOWER(@Nuevo) IN ('pendiente', 'finalizado')   SET @Permitida = 1;
    /*
     * `Finalizado -> En revisión` sí; `Finalizado -> Pendiente` no. Retroceder dos pasos borra el
     * rastro de que el diagnóstico estuvo completo; el camino es de a uno.
     */
    IF LOWER(@Actual) = 'finalizado'  AND LOWER(@Nuevo) = 'en revisión'                  SET @Permitida = 1;

    IF @Permitida = 0
    BEGIN
        DECLARE @Mensaje VARCHAR(300) =
            CONCAT('No se puede pasar un diagnóstico de ''', @Actual, ''' a ''', @Nuevo, '''.');

        THROW 50807, @Mensaje, 1;
    END

    UPDATE dbo.Diagnosticos
    SET EstadoDiagnosticoID = @EstadoDiagnosticoID
    WHERE DiagnosticoID = @DiagnosticoID;

    EXEC dbo.sp_Diagnosticos_Listar @DiagnosticoID = @DiagnosticoID;
END;
GO

/* ------------------------------------------------------------
   sp_Diagnosticos_ListarHistorialDeEstados  (#56, criterio 4)

   El «quién y cuándo» que `Diagnosticos` no guarda, **leído de
   `Bitacoras`**.

   Es la otra mitad de la decisión de §2.c: si el histórico va a la
   bitácora, la pantalla necesita poder leerlo — o el criterio 4 se
   cumpliría «en algún lugar del sistema» y no donde el usuario mira.

   Filtra por módulo, tabla y registro, que es exactamente cómo el
   servicio lo escribe. Le sirve también al #59.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_ListarHistorialDeEstados', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_ListarHistorialDeEstados;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_ListarHistorialDeEstados
    @DiagnosticoID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        b.BitacoraID,
        b.FechaHora,
        b.Accion,
        b.Descripcion,
        b.ValoresAnteriores,
        b.ValoresNuevos,
        b.UsuarioID,
        UsuarioNombre = ISNULL(em.Nombre, u.NombreUsuario)
    FROM dbo.Bitacoras b
    LEFT JOIN dbo.Usuarios  u  ON u.UsuarioID  = b.UsuarioID
    LEFT JOIN dbo.Empleados em ON em.EmpleadoID = u.EmpleadoID
    WHERE b.Modulo = 'diagnosticos'
      AND b.TablaAfectada = 'Diagnosticos'
      AND b.RegistroAfectadoID = @DiagnosticoID
    ORDER BY b.BitacoraID DESC;
END;
GO

/* ------------------------------------------------------------
   sp_Diagnosticos_Aprobar  (#57, criterios 3, 4 y 6)

   El **único** camino a `'Aprobado'`. El #56 cerró su endpoint
   genérico para este estado justamente para que lo sea: si los dos
   existieran, la confirmación, el permiso `diagnosticos/aprobar` y
   la auditoría se evadirían con un `PATCH`.

   Criterio 3: **sólo desde `'Finalizado'`**, con el literal exacto.
   Un diagnóstico en `'Pendiente'` o `'En revisión'` no está listo
   para que el cliente lo apruebe, y uno ya resuelto no se vuelve a
   aprobar.

   **El «usuario, fecha y hora» del criterio 4 no se guarda acá.**
   `Diagnosticos` no tiene `UsuarioApruebaID` ni `FechaAprobacion` —
   `Cotizaciones` sí tiene sus equivalentes, así que el esquema lo
   previó para una y no para la otra— y el propio criterio da la
   salida: **registrar el evento en la bitácora** (AUD-01).

   Y ahí hay una consecuencia que el #29 ya enfrentó: si el «quién
   aprobó» **sólo** existe en la bitácora, ese registro **no puede
   ser best-effort**. Perderlo dejaría un diagnóstico aprobado sin
   responsable. Por eso el servicio lo escribe con
   `registrarObligatorio` **dentro de la misma transacción** que este
   `UPDATE`: o pasan las dos cosas, o no pasa ninguna.

   Este procedimiento **no abre transacción propia**: corre dentro de
   la que abre el servicio, que es la que abarca el `UPDATE` y el
   `INSERT` de la bitácora. Abrir una acá dejaría la bitácora afuera.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_Aprobar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_Aprobar;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_Aprobar
    @DiagnosticoID INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Actual VARCHAR(50) =
        (SELECT ed.Nombre
         FROM dbo.Diagnosticos d
         INNER JOIN dbo.EstadosDiagnosticos ed ON ed.EstadoDiagnosticoID = d.EstadoDiagnosticoID
         WHERE d.DiagnosticoID = @DiagnosticoID);

    IF @Actual IS NULL
    BEGIN
        THROW 50802, 'El diagnóstico no existe.', 1;
    END

    /* Criterio 3, literal exacto. Cubre los cuatro estados que no son `'Finalizado'`. */
    IF LOWER(@Actual) <> 'finalizado'
    BEGIN
        THROW 50809, 'Solo se puede aprobar un diagnóstico finalizado.', 1;
    END

    DECLARE @EstadoAprobado INT =
        (SELECT TOP 1 EstadoDiagnosticoID FROM dbo.EstadosDiagnosticos WHERE LOWER(Nombre) = 'aprobado' ORDER BY EstadoDiagnosticoID);

    IF @EstadoAprobado IS NULL
    BEGIN
        THROW 50806, 'Falta el estado ''Aprobado'' en el catálogo. Ejecute sp_Diagnosticos_SembrarEstados.', 1;
    END

    UPDATE dbo.Diagnosticos
    SET EstadoDiagnosticoID = @EstadoAprobado
    WHERE DiagnosticoID = @DiagnosticoID;

    EXEC dbo.sp_Diagnosticos_Listar @DiagnosticoID = @DiagnosticoID;
END;
GO

/* ============================================================
   EL RECHAZO DEL CLIENTE (#58)
   ============================================================

   Simétrico al #57 y resuelto igual a propósito: si los dos
   tiquetes lo hicieran distinto, el módulo quedaría con dos formas
   de contar la misma historia.

   | | #57 Aprobar | #58 Rechazar |
   |---|---|---|
   | Desde | `Finalizado` | `Finalizado` **y `Aprobado`** (§2.d) |
   | Pide | confirmación | **el motivo** |
   | Permiso | `diagnosticos/aprobar` | **`diagnosticos/rechazar`** (nueva) |
   | Auditoría | obligatoria y transaccional | igual |

   **Desde qué estados se rechaza (§2.d, que el issue no define):**

   - **`Finalizado`**, como el #57: el cliente rechaza algo que ya se
     le presentó.
   - **`Aprobado`** también: el cliente puede cambiar de opinión
     después de haber aprobado, y eso pasa. Si no se permitiera, el
     único camino sería un diagnóstico nuevo y se perdería la
     relación con el original.
   - **No** desde `'Pendiente'` ni `'En revisión'`: ahí no hay nada
     que el cliente haya visto, así que no hay nada que pueda
     rechazar. Un diagnóstico que el taller abandona a mitad de
     camino no es un rechazo del cliente.

   **El motivo (criterios 1 y 2) no tiene columna.** Tercera vez en
   estas fases —el motivo de cancelación del #50 y el «quién aprobó»
   del #57— y se resuelve como el #57: **`Bitacoras`, obligatoria y
   en la misma transacción**. Ahí van el usuario, la fecha, la IP y
   el motivo, y `GET /diagnosticos/:id/historial` (#56) los muestra.

   La otra opción era meter el motivo en
   `Diagnosticos.Recomendaciones`, y ensuciar un campo de negocio con
   otra cosa es peor que consultarlo en la bitácora.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Diagnosticos_RegistrarRechazo  (#58, criterios 2 y 6)

   El **único** camino a `'Rechazado por el cliente'`: el #56 cerró
   ese destino en su endpoint genérico, igual que hizo con
   `'Aprobado'`.

   El motivo **es obligatorio** (criterio 1) y se valida acá, no sólo
   en el diálogo: un `POST` a mano sin motivo dejaría un rechazo sin
   explicación, y el motivo es justamente lo que el criterio pide
   guardar.

   **No abre transacción propia**: corre dentro de la que abre el
   servicio, que es la que abarca el `UPDATE` y el `INSERT` de la
   bitácora. Abrir una acá dejaría la bitácora afuera y el motivo se
   podría perder.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_RegistrarRechazo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_RegistrarRechazo;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_RegistrarRechazo
    @DiagnosticoID INT,
    /** Criterio 1. Obligatorio: un rechazo sin motivo no explica nada. */
    @Motivo        VARCHAR(500)
AS
BEGIN
    SET NOCOUNT ON;

    SET @Motivo = NULLIF(LTRIM(RTRIM(ISNULL(@Motivo, ''))), '');

    DECLARE @Actual VARCHAR(50) =
        (SELECT ed.Nombre
         FROM dbo.Diagnosticos d
         INNER JOIN dbo.EstadosDiagnosticos ed ON ed.EstadoDiagnosticoID = d.EstadoDiagnosticoID
         WHERE d.DiagnosticoID = @DiagnosticoID);

    IF @Actual IS NULL
    BEGIN
        THROW 50802, 'El diagnóstico no existe.', 1;
    END

    IF @Motivo IS NULL
    BEGIN
        THROW 50801, 'Debe indicar el motivo del rechazo del cliente.', 1;
    END

    /*
     * §2.d: desde `'Finalizado'` o `'Aprobado'`. Ver el bloque de arriba para el porqué de cada
     * uno — y de los dos que quedan afuera.
     */
    IF LOWER(@Actual) NOT IN ('finalizado', 'aprobado')
    BEGIN
        DECLARE @Aviso VARCHAR(300) =
            CONCAT('Solo se puede registrar el rechazo de un diagnóstico finalizado o aprobado. Este está en ''', @Actual, '''.');

        THROW 50810, @Aviso, 1;
    END

    DECLARE @EstadoRechazado INT =
        (SELECT TOP 1 EstadoDiagnosticoID FROM dbo.EstadosDiagnosticos
         WHERE LOWER(Nombre) = 'rechazado por el cliente' ORDER BY EstadoDiagnosticoID);

    IF @EstadoRechazado IS NULL
    BEGIN
        THROW 50806, 'Falta el estado ''Rechazado por el cliente'' en el catálogo. Ejecute sp_Diagnosticos_SembrarEstados.', 1;
    END

    UPDATE dbo.Diagnosticos
    SET EstadoDiagnosticoID = @EstadoRechazado
    WHERE DiagnosticoID = @DiagnosticoID;

    EXEC dbo.sp_Diagnosticos_Listar @DiagnosticoID = @DiagnosticoID;
END;
GO

/* ------------------------------------------------------------
   sp_Diagnosticos_ValidarCotizable  (#58, criterio 3)

   El criterio 3 dice que un diagnóstico rechazado **no se puede
   cotizar**, y §2.b es explícito: **esa validación no vive en este
   tiquete, vive en el #60** (`sp_Cotizacion_Insertar`).

   Pero dejarla como una nota habría sido dejar el criterio 3 sin
   cumplir. Así que este tiquete **escribe la regla como
   procedimiento** —con el literal exacto— y el #60 la llama. Así el
   criterio queda implementado acá y el #60 no tiene que redescubrir
   el texto.

   Lo que **no** sirve es esconder el botón «Cotizar» y considerarlo
   cumplido: es la lección de siempre (#33, #36, #51).

   Y valida las dos condiciones, no una: un diagnóstico rechazado no
   se cotiza, y uno que **no está aprobado** tampoco — cotizar es lo
   que la aprobación del #57 habilita.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_ValidarCotizable', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_ValidarCotizable;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_ValidarCotizable
    @DiagnosticoID INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Actual VARCHAR(50) =
        (SELECT ed.Nombre
         FROM dbo.Diagnosticos d
         INNER JOIN dbo.EstadosDiagnosticos ed ON ed.EstadoDiagnosticoID = d.EstadoDiagnosticoID
         WHERE d.DiagnosticoID = @DiagnosticoID);

    IF @Actual IS NULL
    BEGIN
        THROW 50802, 'El diagnóstico no existe.', 1;
    END

    /* El literal exacto del criterio 3 del #58. Va primero: es el caso que el criterio nombra. */
    IF LOWER(@Actual) = 'rechazado por el cliente'
    BEGIN
        THROW 50811, 'No se puede cotizar un diagnóstico rechazado.', 1;
    END

    /*
     * La otra mitad: cotizar es lo que **habilita** la aprobación del #57. Un diagnóstico en
     * `'Pendiente'`, `'En revisión'` o `'Finalizado'` todavía no está aprobado, así que tampoco se
     * cotiza — el criterio 3 nombra el rechazo porque es el caso que le importa, pero la
     * precondición real es la aprobación.
     */
    IF LOWER(@Actual) <> 'aprobado'
    BEGIN
        DECLARE @Aviso VARCHAR(300) =
            CONCAT('Solo se puede cotizar un diagnóstico aprobado. Este está en ''', @Actual, '''.');

        THROW 50811, @Aviso, 1;
    END
END;
GO

/* ------------------------------------------------------------
   El permiso que faltaba  (#58, §2.d)

   El catálogo tenía `diagnosticos/consultar`, `registrar`,
   `aprobar` y `modificar` (esta última la agregó el #55), pero
   **ninguna para el rechazo**.

   Las opciones eran reusar `diagnosticos/registrar` —que es la del
   mecánico que escribe el diagnóstico, no la de quien atiende al
   cliente— o `diagnosticos/aprobar`, que sería decir que aprobar y
   rechazar son la misma capacidad. **No lo son**: la historia de
   usuario pone el rechazo en el Recepcionista, que es quien habla
   con el cliente, y la aprobación en el Supervisor.

   → **`diagnosticos/rechazar`**, nueva. Sexta vez en estas fases que
   un tiquete se topa con un permiso que no existe (#45, #47, #48,
   #53, #55).

   Asignación: a los roles que ya tienen **`diagnosticos/aprobar`**
   —los que hoy resuelven diagnósticos— **más los que tienen
   `recepciones/registrar`**, que son los que atienden el mostrador y
   reciben el «no» del cliente. Medido, no supuesto.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT 'DIAGNOSTICOS_RECHAZAR', 'diagnosticos/rechazar', 'Registrar el rechazo del cliente', 'diagnosticos', 1
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos WHERE Nombre = 'diagnosticos/rechazar');
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'diagnosticos/rechazar') AS nuevo
WHERE EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
        WHERE pr.RolID = r.RolID AND p.Nombre IN ('diagnosticos/aprobar', 'recepciones/registrar'))
  AND NOT EXISTS (
        SELECT 1 FROM dbo.PermisosXRoles pr
        WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Diagnosticos_Obtener  (#59, criterio 6)

   El criterio 6 nombra **dos** procedimientos de lectura, y la fila
   suelta ya la servía `sp_Diagnosticos_Listar @DiagnosticoID`. Así
   que este existe con el nombre que el criterio pide y **delega**,
   igual que `sp_Vehiculos_Obtener` en el #46.

   Una sola consulta con sus cinco `JOIN` y sus tres listas JSON, un
   solo lugar donde agregar una columna, y las dos lecturas devuelven
   la misma forma — que es lo que hace que el servicio tenga un solo
   `deFila`.

   Que sea de una línea es la señal de que está bien: si mañana la
   lista y el detalle necesitan formas distintas, acá se separan sin
   tocar a quien lo llama.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Diagnosticos_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Diagnosticos_Obtener;
GO

CREATE PROCEDURE dbo.sp_Diagnosticos_Obtener
    @DiagnosticoID INT
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_Diagnosticos_Listar @DiagnosticoID = @DiagnosticoID;
END;
GO
