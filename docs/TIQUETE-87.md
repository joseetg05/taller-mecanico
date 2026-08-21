# Arranque — #87 Registrar movimientos de inventario

> Documento de acción para el tiquete
> [#87 [INV-02]](https://github.com/joseetg05/taller-mecanico/issues/87).
> Leer antes: `docs/TIQUETE-86.md` (§2.d: cuál tabla dice la verdad sobre las existencias) y
> `docs/TIQUETE-70.md` (el consumo de repuestos en la orden, que va a llamar a esto).
> Estimación del tablero: 8 puntos, prioridad alta, labels `frontend`, `backend`, `inventario`.

---

## 1. Dónde encaja

**Es el corazón del inventario.** Todo lo demás —los ajustes del #88, los traslados del #89, la
actualización automática del #90 y el consumo de repuestos del #70— **termina llamando a este
procedimiento**. Si acá la existencia y el movimiento se pueden desincronizar, todo el módulo miente.

Por eso los 8 puntos, y por eso conviene hacerlo **inmediatamente después del #86** y antes que el #88,
#89 y #90.

---

## 2. Punto de partida

Medido — y por una vez la tabla tiene **todo** lo que el criterio pide:

```
MovimientosInventario  MovInventarioID, ProductoID, BodegaID, TipoMovInventarioID,
                       Cantidad decimal(9,2), FechaHora datetime2, UsuarioID,
                       DocumentoReferencia varchar(50) NULL,
                       ExistenciaAnterior decimal(9,2) NULL,
                       ExistenciaPosterior decimal(9,2) NULL,
                       Observaciones varchar(300) NULL          — 0 filas

TiposMovimientosInventario(TipoMovInventarioID, Nombre varchar(100), Estado bit)  — 0 filas  ← §2.a
ExistenciasProductos(ProductoID, BodegaID, ExistenciaActual)  PK (ProductoID, BodegaID)  — 8 filas
```

Y **no hay ningún `CHECK`** en ninguna de las dos: la base **no** impide una existencia negativa ni una
cantidad negativa. Todo el control es del procedimiento.

| Criterio | Estado |
|---|---|
| 1 — Los once datos del movimiento | **Todas las columnas existen** |
| 2 — Los nueve tipos | **La tabla está vacía** (§2.a) |
| 3 — Existencia y movimiento en la misma transacción | Lo central (§2.b) |
| 4 — Rechazar negativo salvo autorización | **«Autorización» hay que definirla** (§2.c) |
| 5 — Literal y reflejar la nueva existencia | Por construir |
| 6 — `sp_MovimientosInventario_Insertar` con transacción | `inventario.sql` lo crea el #86 |

### a) Los nueve tipos hay que sembrarlos — y les falta el signo

`TiposMovimientosInventario` está **vacía**, y el criterio 2 enumera nueve: compra, venta, uso en orden
de trabajo, devolución de cliente, devolución a proveedor, ajuste positivo, ajuste negativo, producto
dañado y traslado entre bodegas.

Pero acá está el problema de verdad: **la tabla no tiene columna que diga si el tipo suma o resta.**
Tiene `Nombre` y `Estado`, nada más. Y el procedimiento **necesita** saberlo: una compra suma, una venta
resta.

Tres salidas:

1. **Pedir `Naturaleza char(1)`** (`'E'`/`'S'`) en la tabla. Es lo correcto y es esquema ajeno.
2. **Mapear por id en el procedimiento**, con los ids fijados por la semilla.
3. **Recibir el signo desde la API**, que es la peor: cualquiera podría mandar una compra que resta.

→ **Recomendación: pedí la columna, e implementá con la opción 2 mientras tanto** — la semilla con
`SET IDENTITY_INSERT` e **ids fijos del 1 al 9**, y una función o un `CASE` **en un solo lugar** de
`inventario.sql` que traduzca id → signo. Un solo lugar, porque el #88, el #89 y el #90 lo van a usar; si
cada uno lo copia, el día que cambie un id se rompen tres tiquetes.

**Decilo en el PR**: los ids son fijos por semilla y hay una petición de columna abierta.

Y sembralos con `NOT EXISTS`, como el #49 con `EstadosCitas` y el #65 con `EstadosOrdenTrabajo`: la
semilla se corre más de una vez.

### b) La transacción es el tiquete — y hay un detalle que suele escaparse

El criterio 3 pide que la existencia y el movimiento **nunca queden desincronizados**. En SQL eso es una
transacción, pero con dos cuidados:

1. **Leé la existencia con `WITH (UPDLOCK, HOLDLOCK)`** antes de calcular. Sin candado, dos consumos
   simultáneos del mismo producto leen la misma `ExistenciaAnterior` y el segundo sobreescribe al
   primero: la existencia queda alta y los dos movimientos dicen lo mismo. Es la carrera que el #70
   señaló para el doble consumo.
2. **La fila de `ExistenciasProductos` puede no existir.** La `PK` es `(ProductoID, BodegaID)` y hay 8
   filas para 8 productos: **si entra un producto nuevo a una bodega, no hay fila que actualizar**. El
   `UPDATE` no falla — simplemente no hace nada, y la existencia se queda en cero mientras el movimiento
   dice que entraron 10. → Hace falta un `MERGE` o un `IF NOT EXISTS … INSERT`, **dentro** del candado.
   Éste es el defecto más probable de todo el tiquete.

Y `ExistenciaAnterior` / `ExistenciaPosterior` se llenan **siempre**, aunque sean nullable: son la
trazabilidad por la que existe la tabla. Si la fila no existía, `ExistenciaAnterior` es `0`, no `NULL`.

### c) «Salvo autorización expresa» hay que decidir qué significa

El criterio 4 rechaza el negativo *"salvo autorización expresa"*, sin decir cómo se autoriza.

→ **Recomendación: un permiso**, no una casilla. `inventario/existencia-negativa`, sólo para
Administrador, y el procedimiento recibe `@PermiteNegativo bit` que **la API sólo pone en `1` si el
usuario tiene la clave**. Nunca desde el cuerpo de la petición sin comprobar: si el front manda
`permitirNegativo: true` y la API lo pasa tal cual, el control no existe.

Es la misma forma que el #69 usó para la autorización de horas y el #77 para la entrega con pendientes.

Y aun autorizado, **dejá el registro**: `Observaciones` con el motivo, y bitácora. Una existencia negativa
es una anomalía que alguien va a tener que explicar después.

### d) Lo que este tiquete **no** hace

- **La alerta de existencia mínima** es el criterio 5 del **#90**. `Productos.ExistenciaMinima` existe,
  pero **no hay tabla de alertas** (`Notificaciones` está vacía y es de otro módulo). No la construyas
  acá.
- **El traslado** es el #89. Es el único tipo de los nueve que toca **dos** bodegas y por lo tanto genera
  **dos** movimientos; este procedimiento registra **uno**. Si el tipo que llega es «traslado entre
  bodegas», lo razonable es **rechazarlo** con *"use la acción de traslado"*, igual que el #71 rechaza
  `'Entregada'`.
- **Los ajustes y el producto dañado** son el #88, y tienen sus propios procedimientos porque exigen
  motivo y bitácora. Este tiquete es la vía general.

### e) La cantidad

`Cantidad decimal(9,2)` y sin `CHECK`. → Validá **`> 0`** en el procedimiento: la cantidad siempre es
positiva y **el signo lo pone el tipo** (§2.a). Si se permite una cantidad negativa, un «ajuste
positivo» de `-5` se convierte en una salida sin dejar rastro de que lo fue.

---

## 3. Criterios de aceptación

1. Cuando se registra un movimiento, el sistema debe guardar producto, cantidad, tipo de movimiento,
   fecha y hora, usuario responsable, documento de referencia, existencia anterior, existencia posterior
   y observaciones (INV-02, RF-046).
2. Cuando se elige el tipo de movimiento, el sistema debe ofrecer: compra, venta, uso en orden de
   trabajo, devolución de cliente, devolución a proveedor, ajuste positivo, ajuste negativo, producto
   dañado y traslado entre bodegas (RF-046).
3. Cuando el movimiento se confirma, el sistema debe actualizar la existencia del producto y registrar
   el movimiento dentro de la misma transacción, de modo que nunca queden desincronizados (RNF-008).
4. Cuando el movimiento dejaría la existencia en negativo, el sistema debe rechazarlo salvo autorización
   expresa, mostrando `'La operación dejaría la existencia en negativo.'` (RF-048, regla de negocio 20).
5. Cuando el movimiento se registra correctamente, el sistema debe mostrar
   `'Movimiento registrado correctamente.'` y reflejar la nueva existencia.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_MovimientosInventario_Insertar`—, versionados en
   `sql/procedimientos/inventario.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **La semilla de los nueve tipos**, con ids fijos, y **la traducción id → signo en un solo lugar**
  (§2.a).
- **`sp_MovimientosInventario_Insertar`**: valida cantidad `> 0`, tipo activo, producto y bodega; lee la
  existencia con candado; hace el `MERGE`; inserta el movimiento con anterior y posterior; rechaza el
  negativo salvo `@PermiteNegativo`; rechaza el tipo «traslado» (§2.d). Todo en **una** transacción con
  `ROLLBACK` completo.
- **El permiso `inventario/existencia-negativa`** (§2.c) y el uso de `inventario/ajustar` o una clave
  propia para registrar movimientos — decidilo con el #86 y el #88, y escribilo.
- **`POST /inventario/movimientos`** y **`GET /inventario/movimientos`** con filtros por producto, bodega,
  tipo y rango de fechas. Para las fechas, `aUtc()` en la entrada y `enIsoUtc` en la salida
  (`docs/GUIA-TECNICA.md` §11.4): es el defecto de las seis horas que apareció en siete servicios.
- **Front**: `/inventario/movimientos` con la lista y el diálogo de alta, que **muestre la existencia
  actual del producto en la bodega elegida antes de confirmar** y la nueva después (criterio 5).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT TipoMovInventarioID, Nombre FROM TiposMovimientosInventario ORDER BY 1"   # los nueve
Q "SELECT * FROM ExistenciasProductos ORDER BY ProductoID"

# criterio 1 y 3 — una entrada
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"tipoMovimientoId":1,"cantidad":10,"documentoReferencia":"QA87","observaciones":"prueba"}'
Q "SELECT ExistenciaAnterior, ExistenciaPosterior, Cantidad, UsuarioID, FechaHora
   FROM MovimientosInventario ORDER BY MovInventarioID DESC"
