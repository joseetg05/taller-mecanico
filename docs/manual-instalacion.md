# Manual de instalación — Taller Mecánico

> Extraído y ampliado a partir de `docs/GUIA-TECNICA.md` §2 ("Levantar el entorno en diez
> minutos"). Para el detalle de arquitectura y convenciones, ver `docs/manual-tecnico.md`.

## Requisitos

- **Node 20+**
- **Docker** (para SQL Server; se puede usar un SQL Server externo si se ajustan las variables
  de entorno de `apps/api/.env`)
- **git**

## 1. Clonar e instalar dependencias

```bash
git clone <el-repo> && cd taller-mecanico
npm install                     # instala los tres workspaces (raíz, apps/api, apps/web)
```

## 2. La base de datos

```bash
npm run db:up                   # levanta SQL Server en Docker (contenedor taller-sqlserver)
```

Esperar unos veinte segundos a que arranque y **cargar el esquema una sola vez**:

```bash
docker cp sql/01_TallerMecanico_Schema.sql taller-sqlserver:/tmp/schema.sql
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
  -P 'Taller_2026!' -C -i /tmp/schema.sql
```

Después, **los procedimientos almacenados** (esto se repite cada vez que se cambia de rama,
porque cada tiquete crea o modifica los suyos y la base no cambia sola):

```bash
for f in sql/procedimientos/*.sql; do
  docker cp "$f" taller-sqlserver:/tmp/p.sql
  docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
    -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -i /tmp/p.sql
done
```

## 3. La API

```bash
cp apps/api/.env.example apps/api/.env      # los valores por defecto ya sirven en local
npm run api:dev                             # http://localhost:3001/api
```

Al arrancar, la API **siembra** el catálogo de permisos, los ocho roles y el usuario
administrador si la base está vacía (`src/config/semilla.service.ts`). Nunca pisa datos
existentes.

Credenciales del administrador sembrado: **`admin` / `admin123`**.

### 3.1 Variables de `apps/api/.env.example`

| Variable | Qué es | Ejemplo | ¿Obligatoria? |
| --- | --- | --- | --- |
| `NODE_ENV` | Entorno de ejecución de Node/Nest; cambia comportamientos como el valor por defecto de `COOKIE_SEGURA`. | `development` | Sí |
| `PORT` | Puerto donde escucha la API. | `3001` | Sí |
| `API_PREFIX` | Prefijo que se antepone a todas las rutas HTTP (`/api/clientes`, etc.). Si se cambia, hay que actualizar `NEXT_PUBLIC_API_URL` del front para que coincida. | `api` | Sí |
| `CORS_ORIGINS` | Orígenes permitidos por CORS, separados por coma. Como la sesión viaja en cookie, CORS trabaja con `credentials: true` y **no admite `*`** — hay que listar exactamente el origen del front. | `http://localhost:3000` | Sí |
| `COOKIE_SEGURA` | Atributo `secure` de la cookie de sesión. En `http://localhost` va en `false`; al desplegar detrás de HTTPS se pone en `true` (issue #142). Por defecto es `true` sólo cuando `NODE_ENV=production`. | `false` | Sí |
| `DB_HOST` | Host de SQL Server. Coincide con `docker-compose.yml` en desarrollo local. | `localhost` | Sí |
| `DB_PORT` | Puerto de SQL Server. | `1433` | Sí |
| `DB_USER` | Usuario de conexión a SQL Server. | `sa` | Sí |
| `DB_PASSWORD` | Contraseña del usuario de conexión. **Nunca la real de producción en este archivo versionado** — el valor de ejemplo es el de la imagen de Docker local. | `Taller_2026!` | Sí |
| `DB_NAME` | Nombre de la base de datos. | `tiusr23pl_TallerMecanicoDB` | Sí |
| `DB_ENCRYPT` | Si la conexión a SQL Server va cifrada. En Docker local sin certificado propio, `false`. | `false` | Sí |
| `DB_TRUST_SERVER_CERTIFICATE` | Confiar en el certificado del servidor sin validarlo contra una CA (necesario con certificados autofirmados, típico en desarrollo). | `true` | Sí |
| `CORREO_HOST` | Host SMTP para el envío de notificaciones por correo (#120). Si se deja vacío, el envío queda desactivado y la API arranca igual, con una advertencia en el log — que el correo mal configurado no tumbe la API es parte del criterio de aceptación de ese tiquete. | *(vacío)* | No |
| `CORREO_PUERTO` | Puerto del servidor SMTP. | `1025` | No (sólo si se usa correo) |
| `CORREO_SEGURO` | Si la conexión SMTP usa TLS implícito. | `false` | No |
| `CORREO_USUARIO` | Usuario de autenticación SMTP. Las credenciales reales de correo **viven sólo en el `.env` local, nunca en el código ni en este archivo de ejemplo**. | *(vacío)* | No |
| `CORREO_CONTRASENIA` | Contraseña de autenticación SMTP. Mismo criterio que la anterior. | *(vacío)* | No |
| `CORREO_REMITENTE` | Nombre y dirección que aparece como remitente de los correos salientes. | `Taller Mecánico <no-reply@taller.local>` | No |
| `CORREO_TIPOS` | Lista de tipos de notificación que sí se envían por correo, separados por coma. Es un puente hasta que exista una columna `EnviarPorCorreo bit` en `TiposNotificaciones`. | `Garantía por vencer,Reclamo de garantía,Factura pendiente` | No |
| `APP_URL_BASE` | Base del enlace que se incluye en los correos de notificación (por ejemplo, el enlace a una garantía por vencer). En desarrollo es el front local; al desplegar, el dominio real. | `http://localhost:3000` | No (usada sólo si hay envío de correo) |
| `CORREO_REINTENTOS` | Cantidad de reintentos por notificación antes de dar el envío por fallido. Acotado a propósito: con un SMTP mal configurado, un reintento infinito mandaría miles de intentos. | `3` | No |

## 4. El frontend

```bash
cp apps/web/.env.example apps/web/.env.local
npm run dev                                    # http://localhost:3000
```

Revisar que `.env.local` tenga la variable **con el prefijo `/api`**:

```
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

Si se borra o se comenta, el front **no falla**: se pasa al mock de `localStorage`. Es útil
a propósito para trabajar en el front sin base de datos, pero si se esperaban datos reales y
aparecen otros, revisar esto primero.

### 4.1 Variable de `apps/web/.env.example`

| Variable | Qué es | Ejemplo | ¿Obligatoria? |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | URL base de la API NestJS, **con el prefijo `/api`**: los servicios del front le agregan sólo la ruta del recurso (`/clientes`, `/citas`), así que sin el prefijo todo responde `404`. Mientras esté vacía o ausente, el front usa el mock de `localStorage` y no habla con la API — para trabajar contra la API real, hay que copiar el archivo a `.env.local` con esta línea presente. | `http://localhost:3001/api` | No (su ausencia es un modo de trabajo válido: el mock) |

## 5. Lo que hay que recordar todos los días

- **Después de cambiar de rama, volver a aplicar los procedimientos** (paso 2 de esta guía).
  Cada tiquete crea o modifica los suyos, y la base no cambia sola. Un `500` misterioso en un
  endpoint que antes funcionaba casi siempre es esto.
- **No correr `npm run build` con el servidor de desarrollo levantado.** Los dos escriben en
  `apps/web/.next` y se corrompe. Si pasa:
  ```bash
  pkill -f "next dev"; rm -rf apps/web/.next; npm run dev
  ```
- Los scripts se corren **desde la raíz** del repositorio, no desde `apps/`.
- **La documentación viva del API está en `http://localhost:3001/api/docs`** (Swagger).

## 6. Verificar que quedó arriba

1. Abrir `http://localhost:3001/api/docs` y confirmar que carga la documentación de Swagger.
2. Abrir `http://localhost:3000`, entrar con `admin` / `admin123` y confirmar que el panel
   principal carga sus tarjetas e indicadores.
