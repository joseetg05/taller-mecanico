11# Taller Mecánico — Sistema web

Monorepo del proyecto. Arquitectura: **Next.js 13 (App Router) + PrimeReact** (cliente) que
consumirá una **API NestJS** (Controller → Service → Repository, TypeORM) sobre **SQL Server**.

> Estado: **14 módulos** funcionando de punta a punta —seguridad, clientes, vehículos, citas,
> recepción, diagnóstico, cotización y órdenes de trabajo— con la API NestJS sobre SQL Server. El
> mock de `localStorage` sigue disponible como modo alternativo.

> **¿Recién llegás al proyecto?** Empezá por **[`docs/GUIA-TECNICA.md`](docs/GUIA-TECNICA.md)**: la
> estructura, cómo funciona cada capa, las convenciones y las trampas ya conocidas. La referencia
> del API está en `http://localhost:3001/api/docs` con el entorno levantado.

## Estructura

```
taller-mecanico/
  apps/
    web/          # Next.js + PrimeReact + TypeScript
    api/          # NestJS + TypeORM + SQL Server (scaffold)
  scripts/
    setup-github.sh  # crea el repo y el tablero de GitHub Projects
```

## Cómo correr

```bash
npm install
npm run dev          # frontend  -> http://localhost:3000
```

```bash
npm run db:up        # SQL Server en Docker
npm run api:dev      # API       -> http://localhost:3001/api
```

### Los dos modos del frontend

El front funciona contra la API **o** contra un mock en `localStorage`, según una variable:

```bash
# apps/web/.env.local  -> usa la API
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

Sin esa variable usa el mock, que no necesita ni base ni API. El cambio no toca ningún
componente: lo resuelve `apps/web/services/index.ts`. Ver `apps/api/README.md`.

Usuario de ejemplo (semilla): **admin / admin123** (rol Administrador).

## Módulo de usuarios y permisos

- **Usuarios**: alta, edición, activar/desactivar y eliminar, todo en **una sola pantalla**
  (el formulario vive en un diálogo de la lista).
- **Roles y permisos**: cada rol define un **nivel de acceso por módulo**:
  `Sin acceso` / `Solo lectura` / `Edición`.
- **Permisos guardados en un solo campo, separados por coma**, con una clave por nivel otorgado:

  ```
  Administrador -> inicio/ver,usuarios/ver,usuarios/editar,roles/ver,roles/editar
  Operador      -> inicio/ver,usuarios/ver
  ```

  `edicion` siempre persiste también la clave `ver`, así cualquier guarda que pregunte por
  lectura funciona sin conocer la jerarquía. Se arma con `nivelesACsv()` y se lee con
  `nivelesDesdeCsv()` (ver `data/pantallas.ts`).

El catálogo de módulos está en `data/pantallas.ts`. Al agregar uno hay que sumarlo ahí **y** en
`layout/AppMenu.tsx`.

## Login y guardas

- `/auth/login` valida contra el mock y guarda la sesión en `localStorage`.
- `layout/GuardaDeAcceso.tsx` protege todo el layout principal: sin sesión manda a `/auth/login`,
  y sin permiso de lectura sobre el módulo de la ruta, a `/auth/access`.
- El menú lateral oculta las entradas sin permiso.
- Es una guarda **de cliente**: sirve para la UX, no es seguridad. La autorización real la
  impondrá la API.
- Protecciones para no quedarse afuera: no podés desactivarte ni borrarte a vos mismo, ni
  desactivar/borrar tu propio rol, ni quitarle a tu rol la edición de roles.

### Notas para la fase real (API)
- `contrasenia` es solo mock; en la API se guardará como **hash + sal** (bcrypt/argon2).
- Los servicios `usuariosService` / `rolesService` (`services/`) encapsulan el acceso a datos:
  cuando exista la API, se reemplaza la implementación de `localStorage` por llamadas HTTP
  manteniendo la misma interfaz.

## Conectar a GitHub + tablero Kanban

Requiere el CLI de GitHub autenticado con permisos de proyecto:

```bash
gh auth login
gh auth refresh -s project,repo   # asegura los scopes necesarios
bash scripts/setup-github.sh
```
