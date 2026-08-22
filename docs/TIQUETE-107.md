# Arranque — #107 Estados de la factura y saldo

> Documento de acción para el tiquete
> [#107 [FAC-02]](https://github.com/joseetg05/taller-mecanico/issues/107).
> Leer antes: `docs/TIQUETE-106.md` (§2.e: las semillas de estado) y `docs/TIQUETE-96.md`
> (§2.b: por qué el saldo se calcula en un solo lugar).
> Estimación del tablero: 5 puntos, prioridad alta, labels `backend`, `facturacion`.

---

## 1. Dónde encaja

Es **el motor del saldo de facturas**, el gemelo de lo que el #96/#98 hicieron para compras. Es
backend puro: un procedimiento que el #111 (registrar pago), el #108 (anular) y el #103 (devolución) van a
llamar.

Y por eso mismo la regla del proyecto aplica de lleno: **un solo lugar recalcula estado y saldo**. Igual
que `ExistenciasProductos` tiene un solo escritor desde el #90.

---

## 2. Punto de partida

Medido:

```
Facturas        … Total, SaldoPendiente NOTNULL, EstadoFacturaID NOTNULL
EstadosFactura  EstadoFactura, Nombre, Estado   — **vacía** (la siembra el #106; si no está, acá)
PagosFacturas   PagoFacturaID, FacturaID, Monto, FormaPagoID, NumeroReferencia NULL,
                FechaHora, UsuarioRecibeID, Observaciones NULL
                → **no tiene EstadoPagoID ni campo de anulación**
EstadosPagos    3 filas ya sembradas — y **nadie las referencia** (§2.c)
```

| Criterio | Estado |
|---|---|
| 1 — Cinco estados | Semilla del #106; verificá que estén los cinco (§2.a) |
| 2 — Pago total → `Pagada`, saldo cero | El cálculo es `Total - SUM(pagos)` (§2.b) |
| 3 — Pago parcial → `Parcialmente pagada` | Igual |
| 4 — `Pagada` **no se elimina nunca** | No hay borrado de facturas en ningún tiquete (§2.d) |
| 5 — Bitácora con valor anterior y nuevo | Molde ya usado en seis tiquetes |
| 6 — `sp_Facturas_ActualizarEstadoYSaldo` con transacción | En `facturas.sql` |

### a) Los cinco nombres tienen que coincidir exactamente

`Pendiente`, `Pagada`, `Parcialmente pagada`, `Anulada`, `Reembolsada`. El #106 los siembra; si este
tiquete se hace primero, la semilla sale acá con `NOT EXISTS`.

**El nombre es el contrato**: el #104 §2.d busca `'Pagada'` para bloquear la anulación de la venta, y el
#110 filtra por estado. Un `Pagado` en lugar de `Pagada` rompe los dos en silencio.

Y la PK se llama **`EstadoFactura`**, sin `ID` (guía §11.7).

**`Reembolsada` no tiene quién lo escriba** en todo el rango #91–#120: ningún tiquete reembolsa. Sembralo
igual —el criterio 1 lo pide— y decí en el PR que queda sin uso, para que no se busque el flujo que falta.

### b) El saldo se calcula, no se acumula

La forma robusta: `SaldoPendiente = Total - ISNULL(SUM(PagosFacturas.Monto), 0)`, recalculado desde cero en
cada llamada. **No** `SaldoPendiente = SaldoPendiente - @Monto`: un doble llamado, un reintento o un pago
anulado dejan el saldo mal y no hay forma de notarlo.

Y el estado sale del saldo:

| Saldo | Estado |
|---|---|
| `= Total` (sin pagos) | `Pendiente` |
| `> 0` y `< Total` | `Parcialmente pagada` |
| `<= 0` | `Pagada`, y **saldo a cero exacto** (criterio 2) |

Tres cuidados:

- **`Anulada` no se pisa.** Si la factura está anulada (#108), este procedimiento **no** debe cambiarle el
  estado, aunque el saldo cuadre. Es un `IF` de una línea que si falta produce un defecto muy confuso.
- **Sobrepago**: nada impide pagar más que el total. El `<= 0` lo absorbe con saldo cero, pero decidí si
  además se rechaza el pago —eso es del #111— y decilo.
- **Decimales**: `decimal`, no flotante; compará contra cero, no con tolerancias.

### c) `EstadosPagos` tiene tres filas y nadie las usa

Dato medido curioso: `EstadosPagos` está **sembrada con 3 filas**, pero `PagosFacturas` **no tiene
`EstadoPagoID`**. O sea que un pago no puede tener estado ni anularse: sólo existir o borrarse.

→ Este tiquete no lo necesita —el saldo suma los pagos que hay—, pero **anotá la petición de
`EstadoPagoID`**, porque el #112 o el #113 probablemente van a querer anular un pago, y sin esa columna la
única forma es `DELETE`, que contradice la regla de no borrar histórico. Decilo en el PR.

### d) El criterio 4 se cumple no construyendo nada

*«No debe permitir eliminarla en ningún caso.»* No hay `sp_Facturas_Eliminar` en ningún tiquete del rango,
y no debe haberlo. → El criterio se verifica por ausencia: no existe endpoint `DELETE /facturas/:id`.
Y si alguien lo agrega después, este procedimiento no es el lugar de la validación.

Escribilo en el PR así: *«el criterio 4 se cumple porque no existe ninguna ruta de borrado; se verificó»*.

### e) La bitácora acá sí es «mejor esfuerzo»

Criterio 5: valor anterior y nuevo. Pero el estado y el saldo **quedan en `Facturas`**, así que el dato no
depende de la bitácora. → Regla del proyecto (#79): **best-effort**, fuera del camino crítico; que un fallo
de bitácora no impida cobrar. Distinto del #104, donde el motivo sólo vive ahí.

`Descripcion` es `varchar(300)` y **CP1252**: `Pendiente -> Parcialmente pagada`, con `->`, nunca `→`.

---

## 3. Criterios de aceptación

1. Cuando se consulta una factura, el sistema debe manejar los estados `Pendiente`, `Pagada`,
   `Parcialmente pagada`, `Anulada` y `Reembolsada` (FAC-02, RF-059).
2. Cuando se registra un pago que cubre el total, el sistema debe cambiar automáticamente el estado a
   `'Pagada'` y dejar el saldo pendiente en cero.
3. Cuando se registra un pago parcial, el sistema debe cambiar el estado a `'Parcialmente pagada'` y
   recalcular el saldo pendiente (PAG-04, RF-062).
4. Cuando una factura está en estado `'Pagada'`, el sistema no debe permitir eliminarla en ningún caso
   (regla de negocio 10).
5. Cuando el estado cambia, el sistema debe registrar el evento en la bitácora con el valor anterior y el
   nuevo (AUD-01).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Facturas_ActualizarEstadoYSaldo`—, versionados en
   `sql/procedimientos/facturas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Facturas_ActualizarEstadoYSaldo`** (`@FacturaID`, `@UsuarioID`, `@DireccionIp`): recalcula desde
  `PagosFacturas` (§2.b), respeta `Anulada`, escribe la bitácora si el estado cambió. Con el patrón de
  transacción anidada —`IF @@TRANCOUNT = 0 BEGIN TRAN`, `COMMIT` sólo si la abrió— porque **el #111 lo va a
  llamar dentro de su propia transacción** y sin eso el `ROLLBACK` del pago no arrastra el saldo.
  Ese patrón ya está en el proyecto; copialo tal cual.
- **Las cinco semillas** si el #106 aún no las puso (§2.a).
- **Front**: nada nuevo, salvo que el estado y el saldo se muestren en el detalle de la factura, que es
  del #110.

---

## 5. Cómo verificar

```bash
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT EstadoFactura, Nombre FROM EstadosFactura ORDER BY EstadoFactura"     # los cinco, exactos

# criterio 3: pago parcial
Q "SELECT Total, SaldoPendiente FROM Facturas WHERE FacturaID = 1"
Q "INSERT INTO PagosFacturas (FacturaID, Monto, FormaPagoID, FechaHora, UsuarioRecibeID)
   VALUES (1, 5000, 1, SYSUTCDATETIME(), 1);
   EXEC sp_Facturas_ActualizarEstadoYSaldo @FacturaID=1, @UsuarioID=1"
Q "SELECT f.SaldoPendiente, e.Nombre FROM Facturas f JOIN EstadosFactura e ON e.EstadoFactura=f.EstadoFacturaID WHERE f.FacturaID=1"

# criterio 2: completar el total
Q "INSERT INTO PagosFacturas (FacturaID, Monto, FormaPagoID, FechaHora, UsuarioRecibeID)
   SELECT 1, SaldoPendiente, 1, SYSUTCDATETIME(), 1 FROM Facturas WHERE FacturaID = 1;
   EXEC sp_Facturas_ActualizarEstadoYSaldo @FacturaID=1, @UsuarioID=1"
Q "SELECT f.SaldoPendiente, e.Nombre FROM Facturas f JOIN EstadosFactura e ON e.EstadoFactura=f.EstadoFacturaID WHERE f.FacturaID=1"

# §2.b: idempotente — llamarlo tres veces no mueve el saldo
Q "EXEC sp_Facturas_ActualizarEstadoYSaldo @FacturaID=1, @UsuarioID=1;
   EXEC sp_Facturas_ActualizarEstadoYSaldo @FacturaID=1, @UsuarioID=1;
   SELECT SaldoPendiente FROM Facturas WHERE FacturaID = 1"          # **0**

# §2.b: sobrepago
Q "INSERT INTO PagosFacturas (FacturaID, Monto, FormaPagoID, FechaHora, UsuarioRecibeID)
   VALUES (1, 99999, 1, SYSUTCDATETIME(), 1);
   EXEC sp_Facturas_ActualizarEstadoYSaldo @FacturaID=1, @UsuarioID=1;
   SELECT SaldoPendiente FROM Facturas WHERE FacturaID = 1"          # **0**, nunca negativo

# §2.b: Anulada no se pisa
Q "UPDATE Facturas SET EstadoFacturaID = (SELECT EstadoFactura FROM EstadosFactura WHERE Nombre='Anulada') WHERE FacturaID=2;
   EXEC sp_Facturas_ActualizarEstadoYSaldo @FacturaID=2, @UsuarioID=1;
   SELECT e.Nombre FROM Facturas f JOIN EstadosFactura e ON e.EstadoFactura=f.EstadoFacturaID WHERE f.FacturaID=2"

# criterio 4
grep -rn "DELETE FROM Facturas\|Facturas_Eliminar" sql/ apps/api/src/ || echo "sin borrado: correcto"

# criterio 5
Q "SELECT TOP 3 Descripcion FROM Bitacoras ORDER BY BitacoraID DESC"    # con '->', sin '?'

# limpieza
Q "DELETE FROM PagosFacturas; EXEC sp_Facturas_ActualizarEstadoYSaldo @FacturaID=1, @UsuarioID=1"
```

Checklist antes de pedir revisión:

- [ ] Los cinco nombres **exactos**; `JOIN` por `EstadoFactura` (§2.a)
- [ ] El saldo se **recalcula desde `PagosFacturas`**, no se resta (§2.b) — probado llamando tres veces
- [ ] El sobrepago deja **cero**, nunca negativo
- [ ] Una factura `Anulada` **no** cambia de estado acá (§2.b)
- [ ] **Patrón de transacción anidada** para que el #111 pueda envolverlo
- [ ] La bitácora es **best-effort** acá, con `->` y 300 caracteres (§2.e)
- [ ] `grep` confirma que **no existe ninguna ruta de borrado** de facturas (§2.d)
- [ ] La petición de `PagosFacturas.EstadoPagoID` anotada (§2.c)
- [ ] `Reembolsada` sembrado y su falta de flujo **dicha en el PR** (§2.a)
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **Restar en lugar de recalcular** (§2.b): el defecto más caro del tiquete.
2. **Pisar `Anulada`** (§2.b).
3. **Sin transacción anidada**, el `ROLLBACK` del #111 no arrastra el saldo.
4. **Nombres de estado**: son el contrato del #104 y el #110 (§2.a).
5. **`EstadosFactura.EstadoFactura`** (§2.a).
6. **`Reembolsada` no tiene flujo** en todo el rango (§2.a): decilo.
7. **`PagosFacturas` no tiene estado** (§2.c): un pago no se puede anular.
8. **En el PR usar `Closes #107`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos y es backend puro. Si sale bien, el #111 se vuelve trivial; si sale mal, todo el bloque de
pagos hereda el error.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/107-estados-y-saldo-de-factura
# ... trabajo
git add -A && git commit -m "feat(facturacion): recalculo de estado y saldo de facturas (#107)"
git push -u origin feat/107-estados-y-saldo-de-factura
```
