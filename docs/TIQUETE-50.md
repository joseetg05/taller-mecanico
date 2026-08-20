# Arranque — #50 Reprogramar, confirmar, cancelar y cambiar estado de cita

> Documento de acción para el tiquete
> [#50 [CIT-02..05]](https://github.com/joseetg05/taller-mecanico/issues/50).
> Leer antes: `docs/TIQUETE-49.md` y `docs/TIQUETE-51.md` — la reprogramación **usa** la validación de
> disponibilidad, así que los dos se cruzan.
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `citas`.

---

## 1. Dónde encaja

Depende del #49. Es el primer tiquete del proyecto que administra **una máquina de estados de
negocio**: hasta ahora los estados eran `activo`/`inactivo` (usuarios, roles, clientes, vehículos).
Acá son seis, con reglas de transición. Eso lo hace distinto de todo lo anterior y conviene no
tratarlo como "otro cambiar estado".

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Seis estados: Programada, Confirmada, Atendida, Cancelada, Reprogramada, Cliente ausente | Por construir; **el catálogo lo siembra el #49** |
| 2 — Reprogramar pide nueva fecha, valida disponibilidad y deja `'Reprogramada'` | Por construir; **necesita el #51** |
| 3 — Cancelar pide confirmación **y motivo** | Por construir; **el motivo no tiene columna** (§2.b) |
| 4 — No reprogramar una cita `'Atendida'` o `'Cancelada'` | Por construir; **es la regla de transición** (§2.a) |
| 5 — `'Estado de la cita actualizado.'` y reflejarlo sin recargar | Por construir |
| 6 — `sp_Citas_Actualizar`, `sp_Citas_CambiarEstado` | Por construir |
| 7 — Diseño | Por construir |

### a) Las transiciones: qué se permite y desde dónde

El criterio 4 prohíbe **una** transición (reprogramar desde Atendida o Cancelada), pero si se toma en
serio hay más preguntas que el issue no responde: ¿se puede confirmar una cita cancelada? ¿atender una
que el cliente no vino? ¿cancelar una ya atendida?

Dos formas de encararlo:

- **Sólo la regla del criterio 4**, y todo lo demás permitido. Cumple el tiquete y deja el resto para
  cuando alguien lo pida. Rápido y honesto si se escribe.
- **Una tabla de transiciones válidas** en el procedimiento —de qué estado a cuáles se puede pasar—.
  Es más trabajo pero convierte el criterio 4 en un caso de una regla general, y las fases siguientes
  (diagnósticos, cotizaciones, órdenes) **van a necesitar lo mismo**: el #56, el #57, el #62 y el #65
  son todos máquinas de estados.

Recomendado: **la segunda, chica** — un `CASE` de transiciones permitidas dentro de
`sp_Citas_CambiarEstado`— y decirlo en el PR, porque va a ser el molde de cuatro tiquetes más.

Y en los dos casos: **la regla vive en el procedimiento o en el servicio, no en el front**. Esconder un
botón no impide un `PATCH` a mano — es la lección del #33 y del #36.

### b) El motivo de la cancelación no tiene dónde guardarse

`Citas` tiene: `CitaID, CodigoCita, ClienteID, VehiculoID, ServicioID, EmpleadoAsignadoID, FechaHora,
DuracionEstimadaMin, EstadoCitaID, Observaciones`.

**No hay columna de motivo**, y el criterio 3 lo pide. Opciones:

- **Guardarlo en `Observaciones`**, anexando algo como `"Cancelada: <motivo>"`. Funciona, no toca el
  DDL, y es lo que el esquema permite. Pero mezcla dos cosas en un campo y no se puede consultar bien.
- **En `Bitacoras`**, que ya existe y tiene `Descripcion`: el motivo queda auditado con usuario, fecha
  e IP. Encaja con AUD-01 y no ensucia la cita. **Pero no se puede mostrar fácil en el detalle.**
- Pedir una columna al dueño de la base: cambia el DDL, que no tocamos.

Recomendado: **las dos primeras juntas** — el motivo en `Observaciones` para que se vea en el detalle,
y el evento en `Bitacoras` para la auditoría—. Y escribirlo, porque es una decisión que un revisor va
a cuestionar.

### c) El criterio 2 depende del #51

"Validar la disponibilidad del mecánico" al reprogramar es literalmente el procedimiento del #51. Si
ese tiquete no está hecho, este queda a medias. **Conviene hacer el #51 antes** o los dos juntos.

### d) El criterio 5 y "sin recargar"

Es lo que las pantallas del proyecto ya hacen: actualizar el estado local con lo que devuelve la API
(`setUsuarios((previos) => previos.map(...))`). No hace falta nada nuevo, pero **el endpoint tiene que
devolver la cita actualizada**, no un 204 — si no, el front tiene que recargar y el criterio se cae.

---

## 3. Criterios de aceptación

1. Cuando el usuario cambia el estado de una cita, el sistema debe permitir los estados Programada,
   Confirmada, Atendida, Cancelada, Reprogramada y Cliente ausente (CIT-02 a CIT-05, RF-023).
2. Cuando reprograma una cita, el sistema debe pedir la nueva fecha y hora, validar la disponibilidad
   del mecánico y dejar el estado en `'Reprogramada'`.
3. Cuando cancela una cita, el sistema debe pedir confirmación con `'¿Desea cancelar esta cita?'` y
   solicitar el motivo antes de aplicar el cambio.
4. Cuando la cita ya está en estado `'Atendida'` o `'Cancelada'`, el sistema no debe permitir
   reprogramarla: debe mostrar `'No se puede reprogramar una cita atendida o cancelada.'`
5. Cuando se cambia el estado correctamente, el sistema debe mostrar `'Estado de la cita actualizado.'`
   y reflejarlo en la agenda sin recargar la página.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Citas_Actualizar`, `sp_Citas_CambiarEstado`—,
   versionados en `sql/procedimientos/citas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_Citas_CambiarEstado`**: recibe el estado destino **por nombre o por id**, aplica las
  transiciones de §2.a, y devuelve la cita para el criterio 5.
- **`sp_Citas_Actualizar`**: la reprogramación —nueva fecha y duración— más los datos editables.
  Llama o exige la validación del #51.
- **Endpoints**: `PATCH /citas/:id/estado` y `PATCH /citas/:id`, con `citas/modificar` y
  `citas/cancelar` según corresponda (los cuatro permisos de citas ya existen en el catálogo: hay uno
  específico para cancelar y conviene usarlo).
- **Front**: acciones de estado en el detalle, el diálogo de cancelación con motivo obligatorio, y la
  actualización local sin recargar.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1: recorrer los seis estados
for e in Confirmada Atendida; do
  curl -s -b $C -X PATCH $A/citas/<id>/estado -H 'Content-Type: application/json' -d "{\"estado\":\"$e\"}"
done
Q "SELECT c.CodigoCita, e.Nombre FROM Citas c JOIN EstadosCitas e ON e.EstadoCitaID = c.EstadoCitaID"

# criterio 4: reprogramar una atendida, por API (no sólo desde la UI)
curl -s -b $C -X PATCH $A/citas/<id> -H 'Content-Type: application/json' \
  -d '{"fechaHora":"2026-09-05T10:00:00"}'    # 'No se puede reprogramar una cita atendida o cancelada.'

# criterio 3: cancelar sin motivo
curl -s -b $C -X PATCH $A/citas/<otra>/estado -H 'Content-Type: application/json' -d '{"estado":"Cancelada"}'
```

Checklist antes de pedir revisión:

- [x] Los seis estados se pueden aplicar y quedan en la base — y **con una máquina de transiciones**,
      no sólo la regla del criterio 4 (§2.a, la opción recomendada). Verificadas: Programada →
      Confirmada 200, Confirmada → Reprogramada 200, Reprogramada → Atendida 200, Programada →
      Cancelada 200, Programada → Cliente ausente 200, **Cliente ausente → Reprogramada 200** (no es
      terminal)
- [x] Reprogramar pide nueva fecha, **valida disponibilidad** (#51) y deja `'Reprogramada'` — sin
      fecha: 400 `'Debe indicar la nueva fecha y hora para reprogramar la cita.'`; con fecha libre:
      200 y la fecha movida. La disponibilidad: reprogramar encima de otra cita del **mismo mecánico**
      → 409 `'El mecánico ya tiene la cita CIT-2026-0008 de 02/11/2026 09:00 a 10:00.'`, y **pegada**
      (10:00 cuando la otra termina 10:00) → 200. Intervalos abiertos, como debe ser
- [x] Cancelar pide confirmación con el literal **y** el motivo, y no aplica sin motivo — sin motivo:
      400 `'Debe indicar el motivo de la cancelación.'`; con motivo de un carácter: 400 (`MinLength(3)`
      — aceptar `'x'` sería cumplir el criterio de mentira). El diálogo de confirmación con el literal
      del criterio 3 va **antes** del que pide el motivo
- [x] El motivo queda visible en el detalle y auditado en `Bitacoras` (§2.b) — **las dos cosas**:
      `observaciones` quedó en `'Cancelada: El cliente viaja esa semana'`, y en `Bitacoras`:
      `'Cancelación de cita'` / `'CIT-2026-0002: Programada -> Cancelada. Motivo: El cliente viaja esa
      semana'`, con usuario e IP
- [x] Reprogramar una cita Atendida o Cancelada → el literal del criterio 4, **también por `curl`** —
      409 `'No se puede reprogramar una cita atendida o cancelada.'` La regla está en el
      procedimiento, así que el `curl` la recibe igual. Y las **otras** salidas desde un terminal
      también se rechazan: Atendida → Confirmada 409
- [x] Cambio correcto → `'Estado de la cita actualizado.'` y la agenda se actualiza **sin recargar** —
      el literal está en `data/citas.ts` y la grilla reemplaza la fila con lo que devuelve la API
      (revisión de código: el render no se vio)
- [x] El endpoint devuelve la cita actualizada (no un 204) — devuelve la fila completa con su texto
      resuelto, que es lo que hace posible el criterio 5
- [x] Sin `citas/cancelar` no se puede cancelar; sin `citas/modificar` no se puede reprogramar —
      `qa_mecanico` (sin ninguna de las dos): `PATCH /citas/:id/estado` **403**. El PATCH general pide
      `citas/modificar` y rechaza `estadoCitaId` con 400
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — `citasLocal` replica la
      máquina completa, los dos terminales, el motivo anexado con el mismo formato y el solapamiento
      con la misma regla de intervalos abiertos. Lo que **no** puede replicar es el registro en
      `Bitacoras`: no hay usuario ni IP en `localStorage`. 76 tablas, tsc y lint limpios

---

## 6. Trampas

1. **Esto no es "activo/inactivo"**: es una máquina de estados, y es la primera del proyecto. Lo que se
   decida acá es el molde del #56, #57, #62 y #65.
2. **La regla de transición va en el servidor.** Esconder el botón no impide el `PATCH`.
3. **El motivo de cancelación no tiene columna** (§2.b): decidir y escribirlo.
4. **El estado por nombre, no por id fijo**: `EstadosCitas` se siembra y los ids varían.
5. **El criterio 2 necesita el #51**: hacerlo antes o en paralelo.
6. **El endpoint tiene que devolver la cita** para que el criterio 5 se cumpla sin recargar.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #50`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y el trabajo real son **las transiciones** (§2.a) y **el motivo** (§2.b). Las dos son
decisiones, no código, y las dos se van a reusar en la fase entera.

Conviene hacerlo **junto con el #51** —la reprogramación no se puede terminar sin él— y anotar en el PR
la forma de las transiciones para que los tiquetes de diagnóstico y cotización la copien.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/50-estados-de-la-cita
# ... trabajo
git add -A && git commit -m "feat(api): estados de la cita con transiciones validadas (#50)"
git push -u origin feat/50-estados-de-la-cita
```
