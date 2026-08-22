# Arranque — #110 Consultar facturas

> Documento de acción para el tiquete
> [#110 [FAC-05]](https://github.com/joseetg05/taller-mecanico/issues/110).
> Leer antes: `docs/TIQUETE-105.md` (consultar ventas: mismo molde) y `docs/TIQUETE-96.md`
> (§2.a: por qué «vencida» no se puede calcular — acá pasa lo mismo).
> Estimación del tablero: 3 puntos, prioridad alta, labels `frontend`, `facturacion`.

---

## 1. Dónde encaja

Cierra el bloque de facturación y es la pantalla que el negocio va a usar todos los días para saber qué
está cobrado. Sólo lectura, con **un criterio que el esquema no permite cumplir**.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Siete columnas, incluido **origen** | El origen se deriva de dos FK (§2.a) |
| 2 — Filtros, orden, paginación | En SQL, no en el navegador (§2.d) |
| 3 — Con saldo destacada; **si además está vencida, diferenciada** | **No hay fecha de vencimiento** (§2.b) |
| 4 — Detalle con desglose **y los pagos aplicados** | `PagosFacturas` tiene todo lo necesario (§2.c) |
| 5 — Literal de error + reintentar | Front |
| 6 — `sp_Facturas_Listar` | En `facturas.sql`; sin escrituras |

### a) El «origen» es una columna calculada

`Facturas` tiene `OrdenTrabajoID` y `VentaID`, ambas nullable (#106 §2.a). El origen del criterio 1 sale
de ahí:

| `OrdenTrabajoID` | `VentaID` | Origen |
|---|---|---|
| lleno | null | `Orden <código>` |
| null | lleno | `Venta <código>` |
| null | null | `Servicios independientes` |
| ambos | | `Orden y venta` |

Devolvé **el código, no el id** —el usuario no reconoce un `int`— y devolvé también los ids para que la fila
pueda enlazar a la orden o a la venta. Si el #106 permitió la combinación, el cuarto caso existe: no lo
dejes cayendo en `null`.

### b) «Vencida» no se puede calcular: el criterio 3 se cumple a medias

Medido: `Facturas` **no tiene `FechaVencimiento`** ni plazo de crédito. Y el cliente tampoco tiene términos
de pago.

Es exactamente el hallazgo del #96 §2.a con las compras: ahí el vencimiento tampoco era derivable porque
`CondicionesPago` es texto libre.

→ Salidas:

1. **Pedir `Facturas.FechaVencimiento datetime2 NULL`.** Es una columna, es la petición correcta, y es la
   hermana de la que el #96 ya pidió para `Compras`. Si se concede una, se conceden las dos.
2. **Mientras no exista**: implementar «con saldo pendiente **destacada**» —que sí se puede— y **no**
   inventar un vencimiento a partir de `FechaHora` más N días fijos. Un vencimiento inventado es peor que
   ninguno: el usuario le va a creer.

→ **Recomendación: (1) pedida, (2) implementado**, y la mitad faltante **dicha en el PR y en el tiquete**,
no escondida. Es media línea del criterio 3; el resto se cumple.

### c) El criterio 4 y los pagos

`PagosFacturas` tiene `Monto`, `FormaPagoID`, `NumeroReferencia`, `FechaHora`, `UsuarioRecibeID`,
`Observaciones` → el criterio 4 («pagos aplicados con su forma de pago») se cumple completo.

Dos cosas:

- **`FormasPago` está vacía hoy** (la siembra el #97 o el #101). Un `JOIN` interno haría desaparecer los
  pagos; usá `LEFT JOIN`. Es el mismo cuidado que el #96 §2.b documentó para el estado.
- **La suma de los pagos debe cuadrar con `Total - SaldoPendiente`.** Es la mejor verificación cruzada del
  #107 que existe: si no cuadra, el bug está allá, no acá. Ponelo en el checklist y corré la consulta.

### d) Paginación y fechas: lo de siempre, y por qué importa acá

`sp_Facturas_Listar` recibe `@Pagina`/`@TamanoPagina`, devuelve `OFFSET … FETCH` **y el total**, y filtra por
estado, cliente y rango de fechas **como parámetros**. Junto con ventas, es la tabla que más va a crecer.

Fechas: `FechaHora` en UTC, el usuario piensa en día del taller →
`AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time'` para los límites, y `enIsoUtc`
(`apps/api/src/common/fechas.ts`) al serializar.

Y del front, lo que ya costó defectos: `filters` + `global` + `useMemo`, nunca `globalFilter` (guía §11.1);
**ningún id de estado en `apps/web/data/`** (§11.5): los estados vienen del servidor; el mock puede ser más
pobre pero **nunca más permisivo**.

Para el criterio 3, `rowClassName` + `Tag` —no sólo color de texto, que no se distingue si el usuario
filtra por estado—.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/facturas`, el sistema debe listar número, fecha, cliente, origen (orden o
   venta), total, saldo pendiente y estado (FAC-05, RF-060).
2. Cuando filtra por estado, cliente o rango de fechas, el sistema debe actualizar la lista con
   ordenamiento y paginación (RF-078).
3. Cuando una factura tiene saldo pendiente, el sistema debe destacarla; si además está vencida, debe
   diferenciarla del resto.
4. Cuando abre el detalle, el sistema debe mostrar el desglose completo y los pagos aplicados con su forma
   de pago.
5. Si la consulta falla, el sistema debe mostrar `'No se pudieron cargar las facturas, intente
   nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Facturas_Listar`—, versionados en
   `sql/procedimientos/facturas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Facturas_Listar`**: filtros como parámetros, `OFFSET/FETCH`, total, origen calculado (§2.a).
- **`sp_Facturas_Obtener`** para el criterio 4 —si el #106 o el #109 no dejaron uno reutilizable; **no
  dupliques**: si `sp_Facturas_ObtenerParaImpresion` ya devuelve el desglose, extendelo o reusalo—.
- **`GET /facturas` y `GET /facturas/:id`** con `facturas/consultar` (`PermisoID` 40; verificá
  `PermisosXRoles`).
- **Front**: `/facturas` con la tabla, los tres filtros, el destaque de saldo, el detalle con los pagos y el
  estado de error con reintento.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT r.Nombre FROM PermisosXRoles pr JOIN Roles r ON r.RolID=pr.RolID WHERE pr.PermisoID=40"
Q "SELECT name FROM sys.columns WHERE object_id=OBJECT_ID('Facturas')"    # ¿ya hay FechaVencimiento?

# criterio 1: el origen en los tres (o cuatro) casos
curl -s -b $C "$A/facturas?pagina=1&tamano=10" | python3 -m json.tool | head -60

# criterio 2: la paginación es del servidor
curl -s -b $C "$A/facturas?pagina=1&tamano=1" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(len(d["datos"]),d.get("total"))'
curl -s -b $C "$A/facturas?estado=Pendiente"
curl -s -b $C "$A/facturas?clienteId=2"
curl -s -b $C "$A/facturas?desde=2026-08-01&hasta=2026-08-31"

# criterio 4, y el cuadre contra el #107
curl -s -b $C $A/facturas/1 | python3 -m json.tool | head -60
Q "SELECT f.FacturaID, f.Total, f.SaldoPendiente, ISNULL(SUM(p.Monto),0) AS Pagado,
      f.Total - ISNULL(SUM(p.Monto),0) AS SaldoCalculado
   FROM Facturas f LEFT JOIN PagosFacturas p ON p.FacturaID = f.FacturaID
   GROUP BY f.FacturaID, f.Total, f.SaldoPendiente"
# SaldoPendiente **debe** igualar SaldoCalculado (o 0 si está Pagada)

# §2.c: con FormasPago vacía los pagos no deben desaparecer
Q "SELECT COUNT(*) FROM FormasPago"
curl -s -b $C $A/facturas/1 | python3 -m json.tool | grep -ci pago

# fechas por día del taller
Q "SELECT CodigoFactura, FechaHora,
      FechaHora AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time' AS Local FROM Facturas"

# criterio 5
Q "EXEC sp_rename 'dbo.Facturas','F_off'"
curl -s -b $C "$A/facturas" -o /dev/null -w '%{http_code}\n'    # y la pantalla muestra el literal
Q "EXEC sp_rename 'dbo.F_off','Facturas'"
```

Checklist antes de pedir revisión:

- [ ] El origen sale bien en **los cuatro** casos, con código y con ids para enlazar (§2.a)
- [ ] «Vencida» **no se inventa**; la petición de `FechaVencimiento` está anotada y la mitad faltante
      **dicha en el PR** (§2.b)
- [ ] El destaque de saldo pendiente funciona con `Tag`, no sólo color
- [ ] Los pagos se muestran con **`LEFT JOIN`** a `FormasPago` (§2.c)
- [ ] **El cuadre `SaldoPendiente = Total - SUM(pagos)` da exacto** (§2.c)
- [ ] Paginación y filtros **en SQL**, probado con `tamano=1` (§2.d)
- [ ] El rango de fechas es por **día del taller**
- [ ] Filtro global con `filters` + `useMemo`; ningún id de estado en el front
- [ ] `sp_Facturas_Obtener` **no se duplica** con el del #109
- [ ] El literal del criterio 5 se ve, con reintento
- [ ] Cero escrituras

---

## 6. Trampas

1. **No hay fecha de vencimiento** (§2.b): media línea del criterio 3 no se puede cumplir. Decilo, no lo
   inventes.
2. **`FormasPago` vacía + `JOIN` interno** hace desaparecer los pagos (§2.c).
3. **Paginar en el navegador** (§2.d).
4. **Duplicar el procedimiento de detalle** con el #109.
5. **Ids del front** (guía §11.5) y **filtro global** (§11.1).
6. **El cuadre del saldo es la prueba del #107**: si no da, el bug es de allá.
7. **En el PR usar `Closes #110`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos. Es el #105 con otra tabla más el cuadre de pagos.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/110-consultar-facturas
# ... trabajo
git add -A && git commit -m "feat(facturacion): consulta y detalle de facturas (#110)"
git push -u origin feat/110-consultar-facturas
```
