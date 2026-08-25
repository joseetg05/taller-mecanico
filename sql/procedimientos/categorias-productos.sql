/* ============================================================
   CRUD + STORED PROCEDURES: CategoriasProductos
   ============================================================ */

USE tiusr23pl_TallerMecanicoDB;
GO

/* ============================================================
   SP: LISTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_CategoriasProductos_Listar
    @CategoriaProductoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        CP.CategoriaProductoID AS ID,
        CP.Nombre,
        CP.Estado
    FROM dbo.CategoriasProductos CP
    WHERE @CategoriaProductoID IS NULL OR CP.CategoriaProductoID = @CategoriaProductoID
    ORDER BY CP.Nombre;
END;
GO

/* ============================================================
   SP: VALIDAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_CategoriasProductos_Validar
    @Nombre VARCHAR(100),
    @CategoriaProductoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @Nombre = TRIM(ISNULL(@Nombre, ''));

    IF @Nombre = ''
    BEGIN
        ;THROW 51401, 'Debe ingresar el nombre.', 1;
    END

    IF LEN(@Nombre) > 100
    BEGIN
        ;THROW 51401, 'El nombre es demasiado grande (máximo 100 caracteres).', 1;
    END

    IF @Nombre LIKE '%  %'
    BEGIN
        ;THROW 51401, 'El nombre no debe contener espacios dobles.', 1;
    END

    IF EXISTS (
        SELECT 1
        FROM dbo.CategoriasProductos
        WHERE Nombre COLLATE Latin1_General_CI_AI = @Nombre COLLATE Latin1_General_CI_AI
          AND (@CategoriaProductoID IS NULL OR CategoriaProductoID <> @CategoriaProductoID)
    )
    BEGIN
        ;THROW 51402, 'Ya existe un registro con ese nombre.', 1;
    END
END;
GO

/* ============================================================
   SP: INSERTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_CategoriasProductos_Insertar
    @Nombre VARCHAR(100),
    @Estado BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @Estado IS NULL
    BEGIN
        ;THROW 51410, 'El estado no puede ser nulo.', 1;
    END

    EXEC dbo.sp_CategoriasProductos_Validar @Nombre, NULL;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.CategoriasProductos (Nombre, Estado)
        VALUES (TRIM(@Nombre), @Estado);

        DECLARE @NuevoID INT = CONVERT(INT, SCOPE_IDENTITY());

        COMMIT TRANSACTION;
        EXEC dbo.sp_CategoriasProductos_Listar @CategoriaProductoID = @NuevoID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        ;THROW;
    END CATCH;
END;
GO

/* ============================================================
   SP: ACTUALIZAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_CategoriasProductos_Actualizar
    @CategoriaProductoID INT,
    @Nombre VARCHAR(100),
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasProductos WHERE CategoriaProductoID = @CategoriaProductoID)
    BEGIN
        ;THROW 51405, 'El registro no existe.', 1;
    END

    IF @Estado IS NULL
    BEGIN
        ;THROW 51410, 'El estado no puede ser nulo.', 1;
    END

    EXEC dbo.sp_CategoriasProductos_Validar @Nombre, @CategoriaProductoID;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.CategoriasProductos
            WHERE CategoriaProductoID = @CategoriaProductoID
              AND Nombre = TRIM(@Nombre)
              AND Estado = @Estado
        )
        BEGIN
            UPDATE dbo.CategoriasProductos
            SET Nombre = TRIM(@Nombre),
                Estado = @Estado
            WHERE CategoriaProductoID = @CategoriaProductoID;
        END;

        COMMIT TRANSACTION;
        EXEC dbo.sp_CategoriasProductos_Listar @CategoriaProductoID = @CategoriaProductoID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        ;THROW;
    END CATCH;
END;
GO

/* ============================================================
   SP: CAMBIAR ESTADO
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_CategoriasProductos_CambiarEstado
    @CategoriaProductoID INT,
    @NuevoEstado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasProductos WHERE CategoriaProductoID = @CategoriaProductoID)
    BEGIN
        ;THROW 51406, 'El registro no existe.', 1;
    END

    IF @NuevoEstado IS NULL
    BEGIN
        ;THROW 51410, 'El estado no puede ser nulo.', 1;
    END

    IF EXISTS (
        SELECT 1 FROM dbo.CategoriasProductos
        WHERE CategoriaProductoID = @CategoriaProductoID AND Estado = @NuevoEstado
    )
    BEGIN
        EXEC dbo.sp_CategoriasProductos_Listar @CategoriaProductoID = @CategoriaProductoID;
        RETURN;
    END;

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.CategoriasProductos
        SET Estado = @NuevoEstado
        WHERE CategoriaProductoID = @CategoriaProductoID;

        COMMIT TRANSACTION;
        EXEC dbo.sp_CategoriasProductos_Listar @CategoriaProductoID = @CategoriaProductoID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        ;THROW;
    END CATCH;
END;
GO

/* ============================================================
   SP: ELIMINAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_CategoriasProductos_Eliminar
    @CategoriaProductoID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.CategoriasProductos WHERE CategoriaProductoID = @CategoriaProductoID)
    BEGIN
        ;THROW 51407, 'El registro no existe.', 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @CantidadProductos INT = (
            SELECT COUNT(*) FROM dbo.Productos WHERE CategoriaProductoID = @CategoriaProductoID
        );

        IF @CantidadProductos > 0
        BEGIN
            ;THROW 51411, 'No se puede eliminar: hay productos asociados.', 1;
        END;

        DELETE FROM dbo.CategoriasProductos
        WHERE CategoriaProductoID = @CategoriaProductoID;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        ;THROW;
    END CATCH;
END;
GO