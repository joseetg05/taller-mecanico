# Arranque — #97 Registrar compra con modalidad de pago

> Documento de acción para el tiquete
> [#97 [CMP-01/03]](https://github.com/joseetg05/taller-mecanico/issues/97).
> Leer antes: `docs/TIQUETE-60.md` (el documento con líneas y totales, que es el molde) y
> `docs/TIQUETE-65.md` (§2.d: cómo se genera un consecutivo sin duplicar).
> Estimación del tablero: 8 puntos, prioridad alta, labels `frontend`, `backend`, `compras`.

---

## 1. Dónde encaja

**Abre el módulo de compras** y es el primer documento del proyecto que suma dinero hacia afuera. Los
otros tres de compras dependen de él: confirmar (#98), anular (#99) y consultar (#100).

Necesita proveedores cargados, así que va **después del #94**.

---

## 2. Punto de partida

Medido — las tablas **existen y están vacías**:

```
Compras         CompraID, CodigoCompra varchar(20), ProveedorID, NumFacturaProveedor varchar(30) NULL,
                Fecha datetime2, Subtotal, Impuestos, Descuentos, Total, SaldoPendiente decimal(12,2),
                EstadoCompraID, UsuarioID
DetallesCompras DetalleCompraID, CompraID, ProductoID, Cantidad decimal(10,2), CostoUnitario decimal(12,2)
EstadosCompras  EstadoCompraID, Nombre, Estado                    — vacía
PagosCompras    PagoCompraID, CompraID, Monto, FormaPagoID, NumeroReferencia, FechaHora, UsuarioID, Observaciones
FormasPago      FormaPagoID, Nombre, Estado                       — vacía
```

| Criterio | Estado |
|---|---|
| 1 — Once datos, incluida **forma de pago** | `Compras` **no tiene `FormaPagoID`** (§2.a) |
| 2 — Contado, crédito o parcial, con saldo | `SaldoPendiente` existe; la modalidad se **deriva** (§2.b) |
| 3 — Proveedor y al menos un producto | Por construir |
| 4 — Recalcular totales, conservando el costo | El costo se **copia** a la línea, como el #68 (§2.c) |
| 5 — Consecutivo único y **pendiente de confirmación** | `EstadosCompras` vacía (§2.d) |
| 6 — Dos procedimientos con transacción | `compras.sql` es **archivo nuevo** |

### a) La forma de pago del criterio 1 no está en `Compras`

Medido: `Compras` **no tiene `FormaPagoID`** —a diferencia de `Ventas`, que sí—. Lo que hay es
`PagosCompras`, con `FormaPagoID` **por pago**.

Y eso es mejor, no peor: una compra a crédito se paga en varios abonos, cada uno con su forma y su
número de referencia. Una sola columna en la cabecera no podría representarlo.

→ **La forma de pago vive en el pago, no en la compra.** Concretamente:

- **De contado**: se crea la compra **y su primer pago** por el total, en la misma transacción.
  `SaldoPendiente = 0`.
- **A crédito**: la compra sin ningún pago. `SaldoPendiente = Total`.
- **Parcialmente pagada**: la compra y un pago por el monto abonado. `SaldoPendiente = Total − abonado`.

**Decilo en el PR**: el criterio 1 pide «forma de pago» y se resuelve con `PagosCompras`, que además es
lo que el #112 va a leer.

### b) La modalidad no es una columna: es una consecuencia

No hay `Modalidad` en la tabla, y no hace falta pedirla: la modalidad **se lee del saldo**. Sin pagos y
saldo igual al total, es crédito; saldo cero, contado; en medio, parcial.

→ Que el procedimiento **calcule el saldo** y la pantalla derive la etiqueta. Si se guardara la modalidad
como texto, el día que alguien registre un abono la etiqueta quedaría mintiendo.

Y una validación que el criterio no dice pero el negocio sí: **el abono no puede superar el total**.

### c) El costo se copia a la línea, y esa es la regla que ya se peleó dos veces

`DetallesCompras.CostoUnitario` es el costo **de esa compra**. El criterio 4 dice *«conservando el costo
aplicado en esa compra»*, que es exactamente lo que el #68 §2.b y el #79 criterio 4 establecieron para
los precios de venta: **copiar, no referenciar**.

→ El costo se toma de `ProductosXProveedores.PrecioCompra` como **sugerencia** —si el #95 lo cargó— y
queda congelado en la línea. Cambiar el precio del proveedor después **no debe mover ninguna compra
histórica**, y eso hay que verificarlo, no asumirlo.

### d) Faltan dos semillas, y una es compartida

- **`EstadosCompras`** está vacía. El criterio 5 exige dejar la compra «pendiente de confirmación», así
  que hacen falta al menos: `Pendiente de confirmación`, `Confirmada`, `Anulada` —las tres que usan el
  #98 y el #99—.
- **`FormasPago`** está vacía, y **la comparten ventas (#101), facturas y pagos (#111)**. Sembrala acá
  con lo mínimo razonable —`Efectivo`, `Transferencia`, `Tarjeta`, `Cheque`— con `NOT EXISTS`, y
  **coordiná los nombres**: si el #111 siembra otros, van a quedar duplicados con distinta grafía.

### e) El consecutivo, con la lección del #65

`CodigoCompra varchar(20)` y **sin índice único** (medido). El molde ya está: generarlo **dentro** del
procedimiento con `WITH (UPDLOCK, HOLDLOCK)`, formato `COM-<año>-<4 dígitos>`, y anotar el pedido de
índice único. Dos usuarios registrando a la vez no pueden sacar el mismo número.

---

## 3. Criterios de aceptación

1. Cuando el usuario registra una compra, el sistema debe pedir proveedor, número de factura del
   proveedor, fecha, productos adquiridos con cantidades y costos unitarios, impuestos, descuentos,
   subtotal, total, forma de pago, estado y usuario que registra (CMP-01, RF-052).
2. Cuando elige la modalidad, el sistema debe permitir registrarla de contado, a crédito o parcialmente
   pagada, calculando el saldo pendiente correspondiente (CMP-03).
3. Cuando intenta guardar sin proveedor o sin al menos un producto, el sistema debe mostrar
   `'Debe completar los campos obligatorios.'` y no guardar.
4. Cuando se agregan líneas al detalle, el sistema debe recalcular subtotal, impuestos, descuentos y
   total automáticamente, conservando el costo aplicado en esa compra (RF-076).
5. Cuando la compra se guarda, el sistema debe generar su número consecutivo único, dejarla en estado
   pendiente de confirmación y mostrar `'Compra registrada correctamente.'` (RF-074).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Compras_Insertar`, `sp_DetallesCompras_Insertar`—,
   versionados en `sql/procedimientos/compras.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos. El procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante
   cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/compras.sql`** nuevo, con su rango —el siguiente libre después de proveedores
  (`516xx`) es **`517xx`**—, y las **dos semillas** (§2.d).
- **Las claves**: `compras/consultar` y `compras/registrar` **ya existen** en el catálogo (medido); hay
  que **verificar a qué roles están asignadas** y agregar `compras/anular` para el #99 —o dejarla a ese
  tiquete, acordándolo—.
- **`sp_Compras_Insertar`**: valida, genera el consecutivo (§2.e), inserta cabecera y líneas, calcula los
  cuatro totales y el saldo, y crea el pago inicial si la modalidad lo pide (§2.a). Todo en **una**
  transacción con `ROLLBACK` completo.
- **`POST /compras`** con `compras/registrar`. Fechas con `aUtc()`.
- **Front**: `/compras` con el diálogo de alta —proveedor, líneas con costo sugerido, totales calculados
  en vivo y el selector de modalidad—. `InputNumber` confirma en el blur (§11.2 de la guía): es el
  defecto que apareció tres veces en el bloque de órdenes.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT Nombre FROM EstadosCompras"; Q "SELECT Nombre FROM FormasPago"      # sembradas

# criterio 3
curl -s -b $C -X POST $A/compras -H 'Content-Type: application/json' -d '{"proveedorId":1,"lineas":[]}'

# criterio 1, 4 y 5: de contado
curl -s -b $C -X POST $A/compras -H 'Content-Type: application/json' -d '{
  "proveedorId":1,"numFacturaProveedor":"F-8891","fecha":"2026-08-22",
  "lineas":[{"productoId":3,"cantidad":10,"costoUnitario":6000},{"productoId":4,"cantidad":5,"costoUnitario":8000}],
  "impuestos":13,"descuentos":0,"modalidad":"contado","formaPagoId":1}'
Q "SELECT CodigoCompra, Subtotal, Impuestos, Total, SaldoPendiente FROM Compras"
Q "SELECT COUNT(*) FROM PagosCompras"                                  # uno, por el total

# criterio 2: crédito y parcial
curl -s -b $C -X POST $A/compras -H 'Content-Type: application/json' -d '{"proveedorId":1,"lineas":[{"productoId":3,"cantidad":2,"costoUnitario":6000}],"modalidad":"credito"}'
curl -s -b $C -X POST $A/compras -H 'Content-Type: application/json' -d '{"proveedorId":1,"lineas":[{"productoId":3,"cantidad":2,"costoUnitario":6000}],"modalidad":"parcial","montoAbonado":5000,"formaPagoId":1}'
Q "SELECT CodigoCompra, Total, SaldoPendiente FROM Compras ORDER BY CompraID"

# §2.b: el abono no puede superar el total
curl -s -b $C -X POST $A/compras -H 'Content-Type: application/json' -d '{"proveedorId":1,"lineas":[{"productoId":3,"cantidad":1,"costoUnitario":100}],"modalidad":"parcial","montoAbonado":999999,"formaPagoId":1}'

# criterio 5: el consecutivo no se repite ni se salta
Q "SELECT CodigoCompra FROM Compras ORDER BY CompraID"

# §2.c: el costo de la línea no se mueve al cambiar el del proveedor
Q "UPDATE ProductosXProveedores SET PrecioCompra = 99999 WHERE ProductoID = 3"
Q "SELECT CostoUnitario FROM DetallesCompras WHERE ProductoID = 3"

# criterio 6: ROLLBACK
Q "EXEC sp_rename 'dbo.DetallesCompras','DC_off'"
curl -s -b $C -X POST $A/compras -H 'Content-Type: application/json' -d '{"proveedorId":1,"lineas":[{"productoId":3,"cantidad":1,"costoUnitario":100}],"modalidad":"credito"}'
Q "SELECT COUNT(*) FROM Compras"                                       # sin la nueva
Q "EXEC sp_rename 'dbo.DC_off','DetallesCompras'"

# **el inventario NO se mueve todavía**: eso es el #98
Q "SELECT SUM(ExistenciaActual) FROM ExistenciasProductos"

# limpieza
Q "DELETE FROM PagosCompras; DELETE FROM DetallesCompras; DELETE FROM Compras"
```

Checklist antes de pedir revisión:

- [ ] La forma de pago va en **`PagosCompras`**, y está dicho en el PR (§2.a)
- [ ] Las tres modalidades dejan el saldo correcto, y el abono **no supera el total** (§2.b)
- [ ] El costo queda **congelado** en la línea: verificado cambiando el del proveedor (§2.c)
- [ ] Las dos semillas, con `NOT EXISTS` y **nombres coordinados con el #111** (§2.d)
- [ ] El consecutivo se genera **dentro** del procedimiento, con candado (§2.e)
- [ ] La compra nace **pendiente de confirmación** y **no toca el inventario** (eso es el #98)
- [ ] `ROLLBACK` verificado; `InputNumber` no pierde el último valor
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **`Compras` no tiene forma de pago** (§2.a): vive en el pago, y eso es correcto.
2. **La modalidad no se guarda** (§2.b): se deriva del saldo.
3. **El costo se copia** (§2.c). Referenciarlo reescribiría el historial de compras.
4. **Dos semillas, una compartida** (§2.d): coordiná `FormasPago` con el #111.
5. **El consecutivo, con candado** (§2.e), y anotá el índice único.
6. **No toques el inventario acá**: es el #98, y mezclarlo rompe el criterio 3 de ese tiquete.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #97`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Ocho puntos, y los merece: es un documento con líneas, totales, consecutivo, modalidad de pago y dos
semillas compartidas. Lo que **no** entra es el inventario.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/97-registrar-compra
# ... trabajo
git add -A && git commit -m "feat(compras): registro de compra con modalidad de pago (#97)"
git push -u origin feat/97-registrar-compra
```
