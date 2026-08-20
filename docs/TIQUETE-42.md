# Arranque — #42 Buscar clientes

> Documento de acción para el tiquete
> [#42 [CLI-04] Buscar clientes](https://github.com/joseetg05/taller-mecanico/issues/42).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/TIQUETE-40.md` y **`docs/TIQUETE-34.md`**, que es
> este mismo tiquete para usuarios: ahí está el procedimiento de lectura, el reintento y el bug del
> buscador que apareció dos veces.
> Estimación del tablero: 2 puntos, prioridad media, labels `frontend`, `clientes`.
> **El label sólo-`frontend` no incluye el criterio 6**, que pide un procedimiento. Ver §7.

---

## 1. Dónde encaja

```
#40 Registrar cliente      #41 Modificar y activar/desactivar
  ↓
#42 Buscar clientes (CLI-04)   ← este
#43 Historial del cliente
```

Depende del #40 —sin la grilla no hay dónde buscar— y es el tercer tiquete del proyecto que pide
"listar con búsqueda, orden y paginación". Los dos anteriores (#34 y #37) dejaron todo resuelto,
incluido un defecto que apareció en las dos pantallas. Acá el trabajo es **no repetirlo**.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Filtrar por nombre, identificación, teléfono o correo | Por construir; los cuatro campos existen en la tabla |
| 2 — Sin distinguir mayúsculas ni acentos | **Sale gratis si el filtro se hace bien en el cliente** (§2.a) |
| 3 — Paginar y ordenar por cualquier columna | Por construir; el molde está en usuarios y roles |
| 4 — `'No se encontraron clientes con ese criterio.'` | Por construir, y **es distinto de "no hay clientes"** (§2.b) |
| 5 — `'No se pudieron cargar los clientes, intente nuevamente.'` con reintento | Por construir; el bloque está escrito en #34 y #37 |
| 6 — `sp_Clientes_Listar` | Por construir (§2.c) |
| 7 — Diseño | Por construir |

### a) El criterio 2 ya está resuelto por la librería… si se usa bien

PrimeReact filtra con `FilterService.contains`, que aplica `removeAccents` y `toLocaleLowerCase`
**de los dos lados**:

```js
var filterValue = ObjectUtils.removeAccents(filter.toString()).toLocaleLowerCase(filterLocale);
var stringValue = ObjectUtils.removeAccents(value.toString()).toLocaleLowerCase(filterLocale);
```

Así que `jose` encuentra `José` sin escribir una línea — exactamente el ejemplo del criterio 2. Con
dos condiciones, y las dos fueron problema antes:

1. **El filtro va por la entrada `global` de `filters`, no por la prop `globalFilter`.** Con la prop y
   sin `filters`, `DataTable` llama a `getActiveFilters(undefined)` y **la pantalla queda en blanco al
   escribir la primera letra**. Pasó en `/usuarios` (lo arregló el #34) y en `/roles` (lo arregló el
   #37): las dos pantallas nacieron del mismo molde con el mismo defecto, y este tiquete es la tercera
   oportunidad de repetirlo.
2. **`useMemo` para el objeto de `filters`**: `DataTable` tiene un efecto con `[props.filters]` como
   dependencia, así que un objeto nuevo en cada render lo hace llamar a `setState` en cada render.

Y si alguna vez el filtrado se mueve al servidor, **esto se pierde**: en SQL Server "sin acentos"
depende del *collation*. Razón de peso para dejar el buscador en el cliente en este tiquete.

### b) El criterio 4 no es el mensaje de tabla vacía

`'No se encontraron clientes con ese criterio.'` es lo que se muestra **cuando hay búsqueda y no hay
coincidencias**. Es distinto de "todavía no hay clientes cargados" y **también** de "la carga falló"
(criterio 5). Tres estados que la misma zona de la grilla tiene que distinguir:

| Situación | Qué se muestra |
|---|---|
| Sin clientes en la base | `'No hay clientes cargados.'` (o el texto que se elija) |
| Con búsqueda y sin coincidencias | `'No se encontraron clientes con ese criterio.'` |
| La carga falló | `'No se pudieron cargar los clientes, intente nuevamente.'` + reintento |

En usuarios y roles esto quedó a medias: el `emptyMessage` es único, así que buscar `zzz` muestra
`'No hay usuarios cargados.'`, que es engañoso. Acá el criterio lo pide explícito, y se resuelve con
un `emptyMessage` que depende de si el filtro tiene texto. **Vale considerar arreglarlo también en las
otras dos pantallas** —es la misma línea— pero eso es otro tiquete: acá alcanza con no nacer con el
problema.

### c) El criterio 6 y lo que ya decidió el #34

`sp_Clientes_Listar` no existe (el archivo lo estrena el #40). El molde está resuelto:

- **misma forma para listar y obtener**, para que haya un solo mapeo;
- **columnas enumeradas una por una**, no `SELECT *`, para que agregar una columna a la tabla no la
  publique sin decidirlo;
- **`ORDER BY ClienteID ASC`** como orden base, porque la grilla ordena en el cliente;
- **sin filtros en el procedimiento**: el buscador es del cliente (§2.a).

Ojo con una diferencia respecto de usuarios y roles: **el cliente no tiene listas asociadas** que haya
que traer en la fila —no hay roles ni permisos que resolver—, así que no hace falta `FOR JSON PATH` ni
nada parecido. Es la lectura más simple de las tres.

Y una decisión: **¿el listado incluye alguna cuenta del historial?** El #37 sumó "cantidad de
usuarios" por rol y quedó útil. Acá el equivalente sería la cantidad de vehículos, que el #43 va a
necesitar de todos modos. El criterio 1 de este tiquete no lo pide, así que **no** hay que agregarlo;
pero si el #43 lo pide después, conviene que salga del mismo procedimiento en vez de una segunda
lectura.

---

## 3. Criterios de aceptación

1. Cuando el usuario escribe en el buscador, el sistema debe filtrar por nombre, identificación,
   teléfono o correo electrónico (CLI-04, RF-017).
2. Cuando la búsqueda no distingue mayúsculas ni acentos, el sistema debe encontrar igualmente el
   registro (por ejemplo `'jose'` debe encontrar `'José'`).
3. Cuando la lista supera una página, el sistema debe paginar y permitir ordenar por cualquier columna
   (RF-078, RNF-020).
4. Cuando no hay coincidencias, el sistema debe mostrar
   `'No se encontraron clientes con ese criterio.'`
5. Si la consulta falla, el sistema debe mostrar
   `'No se pudieron cargar los clientes, intente nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Clientes_Listar`—, versionados en
   `sql/procedimientos/clientes.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) `sp_Clientes_Listar` y la lectura de la API

Lo de §2.c. Si el #40 dejó `listar()` con el repositorio, este tiquete lo pasa al procedimiento —y si
también dejó `obtener()`, va junto: que las dos lecturas del módulo tengan el mismo criterio, que es
lo que el #34 aprendió a fuerza de dejarlas distintas un rato.

### b) El buscador

`filters` con la entrada `global`, `matchMode` `CONTAINS`, `globalFilterFields` con los cuatro campos
del criterio 1 (`nombre`, `identificacion`, `telefono`, `correo`) y `useMemo`. Ver §2.a.

### c) Los tres estados de la grilla

El `emptyMessage` que distingue "sin datos" de "sin coincidencias" (§2.b), más el bloque de error con
reintento del #34 —mensaje en la pantalla, no en un toast que se va—.

### d) Orden y paginación

`sortable` en todas las columnas. Ojo con las que no son texto plano: el estado se ordena por
`sortField="activo"` como en las otras pantallas, y si alguna columna se arma con `body`, hay que
ordenar por el campo real y no por lo que se muestra (el #34 lo resolvió con `sortFunction` para
Roles).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# datos con acento y variedad para probar los cuatro campos del criterio 1
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCliente":"Fisico","identificacion":"111222333","nombre":"José Pérez","telefono":"88881111","correo":"jose.perez@correo.com","activo":true}'
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCliente":"Juridico","identificacion":"3101999888","nombre":"Taller Hermanos S.A.","telefono":"22223333","correo":"info@hermanos.cr","activo":true}'

# criterio 6
Q "SELECT OBJECT_NAME(object_id), execution_count FROM sys.dm_exec_procedure_stats
   WHERE OBJECT_NAME(object_id) = 'sp_Clientes_Listar'"

# el resto es en el navegador, y hay que escribir de verdad en el buscador:
#   'jose'      -> encuentra 'José Pérez'      (criterio 2)
#   'PÉREZ'     -> lo encuentra igual
#   '111222'    -> por identificación
#   '2222'      -> por teléfono
#   'hermanos'  -> por correo y por nombre
#   'zzz'       -> 'No se encontraron clientes con ese criterio.'   (criterio 4)
```

Checklist antes de pedir revisión:

- [~] **El buscador funciona**: escribir no deja la pantalla en blanco ni tira errores en consola
      — la causa del crash está descartada por construcción (entrada `global` de `filters` + `useMemo`,
      nunca la prop `globalFilter`), pero **no se escribió en el navegador**: leer el código no muestra
      el crash, y eso es justo lo que dice la trampa 1. Es lo único de este tiquete que sigue
      pendiente de una prueba a mano
- [x] Filtra por los **cuatro** campos: nombre, identificación, teléfono y correo — ejecutado contra
      `FilterService.filters[CONTAINS]` con los `globalFilterFields` reales de la pantalla:
      `'111222'` → por identificación, `'2222'` → por teléfono, `'info@hermanos'` → por correo,
      `'hermanos'` → por nombre
- [x] `'jose'` encuentra `'José'`, y `'PÉREZ'` también (criterio 2) — las cuatro variantes
      (`jose`, `JOSE`, `pérez`, `PÉREZ`) encuentran `'José Pérez'`
- [x] Sin coincidencias → `'No se encontraron clientes con ese criterio.'` — `'zzz'` no matchea nada
      y con `filtro` no vacío el `emptyMessage` es ese literal
- [x] Con la tabla vacía y **sin** búsqueda, el mensaje es el de "no hay clientes", no el anterior
      — `mensajeDeGrillaVacia` decide entre los tres según `errorDeCarga` y `filtro.trim()`
- [~] Con la carga fallando (5xx) → `'No se pudieron cargar los clientes, intente nuevamente.'` **y un
      botón que reintenta y funciona** — el 403 de `qa_operador` recorre el mismo camino y verifica que
      el fallo de `listar()` llega al bloque; el botón llama a `cargar`, el mismo que usa el efecto
      inicial. **No se forzó un 5xx** ni se hizo clic en Reintentar
- [~] Todas las columnas ordenan en los dos sentidos — las seis columnas llevan `sortable` y la de
      estado ordena por `sortField="activo"`, el campo real y no lo que muestra el `body`. No se
      ejercitó en el navegador
- [~] Paginación con más de 10 clientes — `paginator rows={10}`; en la base hay 5, así que no se vio
      la segunda página
- [x] `sp_Clientes_Listar` aparece en `sys.dm_exec_procedure_stats` y la lista no dispara una consulta
      por cliente — `execution_count` sube 1 por petición, no 1 por fila; el procedimiento es un solo
      `SELECT` sin subconsultas
- [x] Sin `clientes/consultar`: la opción no está en el menú y el `GET` responde 403 — `qa_operador`
      → 403
- [~] Modo mock: el buscador y los tres estados funcionan igual — el filtrado y los tres mensajes son
      del cliente, así que no dependen del modo; `clientesLocal.listar()` no filtra por estado igual
      que la API. No ejercitado (`.env.local` apunta a la API)
- [x] `sys.tables` en **76**; `npx tsc --noEmit` y `npm run lint` limpios

---

## 6. Trampas

1. **El bug del buscador ya apareció dos veces.** `filters` con entrada `global`, no la prop
   `globalFilter`. Y probarlo **escribiendo**: leer el código no muestra el crash.
2. **`useMemo` en el objeto de `filters`**, o `DataTable` entra en un ciclo de `setState`.
3. **"Sin coincidencias" no es "sin datos" ni "falló la carga"**: son tres mensajes distintos y el
   criterio 4 pide el del medio.
4. **Los acentos los resuelve PrimeReact**, no nosotros: si el filtrado se mueve al servidor, eso pasa
   a depender del *collation* de la base.
5. **Ordenar por el campo, no por lo que muestra `body`.**
6. **No agregar filtros al procedimiento** "por si acaso": el buscador es del cliente y meter un
   `@Busqueda` sin usar deja código muerto que el próximo va a creer necesario.
7. **Los procedimientos se aplican a mano** tras traer el branch.
8. **No corras `npm run build` con el dev server levantado**: rompe `.next`.
9. **En el PR usar `Closes #42`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Dos puntos para la parte de frontend —buscador, tres estados, orden y paginación— y el criterio 6 es
API, igual que pasó en el #34 y el #37 con la misma redacción de tablero. Ya con dos precedentes,
vale asumirlo: **el label sólo-`frontend` de estos tiquetes de consulta nunca refleja el criterio 6**.

La ventaja es que a esta altura el molde está decidido tres veces, así que el trabajo real es el
buscador bien hecho y los tres estados de la grilla.

Y algo que **no** es de este tiquete pero conviene anotar: en `/usuarios` y `/roles` el mensaje de
"sin coincidencias" sigue siendo el de tabla vacía. Es la misma línea que acá; si se quiere unificar,
da para un tiquete chico de consistencia.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/42-buscar-clientes
# ... trabajo
git add -A && git commit -m "feat(api): listado de clientes por procedimiento, buscador y reintento (#42)"
git push -u origin feat/42-buscar-clientes
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
