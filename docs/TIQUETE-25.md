# Arranque — #25 Autorización por permisos en la API

> Documento de acción para el tiquete
> [#25 [SEG-07] Autorización por permisos en la API](https://github.com/joseetg05/taller-mecanico/issues/25).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md` y `docs/plantilla-tiquetes.md`.

---

## 1. Por qué este tiquete importa más que los otros

Hasta ahora los permisos controlan **la interfaz**. La API está abierta: cualquiera con la URL
puede listar, crear o borrar usuarios sin autenticarse.

```bash
# esto funciona hoy, sin sesión ni credenciales
curl -X DELETE http://localhost:3001/api/usuarios/2
```

El enunciado es explícito: *"La falta de implementación de autenticación, autorización, órdenes de
trabajo, inventario, ventas o facturación implicará que el proyecto se considere incompleto."*
Y la rúbrica le asigna **15 %** a usuarios, roles, permisos y seguridad.

Se saltea #24 (roles N:M) a propósito: este tiquete no lo necesita, porque la cadena de permisos
se resuelve por `RolesXUsuarios` → `PermisosXRoles`, que ya funciona con uno o varios roles.

---

## 2. El problema de fondo: la API no sabe quién llama

Esto no está en los criterios, pero es lo primero que hay que resolver.

| Pieza | Estado |
|---|---|
| `POST /api/auth/login` | Valida credenciales y devuelve `{ usuario, rol }`. **No emite ningún token** |
| El front | Guarda `{ usuarioId }` en `localStorage` y **no manda nada** en las peticiones |
| `services/api/cliente.ts` | Sólo envía `Content-Type`. Sin `Authorization`, sin cookies |
| Guards en la API | **No existe ninguno** |

Los criterios hablan de "sesión válida", pero hoy no hay sesión del lado del servidor. **Hay que
introducir el mecanismo de identidad**, y esa es la decisión que abre el tiquete.

### La decisión

**¿Cookie de sesión o JWT?**

El enunciado empuja hacia cookies:

- **RNF-001**: "mecanismo de autenticación seguro **basado en sesiones**"
- **RNF-006**: "protección contra solicitudes no autorizadas (**CSRF**)" — un ataque que sólo tiene
  sentido si la credencial viaja en cookie
- **RNF-007**: "**sesiones seguras** y HTTPS"

Los tres apuntan a lo mismo, y RNF-006 sería difícil de justificar con JWT en un header.

**Recomendación: cookie de sesión `httpOnly`.**

| | Cookie de sesión | JWT en header |
|---|---|---|
| RNF-001 y RNF-007 | Encaja literal | Hay que argumentarlo |
| RNF-006 (CSRF) | Aplica y se implementa | Queda sin sentido |
| Revocar al desactivar (criterio 5) | Inmediato: se invalida la sesión | Hay que esperar la expiración o mantener una lista negra |
| Configuración | `credentials: true` en CORS y en `fetch` | Sólo un header |
| XSS | La cookie `httpOnly` no es legible por scripts | `localStorage` sí lo es |

Si se elige JWT, hay que dejar documentado por qué RNF-006 no aplica.

### Consecuencias de elegir cookies

- **CORS**: `credentials: true` en la API y `origin` explícito (ya está restringido a `:3000`).
  Con `credentials` no se puede usar `origin: '*'`.
- **El front**: `fetch` necesita `credentials: 'include'` en `services/api/cliente.ts`.
- **La cookie**: `httpOnly`, `sameSite: 'lax'`, y `secure` cuando se despliegue con HTTPS (#142).
- **El front deja de guardar la sesión**: `localStorage` con `{ usuarioId }` ya no hace falta;
  `usuarioDeLaSesion()` pasa a preguntarle a la API por el usuario actual
  (`GET /api/auth/sesion` o similar).

---

## 3. Criterios de aceptación

1. Cuando llega una petición sin sesión válida a cualquier endpoint distinto de `/api/auth/login`
   y `/api/health`, el sistema debe responder 401 con `'No autenticado.'` (RF-007, RNF-003).
2. Cuando el usuario autenticado no posee el permiso que exige el endpoint, el sistema debe
   responder 403 con `'No tiene permiso para realizar esta acción.'` y registrar el intento en la
   bitácora (AUD-01).
3. Cuando un endpoint se declara con su permiso requerido mediante decorador, el guard debe
   resolver los permisos del usuario a partir de sus roles activos y validarlos en el servidor,
   sin confiar en lo que envíe el cliente.
4. Cuando la guarda del frontend oculta una opción, la API debe rechazar igualmente la operación
   si se invoca directamente: la validación del cliente es de experiencia de usuario, no de
   seguridad.
5. Si el usuario fue desactivado o su rol fue desactivado durante la sesión, el sistema debe
   rechazar la siguiente petición con 401 y forzar el cierre de sesión.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Permisos_ListarPorUsuario`—, versionados en
   `sql/procedimientos/usuarios.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system actual.

---

## 4. Lo que hay que construir

### a) El procedimiento

`sql/procedimientos/usuarios.sql` (archivo nuevo):

```sql
sp_Permisos_ListarPorUsuario @UsuarioID
```

Devuelve los nombres de permiso del usuario recorriendo
`Usuarios` → `RolesXUsuarios` → `Roles` → `PermisosXRoles` → `Permisos`, filtrando por:

- `Usuarios.Estado = 1` — un usuario desactivado no tiene permisos
- `Roles.Estado = 1` — un rol desactivado no aporta permisos (criterio 5)
- `Permisos.Estado = 1` — un permiso desactivado no cuenta

Si el usuario está desactivado o no tiene roles activos, devuelve vacío. El guard interpreta ese
vacío como sesión inválida y responde 401.

Funciona igual con uno o varios roles, así que **no depende de #24**.

### b) El mecanismo de sesión

Login guarda la sesión del lado del servidor y devuelve la cookie. Sumar:

- `POST /api/auth/login` — ya existe; ahora además abre la sesión
- `POST /api/auth/logout` — invalida la sesión del servidor (cubre #27, SEG-02)
- `GET /api/auth/sesion` — devuelve el usuario y sus permisos actuales; es lo que el front va a
  usar en lugar de leer `localStorage`

### c) El guard y el decorador

```ts
@RequierePermiso('usuarios/modificar')
@Patch(':id')
actualizar(...) { }
```

- Guard **global**, con lista blanca explícita para `/api/auth/login` y `/api/health`
  (criterio 1). Global y no opt-in: si se olvida un decorador, el endpoint queda cerrado en vez
  de abierto.
- Un endpoint sin decorador de permiso exige **estar autenticado** pero no un permiso puntual.
- Los permisos se resuelven **en cada petición** con el SP. Cachear en la sesión rompería el
  criterio 5, porque un cambio de permisos no tendría efecto hasta volver a entrar.

### d) Los permisos de cada endpoint

Hay que decorar lo que ya existe. El catálogo tiene las claves; el mapeo natural es:

| Endpoint | Permiso |
|---|---|
| `GET /api/usuarios` | `usuarios/consultar` |
| `POST /api/usuarios` | `usuarios/registrar` |
| `PATCH /api/usuarios/:id` | `usuarios/modificar` |
| `DELETE /api/usuarios/:id` | `usuarios/desactivar` |
| `GET /api/roles`, `/api/permisos` | `roles/consultar`, `permisos/consultar` |
| `POST`, `PATCH`, `DELETE` de roles y permisos | `.../registrar`, `.../modificar`, `.../desactivar` |
| `GET /api/empleados` | `usuarios/consultar` (alimenta el desplegable de usuarios) |

### e) La bitácora del criterio 2

`sp_Bitacoras_Insertar` es de **#128 y todavía no existe**. Dos caminos:

- **Crearlo acá** con los campos que ya define la tabla `Bitacoras`, y que #128 lo reutilice y le
  agregue el resto de los eventos. Encaja con la regla de "un SP se crea una sola vez".
- Dejar el registro para #128 y cumplir el criterio 2 sólo con el 403.

La primera opción es la que respeta el criterio tal como está escrito. Registrar al menos:
usuario, fecha y hora, IP, módulo, acción, y el permiso que faltaba.

### f) El frontend

- `services/api/cliente.ts`: `credentials: 'include'`.
- Un `401` de la API debe **cerrar la sesión y redirigir a `/auth/login`**, en un solo lugar del
  cliente HTTP y no repartido por las pantallas (criterio 5).
- Un `403` debe mostrar `'No tiene permiso para realizar esta acción.'` en el toast.
- `services/sesion.ts`: dejar de leer `localStorage` y preguntarle a `GET /api/auth/sesion`.
  **Ojo**: el modo mock sigue usando `localStorage`, así que la rama de `usaApi` tiene que
  quedar clara.

---

## 5. Cómo verificar

El corazón de este tiquete es que **la API rechace por su cuenta**. La prueba no es visual:

```bash
# 1. sin sesión, cualquier endpoint protegido
curl -i http://localhost:3001/api/usuarios                 # 401 'No autenticado.'
curl -i -X DELETE http://localhost:3001/api/usuarios/2     # 401, no 204

# 2. con sesión de un rol sin permiso de edición
curl -c galletas.txt -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"operador","contrasenia":"..."}'
curl -b galletas.txt -i -X DELETE http://localhost:3001/api/usuarios/2   # 403

# 3. la lista blanca sigue abierta
curl -i http://localhost:3001/api/health                   # 200
```

Checklist antes de pedir revisión:

- [ ] Sin sesión: todo endpoint distinto de login y health responde **401 'No autenticado.'**
- [ ] Con sesión pero sin el permiso: **403 'No tiene permiso para realizar esta acción.'**
- [ ] El 403 quedó registrado en `Bitacoras` con usuario, IP, módulo y permiso faltante
- [ ] **Desactivar al usuario con la sesión abierta** → la siguiente petición responde 401 y el
      front lo saca a `/auth/login`
- [ ] **Desactivar el rol del usuario** → mismo resultado
- [ ] **Quitarle un permiso al rol** → la petición que lo requería empieza a fallar sin volver a
      entrar (prueba de que no se cachea)
- [ ] Un endpoint nuevo sin decorador queda **cerrado**, no abierto
- [ ] `sys.dm_exec_procedure_stats` muestra ejecuciones de `sp_Permisos_ListarPorUsuario`
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps
- [ ] El modo mock sigue funcionando sin `NEXT_PUBLIC_API_URL`

---

## 6. Trampas

1. **El guard tiene que ser global.** Si es opt-in, el endpoint al que se le olvide el decorador
   queda abierto, y ese es exactamente el agujero que este tiquete viene a cerrar.
2. **No cachear los permisos en la sesión.** Rompe el criterio 5 y el checklist lo verifica.
3. **CORS con `credentials: true` no admite `origin: '*'`.** Si se rompe el login desde el
   navegador, mirar ahí primero.
4. **El login y el health deben quedar fuera del guard**, o no se puede ni entrar.
5. **`Usuarios.Estado`, `Roles.Estado` y `Permisos.Estado`**: los tres filtran. Olvidar uno deja
   permisos vivos que deberían estar apagados.
6. **No corras `npm run build` con el dev server levantado**: rompe `.next`.
7. **Los procedimientos se aplican a mano.** Este tiquete agrega `sql/procedimientos/usuarios.sql`:
   quien traiga el branch tiene que aplicarlo o la API falla.
8. **Cuidado con romper el modo mock.** Al cambiar `services/sesion.ts`, la rama de `localStorage`
   tiene que seguir funcionando sin API.

---

## 7. Flujo

```bash
git checkout main && git pull
git checkout -b feat/25-autorizacion-api
# ... trabajo
git add -A && git commit -m "feat(api): autorizacion por permisos con guard global (#25)"
git push -u origin feat/25-autorizacion-api
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
En commits y PRs **no se menciona la herramienta de IA**.
