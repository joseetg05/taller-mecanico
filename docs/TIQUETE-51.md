# Arranque — #51 Validar disponibilidad del mecánico

> Documento de acción para el tiquete
> [#51 [CIT-06] Validar disponibilidad del mecánico](https://github.com/joseetg05/taller-mecanico/issues/51).
> Leer antes: `docs/TIQUETE-49.md` y `docs/TIQUETE-50.md`: este tiquete es la validación que **los dos
> disparan**.
> Estimación del tablero: 5 puntos, prioridad **alta**, labels `backend`, `citas`.
> **Sin label `frontend`**: es un tiquete de API, y su criterio 4 explica por qué.

---

## 1. Dónde encaja

Es el tiquete con más contenido de reglas de toda la fase y el único de citas con prioridad **alta**.
Los otros tres (#49, #50, #52) pueden existir sin él, pero **quedan incompletos**: el alta y la
reprogramación tienen que llamarlo.

Conviene hacerlo **junto con el #49/#50**, no después.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Validar solapamiento por mecánico, fecha, hora y duración | Por construir; **la duración puede ser nula** (§2.a) |
| 2 — `'El mecánico ya tiene una cita asignada en ese horario.'` **e indicar con cuál choca** | Por construir; el "con cuál" cambia la firma (§2.b) |
| 3 — Cancelada y Cliente ausente no ocupan | Por construir; **depende de los nombres del catálogo** (§2.c) |
| 4 — La validación en el servidor, no sólo en el navegador | **Es la razón de ser del tiquete** (§2.d) |
| 5 — Sin tabla de espacios: la validación cubre sólo el mecánico | **El issue ya lo reconoce**; verificado: no existe esa tabla |
| 6 — `sp_Citas_ValidarDisponibilidad` | Por construir |
| 7 — Diseño | No aplica |

### a) El solapamiento y el problema de la duración

Una cita ocupa `[FechaHora, FechaHora + DuracionEstimadaMin)`. Dos citas del mismo mecánico se solapan
si `inicioA < finB AND inicioB < finA` — la comparación clásica, y **hay que cuidar los bordes**: una
cita que termina 10:00 y otra que empieza 10:00 **no** se solapan.

El problema: **`DuracionEstimadaMin` admite nulos**. Si es nula no hay rango que comparar y la
validación no puede decidir. Tres salidas:

- **Duración obligatoria** en la API (lo que el #49 recomienda), y acá se asume que siempre viene.
- **Un valor por defecto** en el procedimiento (`ISNULL(DuracionEstimadaMin, 60)`), documentado.
- Tratar las citas sin duración como "ocupan sólo su instante", que en la práctica es no validarlas.

Recomendado: las dos primeras juntas — obligatoria en el DTO **y** `ISNULL` en el procedimiento, porque
las filas viejas o cargadas a mano pueden tener nulos.

### b) "Indicar con cuál choca" cambia la forma del procedimiento

El criterio 2 no pide sólo un sí/no: pide **cuál es la cita en conflicto**. Así que
`sp_Citas_ValidarDisponibilidad` no devuelve un bit, devuelve **las citas que se solapan** —código,
fecha y hora— y la API decide si hay conflicto por la cantidad de filas.

Eso también resuelve el mensaje: `'El mecánico ya tiene una cita asignada en ese horario.'` más el
detalle de la cita que choca. Ojo: el criterio pide ese literal exacto, así que el detalle va **además**,
no en lugar de.

Y la firma necesita un parámetro más de lo obvio: `@CitaID` a excluir. Al **reprogramar**, la propia
cita está en la base y se solaparía consigo misma; hay que excluirla. Es el mismo patrón que "excluir
al propio registro" de las validaciones de unicidad (#32, #40, #44).

### c) El criterio 3 y los nombres de los estados

"Cancelada" y "Cliente ausente" no ocupan. Eso implica que el procedimiento tiene que saber **qué
estados no cuentan**, y los ids vienen de un catálogo que el #49 siembra: **comparar por nombre**, no
por id fijo.

Y una pregunta que el issue no responde: **¿"Reprogramada" ocupa?** Una cita reprogramada, en rigor,
ya no va a ocurrir en su horario viejo… pero su fila conserva la fecha vieja o la nueva según cómo lo
implemente el #50. Hay que decidirlo con el #50 en la mano y escribirlo: si el #50 actualiza la fecha
al reprogramar, entonces "Reprogramada" **sí** ocupa (su horario es el nuevo); si crea otra cita,
entonces la vieja no debería ocupar.

### d) El criterio 4 es la razón del tiquete

*"…debe hacerse en el servidor y no solo en el navegador, para que no pueda evadirse llamando
directamente a la API"*. El enunciado está diciendo explícitamente lo que este proyecto ya aprendió
tres veces: en el #33 (desactivarse a uno mismo), en el #36 (el rol propio) y en el #43 (esconder una
pestaña no protege el dato).

O sea que la prueba de aceptación de este tiquete **es un `curl`**, no un clic. Y conviene que el
front también valide —para avisar antes de guardar— pero sabiendo que eso es comodidad, no la regla.

### e) Lo que no se puede hacer, y está bien

El criterio 5 reconoce que **no hay tabla de espacios ni áreas de trabajo**. Lo verifiqué: no existe.
Así que la validación por espacio queda pendiente y **el propio issue lo documenta**, que es la forma
correcta de cerrar un criterio que la base no permite. Vale repetirlo en el PR.

---

## 3. Criterios de aceptación

1. Cuando se guarda o reprograma una cita, el sistema debe validar que el mecánico asignado no tenga
   otra cita activa cuyo rango de fecha, hora y duración estimada se solape (CIT-06, RF-024).
2. Cuando existe un solapamiento, el sistema debe mostrar
   `'El mecánico ya tiene una cita asignada en ese horario.'` e indicar con cuál choca, sin guardar.
3. Cuando la cita en conflicto está en estado `'Cancelada'` o `'Cliente ausente'`, el sistema no debe
   considerarla ocupada y debe permitir la asignación.
4. Cuando la validación se ejecuta, debe hacerse en el servidor y no solo en el navegador, para que no
   pueda evadirse llamando directamente a la API (RNF-010).
5. El schema actual no tiene una tabla de espacios o áreas de trabajo, por lo que esta validación cubre
   únicamente el mecánico; la validación por espacio queda documentada como pendiente hasta que exista
   esa tabla.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Citas_ValidarDisponibilidad`—, versionados en
   `sql/procedimientos/citas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_Citas_ValidarDisponibilidad @EmpleadoID, @FechaHora, @DuracionMin, @CitaID = NULL`**: devuelve
  las citas que se solapan (§2.b), excluyendo los estados de §2.c y la propia cita.
- **La llamada desde el alta (#49) y desde la reprogramación (#50)**, del lado del servidor.
- **El error de negocio** con el literal del criterio 2 más el detalle, traducido por `ejecutar()` como
  el resto de los códigos del módulo.
- **Opcional pero recomendado**: un endpoint de consulta —`GET /citas/disponibilidad?...`— para que el
  diálogo pueda avisar **antes** de guardar. Es comodidad; la regla sigue siendo del servidor.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# 1. una cita de 9:00 a 10:00 con el mecánico 2
curl -s -b $C -X POST $A/citas -H 'Content-Type: application/json' \
  -d '{"clienteId":1,"vehiculoId":1,"servicioId":1,"empleadoAsignadoId":2,"fechaHora":"2026-09-10T09:00:00","duracionEstimadaMin":60}'

# 2. solapamientos que DEBEN rechazarse
for h in 09:00 09:30 08:45; do
  curl -s -b $C -X POST $A/citas -H 'Content-Type: application/json' \
    -d "{\"clienteId\":1,\"vehiculoId\":1,\"servicioId\":1,\"empleadoAsignadoId\":2,\"fechaHora\":\"2026-09-10T$h:00\",\"duracionEstimadaMin\":60}"
done

# 3. bordes que NO se solapan
curl -s -b $C -X POST $A/citas -H 'Content-Type: application/json' \
  -d '{"clienteId":1,"vehiculoId":1,"servicioId":1,"empleadoAsignadoId":2,"fechaHora":"2026-09-10T10:00:00","duracionEstimadaMin":60}'

# 4. otro mecánico en el mismo horario: permitido
curl -s -b $C -X POST $A/citas -H 'Content-Type: application/json' \
  -d '{"clienteId":1,"vehiculoId":1,"servicioId":1,"empleadoAsignadoId":3,"fechaHora":"2026-09-10T09:00:00","duracionEstimadaMin":60}'

# 5. criterio 3: cancelar la primera y volver a intentar el horario
curl -s -b $C -X PATCH $A/citas/<id>/estado -H 'Content-Type: application/json' -d '{"estado":"Cancelada","motivo":"prueba"}'
curl -s -b $C -X POST $A/citas -H 'Content-Type: application/json' \
  -d '{"clienteId":1,"vehiculoId":1,"servicioId":1,"empleadoAsignadoId":2,"fechaHora":"2026-09-10T09:00:00","duracionEstimadaMin":60}'

# 6. criterio 4: todo lo anterior es curl. Si pasa por curl, pasa.
```

Checklist antes de pedir revisión:

- [x] Dos citas del mismo mecánico que se solapan → `'El mecánico ya tiene una cita asignada en ese
      horario.'` **y el detalle de con cuál choca**, sin guardar — 409 con el literal exacto primero y
      completo, y después `'Choca con CIT-2026-0008 (Taller Hermanos S.A., ABC123) del 02/11/2026 de
      09:00 a 10:00.'`
- [x] Solapamiento parcial (empieza dentro de la otra) también se rechaza — los cuatro casos: 09:30
      dentro de 09:00–10:00, 08:30–09:30 por delante, 09:00 exactamente encima, y 08:00 con 120 min
      que **envuelve** a la otra
- [x] **Bordes exactos no se solapan**: una termina 10:00 y otra empieza 10:00 se permite — verificado
      en los dos sentidos: 08:00–09:00 pegada al inicio → **disponible** y el alta devolvió 201
- [x] Otro mecánico en el mismo horario se permite — mecánico 2005 a las 09:30 del 02/11 → 201
- [x] Una cita **Cancelada** o **Cliente ausente** no bloquea el horario — puse `CIT-2026-0008` en cada
      uno de los dos estados y desapareció de la lista de conflictos las dos veces. La comparación es
      **por nombre**, no por id: los ids dependen de en qué orden se sembró el catálogo
- [x] Queda decidido y escrito si **Reprogramada** ocupa (§2.c) — **sí ocupa**, y la razón está medida:
      el #50 mueve `FechaHora` en la misma fila, así que una cita reprogramada está en su horario
      **nuevo** y ese horario está ocupado de verdad. Verificado. Escrito en el procedimiento y en
      `DUDAS` §51.b
- [x] **Reprogramar una cita no choca consigo misma** (`@CitaID` excluida) — reprogramar
      `CIT-2026-0009` a su propia hora: 200
- [x] La validación se dispara en el alta **y** en la reprogramación — el #49 había dejado el alta sin
      ella (era de este tiquete); se agregó a `sp_Citas_Insertar`. Las dos verificadas por `curl`: 409
- [x] Todo se verificó por `curl` (criterio 4) — **todo**: la consulta, el alta y la reprogramación. La
      regla vive en el procedimiento, así que no llamar al endpoint de disponibilidad no evade nada
- [x] Una cita con duración nula no rompe la validación (§2.a) — puse `DuracionEstimadaMin = NULL` en
      una cita a mano y la validación siguió funcionando: el `ISNULL(..., 60)` le asigna una hora y el
      conflicto se detectó. Las dos salidas que §2.a recomendaba juntas están: obligatoria en el DTO
      (#49) **y** `ISNULL` en el procedimiento, para las filas viejas
- [x] Queda escrito lo del criterio 5 (sin tabla de espacios) — verificado que no existe, escrito en el
      encabezado del procedimiento, y **dicho en la pantalla**: el aviso de disponibilidad aclara que
      se valida sólo la agenda del mecánico
- [x] `sys.tables` en **76**; `tsc` y `lint` limpios — y los siete `sp_Citas_*` con
      `execution_count > 0`

---

## 6. Trampas

1. **Los bordes**: 10:00–11:00 y 09:00–10:00 no se solapan. Es el error clásico de esta validación.
2. **Excluir la propia cita** al reprogramar, o se choca consigo misma.
3. **`DuracionEstimadaMin` nula** deja la validación sin rango (§2.a).
4. **Los estados por nombre**, no por id: el catálogo lo siembra el #49.
5. **"Reprogramada" es una pregunta abierta** (§2.c): decidirla junto con el #50.
6. **La prueba es un `curl`**, no un clic: el criterio 4 lo dice explícitamente.
7. **El literal del criterio 2 va exacto**, y el detalle se agrega, no lo reemplaza.
8. **Los procedimientos se aplican a mano.**
9. **En el PR usar `Closes #51`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos y prioridad alta bien puestas: es la única regla de negocio dura del módulo. Poco código,
mucho cuidado en los bordes.

Conviene hacerlo **con el #49 y el #50**, porque los tres se cruzan: el alta llama a la validación, la
reprogramación también, y la pregunta de §2.c sólo se puede responder sabiendo cómo el #50 implementa
la reprogramación.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/51-disponibilidad-del-mecanico
# ... trabajo
git add -A && git commit -m "feat(api): validar disponibilidad del mecanico al agendar (#51)"
git push -u origin feat/51-disponibilidad-del-mecanico
```
