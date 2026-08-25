/* QUOTED_IDENTIFIER ON: hosting tiene indices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesion ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con indice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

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
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'proveedores', 1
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
        p.TipoIdentificacionID,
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
    /*
     * FK contra `TiposIdentificaciones` (#198, mergeado a `main` después de escrito este módulo):
     * reemplazó `TipoIdentificacion VARCHAR(15)`, `NOT NULL`. Mismo gap y mismo fix ya aplicado a
     * Empleados — ver docs/DUDAS-121-136.md.
     */
    @TipoIdentificacionID INT,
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
        SET @Telefono           = NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), '');
        SET @Correo             = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');
        SET @Direccion          = NULLIF(LTRIM(RTRIM(ISNULL(@Direccion, ''))), '');
        SET @CondicionesPago    = NULLIF(LTRIM(RTRIM(ISNULL(@CondicionesPago, ''))), '');

        /*
         * Criterio 2, con el literal exacto. La regla es **de aplicación además del DTO**: un `curl` no
         * pasa por el DTO, y las columnas son `NOT NULL` — sin esto el usuario vería un 500.
         */
        IF @Identificacion IS NULL OR @RazonSocial IS NULL OR @TipoIdentificacionID IS NULL
        BEGIN
            THROW 51601, 'Debe completar los campos obligatorios.', 1;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.TiposIdentificaciones WHERE TipoIdentificacionID = @TipoIdentificacionID)
        BEGIN
            THROW 51615, 'El tipo de identificación indicado no existe.', 1;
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
            (TipoIdentificacionID, Identificacion, RazonSocial, Telefono, Correo, Direccion, CondicionesPago, Estado)
        VALUES
            (@TipoIdentificacionID, @Identificacion, @RazonSocial, @Telefono, @Correo, @Direccion, @CondicionesPago, ISNULL(@Estado, 1));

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
    /* FK NOT NULL contra `TiposIdentificaciones` (#198) — ver `sp_Proveedores_Insertar`. */
    @TipoIdentificacionID INT,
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
        SET @Telefono           = NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), '');
        SET @Correo             = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');
        SET @Direccion          = NULLIF(LTRIM(RTRIM(ISNULL(@Direccion, ''))), '');
        SET @CondicionesPago    = NULLIF(LTRIM(RTRIM(ISNULL(@CondicionesPago, ''))), '');

        IF @Identificacion IS NULL OR @RazonSocial IS NULL OR @TipoIdentificacionID IS NULL
        BEGIN
            THROW 51601, 'Debe completar los campos obligatorios.', 1;
        END

        IF NOT EXISTS (SELECT 1 FROM dbo.TiposIdentificaciones WHERE TipoIdentificacionID = @TipoIdentificacionID)
        BEGIN
            THROW 51615, 'El tipo de identificación indicado no existe.', 1;
        END

        /* El propio proveedor no cuenta como repetido: editar sin tocar la cédula tiene que pasar. */
        IF EXISTS (SELECT 1 FROM dbo.Proveedores
                   WHERE Identificacion = @Identificacion AND ProveedorID <> @ProveedorID)
        BEGIN
            THROW 51602, 'Ya existe un proveedor con esa identificación.', 1;
        END

        UPDATE dbo.Proveedores
        SET TipoIdentificacionID = @TipoIdentificacionID,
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

/* ============================================================
   #95 — Productos suministrados y contactos del proveedor
   ============================================================

   Las dos pestañas del detalle del proveedor.

   **Las dos se pudieron construir.** El documento del #95 §2.a da la
   mitad de contactos por bloqueada porque «la tabla no existe»;
   `ContactosProveedor` **sí existe** —ver el encabezado de este
   archivo—, con el nombre singular que el propio criterio 2 usa.

   `ProductosXProveedores(ProductoID, ProveedorID, PrecioCompra)` con
   `PK (ProductoID, ProveedorID)`: el criterio 3 lo garantiza la base y
   lo que falta es **traducir el error** para que salga como el literal
   del criterio y no como un 500 de violación de clave. Es lo mismo que
   el #83 resolvió con `ProductosXVehiculosCompatibles`.
   ============================================================ */

