# Arranque — #105 Consultar ventas

> Documento de acción para el tiquete
> [#105 [VTA-07]](https://github.com/joseetg05/taller-mecanico/issues/105).
> Leer antes: `docs/TIQUETE-100.md` (consultar compras: es el mismo molde, ya medido) y
> `docs/GUIA-TECNICA.md` §11.1 (el filtro global de PrimeReact) y §12 (`FOR JSON PATH`).
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `ventas`.

---

## 1. Dónde encaja

Cierra el bloque de ventas. Sólo lectura — pero **un criterio pide un dato que no tiene columna**.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Listar siete columnas | Todas salen de `Ventas` + tres `JOIN` |
| 2 — Filtros, orden y paginación | Molde del #100; la paginación va en SQL (§2.b) |
| 3 — El precio **de ese momento** | Ya congelado por el #101; acá sólo se lee (§2.c) |
| 4 — Anulada diferenciada **y con su motivo** | **El motivo está en `Bitacoras`** (§2.a) |
| 5 — Literal de error y reintentar | Front |
| 6 — `sp_Ventas_Listar`, `sp_Ventas_Obtener` | En `ventas.sql`; sin escrituras |

### a) El motivo de anulación no está en `Ventas`

Medido: `Ventas` **no tiene `MotivoAnulacion`**. El #104 lo escribe en `Bitacoras` porque no hay otro
lugar (ver #104 §2.b).

→ Este criterio se cumple leyendo `Bitacoras` — con dos incomodidades honestas que conviene decir en el
PR:

- Hay que filtrar por entidad e identificador, y `Bitacoras.Descripcion` es **texto libre de 300
  caracteres**: se muestra la descripción completa, no un motivo limpio. Es la misma limitación que el #96
  documentó al no poder derivar «vencida» de un texto libre.
- Si alguien anuló antes de que el #104 existiera, no hay fila. → Mostrar la venta como anulada **sin**
  motivo, no un error.

**No inventes una tabla ni una columna.** Lo correcto es esto más la petición anotada (la misma tres
columnas que pide el #104).

### b) La paginación se hace en SQL, no en el navegador

Repetido del #100 porque es el defecto que más se cuela: `sp_Ventas_Listar` recibe `@Pagina` y
`@TamanoPagina` y devuelve `OFFSET … FETCH` **más el total**, no la tabla completa para que el `DataTable`
la recorte. La lista de ventas crece todos los días; es la tabla que va a crecer más rápido de todo el
sistema.

Y los filtros van **como parámetros del procedimiento**, no filtrando en memoria: vendedor, cliente,
estado y rango de fechas.

Las fechas: `Ventas.FechaHora` está en UTC y el usuario piensa en día del taller. Usá
`AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time'` para los límites del rango —el patrón ya
está en el proyecto— y `enIsoUtc` (`apps/api/src/common/fechas.ts`) al serializar, porque `FOR JSON PATH`
emite datetimes sin zona y el navegador los lee como locales.

### c) El criterio 3 no requiere trabajo nuevo — pero sí verificarlo

`DetallesVentas.PrecioUnitario` ya guarda el precio aplicado (#101 criterio 5). Acá el riesgo es el
contrario: **que el detalle haga `JOIN` a `Productos` y muestre `PrecioVenta` de hoy**. Es exactamente el
error que el #98 §2.d advierte para el costo de referencia.

→ El precio sale de `DetallesVentas`; de `Productos` sólo el nombre y el código. Verificalo cambiando el
precio del catálogo y recargando el detalle: **el detalle no debe moverse**.

Y el descuento por línea: `DetallesVentas.Descuentos` existe (a diferencia de las órdenes) → mostralo.

### d) Detalles del front que ya costaron defectos

- **Filtro global**: `filters` + `global` + `useMemo`, nunca `globalFilter` (guía §11.1).
- **Los ids vienen del servidor** (§11.5): el estado y la forma de pago se pintan con lo que manda la API,
  sin listas de ids en `apps/web/data/`. El #101 borró los ids del front de `ESTADOS_DE_ORDEN` por esto
  mismo.
- **La fila anulada diferenciada** (criterio 4): `rowClassName` + un `Tag`, no sólo un color de texto — que
  no distingue nada si el usuario filtra por estado.
- **El mock de `services/local/` puede ser más pobre, nunca más permisivo**: si la API pagina, el mock
  pagina.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/ventas`, el sistema debe listar número, fecha, cliente, vendedor, total,
   forma de pago y estado (VTA-07, RF-057).
2. Cuando filtra por vendedor, cliente, estado o rango de fechas, el sistema debe actualizar la lista con
   ordenamiento y paginación (RF-078).
3. Cuando abre el detalle, el sistema debe mostrar los productos vendidos con el precio aplicado en ese
   momento, aunque hoy sea otro (RF-076).
4. Cuando una venta está anulada, el sistema debe mostrarla claramente diferenciada y con su motivo de
   anulación.
5. Si la consulta falla, el sistema debe mostrar `'No se pudieron cargar las ventas, intente nuevamente.'`
   y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Ventas_Listar`, `sp_Ventas_Obtener`—, versionados en
   `sql/procedimientos/ventas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Ventas_Listar`**: filtros como parámetros, `OFFSET/FETCH`, total, orden configurable.
- **`sp_Ventas_Obtener`**: cabecera + líneas con `FOR JSON PATH` (`?? null` en la API para las claves que
  el JSON omite) + el motivo de anulación desde `Bitacoras` (§2.a).
- **`GET /ventas` y `GET /ventas/:id`** con `ventas/consultar` (`PermisoID` 36, ya sembrado — verificá
  `PermisosXRoles`).
- **Front**: `/ventas` con la tabla, los cuatro filtros, el detalle y el estado de error con botón de
  reintento (criterio 5).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT r.Nombre FROM PermisosXRoles pr JOIN Roles r ON r.RolID=pr.RolID WHERE pr.PermisoID=36"

# criterio 1
curl -s -b $C "$A/ventas?pagina=1&tamano=10" | python3 -m json.tool | head -50

# criterio 2: la paginación es del servidor
curl -s -b $C "$A/ventas?pagina=1&tamano=1" | python3 -c 'import sys,json; d=json.load(sys.stdin); print(len(d["datos"]), d.get("total"))'
curl -s -b $C "$A/ventas?vendedorId=2003"
curl -s -b $C "$A/ventas?desde=2026-08-01&hasta=2026-08-31"
curl -s -b $C "$A/ventas?estado=Anulada"

# criterio 3: el precio no se mueve
curl -s -b $C $A/ventas/1 | python3 -m json.tool | grep -i precio
Q "UPDATE Productos SET PrecioVenta = 99999 WHERE ProductoID = 3"
curl -s -b $C $A/ventas/1 | python3 -m json.tool | grep -i precio   # **igual**
Q "UPDATE Productos SET PrecioVenta = 8500 WHERE ProductoID = 3"

# criterio 4
curl -s -b $C $A/ventas/1 | python3 -m json.tool | grep -i motivo

# fechas: el rango es por día del taller, no UTC
Q "SELECT CodigoVenta, FechaHora,
      FechaHora AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time' AS Local FROM Ventas"

# criterio 5
Q "EXEC sp_rename 'dbo.Ventas','V_off'"
curl -s -b $C "$A/ventas" -o /dev/null -w '%{http_code}\n'    # y la pantalla muestra el literal
Q "EXEC sp_rename 'dbo.V_off','Ventas'"
```

Checklist antes de pedir revisión:

- [ ] **La paginación y los filtros ocurren en SQL** (§2.b), verificado con `tamano=1`
- [ ] El rango de fechas usa el **día del taller**, no UTC
- [ ] El detalle muestra **el precio de la venta**, verificado cambiando el catálogo (§2.c)
- [ ] El descuento por línea se muestra
- [ ] El motivo de anulación sale de `Bitacoras`, y la limitación está **dicha en el PR** (§2.a)
- [ ] Una venta anulada **sin** fila de bitácora no rompe la pantalla
- [ ] Filtro global con `filters` + `useMemo`; **ningún id de estado en el front** (§2.d)
- [ ] La fila anulada se distingue con `Tag`, no sólo color
- [ ] El literal del criterio 5 se ve en pantalla, con reintento
- [ ] Cero escrituras: `sp_Ventas_Listar`/`_Obtener` sólo leen

---

## 6. Trampas

1. **El motivo de anulación no tiene columna** (§2.a): sale de la bitácora, con su limitación dicha.
2. **Paginar en el navegador** (§2.b): es la tabla que más va a crecer.
3. **`JOIN` a `Productos` por el precio** (§2.c): muestra el precio de hoy, no el de la venta.
4. **`FOR JSON PATH`**: omite claves nulas y emite datetimes sin zona.
5. **Ids del front** (guía §11.5).
6. **El mock nunca más permisivo que la API.**
7. **En el PR usar `Closes #105`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos. Es el #100 con otra tabla; lo único nuevo es §2.a.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/105-consultar-ventas
# ... trabajo
git add -A && git commit -m "feat(ventas): consulta y detalle de ventas (#105)"
git push -u origin feat/105-consultar-ventas
```
