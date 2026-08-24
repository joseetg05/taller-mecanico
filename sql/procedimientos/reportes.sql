/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER".
   Este archivo es de sólo lectura (los reportes no escriben nada), pero se deja el SET por
   consistencia con el resto de los archivos nuevos de este bloque (#264). */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Reportes (#121 al #125, RF-068/RF-069)

   #121 no trae procedimientos propios: es el catálogo (servido desde la API,
   apps/api/src/modules/reportes/catalogo-reportes.ts) y la exportación
   (apps/api/src/common/exportacion-csv.ts). Los procedimientos de los 21
   reportes los agregan el #122 al #125, cada uno debajo de su propio
   comentario con el código REP-xx que resuelve.

   Convenciones para todos los reportes de este archivo:
     - SQL Server 2019: STRING_AGG sin WITHIN GROUP, nada de GREATEST/LEAST/
       DATE_BUCKET/GENERATE_SERIES/IS DISTINCT FROM (regla del bloque, la
       trampa más probable acá porque los reportes agregan mucho).
     - Fechas de filtro en hora del taller, traducidas a UTC dentro del
       procedimiento (mismo patrón que sp_Facturas_Listar/sp_Bitacoras_Listar,
       §11.3 de la guía técnica).
     - "Excluyendo anuladas" se filtra por el nombre del estado
       (LOWER(Nombre) <> N'anulada'), nunca por un ID hardcodeado: los ID de
       catálogo no son estables entre bases (§11.5 de la guía técnica).

   Ejecutar DESPUÉS de sql/01_TallerMecanico_Schema.sql, sobre la misma base.
   ============================================================ */