/* ------------------------------------------------------------
   sp_ProductosXProveedores_ListarPorProveedor  (#95, criterio 1)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ProductosXProveedores_ListarPorProveedor', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ProductosXProveedores_ListarPorProveedor;
GO

CREATE PROCEDURE dbo.sp_ProductosXProveedores_ListarPorProveedor
    @ProveedorID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        pv.ProductoID,
        pv.ProveedorID,
        pv.PrecioCompra,
        Producto      = p.Nombre,
        CodigoInterno = p.CodigoInterno,
        PrecioVenta   = p.PrecioVenta,
        Activo        = p.Estado
    FROM dbo.ProductosXProveedores pv
    INNER JOIN dbo.Productos p ON p.ProductoID = pv.ProductoID
    WHERE pv.ProveedorID = @ProveedorID
    ORDER BY p.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_ProductosXProveedores_Asignar  (#95, criterios 1, 3 y 6)

   **Rechaza el duplicado, no lo corrige.** El criterio 3 pide
   rechazar, así que este procedimiento no hace `MERGE`: si el
   producto ya está asociado, lanza el literal.

   Corregir el precio es **otra operación**
   —`_ActualizarPrecio`—, y son dos a propósito (§2.b): el precio de
   compra cambia todo el tiempo y obligar a borrar y volver a crear
   para corregirlo perdería la asociación por el camino. Es un
   procedimiento más de los que el criterio 6 nombra.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ProductosXProveedores_Asignar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ProductosXProveedores_Asignar;
GO

CREATE PROCEDURE dbo.sp_ProductosXProveedores_Asignar
    @ProveedorID  INT,
    @ProductoID   INT,
    @PrecioCompra DECIMAL(12, 2)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Proveedores WHERE ProveedorID = @ProveedorID)
    BEGIN
        THROW 51603, 'El proveedor indicado no existe.', 1;
    END

    /*
     * Se valida **antes** de insertar: sin esto la `FK` daría un 547 que el usuario ve como un 500.
     * Es la trampa de §11.6 —el id inexistente que desaparece sin error— vista del otro lado.
     */
    IF NOT EXISTS (SELECT 1 FROM dbo.Productos WHERE ProductoID = @ProductoID)
    BEGIN
        THROW 51613, 'El producto indicado no existe.', 1;
    END

    IF ISNULL(@PrecioCompra, -1) < 0
    BEGIN
        THROW 51614, 'El costo de referencia no puede ser negativo.', 1;
    END

    /* Criterio 3. **409**: el dato está bien; lo que pasa es que ya existe (§4.3). */
    IF EXISTS (SELECT 1 FROM dbo.ProductosXProveedores WHERE ProveedorID = @ProveedorID AND ProductoID = @ProductoID)
    BEGIN
        THROW 51611, 'El producto ya está asociado a este proveedor.', 1;
    END

    INSERT INTO dbo.ProductosXProveedores (ProductoID, ProveedorID, PrecioCompra)
    VALUES (@ProductoID, @ProveedorID, @PrecioCompra);

    EXEC dbo.sp_ProductosXProveedores_ListarPorProveedor @ProveedorID = @ProveedorID;
END;
GO

