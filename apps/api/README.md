# @taller/api

API NestJS del Taller Mecánico. Arquitectura **Controller → Service → Repository** con TypeORM
sobre SQL Server.

> Estado: **CRUD de usuarios y roles funcionando** contra SQL Server, más `POST /auth/login`.
> Todavía sin JWT: la sesión la maneja el front.

## Levantar el entorno

```bash
npm install                      # desde la raíz del monorepo
npm run db:up                    # SQL Server en Docker (tarda ~1 min la primera vez)
cp apps/api/.env.example apps/api/.env
npm run api:dev                  # http://localhost:3001/api
```

La primera vez hay que crear la base (el contenedor arranca vacío):

```bash
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P 'Taller_2026!' -C \
  -Q "IF DB_ID('taller_mecanico') IS NULL CREATE DATABASE taller_mecanico"
```

Para bajar la base: `npm run db:down` (el volumen de datos se conserva).

> En Apple Silicon la imagen de SQL Server corre emulada (es amd64). Funciona, pero arranca
> lento; por eso el healthcheck del compose espera 30 s antes del primer intento.

## Estructura

```
src/
  main.ts                       # bootstrap: prefijo /api, ValidationPipe, CORS, filtro de errores
  app.module.ts                 # raíz: config + base de datos + módulos
  config/
    configuracion.ts            # único lugar donde se leen variables de entorno
    base-de-datos.module.ts     # TypeORM contra SQL Server (autoLoadEntities)
  common/filters/
    filtro-de-excepciones.ts    # forma única de error: { statusCode, message, path, timestamp }
  health/                       # GET /api/health
  config/semilla.service.ts     # datos mínimos si la base está vacía (admin/admin123)
  modules/
    usuarios/                   # entidad, DTOs, service y CRUD
    roles/                      # entidad, DTOs, service y CRUD
    auth/                       # POST /auth/login
```

## Endpoints

| Método | Ruta | Notas |
|---|---|---|
| GET | `/api/health` | Estado de la API y de la base |
| POST | `/api/auth/login` | `{ usuario, contrasenia }` → `{ usuario, rol }` |
| GET | `/api/usuarios` | La contraseña **nunca** se devuelve |
| GET | `/api/usuarios/:id` | |
| POST | `/api/usuarios` | |
| PATCH | `/api/usuarios/:id` | Omitir `contrasenia` conserva la actual |
| DELETE | `/api/usuarios/:id` | 204 |
| GET | `/api/roles` | |
| GET | `/api/roles/:id` | |
| POST | `/api/roles` | |
| PATCH | `/api/roles/:id` | |
| DELETE | `/api/roles/:id` | Rechaza si el rol tiene usuarios |

## Contraseñas

Se guardan como **hash bcrypt** (10 vueltas de sal). La columna está marcada `select: false`,
así que no sale en ninguna consulta salvo que se pida explícitamente — sólo lo hace
`buscarPorNombreConContrasenia()`, que usa el módulo de autenticación.

Como la comparación es contra el hash, el login **tiene que** pasar por la API: el front ya no
puede validar credenciales por su cuenta (sí lo hace en modo mock, donde la contraseña está en
claro a propósito).

## Convenciones

- **Todas las rutas cuelgan de `/api`** (`API_PREFIX`).
- El **ValidationPipe** global usa `whitelist` + `forbidNonWhitelisted`: una propiedad que no esté
  declarada en el DTO hace fallar la petición en vez de persistirse en silencio.
- El filtro de excepciones devuelve `{ message }` como string o array, que es exactamente lo que
  ya espera `apps/web/services/api/cliente.ts`.
- `GET /api/health` responde **200 aunque la base esté caída**, informando su estado en
  `baseDeDatos`. Sirve para distinguir "la API no está" de "la base no está".
- **TypeORM nunca modifica el esquema**: `synchronize` está fijo en `false` y no hay variable de
  entorno que lo encienda. El DDL lo define `sql/01_TallerMecanico_Schema.sql`, que mantiene la
  otra persona del equipo; la API sólo mapea contra él.

## Conectar el frontend

Cuando #10 exponga el CRUD, alcanza con setear en `apps/web/.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

El front deja de usar `localStorage` y pasa a HTTP sin tocar un componente
(ver `apps/web/services/index.ts`).
