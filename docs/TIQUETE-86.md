# Arranque — #86 Administrar bodegas

> Documento de acción para el tiquete
> [#86 [INV-01]](https://github.com/joseetg05/taller-mecanico/issues/86).
> Leer antes: `docs/TIQUETE-40.md` (el molde de catálogo con estado y validación de dependencias) y
> `docs/TIQUETE-38.md` (por qué acá se desactiva en vez de borrar).
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `backend`, `inventario`.

---

## 1. Dónde encaja

**Es el primer tiquete del módulo de inventario**, y el más simple: un catálogo. Pero es el que abre el
módulo, así que acá se deciden cosas que los cuatro siguientes (#87, #88, #89, #90) van a heredar: el
archivo `inventario.sql`, el rango de códigos de error, las claves de permiso y la ruta del menú.

Hacelo primero.

---

## 2. Punto de partida

Medido:

```
Bodegas(BodegaID, Nombre varchar(100), Ubicacion varchar(175) NULL, Estado bit)   — 1 fila
ExistenciasProductos(ProductoID, BodegaID, ExistenciaActual decimal)              — 8 filas
MovimientosInventario                                                             — 0 filas
Productos.BodegaID  ← ojo con esto (§2.d)
```

| Criterio | Estado |
|---|---|
| 1 — Nombre, **descripción**, ubicación y estado | **`Descripcion` no existe** (§2.a) |
| 2 — Nombre obligatorio | Por construir |
| 3 — No desactivar con existencias, e indicar cuántos | `ExistenciasProductos` lo permite (§2.b) |
| 4 — No eliminar con movimientos | **El criterio 6 no lista un `_Eliminar`** (§2.c) |
| 5 — Literal de éxito | Por construir |
| 6 — Cuatro procedimientos | `inventario.sql` es un **archivo nuevo** |

### a) La descripción que el criterio 1 pide no existe

`Bodegas` tiene **cuatro** columnas y el criterio pide **cuatro datos**, pero no son los mismos:
`Descripcion` no está, y `Ubicacion varchar(175)` sí.

→ Dos salidas: pedir la columna, o **usar `Ubicacion` para las dos cosas** (que es lo que probablemente
pensó quien diseñó la tabla: la «descripción» de una bodega **es** dónde está).

→ **Recomendación: pedí `Descripcion varchar(300) NULL`** —es una columna trivial y el criterio la
nombra aparte de la ubicación— **y no bloquees**: implementá con los tres campos que existen, dejá el
`TODO` con el número de la petición y **decilo en el PR**. Que el formulario no muestre un campo que no
se guarda: es peor que no tenerlo.

### b) La desactivación tiene que contar productos, no filas

El criterio 3 pide el literal **y** *"indicar cuántos productos"*. Ojo con el detalle: `ExistenciasProductos`
puede tener filas **en cero** —un producto que estuvo y ya no—, así que lo que hay que contar es

```sql
SELECT COUNT(*) FROM ExistenciasProductos WHERE BodegaID = @BodegaID AND ExistenciaActual > 0
```

Si contás todas las filas, una bodega vacía va a quedar imposible de desactivar sin razón.

El mensaje: el literal es fijo, y el número va **aparte** —en el detalle de la respuesta o en una segunda
línea del `toast`—, no dentro del literal. Es lo mismo que el #38 hizo con los vehículos del cliente.

### c) El criterio 4 pide un borrado que el criterio 6 no incluye

El criterio 4 habla de **eliminar** una bodega, pero el criterio 6 lista `_Insertar`, `_Actualizar`,
`_CambiarEstado` y `_Listar`: **no hay `sp_Bodegas_Eliminar`**.

→ Es la misma tensión que el #38 y el #40 resolvieron: **el proyecto no borra catálogos, los desactiva**.
Y acá hay un argumento fuerte: si una bodega tiene movimientos históricos, borrarla rompería la
trazabilidad que el #87 existe para dar.

→ **Recomendación: no implementes el borrado.** Cumplí el criterio 4 **dejando la acción fuera** y
explicando en la pantalla que las bodegas se desactivan. Y si el revisor lo pide, el `DELETE` que
devuelve el literal del criterio 4 **siempre** es una forma barata de cumplirlo literalmente — pero es
peor producto. **Decí en el PR qué hiciste y por qué.**

### d) Hay dos lugares que dicen dónde está un producto

`Productos.BodegaID` **y** `ExistenciasProductos.BodegaID` existen los dos. Es una duplicación del
esquema que no creamos nosotros, y va a morder en el #87 y el #89: si un traslado mueve la existencia
pero `Productos.BodegaID` sigue apuntando a la bodega vieja, las dos pantallas van a decir cosas
distintas.

→ Acá no hay que resolverlo, pero **sí decidirlo y escribirlo**, porque este es el documento que abre el
módulo. **Recomendación: `ExistenciasProductos` es la verdad** —es la que tiene cantidad y permite un
producto en varias bodegas— y `Productos.BodegaID` es sólo la **bodega por defecto** de ese producto.
Anotalo en el encabezado de `inventario.sql` para que el #87 al #90 no lo vuelvan a decidir de otra
forma.

Y para el criterio 3, la cuenta va contra **`ExistenciasProductos`** (§2.b), no contra `Productos`.

### e) El permiso

Medido, el módulo `inventario` ya tiene **dos** claves sembradas: `inventario/consultar` e
`inventario/ajustar`. Ninguna para administrar bodegas.

→ Creá **`inventario/bodegas`** y asignala a Administrador y Supervisor. `inventario/consultar` alcanza
para leer la lista. **No reuses `inventario/ajustar`**: es la del #88, y ajustar existencias no es lo
mismo que crear bodegas.

---

## 3. Criterios de aceptación

1. Cuando registra o modifica una bodega, el sistema debe pedir nombre, descripción, ubicación y estado
   (INV-01, RF-050).
2. Cuando intenta guardar sin nombre, el sistema debe mostrar
   `'Debe ingresar el nombre de la bodega.'` y no guardar.
3. Cuando la bodega tiene existencias mayores a cero, el sistema no debe permitir desactivarla: debe
   mostrar `'No se puede desactivar: la bodega tiene existencias.'` e indicar cuántos productos.
4. Cuando la bodega tiene movimientos registrados, el sistema no debe permitir eliminarla: debe mostrar
   `'No se puede eliminar: la bodega tiene movimientos históricos.'` (RF-077).
5. Cuando se guarda correctamente, el sistema debe mostrar `'Bodega guardada correctamente.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Bodegas_Insertar`, `sp_Bodegas_Actualizar`,
   `sp_Bodegas_CambiarEstado`, `sp_Bodegas_Listar`—, versionados en `sql/procedimientos/inventario.sql`;
   el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/inventario.sql`** nuevo, con el rango de códigos del módulo —el siguiente libre
  después del #76/#77 es **`513xx`**; verificalo en `docs/GUIA-TECNICA.md` §4.3— y **el encabezado que
  fija la decisión de §2.d**.
- **El permiso `inventario/bodegas`** (§2.e).
- **Los cuatro procedimientos**, con `_Listar` aceptando `@BodegaID` opcional para que el detalle delegue,
  nombre único —conviene: dos bodegas «Principal» no ayudan a nadie— y la cuenta de existencias del
  criterio 3 (§2.b).
- **`GET/POST/PUT/PATCH /inventario/bodegas`** en un módulo `inventario` nuevo.
- **Front**: `/inventario/bodegas` con el molde de catálogo del #40 —tabla, diálogo, buscador con el
  patrón del #42, `InputSwitch` de estado— y la entrada en el menú.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT * FROM Bodegas"
Q "SELECT BodegaID, COUNT(*) AS conExistencia FROM ExistenciasProductos
   WHERE ExistenciaActual > 0 GROUP BY BodegaID"

# criterios 1, 2 y 5
curl -s -b $C -X POST $A/inventario/bodegas -H 'Content-Type: application/json' -d '{"nombre":""}'
curl -s -b $C -X POST $A/inventario/bodegas -H 'Content-Type: application/json' \
  -d '{"nombre":"QA86 Bodega norte","ubicacion":"Pasillo 3, estante B","estado":true}'

# criterio 3: la bodega 1 tiene existencias
curl -s -b $C -X PATCH $A/inventario/bodegas/1/estado -H 'Content-Type: application/json' \
  -d '{"estado":false}'
# ...y la nueva, vacía, sí se puede desactivar
curl -s -b $C -X PATCH $A/inventario/bodegas/<nueva>/estado -H 'Content-Type: application/json' \
  -d '{"estado":false}'

# §2.b: una fila en cero no debe bloquear
Q "INSERT INTO ExistenciasProductos (ProductoID, BodegaID, ExistenciaActual) VALUES (1, <nueva>, 0)"
curl -s -b $C -X PATCH $A/inventario/bodegas/<nueva>/estado -H 'Content-Type: application/json' \
  -d '{"estado":false}'                                        # tiene que dejar
Q "DELETE FROM ExistenciasProductos WHERE BodegaID=<nueva>"

# criterio 4 / §2.c: lo que hayas decidido, verificado
# §2.e: sin el permiso
curl -s -b /tmp/qam.txt -X POST $A/inventario/bodegas -H 'Content-Type: application/json' \
  -d '{"nombre":"x"}' -o /dev/null -w '%{http_code}\n'         # 403
curl -s -b /tmp/qam.txt $A/inventario/bodegas -o /dev/null -w 'GET: %{http_code}\n'

# limpieza
Q "DELETE FROM Bodegas WHERE Nombre LIKE 'QA86%'"
```

Checklist antes de pedir revisión:

- [ ] El formulario **no muestra** un campo `descripción` que no se guarda (§2.a), y la petición está
      anotada
- [ ] El criterio 3 cuenta **existencias > 0**, no filas (§2.b), y el número va **fuera** del literal
- [ ] El criterio 4 está resuelto y **explicado en el PR** (§2.c)
- [ ] `inventario.sql` lleva en el encabezado la decisión sobre `Productos.BodegaID` (§2.d)
- [ ] `inventario/bodegas` creado, **distinto** de `inventario/ajustar` (§2.e)
- [ ] Nombre único, y el duplicado da un mensaje humano
- [ ] Buscador con el patrón del #42; `confirmDialog` con `maxWidth`
- [ ] Datos de prueba **borrados**; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **`Descripcion` no existe** (§2.a): no muestres un campo que no se guarda.
2. **Contá existencias > 0** (§2.b): con `COUNT(*)` a secas, una bodega vacía queda bloqueada.
3. **No implementes el borrado** (§2.c) — y decilo.
4. **Dos lugares dicen la bodega de un producto** (§2.d): decidí acá, por escrito, para el #87 al #90.
5. **No reuses `inventario/ajustar`** (§2.e).
6. **Este documento abre el módulo**: el archivo SQL, el rango de códigos y la ruta los define este
   tiquete y los heredan cuatro más.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #86`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos, y es el que **debe ir primero** del bloque de inventario. Lo que rinde no es el CRUD sino
las cuatro decisiones que deja escritas.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/86-administrar-bodegas
# ... trabajo
git add -A && git commit -m "feat(inventario): administracion de bodegas (#86)"
git push -u origin feat/86-administrar-bodegas
```