/* ------------------------------------------------------------
   sp_ProductosXProveedores_ActualizarPrecio  (#95, §2.b)

   El procedimiento que el criterio 6 **no nombra** y que hace falta:
   el costo de referencia cambia, y sin esto la única forma de
   corregirlo sería borrar la asociación y volver a crearla.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ProductosXProveedores_ActualizarPrecio', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ProductosXProveedores_ActualizarPrecio;
GO

CREATE PROCEDURE dbo.sp_ProductosXProveedores_ActualizarPrecio
    @ProveedorID  INT,
    @ProductoID   INT,
    @PrecioCompra DECIMAL(12, 2)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF ISNULL(@PrecioCompra, -1) < 0
    BEGIN
        THROW 51614, 'El costo de referencia no puede ser negativo.', 1;
    END

    IF NOT EXISTS (SELECT 1 FROM dbo.ProductosXProveedores WHERE ProveedorID = @ProveedorID AND ProductoID = @ProductoID)
    BEGIN
        THROW 51612, 'El producto no está asociado a este proveedor.', 1;
    END

    UPDATE dbo.ProductosXProveedores
    SET PrecioCompra = @PrecioCompra
    WHERE ProveedorID = @ProveedorID AND ProductoID = @ProductoID;

    EXEC dbo.sp_ProductosXProveedores_ListarPorProveedor @ProveedorID = @ProveedorID;
END;
GO

/* ------------------------------------------------------------
   sp_ProductosXProveedores_Eliminar  (#95, criterio 5)

   **Las dos claves**, porque la tabla no tiene id propio — igual
   que el `_Eliminar` del #83.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ProductosXProveedores_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ProductosXProveedores_Eliminar;
GO

CREATE PROCEDURE dbo.sp_ProductosXProveedores_Eliminar
    @ProveedorID INT,
    @ProductoID  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.ProductosXProveedores WHERE ProveedorID = @ProveedorID AND ProductoID = @ProductoID)
    BEGIN
        THROW 51612, 'El producto no está asociado a este proveedor.', 1;
    END

    DELETE FROM dbo.ProductosXProveedores
    WHERE ProveedorID = @ProveedorID AND ProductoID = @ProductoID;

    EXEC dbo.sp_ProductosXProveedores_ListarPorProveedor @ProveedorID = @ProveedorID;
END;
GO

/* ------------------------------------------------------------
   sp_ContactosProveedor_ListarPorProveedor  (#95, criterio 2)

   **El primero es el principal** (§ el comentario de
   `sp_ContactosProveedor_GuardarPrincipal`): la tabla no tiene
   `EsPrincipal`, así que el orden por id **es** la jerarquía y no un
   detalle de presentación. Por eso el `ORDER BY` no se cambia sin
   pensarlo.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ContactosProveedor_ListarPorProveedor', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ContactosProveedor_ListarPorProveedor;
GO

CREATE PROCEDURE dbo.sp_ContactosProveedor_ListarPorProveedor
    @ProveedorID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        c.ContactoProveedorID,
        c.ProveedorID,
        c.Nombre,
        c.Cargo,
        c.Telefono,
        c.Correo,
        /* Derivado, no almacenado: el de menor id. Con `EsPrincipal` esto sería la columna. */
        EsPrincipal = CASE WHEN c.ContactoProveedorID = (
                               SELECT MIN(x.ContactoProveedorID) FROM dbo.ContactosProveedor x
                               WHERE x.ProveedorID = @ProveedorID)
                           THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END
    FROM dbo.ContactosProveedor c
    WHERE c.ProveedorID = @ProveedorID
    ORDER BY c.ContactoProveedorID ASC;
END;
GO

/* ------------------------------------------------------------
   sp_ContactosProveedor_Insertar  (#95, criterios 2 y 6)

   Se suma a `sp_ContactosProveedor_GuardarPrincipal` del #94: los
   dos viven en este archivo y **son los únicos que escriben
   `ContactosProveedor`**.

   La diferencia entre los dos no es caprichosa: el del #94 mantiene
   **el principal** —actualiza el que ya está, para que el formulario
   del proveedor no cree uno nuevo en cada guardado— y éste **agrega**
   contactos adicionales desde la pestaña del #95.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ContactosProveedor_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ContactosProveedor_Insertar;
GO

CREATE PROCEDURE dbo.sp_ContactosProveedor_Insertar
    @ProveedorID INT,
    @Nombre      VARCHAR(100),
    @Cargo       VARCHAR(50)  = NULL,
    @Telefono    VARCHAR(20)  = NULL,
    @Correo      VARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Proveedores WHERE ProveedorID = @ProveedorID)
    BEGIN
        THROW 51603, 'El proveedor indicado no existe.', 1;
    END

    SET @Nombre   = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');
    SET @Cargo    = NULLIF(LTRIM(RTRIM(ISNULL(@Cargo, ''))), '');
    SET @Telefono = NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), '');
    SET @Correo   = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');

    /* `Nombre` es `NOT NULL`: sin esto el usuario vería un 515 en vez de un mensaje. */
    IF @Nombre IS NULL
    BEGIN
        THROW 51621, 'Debe indicar el nombre del contacto.', 1;
    END

    INSERT INTO dbo.ContactosProveedor (ProveedorID, Nombre, Cargo, Telefono, Correo)
    VALUES (@ProveedorID, @Nombre, @Cargo, @Telefono, @Correo);

    EXEC dbo.sp_ContactosProveedor_ListarPorProveedor @ProveedorID = @ProveedorID;
