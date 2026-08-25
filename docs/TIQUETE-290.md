# Arranque — #290 Pantalla de tabla para los 18 reportes sin pantalla propia

> Documento de acción para el tiquete
> [#290 [RF-068]](https://github.com/joseetg05/taller-mecanico/issues/290).
> Leer antes: `apps/web/app/(main)/reportes/page.tsx` (los 3 reportes que sí tienen pantalla, del
> #126) y `apps/api/src/modules/reportes/catalogo-reportes.ts` (el catálogo completo de los 21).
> Estimación del tablero: 8 puntos, prioridad media, labels `frontend`, `reportes`.

---

## 1. Dónde encaja

El #126 (RF-069, "al menos tres reportes deberán incluir gráficos") construyó `/reportes` con sólo
3 gráficos: REP-20 (torta, estado de órdenes), REP-06 (barras, clientes con más visitas) y REP-05
(barras, vehículos por marca y modelo). Los otros **18 de los 21 reportes de RF-068** ya existen
completos por API (`GET /api/reportes/*`, con filtros, paginación donde corresponde, y exportación
a CSV) pero **no tienen ninguna pantalla para consultarlos** — sólo se pueden ver con `curl` o desde
Swagger. Documentado como deuda declarada en `docs/DUDAS-121-136.md`, sección #126, y confirmado
con el dueño del producto como tiquete aparte.

---

## 2. Punto de partida

Medido en `apps/api/src/modules/reportes/catalogo-reportes.ts` y `reportes.controller.ts`:

```
REP-01  trabajos-por-periodo              paginado (@Pagina/@TamanioPagina/@Orden, #135)
REP-02  trabajos-por-mecanico             agregado (por mecánico, no crece con el volumen)
REP-03  horas-por-empleado                agregado
REP-04  servicios-mas-solicitados         agregado
REP-05  vehiculos-por-marca-y-modelo      YA TIENE PANTALLA (gráfico, #126)
REP-06  clientes-con-mas-visitas          YA TIENE PANTALLA (gráfico, #126)
REP-07  clientes-con-mayor-facturacion    agregado
REP-08  ventas-por-periodo                agregado (por período elegido, no por operación)
REP-09  ventas-por-vendedor               agregado
REP-10  ventas-por-categoria              agregado
REP-11  productos-mas-vendidos            agregado
REP-12  productos-con-poca-existencia     agregado
REP-13  productos-sin-movimiento          agregado
REP-14  compras-por-proveedor             agregado
REP-15  ingresos-por-servicios            agregado
REP-16  ingresos-por-venta-de-productos   agregado
REP-17  facturas-pendientes-de-pago       paginado (@Pagina/@TamanioPagina, tope 200, #135)
REP-18  utilidad-estimada-por-producto    agregado, con `esEstimado: true` (ver DUDAS-121-136.md)
REP-19  utilidad-estimada-por-orden       agregado, con `tieneRepuestosSinCosto` (idem)
REP-20  estado-de-ordenes                 YA TIENE PANTALLA (gráfico, #126)
REP-21  historial-vehiculo                una fila por vehículo con listas anidadas (JSON), no tabla
```

18 reportes sin pantalla (los 21 menos REP-05/06/20). Todos devuelven JSON con `?formato=csv` ya
soportado (exportación del #121); si el #289 (exportar a PDF) sigue la salida recomendada en su
propio documento de arranque, esta pantalla es también **el lugar donde va el botón de impresión**.

| Criterio | Estado |
|---|---|
| 1 — Listar los 21 del catálogo | Ya existe: `GET /api/reportes/catalogo` (#121) |
| 2 — Tabla con filtros propios de cada reporte | Por construir |
| 3 — Paginar los que ya paginan | Por construir en el front (el backend ya lo soporta en 2 de 18) |
| 4 — Exportar CSV | El backend ya lo soporta en los 18; falta el botón en el front |
| 5 — Mensaje claro sin resultados | Por construir |
| 6 — Diseño libre | — |

### a) REP-21 es distinto a los otros 17: no es una tabla

`sp_Reportes_HistorialVehiculo` devuelve **una fila por vehículo** con cuatro listas anidadas
(recepciones, diagnósticos, servicios, repuestos) armadas con `FOR JSON PATH`. No calza con el
componente de tabla genérica que sirve para los otros 17 — necesita su propia vista (una ficha con
cuatro secciones, no una grilla). Se puede resolver con el mismo componente genérico si éste soporta
"vista de detalle" además de "vista de tabla", o con una pantalla dedicada sólo para REP-21.

### b) Cada reporte tiene sus propios filtros, no los seis genéricos a la vez

`FiltroReporteDto` (base) sólo trae `desde`/`hasta`/`formato`/`pagina`/`tamanioPagina`. Cada uno de
los 20 reportes implementados extiende esa base con lo que de verdad usa (ver los DTOs específicos
en `apps/api/src/modules/reportes/dto/` si existen, o los `@Query()` de cada método del controller)
— la pantalla genérica tiene que leer qué filtros acepta cada reporte, no ofrecer los seis siempre.
Construir esto como "una pantalla genérica que sabe qué filtros mostrar por reporte" (a partir de
una descripción declarativa de filtros por `codigo`, similar a como `catalogo-reportes.ts` ya
describe cada reporte) es más sano que 17 pantallas casi idénticas escritas a mano.

---

## 3. Criterios de aceptación

(copiados del issue)

1. Cuando el usuario abre `/reportes`, el sistema debe listar los 21 reportes del catálogo
   (`GET /api/reportes/catalogo`), agrupados igual que ya lo hace `docs/CONTEXTO.MD`
   §"Reportes".
2. Cuando el usuario selecciona uno de los 18 reportes sin gráfico, el sistema debe mostrar sus
   resultados en una tabla, con los filtros propios de ese reporte (fecha, estado, cliente,
   empleado, producto o servicio, según corresponda) resueltos por `FiltroReporteDto`.
3. Cuando el reporte soporta paginación (los que sí la tienen desde el #135), la tabla debe paginar
   en vez de traer todo de una vez.
4. Cuando el usuario pide exportar, el sistema debe descargar el CSV ya soportado por el endpoint
   (`?formato=csv`).
5. Cuando el reporte no tiene resultados para los filtros aplicados, el sistema debe mostrar un
   mensaje claro en vez de una tabla vacía sin contexto.
6. El diseño visual queda a criterio del desarrollador respetando el design system actual — puede
   ser una sola pantalla genérica parametrizada por reporte, o una por reporte, según convenga.

---

## 4. Lo que hay que construir

- **Una pantalla por reporte, o una genérica parametrizada por `codigo`** (recomendado: genérica,
  ver §2.b) que:
  - Muestre los filtros propios de ese reporte (no los seis de la base a la vez).
  - Pida los datos a `GET /api/reportes/<ruta>` con esos filtros.
  - Los muestre en una tabla (o, sólo para REP-21, en una ficha de detalle — §2.a).
  - Pagine si el reporte lo soporta (hoy: REP-01, REP-17).
  - Ofrezca "Exportar CSV" llamando al mismo endpoint con `?formato=csv`.
  - Muestre un mensaje claro cuando no hay filas.
- **El listado inicial de `/reportes`** (o una pantalla nueva de catálogo) que muestre los 21,
  agrupados por sección de `docs/CONTEXTO.MD`, con los 3 que ya tienen gráfico enlazando a su
  pantalla actual y los 18 restantes enlazando a la pantalla nueva.
- **Nada nuevo en el backend**: los 18 endpoints, sus filtros y su exportación CSV ya existen.

---

## 5. Cómo verificar

```bash
# criterio 1: el catálogo sigue teniendo las 21 entradas
curl -s -b cookies.txt http://localhost:3001/api/reportes/catalogo | jq 'length'   # 21

# criterio 2/3/4/5, por cada uno de los 18 reportes sin pantalla (ejemplo con uno paginado
# y uno agregado, para cubrir los dos casos):
curl -s -b cookies.txt "http://localhost:3001/api/reportes/trabajos-por-periodo?pagina=1&tamanioPagina=2"
curl -s -b cookies.txt "http://localhost:3001/api/reportes/ventas-por-vendedor"
curl -s -b cookies.txt "http://localhost:3001/api/reportes/ventas-por-vendedor?formato=csv" -o /tmp/rep.csv && xxd /tmp/rep.csv | head -3   # BOM UTF-8

# EN NAVEGADOR REAL (no sólo curl — "un 200 no es una prueba"):
# 1. Login admin, ir a /reportes
# 2. Abrir cada uno de los 18 reportes, confirmar que la tabla coincide con el curl de arriba
# 3. Probar un filtro y confirmar que cambia el resultado
# 4. Probar exportar CSV desde la pantalla
# 5. Probar un filtro sin resultados y confirmar el mensaje (criterio 5)
```

Checklist antes de pedir revisión:

- [ ] Los 21 reportes aparecen en el listado, los 3 con gráfico enlazan a su pantalla actual
- [ ] Cada uno de los 18 muestra sus propios filtros, no los seis genéricos siempre
- [ ] REP-01 y REP-17 paginan en la pantalla (los otros 16, al ser agregados, no necesitan)
- [ ] REP-21 tiene su propia vista de detalle, no una tabla forzada
- [ ] Exportar CSV funciona desde la pantalla para al menos un reporte de cada tipo
- [ ] Sin resultados → mensaje claro, no tabla vacía
- [ ] Probado en navegador real

---

## 6. Trampas

1. **Ofrecer los seis filtros de la base siempre**, aunque el reporte no los use — la misma trampa
   6 que ya evitó `clientes.sql` con `@Busqueda`.
2. **Forzar REP-21 en el componente de tabla genérico** sin adaptarlo — es una ficha con listas
   anidadas, no una grilla.
3. **17 pantallas casi idénticas escritas a mano** en vez de una genérica — mantenerlas
   sincronizadas cuando cambie un filtro de la API es trabajo doble.
4. **Reimplementar la paginación en el front sin que el backend la soporte** — sólo REP-01 y REP-17
   la tienen hoy; los demás son agregados y no la necesitan (ver #292 para el resto de los listados
   del sistema, que es un tiquete distinto).

---

## 7. Alcance sugerido

8 puntos, prioridad media. Conviene coordinarlo con el #289 (exportar a PDF) si ese tiquete sigue la
salida recomendada en su propio documento — la pantalla de este tiquete es el lugar natural para el
botón de impresión/exportación.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/290-pantalla-reportes-restantes
# ... trabajo
git add -A && git commit -m "feat(reportes): pantalla para los 18 reportes sin pantalla propia (#290)"
git push -u origin feat/290-pantalla-reportes-restantes
```
