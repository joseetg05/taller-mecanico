/* ============================================================
   STORED PROCEDURES: TiposProductos
   ============================================================

   Catálogo de sólo lectura que consumen los formularios de alta y
   edición de productos (#78/#80/#81/#82/#84/#85). La tabla ya existe
   en el esquema (dbo.TiposProductos) pero no tenía procedimiento
   propio: sp_Productos_Listar la usaba sólo vía JOIN.
   ============================================================ */

USE tiusr23pl_TallerMecanicoDB;
GO

/* ============================================================
   SP: LISTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_TiposProductos_Listar
    @TipoProductoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        TP.TipoProductoID AS ID,
        TP.Nombre,
        TP.Estado
    FROM dbo.TiposProductos TP
    WHERE @TipoProductoID IS NULL OR TP.TipoProductoID = @TipoProductoID
    ORDER BY TP.Nombre;
END;
GO