END;
GO

/* ------------------------------------------------------------
   sp_ContactosProveedor_Actualizar  (#95, criterio 2)
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ContactosProveedor_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ContactosProveedor_Actualizar;
GO

CREATE PROCEDURE dbo.sp_ContactosProveedor_Actualizar
    @ContactoProveedorID INT,
    @Nombre              VARCHAR(100),
    @Cargo               VARCHAR(50)  = NULL,
    @Telefono            VARCHAR(20)  = NULL,
    @Correo              VARCHAR(100) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @ProveedorID INT =
        (SELECT ProveedorID FROM dbo.ContactosProveedor WHERE ContactoProveedorID = @ContactoProveedorID);

    IF @ProveedorID IS NULL
    BEGIN
        THROW 51622, 'El contacto indicado no existe.', 1;
    END

    SET @Nombre   = NULLIF(LTRIM(RTRIM(ISNULL(@Nombre, ''))), '');
    SET @Cargo    = NULLIF(LTRIM(RTRIM(ISNULL(@Cargo, ''))), '');
    SET @Telefono = NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), '');
    SET @Correo   = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');

    IF @Nombre IS NULL
    BEGIN
        THROW 51621, 'Debe indicar el nombre del contacto.', 1;
    END

    UPDATE dbo.ContactosProveedor
    SET Nombre = @Nombre, Cargo = @Cargo, Telefono = @Telefono, Correo = @Correo
    WHERE ContactoProveedorID = @ContactoProveedorID;

    EXEC dbo.sp_ContactosProveedor_ListarPorProveedor @ProveedorID = @ProveedorID;
END;
GO

/* ------------------------------------------------------------
   sp_ContactosProveedor_Eliminar  (#95, criterio 5)

   **Borra de verdad**, y no queda otra: la tabla **no tiene columna
   `Estado`**, así que no se puede desactivar un contacto. Está
   anotado como petición de esquema. Por eso la pantalla pide
   confirmación (criterio 5) — acá sí se pierde información.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_ContactosProveedor_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_ContactosProveedor_Eliminar;
GO

CREATE PROCEDURE dbo.sp_ContactosProveedor_Eliminar
    @ContactoProveedorID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @ProveedorID INT =
        (SELECT ProveedorID FROM dbo.ContactosProveedor WHERE ContactoProveedorID = @ContactoProveedorID);

    IF @ProveedorID IS NULL
    BEGIN
        THROW 51622, 'El contacto indicado no existe.', 1;
    END

    DELETE FROM dbo.ContactosProveedor WHERE ContactoProveedorID = @ContactoProveedorID;

    EXEC dbo.sp_ContactosProveedor_ListarPorProveedor @ProveedorID = @ProveedorID;
END;
GO

/* ============================================================
   #96 — Compras y saldos del proveedor
   ============================================================

   El espejo del #43: allá el historial de un cliente, acá el de un
   proveedor. Dos lecturas, ninguna escritura.

   ------------------------------------------------------------
   EL CRITERIO 4 NO SE PUEDE CUMPLIR CON EL ESQUEMA DE HOY
   ------------------------------------------------------------

   *«Cuando una compra está vencida según sus condiciones de pago,
   el sistema debe destacarla visualmente.»*

   Medido: **`Compras` no tiene fecha de vencimiento** y
   `Proveedores.CondicionesPago` es **`varchar(100)` libre**. Adentro
   va a haber «Crédito 30 días», «30 días», «Contado», «15/30» y lo
   que a cada quien se le ocurra.

   Sacar un plazo de ese texto es adivinar, y adivinar acá significa
   **marcar como vencida una compra que no lo está, delante de un
   proveedor**. Así que no se marca.

   Lo que sí se hace, que es la recomendación de §2.a: las compras con
   saldo salen **ordenadas por fecha ascendente** —lo más viejo
   primero, que es lo que en la práctica se paga antes— y se devuelve
   `DiasDesdeLaCompra` para que la pantalla dé contexto **sin afirmar**
   que algo venció.

   Petición de esquema: `Compras.FechaVencimiento date NULL`. El plazo
   se fija **al comprar**; una compra no debería depender de que nadie
   edite después el texto del proveedor. Con la columna, el criterio 4
   es `FechaVencimiento < hoy AND SaldoPendiente > 0`.

   `FechaVencimiento` sería **`date`**, así que cuando llegue **no se
   convierte de zona**: convertirla corre la fecha un día (§11.3).
   ============================================================ */

