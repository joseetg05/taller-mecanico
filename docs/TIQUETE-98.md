# Arranque — #98 Confirmar compra y actualizar inventario

> Documento de acción para el tiquete
> [#98 [CMP-02]](https://github.com/joseetg05/taller-mecanico/issues/98).
> Leer antes: `docs/TIQUETE-90.md` (§2.a: el contrato que este tiquete viene a usar) y
> `docs/TIQUETE-70.md` (el consumo, que es el mismo patrón en el otro sentido).
> Estimación del tablero: 5 puntos, prioridad alta, labels `backend`, `compras`, `inventario`.

---

## 1. Dónde encaja

**Es el criterio 1 del #90, que quedó escrito como contrato esperando este tiquete.** El #90 dejó
`sp_ExistenciasProductos_Actualizar` y documentó en `inventario.sql` qué tiene que llamar la compra y en
qué momento. Acá se conecta.

Depende del #97 —sin compra registrada no hay nada que confirmar—.

---

## 2. Punto de partida

Lo que **ya existe** y no hay que reescribir, medido en `main`:

- `sp_MovimientosInventario_Insertar`: candado por producto y bodega, `MERGE` para la fila que no existe,
  existencia anterior y posterior, validación del negativo y alerta de mínimo.
- `sp_ExistenciasProductos_Actualizar`: el envoltorio del #90, con el nombre que una compra lee mejor.
- `TiposMovimientosInventario` sembrada con nueve tipos, incluido **`Compra`** (id 1).
- El patrón de transacción anidada: `IF @@TRANCOUNT = 0 BEGIN TRAN`, y `COMMIT` sólo quien la abrió.

| Criterio | Estado |
|---|---|
| 1 — Sumar existencia y registrar movimiento `'Compra'` | **El motor está**: hay que llamarlo por línea |
| 2 — Todo en una transacción | El patrón está resuelto (§2.a) |
| 3 — No confirmar dos veces | Se resuelve **por estado**, no por movimientos (§2.b) |
| 4 — Actualizar el **costo de referencia** «si corresponde» | Ambiguo, y hay que decidirlo (§2.c) |
| 5 — Literal de fallo, todo intacto | Sale gratis del `ROLLBACK` |
| 6 — `sp_Compras_Confirmar` con transacción | En `compras.sql`, del #97 |

### a) La transacción es de acá, los movimientos son de allá

`sp_Compras_Confirmar` abre la transacción, recorre el detalle y **delega** cada línea. El `ROLLBACK` es
uno: si la tercera línea falla, las dos primeras se deshacen **con sus movimientos**.

→ Es exactamente lo que hace `sp_OrdenesTrabajo_ConsumirRepuestos` (#70). Copiá ese molde, incluido el
cursor por línea: el candado y el `MERGE` están **dentro** de `_Insertar`, así que hay que llamarlo una
vez por producto.

Y la bodega: `DetallesCompras` **no tiene `BodegaID`** (medido). ¿A qué bodega entra la mercadería?

→ Recomendación: **la bodega por omisión del producto** (`Productos.BodegaID`), igual que hacía el
consumo antes del cambio de la ronda de dudas —y con la misma salida—: aceptar una `@BodegaID` opcional
en el procedimiento para que la pantalla pueda elegir cuando haya varias. Anotá la petición
`DetallesCompras.BodegaID`, que es donde el dato debería vivir: una compra puede repartirse entre
bodegas.

### b) El criterio 3 se resuelve por estado, y hay una tentación que hay que evitar

*«La compra ya fue confirmada.»* La forma correcta es mirar `EstadoCompraID`: si ya es `'Confirmada'`,
`THROW` con el literal.

La tentación es mirar si ya existen movimientos con el código de la compra —como hace el #70 para las
líneas ya consumidas—. **No sirve acá**: una compra confirmada y después anulada (#99) tiene movimientos
de los dos sentidos, y esa consulta la dejaría «sin confirmar» otra vez.

→ **Por estado**, y con el candado: `UPDATE … WHERE CompraID = @X AND EstadoCompraID = @Pendiente`, y si
`@@ROWCOUNT = 0`, `ROLLBACK` y el literal. Es el candado optimista del #62 y del #66: dos usuarios
confirmando a la vez, uno gana.

### c) «Actualizar el costo de referencia si corresponde» — decidí qué significa

El criterio 4 no dice cuál costo ni cuándo corresponde. Los candidatos medidos:

- `ProductosXProveedores.PrecioCompra` — el costo **de ese proveedor**.
- `Productos.PrecioVenta` — el precio **de venta**. Tocarlo sería cambiar la tarifa al cliente porque
  subió el costo, y eso **no lo pide nadie**.

→ **Recomendación: actualizar `ProductosXProveedores.PrecioCompra`** del proveedor de la compra, y sólo
cuando el costo de la línea es distinto. Es «el costo de referencia» más razonable: la próxima compra a
ese proveedor sugiere lo último que se pagó.

Y **no toques `PrecioVenta`**. Si el negocio quiere que el precio de venta siga al costo, es una decisión
de precios con su propia regla —margen, redondeo, autorización— y es otro tiquete.

Ojo: si el #95 no asoció el producto a ese proveedor, no hay fila que actualizar. → `MERGE`: crearla con
el costo pagado. Así la asociación se va llenando sola con el uso, que es mejor que quedar vacía.

### d) La alerta de mínimo también aplica en las compras, y al revés

`_Insertar` genera la alerta de existencia mínima al cruzar. En una compra la existencia **sube**, así
que nunca va a disparar. Correcto y esperado.

Pero sí hay algo que decir en la pantalla: cuando la compra confirma, los productos que estaban bajo
mínimo **dejan de estarlo**. Mostrar eso en el mensaje de éxito —«3 productos salieron de existencia
mínima»— es información que a quien compra le sirve. No es criterio; es una línea de código y se agradece.

---

## 3. Criterios de aceptación

1. Cuando el usuario confirma una compra, el sistema debe aumentar la existencia de cada producto del
   detalle y registrar un movimiento de tipo `'Compra'` con existencia anterior y posterior (CMP-02,
   RF-053, regla de negocio 7).
2. Cuando la confirmación se ejecuta, todo debe ocurrir dentro de una transacción: si falla cualquier
   línea, el sistema debe revertir la operación completa (RNF-008).
3. Cuando la compra ya está confirmada, el sistema no debe permitir confirmarla otra vez: debe mostrar
   `'La compra ya fue confirmada.'`
4. Cuando la compra se confirma, el sistema debe actualizar el costo de referencia del producto si
   corresponde y mostrar `'Compra confirmada e inventario actualizado.'`
5. Si la confirmación falla, el sistema debe mostrar
   `'No se pudo confirmar la compra, intente nuevamente.'` y dejar la compra y el inventario en su
   estado original.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Compras_Confirmar`—, versionados en
   `sql/procedimientos/compras.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Compras_Confirmar`**: candado por estado (§2.b), cursor por línea delegando en
  `sp_ExistenciasProductos_Actualizar` con el tipo `'Compra'` y el código de la compra como documento de
  referencia, `MERGE` del costo de referencia (§2.c), y el cambio de estado. Una transacción,
  `ROLLBACK` completo.
- **`POST /compras/:id/confirmar`** con `compras/registrar` —o una clave propia, si el negocio quiere que
  confirmar sea de otra persona: eso hay que preguntarlo, no asumirlo—.
- **Front**: el botón en el detalle, con confirmación, y el mensaje de éxito con el detalle de §2.d.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT SUM(ExistenciaActual) AS antes FROM ExistenciasProductos"

# criterio 1: confirmar la compra del #97 (10 del producto 3 y 5 del 4)
curl -s -b $C -X POST $A/compras/1/confirmar -o /dev/null -w '%{http_code}\n'
Q "SELECT ProductoID, ExistenciaActual FROM ExistenciasProductos WHERE ProductoID IN (3,4)"
Q "SELECT t.Nombre, m.Cantidad, m.ExistenciaAnterior, m.ExistenciaPosterior, m.DocumentoReferencia
   FROM MovimientosInventario m JOIN TiposMovimientosInventario t ON t.TipoMovInventarioID=m.TipoMovInventarioID
   ORDER BY m.MovInventarioID"

# criterio 3
curl -s -b $C -X POST $A/compras/1/confirmar | head -c 150

# criterio 4 (§2.c): el costo de referencia siguió al costo pagado
Q "SELECT ProveedorID, ProductoID, PrecioCompra FROM ProductosXProveedores"
Q "SELECT PrecioVenta FROM Productos WHERE ProductoID=3"     # **sin cambio**

# criterio 2 y 5: ROLLBACK con una línea que falla
Q "EXEC sp_rename 'dbo.MovimientosInventario','M_off'"
curl -s -b $C -X POST $A/compras/2/confirmar -o /dev/null -w '%{http_code}\n'
Q "SELECT ProductoID, ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=3"   # sin cambio
Q "SELECT EstadoCompraID FROM Compras WHERE CompraID=2"                                # pendiente
Q "EXEC sp_rename 'dbo.M_off','MovimientosInventario'"

# §2.a: la compra de un producto **sin fila** en la bodega tiene que crearla
Q "DELETE FROM ExistenciasProductos WHERE ProductoID=5"
# confirmar una compra con el producto 5 y verificar que la fila aparece en 0 -> cantidad

# limpieza: revertir existencias y borrar movimientos
```

Checklist antes de pedir revisión:

- [ ] Cada línea genera **un movimiento `'Compra'`** con anterior y posterior, y el código de la compra
      como referencia
- [ ] El producto **sin fila de existencia** en la bodega funciona (el `MERGE` del #87)
- [ ] La segunda confirmación da el literal, resuelto **por estado y con candado** (§2.b)
- [ ] El costo de referencia se actualiza y **`PrecioVenta` no se toca** (§2.c)
- [ ] `ROLLBACK` verificado: sin movimientos no cambia ni la existencia ni el estado
- [ ] El procedimiento **delega**: no escribe `ExistenciasProductos` por su cuenta (§2.a)
- [ ] Existencias y movimientos **restaurados**; `sys.tables` en **76**

---

## 6. Trampas

1. **No dupliques el motor** (§2.a): delegá en el envoltorio del #90.
2. **El criterio 3 va por estado, no por movimientos** (§2.b): una compra anulada tiene movimientos de
   los dos sentidos.
3. **«Costo de referencia» es el del proveedor, no el precio de venta** (§2.c).
4. **`DetallesCompras` no tiene bodega** (§2.a): decidí, aceptá el parámetro y anotá la petición.
5. **La alerta de mínimo nunca dispara acá** (§2.d), y está bien.
6. **Preguntá si confirmar necesita clave propia** en vez de asumirlo.
7. **En el PR usar `Closes #98`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y es **el tiquete que cierra el criterio 1 del #90**. Si el #97 quedó bien hecho, este es
corto: la mayor parte del trabajo ya está en `inventario.sql`.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/98-confirmar-compra
# ... trabajo
git add -A && git commit -m "feat(compras): confirmacion de compra con actualizacion de inventario (#98)"
git push -u origin feat/98-confirmar-compra
```
