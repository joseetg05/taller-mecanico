11# Taller Mecánico — Sistema web

Monorepo del proyecto. Arquitectura: **Next.js 13 (App Router) + PrimeReact** (cliente) que
consumirá una **API NestJS** (Controller → Service → Repository, TypeORM) sobre **SQL Server**.

> Fase actual: plantilla Sakai **depurada** (shell de layout, login y dashboard vacío). Los módulos
> de **Usuarios** y **Roles/Permisos** todavía no están implementados; se harán primero con datos
> **mockeados en `localStorage`**.

## Estructura

```
taller-mecanico/
  apps/
    web/          # Next.js + PrimeReact + TypeScript (base limpia)
    api/          # NestJS (fase 2)
  scripts/
    setup-github.sh  # crea el repo y el tablero de GitHub Projects
```

## Cómo correr el frontend

```bash
npm install
npm run dev          # http://localhost:3000
```

El login (`/auth/login`) todavía no autentica: el botón redirige al dashboard.

## Módulo de usuarios y permisos (planeado)

- **Usuarios**: alta, edición, activar/desactivar y eliminar. Cada usuario tiene un rol.
- **Roles y permisos**: cada rol define a qué **pantallas** tiene acceso.
- **Pantallas guardadas en un solo campo, separadas por coma**. Ejemplo del campo `pantallas`
  de un rol: `usuarios/registrar,usuarios/lista`.
  - En la UI se editan con casillas agrupadas por módulo; al guardar se unen en el campo único
    con `pantallasACsv()` y al abrir se separan con `csvAPantallas()`
    (ver `data/pantallas.ts`).

El catálogo de pantallas disponibles vivirá en `data/pantallas.ts` y crecerá a medida que se
agregan módulos. Cada pantalla nueva se registra además en `layout/AppMenu.tsx`.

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
