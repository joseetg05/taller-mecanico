# Arranque — #49 Registrar cita

> Documento de acción para el tiquete
> [#49 [CIT-01] Registrar cita](https://github.com/joseetg05/taller-mecanico/issues/49).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/TIQUETE-44.md` (el molde de alta con desplegables
> dependientes) y **`docs/TIQUETE-51.md`**, porque la validación de disponibilidad se dispara acá.
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `citas`.

---

## 1. Dónde encaja

```
Fase 3 — Recepción, diagnóstico y cotización
#49 Registrar cita (CIT-01)          ← este
#50 Estados de la cita   #51 Disponibilidad del mecánico   #52 Agenda
```

Depende de clientes (#40) y vehículos (#44). Y **su criterio 4 y el #51 se cruzan**: la cita nace en
un estado que hay que sembrar y con un mecánico cuya disponibilidad hay que validar.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Pedir cliente, vehículo, fecha y hora, servicio, mecánico, duración, estado y observaciones | Por construir; **tres de esos son catálogos vacíos** (§2.b) |
| 2 — Limitar vehículos al cliente elegido | Por construir; **el #46 puede dejarlo servido** (§2.c) |
| 3 — `'Debe completar los campos obligatorios.'` | Por construir |
| 4 — Estado `'Programada'` y **código consecutivo único** | Por construir; `CodigoCita` existe pero **nadie lo genera** (§2.a) |
| 5 — `'No se pudo registrar la cita, intente nuevamente.'` conservando datos | Por construir |
| 6 — `sp_Citas_Insertar` en `sql/procedimientos/citas.sql` | Archivo nuevo |
| 7 — Diseño | Por construir |

### a) El código consecutivo (RF-074) es nuevo en el proyecto

`Citas.CodigoCita` es `varchar NOT NULL`, y **es la primera vez que el proyecto necesita un
consecutivo legible**. Hasta ahora todo se identificaba por `IDENTITY`. Y no es sólo de este tiquete:
`OrdenesTrabajo.CodigoOrdenTrabajo`, `Facturas.CodigoFactura` y `Cotizacion` tienen lo mismo, así que
**lo que se decida acá se repite cinco veces**.

Lo importante: **generarlo en el procedimiento, no en la API**. Dos peticiones simultáneas que lean el
último código y sumen uno en JavaScript producen el mismo número; dentro del procedimiento, con la
tabla bloqueada por la transacción, no. El molde de "una operación, una transacción" ya está en
`sp_Usuarios_Insertar`.

Y hay un dato del esquema que ayuda: `ConfiguracionesGenerales.FormatoCodigos` existe. Vale mirarlo
antes de inventar un formato: quizá el enunciado espera algo como `CIT-2026-0001`.

### b) Tres catálogos vacíos bloquean el alta

Medido:

```
EstadosCitas   0 filas     ← y el criterio 4 exige el estado 'Programada'
Servicios      0 filas     ← ServicioID es NOT NULL
Empleados      1 fila, ninguno con Especialidad   ← EmpleadoAsignadoID es NOT NULL
```

O sea que **hoy no se puede insertar ni una cita**: falta el estado, falta el servicio y no hay
mecánicos. Es el mismo bloqueo que el #44 tiene con los catálogos de vehículos, y las salidas son las
mismas: sembrar acá, o adelantar quien corresponda.

- **`EstadosCitas`**: los seis estados que el #50 enumera —Programada, Confirmada, Atendida,
  Cancelada, Reprogramada, Cliente ausente—. **Este tiquete debería sembrarlos**, porque su criterio 4
  nombra uno de ellos. Sin pisar lo existente, patrón del #35.
- **`Servicios`**: es un catálogo de negocio (con precio, probablemente) y **no tiene tiquete en esta
  fase**. Hay que sembrar unos pocos para poder trabajar y anotar que su administración es de otra
  fase.
- **Mecánicos**: `Empleados` sólo tiene al Administrador. Hace falta sembrar dos o tres con
  `Especialidad`, que además son los que el #51 necesita para probar solapamientos.

### c) El criterio 2 puede salir gratis

"Limitar los vehículos a los del cliente" es exactamente el filtro que el #46 dejó en
`sp_Vehiculos_Listar @ClienteID`. Si ese tiquete está hecho, acá es llamar al endpoint con el cliente
elegido; si no, hay que resolverlo igual —y conviene hacerlo del mismo modo para no tener dos formas.

Y como siempre: **sólo vehículos activos**, más el ya asignado al editar (#45).

### d) La duración y el #51

`DuracionEstimadaMin` **admite nulos**, pero el #51 la necesita para calcular solapamientos. Hay que
decidir qué significa `NULL`:

- una duración por defecto (¿60 minutos?), que el #51 usa como ventana;
- o hacerla obligatoria en el DTO aunque la columna admita nulos.

Recomendado: **obligatoria en la API con un valor por defecto en el diálogo**. Si es nula, el #51 no
puede validar nada y su criterio 1 queda a medias sin que se note.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre el diálogo de alta, el sistema debe pedir cliente, vehículo, fecha y hora,
   servicio solicitado, mecánico o área asignada, duración estimada, estado y observaciones (CIT-01,
   RF-023).
2. Cuando selecciona el cliente, el sistema debe limitar el desplegable de vehículos a los de ese
   cliente (regla de negocio 2).
3. Cuando intenta guardar sin cliente, vehículo, fecha y hora o servicio, el sistema debe mostrar
   `'Debe completar los campos obligatorios.'` y no guardar.
4. Cuando guarda con datos válidos, el sistema debe crear la cita en estado `'Programada'` con su
   código consecutivo único y mostrar `'Cita registrada correctamente.'` (RF-074).
5. Si el guardado falla, el sistema debe mostrar `'No se pudo registrar la cita, intente nuevamente.'`
   y conservar los datos ingresados.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Citas_Insertar`—, versionados en
   `sql/procedimientos/citas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **La semilla de §2.b**: estados de cita, algunos servicios y dos o tres mecánicos.
- **`sql/procedimientos/citas.sql`** con `sp_Citas_Insertar`: genera el `CodigoCita` dentro de la
  transacción (§2.a), fija el estado `'Programada'` buscándolo por nombre —no por id fijo, que puede
  cambiar entre bases—, valida las cinco FK y **que el vehículo pertenezca al cliente** (regla de
  negocio 2, que en el alta también aplica: nada impide mandar un vehículo de otro cliente por `curl`).
- **La llamada a la validación del #51**, si ese tiquete ya existe; si no, dejar el punto de extensión
  marcado.
- **API y front** con el molde de siempre, el desplegable dependiente de §2.c y la duración de §2.d.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# 0. los catálogos (§2.b)
Q "SELECT (SELECT COUNT(*) FROM EstadosCitas) AS estados, (SELECT COUNT(*) FROM Servicios) AS servicios,
          (SELECT COUNT(*) FROM Empleados WHERE Especialidad IS NOT NULL) AS mecanicos"

# criterio 4: dos altas seguidas tienen que dar códigos distintos y consecutivos
curl -s -b $C -X POST $A/citas -H 'Content-Type: application/json' \
  -d '{"clienteId":1,"vehiculoId":1,"servicioId":1,"empleadoAsignadoId":2,"fechaHora":"2026-09-01T09:00:00","duracionEstimadaMin":60}'
curl -s -b $C -X POST $A/citas -H 'Content-Type: application/json' \
  -d '{"clienteId":1,"vehiculoId":1,"servicioId":1,"empleadoAsignadoId":2,"fechaHora":"2026-09-01T14:00:00","duracionEstimadaMin":60}'
Q "SELECT CodigoCita, EstadoCitaID FROM Citas ORDER BY CitaID"

# regla de negocio 2: un vehículo que no es del cliente
curl -s -b $C -X POST $A/citas -H 'Content-Type: application/json' \
  -d '{"clienteId":1,"vehiculoId":<de otro cliente>,"servicioId":1,"empleadoAsignadoId":2,"fechaHora":"2026-09-02T09:00:00","duracionEstimadaMin":60}'
```

Checklist antes de pedir revisión:

- [x] Los estados de cita, los servicios y los mecánicos existen (§2.b) — sembrados por
      `sp_Citas_SembrarEstados` (los **seis** del #50, no sólo el que este tiquete necesita) y
      `sp_Citas_SembrarServiciosYMecanicos` (6 servicios, 3 mecánicos **con especialidad**, más el
      impuesto y las categorías que `Servicios` arrastra). Las dos son idempotentes: correrlas dos
      veces dio los mismos números
- [x] Alta válida → `'Cita registrada correctamente.'`, estado **Programada** y **código único** —
      201 con `codigo: 'CIT-2026-0005'`, `estado: 'Programada'`. Ni el código ni el estado viajan en
      el DTO: mandarlos responde 400 `'property estadoCitaId should not exist'`
- [x] Dos altas seguidas no repiten el código (probar dos peticiones casi simultáneas) — **seis
      peticiones en paralelo** dieron `0006` a `0011`, seis códigos distintos y sin huecos. En la
      base: `total=12 distintos=12`. Es el `WITH (UPDLOCK, HOLDLOCK)` dentro de la transacción; sin
      el candado las seis habrían leído el mismo máximo
- [~] El desplegable de vehículos muestra **sólo los del cliente elegido**, y sólo activos — se pide
      con `GET /vehiculos?clienteId=` (el filtro que el #46 dejó servido) y se filtra por `activo`;
      cambiar de cliente limpia el vehículo elegido. **El desplegable no se probó en el navegador**
- [x] La API rechaza un vehículo que no pertenece al cliente, aunque venga por `curl` — 400 `'El
      vehículo seleccionado no pertenece al cliente elegido.'` **Ninguna llave foránea lo impone**:
      las dos columnas son válidas por separado, igual que el par marca/modelo del #44
- [x] Sin cliente, vehículo, fecha u hora, o servicio → `'Debe completar los campos obligatorios.'` —
      el literal exacto, con `message:` explícito en el DTO (la lección del #44). Con el cuerpo vacío
      son seis avisos y `pedir()` los deduplica
- [~] 5xx → `'No se pudo registrar la cita, intente nuevamente.'` con el diálogo abierto — el literal
      está separado del de la carga y el diálogo no se cierra en el `catch`; **no se forzó un 5xx**
- [x] Sin `citas/registrar`: sin botón y `POST` 403 — `qa_operador`: POST **403**, GET **403** (no
      tiene ninguna clave de `citas`). Las cuatro claves `citas/*` **ya existían** en el catálogo
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — `citasLocal` replica los
      cinco obligatorios, el cliente y el vehículo activos, la regla de negocio 2, **y el consecutivo
      con la misma regla** (contador por año). 76 tablas, tsc y lint limpios. No ejercitado

---

## 6. Trampas

1. **El código consecutivo se genera en el procedimiento**, no en la API: dos peticiones simultáneas
   producirían el mismo. Y lo que se decida acá se repite en órdenes, cotizaciones y facturas.
2. **Mirar `ConfiguracionesGenerales.FormatoCodigos`** antes de inventar un formato.
3. **Tres catálogos vacíos** bloquean el alta: estados, servicios y mecánicos.
4. **El estado se busca por nombre**, no por id fijo: `EstadosCitas` se siembra y los ids pueden
   diferir entre bases.
5. **La regla de negocio 2 también en la API**: limitar el desplegable es UX; un `curl` manda el
   vehículo que quiera.
6. **`DuracionEstimadaMin` nula deja al #51 sin nada que validar** (§2.d).
7. **Los procedimientos se aplican a mano**; el archivo es nuevo.
8. **En el PR usar `Closes #49`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos honestos: nueve campos, un desplegable dependiente, un consecutivo nuevo y tres catálogos
que sembrar. **El consecutivo es la decisión con más alcance** —se repite en cuatro tablas más— así que
vale resolverlo bien y dejarlo reutilizable.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/49-registrar-cita
# ... trabajo
git add -A && git commit -m "feat(api): alta de citas con codigo consecutivo (#49)"
git push -u origin feat/49-registrar-cita
```
