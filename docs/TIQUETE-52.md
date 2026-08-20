# Arranque — #52 Consultar agenda de citas

> Documento de acción para el tiquete
> [#52 [CIT-07] Consultar agenda de citas](https://github.com/joseetg05/taller-mecanico/issues/52).
> Leer antes: `docs/TIQUETE-49.md` y `docs/TIQUETE-42.md`.
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `citas`.

---

## 1. Dónde encaja

Cierra el módulo de citas. Es el **quinto** tiquete de consulta del proyecto, pero el primero que pide
**una vista que no es una grilla**: un calendario. Ahí está la diferencia de puntaje con los anteriores
(2 puntos las grillas, 5 esta).

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Calendario **y** lista, con cliente, vehículo, servicio, mecánico, hora y estado | Por construir; **la vista de calendario es nueva** (§2.a) |
| 2 — Filtrar por rango de fechas, mecánico o estado, y que **ambas vistas** se actualicen | Por construir; **conviene filtrar en el servidor** (§2.b) |
| 3 — Diferenciar visualmente canceladas y cliente ausente | Por construir |
| 4 — Clic en una cita abre su detalle con las acciones **según permisos** | Por construir; el detalle es del #50 |
| 5 — `'No se pudo cargar la agenda, intente nuevamente.'` con reintento | Por construir; bloque ya escrito |
| 6 — `sp_Citas_Listar` | Por construir |
| 7 — Diseño | Por construir |

### a) El calendario: qué hay disponible

PrimeReact **no** trae un componente de calendario de eventos —su `Calendar` es un selector de fechas—
así que hay tres caminos:

- **Armar la vista con lo que ya hay**: una cuadrícula por día/semana con `DataTable` agrupado o un
  layout propio con `Card`. Sin dependencias nuevas, control total, más trabajo de maquetado.
- **Sumar una librería de calendario** (FullCalendar y similares). Rápido y vistoso, pero **agrega una
  dependencia** al proyecto, que hasta ahora se sostiene con PrimeReact y nada más. Eso merece una
  decisión explícita, no un `npm install` al pasar.
- **Interpretar "calendario" como agrupación por día**: una lista agrupada por fecha con las horas
  visibles. Cumple el espíritu —ver la ocupación de un vistazo— con el design system actual.

Recomendado: la tercera para cerrar el tiquete, dejando anotado que una vista de calendario completa es
un tiquete propio. Y si se elige la segunda, **decirlo en el PR** con el porqué: es la primera
dependencia de UI que se suma desde el arranque del proyecto.

### b) El criterio 2: filtros en el servidor, esta vez sí

En usuarios, roles, clientes y vehículos el filtrado quedó en el cliente porque las listas son chicas.
**Las citas son distintas**: crecen sin techo con el tiempo, y el criterio pide filtrar por **rango de
fechas**, que es exactamente el filtro que evita traerlas todas.

Así que acá conviene que `sp_Citas_Listar` reciba `@Desde`, `@Hasta`, `@EmpleadoID` y `@EstadoCitaID`
—todos opcionales— y que la pantalla los use. Es el patrón de `sp_Permisos_Listar` (#22), el único del
proyecto que ya filtra del lado del servidor.

Y ojo con lo que eso implica: **el buscador de texto libre, si se agrega, pierde el "sin acentos"
gratis** que da PrimeReact (lo aprendimos en el #42). El criterio 2 no pide búsqueda por texto, sólo los
tres filtros, así que no hace falta.

### c) El criterio 1 necesita texto resuelto

Cliente, vehículo, servicio y mecánico son cuatro llaves foráneas. El procedimiento tiene que devolver
**nombre del cliente, placa del vehículo, nombre del servicio y nombre del mecánico** ya resueltos —el
`JOIN` va en SQL— o la agenda se vuelve N+1 en cuanto se dibuje.

`Citas` tiene `ClienteID`, `VehiculoID`, `ServicioID`, `EmpleadoAsignadoID` y `EstadoCitaID`: cinco
`JOIN` en un procedimiento de lectura, que es más de lo que cualquier otro tiene hasta ahora.

### d) El criterio 4 y los permisos

Las acciones del detalle son del #50, pero **quién las ve es de acá**: el catálogo tiene
`citas/modificar` y `citas/cancelar` como claves separadas, así que el detalle puede mostrar
"Reprogramar" con una y "Cancelar" con otra. Es el mismo patrón de `soloLectura` de las pantallas
anteriores, con dos permisos en vez de uno.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/citas`, el sistema debe mostrar las citas en vista de calendario y también
   en lista, con cliente, vehículo, servicio, mecánico, hora y estado (CIT-07, RF-025).
2. Cuando filtra por rango de fechas, mecánico o estado, el sistema debe actualizar ambas vistas con el
   resultado.
3. Cuando una cita está cancelada o el cliente estuvo ausente, el sistema debe diferenciarla
   visualmente del resto.
4. Cuando el usuario hace clic sobre una cita, el sistema debe abrir su detalle con las acciones de
   estado disponibles según sus permisos.
5. Si la consulta falla, el sistema debe mostrar `'No se pudo cargar la agenda, intente nuevamente.'` y
   ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Citas_Listar`—, versionados en
   `sql/procedimientos/citas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Citas_Listar`** con los filtros opcionales de §2.b y los cinco `JOIN` de §2.c, ordenado por
  `FechaHora`.
- **`GET /citas`** con los filtros como query params, y `citas/consultar` como permiso.
- **La pantalla `/citas`**: las dos vistas (§2.a) alimentadas por **la misma consulta** —el criterio 2
  dice "ambas vistas", así que un solo estado y dos formas de dibujarlo—, el diferenciado visual del
  criterio 3 (un `Tag` con severidad, como el resto del proyecto), el detalle del criterio 4 y el bloque
  de error con reintento.
- **El módulo en `MODULOS`** de `data/permisos.ts`.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# hacen falta citas variadas: distintos días, mecánicos y estados
Q "SELECT c.CodigoCita, c.FechaHora, e.Nombre AS estado, emp.Nombre AS mecanico
   FROM Citas c JOIN EstadosCitas e ON e.EstadoCitaID=c.EstadoCitaID
   JOIN Empleados emp ON emp.EmpleadoID=c.EmpleadoAsignadoID ORDER BY c.FechaHora"

# criterio 1 y 6
curl -s -b $C $A/citas | python3 -m json.tool | head -25
Q "SELECT execution_count FROM sys.dm_exec_procedure_stats WHERE OBJECT_NAME(object_id)='sp_Citas_Listar'"

# criterio 2: los tres filtros, solos y combinados
curl -s -b $C "$A/citas?desde=2026-09-01&hasta=2026-09-30" | python3 -c 'import json,sys;print(len(json.load(sys.stdin)),"citas en septiembre")'
curl -s -b $C "$A/citas?empleadoId=2" | python3 -c 'import json,sys;print(len(json.load(sys.stdin)),"del mecanico 2")'
curl -s -b $C "$A/citas?estado=Cancelada" | python3 -c 'import json,sys;print(len(json.load(sys.stdin)),"canceladas")'
```

Checklist antes de pedir revisión:

- [x] Las dos vistas muestran los seis datos del criterio 1, con **texto** y no identificadores —
      verificado en la respuesta: `CIT-2026-0012 | Taller Hermanos S.A. | ABC123 | Cambio de aceite y
      filtro | Ana Solís | Programada`. Los cinco `JOIN` van en el procedimiento
- [x] Los tres filtros funcionan solos y combinados, y **las dos vistas se actualizan juntas** — los
      seis casos: sin filtros 14, rango de dos días 4, un solo día 4, mecánico 2004 → 8, mecánico 2005
      → 1, estado Reprogramada → 3, mecánico+estado → 2, rango+mecánico → 3. Las dos vistas leen del
      **mismo** array, así que no hay dos estados que sincronizar — el criterio 2 sale por
      construcción, no por código
- [~] Canceladas y "Cliente ausente" se distinguen a simple vista — la tarjeta del calendario va
      atenuada (`opacity: .65`, fondo gris) y con el código **tachado**; la fila de la lista va con
      `rowClassName` gris. No alcanzaba con el color del tag: el criterio pide diferenciar **la cita**,
      y en una agenda de veinte bloques un tag rojo entre otros se pierde. **No se vio en el navegador**
- [~] Clic en una cita abre su detalle; sin `citas/modificar` no aparece Reprogramar; sin
      `citas/cancelar` no aparece Cancelar — el detalle está y las acciones se ocultan sin
      `citas/cancelar`, con un aviso que lo dice. **Un matiz:** el endpoint de estado del #50 pide
      **una sola clave** (`citas/cancelar`) para los seis estados, así que la pantalla no puede
      separar Reprogramar de Cancelar sin mentir sobre lo que la API permite. Está anotado en `DUDAS`
      §50.d y §52.c. No ejercitado en el navegador
- [~] 5xx → `'No se pudo cargar la agenda, intente nuevamente.'` con reintento que funciona — el
      literal es propio de la agenda (distinto del de la lista simple) y el bloque con reintento es el
      del #42. **No se forzó un 5xx**
- [x] Sin N+1: una lectura por consulta, no una por cita — `sp_Citas_Listar` con
      `execution_count = 14` para 14 peticiones, no 14 por fila. Los cinco `JOIN` van en la consulta
- [x] Sin `citas/consultar`: sin menú y `GET` 403 — verificado en el #49 con `qa_operador`
- [x] Queda escrito qué se decidió sobre la vista de calendario (§2.a) y, si se sumó una dependencia,
      por qué — **no se sumó ninguna dependencia**. Se eligió la tercera salida de §2.a: agrupación por
      día con PrimeReact. El porqué está en el encabezado de `AgendaDeCitas.tsx`, en `DUDAS` §52.a y en
      el PR
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — `citasLocal.listar` aplica
      los mismos filtros con el mismo rango cerrado-abierto. 76 tablas, tsc y lint limpios. No
      ejercitado

---

## 6. Trampas

1. **PrimeReact no tiene calendario de eventos**: decidir el camino de §2.a antes de maquetar, y no
   sumar una dependencia sin decirlo.
2. **Acá sí conviene filtrar en el servidor**: las citas crecen sin techo y el criterio pide rango de
   fechas.
3. **Cinco `JOIN`**: el procedimiento devuelve texto o la agenda se vuelve N+1.
4. **Una sola consulta para las dos vistas**: si cada una pide lo suyo, los filtros se desincronizan.
5. **Los dos permisos del detalle** (`modificar` y `cancelar`) son distintos.
6. **Los procedimientos se aplican a mano.**
7. **En el PR usar `Closes #52`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y la diferencia con las otras pantallas de consulta es **la vista de calendario**: es todo
el sobrecosto. Si se resuelve como agrupación por día con el design system actual, el tiquete se parece
a los anteriores; si se suma una librería, hay que sumarle la decisión y la integración.

Y una nota: este tiquete y el #50 comparten el detalle de la cita. Conviene que **uno de los dos lo
construya y el otro lo use**, decidido de antemano, para no escribirlo dos veces.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/52-agenda-de-citas
# ... trabajo
git add -A && git commit -m "feat(api): agenda de citas con filtros por procedimiento (#52)"
git push -u origin feat/52-agenda-de-citas
```
