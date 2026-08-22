# Arranque — #75 Consultar empleados

> Documento de acción para el tiquete
> [#75 [EMP-04]](https://github.com/joseetg05/taller-mecanico/issues/75).
> Leer antes: `docs/TIQUETE-42.md` (el buscador que ya rompió tres pantallas) y `docs/TIQUETE-37.md`
> (la lista de roles, con el modo de sólo lectura).
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `empleados`.

---

## 1. Dónde encaja

Cierra el módulo de empleados. Es una lista más, con el patrón ya resuelto, y **hay una lista básica
funcionando** desde el #49 (`GET /empleados`, leída por repositorio). Este tiquete la convierte en la
pantalla del módulo y la pasa a procedimiento.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Siete columnas, con **usuario asociado** | Seis salen de `Empleados`; la séptima es un JOIN al revés (§2.a) |
| 2 — Buscar por nombre, identificación o puesto | Cliente, con el patrón corregido del #42 (§2.b) |
| 3 — Filtrar por especialidad | Por construir; **es texto libre** (§2.c) |
| 4 — Sólo lectura sin permiso de administrar | Molde del #37; **necesita las claves del #73** |
| 5 — Literal de fallo y reintentar | Por construir |
| 6 — `sp_Empleados_Listar`, `_Obtener` | Por construir; hoy lee por repositorio |

### a) El «usuario asociado» se lee al revés

`Empleados` no tiene `UsuarioID`: el vínculo es `Usuarios.EmpleadoID` (§2.a del #73). Así que la columna
del criterio 1 sale de un **`LEFT JOIN` desde `Usuarios` hacia `Empleados`**, no al revés, y puede
haber empleados sin usuario — la mayoría, de hecho.

Dos detalles:

- **`LEFT JOIN`, no `INNER`**: con `INNER` desaparecerían los empleados sin acceso al sistema, que son
  casi todos.
- Y como esa columna **no es única** (medido), en teoría dos usuarios podrían apuntar al mismo empleado
  y la fila se duplicaría. Hasta que exista el índice, **usá `MAX` o `TOP 1`** y no dejes que un dato
  inconsistente duplique filas en la grilla. Si aparece duplicado, es el síntoma que el #73 quiso
  evitar.

### b) El buscador va en el cliente, con el patrón del #42

`FilterService.contains` de PrimeReact aplica `removeAccents` + `toLocaleLowerCase` **de los dos lados**,
así que `jose` encuentra `José` gratis. En SQL Server eso dependería del *collation*, que no
controlamos.

→ **Cliente**, y con la prop `filters` + entrada `global` + `useMemo`, **no** con `globalFilter` a
secas. Es el defecto que vació la grilla en `/usuarios`, `/roles` y `/clientes`: está explicado en
`docs/GUIA-TECNICA.md` §11.1. `globalFilterFields`: nombre, identificación y puesto.

### c) El filtro de especialidad y para qué existe de verdad

El criterio 3 dice *"para ver rápidamente los mecánicos disponibles para asignar"*. O sea que el filtro
tiene un propósito concreto: encontrar mecánicos.

`Especialidad` es `varchar(100)` **sin catálogo**, y hoy «ser mecánico» significa **tener
especialidad** (§2.d del #73).

→ Dos cosas que conviene hacer:

1. **El desplegable se arma con los valores distintos que ya existen** (`SELECT DISTINCT Especialidad
   WHERE Especialidad IS NOT NULL`), no con una lista escrita a mano. Si se escribe a mano, el día que
   alguien agregue una especialidad nueva no va a poder filtrarla — y peor: si esa lista lleva ids
   inventados, se repite el defecto del #59 y el #64.
2. **Un atajo «sólo mecánicos»** que filtre por «tiene especialidad», que es lo que el criterio
   realmente busca.

### d) El modo sólo lectura del criterio 4

Molde del #37: la pantalla se abre con `empleados/consultar` y **esconde las acciones** sin
`empleados/registrar` / `empleados/modificar`, con un tag «Solo lectura» en el encabezado (es lo que
hizo el #52 y se ve bien).

**Depende de que el #73 haya creado las cuatro claves.** Si este tiquete se hace primero, hay que
crearlas acá — y entonces el #73 sólo las consume. Coordinalo: el riesgo es que los dos las creen con
nombres distintos.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/empleados`, el sistema debe listar identificación, nombre completo, puesto,
   especialidad, fecha de contratación, usuario asociado y estado laboral (EMP-04, RF-041).
2. Cuando busca por nombre, identificación o puesto, el sistema debe filtrar la lista con ordenamiento
   y paginación (RF-078).
3. Cuando filtra por especialidad, el sistema debe permitir ver rápidamente los mecánicos disponibles
   para asignar.
4. Cuando el usuario no tiene permiso de administrar empleados, el sistema debe mostrar la pantalla en
   modo solo lectura (RNF-019).
5. Si la consulta falla, el sistema debe mostrar
   `'No se pudieron cargar los empleados, intente nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Empleados_Listar`, `sp_Empleados_Obtener`—,
   versionados en `sql/procedimientos/empleados.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_Empleados_Listar`** con `@EmpleadoID` opcional —así `_Obtener` **delega** en vez de duplicar el
  `SELECT`, como hicieron el #46 y el #59— y el `LEFT JOIN` del usuario (§2.a).
- **`GET /empleados`** migrado a procedimiento y a `empleados/consultar`; el módulo actual usa
  `usuarios/consultar`, que fue un atajo del #49.
- **Front**: pantalla `/empleados` con `DataTable` paginado, buscador (patrón del #42), filtro de
  especialidad armado con los valores reales, el tag de sólo lectura y los **tres estados de grilla**
  distinguidos.
- **Entrada en el menú y en `data/pantallas.ts`.**

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -b $C $A/empleados | head -c 500
curl -s -b $C $A/empleados/2003
curl -s -b $C -o /dev/null -w '%{http_code}\n' $A/empleados/99999      # 404

# §2.a: los que no tienen usuario también salen, y nadie se duplica
Q "SELECT COUNT(*) FROM Empleados"
curl -s -b $C $A/empleados | python3 -c 'import json,sys;d=json.load(sys.stdin);print(len(d),[ (e["nombre"],e.get("usuario")) for e in d])'

# criterio 4: sin permiso de administrar
curl -s -b /tmp/qam.txt $A/empleados -o /dev/null -w 'qa_mecanico GET: %{http_code}\n'
curl -s -b /tmp/qam.txt -X POST $A/empleados -H 'Content-Type: application/json' -d '{}' -o /dev/null -w 'POST: %{http_code}\n'

# criterio 5
Q "EXEC sp_rename 'dbo.sp_Empleados_Listar','sp_Emp_off'"
# abrir /empleados: banner con el literal + Reintentar
Q "EXEC sp_rename 'dbo.sp_Emp_off','sp_Empleados_Listar'"
```

Y en el navegador, lo que más rinde: **escribir en el buscador** (`jose` tiene que encontrar `José`),
ordenar por dos columnas, paginar, y usar el filtro de especialidad.

Checklist antes de pedir revisión:

- [ ] Las siete columnas, con el usuario por `LEFT JOIN` (§2.a)
- [ ] **Ningún empleado se duplica** ni desaparece por el JOIN
- [ ] El buscador usa `filters` + `global` + `useMemo`, y encuentra **sin acentos**
- [ ] El filtro de especialidad se arma con **los valores reales**, no con una lista a mano
- [ ] Sin permiso de administrar: la pantalla abre en **sólo lectura** y el `POST` da 403
- [ ] Los **tres estados de grilla** se distinguen, y `Reintentar` recupera
- [ ] `_Obtener` **delega** en `_Listar`
- [ ] Las claves de permiso coordinadas con el #73 (§2.d)
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **El usuario asociado se lee desde `Usuarios`** (§2.a), con `LEFT JOIN`, y esa columna no es única:
   protegete de la fila duplicada.
2. **El buscador**: patrón del #42, no `globalFilter`. Ya rompió tres pantallas.
3. **No inventes la lista de especialidades** (§2.c): sacala de los datos.
4. **Los tres estados de grilla** no son el mismo mensaje.
5. **Migrá el permiso del `GET` existente** (§2.d): hoy pide `usuarios/consultar`.
6. **En el PR usar `Closes #75`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos. Es el más simple del bloque y **se puede hacer en paralelo al #73 y al #74** si se acuerdan
las claves de permiso y quién crea `empleados.sql`.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/75-consultar-empleados
# ... trabajo
git add -A && git commit -m "feat(web): lista de empleados con buscador y filtro de especialidad (#75)"
git push -u origin feat/75-consultar-empleados
```
