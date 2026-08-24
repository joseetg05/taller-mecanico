# Arranque — #95 Productos suministrados y contactos del proveedor

> Documento de acción para el tiquete
> [#95 [PRV-04/05]](https://github.com/joseetg05/taller-mecanico/issues/95).
> Leer antes: `docs/TIQUETE-94.md` (§2.a: la tabla que falta) y `docs/TIQUETE-83.md` (el molde de
> asociación con clave compuesta).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `proveedores`,
> `productos`.

---

## 1. Dónde encaja

Las dos pestañas del detalle del proveedor. Depende del #94 —sin proveedor no hay detalle— y **una de las
dos no se puede construir sin un cambio de esquema**.

---

## 2. Punto de partida

Medido:

```
ProductosXProveedores  ProductoID, ProveedorID, PrecioCompra decimal(12,2)
                       PK (ProductoID, ProveedorID)     — 0 filas

ContactosProveedores   **NO EXISTE**
```

| Criterio | Estado |
|---|---|
| 1 — Asociar productos con costo de referencia | La tabla existe y alcanza |
| 2 — Contactos con nombre, cargo, teléfono y correo | **La tabla no existe** (§2.a) |
| 3 — No duplicar la asociación | **La `PK` ya lo impide**: hay que traducir el error (§2.b) |
| 4 — Filtrar productos por proveedor al comprar | Es un parámetro en la búsqueda del #97 (§2.c) |
| 5 — Confirmar antes de borrar | Molde ya usado; ojo con el `maxWidth` |
| 6 — Dos procedimientos | El segundo **no se puede escribir** sin la tabla |

### a) `ContactosProveedores` no existe — y el criterio 6 la nombra distinto

El criterio 2 dice `ContactosProveedor` (singular) y en el esquema no hay ninguna de las dos. Lo
verifiqué: no existe `ContactosProveedores` ni `ContactosProveedor`.

→ **Es la mitad del tiquete y es esquema ajeno.** Lo que se puede hacer sin bloquear:

1. **Construir la pestaña de productos completa** (criterios 1, 3, 4, 5 y la mitad del 6).
2. **Pedir la tabla**, con el nombre que el proyecto usa en plural —el resto del esquema es
   `ContactosProveedores`— y con `EsPrincipal bit`, que además resuelve el «contacto principal» del
   criterio 1 del #94:

   ```sql
   ContactosProveedores(
       ContactoProveedorID INT IDENTITY PRIMARY KEY,
       ProveedorID  INT NOT NULL REFERENCES Proveedores(ProveedorID),
       Nombre       VARCHAR(150) NOT NULL,
       Cargo        VARCHAR(100) NULL,
       Telefono     VARCHAR(20)  NULL,
       Correo       VARCHAR(100) NULL,
       EsPrincipal  BIT NOT NULL DEFAULT 0,
       Estado       BIT NOT NULL DEFAULT 1)
   ```

3. **Dejar la pestaña de contactos fuera del alcance**, dicho en el PR, en vez de inventar una tabla o
   guardar los contactos en un campo de texto.

Lo que **no** hay que hacer es crear la tabla por cuenta propia: el esquema lo mantiene otra persona y
una tabla creada por fuera del script maestro se pierde en el próximo despliegue.

### b) La `PK` ya impide el duplicado: hay que traducirlo

`PK (ProductoID, ProveedorID)` significa que el criterio 3 lo garantiza la base. Lo que falta es que el
error salga como el literal del criterio y no como un 500 de violación de clave —es exactamente lo que
el #83 resolvió con `ProductosXVehiculosCompatibles`—.

Y lo mismo del #83: **sin id propio**, el `_Eliminar` recibe las dos claves.

Ojo con una diferencia real frente al #83: acá **tiene sentido modificar** —el precio de compra cambia—.
Así que el procedimiento debería ser un `MERGE` o un `IF EXISTS … UPDATE`: si el producto ya está
asociado, **actualizar el precio** en vez de rechazar. Pero el criterio 3 pide rechazar.

→ **Recomendación: dos operaciones distintas.** `_Asignar` rechaza con el literal del criterio 3, y un
`_ActualizarPrecio` aparte permite corregirlo. Así el criterio se cumple y el precio se puede mantener
sin borrar y volver a crear. **Decilo en el PR**: es un procedimiento más de los que el criterio 6
nombra, y la razón es que el precio de compra cambia todo el tiempo.

### c) El criterio 4 lo consume el #97

*«Cuando se registra una compra, el sistema debe poder filtrar los productos por el proveedor
seleccionado.»* Eso es un parámetro en la búsqueda de productos, igual que el `compatibleConVehiculo`
del #83.

→ `GET /productos?proveedorId=N`, y **la misma advertencia del #83 §2.d**: que sea opcional. Con
`ProductosXProveedores` vacía, filtrar de una dejaría la compra del #97 sin productos que elegir y
parecería roto. Y un producto sin proveedor asociado no es un producto que no se pueda comprar.

---

## 3. Criterios de aceptación

1. Cuando el usuario asocia productos a un proveedor, el sistema debe permitir seleccionarlos del
   catálogo con su costo de referencia y guardarlos en `ProductosXProveedores` (PRV-04, RF-051).
2. Cuando registra un contacto, el sistema debe pedir nombre, cargo, teléfono y correo, y guardarlo en
   `ContactosProveedor` (PRV-05).
3. Cuando intenta asociar un producto que ya está asociado a ese proveedor, el sistema debe mostrar
   `'El producto ya está asociado a este proveedor.'` y no duplicarlo.
4. Cuando se registra una compra, el sistema debe poder filtrar los productos por el proveedor
   seleccionado usando esta asociación.
5. Cuando elimina una asociación o un contacto, el sistema debe pedir confirmación antes de borrarlo.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_ProductosXProveedores_Asignar`,
   `sp_ContactosProveedor_Insertar`—, versionados en `sql/procedimientos/proveedores.sql`; el ORM no
   debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_ProductosXProveedores_Asignar`**, `_ActualizarPrecio` (§2.b), `_Eliminar` por las dos claves y
  `_ListarPorProveedor`.
- **El filtro `proveedorId`** en la búsqueda de productos (§2.c), opcional.
- **Front**: la pestaña «Productos» del detalle, con el desplegable de productos que **no ofrece los ya
  asociados** —como el #67 con los mecánicos—, el precio de compra editable en la fila y el
  `confirmDialog` de borrado.
- **La petición de `ContactosProveedores`** documentada (§2.a), y la pestaña de contactos **fuera del
  alcance** hasta que exista.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# hace falta un proveedor del #94
curl -s -b $C -X POST $A/proveedores -H 'Content-Type: application/json' \
  -d '{"identificacion":"QA95","razonSocial":"Proveedor QA"}'

# criterio 1
curl -s -b $C -X POST $A/proveedores/1/productos -H 'Content-Type: application/json' \
  -d '{"productoId":3,"precioCompra":6200}'
Q "SELECT * FROM ProductosXProveedores"

# criterio 3: el duplicado, con mensaje humano y no 500
curl -s -b $C -X POST $A/proveedores/1/productos -H 'Content-Type: application/json' \
  -d '{"productoId":3,"precioCompra":6500}'

# §2.b: el precio sí se puede corregir
curl -s -b $C -X PATCH $A/proveedores/1/productos/3 -H 'Content-Type: application/json' \
  -d '{"precioCompra":6500}'
Q "SELECT PrecioCompra FROM ProductosXProveedores WHERE ProveedorID=1 AND ProductoID=3"

# criterio 4, y que sea opcional (§2.c)
curl -s -b $C "$A/productos?proveedorId=1" | python3 -c 'import json,sys;print([p["nombre"] for p in json.load(sys.stdin)])'
curl -s -b $C "$A/productos" | python3 -c 'import json,sys;print("sin filtro:",len(json.load(sys.stdin)))'

# criterio 5
curl -s -b $C -X DELETE "$A/proveedores/1/productos/3" -o /dev/null -w '%{http_code}\n'

# limpieza
Q "DELETE FROM ProductosXProveedores; DELETE FROM Proveedores WHERE Identificacion='QA95'"
```

Checklist antes de pedir revisión:

- [ ] El duplicado da el literal del criterio 3, **no un 500** (§2.b)
- [ ] El precio se puede **corregir** sin borrar y volver a crear, y está dicho en el PR
- [ ] El `_Eliminar` funciona con las **dos claves**
- [ ] El desplegable no ofrece los productos ya asociados
- [ ] El filtro del criterio 4 es **opcional** (§2.c)
- [ ] La pestaña de contactos **no está a medias**: o existe la tabla, o no está y se explica (§2.a)
- [ ] La petición de esquema anotada, con `EsPrincipal` para el #94
- [ ] `confirmDialog` con `maxWidth`; modo mock alineado; `sys.tables` en **76**

---

## 6. Trampas

1. **La tabla de contactos no existe** (§2.a): pedila con `EsPrincipal` y dejá la pestaña fuera.
2. **No crees la tabla por tu cuenta**: el esquema lo mantiene otra persona.
3. **El duplicado lo impide la `PK`** (§2.b): traducilo.
4. **Asignar rechaza, actualizar corrige** (§2.b): son dos operaciones.
5. **El filtro del criterio 4, opcional** (§2.c): la tabla está vacía.
6. **En el PR usar `Closes #95`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos en el tablero, pero **la mitad del tiquete depende de una tabla que no existe**. Lo honesto
es entregar la pestaña de productos completa y dejar la de contactos dicha y pedida.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/95-productos-y-contactos-del-proveedor
# ... trabajo
git add -A && git commit -m "feat(proveedores): productos suministrados por proveedor (#95)"
git push -u origin feat/95-productos-y-contactos-del-proveedor
```
