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

    INSERT INTO dbo.EstadosDiagnosticos (Nombre, Estado)
    SELECT e.Nombre, 1
    FROM (VALUES ('Pendiente'), ('En revisión'), ('Finalizado'),
                 ('Aprobado'), ('Rechazado por el cliente')) AS e(Nombre)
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
INSERT INTO dbo.Permisos (Nombre, Descripcion, Modulo, Estado)
SELECT 'diagnosticos/modificar', 'Modificar diagnósticos existentes', 'diagnosticos', 1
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
    @Hasta               DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;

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
        /* Criterio 4: varios mecánicos. `MecanicosXDiagnosticos` es un puente simple. */
        Mecanicos = ISNULL((
            SELECT me.EmpleadoID AS id, me.Nombre AS nombre, me.Especialidad AS especialidad
            FROM dbo.MecanicosXDiagnosticos mxd
            INNER JOIN dbo.Empleados me ON me.EmpleadoID = mxd.EmpleadoID
            WHERE mxd.DiagnosticoID = d.DiagnosticoID
            ORDER BY me.Nombre ASC
            FOR JSON PATH
        ), '[]')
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
    ORDER BY d.FechaHora DESC, d.DiagnosticoID DESC;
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
    SET @PruebasRealizadas        = NULLIF(LTRIM(RTRIM(ISNULL(@PruebasRealizadas, ''))), '');
    SET @PosiblesCausas           = NULLIF(LTRIM(RTRIM(ISNULL(@PosiblesCausas, ''))), '');
    SET @Recomendaciones          = NULLIF(LTRIM(RTRIM(ISNULL(@Recomendaciones, ''))), '');
    SET @TiempoEstimadoReparacion = NULLIF(LTRIM(RTRIM(ISNULL(@TiempoEstimadoReparacion, ''))), '');
    SET @FechaHora                = ISNULL(@FechaHora, SYSDATETIME());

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
    SELECT p.Codigo, p.Nombre, p.Descripcion, mp.MarcaProductoID, cp.CatProductoID, @Tipo,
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
