# Arranque — #64 Consultar cotizaciones

> Documento de acción para el tiquete
> [#64 [COT-07]](https://github.com/joseetg05/taller-mecanico/issues/64).
> Leer antes: `docs/TIQUETE-59.md` (la lista equivalente de diagnósticos) y `docs/TIQUETE-52.md`.
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `cotizaciones`.

---

## 1. Dónde encaja

Es la **quinta lista** de la fase, y ya hay un patrón hecho: procedimiento que devuelve la cabecera con
`FOR JSON PATH` para el detalle, `DataTable` con paginación, y los tres estados de grid (sin datos / sin
coincidencias / falló la carga). Lo que la distingue: es la primera lista donde **hay dinero en las
columnas** y la primera con un **resaltado por regla de negocio** (criterio 3).

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Columnas número, cliente, vehículo, emisión, vencimiento, total, estado | Por construir; **todo está en la cabecera** (§2.a) |
| 2 — Filtros por estado, cliente y **rango de fechas**, con orden y paginación | Por construir; el rango empuja al servidor (§2.b) |
| 3 — Destacar las **vencidas sin resolución** | Por construir; se calcula, no se guarda (§2.c) |
| 4 — Detalle con desglose completo | Por construir; reusar el `Obtener` del #61 |
| 5 — Literal de fallo y reintentar | Por construir |
| 6 — `sp_Cotizaciones_Listar`, `sp_Cotizaciones_Obtener` | Por construir |
| 7 — Diseño | Por construir |

### a) Por una vez, la lista no necesita malabares

`Cotizacion` ya tiene `ClienteID` y `VehiculoID` **directos**, además de `DiagnosticoID`. O sea que las
columnas del criterio 1 salen con dos JOINs, no con los tres o cuatro que el #59 necesitaba para llegar
al vehículo a través de `Recepciones`. Y `Total`, `Subtotal`, `Impuestos` y `Descuentos` están
**materializados en la cabecera** por el #60, así que la lista **no suma nada**: sólo lee.

Eso último importa: si la lista recalculara los totales sumando las líneas, dos pantallas podrían
mostrar cifras distintas para la misma cotización. **La lista lee `Cotizacion.Total` y nada más.**

### b) El rango de fechas es lo que decide dónde filtrar

Los otros filtros —estado, cliente— se podrían hacer en el cliente como en `/usuarios`. El **rango de
fechas** no: filtrar en memoria significa traerse todas las cotizaciones históricas para mostrar las de
un mes. Igual que en el #52, la recomendación es **parámetros opcionales en el procedimiento**
(`@EstadoCotizacionID`, `@ClienteID`, `@Desde`, `@Hasta`), todos nullable con el patrón
`(@X IS NULL OR Columna = @X)`.

Con el rango, ojo con la frontera del día: `FechaEmision` es `datetime2`, así que `<= @Hasta` con
`@Hasta` a medianoche **deja fuera todo el último día**. La forma segura es `< DATEADD(DAY, 1, @Hasta)`.

Y la caja de búsqueda: si se agrega una, **usar el patrón corregido en el #42** (`filters` con entrada
`global` y `useMemo`), no el `globalFilter` que ya rompió tres pantallas.

### c) "Vencida sin resolución" es un cálculo, no una columna

No hay bandera de vencimiento. La condición es

```
FechaVencimiento < hoy  AND  la cotización no está resuelta
```

y "no resuelta" son los estados `Borrador`/`Enviada` —equivalente: `UsuarioResuelveID IS NULL`, que el
#62 llena—. Lo más robusto es **usar `UsuarioResuelveID IS NULL`**, porque no depende de los nombres de
los estados.

Conviene que el procedimiento devuelva la marca calculada como columna (`Vencida BIT`) en vez de que el
front compare fechas: así el resaltado y cualquier filtro futuro usan la misma definición, y el
"hoy" es el del servidor de base, no el del navegador del usuario.

### d) El detalle es el mismo que ya existe

El criterio 4 pide el desglose completo, que es exactamente lo que `sp_Cotizaciones_Obtener` del #60/#61
ya devuelve. **No hacer un segundo procedimiento**: si el `Obtener` ya está, este tiquete lo consume y a
lo sumo lo extiende. El criterio 6 lo nombra porque cada tiquete lista sus procedimientos, no porque
tenga que duplicarlo.

### e) Sin permisos de cotizaciones

