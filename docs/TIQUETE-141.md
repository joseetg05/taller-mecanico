# Arranque — #141 Manuales de instalación, usuario y técnico

> Documento de acción para el tiquete
> [#141 [ENT-05] Manuales de instalación, usuario y técnico](https://github.com/joseetg05/taller-mecanico/issues/141).
> Leer antes: `docs/GUIA-TECNICA.md`, `docs/MANUAL-DE-USUARIO.md`, `README.md`,
> `apps/api/README.md`, `apps/web/README.md`, `apps/api/.env.example`, `apps/web/.env.example`.
> Estimación del tablero: 13 puntos, prioridad alta, labels `documentacion`.

---

## 1. Dónde encaja

Es el último entregable de documentación pendiente antes de la entrega final (#146, "Presentación
y demostración funcional"). No agrega código ni pantallas: empaqueta y completa documentación que,
en su mayoría, **ya existe dispersa** en el repo — el trabajo real es consolidarla en los tres
archivos que pide el issue, no escribirla desde cero.

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Manual de instalación | **No existe como archivo aparte.** El contenido ya está, completo y probado, en `docs/GUIA-TECNICA.md` §2 ("Levantar el entorno en diez minutos") |
| 2 — Manual de usuario con capturas | **Existe casi completo** en `docs/MANUAL-DE-USUARIO.md` (944 líneas, 29 módulos verificados en vivo) pero **sin ninguna captura** (`grep -c "!\["` da 0) y en la ruta equivocada (`docs/MANUAL-DE-USUARIO.md` en vez de `docs/manual-usuario.md`) |
| 3 — Manual técnico | **Existe casi completo** en `docs/GUIA-TECNICA.md` (765 líneas: arquitectura, mapa del repo, permisos, convenciones, cómo agregar un módulo) pero es un solo documento que mezcla "cómo instalar" con "cómo está hecho", y está en la ruta equivocada |
| 4 — Credenciales de ejemplo, nunca las reales | Ya se respeta en ambos documentos base (`admin`/`admin123`, la semilla, nunca las credenciales de `tiusr23pl.cuc-carrera-ti.ac.cr` ni las de Gmail de `apps/api/.env`) — **revisar de nuevo al copiar contenido**, por si algún fragmento nuevo (de la sesión de datos de prueba) quedó con algo real |
| 5 — Versionados en el repo | Se cumple en cuanto se comiteen en esta rama |
| 6 — Diseño | Libre, mismo formato Markdown que el resto de `docs/` |

### a) Qué falta actualizar en `MANUAL-DE-USUARIO.md` antes de copiarlo a `manual-usuario.md`

El manual quedó completo tras la revisión general del bloque #121-#136, pero **no** documenta lo
agregado después (bloque #289-#292, mergeado a `main` en `5f8428f`/`6883cee`):

- **"Inventario: Kardex" (línea ~780) debe renombrarse a "Historial de movimientos"** — el código ya
  se renombró (menú, título, mensajes) en `6883cee`; el manual quedó con el nombre viejo.
- Falta la sección de **Reportes** más allá de los 3 con gráfico: la pantalla genérica
  `/reportes/[codigo]` (18 reportes de tabla, #290), la vista de impresión/PDF (#289), y
  `/reportes/historial-vehiculo` (REP-21).
- Falta documentar los **4 indicadores nuevos del panel principal** (#291): vehículos en taller,
  ventas del día, ingresos del mes, trabajos asignados.
- Los datos de prueba insertados en la sesión de datos de prueba (clientes 6-9, vehículos 8-11,
  etc., ver `docs/DUDAS-289-292.md`) son una fuente útil para las capturas: ya hay un caso de cada
  flujo armado y persistente en el hosting, no hace falta crear nada nuevo para capturar pantallas.

### b) Qué hay que separar de `GUIA-TECNICA.md`

`GUIA-TECNICA.md` no se borra ni se mueve — sigue siendo la referencia viva para quien programa.
Los dos manuales nuevos **reusan su contenido**, no lo duplican a mano:

- `manual-instalacion.md` ⊂ §2 completa (requisitos, base de datos, API, frontend, "lo que hay que
  recordar todos los días") + variables de `.env.example` de ambos workspaces explicadas una por
  una (hoy `GUIA-TECNICA.md` no entra en detalle de cada variable).
- `manual-tecnico.md` ⊂ §1, §3 a §13 (arquitectura, mapa del repo, cómo está armada la API/frontend,
  sesión/permisos/auditoría, flujo de negocio, convenciones, cómo trabajar un tiquete, trampas,
  deuda conocida, glosario) — puede ser prácticamente el mismo documento renombrado y con la
  sección de instalación recortada (queda sólo un enlace cruzado a `manual-instalacion.md`), más un
  apartado nuevo explícito para el criterio 3 del issue: **"cómo agregar un módulo nuevo"**
  paso a paso (ya hay material para esto disperso en `GUIA-TECNICA.md` §10, sólo falta que quede
  como una receta autocontenida).

### c) Capturas de pantalla (criterio 2)

No existe ninguna captura en el repo hoy. Opciones para generarlas, en orden de preferencia:

1. **Chrome DevTools MCP** (`mcp__chrome-devtools__take_screenshot`), navegando cada pantalla ya
   logueado como `admin`/`admin123` contra los datos de prueba existentes — el mismo mecanismo
   usado para verificar #289/#290/#291/#292 en la sesión anterior. Cuidado con el problema ya
   documentado de servidores `next dev` huérfanos en `.claude/worktrees/agent-*`: confirmar con
   `lsof -p <pid> | grep cwd` que el puerto 3000 sirve el checkout real antes de capturar.
2. Guardar las imágenes en `docs/manual-usuario-capturas/` (una carpeta nueva, para no mezclarlas
   con los `.md`/`.pdf` de `docs/pruebas/`), referenciadas desde `manual-usuario.md` con rutas
   relativas Markdown (`![Alta de cliente](manual-usuario-capturas/clientes-alta.png)`).
3. No hace falta una captura por cada uno de los ~30 módulos — priorizar los flujos que el propio
   issue nombra explícitamente en el criterio 2 (login, clientes, vehículos, citas, recepción,
   diagnóstico, cotización, orden, inventario, ventas, facturación, pagos) y usar buen juicio para
   el resto (una por módulo restante alcanza).

## 3. Qué se deja listo en esta rama para quien continúe

- Este documento (`docs/TIQUETE-141.md`).
- Los `.md` y `.pdf` ya generados y verificados de los tiquetes #143/#144/#145
  (`docs/pruebas/01-seguridad.{md,pdf}`, `02-operacion.{md,pdf}`, `03-inventario-ventas.{md,pdf}`),
  para que la rama quede con todo el paquete de entregables de documentación juntos.

## 4. Trabajo que falta (para el agente que tome este tiquete)

1. Crear `docs/manual-instalacion.md` a partir de `GUIA-TECNICA.md` §2, detallando además cada
   variable de `apps/api/.env.example` y `apps/web/.env.example`.
2. Copiar `docs/MANUAL-DE-USUARIO.md` a `docs/manual-usuario.md` (ruta que pide el issue),
   actualizar la sección de Kardex → Historial de movimientos, agregar las secciones nuevas de
   Reportes (#289/#290) y los 4 indicadores del panel (#291), y agregar capturas reales (ver §2.c).
   Después de confirmar que `manual-usuario.md` queda completo, `docs/MANUAL-DE-USUARIO.md` se
   puede eliminar (queda duplicado si se dejan los dos).
3. Crear `docs/manual-tecnico.md` a partir de `GUIA-TECNICA.md` (todo menos la instalación
   detallada, que ya vive en `manual-instalacion.md`), agregando una receta explícita de "cómo
   agregar un módulo nuevo" si no queda ya autocontenida.
4. Revisar los tres documentos nuevos por si quedó alguna credencial real (buscar
   `tiusr23pl`, `@gmail.com`, cualquier contraseña que no sea `admin123` o un placeholder).
5. Convertir los tres manuales nuevos a PDF con el mismo script usado para #143/#144/#145
   (`docs/pruebas/` — pedir el script si no está a la mano, es una conversión Markdown → HTML →
   `Google Chrome --headless --print-to-pdf`).
6. Cerrar el issue #141 en GitHub (`gh issue close 141 --comment "..."`) referenciando el commit
   donde quedaron los tres manuales, sólo después de que estén los seis archivos (`.md` + `.pdf`)
   versionados.
