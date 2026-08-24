/*
================================================================================
  SCRIPT DE ELIMINACIÓN DE TABLAS
================================================================================

  Propósito:
  ----------
  Este script elimina TODAS las foreign keys y TODAS las tablas de usuario
  de la base de datos actual. Se utiliza exclusivamente en etapa de
  DESARROLLO / PRUEBAS para poder recrear el esquema desde cero
  (nuevas tablas, nuevas reglas de negocio, cambios de estructura, etc.).

  Alcance:
  --------
  - Solo actúa sobre la base de datos seleccionada (USE ...).
  - Elimina únicamente tablas de usuario (is_ms_shipped = 0).
  - No elimina vistas, procedimientos, funciones, triggers ni otros objetos.

  ADVERTENCIA IMPORTANTE:
  -------------------------
  - ESTE SCRIPT NO DEBE USARSE EN PRODUCCIÓN.
  - Ejecutarlo en un entorno productivo destruirá todos los datos
    de las tablas de forma irreversible.
  - Se recomienda NO incluirlo en pipelines de despliegue ni en scripts
    de mantenimiento de producción.

  Recomendaciones:
  ----------------
  Preferir métodos menos destructivos para modificar el esquema:
  - Scripts de migración incrementales (ALTER TABLE, etc.).
  - Herramientas de control de versiones de base de datos
    (por ejemplo: SSDT, Flyway, Liquibase, Entity Framework Migrations).
  - Scripts de actualización que solo apliquen los cambios necesarios
    sin borrar la base completa.

  Uso permitido:
  --------------
  Únicamente en bases de datos de desarrollo o entornos de prueba
  donde se acepte la pérdida total de datos.

================================================================================
*/

USE tiusr23pl_TallerMecanicoDB;
GO

/* ============================================================
   ELIMINAR TODAS LAS FOREIGN KEYS
   ============================================================
   Primero se eliminan todas las restricciones de clave foránea
   para poder borrar las tablas sin errores de dependencia.
   ============================================================ */

DECLARE @SQL NVARCHAR(MAX) = N'';

SELECT @SQL +=
    N'ALTER TABLE '
    + QUOTENAME(SCHEMA_NAME(t.schema_id))
    + N'.'
    + QUOTENAME(t.name)
    + N' DROP CONSTRAINT '
    + QUOTENAME(fk.name)
    + N';' + CHAR(13) + CHAR(10)
FROM sys.foreign_keys fk
INNER JOIN sys.tables t
    ON fk.parent_object_id = t.object_id;

IF @SQL <> N''
    EXEC sp_executesql @SQL;
GO


/* ============================================================
   ELIMINAR TODAS LAS TABLAS DE LA BASE DE DATOS
   ============================================================
   Elimina todas las tablas de usuario de la base de datos.
   Solo se ejecuta en entornos de desarrollo/pruebas.
   ============================================================ */

DECLARE @SQL NVARCHAR(MAX) = N'';

SELECT @SQL +=
    N'DROP TABLE '
    + QUOTENAME(SCHEMA_NAME(schema_id))
    + N'.'
    + QUOTENAME(name)
    + N';' + CHAR(13) + CHAR(10)
FROM sys.tables
WHERE is_ms_shipped = 0;

IF @SQL <> N''
    EXEC sp_executesql @SQL;
GO
