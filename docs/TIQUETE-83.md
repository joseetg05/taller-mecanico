# Arranque — #83 Asociar compatibilidad de repuestos

> Documento de acción para el tiquete
> [#83 [PRD-04]](https://github.com/joseetg05/taller-mecanico/issues/83).
> Leer antes: `docs/TIQUETE-40.md` (los catálogos de marca y modelo, y el desplegable dependiente) y
> `docs/TIQUETE-68.md` (la búsqueda de repuestos desde la orden, que es donde esto se usa).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `productos`,
> `vehiculos`.

---

## 1. Dónde encaja

Le da sentido al catálogo de repuestos: sirve para **no instalar una pieza que no calza**. Y el criterio
4 es el que vale de verdad — filtrar los productos compatibles **desde la orden o el diagnóstico**, que
es donde alguien está a punto de equivocarse.

**Los otros tiquetes de productos (#82, #84, #85) están delegados**, y este necesita **la pestaña de
detalle del producto que crea el #82**. Coordinalo antes de empezar, como el #79 con el #78.

---

## 2. Punto de partida

Medido — la tabla **existe, está vacía**, y su forma decide medio tiquete:

```
ProductosXVehiculosCompatibles
    ProductoID, MarcaVehiculoID, ModeloVehiculoID, AnioDesde int NULL, AnioHasta int NULL
    PK (ProductoID, MarcaVehiculoID, ModeloVehiculoID)      ← la clave está en las tres, sin años
    FK → Productos, → MarcasVehiculos, → ModelosVehiculos

ModelosVehiculos(ModeloVehiculoID, MarcaID, Nombre, Estado)   — 26 filas
MarcasVehiculos                                               — 10 filas
```

| Criterio | Estado |
|---|---|
| 1 — Marca, modelo y rango de años | La tabla existe; **un solo rango por modelo** (§2.a) |
| 2 — Los modelos se limitan a la marca | `ModelosVehiculos.MarcaID` lo permite; el molde es del #40 (§2.b) |
| 3 — Año inicial mayor al final | Por construir; **los dos son nullable** (§2.c) |
| 4 — Filtrar compatibles desde orden/diagnóstico | **El criterio que más vale, y el más fácil de olvidar** (§2.d) |
| 5 — Confirmar antes de eliminar | Molde ya usado; ojo con el `maxWidth` |
| 6 — Tres procedimientos | `productos.sql` lo crea el #82 (§1) |

### a) La llave primaria permite **un solo rango de años** por producto y modelo

La `PK` es `(ProductoID, MarcaVehiculoID, ModeloVehiculoID)`: **los años no son parte de la clave**. O
sea que un producto puede tener **una** fila por modelo, y por lo tanto **un solo rango**.

Eso choca con un caso real: una pieza que sirve para el Corolla 2005–2010 y otra vez para el 2015–2020,
pero no en medio. **Con este esquema no se puede expresar.**

→ **No lo arregles cambiando la clave** —es esquema ajeno— y **no lo ignores**: el `INSERT` va a fallar
con violación de `PK` y hay que traducirlo a un mensaje humano, algo como *"Ese modelo ya tiene una
compatibilidad registrada para este producto; modifíquela en lugar de agregar otra."*

Y anotá la limitación como **petición de esquema** (mover los años a la clave, o darle su propio `ID`),
explicando el caso que no entra. **Decilo en el PR**: el criterio 1 se cumple con un rango por modelo.

De paso: como la tabla **no tiene columna de ID propia**, el `_Eliminar` del criterio 5 recibe **las tres
claves**, no un id. Es distinto de todos los `_Eliminar` que el proyecto tiene hasta hoy.

### b) `MarcaVehiculoID` está de más, y eso es un riesgo

La tabla guarda marca **y** modelo, pero `ModelosVehiculos` ya sabe a qué marca pertenece
(`MarcaID`). Es decir que se puede insertar una fila **inconsistente**: modelo Corolla con marca Nissan.
Las dos `FK` la aceptan.

→ **Validalo en el procedimiento**: que el modelo pertenezca a la marca enviada. Y en el front, el
desplegable dependiente del #40 hace que no pase por la interfaz — pero la API es pública para quien
tenga sesión, así que la validación va en la base.

Del #40 vale la pena reusar dos cosas: **al cambiar la marca se limpia el modelo** (si no, queda el
modelo anterior de otra marca) y **sólo se ofrecen los modelos activos**.

### c) Los dos años son nullable — decidí qué significa

`AnioDesde` y `AnioHasta` son **`NULL` permitido**. Eso da un significado útil: *«sirve para cualquier
año»*. Y también un problema: el criterio 3 compara los dos.

→ Reglas concretas:
- Los dos nulos → compatible con todos los años. Válido.
- Uno de los dos nulo → «desde X en adelante» / «hasta X». Válido, y el criterio 3 **no aplica** (no hay
  nada que comparar: `NULL > 2020` no es verdadero ni falso en SQL, así que un `IF @Desde > @Hasta` con
  un nulo **no dispara**, que es justo lo que se quiere).
- Los dos con valor y `Desde > Hasta` → rechazar con el literal.

Y un rango sensato: un año de vehículo fuera de, digamos, 1950 y el año actual + 1 es un error de dedo.
No está en los criterios; si lo agregás, que el mensaje sea propio y no el del criterio 3.

### d) El criterio 4 es el que hay que no olvidar

*"Cuando se busca un repuesto desde una orden o diagnóstico con un vehículo seleccionado, el sistema
debe poder filtrar los productos compatibles con ese vehículo."*

Esto **no** es una pantalla nueva: es un parámetro en la búsqueda de productos que el **#68** ya usa. El
vehículo de la orden se conoce (`OrdenesTrabajo.VehiculoID` → `Vehiculos` tiene marca, modelo y año).

→ Lo concreto: `GET /productos?compatibleConVehiculo=<id>`, y el `WHERE` es

```sql
EXISTS (SELECT 1 FROM ProductosXVehiculosCompatibles pc
        WHERE pc.ProductoID = p.ProductoID
          AND pc.MarcaVehiculoID = @MarcaID AND pc.ModeloVehiculoID = @ModeloID
          AND (pc.AnioDesde IS NULL OR @Anio >= pc.AnioDesde)
          AND (pc.AnioHasta IS NULL OR @Anio <= pc.AnioHasta))
```

Dos advertencias:

1. **Que el filtro sea opcional, no automático.** Hoy la tabla está **vacía**: si la búsqueda del #68
   empieza a filtrar por compatibilidad de una, **no va a devolver ningún producto** y el #68 va a
   parecer roto. Que sea una casilla «sólo compatibles», apagada por defecto, hasta que el catálogo esté
   cargado.
2. **Mostrá una advertencia, no un bloqueo**, si el producto elegido no es compatible. El criterio dice
   *"poder filtrar"*, no *"impedir"*; y un producto sin compatibilidades registradas no es un producto
   incompatible — es un producto sin datos.

---

## 3. Criterios de aceptación

1. Cuando el usuario agrega una compatibilidad, el sistema debe permitir seleccionar marca, modelo y
   rango de años, y guardarla en `ProductosXVehiculosCompatibles` (PRD-04, RF-045).
2. Cuando selecciona una marca, el sistema debe limitar el desplegable de modelos a los de esa marca.
3. Cuando el año inicial es mayor al año final, el sistema debe mostrar
   `'El año inicial no puede ser mayor al año final.'` y no guardar.
4. Cuando se busca un repuesto desde una orden o diagnóstico con un vehículo seleccionado, el sistema
   debe poder filtrar los productos compatibles con ese vehículo.
5. Cuando elimina una compatibilidad, el sistema debe pedir confirmación con
   `'¿Desea eliminar esta compatibilidad?'` antes de borrarla.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_ProductosXVehiculosCompatibles_Insertar`,
   `sp_ProductosXVehiculosCompatibles_Eliminar`, `sp_ProductosXVehiculosCompatibles_ListarPorProducto`—,
   versionados en `sql/procedimientos/productos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **Los tres procedimientos**, con el `_Eliminar` recibiendo **las tres claves** (§2.a) y el `_Insertar`
  validando que el modelo pertenezca a la marca (§2.b) y el rango de años (§2.c).
- **El manejo del duplicado** como mensaje humano, no como error 500 de `PK` (§2.a).
- **`GET/POST/DELETE /productos/:id/compatibilidades`**, con `productos/consultar` para leer y
  `productos/modificar` para escribir — **las claves las crea el #82**, coordinalas.
- **El filtro `compatibleConVehiculo` en la búsqueda de productos** (§2.d), opcional.
- **Front**: la pestaña «Compatibilidad» con la tabla, el diálogo de alta con marca → modelo dependiente,
  el rango de años y el `confirmDialog` de borrado **con `maxWidth`**.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT m.ModeloVehiculoID, m.Nombre, mv.Nombre FROM ModelosVehiculos m
   JOIN MarcasVehiculos mv ON mv.MarcaVehiculoID=m.MarcaID"

# criterio 1
curl -s -b $C -X POST $A/productos/1/compatibilidades -H 'Content-Type: application/json' \
  -d '{"marcaVehiculoId":1,"modeloVehiculoId":1,"anioDesde":2005,"anioHasta":2010}'

# §2.a: el duplicado tiene que dar un mensaje humano, no un 500
curl -s -b $C -X POST $A/productos/1/compatibilidades -H 'Content-Type: application/json' \
  -d '{"marcaVehiculoId":1,"modeloVehiculoId":1,"anioDesde":2015,"anioHasta":2020}'

# §2.b: modelo que no es de esa marca
curl -s -b $C -X POST $A/productos/1/compatibilidades -H 'Content-Type: application/json' \
  -d '{"marcaVehiculoId":2,"modeloVehiculoId":1,"anioDesde":2005,"anioHasta":2010}'   # 400

# criterio 3, y los nulos que NO deben disparar (§2.c)
curl -s -b $C -X POST $A/productos/2/compatibilidades -H 'Content-Type: application/json' \
  -d '{"marcaVehiculoId":1,"modeloVehiculoId":2,"anioDesde":2020,"anioHasta":2010}'   # 400
curl -s -b $C -X POST $A/productos/2/compatibilidades -H 'Content-Type: application/json' \
  -d '{"marcaVehiculoId":1,"modeloVehiculoId":2}'                                     # 201
curl -s -b $C -X POST $A/productos/3/compatibilidades -H 'Content-Type: application/json' \
  -d '{"marcaVehiculoId":1,"modeloVehiculoId":3,"anioDesde":2015}'                    # 201

# criterio 4 — con un vehículo cuya marca/modelo/año calce, y con uno que no
Q "SELECT VehiculoID, MarcaVehiculoID, ModeloVehiculoID, Anio FROM Vehiculos"
curl -s -b $C "$A/productos?compatibleConVehiculo=<id>" | python3 -c 'import json,sys;print([p["nombre"] for p in json.load(sys.stdin)])'
# §2.d: sin el parámetro, siguen saliendo todos
curl -s -b $C "$A/productos" | python3 -c 'import json,sys;print(len(json.load(sys.stdin)))'

# criterio 5
curl -s -b $C -X DELETE "$A/productos/1/compatibilidades?marcaVehiculoId=1&modeloVehiculoId=1" \
  -o /dev/null -w '%{http_code}\n'
Q "SELECT * FROM ProductosXVehiculosCompatibles"

# limpieza
Q "DELETE FROM ProductosXVehiculosCompatibles"
```

Checklist antes de pedir revisión:

- [ ] El duplicado da un **mensaje humano**, no un 500 de `PK` (§2.a)
- [ ] El `_Eliminar` funciona con **las tres claves** (§2.a)
- [ ] Un modelo de otra marca se **rechaza en la base** (§2.b)
- [ ] Los **nulos no disparan** el criterio 3 (§2.c)
- [ ] Al cambiar la marca, **el modelo se limpia**, y sólo se ofrecen los activos
- [ ] El filtro del criterio 4 es **opcional** y sin él la búsqueda del #68 sigue devolviendo todo (§2.d)
- [ ] Un producto no compatible **advierte**, no bloquea (§2.d)
- [ ] `confirmDialog` con `maxWidth`
- [ ] Coordinado con el #82: pestaña de detalle, `productos.sql` y claves de permiso
- [ ] Datos de prueba **borrados**; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **Un solo rango de años por modelo** (§2.a): traducí el duplicado y anotá el pedido de esquema.
2. **`_Eliminar` sin id** (§2.a): es el primer borrado por clave compuesta del proyecto.
3. **Marca y modelo se pueden contradecir** (§2.b): validalo en el procedimiento.
4. **`NULL` en los años es válido** (§2.c) y no debe disparar el criterio 3.
5. **El filtro del criterio 4, opcional** (§2.d): la tabla está vacía y filtrar de una haría parecer
   roto al #68.
6. **El #82 está delegado** (§1): coordiná antes de empezar.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #83`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. El alta y el borrado son cortos; lo que lleva tiempo es el **criterio 4**, que toca la
búsqueda del #68, y la decisión sobre el rango único (§2.a).

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/83-compatibilidad-de-repuestos
# ... trabajo
git add -A && git commit -m "feat(api): compatibilidad de repuestos por marca, modelo y anio (#83)"
git push -u origin feat/83-compatibilidad-de-repuestos
```
