# Arranque — #289 Exportar reportes también en PDF (además de CSV)

> Documento de acción para el tiquete
> [#289 [RF-068]](https://github.com/joseetg05/taller-mecanico/issues/289).
> Leer antes: `docs/DUDAS-121-136.md` (sección #121, donde se decidió CSV en vez de PDF y se dejó la
> duda abierta) y `apps/web/app/(main)/facturas/[id]/imprimir/page.tsx` (el único PDF que el
> proyecto ya genera, y **no** es el molde que uno esperaría).
> Estimación del tablero: 5 puntos, prioridad baja, labels `backend`, `reportes`.

---

## 1. Dónde encaja

El #121 implementó exportación de los 21 reportes sólo en CSV (`apps/api/src/common/exportacion-csv.ts`),
documentando como duda abierta si el formato debía ser PDF además de (o en vez de) CSV. Se confirmó
con el dueño del producto, en el cierre del bloque #121-#136, que sí se quiere PDF — como tiquete
aparte, para no bloquear el cierre de ese bloque con trabajo nuevo no trivial.

**Hallazgo que cambia el enfoque esperado:** el título del issue dice "exportar... en PDF", que
suena a trabajo de backend (generar el archivo binario y devolverlo como descarga, igual que ya
hace `enviarCsv`). Pero **el único PDF que el proyecto genera hoy no funciona así**: la factura
(`apps/web/app/(main)/facturas/[id]/imprimir/page.tsx`) es una pantalla HTML con una hoja de estilos
de impresión (`@media print`) que el usuario manda a `window.print()`, y el diálogo del navegador
ofrece "Guardar como PDF". **No hay ninguna librería de PDF en `apps/api` ni en `apps/web`** —
medido en los dos `package.json`, ninguno tiene `pdfkit`, `jspdf`, `puppeteer` ni equivalente.

Esto es una decisión real que hay que tomar antes de escribir código, no algo que este documento
pueda resolver solo:

→ Dos salidas:

1. **Seguir el molde de facturas: una pantalla de impresión por reporte** (o una genérica,
   parametrizada por el `codigo` del catálogo), con su propia hoja `@media print`, y
   `window.print()`. **No agrega ninguna dependencia nueva**, es exactamente el patrón que el
   proyecto ya usa y ya probó, y no exige mantener un layout de PDF por separado del HTML que ya
   existe. ← **recomendada por consistencia con el resto del proyecto**
2. **Generar el PDF en el backend** (ej. `pdfkit` o `puppeteer` headless), devuelto como descarga
   binaria, igual que `enviarCsv` pero para PDF. Es más parecido a lo que el nombre del tiquete
   sugiere literalmente, y funciona sin abrir un navegador (útil si algún día se necesita generar
   PDFs por lote o desde un cron), pero suma una dependencia nueva y duplica el layout que la
   pantalla ya tiene en HTML.

**Este documento asume la salida (1)** en el resto de las secciones, porque es la que no exige una
decisión de librería nueva y es coherente con el precedente del proyecto. Si el dueño del producto
prefiere la (2), la sección 4 cambia (no hay pantalla de impresión, hay un módulo de generación de
PDF en la API) pero los criterios de aceptación no cambian.

---

## 2. Punto de partida

Medido, no supuesto:

```
apps/api/src/common/exportacion-csv.ts   → celdaCsv, filaCsv, enviarCsv (patrón ya establecido)
apps/api/src/modules/reportes/
  catalogo-reportes.ts                   → 21 entradas, sólo 20 con `ruta` (falta REP-21 en el listado
                                            de abajo — en realidad REP-21 SÍ tiene ruta, son 20
                                            implementadas + el catálogo mismo)
  reportes.controller.ts                 → 20 endpoints, cada uno con el mismo bloque:
                                            `if (filtro.formato === 'csv') return enviarCsv(...)`
  dto/filtro-reporte.dto.ts              → FORMATOS_REPORTE = ['json', 'csv'] as const
apps/web/app/(main)/reportes/page.tsx    → sólo 3 reportes con pantalla (gráficos del #126);
                                            los otros 18 no tienen ningún componente de UI todavía
                                            (ver #290, que es el tiquete que los cubre)
apps/web/app/(main)/facturas/[id]/imprimir/page.tsx
                                          → el único precedente de "PDF": HTML + @media print +
                                            window.print(), sin librería
```

| Criterio | Estado |
|---|---|
| 1 — `?formato=pdf` en los 20 endpoints que ya soportan `csv` | Por construir |
| 2 — Generador genérico (una tabla: encabezado + filas), no un layout por reporte | Por construir; el molde es la hoja de impresión de facturas |
| 3 — Sin filas → mensaje, no tabla vacía | Por construir |
| 4 — Librería declarada en `package.json`, sin llamadas externas | Depende de la decisión de la §1 — con la salida (1) no hace falta ninguna |
| 5 — Falla clara, sin respuesta a medio escribir | Por construir |
| 6 — Diseño visual libre | — |

### a) El criterio 1 tal como está redactado no calza con la salida recomendada

El criterio 1 del issue dice literalmente `?formato=pdf` en los endpoints de `GET /api/reportes/*`.
Con la salida (1) (pantalla de impresión), **el PDF no lo genera la API** — lo genera el navegador
del usuario a partir de una pantalla HTML que sí llama a la API en `formato=json` normal. Si se
sigue esa salida, el criterio 1 se reinterpreta como *"cada uno de los 20 reportes debe tener una
vista de impresión accesible desde su pantalla (o desde el catálogo, para los que no tienen
pantalla propia — que dependen del #290)"*, no un parámetro de query nuevo en el backend.

**Esto depende directamente del #290** (pantalla de tabla para los 18 reportes sin pantalla propia):
sin esa pantalla, no hay dónde poner el botón "Imprimir / Exportar PDF" para la mayoría de los
reportes. Conviene secuenciar #290 antes de #289, o entregarlos juntos.

---

## 3. Criterios de aceptación

(copiados del issue, sin modificar — la interpretación de cada uno según la salida elegida está en
la §2.a de arriba)

1. Cuando el usuario pide `?formato=pdf` en cualquiera de los 21 endpoints de `GET /api/reportes/*`
   que ya soportan `?formato=csv`, el sistema debe generar un PDF con la misma tabla (encabezados +
   filas) que ya devuelve el JSON/CSV de ese reporte.
2. El generador de PDF debe ser genérico (una tabla simple: encabezado + filas), reusado por los 21
   reportes — no un layout distinto por reporte.
3. Cuando el reporte no tiene filas, el PDF debe generarse igual, con un mensaje tipo "Sin datos
   para los filtros seleccionados." en vez de una tabla vacía.
4. La librería de PDF elegida debe quedar declarada en `apps/api/package.json`, sin credenciales ni
   llamadas a servicios externos.
5. Si la generación del PDF falla, el sistema debe responder con un error claro (400/500 según
   corresponda) y no dejar la respuesta HTTP a medio escribir.
6. El diseño visual (tipografía, márgenes, encabezado del taller) queda a criterio del desarrollador
   respetando el design system actual.

---

## 4. Lo que hay que construir (con la salida recomendada, §1)

- **Un componente de "vista de impresión de reporte" genérico** en `apps/web`, parametrizado por
  columnas + filas (mismo shape que ya devuelve cada endpoint en JSON), con una hoja `@media print`
  — molde: `facturas/[id]/imprimir/page.tsx`.
- **Encabezado del taller** en la vista de impresión: nombre, identificación jurídica, fecha del
  reporte, filtros aplicados — mismos datos que ya expone `GET /api/configuracion` (#130).
- **Mensaje explícito cuando no hay filas** (criterio 3), en vez de una tabla vacía.
- **Un botón "Imprimir / Guardar como PDF"** en cada pantalla de reporte que exista (los 3 del
  #126 y los que traiga el #290) y, si el #290 no está listo todavía, al menos accesible desde el
  catálogo (`/reportes`) para los reportes que aún no tienen pantalla propia.
- **Nada nuevo en el backend** con esta salida: los 20 endpoints ya devuelven JSON, que es lo que la
  vista de impresión consume.

Si en cambio se elige la salida (2) (PDF generado en el backend): agregar la librería elegida a
`apps/api/package.json`, un módulo `pdf-reportes.ts` análogo a `exportacion-csv.ts` (mismo criterio
de responsabilidad única), y el bloque `if (filtro.formato === 'pdf') return enviarPdf(...)` en cada
uno de los 20 endpoints del controller — el mismo patrón mecánico que ya tiene `formato === 'csv'`.

---

## 5. Cómo verificar

```bash
# criterio 1/2, con la salida recomendada: la vista de impresión existe y trae datos reales
# (navegador real, no sólo curl — "un 200 no es una prueba")
# 1. Login como admin, ir a /reportes (o a la pantalla del #290 si ya existe)
# 2. Abrir la vista de impresión de un reporte con datos reales
# 3. Confirmar visualmente que la tabla coincide con lo que devuelve el JSON del mismo endpoint:
curl -s -b cookies.txt "http://localhost:3001/api/reportes/ventas-por-periodo" | jq

# criterio 3: mismo reporte sin filas (rango de fechas sin datos)
curl -s -b cookies.txt "http://localhost:3001/api/reportes/ventas-por-periodo?desde=1999-01-01&hasta=1999-01-02"
# → [] — la vista de impresión debe mostrar el mensaje, no una tabla vacía

# criterio 5: si se elige la salida (2), forzar un error del generador y confirmar que la respuesta
# HTTP no queda a medio escribir (revisar con curl -v que el Content-Length coincide con el cuerpo)
```

Checklist antes de pedir revisión:

- [ ] Decidida y documentada la salida (§1) antes de escribir código — si se elige la (2), avisar
  en el PR que se aparta de la recomendación de este documento y por qué
- [ ] Los 20 reportes ya implementados tienen su vista/generación de PDF (criterio 1/2)
- [ ] Sin filas → mensaje claro, no tabla vacía (criterio 3)
- [ ] Si se agregó librería, está en `package.json` y sin llamadas externas (criterio 4)
- [ ] Un error de generación no deja la respuesta a medio escribir (criterio 5)
- [ ] Probado en navegador real, no sólo por `curl`

---

## 6. Trampas

1. **Asumir que "PDF" significa backend** sin revisar que el proyecto ya resolvió esto una vez
   (facturas) de una forma distinta — repetir el patrón ya establecido es más simple que inventar
   uno nuevo, salvo que haya una razón concreta para no hacerlo.
2. **Construir el generador antes de que exista una pantalla donde ponerlo** — depende del #290
   para la mayoría de los 20 reportes.
3. **Un layout por reporte** en vez de uno genérico parametrizado (criterio 2 lo pide explícito).
4. **Tabla vacía en vez de mensaje** cuando no hay filas (criterio 3).

---

## 7. Alcance sugerido

5 puntos, prioridad baja. Conviene secuenciarlo después (o junto) del #290, porque sin pantallas de
reporte no hay dónde exponer la exportación para la mayoría de los 20 reportes.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/289-exportar-reportes-pdf
# ... trabajo
git add -A && git commit -m "feat(reportes): exportacion a PDF (#289)"
git push -u origin feat/289-exportar-reportes-pdf
```
