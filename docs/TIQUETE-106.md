# Arranque — #106 Generar factura

> Documento de acción para el tiquete
> [#106 [FAC-01]](https://github.com/joseetg05/taller-mecanico/issues/106).
> Leer antes: `docs/TIQUETE-102.md` (§2.a: quién es el dueño de insertar facturas — se decide ahí o acá) y
> `docs/TIQUETE-97.md` (el molde de cabecera + líneas + consecutivo).
> Estimación del tablero: **13 puntos**, prioridad alta, labels `frontend`, `backend`, `facturacion`.

---

## 1. Dónde encaja

Es el tiquete más grande del bloque y el **dueño de `Facturas`**. Todo lo que factura —órdenes, ventas,
servicios sueltos— pasa por acá.

---

## 2. Punto de partida

Medido:

```
Facturas   FacturaID, CodigoFactura varchar, ClienteID NOTNULL, OrdenTrabajoID NULL, VentaID NULL,
           FechaHora, Subtotal, Impuestos, Descuentos, Total, SaldoPendiente, EstadoFacturaID NOTNULL,
           UsuarioEmiteID NOTNULL
           → **no hay FormaPagoID, ni ManoDeObra, ni FechaVencimiento**
DetalleServiciosXFacturas   FacturaID, ServicioID, Cantidad, PrecioUnitario
DetalleProductosXFacturas   FacturaID, ProductoID, Cantidad, PrecioUnitario
EstadosFactura              EstadoFactura, Nombre, Estado    — **vacía**, y la PK no se llama …ID
ConfiguracionesGenerales    1 fila, con LimiteDescuentos y PorcentajeImpuestoDefault
```

| Criterio | Estado |
|---|---|
| 1 — Cuatro orígenes, incluida la combinación | Las dos FK son nullable: los cuatro caben (§2.a) |
| 2 — Trece datos, con **forma de pago** y **mano de obra** | **Dos no tienen columna** (§2.b) |
| 3 — Descuento sobre el límite exige autorización | `LimiteDescuentos` existe; `ventas/aplicar-descuento` está sembrado (§2.c) |
| 4 — Precios conservados | Sale de copiar, no de `JOIN` (§2.d) |
| 5 — Estado `Pendiente` | `EstadosFactura` **vacía**: la semilla es de este tiquete (§2.e) |
| 6 — Tres procedimientos, `facturas.sql` nuevo | Rango nuevo (§2.f) |

### a) Los cuatro orígenes con dos columnas nullable

`OrdenTrabajoID` y `VentaID` son ambas nullable, así que:

| Origen | `OrdenTrabajoID` | `VentaID` |
|---|---|---|
| Orden de trabajo | sí | null |
| Venta directa | null | sí |
| Servicios independientes | null | null |
| Combinación | **según de dónde venga**; ambas pueden llenarse |

Nada que pedir. Pero **la validación sí es trabajo**: una factura desde una orden debe copiar los
servicios y repuestos de esa orden y **no permitir facturarla dos veces** —la misma carrera que el #102
§2.b, y `OrdenTrabajoID` tampoco tiene índice único—. Candado `UPDLOCK` y petición anotada.

### b) Dos de los trece datos del criterio 2 no tienen dónde ir

- **Forma de pago**: `Facturas` no la tiene. **Sí la tiene `PagosFacturas`** (`FormaPagoID NOT NULL`).
  → Lectura correcta: la forma de pago es del **pago**, no de la factura, y la factura nace `Pendiente`
  (criterio 5) o sea **sin pago todavía**. Así que en la factura la forma de pago se **muestra** desde sus
  pagos (vacío mientras no haya ninguno), y quien la registra es el #111.
  Y el criterio 2 del #101 ya tenía el reflejo contrario: `Ventas.FormaPagoID` sí existe. → Si la factura
  viene de una venta, se puede mostrar la de la venta. **Escribí en el PR cómo lo resolviste**; es una
  incoherencia del esquema, no tuya.
- **Mano de obra**: no hay columna ni en la cabecera ni en las líneas de servicio. Las órdenes la manejan
  como horas de empleados (#71). → Dos salidas: **una línea de servicio «Mano de obra»** en
  `DetalleServiciosXFacturas` —se puede hoy, sale del catálogo de servicios— o pedir la columna.
  **Recomendación: la línea de servicio**, porque además la deja desglosada en el PDF del #109. Decilo.

Ninguna de las dos justifica bloquear el tiquete: se implementa con lo que hay y se anota la petición.

### c) El criterio 3 es la parte que hay que pensar

*«Descuento superior al límite configurado exige autorización de un usuario con el permiso Aplicar
descuentos.»* Medido: `ConfiguracionesGenerales.LimiteDescuentos` existe y el permiso
`ventas/aplicar-descuento` es el `PermisoID` **39**.

La ambigüedad: **¿autoriza el mismo usuario que tiene el permiso, o hay que pedir credenciales de un
tercero?** «Autorización de un usuario con el permiso» suena a lo segundo (un supervisor que aprueba en la
caja del cajero), y eso es un mecanismo que **el sistema no tiene**: la sesión es una sola, en memoria.

→ **Recomendación: el mismo usuario.** Si el usuario en sesión tiene el permiso 39, el descuento pasa; si
no, 403 con un mensaje que diga qué falta. Es coherente con `inventario/autorizar-negativo`, que el
proyecto resolvió exactamente así en el #70. Una autorización por credenciales de un tercero es un tiquete
propio —y hay que decirlo en el PR para que el negocio confirme—.

Y verificá `PermisosXRoles` para el 39: la lección del #44 es que la clave sembrada sin asignar da 403
hasta al administrador.

`LimiteDescuentos` es nullable: si viene nulo, **no hay límite** → no exijas nada (o tratalo como cero,
pero decidilo y escribilo).

### d) El criterio 4: copiar, nunca `JOIN`

Los precios se **copian** a las líneas de factura en el momento de emitir. En el detalle y el PDF salen de
`DetalleServiciosXFacturas`/`DetalleProductosXFacturas`; de `Servicios`/`Productos` sólo el nombre.
Ya es el tercer tiquete con la misma advertencia (#98 §2.d, #105 §2.c) porque es el error más fácil.

Verificalo cambiando el catálogo y recargando la factura.

### e) Las semillas de `EstadosFactura`, y su columna rara

Vacía. El #107 enumera los cinco estados: `Pendiente`, `Pagada`, `Parcialmente pagada`, `Anulada`,
`Reembolsada`. → **Sembralos acá los cinco** con `NOT EXISTS`, con esos nombres exactos, y que el #107 los
consuma.

Y la trampa de nombre: la PK es **`EstadoFactura`**, sin `ID` (familia documentada en la guía §11.7). Un
`JOIN` escrito por analogía revienta con `Msg 207`.

`SaldoPendiente` nace en **`Total`** (la factura nace `Pendiente`).

### f) El archivo y el rango

`sql/procedimientos/facturas.sql` es nuevo. Rango de errores: **`519xx`** si el #101 tomó `518xx` —
confirmalo en `docs/GUIA-TECNICA.md` §4.3 antes de escribir el primer `THROW`, porque dos módulos con el
mismo rango ya causaron un defecto real (#70 vs #87).

**Y el punto del #102 §2.a**: si el #102 ya escribió `sp_Facturas_Insertar`, **este tiquete lo extiende, no
lo duplica**. Un solo procedimiento inserta facturas.

---

## 3. Criterios de aceptación

1. Cuando el Cajero genera una factura, el sistema debe permitir originarla desde una orden de trabajo,
   una venta directa, servicios independientes o una combinación de servicios y productos (FAC-01,
   RF-058).
2. Cuando se genera, la factura debe contener número consecutivo único, datos del taller, datos del
   cliente, fecha y hora, detalle de servicios, detalle de productos, mano de obra, impuestos, descuentos,
   subtotal, total, forma de pago, estado y usuario que la emite (RF-058, RF-074).
3. Cuando se aplica un descuento superior al límite configurado, el sistema debe exigir autorización de un
   usuario con el permiso «Aplicar descuentos» (RF-075, TRV-02, regla de negocio 12).
4. Cuando la factura se genera, el sistema debe conservar los precios aplicados aunque después cambien los
   del catálogo (RF-076, regla de negocio 8).
5. Cuando la factura se emite correctamente, el sistema debe dejarla en estado `'Pendiente'` y mostrar
   `'Factura generada correctamente.'`; si falla debe mostrar
   `'No se pudo generar la factura, intente nuevamente.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Facturas_Insertar`,
   `sp_DetalleServiciosXFacturas_Insertar`, `sp_DetalleProductosXFacturas_Insertar`—, versionados en
   `sql/procedimientos/facturas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/facturas.sql`** con las cinco semillas de estado (§2.e).
- **`sp_Facturas_Insertar`**: consecutivo con `UPDLOCK`, los cuatro orígenes (§2.a), el candado contra la
  doble factura, el límite de descuento (§2.c), totales, `SaldoPendiente = Total`, estado `Pendiente`.
  Una transacción para todo.
- **Los dos procedimientos de líneas**, que copian precio y cantidad (§2.d).
- **`POST /facturas`**. **El catálogo no tiene `facturas/registrar`** (medido: sólo `facturas/consultar` 40
  y `facturas/anular` 41) → hay que **crear la clave y asignarla**, y decir en el PR cuál se creó.
- **Front**: `/facturas` con «Nueva factura»: selector de origen, líneas desde la orden o la venta,
  servicios sueltos, descuentos con el aviso del límite, totales en vivo.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt; O='Origin: http://localhost:3000'
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT EstadoFactura, Nombre FROM EstadosFactura"          # los cinco
Q "SELECT LimiteDescuentos, PorcentajeImpuestoDefault FROM ConfiguracionesGenerales"
Q "SELECT Nombre FROM Permisos WHERE Nombre LIKE 'facturas%'"

# criterio 1: los cuatro orígenes
curl -s -b $C -X POST $A/facturas -H "$O" -H 'Content-Type: application/json' -d '{"origen":"orden","ordenTrabajoId":1}'
curl -s -b $C -X POST $A/facturas -H "$O" -H 'Content-Type: application/json' -d '{"origen":"venta","ventaId":1}'
curl -s -b $C -X POST $A/facturas -H "$O" -H 'Content-Type: application/json' -d '{"origen":"servicios","clienteId":2,"servicios":[{"servicioId":1,"cantidad":1,"precioUnitario":15000}]}'
Q "SELECT CodigoFactura, OrdenTrabajoID, VentaID, Total, SaldoPendiente, EstadoFacturaID FROM Facturas"

# §2.a: la misma orden dos veces, y en paralelo
( curl -s -b $C -X POST $A/facturas -H "$O" -H 'Content-Type: application/json' -d '{"origen":"orden","ordenTrabajoId":2}' -o /dev/null & \
  curl -s -b $C -X POST $A/facturas -H "$O" -H 'Content-Type: application/json' -d '{"origen":"orden","ordenTrabajoId":2}' -o /dev/null & wait )
Q "SELECT COUNT(*) FROM Facturas WHERE OrdenTrabajoID = 2"    # **1**

# criterio 3: con un usuario sin el permiso 39
curl -s -c /tmp/op.txt -X POST $A/auth/login -H "$O" -H 'Content-Type: application/json' \
  -d '{"usuario":"qa_operador","contrasena":"QaRev66!"}' -o /dev/null
curl -s -b /tmp/op.txt -X POST $A/facturas -H "$O" -H 'Content-Type: application/json' \
  -d '{"origen":"servicios","clienteId":2,"descuentos":99999,"servicios":[{"servicioId":1,"cantidad":1,"precioUnitario":15000}]}' -w '\n%{http_code}\n'

# criterio 4
Q "UPDATE Servicios SET PrecioBase = 99999 WHERE ServicioID = 1"
curl -s -b $C $A/facturas/3 | python3 -m json.tool | grep -i precio     # **sin cambio**
Q "UPDATE Servicios SET PrecioBase = 15000 WHERE ServicioID = 1"

# criterio 5 y 6: ROLLBACK
Q "EXEC sp_rename 'dbo.DetalleServiciosXFacturas','DSF_off'"
curl -s -b $C -X POST $A/facturas -H "$O" -H 'Content-Type: application/json' \
  -d '{"origen":"servicios","clienteId":2,"servicios":[{"servicioId":1,"cantidad":1,"precioUnitario":15000}]}' -o /dev/null -w '%{http_code}\n'
Q "SELECT COUNT(*) FROM Facturas"
Q "EXEC sp_rename 'dbo.DSF_off','DetalleServiciosXFacturas'"
```

Checklist antes de pedir revisión:

- [ ] **Un solo procedimiento inserta facturas** (§2.f / #102 §2.a)
- [ ] Los cuatro orígenes funcionan, y una orden/venta **no se factura dos veces** ni en paralelo (§2.a)
- [ ] Forma de pago y mano de obra: **resueltas con lo que hay y explicadas en el PR** (§2.b)
- [ ] El límite de descuento se aplica; el permiso 39 está **asignado en `PermisosXRoles`** (§2.c)
- [ ] `LimiteDescuentos` nulo tiene comportamiento definido
- [ ] Los precios son **copiados**, verificado cambiando el catálogo (§2.d)
- [ ] Los cinco estados sembrados con `NOT EXISTS`; el `JOIN` usa **`EstadoFactura`** (§2.e)
- [ ] `SaldoPendiente = Total` al nacer, estado `Pendiente`
- [ ] El rango de errores **no choca** con el del #101 (§2.f)
- [ ] La clave de permiso creada y dicha en el PR
- [ ] `ROLLBACK` verificado; `sys.tables` en **76**

---

## 6. Trampas

1. **`Facturas` no tiene forma de pago ni mano de obra** (§2.b): dos de los trece datos del criterio 2.
2. **«Autorización de un usuario con el permiso» es ambiguo** (§2.c): resolvelo como el #70 y decilo.
3. **`EstadosFactura.EstadoFactura`** (§2.e): el `JOIN` por analogía falla con `Msg 207`.
4. **Copiar, no `JOIN`** (§2.d).
5. **`OrdenTrabajoID` no es único** (§2.a): candado.
6. **No existe `facturas/registrar`**: hay que crearla y asignarla.
7. **Rangos de error duplicados** (§2.f): ya pasó una vez.
8. **En el PR usar `Closes #106`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Trece puntos, y bien puestos. Si hay que partirlo: primero orden + venta, después servicios
independientes y la combinación. Lo que **no** se parte es el consecutivo, la transacción y las semillas.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/106-generar-factura
# ... trabajo
git add -A && git commit -m "feat(facturacion): generacion de facturas desde ordenes, ventas y servicios (#106)"
git push -u origin feat/106-generar-factura
```
