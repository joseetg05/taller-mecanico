# Decisiones tomadas sin consulta — tiquete #141

Mismo formato que `docs/DUDAS-289-292.md`. Marcas:

- **[decisión]** — se eligió un camino entre varios razonables.
- **[esquema]** — la decisión existe **porque el esquema no alcanza**.
- **[no verificable]** — implementado, pero hoy no hay con qué dispararlo.
- **[no verificado]** — probado por API o por procedimiento, **no en el navegador**.

---

## #141 — Manuales de instalación, usuario y técnico

### D1. Estructura de `manual-instalacion.md`: §2 de `GUIA-TECNICA.md` más una tabla de
variables, no una reescritura completa **[decisión]**

**Qué asumí:** el documento de arranque (`docs/TIQUETE-141.md`) ya deja claro que el contenido
"ya está, completo y probado" en `GUIA-TECNICA.md` §2 — el trabajo es extraerlo a su propio
archivo y agregar el detalle de cada variable de `.env.example` que faltaba. Se copió la sección
casi literal (mismos comandos, mismo orden) y se agregó una tabla por cada variable de
`apps/api/.env.example` (16 variables) y de `apps/web/.env.example` (1 variable), con qué es,
un valor de ejemplo y si es obligatoria.

**Por qué:** es exactamente lo que pide el criterio 1 del issue y lo que el propio documento de
arranque recomienda — no había ninguna ambigüedad real de contenido, sólo de organización.

**Dónde quedó:** `docs/manual-instalacion.md`.

### D2. `manual-tecnico.md` conserva la estructura completa de `GUIA-TECNICA.md`, recortando sólo
la instalación detallada, y agrega la receta de "cómo agregar un módulo nuevo" como sección 10
nueva **[decisión]**

**Qué asumí:** `GUIA-TECNICA.md` no se borra ni se mueve (el documento de arranque es explícito en
esto: "sigue siendo la referencia viva para quien programa"). `manual-tecnico.md` es una copia
renombrada de ese contenido, con la antigua §2 reemplazada por un enlace cruzado a
`manual-instalacion.md`, y con una sección nueva (§10 en el documento nuevo) que junta en un solo
lugar autocontenido el material que en `GUIA-TECNICA.md` estaba disperso entre §2.1 (anatomía de
un módulo), §3.3 (rangos de error), §6.2/§6.4 (permisos) y §10 (cómo trabajar un tiquete) — antes
no había ninguna sección que dijera, paso a paso, "así se agrega un módulo de punta a punta".

**Por qué:** es el criterio 3 del issue tal como lo interpreta el propio `TIQUETE-141.md`: "una
receta explícita y autocontenida", no material nuevo que no exista ya disperso en el repo.

**Dónde quedó:** `docs/manual-tecnico.md` §10 ("Receta: cómo agregar un módulo nuevo").

### D3. `GUIA-TECNICA.md` se deja intacto, sin marcar como obsoleto **[decisión]**

**Qué asumí:** aunque `manual-instalacion.md` y `manual-tecnico.md` reemplazan su contenido para
efectos del entregable del issue #141, `GUIA-TECNICA.md` sigue siendo un documento válido y no se
tocó ni se le agregó una nota de "ver los manuales nuevos" — el propio `TIQUETE-141.md` dice
"no se borra ni se mueve" sin pedir ninguna anotación adicional.

**Por qué:** evitar tocar un archivo que otros tiquetes en curso puedan estar citando por su ruta
original, y porque el issue no pide deprecar `GUIA-TECNICA.md`, sólo generar los tres manuales
nuevos.

**Qué habría que confirmar:** si en algún momento se quiere que `GUIA-TECNICA.md` apunte a los
manuales nuevos (por ejemplo, para no mantener dos copias del mismo contenido a futuro), es una
decisión de mantenimiento de documentación, no de este tiquete.

### D4. Secciones nuevas de `manual-usuario.md` para #289/#290/#291, redactadas a partir de
`docs/DUDAS-289-292.md` sin volver a verificar esos módulos en vivo **[decisión]**

**Qué asumí:** el propio encargo de este tiquete dice explícitamente "guiate por
`docs/DUDAS-289-292.md` para entender exactamente cómo funciona cada cosa" — se tomó ese
documento como la fuente de verdad funcional (ya venía de una sesión que sí verificó #289/#290/#291
en vivo, incluida una "verificación final en vivo" de los 4 tiquetes integrados) y se redactaron
las secciones nuevas del manual de usuario a partir de ahí, sin repetir esa verificación.

**Por qué:** repetir la verificación completa de #289/#290/#291/#292 estaba fuera del alcance de
"redactar/actualizar el manual de usuario" del issue #141 — ese trabajo ya se hizo y está
documentado; este tiquete es de documentación, no de QA funcional de esos otros tiquetes.

**Dónde quedó:** `docs/manual-usuario.md`, secciones "Panel principal: indicadores de vehículos,
ventas, ingresos y trabajos asignados", "Gestión: Reportes — pantalla de tabla `/reportes/[codigo]`",
"Gestión: Reportes — vista de impresión / PDF" y "Gestión: Reportes — historial de vehículo
(REP-21)".

