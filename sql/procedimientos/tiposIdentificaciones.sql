/* ============================================================
   CRUD + STORED PROCEDURES: TiposIdentificaciones
   ============================================================ */

USE tiusr23pl_TallerMecanicoDB;
GO

/* ============================================================
   SP: LISTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_TiposIdentificaciones_Listar
    @TipoIdentificacionID INT = NULL
AS 
BEGIN
    SET NOCOUNT ON;

    SELECT
        TI.TipoIdentificacionID AS ID,
        TI.Codigo,
        TI.Nombre,
        TI.Estado
    FROM TiposIdentificaciones TI
    WHERE (@TipoIdentificacionID IS NULL OR TI.TipoIdentificacionID = @TipoIdentificacionID)
    ORDER BY TI.Nombre;
END;
GO


/* ============================================================
   SP: VALIDAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_TiposIdentificaciones_Validar
    @Codigo VARCHAR(30),
    @Nombre VARCHAR(100),
    @TipoIdentificacionID INT = NULL
AS 
BEGIN
    SET NOCOUNT ON;

    -- Limpieza centralizada (única fuente de verdad)
    SET @Codigo = TRIM(ISNULL(@Codigo, ''));
    SET @Nombre = TRIM(ISNULL(@Nombre, ''));

    /* --------------------------------------------------------
       Validaciones de Código
       -------------------------------------------------------- */
    IF @Codigo = ''
    BEGIN
        ;THROW 51101, 'Debe ingresar el código.', 1;
    END

    IF LEN(@Codigo) > 30
    BEGIN
        ;THROW 51101, 'El código es demasiado grande (máximo 30 caracteres).', 1;
    END

    IF @Codigo LIKE '% %'
    BEGIN
        ;THROW 51101, 'El código no debe contener espacios.', 1;
    END

    /* --------------------------------------------------------
       Validaciones de Nombre
       -------------------------------------------------------- */
    IF @Nombre = ''
    BEGIN
        ;THROW 51102, 'Debe ingresar el nombre.', 1;
    END

    IF LEN(@Nombre) > 100
    BEGIN
        ;THROW 51102, 'El nombre es demasiado grande (máximo 100 caracteres).', 1;
    END

    IF @Nombre LIKE '%  %'
    BEGIN
        ;THROW 51102, 'El nombre no debe contener espacios dobles.', 1;
    END

    /* --------------------------------------------------------
       Validación de duplicados
       -------------------------------------------------------- */
    IF EXISTS (
        SELECT 1 
        FROM dbo.TiposIdentificaciones
        WHERE Codigo COLLATE Latin1_General_CI_AI = @Codigo COLLATE Latin1_General_CI_AI
          AND (@TipoIdentificacionID IS NULL OR TipoIdentificacionID <> @TipoIdentificacionID)
    )
    BEGIN
        ;THROW 51103, 'Ya existe un registro con ese código.', 1;
    END

    IF EXISTS (
        SELECT 1 
        FROM dbo.TiposIdentificaciones
        WHERE Nombre COLLATE Latin1_General_CI_AI = @Nombre COLLATE Latin1_General_CI_AI
          AND (@TipoIdentificacionID IS NULL OR TipoIdentificacionID <> @TipoIdentificacionID)
    )
    BEGIN
        ;THROW 51104, 'Ya existe un registro con ese nombre.', 1;
    END
END;
GO