Novena vez en la fase: **el catálogo no tiene módulo `cotizaciones`**. Los módulos existentes son
`citas`, `clientes`, `compras`, `diagnosticos`, `facturas`, `inicio`, `inventario`, `ordenes`, `pagos`,
`permisos`, `reportes`, `roles`, `usuarios`, `vehiculos`, `ventas`. Hay que decidir de una vez —para
#60–#64— si se agregan las claves `cotizaciones/*` o si se reusa otra cosa. Recomendación: agregarlas,
porque el módulo tiene pantalla propia y el `PermisosGuard` es por clave.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/cotizaciones`, el sistema debe listar número, cliente, vehículo, fecha de
   emisión, fecha de vencimiento, total y estado (COT-07, RF-034).
2. Cuando filtra por estado, cliente o rango de fechas, el sistema debe actualizar la lista, con
   ordenamiento y paginación (RF-078).
3. Cuando una cotización está vencida sin resolución, el sistema debe destacarla visualmente en la lista.
4. Cuando abre el detalle, el sistema debe mostrar el desglose completo de servicios, repuestos,
   impuestos, descuentos y totales.
5. Si la consulta falla, el sistema debe mostrar
   `'No se pudieron cargar las cotizaciones, intente nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Cotizaciones_Listar`, `sp_Cotizaciones_Obtener`—,
   versionados en `sql/procedimientos/cotizaciones.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Cotizaciones_Listar`** con los cuatro filtros opcionales y la columna calculada `Vencida`
  (§2.b, §2.c).
- **`GET /cotizaciones`** con los filtros como query params, y `GET /cotizaciones/:id` para el detalle.
- **Front `/cotizaciones`**: `DataTable` con paginación y orden, panel de filtros, fila resaltada para
  las vencidas sin resolver, y los **tres estados de grid** distinguidos —lista vacía, filtros sin
  coincidencias, y carga fallida con botón de reintentar—.
- **Entrada en el menú y en el catálogo de pantallas** (`apps/web/data/pantallas.ts`).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -b $C "$A/cotizaciones" | head -c 600
curl -s -b $C "$A/cotizaciones?estado=2&clienteId=1&desde=2026-08-01&hasta=2026-08-31" | head -c 600

# frontera del último día (§2.b): una cotización emitida hoy a las 18:00
Q "SELECT CotizacionID, FechaEmision FROM Cotizacion WHERE CAST(FechaEmision AS DATE)=CAST(SYSDATETIME() AS DATE)"
curl -s -b $C "$A/cotizaciones?desde=$(date +%F)&hasta=$(date +%F)" | head -c 400   # debe traerla

# criterio 3: vencida sin resolución
Q "UPDATE Cotizacion SET FechaVencimiento=DATEADD(DAY,-2,SYSDATETIME()) WHERE CotizacionID=<id>"
curl -s -b $C "$A/cotizaciones" | python3 -m json.tool | grep -i vencid

# el total de la lista es el de la cabecera, no una suma nueva (§2.a)
Q "SELECT CotizacionID, Subtotal, Impuestos, Descuentos, Total FROM Cotizacion"
```

Y en el navegador: escribir en la caja de búsqueda si se agregó, ordenar por total y por fecha, paginar,
y apagar el API para ver el literal del criterio 5 con su reintento.

Checklist antes de pedir revisión:

- [ ] Las siete columnas del criterio 1
- [ ] Los tres filtros funcionan **combinados**, y el rango incluye el último día completo
- [ ] Ordenamiento y paginación
- [ ] Las vencidas sin resolución se destacan; una vencida **ya resuelta no** se destaca
- [ ] El total mostrado es `Cotizacion.Total`, sin recalcular
- [ ] El detalle muestra servicios, repuestos, impuestos, descuentos y totales
- [ ] Los **tres estados de grid** se distinguen
- [ ] El literal del criterio 5 con botón de reintentar
- [ ] La caja de búsqueda usa el patrón del #42 (si se agregó)
- [ ] Sin permiso, la pantalla no se puede abrir
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **Recalcular los totales en la lista** en vez de leer la cabecera (§2.a): dos pantallas, dos cifras.
2. **El rango de fechas con `<= @Hasta`** se come el último día (§2.b).
3. **"Vencida" es calculada**, y conviene calcularla en SQL con `UsuarioResuelveID IS NULL`, no en el
   navegador (§2.c).
4. **Una vencida ya resuelta no se destaca**: el criterio dice *sin resolución*.
5. **Duplicar `sp_Cotizaciones_Obtener`** si ya existe del #60/#61 (§2.d).
6. **La caja de búsqueda**: patrón del #42, no `globalFilter`.
7. **Los tres estados de grid** no son el mismo mensaje.
8. **No hay permisos de cotizaciones** en el catálogo (§2.e) — novena vez; decidirlo acá.
9. **Los procedimientos se aplican a mano.**
10. **En el PR usar `Closes #64`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos, y con el patrón de listas ya hecho es un tiquete tranquilo. Lo único que pide criterio es
la columna `Vencida` (§2.c) y el filtro por rango bien cerrado en las fronteras.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/64-consultar-cotizaciones
# ... trabajo
git add -A && git commit -m "feat(web): lista y detalle de cotizaciones (#64)"
git push -u origin feat/64-consultar-cotizaciones
```
