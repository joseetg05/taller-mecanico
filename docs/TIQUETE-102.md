# Arranque — #102 Generar comprobante de venta

> Documento de acción para el tiquete
> [#102 [VTA-04]](https://github.com/joseetg05/taller-mecanico/issues/102).
> Leer antes: `docs/TIQUETE-63.md` (la conversión de un documento en otro, que es el mismo problema) y
> `docs/TIQUETE-106.md` (la factura, que este tiquete crea sin ser su dueño).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `ventas`,
> `facturacion`.

---

## 1. Dónde encaja

Es **la conversión venta → factura**, y por lo tanto **pisa territorio del #106**, que es el dueño de
generar facturas. Eso hay que resolverlo antes de escribir código, no después.

---

## 2. Punto de partida

Medido:

```
Facturas                    FacturaID, CodigoFactura varchar(20), ClienteID, OrdenTrabajoID NULL,
                            VentaID NULL, FechaHora, Subtotal, Impuestos, Descuentos, Total,
                            SaldoPendiente, EstadoFacturaID, UsuarioEmiteID
DetalleProductosXFacturas   DetalleProductoFacturaID, FacturaID, ProductoID, Cantidad, PrecioUnitario
DetalleServiciosXFacturas   DetalleServicioFacturaID, FacturaID, ServicioID, Cantidad, PrecioUnitario
EstadosFactura              **EstadoFactura**, Nombre, Estado    — vacía, y ojo con el nombre (§2.d)
```

| Criterio | Estado |
|---|---|
| 1 — Generar sólo si está confirmada | Por construir |
| 2 — Factura con consecutivo, enlazada, precios conservados | `Facturas.VentaID` existe: el enlace está |
| 3 — No generar dos, y **ofrecer abrir** | **No hay índice único en `VentaID`** (§2.b) |
| 4 — Visualizar e imprimir en **PDF** | **Es el #109**, no este tiquete (§2.c) |
| 5 — Literal sin dejar estado inconsistente | Sale del `ROLLBACK` |
| 6 — `sp_Ventas_GenerarComprobante` con transacción | En `ventas.sql`, del #101 |

### a) Quién es el dueño de crear facturas: este tiquete o el #106

El #106 es *«[FAC-01] Generar factura»* y el #102 es *«generar el comprobante de la venta»*. Los dos
insertan en `Facturas`.

→ **Recomendación: que exista un solo procedimiento que inserte facturas**, del #106, y que este tiquete
lo **invoque**. Es exactamente la decisión del #63 con `sp_OrdenesTrabajo_Insertar`: la conversión no
escribió su propio `INSERT`, reusó el del dueño.

Si el #102 se hace **antes** del #106 —que es el orden del tablero—, entonces este tiquete escribe
`sp_Facturas_Insertar` con su forma final y el #106 lo consume. Lo que **no** puede pasar es que queden
dos caminos escribiendo `Facturas`: el proyecto ya vio ese problema con `ExistenciasProductos` y costó
tres tiquetes desenredarlo.

**Acordalo con quien tome el #106 y escribilo en el PR.**

### b) El criterio 3 y la carrera que la base no impide

*«Cuando la venta ya tiene comprobante, no debe permitir generar otro.»* `Facturas.VentaID` **no tiene
índice único** (medido), así que dos clics rápidos crean dos facturas con dos consecutivos. Es el mismo
riesgo que el #63 documentó para `OrdenesTrabajo.CotizacionID`.

→ Validalo **dentro** del procedimiento con `WITH (UPDLOCK, HOLDLOCK)` sobre `Facturas` filtrando por
`VentaID`, en la misma transacción que inserta. Y anotá la petición de índice único.

Y el *«ofrecer abrirlo»* del criterio 3: la respuesta del 409 tiene que traer **el id y el código de la
factura existente**, o la pantalla no puede ofrecer nada. Es lo que el #63 §2.e resolvió para la orden ya
creada.

### c) El criterio 4 pide PDF, y el PDF es el #109

*«Debe permitir visualizarlo e imprimirlo en PDF»* aparece igual en el **#109 [FAC-04]**, que es su
tiquete.

→ **No metas una librería de PDF acá.** Este tiquete deja el comprobante creado y un enlace a la vista de
factura; el #109 decide con qué se genera el PDF —y esa decisión, tomada dos veces, deja dos librerías o
dos formatos—.

Lo que sí puede hacer este tiquete sin invadir: **abrir la factura recién creada**, como el #63 abre la
orden. Y decir en el PR que el criterio 4 se cumple en el #109.

### d) La columna de `EstadosFactura` se llama `EstadoFactura`, sin `ID`

Medido: `EstadosFactura(EstadoFactura, Nombre, Estado)`. Es otra de la familia de nombres desalineados
que la guía documenta en §11.7 —como `CategoriasVehiculos.CatVehiculoID`—.

→ Un `JOIN` escrito por analogía (`EstadoFacturaID = EstadoFacturaID`) falla con `Msg 207`. Y la tabla
**está vacía**: los estados de factura los siembra el #107, así que hay que coordinar quién los crea.
Si este tiquete necesita dejar la factura en un estado, la semilla mínima —`Pendiente de pago`, `Pagada`,
`Anulada`— sale acá con `NOT EXISTS`.

### e) Qué saldo nace la factura

`Facturas.SaldoPendiente` es `NOT NULL`. Una venta de contado ya cobrada debería nacer con saldo cero;
una a crédito, con el total.

→ `Ventas` tiene `FormaPagoID` pero **no dice si se cobró**. Lo honesto: **saldo = total**, y que el cobro
lo registre el #111 (pagos). Si el negocio quiere que la venta de contado nazca pagada, hace falta crear
el pago en la misma transacción —igual que la compra de contado del #97 §2.a—, y eso conviene decidirlo
con quien tome el #111.

---

## 3. Criterios de aceptación

1. Cuando la venta está confirmada, el sistema debe permitir generar su factura o comprobante asociado
   (VTA-04, RF-056).
2. Cuando se genera el comprobante, el sistema debe crear la factura con número consecutivo único
   enlazada a la venta y conservar los precios aplicados en ella (RF-058, RF-076).
3. Cuando la venta ya tiene comprobante, el sistema no debe permitir generar otro: debe mostrar
   `'Esta venta ya tiene un comprobante generado.'` y ofrecer abrirlo.
4. Cuando el comprobante se genera, el sistema debe permitir visualizarlo e imprimirlo en PDF (RF-060).
5. Si la generación falla, el sistema debe mostrar
   `'No se pudo generar el comprobante, intente nuevamente.'` sin dejar la venta en un estado
   inconsistente.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Ventas_GenerarComprobante`—, versionados en
   `sql/procedimientos/ventas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Ventas_GenerarComprobante`**: valida el estado de la venta, el candado del criterio 3 (§2.b),
  copia las líneas a `DetalleProductosXFacturas` **con el precio de la venta** —no el del catálogo— y
  genera el consecutivo `FAC-<año>-<4 dígitos>` con `UPDLOCK`.
- **La semilla de `EstadosFactura`** si el #107 todavía no existe (§2.d).
- **`POST /ventas/:id/comprobante`** con `ventas/registrar` —o `facturas/registrar` si esa clave se crea
  en el #106; hay que acordarlo—.
- **Front**: el botón en el detalle de la venta, y al terminar **abrir la factura** (§2.c). En el 409, el
  diálogo que ofrece abrir la existente.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT EstadoFactura, Nombre FROM EstadosFactura"       # ojo: la columna NO es EstadoFacturaID

# criterio 1: una venta anulada no genera comprobante
# criterio 2
curl -s -b $C -X POST $A/ventas/1/comprobante | python3 -m json.tool
Q "SELECT CodigoFactura, VentaID, ClienteID, Total, SaldoPendiente FROM Facturas"
Q "SELECT ProductoID, Cantidad, PrecioUnitario FROM DetalleProductosXFacturas"
Q "SELECT PrecioUnitario FROM DetallesVentas"              # **los mismos precios**

# criterio 3, con el id de la factura existente en la respuesta
curl -s -b $C -X POST $A/ventas/1/comprobante | python3 -m json.tool

# §2.b: dos llamadas simultáneas no pueden dejar dos facturas
( curl -s -b $C -X POST $A/ventas/2/comprobante -o /dev/null & \
  curl -s -b $C -X POST $A/ventas/2/comprobante -o /dev/null & wait )
Q "SELECT COUNT(*) FROM Facturas WHERE VentaID = 2"        # **1**

# criterio 5 y 6: ROLLBACK
Q "EXEC sp_rename 'dbo.DetalleProductosXFacturas','DPF_off'"
curl -s -b $C -X POST $A/ventas/3/comprobante -o /dev/null -w '%{http_code}\n'
Q "SELECT COUNT(*) FROM Facturas WHERE VentaID = 3"        # 0
Q "EXEC sp_rename 'dbo.DPF_off','DetalleProductosXFacturas'"

# limpieza
Q "DELETE FROM DetalleProductosXFacturas; DELETE FROM Facturas"
```

Checklist antes de pedir revisión:

- [ ] **Un solo procedimiento inserta facturas**, y quién es su dueño está acordado y dicho (§2.a)
- [ ] El criterio 3 resiste **dos llamadas simultáneas** (§2.b), y la respuesta trae el id para abrir
- [ ] Los precios de la factura son **los de la venta**, no los del catálogo de hoy
- [ ] El PDF **no se implementa acá**, y el PR lo dice (§2.c)
- [ ] El `JOIN` a `EstadosFactura` usa **`EstadoFactura`** (§2.d)
- [ ] Con qué saldo nace la factura está decidido y dicho (§2.e)
- [ ] `ROLLBACK` verificado; `sys.tables` en **76**

---

## 6. Trampas

1. **Dos tiquetes crean facturas** (§2.a): acordá el dueño antes de escribir el `INSERT`.
2. **`VentaID` no es único** (§2.b): candado y petición de índice.
3. **El PDF es el #109** (§2.c).
4. **`EstadosFactura.EstadoFactura`** (§2.d): el `JOIN` por analogía falla.
5. **El saldo inicial es una decisión** (§2.e), no un detalle.
6. **En el PR usar `Closes #102`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y lo que decide si sale bien o mal es **la coordinación con el #106 y el #111**, no el
código.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/102-comprobante-de-venta
# ... trabajo
git add -A && git commit -m "feat(ventas): generacion del comprobante de la venta (#102)"
git push -u origin feat/102-comprobante-de-venta
```
