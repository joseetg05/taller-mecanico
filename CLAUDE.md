# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Estado del repo

Monorepo npm workspaces. Sólo `apps/web` tiene código: es la plantilla **Sakai (Next.js 13.4 App Router + PrimeReact 10)** ya **depurada** — se eliminaron `demo/`, `uikit`, `blocks`, `documentation`, `utilities`, `pages/*` (crud, empty, timeline), `landing`, `public/demo`, `styles/demo`, `types/demo.d.ts` y todos los temas salvo `lara-light-indigo` / `lara-dark-indigo`.

Lo que queda: shell de layout, dashboard vacío, login (sin autenticar), acceso denegado y 404.

`apps/api` es sólo un `README.md`; no hay código NestJS todavía. El repo **no está inicializado en git** (lo hace `scripts/setup-github.sh`). No hay CI ni tests configurados.

Los módulos de **Usuarios** y **Roles/Permisos** que describe el `README.md` raíz **no existen aún**: tratá ese README como especificación de destino y actualizalo cuando la realidad cambie.

## Comandos

Desde la raíz (workspaces): `npm install`, `npm run dev`, `npm run build`, `npm run preview`.
Dentro de `apps/web`:

```bash
npm run dev      # http://localhost:3000
npm run build
npm run start
npm run lint     # next lint (config en .eslintrc.json)
npm run format   # prettier sobre {app,layout,types}
```

`bash scripts/setup-github.sh` es de un solo uso: `git init` + commit + `gh repo create` + GitHub Project con issues semilla. Requiere `gh auth refresh -s project,repo`.

## Arquitectura de `apps/web`

- `app/layout.tsx` — root layout `'use client'`: carga CSS de PrimeReact/PrimeFlex/PrimeIcons, el SASS del shell y el tema vía `<link id="theme-css">` (el `id` es lo que `AppConfig` intercambia al cambiar de tema). Envuelve todo en `PrimeReactProvider` + `LayoutProvider`.
- `app/(main)/` — pantallas **con** el shell (topbar + menú + footer), vía `layout/layout.tsx`.
- `app/(full-page)/` — pantallas **sin** shell: `auth/login`, `auth/access`.
- `app/not-found.tsx` — 404.
- `layout/AppMenu.tsx` — **única fuente del menú lateral** (array de `AppMenuItem` con `label`/`icon`/`to`). Agregar un módulo = crear `app/(main)/<modulo>/page.tsx` + su entrada acá.
- `layout/context/layoutcontext.tsx` — estado global de tema, `colorScheme`, escala, `menuMode`, `inputStyle`, ripple y visibilidad de menús. `menucontext.tsx` — submenú activo.
- `layout/AppConfig.tsx` — panel de configuración; su grilla de temas debe coincidir con lo que existe en `public/themes/` y `public/layout/images/themes/`. Si agregás un tema, copiá ambos archivos.
- `styles/layout/` — SASS del shell; `.card` (la clase que usan las páginas) vive en `_utils.scss`.
- `types/layout.d.ts` es la fuente de tipos; `types/index.d.ts` sólo reexporta. Import path alias: `@/*` → raíz de `apps/web`.

`apps/api` — NestJS (fase 2): Controller → Service → Repository con TypeORM sobre SQL Server.

## Convenciones del dominio

- Idioma del dominio y de la UI: **español** (`usuarios`, `roles`, `pantallas`, `contrasenia`), incluidos nombres de campos y rutas.
- Autorización por **pantallas**: cada rol guarda las pantallas permitidas en **un único campo CSV** (ej. `usuarios/registrar,usuarios/lista`). La UI las edita como checkboxes agrupados por módulo y convierte con `pantallasACsv()` / `csvAPantallas()`. El catálogo va en `data/pantallas.ts` y crece con cada módulo.
- El acceso a datos va siempre por servicios (`usuariosService`, `rolesService`) para poder cambiar la implementación `localStorage` por HTTP sin tocar componentes: **mantené la interfaz estable**.
- `contrasenia` en mock es texto plano a propósito; en la API va con hash + sal (bcrypt/argon2).
