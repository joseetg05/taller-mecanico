# Arranque — #90 Actualización automática de existencias

> Documento de acción para el tiquete
> [#90 [INV-06]](https://github.com/joseetg05/taller-mecanico/issues/90).
> Leer antes: `docs/TIQUETE-87.md` (el procedimiento del que todo esto depende) y
> `docs/TIQUETE-70.md` (el consumo de repuestos en la orden, que es la única de las tres fuentes que
> hoy existe).
> Estimación del tablero: 8 puntos, prioridad alta, labels `backend`, `inventario`, `transversal`.

---

## 1. Dónde encaja

Es el tiquete **transversal** del módulo: dice que las existencias se muevan solas cuando se confirma una
compra, una venta o un consumo. No tiene pantalla —el criterio 7 ni menciona PrimeReact— y su valor está
en el criterio 4: **que nunca quede un documento confirmado sin su movimiento, ni al revés**.

Y acá lo primero que hay que decir en voz alta: **de las tres fuentes, dos no existen todavía.**

---

## 2. Punto de partida

Medido:

```
Compras   — 0 filas      DetallesCompras, EstadosCompras existen
Ventas    — 0 filas      DetallesVentas, EstadosVentas existen
Notificaciones — 0 filas (NotificacionID, TipoNotificacionID, Mensaje, UsuarioDestinoID,
                          TablaReferencia, RegistroReferenciaID, FechaGeneracion,
                          NotificacionLeida, EnviadaPorCorreo)
TiposNotificaciones — 0 filas
Productos.ExistenciaMinima, .ExistenciaMaxima  ← existen
```

Y `sql/procedimientos/` **no tiene todavía** `compras.sql` ni `ventas.sql`: las compras son el **#96 en
adelante** y las ventas el **#101 en adelante**.

| Criterio | Estado |
|---|---|
| 1 — La compra confirmada suma | **El módulo de compras no existe** (§2.a) |
| 2 — La venta confirmada resta | **El módulo de ventas no existe** (§2.a) |
| 3 — El consumo en orden descuenta | **Ésta sí se puede hacer, y es el #70** (§2.b) |
| 4 — `ROLLBACK` completo de punta a punta | Lo verificable de verdad (§2.c) |
| 5 — Alerta al llegar al mínimo | **`Notificaciones` existe** (§2.d) |
| 6 — `sp_ExistenciasProductos_Actualizar` | **Ojo: ya lo construyó el #87** (§2.e) |

### a) Dos de los tres criterios no se pueden verificar hoy

`Compras` y `Ventas` **están vacías** y sus módulos no están escritos. Así que los criterios 1 y 2 no
tienen dónde engancharse.

→ Lo honesto y lo útil: **este tiquete construye el contrato, no los tres llamadores.**

Concretamente: dejar **un procedimiento y un servicio** que compras y ventas van a invocar cuando
existan —`sp_ExistenciasProductos_Actualizar` recibiendo producto, bodega, cantidad, tipo, documento y
usuario— **más el comentario en `inventario.sql`** que diga qué tiene que llamar el #96 y el #101, y en
qué momento (dentro de su propia transacción, al confirmar, nunca al crear el borrador).

→ **Recomendación: implementá el criterio 3 completo y de punta a punta, el criterio 4 verificado con el
criterio 3, el criterio 5 completo, y el contrato listo para 1 y 2.** Y **decilo en el PR**, con los
números de tiquete: *los criterios 1 y 2 quedan implementados como contrato y se verifican en el #96 y
el #101.*

Lo que **no** hay que hacer es inventar tablas de compra, ni sembrar compras falsas, ni marcar el tiquete
como completo sin decir esto.

### b) La única fuente real es el consumo de repuestos del #70

El criterio 3 —*"descontarlos del inventario y registrar el movimiento con el número de orden como
documento de referencia"*— **sí** se puede hacer completo: el #70 registra el consumo de repuestos en la
orden.

Y ahí está el punto delicado: **el #70 probablemente ya descuenta algo, o no descuenta nada**. Las dos
posibilidades duelen distinto:

- Si el #70 no toca el inventario, este tiquete **lo conecta**.
- Si el #70 escribe existencias por su cuenta, este tiquete **tiene que hacerlo pasar por
  `_Insertar`** del #87 y borrar el camino viejo. Dos caminos que escriben existencias es exactamente lo
  que el criterio 4 quiere evitar.

→ **Medilo antes de escribir una línea**: leé `sql/procedimientos/ordenes.sql` y buscá si toca
`ExistenciasProductos`. Es la primera tarea del tiquete.

Y el documento de referencia tiene que ser **el número de orden** (`ORD-<año>-<4 dígitos>`), no el
`OrdenTrabajoID`: el criterio lo dice y es lo que alguien va a buscar en la lista de movimientos.

### c) El criterio 4 es lo que se puede probar de verdad, y se prueba en los dos sentidos

*"No debe quedar un documento confirmado sin su movimiento de inventario, ni al revés."* Son **dos**
pruebas, y la segunda se olvida siempre:

1. Romper `MovimientosInventario` y confirmar el consumo → **la orden no debe quedar modificada**.
2. Hacer fallar la orden después del movimiento → **no debe quedar el movimiento**.

La única forma de que las dos pasen es que **el llamador y el movimiento compartan la transacción**: el
procedimiento de la orden abre, llama a `_Insertar`, y `_Insertar` **no** hace `COMMIT` propio. Es el
patrón de transacción anidada que el #88 §2.a describe —`IF @@TRANCOUNT = 0 BEGIN TRAN`, y `COMMIT` sólo
si la abrió él—. Si `_Insertar` confirma siempre, el criterio 4 **es imposible de cumplir** y ninguna
prueba lo va a salvar.

Si ese patrón no quedó bien hecho en el #87 o el #88, **arreglalo acá**: es el tiquete que lo necesita.

### d) La alerta del criterio 5 tiene dónde vivir — y hay que sembrar su tipo

`Notificaciones` existe con todo lo que hace falta: `Mensaje`, `UsuarioDestinoID`, `TablaReferencia`,
`RegistroReferenciaID`, `NotificacionLeida`. Y `TiposNotificaciones` **está vacía**.

→ Sembrá el tipo —`'Existencia mínima'`— con `NOT EXISTS`, y generá la notificación **en la misma
operación** que el criterio 5 pide.

Tres decisiones concretas:

1. **A quién.** `UsuarioDestinoID` es una sola columna, así que una notificación va a **un** usuario. La
   alerta de inventario no es de nadie en particular: → generá **una por cada usuario con
   `inventario/consultar`**, o dejala con el usuario que hizo la operación y **anotá** que la
   notificación por rol es una limitación del esquema. → **Recomendación: una por usuario con la clave**,
   que es lo que el negocio espera y no requiere esquema nuevo.
2. **Cuándo.** *"En o por debajo"*: `ExistenciaPosterior <= ExistenciaMinima`. Y **sólo cuando cruza**
   —si la anterior ya estaba por debajo, no generes otra en cada salida— o el buzón se llena de la misma
   alerta. Esa comparación es fácil porque `_Insertar` tiene las dos: anterior y posterior.
3. **La existencia mínima es del producto, no de la bodega.** `Productos.ExistenciaMinima` es una sola
   por producto, mientras la existencia vive por bodega. → Compará contra **la suma de todas las
   bodegas**, no contra la de la bodega del movimiento; si no, un producto repartido en dos bodegas va a
   alertar sin motivo. **Anotalo**: es una decisión que se ve rara si no está escrita.

Y la notificación es **best-effort**, no transaccional: que una alerta no se pueda escribir **no** debe
tumbar un consumo de repuestos. Es lo contrario de la bitácora del #88 — y la razón es la regla de
`docs/GUIA-TECNICA.md` §7.3: el dato de la existencia ya quedó guardado en otro lado.

### e) El procedimiento que el criterio 6 pide ya existe en la práctica

El criterio 6 nombra `sp_ExistenciasProductos_Actualizar`. Pero **el #87 ya construyó** lo que hace eso:
`sp_MovimientosInventario_Insertar` actualiza la existencia y registra el movimiento en una transacción.

→ **No hagas dos procedimientos que escriban existencias.** Dos salidas:

1. Crear `sp_ExistenciasProductos_Actualizar` como **envoltorio delgado** que llama a `_Insertar` — cumple
   el criterio 6 al pie de la letra y no duplica lógica.
2. No crearlo y documentar que `_Insertar` es el punto único.

→ **Recomendación: la 1.** Cuesta diez líneas, cumple el criterio literalmente y deja **un solo lugar**
que escribe `ExistenciasProductos`. Que es, al final, de lo que se trata todo el tiquete.

---

## 3. Criterios de aceptación

1. Cuando se confirma una compra, el sistema debe aumentar automáticamente la existencia de cada
   producto comprado y registrar el movimiento correspondiente (INV-06, RF-047, RF-053, regla de negocio
   7).
2. Cuando se confirma una venta, el sistema debe disminuir automáticamente la existencia de cada
   producto vendido y registrar el movimiento (regla de negocio 6).
3. Cuando se consumen repuestos en una orden de trabajo, el sistema debe descontarlos del inventario y
   registrar el movimiento con el número de orden como documento de referencia (regla de negocio 5).
4. Cuando cualquiera de estas operaciones falla a mitad de camino, el sistema debe revertir la
   transacción completa: no debe quedar un documento confirmado sin su movimiento de inventario, ni al
   revés (RNF-008).
5. Cuando la actualización deja un producto en o por debajo de su existencia mínima, el sistema debe
   generar la alerta correspondiente en la misma operación (RF-049).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_ExistenciasProductos_Actualizar`—, versionados en
   `sql/procedimientos/inventario.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system actual.

---

## 4. Lo que hay que construir

- **Primero: medir qué hace hoy el #70** con las existencias (§2.b).
- **`sp_ExistenciasProductos_Actualizar`** como envoltorio de `_Insertar` (§2.e).
- **El patrón de transacción anidada** en `_Insertar`, verificado en los dos sentidos (§2.c).
- **La conexión del consumo de repuestos** del #70, con el número de orden como documento de referencia
  (§2.b), y el camino viejo **borrado** si existía.
- **La semilla de `TiposNotificaciones`** y la alerta de existencia mínima, best-effort, sólo al cruzar,
  contra la suma de bodegas (§2.d).
- **El contrato documentado** para compras (#96) y ventas (#101), en el encabezado de `inventario.sql`
  (§2.a).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# §2.b — lo primero
grep -n "ExistenciasProductos" sql/procedimientos/ordenes.sql

Q "SELECT ProductoID, ExistenciaMinima FROM Productos"
Q "SELECT ProductoID, SUM(ExistenciaActual) FROM ExistenciasProductos GROUP BY ProductoID"

# criterio 3 — consumir un repuesto en una orden
curl -s -b $C -X POST $A/ordenes/<id>/repuestos/<n>/consumir -H 'Content-Type: application/json' \
  -d '{"cantidad":2}'
Q "SELECT TOP 2 t.Nombre, m.Cantidad, m.DocumentoReferencia, m.ExistenciaAnterior, m.ExistenciaPosterior
   FROM MovimientosInventario m JOIN TiposMovimientosInventario t
   ON t.TipoMovInventarioID=m.TipoMovInventarioID ORDER BY m.MovInventarioID DESC"
# el documento tiene que ser ORD-2026-000N, no el id

# criterio 5 — bajar al mínimo
Q "UPDATE Productos SET ExistenciaMinima = 100 WHERE ProductoID=1"
curl -s -b $C -X POST $A/ordenes/<id>/repuestos/<n>/consumir -H 'Content-Type: application/json' -d '{"cantidad":1}'
Q "SELECT Mensaje, UsuarioDestinoID, TablaReferencia, RegistroReferenciaID FROM Notificaciones"
# §2.d: consumir otra vez NO debe generar una segunda alerta
curl -s -b $C -X POST $A/ordenes/<id>/repuestos/<n>/consumir -H 'Content-Type: application/json' -d '{"cantidad":1}'
Q "SELECT COUNT(*) FROM Notificaciones"
Q "UPDATE Productos SET ExistenciaMinima = <original> WHERE ProductoID=1"

# criterio 4 — LAS DOS DIRECCIONES (§2.c)
Q "EXEC sp_rename 'dbo.MovimientosInventario','M_off'"
curl -s -b $C -X POST $A/ordenes/<id>/repuestos/<n>/consumir -H 'Content-Type: application/json' -d '{"cantidad":1}'
Q "SELECT Cantidad, CantidadConsumida FROM RepuestosXOrdenTrabajo WHERE OrdenTrabajoID=<id>"  # sin cambio
Q "EXEC sp_rename 'dbo.M_off','MovimientosInventario'"

Q "EXEC sp_rename 'dbo.RepuestosXOrdenTrabajo','R_off'"
curl -s -b $C -X POST $A/ordenes/<id>/repuestos/<n>/consumir -H 'Content-Type: application/json' -d '{"cantidad":1}'
Q "SELECT COUNT(*) FROM MovimientosInventario WHERE DocumentoReferencia LIKE 'ORD-%'"   # sin nuevas
Q "EXEC sp_rename 'dbo.R_off','RepuestosXOrdenTrabajo'"

# la alerta es best-effort (§2.d): sin Notificaciones, el consumo debe funcionar
Q "EXEC sp_rename 'dbo.Notificaciones','N_off'"
curl -s -b $C -X POST $A/ordenes/<id>/repuestos/<n>/consumir -H 'Content-Type: application/json' -d '{"cantidad":1}'
Q "EXEC sp_rename 'dbo.N_off','Notificaciones'"

# limpieza: revertí existencias, notificaciones y consumos de prueba
```

Checklist antes de pedir revisión:

- [ ] Medido y resuelto qué hacía el #70 con las existencias; **un solo camino** las escribe (§2.b)
- [ ] `sp_ExistenciasProductos_Actualizar` existe y **delega** en `_Insertar` (§2.e)
- [ ] El criterio 4 verificado **en las dos direcciones** (§2.c)
- [ ] El documento de referencia es **el número de orden**, no el id
- [ ] La alerta se genera **sólo al cruzar**, contra la **suma** de bodegas, y es **best-effort** (§2.d)
- [ ] `TiposNotificaciones` sembrada con `NOT EXISTS`
- [ ] El **contrato para el #96 y el #101** escrito en `inventario.sql` (§2.a)
- [ ] El PR dice que los criterios 1 y 2 quedan como contrato y se verifican en el #96 y el #101
- [ ] Existencias, notificaciones y consumos **restaurados**; `sys.tables` en **76**; `tsc` y `lint`
      limpios

---

## 6. Trampas

1. **Dos de los tres criterios no son verificables hoy** (§2.a): construí el contrato y **decilo**. No
   siembres compras falsas.
2. **Puede haber ya un camino que escribe existencias** (§2.b): medilo antes de empezar y borralo.
3. **El criterio 4 se prueba en dos direcciones** (§2.c). La segunda se olvida siempre.
4. **Si `_Insertar` hace `COMMIT` propio, el criterio 4 es imposible** (§2.c).
5. **La alerta, sólo al cruzar y contra la suma de bodegas** (§2.d), o el buzón se llena y alerta sin
   motivo.
6. **La alerta es best-effort** (§2.d): al contrario de la bitácora del #88.
7. **No dupliques el procedimiento** (§2.e): envoltorio delgado.
8. **El documento de referencia es el número de orden**, no el id.
9. **Los procedimientos se aplican a mano.**
10. **En el PR usar `Closes #90`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Ocho puntos en el tablero, pero **lo que se puede entregar hoy es menos**: el criterio 3 completo, el 4
verificado, el 5 completo y el contrato para 1 y 2. Eso es honesto y es lo que corresponde — y va
**último** del bloque de inventario, con el #86, #87, #88 y #89 ya hechos.

Cuando lleguen el #96 y el #101, ese contrato es lo que van a usar, y si quedó bien escrito, los dos
criterios que hoy no se pueden probar se cumplen sin tocar este código.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/90-actualizacion-automatica-de-existencias
# ... trabajo
git add -A && git commit -m "feat(inventario): actualizacion automatica de existencias y alerta de minimo (#90)"
git push -u origin feat/90-actualizacion-automatica-de-existencias
```
