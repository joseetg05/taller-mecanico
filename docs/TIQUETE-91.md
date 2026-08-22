# Arranque — #91 Alerta de existencia mínima

> Documento de acción para el tiquete
> [#91 [INV-07]](https://github.com/joseetg05/taller-mecanico/issues/91).
> Leer antes: `docs/TIQUETE-90.md` (§2.d: la alerta ya se genera) y `docs/DUDAS-66-90.md` (duda 12).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `inventario`,
> `notificaciones`.

---

## 1. Dónde encaja

**Medio tiquete ya está hecho.** El #90 generó la alerta —criterio 5 de ese tiquete— y este la completa:
el indicador del panel, la lista de productos bajo mínimo y la regla de no duplicar.

Lo que hay hoy, medido y funcionando:

- `sp_MovimientosInventario_Insertar` inserta en `Notificaciones` **sólo al cruzar** el mínimo, una fila
  por usuario con `inventario/consultar`, y **best-effort**: si la alerta falla, el movimiento no se
  cae.
- `TiposNotificaciones` tiene sembrado `'Existencia mínima'`.
- `GET /inventario/alertas` y `PATCH /inventario/alertas/:id/leida` existen.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Notificación a los usuarios con permiso | **Hecho por el #90.** Verificar, no reescribir |
| 2 — Indicador en el panel, con detalle | Por construir (§2.a) |
| 3 — No seguir alertando cuando sube del mínimo | **Hecho**: la alerta es sólo al cruzar |
| 4 — No duplicar si ya hay una sin leer | **Hoy sí duplica** en un caso (§2.b) |
| 5 — La lista con existencia, mínimo, diferencia y **proveedor principal** | `ProductosXProveedores` no dice cuál es el principal (§2.c) |
| 6 — `sp_Productos_ListarBajoMinimo` | Por construir |

### a) El panel principal no tiene indicadores todavía

`/` es la pantalla que dice *«Acá se irán agregando los módulos»*. Este tiquete estrena el primer
indicador, así que **la decisión no es sólo el número: es el molde**. Lo que va a repetirse en el #119 y
en los tableros que vengan.

→ Recomendación: un componente de tarjeta con el conteo, el ícono y la ruta al detalle, en
`apps/web/app/(main)/page.tsx`, alimentado por **un solo endpoint** —`GET /inventario/bajo-minimo`—
que devuelve la lista; el conteo es su largo. Dos llamadas para el mismo dato se desincronizan.

Y que **no bloquee el panel**: si falla, la tarjeta muestra un guion, no un error a pantalla completa.

### b) El criterio 4 y lo que el #90 hace hoy

El #90 alerta **al cruzar**: si el total ya estaba bajo el mínimo, no genera otra. Eso cubre el criterio
4 en el caso normal.

**Falta un caso**: el producto que cruza, sube y vuelve a cruzar mientras la primera alerta sigue **sin
leer**. Ahí hoy se generan dos. El criterio 4 dice que no.

→ Se resuelve con un `NOT EXISTS` en el `INSERT` del #90: no insertar si ya hay una notificación de ese
tipo, para ese producto y ese usuario, **con `NotificacionLeida = 0`**. Es una condición más en el
`WHERE`, no un procedimiento nuevo.

### c) «Proveedor principal» no existe en el esquema

Medido: `ProductosXProveedores(ProductoID, ProveedorID, PrecioCompra)`. **No hay columna de principal,
ni de preferencia, ni fecha de última compra.** Y la tabla está vacía: los proveedores son el #94.

→ Tres salidas: pedir la columna; tomar **el de menor `PrecioCompra`**; o mostrar *todos* los
proveedores del producto.

→ **Recomendación: el de menor precio de compra**, con la etiqueta «proveedor sugerido» en vez de
«principal», y **decirlo en el PR**. Es una regla explicable —a quién le compraría— y no promete un dato
que la base no tiene. Anotar la petición de columna `EsPrincipal bit` para cuando el #95 llegue.

Ojo: con la tabla vacía la columna va a salir vacía hasta que el #94 y el #95 carguen proveedores. Eso
**no es un error** y la pantalla tiene que decir «sin proveedor registrado», no dejar el espacio en
blanco.

---

## 3. Criterios de aceptación

1. Cuando la existencia de un producto queda en o por debajo de su existencia mínima, el sistema debe
   generar una notificación interna dirigida a los usuarios con permiso sobre inventario (INV-07,
   RF-049, RF-067).
2. Cuando el usuario abre el panel principal, el sistema debe mostrar el indicador con la cantidad de
   productos en existencia mínima y permitir abrir el detalle.
3. Cuando la existencia vuelve a superar el mínimo, el sistema no debe seguir generando alertas para ese
   producto.
4. Cuando un mismo producto ya tiene una alerta pendiente sin leer, el sistema no debe duplicarla en
   cada movimiento.
5. Cuando se consulta el listado de productos bajo mínimo, el sistema debe mostrar existencia actual,
   existencia mínima, diferencia y proveedor principal.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Productos_ListarBajoMinimo`—, versionados en
   `sql/procedimientos/inventario.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Productos_ListarBajoMinimo`**: existencia sumada entre bodegas, mínimo, **diferencia calculada**
  y el proveedor sugerido (§2.c). Sólo productos activos: un producto dado de baja no es un faltante.
- **El `NOT EXISTS` del criterio 4** en el `INSERT` del #90 (§2.b).
- **`GET /inventario/bajo-minimo`** con `inventario/consultar`.
- **Front**: la tarjeta del panel (§2.a) y la pantalla de detalle, ordenada por diferencia descendente
  —lo más grave primero, que es lo que se compra antes—.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# el estado de partida: ocho productos con 10 unidades y mínimo 2
Q "SELECT p.ProductoID, p.Nombre, p.ExistenciaMinima,
          (SELECT SUM(e.ExistenciaActual) FROM ExistenciasProductos e WHERE e.ProductoID = p.ProductoID) AS total
   FROM Productos p"

# criterio 1 y 3: cruzar el mínimo genera; volver a bajar sin cruzar, no
Q "UPDATE Productos SET ExistenciaMinima = 9 WHERE ProductoID = 3"
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":3,"bodegaId":3,"tipoMovimientoId":2,"cantidad":1}'
Q "SELECT COUNT(*) FROM Notificaciones"                       # tres (una por usuario)
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":3,"bodegaId":3,"tipoMovimientoId":2,"cantidad":1}'
Q "SELECT COUNT(*) FROM Notificaciones"                       # siguen tres

# criterio 4: subir por encima y volver a cruzar, con la primera SIN LEER
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":3,"bodegaId":3,"tipoMovimientoId":1,"cantidad":5}'
curl -s -b $C -X POST $A/inventario/movimientos -H 'Content-Type: application/json' \
  -d '{"productoId":3,"bodegaId":3,"tipoMovimientoId":2,"cantidad":5}'
Q "SELECT COUNT(*) FROM Notificaciones"                       # **siguen tres**

# criterio 5
curl -s -b $C $A/inventario/bajo-minimo | python3 -m json.tool

# criterio 2, en el navegador: la tarjeta del panel con el conteo y su detalle
```

Checklist antes de pedir revisión:

- [ ] El indicador **no rompe el panel** si el endpoint falla (§2.a)
- [ ] Un solo endpoint alimenta el conteo y el detalle
- [ ] El criterio 4 verificado con el caso de **subir y volver a cruzar** (§2.b)
- [ ] El proveedor se llama **sugerido** y la pantalla dice «sin proveedor registrado» cuando no hay
      (§2.c)
- [ ] La diferencia sale **calculada** por el procedimiento, no por el front
- [ ] Sólo productos activos
- [ ] Notificaciones y existencias **restauradas**; `sys.tables` en **76**

---

## 6. Trampas

1. **Medio tiquete ya está hecho** (§1): verificá el #90 antes de reescribirlo.
2. **El criterio 4 tiene un caso abierto** (§2.b): subir y volver a cruzar.
3. **«Proveedor principal» no existe** (§2.c): sugerido, y anotá la petición.
4. **La tabla de proveedores está vacía** hasta el #94: la columna vacía no es un error.
5. **Este tiquete estrena el panel**: lo que se decida acá se repite en el #119.
6. **En el PR usar `Closes #91`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos en el tablero, pero **menos trabajo del que parece**: la generación ya existe. Lo nuevo es
la lista, el indicador y una condición en el `INSERT`.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/91-alerta-de-existencia-minima
# ... trabajo
git add -A && git commit -m "feat(inventario): indicador y detalle de existencias bajo minimo (#91)"
git push -u origin feat/91-alerta-de-existencia-minima
```
