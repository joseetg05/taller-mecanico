# Guía de pruebas — Taller Mecánico

No hay tests automatizados (§12 de `GUIA-TECNICA.md`). La verificación es manual, y
esto es cómo se hace para que sirva de algo.

La regla de fondo: **un 200 no es una prueba**. Casi todos los defectos que este
proyecto encontró tarde devolvían 200 y se veían bien en pantalla. Probar es
comparar lo que la pantalla dice contra lo que la base guardó.

---

## Índice

1. [Las dos bases, y cuál usar](#1-las-dos-bases-y-cuál-usar)
2. [Levantar el entorno para probar](#2-levantar-el-entorno-para-probar)
3. [Prueba de humo: la cadena completa](#3-prueba-de-humo-la-cadena-completa)
4. [Cómo verificar contra la base](#4-cómo-verificar-contra-la-base)
5. [Probar en el navegador](#5-probar-en-el-navegador)
6. [Limpiar lo que la prueba dejó](#6-limpiar-lo-que-la-prueba-dejó)
7. [Trampas que ya nos costaron tiempo](#7-trampas-que-ya-nos-costaron-tiempo)
8. [Checklist antes de abrir el PR](#8-checklist-antes-de-abrir-el-pr)

---

## 1. Las dos bases, y cuál usar

Hay dos, y **no son iguales**:

| | Docker local | Hosting (Plesk) |
|---|---|---|
| Host | `localhost:1433` | `tiusr23pl.cuc-carrera-ti.ac.cr` |
| Versión | SQL Server 2022 | **SQL Server 2019** (compat. 150) |
| Base | `tiusr23pl_TallerMecanicoDB` | `tiusr23pl_TallerMecanicoDB` |
| Procedimientos | **265** (todos) | **197** |
| Datos de negocio | semillas de prueba | prácticamente vacío |

**Para desarrollar y probar: el Docker local.** Tiene los 265 procedimientos y
datos con los que se puede ver algo.

**El hosting es la referencia del esquema**, no el ambiente de pruebas. Cuando el
documento de un tiquete y la base se contradicen, gana la base — y «la base» quiere
decir el hosting.

> **Los 68 procedimientos que faltan en el hosting no es un olvido.** El bloque
> #91–#120 no se aplicó allá porque sus semillas usan nombres de catálogo distintos
> a los que el hosting ya tiene sembrados (p. ej. `EstadosGarantias`: el hosting
> dice *Activa/Cancelada*, la semilla insertaría *Vigente/Anulada*) y, al ser
> `NOT EXISTS` por nombre, **agregarían filas en paralelo** en vez de reusar las
> existentes. Está pendiente de decisión.

### La trampa de la versión

El local es 2022 y el destino es 2019. Hay sintaxis que **compila local y revienta
en el hosting**:

- `STRING_AGG(...) WITHIN GROUP (ORDER BY ...)` → `WITHIN GROUP` es exclusiva de
  2022. Usar `STRING_AGG` sin ella.
- `GREATEST` / `LEAST`, `DATE_BUCKET`, `GENERATE_SERIES`, `IS DISTINCT FROM` → no
  existen en 2019.

Si escribiste SQL nuevo, **aplicalo también contra el hosting** aunque desarrolles
en local. Es la única forma de saber que va a funcionar:

```bash
docker cp sql/procedimientos/tuarchivo.sql taller-sqlserver:/tmp/x.sql
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd \
  -S tiusr23pl.cuc-carrera-ti.ac.cr -U AdminTallerMecanico -P '<clave>' -C \
  -d tiusr23pl_TallerMecanicoDB -i /tmp/x.sql 2>&1 | grep -iE "error|invalid|msg "
```

### Cambiar de base

`apps/api/.env` no se versiona. Para apuntar a uno u otro:

```bash
# local (lo normal)
DB_HOST=localhost
DB_USER=sa
DB_PASSWORD=Taller_2026!

# hosting (sólo para verificar esquema; ojo: le faltan 68 procedimientos)
DB_HOST=tiusr23pl.cuc-carrera-ti.ac.cr
DB_USER=AdminTallerMecanico
DB_PASSWORD=<la del hosting>
```

**Cambiar el `.env` obliga a reiniciar la API**, y reiniciarla **invalida la
sesión** del navegador: hay que volver a entrar. Si una pantalla te redirige al
login sin razón aparente, es esto.

---

## 2. Levantar el entorno para probar

El detalle está en §2 de `GUIA-TECNICA.md`. Lo mínimo:

```bash
docker start taller-sqlserver          # la base
cd apps/api && npm run start:dev       # API en :3001
cd apps/web && npm run dev             # front en :3000
```

Antes de probar, **aplicá los procedimientos de tu rama**. Cambiar de rama cambia
los `.sql` en disco pero **no** lo que hay en la base:

```bash
for f in sql/procedimientos/*.sql; do
  docker cp "$f" taller-sqlserver:/tmp/$(basename "$f")
  docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd \
    -S localhost -U sa -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB \
    -i /tmp/$(basename "$f") 2>&1 | grep -iE "error|invalid|msg "
done
```

Silencio = todo aplicó. Y verificá que compila, que es gratis y atrapa mucho:

```bash
cd apps/api && npx tsc --noEmit
cd apps/web && npx tsc --noEmit
```

### Comprobar que la API está viva de verdad

```bash
lsof -i :3001 | grep LISTEN         # ¿quién tiene el puerto?
tail -20 /tmp/api-dev.log           # ¿arrancó o murió al arrancar?
```

Esto no es paranoia: **un proceso viejo de Node puede quedar sirviendo código
compilado obsoleto en el mismo puerto**, y las ediciones «no tienen efecto» sin que
nada falle. Ya pasó. Si algo no cambia por más que lo edites, mirá el PID.

---

## 3. Prueba de humo: la cadena completa

Si tocaste algo transversal (esquema, permisos, un `sp_*_Listar`, la sesión), corré
esta cadena. Es la que recorre el negocio de punta a punta y **cada paso verifica
el efecto del anterior**.

Los números son los reales de una corrida sobre las semillas del local:

| # | Paso | Qué tiene que pasar |
|---|---|---|
| 1 | Login `admin` / `admin123` | 200, y el rol Administrador trae sus 76 permisos |
| 2 | Crear proveedor | 201 |
| 3 | Registrar compra (25 × ₡5 000) | 201, total **₡141 250** (con 13 % IVA), estado *Pendiente de confirmación* |
| 4 | **Verificar que la existencia NO cambió** | sigue en 10 — registrar no mueve inventario |
| 5 | Confirmar la compra | 200 → existencia **10 → 35** |
| 6 | Registrar venta (5 × ₡8 500) | 201, total **₡48 025** → existencia **35 → 30** |
| 7 | Emitir factura (2 × ₡30 000) | 201, total **₡67 800** |
| 8 | Cobrar ₡30 000 (parcial) | 201 → saldo **₡37 800**, estado **Parcialmente pagada** |
| 9 | Registrar garantía sobre una orden | 201, vencimiento a **+90 días** exactos |

El paso 4 es el más fácil de saltarse y el más valioso: distingue «el inventario se
mueve» de «el inventario se mueve **cuando corresponde**».

Al final, el kardex tiene que contar la misma historia:

```sql
SELECT TOP 5 mi.MovInventarioID, tm.Codigo, tm.Factor, mi.Cantidad,
       mi.ExistenciaAnterior, mi.ExistenciaPosterior, mi.DocumentoReferencia
FROM MovimientosInventario mi
JOIN TiposMovimientosInventario tm ON tm.TipoMovInventarioID = mi.TipoMovInventarioID
ORDER BY mi.MovInventarioID DESC;
```

Esperado: un `COMPRA` con `Factor = 1` (10 → 35) y un `VENTA` con `Factor = -1`
(35 → 30), cada uno con su `DocumentoReferencia`.

---

## 4. Cómo verificar contra la base

### El comando

```bash
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB \
  -Q "SET NOCOUNT ON; SELECT ..."
```

`SET NOCOUNT ON` quita el ruido de «(N rows affected)». Y para escribir:

> **`SET QUOTED_IDENTIFIER ON;` antes de cualquier INSERT/UPDATE/DELETE manual.**
> El hosting y el local tienen **ocho índices filtrados** (Clientes, Servicios,
> Facturas, Proveedores, Productos, Empleados ×2, Notificaciones) y SQL Server
> exige esa opción para escribir en esas tablas. Sin ella:
> `DELETE failed because the following SET options have incorrect settings: 'QUOTED_IDENTIFIER'`.

### No confíes en el nombre que esperabas

Varios nombres no son los obvios. Antes de escribir un `SELECT`, confirmá:

```sql
SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'LaTabla';
```

Los que ya nos hicieron perder tiempo:

| se esperaba | es en realidad |
|---|---|
| `ExistenciasProductos.CantidadDisponible` | `ExistenciaActual` |
| `MovimientosInventario.MovimientoInventarioID` | `MovInventarioID` |
| `RepuestosXOrdenesTrabajo` | `RepuestosXOrdenTrabajo` (singular) |
| `Permisos.Modulo` | `ModuloRuta` |
| `CategoriasVehiculos.CatVehiculoID` | `CategoriaVehiculoID` |
| `HistorialEstadosOrdenesTrabajo.HistorialEstadoOTID` | `HistorialEstadoOrdenTrabajoID` |

### Probar la API sin navegador

```bash
curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}' \
  -c /tmp/ck.txt -o /dev/null -w 'login: %{http_code}\n'

curl -s http://localhost:3001/api/citas -b /tmp/ck.txt | python3 -m json.tool | head -30
```

**Mirá el cuerpo, no sólo el código.** Es exactamente así como se detecta el
defecto de la sección siguiente.

---

## 5. Probar en el navegador

### Un 200 no significa que el dato llegó

El defecto más caro que encontramos: `sp_Citas_Listar` devolvía la columna
`Puesto`, pero el servicio leía `fila.Especialidad`. En JavaScript una propiedad
que no existe es `undefined`, no un error, así que el `?? null` la convertía en
`null`. **La API respondía 200** y el puesto del mecánico simplemente no aparecía
en pantalla.

Y `tsc` tampoco lo detectó, porque el `itemTemplate` de la pantalla traía un tipo
escrito a mano:

```tsx
// así estaba: TypeScript no tiene con qué avisar
itemTemplate={(mecanico: { nombre: string; especialidad?: string | null }) => ...}

// así va: si el campo se renombra, la compilación rompe
itemTemplate={(mecanico: OpcionDeCita) => ...}
```

**Moraleja para probar:** por cada campo que la pantalla debe mostrar, confirmá que
llega con valor. Que la fila se pinte no alcanza.

**Moraleja para escribir:** nunca anotes a mano la forma de algo que ya tiene tipo.
Esa anotación desactiva la única red que te queda.

### Revisar la red y la consola

En cada pantalla que toques, mirá **todas** las peticiones —no sólo la que te
interesa— buscando cualquier cosa que no sea 2xx/304. Ahí aparecen las rutas
muertas: cuando el backend renombra `catalogos/sugerencias` a `catalogos/puestos`,
el 404 sólo se ve acá.

### Automatizar el navegador: dos trampas de PrimeReact

- **`InputNumber` confirma al perder el foco.** Escribir un valor y leer el estado
  sin salir del campo da el valor anterior. Y poner el `value` del DOM por script
  **no** actualiza React: hay que teclear de verdad y después `Tab`. El síntoma es
  un botón «Agregar» que sigue deshabilitado con el campo aparentemente lleno.
- **Los paneles de `Dropdown` se renderizan en el tick siguiente.** Abrir el panel
  y leer las opciones en la misma llamada devuelve vacío. Abrir y elegir en llamadas
  separadas, o usar clics reales de la herramienta en vez de `.click()` por script.

### No borres `.next` con el dev server arriba

Rompe el servidor de desarrollo (`Cannot find module './undefined'`, o
`ENOENT middleware-manifest.json`) y no es un bug de tu código. Si ya pasó: matá el
proceso y `npm run dev` otra vez.

---

## 6. Limpiar lo que la prueba dejó

Probar escribiendo deja filas. **Borralas**, y en orden inverso a como se crearon
por las claves foráneas:

```sql
SET QUOTED_IDENTIFIER ON;

DELETE FROM TiposCoberturaXGarantias WHERE GarantiaID = @g;
DELETE FROM Garantias               WHERE GarantiaID = @g;
DELETE FROM PagosFacturas           WHERE FacturaID  = @f;
DELETE FROM DetalleServiciosXFacturas WHERE FacturaID = @f;
DELETE FROM DetalleProductosXFacturas WHERE FacturaID = @f;
DELETE FROM Facturas                WHERE FacturaID  = @f;
DELETE FROM DetallesVentas          WHERE VentaID    = @v;
DELETE FROM Ventas                  WHERE VentaID    = @v;
DELETE FROM DetallesCompras         WHERE CompraID   = @c;
DELETE FROM Compras                 WHERE CompraID   = @c;

-- el inventario no se «desmueve» solo: hay que borrar el kardex y restaurar
DELETE FROM MovimientosInventario WHERE DocumentoReferencia IN ('COM-…','VEN-…');
UPDATE ExistenciasProductos SET ExistenciaActual = 10 WHERE ProductoID = 3;

-- registrar una compra asocia el producto al proveedor: hay que soltarlo primero
DELETE FROM ProductosXProveedores WHERE ProveedorID = @p;
DELETE FROM ContactosProveedor    WHERE ProveedorID = @p;
DELETE FROM Proveedores           WHERE ProveedorID = @p;
```

Dos cosas que sorprenden:

- **El inventario no se restaura al borrar la compra.** Hay que borrar los
  movimientos **y** devolver `ExistenciaActual` a mano.
- **`ProductosXProveedores` se llena solo** al registrar una compra. Si no lo
  borrás primero, el `DELETE` del proveedor falla por FK.

Y confirmá que quedó limpio:

```sql
SELECT 'proveedores' t, COUNT(*) n FROM Proveedores
UNION ALL SELECT 'compras',  COUNT(*) FROM Compras
UNION ALL SELECT 'ventas',   COUNT(*) FROM Ventas
UNION ALL SELECT 'facturas', COUNT(*) FROM Facturas
UNION ALL SELECT 'garantias',COUNT(*) FROM Garantias;
```

---

## 7. Trampas que ya nos costaron tiempo

Complementa §11 de `GUIA-TECNICA.md`. Todas pasaron de verdad.

**`@IsOptional` no salta la cadena vacía.** Sólo salta `undefined` y `null`. Con
`@IsOptional() @IsEmail()` y un formulario que manda `correo: ''`, el alta responde
400 quejándose del formato de un campo que el usuario dejó en blanco. El proyecto lo
resuelve con el helper `VacioEsAusente` (está en diez DTOs). **Probá siempre el alta
con todos los opcionales vacíos**: ese camino no lo prueba nadie y es el que rompe.

**`Bitacoras` rechaza y nadie se entera.** La tabla exige
`TipoOperacion IN ('INSERT','UPDATE','DELETE')` y coherencia entre valores
anteriores y nuevos, así que un evento de login no entra.
`BitacorasService` atrapa el error y sigue —correcto, el negocio no debe
revertirse—, pero el efecto es que **la bitácora puede no estar registrando nada** y
la pantalla se ve idéntica. Verificá con un `SELECT`, nunca por la UI.

**Los `CHECK` del hosting rechazan datos que el local acepta.** Ya nos frenaron:

- `CH_Clientes_Telefono_Correo` y `CH_Empleados_Telefono_Correo`: exigen **teléfono
  o correo**. Un alta sin ninguno de los dos falla.
- `CH_Empleados_FechaContratacion`: no puede ser futura. Ojo con la zona horaria
  del servidor de base contra la del proceso.

**Un log viejo parece un fallo actual.** `tail` del log muestra errores de antes de
tu arreglo. Cuando algo «sigue fallando», volvé a ejecutar la petición en vez de
leer el log.

**Nunca escribas en el hosting para probar.** Es la base real. Se lee y se inspecciona;
las pruebas con escritura van contra el local.

---

## 8. Checklist antes de abrir el PR

- [ ] `npx tsc --noEmit` en `apps/api` **y** en `apps/web`, los dos en 0.
- [ ] Los `.sql` que tocaste aplican **sin error en local y en el hosting**.
- [ ] Cada `.sql` nuevo abre con `SET QUOTED_IDENTIFIER ON;`.
- [ ] Sin `WITHIN GROUP`, `GREATEST`, `LEAST` ni `FOR XML PATH ... .value(...)`.
- [ ] Cada criterio del tiquete, probado y con la evidencia (`curl`, `SELECT` o lo
      que se vio en pantalla) en la descripción del PR.
- [ ] Probaste el alta **con los opcionales vacíos**.
- [ ] Para cada campo nuevo en pantalla: confirmaste que **llega con valor**, no
      sólo que la fila se pinta.
- [ ] Revisaste la pestaña de red completa buscando algo que no sea 2xx/304.
- [ ] Borraste los datos de prueba y lo verificaste con un conteo.
- [ ] Lo que quedó sin verificar, **está dicho en el PR**. Es la convención §9.7 de
      la guía técnica: un PR se entrega verificado, no compilado.
