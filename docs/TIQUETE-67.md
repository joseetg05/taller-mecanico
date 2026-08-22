# Arranque — #67 Asignar mecánicos a la orden

> Documento de acción para el tiquete
> [#67 [ORD-03]](https://github.com/joseetg05/taller-mecanico/issues/67).
> Leer antes: `docs/TIQUETE-55.md` (la lista de mecánicos del diagnóstico, que es el molde) y
> `docs/TIQUETE-65.md`.
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `ordenes`,
> `empleados`.

---

## 1. Dónde encaja

Es la segunda vez que se asignan mecánicos a algo —el #55 ya lo hizo con el diagnóstico— pero con una
diferencia que cambia el tiquete: acá **la misma tabla guarda la asignación y las horas trabajadas**,
y el #69 va a llenar esa segunda mitad. Eso convierte "quitar un mecánico" en una operación con
consecuencias.

---

## 2. Punto de partida

Medido:

```
EmpleadosXOrdenTrabajo  EmpleadoXOrdenTrabajoID, OrdenTrabajoID, EmpleadoID,
                        ActividadRealizada varchar(200) NULL, FechaInicio NULL, FechaFin NULL,
                        HorasTrabajadas decimal NULL, CostoHora decimal NULL,
                        EstadoActividad varchar(20) NULL, Observaciones varchar(300) NULL
Empleados               EmpleadoID, Identificacion, Nombre, Telefono, Correo, Direccion,
                        FechaContratacion, Puesto, Especialidad, EstadoLaboral bit
```

| Criterio | Estado |
|---|---|
| 1 — Asignar varios mecánicos activos | Por construir; **"especialidad de mecánico" es texto libre** (§2.a) |
| 2 — Rechazar inactivo o suspendido | **`EstadoLaboral` es `bit`: no hay "suspendido"** (§2.b) |
| 3 — Advertir al quitar uno con actividad | Por construir; es un **aviso**, no un rechazo (§2.c) |
| 4 — No cambiar asignaciones en estados finales | Por construir; **dos de esos estados no existen** (§2.d) |
| 5 — Literal y reflejo en el detalle | Por construir |
| 6 — Dos procedimientos | Por construir |

### a) «Empleados con especialidad de mecánico» no es un dato, es una convención

`Empleados.Especialidad` es `varchar(100) NULL` **sin CHECK y sin catálogo**. Hoy los tres empleados
que sembró el #49 tienen textos como `'Motor y transmisión'` o `'Frenos y suspensión'`, y el
Administrador tiene `NULL`.

O sea que **"es mecánico" hoy significa "tiene especialidad"**, que es lo que el #49 usó para armar su
desplegable (`sp_Citas_ListarCatalogos` filtra `Especialidad IS NOT NULL`).

→ **Usá el mismo criterio y no inventes otro**: si esta pantalla filtrara por `Puesto = 'Mecánico'` y
la de citas por especialidad, los dos desplegables mostrarían gente distinta y nadie entendería por
qué. Está escrito así en `sp_Citas_ListarCatalogos`: reusá ese procedimiento o hacé uno que use el
mismo filtro.

Si el negocio quiere un catálogo de especialidades de verdad, es un tiquete propio y toca el DDL.

### b) El criterio 2 pide tres estados y la columna tiene dos

`Empleados.EstadoLaboral` es **`bit`**. El criterio dice *"un empleado inactivo o suspendido"*, y el
#74 —modificar empleado— pide explícitamente **Activo, Inactivo y Suspendido**.

Con un `bit` sólo hay dos valores. Dos salidas:

| Salida | Qué implica |
|---|---|
| **(a) pedir el cambio de columna** (`TINYINT` o FK a un catálogo) | Es lo correcto, toca el DDL ajeno y **bloquea al #74**, que es donde el estado se administra |
| **(b) tratar `0` como "no disponible"** y no distinguir | Este tiquete funciona igual: para asignar, inactivo y suspendido se rechazan los dos |

→ **Recomendación: (b) acá y (a) planteado en el #74.** Para *este* criterio la distinción no cambia
nada —los dos casos se rechazan con el mismo literal—, así que no vale la pena bloquear el tiquete.
Pero **decilo en el PR** y dejá el mensaje del rechazo tal como el criterio lo pide, sin prometer que
el sistema distingue suspendido.

Es la quinta columna que hay que pedirle al dueño del esquema; están todas juntas en
`docs/GUIA-TECNICA.md` §12.1.

### c) El criterio 3 es un aviso, no una validación

*"debe advertir … ¿Desea quitarlo de todos modos?"* — igual que el kilometraje del #53 y la cotización
vencida del #62: **el servidor no puede rechazarlo**, porque el criterio permite continuar.

→ La operación de quitar acepta una **marca explícita de confirmación**. Sin ella, y con horas ya
registradas, responde 409 con el literal del criterio; con ella sigue de largo.

Sin esa marca, el criterio se cumple sólo si nadie llama a la API directo, y este proyecto ya aprendió
que eso no alcanza.

**Y una decisión que el issue no toma: qué pasa con la actividad de un mecánico que se quita.** Si se
borra la fila, se pierden las horas que ya trabajó —y con ellas su costo, que el #69 suma al total—.
→ **Recomendación: no borrar la fila con actividad**; marcarla o dejarla y quitar sólo las que están
vacías. Escribí lo que elijas: el #69 y el #72 leen esa tabla.

### d) Dos de los cuatro estados del criterio 4 no existen todavía

`'Finalizada'`, `'Entregada'` y `'Cancelada'` están sembrados; **`'Facturada'` no** (medido: hay seis
estados, no diez). El #66 y el #71 siembran los que faltan.

→ Escribí la validación **por nombre de estado y no por id**, y que tolere que uno no exista todavía.
Si el #66 ya entró, los diez van a estar.

---

## 3. Criterios de aceptación

1. Cuando el usuario asigna mecánicos, el sistema debe permitir seleccionar varios empleados activos
   con especialidad de mecánico y guardarlos en `EmpleadosXOrdenTrabajo` (ORD-03, RF-037, regla de
   negocio 4).
2. Cuando intenta asignar un empleado inactivo o suspendido, el sistema debe mostrar
   `'No se puede asignar un empleado inactivo.'` y no guardarlo.
3. Cuando quita un mecánico que ya registró horas en la orden, el sistema debe advertir
   `'Este mecánico ya registró actividad. ¿Desea quitarlo de todos modos?'` antes de continuar.
4. Cuando la orden está en estado `'Finalizada'`, `'Facturada'`, `'Entregada'` o `'Cancelada'`, el
   sistema no debe permitir cambiar las asignaciones.
5. Cuando la asignación se guarda, el sistema debe mostrar `'Mecánicos asignados correctamente.'` y
   reflejar el cambio en el detalle.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_EmpleadosXOrdenTrabajo_Asignar`,
   `sp_EmpleadosXOrdenTrabajo_Quitar`—, versionados en `sql/procedimientos/ordenes.sql`; el ORM no
   debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_EmpleadosXOrdenTrabajo_Asignar`**: recibe la lista en JSON, valida el estado de la orden y que
  cada empleado esté activo, y **no duplica** una asignación que ya existe (la tabla no tiene clave
  única sobre el par: verificalo antes de escribir).
- **`sp_EmpleadosXOrdenTrabajo_Quitar`** con la marca de confirmación de §2.c.
- **`PATCH /ordenes/:id/mecanicos`** (o `POST` + `DELETE` por mecánico; elegí uno y sé consistente con
  el resto del módulo) con `@RequierePermiso('ordenes/registrar')`.
- **Front**: `MultiSelect` de mecánicos en el detalle —alimentado con el **mismo** filtro que el #49—,
  el diálogo de confirmación del criterio 3, y las acciones deshabilitadas en los estados del
  criterio 4.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# quiénes son "mecánicos" según el filtro que ya usa el #49
Q "SELECT EmpleadoID, Nombre, Puesto, Especialidad, EstadoLaboral FROM Empleados"

# criterio 1: asignar dos
curl -s -b $C -X PATCH $A/ordenes/<id>/mecanicos -H 'Content-Type: application/json' \
  -d '{"mecanicos":[{"empleadoId":2003},{"empleadoId":2004}]}'
Q "SELECT EmpleadoID, HorasTrabajadas FROM EmpleadosXOrdenTrabajo WHERE OrdenTrabajoID=<id>"

# asignar el mismo dos veces: no debe duplicar
curl -s -b $C -X PATCH $A/ordenes/<id>/mecanicos -H 'Content-Type: application/json' \
  -d '{"mecanicos":[{"empleadoId":2003},{"empleadoId":2003}]}'

# criterio 2: un empleado inactivo
Q "UPDATE Empleados SET EstadoLaboral=0 WHERE EmpleadoID=2005"
curl -s -b $C -X PATCH $A/ordenes/<id>/mecanicos -H 'Content-Type: application/json' \
  -d '{"mecanicos":[{"empleadoId":2005}]}'
Q "UPDATE Empleados SET EstadoLaboral=1 WHERE EmpleadoID=2005"

# criterio 3: quitar uno con horas, sin confirmar y confirmando
Q "UPDATE EmpleadosXOrdenTrabajo SET HorasTrabajadas=3, CostoHora=8000 WHERE OrdenTrabajoID=<id> AND EmpleadoID=2003"
curl -s -b $C -X DELETE $A/ordenes/<id>/mecanicos/2003
curl -s -b $C -X DELETE "$A/ordenes/<id>/mecanicos/2003?confirmar=true"

# criterio 4: en un estado final
Q "UPDATE OrdenesTrabajo SET EstadoOrdenID=(SELECT EstadoOrdenTrabajoID FROM EstadosOrdenTrabajo WHERE Nombre='Finalizada') WHERE OrdenTrabajoID=<id>"
curl -s -b $C -X PATCH $A/ordenes/<id>/mecanicos -H 'Content-Type: application/json' -d '{"mecanicos":[]}'
```

Checklist antes de pedir revisión:

- [ ] El desplegable usa **el mismo filtro de "mecánico" que el #49** (§2.a)
- [ ] Asignar dos veces el mismo empleado no duplica la fila
- [ ] Un empleado inactivo se rechaza con el literal del criterio 2
- [ ] Quitar un mecánico **con horas** exige confirmación explícita **en la petición**
- [ ] Se decidió y quedó escrito qué pasa con la actividad del mecánico quitado (§2.c)
- [ ] Los cuatro estados del criterio 4 bloquean el cambio, **por nombre y no por id**
- [ ] El detalle refleja los mecánicos sin recargar
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **«Mecánico» no es un dato del esquema** (§2.a): usá el filtro que ya usa el #49 o los dos
   desplegables van a mostrar gente distinta.
2. **`EstadoLaboral` es `bit`** y el criterio nombra tres estados (§2.b). No prometas que distingue
   suspendido.
3. **El criterio 3 advierte, no rechaza** (§2.c): necesita marca explícita hacia la API.
4. **Quitar un mecánico con horas puede borrar plata**: el #69 suma su costo al total de la orden.
5. **`'Facturada'` todavía no existe** (§2.d): validá por nombre y tolerá que falte.
6. **Los procedimientos se aplican a mano.**
7. **En el PR usar `Closes #67`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. La parte fina no es asignar: es **quitar**. Decidí antes qué pasa con la actividad ya
registrada y con el costo que el #69 va a estar sumando.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/67-asignar-mecanicos-a-la-orden
# ... trabajo
git add -A && git commit -m "feat(api): asignacion de mecanicos a la orden (#67)"
git push -u origin feat/67-asignar-mecanicos-a-la-orden
```
