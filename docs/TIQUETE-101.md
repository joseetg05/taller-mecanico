# Arranque — #101 Registrar venta con validación de existencia

> Documento de acción para el tiquete
> [#101 [VTA-01/02/03]](https://github.com/joseetg05/taller-mecanico/issues/101).
> Leer antes: `docs/TIQUETE-70.md` (el descuento de inventario, que acá es el mismo patrón) y
> `docs/TIQUETE-97.md` (§2.a: la forma de pago y las semillas compartidas).
> Estimación del tablero: 8 puntos, prioridad alta, labels `frontend`, `backend`, `ventas`,
> `inventario`.

---

## 1. Dónde encaja

**Abre el módulo de ventas** y es el criterio 2 del #90 —«la venta confirmada resta»— que quedó escrito
como contrato. Los otros cuatro de ventas dependen de él.

Y a diferencia de la compra, acá **el inventario se mueve en el mismo acto**: no hay paso de confirmación
aparte. El criterio 4 lo dice.

---

## 2. Punto de partida

Medido — tablas vacías:

```
Ventas          VentaID, CodigoVenta varchar(20), ClienteID NOT NULL, OrdenTrabajoID NULL,
                EmpleadoVendedorID NOT NULL, EmpleadoCajeroID NULL, FechaHora,
                Subtotal, Impuestos, Descuentos, Total, FormaPagoID NOT NULL, EstadoVentaID
DetallesVentas  DetalleVentaID, VentaID, ProductoID, Cantidad, PrecioUnitario, Descuentos decimal(12,2)
EstadosVentas   — vacía
```

| Criterio | Estado |
|---|---|
| 1 — Trece datos, «cliente **cuando corresponda**» | `ClienteID` es **`NOT NULL`** (§2.a) |
| 2 — Validar existencia y **mostrar la restante** | Se resuelve leyendo, como el #68 |
| 3 — Literal y no confirmar sin autorización | El literal **es el del #70** (§2.b) |
| 4 — Reducir inventario en la misma transacción | El motor está; se delega (§2.c) |
| 5 — Consecutivo y precios conservados | Molde del #97; `DetallesVentas` **sí tiene descuento por línea** (§2.d) |
| 6 — Dos procedimientos con transacción | `ventas.sql` es **archivo nuevo** |

### a) «Cliente cuando corresponda» choca con la columna

El criterio 1 dice *«cliente cuando corresponda»*, o sea que una venta de mostrador podría no tener
cliente. Pero `Ventas.ClienteID` es **`NOT NULL`** con FK.

Es el mismo problema que el #73 tuvo con `Usuarios.EmpleadoID`: el criterio pide algo que la columna no
permite.

→ Dos salidas: pedir que admita nulos, o **un cliente genérico de contado**. → **Recomendación: el cliente
genérico**, sembrado con `NOT EXISTS` —«Cliente de contado»— y preseleccionado en la pantalla. Se puede
hacer hoy, no requiere negociar esquema, y tiene una ventaja real: el historial del cliente (#43) sigue
funcionando sin ramas para el caso nulo.

**Decilo en el PR**, y anotá la petición de nulos para cuando el negocio decida.

### b) El literal del criterio 3 ya existe en el proyecto

`'La existencia disponible es insuficiente.'` es **el mismo literal del criterio 2 del #70**, y ya está
en `apps/api/src/modules/ordenes/mensajes.ts` como `MENSAJE_EXISTENCIA_INSUFICIENTE_CONSUMO`.

→ **No lo redeclares en el módulo de ventas.** Justo eso ya causó un defecto: el #68 y el #70 declararon
la misma constante con textos distintos y al integrar quedó uno solo, así que el consumo mostraba el
mensaje del otro tiquete. Lo correcto es un literal compartido —`common/mensajes.ts`— o importar el que
existe, y decirlo en el PR.

Y la autorización: **el permiso `inventario/autorizar-negativo`**, con `@PermiteNegativo` y
`@MensajeNegativo`, que es para lo que existen. Sin permiso, la venta no se confirma; con permiso, el
#93 exige además el motivo.

### c) El inventario se mueve delegando, y con el tipo correcto

`sp_ExistenciasProductos_Actualizar` (el envoltorio del #90) con el tipo **`Venta`** (id 2 de los nueve
sembrados) y `CodigoVenta` como documento de referencia. La transacción la abre `sp_Ventas_Insertar`; el
`ROLLBACK` es uno.

**No escribas `ExistenciasProductos` desde acá.** Es el tercer módulo que la toca —después del #70 y del
#98— y la regla del #90 sigue siendo la misma: un solo lugar.

La bodega: `DetallesVentas` **no tiene `BodegaID`**. Misma decisión que el #98: bodega por omisión del
producto, con `@BodegaID` opcional para que la pantalla pueda elegir, y la petición anotada.

### d) `DetallesVentas` tiene descuento por línea — y las órdenes no

Detalle medido que vale la pena notar: acá **sí** existe `Descuentos` por línea, mientras
`ServiciosXOrdenTrabajo` y `RepuestosXOrdenTrabajo` no lo tienen (fue la petición 7 del documento de
dudas, que se descartó).

→ Aprovechalo: el criterio 1 pide descuentos y la columna está. Y ojo con
`ConfiguracionesGenerales.LimiteDescuentos` (medido): existe una configuración de límite y hay una clave
`ventas/aplicar-descuento` **ya sembrada**. O sea que el descuento por encima del límite debería pedir esa
clave. Ningún criterio lo dice, pero la clave y la configuración están: **preguntalo antes de ignorarlo**,
porque implementar el descuento sin límite y después agregarlo es rehacer la pantalla.

### e) Tres semillas, y dos son compartidas

- **`EstadosVentas`** vacía: al menos `Confirmada` y `Anulada` (las que usan el #104 y el #105).
- **`FormasPago`**: la comparte con el #97. Si el #97 ya la sembró, `NOT EXISTS` y **los mismos nombres**.
- **El cliente genérico** (§2.a).

---

## 3. Criterios de aceptación

1. Cuando el Vendedor registra una venta, el sistema debe pedir cliente cuando corresponda, vendedor,
   cajero, fecha y hora, productos, cantidades, precios unitarios, impuestos, descuentos, subtotal,
   total, forma de pago y estado (VTA-01, RF-055).
2. Cuando agrega un producto, el sistema debe validar la existencia disponible antes de permitir la línea
   y mostrar la existencia restante (VTA-02, RF-055).
3. Cuando la cantidad supera la existencia disponible, el sistema debe mostrar
   `'La existencia disponible es insuficiente.'` y no permitir confirmar sin la autorización
   correspondiente (RF-048, INV-09).
4. Cuando se confirma la venta, el sistema debe reducir automáticamente el inventario y registrar los
   movimientos dentro de la misma transacción (VTA-03, RF-055, RNF-008, regla de negocio 6).
5. Cuando la venta se confirma, el sistema debe generar su número consecutivo único, conservar los
   precios aplicados y mostrar `'Venta registrada correctamente.'` (RF-074, RF-076).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Ventas_Insertar`, `sp_DetallesVentas_Insertar`—,
   versionados en `sql/procedimientos/ventas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos. El procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante
   cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/ventas.sql`** nuevo, rango **`518xx`** (verificar en `docs/GUIA-TECNICA.md` §4.3),
  con las tres semillas (§2.e).
- **`sp_Ventas_Insertar`**: valida, genera el consecutivo con candado, inserta cabecera y líneas, calcula
  totales, **delega el descuento de inventario** por línea (§2.c) y deja la venta confirmada. Una
  transacción.
- **`POST /ventas`** con `ventas/registrar`, que **ya existe** en el catálogo (medido). Verificá a qué
  roles está asignada.
- **Front**: `/ventas` con el diálogo de alta: cliente (con el genérico preseleccionado), vendedor,
  cajero, líneas con **existencia visible antes de escribir la cantidad** (criterio 2), descuentos y
  totales en vivo.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT Nombre FROM EstadosVentas"; Q "SELECT Nombre FROM FormasPago"
Q "SELECT ClienteID, Nombre FROM Clientes WHERE Nombre LIKE '%contado%'"

Q "SELECT ProductoID, SUM(ExistenciaActual) FROM ExistenciasProductos GROUP BY ProductoID"

# criterio 2: la existencia viaja con el catálogo
curl -s -b $C "$A/ventas/catalogos/productos" | head -c 300

# criterio 3, sin autorización
curl -s -b $C -X POST $A/ventas -H 'Content-Type: application/json' -d '{
  "clienteId":1,"empleadoVendedorId":2003,"formaPagoId":1,
  "lineas":[{"productoId":3,"cantidad":99999,"precioUnitario":8500}]}'

# criterios 1, 4 y 5
curl -s -b $C -X POST $A/ventas -H 'Content-Type: application/json' -d '{
  "clienteId":2,"empleadoVendedorId":2003,"empleadoCajeroId":2004,"formaPagoId":1,
  "lineas":[{"productoId":3,"cantidad":2,"precioUnitario":8500,"descuentos":0}],
  "impuestos":13,"descuentos":0}'
Q "SELECT CodigoVenta, Subtotal, Impuestos, Total FROM Ventas"
Q "SELECT t.Nombre, m.Cantidad, m.ExistenciaAnterior, m.ExistenciaPosterior, m.DocumentoReferencia
   FROM MovimientosInventario m JOIN TiposMovimientosInventario t ON t.TipoMovInventarioID=m.TipoMovInventarioID"

# criterio 5: el precio queda congelado
Q "UPDATE Productos SET PrecioVenta = 99999 WHERE ProductoID = 3"
Q "SELECT PrecioUnitario FROM DetallesVentas"
Q "UPDATE Productos SET PrecioVenta = 8500 WHERE ProductoID = 3"

# criterio 6: ROLLBACK — sin movimientos no queda venta
Q "EXEC sp_rename 'dbo.MovimientosInventario','M_off'"
curl -s -b $C -X POST $A/ventas -H 'Content-Type: application/json' -d '{"clienteId":2,"empleadoVendedorId":2003,"formaPagoId":1,"lineas":[{"productoId":3,"cantidad":1,"precioUnitario":8500}]}'
Q "SELECT COUNT(*) FROM Ventas"
Q "EXEC sp_rename 'dbo.M_off','MovimientosInventario'"

# limpieza
Q "DELETE FROM DetallesVentas; DELETE FROM Ventas; DELETE FROM MovimientosInventario; UPDATE ExistenciasProductos SET ExistenciaActual=10"
```

Checklist antes de pedir revisión:

- [ ] El cliente genérico sembrado y preseleccionado; la petición de nulos anotada (§2.a)
- [ ] **El literal del criterio 3 se comparte, no se redeclara** (§2.b)
- [ ] El inventario se mueve **delegando** en el envoltorio del #90, con el tipo `Venta` (§2.c)
- [ ] El precio queda **congelado** en la línea: verificado
- [ ] El descuento por línea funciona, y se **preguntó** por el límite y la clave que ya existen (§2.d)
- [ ] Las tres semillas con `NOT EXISTS` y nombres coordinados con el #97 (§2.e)
- [ ] La existencia se ve **antes** de escribir la cantidad (criterio 2)
- [ ] `ROLLBACK` verificado; existencias restauradas; `sys.tables` en **76**

---

## 6. Trampas

1. **`ClienteID` es `NOT NULL`** (§2.a): cliente genérico, no una rama nula.
2. **No redeclares el literal del #70** (§2.b): ya causó un defecto real.
3. **Un solo lugar escribe existencias** (§2.c).
4. **Hay una clave y un límite de descuento ya sembrados** (§2.d): preguntá antes de ignorarlos.
5. **`FormasPago` es compartida** (§2.e): mismos nombres que el #97.
6. **Acá no hay paso de confirmación**: la venta mueve inventario al registrarse.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #101`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Ocho puntos. Lo que hay que decidir antes de escribir código son tres cosas: el cliente genérico, el
literal compartido y qué se hace con el límite de descuentos.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/101-registrar-venta
# ... trabajo
git add -A && git commit -m "feat(ventas): registro de venta con descuento de inventario (#101)"
git push -u origin feat/101-registrar-venta
```
