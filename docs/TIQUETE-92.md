# Arranque — #92 Consultar kardex de movimientos

> Documento de acción para el tiquete
> [#92 [INV-08]](https://github.com/joseetg05/taller-mecanico/issues/92).
> Leer antes: `docs/TIQUETE-87.md` (§2.b: por qué la existencia anterior y posterior están guardadas) y
> `docs/TIQUETE-72.md` (el molde de lista con filtros y rango de fechas).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `inventario`.

---

## 1. Dónde encaja

Es **la pantalla que justifica todo el módulo de inventario**: el #87 guarda `ExistenciaAnterior` y
`ExistenciaPosterior` en cada movimiento precisamente para que exista este kardex. Sin él, esas dos
columnas son datos que nadie mira.

Y es una lista, con el molde del #72 ya resuelto: filtros en el servidor, paginación, rango de fechas
traducido con `AT TIME ZONE`.

---

## 2. Punto de partida

Medido:

```
MovimientosInventario  MovInventarioID, ProductoID, BodegaID, TipoMovInventarioID,
                       Cantidad, FechaHora, UsuarioID, DocumentoReferencia,
                       ExistenciaAnterior, ExistenciaPosterior, Observaciones
```

**Todas las columnas del criterio 1 existen.** Y ya hay un `GET /inventario/movimientos` del #87 con
filtros por producto, bodega, tipo y fechas.

| Criterio | Estado |
|---|---|
| 1 — Los siete datos por movimiento | **Las columnas están**; falta la pantalla por producto |
| 2 — Filtros con paginación | El #87 ya filtra; **la paginación es nueva** (§2.a) |
| 3 — Cuadre con la existencia actual, y **advertir** si no cuadra | Lo interesante del tiquete (§2.b) |
| 4 — Exportar | Por construir; **hay que decidir el formato** (§2.c) |
| 5 — Literal y reintentar | Por construir |
| 6 — `sp_MovimientosInventario_ListarKardex` | Por construir |

### a) La diferencia entre el listado del #87 y el kardex

El del #87 es **el registro de operaciones**: todo, ordenado por fecha descendente. El kardex es
**la vida de un producto**: un solo producto, en orden **cronológico ascendente**, para poder leer la
columna de existencia posterior como un saldo que avanza.

→ No reuses el endpoint del #87: `@ProductoID` obligatorio, orden ascendente y **saldo corrido**. Son
dos lecturas distintas de la misma tabla.

Y la paginación: si se pagina, **la primera página tiene que ser la más antigua**, porque leer un kardex
de atrás para adelante no se puede. Con pocos movimientos no se nota; con dos años sí.

### b) El criterio 3 es un detector de inconsistencias, y es el que vale

*«La existencia posterior del último movimiento debe coincidir con la existencia actual; si no coincide,
el sistema debe advertirlo.»*

Eso es una **auditoría de integridad**, y detecta exactamente lo que el #87 quiso evitar: alguien
escribiendo `ExistenciasProductos` por fuera del procedimiento. Hoy sólo hay un camino
—`sp_MovimientosInventario_Insertar`— y por eso debería cuadrar siempre.

→ Cómo hacerlo bien: la comparación es **por producto y bodega**, no por producto. El movimiento
guarda la existencia de **su** bodega, así que comparar contra la suma de todas da un descuadre falso en
cuanto haya dos bodegas. Ése es el error más probable de este tiquete.

Y la advertencia se muestra **sin bloquear**: es información para quien investiga, no un error de la
consulta.

### c) El criterio 4 dice «exportar» y no dice a qué

→ **CSV**, y por dos razones: es lo que se abre en Excel sin plugins y no necesita librería nueva —el
proyecto no tiene ninguna de PDF ni de XLSX, y meter una acá es una decisión que le corresponde al #109,
que sí necesita PDF—.

Dos cuidados que hacen la diferencia entre un CSV que sirve y uno que no:

- **Que exporte lo filtrado, no la página.** Exportar 20 filas cuando la consulta tiene 800 es una
  trampa silenciosa.
- **Separador y codificación**: `;` y BOM UTF-8, o Excel en español rompe los acentos y mete todo en una
  columna. Es el detalle por el que un export «funciona» en la demo y no en la máquina del contador.

Y el archivo se arma **en el front** con lo que ya trajo la consulta —una llamada más al servidor para
lo mismo se desincroniza—, salvo que la exportación tenga que traer todo sin paginar; en ese caso, un
parámetro `sinPaginar=true` en el mismo endpoint.

---

## 3. Criterios de aceptación

1. Cuando el usuario consulta el kardex de un producto, el sistema debe mostrar cada movimiento con
   fecha, tipo, documento de referencia, usuario, cantidad, existencia anterior y existencia posterior
   (INV-08, RF-050).
2. Cuando filtra por rango de fechas, tipo de movimiento o bodega, el sistema debe actualizar el
   resultado con paginación (RF-078).
3. Cuando se muestra el kardex, la existencia posterior del último movimiento debe coincidir con la
   existencia actual del producto; si no coincide, el sistema debe advertirlo.
4. Cuando el usuario exporta el kardex, el sistema debe permitir descargarlo para respaldo.
5. Si la consulta falla, el sistema debe mostrar `'No se pudo cargar el kardex, intente nuevamente.'` y
   ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_MovimientosInventario_ListarKardex`—, versionados en
   `sql/procedimientos/inventario.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_MovimientosInventario_ListarKardex`** con `@ProductoID` obligatorio, filtros opcionales,
  **orden ascendente** y el cuadre del criterio 3 calculado por bodega (§2.b).
- **`GET /inventario/kardex`** con `inventario/consultar`. Fechas: `aUtc()` al entrar, `enIsoUtc` al
  salir; los bordes del día con `AT TIME ZONE`, como el #72.
- **Front**: `/inventario/kardex` con el selector de producto —obligatorio, la pantalla no tiene sentido
  sin él—, los tres filtros, el aviso de descuadre y el botón de exportar (§2.c).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# armá historia: una compra, un ajuste, un consumo
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":3,"bodegaId":3,"tipoMovimientoId":1,"cantidad":5,"documentoReferencia":"QA92"}'
curl -s -b $C -X POST $A/inventario/ajustes -H 'Content-Type: application/json' \
  -d '{"productoId":3,"bodegaId":3,"cantidad":-2,"motivo":"Conteo"}'

# criterio 1 y §2.a: cronológico ascendente, con el saldo que avanza
curl -s -b $C "$A/inventario/kardex?productoId=3" | python3 -c '
import json,sys
for m in json.load(sys.stdin):
    print(m["fechaHora"], m["tipoMovimiento"], m["cantidad"], m["existenciaAnterior"], "->", m["existenciaPosterior"])'

# criterio 3: cuadra
Q "SELECT ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=3 AND BodegaID=3"

# criterio 3, el caso que importa: descuadrar a mano y ver la advertencia
Q "UPDATE ExistenciasProductos SET ExistenciaActual = ExistenciaActual + 7 WHERE ProductoID=3 AND BodegaID=3"
curl -s -b $C "$A/inventario/kardex?productoId=3" | head -c 300
Q "UPDATE ExistenciasProductos SET ExistenciaActual = ExistenciaActual - 7 WHERE ProductoID=3 AND BodegaID=3"

# §2.b: con dos bodegas el cuadre sigue funcionando
# (crear una bodega, mover 3 unidades y volver a consultar)

# criterio 5
Q "EXEC sp_rename 'dbo.sp_MovimientosInventario_ListarKardex','sp_K_off'"
# abrir la pantalla: literal + Reintentar
Q "EXEC sp_rename 'dbo.sp_K_off','sp_MovimientosInventario_ListarKardex'"

# limpieza
Q "DELETE FROM MovimientosInventario; UPDATE ExistenciasProductos SET ExistenciaActual=10"
```

Checklist antes de pedir revisión:

- [ ] Orden **cronológico ascendente**, y la primera página es la más antigua (§2.a)
- [ ] El cuadre del criterio 3 es **por producto y bodega** (§2.b) — probado con dos bodegas
- [ ] El descuadre **advierte y no bloquea**
- [ ] La exportación baja **lo filtrado**, no la página, con `;` y BOM (§2.c)
- [ ] Sin producto elegido, la pantalla lo pide en vez de listar todo
- [ ] Fechas en UTC real; bordes del día con `AT TIME ZONE`
- [ ] Datos de prueba borrados; `sys.tables` en **76**

---

## 6. Trampas

1. **No reuses el endpoint del #87** (§2.a): son dos lecturas distintas.
2. **El cuadre es por bodega** (§2.b). Contra la suma total, dos bodegas dan un descuadre falso.
3. **La advertencia no bloquea** la consulta.
4. **El CSV exporta lo filtrado** (§2.c), con separador `;` y BOM.
5. **No metas una librería de PDF acá**: esa decisión es del #109.
6. **En el PR usar `Closes #92`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. Lo que rinde es el criterio 3: es la única pantalla del sistema que puede delatar una
existencia escrita por fuera del procedimiento.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/92-kardex-de-movimientos
# ... trabajo
git add -A && git commit -m "feat(inventario): kardex por producto con cuadre de existencias (#92)"
git push -u origin feat/92-kardex-de-movimientos
```
