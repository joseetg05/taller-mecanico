# Arranque — #38 Contraseñas con hash y sal según el schema

> Documento de acción para el tiquete
> [#38 [RNF-002] Contraseñas con hash y sal según el schema](https://github.com/joseetg05/taller-mecanico/issues/38).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y `docs/TIQUETE-28.md`.
> Estimación del tablero: 5 puntos, prioridad alta, labels `backend`, `base-de-datos`, `seguridad`.

---

## 1. Dónde encaja

```
#26 … #31   ciclo de sesión      #32 … #34   usuarios      #35 … #37   roles     ← hechos o en revisión
  ↓
#38 Contraseñas con hash y sal (RNF-002)   ← este
#39 SQLi, XSS, CSRF y HTTPS (RNF-004/005/006/007)
```

Los dos últimos de la Fase 1 son **transversales**: no agregan pantallas, revisan cómo está hecho lo
que ya existe. Y este tiquete arranca con una particularidad: **su criterio 1 describe el estado del
código de una forma que no coincide con lo que hay** (§2.a). Vale resolver eso antes de tocar nada,
porque de ahí sale si el tiquete es chico o grande.

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Hash en `ContraseniaHash` y sal en `Sal` | **Depende de qué se entienda por "sal"** (§2.a). La columna **sí** se usa |
| 2 — Validar comparando, nunca descifrar | **Hecho.** `bcrypt.compare`; no hay ningún camino que recupere la contraseña |
| 3 — Ningún endpoint devuelve hash ni sal | **Hecho** y verificado en la #34: los procedimientos de lectura enumeran columnas y la entidad marca `select: false` |
| 4 — Los datos de prueba también hasheados | **No aplica todavía… y hay que coordinarlo** (§2.c) |
| 5 — Poder validar hashes viejos y recalcular al siguiente login | **FALTA. Es el trabajo real** (§2.b) |
| 6 — Los SPs reciben hash y sal separados; ninguno devuelve esas columnas | **Casi.** La primera mitad está; la segunda choca con el login (§2.d) |
| 7 — Diseño | No aplica: no hay pantalla |

### a) La premisa del criterio 1 no describe lo que hay

El criterio dice: *"la implementación actual guarda un hash bcrypt en una sola columna y **no usa la
columna de sal**"*. Medido en la base ahora mismo:

```
admin | hash=$2b$10$ElO... (60 chars) | sal=29 bytes | sal == prefijo del hash: SÍ
chino | hash=$2b$10$v0e... (60 chars) | sal=29 bytes | sal == prefijo del hash: SÍ
```

O sea que `Usuarios.Sal` **sí se está usando**: guarda los 29 caracteres del prefijo bcrypt
(`$2b$10$` + los 22 de la sal), que es exactamente la sal con la que se hasheó. Lo hace
`UsuariosService.hashear()` desde la #147, porque `Sal` es `VARBINARY(64) NOT NULL` y había que
poner algo real ahí, no un relleno.

Entonces la pregunta del tiquete es otra: **¿RNF-002 pide una sal independiente del hash?**

- **Interpretación A (recomendada): ya se cumple.** bcrypt genera una sal aleatoria por contraseña
  y la embebe en el resultado; el `Sal` de la tabla es esa misma sal, guardada aparte para satisfacer
  la estructura del schema. Dos usuarios con la misma contraseña tienen hashes distintos, que es la
  propiedad que la sal aporta — se puede demostrar en dos líneas y cierra el criterio.
- **Interpretación B: sal independiente.** Generar `randomBytes(16)` y hashear `sal + contraseña`.
  Esto **no mejora la seguridad** —bcrypt ya lo hace, y armar el "pepper" a mano suele empeorarlo—,
  **invalida todas las contraseñas existentes** y obliga a una migración. Si se toma este camino,
  el criterio 5 deja de ser un extra y pasa a ser obligatorio.

**Antes de escribir código conviene preguntarle a quien evalúa qué espera**, porque la diferencia
entre A y B es media hora contra dos días. Y en cualquier caso hay que **dejar escrito en el PR y
en el código** por qué la sal es lo que es: el criterio está redactado sobre una premisa distinta y
quien lea el repo sin contexto va a pensar lo mismo que el tiquete.

### b) El criterio 5 es lo único que falta de verdad

*"Si el algoritmo de hash cambia en el futuro, el sistema debe poder validar contraseñas guardadas
con el esquema anterior y recalcularlas al siguiente inicio de sesión exitoso."*

Hoy no existe nada de eso: el login compara con `bcrypt.compare` y listo. Lo que hay que construir
es el patrón conocido como **rehash on login**:

1. el login valida con el hash guardado, como ahora;
2. si la validación pasa **y** el hash no cumple el esquema vigente, se recalcula con el esquema
   nuevo y se guarda;
3. si falla, no se toca nada.

Lo bueno es que bcrypt trae con qué decidir el paso 2 sin inventar una columna de versión:
`bcrypt.getRounds(hash)` devuelve el coste con el que se generó, y el prefijo dice la variante
(`$2a$`, `$2b$`). Comparando eso con las constantes actuales (`VUELTAS_DE_SAL = 10`) se sabe si el
hash es viejo. Si algún día se cambia de algoritmo —a scrypt, por ejemplo—, el prefijo también lo
delata.

Dos cosas para resolver:

- **Dónde vive el recálculo.** El login ya escribe en `Usuarios` por procedimiento
  (`sp_Usuarios_RegistrarAcceso`, `sp_Usuarios_ReiniciarIntentos`), así que reusar
  `sp_Usuarios_ActualizarContrasenia` (#28) es directo. Ojo con lo que ese camino arrastra: desde la
  #30 el reinicio de intentos va aparte y desde la #29 el cambio de contraseña **escribe una bitácora
  obligatoria** que cancela el "debe cambiar la contraseña". Un rehash silencioso **no puede** dejar
  ese evento, o desactivaría la obligación de la #29 sin que nadie cambiara nada. Es la trampa más
  fina del tiquete.
- **Qué pasa si el recálculo falla.** Es mantenimiento, no autenticación: el login ya fue exitoso y
  tiene que completarse igual, como el sello de último acceso (#31).

### c) El criterio 4 y el reparto del trabajo

`sql/` tiene el schema y los tres archivos de procedimientos. **El schema no trae ningún `INSERT`**
(cero) y no existe todavía un script de datos de prueba. Y según `CONTEXTO-DESARROLLO.md`, los datos
de prueba son de **la otra persona**.

Ahí hay algo concreto que este tiquete tiene que resolver, y no es código: **bcrypt no se puede
calcular en T-SQL**. Si el script de datos de prueba inserta usuarios, no hay forma de que genere
hashes por su cuenta. Las salidas posibles:

- que el script **no** inserte usuarios y los usuarios de prueba los siembre la API (que es lo que
  ya hace `semilla.service.ts`, y desde la #35 con los siete roles);
- o darle a la otra persona **hashes ya calculados** para pegar en el script, con una utilidad
  nuestra que los genere.

Cualquiera sirve, pero hay que acordarlo con ella antes de cerrar el criterio: es su archivo.

### d) El criterio 6 choca con el login

*"…y ningún procedimiento debe devolver esas columnas"*. Hoy **`sp_Usuarios_ObtenerPorNombreOCorreo`
devuelve `ContraseniaHash` y `Sal`** (#26), porque es el único punto que necesita el hash para poder
comparar. Sin eso no hay login.

La forma de acercarse al criterio sin romper nada: **dejar de devolver `Sal`**. `bcrypt.compare`
sólo necesita el hash completo —la sal ya está adentro—, así que esa columna viaja sin que nadie la
use. Con eso queda un único procedimiento devolviendo un único dato sensible, con un comentario que
explique por qué es la excepción, y el criterio se cumple en todo lo demás.

Ojo si se toma la interpretación B de §2.a: ahí la sal **sí** haría falta para comparar, y esta
recomendación se cae.

### Piezas que ya existen y conviene reutilizar

- **`UsuariosService.hashear()`**: el único lugar que decide cómo se hashea. Que siga siendo el único.
- **`sp_Usuarios_ActualizarContrasenia`** (#28) y `actualizarContraseniaAuditada` (#29): las dos vías
  de escritura de contraseña, con su transacción y su bitácora.
- **`common/contrasenia.ts`**: donde viven el largo mínimo y el generador de temporales. Las
  constantes del esquema de hash (variante y coste) van ahí.

---

## 3. Criterios de aceptación

1. Cuando se guarda una contraseña, el sistema debe almacenarla en `Usuarios.ContraseniaHash` con su
   sal en `Usuarios.Sal`, respetando la estructura del schema; la implementación actual guarda un
   hash bcrypt en una sola columna y no usa la columna de sal (RNF-002).
2. Cuando se valida un inicio de sesión, el sistema debe comparar contra el hash almacenado y nunca
   descifrar ni recuperar la contraseña original.
3. Cuando se consulta un usuario por cualquier endpoint, la respuesta no debe incluir el hash ni la
   sal en ningún caso.
4. Cuando se registran usuarios en el script de datos de prueba, las contraseñas también deben quedar
   hasheadas con sal, no en texto plano.
5. Si el algoritmo de hash cambia en el futuro, el sistema debe poder validar contraseñas guardadas
   con el esquema anterior y recalcularlas al siguiente inicio de sesión exitoso.
6. Cuando se definan los procedimientos que escriben usuarios, `sp_Usuarios_Insertar` y
   `sp_Usuarios_ActualizarContrasenia` deben recibir el hash y la sal ya calculados por la API como
   parámetros separados, y ningún procedimiento debe devolver esas columnas.
7. El diseño visual queda a criterio del desarrollador respetando el design system actual.

---

## 4. Lo que hay que construir

### a) La decisión de §2.a, primero

Preguntar; y si no se puede, tomar la interpretación A y **documentarla donde se vea**: un comentario
en `hashear()`, un párrafo en `CONTEXTO-DESARROLLO.md` y la explicación en el PR. El criterio se
cumple con una demostración: dos usuarios con la misma contraseña tienen hashes distintos.

### b) El rehash al login (criterio 5)

En `AuthService.login`, después de que `bcrypt.compare` dio verdadero y **antes** de armar la
respuesta:

- comparar el esquema del hash guardado (`getRounds` + prefijo) con el vigente;
- si difiere, recalcular con la contraseña en claro que ya se tiene en la mano —es el único momento
  en que existe— y guardar por procedimiento;
- envolverlo para que un fallo no rompa el login;
- **no escribir la bitácora de "cambio de contraseña"** (§2.b): esto no es un cambio pedido por
  nadie, y ese evento tiene un significado en la #29. Si se quiere dejar rastro, que sea otra acción
  —`'Rehash de contraseña'`— y por `registrar`, no por `registrarObligatorio`.

Y algo para poder probarlo de verdad: hace falta **poder generar un hash "viejo"**. Con bcrypt
alcanza con hashear a un coste distinto (por ejemplo 8) y escribirlo a mano en la fila; el login
siguiente debería dejarlo en 10.

### c) La sal fuera del SP de credenciales (criterio 6)

Ver §2.d: sacar `Sal` del `SELECT` de `sp_Usuarios_ObtenerPorNombreOCorreo` y de `FilaCredencial`.
Es un cambio chico con un efecto bueno: la sal deja de viajar por la red interna sin motivo.

### d) El criterio 4, acordado

Según lo que se acuerde en §2.c: o el script de datos de prueba no crea usuarios, o se le entrega una
utilidad que genere los hashes. En cualquier caso, **que quede escrito en el PR** para que la otra
persona lo lea.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1: la sal está y es la del hash; dos contraseñas iguales dan hashes distintos
Q "SELECT NombreUsuario, LEFT(ContraseniaHash,29) AS prefijo, DATALENGTH(Sal) AS bytes,
          CASE WHEN CONVERT(VARCHAR(64),Sal) = LEFT(ContraseniaHash,29) THEN 'coincide' ELSE 'no' END
   FROM Usuarios"

# criterio 3: ningún endpoint los devuelve
curl -s -b /tmp/admin.txt $A/usuarios   | grep -ci "contrasenia\|hash\|sal"   # 0
curl -s -b /tmp/admin.txt $A/auth/sesion | grep -ci "contrasenia\|hash\|sal"  # 0

# criterio 5: fabricar un hash viejo y ver que el login lo recalcula
#   1. generar con coste 8 desde node y escribirlo en la fila del usuario de prueba
#   2. entrar con ese usuario
#   3. el hash tiene que haber pasado a coste 10 (y la contraseña seguir sirviendo)
Q "SELECT LEFT(ContraseniaHash,7) AS coste FROM Usuarios WHERE NombreUsuario='<prueba>'"

# criterio 6: el SP de credenciales ya no devuelve la sal
Q "EXEC sp_Usuarios_ObtenerPorNombreOCorreo 'admin'"
```

Checklist antes de pedir revisión:

- [ ] Queda escrito —en el código y en el PR— **qué es `Usuarios.Sal`** y por qué, con la
      demostración de que dos contraseñas iguales producen hashes distintos
- [ ] Ningún endpoint devuelve hash ni sal (probar `/usuarios`, `/usuarios/:id`, `/auth/sesion`,
      `/auth/login`)
- [ ] Un hash con **coste viejo** se valida y **queda recalculado** tras el login exitoso
- [ ] Un login **fallido** con un hash viejo **no** recalcula nada
- [ ] El rehash **no** deja el evento de 'Cambio de contraseña' en `Bitacoras` (o la obligación de la
      #29 se cancelaría sola)
- [ ] Si el recálculo falla, el login se completa igual
- [ ] `sp_Usuarios_ObtenerPorNombreOCorreo` ya no devuelve `Sal`, y el login sigue funcionando
- [ ] El cambio de contraseña propio (#28), el restablecimiento (#29) y el alta (#32) siguen
      guardando hash y sal coherentes
- [ ] El bloqueo por intentos (#30) y el último acceso (#31) siguen intactos
- [ ] Acordado y escrito qué pasa con los datos de prueba (criterio 4)
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] La semilla `admin/admin123` entra, y su hash quedó con el esquema vigente
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **El criterio 1 describe el código de una forma que no es la actual.** Medir antes de "arreglar":
   la columna `Sal` se usa desde la #147.
2. **No inventar una sal independiente sin preguntar.** Invalida todas las contraseñas existentes y
   no mejora nada: bcrypt ya sala.
3. **El rehash no puede escribir la bitácora de cambio de contraseña**: ese evento cancela la
   obligación de la #29 y un rehash silencioso desactivaría el "debe definir una contraseña nueva".
4. **El rehash necesita la contraseña en claro**, que sólo existe dentro del login. No hay forma de
   hacerlo en un proceso aparte, y está bien que sea así.
5. **Un fallo del rehash no puede tumbar el login** — es mantenimiento.
6. **`sp_Usuarios_ObtenerPorNombreOCorreo` tiene que seguir devolviendo el hash.** El criterio 6 dice
   "ninguno", pero sin el hash no hay comparación posible: la excepción es necesaria y hay que
   escribirla, no esconderla.
7. **bcrypt no se puede calcular en T-SQL**: el script de datos de prueba no puede generar hashes
   por su cuenta (criterio 4).
8. **No cambiar `VUELTAS_DE_SAL` "de paso".** Subir el coste es una decisión con impacto en el tiempo
   de login; si se hace, el rehash del criterio 5 se encarga de migrar, pero conviene que sea
   deliberado.
9. **Los procedimientos se aplican a mano** si se los toca.
10. **En el PR usar `Closes #38`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Los 5 puntos del tablero suponen reescribir el almacenamiento. Medido, el trabajo real es **el
criterio 5** —el rehash al login— más dos cosas chicas: sacar la sal del SP de credenciales y dejar
documentado qué es esa columna. Si la respuesta a §2.a es la interpretación A, el tiquete es de 2 o 3
puntos; si es la B, son 5 o más e incluye una migración de todas las contraseñas.

**Preguntar antes de empezar** es literalmente la tarea de mayor valor de este tiquete.

Y una cosa que **no** es de acá: cambiar de bcrypt a scrypt o argon2. El criterio 5 pide poder
migrar, no migrar.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/38-hash-y-sal
# ... trabajo
git add -A && git commit -m "feat(api): recalcular el hash de la contrasenia al iniciar sesion (#38)"
git push -u origin feat/38-hash-y-sal
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
