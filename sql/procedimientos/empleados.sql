/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Empleados — procedimientos del #73 (y base del #74 y el #75)
   ============================================================

   El módulo existía **a medias**: tabla con cuatro filas —tres
   mecánicos que sembró el #49 para poder probar las citas—, entidad
   y un `GET` que leía por repositorio con la clave
   `usuarios/consultar`. Este tiquete lo convierte en un módulo de
   verdad.

   Rango de códigos de error: **`511xx`**, el siguiente libre según
   `docs/GUIA-TECNICA.md` §4.3.

   ------------------------------------------------------------
   EL «USUARIO ASOCIADO» NO ES UNA COLUMNA DE ESTA TABLA
   ------------------------------------------------------------

   `Empleados` **no tiene** `UsuarioID`. El vínculo es
   **`Usuarios.EmpleadoID`**, que ya existe y que el #32 usa al
   crear un usuario.

   Dos consecuencias que definen este procedimiento:

   **1. Vincular desde el alta del empleado es escribir en
   `Usuarios`**, así que el alta toca dos tablas y va en **una
   transacción**: un empleado creado con su usuario a medias es peor
   que uno sin usuario.

   **2. El criterio 4 está redactado al revés de lo que la tabla
   permite.** Dice *«un usuario no puede estar vinculado a dos
   empleados»* — y eso es **imposible por construcción**, porque
   `Usuarios` tiene una sola columna `EmpleadoID`. Lo que sí puede
   pasar, y es lo que hay que impedir, es **lo contrario: dos
   usuarios apuntando al mismo empleado**, porque esa columna **no
   tiene índice único** (medido).

   **Petición de esquema: índice único en `Usuarios.EmpleadoID`.**
   Es la misma que el #69 y el #72 necesitan para el puente de
   usuario a empleado.

   **3. Y hay un tercer hallazgo que el documento no anticipaba:
   `Usuarios.EmpleadoID` es `NOT NULL`.**

   O sea que **no existe ningún usuario sin empleado**, y por lo
   tanto **el flujo «vincular un usuario al crear el empleado» no
   es representable hoy**: cualquier `@UsuarioID` que llegue ya
   tiene empleado, y vincularlo sería *mover* el usuario de un
   empleado a otro — que es justo lo que el criterio 4 prohíbe.

   Lo que se hizo, con el mismo criterio que el #65 usó para
   `OrdenesTrabajo.CotizacionID`:

     - el parámetro es **opcional por diseño** y todo el camino
       —DTO, servicio, front, mock— lo trata como opcional;
     - el rechazo **dice la verdad**: que el usuario ya tiene
       empleado porque la columna no admite nulos, no que sea una
       regla que el taller eligió;
     - el día que la columna sea nullable —o que exista el alta de
       usuarios sin empleado— **este procedimiento no cambia**: la
       validación empieza a pasar sola.

   Lo que **no** se hizo: desvincular al usuario de su empleado
   anterior para poder vincularlo acá. Eso deja al empleado viejo
   sin acceso sin que nadie lo haya pedido.

   ------------------------------------------------------------
   DOS COSAS QUE LA BASE NO IMPIDE
   ------------------------------------------------------------

   **`Identificacion` no tiene índice único**, igual que
   `Clientes.Identificacion` (§2.b del #40). La unicidad la sostiene
   este procedimiento, comparando **sin distinguir mayúsculas ni
   espacios**: sin eso, `'1-1111-1111'` y `'1-1111-1111 '` entran
   las dos y el criterio 3 queda decorativo.

   **`Puesto` y `Especialidad` eran texto libre; ya no.** Al alinear
   el esquema local con el oficial del hosting (fase 2 de esa
   alineación), `Puesto` pasó a `PuestoEmpleadoID`, FK obligatoria
   contra el catálogo `PuestosEmpleados` —10 puestos, sembrados con
   los mismos códigos y nombres del hosting—, y **`Especialidad` se
   eliminó**: el esquema oficial no tiene esa columna. Si el negocio
   la necesita, es una petición al dueño del esquema, no una columna
   que se reinventa en local (ticket #220).

   ------------------------------------------------------------
   LO QUE CAMBIA RESPECTO A LA VERSIÓN ANTERIOR DE ESTE ARCHIVO
   ------------------------------------------------------------

   **La convención de «quién es mecánico» ya no puede mirar
   `Especialidad`.** Antes, «es mecánico» significaba «tiene
   especialidad y está activo» (`sp_Citas_ListarCatalogos` del #49,
   y el #67). Ahora se filtra por **`PuestoEmpleadoID`** contra los
   códigos `MECANICO_GENERAL`, `MECANICO_ESPECIALISTA` y
   `TECNICO_ELECTRICO` del catálogo oficial. Si `citas.sql` u
   `ordenes.sql` siguen mirando `Especialidad`, van a fallar con
   `Msg 207` hasta que se actualicen — está hecho en el mismo lote.

   **El estado laboral con tres valores.** `EstadoLaboral` es `bit`:
   Activo / Inactivo. «Suspendido» es del #74, y necesita un cambio
   de columna.
   ============================================================ */

/* ------------------------------------------------------------
   Los cuatro permisos del módulo  (#73, §2.e)

   Medido: **no había ninguna clave de `empleados`** en el catálogo.
   El `GET` actual usa `usuarios/consultar`, que fue un atajo del
   #49 — y significa que quien puede ver usuarios puede ver
   empleados por una puerta que nadie revisó.

   Se crean acá y **no sólo en `config/catalogo-permisos.ts`**:
   `semilla.service.ts` siembra el catálogo **únicamente con la
   tabla vacía**, así que en una base que ya tiene sus permisos la
   constante no crea nada. Es la razón por la que el #60 creó las
   suyas en SQL.

   Y se **asignan**, que es la mitad que siempre se olvida (lección
   del #44): una clave en `Permisos` sin fila en `PermisosXRoles` da
   403 hasta al administrador.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'empleados', 1
FROM (VALUES
        ('empleados/consultar',  'Ver y consultar empleados'),
        ('empleados/registrar',  'Registrar empleados'),
        ('empleados/modificar',  'Modificar empleados'),
        ('empleados/desactivar', 'Cambiar el estado laboral de un empleado')
     ) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

/* Las cuatro a quien ya administra usuarios: es el mismo trabajo de personal. */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE ModuloRuta = 'empleados') AS nuevo
WHERE EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr
              INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
              WHERE pr.RolID = r.RolID AND p.Nombre = 'usuarios/registrar')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* Y `consultar` sola a quien ya puede consultar usuarios: supervisar no es administrar. */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'empleados/consultar') AS nuevo
