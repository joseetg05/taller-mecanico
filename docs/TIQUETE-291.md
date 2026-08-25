# Arranque — #291 Completar 3 indicadores pendientes del panel principal

> Documento de acción para el tiquete
> [#291 [PAN-02]](https://github.com/joseetg05/taller-mecanico/issues/291).
> Leer antes: `apps/web/app/(main)/page.tsx` (el panel actual, con el hook `useConteo` que hay que
> reusar) y `docs/DUDAS-121-136.md` sección #127 (por qué estos tres quedaron fuera del #127).
> Estimación del tablero: 8 puntos, prioridad media, labels `frontend`, `backend`, `panel`.

---

## 1. Dónde encaja

El #127 agregó tres de los ocho indicadores de PAN-02 (citas de hoy, órdenes pendientes/atrasadas,
facturas pendientes), reusando consultas de reportes ya existentes con el molde `useConteo` (una
promesa que devuelve un número, `null` mientras no se sabe, guion si falla). Quedaron afuera tres:
**vehículos en taller**, **ventas del día / ingresos del mes**, y **trabajos asignados** (para un
mecánico logueado) — cada uno por una razón distinta, medida contra la base en su momento.

Este documento vuelve a medir cada uno contra la base **hoy**, porque dos de los tres bloqueos
originales ya no son ciertos (ver §2).

---

## 2. Punto de partida

### a) "Vehículos en taller" — **sí hay una definición posible con el esquema actual**

El bloqueo original decía "no hay un estado así hoy". Medido de nuevo: no hace falta un estado
nuevo — **la ausencia de entrega ya lo dice**.

```
Recepciones        RecepcionID, VehiculoID, ClienteID, ... (nace la visita)
                    → no tiene FK directa a OrdenesTrabajo
OrdenesTrabajo      → nace de una Cotización aprobada (Recepción → Diagnóstico → Cotización → Orden)
EntregasVehiculos   OrdenTrabajoID (FK, obligatoria), FechaHoraEntrega
                    → nace cuando el vehículo sale del taller
```

**Definición medible:** un vehículo está "en taller" si tiene una `OrdenTrabajo` en un estado no
terminal (no `Cancelada`, no `Entregada`, no `Facturada`) que **todavía no tiene fila en
`EntregasVehiculos`**. Es la misma señal que ya usa el criterio de "requiere autorización de
entrega" del #77 (`ordenes/autorizar-entrega`), sólo que contada en vez de accionada.

```sql
SELECT COUNT(DISTINCT o.VehiculoID)
FROM OrdenesTrabajo o
LEFT JOIN EntregasVehiculos ev ON ev.OrdenTrabajoID = o.OrdenTrabajoID
JOIN EstadosOrdenesTrabajo e ON e.EstadoOrdenTrabajoID = o.EstadoOrdenTrabajoID
WHERE ev.EntregaVehiculoID IS NULL
  AND LOWER(e.Nombre) NOT IN ('cancelada', 'entregada', 'facturada');
```

**Qué confirmar con el dueño del producto antes de construirlo:** esta definición cuenta desde que
existe una `OrdenTrabajo` (es decir, desde que hay una cotización aprobada), no desde que el
vehículo entra por `Recepciones` — un vehículo recién recibido, todavía en diagnóstico o cotización
(sin orden aún), **no contaría** como "en taller" con esta definición, aunque físicamente esté ahí.
Si el negocio quiere contar desde la recepción, hace falta agregar el vínculo `Recepciones→Orden`
que hoy no existe en el esquema (cambio de esquema, no de código) — es la misma disyuntiva que ya
se documentó para REP-06 en el cierre del bloque #121-#136.

### b) "Ventas del día" / "Ingresos del mes" — **los reportes ya reciben rango de fechas**

El bloqueo original decía que los reportes de ventas/ingresos "no traen un filtro de hoy/este mes
listo para usar". Medido de nuevo: `sp_Reportes_VentasPorPeriodo` (REP-08) y los de ingresos
(REP-15/16) **ya reciben `@Desde`/`@Hasta` genéricos** desde que se escribieron (`FiltroReporteDto`)
— lo que faltaba no era la capacidad del reporte, era **quién calcula "hoy" y "este mes"**: eso es
trabajo del frontend (`new Date()` de hoy, primer y último día del mes), no un parámetro nuevo del
backend.

