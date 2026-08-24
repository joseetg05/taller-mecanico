/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Procedimientos almacenados de `Usuarios` y de la relación
   `RolesXUsuarios` (#25, #24, #26, #28, #29, #30 y #34)

   El guard global de la API resuelve los permisos del usuario en
   CADA petición con `sp_Permisos_ListarPorUsuario`, y registra en
   `Bitacoras` cada intento rechazado con `sp_Bitacoras_Insertar`.

   Los parámetros son siempre parámetros: no hay SQL dinámico por
   concatenación en ningún procedimiento de este archivo.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la misma base
   (sqlcmd ... -d <base> -i sql/procedimientos/usuarios.sql). No lleva `USE`:
   el nombre de la base lo elige quien lo ejecuta.

   Desde la #24 toda escritura sobre `Usuarios` y `RolesXUsuarios`
   pasa por los procedimientos de este archivo: el ORM no emite
   INSERT, UPDATE ni DELETE directos (RNF-004, criterio 6 de la #24).

   Códigos de error de negocio que devuelve este archivo:
     50201  el usuario de la bitácora no existe
     50202  el usuario no existe
     50203  el usuario o el correo ya están registrados
     50204  faltan campos obligatorios
     50205  el empleado no existe
     50206  el usuario quedaría sin ningún rol
     50207  la lista trae roles inexistentes o inactivos

   Sobre el 50203 (#32, criterio 3): el mensaje que pide el tiquete
   —'El usuario o correo ya está registrado.'— habla de los dos
   campos a la vez, así que el nombre repetido y el correo repetido
   comparten código y texto en vez de estrenar un 50208 que la API
   traduciría al mismo string. Quien necesite distinguirlos tiene la
   lista de arriba y el propio chequeo del procedimiento.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Permisos_ListarPorUsuario
   Los permisos efectivos de un usuario, recorriendo
   Usuarios -> RolesXUsuarios -> Roles -> PermisosXRoles -> Permisos.

   Los tres estados filtran (criterio 5 del tiquete):
     - Usuarios.Estado = 1  un usuario desactivado no tiene permisos
     - Roles.Estado    = 1  un rol desactivado no aporta permisos
     - Permisos.Estado = 1  un permiso desactivado no cuenta

   Si el usuario está desactivado, no existe o no tiene roles
   activos, devuelve vacío: el guard lee ese vacío como sesión
   inválida y responde 401.

   Funciona igual con uno o con varios roles (DISTINCT), así que no
   depende de la issue #24.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Permisos_ListarPorUsuario', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Permisos_ListarPorUsuario;
GO

CREATE PROCEDURE dbo.sp_Permisos_ListarPorUsuario
    @UsuarioID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT DISTINCT
        p.PermisoID,
        p.Nombre,
        p.ModuloRuta
    FROM dbo.Usuarios       AS u
    INNER JOIN dbo.RolesXUsuarios AS ru ON ru.UsuarioID = u.UsuarioID
    INNER JOIN dbo.Roles          AS r  ON r.RolID      = ru.RolID
    INNER JOIN dbo.PermisosXRoles AS pr ON pr.RolID     = r.RolID
    INNER JOIN dbo.Permisos       AS p  ON p.PermisoID  = pr.PermisoID
    WHERE u.UsuarioID = @UsuarioID
      AND u.Estado = 1
      AND r.Estado = 1
      AND p.Estado = 1
    ORDER BY p.ModuloRuta, p.Nombre;
END;
GO

/* ------------------------------------------------------------
   sp_Bitacoras_Insertar
   Registro de auditoría (AUD-01). Lo crea este tiquete para poder
   dejar constancia de los intentos rechazados por el guard; la #128
   lo reutiliza y le suma el resto de los eventos, respetando la
   regla de "un SP se crea una sola vez".

   `FechaHora` la pone la base (DEFAULT SYSDATETIME()): la hora del
   registro no la decide el cliente.

   `TipoOperacion` tiene CHECK contra ('INSERT','UPDATE','DELETE') o
   NULL, así que un valor fuera de esa lista se normaliza a NULL en
   vez de romper la petición que se está auditando.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Bitacoras_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Bitacoras_Insertar;
GO

CREATE PROCEDURE dbo.sp_Bitacoras_Insertar
    @UsuarioID          INT,
    @DireccionIP        VARCHAR(45)  = NULL,
    @Modulo             VARCHAR(50)  = NULL,
    @Accion             VARCHAR(100) = NULL,
    @TipoOperacion      VARCHAR(20)  = NULL,
    @TablaAfectada      VARCHAR(50)  = NULL,
    @RegistroAfectadoID INT          = NULL,
    @ValoresAnteriores  VARCHAR(MAX) = NULL,
    @ValoresNuevos      VARCHAR(MAX) = NULL,
    @Descripcion        VARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50201, 'El usuario de la bitácora no existe.', 1;
    END

    SET @TipoOperacion = UPPER(NULLIF(LTRIM(RTRIM(ISNULL(@TipoOperacion, ''))), ''));

    IF @TipoOperacion NOT IN ('INSERT', 'UPDATE', 'DELETE')
        SET @TipoOperacion = NULL;

    INSERT INTO dbo.Bitacoras (
        UsuarioID, DireccionIP, Modulo, Accion, TipoOperacion,
        TablaAfectada, RegistroAfectadoID, ValoresAnteriores, ValoresNuevos, Descripcion
    )
    VALUES (
        @UsuarioID,
        NULLIF(LTRIM(RTRIM(ISNULL(@DireccionIP, ''))), ''),
        NULLIF(LTRIM(RTRIM(ISNULL(@Modulo, ''))), ''),
        NULLIF(LTRIM(RTRIM(ISNULL(@Accion, ''))), ''),
        @TipoOperacion,
        NULLIF(LTRIM(RTRIM(ISNULL(@TablaAfectada, ''))), ''),
        @RegistroAfectadoID,
        @ValoresAnteriores,
        @ValoresNuevos,
        NULLIF(LTRIM(RTRIM(ISNULL(@Descripcion, ''))), '')
    );

    SELECT CAST(SCOPE_IDENTITY() AS INT) AS BitacoraID;
END;
GO

/* ============================================================
   Roles por usuario (#24)

   `RolesXUsuarios` ya era N:M desde la #147, pero la escritura la
   hacía TypeORM al sincronizar la relación en `save()`. Estos dos
   procedimientos son la única vía de lectura y escritura de la
   relación (criterio 6).

   La lista de roles viaja como CSV de identificadores y se abre con
   `STRING_SPLIT`: no hay SQL dinámico por concatenación.
   ============================================================ */

/* ------------------------------------------------------------
   sp_RolesXUsuarios_ListarPorUsuario
   Los roles asignados al usuario, en orden estable por nombre para
   que dos lecturas devuelvan siempre lo mismo.

   Devuelve también los roles desactivados: la grilla y el diálogo
   tienen que mostrar lo que el usuario tiene asignado, aunque ese
   rol ya no aporte permisos. Quien decide qué aporta accesos es
   `sp_Permisos_ListarPorUsuario`, que sí filtra por `Roles.Estado`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_RolesXUsuarios_ListarPorUsuario', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RolesXUsuarios_ListarPorUsuario;
GO

CREATE PROCEDURE dbo.sp_RolesXUsuarios_ListarPorUsuario
    @UsuarioID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50202, 'El usuario no existe.', 1;
    END

    SELECT
        r.RolID,
        r.Nombre,
        r.Descripcion,
        r.Estado
    FROM dbo.RolesXUsuarios AS rxu
        INNER JOIN dbo.Roles AS r ON r.RolID = rxu.RolID
    WHERE rxu.UsuarioID = @UsuarioID
    ORDER BY r.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_RolesXUsuarios_Asignar
   Reemplaza el conjunto completo de roles del usuario: borra los
   que ya no vienen en la lista e inserta los nuevos. Es el mismo
   patrón que `sp_PermisosXRoles_Asignar` de la #23.

   @Roles es un CSV de identificadores de `Roles` (`1,3`). Se valida
   que todos existan y estén activos antes de tocar una sola fila:
   no se asigna «lo que se pudo» y se ignora el resto.

   Todo ocurre en una transacción propia con ROLLBACK completo ante
   cualquier error (criterio 6): el usuario nunca queda con los
   roles a medio asignar.

   No devuelve conjuntos: el estado resultante lo lee
   `sp_RolesXUsuarios_ListarPorUsuario`, así los procedimientos que
   lo invocan no arrastran recordsets ajenos.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_RolesXUsuarios_Asignar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RolesXUsuarios_Asignar;
GO

CREATE PROCEDURE dbo.sp_RolesXUsuarios_Asignar
    @UsuarioID INT,
    @Roles     VARCHAR(4000)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50202, 'El usuario no existe.', 1;
    END

    -- Identificadores pedidos, sin espacios, sin vacíos y sin repetidos.
    -- Lo que no sea un entero entra como NULL y se denuncia más abajo.
    DECLARE @Pedidos TABLE (
        Crudo VARCHAR(100) NOT NULL PRIMARY KEY,
        RolID INT NULL
    );

    INSERT INTO @Pedidos (Crudo, RolID)
    SELECT DISTINCT LTRIM(RTRIM(valor.value)), TRY_CAST(LTRIM(RTRIM(valor.value)) AS INT)
    FROM STRING_SPLIT(ISNULL(@Roles, ''), ',') AS valor
    WHERE LTRIM(RTRIM(valor.value)) <> '';

    -- Criterio 4: el usuario sin roles se rechaza también en la base, no sólo en la UI.
    IF NOT EXISTS (SELECT 1 FROM @Pedidos)
    BEGIN
        THROW 50206, 'Debe asignar al menos un rol al usuario.', 1;
    END

    DECLARE @Invalidos VARCHAR(2000) =
        (SELECT STRING_AGG(pedido.Crudo, ', ')
         FROM @Pedidos AS pedido
         WHERE pedido.RolID IS NULL
            OR NOT EXISTS (
                SELECT 1 FROM dbo.Roles AS r
                WHERE r.RolID = pedido.RolID AND r.Estado = 1
            ));

    IF @Invalidos IS NOT NULL
    BEGIN
        DECLARE @Mensaje VARCHAR(2100) =
            'Hay roles que no existen o están inactivos: ' + @Invalidos + '.';

        THROW 50207, @Mensaje, 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        -- Los que ya no vienen en la lista.
        DELETE FROM dbo.RolesXUsuarios
        WHERE UsuarioID = @UsuarioID
          AND RolID NOT IN (SELECT RolID FROM @Pedidos WHERE RolID IS NOT NULL);

        -- Los nuevos. La PK compuesta ya impide duplicados; el NOT EXISTS evita el error.
        INSERT INTO dbo.RolesXUsuarios (UsuarioID, RolID)
        SELECT @UsuarioID, pedido.RolID
        FROM @Pedidos AS pedido
        WHERE pedido.RolID IS NOT NULL
          AND NOT EXISTS (
              SELECT 1 FROM dbo.RolesXUsuarios AS rxu
              WHERE rxu.UsuarioID = @UsuarioID AND rxu.RolID = pedido.RolID
          );

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH
END;
GO

/* ============================================================
   Escrituras de `Usuarios` (#24)

   La #24 las convierte a procedimientos aunque el tiquete pidiera
   sólo los dos de la relación: mientras la API llamara a
   `usuarios.save(usuario)` con `usuario.roles` cargado, TypeORM
   sincronizaba `RolesXUsuarios` por su cuenta y la escritura la
   seguía haciendo el ORM. Con estos cuatro no queda ambigüedad.

   El hash y la sal los calcula la API con bcrypt: la base recibe el
   resultado, nunca la contraseña en claro.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Usuarios_Insertar
   Crea el usuario y le asigna sus roles en una sola transacción:
   un usuario sin roles no llega a existir (criterio 4).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_Insertar;
GO

CREATE PROCEDURE dbo.sp_Usuarios_Insertar
    @NombreUsuario   VARCHAR(50),
    @Correo          VARCHAR(100) = NULL,
    @ContraseniaHash VARCHAR(256),
    @Sal             VARBINARY(64),
    @EmpleadoID      INT,
    @Roles           VARCHAR(4000),
    @Estado          BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @NombreUsuario = LTRIM(RTRIM(ISNULL(@NombreUsuario, '')));
    SET @Correo = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');

    IF @NombreUsuario = '' OR ISNULL(@ContraseniaHash, '') = '' OR @Sal IS NULL OR @EmpleadoID IS NULL
    BEGIN
        THROW 50204, 'Debe completar los campos obligatorios.', 1;
    END

    IF EXISTS (SELECT 1 FROM dbo.Usuarios WHERE LOWER(NombreUsuario) = LOWER(@NombreUsuario))
    BEGIN
        THROW 50203, 'El usuario o correo ya está registrado.', 1;
    END

    /* El correo también es único (#32, criterio 3), aunque el DDL
       todavía no tenga la restricción (#17). `@Correo` ya viene
       normalizado a NULL cuando llega vacío, y los NULL NO son
       duplicados entre sí: `Correo` admite nulos, así que dos cuentas
       sin correo tienen que poder existir. */
    IF @Correo IS NOT NULL AND EXISTS (
        SELECT 1 FROM dbo.Usuarios
        WHERE Correo IS NOT NULL AND LOWER(Correo) = LOWER(@Correo)
    )
    BEGIN
        THROW 50203, 'El usuario o correo ya está registrado.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoID)
    BEGIN
        THROW 50205, 'El empleado seleccionado no existe.', 1;
    END

    DECLARE @UsuarioID INT;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.Usuarios (NombreUsuario, Correo, ContraseniaHash, Sal, EmpleadoID, Estado, IntentosFallidos)
        VALUES (@NombreUsuario, @Correo, @ContraseniaHash, @Sal, @EmpleadoID, ISNULL(@Estado, 1), 0);

        SET @UsuarioID = CAST(SCOPE_IDENTITY() AS INT);

        -- Valida la lista y arma la relación. Si algo falla, el usuario tampoco queda.
        EXEC dbo.sp_RolesXUsuarios_Asignar @UsuarioID, @Roles;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH

    SELECT UsuarioID, NombreUsuario, Correo, EmpleadoID, Estado
    FROM dbo.Usuarios
    WHERE UsuarioID = @UsuarioID;
END;
GO

/* ------------------------------------------------------------
   sp_Usuarios_Actualizar
   Los parámetros en NULL dejan la columna como está, para servir un
   PATCH parcial sin releer la fila desde la API. `@Roles` en NULL
   no toca la relación; una lista vacía se rechaza.

   La contraseña se cambia sólo si vienen hash y sal juntos: no hay
   forma de dejar una sal que no corresponda al hash guardado.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Usuarios_Actualizar
    @UsuarioID       INT,
    @NombreUsuario   VARCHAR(50)   = NULL,
    @Correo          VARCHAR(100)  = NULL,
    @ContraseniaHash VARCHAR(256)  = NULL,
    @Sal             VARBINARY(64) = NULL,
    @EmpleadoID      INT           = NULL,
    @Roles           VARCHAR(4000) = NULL,
    @Estado          BIT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50202, 'El usuario no existe.', 1;
    END

    SET @NombreUsuario = NULLIF(LTRIM(RTRIM(ISNULL(@NombreUsuario, ''))), '');

    IF @NombreUsuario IS NOT NULL AND EXISTS (
        SELECT 1 FROM dbo.Usuarios
        WHERE LOWER(NombreUsuario) = LOWER(@NombreUsuario) AND UsuarioID <> @UsuarioID
    )
    BEGIN
        THROW 50203, 'El usuario o correo ya está registrado.', 1;
    END

    /* El correo repetido también se rechaza en la edición (#32).
       Validarlo sólo en el alta dejaba el agujero abierto por este
       lado: se podía crear el duplicado editando, y con él la
       ambigüedad de login que la #26 tuvo que resolver rechazando el
       ingreso. Excluye al propio usuario, igual que el nombre, y
       ignora los nulos. Un `@Correo` vacío limpia la columna y no
       choca con nadie. */
    IF NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '') IS NOT NULL AND EXISTS (
        SELECT 1 FROM dbo.Usuarios
        WHERE Correo IS NOT NULL
          AND LOWER(Correo) = LOWER(LTRIM(RTRIM(@Correo)))
          AND UsuarioID <> @UsuarioID
    )
    BEGIN
        THROW 50203, 'El usuario o correo ya está registrado.', 1;
    END

    IF @EmpleadoID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Empleados WHERE EmpleadoID = @EmpleadoID)
    BEGIN
        THROW 50205, 'El empleado seleccionado no existe.', 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.Usuarios
        SET NombreUsuario   = ISNULL(@NombreUsuario, NombreUsuario),
            Correo          = CASE WHEN @Correo IS NULL THEN Correo
                                   ELSE NULLIF(LTRIM(RTRIM(@Correo)), '') END,
            ContraseniaHash = CASE WHEN @ContraseniaHash IS NOT NULL AND @Sal IS NOT NULL
                                   THEN @ContraseniaHash ELSE ContraseniaHash END,
            Sal             = CASE WHEN @ContraseniaHash IS NOT NULL AND @Sal IS NOT NULL
                                   THEN @Sal ELSE Sal END,
            EmpleadoID      = ISNULL(@EmpleadoID, EmpleadoID),
            Estado          = ISNULL(@Estado, Estado)
        WHERE UsuarioID = @UsuarioID;

        IF @Roles IS NOT NULL
            EXEC dbo.sp_RolesXUsuarios_Asignar @UsuarioID, @Roles;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH

    SELECT UsuarioID, NombreUsuario, Correo, EmpleadoID, Estado
    FROM dbo.Usuarios
    WHERE UsuarioID = @UsuarioID;
END;
GO

/* ------------------------------------------------------------
   sp_Usuarios_ActualizarContrasenia
   Cambia SÓLO la contraseña (criterio 6 de la #28). Existe aparte
   de `sp_Usuarios_Actualizar` justamente porque aquél puede tocar
   nombre, correo, empleado, roles y estado: el endpoint de
   autoservicio no tiene que poder cambiar un rol por descuido.

   La base NO valida la contraseña actual: bcrypt compara en la
   aplicación, así que acá llega el hash ya calculado y la
   contraseña en claro nunca toca la base, igual que en el alta.

   Hash y sal se escriben juntos o no se escribe ninguno: una sal
   que no corresponda al hash deja la cuenta inutilizable.

   Desde la #30 NO toca `IntentosFallidos` ni `BloqueadoHasta`: eso
   es `sp_Usuarios_ReiniciarIntentos`, que la API llama en la misma
   transacción tanto en el cambio propio (#28) como en el
   restablecimiento (#29). Así el desbloqueo es una decisión
   explícita de quien llama y no un efecto de refilón de este
   procedimiento.

   Lo usa también la #29 (restablecer contraseña por un
   administrador): recibe id, hash y sal y nada más, para no
   condicionarla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_ActualizarContrasenia', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_ActualizarContrasenia;
GO

CREATE PROCEDURE dbo.sp_Usuarios_ActualizarContrasenia
    @UsuarioID       INT,
    @ContraseniaHash VARCHAR(256),
    @Sal             VARBINARY(64)
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50202, 'El usuario no existe.', 1;
    END

    IF @ContraseniaHash IS NULL OR LTRIM(RTRIM(@ContraseniaHash)) = '' OR @Sal IS NULL
    BEGIN
        THROW 50204, 'Debe completar los campos obligatorios.', 1;
    END

    UPDATE dbo.Usuarios
    SET ContraseniaHash = @ContraseniaHash,
        Sal             = @Sal
    WHERE UsuarioID = @UsuarioID;
END;
GO

/* ------------------------------------------------------------
   sp_Usuarios_CambiarEstado
   Activar o desactivar sin tocar el resto de la fila. Es su propio
   procedimiento y no un `sp_Usuarios_Actualizar` con un solo
   parámetro porque es la operación que expone la grilla, y así el
   endpoint de desactivar no puede modificar nada más por descuido.

   Desactivar corta el acceso en la petición siguiente: los permisos
   los resuelve `sp_Permisos_ListarPorUsuario`, que filtra por
   `Usuarios.Estado`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_Usuarios_CambiarEstado
    @UsuarioID INT,
    @Estado    BIT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50202, 'El usuario no existe.', 1;
    END

    UPDATE dbo.Usuarios
    SET Estado = ISNULL(@Estado, Estado)
    WHERE UsuarioID = @UsuarioID;

    SELECT UsuarioID, NombreUsuario, Correo, EmpleadoID, Estado
    FROM dbo.Usuarios
    WHERE UsuarioID = @UsuarioID;
END;
GO

/* ------------------------------------------------------------
   sp_Usuarios_RegistrarAcceso
   Sella el ingreso. La hora la pone la base (`SYSDATETIME()`), no
   el cliente.

   Existe por el criterio 6: era el `usuarios.update()` que le
   quedaba al servicio de autenticación.

   Desde la #30 NO toca `IntentosFallidos`: de esa columna y de
   `BloqueadoHasta` se ocupa `sp_Usuarios_ReiniciarIntentos`, que el
   login llama en el mismo ingreso. Tener dos procedimientos
   escribiendo lo mismo era la forma más fácil de que el criterio 4
   se cumpliera en un camino y no en el otro.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_RegistrarAcceso', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_RegistrarAcceso;
GO

CREATE PROCEDURE dbo.sp_Usuarios_RegistrarAcceso
    @UsuarioID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50202, 'El usuario no existe.', 1;
    END

    UPDATE dbo.Usuarios
    SET UltimoAcceso = SYSDATETIME()
    WHERE UsuarioID = @UsuarioID;
END;
GO

/* ------------------------------------------------------------
   sp_Usuarios_RegistrarIntentoFallido
   Suma un intento fallido y bloquea la cuenta al llegar a 5
   (criterios 1 y 2 de la #30, SEG-05, RF-005).

   La ventana la calcula la BASE (`DATEADD` sobre `SYSDATETIME()`) y
   no la API: es la base la que después compara esa fecha, así que
   el bloqueo no puede depender del reloj del proceso que llamó.

   Un fallo con el bloqueo YA VENCIDO vuelve a contar desde 1: si se
   siguiera sumando sobre el 5 viejo, un solo error después de
   esperar los quince minutos encerraría a la persona otros quince.

   Devuelve el estado resultante —con `Bloqueada` ya resuelta por la
   base, por la misma razón que en `sp_Usuarios_ObtenerPorNombreOCorreo`—
   para que la API sepa si fue ESTE intento el que bloqueó y responda
   el mensaje del criterio 2 sin volver a leer la fila.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_RegistrarIntentoFallido', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_RegistrarIntentoFallido;
GO

CREATE PROCEDURE dbo.sp_Usuarios_RegistrarIntentoFallido
    @UsuarioID INT,
    @Maximo    INT = 5,
    @Minutos   INT = 15
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50202, 'El usuario no existe.', 1;
    END

    DECLARE @ahora DATETIME2 = SYSDATETIME();

    UPDATE dbo.Usuarios
    SET IntentosFallidos = CASE
                               -- Bloqueo vigente: no se toca el contador. El login corta
                               -- antes de comparar la contraseña, así que acá no debería
                               -- llegar; si llegara, sumar sería alargar el encierro.
                               WHEN BloqueadoHasta IS NOT NULL AND BloqueadoHasta > @ahora THEN IntentosFallidos
                               -- Bloqueo vencido, o contador que quedó en el máximo sin
                               -- bloqueo: la cuenta vuelve a contar desde 1.
                               WHEN BloqueadoHasta IS NOT NULL THEN 1
                               WHEN IntentosFallidos >= @Maximo THEN 1
                               ELSE IntentosFallidos + 1
                           END,
        BloqueadoHasta   = CASE
                               WHEN BloqueadoHasta IS NOT NULL AND BloqueadoHasta > @ahora THEN BloqueadoHasta
                               WHEN BloqueadoHasta IS NOT NULL THEN NULL
                               WHEN IntentosFallidos + 1 >= @Maximo THEN DATEADD(MINUTE, @Minutos, @ahora)
                               ELSE NULL
                           END
    WHERE UsuarioID = @UsuarioID;

    SELECT
        UsuarioID,
        IntentosFallidos,
        BloqueadoHasta,
        CAST(CASE WHEN BloqueadoHasta IS NOT NULL AND BloqueadoHasta > SYSDATETIME() THEN 1 ELSE 0 END AS BIT) AS Bloqueada
    FROM dbo.Usuarios
    WHERE UsuarioID = @UsuarioID;
END;
GO

/* ------------------------------------------------------------
   sp_Usuarios_ReiniciarIntentos
   Contador en 0 y `BloqueadoHasta` en NULL (criterio 4 de la #30).

   Es el ÚNICO procedimiento que limpia el bloqueo, y desde la #30
   el único —junto con `sp_Usuarios_RegistrarIntentoFallido`— que
   escribe esas dos columnas. Lo llaman el ingreso exitoso, el
   cambio de contraseña propio (#28) y el restablecimiento
   administrativo (#29): restablecer la contraseña de una cuenta
   bloqueada la desbloquea, que es la herramienta que tiene el
   administrador para devolver el acceso sin esperar la ventana.

   `BloqueadoHasta` se pone en NULL y no en una fecha pasada: la
   columna admite nulos y "sin bloqueo" no es "bloqueado hasta ayer".
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_ReiniciarIntentos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_ReiniciarIntentos;
GO

CREATE PROCEDURE dbo.sp_Usuarios_ReiniciarIntentos
    @UsuarioID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50202, 'El usuario no existe.', 1;
    END

    UPDATE dbo.Usuarios
    SET IntentosFallidos = 0,
        BloqueadoHasta   = NULL
    WHERE UsuarioID = @UsuarioID;
END;
GO

/* ------------------------------------------------------------
   sp_Usuarios_Eliminar
   Borra el usuario y sus filas de `RolesXUsuarios` en una
   transacción: sin vaciar la relación primero, la llave foránea
   rechaza el DELETE (trampa 7 de `docs/CONTEXTO-DESARROLLO.md`).

   Las demás tablas que referencian `Usuarios` (Bitacoras, Compras,
   Facturas...) no se tocan: si el usuario tiene movimientos, la FK
   rechaza el borrado y eso es lo correcto — la baja lógica es
   `sp_Usuarios_CambiarEstado`.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_Eliminar;
GO

CREATE PROCEDURE dbo.sp_Usuarios_Eliminar
    @UsuarioID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50202, 'El usuario no existe.', 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        DELETE FROM dbo.RolesXUsuarios WHERE UsuarioID = @UsuarioID;
        DELETE FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_RolesXUsuarios_Verificar
   Control del criterio 5: ningún usuario existente pierde su rol al
   pasar del contrato de rol único al de varios roles.

   No migra nada porque no hay nada que migrar — `RolesXUsuarios` ya
   era la fuente desde la #147 y cada usuario tiene su fila. Lo que
   hace es dejar constancia: la cantidad de usuarios, cuántos tienen
   al menos un rol y cuántos roles hay asignados en total; y en un
   segundo conjunto, los usuarios que quedaron sin ningún rol, que
   son exactamente los que habría que revisar a mano.

   Es de sólo lectura: se puede correr antes y después del cambio de
   contrato y comparar las dos salidas.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_RolesXUsuarios_Verificar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_RolesXUsuarios_Verificar;
GO

CREATE PROCEDURE dbo.sp_RolesXUsuarios_Verificar
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        (SELECT COUNT(*) FROM dbo.Usuarios)                                  AS Usuarios,
        (SELECT COUNT(DISTINCT UsuarioID) FROM dbo.RolesXUsuarios)           AS UsuariosConRol,
        (SELECT COUNT(*) FROM dbo.RolesXUsuarios)                            AS RolesAsignados,
        (SELECT COUNT(*) FROM dbo.Usuarios AS u
         WHERE NOT EXISTS (SELECT 1 FROM dbo.RolesXUsuarios AS rxu WHERE rxu.UsuarioID = u.UsuarioID))
                                                                             AS UsuariosSinRol;

    SELECT u.UsuarioID, u.NombreUsuario, u.Estado
    FROM dbo.Usuarios AS u
    WHERE NOT EXISTS (SELECT 1 FROM dbo.RolesXUsuarios AS rxu WHERE rxu.UsuarioID = u.UsuarioID)
    ORDER BY u.UsuarioID;
END;
GO

/* ============================================================
   Inicio de sesión (#26)
   ============================================================ */

/* ------------------------------------------------------------
   sp_Usuarios_ObtenerPorNombreOCorreo
   La lectura que hace el login: busca la cuenta por
   `NombreUsuario` **o** por `Correo`, sin distinguir mayúsculas
   (SEG-01, criterio 1 de la #26).

   Devuelve `ContraseniaHash` porque es el único punto del sistema
   que lo necesita: sin el hash no hay comparación posible y no hay
   login. Es la única excepción al criterio 6 de la #38 ("ningún
   procedimiento debe devolver esas columnas"), y está escrita acá
   en vez de escondida.

   `Sal` ya NO se devuelve, desde la #38. `bcrypt.compare` sólo
   necesita el hash completo —la sal está embebida en sus primeros
   29 caracteres—, así que la columna viajaba por la red sin que
   nadie la leyera. Con esto queda un único procedimiento
   devolviendo un único dato sensible.

   NO filtra por `Estado`: el usuario desactivado tiene que
   encontrarse para poder responder 'El usuario está inactivo...'
   (criterio 4). Si el procedimiento lo escondiera, el login diría
   'Usuario o contraseña incorrectos.' y se perdería ese criterio.

   `Correo` admite nulos y todavía no tiene restricción de
   unicidad (eso es la #17), así que la búsqueda por correo puede
   traer más de una fila. Por eso se devuelven todas, ordenadas, y
   con `CoincidePorNombre` para que la API resuelva:
     - `NombreUsuario` sí es único: si el identificador coincide con
       un nombre de usuario, esa fila es la buena aunque otra cuenta
       lleve esa cadena como correo. Si no fuera así, cualquiera
       podría dejar sin login a otra cuenta poniéndose su nombre de
       usuario como correo.
     - Si el identificador sólo coincide por correo y hay varias
       filas, la API rechaza el ingreso por ambigüedad en vez de
       elegir una al azar.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_ObtenerPorNombreOCorreo', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_ObtenerPorNombreOCorreo;
GO

CREATE PROCEDURE dbo.sp_Usuarios_ObtenerPorNombreOCorreo
    @Identificador VARCHAR(100)
AS
BEGIN
    SET NOCOUNT ON;

    SET @Identificador = NULLIF(LTRIM(RTRIM(ISNULL(@Identificador, ''))), '');

    -- Sin identificador no hay nada que buscar: cero filas, y la API responde el
    -- mensaje genérico. No es un error de negocio.
    IF @Identificador IS NULL
        RETURN;

    SELECT
        u.UsuarioID,
        u.NombreUsuario,
        u.Correo,
        u.ContraseniaHash,
        u.EmpleadoID,
        u.Estado,
        -- Estado del bloqueo por intentos fallidos (#30). Se devuelve acá y no con una
        -- segunda lectura: el login ya llama a este procedimiento una vez por intento.
        --
        -- `Bloqueada` la resuelve la BASE y no la API: el driver devuelve DATETIME2 sin
        -- zona y el proceso lo interpreta con su propio huso, así que comparar la fecha
        -- en JavaScript daba por bloqueada una cuenta cuya ventana ya había vencido.
        -- La hora la pone la base y la compara la base.
        u.IntentosFallidos,
        u.BloqueadoHasta,
        CAST(CASE WHEN u.BloqueadoHasta IS NOT NULL AND u.BloqueadoHasta > SYSDATETIME() THEN 1 ELSE 0 END AS BIT) AS Bloqueada,
        CAST(CASE WHEN LOWER(u.NombreUsuario) = LOWER(@Identificador) THEN 1 ELSE 0 END AS BIT) AS CoincidePorNombre
    FROM dbo.Usuarios AS u
    WHERE LOWER(u.NombreUsuario) = LOWER(@Identificador)
       OR LOWER(ISNULL(u.Correo, '')) = LOWER(@Identificador)
    ORDER BY CoincidePorNombre DESC, u.UsuarioID ASC;
END;
GO

/* ============================================================
   Lecturas públicas de usuarios (#34)

   Hasta la #33 estas dos lecturas las hacía el repositorio de
   TypeORM: la regla del proyecto prohíbe que el ORM emita INSERT,
   UPDATE y DELETE, no que lea. El criterio 6 de la #34 va más allá
   y pide que también estas dos pasen por procedimiento, así que
   `Usuarios` queda parejo: todo lo que toca la tabla está acá.

   Las dos devuelven la MISMA forma —una fila por usuario, con el
   nombre del empleado, el último acceso y los roles— porque la API
   las mapea con una sola función (`aRespuesta`). Si una cambia,
   cambian las dos.

   Los roles viajan como JSON en la columna `RolesJson`, no como
   CSV ni como segundo recordset:

     - Un CSV se rompe si el nombre de un rol trae una coma, y hay
       que inventar un separador que «seguro» no aparezca.
     - Un segundo recordset no sirve: el driver entrega sólo el
       primero a `query()`, así que la API no lo vería.
     - `FOR JSON PATH` escapa lo que haga falta y llega listo para
       `JSON.parse`. Va como subconsulta correlacionada, que el
       motor resuelve en la MISMA consulta: `sp_Usuarios_Listar` es
       una sola lectura para N usuarios, no una por usuario (trampa
       2 del tiquete).

   Ninguna de las dos devuelve `ContraseniaHash`, `Sal`,
   `IntentosFallidos` ni `BloqueadoHasta`. Esas columnas son de
   `sp_Usuarios_ObtenerPorNombreOCorreo` (#26/#30), que es el único
   punto del sistema que las necesita: acá se enumeran las columnas
   una por una en vez de un `SELECT *` justamente para que agregar
   una columna sensible a la tabla no la publique sin que nadie lo
   decida (trampa 3).
   ============================================================ */

/* ------------------------------------------------------------
   sp_Usuarios_Listar
   Todos los usuarios, en el orden en que los muestra la grilla al
   abrirse.

   `ORDER BY UsuarioID ASC` es el mismo orden que traía el
   repositorio: la grilla ordena y pagina en el cliente, así que
   cambiar el orden base cambiaría lo que se ve al entrar sin que
   nadie lo haya pedido.

   No recibe filtros. El buscador es del cliente (criterio 2, que
   se cumple con el filtro global de PrimeReact) y moverlo acá
   haría que «sin acentos» dependiera del collation de la base.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_Listar;
GO

CREATE PROCEDURE dbo.sp_Usuarios_Listar
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        u.UsuarioID,
        u.NombreUsuario,
        u.Correo,
        u.EmpleadoID,
        -- `Usuarios` no tiene columna de nombre desde la #147: sale de `Empleados`.
        -- INNER y no LEFT porque `EmpleadoID` es NOT NULL con llave foránea.
        e.Nombre AS NombreEmpleado,
        u.Estado,
        -- Sin formatear: el contrato con el front es ISO con `Z`, y de la zona se
        -- encarga el `useUTC: true` de la conexión (#31).
        u.UltimoAcceso,
        (
            SELECT
                r.RolID AS id,
                r.Nombre AS nombre
            FROM dbo.RolesXUsuarios AS rxu
                INNER JOIN dbo.Roles AS r ON r.RolID = rxu.RolID
            WHERE rxu.UsuarioID = u.UsuarioID
            ORDER BY r.Nombre ASC
            FOR JSON PATH
        ) AS RolesJson
    FROM dbo.Usuarios AS u
        INNER JOIN dbo.Empleados AS e ON e.EmpleadoID = u.EmpleadoID
    ORDER BY u.UsuarioID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Usuarios_Obtener
   Un usuario por identificador, con la misma forma que
   `sp_Usuarios_Listar`.

   El `THROW 50202` no es un detalle: la API lo traduce al 404
   'El usuario no existe.', y de ese 404 dependen el alta, la
   edición, el cambio de estado, el restablecimiento y la lectura
   de la credencial. Devolver cero filas en vez de lanzar
   convertiría ese 404 en un 500 (trampa 4).
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Usuarios_Obtener', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Usuarios_Obtener;
GO

CREATE PROCEDURE dbo.sp_Usuarios_Obtener
    @UsuarioID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Usuarios WHERE UsuarioID = @UsuarioID)
    BEGIN
        THROW 50202, 'El usuario no existe.', 1;
    END

    SELECT
        u.UsuarioID,
        u.NombreUsuario,
        u.Correo,
        u.EmpleadoID,
        e.Nombre AS NombreEmpleado,
        u.Estado,
        u.UltimoAcceso,
        (
            SELECT
                r.RolID AS id,
                r.Nombre AS nombre
            FROM dbo.RolesXUsuarios AS rxu
                INNER JOIN dbo.Roles AS r ON r.RolID = rxu.RolID
            WHERE rxu.UsuarioID = u.UsuarioID
            ORDER BY r.Nombre ASC
            FOR JSON PATH
        ) AS RolesJson
    FROM dbo.Usuarios AS u
        INNER JOIN dbo.Empleados AS e ON e.EmpleadoID = u.EmpleadoID
    WHERE u.UsuarioID = @UsuarioID;
END;
GO
