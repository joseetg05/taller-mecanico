/* ============================================================
   CRUD + STORED PROCEDURES: CategoriasServicios
   ============================================================

   Rango de códigos de error: **`516xx`**
   (el #73 tomó `511xx`, el #76 `512xx`, el #79/`#78` `513xx`,
   el catálogo de productos `514xx`, los puestos `512xx`).

   Este archivo extiende `sql/procedimientos/servicios.sql`.
   Ejecutar DESPUÉS de `01_TallerMecanico_Schema.sql` y de
   `sql/procedimientos/servicios.sql`.

   ------------------------------------------------------------
   NOTA SOBRE LA TABLA
   ------------------------------------------------------------

   `CategoriasServicios` **no tiene columna `Descripcion`**. El
   ticket pide "nombre, descripción y estado", pero el DDL solo
   tiene `Nombre` y `Estado`. La base manda: no se modifica el
   esquema. El API no expone campo de descripción que no existe.
   ============================================================ */

USE tiusr23pl_TallerMecanicoDB;
GO

/* ------------------------------------------------------------
   Permiso del catálogo de categorías

   `servicios/categorias/modificar` — alta, edición, cambio de
   estado y eliminación de categorías de servicios.

   Se asigna a Administrador, que ya tiene `servicios/modificar`.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT
    UPPER(REPLACE(REPLACE('servicios/categorias/modificar', '/', '_'), '-', '_')),
    'servicios/categorias/modificar',
    'Administrar categorías de servicios',
    'servicios',
    1
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = 'servicios/categorias/modificar');
GO

INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (
    SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'servicios/categorias/modificar'
) AS nuevo
WHERE r.Nombre = 'Administrador'
  AND NOT EXISTS (
      SELECT 1 FROM dbo.PermisosXRoles pr
      WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID
  );
GO

/* ============================================================
   SP: LISTAR
   ============================================================ */
