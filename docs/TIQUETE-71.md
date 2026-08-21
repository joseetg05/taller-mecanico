# Arranque — #71 Cambiar estado de la orden e historial

> Documento de acción para el tiquete
> [#71 [ORD-08/09]](https://github.com/joseetg05/taller-mecanico/issues/71).
> Leer antes: `docs/TIQUETE-50.md` (la máquina de estados de las citas, que es el molde) y
> `docs/TIQUETE-66.md` (§2.a: los estados que faltan).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `ordenes`.

---

## 1. Dónde encaja

Es la **tercera máquina de estados** del proyecto —después de las citas (#50) y los diagnósticos
(#56)— y la más grande: **diez estados**. El molde está resuelto; lo que cambia acá es que el
historial **tiene tabla propia** y que hay dos tiquetes que reclaman transiciones específicas (#66
aprobar y #76 entregar).

---

## 2. Punto de partida

Medido: `EstadosOrdenTrabajo` tiene **seis** filas —las que sembró el #65— y el criterio 1 pide
**diez**:

| Sembrado (#65) | Falta |
|---|---|
| Registrada · En proceso · En espera de repuestos · Finalizada · Entregada · Cancelada | **Pendiente de aprobación · Aprobada · Suspendida · Facturada** |

Y `HistorialEstadosOrdenesTrabajo` está completo para el criterio 2: `OrdenTrabajoID`,
`EstadoOrdenTrabajoID`, `UsuarioID` **`NOT NULL`**, `FechaHora`, `Observaciones varchar(300) NULL`.

| Criterio | Estado |
|---|---|
| 1 — Los diez estados | Cuatro por sembrar; **coordinar con el #66** (§2.a) |
| 2 — Observación obligatoria + historial | **La columna admite NULL: la regla es de aplicación** (§2.b) |
| 3 — Finalizada bloquea cambios sin autorización | Por construir; **es la parte con más aristas** (§2.d) |
| 4 — Historial con estado anterior y nuevo | **La tabla guarda uno solo por fila** (§2.c) |
| 5 — Literal de fallo | Por construir |
| 6 — Dos procedimientos, con transacción | Por construir |

### a) Quién siembra los cuatro estados que faltan

El **#66** también los necesita —no puede aprobar sin `'Pendiente de aprobación'` ni dejar
`'Aprobada'`—. Los dos tiquetes van a querer sembrarlos.

→ **Que los siembre el que se implemente primero**, con `NOT EXISTS` e idempotente, y que el otro sólo
los consuma. Si los dos escriben su semilla, correr los dos archivos deja los estados una sola vez
(por el `NOT EXISTS`), así que el riesgo real no es duplicar: es que **usen nombres distintos**
(`'Pendiente aprobación'` vs `'Pendiente de aprobación'`) y queden dos filas para lo mismo. **Acordá
los diez nombres exactos** antes de escribir.

### b) La observación es obligatoria por criterio, no por columna

`Observaciones` es `varchar(300) NULL`. El criterio 2 dice *"debe pedir una observación"*.

→ Se valida en el DTO **y en el procedimiento** —un `curl` no pasa por el DTO— y el tope del DTO es
**300**, el real de la columna. Es el defecto que el #53 pagó tres veces: un DTO más largo que su
columna devuelve un 500 en vez de un mensaje.

Mirá si conviene exigirla en **todas** las transiciones o sólo en las que el negocio necesita
justificar (suspender, cancelar). El criterio dice "un cambio de estado", así que lo conservador es
**todas**; pero entonces el #66 —que aprueba con su propio endpoint— tiene que mandar una observación
por omisión, o su procedimiento va a chocar con esta regla. **Coordinalo.**

### c) El criterio 4 pide el estado anterior y la tabla guarda uno solo

Cada fila del historial tiene **un** `EstadoOrdenTrabajoID`: el estado al que se pasó. El criterio 4
pide mostrar *"estado anterior y estado nuevo"*.

→ El anterior **se deriva**: es el estado de la fila previa del mismo historial
(`LAG(...) OVER (PARTITION BY OrdenTrabajoID ORDER BY FechaHora, HistorialEstadoOTID)`), y para la
primera fila no hay anterior — el `'Registrada'` que escribe el #65.

Es exactamente lo mismo que el #56 resolvió leyendo la bitácora, sólo que acá los datos están mejor.
**No agregues una columna ni guardes el anterior duplicado**: se calcula, y así no puede quedar
inconsistente.

Y el orden: `FechaHora` sola **no alcanza** para desempatar dos cambios del mismo segundo —pasa cuando
un procedimiento hace dos transiciones seguidas—. Ordená por `FechaHora, HistorialEstadoOTID`.

### d) El criterio 3 es el más difícil de los siete

*"Cuando la orden está 'Finalizada', el sistema no debe permitir modificar sus servicios, repuestos ni
actividades **sin autorización de un usuario con permisos especiales**"*.

Tres cosas que hay que decidir:

1. **Dónde vive la regla.** Los que modifican son el **#68** (servicios y repuestos) y el **#69**
   (actividades), no este tiquete. → Escribí **`sp_OrdenesTrabajo_ValidarEditable`** acá y que esos dos
   la llamen, igual que el #56 hizo con `sp_Diagnosticos_ValidarEditable` y el #58 con
   `ValidarCotizable`. Si la regla queda sólo en este módulo, el #68 la va a reinventar distinta.
2. **Qué permiso es «permisos especiales».** El catálogo tiene `ordenes/aprobar` y `ordenes/cerrar` —
   medido—. → **Recomendación: `ordenes/cerrar`**, que es la clave de supervisión del cierre y ya está
   asignada a Administrador y Supervisor. **No inventes una clave nueva** sin necesidad: llevamos seis
   tiquetes agregando claves.
3. **Si es un permiso, no es una "autorización" con motivo.** El criterio no pide registrar por qué se
   modificó una orden finalizada. Si el negocio lo quiere, es como el #77: motivo + bitácora. Decilo en
   el PR para que no se asuma.

### e) La transición a `'Entregada'` es del #76, y la de `'Aprobada'` del #66

Igual que el #56 tuvo que cerrar `'Aprobado'` y `'Rechazado'` para que el #57 y el #58 no fueran
decorativos:

→ **Este endpoint genérico debe rechazar `'Aprobada'` y `'Entregada'`**, con un mensaje que diga por
dónde va cada una (*"use la acción de aprobar"* / *"use la acción de registrar la entrega"*). Si no, el
permiso, la confirmación y los datos que esos dos tiquetes exigen se evaden con un `PATCH`.

`'Facturada'` probablemente sea del módulo de facturación (#106): dejá el hueco anotado.

---

## 3. Criterios de aceptación

1. Cuando el usuario cambia el estado, el sistema debe ofrecer los estados Registrada, Pendiente de
   aprobación, Aprobada, En proceso, En espera de repuestos, Suspendida, Finalizada, Facturada,
   Entregada y Cancelada (ORD-08, RF-039).
2. Cuando se aplica un cambio de estado, el sistema debe pedir una observación y registrar en
   `HistorialEstadosOrdenesTrabajo` el usuario, la fecha, la hora y esa observación (ORD-09, regla de
   negocio 18).
3. Cuando la orden está `'Finalizada'`, el sistema no debe permitir modificar sus servicios, repuestos
   ni actividades sin autorización de un usuario con permisos especiales (regla de negocio 9).
4. Cuando el usuario abre la pestaña de historial, el sistema debe mostrar todos los cambios en orden
   cronológico con usuario, fecha, hora, estado anterior, estado nuevo y observación.
5. Si el cambio de estado falla, el sistema debe mostrar
   `'No se pudo cambiar el estado de la orden, intente nuevamente.'` y mantener el estado original.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_OrdenesTrabajo_CambiarEstado`,
   `sp_HistorialEstadosOrdenesTrabajo_Listar`—, versionados en `sql/procedimientos/ordenes.sql`; el ORM
   no debe emitir INSERT, UPDATE ni DELETE directos. El procedimiento debe abrir su propia transacción
   y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **La semilla de los diez estados** (§2.a), con los nombres acordados.
- **`sp_OrdenesTrabajo_ValidarTransicion`**: la tabla de transiciones permitidas. Propuesta:
  `Registrada → Pendiente de aprobación | Cancelada`; `Pendiente de aprobación → Aprobada | Cancelada`;
  `Aprobada → En proceso | Suspendida | Cancelada`;
  `En proceso → En espera de repuestos | Suspendida | Finalizada | Cancelada`;
  `En espera de repuestos → En proceso | Suspendida | Cancelada`;
  `Suspendida → En proceso | Cancelada`; `Finalizada → Facturada`; `Facturada → Entregada`;
  y **`Entregada` y `Cancelada` terminales**. Ajustala con el negocio: lo que importa es que exista y
  esté en el procedimiento.
- **`sp_OrdenesTrabajo_ValidarEditable`** (§2.d), que el #68 y el #69 van a llamar.
- **`sp_OrdenesTrabajo_CambiarEstado`** con la observación obligatoria, el registro del historial y la
  transacción.
- **`sp_HistorialEstadosOrdenesTrabajo_Listar`** con el estado anterior derivado (§2.c).
- **`PATCH /ordenes/:id/estado`** y **`GET /ordenes/:id/historial`**.
- **Front**: los botones de transición según el estado —tabla espejo, como en el #50— y la pestaña de
  historial con su línea de tiempo.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT EstadoOrdenTrabajoID, Nombre FROM EstadosOrdenTrabajo ORDER BY EstadoOrdenTrabajoID"  # diez

# criterio 2: sin observación
curl -s -b $C -X PATCH $A/ordenes/<id>/estado -H 'Content-Type: application/json' \
  -d '{"estadoOrdenId":<id-en-proceso>}'

# una transición válida y una que no
curl -s -b $C -X PATCH $A/ordenes/<id>/estado -H 'Content-Type: application/json' \
  -d '{"estadoOrdenId":<en-proceso>,"observaciones":"Se inicia el trabajo"}'
curl -s -b $C -X PATCH $A/ordenes/<id>/estado -H 'Content-Type: application/json' \
  -d '{"estadoOrdenId":<registrada>,"observaciones":"volver atras"}'

# §2.e: los dos destinos que tienen su propio proceso
curl -s -b $C -X PATCH $A/ordenes/<id>/estado -H 'Content-Type: application/json' \
  -d '{"estadoOrdenId":<aprobada>,"observaciones":"x"}'    # 409, "use la acción de aprobar"
curl -s -b $C -X PATCH $A/ordenes/<id>/estado -H 'Content-Type: application/json' \
  -d '{"estadoOrdenId":<entregada>,"observaciones":"x"}'   # 409

# criterio 4: el historial con anterior y nuevo, y dos cambios del mismo segundo
curl -s -b $C $A/ordenes/<id>/historial
Q "SELECT HistorialEstadoOTID, FechaHora, EstadoOrdenTrabajoID FROM HistorialEstadosOrdenesTrabajo
   WHERE OrdenTrabajoID=<id> ORDER BY FechaHora, HistorialEstadoOTID"

# criterio 3: con la orden finalizada, el #68 y el #69 deben rechazar
curl -s -b $C -X POST $A/ordenes/<id>/repuestos -H 'Content-Type: application/json' -d '{"productoId":5,"cantidad":1}'
curl -s -b /tmp/qsup.txt -X POST $A/ordenes/<id>/repuestos -H 'Content-Type: application/json' -d '{"productoId":5,"cantidad":1}'  # con ordenes/cerrar
```

Checklist antes de pedir revisión:

- [ ] Los **diez** estados, con los nombres acordados con el #66
- [ ] La observación es obligatoria y el DTO tope **300**
- [ ] La máquina de transiciones vive en el **procedimiento**, y el front sólo espeja los botones
- [ ] **`'Aprobada'` y `'Entregada'` se rechazan** con el mensaje que dice por dónde van
- [ ] `Entregada` y `Cancelada` son terminales
- [ ] El historial muestra **anterior y nuevo**, derivando el anterior (§2.c)
- [ ] El orden desempata por `HistorialEstadoOTID`, no sólo por fecha
- [ ] `sp_OrdenesTrabajo_ValidarEditable` existe y **el #68/#69 la llaman**
- [ ] Un fallo deja el estado original (`ROLLBACK` verificado)
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **Acordá los diez nombres con el #66** (§2.a): el riesgo no es duplicar filas, es tener dos nombres
   para el mismo estado.
2. **Si el genérico no cierra `'Aprobada'` y `'Entregada'`**, el #66 y el #76 quedan decorativos (§2.e).
3. **El estado anterior se deriva** (§2.c): no lo guardes duplicado.
4. **La regla del criterio 3 tiene que vivir en un procedimiento que otros llamen** (§2.d), o el #68 la
   reinventa distinta.
5. **La observación es obligatoria por criterio, no por columna**, y el tope es 300 (§2.b).
6. **`FechaHora` sola no ordena** dos cambios del mismo segundo.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #71`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y es el tiquete que **coordina el bloque**: define los estados que el #66 y el #76
necesitan y la validación que el #68 y el #69 tienen que llamar. Conviene hacerlo **temprano** en el
bloque de órdenes, no al final.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/71-estados-e-historial-de-la-orden
# ... trabajo
git add -A && git commit -m "feat(api): maquina de estados e historial de la orden (#71)"
git push -u origin feat/71-estados-e-historial-de-la-orden
```
