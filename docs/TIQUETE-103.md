# Arranque — #103 Registrar devolución de venta

> Documento de acción para el tiquete
> [#103 [VTA-05]](https://github.com/joseetg05/taller-mecanico/issues/103).
> Leer antes: `docs/TIQUETE-99.md` (la devolución a proveedor: el movimiento contrario es el mismo
> patrón) y `docs/TIQUETE-101.md` (§2.c, la delegación del inventario).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `ventas`,
> `inventario`.

---

## 1. Dónde encaja

La devolución es el movimiento inverso del #101. **Y acá hay un choque grande con el esquema que hay que
resolver antes de empezar**: la tabla de devoluciones no guarda cantidades.

---

## 2. Punto de partida

Medido:

```
DevolucionesVentas   DevolucionVentaID, DetalleVentaID, Motivo, Fecha, UsuarioID
```

Eso es todo. **No hay `Cantidad`.** La devolución es *por línea de venta*, no por cantidad devuelta.

| Criterio | Estado |
|---|---|
| 1 — Seleccionar productos **y cantidades**, motivo obligatorio | **La cantidad no tiene dónde guardarse** (§2.a) |
| 2 — Literal si la cantidad supera la vendida | Se puede validar; el dato no se persiste (§2.a) |
| 3 — Aumentar existencia con `Devolución de cliente` | El tipo **está sembrado** (§2.b) |
| 4 — No sobre venta anulada | Lectura de estado; molde del #99 |
| 5 — **Recalcular el saldo de la factura** | Requiere el monto devuelto → depende de §2.a |
| 6 — `sp_DevolucionesVentas_Insertar` con transacción | En `ventas.sql` |

### a) El criterio 1 pide cantidad y la tabla no la tiene

La lectura literal de la tabla es: *se devuelve la línea completa*. Pero el criterio 1 dice
«productos **y cantidades** devueltas», y el criterio 2 valida explícitamente
«la cantidad a devolver supera la vendida» —una comparación que sólo tiene sentido si se puede devolver
menos que lo vendido—.

Es el mismo tipo de choque que el #95 tuvo con `ContactosProveedores`: el criterio describe algo que la
tabla no representa.

→ Tres salidas, y ninguna es gratis:

1. **Pedir la columna `Cantidad decimal(12,2) NOT NULL`** en `DevolucionesVentas`. Es la petición correcta
   y es una columna, no una tabla: barata de conceder.
2. **Devolución total de la línea** mientras no exista la columna: el criterio 2 se vuelve inalcanzable
   (nunca puede superar lo vendido) y el criterio 5 recalcula con el importe completo de la línea.
3. Inventar una tabla nueva → **no**, la regla del proyecto es no tocar el esquema.

→ **Recomendación: pedir la columna y, mientras no exista, implementar (2)** —devolución total de línea,
la cantidad visible pero fija y no editable, con un aviso en pantalla y la limitación escrita en el PR—.
Así el módulo funciona hoy y cuando llegue la columna sólo se habilita el campo.

**Decidilo antes de escribir código**, porque cambia el DTO, la pantalla y los dos criterios.

Y detalle fino: la tabla **no impide devolver la misma línea dos veces** (la PK es propia). Sin cantidad,
eso permite devolver al inventario dos veces la misma línea. → Validá que la línea no tenga ya una
devolución, dentro del procedimiento y con candado.

### b) El tipo de movimiento existe y el motor también

`Devolución de cliente` es uno de los nueve tipos sembrados por el #88 (verificalo antes de sembrarlo de
nuevo). Y el aumento de existencias va **delegando** en `sp_ExistenciasProductos_Actualizar` del #90,
igual que el #101 y el #99: este es el cuarto tiquete que quisiera escribir existencias a mano y la
respuesta sigue siendo la misma.

`DocumentoReferencia`: el `CodigoVenta`, para que el kardex del #92 muestre la venta y su devolución
juntas.

### c) El criterio 5 toca la factura, que es de otro módulo

