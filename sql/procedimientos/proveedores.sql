/* ============================================================
   Proveedores — procedimientos del #94 (y base del #95)
   ============================================================

   Abre el módulo de compras: sin proveedores no hay compra que
   registrar (#97), ni productos suministrados (#95), ni saldos
   (#96).

   **Rango de códigos: `516xx`.** Es el siguiente libre después de
   inventario (`515xx`), confirmado contra `docs/GUIA-TECNICA.md`
   §4.3 y contra T3 de `docs/DUDAS-66-90.md`. Ningún otro módulo
   lo usa.

   ------------------------------------------------------------
   LO QUE EL DOCUMENTO DE ARRANQUE DICE Y LA BASE DESMIENTE
   ------------------------------------------------------------

   `docs/TIQUETE-94.md` §2.a y `docs/TIQUETE-95.md` §2.a afirman que
   **la tabla de contactos no existe**, y los dos dicen haberlo
   verificado.

   **Existe.** Medido hoy contra la base:

       ContactosProveedor  ContactoProveedorID INT IDENTITY PK,
                           ProveedorID  INT          NOT NULL,
                           Nombre       VARCHAR(100) NOT NULL,
                           Telefono     VARCHAR(20)  NULL,
                           Correo       VARCHAR(100) NULL,
                           Cargo        VARCHAR(50)  NULL
                           -- 0 filas

   El nombre es **singular** —`ContactosProveedor`—, que es
   justamente el que el criterio 2 del #95 usa y el que su documento
   descartó por no encontrarlo. La base manda (§4.2 de la guía), así
   que **el contacto principal del criterio 1 sí se guarda** y no hay
   que dejar el campo fuera del formulario.

   Lo que la tabla **no** tiene es `EsPrincipal` ni `Estado`. Ver el
   comentario de `sp_ContactosProveedor_GuardarPrincipal`.

   ------------------------------------------------------------
   UN SOLO ESCRITOR POR ENTIDAD
   ------------------------------------------------------------

   - `Proveedores`  -> `sp_Proveedores_Insertar` / `_Actualizar` /
                       `_CambiarEstado`.
   - `ContactosProveedor` -> los `sp_ContactosProveedor_*` de este
     archivo. El #95 construye la pestaña completa de contactos
     **reusando estos procedimientos**, no escribiendo los suyos.

   ------------------------------------------------------------
   NO HAY BORRADO
   ------------------------------------------------------------

   El criterio 5 habla de eliminar y el criterio 6 **no nombra un
   `sp_Proveedores_Eliminar`**. Misma decisión que el #86 con las
   bodegas: no se implementa el borrado, se desactiva. `_Listar`
   devuelve `TieneCompras` para que la pantalla pueda explicarlo en
   vez de ofrecer un botón que siempre falla.
   ============================================================ */

/* ------------------------------------------------------------
   Los permisos del módulo  (#94, §4)

   Medido: **el módulo `proveedores` no tenía ninguna clave.**
   (Escrito así a propósito: un asterisco después de una barra
   dentro de un comentario abre un comentario anidado y rompe el
   archivo con un `Msg 113` — §11.7 de la guía.)

   Se crean las cuatro **y se asignan**. Una clave sin fila en
   `PermisosXRoles` da 403 hasta al administrador: es el defecto
   del #44 y el criterio T4 de `docs/DUDAS-66-90.md`.

   `semilla.service.ts` siembra el catálogo **sólo cuando la tabla
   está vacía**, así que agregarlas a `catalogo-permisos.ts` no
   alcanza en una base que ya tiene sus permisos.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Nombre, Descripcion, Modulo, Estado)
SELECT c.Nombre, c.Descripcion, 'proveedores', 1
FROM (VALUES
        ('proveedores/consultar',  'Ver el catálogo de proveedores'),
        ('proveedores/registrar',  'Registrar proveedores nuevos'),
        ('proveedores/modificar',  'Modificar los datos de un proveedor'),
        ('proveedores/desactivar', 'Activar y desactivar proveedores')
     ) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

/*
 * La **consulta**, a quien ya consulta inventario: quien mira existencias necesita saber a quién se le
 * compra. Es el mismo reparto que usó el #79 con el catálogo de servicios.
 */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'proveedores/consultar') AS nuevo