/* ------------------------------------------------------------
   sp_Proveedores_ListarCompras  (#96, criterios 1, 3 y 6)

   `LEFT JOIN` contra `EstadosCompras`, con un matiz que el documento
   del #96 §2.b no tiene: **el caso que teme no puede ocurrir.**

   El documento supone que, con `EstadosCompras` vacía, las compras
   quedarían apuntando a nada y un `INNER JOIN` las escondería. Medido:
   `Compras.EstadoCompraID` es `NOT NULL` y tiene `FK_Compras_Estado`
   contra `EstadosCompras`, así que **no existe compra sin estado
   válido** — no se puede insertar una.

   El `LEFT JOIN` se deja igual, y no por costumbre: si algún día se
   quita la `FK` o se siembra en otro orden, el `INNER JOIN` haría
   desaparecer filas **sin error** en una pantalla de saldos, que es el
   defecto más silencioso posible — falta plata y nadie ve por qué
   (§11.6). El costo de la defensa es cero; el de equivocarse, no.

   Paginación en SQL, no en el navegador: `Compras` es de las tablas
   que más van a crecer.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Proveedores_ListarCompras', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Proveedores_ListarCompras;
GO

CREATE PROCEDURE dbo.sp_Proveedores_ListarCompras
    @ProveedorID    INT,
    @EstadoCompraID INT = NULL,
    /** Días **del taller**, no instantes: el borde se traduce acá (§11.3). */
    @Desde          DATETIME2 = NULL,
    @Hasta          DATETIME2 = NULL,
    @SoloConSaldo   BIT = 0,
    @Pagina         INT = 1,
    @TamanioPagina  INT = 25
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Proveedores WHERE ProveedorID = @ProveedorID)
    BEGIN
        THROW 51603, 'El proveedor indicado no existe.', 1;
    END

    DECLARE @DesdeUtc DATETIME2 = CASE WHEN @Desde IS NULL THEN NULL
                                       ELSE CAST(CAST(CAST(@Desde AS DATE) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    /* `Hasta` inclusivo, con la convención del #64, #72, #87 y #92. */
    DECLARE @HastaUtc DATETIME2 = CASE WHEN @Hasta IS NULL THEN NULL
                                       ELSE CAST(CAST(DATEADD(DAY, 1, CAST(@Hasta AS DATE)) AS DATETIME2)
                                                 AT TIME ZONE 'Central America Standard Time'
                                                 AT TIME ZONE 'UTC' AS DATETIME2) END;

    DECLARE @Pag INT = CASE WHEN ISNULL(@Pagina, 1) < 1 THEN 1 ELSE @Pagina END;
    DECLARE @Tam INT = CASE WHEN ISNULL(@TamanioPagina, 25) < 1 THEN 25 ELSE @TamanioPagina END;

    DECLARE @Filtradas TABLE (CompraID INT PRIMARY KEY);

    INSERT INTO @Filtradas (CompraID)
    SELECT c.CompraID
    FROM dbo.Compras c
    WHERE c.ProveedorID = @ProveedorID
      AND (@EstadoCompraID IS NULL OR c.EstadoCompraID = @EstadoCompraID)
      AND (@DesdeUtc IS NULL OR c.Fecha >= @DesdeUtc)
      AND (@HastaUtc IS NULL OR c.Fecha <  @HastaUtc)
      AND (ISNULL(@SoloConSaldo, 0) = 0 OR ISNULL(c.SaldoPendiente, 0) > 0);

    DECLARE @Total INT = (SELECT COUNT(*) FROM @Filtradas);

    /*
     * Una sola fila con el detalle en JSON, por lo mismo que el kardex del #92: el driver entrega sólo
     * el primer recordset (§5.5), y el total de la paginación tiene que viajar con la página aunque la
     * página venga vacía.
     */
    SELECT
        Total   = @Total,
        Pagina  = @Pag,
        TamanioPagina = @Tam,
        Compras = ISNULL((
            SELECT
                c.CompraID,
                c.CodigoCompra,
                c.NumFacturaProveedor,
                c.Fecha,
                c.Subtotal,
                c.Impuestos,
                c.Descuentos,
                c.Total,
                c.SaldoPendiente,
                c.EstadoCompraID,
                /* `LEFT JOIN`: sin estado sembrado sale `NULL` y la pantalla muestra un guion. */
                Estado = e.Nombre,
                /*
                 * **Contexto, no veredicto.** No dice «vencida» —no hay con qué saberlo— pero deja que
                 * la pantalla muestre la antigüedad de la deuda, que es lo que se mira al priorizar.
                 */
                DiasDesdeLaCompra = DATEDIFF(DAY, c.Fecha, SYSUTCDATETIME())
            FROM dbo.Compras c
            INNER JOIN @Filtradas f ON f.CompraID = c.CompraID
            LEFT  JOIN dbo.EstadosCompras e ON e.EstadoCompraID = c.EstadoCompraID
            /* Lo más viejo primero: es lo que se paga antes (§2.a). */
            ORDER BY c.Fecha ASC, c.CompraID ASC
            OFFSET ((@Pag - 1) * @Tam) ROWS FETCH NEXT @Tam ROWS ONLY
            FOR JSON PATH
        ), '[]');
END;
GO

/* ------------------------------------------------------------
   sp_Proveedores_ObtenerSaldos  (#96, criterios 2 y 6)

   **El total y el detalle en la misma llamada** (§2.c). Ya pasó tres
   veces en este proyecto que el mismo número se sume en dos lugares y
   dé distinto (#43, #47, #72).

   Y el total **no se puede calcular en el front**: con paginación,
   sumaría la página y no la deuda.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Proveedores_ObtenerSaldos', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Proveedores_ObtenerSaldos;
GO

CREATE PROCEDURE dbo.sp_Proveedores_ObtenerSaldos
    @ProveedorID INT
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.Proveedores WHERE ProveedorID = @ProveedorID)
    BEGIN
        THROW 51603, 'El proveedor indicado no existe.', 1;
    END

    SELECT
        TotalAdeudado = ISNULL((SELECT SUM(c.SaldoPendiente) FROM dbo.Compras c
                                WHERE c.ProveedorID = @ProveedorID AND ISNULL(c.SaldoPendiente, 0) > 0), 0),
        ComprasConSaldo = (SELECT COUNT(*) FROM dbo.Compras c
                           WHERE c.ProveedorID = @ProveedorID AND ISNULL(c.SaldoPendiente, 0) > 0),
        /*
         * `CondicionesPago` viaja **como texto tal cual**, sin interpretar. La pantalla lo muestra
         * para que quien mire el saldo tenga el plazo a la vista y decida; el sistema no lo lee.
         */
        CondicionesPago = (SELECT p.CondicionesPago FROM dbo.Proveedores p WHERE p.ProveedorID = @ProveedorID),
        Detalle = ISNULL((
            SELECT
                c.CompraID,
                c.CodigoCompra,
                c.NumFacturaProveedor,
                c.Fecha,
                c.Subtotal,
                c.Impuestos,
                c.Descuentos,
                c.Total,
                c.SaldoPendiente,
                c.EstadoCompraID,
                Estado = e.Nombre,
                DiasDesdeLaCompra = DATEDIFF(DAY, c.Fecha, SYSUTCDATETIME())
            FROM dbo.Compras c
            LEFT JOIN dbo.EstadosCompras e ON e.EstadoCompraID = c.EstadoCompraID
            WHERE c.ProveedorID = @ProveedorID
              AND ISNULL(c.SaldoPendiente, 0) > 0
            ORDER BY c.Fecha ASC, c.CompraID ASC
            FOR JSON PATH
        ), '[]');
END;
GO
