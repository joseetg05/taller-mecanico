# Arranque — #29 Restablecer contraseña de un usuario

> Documento de acción para el tiquete
> [#29 [SEG-04] Restablecer contraseña de un usuario](https://github.com/joseetg05/taller-mecanico/issues/29).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y `docs/TIQUETE-28.md`.
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `usuarios`, `seguridad`.

---

## 1. Dónde encaja

```
#26 Login con usuario o correo    #27 Cerrar sesión    #28 Cambiar contraseña propia    ← mergeados
  ↓
#29 Restablecer contraseña (Administrador)    ← este
```

Es el par administrativo de la #28: ahí el usuario cambia su propia contraseña sabiendo la actual,
acá un administrador la reemplaza **sin** conocerla. Comparten el procedimiento y la mitad de la
lógica.

**Es el más grande del ciclo de sesión** (5 puntos, contra 2 y 3 de los anteriores), y no por la
cantidad de código: el criterio 3 pide algo que el esquema no puede guardar. Ver §2 y §4.a — vale
resolver eso antes de escribir cualquier otra cosa.

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Confirmar con `'¿Desea restablecer la contraseña de este usuario?'` | **FALTA.** El patrón ya existe: `/usuarios` usa `confirmDialog` para eliminar |
| 2 — Generar la temporal, guardarla hasheada y mostrarla una vez | **A medias.** Guardar hash+sal ya está resuelto (#28); generar y mostrar, no |
| 3 — Obligar a cambiarla en el próximo ingreso | **FALTA, y no hay dónde guardar ese estado.** Es el problema del tiquete |
| 4 — No mostrar la opción sin permiso de administrar usuarios | **FALTA**, pero el andamiaje está: `usePermisos('usuarios').puedeEditar` y `@RequierePermiso` |
| 5 — Bitácora con quién restableció y a quién, sin el valor | **FALTA.** Es una llamada más, y `Bitacoras` ya tiene las columnas justas |
| 6 — `sp_Usuarios_ActualizarContrasenia` | **HECHO en la #28.** El criterio lo dice: *el mismo de #28, no se duplica* |
| 7 — Diseño (PrimeReact) | Libre |

### El criterio 3 no tiene dónde vivir

`Usuarios` tiene once columnas y **ninguna** sirve para "esta contraseña es temporal":

```
UsuarioID  NombreUsuario  Correo  ContraseniaHash  Sal  Estado
FechaCreacion  UltimoAcceso  IntentosFallidos  BloqueadoHasta  EmpleadoID
```

`BloqueadoHasta` e `IntentosFallidos` son de la #30 y significan otra cosa. Y el DDL lo manda
`sql/01_TallerMecanico_Schema.sql`, que es de la otra persona: **nosotros no lo tocamos**.

Las opciones reales, en orden de preferencia:

- **A. Derivarlo de `Bitacoras`** (recomendada). La tabla ya tiene todo lo necesario: `UsuarioID`
  (quién actuó), `RegistroAfectadoID` (sobre quién), `Accion` y `FechaHora`. La contraseña de un
  usuario es temporal si su último `'Restablecimiento de contraseña'` es **posterior** a su último
  `'Cambio de contraseña'`. No hace falta ningún SP nuevo: es una lectura, y la regla del proyecto
  prohíbe INSERT/UPDATE/DELETE por el ORM, no los SELECT.
  El costo: la bitácora deja de ser sólo auditoría y pasa a ser fuente de verdad funcional. Eso
  obliga a un cambio de criterio — hasta hoy `BitacorasService.registrar` **se traga sus errores a
  propósito** (#25, #26, #27, #28) para que auditar nunca rompa la operación. Acá el evento del
  restablecimiento **no puede** ser best-effort: si no se escribe, el usuario nunca queda obligado
  a cambiar la contraseña. Hay que decidirlo explícitamente y dejarlo escrito.
- **B. Guardarlo en memoria en la API** (junto a `SesionesService`). Simple, pero un reinicio lo
  borra y el usuario entra con la temporal sin que nadie lo fuerce. Es exactamente el caso que el
  criterio quiere evitar.
- **C. Pedirle una columna al dueño de la base** (`DebeCambiarContrasenia BIT`). Es la solución
  correcta y la que menos vueltas necesita, pero depende de otra persona y de un cambio de DDL. Si
  se acepta, todo lo de arriba se cae y el tiquete se vuelve chico: valdría preguntarlo **antes**
  de arrancar.

Y ojo con lo que "obligar" significa: si sólo lo hace el front, es una guarda de UX y se esquiva
con un `curl`. La API tiene que rechazar todo mientras la contraseña sea temporal (§4.c).

### Piezas que ya existen y conviene reutilizar

- **`sp_Usuarios_ActualizarContrasenia (id, hash, sal)`** y **`UsuariosService.actualizarContrasenia`**
  (#28): hashean y escriben. Este tiquete **no crea procedimientos** — el criterio 6 lo dice — así
  que no hay nada nuevo que aplicar a mano.
- **`SesionesService.cerrarLasDe(usuarioId, conservar?)`**: acá se llama **sin** `conservar`, para
  que el afectado no siga navegando con la sesión que abrió con la contraseña vieja.
- **`BitacorasService.registrar`** y `sp_Bitacoras_Insertar`.
- **`LARGO_MINIMO_CONTRASENIA` = 8**, compartido entre `apps/api/src/common/contrasenia.ts` y
  `apps/web/data/contrasenia.ts` (#28). La temporal tiene que cumplirlo.
- **`POST /auth/contrasenia`** (#28): es el endpoint donde el usuario va a definir su contraseña
  nueva, así que el cambio obligatorio no necesita uno propio.
- **`confirmDialog`** y el patrón `esUnoMismo` de `/usuarios`, ya usados para el borrado.

---

## 3. Criterios de aceptación

1. Cuando el Administrador elige 'Restablecer contraseña' sobre un usuario, el sistema debe pedir
   confirmación con `'¿Desea restablecer la contraseña de este usuario?'` antes de continuar
   (SEG-04, USR-04, RF-004).
2. Cuando se confirma, el sistema debe generar una contraseña temporal, guardarla como hash con sal
   y mostrarla una sola vez con el texto
   `'Contraseña temporal generada: {valor}. Anótela, no volverá a mostrarse.'`
3. Cuando el usuario afectado inicia sesión con la contraseña temporal, el sistema debe obligarlo a
   definir una nueva antes de acceder a cualquier otra pantalla.
4. Cuando el usuario que ejecuta la acción no tiene el permiso de administrar usuarios, el sistema
   no debe mostrar la opción.
5. Cuando se restablece una contraseña, el sistema debe registrar el evento en la bitácora
   indicando quién la restableció y a qué usuario, sin guardar el valor (AUD-01).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Usuarios_ActualizarContrasenia` (el mismo de #28,
   no se duplica)—, versionados en `sql/procedimientos/usuarios.sql`; el ORM no debe emitir INSERT,
   UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) La decisión del criterio 3, primero

Antes de escribir código: **preguntar por la columna** (opción C de §2). Si el dueño de la base la
agrega, el resto del tiquete es media tarde. Si no, ir por la opción A y aceptar que el evento de
bitácora del restablecimiento pasa a ser obligatorio.

Lo que hay que dejar escrito en el PR, en cualquiera de los dos casos: **cómo se sabe que la
contraseña es temporal y qué pasa si ese dato se pierde.**

### b) El endpoint del restablecimiento

Va en el módulo **usuarios**, no en auth: es administración, no autoservicio. Sigue el patrón que
ya existe para el estado (`PATCH /usuarios/:id/estado`):

```
POST /api/usuarios/:id/contrasenia    -> { contraseniaTemporal: '...' }
```

- **`@RequierePermiso('usuarios/modificar')`** — el mismo que exige el PATCH de usuarios. Sin él el
  guard responde 403 y lo audita solo (#25). El criterio 4 se cumple en la API *y* escondiendo la
  opción en el front con `usePermisos('usuarios').puedeEditar`.
- Genera la temporal en el servidor con `crypto.randomBytes` sobre un alfabeto sin caracteres
  ambiguos (`0/O`, `1/l/I`), de al menos 8 caracteres para no violar el mínimo del proyecto.
- Guarda con `actualizarContrasenia(id, temporal)` — que ya hashea y llama al SP de la #28.
- Cierra las sesiones del afectado con `cerrarLasDe(id)`.
- **Devuelve la temporal en la respuesta, y esa es la única vez que existe en claro.** No se guarda
  en ningún lado, no se loguea y no hay endpoint para volver a verla: si el administrador la
  pierde, se restablece otra vez.

### c) El cambio obligatorio (criterio 3)

Tres piezas, y las tres hacen falta:

- **El guard**: mientras la contraseña sea temporal, la API rechaza todo salvo lo mínimo para
  salir del paso — `GET /auth/sesion`, `POST /auth/logout` y `POST /auth/contrasenia`. Si esto no
  está, el criterio se esquiva con un `curl` y sólo queda la apariencia.
- **La sesión**: `POST /auth/login` y `GET /auth/sesion` exponen algo como
  `debeCambiarContrasenia: true`, para que el front sepa antes de decidir a dónde ir.
- **El front**: con ese flag, en vez de mandar a `rutaInicial(permisos)` (#26) se abre el cambio de
  contraseña **sin salida** — sin 'Cancelar' y sin poder navegar a otra pantalla. Después del
  cambio, la sesión se relee y recién ahí se va al panel. Lo único que siempre tiene que quedar
  disponible es **cerrar sesión**: encerrar a alguien sin puerta es peor que el problema.

Y una asimetría a no olvidar: el que cambia la contraseña temporal usa `POST /auth/contrasenia`,
que **pide la actual** — o sea, la temporal. Está bien así: el usuario la tiene, se la acaban de
dar.

### d) La bitácora (criterio 5)

```ts
bitacoras.registrar({ usuarioId: administradorId, registroAfectadoId: usuarioAfectadoId,
                      tablaAfectada: 'Usuarios', modulo: 'usuarios',
                      accion: 'Restablecimiento de contraseña', ... })
```

`UsuarioID` es **quién restableció** y `RegistroAfectadoID` **a quién**: las dos mitades que pide el
criterio, sin inventar columnas. **Ni la contraseña temporal ni su hash** van a `valoresNuevos`,
`descripcion` ni al log.

Si se eligió la opción A de §2, este registro es además el que sostiene el criterio 3: no puede
fallar en silencio.

### e) La pantalla

En `/usuarios`, una acción más por fila (`pi pi-key`, junto a editar y eliminar), sólo si
`puedeEditar`. Flujo: `confirmDialog` con el texto literal del criterio 1 → llamada → mostrar la
temporal **una sola vez** con el texto literal del criterio 2, en algo que se pueda leer y copiar
con calma (un `Dialog`, no un toast que se va en 3 segundos), idealmente con botón de copiar.

Decidir y dejar escrito: **restablecerse a uno mismo**. Lo consistente con el resto de la pantalla
—donde `esUnoMismo` ya esconde desactivar y eliminar— es no ofrecerlo: para eso está la #28.

### f) El modo mock

`services/local/` guarda la contraseña en claro. El restablecimiento tiene que funcionar sin
`NEXT_PUBLIC_API_URL`: generar la temporal, guardarla, devolverla una vez y marcar de alguna forma
que es temporal para poder probar el criterio 3 completo en el mock.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
ADMIN=/tmp/admin.txt
VICTIMA=/tmp/victima.txt

curl -s -c $ADMIN -o /dev/null -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}'

# criterio 2: se restablece y la temporal viene una sola vez
curl -s -b $ADMIN -X POST $A/usuarios/1005/contrasenia          # { "contraseniaTemporal": "..." }

# criterio 3: entra con la temporal, y NO puede hacer nada más
curl -s -c $VICTIMA -o /dev/null -w "login %{http_code}\n" -X POST $A/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"...","contrasenia":"<la temporal>"}'
curl -s -b $VICTIMA -o /dev/null -w "usuarios %{http_code}\n" $A/usuarios          # 403/409, NO 200
curl -s -b $VICTIMA -o /dev/null -w "sesion   %{http_code}\n" $A/auth/sesion       # 200, con el flag
curl -s -b $VICTIMA -o /dev/null -w "cambio   %{http_code}\n" -X POST $A/auth/contrasenia \
  -H 'Content-Type: application/json' -d '{"contraseniaActual":"<la temporal>","contraseniaNueva":"suClave2026"}'
curl -s -b $VICTIMA -o /dev/null -w "usuarios %{http_code}\n" $A/usuarios          # ahora sí, según sus permisos

# criterio 4: sin el permiso, la API tampoco deja
curl -s -b /tmp/sinpermiso.txt -o /dev/null -w "%{http_code}\n" -X POST $A/usuarios/1005/contrasenia   # 403

# criterio 5: quién y a quién, sin el valor
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P 'Taller_2026!' \
  -C -d tiusr23pl_TallerMecanicoDB -Q \
  "SELECT TOP 5 UsuarioID, RegistroAfectadoID, Modulo, Accion, ValoresNuevos, Descripcion
   FROM Bitacoras ORDER BY BitacoraID DESC"
```

**Probar con un usuario de prueba, no con `admin`**, y borrarlo al terminar: la semilla
`admin/admin123` la usan todas las demás pruebas del proyecto.

Checklist antes de pedir revisión:

- [ ] La acción pide confirmación con `'¿Desea restablecer la contraseña de este usuario?'`
- [ ] Cancelar la confirmación **no** cambia nada
- [ ] La temporal se muestra una sola vez con el texto literal del criterio 2 y no vuelve a
      aparecer ni recargando ni reabriendo el diálogo
- [ ] El usuario afectado entra con la temporal y **no** con la vieja
- [ ] Con la temporal no se puede llegar a ninguna pantalla ni endpoint de datos: sólo cerrar
      sesión o definir la nueva (probarlo con `curl`, no sólo en el navegador)
- [ ] Después de definir la nueva, el acceso normal vuelve, y volver a entrar ya no obliga a nada
- [ ] La sesión que el afectado tenía abierta antes del restablecimiento queda cerrada
- [ ] Sin `usuarios/modificar` la opción no se ve **y** el endpoint responde 403
- [ ] `Bitacoras` tiene el evento con quién restableció, a quién, e **ningún** valor de contraseña
      (ni en claro ni hasheado) en `ValoresNuevos`, `ValoresAnteriores` ni `Descripcion`
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: el flujo completo, incluido el cambio obligatorio
- [ ] No se creó ningún procedimiento nuevo: `sp_Usuarios_ActualizarContrasenia` es el de la #28
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] La semilla quedó intacta (`admin/admin123` entra) y el usuario de prueba, borrado
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **El criterio 3 no se puede guardar en `Usuarios`.** Resolverlo antes de todo lo demás, y dejar
   escrito qué pasa si ese dato se pierde.
2. **Si el "debe cambiar" se deriva de `Bitacoras`, auditar deja de ser best-effort.** Hasta hoy un
   fallo de la bitácora no rompe nada a propósito; ahí pasaría a decidir si el usuario queda
   obligado o no.
3. **La contraseña temporal existe una sola vez.** No se guarda en claro, no se loguea, no hay
   endpoint para volver a verla, y no va a la bitácora.
4. **Forzar el cambio sólo en el front no cumple el criterio 3**: se esquiva con un `curl`. La API
   tiene que rechazar el resto.
5. **Dejar siempre la salida.** Con la contraseña temporal el usuario tiene que poder cerrar
   sesión; si no, un error en el diálogo lo deja encerrado.
6. **El cambio obligatorio pide la contraseña "actual"**, que es la temporal. No hay que inventar
   un segundo endpoint sin ese campo.
7. **`cerrarLasDe(id)` va sin `conservar`**: el afectado no es quien está pidiendo el cambio.
8. **No probar con `admin`.** Usar un usuario de prueba y borrarlo después.
9. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve
   500 con `app-paths-manifest.json` corrupto:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
10. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba
    el puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
11. **En el PR usar `Closes #29`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Los 5 puntos están casi todos en el criterio 3: el resto —confirmación, generar, guardar, mostrar,
auditar— son piezas que ya existen desde la #28.

Dos cosas que conviene mirar antes de arrancar:

- **Preguntar por la columna** `DebeCambiarContrasenia`. Es la única decisión que puede cambiar el
  tamaño del tiquete a la mitad.
- **La #30 (bloqueo por intentos fallidos)** toca el mismo login y las columnas `IntentosFallidos` y
  `BloqueadoHasta`, que también son "estados" del usuario. Si el dueño de la base va a agregar una
  columna, vale preguntar las dos cosas de una sola vez.

Y una consecuencia que sale gratis si se hace bien: el mismo mecanismo de "no podés hacer nada
hasta cambiar la contraseña" sirve para el primer ingreso de un usuario recién creado, donde hoy la
contraseña la elige el administrador y la conoce. No es de este tiquete; conviene no cerrarle la
puerta.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/29-restablecer-contrasenia
# ... trabajo
git add -A && git commit -m "feat(api): restablecer la contrasenia de un usuario (#29)"
git push -u origin feat/29-restablecer-contrasenia
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
