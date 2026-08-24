/* QUOTED_IDENTIFIER ON: hosting tiene índices filtrados (WHERE Estado=1, etc.) en varias tablas,
   y esos requieren esta sesión ON para poder escribir en ellas. Sin este SET, cada procedimiento
   de este archivo se crea con el OFF que trae sqlcmd por defecto en este entorno, y el primer
   INSERT/UPDATE contra una tabla con índice filtrado falla con "INSERT failed because ... QUOTED_IDENTIFIER". */
SET QUOTED_IDENTIFIER ON;
GO

/* ============================================================
   Servicios — procedimientos del #79
   ============================================================

   Rango de códigos de error: **`513xx`** (§4.3 de la guía; el #73
   tomó `511xx` y el #76 `512xx`).

   **Este archivo lo estrena el #79** aunque su dueño natural sea el
   #78 (el catálogo de servicios): la tarifa no se puede modificar
   sin una pantalla desde donde verla, así que acá va lo mínimo
   —la lectura y el cambio de precio— y **el #78 lo extiende**.

   ------------------------------------------------------------
   LA BITÁCORA ACÁ ES OBLIGATORIA, Y ES EL HISTÓRICO
   ------------------------------------------------------------

   `Servicios.PrecioBase` guarda **sólo el precio actual**: no hay
   tabla de histórico de precios. Así que la bitácora **no es
   best-effort** —es el único lugar donde el precio anterior va a
   existir— y entra en la misma transacción que el `UPDATE`: si
   falla, `ROLLBACK`, o el precio viejo se pierde para siempre. Es
   la regla del §7.3 de la guía y el molde del #29.

   Y **no hace falta pedir una tabla de histórico**: `Bitacoras`
   tiene `ValoresAnteriores` y `ValoresNuevos`, que es exactamente
   esto.

   ------------------------------------------------------------
   EL CRITERIO 4 YA LO GARANTIZA EL ESQUEMA
   ------------------------------------------------------------

   *«Los documentos ya emitidos deben conservar el precio que
   tenían.»* Medido: `ServiciosXOrdenesTrabajo.PrecioUnitario` y
   `DetalleServiciosXFacturas.PrecioUnitario` guardan **una copia**
   del precio, no una referencia a `Servicios.PrecioBase`.

   → Este tiquete **no construye nada** para ese criterio: lo
   verifica. Y vale la pena, porque atrapa el defecto contrario —si
   alguien hubiera leído el precio con un `JOIN` en vez de copiarlo,
   **cambiar una tarifa reescribiría el historial completo del
   taller**—.

   La excepción medida: **`ServiciosXCotizaciones` no tiene columna
   de precio**, sólo `HorasManoObra` y `CostoManoObra`. El total de
   una cotización se calcula con esas dos, que también son copias,
   así que tampoco se mueve. Está verificado en el PR.
   ============================================================ */

/* ------------------------------------------------------------
   Los permisos del módulo  (#79, §2.a)

   Medido: **`servicios` no tenía ninguna clave.**

   Se crean dos, y la distinción es el punto del criterio 1:
   **`servicios/modificar-precio` es aparte de
   `servicios/modificar`**, porque se puede poder corregir el nombre
   de un servicio sin poder cambiar su tarifa.

   `servicios/consultar` va a los roles que ya consultan
   inventario y órdenes —quien cotiza necesita ver la tarifa— y
   **`modificar-precio` sólo a Administrador**.

   **Coordinar con el #78**, que es el dueño del catálogo: si los
   dos siembran, el `NOT EXISTS` evita duplicar filas, pero **no
   evita dos nombres distintos para la misma clave**.
   ------------------------------------------------------------ */
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'servicios', 1
FROM (VALUES
        ('servicios/consultar',       'Ver el catálogo de servicios y sus tarifas'),
        ('servicios/modificar-precio', 'Modificar el precio base de un servicio')
     ) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
GO

/* La consulta, a quien ya consulta inventario: es el mismo trabajo de catálogo. */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'servicios/consultar') AS nuevo
WHERE EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr
              INNER JOIN dbo.Permisos p ON p.PermisoID = pr.PermisoID
              WHERE pr.RolID = r.RolID AND p.Nombre = 'inventario/consultar')
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* El precio, **sólo Administrador**: es la tarifa del taller. */
INSERT INTO dbo.PermisosXRoles (RolID, PermisoID)
SELECT r.RolID, nuevo.PermisoID
FROM dbo.Roles r
CROSS JOIN (SELECT PermisoID FROM dbo.Permisos WHERE Nombre = 'servicios/modificar-precio') AS nuevo
WHERE r.Nombre = 'Administrador'
  AND NOT EXISTS (SELECT 1 FROM dbo.PermisosXRoles pr WHERE pr.RolID = r.RolID AND pr.PermisoID = nuevo.PermisoID);
GO