### D5. Capturas de pantalla: Chrome DevTools MCP bloqueado (mismo problema ya documentado en
`DUDAS-289-292.md`); se generaron con un script de Puppeteer aparte, contra el checkout real
**[decisión / entorno]**

**Qué encontré:** al intentar `mcp__chrome-devtools__new_page`/`navigate_page`/`list_pages`, el
servidor rechazó la conexión con `"The browser is already running ... Use --isolated to run
multiple browser instances"` — el mismo bloqueo de infraestructura que documentaron las sesiones
de #289/#290/#292 en `docs/DUDAS-289-292.md`. Se reintentó una vez con una espera de 15 segundos,
sin éxito.

**Qué decidí:** en vez de seguir reintentando (ya está documentado que ese bloqueo puede durar
sesiones enteras), usé el MCP de `puppeteer` (disponible en este entorno) para un primer intento,
y al confirmar que ese servidor sólo devuelve la imagen codificada en base64 dentro del propio
mensaje de la conversación (sin guardarla en disco, lo que habría obligado a transcribir a mano
decenas de miles de caracteres de base64 por imagen, con alto riesgo de corrupción), escribí un
script de Node standalone (`capturas.js`, en el scratchpad de la sesión, no versionado) que usa
el paquete `puppeteer` ya cacheado en este equipo (`~/.npm/_npx/.../node_modules/puppeteer`, con
Chrome ya descargado en `~/.cache/puppeteer`) para navegar, loguearse como `admin`/`admin123` y
guardar cada captura directamente en
`docs/manual-usuario-capturas/` con `page.screenshot({ path, fullPage: true })`. Antes de
capturar, confirmé con `lsof -i :3000` / `lsof -p <pid> | grep cwd` que el proceso que escucha en
el puerto 3000 tiene como `cwd` este mismo checkout
(`/Users/dev-04/Desktop/Chino/Proyectos/Taller_Mecanico/apps/web`), no una worktree vieja — y lo
mismo para el API en el puerto 3001 — así que no hizo falta levantar servidores propios.

**Por qué:** es una herramienta ya disponible en el entorno, produce el mismo resultado (un PNG
real de la pantalla renderizada) sin depender del servidor de Chrome DevTools MCP bloqueado, y
evita el riesgo de transcripción manual de datos binarios.

**Qué habría que confirmar:** si se prefiere que las capturas se regeneren específicamente con
Chrome DevTools MCP por alguna razón de consistencia de tooling, hay que repetir la sesión cuando
ese servidor esté libre — el contenido visual no debería cambiar, sólo la herramienta usada para
capturarlo.

**Dónde quedó:** las 16 imágenes en `docs/manual-usuario-capturas/` (login, panel principal,
clientes, vehículos, citas, recepciones, diagnósticos, cotizaciones, órdenes de trabajo, historial
de movimientos de inventario, ventas, facturas, pagos, reportes — catálogo, reportes — tabla
genérica, reportes — historial de vehículo), referenciadas desde `docs/manual-usuario.md` con
rutas relativas Markdown.

### D6. No se capturó por separado cada uno de los ~29 módulos del manual, siguiendo el criterio
ya declarado en `TIQUETE-141.md` **[decisión]**