```
GET /api/reportes/ventas-por-periodo?desde=<hoy>&hasta=<hoy>              → suma del día
GET /api/reportes/ingresos-por-servicios?desde=<1º del mes>&hasta=<hoy>   → ingresos de servicios del mes
GET /api/reportes/ingresos-por-venta-de-productos?desde=...&hasta=...     → ingresos de productos del mes
```

"Ingresos del mes" suma dos fuentes (servicios + productos, como ya lo documenta REP-15/16 por
separado) — sumarlas en el frontend, no pedir un reporte nuevo que las combine.

### c) "Trabajos asignados" — **la relación Usuario→Empleado ya está resuelta y expuesta**

El bloqueo original decía que "no hay ninguna relación Usuario → Empleado resuelta en el frontend".
Medido de nuevo: `GET /api/auth/sesion` **ya devuelve `empleadoId`** en el objeto `usuario` (medido
en vivo: `{"usuario":{"id":1,...,"empleadoId":7,...}}`), y `sp_OrdenesTrabajo_Listar` **ya acepta
`@EmpleadoID`** como filtro (línea 163 de `sql/procedimientos/ordenes.sql`) para traer sólo las
órdenes donde ese empleado está asignado como mecánico. La relación existe en los dos lados — lo que
falta es sólo conectar: leer `sesion.usuario.empleadoId` en el frontend y pasarlo como filtro al
listado de órdenes.

**Qué confirmar:** si el usuario logueado no es un mecánico (por ejemplo, es el Administrador o un
Cajero), el filtro por su `empleadoId` va a dar una lista vacía — correcto, pero hay que decidir si
la tarjeta se oculta del todo para roles que no son mecánicos, o se muestra en `0` igual. Se
recomienda ocultarla (mismo criterio que ya usan las demás tarjetas del panel: visibles sólo con el
permiso/rol que las hace relevantes).

| Indicador | Bloqueo original | Vigente hoy |
|---|---|---|
| Vehículos en taller | "no hay un estado así" | Resuelto con `OrdenesTrabajo` sin `EntregasVehiculos`, con la salvedad de §2.a |
| Ventas del día / Ingresos del mes | "reportes sin filtro de hoy/mes" | Resuelto: el filtro ya existe, falta calcular las fechas en el front |
| Trabajos asignados | "sin relación Usuario→Empleado en el front" | Resuelto: `sesion.empleadoId` + `@EmpleadoID` de `sp_OrdenesTrabajo_Listar` |

---

## 3. Criterios de aceptación

(copiados del issue)

1. **Vehículos en taller**: antes de implementar, se debe confirmar con el dueño del producto qué
   estado(s) de `Recepciones`/`OrdenesTrabajo` cuentan como "en taller" (por ejemplo: recepción sin
   entrega registrada). Una vez definido, el panel debe mostrar el conteo con ese criterio.
2. **Ventas del día**: cuando el usuario con permiso `ventas/consultar` ve el panel, debe mostrar el
   total vendido de la fecha actual del taller (no UTC), usando el reporte de ventas por período con
   `desde=hasta=hoy`.
3. **Ingresos del mes**: cuando el usuario con permiso `reportes/consultar` ve el panel, debe
   mostrar el ingreso total del mes en curso (servicios + productos), usando los reportes de
   ingresos ya existentes con el rango del mes actual.
4. **Trabajos asignados**: cuando el usuario logueado es (o está vinculado a) un empleado mecánico,
   el panel debe mostrar cuántas órdenes de trabajo tiene asignadas y pendientes; si el usuario no
   es mecánico, la tarjeta no debe aparecer.
5. Los cuatro indicadores deben seguir el mismo patrón ya establecido en el #91/#127: `null`
   mientras no se sabe, guion en pantalla si el endpoint falla, tarjeta visible sólo con el permiso
   correspondiente.
6. El diseño visual queda a criterio del desarrollador respetando el design system actual.

---

## 4. Lo que hay que construir

- **Vehículos en taller**: confirmar la definición de §2.a con el dueño del producto (o usarla tal
  cual si no hay objeción); un nuevo endpoint de conteo (mismo molde que
  `reportesService.estadoDeOrdenes`) o reusar `sp_OrdenesTrabajo_Listar` con un filtro de "sin
  entrega" si ya lo soporta (revisar; si no, agregarlo — es un `WHERE` nuevo, no un cambio de
  esquema); tarjeta nueva en el panel con `useConteo`.
