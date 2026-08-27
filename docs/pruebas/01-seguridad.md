# Pruebas de seguridad y control de acceso — #143 (PRU-01)

Evidencia de las pruebas de seguridad pedidas por el #143. Sigue la regla de
`docs/GUIA-DE-PRUEBAS.md`: **un 200 (o un 401/403) no es una prueba** — cada caso se
verifica contra la respuesta real de la API y, cuando aplica, contra la base.

**Entorno:** API real en `http://localhost:3001/api`, apuntando al hosting
(`tiusr23pl.cuc-carrera-ti.ac.cr`, ver `apps/api/.env`). Usuario `admin`/`admin123`
para las pruebas que requieren superusuario. Para las pruebas de permisos limitados
se creó un rol y un usuario de prueba (quedan en la base, igual que el resto de los
datos de prueba de esta sesión):

- Rol id `10`, "Recepcionista (prueba PRU-01)", permisos `["clientes/consultar", "citas/consultar"]` únicamente.
- Usuario id `3`, `prueba.limitado` / `Prueba2026!`, vinculado al empleado 14 (Luis Mora Araya) con ese rol.

---

## 1. Login correcto

**Caso:** iniciar sesión con credenciales válidas.

**Pasos:** `POST /api/auth/login` con `{"usuario":"admin","contrasenia":"admin123"}`.

**Resultado esperado:** `200`, se devuelve el usuario, sus roles y la lista de
permisos resuelta.

**Resultado obtenido:** `200`. Respuesta incluye `usuario.usuario: "admin"` y el
arreglo `permisos` con el permiso completo del rol Administrador.

**Evidencia:**
```
$ curl -s -c cookies_admin.txt -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"usuario":"admin","contrasenia":"admin123"}' -w "\nHTTP:%{http_code}\n"

{"usuario":{"id":1,"usuario":"admin", ... }, "permisos":[...], "debeCambiarContrasenia":false}
HTTP:200
```

---

## 2. Login incorrecto

**Caso:** iniciar sesión con la contraseña equivocada.

**Pasos:** `POST /api/auth/login` con `{"usuario":"admin","contrasenia":"clave-incorrecta"}`.

**Resultado esperado:** `401`, mensaje genérico que no distingue si el usuario existe
o no.

**Resultado obtenido:** `401` con `"Usuario o contraseña incorrectos."`.

**Evidencia:**
```
$ curl -s -X POST http://localhost:3001/api/auth/login -H "Content-Type: application/json" \
  -d '{"usuario":"admin","contrasenia":"clave-incorrecta"}' -w "\nHTTP:%{http_code}\n"

{"statusCode":401,"message":"Usuario o contraseña incorrectos.","path":"/api/auth/login","timestamp":"2026-08-25T08:09:09.603Z"}
HTTP:401
```

---

## 3. Restricción de acceso según permisos

**Caso:** un usuario cuyo rol sólo tiene `clientes/consultar` y `citas/consultar` no
puede usar módulos fuera de esos dos permisos, ni siquiera para leer.

**Pasos:**
1. Login con `prueba.limitado` / `Prueba2026!` (rol con esos dos permisos únicamente).
2. `GET /api/clientes` (módulo permitido) con la cookie de esa sesión.
3. `GET /api/facturas` (módulo **no** permitido) con la misma cookie.

**Resultado esperado:** el paso 2 responde `200` con datos reales; el paso 3
responde `403`.

**Resultado obtenido:** confirmado — `200` en clientes, `403` en facturas.

**Evidencia:**
```
$ curl -s -c cookies_limitado.txt -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"usuario":"prueba.limitado","contrasenia":"Prueba2026!"}' -w "\nHTTP:%{http_code}\n"
{"usuario":{...},"roles":[{"id":10,"nombre":"Recepcionista (prueba PRU-01)", ...}],
 "permisos":["citas/consultar","clientes/consultar"],"debeCambiarContrasenia":false}
HTTP:200

$ curl -s -b cookies_limitado.txt http://localhost:3001/api/clientes -w "\nHTTP:%{http_code}\n"
[{"id":1,"tipoIdentificacionId":1,"identificacion":"CONTADO0000","nombre":"Cliente de contado", ...}]
HTTP:200

$ curl -s -b cookies_limitado.txt http://localhost:3001/api/facturas -w "\nHTTP:%{http_code}\n"
{"statusCode":403,"message":"No tiene permiso para realizar esta acción.","path":"/api/facturas","timestamp":"2026-08-25T08:10:06.555Z"}
HTTP:403
```

En pantalla (frontend), el menú lateral de este usuario tampoco muestra "Facturas"
(se filtra en `apps/web/layout/AppMenu.tsx` vía `puedeVer(permisos, modulo)`), pero
la prueba de fondo es la de la API — un botón oculto no es control de acceso si el
endpoint sigue abierto detrás.

---

## 4. Intento de acceso a una ruta no autorizada (403 de la API, no sólo el frontend)

**Caso:** el mismo usuario limitado intenta acceder directamente al endpoint de
administración de usuarios (`usuarios/consultar`, permiso que su rol no tiene),
saltándose la pantalla.

**Pasos:** `GET /api/usuarios` con la cookie de `prueba.limitado`.

**Resultado esperado:** `403` desde la API, no un `200` con datos vacíos ni una
redirección — la protección debe estar en el guard del backend
(`apps/api/src/modules/auth/permisos.guard.ts`), no sólo en que el frontend nunca
muestre el link.

**Resultado obtenido:** `403` con mensaje `"No tiene permiso para realizar esta
acción."`.

