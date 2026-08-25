/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Reglas transversales (#133, #134): consecutivos únicos (TRV-01)
   y descuento con autorización (TRV-02).

   Códigos de error de negocio que devuelve este archivo:
     52301  tipo de documento de consecutivo desconocido
     52302  faltan campos obligatorios de la autorización de descuento
     52303  el porcentaje no supera el límite configurado: no hace falta autorización

   Ejecutar DESPUÉS de sql/01_TallerMecanico_Schema.sql, sobre la
   misma base.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Consecutivos_Generar

   Centraliza el generador de código que hasta el #133 estaba
   copiado, con su propio prefijo escrito a mano, en ocho
   procedimientos: citas, compras, cotizaciones, facturas, órdenes de
   trabajo, movimientos de inventario, recepciones y ventas.

   El mecanismo **no cambia**: sigue siendo MAX+1 sobre el propio
   documento, con `WITH (UPDLOCK, HOLDLOCK)` dentro de la transacción
   de quien llama (criterio 2 del #133 — ya se cumplía, medido contra
   la base, según docs/TIQUETES-121-136.md §2.d). Lo que cambia es que
   ahora vive en un solo lugar, y de paso corrige el sufijo fijo de 4
   dígitos: antes de este tiquete, `LIKE @Prefijo + '[0-9][0-9][0-9][0-9]'`
   exige EXACTAMENTE 4 dígitos, así que un documento 10000 en algún
   año (5 dígitos) deja de matchear ese patrón, y el próximo `MAX` del
   año vuelve a arrancar en 1 y REPITE un código ya usado. La consulta
   ahora acepta 4 dígitos O MÁS (`'[0-9][0-9][0-9][0-9]%'` con
   `SUBSTRING` en vez de `RIGHT(...,4)`) y el sufijo sólo se rellena a
   4 posiciones cuando el número entra en 4 dígitos; de ahí para
   arriba crece sin recortarse.

   No hay tabla de contadores (se decidió no pedirla — el criterio 4,
   "no debe dejar huecos silenciosos", ya lo cumple MAX+1 porque no
   consume nada hasta el INSERT, y una tabla de contadores sí puede
   dejar huecos si el INSERT posterior falla). Es una decisión
   documentada en docs/DUDAS-121-136.md, sección #133.

   No usa SQL dinámico (regla del proyecto: nada de concatenar SQL):
   cada tipo de documento es una rama estática con su propia tabla y
   columna, elegida por un `@TipoDocumento` de una lista cerrada.
   Agregar un noveno documento es agregar una rama, no tocar las
   otras siete.

   Se llama DENTRO de la transacción que ya abrió el INSERT (§5.4 de
   la guía técnica: la transacción la abre quien hace el alta), así
   que el candado de `UPDLOCK, HOLDLOCK` sigue vivo hasta el COMMIT de
   quien llama.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Consecutivos_Generar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Consecutivos_Generar;
GO

CREATE PROCEDURE dbo.sp_Consecutivos_Generar
    @TipoDocumento VARCHAR(30),
    /** Fecha del documento: decide el año del prefijo. NULL usa la fecha del servidor. */
    @Fecha         DATETIME2 = NULL,
    @Codigo        VARCHAR(20) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Anio CHAR(4) = CAST(YEAR(ISNULL(@Fecha, SYSUTCDATETIME())) AS CHAR(4));
    DECLARE @Prefijo VARCHAR(12);
    DECLARE @Siguiente INT;

    IF @TipoDocumento = 'CITA'
    BEGIN
        SET @Prefijo = CONCAT('CIT-', @Anio, '-');
        SELECT @Siguiente = ISNULL(MAX(CAST(SUBSTRING(CodigoCita, LEN(@Prefijo) + 1, 20) AS INT)), 0) + 1
        FROM dbo.Citas WITH (UPDLOCK, HOLDLOCK)
        WHERE CodigoCita LIKE @Prefijo + '[0-9][0-9][0-9][0-9]%';
    END
    ELSE IF @TipoDocumento = 'COMPRA'
    BEGIN
        SET @Prefijo = CONCAT('COM-', @Anio, '-');
        SELECT @Siguiente = ISNULL(MAX(CAST(SUBSTRING(CodigoCompra, LEN(@Prefijo) + 1, 20) AS INT)), 0) + 1
        FROM dbo.Compras WITH (UPDLOCK, HOLDLOCK)
        WHERE CodigoCompra LIKE @Prefijo + '[0-9][0-9][0-9][0-9]%';
    END
    ELSE IF @TipoDocumento = 'COTIZACION'
    BEGIN
        SET @Prefijo = CONCAT('COT-', @Anio, '-');
        SELECT @Siguiente = ISNULL(MAX(CAST(SUBSTRING(CodigoCotizacion, LEN(@Prefijo) + 1, 20) AS INT)), 0) + 1
        FROM dbo.Cotizaciones WITH (UPDLOCK, HOLDLOCK)
        WHERE CodigoCotizacion LIKE @Prefijo + '[0-9][0-9][0-9][0-9]%';
    END
    ELSE IF @TipoDocumento = 'FACTURA'
    BEGIN
        SET @Prefijo = CONCAT('FAC-', @Anio, '-');
        SELECT @Siguiente = ISNULL(MAX(CAST(SUBSTRING(CodigoFactura, LEN(@Prefijo) + 1, 20) AS INT)), 0) + 1
        FROM dbo.Facturas WITH (UPDLOCK, HOLDLOCK)
        WHERE CodigoFactura LIKE @Prefijo + '[0-9][0-9][0-9][0-9]%';
    END
    ELSE IF @TipoDocumento = 'ORDEN'
    BEGIN
        SET @Prefijo = CONCAT('ORD-', @Anio, '-');
        SELECT @Siguiente = ISNULL(MAX(CAST(SUBSTRING(CodigoOrdenTrabajo, LEN(@Prefijo) + 1, 20) AS INT)), 0) + 1
        FROM dbo.OrdenesTrabajo WITH (UPDLOCK, HOLDLOCK)
        WHERE CodigoOrdenTrabajo LIKE @Prefijo + '[0-9][0-9][0-9][0-9]%';
    END
    ELSE IF @TipoDocumento = 'RECEPCION'
    BEGIN
        SET @Prefijo = CONCAT('REC-', @Anio, '-');
        SELECT @Siguiente = ISNULL(MAX(CAST(SUBSTRING(CodigoRecepcion, LEN(@Prefijo) + 1, 20) AS INT)), 0) + 1
        FROM dbo.Recepciones WITH (UPDLOCK, HOLDLOCK)
        WHERE CodigoRecepcion LIKE @Prefijo + '[0-9][0-9][0-9][0-9]%';
    END
    ELSE IF @TipoDocumento = 'VENTA'
    BEGIN
        SET @Prefijo = CONCAT('VEN-', @Anio, '-');
        SELECT @Siguiente = ISNULL(MAX(CAST(SUBSTRING(CodigoVenta, LEN(@Prefijo) + 1, 20) AS INT)), 0) + 1
        FROM dbo.Ventas WITH (UPDLOCK, HOLDLOCK)
        WHERE CodigoVenta LIKE @Prefijo + '[0-9][0-9][0-9][0-9]%';
    END
    ELSE IF @TipoDocumento = 'MOVIMIENTO_INVENTARIO'
    BEGIN
        SET @Prefijo = CONCAT('TRA-', @Anio, '-');
        SELECT @Siguiente = ISNULL(MAX(CAST(SUBSTRING(DocumentoReferencia, LEN(@Prefijo) + 1, 20) AS INT)), 0) + 1
        FROM dbo.MovimientosInventario WITH (UPDLOCK, HOLDLOCK)
        WHERE DocumentoReferencia LIKE @Prefijo + '[0-9][0-9][0-9][0-9]%';
    END
    ELSE
    BEGIN
        THROW 52301, 'Tipo de documento de consecutivo desconocido.', 1;
    END

    SET @Codigo = CONCAT(@Prefijo, CASE
        WHEN @Siguiente <= 9999 THEN RIGHT(CONCAT('000', @Siguiente), 4)
        ELSE CAST(@Siguiente AS VARCHAR(10))
    END);
END;
GO