- **Ventas del día / Ingresos del mes**: en el frontend, calcular la fecha de hoy y el rango del mes
  en curso (con la misma zona horaria de Costa Rica que ya usa el resto del proyecto — cuidado con
  el mismo bug de "día anterior" ya corregido en la revisión general de `docs/REVISION-GENERAL-HALLAZGOS.md`);
  llamar a `reportesService.ventasPorPeriodo`/`ingresosPorServicios`/`ingresosPorVentaDeProductos`
  con esos rangos; sumar las dos fuentes de ingreso; dos tarjetas nuevas.
- **Trabajos asignados**: leer `empleadoId` de la sesión actual (ya expuesto); llamar al listado de
  órdenes con `@EmpleadoID` y contar las que no están en un estado terminal; ocultar la tarjeta si
  la sesión no tiene un empleado mecánico vinculado (o si el conteo no aplica).

---

## 5. Cómo verificar

```bash
# §2.a: la query de "vehículos en taller" da un número coherente
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S tiusr23pl.cuc-carrera-ti.ac.cr \
        -U AdminTallerMecanico -P 'TallerMecanico123' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }
Q "SELECT COUNT(DISTINCT o.VehiculoID) FROM OrdenesTrabajo o LEFT JOIN EntregasVehiculos ev ON ev.OrdenTrabajoID=o.OrdenTrabajoID JOIN EstadosOrdenesTrabajo e ON e.EstadoOrdenTrabajoID=o.EstadoOrdenTrabajoID WHERE ev.EntregaVehiculoID IS NULL AND LOWER(e.Nombre) NOT IN ('cancelada','entregada','facturada')"
# comparar contra lo que muestra la tarjeta del panel

# §2.b: ventas del día / ingresos del mes, cruzados contra SELECT directo
curl -s -b cookies.txt "http://localhost:3001/api/reportes/ventas-por-periodo?desde=$(date +%F)&hasta=$(date +%F)" | jq '[.[] .total] | add'
Q "SELECT SUM(Total) FROM Ventas v JOIN EstadosVentas e ON e.EstadoVentaID=v.EstadoVentaID WHERE LOWER(e.Nombre)<>'anulada' AND CAST(v.FechaHora AS DATE) = CAST(GETDATE() AS DATE)"
# (ajustar el SELECT a la misma zona horaria que use la conversión del front)

# §2.c: trabajos asignados, con un usuario mecánico real
curl -s -b cookies-mecanico.txt http://localhost:3001/api/auth/sesion | jq '.usuario.empleadoId'
curl -s -b cookies-mecanico.txt "http://localhost:3001/api/ordenes?empleadoId=<ese id>" | jq 'length'

# EN NAVEGADOR REAL: login con un usuario vinculado a un mecánico real, confirmar que la tarjeta
# aparece con el número correcto; login como admin (sin empleado mecánico), confirmar que la
# tarjeta de "trabajos asignados" no aparece
```

Checklist antes de pedir revisión:

- [ ] La definición de "vehículo en taller" quedó confirmada con el dueño del producto antes de
  construirse (criterio 1 lo exige explícitamente)
- [ ] Ventas del día / ingresos del mes usan la fecha del taller, no UTC (cuidado con el bug ya
  corregido en otras pantallas)
- [ ] Trabajos asignados se oculta para un usuario sin empleado mecánico vinculado
- [ ] Los cuatro siguen el patrón `null`/guion/permiso ya establecido
- [ ] Probado en navegador real con al menos un usuario mecánico real

---

## 6. Trampas

1. **Construir "vehículos en taller" sin confirmar la definición primero** — el propio criterio 1
   lo exige, y hay una ambigüedad real documentada en §2.a (¿cuenta desde la recepción o desde la
   orden?).
2. **Calcular "hoy" o "este mes" en UTC** — mismo bug ya visto y corregido varias veces en esta
   revisión general (fechas mostrando el día anterior).
3. **Mostrar "trabajos asignados: 0" para un usuario que no es mecánico** en vez de ocultar la
   tarjeta — el criterio 4 pide explícitamente que no aparezca.

---

## 7. Alcance sugerido

8 puntos, prioridad media. El de "trabajos asignados" y "ventas del día/ingresos del mes" son de
alcance chico (conectar datos que ya existen); "vehículos en taller" es el que más tiempo puede
llevar por la confirmación de producto que necesita primero.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/291-indicadores-panel-pendientes
# ... trabajo
git add -A && git commit -m "feat(panel): completar indicadores pendientes de PAN-02 (#291)"
git push -u origin feat/291-indicadores-panel-pendientes
```
