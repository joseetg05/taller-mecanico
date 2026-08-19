# Arranque — #30 Bloqueo temporal por intentos fallidos

> Documento de acción para el tiquete
> [#30 [SEG-05] Bloqueo temporal por intentos fallidos](https://github.com/joseetg05/taller-mecanico/issues/30).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y `docs/TIQUETE-26.md`.
> Estimación del tablero: 5 puntos, prioridad alta, labels `backend`, `seguridad`, `auditoria`.
> **Sin label `frontend`**: es un tiquete de API. Ver §4.e.

---

## 1. Dónde encaja

```
#26 Login con usuario o correo    #27 Cerrar sesión    #28 Cambiar contraseña    #29 Restablecer
  ↓
#30 Bloqueo temporal por intentos fallidos    ← este
#31 Registrar y mostrar el último acceso      ← su parte de "registrar" quedó hecha en la #26
```

Vive **dentro del mismo método** que la #26: `AuthService.login`. Las columnas
`Usuarios.IntentosFallidos` y `Usuarios.BloqueadoHasta` ya existen en el esquema oficial y hoy
están casi sin usar, así que no hace falta DDL nuevo.

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Incrementar `IntentosFallidos` | **FALTA.** Hoy un login fallido no escribe nada |
| 2 — Bloquear a los 5 y mostrar el mensaje | **FALTA** |
| 3 — Rechazar aunque la contraseña sea correcta | **FALTA** |
| 4 — Al entrar, contador en 0 y bloqueo limpio | **A medias.** `sp_Usuarios_RegistrarAcceso` ya pone `IntentosFallidos = 0`, pero **no toca `BloqueadoHasta`** |
| 5 — Bitácora del intento fallido y del bloqueo con IP | **FALTA.** Hoy se auditan ingresos, salidas, cambios de contraseña y 403 |
| 6 — `sp_Usuarios_RegistrarIntentoFallido`, `sp_Usuarios_ReiniciarIntentos` | **FALTAN los dos** |
| 7 — Diseño (PrimeReact) | Libre: el mensaje ya se muestra solo (§4.e) |

### Lo que hoy escribe esas columnas

Dos procedimientos las tocan de refilón, y hay que decidir qué pasa con ellos:

```sql
-- sp_Usuarios_RegistrarAcceso (#24, lo llama el login desde la #26)
SET UltimoAcceso = SYSDATETIME(), IntentosFallidos = 0    -- no limpia BloqueadoHasta

-- sp_Usuarios_ActualizarContrasenia (#28, lo usan el cambio propio y el restablecimiento)
SET ContraseniaHash = ..., Sal = ..., IntentosFallidos = 0 -- tampoco
```

Dos consecuencias concretas:

- **El criterio 4 no se cumple hoy** aunque el contador se ponga en cero: falta limpiar
  `BloqueadoHasta`. Con la convención de un SP por operación, lo natural es que
  `sp_Usuarios_ReiniciarIntentos` sea el único que toque esas dos columnas y que
  `sp_Usuarios_RegistrarAcceso` deje de reiniciar el contador por su cuenta — hoy habría **dos**
  procedimientos escribiendo lo mismo, que es justo lo que la convención quiere evitar.
- **Una cuenta bloqueada a la que le restablecen la contraseña (#29) sigue bloqueada** hasta que
  venza la ventana, porque el SP de contraseña no limpia `BloqueadoHasta`. Hay que decidirlo y
  escribirlo: lo razonable es que un restablecimiento administrativo **desbloquee** — es la
  herramienta que tiene el administrador para devolverle el acceso a alguien (RF-004) — y ahí el
  SP de contraseña tendría que limpiar las dos columnas, o el endpoint llamar además a
  `sp_Usuarios_ReiniciarIntentos`.

### La tensión con el criterio 3 de la #26

La #26 exige el **mismo** mensaje para usuario inexistente y contraseña incorrecta, para no
revelar qué cuentas existen. El criterio 2 de este tiquete pide un mensaje propio para la cuenta
bloqueada, y ese mensaje **sí revela que la cuenta existe**.

No es un error del tiquete: es el intercambio habitual, y el enunciado lo pide explícitamente. Lo
que hay que cuidar es no filtrar nada *más* que eso:

- El mensaje del bloqueo tiene que ser **idéntico** con contraseña correcta y con contraseña
  incorrecta (criterio 3). Si difiere, un atacante sabe cuándo acertó la contraseña de una cuenta
  bloqueada.
- Una cuenta **inexistente** nunca puede responder el mensaje de bloqueo, por mucho que se
  insista: sin fila no hay contador.

Conviene dejarlo escrito en el PR, porque a primera vista parece que contradice a la #26.

### Piezas que ya existen y conviene reutilizar

- **`sp_Usuarios_ObtenerPorNombreOCorreo`** (#26) devuelve `UsuarioID`, `NombreUsuario`, `Correo`,
  `ContraseniaHash`, `Sal`, `EmpleadoID`, `Estado` y `CoincidePorNombre`: **no** trae
  `IntentosFallidos` ni `BloqueadoHasta`. Ver §4.b.
- **`BitacorasService.registrar`** (best-effort) y **`registrarObligatorio`** (propaga el error,
  #29). El intento fallido va por el primero: es auditoría, no estado (§4.d).
- **`direccionIpDe(peticion)`** en `apps/api/src/common/direccion-ip.ts` (#27): el login ya la
  recibe desde la #26.
- **`SesionesService.cerrarLasDe(usuarioId)`** (#28/#29), si se decide cerrar las sesiones abiertas
  al bloquear una cuenta. Los criterios no lo piden: un bloqueo es del *ingreso*, no de la sesión
  en curso. Vale dejarlo dicho.

---

## 3. Criterios de aceptación

1. Cuando un intento de inicio de sesión falla, el sistema debe incrementar
   `Usuarios.IntentosFallidos` de esa cuenta (SEG-05, RF-005).
2. Cuando se alcanzan 5 intentos fallidos consecutivos, el sistema debe fijar
   `Usuarios.BloqueadoHasta` 15 minutos hacia adelante y mostrar `'La cuenta está bloqueada
   temporalmente por intentos fallidos. Intente nuevamente en unos minutos.'`
3. Cuando la cuenta está bloqueada, el sistema debe rechazar el inicio de sesión **aunque la
   contraseña sea correcta**, hasta que venza el bloqueo.
4. Cuando un inicio de sesión es exitoso, el sistema debe poner el contador de intentos fallidos en
   cero y limpiar la fecha de bloqueo.
5. Cuando se registra un intento fallido o un bloqueo, el sistema debe anotarlo en la bitácora con
   usuario, fecha, hora y dirección IP (AUD-01).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Usuarios_RegistrarIntentoFallido`,
   `sp_Usuarios_ReiniciarIntentos`—, versionados en `sql/procedimientos/usuarios.sql`; el ORM no
   debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) Los dos procedimientos

```sql
sp_Usuarios_RegistrarIntentoFallido @UsuarioID   -- suma 1 y bloquea si llegó a 5
sp_Usuarios_ReiniciarIntentos       @UsuarioID   -- contador en 0 y BloqueadoHasta en NULL
```

Cosas a resolver **dentro** del SP, no en la API:

- **La hora la pone la base**: `BloqueadoHasta = DATEADD(MINUTE, 15, SYSDATETIME())`. Si la calcula
  la API, el bloqueo depende del reloj del proceso y no del de la base, que es la que después lo
  compara.
- **Qué pasa cuando el bloqueo ya venció.** Es el detalle que se pasa por alto: si el contador
  quedó en 5 y la ventana expiró, el siguiente fallo no puede volver a bloquear de una. Lo
  razonable es que un intento fallido con `BloqueadoHasta` vencido **empiece a contar de nuevo
  desde 1**; si no, un solo error después de esperar los 15 minutos vuelve a encerrar a la persona
  otros 15.
- **Devolver el estado resultante** (`IntentosFallidos`, `BloqueadoHasta`) para que la API sepa si
  este intento fue el que bloqueó y pueda responder el mensaje del criterio 2 sin volver a leer.
- `IntentosFallidos` es `NOT NULL` y `BloqueadoHasta` admite nulos: el reinicio pone `NULL`, no una
  fecha en el pasado.

Y la decisión de §2: que **estos dos** sean los únicos que escriben esas columnas, sacándole el
`IntentosFallidos = 0` a `sp_Usuarios_RegistrarAcceso`.

### b) Leer el estado del bloqueo en el login

`sp_Usuarios_ObtenerPorNombreOCorreo` no devuelve esas dos columnas. Dos caminos:

- **Agregarlas al `SELECT` de ese procedimiento** (recomendado): es nuestro, está versionado y el
  login ya lo llama una vez. Sumar dos columnas no rompe nada de la #26 — el servicio mapea por
  nombre — y evita una segunda lectura por intento.
- Leerlas aparte con el repositorio. Es una lectura, así que no viola el criterio 6, pero son dos
  consultas para lo mismo.

Cualquiera de los dos, dicho en el PR.

### c) El orden dentro de `AuthService.login`

Hoy es: buscar credencial → `bcrypt.compare` → `activo` → roles → permisos → registrar acceso.
Con el bloqueo pasa a ser, y el orden importa:

1. **Cuenta bloqueada y vigente → cortar acá** con el mensaje del criterio 2, **antes** de comparar
   la contraseña. Así el criterio 3 se cumple solo: con la contraseña correcta responde lo mismo.
2. Contraseña incorrecta → `sp_Usuarios_RegistrarIntentoFallido` y responder:
   - si ese intento **fue el que bloqueó** → el mensaje del criterio 2;
   - si no → el genérico de la #26 (`'Usuario o contraseña incorrectos.'`).
3. Usuario inexistente → el genérico, sin escribir nada (no hay fila que contar).
4. Éxito → `sp_Usuarios_ReiniciarIntentos` (criterio 4) y seguir con el flujo de la #26.

Decidir y escribir: **el usuario inactivo**. Hoy la #26 responde su mensaje propio (criterio 4 de
esa issue) después de validar la contraseña. Un fallo de contraseña contra una cuenta inactiva
sigue siendo un intento fallido y debería contar; una contraseña **correcta** contra una cuenta
inactiva no es un fallo de credenciales y no debería sumar.

### d) La bitácora (criterio 5)

Dos eventos, con IP: el intento fallido y el bloqueo. Van por `registrar` (best-effort) y no por
`registrarObligatorio`: acá la bitácora es auditoría, el estado vive en las columnas de `Usuarios`
— al revés de la #29, donde el evento *era* el estado.

**La trampa**: `Bitacoras.UsuarioID` es `NOT NULL` y `sp_Bitacoras_Insertar` rechaza con `50201` un
usuario que no existe. O sea que **los intentos contra usuarios inexistentes no se pueden
auditar** con lo que hay. Eso está bien para este tiquete —el criterio habla de "usuario"— pero
conviene dejarlo escrito: quien mire la bitácora buscando un ataque de fuerza bruta sobre nombres
inventados no va a encontrar nada.

### e) El front: nada, y por eso hay que probarlo igual

El tiquete no tiene label `frontend` y no hace falta tocar la pantalla: el login ya muestra
`excepcion.message` de cualquier `ErrorDeNegocio`, así que el mensaje del bloqueo aparece solo.

Dos cosas que conviene verificar de todos modos:

- El mensaje llega **completo** al `<Message severity="error">` del login. El 401 de la API no
  expulsa al usuario porque `alPerderLaSesion()` corta cuando ya estás en `/auth/login` — pero es
  el mismo mecanismo que en la #28 mandó al usuario al login en vez de mostrarle el error. Vale
  pasarle `{ redirigirEn401: false }` a `authApi.login`, que hoy es el único de los tres que no lo
  tiene, para que no dependa de esa coincidencia.
- **El modo mock no bloquea nada**: su login compara en claro y no tiene contador. Es aceptable
  (el tiquete es de API), pero es la trampa 4 del contexto: probar el criterio contra la API, no
  contra `localStorage`.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# usuario de prueba, NO admin
curl -s -b /tmp/admin.txt -X POST $A/usuarios -H 'Content-Type: application/json' \
  -d '{"usuario":"qa30","correo":"qa30@taller.local","contrasenia":"qaClave123","empleadoId":1,"rolesIds":[1]}'

# criterios 1 y 2: cinco fallos
for i in 1 2 3 4 5; do
  printf "intento %s: " $i
  curl -s -X POST $A/auth/login -H 'Content-Type: application/json' \
    -d '{"usuario":"qa30","contrasenia":"mala"}' | python3 -c 'import json,sys;print(json.load(sys.stdin)["message"])'
  Q "SELECT IntentosFallidos, ISNULL(CONVERT(VARCHAR(30),BloqueadoHasta),'(null)') FROM Usuarios WHERE NombreUsuario='qa30'"
done

# criterio 3: con la contraseña CORRECTA tiene que dar el MISMO mensaje del bloqueo
curl -s -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"qa30","contrasenia":"qaClave123"}'

# criterio 3: y al vencer el bloqueo entra (sin esperar 15 minutos, se adelanta la fecha)
Q "UPDATE Usuarios SET BloqueadoHasta = DATEADD(MINUTE,-1,SYSDATETIME()) WHERE NombreUsuario='qa30'"
curl -s -o /dev/null -w "tras vencer: %{http_code}\n" -X POST $A/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"qa30","contrasenia":"qaClave123"}'

# criterio 4
Q "SELECT IntentosFallidos, ISNULL(CONVERT(VARCHAR(30),BloqueadoHasta),'(null)') FROM Usuarios WHERE NombreUsuario='qa30'"

# criterio 5
Q "SELECT TOP 8 UsuarioID, DireccionIP, Modulo, Accion, Descripcion FROM Bitacoras ORDER BY BitacoraID DESC"
```

Checklist antes de pedir revisión:

- [ ] Cada fallo suma exactamente 1 en `IntentosFallidos`
- [ ] Al quinto, `BloqueadoHasta` queda ~15 minutos adelante y el mensaje es el literal del
      criterio 2
- [ ] Con la cuenta bloqueada, la contraseña **correcta** devuelve el **mismo** mensaje que la
      incorrecta
- [ ] Un usuario **inexistente** nunca recibe el mensaje de bloqueo, sólo el genérico
- [ ] Vencido el bloqueo se puede entrar, y el ingreso deja `IntentosFallidos = 0` y
      `BloqueadoHasta = NULL`
- [ ] Vencido el bloqueo, un **nuevo** fallo empieza a contar de cero y no re-bloquea de una
- [ ] `Bitacoras` tiene el intento fallido y el bloqueo, con IP
- [ ] Un fallo de la bitácora **no** impide contar el intento ni bloquear
- [ ] `sp_Usuarios_RegistrarAcceso` ya no reinicia el contador por su cuenta (o se documenta por
      qué sí)
- [ ] Restablecer la contraseña (#29) de una cuenta bloqueada la **desbloquea** — o queda escrito
      que no, y por qué
- [ ] Cambiar la contraseña propia (#28) sigue funcionando y no deja la cuenta bloqueada
- [ ] `sys.dm_exec_procedure_stats` muestra los dos procedimientos nuevos
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] La semilla quedó intacta (`admin/admin123` entra) y el usuario de prueba, borrado
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **El mensaje del bloqueo revela que la cuenta existe.** El tiquete lo pide; lo que no puede
   pasar es que además revele si la contraseña era correcta.
2. **`BloqueadoHasta` vencido con el contador en 5**: el próximo fallo tiene que empezar de nuevo,
   no re-bloquear de una.
3. **La hora la pone la base**, no la API: `SYSDATETIME()` y `DATEADD`.
4. **Hoy `RegistrarAcceso` y `ActualizarContrasenia` ya escriben `IntentosFallidos`.** Dejar tres
   procedimientos tocando la misma columna es la forma más fácil de que el criterio 4 se cumpla en
   un camino y no en el otro.
5. **Ninguno de los dos limpia `BloqueadoHasta`**: sin eso, el criterio 4 no se cumple y una cuenta
   bloqueada no se desbloquea ni entrando.
6. **Los intentos contra usuarios inexistentes no se pueden auditar**: `Bitacoras.UsuarioID` es
   `NOT NULL`.
7. **No probar con `admin`.** Cinco intentos fallidos y la semilla queda bloqueada 15 minutos, con
   todas las demás pruebas del proyecto detrás.
8. **El mock no bloquea.** Probar contra la API, que es el modo que se entrega.
9. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve
   500 con `app-paths-manifest.json` corrupto:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
10. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba
    el puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
11. **Los procedimientos se aplican a mano** tras traer el branch (hay dos nuevos, y quizá un
    cambio en dos existentes).
12. **En el PR usar `Closes #30`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

El código es poco: dos procedimientos, un par de ramas en `login` y dos llamadas a la bitácora. Los
5 puntos están en los bordes —qué pasa al vencer el bloqueo, qué SP escribe qué columna, cómo
conviven el bloqueo y el restablecimiento— y esos bordes son los que conviene decidir antes de
escribir el primer `CREATE PROCEDURE`.

Tres cosas que aparecen al lado y **no** son de este tiquete:

- **Desbloquear a mano desde la pantalla de usuarios.** Un administrador va a querer levantar el
  bloqueo sin esperar 15 minutos. Hoy la única vía sería restablecer la contraseña (#29). Si se
  decide que eso desbloquea, alcanza; si no, es un tiquete nuevo.
- **Mostrar el estado de bloqueo en la grilla de usuarios.** Útil y barato, pero es UI y este
  tiquete es de API.
- **Límite por IP.** El bloqueo por cuenta no frena a quien prueba una contraseña común contra
  muchas cuentas. Está fuera del enunciado; vale anotarlo y no inventarlo acá.

Y para cerrar la fase: **#31 (último acceso)** ya tiene hecha su parte de "registrar" desde la #26
(`sp_Usuarios_RegistrarAcceso` sella `UltimoAcceso` en cada ingreso). Lo que le queda es
*mostrarlo*, así que conviene confirmar cuánto de la #31 sobrevive antes de arrancarla.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/30-bloqueo-por-intentos-fallidos
# ... trabajo
git add -A && git commit -m "feat(api): bloqueo temporal por intentos fallidos (#30)"
git push -u origin feat/30-bloqueo-por-intentos-fallidos
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