**Evidencia:**
```
$ curl -s -b cookies_limitado.txt http://localhost:3001/api/usuarios -w "\nHTTP:%{http_code}\n"
{"statusCode":403,"message":"No tiene permiso para realizar esta acción.","path":"/api/usuarios","timestamp":"2026-08-25T08:10:06.348Z"}
HTTP:403
```

Confirma el criterio 3 del #143: es la API la que corta la petición
(`@RequierePermiso('usuarios/consultar')` + `PermisosGuard`), no una omisión que
sólo se note por casualidad porque el frontend oculta el botón.

---

## 5. Bloqueo de la cuenta por intentos fallidos, y su expiración

**Caso:** 5 intentos fallidos consecutivos bloquean la cuenta por 15 minutos
(`sp_Usuarios_RegistrarIntentoFallido`, criterios 1 y 2 de la #30); pasado ese
tiempo, la cuenta se desbloquea sola en el siguiente intento correcto.

**Pasos:**
1. 5 intentos de login con la contraseña equivocada contra `prueba.limitado`.
2. Un 6.° intento, ya con la contraseña correcta.
3. Verificar en la base el valor de `Usuarios.IntentosFallidos` y
   `Usuarios.BloqueadoHasta` tras el bloqueo.
4. Simular el vencimiento de la ventana de 15 minutos (adelantando
   `BloqueadoHasta` al pasado directamente en la base, en vez de esperar los 15
   minutos reales) e intentar login de nuevo con la contraseña correcta.
5. Verificar que el contador y el bloqueo quedan limpios tras el login exitoso
   (criterio 4 de la #30).

**Resultado esperado:** el intento 5 ya responde con el mensaje de cuenta
bloqueada; el intento 6 (contraseña correcta) también es rechazado mientras el
bloqueo esté vigente; una vez vencida la ventana, el login con la contraseña
correcta funciona y limpia `IntentosFallidos`/`BloqueadoHasta`.

**Resultado obtenido:** confirmado en los 5 puntos.

**Evidencia:**
```
--- intento 1 a 4: contraseña incorrecta ---
{"statusCode":401,"message":"Usuario o contraseña incorrectos.", ...} HTTP:401   (x4)

--- intento 5: contraseña incorrecta, ESTE bloquea la cuenta ---
{"statusCode":401,"message":"La cuenta está bloqueada temporalmente por intentos
fallidos. Intente nuevamente en unos minutos.", ...} HTTP:401

--- intento 6: contraseña CORRECTA, pero el bloqueo sigue vigente ---
{"statusCode":401,"message":"La cuenta está bloqueada temporalmente por intentos
fallidos. Intente nuevamente en unos minutos.", ...} HTTP:401

-- estado en Usuarios tras el bloqueo --
UsuarioID  NombreUsuario     IntentosFallidos  BloqueadoHasta                Ahora
3          prueba.limitado   5                2026-08-25 02:25:15.65674    2026-08-25 02:10:36.30

-- ventana real: 15 minutos exactos desde el 5.° intento (02:10:15 → 02:25:15),
   consistente con sp_Usuarios_RegistrarIntentoFallido (@Minutos = 15) --

-- se adelanta BloqueadoHasta al pasado (1 segundo después de FechaCreacion del
   usuario, para respetar el CHECK CH_Usuarios_Bloqueado que exige
   BloqueadoHasta > FechaCreacion) para simular el vencimiento sin esperar --
UPDATE Usuarios SET BloqueadoHasta = DATEADD(SECOND, 1, FechaCreacion)
WHERE NombreUsuario = 'prueba.limitado';

-- login con la contraseña correcta, ya vencido el bloqueo --
$ curl -s -X POST http://localhost:3001/api/auth/login -H "Content-Type: application/json" \
  -d '{"usuario":"prueba.limitado","contrasenia":"Prueba2026!"}' -w "\nHTTP:%{http_code}\n"
{"usuario":{"id":3,"usuario":"prueba.limitado", ...},"permisos":["citas/consultar","clientes/consultar"], ...}
HTTP:200

-- estado en Usuarios tras el login exitoso: contador y bloqueo limpios --
UsuarioID  NombreUsuario     IntentosFallidos  BloqueadoHasta
3          prueba.limitado   0                 NULL
```

**Nota sobre la técnica de prueba:** el paso 4 no espera los 15 minutos reales —
se adelanta `BloqueadoHasta` directamente en la base a un valor ya vencido (pero
válido según el `CHECK` de la tabla) para probar la ruta de expiración en segundos.
El primer intento de contraseña incorrecta contra un bloqueo ya vencido
(paso 6 real del código, no ejercido acá con datos de prueba porque hubiera
requerido un séptimo ciclo) vuelve a contar desde 1 en vez de seguir sumando sobre
el 5 anterior — así está documentado en `sql/procedimientos/usuarios.sql`
(comentario de `sp_Usuarios_RegistrarIntentoFallido`) y no había necesidad de
re-probarlo porque es la misma rama de código que el paso 4 ya ejercitó (bloqueo
vencido → el `UPDATE` recalcula desde cero).

---

## Resumen

| # | Caso | Resultado |
|---|---|---|
| 1 | Login correcto | ✅ Aprobado |
| 2 | Login incorrecto | ✅ Aprobado |
| 3 | Restricción de acceso según permisos | ✅ Aprobado |
| 4 | Acceso a ruta no autorizada → 403 de la API | ✅ Aprobado |
| 5 | Bloqueo por intentos fallidos y su expiración | ✅ Aprobado |

Ninguna prueba falló; no se generó ningún issue de corrección a partir de este
documento.
