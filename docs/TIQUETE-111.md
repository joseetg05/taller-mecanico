# Arranque — #111 Registrar pago simple y combinado

> Documento de acción para el tiquete
> [#111 [PAG-01/03]](https://github.com/joseetg05/taller-mecanico/issues/111).
> Leer antes: `docs/TIQUETE-107.md` (§2.b: el recálculo del saldo, que este tiquete **llama**, no
> reimplementa) y `docs/TIQUETE-97.md` (§2.a: `FormasPago`, que es compartida).
> Estimación del tablero: 8 puntos, prioridad alta, labels `frontend`, `backend`, `pagos`,
> `facturacion`.

---

## 1. Dónde encaja

Es el que cobra. Y **el pago combinado del criterio 2 tiene una salida natural en el esquema** que conviene
ver antes de empezar, porque la lectura ingenua lleva a pedir columnas que no hacen falta.

---

## 2. Punto de partida

Medido:

```
PagosFacturas   PagoFacturaID, FacturaID NOTNULL, Monto NOTNULL, FormaPagoID NOTNULL,
                NumeroReferencia varchar NULL, FechaHora NOTNULL, UsuarioRecibeID NOTNULL,
                Observaciones varchar NULL
                → **una forma de pago por fila**, y **sin EstadoPagoID**
FormasPago      **vacía**
Permisos        42 pagos/registrar   ← ya sembrado
```

| Criterio | Estado |
|---|---|
| 1 — Ocho datos | Todos tienen columna |
| 2 — Cinco formas **y combinarlas** | Una fila por forma: el combinado **cabe** (§2.a) |
| 3 — La suma no coincide → literal | Validación en el procedimiento (§2.a) |
| 4 — El monto supera el saldo → literal | Requiere leer el saldo con candado (§2.b) |
| 5 — Saldo y estado **en la misma transacción** | **Llamando al #107**, no duplicando (§2.c) |
| 6 — `sp_PagosFacturas_Insertar`, `pagos.sql` nuevo | Rango nuevo (§2.e) |

### a) El pago combinado: N filas, un solo acto

Cada fila de `PagosFacturas` tiene **una** `FormaPagoID`. → Un pago de ₡50 000 en efectivo + ₡30 000 con
tarjeta son **dos filas** insertadas en la misma transacción. No hace falta pedir ninguna columna.

Lo que no queda representado es *«las dos filas son el mismo pago»* —no hay un `PagoID` agrupador—. Con eso
en la mano:

- El criterio 3 («la suma de las formas de pago no coincide con el monto») se valida **antes de insertar**:
  el DTO trae un `monto` total y una lista de `formas`, y el procedimiento compara. Es una validación de
  entrada, no un estado persistido.
- **La agrupación no se puede consultar después.** El #113 va a listar las filas por separado. Es aceptable
  para cuadrar caja —lo que importa es el total por forma de pago— y hay que **decirlo en el PR**. La
  petición razonable, si el negocio la quiere: `PagosFacturas.GrupoPagoID uniqueidentifier NULL`. Anotala,
  no la esperes.
- **La forma «crédito»** del criterio 2 es rara: cobrar «a crédito» no es cobrar. → Sembrala igual (el
  criterio la pide) pero decidí y escribí qué significa: lo defendible es que un pago con forma `Crédito`
  **sí baja el saldo** (el cliente firmó un documento) o que no se ofrece en esta pantalla. **Elegí una.**

### b) El criterio 4 necesita el saldo bajo candado

«El monto supera el saldo pendiente» se lee de `Facturas.SaldoPendiente`. Sin `WITH (UPDLOCK, HOLDLOCK)`,
dos cajeros cobrando la misma factura al mismo tiempo la sobrepagan: los dos leen el mismo saldo y los dos
pasan la validación.

Es la misma mecánica de los consecutivos que el proyecto ya usa. Poné el candado en el `SELECT` del saldo,
dentro de la transacción.

Y validá también: **factura anulada no recibe pagos** (ningún criterio lo dice, pero el #108 deja facturas
anuladas y cobrarlas es un error real), **monto > 0**, y `FacturaID` existente.

### c) El criterio 5 es una llamada, no una reimplementación

*«Actualizar el saldo y el estado de la factura en la misma transacción.»* Eso **ya existe**:
`sp_Facturas_ActualizarEstadoYSaldo` del #107.

→ **Llamalo desde `sp_PagosFacturas_Insertar`.** No recalcules acá. Y para que el `ROLLBACK` funcione, ese
procedimiento tiene que usar el patrón de transacción anidada —`IF @@TRANCOUNT = 0 BEGIN TRAN`, `COMMIT`
sólo si la abrió—, que el #107 pide explícitamente. **Verificalo antes de confiar**: si el #107 abre y
cierra su propia transacción, tu `ROLLBACK` no arrastra el saldo y quedan pagos fantasma. Ese patrón está
en el proyecto desde el bloque de órdenes; copialo tal cual.

El #112 pide `sp_Facturas_CalcularSaldo`. **Son el mismo cálculo.** Que no queden dos: es la lección de
`ExistenciasProductos`, que necesitó tres tiquetes para volver a tener un solo escritor. Coordinalo con
quien tome el #112 y decidan **un** procedimiento.

### d) `FormasPago` está vacía y es compartida por tres tiquetes

El #97 (compras), el #101 (ventas) y este. → `NOT EXISTS` y **los nombres exactos del criterio 2**:
`Efectivo`, `Tarjeta`, `Transferencia`, `Sinpe Móvil`, `Crédito`.

Ojo con `Sinpe Móvil`: la tilde. La columna es `varchar` (CP1252), que **sí** soporta `ó` —a diferencia de
`→`—, pero el archivo `.sql` tiene que aplicarse con la codificación correcta o queda `Sinpe M?vil`. Es la
misma familia de defectos que apareció seis veces en el bloque anterior: **verificá el `SELECT` después de
sembrar**, no asumas.

### e) El archivo, el rango y el permiso

`sql/procedimientos/pagos.sql` es nuevo. Rango: **`520xx`** si el #101 tomó `518xx` y el #106 `519xx` —
confirmalo en `docs/GUIA-TECNICA.md` §4.3, porque dos módulos con el mismo rango ya causaron un defecto
real.

`pagos/registrar` es el `PermisoID` 42, ya sembrado. Verificá `PermisosXRoles` (lección del #44).

### f) El front: dos trampas conocidas

- **`InputNumber` confirma el valor al perder el foco** (guía §11.2). En un formulario donde la suma de las
  formas tiene que cuadrar con el total, eso significa que el usuario puede darle a «Guardar» con el último
  monto **sin registrar**. Forzá el `blur` antes de enviar, o calculá el total desde los inputs en cada
  cambio. Ya mordió antes.
- **El saldo que muestra la pantalla puede estar viejo.** Después de guardar, **recargá la factura desde la
  API**; no restes en el estado local. Y el «monto máximo» del formulario es una ayuda, no la validación:
  la de verdad está en el procedimiento (§2.b).

---

## 3. Criterios de aceptación

1. Cuando el Cajero registra un pago, el sistema debe pedir factura relacionada, monto, forma de pago,
   número de referencia, fecha y hora, usuario que recibe el pago y observaciones (PAG-01, RF-061).
2. Cuando elige la forma de pago, el sistema debe ofrecer efectivo, tarjeta, transferencia, Sinpe Móvil y
   crédito, y permitir combinar varias formas en un mismo pago repartiendo el monto (PAG-03, RF-061).
3. Cuando la suma de las formas de pago no coincide con el monto total del pago, el sistema debe mostrar
   `'La suma de las formas de pago no coincide con el monto.'` y no guardar.
4. Cuando el monto supera el saldo pendiente de la factura, el sistema debe mostrar
   `'El monto supera el saldo pendiente de la factura.'` y no guardar.
5. Cuando el pago se registra, el sistema debe actualizar el saldo y el estado de la factura en la misma
   transacción y mostrar `'Pago registrado correctamente.'` (RNF-008).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_PagosFacturas_Insertar`—, versionados en
   `sql/procedimientos/pagos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/pagos.sql`** con las cinco semillas de `FormasPago` (§2.d).
- **`sp_PagosFacturas_Insertar`**: recibe la lista de formas (TVP o JSON), valida la suma (criterio 3), el
  saldo con candado (criterio 4), inserta N filas y **llama al #107** (§2.c). Una transacción, un
  `ROLLBACK`.
- **`POST /facturas/:id/pagos`** con `pagos/registrar`, DTO con `monto` y `formas[]` validadas
  (`@ValidateNested`, `@ArrayMinSize(1)`).
- **Front**: el diálogo en el detalle de la factura, con líneas de forma de pago que suman en vivo y el
  saldo visible.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt; O='Origin: http://localhost:3000'
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT FormaPagoID, Nombre FROM FormasPago"     # los cinco, y 'Sinpe Móvil' **con la ó**
Q "SELECT r.Nombre FROM PermisosXRoles pr JOIN Roles r ON r.RolID=pr.RolID WHERE pr.PermisoID=42"
Q "SELECT FacturaID, Total, SaldoPendiente FROM Facturas"

# criterio 3
curl -s -b $C -X POST $A/facturas/1/pagos -H "$O" -H 'Content-Type: application/json' -d '{
  "monto":80000,"formas":[{"formaPagoId":1,"monto":50000},{"formaPagoId":2,"monto":20000}]}'

# criterio 4
curl -s -b $C -X POST $A/facturas/1/pagos -H "$O" -H 'Content-Type: application/json' -d '{
  "monto":9999999,"formas":[{"formaPagoId":1,"monto":9999999}]}'

# criterios 1, 2 y 5: pago combinado
curl -s -b $C -X POST $A/facturas/1/pagos -H "$O" -H 'Content-Type: application/json' -d '{
  "monto":80000,"observaciones":"Pago combinado",
  "formas":[{"formaPagoId":1,"monto":50000},{"formaPagoId":2,"monto":30000,"numeroReferencia":"AUT-8891"}]}'
Q "SELECT PagoFacturaID, Monto, FormaPagoID, NumeroReferencia, UsuarioRecibeID FROM PagosFacturas"
Q "SELECT f.Total, f.SaldoPendiente, e.Nombre FROM Facturas f
   JOIN EstadosFactura e ON e.EstadoFactura = f.EstadoFacturaID WHERE f.FacturaID = 1"

# §2.b: dos cajeros a la vez no pueden sobrepagar
Q "SELECT SaldoPendiente FROM Facturas WHERE FacturaID=2"
( curl -s -b $C -X POST $A/facturas/2/pagos -H "$O" -H 'Content-Type: application/json' -d '{"monto":10000,"formas":[{"formaPagoId":1,"monto":10000}]}' -o /dev/null & \
  curl -s -b $C -X POST $A/facturas/2/pagos -H "$O" -H 'Content-Type: application/json' -d '{"monto":10000,"formas":[{"formaPagoId":1,"monto":10000}]}' -o /dev/null & wait )
Q "SELECT SaldoPendiente FROM Facturas WHERE FacturaID=2"    # **nunca negativo**

# §2.c: el ROLLBACK tiene que arrastrar el saldo
Q "SELECT SaldoPendiente FROM Facturas WHERE FacturaID=3"
Q "EXEC sp_rename 'dbo.Bitacoras','B_off'"    # el #107 escribe bitácora
curl -s -b $C -X POST $A/facturas/3/pagos -H "$O" -H 'Content-Type: application/json' \
  -d '{"monto":1000,"formas":[{"formaPagoId":1,"monto":1000}]}' -o /dev/null -w '%{http_code}\n'
Q "SELECT COUNT(*) FROM PagosFacturas WHERE FacturaID=3; SELECT SaldoPendiente FROM Facturas WHERE FacturaID=3"
Q "EXEC sp_rename 'dbo.B_off','Bitacoras'"

# factura anulada no recibe pagos
curl -s -b $C -X POST $A/facturas/2/anular -H "$O" -H 'Content-Type: application/json' -d '{"motivo":"x"}' -o /dev/null
curl -s -b $C -X POST $A/facturas/2/pagos -H "$O" -H 'Content-Type: application/json' -d '{"monto":100,"formas":[{"formaPagoId":1,"monto":100}]}'

# el cuadre
Q "SELECT f.FacturaID, f.Total, f.SaldoPendiente, ISNULL(SUM(p.Monto),0) AS Pagado
   FROM Facturas f LEFT JOIN PagosFacturas p ON p.FacturaID=f.FacturaID
   GROUP BY f.FacturaID, f.Total, f.SaldoPendiente"
```

Checklist antes de pedir revisión:

- [ ] El combinado son **N filas en una transacción** (§2.a), y la limitación de agrupación está dicha
- [ ] Qué significa la forma `Crédito` está **decidido y escrito** (§2.a)
- [ ] El saldo se lee **con `UPDLOCK`**; dos pagos simultáneos no sobrepasan (§2.b)
- [ ] Una factura **anulada** no recibe pagos
- [ ] El saldo se actualiza **llamando al #107**, y el `ROLLBACK` lo arrastra (§2.c) — probado
- [ ] **No hay dos procedimientos** que calculen el saldo (§2.c, coordinado con el #112)
- [ ] Las cinco formas sembradas con `NOT EXISTS`, y `Sinpe Móvil` **verificado con un `SELECT`** (§2.d)
- [ ] El rango de errores no choca con el #101 ni el #106 (§2.e)
- [ ] El `InputNumber` no se queda con el último monto sin confirmar (§2.f)
- [ ] Después de guardar, la factura se **recarga desde la API** (§2.f)
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **El saldo sin candado se sobrepaga** (§2.b): dos cajeros, una factura.
2. **Reimplementar el cálculo del saldo** (§2.c): es del #107, y el #112 pide un tercero.
3. **Sin transacción anidada, el `ROLLBACK` deja el saldo mal** (§2.c).
4. **`FormasPago` es compartida** (§2.d): mismos nombres que el #97 y el #101.
5. **`Sinpe Móvil` puede quedar `Sinpe M?vil`** (§2.d): verificalo.
6. **`InputNumber` en blur** (guía §11.2), en un formulario donde la suma tiene que cuadrar.
7. **El combinado no queda agrupado** (§2.a): decilo antes de que lo descubran en el #113.
8. **En el PR usar `Closes #111`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Ocho puntos. La mitad del riesgo está en la integración con el #107 y el #112, no en el formulario.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/111-registrar-pago
# ... trabajo
git add -A && git commit -m "feat(pagos): registro de pagos simples y combinados (#111)"
git push -u origin feat/111-registrar-pago
```
