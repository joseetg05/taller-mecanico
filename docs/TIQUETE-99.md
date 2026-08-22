# Arranque — #99 Anular compra con autorización

> Documento de acción para el tiquete
> [#99 [CMP-04]](https://github.com/joseetg05/taller-mecanico/issues/99).
> Leer antes: `docs/TIQUETE-98.md` (lo que hay que revertir) y `docs/TIQUETE-77.md` (el molde de la
> excepción con motivo y bitácora).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `compras`,
> `inventario`, `auditoria`.

---

## 1. Dónde encaja

Es la vuelta atrás del #98, y **el primer tiquete del proyecto que revierte un movimiento de
inventario**. El criterio 3 lo dice con precisión y hay que respetarlo al pie de la letra: *«generando un
movimiento contrario, no borrando el original»*.

Depende del #97 y del #98.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Permiso de anular, 403 sin él | **`compras/anular` no existe** (§2.a) |
| 2 — Confirmar **y** pedir el motivo | Molde del #77; `confirmDialog` no alcanza (§2.b) |
| 3 — Movimiento contrario, no borrar | El tipo que corresponde **hay que elegirlo** (§2.c) |
| 4 — Si la existencia no alcanza, advertir y **requerir autorización** | Es el caso difícil (§2.d) |
| 5 — Estado `'Anulada'`, bitácora y literal | `EstadosCompras` la siembra el #97 |
| 6 — `sp_Compras_Anular` con transacción | En `compras.sql` |

### a) El permiso no existe

Medido: el módulo `compras` tiene **`compras/consultar` y `compras/registrar`**. No hay `compras/anular`.

→ Creala y asignala **sólo a Administrador y Supervisor**: anular una compra confirmada mueve inventario
y plata. Y **no reuses `compras/registrar`**: quien registra compras todos los días no es
necesariamente quien puede deshacerlas. Se crea **y se asigna** en el `.sql` (lección del #44).

### b) El criterio 2 pide dos cosas en un paso

Confirmación **y** motivo. `confirmDialog` no sirve para exigir un texto —no valida ni marca el campo—:
es exactamente lo que se resolvió en el #74 con un diálogo propio. Copiá ese molde.

El motivo va a `Bitacoras`, no a `Compras`: la tabla **no tiene columna de motivo** (medido). Igual que
en el #77. Anotá la petición `Compras.MotivoAnulacion varchar(300) NULL` y decí en el PR que hoy el
motivo sólo se ve en la bitácora.

### c) Qué tipo de movimiento usa la reversión

De los nueve tipos sembrados, los candidatos son **`Devolución a proveedor`** y **`Ajuste negativo`**.

→ **Recomendación: `Devolución a proveedor`.** Es lo que realmente pasó —la mercadería vuelve al
proveedor o nunca llegó— y deja el kardex del #92 legible: quien lo lea entiende el motivo sin abrir la
bitácora. `Ajuste negativo` mezclaría esto con los conteos físicos del #88.

Y el documento de referencia: **el mismo código de la compra**. Así el kardex muestra la entrada y la
salida con el mismo `COM-2026-0001` y el par se reconstruye de un vistazo —es la misma decisión que el
#89 tomó para los traslados—.

### d) El criterio 4 es el que hay que pensar dos veces

*«Cuando la existencia actual es menor a la cantidad que debe revertirse, advertir y requerir
autorización.»*

Pasa siempre que la mercadería ya se usó: se compraron 10 bujías, se consumieron 8 en órdenes, y anular
la compra tendría que sacar 10 de un inventario que tiene 2. **El inventario quedaría en negativo**, y eso
es correcto reflejarlo: la compra no existió, pero el consumo sí.

→ Lo que ya está resuelto y hay que reusar: `_Insertar` con `@PermiteNegativo` y `@MensajeNegativo`
—exactamente para esto—. La autorización es **el permiso** `inventario/autorizar-negativo` (#93), no una
bandera del cuerpo.

Con lo cual la anulación de una compra consumida necesita **dos** permisos: `compras/anular` y
`inventario/autorizar-negativo`. Está bien que sea así, pero **el mensaje tiene que decirlo**: «no alcanza
la existencia; requiere autorización de existencia negativa», no un 403 pelado.

Y el literal del criterio 4 —`'La existencia actual no alcanza para revertir la compra.'`— es el que hay
que pasarle en `@MensajeNegativo`, que es para lo que ese parámetro existe (§2.d del #88).

### e) Anular una compra **no confirmada** no toca el inventario

El criterio 3 dice *«cuando la compra estaba confirmada»*. Una compra en `'Pendiente de confirmación'`
nunca sumó existencia, así que anularla es sólo cambiar el estado.

→ Dos caminos en el mismo procedimiento, y **probar los dos**. Revertir una compra que nunca entró
dejaría el inventario en menos sin razón: es el defecto más caro que este tiquete puede introducir.

### f) Y los pagos, que el criterio no menciona

Si la compra tenía pagos registrados (#97, §2.a), anularla los deja apuntando a un documento anulado. El
tiquete no dice nada.

→ **No los borres.** Un pago hecho existió; borrarlo descuadra la caja. Lo correcto es dejarlos y que la
pantalla de saldos del #96 no cuente las compras anuladas. **Decilo en el PR** y anotalo para el #112,
que es quien lee saldos.

---

## 3. Criterios de aceptación

1. Cuando el usuario tiene el permiso de anular, el sistema debe mostrar el botón `'Anular'`; en caso
   contrario no debe mostrarlo y la API debe rechazar con 403 (CMP-04, RF-054).
2. Cuando presiona `'Anular'`, el sistema debe pedir confirmación con `'¿Desea anular esta compra?'` y
   solicitar el motivo antes de continuar.
3. Cuando la compra estaba confirmada, la anulación debe revertir el movimiento de inventario generando
   un movimiento contrario, no borrando el original (RF-077).
4. Cuando la existencia actual es menor a la cantidad que debe revertirse, el sistema debe advertir
   `'La existencia actual no alcanza para revertir la compra.'` y requerir autorización.
5. Cuando se anula, el sistema debe cambiar el estado a `'Anulada'`, registrar el evento en la bitácora y
   mostrar `'Compra anulada correctamente.'` (AUD-01).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Compras_Anular`—, versionados en
   `sql/procedimientos/compras.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **La clave `compras/anular`**, creada y asignada (§2.a).
- **`sp_Compras_Anular`**: candado por estado, los dos caminos (§2.e), reversión por línea delegando en
  `_Insertar` con el tipo `Devolución a proveedor` (§2.c) y el literal del criterio 4 en
  `@MensajeNegativo` (§2.d), bitácora **obligatoria y transaccional** con el motivo (§2.b), y el cambio
  de estado. Una transacción, `ROLLBACK` completo.
- **`POST /compras/:id/anular`** con `compras/anular`.
- **Front**: el diálogo propio con el motivo obligatorio, que muestre **qué se va a revertir** —producto,
  cantidad y existencia actual— antes de firmar.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt; M=/tmp/mecanico.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT p.Nombre, r.Nombre FROM PermisosXRoles pr JOIN Permisos p ON p.PermisoID=pr.PermisoID
   JOIN Roles r ON r.RolID=pr.RolID WHERE p.Nombre='compras/anular'"

# criterio 1
curl -s -b $M -X POST $A/compras/1/anular -H 'Content-Type: application/json' \
  -d '{"motivo":"x"}' -o /dev/null -w '403 esperado -> %{http_code}\n'

# criterio 2
curl -s -b $C -X POST $A/compras/1/anular -H 'Content-Type: application/json' -d '{}'

# §2.e: anular una compra **no confirmada** no mueve inventario
Q "SELECT SUM(ExistenciaActual) FROM ExistenciasProductos"
curl -s -b $C -X POST $A/compras/2/anular -H 'Content-Type: application/json' -d '{"motivo":"Se pidió de más"}'
Q "SELECT SUM(ExistenciaActual) FROM ExistenciasProductos"        # **el mismo número**
Q "SELECT COUNT(*) FROM MovimientosInventario"                    # sin movimientos nuevos

# criterio 3: anular una confirmada
curl -s -b $C -X POST $A/compras/1/anular -H 'Content-Type: application/json' -d '{"motivo":"Mercadería no llegó"}'
Q "SELECT t.Nombre, m.Cantidad, m.ExistenciaAnterior, m.ExistenciaPosterior, m.DocumentoReferencia
   FROM MovimientosInventario m JOIN TiposMovimientosInventario t ON t.TipoMovInventarioID=m.TipoMovInventarioID
   ORDER BY m.MovInventarioID"
# el movimiento original **sigue ahí**, y hay uno contrario con el mismo código

# criterio 4: consumir parte y después anular
# (confirmar una compra, consumir en una orden, y anular: sin el permiso de negativo, el literal)
curl -s -b $C -X POST $A/compras/3/anular -H 'Content-Type: application/json' -d '{"motivo":"prueba"}'

# criterio 5 y 6
Q "SELECT c.CodigoCompra, e.Nombre FROM Compras c JOIN EstadosCompras e ON e.EstadoCompraID=c.EstadoCompraID"
Q "SELECT TOP 2 Accion, TipoOperacion, Descripcion FROM Bitacoras ORDER BY BitacoraID DESC"
Q "EXEC sp_rename 'dbo.Bitacoras','B_off'"
curl -s -b $C -X POST $A/compras/4/anular -H 'Content-Type: application/json' -d '{"motivo":"x"}'
Q "SELECT EstadoCompraID FROM Compras WHERE CompraID=4"           # sin cambio
Q "EXEC sp_rename 'dbo.B_off','Bitacoras'"

# §2.f: los pagos de la compra anulada **siguen existiendo**
Q "SELECT COUNT(*) FROM PagosCompras"
```

Checklist antes de pedir revisión:

- [ ] `compras/anular` creada, **distinta de `registrar`**, y asignada (§2.a)
- [ ] El motivo es obligatorio, en un **diálogo propio** (§2.b)
- [ ] El movimiento original **no se borra**; el contrario usa `Devolución a proveedor` y **el mismo
      código** (§2.c)
- [ ] El literal del criterio 4 llega por `@MensajeNegativo`, y el mensaje explica que hace falta la
      autorización de negativo (§2.d)
- [ ] Anular una compra **no confirmada** no toca el inventario (§2.e) — **probado**
- [ ] Los pagos **no se borran**, y está dicho en el PR (§2.f)
- [ ] Bitácora obligatoria y transaccional (`ROLLBACK` verificado)
- [ ] Existencias y movimientos **restaurados**; `sys.tables` en **76**

---

## 6. Trampas

1. **El permiso no existe** (§2.a): creala y no reuses `registrar`.
2. **Movimiento contrario, no borrado** (§2.c): el criterio 3 es explícito.
3. **Dos caminos** (§2.e): la compra no confirmada no mueve nada. Es el defecto más caro posible acá.
4. **El criterio 4 necesita dos permisos** (§2.d): que el mensaje lo diga.
5. **No borres los pagos** (§2.f).
6. **El motivo no tiene columna** (§2.b): bitácora, y anotá la petición.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #99`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. Lo que hay que probar con más cuidado son los dos caminos del §2.e y el negativo del §2.d:
son los dos lugares donde una anulación puede descuadrar el inventario.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/99-anular-compra
# ... trabajo
git add -A && git commit -m "feat(compras): anulacion de compra con reversion de inventario (#99)"
git push -u origin feat/99-anular-compra
```
