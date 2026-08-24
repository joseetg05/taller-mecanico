/* ============================================================
   CRUD + STORED PROCEDURES: PuestosEmpleados
   ============================================================ */

USE tiusr23pl_TallerMecanicoDB;
GO

/* ============================================================
   SP: LISTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_PuestosEmpleados_Listar
    @PuestoEmpleadoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        PE.PuestoEmpleadoID AS ID,
        PE.Codigo,
        PE.Nombre,
        PE.Estado
    FROM dbo.PuestosEmpleados PE
    WHERE @PuestoEmpleadoID IS NULL OR PE.PuestoEmpleadoID = @PuestoEmpleadoID
    ORDER BY PE.Nombre;
END;
GO

/* ============================================================
   SP: VALIDAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_PuestosEmpleados_Validar
    @Codigo VARCHAR(30),
    @Nombre VARCHAR(100),
    @PuestoEmpleadoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SET @Codigo = TRIM(ISNULL(@Codigo, ''));
    SET @Nombre = TRIM(ISNULL(@Nombre, ''));

    IF @Codigo = ''
        ;THROW 51201, 'Debe ingresar el código.', 1;

    IF LEN(@Codigo) > 30
        ;THROW 51201, 'El código es demasiado grande.', 1;

    IF @Codigo LIKE '% %'
        ;THROW 51201, 'El código no debe contener espacios.', 1;

    IF @Nombre = ''
        ;THROW 51202, 'Debe ingresar el nombre.', 1;

    IF LEN(@Nombre) > 100
        ;THROW 51202, 'El nombre es demasiado grande.', 1;

    IF @Nombre LIKE '%  %'
        ;THROW 51202, 'El nombre no debe contener espacios dobles.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.PuestosEmpleados
        WHERE Codigo COLLATE Latin1_General_CI_AI = @Codigo COLLATE Latin1_General_CI_AI
          AND (@PuestoEmpleadoID IS NULL OR PuestoEmpleadoID <> @PuestoEmpleadoID)
    )
        ;THROW 51203, 'Ya existe un registro con ese código.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.PuestosEmpleados
        WHERE Nombre COLLATE Latin1_General_CI_AI = @Nombre COLLATE Latin1_General_CI_AI
          AND (@PuestoEmpleadoID IS NULL OR PuestoEmpleadoID <> @PuestoEmpleadoID)
    )
        ;THROW 51204, 'Ya existe un registro con ese nombre.', 1;
END;
GO

/* ============================================================
   SP: INSERTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_PuestosEmpleados_Insertar
    @Codigo VARCHAR(30),
    @Nombre VARCHAR(100),
    @Estado BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @Estado IS NULL
        ;THROW 51210, 'El estado no puede ser nulo.', 1;

    EXEC dbo.sp_PuestosEmpleados_Validar @Codigo, @Nombre, NULL;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO dbo.PuestosEmpleados (Codigo, Nombre, Estado)
        VALUES (TRIM(@Codigo), TRIM(@Nombre), @Estado);

        DECLARE @NuevoID INT = CONVERT(INT, SCOPE_IDENTITY());

        COMMIT TRANSACTION;
        EXEC dbo.sp_PuestosEmpleados_Listar @PuestoEmpleadoID = @NuevoID;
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
CREATE OR ALTER PROCEDURE dbo.sp_PuestosEmpleados_Actualizar
    @PuestoEmpleadoID INT,
    @Codigo VARCHAR(30),
    @Nombre VARCHAR(100),
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.PuestosEmpleados WHERE PuestoEmpleadoID = @PuestoEmpleadoID)
        ;THROW 51205, 'El registro no existe.', 1;

    IF @Estado IS NULL
        ;THROW 51210, 'El estado no puede ser nulo.', 1;

    EXEC dbo.sp_PuestosEmpleados_Validar @Codigo, @Nombre, @PuestoEmpleadoID;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (
            SELECT 1
            FROM dbo.PuestosEmpleados
            WHERE PuestoEmpleadoID = @PuestoEmpleadoID
              AND Codigo = TRIM(@Codigo)
              AND Nombre = TRIM(@Nombre)
              AND Estado = @Estado
        )
        BEGIN
            UPDATE dbo.PuestosEmpleados
            SET Codigo = TRIM(@Codigo),
                Nombre = TRIM(@Nombre),
                Estado = @Estado
            WHERE PuestoEmpleadoID = @PuestoEmpleadoID;
        END;

        COMMIT TRANSACTION;
        EXEC dbo.sp_PuestosEmpleados_Listar @PuestoEmpleadoID = @PuestoEmpleadoID;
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
CREATE OR ALTER PROCEDURE dbo.sp_PuestosEmpleados_CambiarEstado
    @PuestoEmpleadoID INT,
    @NuevoEstado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.PuestosEmpleados WHERE PuestoEmpleadoID = @PuestoEmpleadoID)
        ;THROW 51206, 'El registro no existe.', 1;

    IF @NuevoEstado IS NULL
        ;THROW 51210, 'El estado no puede ser nulo.', 1;

    IF EXISTS (
        SELECT 1 FROM dbo.PuestosEmpleados
        WHERE PuestoEmpleadoID = @PuestoEmpleadoID AND Estado = @NuevoEstado
    )
    BEGIN
        EXEC dbo.sp_PuestosEmpleados_Listar @PuestoEmpleadoID = @PuestoEmpleadoID;
        RETURN;
    END;

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.PuestosEmpleados
        SET Estado = @NuevoEstado
        WHERE PuestoEmpleadoID = @PuestoEmpleadoID;

        COMMIT TRANSACTION;
        EXEC dbo.sp_PuestosEmpleados_Listar @PuestoEmpleadoID = @PuestoEmpleadoID;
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
CREATE OR ALTER PROCEDURE dbo.sp_PuestosEmpleados_Eliminar
    @PuestoEmpleadoID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.PuestosEmpleados WHERE PuestoEmpleadoID = @PuestoEmpleadoID)
        ;THROW 51207, 'El registro no existe.', 1;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @CantidadEmpleados INT = (
            SELECT COUNT(*) FROM dbo.Empleados WHERE PuestoEmpleadoID = @PuestoEmpleadoID
        );

        IF @CantidadEmpleados > 0
        BEGIN
            DECLARE @Mensaje VARCHAR(500) = CONCAT(
                'No se puede eliminar: el puesto está asociado a ',
                @CantidadEmpleados,
                ' empleado(s).'
            );
            ;THROW 51211, @Mensaje, 1;
        END;

        DELETE FROM dbo.PuestosEmpleados
        WHERE PuestoEmpleadoID = @PuestoEmpleadoID;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        ;THROW;
    END CATCH;
END;
GO
