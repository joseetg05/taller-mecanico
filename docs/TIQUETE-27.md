# Arranque — #27 Cerrar sesión de forma segura

> Documento de acción para el tiquete
> [#27 [SEG-02] Cerrar sesión de forma segura](https://github.com/joseetg05/taller-mecanico/issues/27).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md` y `docs/plantilla-tiquetes.md`.
> Estimación del tablero: 2 puntos, prioridad alta, labels `frontend`, `backend`, `seguridad`.

---

## 1. Dónde encaja

```
#22 Catálogo de permisos    #23 Permisos por rol
#25 Guard de la API         #24 Roles N:M por usuario
#26 Login con usuario o correo (+ #31 último acceso)     ← todos mergeados
  ↓
#27 Cerrar sesión de forma segura    ← este
  ↓
#28 Cambiar contraseña propia    #29 Restablecer contraseña    #30 Bloqueo por intentos
```

Segundo tiquete del ciclo de sesión. Es el par simétrico de la #26: ahí se abre la sesión y
se audita el ingreso, acá se cierra y se audita la salida.

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Invalidar la sesión **en el servidor** | **Hecho** en #25. `POST /api/auth/logout` → 204, borra la sesión del `SesionesService` y la cookie |
| 2 — Redirigir a `/auth/login` | **Hecho.** `AppTopbar.cerrar()` hace `salir()` y `router.replace('/auth/login')` |
| 2 — Limpiar **todo** dato de sesión del cliente | **A medias.** En modo API no se llama a `olvidarSesionLocal()`: si quedó un `taller.sesion` de una corrida en modo mock, sobrevive al logout |
| 3 — El botón **atrás** no debe mostrar pantallas protegidas | **FALTA, y hoy falla de verdad.** Ver abajo |
| 4 — Registrar el cierre en la bitácora con IP | **FALTA.** Hoy se auditan los 403 (#25) y los ingresos (#26), no las salidas |
| 5 — Mensaje cuando falla la invalidación | **FALTA.** Peor: hoy el fallo se esconde a propósito |
| 6 — Diseño (PrimeReact) | Libre |

### El criterio 3, medido

Con la sesión abierta en `/usuarios`, botón 'Cerrar sesión', y después atrás en el navegador:

```
ruta:    /
sesión:  GET /api/auth/sesion -> 401     (el servidor ya no la conoce: la invalidación funcionó)
pantalla: dashboard completo, con el menú Usuarios / Roles / Catálogo de permisos pintado
```

La guarda **no** lo saca: el navegador restauró la página del cache de navegación sin volver a
montar React, así que `SesionProvider` no se re-ejecuta y `GuardaDeAcceso` nunca reevalúa nada.
Los datos que se vean ahí son los que ya estaban en el DOM, pero para el criterio eso es
exactamente lo que no puede pasar.

Ojo con cómo se verifica: **recargar no sirve** (ahí sí redirige bien). Hay que usar el botón
atrás de verdad.

### El criterio 5, y por qué hoy es imposible

```ts
// services/sesion.ts
export async function cerrarSesion(): Promise<void> {
    if (usaApi) {
        await authApi.logout().catch(() => undefined);   // <- el fallo se traga acá
        return;
    }
    olvidarSesionLocal();
}
```

`salir()` no puede distinguir "se cerró todo bien" de "el servidor no contestó", así que el
mensaje del criterio 5 no tiene de dónde salir. Y el topbar todavía no tiene ningún `<Toast>`
donde mostrarlo.

### Piezas que ya existen y conviene reutilizar

- **`BitacorasService.registrar(evento)`**: la #26 ya registra el ingreso con `modulo: 'auth'`,
  `accion: 'Inicio de sesión'` e IP. El cierre es la misma llamada con otra acción, sin SQL nuevo.
- **`sp_Bitacoras_Insertar`** ya existe (#25). **Este tiquete no crea procedimientos** — por eso
  el issue no tiene criterio de SPs —, pero sigue valiendo la regla: la escritura va por el SP,
  no por el ORM.
- **`SesionesService.cerrar(identificador)`** y **`cerrarLasDe(usuarioId)`**. La segunda no la usa
  nadie todavía: es para #28 y #29 (cambiar o restablecer la contraseña debería cerrar las demás
  sesiones). No borrarla.
- **`AuthController.direccionIp()`**, agregado en la #26 — y duplicado, porque `PermisosGuard`
  tiene el suyo idéntico. Unificarlo en un solo helper es trabajo natural de este tiquete.

---

## 3. Criterios de aceptación

1. Cuando el usuario presiona 'Cerrar sesión', el sistema debe invalidar la sesión en el
   servidor, no solamente borrarla del navegador (SEG-02, RF-002, RNF-001).
2. Cuando la sesión se cierra, el sistema debe redirigir a `/auth/login` y limpiar todo dato de
   sesión almacenado en el cliente.
3. Cuando el usuario intenta volver atrás en el navegador después de cerrar sesión, el sistema no
   debe mostrar información de pantallas protegidas.
4. Cuando se cierra la sesión, el sistema debe registrar el evento en la bitácora de auditoría con
   usuario, fecha, hora y dirección IP (AUD-01).
5. Si la invalidación en el servidor falla, el sistema debe cerrar igualmente la sesión local y
   mostrar `'Se cerró la sesión localmente, pero no se pudo notificar al servidor.'`
6. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) La bitácora del cierre (criterio 4)

El guard deja el usuario de la petición en `peticion.usuarioAutenticado`, y `logout` **exige
sesión válida**, así que el `@UsuarioActual()` está disponible: hay que leerlo **antes** de
destruir la sesión y pasarlo junto con la IP.

```ts
bitacoras.registrar({ usuarioId, direccionIp, modulo: 'auth', accion: 'Cierre de sesión', ... })
```

`FechaHora` la pone la base (`DEFAULT SYSDATETIME()`), así que "fecha y hora" del criterio ya
viene resuelto. Como en la #26: **si la bitácora falla, la sesión se cierra igual** —
`registrar` ya se traga sus propios errores.

### b) El mensaje del criterio 5, y el 401 que **no** es un fallo

`cerrarSesion()` tiene que dejar de esconder el error: que devuelva si pudo notificar al
servidor (por ejemplo `{ notificado: boolean }`) y que `salir()` lo propague hasta el topbar,
que muestra el toast. En todos los casos la sesión local se cierra y se redirige: el mensaje
informa, no bloquea.

La parte fina es cuándo mostrarlo. Medido hoy:

| Situación | Respuesta de `POST /auth/logout` |
|---|---|
| Sesión válida | **204** |
| Logout repetido, o cookie vencida | **401** |
| Sin cookie | **401** |

Un **401 no es un fallo del servidor**: significa que la sesión ya no existía (venció, o la
cerró otra pestaña). Tratarlo como error mostraría el mensaje del criterio 5 justo cuando todo
salió bien. El mensaje es para lo que impide invalidar: fallo de red o 5xx.

Ese 401 no redirige por su cuenta porque `authApi.logout` va con `redirigirEn401: false`;
dejarlo así, o el logout entraría en un bucle contra `/auth/login`.

### c) El botón atrás (criterio 3)

Es el trabajo real del tiquete. Dos frentes, y conviene atacar los dos:

- **Invalidar el cache del router** al salir: además del `router.replace('/auth/login')`, un
  `router.refresh()` para que el App Router no sirva la pantalla protegida desde su cache.
- **Revalidar al volver a la página**: el cache de navegación del navegador restaura el DOM sin
  remontar React, así que `GuardaDeAcceso` no se enteraría nunca. Escuchar `pageshow`
  (`event.persisted`) o `visibilitychange` para releer la sesión y, si no vale, sacar al usuario.

Es la misma guarda de siempre: sigue siendo UX, no seguridad. Los datos ya renderizados no
vuelven a pedirse; lo que se corrige es que la pantalla no quede a la vista.

### d) Limpiar todo dato local (criterio 2)

`salir()` debería llamar a `olvidarSesionLocal()` **en los dos modos**, no sólo en el mock: la
clave `taller.sesion` puede haber quedado de una corrida anterior sin API.

Cuidado con qué se borra: en modo mock `localStorage` **es la base de datos** (usuarios, roles,
semilla). Un `localStorage.clear()` borraría los datos del sistema, no la sesión. Sólo la clave
de sesión.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/cookies.txt

# criterio 1: la sesión muere en el servidor
curl -s -c $C -o /dev/null -w "login   %{http_code}\n" -X POST $A/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"admin","contrasenia":"admin123"}'
curl -s -b $C -o /dev/null -w "logout  %{http_code}\n" -X POST $A/auth/logout   # 204
curl -s -b $C -o /dev/null -w "sesion  %{http_code}\n" $A/auth/sesion           # 401
curl -s -b $C -o /dev/null -w "repetir %{http_code}\n" -X POST $A/auth/logout   # 401, no es un fallo

