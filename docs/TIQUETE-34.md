# Arranque — #34 Consultar y buscar usuarios

> Documento de acción para el tiquete
> [#34 [USR-05] Consultar y buscar usuarios](https://github.com/joseetg05/taller-mecanico/issues/34).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y `docs/TIQUETE-31.md`.
> Estimación del tablero: 2 puntos, prioridad media, labels `frontend`, `usuarios`.
> **Ojo con esa estimación y con esos labels**: el criterio 6 pide dos procedimientos que no
> existen, y eso es trabajo de API sobre el camino más caliente del sistema. Ver §2.a.

---

## 1. Dónde encaja

```
#26 … #31   ciclo de sesión completo     ← mergeados
#32         registrar usuario (USR-01)   ← en revisión
#33         modificar y activar/desactivar (USR-02/03)
  ↓
#34 Consultar y buscar (USR-05)   ← este
```

Cinco de los siete criterios ya se cumplen: la grilla lista, busca, pagina y ordena, y el menú y
la API ya filtran por permiso. Lo que falta es **un mensaje con reintento** y, sobre todo, **mover
las lecturas a procedimientos almacenados**.

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Listar usuario, empleado, correo, roles, estado y último acceso | **Hecho.** Las seis columnas están; el último acceso llegó con la #31 |
| 2 — Buscar por usuario, correo o empleado, sin mayúsculas ni acentos | **Hecho, y gratis** (§2.b) |
| 3 — Paginar y ordenar por **cualquier** columna | **Casi.** Pagina y ordena, menos la columna Roles (§2.c) |
| 4 — Sin permiso: no aparece en el menú y la API responde 403 | **Hecho.** `AppMenu` filtra por permisos y `GET /usuarios` exige `usuarios/consultar` |
| 5 — `'No se pudieron cargar los usuarios, intente nuevamente.'` con reintento | **FALTA** las dos cosas |
| 6 — `sp_Usuarios_Listar`, `sp_Usuarios_Obtener` | **FALTAN los dos, y es el trabajo real** (§2.a) |
| 7 — Diseño (PrimeReact) | Ya construido |

### a) El criterio 6 es casi todo el tiquete

Hoy las dos lecturas las hace el ORM:

```ts
async listar(): Promise<UsuarioRespuesta[]> {
    // Una sola consulta con la relación resuelta: N usuarios no son N+1 lecturas.
    const usuarios = await this.usuarios.find({ relations: { empleado: true, roles: true }, order: { id: 'ASC' } });
    return usuarios.map((usuario) => this.aRespuesta(usuario, this.aRolesAsignados(usuario)));
}

async obtener(id: number): Promise<UsuarioRespuesta> {
    const usuario = await this.buscar(id);                       // findOne + relación empleado
    return this.aRespuesta(usuario, await this.rolesDelUsuario(id));  // roles por SP
}
```

Verificado: **`sp_Usuarios_Listar` y `sp_Usuarios_Obtener` no existen** en
`sql/procedimientos/usuarios.sql`.

Conviene ser claro sobre por qué esto no estaba hecho: la regla del proyecto es que **el ORM no
emita `INSERT`, `UPDATE` ni `DELETE`** — las lecturas por repositorio están permitidas y se usan en
todo el sistema. Este criterio 6 va más allá y pide que también las lecturas de usuarios pasen por
procedimiento. Es una decisión del tiquete, no una deuda: hay que hacerla, pero sabiendo que
**toca el camino más transitado del sistema**.

`obtener()` no la usa sólo la grilla:

| Quién la llama | Para qué |
|---|---|
| `POST /usuarios` (#32) | devolver el usuario recién creado |
| `PATCH /usuarios/:id` y `/estado` (#33) | devolver el usuario actualizado |
| `AuthService.login` (#26) | armar la respuesta pública de la sesión |
| `AuthService.sesionActual` (#27) | `GET /auth/sesion`, en cada carga del front |
| `UsuariosService.credencialDe` (#28) | resolver el nombre para leer la credencial |
| `restablecerContrasenia` (#29) | validar que el usuario existe |

O sea: si `obtener()` cambia de forma, **se toca todo el ciclo de sesión ya mergeado**. Por eso el
plan de pruebas de §5 no se limita a la grilla.

Lo que el procedimiento tiene que devolver, para no perder nada de lo que ya funciona:

- `NombreUsuario`, `Correo`, `EmpleadoID`, `Estado` y **`Empleados.Nombre`** —`Usuarios` no tiene
  columna de nombre desde la #147—, más **`UltimoAcceso`** (#31).
- Los **roles con su nombre**. Hoy `listar()` los trae con la relación y `obtener()` con
  `sp_RolesXUsuarios_ListarPorUsuario`. Con SP hay dos caminos: un segundo recordset, o un
  `STRING_AGG` en la misma fila que la API abre. Cualquiera sirve; lo que **no** puede pasar es
  volver a N+1 —una consulta de roles por usuario—, que es justo lo que el comentario de `listar()`
  evita hoy a propósito.
- **Nada de `ContraseniaHash`, `Sal`, `IntentosFallidos` ni `BloqueadoHasta`**: ésos son de
  `sp_Usuarios_ObtenerPorNombreOCorreo` (#26/#30) y no tienen por qué salir en una lectura pública.

### b) El criterio 2 ya se cumple, y vale saber por qué

La grilla usa el filtro global de PrimeReact:

```tsx
globalFilter={filtro}
globalFilterFields={['usuario', 'nombre', 'correo']}
```

Los tres campos son exactamente los que pide el criterio. Y sobre mayúsculas y acentos, esto es lo
que hace la librería (PrimeReact 10.2.1, `FilterService.contains`, que es el `matchMode` global por
defecto):

```js
var filterValue = ObjectUtils.removeAccents(filter.toString()).toLocaleLowerCase(filterLocale);
var stringValue = ObjectUtils.removeAccents(value.toString()).toLocaleLowerCase(filterLocale);
return stringValue.indexOf(filterValue) !== -1;
```

Quita acentos y baja a minúsculas **de los dos lados**. Así que el criterio 2 no necesita código
—pero **sí necesita prueba**: es un default de la librería, no una decisión nuestra, y conviene
dejar en el PR que se verificó con un dato acentuado (`Mecánico` encontrado escribiendo `mecanico`).

Si el filtrado se mueve al servidor (§7), esto **se pierde**: SQL Server compara según el
_collation_ de la base, y ahí "sin acentos" depende de que sea `_AI`. Es una razón de peso para no
mover el buscador en este tiquete.

### c) "Ordenar por cualquier columna"

Todas las columnas son `sortable` menos **Roles**, y no por olvido: es un arreglo
(`[{ id, nombre }]`), así que hay que elegir por qué se ordena. Opciones, de menos a más útil:

- por **cantidad** de roles;
- por el **primer rol** en orden alfabético;
- por el texto que se muestra en la celda.

Cualquiera cumple el criterio si se elige a conciencia; en PrimeReact se resuelve con `sortField`
apuntando a un campo derivado o con `sortFunction` en la columna. Y hay que probar los dos
sentidos, como se hizo en la #31 con los `'Nunca'`.

### Piezas que ya existen y conviene reutilizar

- **`sp_RolesXUsuarios_ListarPorUsuario`** (#24): si el nuevo `sp_Usuarios_Obtener` no devuelve los
  roles, éste sigue sirviendo.
- **`sp_Permisos_Listar`** y la pantalla de permisos: **ya paginan y ordenan contra el servidor**.
  Es el patrón a mirar si algún día la grilla de usuarios se mueve al servidor (§7), y también un
  ejemplo de cómo se ve un SP de lectura con filtros en este proyecto.
- **`cargarUsuarios` / `cargarCatalogos`** (separadas en la #26): el criterio 5 es sobre la
  primera, y ya está aislada.
- **`data/usuarios.ts`** (#32): donde va el literal nuevo.

---

## 3. Criterios de aceptación

1. Cuando el Administrador abre `/usuarios`, el sistema debe listar los usuarios con nombre de
   usuario, empleado asociado, correo, roles, estado y último acceso (USR-05, RF-010).
2. Cuando escribe en el buscador, el sistema debe filtrar por nombre de usuario, correo o nombre
   del empleado, sin distinguir mayúsculas ni acentos.
3. Cuando la lista supera los registros de una página, el sistema debe paginar y permitir ordenar
   por cualquier columna (RF-078, RNF-017, RNF-020).
4. Cuando el usuario autenticado no tiene el permiso de consultar usuarios, el sistema no debe
   mostrar la opción en el menú y la API debe rechazar la consulta con 403.
5. Si la consulta falla, el sistema debe mostrar
   `'No se pudieron cargar los usuarios, intente nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Usuarios_Listar`, `sp_Usuarios_Obtener`—,
   versionados en `sql/procedimientos/usuarios.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) Los dos procedimientos

```sql
sp_Usuarios_Listar               -- todos, con empleado, roles y último acceso
sp_Usuarios_Obtener @UsuarioID   -- uno, la misma forma
```

Decisiones a tomar **antes** de escribirlos:

- **Cómo viajan los roles**: segundo recordset o `STRING_AGG` en la fila. Lo que se elija tiene que
  servir para los dos procedimientos, porque `aRespuesta()` es una sola función.
- **Qué pasa si el usuario no existe** en `sp_Usuarios_Obtener`: hoy `buscar()` lanza
  `NotFoundException('El usuario no existe.')` y **muchos caminos dependen de ese 404**. Lo natural
  es `THROW 50202`, que el `ejecutar()` del servicio ya traduce a ese mismo 404.
- **El orden de `sp_Usuarios_Listar`**: hoy es `ORDER BY id ASC`. Mantenerlo — la grilla ordena en
  el cliente y cambiar el orden base cambia lo que se ve al abrir la pantalla.
- **`UltimoAcceso` sigue saliendo como `datetime2`** y la conversión la resuelve el `useUTC: true`
  de la conexión (#31). No hay que formatear en SQL: el contrato es ISO con `Z`.

### b) El criterio 5: mensaje y reintento

Hoy un fallo de carga muestra el mensaje del backend en un toast y la grilla queda vacía con
`'No hay usuarios cargados.'` — que es engañoso: no es que no haya, es que no se pudieron traer.

Hace falta:

- el literal `'No se pudieron cargar los usuarios, intente nuevamente.'` (mismo criterio que la #32
  y la #33: un 5xx no puede mostrar el texto interno del servidor — está el patrón
  `detalleDelFallo`);
- **una forma de reintentar**. Lo más honesto es un estado de error en la propia grilla —un
  `Message` con un botón 'Reintentar' que vuelva a llamar a `cargarUsuarios()`— en vez de un toast
  que se va en cuatro segundos y deja la pantalla vacía sin explicación.

### c) La columna Roles ordenable

Ver §2.c: elegir el criterio, implementarlo con `sortField` o `sortFunction`, y probar los dos
sentidos.

### d) El modo mock

`usuariosLocal.listar` y `obtener` ya devuelven la forma correcta; si cambia lo que devuelve la API
—por ejemplo, si los roles pasan a viajar de otra manera— hay que mantener el mock alineado. El
criterio 5 se puede probar en el mock haciendo fallar la lectura a mano.

---

## 5. Cómo verificar

Este tiquete toca `obtener()`, así que la verificación **no es sólo la grilla**: hay que volver a
pasar el ciclo de sesión completo.

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -c $C -o /dev/null -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}'

# criterio 1 y 6: la lista trae todo lo que la grilla muestra
curl -s -b $C $A/usuarios | python3 -m json.tool | head -30
Q "SELECT OBJECT_NAME(object_id), execution_count FROM sys.dm_exec_procedure_stats
   WHERE OBJECT_NAME(object_id) IN ('sp_Usuarios_Listar','sp_Usuarios_Obtener')"

# criterio 6: que no haya vuelto el N+1 — una lectura de la lista, no una por usuario
Q "SELECT OBJECT_NAME(object_id), execution_count FROM sys.dm_exec_procedure_stats
   WHERE OBJECT_NAME(object_id) = 'sp_RolesXUsuarios_ListarPorUsuario'"

# criterio 4: sin el permiso
curl -s -b /tmp/sinpermiso.txt -o /dev/null -w "sin permiso: %{http_code}\n" $A/usuarios   # 403

# el ciclo de sesión sigue en pie (todo esto usa `obtener`)
curl -s -b $C -o /dev/null -w "sesion:   %{http_code}\n" $A/auth/sesion
curl -s -b $C -o /dev/null -w "alta:     %{http_code}\n" -X POST $A/usuarios \
  -H 'Content-Type: application/json' \
  -d '{"usuario":"qa34","correo":"qa34@taller.local","contrasenia":"qaClave341","empleadoId":1,"rolesIds":[1]}'
curl -s -b $C -o /dev/null -w "edicion:  %{http_code}\n" -X PATCH $A/usuarios/<id> \
  -H 'Content-Type: application/json' -d '{"correo":"qa34b@taller.local"}'
curl -s -b $C -o /dev/null -w "estado:   %{http_code}\n" -X PATCH $A/usuarios/<id>/estado \
  -H 'Content-Type: application/json' -d '{"activo":false}'
curl -s -b $C -o /dev/null -w "restablecer: %{http_code}\n" -X POST $A/usuarios/<id>/contrasenia
curl -s -o /dev/null -w "404 esperado: %{http_code}\n" -b $C $A/usuarios/999999
```

Y en el navegador, con un dato acentuado a mano para el criterio 2:

```bash
Q "UPDATE Empleados SET Nombre = 'Mecánico de prueba' WHERE EmpleadoID = <id>"
# buscar 'mecanico' (sin tilde) y 'MECÁNICO' (mayúsculas) tiene que encontrarlo
```

Checklist antes de pedir revisión:

- [ ] `sys.dm_exec_procedure_stats` muestra `sp_Usuarios_Listar` y `sp_Usuarios_Obtener`
- [ ] La grilla muestra las seis columnas, con los roles como chips y el último acceso en hora
      local (#31) — sin regresiones
- [ ] Un usuario sin ingresos sigue mostrando `'Nunca'` y quedando al final del orden descendente
- [ ] Buscar `mecanico` encuentra `Mecánico`, y `ADMIN` encuentra `admin`
- [ ] El buscador filtra por los tres campos: usuario, correo y nombre del empleado
- [ ] Paginación con más de 10 usuarios, y **todas** las columnas ordenables en los dos sentidos,
      incluida Roles
- [ ] Sin `usuarios/consultar`: la opción no está en el menú y `GET /usuarios` responde 403
- [ ] Con la carga fallando (5xx) → `'No se pudieron cargar los usuarios, intente nuevamente.'`
      **y un botón que reintenta y funciona**
- [ ] **No volvió el N+1**: `sp_RolesXUsuarios_ListarPorUsuario` no se ejecuta una vez por usuario
      al abrir la lista
- [ ] El hash, la sal y las columnas del bloqueo **no** salen en la respuesta de la lista
- [ ] Ciclo de sesión intacto: login, `GET /auth/sesion`, logout, cambio de contraseña propio (#28),
      restablecimiento (#29), bloqueo por intentos (#30) y último acceso (#31)
- [ ] Alta, edición, cambio de estado y borrado siguen devolviendo el usuario correcto
- [ ] `GET /usuarios/999999` sigue respondiendo **404** con `'El usuario no existe.'`
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: la grilla y el buscador funcionan igual
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] La semilla quedó intacta y los datos de prueba, borrados
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **`obtener()` la usan seis caminos**, casi todos del ciclo de sesión ya mergeado. Cambiarle la
   forma sin volver a probar login, sesión, contraseñas y bloqueo es la manera más rápida de romper
   la Fase 1.
2. **No volver al N+1.** El comentario de `listar()` está ahí por algo: resolver los roles usuario
   por usuario convierte una pantalla en N consultas.
3. **La lectura pública no devuelve credenciales.** `ContraseniaHash` es `select: false` en la
   entidad justamente para que no salga por descuido; un `SELECT *` en el procedimiento nuevo
   perdería esa red de seguridad.
4. **El 404 de `obtener` es contrato.** Varios endpoints dependen de él; con SP, `THROW 50202`.
5. **`'No hay usuarios cargados.'` no es un error.** Hoy es lo único que se ve cuando la carga
   falla, y hace pensar que la base está vacía.
6. **Los acentos los está resolviendo PrimeReact, no nosotros** (§2.b). Si el filtrado se mueve al
   servidor, eso pasa a depender del _collation_ de la base.
7. **Ordenar Roles necesita una decisión**, no un `sortable` a secas: es un arreglo.
8. **La estimación de 2 puntos y el label sólo-`frontend` no reflejan el criterio 6.** Vale
   plantearlo antes de arrancar: o se ajusta el tiquete, o se asume que son más puntos de los que
   dice el tablero.
9. **Los procedimientos se aplican a mano** tras traer el branch.
10. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve
    500 con `app-paths-manifest.json` corrupto:
    `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
11. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba
    el puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
12. **En el PR usar `Closes #34`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

El tablero dice 2 puntos y `frontend`; la parte de frontend son **el mensaje con reintento y la
columna Roles ordenable**, que sí son dos puntos. El criterio 6 es otra cosa: reescribir las dos
lecturas de usuarios como procedimientos y volver a validar todo lo que depende de `obtener()`.

Vale decidir explícitamente, y dejarlo escrito en el PR:

- **Hacerlo completo**, aceptando que el tiquete es más grande de lo estimado. Es lo que pide el
  criterio 6 y deja la convención de procedimientos parejo para `Usuarios`.
- **O separar**: cumplir 1–5 y 7 acá, y llevar el criterio 6 a un tiquete propio de "lecturas de
  usuarios por procedimiento". Tiene la ventaja de no mezclar un cambio riesgoso con mejoras de
  pantalla, y la desventaja de dejar el tiquete sin cerrar del todo.

Lo que **no** conviene es hacerlo a medias: mover `listar()` y dejar `obtener()` con el ORM deja el
código con dos criterios distintos para lo mismo.

Y una cosa que **no** es de este tiquete: **ordenar y filtrar del lado del servidor**. La grilla
trae todos los usuarios y filtra en el cliente; con la cantidad de usuarios de un taller eso está
bien, y el criterio 3 no pide paginación del servidor. Cuando haga falta, el patrón está en la
pantalla de permisos (`sp_Permisos_Listar` con búsqueda, orden y paginación) — y ahí habría que
revisar el criterio 2, porque los acentos pasarían a depender del _collation_.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/34-consultar-y-buscar-usuarios
# ... trabajo
git add -A && git commit -m "feat(api): lecturas de usuarios por procedimiento y reintento de la lista (#34)"
git push -u origin feat/34-consultar-y-buscar-usuarios
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
