# Arranque — #93 Autorizar existencia negativa

> Documento de acción para el tiquete
> [#93 [INV-09]](https://github.com/joseetg05/taller-mecanico/issues/93).
> Leer antes: `docs/TIQUETE-87.md` (§2.c: la autorización es un permiso) y `docs/TIQUETE-77.md`
> (el molde de la excepción con motivo y bitácora).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `inventario`,
> `seguridad`, `auditoria`.

---

## 1. Dónde encaja

**La mecánica ya existe y funciona**; lo que falta es el motivo y la trazabilidad.

Medido en el código de hoy:

- `inventario/autorizar-negativo` está sembrado y asignado a Administrador y Supervisor.
- `sp_MovimientosInventario_Insertar` recibe `@PermiteNegativo` y rechaza con
  `'La operación dejaría la existencia en negativo.'` (o el literal que le pase el llamador).
- El consumo del #70 y los ajustes del #88 ya lo usan, y **el que tiene el permiso pasa sin más
  trámite**.

Ahí está el hueco que este tiquete cierra: hoy la excepción **no pide motivo y no queda registrada como
excepción**. Un supervisor consume 999 unidades que no existen y en la bitácora se ve un consumo normal.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Bloquear y **ofrecer solicitar autorización** | Bloquea; «solicitar» no existe (§2.a) |
| 2 — Diálogo con el permiso; sin él, un literal distinto | El literal del criterio 2 **es nuevo** (§2.b) |
| 3 — Motivo, con usuario, fecha, producto y cantidad | **No se pide motivo hoy** (§2.c) |
| 4 — Bitácora **como excepción** | Hoy se registra como operación normal (§2.c) |
| 5 — Sin autorización, nada cambia | **Ya se cumple**: el `THROW` deshace todo |
| 6 — `sp_MovimientosInventario_AutorizarNegativo` con transacción | Ojo: **no dupliques el núcleo** (§2.d) |

### a) «Ofrecer solicitar autorización» no es un flujo de aprobación

El criterio 1 dice *«bloquear la operación y ofrecer solicitar autorización»*. Se puede leer de dos
formas: (1) mostrar el camino de la autorización a quien la tiene, o (2) un flujo donde el operador
**pide** y un supervisor **aprueba** después.

→ **Recomendación: la primera.** La segunda necesita una tabla de solicitudes, notificaciones al
supervisor y una pantalla de pendientes; es un módulo entero y ningún criterio del tiquete lo describe
—no hay estado de solicitud, ni destinatario, ni plazo—.

Y hay una razón práctica: en un taller el supervisor está en el mismo local. La forma real es que se
acerque y autorice ahí, que es lo que hace el diálogo del criterio 2.

**Decilo en el PR**: se implementa como autorización en el momento, no como solicitud diferida.

### b) Los dos literales del criterio 2 son distintos, y hoy hay uno solo

- Sin el permiso, el criterio 2 pide: `'Requiere autorización de un supervisor para continuar.'`
- Con el permiso: el diálogo.

Hoy quien no tiene el permiso recibe el literal del bloqueo —`La existencia disponible es
insuficiente.` en el consumo, `El ajuste supera la existencia disponible.` en el ajuste— y **no se
entera de que existe una autorización posible**.

→ Los dos mensajes son verdad y hay que mostrar los dos: el bloqueo dice **qué pasó** y el nuevo dice
**qué hacer**. En la pantalla van juntos: `summary` con el bloqueo, `detail` con la salida.

### c) El motivo y la bitácora son el corazón del tiquete

Es el molde del #77, ya resuelto ahí: el motivo viaja en la petición, y la bitácora se escribe
**dentro de la transacción**. Acá con un matiz medido: `MovimientosInventario` ya guarda usuario, fecha,
producto y cantidad, así que la bitácora **no es el único registro del hecho** —pero sí del *motivo* y
de que fue una excepción—.

→ Obligatoria y transaccional, como en el #77: si la bitácora falla, la existencia no se mueve. Y con
`TipoOperacion` que la distinga: alguien va a buscar «todas las veces que se autorizó negativo» y esa
consulta tiene que ser posible.

### d) El criterio 6 nombra un procedimiento que no debe reescribir el núcleo

`sp_MovimientosInventario_AutorizarNegativo`. Pero el que sabe mover existencias es
`sp_MovimientosInventario_Insertar`, con su candado, su `MERGE` y su alerta de mínimo.

→ **Envoltorio delgado**, como el `sp_ExistenciasProductos_Actualizar` del #90: valida el motivo, llama
a `_Insertar` con `@PermiteNegativo = 1` y escribe la bitácora de excepción. Es el mismo criterio que ya
se aplicó dos veces en este módulo: **un solo lugar escribe `ExistenciasProductos`**.

Y el patrón de transacción anidada del #88 §2.a: el envoltorio abre, `_Insertar` se suma, el `ROLLBACK`
es uno.

---

## 3. Criterios de aceptación

1. Cuando una venta o un consumo supera la existencia disponible, el sistema debe bloquear la operación
   y ofrecer solicitar autorización (INV-09, RF-048, regla de negocio 20).
2. Cuando el usuario tiene el permiso de autorizar existencia negativa, el sistema debe mostrar el
   diálogo de autorización; en caso contrario debe mostrar
   `'Requiere autorización de un supervisor para continuar.'`
3. Cuando se autoriza, el sistema debe pedir el motivo y registrar la excepción con usuario, fecha,
   hora, producto y cantidad involucrada.
4. Cuando la operación se completa con autorización, el sistema debe registrarla en la bitácora de
   auditoría como excepción (AUD-01, RF-071).
5. Cuando no se otorga la autorización, el sistema debe cancelar la operación sin modificar existencias
   ni generar documento.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_MovimientosInventario_AutorizarNegativo`—,
   versionados en `sql/procedimientos/inventario.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos. El procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante
   cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **El literal del criterio 2** y su uso en las dos pantallas que hoy bloquean: el consumo del #70 y el
  ajuste del #88 (§2.b).
- **`sp_MovimientosInventario_AutorizarNegativo`** como envoltorio con `@Motivo` obligatorio (§2.d), con
  bitácora obligatoria y transaccional (§2.c).
- **`POST /inventario/autorizar-negativo`** con `@RequierePermiso('inventario/autorizar-negativo')`.
- **Y el cambio menos obvio y más importante**: que el consumo del #70 y el ajuste del #88 **dejen de
  autorizar en silencio**. Hoy quien tiene el permiso pasa sin motivo; con este tiquete la excepción
  siempre pide explicación. Eso toca los dos procedimientos: `@PermiteNegativo` ya no alcanza por sí
  solo, tiene que venir con `@Motivo`.
- **Front**: el diálogo con el motivo obligatorio, que muestra **producto, existencia actual y cantidad
  pedida** —quien firma tiene que ver qué firma, como en el #77—.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt; M=/tmp/mecanico.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT r.Nombre FROM PermisosXRoles pr JOIN Permisos p ON p.PermisoID=pr.PermisoID
   JOIN Roles r ON r.RolID=pr.RolID WHERE p.Nombre='inventario/autorizar-negativo'"

# criterio 2, sin el permiso: los dos mensajes, el qué y el qué hacer
curl -s -b $M -X POST $A/inventario/ajustes -H 'Content-Type: application/json' \
  -d '{"productoId":3,"bodegaId":3,"cantidad":-9999,"motivo":"prueba"}'

# criterio 3: con el permiso pero sin motivo de autorización
curl -s -b $C -X POST $A/inventario/autorizar-negativo -H 'Content-Type: application/json' \
  -d '{"productoId":3,"bodegaId":3,"tipoMovimientoId":2,"cantidad":9999}'

# criterio 3 y 4
curl -s -b $C -X POST $A/inventario/autorizar-negativo -H 'Content-Type: application/json' \
  -d '{"productoId":3,"bodegaId":3,"tipoMovimientoId":2,"cantidad":9999,"motivo":"Venta urgente, el repuesto llega mañana"}'
Q "SELECT TOP 1 TipoOperacion, Accion, ValoresNuevos, Descripcion FROM Bitacoras ORDER BY BitacoraID DESC"
Q "SELECT ExistenciaAnterior, ExistenciaPosterior FROM MovimientosInventario ORDER BY MovInventarioID DESC"

# criterio 5 y 6: sin bitácora no hay excepción
Q "EXEC sp_rename 'dbo.Bitacoras','B_off'"
curl -s -b $C -X POST $A/inventario/autorizar-negativo -H 'Content-Type: application/json' \
  -d '{"productoId":4,"bodegaId":3,"tipoMovimientoId":2,"cantidad":9999,"motivo":"x"}'
Q "SELECT ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=4"   # sin cambio
Q "EXEC sp_rename 'dbo.B_off','Bitacoras'"

# el cambio del §4: el consumo con permiso pero sin motivo ya no debe pasar en silencio
Q "DELETE FROM MovimientosInventario; UPDATE ExistenciasProductos SET ExistenciaActual=10"
```

Checklist antes de pedir revisión:

- [ ] Sin el permiso se ven **los dos** mensajes: el bloqueo y la salida (§2.b)
- [ ] El motivo es obligatorio y queda en la bitácora con `TipoOperacion` distinguible (§2.c)
- [ ] La bitácora es **transaccional** (`ROLLBACK` verificado)
- [ ] El procedimiento **delega** en `_Insertar` (§2.d) y no escribe existencias por su cuenta
- [ ] **El consumo del #70 y el ajuste del #88 ya no autorizan sin motivo**
- [ ] El diálogo muestra producto, existencia y cantidad pedida
- [ ] El PR dice que se implementó como autorización en el momento, no como solicitud diferida (§2.a)
- [ ] Existencias y movimientos **restaurados**; `sys.tables` en **76**

---

## 6. Trampas

1. **La mecánica ya existe** (§1): lo que falta es el motivo y la traza.
2. **«Solicitar autorización» no es un flujo de aprobación** (§2.a): decilo en el PR.
3. **Dos literales, los dos verdad** (§2.b).
4. **No dupliques el núcleo** (§2.d): envoltorio, como el #90.
5. **La bitácora acá es obligatoria** (§2.c), y con tipo distinguible.
6. **Tocá el #70 y el #88**: si no, la excepción sigue pasando en silencio por dos caminos.
7. **En el PR usar `Closes #93`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y el trabajo real no está en el procedimiento nuevo sino en **cerrar los dos caminos que
hoy autorizan sin explicación**. Eso es lo que hay que revisar con más cuidado.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/93-autorizar-existencia-negativa
# ... trabajo
git add -A && git commit -m "feat(inventario): autorizacion de existencia negativa con motivo y bitacora (#93)"
git push -u origin feat/93-autorizar-existencia-negativa
```
