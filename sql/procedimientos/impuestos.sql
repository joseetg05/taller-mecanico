/* ============================================================
   STORED PROCEDURES: Impuestos
   ============================================================

   Catálogo de sólo lectura que consumen tanto el formulario de
   productos (#78/#80/#81/#82/#84/#85) como el de servicios: ambos
   necesitan elegir un impuesto (IVA, Exento, etc.) al dar de alta o
   editar un registro. La tabla dbo.Impuestos ya existe en el esquema
   (la siembran citas.sql y cotizaciones.sql con el IVA por defecto)
   pero no tenía procedimiento propio de listado.
   ============================================================ */

USE tiusr23pl_TallerMecanicoDB;
GO

/* ============================================================
   SP: LISTAR
   ============================================================ */
CREATE OR ALTER PROCEDURE dbo.sp_Impuestos_Listar
    @ImpuestoID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        I.ImpuestoID AS ID,
        I.Nombre,
        I.Porcentaje,
        I.Estado
    FROM dbo.Impuestos I
    WHERE @ImpuestoID IS NULL OR I.ImpuestoID = @ImpuestoID
    ORDER BY I.Nombre;
END;
GO