/* ============================================================
   SP: INSERTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_TiposIdentificaciones_Insertar
    @Codigo VARCHAR(30),
    @Nombre VARCHAR(100),
    @Estado BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON; -- Asegura rollback automático en errores severos

    -- Validación de estado
    IF @Estado IS NULL
    BEGIN
        ;THROW 51110, 'El estado no puede ser nulo.', 1;
    END

    -- Validaciones de negocio
    EXEC dbo.sp_TiposIdentificaciones_Validar
        @Codigo = @Codigo,
        @Nombre = @Nombre,
        @TipoIdentificacionID = NULL;

    BEGIN TRY

        BEGIN TRANSACTION;

        INSERT INTO dbo.TiposIdentificaciones (Codigo, Nombre, Estado)
        VALUES (@Codigo, @Nombre, @Estado);

        DECLARE @NuevoID INT = SCOPE_IDENTITY();

        COMMIT TRANSACTION;

        -- Retornar el registro insertado
        EXEC sp_TiposIdentificaciones_Listar @TipoIdentificacionID = @NuevoID;

    END TRY
    BEGIN CATCH
        
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;
        
        THROW; -- Relanza el error con contexto

    END CATCH
END;
GO


/* ============================================================
   SP: ACTUALIZAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_TiposIdentificaciones_Actualizar
    @TipoIdentificacionID INT,
    @Codigo VARCHAR(30),
    @Nombre VARCHAR(100),
    @Estado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON; -- Asegura rollback automático en errores severos

    -- Validación de existencia
    IF NOT EXISTS (SELECT 1 FROM dbo.TiposIdentificaciones WHERE TipoIdentificacionID = @TipoIdentificacionID)
    BEGIN
        ;THROW 51105, 'El registro no existe.', 1;
    END

    -- Validación de estado
    IF @Estado IS NULL
    BEGIN
        ;THROW 51109, 'El estado no puede ser nulo.', 1;
    END

    -- Validaciones de negocio
    EXEC dbo.sp_TiposIdentificaciones_Validar
        @Codigo = @Codigo,
        @Nombre = @Nombre,
        @TipoIdentificacionID = @TipoIdentificacionID;

    BEGIN TRY
        BEGIN TRANSACTION;

        -- Verificar si realmente hay cambios antes de actualizar
        IF NOT EXISTS (
            SELECT 1 
            FROM dbo.TiposIdentificaciones 
            WHERE TipoIdentificacionID = @TipoIdentificacionID
              AND Codigo = @Codigo
              AND Nombre = @Nombre
              AND Estado = @Estado
        )
        BEGIN
            UPDATE dbo.TiposIdentificaciones
            SET Codigo = @Codigo,
                Nombre = @Nombre,
                Estado = @Estado
            WHERE TipoIdentificacionID = @TipoIdentificacionID;
        END

        COMMIT TRANSACTION;

        EXEC sp_TiposIdentificaciones_Listar @TipoIdentificacionID = @TipoIdentificacionID;

    END TRY
    BEGIN CATCH

        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW; -- Relanza el error con contexto

    END CATCH
END;
GO



/* ============================================================
   SP: CAMBIAR ESTADO (Activar / Desactivar)
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_TiposIdentificaciones_CambiarEstado
    @TipoIdentificacionID INT,
    @NuevoEstado BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON; -- Asegura rollback automático en errores severos

    -- Validación de existencia
    IF NOT EXISTS (SELECT 1 FROM dbo.TiposIdentificaciones WHERE TipoIdentificacionID = @TipoIdentificacionID)
    BEGIN
        ;THROW 51106, 'El registro no existe.', 1;
    END

    -- Validación de estado
    IF @NuevoEstado IS NULL
    BEGIN
        ;THROW 51110, 'El estado no puede ser nulo.', 1;
    END

    -- Verificar si el estado ya es el mismo
    IF EXISTS (
        SELECT 1 
        FROM dbo.TiposIdentificaciones 
        WHERE TipoIdentificacionID = @TipoIdentificacionID 
          AND Estado = @NuevoEstado
    )
    BEGIN
        EXEC sp_TiposIdentificaciones_Listar @TipoIdentificacionID = @TipoIdentificacionID;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE dbo.TiposIdentificaciones
        SET Estado = @NuevoEstado
        WHERE TipoIdentificacionID = @TipoIdentificacionID;

        COMMIT TRANSACTION;

        EXEC sp_TiposIdentificaciones_Listar @TipoIdentificacionID = @TipoIdentificacionID;

    END TRY
    BEGIN CATCH

        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW; -- Relanza el error con contexto

    END CATCH
END;
GO


/* ============================================================
   SP: ELIMINAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_TiposIdentificaciones_Eliminar
    @TipoIdentificacionID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON; -- Asegura rollback automático en errores severos

    -- Validación de existencia
    IF NOT EXISTS (SELECT 1 FROM dbo.TiposIdentificaciones WHERE TipoIdentificacionID = @TipoIdentificacionID)
    BEGIN
        ;THROW 51107, 'El registro no existe.', 1;
    END

    BEGIN TRY
        BEGIN TRANSACTION;

        -- Verificación de asociaciones
        DECLARE @Detalle VARCHAR(400) = (
            SELECT STRING_AGG(asoc.Detalle, ', ')
            FROM (
                SELECT CONCAT(COUNT(*), ' empleado(s)') AS Detalle
                FROM dbo.Empleados 
                WHERE TipoIdentificacionID = @TipoIdentificacionID
                HAVING COUNT(*) > 0
                
                UNION ALL
                
                SELECT CONCAT(COUNT(*), ' cliente(s)')
                FROM dbo.Clientes 
                WHERE TipoIdentificacionID = @TipoIdentificacionID
                HAVING COUNT(*) > 0
                
                UNION ALL

                SELECT CONCAT(COUNT(*), ' proveedor(es)')
                FROM dbo.Proveedores 
                WHERE TipoIdentificacionID = @TipoIdentificacionID
                HAVING COUNT(*) > 0
            ) AS asoc
        );

        IF @Detalle IS NOT NULL
        BEGIN
            DECLARE @MensajeEnUso VARCHAR(500) =
                CONCAT('No se puede eliminar: el registro está asociado a información histórica. Tiene ', @Detalle, '.');

            ;THROW 51111, @MensajeEnUso, 1;
        END

        DELETE FROM dbo.TiposIdentificaciones 
        WHERE TipoIdentificacionID = @TipoIdentificacionID;

        COMMIT TRANSACTION;

    END TRY
    BEGIN CATCH

        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        THROW; -- Relanza el error con contexto

    END CATCH
END;
GO