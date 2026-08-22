# Arranque — #69 Registrar actividad y horas del empleado

> Documento de acción para el tiquete
> [#69 [ORD-06]](https://github.com/joseetg05/taller-mecanico/issues/69).
> Leer antes: `docs/TIQUETE-67.md` (que llena la primera mitad de la misma tabla) y
> `docs/TIQUETE-68.md` (§2.e: el total de la orden).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `ordenes`,
> `empleados`.

---

## 1. Dónde encaja

Es la **segunda mitad de `EmpleadosXOrdenTrabajo`**: el #67 pone quién trabaja en la orden, éste pone
qué hizo y cuántas horas. Y es el primer tiquete donde **el Mecánico escribe sobre su propio trabajo**,
lo que trae una regla que no habíamos tenido: sólo puede hacerlo en las órdenes que tiene asignadas.

---

## 2. Punto de partida

La tabla ya existe completa —el #67 usa sus tres primeras columnas y este tiquete las otras siete—:

```
EmpleadosXOrdenTrabajo  EmpleadoXOrdenTrabajoID, OrdenTrabajoID, EmpleadoID,
                        ActividadRealizada varchar(200) NULL,
                        FechaInicio datetime2 NULL, FechaFin datetime2 NULL,
                        HorasTrabajadas decimal NULL, CostoHora decimal NULL,
                        EstadoActividad varchar(20) NULL, Observaciones varchar(300) NULL
```

| Criterio | Estado |
|---|---|
| 1 — Los siete campos de la actividad | **Todas las columnas existen** — por una vez, nada falta |
| 2 — Fin anterior al inicio | Por construir; validación de aplicación |
| 3 — Horas menores o iguales a cero | Por construir |
| 4 — Sumar el costo al total de la orden | **El total se calcula, no se guarda** (§2.b) |
| 5 — Rechazar si no está asignado | Por construir; **es la parte interesante** (§2.c) |
| 6 — Un procedimiento | Por construir |

### a) Una fila por asignación, no por actividad

El detalle que decide el diseño: la tabla **no tiene una columna que distinga dos actividades del
mismo empleado en la misma orden**. La clave es `EmpleadoXOrdenTrabajoID`, así que técnicamente podrían
existir dos filas del mismo par (empleado, orden) — pero entonces el #67 mostraría el mecánico dos
veces en la lista de asignados.

Dos lecturas:

| Lectura | Consecuencia |
|---|---|
| **(a) una fila por asignación**: registrar actividad **actualiza** la fila del #67 | Un mecánico tiene *una* actividad por orden. Simple y consistente con el #67 |
| **(b) una fila por actividad**: registrar **inserta** | Permite varias jornadas, pero el #67 tiene que agrupar para no duplicar al mecánico |

→ **Recomendación: (a)**, que es lo que el esquema sugiere —la asignación y la actividad viven en la
misma fila— y lo que mantiene coherente al #67. Si el negocio necesita varias jornadas por mecánico,
eso pide una tabla de detalle y es una petición de esquema.

**Decilo en el PR**, porque un revisor que espere (b) va a ver un `UPDATE` donde esperaba un `INSERT`.

### b) El criterio 4 no suma en ningún lado: el total se calcula

*"debe sumar su costo de mano de obra al total de la orden"*. **`OrdenesTrabajo` no tiene columna de
total** (§2.e del #68, y lo encontró el #43).

→ El costo de la mano de obra —`HorasTrabajadas × CostoHora`— entra en **la fórmula del total**, que
vive en la lectura. No hay nada que sumar ni ningún `UPDATE` de cabecera.

**Y esto cambia el total que hoy devuelven tres pantallas.** Antes de este tiquete, el «Total del
trabajo» del #43 y del #47 sumaba servicios + repuestos. Con la mano de obra adentro, esos números
suben. → **Actualizá las tres fórmulas en el mismo tiquete**, o dos pantallas van a mostrar totales
distintos para la misma orden:

```
sp_OrdenesTrabajo_Listar / _Obtener        (este módulo)
sp_Clientes_ListarReparaciones             (#43)
sp_Vehiculos_ListarHistorial               (#47)
```

Es exactamente el tipo de cosa que se descubre tarde: el #43 verificó su total con un `curl` y quedó
correcto **para el detalle que existía entonces**.

### c) El criterio 5 es la primera autorización «por pertenencia»

*"Cuando el Mecánico intenta registrar actividad en una orden a la que no está asignado"*. Hasta acá
todos los permisos del proyecto eran **por capacidad** (`tiene la clave o no`). Éste es distinto:
depende de **quién es el usuario respecto del registro**.

Dos cosas que hay que resolver:

1. **De `UsuarioID` a `EmpleadoID`.** La sesión trae el usuario; la asignación está por empleado. El
   puente es `Usuarios.EmpleadoID`, que existe — y **no tiene índice único**, medido, así que dos
   usuarios podrían apuntar al mismo empleado. El #73 se topa con lo mismo por el otro lado.
2. **¿Vale para todos o sólo para el Mecánico?** El criterio nombra al Mecánico. Un Supervisor que
   corrige las horas de alguien más **no debería** quedar bloqueado.
   → **Recomendación:** la regla aplica **salvo que el usuario tenga `ordenes/aprobar`** (que es la
   clave de supervisión que ya existe y ya está asignada a Administrador y Supervisor). Así el
   criterio se cumple sin encerrar a quien supervisa.

Y como siempre: **la regla va en el procedimiento**, no sólo en la pantalla. Un `curl` con la cookie de
un mecánico tiene que recibir el rechazo.

### d) `EstadoActividad` es texto libre

`varchar(20) NULL`, sin CHECK y sin catálogo. El criterio 1 lo pide como campo pero no dice qué
valores.

→ Definí la lista **en un solo lugar** (`mensajes.ts` en la API, `data/ordenes.ts` en el front) y
validala en el DTO, igual que hizo el #65 con `Prioridad`. Propuesta: `Pendiente`, `En proceso`,
`Finalizada`. Y `varchar(20)` **es el tope real**: el DTO no puede admitir más (es el defecto que el
#53 pagó tres veces).

---

## 3. Criterios de aceptación

1. Cuando el Mecánico registra su actividad, el sistema debe pedir actividad realizada, fecha de
   inicio, fecha de finalización, cantidad de horas trabajadas, costo de la hora, estado de la
   actividad y observaciones (ORD-06, RF-037).
2. Cuando la fecha de finalización es anterior a la de inicio, el sistema debe mostrar
   `'La fecha de finalización no puede ser anterior a la de inicio.'` y no guardar.
3. Cuando las horas trabajadas son cero o negativas, el sistema debe mostrar
   `'Las horas trabajadas deben ser mayores a cero.'` y no guardar.
4. Cuando se guarda la actividad, el sistema debe sumar su costo de mano de obra al total de la orden
   y mostrar `'Actividad registrada correctamente.'`
5. Cuando el Mecánico intenta registrar actividad en una orden a la que no está asignado, el sistema
   debe rechazarlo con `'No está asignado a esta orden de trabajo.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_EmpleadosXOrdenTrabajo_RegistrarActividad`—,
   versionados en `sql/procedimientos/ordenes.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_EmpleadosXOrdenTrabajo_RegistrarActividad`**: valida la pertenencia (§2.c), las dos fechas y
  las horas, y **actualiza** la fila de la asignación (§2.a).
- **`POST /ordenes/:id/actividad`** con `@RequierePermiso('ordenes/registrar')` — la pertenencia es
  una regla aparte del permiso.
- **Las tres fórmulas del total actualizadas** (§2.b), en el mismo tiquete.
- **Front**: la sección de actividad en el detalle, con las validaciones espejo y el costo por hora
  precargado si el empleado tiene uno de referencia (no hay columna para eso en `Empleados`: hoy se
  escribe a mano; decilo).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 2 y 3
curl -s -b $C -X POST $A/ordenes/<id>/actividad -H 'Content-Type: application/json' \
  -d '{"empleadoId":2003,"actividadRealizada":"Cambio de pastillas","fechaInicio":"2026-09-02T14:00:00Z","fechaFin":"2026-09-01T14:00:00Z","horasTrabajadas":3,"costoHora":8000}'
curl -s -b $C -X POST $A/ordenes/<id>/actividad -H 'Content-Type: application/json' \
  -d '{"empleadoId":2003,"actividadRealizada":"x","horasTrabajadas":0,"costoHora":8000}'

# criterio 1 y 4: el total sube por la mano de obra
curl -s -b $C $A/ordenes/<id> | python3 -c 'import json,sys;print("antes:",json.load(sys.stdin)["total"])'
curl -s -b $C -X POST $A/ordenes/<id>/actividad -H 'Content-Type: application/json' \
  -d '{"empleadoId":2003,"actividadRealizada":"Cambio de pastillas","fechaInicio":"2026-09-01T14:00:00Z","fechaFin":"2026-09-01T17:00:00Z","horasTrabajadas":3,"costoHora":8000,"estadoActividad":"Finalizada"}'
curl -s -b $C $A/ordenes/<id> | python3 -c 'import json,sys;print("despues:",json.load(sys.stdin)["total"])'   # +24000

# y el mismo número en las otras dos pantallas (§2.b)
curl -s -b $C $A/clientes/<cliente>/reparaciones
curl -s -b $C $A/vehiculos/<vehiculo>/historial

# criterio 5: un mecánico que no está asignado
Q "SELECT u.UsuarioID, u.NombreUsuario, u.EmpleadoID FROM Usuarios u WHERE u.EmpleadoID IS NOT NULL"
curl -s -c /tmp/qam.txt -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"qa_mecanico","contrasenia":"QaRev43!"}'
curl -s -b /tmp/qam.txt -X POST $A/ordenes/<otra-orden>/actividad -H 'Content-Type: application/json' \
  -d '{"empleadoId":2003,"actividadRealizada":"x","horasTrabajadas":1,"costoHora":1000}'
```

Checklist antes de pedir revisión:

- [ ] Fin anterior al inicio y horas ≤ 0 se rechazan con sus literales
- [ ] El costo de la mano de obra entra en el total **y las tres pantallas dan el mismo número**
- [ ] Un mecánico **no asignado** recibe el rechazo del criterio 5, también por `curl`
- [ ] Un supervisor **no** queda bloqueado por esa regla (§2.c)
- [ ] `EstadoActividad` validado contra la lista, con el tope real de `varchar(20)`
- [ ] Quedó escrito si la actividad **actualiza** o **inserta** (§2.a)
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **El total no se guarda en ningún lado** (§2.b): sumar la mano de obra cambia el número de **tres**
   pantallas. Actualizá las tres fórmulas o se contradicen.
2. **La pertenencia es una regla nueva** (§2.c): va en el procedimiento, y el puente de usuario a
   empleado es `Usuarios.EmpleadoID`, que **no es único**.
3. **No encierres al supervisor** con la regla del criterio 5.
4. **Decidí si es un `UPDATE` o un `INSERT`** (§2.a) y escribilo: el #67 lee la misma tabla.
5. **`EstadoActividad` es `varchar(20)`**: el DTO no puede admitir más.
6. **Los procedimientos se aplican a mano.**
7. **En el PR usar `Closes #69`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y el trabajo no está donde parece: los campos son directos, pero **tocar el total obliga
a revisar el #43 y el #47**. Presupuestá eso.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/69-actividad-y-horas-del-empleado
# ... trabajo
git add -A && git commit -m "feat(api): actividad y horas del empleado en la orden (#69)"
git push -u origin feat/69-actividad-y-horas-del-empleado
```
