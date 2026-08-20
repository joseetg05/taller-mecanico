# Arranque — #39 Protección contra SQLi, XSS, CSRF y HTTPS

> Documento de acción para el tiquete
> [#39 [RNF-004/005/006/007] Protección contra SQLi, XSS, CSRF y HTTPS](https://github.com/joseetg05/taller-mecanico/issues/39).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y `docs/TIQUETE-25.md`
> si existe; si no, la sección de autorización de `CONTEXTO-DESARROLLO.md`.
> Estimación del tablero: 8 puntos, prioridad alta, labels `backend`, `frontend`, `seguridad`,
> `transversal`.

---

## 1. Dónde encaja

```
#25   guard, sesión en cookie httpOnly, auditoría de 403     ← mergeado
#38   contraseñas con hash y sal
  ↓
#39 SQLi, XSS, CSRF y HTTPS   ← este, y cierra la Fase 1
```

Es el tiquete más grande de la fase por puntos, pero **la mitad ya está hecha** —y no por casualidad:
la #25 dejó la sesión en cookie `httpOnly` justamente porque el enunciado pide CSRF, y la convención
de procedimientos con parámetros viene de la #24. Lo que falta son tres cosas concretas y una que no
depende de nosotros. Conviene medir antes de estimar, porque **de los seis criterios técnicos, tres
ya se cumplen**.

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Consultas parametrizadas, sin concatenar valores del cliente | **Hecho.** Verificado: no hay una sola interpolación en `query()` |
| 2 — Escapar el texto en pantalla / rechazar etiquetas ejecutables en la API | **A medias.** El front ya está cubierto; **la API no rechaza nada** (§2.b) |
| 3 — CORS y CSRF | **A medias.** CORS con lista de orígenes y `credentials`; **CSRF no hay** (§2.c) |
| 4 — HTTPS y marcas de la cookie | **A medias.** Las marcas están; el HTTPS depende del hosting (§2.d) |
| 5 — `'Ocurrió un error inesperado, intente nuevamente.'` sin trazas | **A medias.** No se filtran trazas, pero **el texto es otro** (§2.a) |
| 6 — SPs con parámetros y orden dinámico por `CASE` | **Hecho.** Verificado en los tres archivos (§2.e) |
| 7 — Diseño | No aplica |

### a) El criterio 5: el mensaje no es el que pide

Hoy hay **tres textos distintos** para lo mismo:

```ts
// apps/api/src/common/filters/filtro-de-excepciones.ts
let mensaje: string | string[] = 'Error interno del servidor.';

// apps/web/app/(main)/usuarios/page.tsx, roles, permisos
'Ocurrió un error inesperado.'
```

Y el criterio pide `'Ocurrió un error inesperado, intente nuevamente.'` Es el trabajo más barato del
tiquete: unificarlo en la API y en el front, con el patrón que ya usan `data/usuarios.ts` y
`data/roles.ts` desde la #32.

Lo que **sí** está bien y no hay que romper: el filtro devuelve `{ statusCode, message, path,
timestamp }` y **no** incluye stack ni nombres de tablas; los 5xx se registran completos en el log del
servidor y los 4xx no ensucian nada. Eso ya cumple la parte de "sin exponer trazas" — conviene
verificarlo con un 500 real y dejarlo escrito, no rehacerlo.

### b) El criterio 2: la mitad del front está, la de la API no existe

- **En pantalla**: React escapa todo lo que interpola, y verifiqué que **no hay ni un
  `dangerouslySetInnerHTML`** en `app/` ni en `layout/`. Un nombre de rol con `<script>` se muestra
  como texto, no se ejecuta. Esa mitad está cumplida y alcanza con demostrarla.
- **En la API**: los DTO validan tipo y largo (`@IsString`, `@MaxLength(60)`, `@IsEmail`) y el
  `ValidationPipe` global tiene `whitelist`, así que una propiedad de más se rechaza. Pero **nada
  mira el contenido**: hoy se puede guardar un rol llamado `<script>alert(1)</script>` y la API lo
  acepta.

Lo que hay que construir es esa validación de contenido, y conviene decidir **cómo** antes de
escribir:

- **Rechazar** (lo que pide el criterio: *"la API debe rechazar contenido con etiquetas
  ejecutables"*): un validador propio reutilizable —del estilo `@SinEtiquetas()`— aplicado a los
  campos de texto libre. Predecible y explícito.
- **Sanear** (quitar las etiquetas y guardar el resto): cambia lo que el usuario escribió sin
  avisarle. No es lo que pide el criterio.

Recomendado: rechazar, con un mensaje claro, y aplicarlo a los campos de texto que hoy existen
—`usuario`, `correo`, `nombre` y `descripcion` de rol— más los que vengan. Ojo con no pasarse: un
`<` legítimo en una descripción no es un ataque, así que el validador debería buscar **etiquetas**
(`<algo>`), no cualquier signo.

### c) El criterio 3: CORS sí, CSRF no

```ts
app.enableCors({ origin: origenes, credentials: true });
```

CORS está y con lista de orígenes configurable, así que un origen no autorizado no puede leer las
respuestas. **CSRF es otra cosa** y hoy la única defensa es indirecta: la cookie es
`sameSite: 'lax'`, que el navegador no manda en peticiones POST desde otro sitio. Eso frena el caso
clásico, pero el enunciado pide **protección contra CSRF configurada** (RNF-006) y `lax` no es una
configuración de CSRF, es un efecto lateral afortunado.

Dos caminos, y hay que elegir uno:

- **Verificar el origen de las escrituras** (barato): en un interceptor o en el guard, para
  `POST/PATCH/DELETE`, exigir que `Origin` (o `Referer`) esté en la lista de orígenes permitidos.
  Son diez líneas, no cambia el front y cubre el ataque real.
- **Token CSRF de doble envío** (lo canónico): una cookie legible con un valor aleatorio que el front
  reenvía en una cabecera, y la API compara. Es más trabajo —toca `cliente.ts` y todas las
  escrituras— y hay que decidir qué pasa cuando el token vence.

Recomendado: **el primero**, dejando escrito por qué, más un test que demuestre que una escritura con
`Origin` ajeno se rechaza. Si quien evalúa pide el token, el segundo camino queda planteado.

### d) El criterio 4: las marcas están, el HTTPS no depende del código

`cookieSegura` ya existe y por defecto vale `true` en producción:

```ts
cookieSegura: booleano(process.env.COOKIE_SEGURA, entorno === 'production')
```

y la cookie se emite con `httpOnly: true`, `sameSite: 'lax'`, `secure` según eso y `path: '/'`. O sea
que **la parte del código está cumplida**: en producción la cookie sale con `Secure`.

Lo que falta es **servir la aplicación por HTTPS en el hosting**, y eso no se resuelve en el
repositorio: depende de dónde se publique y de quién administre el certificado. Este tiquete puede,
como máximo:

- verificar que con `COOKIE_SEGURA=true` la cookie sale con `Secure` (se ve en la respuesta);
- dejar documentado en el PR y en `CONTEXTO-DESARROLLO.md` qué hace falta del lado del hosting;
- y decir **explícitamente** que el criterio 4 queda cumplido a medias hasta que exista el
  despliegue, en vez de marcarlo como hecho.

### e) Lo que ya cumple, y conviene demostrar en vez de tocar

- **Criterio 1**: busqué interpolación en las llamadas a `query()` de toda la API y **no hay
  ninguna**; todos los valores viajan como parámetros (`@0`, `@1`, …). Los CSV de roles y permisos se
  abren con `STRING_SPLIT` dentro del SP, no se concatenan.
- **Criterio 6**: ningún procedimiento usa `EXEC()`, `sp_executesql` ni concatenación para armar SQL.
  Y el orden dinámico ya está resuelto como pide el criterio — `sp_Permisos_Listar`:

  ```sql
  ORDER BY
      CASE WHEN @Orden = 'nombre'      THEN p.Nombre END ASC,
      CASE WHEN @Orden = 'nombre_desc' THEN p.Nombre END DESC,
      ...
  ```

Para los dos, el trabajo de este tiquete es **verificarlo y dejar constancia**, no reescribir nada.
Un PR que diga "verificado, así está y así se mantiene" vale más que un cambio.

---

## 3. Criterios de aceptación

1. Cuando la API consulta la base de datos, debe hacerlo siempre con consultas parametrizadas o el
   query builder del ORM, sin concatenar valores recibidos del cliente (RNF-004).
2. Cuando se muestra en pantalla un texto ingresado por el usuario, el sistema debe escaparlo de modo
   que no se ejecute como script, y la API debe rechazar contenido con etiquetas ejecutables en los
   campos de texto (RNF-005).
3. Cuando llega una petición de escritura desde un origen no autorizado, el sistema debe rechazarla
   mediante la restricción de CORS y la protección contra CSRF configurada (RNF-006).
4. Cuando la aplicación se publica en el hosting, debe servirse por HTTPS y las cookies de sesión
   deben tener las marcas de seguridad correspondientes (RNF-007, RNF-027).
5. Cuando ocurre un error interno, el sistema debe mostrar
   `'Ocurrió un error inesperado, intente nuevamente.'` sin exponer trazas, nombres de tablas ni
   detalles internos (RNF-009).
6. Cuando se escriban los procedimientos almacenados, todos deben recibir los valores como parámetros
   y ninguno debe construir SQL dinámico por concatenación; si un listado necesita orden dinámico,
   debe resolverse con `CASE` sobre columnas conocidas.
7. El diseño visual queda a criterio del desarrollador respetando el design system actual.

---

## 4. Lo que hay que construir

### a) El mensaje único (criterio 5)

`'Ocurrió un error inesperado, intente nuevamente.'` en el filtro de excepciones y en los tres lugares
del front que hoy dicen otra cosa. Va a las constantes compartidas, como los literales de la #32.

Y una verificación que hay que hacer aunque parezca obvia: provocar un 500 real y confirmar que la
respuesta **no** trae stack, nombre de tabla, ni el mensaje de SQL Server. Con romper un procedimiento
a propósito alcanza — es el truco que usamos en la #29 y la #30.

### b) El validador de etiquetas (criterio 2)

Un decorador reutilizable en `common/` aplicado a los campos de texto libre, con un mensaje propio. Y
la demostración de la otra mitad: crear un rol con `<script>` en el nombre y ver que **si se guardara**
la pantalla lo muestra como texto.

### c) La protección CSRF (criterio 3)

El camino elegido en §2.c, con dos pruebas: una escritura con `Origin` permitido pasa, una con
`Origin` ajeno se rechaza. Ojo con no romper las herramientas de desarrollo: `curl` no manda `Origin`,
así que hay que decidir qué pasa con las peticiones **sin** ese encabezado —rechazarlas rompería todo
el flujo de pruebas de este proyecto, que es enteramente `curl`—. Lo razonable: exigir que **si viene**
`Origin`, esté permitido.

### d) Documentar el HTTPS (criterio 4)

Lo de §2.d: verificación de la marca `Secure` con `COOKIE_SEGURA=true`, y qué falta del hosting escrito
donde se lea.

### e) La constancia de los criterios 1 y 6

Un párrafo en el PR con lo verificado y **cómo se verificó**, para que la próxima persona pueda
repetirlo en vez de confiar.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1: ninguna interpolación en las consultas
grep -rn 'query(`' apps/api/src | grep '\${'          # no debe devolver nada

# criterio 6: nada de SQL dinámico en los procedimientos
grep -rn "EXEC(\|sp_executesql" sql/procedimientos/   # no debe devolver nada

# criterio 2: la API rechaza etiquetas
curl -s -b $C -X POST $A/roles -H 'Content-Type: application/json' \
  -d '{"nombre":"<script>alert(1)</script>","descripcion":"x","permisos":["inicio/consultar"],"activo":true}'

# criterio 3: escritura con Origin ajeno
curl -s -b $C -o /dev/null -w "origen ajeno: %{http_code}\n" -X POST $A/roles \
  -H 'Content-Type: application/json' -H 'Origin: http://evil.example' \
  -d '{"nombre":"QA CSRF","descripcion":"x","permisos":["inicio/consultar"],"activo":true}'
curl -s -b $C -o /dev/null -w "origen propio: %{http_code}\n" -X POST $A/roles \
  -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' \
  -d '{"nombre":"QA CSRF ok","descripcion":"x","permisos":["inicio/consultar"],"activo":true}'

# criterio 4: la cookie sale con sus marcas
COOKIE_SEGURA=true npm run api:dev    # y después:
curl -s -i -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}' | grep -i "set-cookie"

# criterio 5: un 500 real no filtra nada
Q "EXEC sp_rename 'dbo.sp_Usuarios_Listar', 'sp_Usuarios_Listar_off'"
curl -s -b $C $A/usuarios
Q "EXEC sp_rename 'dbo.sp_Usuarios_Listar_off', 'sp_Usuarios_Listar'"
```

Checklist antes de pedir revisión:

- [ ] Un 500 real devuelve `'Ocurrió un error inesperado, intente nuevamente.'` y **nada más**: sin
      stack, sin nombres de tabla, sin el mensaje de SQL Server
- [ ] El log del servidor **sí** tiene el detalle completo del 500
- [ ] El front muestra ese mismo literal donde antes decía otra cosa (usuarios, roles, permisos)
- [ ] La API rechaza `<script>` en los campos de texto de usuarios y de roles, con un mensaje claro
- [ ] Un `<` suelto en una descripción **no** se rechaza (no pasarse de estricto)
- [ ] Un texto con etiquetas que ya esté guardado se muestra como **texto**, no se ejecuta
- [ ] Una escritura con `Origin` ajeno se rechaza; con el propio pasa; **sin** `Origin` sigue
      funcionando (o se documenta el cambio de flujo de pruebas)
- [ ] Con `COOKIE_SEGURA=true` el `Set-Cookie` trae `HttpOnly`, `SameSite=Lax` y `Secure`
- [ ] Queda escrito qué falta del hosting para cerrar el criterio 4
- [ ] **Nada de esto rompió lo anterior**: login, logout, sesión, cambio y restablecimiento de
      contraseña, bloqueo por intentos, y las cuatro pantallas
- [ ] `grep` de interpolación en `query()` y de SQL dinámico en los procedimientos: **vacíos**, con
      la constancia en el PR
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **Tres de los seis criterios técnicos ya se cumplen.** Medir antes de reescribir: el valor está en
   demostrarlo, no en tocarlo.
2. **`sameSite: 'lax'` no es "protección CSRF configurada"**, aunque frene el caso clásico. Hay que
   decidir y escribir cuál es la protección.
3. **Cuidado con exigir `Origin` siempre**: `curl` no lo manda, y todas las pruebas de este proyecto
   son con `curl`. Exigirlo sólo cuando viene.
4. **No sanear en silencio.** El criterio pide rechazar; cambiar el texto del usuario sin avisar es
   peor que rechazarlo.
5. **No pasarse con el validador**: un `<` en una descripción no es un ataque. Buscar etiquetas, no
   caracteres.
6. **El criterio 4 no se cierra desde el repositorio.** Decirlo, en vez de marcarlo hecho.
7. **El filtro de excepciones ya no filtra trazas** — verificarlo, no reescribirlo, y sobre todo no
   sacarle el log del servidor: es lo único que queda para diagnosticar un 500.
8. **Este tiquete toca configuración global** (`main.ts`, el filtro, los DTO): un error acá se ve en
   todas las pantallas. Probar el ciclo completo antes de pedir revisión.
9. **Los procedimientos se aplican a mano** si se los toca (no debería hacer falta).
10. **En el PR usar `Closes #39`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

De los 8 puntos del tablero, medido: **el mensaje único es media hora**, el validador de etiquetas y
la verificación del CSRF son el corazón del tiquete, y los criterios 1 y 6 son documentación de algo
que ya está bien. El criterio 4 es mitad código —ya hecho— y mitad infraestructura.

Orden que conviene:

1. **El mensaje** (criterio 5): chico, visible y no rompe nada.
2. **La constancia de los criterios 1 y 6**: leer y escribir, cero riesgo.
3. **El validador de etiquetas** (criterio 2).
4. **El CSRF** (criterio 3), que es el que puede romper el flujo de pruebas si se hace de más.
5. **La documentación del HTTPS** (criterio 4).

Y dos avisos:

- **Va después de la #38**: las dos tocan seguridad transversal, pero la #38 toca `usuarios.service`
  y el login, y este tiquete toca los DTO y el filtro global. Si se hacen en paralelo, el conflicto es
  chico pero el riesgo de pisar el criterio 5 de la #38 (el rehash) no vale la pena.
- **Este tiquete cierra la Fase 1.** Vale aprovechar el PR para dejar `CONTEXTO-DESARROLLO.md` con el
  estado real de seguridad: qué está cubierto, qué queda en manos del hosting y qué se decidió en cada
  criterio. Es lo que va a leer quien evalúe.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/39-sqli-xss-csrf-https
# ... trabajo
git add -A && git commit -m "feat(api): mensaje unico de error, rechazo de etiquetas y verificacion de origen (#39)"
git push -u origin feat/39-sqli-xss-csrf-https
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