**Qué asumí:** el propio documento de arranque dice "no hace falta una captura por cada uno de
los ~30 módulos — priorizar los flujos que el propio issue nombra explícitamente [...] y usar
buen juicio para el resto (una por módulo restante alcanza)". Se priorizaron exactamente los
módulos nombrados en el criterio 2 del issue (login, clientes, vehículos, citas, recepción,
diagnóstico, cotización, orden, inventario, ventas, facturación, pagos) más el panel principal
(indicadores nuevos) y las cuatro pantallas nuevas de reportes (#289/#290/#291). Módulos ya
documentados sin bugs pendientes de esta ronda (proveedores, compras, garantías, empleados,
catálogos administrativos, auditoría, configuración general) se dejaron sin captura nueva — ya
estaban descritos en detalle textual desde la revisión general anterior y no forman parte del
listado explícito del criterio 2.

**Por qué:** capturar los ~29 módulos habría sido trabajo de alcance mucho mayor al de "agregar
capturas reales" que pide el issue, y el propio documento de arranque ya autoriza este recorte.

**Dónde quedó:** ver D5 para la lista completa de capturas incluidas.

### D7. Historial de vehículo (REP-21): la captura se tomó con el selector vacío, no con el
vehículo `ABC123`/id 7 elegido **[decisión]**

**Qué encontré:** al capturar `/reportes/historial-vehiculo` el selector de vehículo no traía
ningún vehículo preseleccionado (es un `Dropdown` que exige elegir uno a mano) y el script de
captura no interactuó con ese control — sólo navegó y esperó. La captura muestra la pantalla en su
estado inicial (selector vacío, botón "Imprimir / PDF" deshabilitado), que es justamente el
comportamiter esperado documentado en `docs/DUDAS-289-292.md` (#290 D2): "el botón deshabilitado
hasta elegir uno".

**Por qué:** es una captura igualmente representativa del comportamiento documentado (el estado
inicial correcto), y agregar la interacción de elegir el vehículo por su placa habría requerido
ampliar el script de captura para un solo caso — no se consideró necesario dado que el texto de la
sección ya describe con palabras el resultado con datos (ver `docs/DUDAS-289-292.md`, #290 D6,
donde sí se verificó por API que `historial-vehiculo/7` devuelve las cuatro listas con datos
reales).

**Dónde quedó:** `docs/manual-usuario-capturas/reportes-historial-vehiculo.png`.

### D8. PDFs generados con un script propio (Markdown → HTML con `python3 -m markdown` → PDF con
Chrome headless), replicando el enfoque de `docs/pruebas/*.pdf` sin encontrar el script original
**[decisión]**

**Qué encontré:** no había ningún script versionado en el repo ni en el scratchpad de esta sesión
que generara los PDFs de `docs/pruebas/`; sólo los `.md`/`.pdf` ya generados. El propio encargo de
esta tarea ya describía el enfoque general (Markdown → HTML con `python3 -m markdown -x tables
-x fenced_code` → `Google Chrome --headless --disable-gpu --no-pdf-header-footer
--print-to-pdf=...`), así que se escribió un script nuevo (`md2pdf.sh`, en el scratchpad de la
sesión, no versionado) con ese mismo enfoque, agregando una hoja de estilos CSS básica para que
el PDF no saliera con el HTML por omisión del navegador (fuente monoespaciada, sin jerarquía
visual).

**Hallazgo durante la implementación:** la primera versión del script generaba PDFs de **una sola
página** (contenido vacío, "ERR_INVALID_URL") porque Chrome recibía una ruta relativa en la URL
`file://` (`file://docs/manual-usuario.html` en vez de la ruta absoluta). Corregido resolviendo la
ruta absoluta del HTML temporal antes de invocar Chrome. Con el fix, los tres PDFs quedaron con la
cantidad de páginas esperada (6, 19 y 35 páginas para instalación, técnico y usuario
respectivamente) y el texto se extrae correctamente con `pdftotext`.

**Por qué:** el enfoque pedido explícitamente no incluía una preferencia de estilos, así que se
usó un CSS neutro (tipografía del sistema, tablas con borde, bloques de código con fondo oscuro)
consistente con lo que ya se ve en los `.pdf` de `docs/pruebas/`.

**Dónde quedó:** `docs/manual-instalacion.pdf`, `docs/manual-usuario.pdf`,
`docs/manual-tecnico.pdf`. El script (`md2pdf.sh`) vive sólo en el scratchpad de la sesión, no en
el repo — no se consideró parte del entregable versionado (el issue pide los `.md`/`.pdf`, no la
herramienta de conversión).

### D9. Servidores usados para las capturas: los que ya estaban corriendo en este checkout, sin
levantar ninguno nuevo **[no verificable / entorno, resuelto sin incidentes]**

**Qué encontré:** a diferencia de las sesiones de #289/#290/#292 (que documentaron worktrees
huérfanas sirviendo el puerto 3000), esta sesión encontró el puerto 3000 (`apps/web`) y el 3001
(`apps/api`) ya escuchando desde procesos cuyo `cwd` es exactamente este checkout
(`/Users/dev-04/Desktop/Chino/Proyectos/Taller_Mecanico`), confirmado con `lsof -i :3000 -i :3001`
y `lsof -p <pid> | grep cwd`. `curl -o /dev/null -w "%{http_code}"` contra ambos devolvió `200`.
No hizo falta levantar ni reiniciar ningún servidor propio, ni tocar `apps/api/.env`.

**Dónde quedó:** ninguno — nota de entorno, no de producto.

### D10. Se dejaron sin tocar `docs/GUIA-TECNICA.md`, `docs/MANUAL-DE-USUARIO.md` (borrado con
`git rm`, no editado) y el resto de `docs/pruebas/*` **[decisión]**

**Qué asumí:** el issue #141 pide tres manuales nuevos y no pide limpiar ni reorganizar el resto
de `docs/`. `docs/MANUAL-DE-USUARIO.md` se borró (con `git rm`) sólo después de confirmar que
`docs/manual-usuario.md` quedó completo — igual que indica el punto 2 del encargo — y no antes.

**Dónde quedó:** `git rm docs/MANUAL-DE-USUARIO.md` en el commit de este tiquete.

### D11. `npx tsc --noEmit` en `apps/web` y `apps/api`: ambos limpios, sin cambios de código
**[no verificado en navegador, verificado por compilador]**

**Qué encontré:** ningún archivo fuera de `docs/` fue tocado durante esta sesión — el trabajo fue
enteramente de documentación y capturas de pantalla. `npx tsc --noEmit` corrió limpio (sin salida,
sin errores) tanto en `apps/web` como en `apps/api`, confirmando que no se rompió nada de
compilación (esperable, dado que no se tocó código).