# criterio 4: el cierre queda auditado con IP
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P 'Taller_2026!' \
  -C -d tiusr23pl_TallerMecanicoDB -Q \
  "SELECT TOP 5 UsuarioID, DireccionIP, Modulo, Accion, FechaHora FROM Bitacoras ORDER BY BitacoraID DESC"
```

Para el criterio 5 sin tocar código: cerrar la API con la sesión abierta en el navegador y
apretar 'Cerrar sesión' — tiene que salir al login **y** mostrar el mensaje.

Checklist antes de pedir revisión:

- [ ] `POST /auth/logout` con sesión → 204; `GET /auth/sesion` después → 401
- [ ] Fila nueva en `Bitacoras` con el usuario, la IP y `Accion = 'Cierre de sesión'`
- [ ] Con la API caída: se sale al login y aparece
      `'Se cerró la sesión localmente, pero no se pudo notificar al servidor.'`
- [ ] Un logout repetido (401) **no** muestra ese mensaje
- [ ] Con la bitácora rota a propósito, el logout se completa igual
- [ ] **Botón atrás** después de cerrar sesión: no queda a la vista ninguna pantalla protegida
      (probar con el botón, no recargando)
- [ ] Después del logout no queda `taller.sesion` en `localStorage`, y en modo mock la semilla
      de datos **sigue estando**
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: 'Cerrar sesión' sigue funcionando y no muestra el
      mensaje del criterio 5 (no hay servidor al que notificar)
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **El 401 del logout no es un error.** Es "ya no había sesión". Si dispara el mensaje del
   criterio 5, el mensaje aparece en el caso feliz.
2. **Leer el usuario antes de cerrar la sesión**, o la bitácora se queda sin `UsuarioID`.
3. **El fallo al auditar no puede impedir el cierre.** Igual que en la #26: quedarse dentro del
   sistema porque no se pudo escribir un registro es lo peor de los dos mundos.
4. **No usar `localStorage.clear()`**: en modo mock ahí viven los datos del sistema. Se borra la
   clave de sesión, nada más.
5. **Recargar no prueba el criterio 3.** Recargando la guarda funciona bien; el agujero aparece
   sólo con el botón atrás, porque el navegador restaura la página sin remontar React.
6. **No sacar `redirigirEn401: false`** de `authApi.logout`, o el 401 del logout manda al login
   en loop.
7. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front empieza
   a devolver 500 con `app-paths-manifest.json` corrupto, la receta es
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
8. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba
   el puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
9. **Este tiquete no crea procedimientos**: `sp_Bitacoras_Insertar` ya existe y se reutiliza. No
   hay nada que aplicar a mano tras traer el branch.
10. **En el PR usar `Closes #27`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Chico y bien delimitado: una llamada a la bitácora, un mensaje que hoy está tapado y el arreglo
del botón atrás.

Dos cosas que aparecen al lado y **no** son de este tiquete:

- **Expiración por inactividad.** `SesionesService` ya caduca a las 8 horas, pero el front no
  avisa: el usuario se entera con un 401 en la próxima acción. Es material para su propio
  tiquete, no para éste.
- **`cerrarLasDe(usuarioId)`**, que sigue sin usarse. Le toca a #28 y #29: cambiar o restablecer
  una contraseña debería cerrar las sesiones abiertas de ese usuario.

Sí conviene aprovechar el paso para **unificar el helper `direccionIp`**, hoy duplicado entre
`PermisosGuard` y `AuthController`: con el logout serían tres copias del mismo `slice(0, 45)`.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/27-cerrar-sesion-segura
# ... trabajo
git add -A && git commit -m "feat(web): cerrar sesion de forma segura (#27)"
git push -u origin feat/27-cerrar-sesion-segura
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
