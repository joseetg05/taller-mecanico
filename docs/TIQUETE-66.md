# Arranque — #66 Aprobar orden de trabajo

> Documento de acción para el tiquete
> [#66 [ORD-02]](https://github.com/joseetg05/taller-mecanico/issues/66).
> Leer antes: `docs/TIQUETE-57.md` (la primera aprobación del proyecto, que es el molde) y
> `docs/TIQUETE-65.md` (el alta de órdenes).
> Estimación del tablero: 3 puntos, prioridad alta, labels `frontend`, `backend`, `seguridad`,
> `ordenes`.

---

## 1. Dónde encaja

Es la **tercera aprobación** del sistema, después del diagnóstico (#57) y la cotización (#62). El
patrón está resuelto: `POST` de acción, procedimiento propio, confirmación, permiso, historial. Lo que
hay que mirar acá no es cómo aprobar, sino **desde qué estado**, y ahí hay un hueco.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Permiso y 403 | `ordenes/aprobar` **ya existe y está asignado** (§2.c) |
| 2 — Confirmación con el literal | Por construir |
| 3 — Sólo desde `'Pendiente de aprobación'` | **Ese estado no existe** (§2.a) |
| 4 — Estado, historial y bitácora | El historial tiene tabla propia; el #65 ya escribe su primer registro |
| 5 — Literal de fallo | Por construir |
| 6 — `sp_OrdenesTrabajo_Aprobar` | Por construir |

### a) El estado que el criterio 3 exige no existe, y nada lleva hasta él

Medido: `EstadosOrdenTrabajo` tiene **seis** filas, las que sembró el #65:

```
Registrada · En proceso · En espera de repuestos · Finalizada · Entregada · Cancelada
```

El criterio 3 dice *"cuando la orden no está en estado `'Pendiente de aprobación'`"*. **Ese estado no
está sembrado**, y el #71 —que enumera los diez estados del ciclo— agrega además `Aprobada`,
`Suspendida` y `Facturada`.

Peor: el #65 crea las órdenes en **`'Registrada'`**, así que aunque se siembre el estado nuevo,
**ninguna orden llegaría nunca a "Pendiente de aprobación"** y el botón de aprobar no se podría usar
nunca. Hay tres salidas:

| Salida | Qué implica |
|---|---|
| **(a) el #65 pasa a crear en `'Pendiente de aprobación'`** | Cambia un criterio ya aprobado y mergeado del #65 (su criterio 4 dice `'Registrada'`) |
| **(b) `Registrada → Pendiente de aprobación` es una transición del #71** | Coherente, pero deja este tiquete dependiendo del #71 |
| **(c) aprobar también desde `'Registrada'`** | El botón funciona desde el día uno, y el literal del criterio 3 se conserva para los demás estados |

→ **Recomendación: (c) ahora y (b) cuando el #71 exista.** Es decir: aprobar desde `'Registrada'`
**o** desde `'Pendiente de aprobación'`, con el literal del criterio 3 para todo lo demás. Así el
tiquete es usable sin tocar el #65 ni esperar al #71, y cuando el #71 agregue la transición no hay
que reescribir nada.

**Sembrá los cuatro estados que faltan en este tiquete** (`Pendiente de aprobación`, `Aprobada`,
`Suspendida`, `Facturada`), con el mismo `NOT EXISTS` idempotente del #65: el #71 los va a necesitar
y sembrarlos dos veces es peor que sembrarlos una.

### b) El «quién y cuándo» **sí** tiene tabla — no repitas la solución del #57

`HistorialEstadosOrdenesTrabajo(OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID, FechaHora,
Observaciones)` existe y `UsuarioID` es `NOT NULL`.

Es la diferencia con el #57, donde `Diagnosticos` no tenía columnas y **el dato sólo existía en la
bitácora**, y por eso allá el registro es obligatorio y transaccional. **Acá el historial es el dato**,
así que:

- el registro del historial va **dentro de la transacción** del procedimiento (es el dato, no la
  auditoría);
- y la **bitácora queda best-effort**, como en el #62.

No es una incoherencia entre tiquetes: depende de si el dato tiene dónde vivir.

### c) El permiso ya existe y está asignado

`ordenes/aprobar` está en el catálogo desde el #22 y el #65 lo asignó a **Administrador** y
**Supervisor** — medido, no supuesto. **No hay que agregar ni asignar nada**, que es la excepción en
esta serie.

Y ojo: eso significa que **el Mecánico no puede aprobar su propia orden**, que es justamente lo que
el criterio 1 quiere.

---

## 3. Criterios de aceptación

1. Cuando el usuario tiene el permiso 'Aprobar órdenes de trabajo', el sistema debe mostrar el botón
   'Aprobar'; en caso contrario no debe mostrarlo y la API debe rechazar con 403 (ORD-02, RF-036).
2. Cuando presiona 'Aprobar', el sistema debe pedir confirmación con
   `'¿Desea aprobar esta orden de trabajo?'` antes de continuar.
3. Cuando la orden no está en estado `'Pendiente de aprobación'`, el sistema debe mostrar
   `'Solo se puede aprobar una orden pendiente de aprobación.'` y no aplicar el cambio.
4. Cuando se aprueba, el sistema debe cambiar el estado a `'Aprobada'`, anotar el cambio en el
   historial con usuario, fecha, hora y observación, y registrar el evento en la bitácora (RF-039,
   AUD-01).
5. Si la aprobación falla, el sistema debe mostrar
   `'No se pudo aprobar la orden, intente nuevamente.'` y mantener el estado original.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_OrdenesTrabajo_Aprobar`—, versionados en
   `sql/procedimientos/ordenes.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **La semilla de los cuatro estados que faltan** (§2.a), idempotente.
- **`sp_OrdenesTrabajo_Aprobar`**: valida el estado de partida, actualiza la cabecera y escribe el
  registro del historial con el usuario, **en una transacción**.
- **`POST /ordenes/:id/aprobar`** con `@RequierePermiso('ordenes/aprobar')`. `POST` y no `PATCH`:
  aprobar es una acción de negocio, como en el #57 y el #62.
- **Front**: el botón condicionado al permiso **y** al estado, el diálogo de confirmación con el
  literal, y el detalle que refleja el estado nuevo sin recargar.
- **El endpoint genérico de estado del #71 tiene que rechazar `'Aprobada'`**, o este tiquete queda
  decorativo. Es la misma dependencia que el #56 tiene con el #57: dejalo escrito en el PR.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# los diez estados sembrados, sin duplicar los seis que ya estaban
Q "SELECT EstadoOrdenTrabajoID, Nombre FROM EstadosOrdenTrabajo ORDER BY EstadoOrdenTrabajoID"

# criterio 3: desde un estado que no corresponde
Q "UPDATE OrdenesTrabajo SET EstadoOrdenID=(SELECT EstadoOrdenTrabajoID FROM EstadosOrdenTrabajo WHERE Nombre='Finalizada') WHERE OrdenTrabajoID=<id>"
curl -s -b $C -X POST $A/ordenes/<id>/aprobar

# criterio 4: desde el estado válido
curl -s -b $C -X POST $A/ordenes/<id>/aprobar
Q "SELECT h.FechaHora, h.UsuarioID, e.Nombre, h.Observaciones
   FROM HistorialEstadosOrdenesTrabajo h
   JOIN EstadosOrdenTrabajo e ON e.EstadoOrdenTrabajoID=h.EstadoOrdenTrabajoID
   WHERE h.OrdenTrabajoID=<id> ORDER BY h.HistorialEstadoOTID DESC"

# aprobar dos veces
curl -s -b $C -X POST $A/ordenes/<id>/aprobar

# criterio 1: sin el permiso
curl -s -b /tmp/qam.txt -X POST $A/ordenes/<id>/aprobar     # 403
```

Checklist antes de pedir revisión:

- [ ] Los **diez** estados del ciclo existen y la semilla es idempotente
- [ ] Aprobar desde el estado válido cambia la cabecera **y** deja el registro del historial
- [ ] Aprobar dos veces se rechaza
- [ ] El literal del criterio 3 aparece con los estados que no corresponden
- [ ] La confirmación del criterio 2, textual
- [ ] Sin `ordenes/aprobar`: **403**, y el botón no se muestra
- [ ] La bitácora registra la aprobación (best-effort, §2.b)
- [ ] Un fallo deja el estado anterior intacto
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **El estado que el criterio 3 nombra no existe** (§2.a): sin sembrarlo y sin decidir desde dónde
   se aprueba, el botón no se puede usar nunca.
2. **No repitas la auditoría obligatoria del #57** (§2.b): acá el historial tiene tabla propia, así
   que el dato va en la transacción y la bitácora queda best-effort.
3. **El #71 tiene que cerrar `'Aprobada'`** en su endpoint genérico, o este tiquete se evade.
4. **`EstadoOrdenID` vs `EstadoOrdenTrabajoID`**: los nombres están desalineados en el esquema. No se
   renombra nada.
5. **Los procedimientos se aplican a mano** después del checkout.
6. **En el PR usar `Closes #66`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos si se toma la recomendación de §2.a. La única decisión previa es **desde qué estado se
aprueba**, y conviene acordarla con quien vaya a hacer el #71 para no contradecirse.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/66-aprobar-orden-de-trabajo
# ... trabajo
git add -A && git commit -m "feat(api): aprobacion de ordenes de trabajo (#66)"
git push -u origin feat/66-aprobar-orden-de-trabajo
```