WHERE EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr
              INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
              WHERE pr.RolID = r.RolID AND p.Nombre = 'usuarios/consultar')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Empleados_Listar  (#73; el #75 lo extiende)

   Reemplaza el `repository.find()` que el módulo usaba. Trae **el
   usuario vinculado** resuelto, porque es el dato que el criterio 1
   pide mostrar y que no está en esta tabla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Empleados_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Empleados_Listar;
GO

CREATE PROCEDURE dbo.sp_Empleados_Listar
    @EmpleadoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        e.EmpleadoID,
        e.Identificacion,
        e.TipoIdentificacionID,
        e.Nombre,
        e.Telefono,
        e.Correo,
        e.Direccion,
        e.FechaContratacion,
        e.PuestoEmpleadoID,
        Puesto = pe.Nombre,
        e.EstadoLaboral,
        /*
         * El usuario vinculado. `TOP 1` **y no un `JOIN`**: `Usuarios.EmpleadoID` no es único, así que
         * un `JOIN` duplicaría el empleado en la lista si alguna vez quedaron dos usuarios apuntando al
         * mismo. El alta lo impide, pero los datos viejos no pasaron por el alta.
         */
        UsuarioID = (SELECT TOP 1 u.UsuarioID FROM dbo.Usuarios u WHERE u.EmpleadoID = e.EmpleadoID ORDER BY u.UsuarioID),
        NombreUsuario = (SELECT TOP 1 u.NombreUsuario FROM dbo.Usuarios u WHERE u.EmpleadoID = e.EmpleadoID ORDER BY u.UsuarioID)
    FROM dbo.Empleados e
    INNER JOIN dbo.PuestosEmpleados pe ON pe.PuestoEmpleadoID = e.PuestoEmpleadoID
    WHERE (@EmpleadoID IS NULL OR e.EmpleadoID = @EmpleadoID)
    ORDER BY e.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Empleados_Obtener  (#73)

   Delega, como `sp_Diagnosticos_Obtener` (#59) y
   `sp_OrdenesTrabajo_Obtener` (#65).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Empleados_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Empleados_Obtener;
GO

CREATE PROCEDURE dbo.sp_Empleados_Obtener
    @EmpleadoID INT
AS
BEGIN
    SET NOCOUNT ON;

    EXEC dbo.sp_Empleados_Listar @EmpleadoID = @EmpleadoID;
END;
GO

/* ------------------------------------------------------------
   sp_Empleados_ListarPuestos

   `Puesto` dejó de ser texto libre (fase 2 de la alineación con el esquema oficial del hosting):
   ahora es un catálogo real, `PuestosEmpleados`, con FK obligatoria desde `Empleados`. Este
   procedimiento pasó de «valores ya usados» a listar el catálogo, como cualquier `_ListarCatalogos`
   del proyecto. `Especialidad` se eliminó: el esquema oficial no la tiene.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Empleados_ListarPuestos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Empleados_ListarPuestos;
GO

CREATE PROCEDURE dbo.sp_Empleados_ListarPuestos
AS
BEGIN
    SET NOCOUNT ON;

    SELECT PuestoEmpleadoID, Nombre
    FROM dbo.PuestosEmpleados
    WHERE Estado = 1
    ORDER BY Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Empleados_ValidarIdentificacion  (#73, criterio 3)

   En su propio procedimiento porque **el #74 la va a reusar** para
   la edición, y ahí hay que excluir al propio empleado. Si la
   validación se quedara dentro del `_Insertar`, el #74 la copiaría
   —y la copiaría sin el `LOWER`, que es el detalle que se pierde—.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Empleados_ValidarIdentificacion', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Empleados_ValidarIdentificacion;
GO

CREATE PROCEDURE dbo.sp_Empleados_ValidarIdentificacion
    @Identificacion VARCHAR(20),
    /** El empleado que se está editando, para no chocar consigo mismo (lo usa el #74). */
    @EmpleadoID     INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    /*
     * `LOWER` **y** `LTRIM/RTRIM`: sin lo primero, `'1-A'` y `'1-a'` son dos empleados; sin lo segundo,
     * un espacio final alcanza para duplicar. Es lo que el #40 aprendió con los clientes.
     */
    IF EXISTS (SELECT 1 FROM dbo.Empleados e
               WHERE LOWER(LTRIM(RTRIM(e.Identificacion))) = LOWER(LTRIM(RTRIM(@Identificacion)))
                 AND (@EmpleadoID IS NULL OR e.EmpleadoID <> @EmpleadoID))
    BEGIN
        THROW 51102, 'Ya existe un empleado con esa identificación.', 1;
    END
END;
GO

/* ------------------------------------------------------------
   sp_Empleados_Insertar  (#73, criterios 1 a 6)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Empleados_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Empleados_Insertar;
GO

CREATE PROCEDURE dbo.sp_Empleados_Insertar
    @Identificacion     VARCHAR(20),
    @Nombre             VARCHAR(150),
    @PuestoEmpleadoID   INT,
    /*
     * #198 (mergeado a `main` después de escrito este módulo) agregó esta FK a
     * `Empleados`, `NOT NULL`, contra `TiposIdentificaciones` — el mismo catálogo que ya
     * usan `Clientes` y `Proveedores`. Se agrega acá porque sin ella el `INSERT` de más
     * abajo rompe con un 515 crudo; no es parte del #73 original.
     */
    @TipoIdentificacionID INT,
    @Telefono           VARCHAR(20)  = NULL,
    @Correo             VARCHAR(100) = NULL,
    @Direccion          VARCHAR(200) = NULL,
    /* NOT NULL en el esquema oficial (CH_Empleados_FechaContratacion: <= la fecha de hoy). */
    @FechaContratacion  DATE,
    @EstadoLaboral      BIT          = 1,
    /** Criterio 4: **opcional**. Vincularlo escribe en `Usuarios`, no en `Empleados`. */
    @UsuarioID          INT          = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @Identificacion = NULLIF(LTRIM(RTRIM(ISNULL(@Identificacion, ''))), '');
    SET @Nombre         = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');
    SET @Telefono       = NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), '');
    SET @Correo         = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');
    SET @Direccion      = NULLIF(LTRIM(RTRIM(ISNULL(@Direccion, ''))), '');

    /* Criterio 2, con el literal de todo el proyecto. `PuestoEmpleadoID` (FK), `TipoIdentificacionID`
       (FK) y `FechaContratacion` (NOT NULL directo en el esquema oficial) entran acá como obligatorios. */
    IF @Identificacion IS NULL OR @Nombre IS NULL OR @PuestoEmpleadoID IS NULL OR @TipoIdentificacionID IS NULL OR @FechaContratacion IS NULL
    BEGIN
        THROW 51101, 'Debe completar los campos obligatorios.', 1;
    END

    IF @FechaContratacion > CAST(SYSDATETIME() AS DATE)
    BEGIN
        THROW 51107, 'La fecha de contratación no puede ser futura.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.PuestosEmpleados WHERE PuestoEmpleadoID = @PuestoEmpleadoID AND Estado = 1)
    BEGIN
        THROW 51106, 'El puesto indicado no existe.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.TiposIdentificaciones WHERE TipoIdentificacionID = @TipoIdentificacionID)
    BEGIN
        THROW 51108, 'El tipo de identificación indicado no existe.', 1;
    END

    /*
     * `CH_Empleados_Telefono_Correo` exige uno de los dos. Sin esta validación explícita, el INSERT
     * de más abajo rompe con un 515 crudo en vez de un 400 con mensaje — mismo patrón ya conocido en
     * recepciones/diagnósticos/proveedores/compras (#53). Revisión general en vivo posterior al
     * bloque #121-#136, reproducido creando un empleado real sin ninguno de los dos.
     */
    IF @Telefono IS NULL AND @Correo IS NULL
    BEGIN
        THROW 51109, 'Debe indicar al menos un teléfono o un correo.', 1;
    END

    EXEC dbo.sp_Empleados_ValidarIdentificacion @Identificacion = @Identificacion;

    /*
     * Criterio 4, **al derecho**: lo que se impide es que **dos usuarios apunten al mismo empleado**,
     * porque `Usuarios.EmpleadoID` no es único. Que un usuario tenga dos empleados es imposible: la
     * columna es una sola.
     */
    IF @UsuarioID IS NOT NULL
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
        BEGIN
            THROW 51103, 'El usuario indicado no existe.', 1;
        END

        /*
         * Hoy esta validación **siempre** rechaza, porque `Usuarios.EmpleadoID` es `NOT NULL` y no hay
         * usuarios sin empleado. El mensaje lo dice con esas palabras para que nadie crea que es una
         * regla de negocio que decidimos nosotros.
         */
        IF EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID AND EmpleadoID IS NOT NULL)
        BEGIN
            THROW 51104, 'El usuario indicado ya está vinculado a otro empleado. Hoy la columna Usuarios.EmpleadoID no admite nulos, así que todo usuario tiene empleado: cree el empleado sin usuario y vincúlelo desde la pantalla de usuarios.', 1;
        END
    END

    BEGIN TRANSACTION;

    INSERT INTO dbo.Empleados
        (Identificacion, Nombre, TipoIdentificacionID, Telefono, Correo, Direccion, FechaContratacion, PuestoEmpleadoID, EstadoLaboral)
    VALUES
        (@Identificacion, @Nombre, @TipoIdentificacionID, @Telefono, @Correo, @Direccion, @FechaContratacion, @PuestoEmpleadoID, ISNULL(@EstadoLaboral, 1));

    DECLARE @EmpleadoID INT = CAST(SCOPE_IDENTITY() AS INT);

    /*
     * §2.a: **el vínculo se escribe en la otra tabla**, y por eso el alta es transaccional. Un empleado
     * creado sin su usuario vinculado obligaría a corregirlo a mano desde la pantalla de usuarios, y
     * nadie se acordaría de que quedó a medias.
     */
    IF @UsuarioID IS NOT NULL
    BEGIN
        UPDATE dbo.Usuarios
        SET EmpleadoID = @EmpleadoID
        WHERE UsuarioID = @UsuarioID AND EmpleadoID IS NULL;

        /* Si otro proceso lo vinculó entremedio, mejor deshacer todo que dejar el vínculo perdido. */
        IF @@ROWCOUNT = 0
        BEGIN
            ROLLBACK TRANSACTION;
            THROW 51104, 'El usuario indicado ya está vinculado a otro empleado.', 1;
        END
    END

    COMMIT TRANSACTION;

    EXEC dbo.sp_Empleados_Listar @EmpleadoID = @EmpleadoID;
END;
GO

/* ============================================================
   Edición y estado laboral — #74
   ============================================================

   ------------------------------------------------------------
   EL CRITERIO 2 PIDE TRES ESTADOS Y LA COLUMNA ES UN `bit`
   ------------------------------------------------------------

   Medido: **`Empleados.EstadoLaboral bit NOT NULL`**. El criterio 2
   pide **Activo, Inactivo y Suspendido**, y con un `bit` hay dos.

   Lo que se hizo, que es la salida (b) del documento: **dos
   estados, y decirlo.** El sistema no promete distinguir
   «Suspendido».

   Lo que **no** se hizo, y es la parte importante: **no se mapea
   «Suspendido» a `0` para mostrarlo como si existiera.** El #67
   rechaza igual a un inactivo y a un suspendido, así que
   funcionalmente no cambia nada — pero la pantalla estaría
   mintiendo sobre el dato, y el día que alguien haga un reporte por
   estado laboral no habría forma de separarlos.

   Tampoco se guarda el tercer estado en otra columna: ensuciar
   `Puesto` u `Observaciones` con un estado es peor que no tenerlo.

   **Petición de esquema, y este es el tiquete que la necesita:**
   `EstadoLaboral` a `TINYINT` con un catálogo chico
   (`1 Activo · 2 Inactivo · 3 Suspendido`) o una FK a una tabla de
   estados laborales. El código está escrito para que ese día sólo
   haya que ensanchar un parámetro.

   ------------------------------------------------------------
   EL CRITERIO 3 YA SE CUMPLE, Y HAY QUE VERIFICARLO
   ------------------------------------------------------------

   Esta vez las dos pantallas existen:

     - `sp_Citas_ListarCatalogos` (#49) **ya filtra
       `EstadoLaboral = 1`** —medido— y conserva al ya asignado con
       `OR em.EmpleadoID = @Empleado`. Es la regla
       `activos ∪ { el ya asignado }` de
       `docs/CONTEXTO-DESARROLLO.md` §4;
     - el #67 ya rechaza asignar un empleado inactivo a una orden.

   Así que **este tiquete no toca ninguno de los dos**: lo que hace
   es verificarlos de punta a punta, que es lo que el #41 no pudo
   hacer con su criterio 3.

   ------------------------------------------------------------
   EL CRITERIO 4 CRUZA DOS MÓDULOS, Y NO SE DUPLICA
   ------------------------------------------------------------

   *«¿Desea desactivar también su acceso al sistema?»* es un **aviso
   con acción opcional**, no una validación —el mismo patrón del
   kilometraje del #53, la cotización vencida del #62 y el mecánico
   con horas del #67—.

   Así que este procedimiento **sólo devuelve la señal**: si el
   empleado tiene un usuario activo. Desactivar el acceso es una
   **segunda llamada** al endpoint que el #33 ya tiene
   (`PATCH /usuarios/:id/estado`), y no se reimplementa acá: esa
   lógica incluye la regla de que **nadie puede desactivarse a sí
   mismo**, y copiarla la dejaría desincronizada.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Empleados_Actualizar  (#74, criterios 1, 5 y 6)

   El `PATCH` parcial del proyecto: **lo que no viaja no se toca.**

   Cada parámetro en `NULL` conserva el valor, con el molde de
   `sp_Clientes_Actualizar` (#41). Y para los opcionales que **sí**
   se tienen que poder borrar hace falta un interruptor aparte:
   `NULL` ya significa «no lo mandes», así que no puede significar
   también «borralo».
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Empleados_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Empleados_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Empleados_Actualizar
    @EmpleadoID        INT,
    @Identificacion    VARCHAR(20)  = NULL,
    @Nombre            VARCHAR(150) = NULL,
    @PuestoEmpleadoID  INT          = NULL,
    /* Igual que `PuestoEmpleadoID`: FK obligatoria, `NULL` conserva el valor actual, nunca lo vacía. */
    @TipoIdentificacionID INT       = NULL,
    @Telefono          VARCHAR(20)  = NULL,
    @Correo            VARCHAR(100) = NULL,
    @Direccion         VARCHAR(200) = NULL,
    @FechaContratacion DATE         = NULL,
    /**
     * Los interruptores de limpieza. Sin ellos no habría forma de **borrar** un opcional: `NULL` ya
     * significa «no vino». Es el patrón que el #45 usó para el año y el kilometraje del vehículo.
     * `PuestoEmpleadoID` no lleva interruptor: es una FK obligatoria, no se puede vaciar. Desde que
     * `FechaContratacion` es NOT NULL en el esquema oficial, tampoco lleva uno: es obligatoria igual.
     */
    @LimpiarTelefono          BIT = 0,
    @LimpiarCorreo            BIT = 0,
    @LimpiarDireccion         BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoID)
    BEGIN
        THROW 51105, 'El empleado no existe.', 1;
    END

    SET @Identificacion = NULLIF(LTRIM(RTRIM(ISNULL(@Identificacion, ''))), '');
    SET @Nombre         = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');

    IF @PuestoEmpleadoID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.PuestosEmpleados WHERE PuestoEmpleadoID = @PuestoEmpleadoID AND Estado = 1)
    BEGIN
        THROW 51106, 'El puesto indicado no existe.', 1;
    END

    IF @TipoIdentificacionID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.TiposIdentificaciones WHERE TipoIdentificacionID = @TipoIdentificacionID)
    BEGIN
        THROW 51108, 'El tipo de identificación indicado no existe.', 1;
    END

    IF @FechaContratacion IS NOT NULL AND @FechaContratacion > CAST(SYSDATETIME() AS DATE)
    BEGIN
        THROW 51107, 'La fecha de contratación no puede ser futura.', 1;
    END

    /*
     * §2.d: **excluyendo al propio empleado.** Sin el `@EmpleadoID`, guardar sin cambiar la
     * identificación fallaría diciendo que ya existe — el detalle que el #41 resolvió en clientes.
     */
    IF @Identificacion IS NOT NULL
    BEGIN
        EXEC dbo.sp_Empleados_ValidarIdentificacion @Identificacion = @Identificacion, @EmpleadoID = @EmpleadoID;
    END

    /*
     * Mismo `CH_Empleados_Telefono_Correo` que el alta: calculado sobre lo que la fila **va a
     * quedar** después de este `UPDATE` (no sobre lo que llegó), porque limpiar el único de los dos
     * que la fila ya tenía también viola el CHECK.
     */
    IF (CASE WHEN @LimpiarTelefono = 1 THEN NULL ELSE ISNULL(NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), ''), (SELECT Telefono FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoID)) END) IS NULL
       AND (CASE WHEN @LimpiarCorreo = 1 THEN NULL ELSE ISNULL(NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), ''), (SELECT Correo FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoID)) END) IS NULL
    BEGIN
        THROW 51109, 'Debe indicar al menos un teléfono o un correo.', 1;
    END

    /*
     * Los obligatorios **no se pueden vaciar**. Mandar `''` en `nombre` no es «borrar el nombre», es un
     * error: el DTO lo convierte en ausente y acá el `NULL` conserva. Lo que sí se impide es que el
     * llamador los ponga en blanco por otra vía.
     */
    UPDATE dbo.Empleados
    SET Identificacion    = ISNULL(@Identificacion, Identificacion),
        Nombre            = ISNULL(@Nombre, Nombre),
        PuestoEmpleadoID  = ISNULL(@PuestoEmpleadoID, PuestoEmpleadoID),
        TipoIdentificacionID = ISNULL(@TipoIdentificacionID, TipoIdentificacionID),
        Telefono          = CASE WHEN @LimpiarTelefono = 1 THEN NULL ELSE ISNULL(NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), ''), Telefono) END,
        Correo            = CASE WHEN @LimpiarCorreo = 1 THEN NULL ELSE ISNULL(NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), ''), Correo) END,
        Direccion         = CASE WHEN @LimpiarDireccion = 1 THEN NULL ELSE ISNULL(NULLIF(LTRIM(RTRIM(ISNULL(@Direccion, ''))), ''), Direccion) END,
        FechaContratacion = ISNULL(@FechaContratacion, FechaContratacion)
    WHERE EmpleadoID = @EmpleadoID;

    EXEC dbo.sp_Empleados_Listar @EmpleadoID = @EmpleadoID;
