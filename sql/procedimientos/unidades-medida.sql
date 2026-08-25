/* ============================================================
   CRUD + STORED PROCEDURES: UnidadesMedida
   ============================================================ */

USE tiusr23pl_TallerMecanicoDB;
GO

/* ============================================================
   SP: LISTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_UnidadesMedida_Listar
    @UnidadMedidaID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        UM.UnidadMedidaID AS ID,
        UM.Nombre,
        UM.Abreviatura,
        UM.Estado
    FROM dbo.UnidadesMedida UM
    WHERE @UnidadMedidaID IS NULL OR UM.UnidadMedidaID = @UnidadMedidaID
    ORDER BY UM.Nombre;
END;
GO

/* ============================================================
   SP: VALIDAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_UnidadesMedida_Validar
    @Nombre VARCHAR(100),
    @Abreviatura VARCHAR(5),
    @UnidadMedidaID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @Nombre = TRIM(ISNULL(@Nombre, ''));
    SET @Abreviatura = TRIM(ISNULL(@Abreviatura, ''));

    IF @Nombre = ''
    BEGIN
        ;THROW 51501, 'Debe ingresar el nombre.', 1;
    END

    IF LEN(@Nombre) > 100
    BEGIN
        ;THROW 51501, 'El nombre es demasiado grande (máximo 100 caracteres).', 1;
    END

    IF @Nombre LIKE '%  %'
    BEGIN   
        ;THROW 51501, 'El nombre no debe contener espacios dobles.', 1;
    END

    IF @Abreviatura = ''
    BEGIN 
        ;THROW 51502, 'Debe ingresar la abreviatura.', 1;
    END

    IF LEN(@Abreviatura) > 5
    BEGIN
        ;THROW 51502, 'La abreviatura es demasiado grande (máximo 5 caracteres).', 1;
    END

    IF @Abreviatura LIKE '% %'
    BEGIN
        ;THROW 51502, 'La abreviatura no debe contener espacios.', 1;
    END

    IF EXISTS (
        SELECT 1
        FROM dbo.UnidadesMedida
        WHERE Nombre COLLATE Latin1_General_CI_AI = @Nombre COLLATE Latin1_General_CI_AI
          AND (@UnidadMedidaID IS NULL OR UnidadMedidaID <> @UnidadMedidaID)
    )
    BEGIN 
        ;THROW 51503, 'Ya existe un registro con ese nombre.', 1;
    END
    
    IF EXISTS (
        SELECT 1
        FROM dbo.UnidadesMedida
        WHERE Abreviatura COLLATE Latin1_General_CI_AI = @Abreviatura COLLATE Latin1_General_CI_AI
          AND (@UnidadMedidaID IS NULL OR UnidadMedidaID <> @UnidadMedidaID)
    )
    BEGIN
        ;THROW 51504, 'Ya existe un registro con esa abreviatura.', 1;
    END
END;
GO

/* ============================================================
   SP: INSERTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_UnidadesMedida_Insertar
    @Nombre VARCHAR(100),
    @Abreviatura VARCHAR(5),
    @Estado BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @Estado IS NULL
    BEGIN
        ;THROW 51510, 'El estado no puede ser nulo.', 1;
    END

    EXEC dbo.sp_UnidadesMedida_Validar @Nombre, @Abreviatura, NULL;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.UnidadesMedida (Nombre, Abreviatura, Estado)
        VALUES (TRIM(@Nombre), TRIM(@Abreviatura), @Estado);

        DECLARE @NuevoID INT = CONVERT(INT, SCOPE_IDENTITY());

        COMMIT TRANSACTION;
        EXEC dbo.sp_UnidadesMedida_Listar @UnidadMedidaID = @NuevoID;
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
CREATE OR ALTER PROCEDURE dbo.sp_UnidadesMedida_Actualizar
    @UnidadMedidaID INT,
    @Nombre VARCHAR(100),
    @Abreviatura VARCHAR(5),
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.UnidadesMedida WHERE UnidadMedidaID = @UnidadMedidaID)
    BEGIN
        ;THROW 51505, 'El registro no existe.', 1;
    END
    
    IF @Estado IS NULL 
    BEGIN
        ;THROW 51510, 'El estado no puede ser nulo.', 1;
    END

    EXEC dbo.sp_UnidadesMedida_Validar @Nombre, @Abreviatura, @UnidadMedidaID;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.UnidadesMedida
            WHERE UnidadMedidaID = @UnidadMedidaID
              AND Nombre = TRIM(@Nombre)
              AND Abreviatura = TRIM(@Abreviatura)
              AND Estado = @Estado
        )
        BEGIN
            UPDATE dbo.UnidadesMedida
            SET Nombre = TRIM(@Nombre),
                Abreviatura = TRIM(@Abreviatura),
                Estado = @Estado
            WHERE UnidadMedidaID = @UnidadMedidaID;
        END;

        COMMIT TRANSACTION;
        EXEC dbo.sp_UnidadesMedida_Listar @UnidadMedidaID = @UnidadMedidaID;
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
CREATE OR ALTER PROCEDURE dbo.sp_UnidadesMedida_CambiarEstado
    @UnidadMedidaID INT,
    @NuevoEstado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.UnidadesMedida WHERE UnidadMedidaID = @UnidadMedidaID)
    BEGIN
        ;THROW 51506, 'El registro no existe.', 1;
    END
    
    IF @NuevoEstado IS NULL 
    BEGIN
        ;THROW 51510, 'El estado no puede ser nulo.', 1;
    END

    IF EXISTS (
        SELECT 1 FROM dbo.UnidadesMedida
        WHERE UnidadMedidaID = @UnidadMedidaID AND Estado = @NuevoEstado
    )
    BEGIN
        EXEC dbo.sp_UnidadesMedida_Listar @UnidadMedidaID = @UnidadMedidaID;
        RETURN;
    END;

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.UnidadesMedida
        SET Estado = @NuevoEstado
        WHERE UnidadMedidaID = @UnidadMedidaID;

        COMMIT TRANSACTION;
        EXEC dbo.sp_UnidadesMedida_Listar @UnidadMedidaID = @UnidadMedidaID;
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
CREATE OR ALTER PROCEDURE dbo.sp_UnidadesMedida_Eliminar
    @UnidadMedidaID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.UnidadesMedida WHERE UnidadMedidaID = @UnidadMedidaID)
    BEGIN
        ;THROW 51507, 'El registro no existe.', 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @CantidadProductos INT = (
            SELECT COUNT(*) FROM dbo.Productos WHERE UnidadMedidaID = @UnidadMedidaID
        );

        IF @CantidadProductos > 0
        BEGIN
            ;THROW 51511, 'No se puede eliminar: hay productos asociados.', 1;
        END;

        DELETE FROM dbo.UnidadesMedida
        WHERE UnidadMedidaID = @UnidadMedidaID;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        ;THROW;
    END CATCH;
END;
GO