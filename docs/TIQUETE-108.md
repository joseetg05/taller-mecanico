# Arranque — #108 Anular factura

> Documento de acción para el tiquete
> [#108 [FAC-03]](https://github.com/joseetg05/taller-mecanico/issues/108).
> Leer antes: `docs/TIQUETE-104.md` (anular venta: mismo molde, incluida la trampa del motivo) y
> `docs/TIQUETE-107.md` (§2.b: por qué este tiquete y ese se pisan).
> Estimación del tablero: 5 puntos, prioridad alta, labels `backend`, `frontend`, `facturacion`,
> `auditoria`, `seguridad`.

---

## 1. Dónde encaja

Es el proceso al que remiten el criterio 4 del #104 y la devolución del #103. O sea que **dos tiquetes ya
apuntan acá**: el mensaje que ellos muestran sólo tiene sentido si este flujo existe.

---

## 2. Punto de partida

Medido:

```
Permisos: 41 facturas/anular   ← **ya sembrado**
Facturas: … EstadoFacturaID NOTNULL
          → **no hay MotivoAnulacion, ni FechaAnulacion, ni UsuarioAnulaID**
```

| Criterio | Estado |
|---|---|
| 1 — Permiso + confirmación | La clave existe; verificá `PermisosXRoles` (§2.a) |
| 2 — `Pagada` no se elimina, sólo se anula | Se cumple por ausencia de borrado (#107 §2.d) |
| 3 — Estado `Anulada` + bitácora con motivo | **El motivo vive sólo en la bitácora** (§2.b) |
| 4 — Sin permiso: botón oculto **y 403** | Las dos mitades (§2.a) |
| 5 — Fallo → estado original | Sale del `ROLLBACK` |
| 6 — `sp_Facturas_Anular` con transacción | En `facturas.sql` |

### a) La clave existe; la asignación hay que verificarla

`facturas/anular` es el `PermisoID` **41**. Lección del #44: sin fila en `PermisosXRoles` da 403 hasta al
administrador.

```sql
SELECT r.Nombre FROM PermisosXRoles pr JOIN Roles r ON r.RolID = pr.RolID WHERE pr.PermisoID = 41
```

Y el criterio 4 pide **las dos mitades**: ocultar el botón **y** que la API rechace. Probá el `curl` con
`qa_operador` / `QaRev66!`; ocultar el botón no es autorizar. En el front usá el helper de permisos, no una
lista de roles.

### b) El motivo no tiene columna — y acá hay una diferencia con el #104

Igual que en `Ventas`, `Facturas` no tiene `MotivoAnulacion`. → **La bitácora es el único registro** y por
lo tanto es **obligatoria y transaccional** acá (regla del #79), no best-effort como en el #107.

Detalle que vale notar: el criterio 1 dice sólo *«pedir confirmación»* y el criterio 3 pide
*«bitácora con usuario, fecha, hora y **motivo**»*. → El motivo **es obligatorio** aunque el criterio 1 no
lo mencione; sin él, el criterio 3 no se puede cumplir. Ponelo en el diálogo y en el DTO
(`@MaxLength(300)`), y **usá un `Dialog`, no `confirmDialog`** (guía §11.4: no puede hospedar un campo
obligatorio).

`Bitacoras.Descripcion` es `varchar(300)` **CP1252** → truncá contando el prefijo y escribí `->`, nunca
`→`. Ese defecto ya apareció en seis tiquetes.

Petición a anotar: las mismas tres columnas que pide el #104 para `Ventas`, ahora para `Facturas`.

### c) Lo que la anulación **no** hace, y hay que decidirlo

El criterio 3 sólo pide cambiar el estado. Pero anular una factura arrastra preguntas que ningún criterio
contesta:

1. **¿Se devuelve el inventario?** No: los productos salieron con la venta o la orden, y **el #104 ya
   devuelve el inventario al anular la venta**. Si esta anulación también devolviera, anular ambas
   **duplicaría la existencia** — es exactamente la trampa del #104 §2.c en espejo.
   → **Recomendación: no tocar inventario acá.** Escribilo en el PR, porque es lo primero que se va a
   preguntar en la revisión.
2. **¿Qué pasa con los pagos aplicados?** `PagosFacturas` **no tiene estado** (#107 §2.c), así que no se
   pueden anular sin borrarlos — y borrar histórico está prohibido.
   → **Recomendación: los pagos quedan**, la factura queda `Anulada`, y el reembolso es asunto del estado
   `Reembolsada` que nadie implementa todavía (#107 §2.a). Decilo como limitación conocida.
3. **¿El saldo queda como estaba?** Sí. Y ojo: **`sp_Facturas_ActualizarEstadoYSaldo` no debe pisar
   `Anulada`** — está pedido en el #107 §2.b, pero **verificalo desde acá**, porque si el #107 se hizo sin
   ese `IF`, la factura anulada vuelve sola a `Pendiente` en el siguiente pago. Es el defecto de
   integración más probable de este bloque.
4. **¿Se puede anular dos veces?** No: validá el estado con `UPDLOCK` en la misma transacción, o la
   bitácora se llena de anulaciones repetidas.

### d) La factura anulada tiene que verse anulada en todas partes

Tres lugares dependen del estado y conviene revisarlos en el mismo PR: el listado del #110 (fila
diferenciada), el PDF del #109 (criterio 2: **el PDF debe indicar que está anulada**) y el bloqueo del
#104. Si el #109 no existe todavía, no importa; sólo no cambies el nombre del estado.

---

## 3. Criterios de aceptación

1. Cuando el usuario con el permiso «Anular ventas o facturas» presiona `'Anular'`, el sistema debe pedir
   confirmación con `'¿Desea anular esta factura?'` antes de continuar (FAC-03, RF-059).
2. Cuando la factura está en estado `'Pagada'`, el sistema no debe permitir eliminarla; sólo anularla
   mediante este proceso (reglas de negocio 10 y 11).
3. Cuando se confirma la anulación, el sistema debe cambiar el estado a `'Anulada'`, registrar el evento en
   la bitácora de auditoría con usuario, fecha, hora y motivo, y mostrar
   `'Factura anulada correctamente.'`
4. Cuando el usuario no tiene el permiso requerido, el sistema no debe mostrar el botón `'Anular'` y la API
   debe rechazar la operación con 403.
5. Si la anulación falla, el sistema debe mostrar `'No se pudo anular la factura, intente nuevamente.'` y
   mantener el estado original.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Facturas_Anular`—, versionados en
   `sql/procedimientos/facturas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system actual.

---

## 4. Lo que hay que construir

- **`sp_Facturas_Anular`** (`@FacturaID`, `@Motivo`, `@UsuarioID`, `@DireccionIp`): valida estado con
  candado, cambia a `Anulada`, escribe la bitácora **dentro** de la transacción (§2.b). No toca inventario
  ni pagos (§2.c).
- **`POST /facturas/:id/anular`** con `PermisosGuard` sobre `facturas/anular` y motivo obligatorio.
- **Front**: botón condicionado al permiso + `Dialog` con el motivo.
- **La verificación del `IF` del #107** (§2.c punto 3), aunque no se toque su archivo.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt; O='Origin: http://localhost:3000'
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT r.Nombre FROM PermisosXRoles pr JOIN Roles r ON r.RolID=pr.RolID WHERE pr.PermisoID=41"

# criterio 4
curl -s -c /tmp/op.txt -X POST $A/auth/login -H "$O" -H 'Content-Type: application/json' \
  -d '{"usuario":"qa_operador","contrasena":"QaRev66!"}' -o /dev/null
curl -s -b /tmp/op.txt -X POST $A/facturas/1/anular -H "$O" -H 'Content-Type: application/json' \
  -d '{"motivo":"x"}' -w '\n%{http_code}\n'        # **403**

# criterio 3: sin motivo, 400
curl -s -b $C -X POST $A/facturas/1/anular -H "$O" -H 'Content-Type: application/json' -d '{}'

curl -s -b $C -X POST $A/facturas/1/anular -H "$O" -H 'Content-Type: application/json' \
  -d '{"motivo":"Error de facturacion: cliente equivocado"}'
Q "SELECT f.CodigoFactura, e.Nombre, f.SaldoPendiente FROM Facturas f
   JOIN EstadosFactura e ON e.EstadoFactura=f.EstadoFacturaID WHERE f.FacturaID=1"
Q "SELECT TOP 2 Descripcion, Fecha, UsuarioID FROM Bitacoras ORDER BY BitacoraID DESC"

# §2.c punto 4: anular dos veces
curl -s -b $C -X POST $A/facturas/1/anular -H "$O" -H 'Content-Type: application/json' -d '{"motivo":"otra vez"}'

# §2.c punto 3: **el defecto de integración** — un pago no debe resucitar la factura
Q "INSERT INTO PagosFacturas (FacturaID, Monto, FormaPagoID, FechaHora, UsuarioRecibeID)
   VALUES (1, 100, 1, SYSUTCDATETIME(), 1);
   EXEC sp_Facturas_ActualizarEstadoYSaldo @FacturaID=1, @UsuarioID=1;
   SELECT e.Nombre FROM Facturas f JOIN EstadosFactura e ON e.EstadoFactura=f.EstadoFacturaID WHERE f.FacturaID=1"
# **Anulada**. Si dice Pendiente o Parcialmente pagada, falta el IF del #107.

# §2.c punto 1: el inventario no se movió
Q "SELECT TOP 3 t.Nombre, m.Cantidad FROM MovimientosInventario m
   JOIN TiposMovimientosInventario t ON t.TipoMovInventarioID=m.TipoMovInventarioID
   ORDER BY m.MovimientoInventarioID DESC"

# criterio 2
grep -rn "DELETE FROM Facturas\|Facturas_Eliminar" sql/ apps/api/src/ || echo "sin borrado: correcto"

# criterio 5 y 6: ROLLBACK — la bitácora es transaccional
Q "EXEC sp_rename 'dbo.Bitacoras','B_off'"
curl -s -b $C -X POST $A/facturas/2/anular -H "$O" -H 'Content-Type: application/json' \
  -d '{"motivo":"x"}' -o /dev/null -w '%{http_code}\n'
Q "SELECT EstadoFacturaID FROM Facturas WHERE FacturaID=2"    # **sin cambiar**
Q "EXEC sp_rename 'dbo.B_off','Bitacoras'"

# limpieza
Q "DELETE FROM PagosFacturas"
```

Checklist antes de pedir revisión:

- [ ] `PermisosXRoles` con el 41; el **403 probado con `curl`**, no sólo el botón oculto (§2.a)
- [ ] El motivo es **obligatorio**, va en un `Dialog`, y llega completo a la bitácora (§2.b)
- [ ] **La bitácora es transaccional acá**, verificado con el renombre (§2.b)
- [ ] `->` en lugar de `→`; 300 caracteres contando el prefijo
- [ ] **No se toca inventario ni pagos**, y el PR lo explica (§2.c)
- [ ] **Un pago posterior no resucita la factura anulada** (§2.c punto 3): probado
- [ ] Anular dos veces rebota (§2.c punto 4)
- [ ] `grep` confirma que no hay borrado de facturas (criterio 2)
- [ ] La petición de las tres columnas anotada, junto con la del #104
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **El motivo vive sólo en la bitácora** (§2.b) → obligatoria y transaccional.
2. **Un pago posterior puede resucitar la factura** (§2.c): probalo, es el defecto más probable.
3. **Devolver inventario acá duplicaría existencias** con el #104 (§2.c).
4. **Los pagos no se pueden anular** (§2.c): limitación del esquema, decila.
5. **`confirmDialog` no hospeda el motivo** (guía §11.4).
6. **La clave sembrada no es la clave asignada** (§2.a).
7. **En el PR usar `Closes #108`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y la mitad es el #104 ya escrito. Lo que realmente hay que hacer bien es §2.c.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/108-anular-factura
# ... trabajo
git add -A && git commit -m "feat(facturacion): anulacion de facturas con motivo y bitacora (#108)"
git push -u origin feat/108-anular-factura
```
