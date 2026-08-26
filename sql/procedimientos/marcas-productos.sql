/* ============================================================
   STORED PROCEDURES: MarcasProductos
   ============================================================

   Catálogo de sólo lectura que consumen los formularios de alta y
   edición de productos (#78/#80/#81/#82/#84/#85). La tabla ya existe
   en el esquema (dbo.MarcasProductos) pero no tenía procedimiento
   propio: sp_Productos_Listar la usaba sólo vía JOIN.
   ============================================================ */

USE tiusr23pl_TallerMecanicoDB;
GO

/* ============================================================
   SP: LISTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_MarcasProductos_Listar
    @MarcaProductoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        MP.MarcaProductoID AS ID,
        MP.Nombre,
        MP.Estado
    FROM dbo.MarcasProductos MP
    WHERE @MarcaProductoID IS NULL OR MP.MarcaProductoID = @MarcaProductoID
    ORDER BY MP.Nombre;
END;
GO