*«Recalcular el saldo de la factura asociada.»* `Facturas.SaldoPendiente` existe y la factura se enlaza
por `VentaID` (#102).

Dos cosas:

- La venta **puede no tener factura** (el #102 es un paso aparte). → Si no hay factura, el criterio 5 no
  aplica: no es error, es un `IF`.
- ¿Baja el saldo o se registra una nota de crédito? El esquema **no tiene notas de crédito**. → Bajar
  `SaldoPendiente` y `Total`… pero **bajar el total de una factura emitida es delicado** contablemente, y
  si la factura ya está pagada el saldo quedaría negativo.
  → **Recomendación:** bajar sólo `SaldoPendiente`, con piso en cero, y **no tocar `Total`**; y si la
  factura está pagada, no permitir la devolución acá y remitir al #110 (anulación de factura), que es
  exactamente lo que hace el criterio 4 del #104 para el caso hermano. Decilo en el PR.

### d) El criterio 4 y el estado de la venta

Necesita `EstadosVentas` sembrada con `Anulada` — la siembra el #101. Si el #103 se hace antes, la semilla
sale acá con `NOT EXISTS`, mismos nombres.

---

## 3. Criterios de aceptación

1. Cuando el usuario registra una devolución, el sistema debe permitir seleccionar los productos y
   cantidades devueltas, exigiendo el motivo (VTA-05, RF-056).
2. Cuando la cantidad a devolver supera la vendida, el sistema debe mostrar
   `'La cantidad devuelta no puede superar la vendida.'` y no guardar.
3. Cuando se confirma la devolución, el sistema debe aumentar la existencia de los productos devueltos
   con un movimiento de tipo `'Devolución de cliente'` y registrar la devolución en `DevolucionesVentas`.
4. Cuando la venta ya está anulada, el sistema no debe permitir registrar devoluciones: debe mostrar
   `'No se puede registrar una devolución sobre una venta anulada.'`
5. Cuando la devolución se registra, el sistema debe recalcular el saldo de la factura asociada y mostrar
   `'Devolución registrada correctamente.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_DevolucionesVentas_Insertar`—, versionados en
   `sql/procedimientos/ventas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_DevolucionesVentas_Insertar`**: valida el estado de la venta (criterio 4), el motivo, que la línea
  no tenga ya devolución (§2.a), inserta, **delega el aumento de existencias** (§2.b) y ajusta el saldo de
  la factura si existe (§2.c). Una transacción, un `ROLLBACK`.
- **`POST /ventas/:id/devoluciones`**. Permiso: `ventas/registrar` o una clave propia —revisá el catálogo
  antes de inventarla, porque las cuatro de ventas ya están sembradas—.
- **Front**: en el detalle de la venta, el diálogo con las líneas, el campo de cantidad (§2.a: editable o
  fijo según la decisión) y **el motivo obligatorio**. Recordá la trampa de la guía §11.4: un
  `confirmDialog` no puede hospedar un campo de texto obligatorio → `Dialog` propio.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('DevolucionesVentas')"   # ¿ya hay Cantidad?
Q "SELECT Nombre FROM TiposMovimientosInventario WHERE Nombre LIKE '%cliente%'"

# criterio 1: sin motivo no guarda
curl -s -b $C -X POST $A/ventas/1/devoluciones -H 'Content-Type: application/json' \
  -d '{"lineas":[{"detalleVentaId":1,"cantidad":1}]}'

# criterio 2
curl -s -b $C -X POST $A/ventas/1/devoluciones -H 'Content-Type: application/json' \
  -d '{"motivo":"Producto defectuoso","lineas":[{"detalleVentaId":1,"cantidad":9999}]}'

# criterio 3
Q "SELECT ProductoID, ExistenciaActual FROM ExistenciasProductos WHERE ProductoID = 3"
curl -s -b $C -X POST $A/ventas/1/devoluciones -H 'Content-Type: application/json' \
  -d '{"motivo":"Producto defectuoso","lineas":[{"detalleVentaId":1,"cantidad":1}]}'
Q "SELECT ProductoID, ExistenciaActual FROM ExistenciasProductos WHERE ProductoID = 3"   # +1
Q "SELECT t.Nombre, m.Cantidad, m.DocumentoReferencia FROM MovimientosInventario m
   JOIN TiposMovimientosInventario t ON t.TipoMovInventarioID = m.TipoMovInventarioID
   ORDER BY m.MovimientoInventarioID DESC"
Q "SELECT * FROM DevolucionesVentas"

# §2.a: la misma línea dos veces
curl -s -b $C -X POST $A/ventas/1/devoluciones -H 'Content-Type: application/json' \
  -d '{"motivo":"Otra vez","lineas":[{"detalleVentaId":1,"cantidad":1}]}'

# criterio 5
Q "SELECT CodigoFactura, Total, SaldoPendiente FROM Facturas WHERE VentaID = 1"

# criterio 4: sobre una venta anulada
# (anular con el #104 y repetir la llamada)

# criterio 6: ROLLBACK
Q "EXEC sp_rename 'dbo.MovimientosInventario','M_off'"
curl -s -b $C -X POST $A/ventas/2/devoluciones -H 'Content-Type: application/json' \
  -d '{"motivo":"x","lineas":[{"detalleVentaId":2,"cantidad":1}]}' -o /dev/null -w '%{http_code}\n'
Q "SELECT COUNT(*) FROM DevolucionesVentas"
Q "EXEC sp_rename 'dbo.M_off','MovimientosInventario'"
```

Checklist antes de pedir revisión:

- [ ] **La decisión de §2.a está tomada, implementada y escrita en el PR** (cantidad pedida / línea total)
- [ ] La misma línea **no se puede devolver dos veces** (§2.a)
- [ ] El aumento de existencias **delega** en el envoltorio del #90 (§2.b)
- [ ] `DocumentoReferencia` = `CodigoVenta`, y el kardex del #92 lo muestra
- [ ] La venta **sin factura** no rompe el criterio 5 (§2.c)
- [ ] La factura **pagada** no se toca acá: se remite al #110 (§2.c)
- [ ] El motivo es obligatorio y va en un `Dialog`, no en un `confirmDialog`
- [ ] `ROLLBACK` verificado; existencias restauradas; `sys.tables` en **76**

---

## 6. Trampas

1. **`DevolucionesVentas` no tiene `Cantidad`** (§2.a): es la decisión central del tiquete.
2. **Nada impide devolver dos veces la misma línea** (§2.a).
3. **Un solo lugar escribe existencias** (§2.b).
4. **Bajar el `Total` de una factura emitida es delicado** (§2.c): sólo el saldo, con piso en cero.
5. **La venta puede no tener factura**: el criterio 5 es condicional.
6. **`confirmDialog` no sirve para el motivo** (guía §11.4).
7. **En el PR usar `Closes #103`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. Resolvé §2.a primero; el resto es el molde del #99, ya escrito.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/103-devolucion-de-venta
# ... trabajo
git add -A && git commit -m "feat(ventas): registro de devoluciones de venta (#103)"
git push -u origin feat/103-devolucion-de-venta
```
