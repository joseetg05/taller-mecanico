# @taller/api

API NestJS del Taller Mecánico. Arquitectura **Controller → Service → Repository** con TypeORM
sobre SQL Server.

> Estado: **scaffold**. La infraestructura está lista y conecta a la base; los módulos
> `usuarios` y `roles` están creados pero vacíos — las entidades y el CRUD son la issue #10.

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
  modules/
    usuarios/                   # vacío — #10
    roles/                      # vacío — #10
```

## Convenciones

- **Todas las rutas cuelgan de `/api`** (`API_PREFIX`).
- El **ValidationPipe** global usa `whitelist` + `forbidNonWhitelisted`: una propiedad que no esté
  declarada en el DTO hace fallar la petición en vez de persistirse en silencio.
- El filtro de excepciones devuelve `{ message }` como string o array, que es exactamente lo que
  ya espera `apps/web/services/api/cliente.ts`.
- `GET /api/health` responde **200 aunque la base esté caída**, informando su estado en
  `baseDeDatos`. Sirve para distinguir "la API no está" de "la base no está".
- `DB_SYNCHRONIZE` crea y actualiza las tablas al arrancar. Está bien en desarrollo, **nunca en
  producción**: puede alterar tablas con datos reales. Ahí van migraciones.

## Conectar el frontend

Cuando #10 exponga el CRUD, alcanza con setear en `apps/web/.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

El front deja de usar `localStorage` y pasa a HTTP sin tocar un componente
(ver `apps/web/services/index.ts`).
