# Guía técnica — Taller Mecánico

Para quien se acaba de sumar al proyecto. La idea es que después de leer esto puedas
**ubicar cualquier archivo, entender por qué está donde está y trabajar un tiquete sin
romper nada**.

No es un manual de referencia: es el recorrido que hubiera querido leer el primer día.
Cuando algo del código contradiga este documento, **gana el código** — y avisá, para
corregirlo acá.

---

## Índice

1. [Qué es esto y con qué está hecho](#1-qué-es-esto-y-con-qué-está-hecho)
2. [Levantar el entorno en diez minutos](#2-levantar-el-entorno-en-diez-minutos)
3. [El mapa del repositorio](#3-el-mapa-del-repositorio)
4. [La regla que explica casi todo: la base manda](#4-la-regla-que-explica-casi-todo-la-base-manda)
5. [Cómo está armada la API](#5-cómo-está-armada-la-api)
6. [Cómo está armado el frontend](#6-cómo-está-armado-el-frontend)
7. [Sesión, permisos y auditoría](#7-sesión-permisos-y-auditoría)
8. [El flujo del negocio, de punta a punta](#8-el-flujo-del-negocio-de-punta-a-punta)
9. [Convenciones que no se negocian](#9-convenciones-que-no-se-negocian)
10. [Cómo trabajar un tiquete](#10-cómo-trabajar-un-tiquete)
11. [Trampas que ya nos costaron tiempo](#11-trampas-que-ya-nos-costaron-tiempo)
12. [Deuda conocida](#12-deuda-conocida)
13. [Glosario](#13-glosario)

---

## 1. Qué es esto y con qué está hecho

Un sistema web para administrar un taller mecánico: clientes, vehículos, citas, recepción
del vehículo, diagnóstico, cotización y orden de trabajo.

Es un **monorepo con npm workspaces** de tres partes:

| Parte | Qué es | Tecnología |
| --- | --- | --- |
| `apps/web` | La aplicación que ve el usuario | Next.js 13 (App Router) + PrimeReact 10 + TypeScript |
| `apps/api` | La API HTTP | NestJS 11 + TypeORM + TypeScript |
| `sql/` | El esquema y **toda la lógica de escritura** | SQL Server 2022 (en Docker) |

Tamaño actual, para que sepas a qué te enfrentás:

```
apps/api/src        ~11 900 líneas    14 módulos, 83 endpoints
apps/web/app        ~10 000 líneas    12 pantallas + login
apps/web/services    ~4 500 líneas    la capa de datos del front
sql/                ~12 500 líneas    76 tablas, 132 procedimientos
```

**La documentación viva del API está en `http://localhost:3001/api/docs`** (Swagger). Si
querés saber qué hace un endpoint, empezá por ahí y no por el código.

---

## 2. Levantar el entorno en diez minutos

Necesitás **Node 20+**, **Docker** y **git**.

```bash
git clone <el-repo> && cd taller-mecanico
npm install                     # instala los tres workspaces
```

### 2.1 La base de datos

```bash
npm run db:up                   # levanta SQL Server en Docker (contenedor taller-sqlserver)
```

Esperá unos veinte segundos a que arranque y **cargá el esquema una sola vez**:

```bash
docker cp sql/01_TallerMecanico_Schema.sql taller-sqlserver:/tmp/schema.sql
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
  -P 'Taller_2026!' -C -i /tmp/schema.sql
```

Después, **los procedimientos almacenados** (esto se repite cada vez que cambiás de rama,
ver §2.4):

```bash
for f in sql/procedimientos/*.sql; do
  docker cp "$f" taller-sqlserver:/tmp/p.sql
  docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
    -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -i /tmp/p.sql
done
```

### 2.2 La API

```bash
cp apps/api/.env.example apps/api/.env      # los valores por defecto ya sirven en local
npm run api:dev                             # http://localhost:3001/api
```

Al arrancar, la API **siembra** el catálogo de permisos, los ocho roles y el usuario
administrador si la base está vacía (`src/config/semilla.service.ts`). Nunca pisa datos
existentes.

Credenciales del administrador sembrado: **`admin` / `admin123`**.

### 2.3 El frontend

```bash
cp apps/web/.env.example apps/web/.env.local
npm run dev                                    # http://localhost:3000
```

Revisá que `.env.local` tenga la variable **con el prefijo `/api`**:

```
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

Si la borrás o la comentás, el front **no falla**: se pasa al mock de `localStorage`
(§6.2). Es útil a propósito, pero si estabas esperando datos de la base y ves otros, mirá
esto primero.

### 2.4 Lo que hay que recordar todos los días

- **Después de cambiar de rama, volvé a aplicar los procedimientos.** Cada tiquete crea o
  modifica los suyos, y la base no cambia sola. Un `500` misterioso en un endpoint que
  antes funcionaba casi siempre es esto.
- **No corras `npm run build` con el servidor de desarrollo levantado.** Los dos escriben
  en `apps/web/.next` y se corrompe. Si pasa:
  ```bash
  pkill -f "next dev"; rm -rf apps/web/.next; npm run dev
  ```
- Los scripts se corren **desde la raíz** del repositorio, no desde `apps/`.

---

## 3. El mapa del repositorio

```
taller-mecanico/
├── apps/
│   ├── api/                        NestJS
│   │   ├── src/
│   │   │   ├── main.ts             arranque: pipes, filtro, CORS, estáticos, Swagger
│   │   │   ├── app.module.ts       módulos + los dos guards globales
│   │   │   ├── config/
│   │   │   │   ├── configuracion.ts        lee el entorno, tipado, un solo lugar
│   │   │   │   ├── base-de-datos.module.ts conexión TypeORM
│   │   │   │   ├── catalogo-permisos.ts    las claves modulo/pantalla que se siembran
│   │   │   │   ├── roles-semilla.ts        los ocho roles y qué puede cada uno
│   │   │   │   └── semilla.service.ts      siembra al arrancar si la base está vacía
│   │   │   ├── common/
│   │   │   │   ├── mensajes.ts             literales compartidos
│   │   │   │   ├── fechas.ts               fechas de la base a ISO (¡leer §11.3!)
│   │   │   │   ├── contrasenia.ts          bcrypt
│   │   │   │   ├── direccion-ip.ts         la IP para la bitácora
│   │   │   │   ├── filters/                el formato único de error
│   │   │   │   ├── guards/origen.guard.ts  protección CSRF por origen
│   │   │   │   ├── validadores/            @SinEtiquetas y compañía
│   │   │   │   └── swagger/                documentación: tags, decoradores, portada
│   │   │   ├── health/                     chequeo de vida (sin sesión)
│   │   │   └── modules/                    un directorio por módulo de negocio
│   │   └── docker-compose.yml              SQL Server
│   └── web/                        Next.js
│       ├── app/
│       │   ├── (full-page)/auth/   login y "sin acceso": sin el layout del sistema
│       │   └── (main)/             las pantallas del sistema, con menú y topbar
│       ├── layout/                 topbar, menú, GuardaDeAcceso, contexto de sesión
│       ├── services/               LA CAPA DE DATOS (ver §6.2)
│       ├── data/                   literales, formateadores y semillas del mock
│       ├── hooks/usePermisos.ts    ¿este usuario puede…?
│       ├── types/                  los tipos del dominio compartidos por las pantallas
│       └── styles/                 SCSS del layout (plantilla Sakai depurada)
├── sql/
│   ├── 01_TallerMecanico_Schema.sql   el esquema oficial — NO ES NUESTRO (ver §4.2)
│   ├── procedimientos/               un archivo por módulo, nuestros SP
│   └── pruebas/                      fixtures para poder ver pantallas con datos
└── docs/
    ├── GUIA-TECNICA.md               este archivo
    ├── CONTEXTO-DESARROLLO.md        reparto del trabajo, estado y convenciones
    ├── DUDAS-41-65.md                decisiones tomadas sin consultar, con su porqué
    └── TIQUETE-NN.md                 un documento de arranque por tiquete
```

### 3.1 Anatomía de un módulo de la API

Todos los módulos tienen la misma forma. Con `cotizaciones` como ejemplo:

```
modules/cotizaciones/
├── cotizaciones.controller.ts   rutas, permisos y documentación. NO tiene lógica
├── cotizaciones.service.ts      llama a los procedimientos y traduce sus errores
├── cotizaciones.module.ts       el cableado de Nest
├── cotizacion.entity.ts         la tabla, para las lecturas por repositorio
├── mensajes.ts                  los literales y los códigos de error del módulo
└── dto/                         un DTO por operación, con sus validaciones
```

Si tenés que agregar algo, esa es la forma: **no inventes una estructura nueva**.

---

## 4. La regla que explica casi todo: la base manda

Si sólo te acordás de una cosa de esta guía, que sea ésta.

### 4.1 Toda escritura pasa por un procedimiento almacenado

**El ORM no emite `INSERT`, `UPDATE` ni `DELETE`.** Nunca. Las escrituras se hacen
llamando a procedimientos versionados en `sql/procedimientos/<modulo>.sql`, con la
convención `sp_<Entidad>_<Operacion>`:

```ts
// apps/api/src/modules/clientes/clientes.service.ts
const filas = await this.ejecutar('EXEC sp_Clientes_Insertar @0, @1, @2, @3, @4, @5, @6', [...]);
```

**Por qué:** las reglas de negocio quedan en un lugar que no se puede evadir. Da igual si
la petición viene del front, de `curl` o de un script: el procedimiento valida lo mismo.
Es también un requisito del proyecto, no una preferencia.

Las **lecturas** también van por procedimiento en casi todos los módulos
(`sp_X_Listar`, `sp_X_Obtener`). Donde todavía queda un `repository.find()`, está
comentado y con el tiquete que lo va a migrar.

### 4.2 El esquema no es nuestro

`sql/01_TallerMecanico_Schema.sql` lo mantiene otra persona del equipo. **No lo edites**,
ni siquiera para agregar una columna que "obviamente falta". `sincronizar` de TypeORM va
**siempre en `false`**: si se enciende, la API le altera las tablas a una base compartida.

Cuando el esquema no alcanza para un requerimiento, hay dos salidas legítimas:

1. **Resolverlo sin cambiar el DDL** y dejar escrito el costo (es lo que se hizo casi
   siempre: ver §12).
2. **Pedir el cambio** al dueño del esquema, y mientras tanto escribir el código de forma
   que el día que llegue sólo haya que borrar una validación.

Lo que **no** se hace: inventar una columna, meter dos datos en un `VARCHAR`, o crear una
fila falsa para satisfacer una llave foránea.

### 4.3 Los errores de la base tienen números

Cada módulo tiene su rango de códigos, y el procedimiento lanza `THROW <código>, '<mensaje>'`.
El servicio los traduce al HTTP que corresponde:

| Rango | Módulo | | Rango | Módulo |
| --- | --- | --- | --- | --- |
| `500xx` | permisos | | `507xx` | recepciones |
| `501xx` | roles | | `508xx` | diagnósticos |
| `502xx` | usuarios | | `509xx` | cotizaciones |
| `503xx` | clientes | | `510xx` | órdenes |
| `504xx` | vehículos | | | |
| `505xx` | catálogos de vehículos | | | |
| `506xx` | citas | | | |

En el servicio esto se ve así:

```ts
if (numero === 50302) { throw new ConflictException(MENSAJE_IDENTIFICACION_REPETIDA); }
if (numero === 50303) { throw new NotFoundException(MENSAJE_CLIENTE_INEXISTENTE); }
```

**Qué código HTTP usar**, tal como está en el código hoy:

- **400** el dato está mal y hay que corregirlo (falta un campo, formato inválido).
- **404** el registro no existe.
- **409** el dato puede estar bien, pero el estado del sistema no admite la operación
  ahora: una identificación repetida, un diagnóstico que no está aprobado, un kilometraje
  menor al anterior. *«Arreglá el dato» es 400; «no en este momento» es 409.*

---

## 5. Cómo está armada la API

### 5.1 El recorrido de una petición

```
petición
   │
   ├─▶ OrigenGuard        ¿la escritura viene de un origen permitido?      → 403
   ├─▶ PermisosGuard      ¿hay sesión? ¿tiene la clave del endpoint?       → 401 / 403
   ├─▶ ValidationPipe     ¿el cuerpo cumple el DTO?                        → 400
   ├─▶ Controller         elige el método del servicio. Sin lógica
   ├─▶ Service            EXEC del procedimiento + traducción de errores
   │      └─▶ SQL Server  la regla de negocio, en una transacción
   └─▶ FiltroDeExcepciones  cualquier error sale con la misma forma
```

Los dos guards son **globales** y el orden importa (está explicado en `app.module.ts`).

### 5.2 El `ValidationPipe`, configurado con intención

```ts
new ValidationPipe({
    whitelist: true,             // descarta lo que el DTO no declara
    forbidNonWhitelisted: true,  // …y además falla con 400
    transform: true,
    stopAtFirstError: true       // un mensaje por campo, no cinco
})
```

Consecuencias que te vas a topar:

- Mandar un campo de más **no se ignora**: responde `400 property X should not exist`. Es
  deliberado: ignorar en silencio le hace creer al cliente que se guardó.
- Con `stopAtFirstError`, el **orden de los decoradores importa**. Si querés que el campo
  ausente dé un mensaje entendible, poné `@IsDefined({ message: ... })` **primero**.

### 5.3 El formato único de error

`common/filters/filtro-de-excepciones.ts` le da a todo la misma forma:

```json
{
  "statusCode": 409,
  "message": "Solo se puede cotizar un diagnóstico aprobado.",
  "path": "/api/cotizaciones",
  "timestamp": "2026-08-21T06:22:31.487Z"
}
```

`message` es **un arreglo** cuando viene del validador (un texto por campo) y **una
cadena** cuando lo lanza una regla de negocio. El front maneja los dos casos en
`services/api/cliente.ts`.

Los `5xx` **nunca** exponen el error interno: devuelven el literal
`'Ocurrió un error inesperado, intente nuevamente.'` y el detalle va al log.

### 5.4 Transacciones: quién las abre

**Las abre el procedimiento**, no el servicio. Cuando una operación toca varias tablas
—una recepción escribe cabecera, accesorios, daños y el kilometraje del vehículo— el `SP`
abre su transacción y hace `ROLLBACK` completo ante cualquier error.

Por eso las listas de detalle viajan **como JSON en un parámetro** y no en N llamadas: si
la API insertara los accesorios uno por uno, un fallo en el tercero dejaría los dos
primeros guardados.

```ts
datos.accesorios?.length ? JSON.stringify(datos.accesorios) : null
```

y del lado del procedimiento, `OPENJSON`.

**La excepción son las dos auditorías obligatorias** (§7.4): ahí la transacción la abre el
servicio con `dataSource.transaction`, porque el registro en la bitácora y el cambio de
estado tienen que caer juntos.

### 5.5 Listas anidadas: `FOR JSON PATH`

El driver de SQL Server entrega **sólo el primer recordset** a `query()`. Si un
procedimiento hace dos `SELECT`, el segundo se pierde en silencio. Por eso las listas
anidadas —los pagos de una factura, los servicios de un diagnóstico— vienen como una
columna JSON:

```sql
SELECT ..., (SELECT ... FOR JSON PATH) AS Servicios
```

y el servicio hace `JSON.parse`. Dos cosas que muerden acá: §11.2 y §11.3.

---

## 6. Cómo está armado el frontend

### 6.1 Rutas y layout

Next.js **App Router** con dos grupos:

- `app/(full-page)/auth/…` — login y "sin acceso". Sin menú ni topbar.
- `app/(main)/…` — el sistema. Cada pantalla es un `page.tsx` y el layout trae el menú, el
  topbar y **`GuardaDeAcceso`**, que decide si el usuario puede ver la ruta.

Las pantallas son **componentes de cliente** (`'use client'`) porque todo el estado —los
diálogos, los filtros, la grilla— vive en el navegador.

### 6.2 La capa de datos: el patrón más importante del front

```
services/
├── contratos.ts     las interfaces: UsuariosService, ClientesService, …
├── api/             la implementación contra la API (fetch)
├── local/           la implementación contra localStorage (el "mock")
├── index.ts         elige una u otra según NEXT_PUBLIC_API_URL
└── sesion.ts        login, logout y la sesión vigente
```

**Las pantallas importan siempre desde `services/index.ts`**, nunca de `api/` ni de
`local/`:

```ts
import { clientesService } from '../../../services';
```

Con `NEXT_PUBLIC_API_URL` definida se usa la API; sin ella, el mock de `localStorage`. Eso
permite trabajar en el front sin base de datos.

> **La regla del mock:** puede ser más pobre que la API —no tiene bitácora, ni verifica los
> bytes de una imagen— pero **nunca más permisivo**. Si la API rechaza algo, el mock
> también. Cuando no puede replicar una regla, está anotado en el archivo del mock.

### 6.3 `data/`: literales y formato

Los textos que el usuario ve **no se escriben en el JSX**. Van en `data/<modulo>.ts`:

```ts
export const MENSAJE_ALTA_EXITOSA = 'Cliente creado correctamente.';
export const CONFIRMAR_CAMBIO_DE_ESTADO = '¿Desea cambiar el estado de este cliente?';
```

**Por qué:** los requerimientos piden literales exactos, y un texto repetido en tres
archivos se desincroniza en el cuarto. Los compartidos por varios módulos están en
`data/errores.ts`.

Ahí viven también los formateadores (`enColones`, `enFechaHora`) y las semillas del mock.

### 6.4 Permisos en la pantalla

```ts
const permisos = usePermisos();
const puedeRegistrar = permisos.tiene('clientes/registrar');
```

Esconder un botón es **comodidad, no seguridad**: la API valida igual. Y al revés — si la
pantalla ofrece una acción que la API va a rechazar por permiso, el usuario recibe un 403
sin entender por qué. Los dos lados tienen que decir lo mismo.

---

## 7. Sesión, permisos y auditoría

### 7.1 La sesión

- `POST /api/auth/login` valida contra el hash **bcrypt** y abre una sesión **en memoria
  de la API** (`SesionesService`).
- El identificador viaja en una cookie **`httpOnly`** llamada `taller.sesion`. El front
  **no la lee ni la manda a mano**: usa `credentials: 'include'` y el navegador hace el
  resto.
- **Reiniciar la API cierra todas las sesiones.** Es normal en desarrollo: volvés a entrar.

### 7.2 Los permisos

Una clave por pantalla y acción, con el formato **`modulo/pantalla`**:

```
clientes/consultar   clientes/registrar   clientes/modificar   clientes/desactivar
```

`PermisosGuard` los resuelve **en cada petición** contra los roles del usuario (por
`sp_Permisos_ListarPorUsuario`). Eso significa que quitarle un rol a alguien surte efecto
en su **próxima llamada**, sin reiniciar su sesión.

En el controlador:

```ts
@RequierePermiso('clientes/registrar')
@Post()
crear(@Body() datos: CrearClienteDto) { … }
```

**Un endpoint sin `@RequierePermiso` queda cerrado, no abierto**: exige sesión válida.
Sólo `/auth/login` y `/health` pasan sin sesión.

Hoy hay **55 claves en 18 módulos** y **ocho roles** sembrados
(`config/roles-semilla.ts`). Ojo con esto, que ya nos pasó seis veces:

> **Agregar la clave al catálogo no alcanza: hay que asignarla a un rol.** `Permisos` es el
> catálogo; `PermisosXRoles` es quién puede. Una clave sin asignar da 403 hasta al
> administrador.

### 7.3 La bitácora

`Bitacoras` guarda usuario, IP, módulo, acción, tabla afectada, valores anteriores y
nuevos, y una descripción. Se escribe desde el servicio —el usuario y la IP los conoce la
petición, no la base—.

Por omisión es **best-effort**: si la auditoría falla, la operación no se deshace.

### 7.4 Las dos excepciones: auditoría obligatoria

Cuando **el dato sólo existe en la bitácora**, el registro deja de ser best-effort y entra
en la misma transacción que el cambio:

| Caso | Por qué |
| --- | --- |
| Restablecer contraseña de otro usuario | Perderlo dejaría una contraseña que nadie sabe quién cambió |
| Aprobar o rechazar un diagnóstico | `Diagnosticos` **no tiene** columnas de quién y cuándo |
| Registrar el envío de una cotización | `Cotizacion` **no tiene** `FechaEnvio` |

Se implementa con `registrarObligatorio(evento, manager)` dentro de
`dataSource.transaction`. Si la bitácora falla, **la operación falla**: es preferible que
el usuario reintente que quedarse sin responsable de una aprobación.

En cambio, **la resolución de una cotización sí es best-effort**, porque ahí el "quién y
cuándo" tiene columnas propias (`UsuarioResuelveID`, `FechaResolucion`). No es una
incoherencia: depende de si el dato tiene dónde vivir.

---

## 8. El flujo del negocio, de punta a punta

Entender esto vale más que leer los 14 módulos: **cada paso depende del anterior y el
esquema lo impone con llaves `NOT NULL`.**

```
Cliente ──▶ Vehículo ──▶ Cita ──▶ Recepción ──▶ Diagnóstico ──▶ Cotización ──▶ Orden de trabajo
                                                     │               │
                                              aprobado por      aprobada por
                                              el supervisor      el cliente
```

| Paso | Qué significa | Reglas que conviene saber |
| --- | --- | --- |
| **Cliente** | Persona física o jurídica (`'Fisico'` / `'Juridico'`, **sin tilde**) | Desactivar no borra: deja de ofrecerse en operaciones nuevas y conserva su historial |
| **Vehículo** | Siempre de un cliente | El modelo tiene que ser de la marca elegida, y eso **ninguna llave lo impone**: lo valida el procedimiento |
| **Cita** | Agenda con mecánico asignado | Nace en `Programada`; el mecánico no puede tener dos citas que se solapen (intervalos abiertos: 09–10 y 10–11 **no** chocan) |
| **Recepción** | El vehículo entra al taller | Anota el kilometraje —de ahí sale la serie histórica— y si es menor al anterior **advierte y permite continuar** |
| **Diagnóstico** | Qué tiene el vehículo y qué hace falta | Guarda **qué** servicios y repuestos, no cuánto cuestan: el esquema pone los precios en la cotización |
| **Cotización** | Cuánto cuesta, y el precio queda **congelado** | El servidor calcula subtotal, impuesto por línea y descuento; un descuento sobre el límite exige el permiso `cotizaciones/aplicar-descuento` |
| **Orden de trabajo** | El trabajo autorizado que entra al taller | Copia **sólo las líneas aprobadas** de la cotización |

Dos consecuencias prácticas:

- **No podés probar un módulo sin datos del anterior.** Para eso están los fixtures de
  `sql/pruebas/`, que crean la cadena completa y saben borrarse.
- **Los estados tienen máquinas de transición** en los procedimientos
  (`sp_Citas_ValidarTransicion`, `sp_Diagnosticos_ValidarEditable`, …), no `if` sueltos en
  el servicio. Y los estados terminales existen: una cita `Atendida` o `Cancelada` no
  admite más cambios.

### 8.1 Los consecutivos

Cinco entidades tienen código legible: citas (`CIT-2026-0001`), recepciones (`REC-`),
cotizaciones (`COT-`), órdenes (`ORD-`) y facturas.

El patrón está en `docs/CONTEXTO-DESARROLLO.md` §4 y se respeta igual en todas: se genera
**dentro del procedimiento**, en la misma transacción del `INSERT`, con
`WITH (UPDLOCK, HOLDLOCK)` y contador por año. Probado con altas en paralelo: sin
repetidos ni huecos.

**Ninguna de esas tablas tiene índice único sobre el código**: la garantía es el candado,
no el esquema.

---

## 9. Convenciones que no se negocian

1. **Español en todo el código**: nombres de variables, funciones, comentarios y commits.
   Los identificadores de la base van como los nombró el esquema (`ClienteID`, `Estado`).
2. **Una rama por tiquete**, `feat/NN-descripcion-corta`. Nada directo a `main` — hay un
   hook `pre-commit` que lo impide.
3. **`Closes #NN` en inglés** en el PR. Sin mencionar herramientas de IA en commits ni PRs.
4. **Los procedimientos se versionan con el tiquete que los necesita**, en
   `sql/procedimientos/<modulo>.sql`.
5. **Los literales exactos van al carácter**, con sus acentos, en `data/` (front) y
   `mensajes.ts` (API). Si un requerimiento pide un texto, ese texto tiene que aparecer
   igual.
6. **Comentá el *por qué*, no el *qué*.** El código dice lo que hace; el comentario dice
   por qué así y no de la forma obvia. Este proyecto se apoya mucho en eso: buena parte de
   la documentación del API sale de esos comentarios.
7. **Un PR se entrega verificado**, no compilado: los criterios se prueban con `curl` y en
   el navegador. Si algo quedó sin verificar, se dice.

---

## 10. Cómo trabajar un tiquete

El proyecto tiene un ritmo propio que conviene seguir:

### 10.1 Antes de escribir código: leé el documento de arranque

Cada tiquete tiene su `docs/TIQUETE-NN.md`, escrito **midiendo el código y la base
reales**. No es un resumen del issue: contiene lo que el issue no dice.

Prestale atención a dos secciones:

- **§2 Punto de partida** — qué existe hoy, qué falta y qué columnas hay de verdad.
- **§6 Trampas** — lo que se va a romper si lo hacés de la forma obvia.

### 10.2 Mientras trabajás

```bash
git checkout main && git pull
git checkout -b feat/NN-lo-que-hace
# aplicá los procedimientos (§2.1) si cambiaste de rama
```

Orden que funciona: **procedimiento → servicio → controlador → DTO → pantalla → mock**.
Empezar por la pantalla lleva a descubrir a mitad de camino que la columna no existe.

### 10.3 Antes de pedir revisión

Recorré la sección §5 del documento del tiquete (**Cómo verificar**): trae los `curl` y las
consultas SQL listas. Y en el navegador, probá **el camino de error**, no sólo el feliz:
un formulario vacío, un dato repetido, un permiso que falta.

Dos comprobaciones que siempre valen:

```bash
npx tsc -p apps/api/tsconfig.json --noEmit     # y el de apps/web
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
  -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -Q "SELECT COUNT(*) FROM sys.tables"
```

El conteo de tablas tiene que seguir en **76**: si subió, alguien creó una tabla y el
esquema no es nuestro.

### 10.4 Documentá lo que decidiste

Si tomaste una decisión que el issue no definía, escribila. Las de la fase actual están en
`docs/DUDAS-41-65.md` con el formato *qué se decidió, por qué, y qué revisar si no era lo
que se quería*. Eso es lo que permite que otra persona no la vuelva a discutir.

---

## 11. Trampas que ya nos costaron tiempo

Todas éstas se pagaron una vez. No las pagues de nuevo.

### 11.1 PrimeReact

- **La caja de búsqueda de un `DataTable`**: hay que usar la prop `filters` con una entrada
  `global` y envolverla en `useMemo`. Con `globalFilter` a secas la grilla se vacía y
  revienta con `TypeError`. Ya rompió tres pantallas.
- **`InputNumber` confirma el valor al perder el foco.** Si automatizás pruebas con
  `.click()` por script, el valor no se guarda: no es un bug del formulario.
- **`Timeline` reserva la mitad del ancho** para el contenido "opuesto" aunque no lo uses.
- **`confirmDialog` no tiene tope de ancho**: con un mensaje largo se estira de borde a
  borde. Pasale `style: { maxWidth: '32rem' }`.
- `[...map.entries()]` **no compila** (el `target` no habilita `downlevelIteration`): usá
  `Array.from(map.entries())`.

### 11.2 `FOR JSON PATH` omite las claves nulas

Un campo `NULL` **no aparece** en el JSON, así que al parsear queda `undefined` y no
`null`. Si el contrato promete `string | null`, hay que poner `?? null` en el mapeo.

### 11.3 Las fechas: dos caminos distintos

Esto causó un defecto real y vale entenderlo de una vez.

- En un recordset normal, el driver entrega un `Date` **ya resuelto**.
- Dentro de un `FOR JSON PATH`, la fecha viaja como **texto sin zona**
  (`'2026-08-21T06:07:37.9729626'`), porque `datetime2` no guarda desplazamiento.

`new Date('...sin Z')` lo interpreta como **hora local del proceso**, así que en un
servidor en UTC−6 la fecha se corría **seis horas**. La misma orden mostraba `06:07` de
apertura y `12:07` en su historial.

**Regla:** toda fecha que venga de la base pasa por `enIsoUtc` (`common/fechas.ts`), que le
agrega la `Z` cuando no la trae. Y toda fecha que **entre** por el cuerpo se normaliza con
`aUtc` antes de llegar al procedimiento, porque **SQL Server descarta el desplazamiento en
vez de aplicarlo** al convertir a `datetime2`.

El contenedor de la base corre en **UTC**. Cuando hay que mostrar una hora *del taller*
dentro de un mensaje que arma SQL, se usa
`AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time'`.

### 11.4 El conteo real de dependencias supera al del requerimiento

Tres veces pasó: el criterio decía "vehículos u órdenes" y las tablas que referenciaban al
registro eran cuatro; decía "tres" y eran siete. **Antes de escribir un `Eliminar`, medí
las llaves foráneas:**

```sql
SELECT OBJECT_NAME(parent_object_id) FROM sys.foreign_keys
WHERE referenced_object_id = OBJECT_ID('dbo.Clientes');
```

### 11.5 Los ids de catálogo del front no son los de la base

Dos pantallas mandaban identificadores de estado tomados de una constante del front
(numerada 1..5) mientras la base los tenía en 3..7. El filtro consultaba **otro estado** y
la lista salía vacía **sin ningún error**.

**Si un id viaja al servidor, tiene que venir del servidor.** Los catálogos se piden por
endpoint (`/diagnosticos/estados`, `/cotizaciones/estados`, `/vehiculos/catalogos`).

### 11.6 Un `INNER JOIN` que filtra en silencio

Si un procedimiento resuelve una lista con `INNER JOIN` contra su catálogo, un id
inexistente **desaparece sin error** y la respuesta vuelve `201` con la lista incompleta.
Validá antes de insertar y lanzá el `THROW`.

### 11.7 Detalles de SQL Server y del entorno

- **`Empleados` usa `EstadoLaboral`, no `Estado`.** El resto de las tablas usa `Estado`.
- Nombres desalineados que **no** hay que "corregir": `OrdenesTrabajo.EstadoOrdenID` apunta
  a `EstadosOrdenTrabajo.EstadoOrdenTrabajoID`; `CategoriasVehiculos.CatVehiculoID`.
- **Un asterisco después de una palabra dentro de un comentario SQL abre un comentario
  anidado** y rompe el archivo con un `Msg 113`. No escribas `modulo*` en un comentario.
- **El largo del DTO tiene que coincidir con el de la columna.** Si el DTO admite 500 y la
  columna es `varchar(300)`, el usuario recibe un `500` en vez de un mensaje de validación.

---

## 12. Deuda conocida

Nada de esto es un descuido: son límites del esquema o del alcance, y están anotados para
que no los redescubras.

### 12.1 Cambios de esquema pendientes de pedir

| Columna | Qué pasa hoy | Qué debería ser |
| --- | --- | --- |
| `OrdenesTrabajo.CotizacionID` | `NOT NULL`: **no existen órdenes directas**, toda orden nace de una cotización | nullable |
| `ServiciosXCotizaciones.Aprobado` | `bit NOT NULL`: un `0` significa "sin resolver" **o** "no aprobada", y hay que deducirlo del estado de la cabecera | nullable |
| `ProductosXCotizaciones.Aprobado` | igual | nullable |
| `OrdenesTrabajo.CotizacionID` (índice) | sin `UNIQUE`: dos conversiones simultáneas podrían crear dos órdenes. Mitigado con `UPDLOCK, HOLDLOCK` | índice único |

El código ya está escrito para que, cuando lleguen, sólo haya que **borrar una validación**.

### 12.2 Límites de alcance

- **Las fotos de recepción viven en el disco del servidor**, no en la base ni en git. Si el
  proyecto se entrega como repositorio + script SQL, **no viajan**. Y son accesibles a
  quien tenga la URL (un UUID no adivinable, pero no un secreto).
- **"Enviar la cotización al cliente" no manda ningún correo**: registra la fecha y cambia
  el estado.
- **Los precios del diagnóstico son los vigentes del catálogo**, no congelados: el esquema
  pone los precios en la cotización. Si el catálogo cambia, el costo estimado de un
  diagnóstico viejo cambia con él.
- **No hay tabla de espacios ni bahías**, así que la disponibilidad cubre sólo al mecánico.
- **Los catálogos de servicios y productos no tienen pantalla de administración** en esta
  fase: los siembran los procedimientos.
- **No hay tests automatizados todavía.** La verificación es manual y está documentada
  tiquete por tiquete. Es la primera deuda que conviene pagar.
- **TRV-03 (búsqueda, filtro, orden y paginación, RF-078) no llegó a los ~67 `sp_*_Listar`
  que ya existían antes del bloque #121-#136** (#135, alcance reducido a propósito, decidido
  con el dueño del repo): sólo 18 de esos 67 ya declaraban `@Pagina`/`@TamanioPagina` antes de
  este bloque, y ninguno de los ~49 restantes se tocó. El criterio 6 del #135 se aplicó
  **sólo** a los procedimientos de listado nuevos de este bloque
  (`sp_Bitacoras_Listar` del #129, `sp_Reportes_TrabajosPorPeriodo` y
  `sp_Reportes_FacturasPendientesDePago` del #135) y a los que ya paginaban, que se dejaron
  sin tocar porque ya cumplían. Reescribir los ~49 restantes es un trabajo de varios
  tiquetes —una revisión por módulo, no un cambio mecánico único, porque cada uno tiene su
  propio conjunto de columnas ordenables y de filtros que ya usa la pantalla— y no cabía en
  la estimación de 5 puntos del #135. Ver `docs/DUDAS-121-136.md`, sección #135, para el
  detalle de qué SP se pagino y por qué esos dos.

## 13. Glosario

| Término | Qué es |
| --- | --- |
| **Tiquete** | Un issue del tablero. Cada uno tiene su `docs/TIQUETE-NN.md` |
| **SP** | Procedimiento almacenado (*stored procedure*) |
| **Mock** | La implementación de `services/local/` contra `localStorage`, para trabajar sin base |
| **Consecutivo** | El código legible de un documento (`COT-2026-0001`) |
| **Bitácora** | La tabla de auditoría, `Bitacoras` |
| **Clave de permiso** | Una cadena `modulo/pantalla` que el guard valida |
| **Best-effort** | Que si falla, no deshace la operación principal |
| **Literal** | Un texto exacto que un requerimiento exige mostrar |

---

## Por dónde seguir

1. Levantá el entorno (§2) y entrá con `admin` / `admin123`.
2. Abrí **`http://localhost:3001/api/docs`** y recorré el flujo del §8 desde ahí: creá un
   cliente, un vehículo, una cita.
3. Leé un `docs/TIQUETE-NN.md` completo —el **#53** o el **#62** son buenos ejemplos— para
   ver cómo se piensa un tiquete acá.
4. Mirá `apps/api/src/modules/clientes/` de punta a punta: es el módulo más simple que
   tiene todas las piezas.
5. Y `docs/DUDAS-41-65.md` cuando te preguntes "¿por qué está hecho así?".
