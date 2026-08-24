# Arranque — #70 Consumir repuestos y descontar del inventario

> Documento de acción para el tiquete
> [#70 [ORD-07]](https://github.com/joseetg05/taller-mecanico/issues/70).
> Leer antes: `docs/TIQUETE-68.md` (que anota los repuestos **sin** descontarlos) y
> `docs/TIQUETE-53.md` (§2.a: el patrón de transacción con `ROLLBACK` completo).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `ordenes`,
> `inventario`.

---

## 1. Dónde encaja

Es **el primer tiquete que mueve inventario**, y el que decide cómo lo van a mover todos los demás: el
#87 (movimientos), el #88 (ajustes), el #89 (traslados), el #90 (actualización automática), las
compras y las ventas. Lo que se escriba acá se copia después.

Por eso conviene mirar el **#90** antes de empezar: define `sp_ExistenciasProductos_Actualizar` como el
procedimiento único que toca existencias. Si este tiquete escribe su propia versión, van a existir dos
formas de descontar del inventario y se van a desincronizar.

---

## 2. Punto de partida

Medido:

```
ExistenciasProductos        ProductoID, BodegaID, ExistenciaActual decimal      (8 filas)
MovimientosInventario       MovInventarioID, ProductoID, BodegaID, TipoMovInventarioID,
                            Cantidad, FechaHora, UsuarioID, DocumentoReferencia varchar(50) NULL,
                            ExistenciaAnterior NULL, ExistenciaPosterior NULL, Observaciones NULL   (0 filas)
TiposMovimientosInventario  TipoMovInventarioID, Nombre, Estado                 (0 filas ← vacía)
Productos                   …, ExistenciaMinima decimal, ExistenciaMaxima NULL, BodegaID
```

| Criterio | Estado |
|---|---|
| 1 — Descontar y registrar el movimiento en una transacción | **`TiposMovimientosInventario` está vacía** (§2.a) |
| 2 — Rechazar si no alcanza, salvo autorización | Mismo patrón del descuento del #60 (§2.c) |
| 3 — `ROLLBACK` completo | El procedimiento abre la transacción, como el #53 |
| 4 — Literal y existencia actualizada en pantalla | Por construir |
| 5 — Alerta al llegar a la existencia mínima | **No hay tabla de alertas** (§2.d) |
| 6 — Un procedimiento con transacción propia | Por construir; **coordinar con el #90** (§1) |

### a) El catálogo de tipos de movimiento está vacío

`TiposMovimientosInventario` tiene **cero filas**, y este tiquete necesita el tipo
**`'Uso en orden de trabajo'`**. El #87 enumera los **nueve** que el sistema va a usar:

```
Compra · Venta · Uso en orden de trabajo · Devolución de cliente · Devolución a proveedor
Ajuste positivo · Ajuste negativo · Producto dañado · Traslado entre bodegas
```

→ **Sembrá los nueve acá**, idempotente con `NOT EXISTS`, y no sólo el que usás. Es lo que hizo el #65
con los estados de orden y evita que el #87, el #88 y el #89 siembren cada uno los suyos con nombres
distintos —que es el problema real: `'Uso en orden'` y `'Uso en orden de trabajo'` serían dos tipos
para lo mismo—.

**El nombre exacto importa** porque el #92 (kardex) va a filtrar por él.

### b) De qué bodega se descuenta

`ExistenciasProductos` es por **(ProductoID, BodegaID)** y `MovimientosInventario` exige `BodegaID`
`NOT NULL`. Pero **la orden de trabajo no tiene bodega**: `RepuestosXOrdenTrabajo` guarda producto,
cantidad y precio, nada más.

Tres candidatos:

| Candidato | Comentario |
|---|---|
| **`Productos.BodegaID`** | La bodega "propia" del producto. Existe y siempre está |
| La bodega con existencia suficiente | Requiere elegir, y si hay varias hay que decidir un orden |
| Pedirla en la pantalla | Es lo correcto el día que haya varias bodegas activas; hoy hay **una** |

→ **Recomendación: `Productos.BodegaID` por omisión, y el parámetro opcional en el procedimiento**
para el día que la pantalla quiera elegir. Hoy hay **una sola bodega** (medido: `Bodegas` tiene 1
fila), así que cualquier otra cosa es trabajo que no se puede ni probar. Dejalo escrito: el #89
(traslados) es el tiquete donde esto empieza a importar.

### c) La autorización del criterio 2 es la del #60, otra vez

*"salvo autorización expresa de un usuario con el permiso correspondiente"*. Mismo patrón que el
descuento sobre el límite: **el servidor mira los permisos de la sesión** y la bandera **no viaja en el
cuerpo** —si viajara, cualquiera se autorizaría solo—.

El permiso es el mismo que el #68 necesita y que el #93 define. **Si el #68 ya entró, reusá su clave**;
si no, acordá el nombre. Lo que no puede pasar es que haya dos claves distintas para autorizar lo
mismo.

### d) El criterio 5 pide una alerta que todavía no tiene dónde vivir

*"debe generar la alerta correspondiente"* (RF-049, INV-07). Medido: **no hay tabla de alertas**. Lo que
hay es `Notificaciones` y `TiposNotificaciones`, las dos **vacías**, y el módulo de notificaciones es
el **#118/#119**; la alerta de existencia mínima es el **#91**.

→ Dos salidas honestas:

| Salida | Comentario |
|---|---|
| **(a) devolver la señal en la respuesta** | El procedimiento informa que el producto quedó en o bajo el mínimo, y la pantalla lo muestra. **No persiste nada** |
| **(b) esperar al #91** | El criterio 5 queda sin cumplir |

→ **Recomendación: (a)**, y decir en el PR que **la alerta se muestra pero no se persiste** hasta que
exista el #91. Es el mismo tratamiento que el #41 le dio a su criterio 3: cumplir hasta donde el
sistema permite y dejar escrito el resto. Cuando el #91 llegue, el procedimiento ya está devolviendo
el dato que esa alerta necesita.

### e) Qué significa «consumir» y qué pasa si se hace dos veces

El issue no lo define, y es la pregunta que más importa: `RepuestosXOrdenTrabajo` **no tiene una
columna que diga si la línea ya se consumió**.

Sin eso, nada impide consumir la misma orden dos veces y descontar el doble.

| Salida | Qué implica |
|---|---|
| **(a) pedir una columna** (`Consumido bit` o `FechaConsumo`) | Lo correcto. Toca el DDL ajeno |
| **(b) derivarlo de `MovimientosInventario`** | Si ya existe un movimiento con `DocumentoReferencia` = el código de la orden **para ese producto**, ya se consumió |

→ **Recomendación: (b)**, que funciona con el esquema de hoy y además deja el rastro donde se va a
buscar. `DocumentoReferencia` es `varchar(50)`: alcanza de sobra para `ORD-2026-0001`.

**Es la sexta petición de esquema si se prefiere (a)**; están juntas en `docs/GUIA-TECNICA.md` §12.1.

---

## 3. Criterios de aceptación

1. Cuando se confirma el consumo de un repuesto, el sistema debe descontarlo del inventario dentro de
   una transacción y registrar el movimiento con tipo `'Uso en orden de trabajo'`, existencia anterior
   y posterior (ORD-07, RF-038, RF-047, regla de negocio 5).
2. Cuando la existencia disponible es menor a la cantidad a consumir, el sistema no debe permitir la
   operación salvo autorización expresa de un usuario con el permiso correspondiente; sin ella debe
   mostrar `'La existencia disponible es insuficiente.'` (RF-048, INV-09, regla de negocio 20).
3. Cuando el descuento del inventario falla a mitad del proceso, el sistema debe revertir toda la
   operación para que existencias y movimientos no queden desincronizados (RNF-008).
4. Cuando el consumo se registra, el sistema debe mostrar `'Repuestos consumidos correctamente.'` y
   actualizar la existencia visible en pantalla.
5. Cuando el producto queda en o por debajo de su existencia mínima tras el consumo, el sistema debe
   generar la alerta correspondiente (RF-049, INV-07).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_OrdenesTrabajo_ConsumirRepuestos`—, versionados en
   `sql/procedimientos/ordenes.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **La semilla de los nueve tipos de movimiento** (§2.a).
- **`sp_OrdenesTrabajo_ConsumirRepuestos`**: en **una** transacción, por cada línea no consumida —
  valida la existencia, actualiza `ExistenciasProductos`, inserta el movimiento con anterior y
  posterior, y devuelve qué productos quedaron en o bajo el mínimo.
- **`POST /ordenes/:id/consumos`** con `@RequierePermiso('ordenes/registrar')`.
- **Front**: la acción en el detalle, con la existencia visible antes y después, el aviso del criterio
  2 y el del criterio 5.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT Nombre FROM TiposMovimientosInventario ORDER BY TipoMovInventarioID"   # los nueve

# estado antes
Q "SELECT ProductoID, BodegaID, ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=5"

# criterio 1
curl -s -b $C -X POST $A/ordenes/<id>/consumos
Q "SELECT ExistenciaAnterior, ExistenciaPosterior, Cantidad, DocumentoReferencia, UsuarioID
   FROM MovimientosInventario ORDER BY MovInventarioID DESC"
Q "SELECT ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=5"

# §2.e: consumir dos veces no debe descontar dos veces
curl -s -b $C -X POST $A/ordenes/<id>/consumos
Q "SELECT COUNT(*) FROM MovimientosInventario WHERE DocumentoReferencia='ORD-2026-0001'"

# criterio 2: sin existencia suficiente, con y sin el permiso
Q "UPDATE ExistenciasProductos SET ExistenciaActual=1 WHERE ProductoID=5"
curl -s -b $C -X POST $A/ordenes/<otra>/consumos
curl -s -b /tmp/qam.txt -X POST $A/ordenes/<otra>/consumos      # sin permiso: rechazado

# criterio 3: el ROLLBACK. Romper el insert del movimiento y comprobar que la existencia no se movió
Q "EXEC sp_rename 'dbo.TiposMovimientosInventario','TMI_off'"
Q "SELECT ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=5"
curl -s -b $C -X POST $A/ordenes/<otra2>/consumos
Q "SELECT ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=5"   # igual
Q "EXEC sp_rename 'dbo.TMI_off','TiposMovimientosInventario'"

# criterio 5
Q "SELECT ExistenciaMinima FROM Productos WHERE ProductoID=5"
curl -s -b $C $A/ordenes/<id>     # la respuesta trae la señal de mínimo
```

Checklist antes de pedir revisión:

- [ ] Los **nueve** tipos sembrados, con los nombres que el #87 y el #92 van a usar
- [ ] El movimiento guarda **existencia anterior y posterior**, el usuario y el código de la orden
- [ ] La existencia queda **igual a `anterior − cantidad`**, sin diferencias de redondeo
- [ ] **Consumir dos veces no descuenta dos veces** (§2.e)
- [ ] Sin existencia suficiente se rechaza; con el permiso, continúa
- [ ] **`ROLLBACK` verificado**: un fallo después del descuento deja la existencia intacta
- [ ] La señal de existencia mínima viaja en la respuesta, y el PR dice que **no se persiste** (§2.d)
- [ ] La bodega usada quedó decidida y escrita (§2.b)
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **No escribas tu propio descuento**: el #90 define `sp_ExistenciasProductos_Actualizar` como el
   único que toca existencias. Coordinalo o van a existir dos caminos que se desincronizan.
2. **`TiposMovimientosInventario` está vacía** (§2.a), y los nombres tienen que ser los definitivos.
3. **Consumir dos veces** (§2.e): sin marca ni derivación, se descuenta el doble.
4. **La orden no tiene bodega** (§2.b): decidí de dónde sale el repuesto.
5. **La alerta del criterio 5 no tiene tabla** (§2.d): devolvé la señal y decilo en el PR.
6. **La bandera de autorización no viaja en el cuerpo** (§2.c).
7. **`Cantidad` y `ExistenciaActual` son `decimal`**: cuidado con comparar con enteros.
8. **Los procedimientos se aplican a mano.**
9. **En el PR usar `Closes #70`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y es **el tiquete más importante del bloque de órdenes**: fija el patrón de movimientos
de inventario para siete tiquetes más. Vale la pena leer el #87 y el #90 completos antes de escribir la
primera línea.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/70-consumir-repuestos
# ... trabajo
git add -A && git commit -m "feat(api): consumo de repuestos con descuento de inventario (#70)"
git push -u origin feat/70-consumir-repuestos
```
