# Arranque — #37 Consultar roles y sus permisos

> Documento de acción para el tiquete
> [#37 [ROL-05] Consultar roles y sus permisos](https://github.com/joseetg05/taller-mecanico/issues/37).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y **`docs/TIQUETE-34.md`**,
> que es este mismo tiquete para usuarios: ya resolvió el procedimiento de lectura, el reintento y
> el bug del buscador, y acá se repiten los tres.
> Estimación del tablero: 2 puntos, prioridad media, labels `frontend`, `roles`.
> **Igual que en la #34, esa estimación no incluye el criterio 6.** Ver §7.

---

## 1. Dónde encaja

```
#22 #23   catálogo de permisos y asignación a roles     ← mergeados
#34   el mismo tiquete para usuarios (USR-05)           ← en revisión
#35   registrar rol      #36   modificar y activar/desactivar rol
  ↓
#37 Consultar roles y sus permisos (ROL-05)   ← este, cierra el módulo de roles
```

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Listar nombre, descripción, **cantidad de permisos**, **cantidad de usuarios** y estado | **A medias.** Hay nombre, descripción, estado y un resumen de accesos; **la cantidad de usuarios no existe en ninguna capa** (§2.b) |
| 2 — Detalle con los permisos agrupados por módulo | **Hecho** desde la #23: el diálogo los agrupa con `agruparPorModulo` |
| 3 — Buscar con orden y paginación | **El buscador está ROTO** (§2.a). Pagina bien; la columna de accesos no ordena |
| 4 — Modo solo lectura sin botones de alta, edición ni borrado | **Hecho.** `soloLectura` + el tag 'Solo lectura' |
| 5 — `'No se pudieron cargar los roles, intente nuevamente.'` con reintento | **FALTA** las dos cosas |
| 6 — `sp_Roles_Listar`, `sp_Roles_Obtener` | **FALTAN los dos** (§2.c) |
| 7 — Diseño (PrimeReact) | Ya construido |

### a) El buscador de `/roles` está roto — verificado

No es una suposición: lo probé en `main`. Con la grilla mostrando 2 roles, **escribir una sola
letra** en el buscador deja `filas = 0` y **la pantalla en blanco**, con
`Uncaught TypeError: Cannot convert undefined or null to object` en consola.

Es exactamente el mismo defecto que la #34 encontró y arregló en `/usuarios`: la grilla pasa la prop
`globalFilter` **sin** `filters`, así que `DataTable` llama a `getActiveFilters(undefined)` y
explota.

```tsx
// app/(main)/roles/page.tsx — hoy
globalFilter={filtro}
globalFilterFields={['nombre', 'descripcion']}
```

El arreglo ya está escrito en la #34: pasar el filtro por la entrada `global` de `filters` con
`matchMode` `CONTAINS`, memoizado con `useMemo` —`DataTable` tiene un efecto con `[props.filters]`
como dependencia—. Vale copiarlo tal cual, incluido el comentario que explica por qué.

Y como el criterio 3 pide buscar por **nombre o descripción**, los `globalFilterFields` actuales ya
son los correctos. `CONTAINS` además ignora mayúsculas y acentos, que el criterio no pide acá pero
se gana igual.

> Nota honesta: este defecto existía cuando validé la #31 y la #32 y no lo detecté, porque nunca
> escribí en el buscador. Aparece en dos pantallas porque las dos salieron del mismo molde: si
> mañana hay una tercera grilla con buscador, revisar esto primero.

### b) La cantidad de usuarios por rol no existe

El contrato de la API es:

```ts
export interface RolRespuesta {
    id: number;
    nombre: string;
    descripcion: string;
    permisos: string[];
    activo: boolean;
}
```

No hay cantidad de usuarios, y la grilla tampoco la muestra. Hay que sumarla —el dato sale de
`RolesXUsuarios`, que es lo mismo que ya cuenta `sp_Roles_Eliminar` para rechazar el borrado— y
decidir dos cosas:

- **¿La cantidad de permisos como número, o el resumen por módulo que ya está?** Hoy la columna
  'Accesos' muestra chips tipo `Citas (4)`, `Clientes (4)`, que es más útil que un total pero no es
  lo que el criterio nombra. Lo razonable es **sumar una columna con el total** —ordenable, que es
  parte del criterio 3— y dejar el resumen por módulo, que es el que se lee de un vistazo.
- **De dónde sale el número de usuarios.** Si `sp_Roles_Listar` lo trae en la fila (§2.c), sale
  gratis y ordenable; si se calcula en el front, hace falta traer los usuarios, que es justo lo que
  no queremos.

Y ojo con el criterio 4 de la #36: ese tiquete necesita **el mismo número** para el mensaje
`'No se puede eliminar: hay {n} usuario(s) con este rol.'` Si los dos se implementan por separado,
van a contar lo mismo dos veces — vale coordinarlo (§7).

### c) El criterio 6, otra vez el trabajo real

`sql/procedimientos/roles.sql` tiene `sp_PermisosXRoles_ListarPorRol`, `sp_PermisosXRoles_Asignar`,
`sp_Roles_Insertar`, `sp_Roles_Actualizar`, `sp_Roles_Eliminar` y
`sp_PermisosXRoles_MigrarClavesLegado`. **`sp_Roles_Listar` y `sp_Roles_Obtener` no están**: hoy
`listar()` usa `this.roles.find({ relations: { permisos: true } })` y `obtener()` usa `buscar()`
—un `findOne`— más `sp_PermisosXRoles_ListarPorRol`.

La #34 ya recorrió este camino para usuarios y dejó el molde:

- **Los permisos viajan como JSON en la fila** (`FOR JSON PATH`), no como CSV ni como segundo
  recordset: el CSV se rompe con una coma en el valor y el segundo recordset no llega, porque
  `query()` entrega sólo el primero. Acá los permisos son claves tipo `usuarios/consultar`, que no
  traen comas — pero conviene el mismo mecanismo por consistencia y porque la cuenta de usuarios va
  a viajar al lado.
- **Una sola lectura para N roles**: la subconsulta la resuelve el motor, así que abrir la grilla no
  dispara una consulta de permisos por rol.
- **El 404 es contrato**: `THROW 50103`, que el servicio ya traduce a `'El rol no existe.'`

Y hay algo que en roles pega más fuerte que en usuarios: **`rolesService.obtener` la usa el login**.

```ts
// AuthService.rolesDelUsuario
const encontrados = await Promise.all(rolesIds.map((rolId) => this.rolesService.obtener(rolId).catch(() => null)));
```

O sea que `obtener()` se ejecuta **una vez por rol del usuario en cada login y en cada
`GET /auth/sesion`**. Cambiarle la forma toca el ciclo de sesión completo, y el `.catch(() => null)`
es sensible: si el procedimiento nuevo lanzara donde antes no lanzaba, un rol borrado dejaría de
degradar a `null` y empezaría a tumbar el login. Ese `catch` hay que probarlo, no leerlo.

### Piezas que ya existen y conviene reutilizar

- **`sp_Usuarios_Listar` y `sp_Usuarios_Obtener`** (#34): copiar la forma, incluida la decisión de
  enumerar columnas una por una en vez de `SELECT *`.
- **El bloque de error con reintento** de `/usuarios` (#34): el criterio 5 es el mismo con otro
  literal.
- **`agruparPorModulo`** y `etiquetaDeModulo` (#23): el criterio 2 ya está resuelto con eso.
- **`sp_Roles_Eliminar`**, que ya cuenta usuarios: la misma subconsulta que necesita el criterio 1.

---

## 3. Criterios de aceptación

1. Cuando el Administrador abre `/roles`, el sistema debe listar los roles con nombre, descripción,
   cantidad de permisos, cantidad de usuarios asignados y estado (ROL-05).
2. Cuando abre el detalle de un rol, el sistema debe mostrar sus permisos agrupados por módulo en un
   formato legible, no como texto crudo.
3. Cuando busca por nombre o descripción, el sistema debe filtrar la lista con ordenamiento y
   paginación (RF-078).
4. Cuando el usuario no tiene el permiso de administrar roles, el sistema debe mostrar la pantalla
   en modo solo lectura, sin botones de alta, edición ni eliminación (RNF-019).
5. Si la consulta falla, el sistema debe mostrar `'No se pudieron cargar los roles, intente
   nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Roles_Listar`, `sp_Roles_Obtener`—, versionados en
   `sql/procedimientos/roles.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) Los dos procedimientos

```sql
sp_Roles_Listar             -- todos, con permisos y cantidad de usuarios
sp_Roles_Obtener @RolID     -- uno, la misma forma
```

Con las decisiones ya tomadas en la #34: misma forma para los dos, permisos en JSON,
`THROW 50103` si no existe, columnas enumeradas, y `ORDER BY RolID ASC` para no cambiar lo que se ve
al abrir la pantalla.

Lo nuevo respecto de usuarios: **la cuenta de usuarios asignados** en la misma fila
(`SELECT COUNT(*) FROM RolesXUsuarios WHERE RolID = r.RolID`).

### b) La columna de cantidad de usuarios, y el total de permisos

Ver §2.b. Las dos ordenables, que es parte del criterio 3. El resumen por módulo se queda.

### c) El buscador

Copiar el arreglo de la #34. **Y probarlo escribiendo**, no leyendo el código: es la única forma de
ver que no se cae.

### d) El mensaje con reintento (criterio 5)

El bloque de la #34 con el literal de roles: mensaje en la pantalla con un botón que reintenta, no
un toast que se va y deja la grilla diciendo que no hay roles.

### e) El modo mock

`rolesLocal.listar` no devuelve la cantidad de usuarios; si el contrato la suma, el mock tiene que
completarla contando los usuarios de `localStorage`.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -c $C -o /dev/null -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}'

# criterio 1 y 6
curl -s -b $C $A/roles | python3 -m json.tool | head -25
Q "SELECT OBJECT_NAME(object_id), execution_count FROM sys.dm_exec_procedure_stats
   WHERE OBJECT_NAME(object_id) IN ('sp_Roles_Listar','sp_Roles_Obtener')"

# el número de usuarios tiene que coincidir con la base
Q "SELECT r.RolID, r.Nombre,
          (SELECT COUNT(*) FROM PermisosXRoles WHERE RolID = r.RolID) AS permisos,
          (SELECT COUNT(*) FROM RolesXUsuarios WHERE RolID = r.RolID) AS usuarios
   FROM Roles r ORDER BY r.RolID"

# criterio 6: sin N+1 — tres lecturas de la lista y el SP de permisos no se ejecuta
Q "SELECT execution_count FROM sys.dm_exec_procedure_stats
   WHERE OBJECT_NAME(object_id) = 'sp_PermisosXRoles_ListarPorRol'"
for i in 1 2 3; do curl -s -b $C -o /dev/null $A/roles; done
Q "SELECT execution_count FROM sys.dm_exec_procedure_stats
   WHERE OBJECT_NAME(object_id) = 'sp_PermisosXRoles_ListarPorRol'"

# el ciclo de sesión: obtener() de roles corre en cada login y en cada /auth/sesion
curl -s -o /dev/null -w "login:  %{http_code}\n" -X POST $A/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"admin","contrasenia":"admin123"}'
curl -s -b $C -o /dev/null -w "sesion: %{http_code}\n" $A/auth/sesion
curl -s -b $C -o /dev/null -w "404:    %{http_code}\n" $A/roles/999999
```

Checklist antes de pedir revisión:

- [ ] `sys.dm_exec_procedure_stats` muestra `sp_Roles_Listar` y `sp_Roles_Obtener`
- [ ] **No hay N+1**: `sp_PermisosXRoles_ListarPorRol` no se ejecuta una vez por rol al listar
- [ ] La grilla muestra nombre, descripción, cantidad de permisos, **cantidad de usuarios** y
      estado, y los números **coinciden con la base**
- [ ] El detalle sigue mostrando los permisos agrupados por módulo
- [ ] **El buscador funciona**: escribir filtra por nombre y por descripción, sin errores en consola
      y sin quedar en blanco
- [ ] Todas las columnas ordenan en los dos sentidos, incluidas las dos de cantidades
- [ ] Paginación con más de 10 roles
- [ ] Sin `roles/modificar`: la pantalla está en solo lectura y no hay botones de alta, edición ni
      borrado
- [ ] Con la carga fallando (5xx) → `'No se pudieron cargar los roles, intente nuevamente.'` **y un
      botón que reintenta y funciona**
- [ ] `GET /roles/999999` sigue devolviendo **404** con `'El rol no existe.'`
- [ ] **El login y `GET /auth/sesion` siguen funcionando**, y un usuario con dos roles ve los dos
- [ ] Un rol desactivado sigue sin aportar permisos (#25) y el `.catch(() => null)` de
      `rolesDelUsuario` sigue degradando en vez de tumbar el login
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: la grilla, el buscador y las cantidades
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **El buscador está roto y hay que probarlo escribiendo.** Leer el código no muestra el crash;
   una sola letra deja la pantalla en blanco.
2. **`obtener()` de roles corre en cada login y en cada `GET /auth/sesion`**, una vez por rol del
   usuario. Es el método más caliente que toca este tiquete.
3. **Cuidado con el `.catch(() => null)` de `rolesDelUsuario`**: está para que un rol que ya no
   existe degrade en vez de romper la sesión. Si el procedimiento nuevo lanza donde antes no
   lanzaba, hay que verificar que ese camino siga funcionando.
4. **No volver al N+1**: los permisos vienen en la fila, no con una consulta por rol.
5. **La cuenta de usuarios la necesita también la #36** para su mensaje con `{n}`. Coordinar para no
   escribir la misma subconsulta dos veces con criterios distintos.
6. **El resumen por módulo no es "texto crudo"**: el criterio 2 ya está cumplido, no hay que
   rehacerlo.
7. **Enumerar columnas, no `SELECT *`**: es lo que evita publicar una columna nueva sin decidirlo.
8. **Los procedimientos se aplican a mano** tras traer el branch (hay dos nuevos).
9. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve
   500 con `app-paths-manifest.json` corrupto:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
10. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba
    el puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
11. **En el PR usar `Closes #37`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Mismo desajuste que la #34, y ya con precedente: el tablero dice 2 puntos y label sólo `frontend`,
pero el criterio 6 es trabajo de API sobre un método que corre en cada login. La parte de frontend
—buscador, reintento, dos columnas ordenables— sí son dos puntos.

La ventaja es que **la #34 ya pagó el costo de decidir**: forma de los procedimientos, JSON para lo
que es lista, 404 por `THROW`, bloque de error con reintento. Acá es aplicar el mismo molde, así que
si se hace después de que la #34 esté mergeada, el trabajo se reduce a la mitad.

Dos cosas de coordinación:

- **Orden de merge**: #35 → #36 → #37. Los tres tocan `sql/procedimientos/roles.sql`,
  `roles.service.ts` y `app/(main)/roles/page.tsx`; el segundo y el tercero necesitan rebase.
- **La cuenta de usuarios por rol** la piden la #36 (para el mensaje) y la #37 (para la columna).
  Quien vaya primero la deja lista; el otro la usa.

Y algo que **no** es de este tiquete: mover el filtrado y la paginación al servidor. La grilla trae
todos los roles y filtra en el cliente; con la cantidad de roles de un taller está bien. El patrón,
si algún día hace falta, está en la pantalla de permisos.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/37-consultar-roles
# ... trabajo
git add -A && git commit -m "feat(api): lecturas de roles por procedimiento, buscador y reintento (#37)"
git push -u origin feat/37-consultar-roles
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
