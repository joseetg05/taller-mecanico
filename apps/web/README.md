# @taller/web

Frontend del sistema de Taller Mecánico. Next.js 13 (App Router) + PrimeReact + PrimeFlex + SASS,
basado en la plantilla Sakai ya depurada (sin demos, sin uikit, sin blocks).

## Correr

```bash
npm install
npm run dev      # http://localhost:3000
```

## Estructura

```
app/
  layout.tsx            # html/body, PrimeReact + tema + LayoutProvider
  not-found.tsx         # 404
  (main)/               # pantallas con el shell (topbar + menú + footer)
    layout.tsx
    page.tsx            # dashboard
  (full-page)/          # pantallas sin shell
    auth/login
    auth/access         # acceso denegado
layout/                 # shell: topbar, menú, sidebar, footer, panel de config
  AppMenu.tsx           # ÚNICA fuente del menú lateral
  context/              # layoutcontext (tema, escala, modo de menú), menucontext
styles/layout/          # SASS del shell
public/themes/          # temas PrimeReact (lara-light-indigo, lara-dark-indigo)
types/                  # tipos del layout
```

Para agregar un módulo: crear la carpeta en `app/(main)/<modulo>/page.tsx` y sumar su entrada en
`layout/AppMenu.tsx`.