Q "SELECT ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=1 AND BodegaID=1"

# §2.b — el producto que NO tiene fila en esa bodega (el defecto más probable)
Q "SELECT p.ProductoID FROM Productos p WHERE NOT EXISTS
   (SELECT 1 FROM ExistenciasProductos e WHERE e.ProductoID=p.ProductoID AND e.BodegaID=1)"
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":<ese>,"bodegaId":1,"tipoMovimientoId":1,"cantidad":7}'
Q "SELECT * FROM ExistenciasProductos WHERE ProductoID=<ese> AND BodegaID=1"        # 7, no vacío

# criterio 4
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"tipoMovimientoId":2,"cantidad":999999}'
# §2.c: con el permiso y la marca; y sin el permiso mandando la marca igual
curl -s -b /tmp/qam.txt -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"tipoMovimientoId":2,"cantidad":999999,"permitirNegativo":true}'

# §2.e y §2.d
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"tipoMovimientoId":1,"cantidad":-5}'            # 400
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"tipoMovimientoId":9,"cantidad":5}'             # 400 traslado

# criterio 6: ROLLBACK
Q "EXEC sp_rename 'dbo.MovimientosInventario','M_off'"
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"tipoMovimientoId":1,"cantidad":3}'
Q "SELECT ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=1 AND BodegaID=1"   # sin cambio
Q "EXEC sp_rename 'dbo.M_off','MovimientosInventario'"

