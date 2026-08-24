# Arranque — #74 Modificar empleado y cambiar estado laboral

> Documento de acción para el tiquete
> [#74 [EMP-02/03]](https://github.com/joseetg05/taller-mecanico/issues/74).
> Leer antes: `docs/TIQUETE-73.md` (el alta, del que hereda todo) y `docs/TIQUETE-41.md` (la edición de
> clientes, que es el molde exacto).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `empleados`.

---

## 1. Dónde encaja

Es la edición del módulo que abre el #73, y trae **el hallazgo más importante del bloque de
empleados**: el criterio 2 pide tres estados laborales y la columna tiene dos. Esa decisión afecta al
#67, al #72 y al #75, así que conviene tomarla acá.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Precargar y editar por `PATCH` | Molde del #41; el patrón de PATCH parcial ya está resuelto |
| 2 — **Tres estados laborales** | **`EstadoLaboral` es `bit`: dos valores** (§2.a) |
| 3 — Inactivo no se ofrece, histórico se conserva | Regla ya escrita en `CONTEXTO-DESARROLLO.md` §4 |
| 4 — Advertir si tiene usuario activo | Aviso, no rechazo (§2.c) |
| 5 — Literal de fallo | Por construir |
| 6 — Dos procedimientos | Por construir, en el archivo que crea el #73 |

### a) El criterio 2 pide tres estados y la columna es un `bit`

Medido: **`Empleados.EstadoLaboral bit NOT NULL`**. El criterio pide **Activo, Inactivo y Suspendido**.

Con un `bit` hay dos valores. Es el mismo problema que el `Aprobado` de las líneas de cotización (§2.b
del #62), y las salidas son las mismas tres:

| Salida | Qué implica |
|---|---|
| **(a) pedir el cambio de columna** (`TINYINT` o FK a un catálogo de estados laborales) | Lo correcto. Toca el DDL ajeno y **este es el tiquete que lo necesita**, así que es acá donde hay que pedirlo |
| **(b) dos estados y decirlo** | El criterio 2 queda incumplido en un tercio, pero el sistema no miente |
| **(c) inventar un tercer valor en otra columna** | No: ensuciar `Puesto` u `Observaciones` con un estado es peor que no tenerlo |

→ **Recomendación: (a), y es el momento de pedirlo.** Es un `ALTER COLUMN` a `TINYINT` con un catálogo
chico (`1 Activo · 2 Inactivo · 3 Suspendido`) o una FK a una tabla nueva. Mientras se acuerda,
**implementá (b) sin prometer lo que no hay**: dos estados, y el PR dice que «Suspendido» espera la
columna.

Lo que **no** hay que hacer es mapear «Suspendido» a `0` y mostrarlo como si el sistema lo distinguiera:
el #67 rechaza igual a los dos, pero la pantalla de empleados estaría mintiendo sobre el dato.

Es la séptima petición de esquema de la serie; están juntas en `docs/GUIA-TECNICA.md` §12.1.

### b) El criterio 3 se cumple en las pantallas que ya existen

*"no debe ofrecerlo para asignar a nuevas citas ni órdenes, pero debe conservar las asignaciones
históricas"*. Esta vez **las dos pantallas ya existen**, así que el criterio se puede cumplir de verdad
y hay que verificarlo:

- **Citas (#49)**: `sp_Citas_ListarCatalogos` ya filtra por especialidad — **hay que verificar que
  además filtre por `EstadoLaboral = 1`**. Si no lo hace, este tiquete lo agrega.
- **Órdenes (#67)**: su criterio 2 ya rechaza empleados inactivos.
- **Y lo histórico**: una cita o una orden que ya tiene asignado un empleado inactivo **sigue
  mostrándolo**. La regla es `activos ∪ { el ya asignado }`, escrita en `CONTEXTO-DESARROLLO.md` §4 y
  aplicada por el #44 y el #49.

**Probalo de punta a punta**, que es lo que el #41 no pudo hacer con su criterio 3: desactivá un
mecánico y mirá el desplegable de citas y el de la orden.

### c) El criterio 4 es un aviso que cruza dos módulos

*"Este empleado tiene un usuario activo. ¿Desea desactivar también su acceso al sistema?"* — es un
**aviso con acción opcional**, no una validación. Tercera vez que aparece este patrón (kilometraje del
#53, cotización vencida del #62, mecánico con horas del #67).

→ La API responde con la señal de que el empleado tiene usuario activo, y la pantalla pregunta. Si el
usuario acepta, se hace **una segunda llamada** al endpoint de estado de usuarios que ya existe
(`PATCH /usuarios/:id/estado`, del #33) — **no dupliques esa lógica acá**.

Y una regla que el #33 ya impuso y hay que respetar: **nadie puede desactivarse a sí mismo**. Si el
empleado que se está desactivando es el del usuario que opera, la segunda llamada va a fallar, y está
bien: mostralo con su mensaje en vez de dejar el diálogo colgado.

### d) La edición hereda las reglas del #73

Todo lo del alta vale acá, con un agregado: **la identificación repetida tiene que excluir al propio
empleado**. Es el mismo detalle que el #41 resolvió en clientes (`ClienteID <> @ClienteID`): sin eso,
guardar un empleado sin cambiarle la identificación falla diciendo que ya existe.

Y el patrón del `PATCH` parcial del proyecto: **lo que no viaja no se toca**; una cadena vacía **borra**
un campo opcional; los obligatorios no se pueden vaciar. `FechaContratacion` es `date` y nullable: para
borrarla hace falta `null` explícito, como el año y el kilometraje del #45.

---

## 3. Criterios de aceptación

1. Cuando el Administrador edita un empleado, el sistema debe precargar sus datos y permitir
   modificarlos mediante `PATCH /api/empleados/:id` (EMP-02, RF-041).
2. Cuando cambia el estado laboral, el sistema debe ofrecer Activo, Inactivo y Suspendido, y pedir
   confirmación con `'¿Desea cambiar el estado laboral de este empleado?'` (EMP-03).
3. Cuando un empleado queda inactivo o suspendido, el sistema no debe ofrecerlo para asignar a nuevas
   citas ni órdenes, pero debe conservar las asignaciones históricas.
4. Cuando el empleado tiene un usuario vinculado y queda inactivo, el sistema debe advertir
   `'Este empleado tiene un usuario activo. ¿Desea desactivar también su acceso al sistema?'`
5. Si la actualización falla, el sistema debe mostrar
   `'No se pudo actualizar el empleado, intente nuevamente.'` y mantener los valores originales.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Empleados_Actualizar`,
   `sp_Empleados_CambiarEstadoLaboral`—, versionados en `sql/procedimientos/empleados.sql`; el ORM no
   debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_Empleados_Actualizar`** con parámetros en `NULL` que conservan (molde:
  `sp_Clientes_Actualizar`), la identificación única excluyendo al propio, y los interruptores de
  limpieza para `FechaContratacion`.
- **`sp_Empleados_CambiarEstadoLaboral`**, endpoint aparte del `PATCH` general — el estado tiene **un
  solo camino**, como en usuarios, roles, clientes y vehículos. El DTO general **no declara**
  `estadoLaboral`, así que mandarlo responde 400.
- **La señal del criterio 4** en la respuesta del cambio de estado: si el empleado tiene usuario activo,
  la pantalla pregunta.
- **El filtro de `EstadoLaboral` en `sp_Citas_ListarCatalogos`** si no está (§2.b).
- **Front**: diálogo de edición precargado, botón de estado por fila con su confirmación, y el diálogo
  del criterio 4 encadenando la llamada a usuarios.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1: PATCH parcial no pisa lo que no viaja
curl -s -b $C -X PATCH $A/empleados/2003 -H 'Content-Type: application/json' -d '{"telefono":"88880000"}'
curl -s -b $C $A/empleados/2003

# la propia identificación no debe dar conflicto
curl -s -b $C -X PATCH $A/empleados/2003 -H 'Content-Type: application/json' -d '{"identificacion":"<la suya>"}'

# el estado no entra por el PATCH general
curl -s -b $C -X PATCH $A/empleados/2003 -H 'Content-Type: application/json' -d '{"estadoLaboral":0}'   # 400

# criterio 2 y 4
curl -s -b $C -X PATCH $A/empleados/2003/estado-laboral -H 'Content-Type: application/json' -d '{"estadoLaboral":0}'
Q "SELECT u.NombreUsuario, u.Estado FROM Usuarios u WHERE u.EmpleadoID=2003"

# criterio 3 de punta a punta: el desplegable de citas y el de la orden
curl -s -b $C $A/citas/catalogos | python3 -c 'import json,sys;print([m["id"] for m in json.load(sys.stdin)["mecanicos"]])'
curl -s -b $C -X PATCH $A/ordenes/<id>/mecanicos -H 'Content-Type: application/json' -d '{"mecanicos":[{"empleadoId":2003}]}'   # rechazado
# y lo histórico sigue visible
curl -s -b $C $A/citas | python3 -c 'import json,sys;print([(c["codigo"],c["empleadoNombre"]) for c in json.load(sys.stdin)][:3])'

curl -s -b $C -X PATCH $A/empleados/2003/estado-laboral -H 'Content-Type: application/json' -d '{"estadoLaboral":1}'
```

Checklist antes de pedir revisión:

- [ ] La decisión de §2.a **tomada y escrita** en el PR (dos estados o la columna pedida)
- [ ] `PATCH` parcial no pisa lo que no viaja; `null` explícito borra la fecha de contratación
- [ ] La identificación propia **no** da conflicto
- [ ] `estadoLaboral` por el `PATCH` general responde **400**
- [ ] Un empleado inactivo **no aparece** en el desplegable de citas ni se puede asignar a una orden
- [ ] Sus asignaciones **históricas siguen visibles**
- [ ] El aviso del criterio 4 aparece cuando tiene usuario activo, y desactivar el acceso reusa el
      endpoint del #33
- [ ] Desactivarse a sí mismo se rechaza con el mensaje del #33 (§2.c)
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **`EstadoLaboral` es un `bit` y el criterio pide tres estados** (§2.a). No finjas que distingue
   «Suspendido».
2. **La identificación repetida tiene que excluir al propio empleado** (§2.d).
3. **El estado va por su propio endpoint**, y el `PATCH` general no lo declara.
4. **El criterio 4 es un aviso**, y desactivar el acceso es **otra llamada** al módulo de usuarios: no
   dupliques esa lógica.
5. **Verificá el criterio 3 en las dos pantallas** (§2.b): es la primera vez que se puede probar de
   verdad.
6. **`Empleados` usa `EstadoLaboral`, no `Estado`** — el nombre no sigue la convención del resto del
   esquema.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #74`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. La decisión de §2.a es lo primero y conviene resolverla con el dueño del esquema **antes**
de que el #67 y el #72 asuman una cosa u otra.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/74-modificar-empleado-y-estado-laboral
# ... trabajo
git add -A && git commit -m "feat(api): edicion de empleados y estado laboral (#74)"
git push -u origin feat/74-modificar-empleado-y-estado-laboral
```
