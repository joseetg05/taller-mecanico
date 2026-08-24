# Arranque — #77 Autorizar entrega con pendientes

> Documento de acción para el tiquete
> [#77 [ENT-04]](https://github.com/joseetg05/taller-mecanico/issues/77).
> Leer antes: `docs/TIQUETE-76.md` (la entrega normal, que este tiquete perfora) y
> `docs/TIQUETE-69.md` (§2.d: la primera autorización «por pertenencia a rol»).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `entrega`,
> `seguridad`, `auditoria`.

---

## 1. Dónde encaja

Es **la excepción del #76**: el control dice que no se puede entregar con pendientes, y este tiquete
crea la puerta —con motivo, con usuario y con bitácora— para cuando el negocio lo necesita de todas
formas.

Depende del #76 y **no se puede hacer antes**: sin el camino normal no hay qué perforar.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Bloquear la entrega con pendientes | **El bloqueo es del #76**; acá hay que definir *qué* es un pendiente (§2.a) |
| 2 — Permiso especial, 403 sin él | **No existe la clave** (§2.b) |
| 3 — Motivo + usuario + fecha | **No hay columna para el motivo** (§2.c) |
| 4 — Advertir si la factura está pendiente de pago | `Facturas` **existe y está vacía**; el módulo no llegó (§2.d) |
| 5 — Bitácora como excepción | Molde del #29/#57/#58; **acá es obligatoria** (§2.e) |
| 6 — `sp_EntregasVehiculos_AutorizarConPendientes` | Mismo archivo que el #76 |

### a) Hay que definir qué es «un requisito pendiente»

El criterio 1 dice *"está en proceso o tiene requisitos pendientes"* sin enumerarlos. Con lo que la base
tiene hoy, los pendientes verificables son:

1. **El estado de la orden** no es el que corresponde a una orden terminada. Es el más claro: los diez
   estados están sembrados (#71) y `'Entregada'` sólo debería salir de un estado final.
2. **Actividades sin terminar** en `ActividadesOrdenesTrabajo` (#69).
3. **La factura con saldo** (§2.d) — hoy no comprobable.

→ **Escribí la lista en el procedimiento, como una consulta que devuelve los pendientes encontrados**, y
usá **la misma función** en el #76 y en este tiquete. Si el #76 comprueba una lista y el #77 comprueba
otra, la autorización va a poder saltarse cosas que el camino normal bloquea — o al revés, va a
bloquear cosas que nadie autoriza.

Y **mostrale al usuario cuáles son**: el criterio 1 pide un literal fijo, pero el diálogo de
autorización tiene que decir qué se está autorizando. Sin eso, quien firma no sabe qué firma.

### b) El permiso especial no existe todavía

Medido, el módulo `ordenes` tiene cuatro claves: `ordenes/consultar`, `ordenes/registrar`,
`ordenes/aprobar`, `ordenes/cerrar`. **No hay ninguna de autorización de excepción.**

→ Creá **`ordenes/autorizar-entrega`** y asignala **sólo a Administrador y Supervisor** — la historia
dice *"Como Supervisor o Gerente"* y el rol Gerente no existe; el equivalente sembrado es Supervisor.
Lo que **no** hay que hacer es reusar `ordenes/cerrar`: quien puede registrar una entrega normal no es
por eso quien puede autorizar la excepción, y si comparten clave el criterio 2 es indistinguible del
#76.

Ojo con lo del #69: si además se valida por nombre de rol, se repite el acoplamiento que ahí quedó
anotado. **Que el control sea por clave de permiso, no por nombre de rol.**

### c) El motivo no tiene dónde guardarse

`EntregasVehiculos` no tiene columna de motivo ni marca de autorización (medido en §2 del #76). Y el
criterio 3 exige registrarlo *"junto con el usuario, la fecha y la hora"*.

→ Dos salidas: pedir las columnas (`AutorizadaConPendientes bit`, `MotivoAutorizacion varchar(300)`,
`UsuarioAutorizaID`, `FechaHoraAutorizacion`) o **guardar la excepción sólo en `Bitacoras`**.

→ **Recomendación: pedir las columnas, y mientras tanto la bitácora.** Es un dato que el negocio va a
querer ver en el detalle de la orden, y la bitácora no se consulta desde una pantalla. Pero es esquema
ajeno: **anotalo como petición** y **no bloquees** — implementá con bitácora, dejá el `TODO` con el
número de tiquete y **decilo en el PR**.

Con bitácora sola, el criterio 3 queda cumplido en lo esencial (queda registrado quién, cuándo y por
qué) y **no** en lo visible.

### d) La factura no existe todavía — el criterio 4 no es verificable

`Facturas(FacturaID, CodigoFactura, ClienteID, OrdenTrabajoID NULL, VentaID NULL, FechaHora, Subtotal,
Impuestos, Descuentos, Total, SaldoPendiente, EstadoFacturaID, UsuarioEmiteID)` **existe**, con
`SaldoPendiente` y todo, pero **tiene cero filas** y `EstadosFactura` también. La facturación es el
**#105 en adelante**.

→ Implementá la advertencia **como consulta a `Facturas`** —`SaldoPendiente > 0` para esa orden— que hoy
no va a encontrar nada y por lo tanto no va a advertir. Eso es correcto: el día que la facturación
exista, funciona sin tocar nada.

Lo que **no** hay que hacer es inventar la advertencia con datos falsos ni dejar el criterio sin código.
**Y decilo en el PR**: el criterio 4 está implementado pero **no es verificable hasta el #105**.

### e) Acá la bitácora es obligatoria y transaccional

Regla del proyecto (`docs/GUIA-TECNICA.md` §7.3): la bitácora es *best-effort* salvo cuando el dato **no
existe en ningún otro lado**. Este es exactamente ese caso —mientras no haya columnas (§2.c), la
bitácora **es** el registro de la excepción—, y además el criterio 5 dice *"debe anotarla … como
excepción"*.

→ **Dentro de la transacción**, y si el `INSERT` en `Bitacoras` falla, **`ROLLBACK` completo**: sin
registro no hay autorización. Es el molde del #29, #57, #58 y #61.

---

## 3. Criterios de aceptación

1. Cuando la orden está en proceso o tiene requisitos pendientes, el sistema no debe permitir marcarla
   como entregada: debe mostrar
   `'No se puede entregar el vehículo: la orden tiene requisitos pendientes.'` (ENT-04, RF-064, regla
   de negocio 17).
2. Cuando el usuario tiene el permiso especial de autorización, el sistema debe mostrar la acción
   `'Autorizar entrega con pendientes'`; en caso contrario no debe mostrarla y la API debe rechazar con
   403.
3. Cuando se autoriza, el sistema debe pedir el motivo de la excepción y registrarlo junto con el
   usuario, la fecha y la hora.
4. Cuando la factura de la orden está pendiente de pago, el sistema debe advertirlo explícitamente
   antes de permitir la autorización.
5. Cuando se registra la autorización, el sistema debe anotarla en la bitácora de auditoría como
   excepción y mostrar `'Entrega autorizada con pendientes.'` (AUD-01).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_EntregasVehiculos_AutorizarConPendientes`—,
   versionados en `sql/procedimientos/entregas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **El permiso `ordenes/autorizar-entrega`**, sembrado y asignado a Administrador y Supervisor (§2.b).
- **La lista de pendientes como una sola función SQL** compartida con el #76 (§2.a) — una función con
  valor de tabla o un `SELECT` en un procedimiento `sp_OrdenesTrabajo_ListarPendientes`, que las dos
  rutas invoquen.
- **`sp_EntregasVehiculos_AutorizarConPendientes`**: valida el motivo, hace lo que hace el #76 —entrega,
  estado, historial— **más** la bitácora obligatoria, todo en una transacción con `ROLLBACK` completo.
- **`POST /ordenes/:id/entrega/autorizar`** con `@RequierePermiso('ordenes/autorizar-entrega')`.
- **`GET /ordenes/:id/pendientes`** para que la pantalla pueda mostrar qué se está autorizando (§2.a).
- **Front**: la acción visible sólo con el permiso, el diálogo con **la lista de pendientes**, el motivo
  obligatorio y la advertencia de factura (§2.d).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT Modulo+'/'+Nombre FROM Permisos WHERE Modulo='ordenes'"        # la clave nueva

# criterio 1: la entrega normal se bloquea
curl -s -b $C -X POST $A/ordenes/<enProceso>/entrega -H 'Content-Type: application/json' -d '{...}'

# criterio 2: sin el permiso
curl -s -b /tmp/qam.txt -X POST $A/ordenes/<id>/entrega/autorizar \
  -H 'Content-Type: application/json' -d '{"motivo":"x"}' -o /dev/null -w '%{http_code}\n'   # 403

# criterio 3: motivo obligatorio, y después la autorización
curl -s -b $C -X POST $A/ordenes/<id>/entrega/autorizar -H 'Content-Type: application/json' -d '{}'
curl -s -b $C -X POST $A/ordenes/<id>/entrega/autorizar -H 'Content-Type: application/json' \
  -d '{"motivo":"El cliente necesita el vehículo hoy; queda pendiente el cambio de filtro","kilometrajeSalida":300010,"personaRecibe":"Ana","estadoPagoId":1,"aceptacionCliente":true}'

Q "SELECT TOP 3 Accion, Detalle, UsuarioID, FechaHora FROM Bitacoras ORDER BY BitacoraID DESC"
Q "SELECT * FROM EntregasVehiculos WHERE OrdenTrabajoID=<id>"
Q "SELECT e.Nombre FROM HistorialEstadosOrdenesTrabajo h JOIN EstadosOrdenTrabajo e
   ON e.EstadoOrdenTrabajoID=h.EstadoOrdenTrabajoID WHERE h.OrdenTrabajoID=<id> ORDER BY h.HistorialEstadoOTID DESC"

# §2.a: las dos rutas ven los mismos pendientes
curl -s -b $C $A/ordenes/<id>/pendientes

# criterio 6 y §2.e: sin bitácora no hay autorización
Q "EXEC sp_rename 'dbo.Bitacoras','B_off'"
curl -s -b $C -X POST $A/ordenes/<otra>/entrega/autorizar -H 'Content-Type: application/json' -d '{"motivo":"x", ...}'
Q "SELECT COUNT(*) FROM EntregasVehiculos WHERE OrdenTrabajoID=<otra>"    # 0
Q "EXEC sp_rename 'dbo.B_off','Bitacoras'"
```

Checklist antes de pedir revisión:

- [ ] `ordenes/autorizar-entrega` creado, **distinto** de `ordenes/cerrar`, y el control es por
      **clave**, no por nombre de rol (§2.b)
- [ ] El #76 y este tiquete comprueban **la misma lista** de pendientes (§2.a)
- [ ] El diálogo **muestra cuáles son** los pendientes que se autorizan
- [ ] El motivo es obligatorio y queda registrado con usuario, fecha y hora
- [ ] La bitácora es **obligatoria y transaccional** (`ROLLBACK` verificado)
- [ ] La advertencia de factura está **implementada** aunque hoy no dispare (§2.d)
- [ ] El PR dice qué quedó fuera: columnas de autorización pedidas (§2.c) y criterio 4 no verificable
      hasta el #105
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **No reuses `ordenes/cerrar`** (§2.b): el criterio 2 quedaría indistinguible del #76.
2. **Una sola lista de pendientes** para las dos rutas (§2.a). Dos listas = un agujero.
3. **El motivo no tiene columna** (§2.c): decidí, dejá el `TODO` y decilo.
4. **La factura no existe** (§2.d): implementá la consulta igual, no la inventes.
5. **La bitácora acá es obligatoria** (§2.e), no *best-effort*.
6. **Control por permiso, no por nombre de rol** — es lo que quedó anotado en el #69.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #77`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, **después del #76** y preferiblemente por la misma persona: comparten el procedimiento, el
archivo y la lista de pendientes.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/77-autorizar-entrega-con-pendientes
# ... trabajo
git add -A && git commit -m "feat(api): autorizacion de entrega con pendientes (#77)"
git push -u origin feat/77-autorizar-entrega-con-pendientes
```