# las fechas, sin las seis horas
curl -s -b $C "$A/inventario/movimientos" | python3 -c 'import json,sys;print([m["fechaHora"] for m in json.load(sys.stdin)][:3])'
Q "SELECT TOP 3 FechaHora FROM MovimientosInventario ORDER BY MovInventarioID DESC"

# limpieza: revertí los movimientos de prueba y dejá las 8 filas como estaban
```

Checklist antes de pedir revisión:

- [ ] Los nueve tipos sembrados con **ids fijos**, y el signo traducido **en un solo lugar** (§2.a)
- [ ] La existencia se lee **con candado** y se actualiza con `MERGE`: **el producto sin fila funciona**
      (§2.b)
- [ ] `ExistenciaAnterior` y `ExistenciaPosterior` **siempre** llenas, `0` en vez de `NULL`
- [ ] El negativo se rechaza, y la autorización es **un permiso**, no un campo del cuerpo (§2.c)
- [ ] Cantidad `> 0` validada **en el procedimiento** (§2.e)
- [ ] El tipo «traslado» se **rechaza** acá (§2.d)
- [ ] `ROLLBACK` verificado: sin movimiento no hay cambio de existencia
- [ ] Las fechas salen en UTC real (`enIsoUtc`) y entran con `aUtc()`
- [ ] El diálogo **muestra la existencia antes y después**
- [ ] Existencias **restauradas**; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **La fila de existencia puede no existir** (§2.b): `UPDATE` no falla, simplemente no hace nada. Es el
   defecto más probable del tiquete.
2. **Sin `UPDLOCK, HOLDLOCK` hay carrera** (§2.b): dos salidas simultáneas se pierden una.
3. **Los tipos no tienen signo** (§2.a): un solo lugar lo traduce, o se rompen tres tiquetes.
4. **La autorización del negativo es un permiso** (§2.c), no un booleano del cuerpo.
5. **Cantidad siempre positiva** (§2.e): el signo lo pone el tipo.
6. **El traslado no se registra acá** (§2.d): son dos movimientos, y es el #89.
7. **La alerta de mínimo es del #90** (§2.d): no la construyas.
8. **Las fechas**: `aUtc()` al entrar, `enIsoUtc` al salir.
9. **Los procedimientos se aplican a mano.**
10. **En el PR usar `Closes #87`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Ocho puntos, y los merece. Va **después del #86 y antes del #88, #89 y #90**, porque los tres llaman a
lo que se construye acá. Si el tiempo aprieta, lo que **no** se recorta es la transacción, el candado y
el `MERGE`: es literalmente la razón del tiquete.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/87-movimientos-de-inventario
# ... trabajo
git add -A && git commit -m "feat(inventario): registro de movimientos con actualizacion de existencias (#87)"
git push -u origin feat/87-movimientos-de-inventario
```
