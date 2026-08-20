# Contexto de desarrollo — Taller Mecánico

> Documento de arranque para retomar el desarrollo. Resume el estado real del código,
> las convenciones acordadas y las trampas ya encontradas.
> Fuentes de verdad: `docs/CONTEXTO.MD` (requerimientos y casos de uso),
> `docs/Examen 3 bd 2-2026 (1).pdf` (enunciado oficial) y
> `sql/01_TallerMecanico_Schema.sql` (DDL).

---

## 1. Reparto del trabajo

El proyecto es de **2 personas**:

- **Base de datos** (la otra persona): el DDL, los índices, los procedimientos y los datos
  de prueba. Milestone *Fase 0*.
- **Código** (nosotros): frontend, API y todo lo demás.

**Regla de convivencia: el DDL lo manda el script.** `sql/01_TallerMecanico_Schema.sql` es la
única fuente de verdad del esquema; la API mapea contra él y **nunca** lo modifica.
Por eso `synchronize` está **fijo en `false`** y ya no existe la variable `DB_SYNCHRONIZE`
(issue #147, hecho): no hay forma de encenderlo por configuración.

**Los procedimientos almacenados son nuestros.** Se acordó que cada tiquete crea los suyos, así
que las transacciones de ventas, compras, inventario y facturación viven dentro de los SPs que
escribimos nosotros, no en el trabajo de base de datos. El tiquete #19, que era el dedicado a
procedimientos, quedó cerrado por este patrón.

---

## 2. Estado real del código

### Monorepo

```
apps/
  web/   Next.js 13 (App Router) + PrimeReact + TypeScript
  api/   NestJS 11 + TypeORM + SQL Server
sql/     schema oficial (lo mantiene la otra persona)
docs/    requerimientos, enunciado, plantilla de tiquetes
```

### Lo que YA funciona

- **Frontend**: shell de layout, login, guardas por ruta, menú filtrado por permisos, y los
  módulos de **Usuarios** y **Roles** completos (lista + diálogo de alta/edición/borrado).
  Desde la #40 se suma **Clientes**, que estrena la Fase 2.
- **API**: scaffold NestJS con config tipada, `ValidationPipe` global, CORS, filtro de errores
  unificado, `GET /api/health`, CRUD de usuarios y roles, `GET /api/empleados` y
  `POST /api/auth/login` con bcrypt, que acepta **nombre de usuario o correo** (#26) y
  deja el ingreso registrado en `Bitacoras` y en `Usuarios.UltimoAcceso`. Las entidades mapean al schema oficial (#147).
  Desde #25 **la API está cerrada**: guard global, sesión en cookie `httpOnly` y
  permisos resueltos por SP en cada petición.
- **Ciclo de sesión completo (Fase 1, #26 a #31)**: login con usuario o correo, cierre de
  sesión auditado, cambio de la contraseña propia, restablecimiento administrativo con
  contraseña temporal y cambio obligatorio en el próximo ingreso, bloqueo temporal por cinco
  intentos fallidos y último acceso visible en la lista de usuarios.
- **Doble modo de datos**: el front funciona contra la API **o** contra un mock en
  `localStorage`, según `NEXT_PUBLIC_API_URL`.

### Lo que NO cumple el enunciado todavía

Esto es lo importante: **el modelo de permisos actual está mal** respecto al schema oficial.

| Schema oficial | Lo implementado | Issue |
|---|---|---|
| `RolesXUsuarios` (N:M) — RF-009 pide uno o varios roles | hecho: el diálogo asigna uno o varios roles y la sesión une sus permisos | ~~#24~~ |
| Tabla `Permisos` + `PermisosXRoles` — RF-014, mínimo 30 permisos | las tablas ya se usan; falta el catálogo de 30 y su pantalla | #22, #23 |
| `Usuarios.EmpleadoID NOT NULL` | hecho: se elige empleado al crear el usuario | ~~#147~~ |
| `Usuarios` sin columna de nombre (vive en `Empleados.Nombre`) | hecho: la API lo resuelve desde `Empleados` | ~~#147~~ |
| Endpoints protegidos | hecho: guard global por permisos y sesión en cookie | ~~#25~~ |

---

## 3. Arquitectura que hay que respetar

### La capa de datos del frontend

```
services/
  contratos.ts    interfaces UsuariosService / RolesService / EmpleadosService + ErrorDeNegocio
  index.ts        elige implementación según NEXT_PUBLIC_API_URL
  local/          localStorage + semilla   ← modo mock
  api/            fetch contra NestJS      ← modo real
```

**Las pantallas importan siempre desde `services/`**, nunca de `local/` o `api/` directo.
Todos los métodos son `async` aunque `localStorage` sea síncrono: si no, conectar la API
obligaría a tocar cada componente.

Sin `NEXT_PUBLIC_API_URL` el front usa el mock y no necesita ni base ni API. Eso permite
desarrollar pantallas sin depender del avance de la base de datos.

### El contrato de errores

El filtro de la API devuelve `{ statusCode, message, path, timestamp }`, con `message` como
string o array. Es exactamente lo que parsea `apps/web/services/api/cliente.ts`, así que un
error de negocio del backend llega al toast del front **sin adaptador**. Mantenerlo así.

### Permisos

Hoy: `data/pantallas.ts` define módulos con nivel (`ninguno` / `lectura` / `edicion`) y el rol
expone un CSV tipo `usuarios/ver,usuarios/editar`. `usePermisos` lee del contexto de sesión y
`layout/GuardaDeAcceso.tsx` protege el layout principal.

Ese CSV **ya no es una columna**: `Roles` no tiene campo `pantallas`. Desde #147 el servicio lo
arma leyendo `PermisosXRoles` → `Permisos.Nombre`, y al guardar hace el camino inverso (las
claves que todavía no están en el catálogo se dan de alta al vuelo). Es un puente deliberado
para no romper la pantalla actual mientras llegan #22 y #23; el contrato HTTP no cambió.

**Esto se reescribe completo en #23.** No invertir en mejorarlo: migra a `PermisosXRoles`.

La guarda del front es **de experiencia de usuario, no de seguridad**: los datos están en el
cliente. La autorización real la impone la API desde #25.

### Autorización en la API (#25)

- **Sesión en cookie `httpOnly`** (`taller.sesion`), no JWT: el enunciado pide sesiones
  (RNF-001, RNF-007) y CSRF (RNF-006), que sólo tiene sentido con la credencial en cookie.
  El estado vive en `SesionesService` (en memoria: un reinicio de la API cierra sesiones).
- **Guard global** (`APP_GUARD` en `AppModule`), con lista blanca de dos rutas:
  `/api/auth/login` y `/api/health`. Un endpoint sin `@RequierePermiso` **igual exige
  sesión**: si alguien olvida el decorador queda cerrado, no abierto.
- **Los permisos no se cachean**: cada petición ejecuta `sp_Permisos_ListarPorUsuario`, que
  filtra por `Usuarios.Estado`, `Roles.Estado` y `Permisos.Estado`. Lista vacía = sesión
  inválida (401). Por eso desactivar un usuario o un rol pega en la petición siguiente.
- **El 403 se audita** en `Bitacoras` con `sp_Bitacoras_Insertar` (creado acá; la #128 lo
  reutiliza y le suma el resto de los eventos).
- **El front ya no guarda la sesión**: `services/sesion.ts` pregunta por `GET /api/auth/sesion`
  en modo API, y el 401 se maneja en un solo lugar (`services/api/cliente.ts`), que saca al
  usuario a `/auth/login`. El modo mock sigue usando `localStorage`.

### Contraseñas: hash y sal (#38, RNF-002)

- **bcrypt, coste 10**, y el único lugar que decide cómo se hashea es
  `UsuariosService.hashear()`. El coste, la variante y el detector de hashes viejos viven
  en `common/contrasenia.ts`, juntos a propósito: si estuvieran duplicados, subir el coste
  dejaría al detector comparando contra el valor anterior.
- **Qué es `Usuarios.Sal`.** bcrypt genera una sal aleatoria por contraseña y la embebe en
  el hash (`$2b$10$<22 de sal><31 de digest>`). `Sal` guarda esos 29 caracteres de prefijo,
  o sea **la misma sal**, aparte, porque la columna del schema es `VARBINARY(64) NOT NULL` y
  hay que llenarla con algo real y no con relleno. **No es una segunda sal ni un pepper.**
  Se acordó esta lectura del RNF-002 (interpretación A del documento de la #38) frente a la
  alternativa de generar una sal independiente, que no mejora nada sobre lo que bcrypt ya
  hace e invalidaría todas las contraseñas existentes. Demostrado: dos usuarios con la misma
  contraseña producen hashes completamente distintos.
- **Nunca se descifra.** Todas las validaciones son `bcrypt.compare`; no existe ningún camino
  que recupere la contraseña original. La comparación es de la aplicación y no de SQL Server,
  porque el algoritmo lleva la sal adentro.
- **El hash no sale del servidor.** La columna es `select: false` en la entidad y los
  procedimientos de lectura enumeran columnas. La **única** excepción es
  `sp_Usuarios_ObtenerPorNombreOCorreo`, que devuelve `ContraseniaHash` porque sin él no hay
  login; desde la #38 ya **no** devuelve `Sal`, que viajaba sin que nadie la leyera.
- **Rehash al iniciar sesión** (criterio 5). Si el hash guardado no corresponde al esquema
  vigente, el login lo recalcula con la contraseña en claro —el único momento en que existe—
  y lo guarda. Así un cambio futuro de coste o de algoritmo no obliga a una migración masiva
  ni invalida contraseñas: cada usuario migra la suya cuando vuelve a entrar. Dos reglas que
  no son cosméticas: **no escribe la bitácora de 'Cambio de contraseña'** (desde la #29 ese
  evento cancela la obligación de definir una contraseña nueva, así que un rehash silencioso
  desactivaría el `debeCambiarContrasenia` de un restablecimiento) sino una acción propia,
  `'Rehash de contraseña'`, por `registrar`; y **si falla, el login se completa igual**,
  porque es mantenimiento y el usuario ya probó quién es.
- **Los usuarios de prueba los siembra la API** (`semilla.service.ts`), no el script de datos
  de prueba: bcrypt no se puede calcular en T-SQL, así que un `INSERT` de SQL no tiene forma
  de generar un hash válido. Acordado para el criterio 4 de la #38.

### Estado de la seguridad al cerrar la Fase 1 (#39)

Los RNF de seguridad, con lo que quedó cubierto y lo que no. Tres de los seis criterios
técnicos de la #39 **ya se cumplían**: para esos el trabajo fue verificarlos y dejar
constancia de cómo, no reescribirlos.

| RNF | Qué pide | Estado |
|---|---|---|
| RNF-004 | Consultas parametrizadas, sin concatenar valores del cliente | **Cubierto** |
| RNF-005 | Escapar el texto en pantalla; la API rechaza etiquetas | **Cubierto** |
| RNF-006 | CORS y protección CSRF configurada | **Cubierto** |
| RNF-007 / RNF-027 | HTTPS y marcas de la cookie de sesión | **Parcial: falta el hosting** |
| RNF-009 | Mensaje único de error sin exponer trazas | **Cubierto** |

- **SQLi (RNF-004).** Las 27 sentencias que emite la API son `EXEC sp_…` con los valores
  como parámetros ligados (`@0`, `@1`, …). No hay una sola interpolación ni concatenación:
  `grep -rn 'query(\`' apps/api/src | grep '\${'` devuelve vacío, y los dos únicos
  literales de plantilla que existen (`usuarios.service.ts`, para tipar la sal como
  `VARBINARY`) sólo contienen `@n`. Del lado de los procedimientos, ninguno usa `EXEC()`
  ni `sp_executesql`: `grep -rn "EXEC(\|sp_executesql" sql/procedimientos/` también da
  vacío. Los CSV de roles y permisos se abren con `STRING_SPLIT` **dentro** del SP.
- **Orden dinámico.** El único listado que lo necesita es `sp_Permisos_Listar`, y lo
  resuelve con `CASE WHEN @Orden = … THEN columna END` sobre columnas conocidas. Los
  listados de roles y usuarios tienen `ORDER BY` fijo y ordenan en el front.
- **XSS (RNF-005), las dos mitades.** En pantalla: React escapa todo lo que interpola y
  **no hay ni un `dangerouslySetInnerHTML`** en `app/` ni en `layout/`, así que un texto
  con etiquetas que ya estuviera guardado se muestra como texto. En la API: el decorador
  `@SinEtiquetas()` (`common/validadores/`) **rechaza** —no sanea— el contenido con
  etiquetas en los campos de texto libre. Sanear cambiaría lo que el usuario escribió sin
  avisarle. Busca **etiquetas** (`<algo>`, `</algo>`, `<!-- -->`) y no caracteres: un `<`
  suelto en una descripción no es un ataque y no se rechaza.
- **CSRF (RNF-006).** `sameSite: 'lax'` frena el caso clásico, pero es un efecto lateral
  del diseño de la sesión y no una protección configurada. La protección es `OrigenGuard`
  (`common/guards/`), guard global que en `POST/PATCH/PUT/DELETE` exige que el `Origin`
  —o el origen del `Referer`— esté en la lista de `CORS_ORIGINS`. **Sólo verifica si el
  encabezado viene**: `curl` no lo manda y todas las pruebas del proyecto son con `curl`;
  exigirlo siempre rompería el flujo de pruebas sin cerrar nada más, porque un atacante no
  puede pedirle al navegador de la víctima que omita `Origin`. Se eligió esto antes que el
  token de doble envío, que cubre lo mismo para el ataque real a cambio de tocar
  `cliente.ts` y todas las escrituras del front.
- **Errores (RNF-009).** `MENSAJE_ERROR_INTERNO` en `common/mensajes.ts` y
  `MENSAJE_ERROR_INESPERADO` en `data/errores.ts`: el mismo literal en los dos lados. El
  filtro global devuelve `{ statusCode, message, path, timestamp }` y nada más — sin
  stack, sin nombre de tabla, sin el mensaje de SQL Server. El detalle completo de los 5xx
  va **al log del servidor**, que es lo único que queda para diagnosticar un 500: no
  sacárselo.

**Lo que falta para cerrar RNF-007 / RNF-027, y no se resuelve en el repositorio.** El
código ya está: con `COOKIE_SEGURA=true` la cookie sale con `HttpOnly; Secure;
SameSite=Lax` (verificado), y por defecto vale `true` en producción. Lo que falta es
**servir la aplicación por HTTPS**, y eso depende de dónde se publique y de quién
administre el certificado:

1. un certificado TLS válido para el dominio (Let's Encrypt o el que provea el hosting) y
   su renovación;
2. terminación TLS en el hosting o en un proxy delante de la API y del front;
3. redirección de `http://` a `https://`, para que la cookie `Secure` no quede sin
   enviarse en el primer salto;
4. `COOKIE_SEGURA=true` y `CORS_ORIGINS` con el dominio real —no `localhost`— en el
   entorno de producción;
5. si hay un proxy delante, `trust proxy` en Express para que la IP que se audita en
   `Bitacoras` sea la del cliente y no la del proxy.

Hasta que exista el despliegue, **el criterio 4 de la #39 está cumplido a medias**, y así
está declarado en su PR en vez de marcado como hecho.

---

## 4. Convenciones

- **Idioma del dominio en español**, incluidos nombres de campos, rutas y variables:
  `usuarios`, `roles`, `pantallas`, `contrasenia`, `cargando`, `guardando`.
- **Una pantalla por módulo**: alta, edición y borrado viven en un diálogo dentro de la lista.
  No se crean rutas `/registrar` separadas.
- **Los procedimientos almacenados van con su tiquete, nunca en uno aparte.** Convención
  `sp_<Entidad>_<Operacion>` (uno por operación), versionados en `sql/procedimientos/<modulo>.sql`.
  El ORM no emite `INSERT`, `UPDATE` ni `DELETE` directos: toda escritura pasa por un SP, y el que
  toca varias tablas maneja su propia transacción con `ROLLBACK`. Detalle en
  `docs/plantilla-tiquetes.md`.
- **Formato de tiquetes**: `docs/plantilla-tiquetes.md`. Historia de Usuario, Ruta,
  6 criterios de aceptación con los mensajes literales entre comillas, y Estimación.
  El título lleva el código de trazabilidad: `[USR-04] ...`.
- **Flujo de trabajo**: un branch por tiquete → revisión → PR → la persona dueña mergea.
  Nada se commitea directo a `main`. Hay un hook que lo impone; se instala **una vez por
  clon** (git no versiona esa configuración):

  ```bash
  git config core.hooksPath .githooks
  ```

  Rechaza los commits en `main` y en `master`, no molesta a los merges ni a los rebases que
  git genera solos, y se puede saltear a propósito con `PERMITIR_COMMIT_EN_MAIN=1` o con
  `--no-verify`.
- **En git no se sube nada relacionado con la herramienta de IA** (ni en commits ni en PRs).
- **Los archivos subidos viven en disco del servidor y NO forman parte del entregable.**
  Regla escrita en el #54, que fue el primero en necesitar guardar un archivo.
  `RecepcionesFotos.RutaArchivo` es texto: la base guarda **dónde está** la imagen, no la imagen. Y el
  esquema no dice dónde es eso.

  Lo que se decidió, y sus consecuencias:

  - **Carpeta en disco**, configurable por `FOTOS_RECEPCIONES_DIR`; por omisión
    `apps/api/almacen/recepciones/`, que está en `.gitignore`.
  - Se sirve como estático en **`/fotos/`**, **fuera del prefijo `/api`**: son archivos, no endpoints,
    y el guard de permisos no tiene nada que hacer con un JPEG.
  - **Los archivos no están en git ni en la base.** Si el proyecto se entrega como repositorio + script
    SQL, **las fotos no viajan**; y en un hosting efímero se pierden en cada despliegue. Es una
    consecuencia del esquema —`VARBINARY` habría necesitado cambiar el DDL, que no es nuestro— y no un
    descuido.
  - **Las imágenes quedan accesibles a quien tenga la URL.** Es un UUID no adivinable, pero no un
    secreto. Si alguna vez tienen que ser privadas, hay que servirlas por un endpoint con el guard.
  - **El nombre del archivo se genera** (`randomUUID()` + la extensión real). Reusar el que sube el
    usuario es pedir una colisión, o algo peor: `../../` en el nombre escribiría fuera de la carpeta.
  - **El tipo se verifica por los primeros bytes del archivo**, no por la extensión ni por el
    `Content-Type`: los dos los escribe quien sube. Un `.jpg` que en realidad es un script pasa las dos
    primeras verificaciones y falla la tercera.

- **Los códigos consecutivos legibles se generan en el procedimiento, dentro de la transacción.**
  Regla escrita en el #49 (RF-074), que fue el primero en necesitar uno: hasta ahí todo se
  identificaba por `IDENTITY`. **Se repite cinco veces** —`Citas.CodigoCita`,
  `OrdenesTrabajo.CodigoOrdenTrabajo`, `Facturas.CodigoFactura`, `Cotizacion.CodigoCotizacion`,
  `Ventas.CodigoVenta`— así que conviene que las cinco la copien igual.

  El patrón, tal cual quedó en `sp_Citas_Insertar`:

  ```sql
  DECLARE @Prefijo VARCHAR(12) = CONCAT('CIT-', CAST(YEAR(@FechaHora) AS CHAR(4)), '-');
  DECLARE @Siguiente INT =
      ISNULL((SELECT MAX(CAST(RIGHT(CodigoCita, 4) AS INT))
              FROM dbo.Citas WITH (UPDLOCK, HOLDLOCK)
              WHERE CodigoCita LIKE @Prefijo + '[0-9][0-9][0-9][0-9]'), 0) + 1;
  DECLARE @Codigo VARCHAR(20) = CONCAT(@Prefijo, RIGHT(CONCAT('000', @Siguiente), 4));
  ```

  Las cuatro cosas que lo hacen correcto:

  - **En el procedimiento, no en la API.** Dos peticiones simultáneas que lean el último código y
    sumen uno en JavaScript producen el mismo número.
  - **`WITH (UPDLOCK, HOLDLOCK)` dentro de la transacción del `INSERT`.** Es lo que serializa las
    altas concurrentes: la segunda espera a la primera. Sin el candado, el `SELECT MAX` de las dos
    devuelve lo mismo.
  - **El contador se deriva de los códigos que ya existen**, no de una tabla de contadores aparte
    que puede desincronizarse con los datos.
  - **Es por año**, así que reinicia en enero y los cuatro dígitos no se agotan.

  Ninguna de esas tablas tiene índice único sobre la columna del código —tienen un solo índice, el
  de la PK—, así que **la garantía es del procedimiento y del candado**. El formato sale de
  `ConfiguracionesGenerales.FormatoCodigos` si algún día se configura; hoy esa tabla está vacía y
  manda el valor por omisión.

- **Los selectores de entidades desactivables ofrecen sólo activos, más el ya asignado.**
  Regla escrita en la #41 (criterio 3) porque la mitad que le tocaba cumplir no era la suya:
  cuando un cliente queda desactivado, **las pantallas de citas, recepciones, ventas y facturas
  no deben ofrecerlo** para operaciones nuevas — pero su historial se conserva y sigue visible.

  **Al día de hoy la regla aplica a dos entidades, y por el mismo criterio 3 de su tiquete:**

  | Entidad | Tiquete | Quién tiene que respetarla |
  |---|---|---|
  | Cliente | #41 | citas (#49), recepciones (#53), ventas, facturas |
  | Vehículo | #45 | citas (#49), recepciones (#53), órdenes (#65) |

  Los dos módulos ya hacen su mitad —el listado devuelve el estado y no filtra— y el #44 la aplicó
  por primera vez del otro lado: `sp_Vehiculos_ValidarReferencias` **rechaza** registrar un vehículo
  a un cliente inactivo. Ése es el patrón a copiar: la validación en el procedimiento, no sólo el
  filtro en el desplegable.

  Lo que eso significa en concreto, y vale para cliente, vehículo, empleado y todo lo que tenga
  `Estado`:

  - La **grilla del módulo dueño** (`/clientes`) **no filtra por estado**: los inactivos siguen
    listados con su tag. Desactivar no es borrar, y `#43` (historial del cliente) depende de que
    se los pueda seguir abriendo. `GET /api/clientes` devuelve `activo` y tampoco filtra.
  - Los **selectores de otras pantallas** sí filtran: `opciones = activos ∪ { el ya asignado }`.
    El `∪` no es decorativo — al **editar** una cita vieja cuyo cliente se desactivó después, si
    el selector no incluye el asignado el formulario se abre en blanco y guardar lo cambia por
    otro. Es el patrón de `rolesDisponibles` y `empleadosDisponibles` de la #32.
  - El filtrado va **en la consulta que llena el selector**, no en el `INSERT`: un cliente
    inactivo que ya estaba asignado tiene que poder guardarse otra vez.

  Si esto no queda acá, la primera pantalla de citas lo resuelve de otra manera y a la tercera hay
  tres criterios distintos para lo mismo.

---

## 5. Trampas ya encontradas

Errores que costaron tiempo. No repetirlos.

1. **No correr `npm run build` con el dev server levantado.** Ambos escriben en `.next` y el
   dev server queda roto (`Cannot find module './undefined'`). Además, matar el dev server
   deja *workers huérfanos* que provocan un bucle de recargas. Receta:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
2. **`ON DELETE RESTRICT` no existe en SQL Server.** El equivalente es `NO ACTION`. Con
   `RESTRICT` la API ni siquiera arranca.
3. **No esparcir la entidad en el formulario.** `{...usuario}` arrastra el `id`, y el
   `whitelist` del `ValidationPipe` responde `400 property id should not exist`. Hay que armar
   el payload campo por campo. Rompió toda la edición de usuarios.
4. **El mock es más permisivo que la API.** Un flujo que anda contra `localStorage` puede
   fallar contra HTTP. Probar siempre en el modo que se va a entregar.
5. **SQL Server no distingue mayúsculas en los identificadores.** La entidad `usuarios` apunta
   a la misma tabla que `Usuarios`: con `synchronize: true` TypeORM puede alterar la tabla de
   la otra persona. Por eso `synchronize` está fijo en `false` y no es configurable.
6. **`NEXT_PUBLIC_*` se incrusta al compilar.** Agregar o sacar `.env.local` no cambia de modo
   solo: hay que reiniciar el dev server o se sigue probando contra el modo anterior.
7. **Relación N:M y borrado.** Antes de borrar un usuario o un rol hay que vaciar su lado de
   `RolesXUsuarios` / `PermisosXRoles`; si no, la llave foránea rechaza el `DELETE`. Lo hacen
   `sp_Usuarios_Eliminar` y `sp_Roles_Eliminar`, cada uno en su transacción.
8. **`usuarios.save()` con `roles` cargado pisa `RolesXUsuarios`.** TypeORM sincroniza la
   relación N:M por su cuenta, así que un `save()` escribe la tabla aunque exista el
   procedimiento. Por eso desde la #24 **ninguna** escritura de `Usuarios` pasa por el ORM.
9. **La base guarda en UTC y `datetime2` no lleva zona.** El driver arma el `Date`
   interpretando esa hora de pared con el huso del **proceso**, así que un valor de las 05:14
   UTC salía como 11:14Z: seis horas en el futuro. Costó dos veces —un bloqueo vencido que se
   veía vigente (#30) y el último acceso (#31)—. Resuelto con `options.useUTC: true` en la
   conexión, que es el único punto de conversión: de ahí en adelante el instante es correcto,
   la respuesta JSON lleva un ISO con `Z` y el navegador formatea con `toLocaleString()`. Lo
   que dependa del reloj para **decidir** algo se compara en la base (`SYSDATETIME()`), no en
   la API.
10. **El driver tipa los parámetros por su valor.** Un `null` viaja como `nvarchar` y SQL
   Server no lo convierte a `varbinary`: la sal de `sp_Usuarios_Actualizar` se pasa por una
   variable `DECLARE ... CONVERT`, porque `EXEC` no acepta expresiones como argumento.

---

## 6. Comandos

```bash
npm install            # desde la raíz (workspaces)
git config core.hooksPath .githooks   # una vez por clon: bloquea los commits en `main`

npm run dev            # frontend  -> http://localhost:3000
npm run db:up          # SQL Server en Docker
# y después, una sola vez, cargar el esquema oficial (ya no lo crea TypeORM):
docker cp sql/01_TallerMecanico_Schema.sql taller-sqlserver:/tmp/schema.sql
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P 'Taller_2026!' -C -i /tmp/schema.sql
# y los procedimientos de cada tiquete (permisos.sql, roles.sql, usuarios.sql,
# clientes.sql). El bucle recorre el directorio, así que un archivo nuevo entra solo:
# lo único que hay que recordar es volver a correrlo al cambiar de branch.
for archivo in sql/procedimientos/*.sql; do
  docker cp "$archivo" taller-sqlserver:/tmp/sp.sql
  docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd \
    -S localhost -U sa -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -i /tmp/sp.sql
done
npm run api:dev        # API       -> http://localhost:3001/api

npm run build          # build del front  (bajar el dev server antes)
npm run api:build      # build de la API
cd apps/web && npm run lint && npx tsc --noEmit
```

Semilla del mock y de la API: **admin / admin123**. La API sólo siembra si la tabla `Roles`
está vacía, así que nunca pisa datos de la otra persona.

Para trabajar contra la API, en `apps/web/.env.local`:
`NEXT_PUBLIC_API_URL=http://localhost:3001/api` (sin esa variable, modo mock).

---

## 7. Próximos pasos

Orden acordado. Cada uno depende del anterior:

```
#147  Mapear entidades al schema oficial + Empleados   ← HECHO
  ↓
#22   Catálogo de permisos (tabla Permisos, 43 semilla)   ← HECHO
  ↓
#23   Asignar permisos a rol (PermisosXRoles)   ← HECHO
  ↓
#25   Guard de autorización en la API   ← HECHO
  ↓
#24   Roles N:M por usuario (RolesXUsuarios)   ← HECHO
  ↓
#26   Iniciar sesión con usuario o correo   ← HECHO
  ↓
#27   Cerrar sesión   ← HECHO
  ↓
#28   Cambiar la contraseña propia   ← HECHO
  ↓
#29   Restablecer la contraseña de un usuario   ← HECHO
  ↓
#30   Bloqueo temporal por intentos fallidos   ← HECHO
  ↓
#31   Registrar y mostrar el último acceso   ← HECHO
  ↓
#32   Registrar usuario   ← HECHO
  ↓
#33   Modificar usuario y cambiar su estado   ← HECHO
  ↓
#34   Consultar y buscar usuarios   ← HECHO
  ↓
#35   Registrar rol   ← HECHO
  ↓
#36   Modificar rol y cambiar su estado   ← HECHO
  ↓
#37   Consultar roles y sus permisos   ← HECHO
  ↓
#38   Contraseñas con hash y sal (RNF-002)   ← HECHO
  ↓
#39   SQLi, XSS, CSRF y HTTPS   ← HECHO (cierra la Fase 1)
```

Las dos últimas son **transversales**: no agregan pantallas, auditan lo que ya existe. La
#38 dejó el rehash de la contraseña al iniciar sesión y documentó qué es `Usuarios.Sal`
(ver *Contraseñas: hash y sal*); la #39 dejó el mensaje único de error, el rechazo de
etiquetas, la verificación de origen y la constancia de lo que ya cumplía (ver *Estado de
la seguridad al cerrar la Fase 1*). Lo único que queda abierto de la fase es el **HTTPS
del hosting**, que no se resuelve desde el repositorio.

Desde la #26 el login busca la cuenta con `sp_Usuarios_ObtenerPorNombreOCorreo` (no filtra
por `Estado`, para poder responder el mensaje del usuario inactivo), audita el ingreso en
`Bitacoras` con la IP, sella `Usuarios.UltimoAcceso` y redirige al **primer módulo que los
permisos del usuario habilitan** (`data/permisos.ts` → `rutaInicial`); sin ninguno, a
`/auth/access`.

Cómo quedó el resto del ciclo de sesión:

- **#27**: `POST /auth/logout` invalida la sesión del servidor, borra la cookie y audita la
  salida. La sesión local se cierra siempre, notificado o no.
- **#28**: `POST /auth/contrasenia` (sólo pide sesión, ningún permiso del catálogo) compara la
  actual con bcrypt y escribe por `sp_Usuarios_ActualizarContrasenia`. El mínimo de la
  contraseña es **8** en todo el proyecto (`apps/api/src/common/contrasenia.ts` y
  `apps/web/data/contrasenia.ts`).
- **#29**: `POST /usuarios/:id/contrasenia` (permiso `usuarios/modificar`) genera una temporal
  que se muestra **una sola vez**. Que la contraseña vigente sea temporal **no tiene columna**
  en `Usuarios`: se deriva de `Bitacoras`, comparando el último `'Restablecimiento de
  contraseña'` contra el último `'Cambio de contraseña'`. Por eso esos dos eventos son los
  únicos que **no** son best-effort: van en la misma transacción que el cambio. Mientras la
  contraseña sea temporal el guard responde 409 a todo salvo ver la sesión, cambiar la
  contraseña y cerrar sesión.
- **#30**: cinco intentos fallidos bloquean quince minutos. `sp_Usuarios_RegistrarIntentoFallido`
  y `sp_Usuarios_ReiniciarIntentos` son los **únicos** que escriben `IntentosFallidos` y
  `BloqueadoHasta`; el login corta antes de comparar la contraseña, así que la cuenta bloqueada
  responde lo mismo con la contraseña correcta que con la incorrecta.
- **#31**: `UltimoAcceso` viaja al front como ISO con `Z` y `null` cuando nunca ingresó — el
  texto `'Nunca'` es de la vista, y el `null` es lo que manda esas filas al final del orden.

La cadena de permisos está cerrada. El contrato de usuario expone `roles: [{ id, nombre }]`
para leer y `rolesIds: number[]` para escribir, y la sesión (`GET /auth/sesion`) devuelve
`roles` más la **unión** de sus permisos, resuelta por `sp_Permisos_ListarPorUsuario`.

Dos advertencias:

- **#23 rompe el modelo de permisos actual** (`data/pantallas.ts`, `usePermisos`,
  `GuardaDeAcceso`). Hacerlo de una sola pasada, no en dos.
- **#25 va junto con los anteriores, no después.** Si la API queda abierta mientras se migra,
  se prueba con permisos que el servidor todavía no valida y los bugs aparecen tarde.

En paralelo, sin depender de la base: el **frontend en modo mock** de la Fase 2
(clientes y vehículos), issues #40 a #48.

---

## 8. El tablero

Repo: `joseetg05/taller-mecanico` · Project #2 *Taller Mecánico - Kanban* · 133 issues abiertos.

Milestones por fase: Fase 0 (base de datos) → Fases 1 a 9 → Cierre (entregables y pruebas).
Labels por tipo (`frontend`, `backend`, `base-de-datos`, `documentacion`, `pruebas`,
`seguridad`), por módulo y por prioridad.

**Ojo con la Fase 0**: `sql/01_TallerMecanico_Schema.sql` todavía no está en git y trae la
contraseña del servidor en el encabezado. Hay que limpiarla **antes** del primer commit
(issue #21), porque después queda en el historial.