WHERE EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr
              INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
              WHERE pr.RolID = r.RolID AND p.Nombre = 'inventario/consultar')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/*
 * **Escribir**, a quien ya administra bodegas (`inventario/bodegas`) más Administrador: es el mismo
 * perfil de trabajo —el encargado de inventario es quien trata con los proveedores—.
 */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos
            WHERE Nombre IN ('proveedores/registrar', 'proveedores/modificar', 'proveedores/desactivar')) AS nuevo
WHERE (r.Nombre = 'Administrador'
       OR EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr
                  INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
                  WHERE pr.RolID = r.RolID AND p.Nombre = 'inventario/bodegas'))
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Proveedores_ValidarIdentificacion  (#94, criterio 3)

   Medido: **`Proveedores.Identificacion` no tiene índice único.**
   El único índice de la tabla es la `PK` sobre `ProveedorID`.

   Así que la unicidad la sostiene la aplicación, igual que en
   clientes (#38) y empleados (#73). Va como procedimiento propio
   —el molde del #73— para que la pantalla pueda avisar **antes**
   de que el usuario termine de llenar el formulario.

   Petición de esquema anotada: índice único sobre
   `Identificacion`. Sin él, dos altas simultáneas pueden crear dos
   proveedores con la misma cédula y ninguna validación lo evita.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Proveedores_ValidarIdentificacion', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Proveedores_ValidarIdentificacion;
GO

CREATE PROCEDURE dbo.sp_Proveedores_ValidarIdentificacion
    @Identificacion VARCHAR(20),
    /** Al editar, el propio proveedor no cuenta como repetido. */
    @ProveedorID    INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @Identificacion = NULLIF(LTRIM(RTRIM(ISNULL(@Identificacion, ''))), '');

    SELECT Disponible = CASE WHEN EXISTS (
                                 SELECT 1 FROM dbo.Proveedores
                                 WHERE Identificacion = @Identificacion
                                   AND (@ProveedorID IS NULL OR ProveedorID <> @ProveedorID))
                             THEN CAST(0 AS BIT) ELSE CAST(1 AS BIT) END;
END;
GO

/* ------------------------------------------------------------
   sp_Proveedores_Listar  (#94, criterios 4 y 5)

   `@ProveedorID` opcional para que el detalle **delegue** en la
   misma lectura en vez de tener su propia consulta que se
   desincronice.

   `@SoloActivos` es lo que el criterio 4 necesita: el catálogo de
   compras no debe ofrecer un proveedor desactivado, pero la lista
   de administración tiene que seguir mostrándolo.

   `TieneCompras` es la cuenta del criterio 5. Hoy da siempre `0`
   —`Compras` está vacía y el módulo es el #97— y **eso es
   correcto**: el día que haya compras funciona sin tocar código.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Proveedores_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Proveedores_Listar;
GO

CREATE PROCEDURE dbo.sp_Proveedores_Listar
    @ProveedorID INT = NULL,
    @SoloActivos BIT = 0
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        p.ProveedorID,
        p.TipoIdentificacion,
        p.Identificacion,
        p.RazonSocial,
        p.Telefono,
        p.Correo,
        p.Direccion,
        p.CondicionesPago,
        p.Estado,
        /* Criterio 5: la pantalla explica por qué no hay borrado en vez de ofrecerlo y fallar. */
        TieneCompras = CASE WHEN EXISTS (SELECT 1 FROM dbo.Compras c WHERE c.ProveedorID = p.ProveedorID)
                            THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END,
        Compras      = (SELECT COUNT(*) FROM dbo.Compras c WHERE c.ProveedorID = p.ProveedorID),
        /*
         * El **contacto principal** del criterio 1 (§2.a). `ContactosProveedor` no tiene `EsPrincipal`,
         * así que «principal» es **el de menor `ContactoProveedorID`**: el primero que se cargó. Es
         * derivable, no destruye nada y el día que llegue la columna es cambiar el `ORDER BY`.
         *
         * `OUTER APPLY` y no `INNER JOIN`: un proveedor sin contacto **tiene que salir igual** en la
         * lista. Con `INNER JOIN` desaparecería sin error (§11.6) y hoy, con la tabla vacía, la lista
         * saldría entera en blanco.
         */
        ContactoPrincipalID       = cp.ContactoProveedorID,
        ContactoPrincipal         = cp.Nombre,
        ContactoPrincipalCargo    = cp.Cargo,
        ContactoPrincipalTelefono = cp.Telefono,
        ContactoPrincipalCorreo   = cp.Correo,
        Contactos = (SELECT COUNT(*) FROM dbo.ContactosProveedor x WHERE x.ProveedorID = p.ProveedorID)
    FROM dbo.Proveedores p
    OUTER APPLY (
        SELECT TOP 1 c.ContactoProveedorID, c.Nombre, c.Cargo, c.Telefono, c.Correo
        FROM dbo.ContactosProveedor c
        WHERE c.ProveedorID = p.ProveedorID
        ORDER BY c.ContactoProveedorID ASC
    ) cp
    WHERE (@ProveedorID IS NULL OR p.ProveedorID = @ProveedorID)
      AND (ISNULL(@SoloActivos, 0) = 0 OR p.Estado = 1)
    ORDER BY p.RazonSocial ASC;
END;
GO

/* ------------------------------------------------------------
   sp_ContactosProveedor_GuardarPrincipal  (#94, criterio 1)

   **El único escritor de `ContactosProveedor`.** El #95 construye
   la pestaña completa de contactos reusando este procedimiento y
   los que agregue en este mismo archivo, no con un `INSERT` propio.

   ------------------------------------------------------------
   «PRINCIPAL» SIN COLUMNA QUE LO DIGA
   ------------------------------------------------------------

   La tabla **no tiene `EsPrincipal`**, así que marcar uno entre
   varios no es representable. La convención, igual que el
   «proveedor sugerido» del #91: **el principal es el de menor
   `ContactoProveedorID`**, el primero que se cargó.

   Por eso este procedimiento **actualiza el que ya está** en vez de
   insertar otro: si insertara, el segundo guardado dejaría al
   primero como principal y el formulario mostraría un dato distinto
   del que se acaba de escribir.

   Con `@Nombre` vacío **borra** el contacto principal, que es la
   forma de «quitar el contacto» sin columna `Estado` — la tabla
   tampoco la tiene, así que no se puede desactivar.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ContactosProveedor_GuardarPrincipal', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ContactosProveedor_GuardarPrincipal;
GO

CREATE PROCEDURE dbo.sp_ContactosProveedor_GuardarPrincipal
    @ProveedorID INT,
    @Nombre      VARCHAR(100) = NULL,
    @Cargo       VARCHAR(50)  = NULL,
    @Telefono    VARCHAR(20)  = NULL,
    @Correo      VARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    /* El patrón anidado: si el llamador ya abrió transacción, ésta se suma y el `COMMIT` es de él. */
    DECLARE @Propia BIT = CASE WHEN @@TRANCOUNT = 0 THEN 1 ELSE 0 END;

    BEGIN TRY
        IF @Propia = 1
        BEGIN
            BEGIN TRANSACTION;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.Proveedores WHERE ProveedorID = @ProveedorID)
        BEGIN
            THROW 51603, 'El proveedor indicado no existe.', 1;
        END

        SET @Nombre   = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');
        SET @Cargo    = NULLIF(LTRIM(RTRIM(ISNULL(@Cargo, ''))), '');
        SET @Telefono = NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), '');
        SET @Correo   = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');

        DECLARE @ContactoID INT =
            (SELECT TOP 1 ContactoProveedorID FROM dbo.ContactosProveedor
             WHERE ProveedorID = @ProveedorID ORDER BY ContactoProveedorID ASC);

        IF @Nombre IS NULL
        BEGIN
            /* Sin nombre no hay contacto: se quita. `Nombre` es `NOT NULL`, así que no hay «vaciarlo». */
            IF @ContactoID IS NOT NULL
            BEGIN
                DELETE FROM dbo.ContactosProveedor WHERE ContactoProveedorID = @ContactoID;
            END
        END
        ELSE IF @ContactoID IS NULL
        BEGIN
            INSERT INTO dbo.ContactosProveedor (ProveedorID, Nombre, Cargo, Telefono, Correo)
            VALUES (@ProveedorID, @Nombre, @Cargo, @Telefono, @Correo);
        END
        ELSE
        BEGIN
            UPDATE dbo.ContactosProveedor
            SET Nombre   = @Nombre,
                Cargo    = @Cargo,
                Telefono = @Telefono,
                Correo   = @Correo
            WHERE ContactoProveedorID = @ContactoID;
        END

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END
    END TRY
    BEGIN CATCH
        /* `ROLLBACK` **sólo si la transacción es de este procedimiento** (§2.a del #88). */
        IF @Propia = 1 AND XACT_STATE() <> 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        /* El `;` de arriba no es decorativo: `THROW` sin argumentos exige que la sentencia anterior esté terminada. */
        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Proveedores_Insertar  (#94, criterios 1, 2, 3 y 6)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Proveedores_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Proveedores_Insertar;
GO

CREATE PROCEDURE dbo.sp_Proveedores_Insertar
    @Identificacion     VARCHAR(20),
    @RazonSocial        VARCHAR(150),
    @TipoIdentificacion VARCHAR(15)  = NULL,
    @Telefono           VARCHAR(20)  = NULL,
    @Correo             VARCHAR(100) = NULL,
    @Direccion          VARCHAR(200) = NULL,
    @CondicionesPago    VARCHAR(100) = NULL,
    @Estado             BIT          = 1,
    /* El contacto principal del criterio 1: se escribe en la **misma transacción** que el proveedor. */
    @ContactoNombre     VARCHAR(100) = NULL,
    @ContactoCargo      VARCHAR(50)  = NULL,
    @ContactoTelefono   VARCHAR(20)  = NULL,
    @ContactoCorreo     VARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Propia BIT = CASE WHEN @@TRANCOUNT = 0 THEN 1 ELSE 0 END;

    BEGIN TRY
        IF @Propia = 1
        BEGIN
            BEGIN TRANSACTION;
        END

        SET @Identificacion     = NULLIF(LTRIM(RTRIM(ISNULL(@Identificacion, ''))), '');
        SET @RazonSocial        = NULLIF(LTRIM(RTRIM(ISNULL(@RazonSocial, ''))), '');
        SET @TipoIdentificacion = NULLIF(LTRIM(RTRIM(ISNULL(@TipoIdentificacion, ''))), '');
        SET @Telefono           = NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), '');
        SET @Correo             = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');
        SET @Direccion          = NULLIF(LTRIM(RTRIM(ISNULL(@Direccion, ''))), '');
        SET @CondicionesPago    = NULLIF(LTRIM(RTRIM(ISNULL(@CondicionesPago, ''))), '');

        /*
         * Criterio 2, con el literal exacto. La regla es **de aplicación además del DTO**: un `curl` no
         * pasa por el DTO, y las dos columnas son `NOT NULL` — sin esto el usuario vería un 500.
         */
        IF @Identificacion IS NULL OR @RazonSocial IS NULL
        BEGIN
            THROW 51601, 'Debe completar los campos obligatorios.', 1;
        END

        /*
         * Criterio 3. **409 y no 400** (§4.3): el dato puede estar bien escrito; lo que pasa es que ya
         * existe. Y se valida acá porque **no hay índice único** que lo impida.
         */
        IF EXISTS (SELECT 1 FROM dbo.Proveedores WHERE Identificacion = @Identificacion)
        BEGIN
            THROW 51602, 'Ya existe un proveedor con esa identificación.', 1;
        END

        INSERT INTO dbo.Proveedores
            (TipoIdentificacion, Identificacion, RazonSocial, Telefono, Correo, Direccion, CondicionesPago, Estado)
        VALUES
            (@TipoIdentificacion, @Identificacion, @RazonSocial, @Telefono, @Correo, @Direccion, @CondicionesPago, ISNULL(@Estado, 1));

        DECLARE @ProveedorID INT = SCOPE_IDENTITY();

        /*
         * **Delega**: `ContactosProveedor` tiene un solo escritor. Y va dentro de la transacción, así
         * que un contacto mal formado no deja el proveedor a medias.
         */
        EXEC dbo.sp_ContactosProveedor_GuardarPrincipal
                @ProveedorID = @ProveedorID,
                @Nombre      = @ContactoNombre,
                @Cargo       = @ContactoCargo,
                @Telefono    = @ContactoTelefono,
                @Correo      = @ContactoCorreo;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        EXEC dbo.sp_Proveedores_Listar @ProveedorID = @ProveedorID;
    END TRY
    BEGIN CATCH
        IF @Propia = 1 AND XACT_STATE() <> 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        /* El `;` de arriba no es decorativo: `THROW` sin argumentos exige que la sentencia anterior esté terminada. */
        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Proveedores_Actualizar  (#94, criterios 1, 2, 3 y 6)

   **No cambia el estado**: para eso está `_CambiarEstado`. Son dos
   hechos distintos y mezclarlos hace que una edición de teléfono
   pueda desactivar un proveedor sin que nadie lo haya pedido.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Proveedores_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Proveedores_Actualizar;
GO

CREATE PROCEDURE dbo.sp_Proveedores_Actualizar
    @ProveedorID        INT,
    @Identificacion     VARCHAR(20),
    @RazonSocial        VARCHAR(150),
    @TipoIdentificacion VARCHAR(15)  = NULL,
    @Telefono           VARCHAR(20)  = NULL,
    @Correo             VARCHAR(100) = NULL,
    @Direccion          VARCHAR(200) = NULL,
    @CondicionesPago    VARCHAR(100) = NULL,
    @ContactoNombre     VARCHAR(100) = NULL,
    @ContactoCargo      VARCHAR(50)  = NULL,
    @ContactoTelefono   VARCHAR(20)  = NULL,
    @ContactoCorreo     VARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Propia BIT = CASE WHEN @@TRANCOUNT = 0 THEN 1 ELSE 0 END;

    BEGIN TRY
        IF @Propia = 1
        BEGIN
            BEGIN TRANSACTION;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.Proveedores WHERE ProveedorID = @ProveedorID)
        BEGIN
            THROW 51603, 'El proveedor indicado no existe.', 1;
        END

        SET @Identificacion     = NULLIF(LTRIM(RTRIM(ISNULL(@Identificacion, ''))), '');
        SET @RazonSocial        = NULLIF(LTRIM(RTRIM(ISNULL(@RazonSocial, ''))), '');
        SET @TipoIdentificacion = NULLIF(LTRIM(RTRIM(ISNULL(@TipoIdentificacion, ''))), '');
        SET @Telefono           = NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), '');
        SET @Correo             = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');
        SET @Direccion          = NULLIF(LTRIM(RTRIM(ISNULL(@Direccion, ''))), '');
        SET @CondicionesPago    = NULLIF(LTRIM(RTRIM(ISNULL(@CondicionesPago, ''))), '');

        IF @Identificacion IS NULL OR @RazonSocial IS NULL
        BEGIN
            THROW 51601, 'Debe completar los campos obligatorios.', 1;
        END

        /* El propio proveedor no cuenta como repetido: editar sin tocar la cédula tiene que pasar. */
        IF EXISTS (SELECT 1 FROM dbo.Proveedores
                   WHERE Identificacion = @Identificacion AND ProveedorID <> @ProveedorID)
        BEGIN
            THROW 51602, 'Ya existe un proveedor con esa identificación.', 1;
        END

        UPDATE dbo.Proveedores
        SET TipoIdentificacion = @TipoIdentificacion,
            Identificacion     = @Identificacion,
            RazonSocial        = @RazonSocial,
            Telefono           = @Telefono,
            Correo             = @Correo,
            Direccion          = @Direccion,
            CondicionesPago    = @CondicionesPago
        WHERE ProveedorID = @ProveedorID;

        EXEC dbo.sp_ContactosProveedor_GuardarPrincipal
                @ProveedorID = @ProveedorID,
                @Nombre      = @ContactoNombre,
                @Cargo       = @ContactoCargo,
                @Telefono    = @ContactoTelefono,
                @Correo      = @ContactoCorreo;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        EXEC dbo.sp_Proveedores_Listar @ProveedorID = @ProveedorID;
    END TRY
    BEGIN CATCH
        IF @Propia = 1 AND XACT_STATE() <> 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        /* El `;` de arriba no es decorativo: `THROW` sin argumentos exige que la sentencia anterior esté terminada. */
        THROW;
    END CATCH
END;
GO

/* ------------------------------------------------------------
   sp_Proveedores_CambiarEstado  (#94, criterios 4 y 6)

   **Desactivar, no borrar.** El historial se conserva entero: la
   fila no se toca más que en `Estado`, y las compras que lo
   referencian siguen apuntando al mismo `ProveedorID`.

   **No valida que no tenga compras**, y es deliberado: un proveedor
   con compras es justamente el que hay que poder desactivar cuando
   se deja de trabajar con él. Lo que el criterio 5 impide es
   **eliminarlo**, y el borrado no existe.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Proveedores_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Proveedores_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_Proveedores_CambiarEstado
    @ProveedorID INT,
    @Estado      BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Proveedores WHERE ProveedorID = @ProveedorID)
    BEGIN
        THROW 51603, 'El proveedor indicado no existe.', 1;
    END

    UPDATE dbo.Proveedores
    SET Estado = ISNULL(@Estado, 1)
    WHERE ProveedorID = @ProveedorID;

    EXEC dbo.sp_Proveedores_Listar @ProveedorID = @ProveedorID;
END;
GO
