# Arranque — #89 Trasladar existencias entre bodegas

> Documento de acción para el tiquete
> [#89 [INV-05]](https://github.com/joseetg05/taller-mecanico/issues/89).
> Leer antes: `docs/TIQUETE-87.md` (§2.b: el candado y el `MERGE`) y `docs/TIQUETE-86.md`
> (§2.d: `Productos.BodegaID` contra `ExistenciasProductos`).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `inventario`.

---

## 1. Dónde encaja

Es **el único movimiento que toca dos bodegas**, y por eso el único donde la existencia **total** no
cambia. Eso lo hace fácil de verificar —la suma antes y después tiene que ser idéntica— y difícil de
hacer bien: son dos filas de existencia y dos movimientos, todo o nada.

Va **después del #87**, y el #87 ya debería estar **rechazando** el tipo «traslado entre bodegas» en su
procedimiento general (§2.d de ese documento).

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Producto, cantidad, origen y destino | Por construir |
| 2 — Origen igual a destino | Por construir; **la base no lo impide** |
| 3 — Existencia insuficiente en el origen | Reusa la validación del #87 (§2.b) |
| 4 — Una sola transacción, total sin cambios | Lo central (§2.a) |
| 5 — **Los movimientos**, en plural | **Son dos, y el tipo es uno** (§2.c) |
| 6 — `sp_MovimientosInventario_Trasladar` con transacción | `inventario.sql` del #86 |

### a) Cuatro escrituras, una transacción, y el orden importa

Un traslado son **cuatro** cambios: resta en la existencia del origen, suma en la del destino, y **dos**
filas en `MovimientosInventario`. Los cuatro o ninguno.

Dos cuidados concretos:

1. **La fila del destino puede no existir.** Es exactamente el defecto que el #87 §2.b señala: la `PK` de
   `ExistenciasProductos` es `(ProductoID, BodegaID)`, y trasladar a una bodega donde ese producto nunca
   estuvo es **el caso normal** de este tiquete, no el raro. `MERGE` o `IF NOT EXISTS … INSERT`.
2. **Tomá los candados en un orden fijo** —por ejemplo, por `BodegaID` ascendente— y no en el orden
   origen→destino. Si dos traslados cruzados corren a la vez (A→B y B→A), cada uno bloquea la fila que
   el otro necesita y quedan en *deadlock*. Con un orden fijo, uno espera al otro y los dos terminan.
   Es una línea de código y es la clase de error que sólo aparece en producción.

Y **reusá `_Insertar` del #87** para las dos filas, con el manejo de transacción anidada que el #88 §2.a
describe. No copies el candado, el `MERGE` ni el cálculo de anterior/posterior: ya existen.

### b) La existencia se comprueba **por bodega**, no total

El criterio 3 dice *"la bodega de origen no tiene existencia suficiente"*. Es una distinción real: el
producto puede tener 50 unidades en total y sólo 2 en la bodega de la que se quiere sacar.

→ La comprobación va contra `ExistenciasProductos WHERE ProductoID = @P AND BodegaID = @Origen`, **dentro
del candado**. Si se comprueba antes de tomar el candado, dos traslados simultáneos pasan los dos.

Y acá **no** hay autorización que salte la validación: a diferencia del #87 y del #88, un traslado que
deja el origen en negativo no tiene sentido de negocio —el material no se movió si no estaba—. → **Sin
`@PermiteNegativo`.** Si se quiere reusar `_Insertar`, pasale la marca en `0` siempre, y escribilo en el
comentario del procedimiento para que nadie lo «unifique» después.

### c) El criterio 5 pide «los movimientos» y hay un solo tipo

Los nueve tipos del #87 incluyen **uno**: «traslado entre bodegas». Pero el traslado necesita **dos**
filas —una salida del origen y una entrada al destino— y las dos con el mismo tipo.

→ Eso funciona, con dos condiciones:

1. **`Cantidad` positiva en las dos** y la dirección deducida de la bodega. Como el tipo es el mismo, la
   única forma de saber si una fila es la entrada o la salida es… no hay ninguna. → **Ligalas por el
   `DocumentoReferencia`**: un mismo texto en las dos filas, algo como `TRA-<año>-<consecutivo>` o, más
   simple, `TRA-<MovInventarioID de la primera>`. Sin eso, la lista de movimientos va a mostrar dos
   filas idénticas salvo la bodega y nadie va a poder reconstruir el par.
2. **Que `Observaciones` diga el destino y el origen** («Traslado a Bodega norte» / «Traslado desde
   Bodega principal»). Es lo que hace legible la pantalla del #87.

Si preferís dos tipos —«traslado salida» y «traslado entrada»—, es más limpio, pero **contradice la
enumeración del criterio 2 del #87**, que lista nueve. → **Recomendación: un tipo y el documento de
referencia.** Y decilo en el PR.

### d) `Productos.BodegaID` no se toca

El #86 §2.d fijó que **`ExistenciasProductos` es la verdad** y `Productos.BodegaID` es sólo la bodega por
defecto. → Un traslado **no** cambia `Productos.BodegaID`. Si se cambia, un producto que existe en dos
bodegas queda diciendo que está en una sola.

Verificá que el encabezado de `inventario.sql` tenga esa decisión escrita; si el #86 no la dejó, dejala
vos.

### e) La cantidad y el mismo-origen-mismo-destino

`Cantidad decimal(9,2)`, sin `CHECK`. → Validá `> 0`, y el criterio 2 (`@Origen <> @Destino`) **en el
procedimiento**, no sólo en el front: es una comparación de dos enteros y no hay excusa para que la API
la acepte.

En el front, lo que evita el error antes de que ocurra: **el desplegable de destino no ofrece la bodega
de origen**, y sólo ofrece bodegas **activas**. El literal del criterio 2 queda como red de seguridad.

---

## 3. Criterios de aceptación

1. Cuando el usuario registra un traslado, el sistema debe pedir producto, cantidad, bodega de origen y
   bodega de destino (INV-05, RF-046).
2. Cuando la bodega de origen es la misma que la de destino, el sistema debe mostrar
   `'La bodega de origen y destino no pueden ser la misma.'` y no guardar.
3. Cuando la cantidad supera la existencia en la bodega de origen, el sistema debe mostrar
   `'La bodega de origen no tiene existencia suficiente.'` y no guardar.
4. Cuando el traslado se confirma, el sistema debe descontar de la bodega de origen y sumar a la de
   destino en una sola transacción, dejando la existencia total del producto sin cambios (RNF-008).
5. Cuando el traslado se registra, el sistema debe generar los movimientos correspondientes y mostrar
   `'Traslado registrado correctamente.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_MovimientosInventario_Trasladar`—, versionados en
   `sql/procedimientos/inventario.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_MovimientosInventario_Trasladar`**: valida origen ≠ destino, cantidad `> 0`, bodegas activas y
  existencia en el origen; toma los candados **en orden fijo** (§2.a); genera las dos filas ligadas por
  `DocumentoReferencia` (§2.c). Una transacción, `ROLLBACK` completo.
- **`POST /inventario/traslados`** con la clave que el #86 y el #87 hayan definido para registrar
  movimientos.
- **Front**: la acción «Traslado entre bodegas» en `/inventario/movimientos`, con el destino **sin** la
  bodega de origen (§2.e) y **la existencia del origen visible** al elegir producto y bodega — es lo que
  evita el error del criterio 3 antes de que ocurra.
- Y en la lista de movimientos: que las **dos filas del par se reconozcan** (§2.c).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# hace falta una segunda bodega (el #86)
Q "SELECT BodegaID, Nombre, Estado FROM Bodegas"
Q "SELECT SUM(ExistenciaActual) AS total FROM ExistenciasProductos WHERE ProductoID=1"
Q "SELECT * FROM ExistenciasProductos WHERE ProductoID=1"

# criterio 2
curl -s -b $C -X POST $A/inventario/traslados -H 'Content-Type: application/json' \
  -d '{"productoId":1,"cantidad":2,"bodegaOrigenId":1,"bodegaDestinoId":1}'          # 400

# criterio 3 — por bodega, no total (§2.b)
curl -s -b $C -X POST $A/inventario/traslados -H 'Content-Type: application/json' \
  -d '{"productoId":1,"cantidad":999999,"bodegaOrigenId":1,"bodegaDestinoId":2}'     # 400

# criterio 1, 4 y 5 — a una bodega donde el producto NO existe (§2.a)
Q "SELECT COUNT(*) FROM ExistenciasProductos WHERE ProductoID=1 AND BodegaID=2"      # 0
curl -s -b $C -X POST $A/inventario/traslados -H 'Content-Type: application/json' \
  -d '{"productoId":1,"cantidad":3,"bodegaOrigenId":1,"bodegaDestinoId":2,"observaciones":"QA89"}'
Q "SELECT * FROM ExistenciasProductos WHERE ProductoID=1"
Q "SELECT SUM(ExistenciaActual) AS total FROM ExistenciasProductos WHERE ProductoID=1"  # el mismo
Q "SELECT MovInventarioID, BodegaID, Cantidad, ExistenciaAnterior, ExistenciaPosterior,
   DocumentoReferencia, Observaciones FROM MovimientosInventario
   ORDER BY MovInventarioID DESC"                                    # dos filas, mismo documento

# §2.d
Q "SELECT ProductoID, BodegaID FROM Productos WHERE ProductoID=1"    # sin cambio

# criterio 6: ROLLBACK — que no quede la resta sin la suma
Q "EXEC sp_rename 'dbo.MovimientosInventario','M_off'"
curl -s -b $C -X POST $A/inventario/traslados -H 'Content-Type: application/json' \
  -d '{"productoId":1,"cantidad":1,"bodegaOrigenId":1,"bodegaDestinoId":2}'
Q "SELECT * FROM ExistenciasProductos WHERE ProductoID=1"            # sin cambio
Q "EXEC sp_rename 'dbo.M_off','MovimientosInventario'"

# y el traslado de vuelta, para dejar todo como estaba
```

Checklist antes de pedir revisión:

- [ ] **La suma total del producto no cambia** — verificado con `SUM`, antes y después
- [ ] Trasladar a una bodega **donde el producto no existe** funciona (§2.a)
- [ ] Los candados se toman **en orden fijo** (§2.a)
- [ ] La existencia se comprueba **por bodega y dentro del candado** (§2.b)
- [ ] **Sin autorización de negativo** (§2.b)
- [ ] **Dos** movimientos, ligados por `DocumentoReferencia`, con observaciones legibles (§2.c)
- [ ] `Productos.BodegaID` **no se toca** (§2.d)
- [ ] Origen ≠ destino validado **en el procedimiento**; el desplegable ya lo evita (§2.e)
- [ ] `ROLLBACK` verificado: **nunca la resta sin la suma**
- [ ] Existencias **restauradas**; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **La fila del destino no existe** (§2.a): acá es el caso normal, no el raro.
2. **Candados en orden fijo** (§2.a): dos traslados cruzados se abrazan.
3. **Existencia por bodega, no total** (§2.b).
4. **Sin `@PermiteNegativo`** (§2.b): un traslado en negativo no tiene sentido de negocio.
5. **Un solo tipo para dos filas** (§2.c): sin `DocumentoReferencia` común, el par no se reconstruye.
6. **`Productos.BodegaID` no se toca** (§2.d).
7. **Reusá `_Insertar`** con el patrón de transacción anidada del #88 §2.a.
8. **Los procedimientos se aplican a mano.**
9. **En el PR usar `Closes #89`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, **después del #87** y con el #86 hecho (hacen falta dos bodegas para probarlo). La
verificación clave es de una línea: `SUM(ExistenciaActual)` antes y después.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/89-traslados-entre-bodegas
# ... trabajo
git add -A && git commit -m "feat(inventario): traslado de existencias entre bodegas (#89)"
git push -u origin feat/89-traslados-entre-bodegas
```