END;
GO

/* ------------------------------------------------------------
   sp_Empleados_CambiarEstadoLaboral  (#74, criterios 2, 4 y 6)

   **Endpoint aparte del `PATCH` general**, como en usuarios, roles,
   clientes y vehículos: el estado tiene **un solo camino**. El DTO
   general **no declara** `estadoLaboral`, así que mandarlo por ahí
   responde 400 en vez de colarse.

   Devuelve además **la señal del criterio 4**: si el empleado tiene
   un usuario activo. La pantalla pregunta y, si el usuario acepta,
   llama al endpoint del #33. Acá no se toca `Usuarios`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Empleados_CambiarEstadoLaboral', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Empleados_CambiarEstadoLaboral;
GO

CREATE PROCEDURE dbo.sp_Empleados_CambiarEstadoLaboral
    @EmpleadoID    INT,
    /**
     * `BIT` porque la columna es `bit` (§2.a). El día que sea `TINYINT` con su catálogo, este parámetro
     * se ensancha y **nada más cambia**: el resto del procedimiento no interpreta el valor.
     */
    @EstadoLaboral BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoID)
    BEGIN
        THROW 51105, 'El empleado no existe.', 1;
    END

    IF @EstadoLaboral IS NULL
    BEGIN
        THROW 51101, 'Debe completar los campos obligatorios.', 1;
    END

    UPDATE dbo.Empleados
    SET EstadoLaboral = @EstadoLaboral
    WHERE EmpleadoID = @EmpleadoID;

    /*
     * La señal del criterio 4, **en la misma respuesta**: se calcula después del `UPDATE` porque el
     * aviso sólo tiene sentido cuando el empleado quedó inactivo, y el llamador ya sabe a qué estado lo
     * dejó. Es un `SELECT` aparte de la lectura general porque `sp_Empleados_Listar` es la forma
     * canónica del empleado y no conviene ensancharla con un dato de una sola operación.
     */
    SELECT
        e.EmpleadoID,
        e.EstadoLaboral,
        /* `TOP 1`: `Usuarios.EmpleadoID` no es único, así que un `JOIN` podría devolver dos filas. */
        UsuarioID          = (SELECT TOP 1 u.UsuarioID FROM dbo.Usuarios u WHERE u.EmpleadoID = e.EmpleadoID AND u.Estado = 1 ORDER BY u.UsuarioID),
        NombreUsuario      = (SELECT TOP 1 u.NombreUsuario FROM dbo.Usuarios u WHERE u.EmpleadoID = e.EmpleadoID AND u.Estado = 1 ORDER BY u.UsuarioID),
        TieneUsuarioActivo = CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.Usuarios u WHERE u.EmpleadoID = e.EmpleadoID AND u.Estado = 1) THEN 1 ELSE 0 END AS BIT)
    FROM dbo.Empleados e
    WHERE e.EmpleadoID = @EmpleadoID;
END;
GO