/* ------------------------------------------------------------
   sp_Servicios_Listar  (#79; el #78 lo extiende)

   El catálogo con su categoría y su impuesto resueltos, que es lo
   que la pantalla necesita para poder cambiar una tarifa con
   contexto.

   Trae además **cuántos documentos usan el servicio**: es lo que
   hace visible el criterio 4 —«esto ya está en 3 órdenes y esas no
   se van a mover»— antes de tocar el precio.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Servicios_Listar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Servicios_Listar;
GO

CREATE PROCEDURE dbo.sp_Servicios_Listar
    @ServicioID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        s.ServicioID,
        s.CodigoInterno,
        s.Nombre,
        s.Descripcion,
        s.CategoriaServicioID,
        Categoria = cs.Nombre,
        s.PrecioBase,
        s.ImpuestoID,
        PorcentajeImpuesto = i.Porcentaje,
        s.Estado,
        /* Lo que el criterio 4 protege: documentos que ya congelaron su copia del precio. */
        UsosEnOrdenes = (SELECT COUNT(*) FROM dbo.ServiciosXOrdenesTrabajo x WHERE x.ServicioID = s.ServicioID),
        UsosEnCotizaciones = (SELECT COUNT(*) FROM dbo.ServiciosXCotizaciones x WHERE x.ServicioID = s.ServicioID)
    FROM dbo.Servicios s
    /*
     * `CategoriasServicios.CategoriaServicioID`, no `CategoriaServicioID`: otro nombre desalineado del
     * esquema, como `CategoriasVehiculos.CategoriaVehiculoID` (§11.7 de la guía). **No se renombra nada.**
     */
    LEFT JOIN dbo.CategoriasServicios cs ON cs.CategoriaServicioID = s.CategoriaServicioID
    LEFT JOIN dbo.Impuestos i ON i.ImpuestoID = s.ImpuestoID
    WHERE (@ServicioID IS NULL OR s.ServicioID = @ServicioID)
    ORDER BY s.Nombre ASC;
END;
GO

/* ------------------------------------------------------------
   sp_Servicios_ActualizarPrecio  (#79, criterios 5 y 6)

   **Devuelve el precio anterior y el nuevo**, porque el llamador
   los necesita para la bitácora del criterio 3 y la pantalla para
   la confirmación del criterio 2.

   El `UPDLOCK` no es decorativo: sin él, dos cambios simultáneos
   leen el mismo «anterior» y la bitácora registra dos veces el
   mismo salto de precio, perdiendo uno de los dos valores
   intermedios. Es la misma carrera que el #87 describe para las
   existencias.

   La transacción **la abre el servicio** para que la bitácora
   obligatoria entre en ella, así que este procedimiento usa el
   patrón anidado: abre sólo si nadie la abrió.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Servicios_ActualizarPrecio', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Servicios_ActualizarPrecio;
GO

CREATE PROCEDURE dbo.sp_Servicios_ActualizarPrecio
    @ServicioID   INT,
    @PrecioBase   DECIMAL(9, 2)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    /*
     * Criterio 5, con el literal exacto. `PrecioBase` es `NOT NULL` pero **la base no impide el cero ni
     * el negativo**, así que la regla vive acá además del DTO: un `curl` no pasa por el DTO.
     */
    IF ISNULL(@PrecioBase, 0) <= 0
    BEGIN
        THROW 51301, 'El precio debe ser mayor a cero.', 1;
    END

    DECLARE @Propia BIT = CASE WHEN @@TRANCOUNT = 0 THEN 1 ELSE 0 END;

    BEGIN TRY
        IF @Propia = 1
        BEGIN
            BEGIN TRANSACTION;
        END

        /*
         * El anterior se lee **dentro de la transacción y con candado**: leerlo antes dejaría que otro
         * cambio se colara entremedio y la bitácora diría que el precio pasó de A a C cuando en
         * realidad pasó de B a C.
         */
        DECLARE @PrecioAnterior DECIMAL(9, 2);

        SELECT @PrecioAnterior = s.PrecioBase
        FROM dbo.Servicios s WITH (UPDLOCK, HOLDLOCK)
        WHERE s.ServicioID = @ServicioID;

        IF @PrecioAnterior IS NULL
        BEGIN
            THROW 51302, 'El servicio indicado no existe.', 1;
        END

        UPDATE dbo.Servicios
        SET PrecioBase = @PrecioBase
        WHERE ServicioID = @ServicioID;

        IF @Propia = 1
        BEGIN
            COMMIT TRANSACTION;
        END

        /*
         * Los dos valores, para la bitácora del criterio 3 y la confirmación del criterio 2. El
         * llamador **no puede recalcular el anterior** después del `UPDATE`: por eso viaja acá.
         */
        SELECT
            ServicioID     = @ServicioID,
            PrecioAnterior = @PrecioAnterior,
            PrecioNuevo    = @PrecioBase;
    END TRY
    BEGIN CATCH
        IF @Propia = 1 AND @@TRANCOUNT > 0
        BEGIN
            ROLLBACK TRANSACTION;
        END;

        THROW;
    END CATCH
END;
GO