IF OBJECT_ID('dbo.sp_CategoriasServicios_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasServicios_Listar;
GO

CREATE PROCEDURE dbo.sp_CategoriasServicios_Listar
    @CategoriaServicioID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        CS.CategoriaServicioID AS ID,
        CS.Nombre,
        CS.Estado,
        /* Cuántos servicios usan esta categoría: útil para decidir
           si se puede eliminar o solo desactivar. */
        ServiciosAsociados = (
            SELECT COUNT(*) FROM dbo.Servicios s
            WHERE s.CategoriaServicioID = CS.CategoriaServicioID
        )
    FROM dbo.CategoriasServicios CS
    WHERE @CategoriaServicioID IS NULL OR CS.CategoriaServicioID = @CategoriaServicioID
    ORDER BY CS.Nombre;
END;
GO

/* ============================================================
   SP: VALIDAR
   ============================================================ */
IF OBJECT_ID('dbo.sp_CategoriasServicios_Validar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasServicios_Validar;
GO

CREATE PROCEDURE dbo.sp_CategoriasServicios_Validar
    @Nombre VARCHAR(100),
    @CategoriaServicioID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @Nombre = TRIM(ISNULL(@Nombre, ''));

    IF @Nombre = ''
    BEGIN
        ;THROW 51601, 'Debe ingresar el nombre de la categoría.', 1;
    END

    IF LEN(@Nombre) > 100
    BEGIN
        ;THROW 51601, 'El nombre es demasiado grande (máximo 100 caracteres).', 1;
    END

    IF @Nombre LIKE '%  %'
    BEGIN
        ;THROW 51601, 'El nombre no debe contener espacios dobles.', 1;
    END

    IF EXISTS (
        SELECT 1
        FROM dbo.CategoriasServicios
        WHERE Nombre COLLATE Latin1_General_CI_AI = @Nombre COLLATE Latin1_General_CI_AI
          AND (@CategoriaServicioID IS NULL OR CategoriaServicioID <> @CategoriaServicioID)
    )
    BEGIN
        ;THROW 51602, 'Ya existe una categoría con ese nombre.', 1;
    END
END;
GO

/* ============================================================
   SP: INSERTAR
   ============================================================ */
IF OBJECT_ID('dbo.sp_CategoriasServicios_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasServicios_Insertar;
GO

CREATE PROCEDURE dbo.sp_CategoriasServicios_Insertar
    @Nombre VARCHAR(100),
    @Estado BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @Estado IS NULL
    BEGIN
        ;THROW 51610, 'El estado no puede ser nulo.', 1;
    END

    EXEC dbo.sp_CategoriasServicios_Validar @Nombre, NULL;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.CategoriasServicios (Nombre, Estado)
        VALUES (TRIM(@Nombre), @Estado);

        DECLARE @NuevoID INT = CONVERT(INT, SCOPE_IDENTITY());

        COMMIT TRANSACTION;

        EXEC dbo.sp_CategoriasServicios_Listar @CategoriaServicioID = @NuevoID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        ;THROW;
    END CATCH
END;
GO

/* ============================================================
   SP: ACTUALIZAR
   ============================================================ */
IF OBJECT_ID('dbo.sp_CategoriasServicios_Actualizar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasServicios_Actualizar;
GO

CREATE PROCEDURE dbo.sp_CategoriasServicios_Actualizar
    @CategoriaServicioID INT,
    @Nombre VARCHAR(100),
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasServicios WHERE CategoriaServicioID = @CategoriaServicioID)
    BEGIN
        ;THROW 51603, 'La categoría no existe.', 1;
    END

    IF @Estado IS NULL
    BEGIN
        ;THROW 51610, 'El estado no puede ser nulo.', 1;
    END

    EXEC dbo.sp_CategoriasServicios_Validar @Nombre, @CategoriaServicioID;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.CategoriasServicios
            WHERE CategoriaServicioID = @CategoriaServicioID
              AND Nombre = TRIM(@Nombre)
              AND Estado = @Estado
        )
        BEGIN
            UPDATE dbo.CategoriasServicios
            SET Nombre = TRIM(@Nombre),
                Estado = @Estado
            WHERE CategoriaServicioID = @CategoriaServicioID;
        END

        COMMIT TRANSACTION;

        EXEC dbo.sp_CategoriasServicios_Listar @CategoriaServicioID = @CategoriaServicioID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        ;THROW;
    END CATCH
END;
GO

/* ============================================================
   SP: CAMBIAR ESTADO
   ============================================================ */
IF OBJECT_ID('dbo.sp_CategoriasServicios_CambiarEstado', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasServicios_CambiarEstado;
GO

CREATE PROCEDURE dbo.sp_CategoriasServicios_CambiarEstado
    @CategoriaServicioID INT,
    @NuevoEstado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasServicios WHERE CategoriaServicioID = @CategoriaServicioID)
    BEGIN
        ;THROW 51603, 'La categoría no existe.', 1;
    END

    IF @NuevoEstado IS NULL
    BEGIN
        ;THROW 51610, 'El estado no puede ser nulo.', 1;
    END

    IF EXISTS (
        SELECT 1 FROM dbo.CategoriasServicios
        WHERE CategoriaServicioID = @CategoriaServicioID AND Estado = @NuevoEstado
    )
    BEGIN
        EXEC dbo.sp_CategoriasServicios_Listar @CategoriaServicioID = @CategoriaServicioID;
        RETURN;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.CategoriasServicios
        SET Estado = @NuevoEstado
        WHERE CategoriaServicioID = @CategoriaServicioID;

        COMMIT TRANSACTION;

        EXEC dbo.sp_CategoriasServicios_Listar @CategoriaServicioID = @CategoriaServicioID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        ;THROW;
    END CATCH
END;
GO

/* ============================================================
   SP: ELIMINAR
   ============================================================ */
IF OBJECT_ID('dbo.sp_CategoriasServicios_Eliminar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_CategoriasServicios_Eliminar;
GO

CREATE PROCEDURE dbo.sp_CategoriasServicios_Eliminar
    @CategoriaServicioID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasServicios WHERE CategoriaServicioID = @CategoriaServicioID)
    BEGIN
        ;THROW 51603, 'La categoría no existe.', 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @CantidadServicios INT = (
            SELECT COUNT(*) FROM dbo.Servicios
            WHERE CategoriaServicioID = @CategoriaServicioID
        );

        IF @CantidadServicios > 0
        BEGIN
            ;THROW 51611,
                'No se puede eliminar: la categoría tiene servicios asociados.',
                1;
        END

        DELETE FROM dbo.CategoriasServicios
        WHERE CategoriaServicioID = @CategoriaServicioID;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        ;THROW;
    END CATCH
END;
GO
