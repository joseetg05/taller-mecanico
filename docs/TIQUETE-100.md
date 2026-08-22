# Arranque — #100 Consultar compras

> Documento de acción para el tiquete
> [#100 [CMP-05]](https://github.com/joseetg05/taller-mecanico/issues/100).
> Leer antes: `docs/TIQUETE-72.md` (la lista con filtros, marca calculada y paginación) y
> `docs/TIQUETE-96.md` (§2.b: por qué el `JOIN` al estado va con `LEFT`).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `compras`.

---

## 1. Dónde encaja

Cierra el módulo de compras: la lista y el detalle. El molde del #72 aplica casi entero —filtros en el
servidor, paginación, rango de fechas con `AT TIME ZONE`, marca calculada—, así que lo que rinde es lo
que se aparta del molde.

Va **después del #97** (necesita compras) y conviene después del #98 y el #99, para que los estados y los
pagos existan.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Siete columnas | **Todas están en `Compras`**, más el nombre del proveedor por `JOIN` |
| 2 — Filtros con paginación | Molde del #72 |
| 3 — Detalle con líneas **y pagos** | Dos listas anidadas (§2.a) |
| 4 — Destacar el saldo pendiente | `SaldoPendiente` es columna: sin cálculo (§2.b) |
| 5 — Literal y reintentar | Por construir |
| 6 — `_Listar` y `_Obtener` | `_Obtener` **delega**, como el #72 |

### a) El detalle son tres cosas, y una llamada

El criterio 3 pide el desglose de productos **y los pagos registrados**. Con `FOR JSON PATH` van las dos
listas en la misma respuesta, como el #65 hizo con servicios, repuestos e historial.

Dos recordatorios de esa experiencia, que costaron defectos:

- **`FOR JSON PATH` omite las claves nulas**: cada campo opcional necesita su `?? null` en el mapeo, o el
  front recibe un objeto sin la propiedad (§11.2 de la guía).
- **Las fechas de `FOR JSON` vienen sin zona**: `enIsoUtc` en la salida. Es el defecto de las seis horas
  que apareció en siete servicios.

Y el total pagado: **que lo sume el procedimiento**. `Total − SaldoPendiente` es lo mismo y ya está
calculado, pero mostrar la suma de `PagosCompras` al lado permite ver si cuadran — y si no cuadran, hay
un problema que alguien querrá ver. Es el mismo espíritu del criterio 3 del #92.

### b) El criterio 4 es más simple de lo que parece — y por eso hay que resistir la tentación

«Destacar el saldo pendiente» es `SaldoPendiente > 0`: una columna que ya existe. **No lo confundas con
«vencida»**, que es el criterio 4 del #96 y ése sí necesita una columna que no existe.

→ Un `Tag` en la fila y, como el #72, **la bandera la calcula la base** (`TieneSaldo`) para que la lista y
cualquier filtro futuro usen la misma definición.

Y una compra **anulada** con saldo no debería destacarse: nadie va a pagarla. El filtro de la marca
excluye las anuladas —igual que el #72 excluye los cuatro estados cerrados del cálculo de «atrasada»—.

### c) Los estados están vacíos hasta que el #97 los siembre

Si esta pantalla se hace antes que el #97, la columna de estado sale vacía. Y el `JOIN`: **`LEFT`**, por
lo que explica el #96 §2.b — con `INNER`, una compra sin estado desaparece de la lista, y en una pantalla
de plata eso es lo peor que puede pasar.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/compras`, el sistema debe listar número, proveedor, número de factura del
   proveedor, fecha, total, saldo pendiente y estado (CMP-05, RF-054).
2. Cuando filtra por proveedor, estado o rango de fechas, el sistema debe actualizar la lista con
   ordenamiento y paginación (RF-078).
3. Cuando abre el detalle, el sistema debe mostrar el desglose de productos, cantidades, costos,
   impuestos, descuentos y los pagos registrados.
4. Cuando una compra tiene saldo pendiente, el sistema debe destacarlo en la lista.
5. Si la consulta falla, el sistema debe mostrar
   `'No se pudieron cargar las compras, intente nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Compras_Listar`, `sp_Compras_Obtener`—, versionados en
   `sql/procedimientos/compras.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Compras_Listar`** con `@CompraID` opcional —así `_Obtener` delega—, filtros por proveedor, estado
  y rango, `LEFT JOIN` al estado (§2.c), la bandera `TieneSaldo` (§2.b) y las dos listas anidadas con
  `FOR JSON PATH` (§2.a).
- **`GET /compras`** y **`GET /compras/:id`** con `compras/consultar`, que **ya existe** en el catálogo.
- **Front**: `/compras` con la grilla, los tres filtros, el `Tag` de saldo y el diálogo de detalle con las
  dos tablas. Buscador con el patrón del #42; banner de fallo con `Reintentar`.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1
curl -s -b $C $A/compras | python3 -c '
import json,sys
d=json.load(sys.stdin)
print(list(d[0].keys()))
print([(c["codigo"],c["proveedor"],c["total"],c["saldoPendiente"],c["estado"],c["tieneSaldo"]) for c in d])'

# criterio 2
for f in "proveedorId=1" "estadoCompraId=1" "desde=2026-08-01&hasta=2026-08-31"; do
  printf "%-34s " "$f"; curl -s -b $C "$A/compras?$f" | python3 -c 'import json,sys;print(len(json.load(sys.stdin)))'
done

# criterio 3: líneas y pagos en una sola llamada, con las fechas en UTC
curl -s -b $C $A/compras/1 | python3 -c '
import json,sys
d=json.load(sys.stdin)
print("lineas:",[(l["nombre"],l["cantidad"],l["costoUnitario"]) for l in d["lineas"]])
print("pagos:",[(p["monto"],p["formaPago"],p["fechaHora"]) for p in d["pagos"]])
print("total pagado:",d["totalPagado"],"| saldo:",d["saldoPendiente"])'
Q "SELECT TOP 2 CONVERT(VARCHAR, FechaHora, 120) FROM PagosCompras ORDER BY PagoCompraID DESC"

# criterio 4 y §2.b: una anulada con saldo **no** se destaca
Q "UPDATE Compras SET EstadoCompraID = (SELECT EstadoCompraID FROM EstadosCompras WHERE Nombre='Anulada') WHERE CompraID=2"
curl -s -b $C $A/compras | python3 -c 'import json,sys;print([(c["codigo"],c["estado"],c["tieneSaldo"]) for c in json.load(sys.stdin)])'

# §2.c: una compra con estado inexistente no desaparece
Q "UPDATE Compras SET EstadoCompraID = 99999 WHERE CompraID=3"
curl -s -b $C $A/compras | python3 -c 'import json,sys;print("filas:",len(json.load(sys.stdin)))'

# criterio 5
Q "EXEC sp_rename 'dbo.sp_Compras_Listar','sp_CL_off'"
# abrir /compras: literal + Reintentar
Q "EXEC sp_rename 'dbo.sp_CL_off','sp_Compras_Listar'"
```

Checklist antes de pedir revisión:

- [ ] Las siete columnas, con el proveedor por `JOIN`
- [ ] `_Obtener` **delega** en `_Listar`
- [ ] Detalle con líneas **y pagos** en una llamada, con `?? null` y `enIsoUtc` (§2.a)
- [ ] El total pagado sale del procedimiento y **cuadra** con el saldo
- [ ] La marca de saldo la calcula la base y **excluye las anuladas** (§2.b)
- [ ] `LEFT JOIN` al estado (§2.c)
- [ ] Buscador con el patrón del #42; los tres estados de grilla distinguidos
- [ ] Datos de prueba restaurados; `sys.tables` en **76**

---

## 6. Trampas

1. **Saldo pendiente ≠ vencida** (§2.b): lo segundo es el #96 y necesita esquema nuevo.
2. **Una anulada con saldo no se destaca** (§2.b).
3. **`LEFT JOIN` al estado** (§2.c): con `INNER` desaparecen filas.
4. **`FOR JSON` omite nulos y no lleva zona** (§2.a): `?? null` y `enIsoUtc`.
5. **El buscador**: patrón del #42, no `globalFilter`.
6. **En el PR usar `Closes #100`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y el más previsible de compras: el molde está. Conviene hacerlo **al final del bloque**,
cuando ya hay compras confirmadas, anuladas y con pagos para ver la pantalla con datos reales.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/100-consultar-compras
# ... trabajo
git add -A && git commit -m "feat(compras): lista y detalle de compras (#100)"
git push -u origin feat/100-consultar-compras
```
