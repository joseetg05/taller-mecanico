# Arranque — #68 Registrar servicios y repuestos autorizados

> Documento de acción para el tiquete
> [#68 [ORD-04/05]](https://github.com/joseetg05/taller-mecanico/issues/68).
> Leer antes: `docs/TIQUETE-63.md` (que ya escribe estas dos tablas al convertir una cotización) y
> `docs/TIQUETE-55.md` (§2.a: el mismo problema de las columnas de precio).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `ordenes`,
> `inventario`.

---

## 1. Dónde encaja

Estas dos tablas **ya se llenan**: el #63 las escribe al convertir una cotización aprobada. Este
tiquete agrega la otra puerta —**editarlas a mano** desde el detalle de la orden—, que es lo que hace
falta cuando el trabajo cambia una vez abierto: aparece un repuesto que no estaba cotizado.

Dos puertas a la misma tabla, así que **la regla más estricta gana**, igual que pasó entre el #65 y el
#63 con la fecha de entrega.

---

## 2. Punto de partida

Medido:

```
ServiciosXOrdenTrabajo   ServicioXOrdenTrabajoID, OrdenTrabajoID, ServicioID,
                         Cantidad decimal, PrecioUnitario decimal
RepuestosXOrdenTrabajo   RepuestoXOrdenTrabajoID, OrdenTrabajoID, ProductoID,
                         Cantidad decimal, PrecioUnitario decimal
ExistenciasProductos     ProductoID, BodegaID, ExistenciaActual decimal
```

| Criterio | Estado |
|---|---|
| 1 — Servicios con cantidad, precio **y descuento** | **No hay columna de descuento** (§2.a) |
| 2 — Repuestos con existencia visible | La existencia es **por bodega**: hay que decidir (§2.b) |
| 3 — Conservar el precio del momento | **Sale gratis**: las dos tablas ya tienen `PrecioUnitario` (§2.c) |
| 4 — Advertir si la cantidad supera la existencia | Aviso con autorización, no rechazo (§2.d) |
| 5 — Recalcular el total de la orden | **`OrdenesTrabajo` no tiene columna de total** (§2.e) |
| 6 — Dos procedimientos | Existen del #63 para el alta por lote; acá se usan por línea |

### a) El criterio 1 pide un descuento que no tiene dónde guardarse

**Tercera vez en el proyecto** que un criterio pide una columna de dinero que el esquema no tiene —el
#55 lo tuvo con los precios del diagnóstico y el #60 con el `Aprobado` nullable—.

`ServiciosXOrdenTrabajo` tiene exactamente `Cantidad` y `PrecioUnitario`. **No hay `Descuento`.**

Tres salidas:

| Salida | Qué implica |
|---|---|
| **(a) pedir la columna** | Lo correcto si el negocio descuenta por línea. Toca el DDL ajeno |
| **(b) descuento sólo a nivel documento** | La cotización ya lo hace así: `Cotizacion.Descuentos` es uno para todo el documento |
| **(c) meterlo en el precio unitario** | **No**: destruye la trazabilidad que el criterio 3 pide conservar |

→ **Recomendación: (b) por ahora**, y **decirlo en el PR**: el descuento del criterio 1 **no se
implementa por línea** porque no hay columna, y la cotización —que es el documento donde el cliente
aprueba el precio— ya descuenta a nivel documento. Si el negocio necesita descuento por línea en la
orden, es la columna y es una petición de esquema.

**Lo que no hay que hacer es (c).** Un precio unitario que ya trae el descuento adentro hace que el
historial del vehículo (#47) mienta sobre lo que costó el repuesto.

### b) La existencia es por bodega, y el producto tiene una bodega "propia"

`ExistenciasProductos` está por **(ProductoID, BodegaID)** — y además `Productos.BodegaID` existe, o
sea que cada producto declara *su* bodega.

Son dos fuentes para la misma pregunta. Lo que el #55 ya decidió para el diagnóstico: **sumar entre
bodegas**, porque decir "hay 4" cuando hay 3 en una y 1 en otra es cierto, y elegir una escondería el
resto.

→ **Usá el mismo criterio acá.** Y cuando el #89 (traslados) exista, la pantalla de la orden va a
querer saber *de qué bodega* sale el repuesto: ese es el momento de mostrar el desglose, no ahora.

### c) El criterio 3 sale gratis — y la trampa es «mejorarlo»

Las dos tablas ya guardan `PrecioUnitario`. **El criterio 3 no pide construir nada: pide no hacer un
`JOIN` con `Servicios`/`Productos` para traer el precio de hoy.**

El `JOIN` va igual, pero **sólo para el nombre y el código**. Es exactamente lo que el #47 verificó en
el historial del vehículo, y la forma de comprobarlo es la que él usó: **cambiá el precio del catálogo
y mirá que la línea de la orden no se mueva.**

### d) El criterio 4 es la primera aparición de la autorización de inventario

*"debe advertir … y requerir autorización para continuar"*. Es el mismo patrón del descuento sobre el
límite del #60: **el servidor mira el permiso del usuario que opera**, no una bandera del cuerpo.

**Pero ojo con el alcance**: el permiso que esto necesita (`inventario/autorizar-negativo` o similar)
**no existe en el catálogo** — medido: el módulo `inventario` tiene sólo `consultar` y dos claves más,
ninguna de autorización. Y el #93 (INV-09) es el tiquete que lo define.

→ **Recomendación:** agregar la clave acá con el nombre que el #93 va a usar y asignarla a los roles
que ya tienen `ordenes/aprobar`, dejándolo anotado para que el #93 la reuse en vez de crear otra.
Coordinalo si el #93 lo hace otra persona.

**Y algo importante que este tiquete NO hace:** agregar una línea de repuesto **no descuenta del
inventario**. Eso es el #70 (`ORD-07`, "consumir repuestos"), que es una operación aparte y con su
propia transacción. Acá sólo se anota lo que la orden va a llevar.

### e) El «total de la orden» no es una columna

`OrdenesTrabajo` no tiene `Total` — ya lo encontró el #43, que por eso rotuló su columna **«Total del
trabajo»** y lo calculó sumando el detalle.

→ El criterio 5 se cumple **calculando**: servicios + repuestos + la mano de obra que el #69 registra
en `EmpleadosXOrdenTrabajo`. La lectura lo devuelve; nada lo guarda.

Consecuencia que hay que respetar: **la suma tiene que dar lo mismo en las tres pantallas** que la
muestran (el historial del cliente #43, el del vehículo #47 y el detalle de la orden). Si acá se suma
distinto que allá, los números se contradicen. Mirá cómo lo hace `sp_Clientes_ListarReparaciones`
antes de escribir el tuyo.

---

## 3. Criterios de aceptación

1. Cuando el usuario agrega servicios a la orden, el sistema debe permitir seleccionarlos del catálogo
   con cantidad, precio y descuento, guardándolos en `ServiciosXOrdenTrabajo` (ORD-04, RF-038).
2. Cuando agrega repuestos, el sistema debe mostrar la existencia disponible de cada producto y
   guardarlos en `RepuestosXOrdenTrabajo` (ORD-05).
3. Cuando se agrega una línea, el sistema debe conservar el precio vigente en ese momento, aunque el
   producto o servicio cambie de precio después (RF-076, TRV-04, regla de negocio 8).
4. Cuando la cantidad de un repuesto supera la existencia disponible, el sistema debe advertir
   `'La cantidad supera la existencia disponible.'` y requerir autorización para continuar (RF-048,
   INV-09).
5. Cuando se guardan las líneas, el sistema debe recalcular el total de la orden y mostrar
   `'Orden actualizada correctamente.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_ServiciosXOrdenTrabajo_Insertar`,
   `sp_RepuestosXOrdenTrabajo_Insertar`—, versionados en `sql/procedimientos/ordenes.sql`; el ORM no
   debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **Los dos `_Insertar` por línea**, más los `_Eliminar` que la pantalla necesita para quitar una
  línea (el criterio no los nombra, pero una pantalla que agrega y no quita no sirve; decilo en el PR).
- **El precio se toma del catálogo en el servidor**, no del cuerpo de la petición: si viniera del
  front, cualquiera podría fijar el precio que quiera. El catálogo se lee al insertar y se congela.
- **La existencia** en la respuesta de la lectura, sumada entre bodegas (§2.b).
- **La validación del criterio 4** con el permiso, más la clave nueva si se toma la recomendación de
  §2.d.
- **El total calculado** en `sp_OrdenesTrabajo_Listar`/`_Obtener`, con la misma fórmula que el #43.
- **Front**: las dos secciones en el detalle, con la existencia a la vista y el aviso de §2.d.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 3, la prueba que importa: subir el precio del catálogo y mirar la línea
curl -s -b $C -X POST $A/ordenes/<id>/repuestos -H 'Content-Type: application/json' \
  -d '{"productoId":5,"cantidad":2}'
Q "SELECT PrecioUnitario FROM RepuestosXOrdenTrabajo WHERE OrdenTrabajoID=<id>"
Q "UPDATE Productos SET PrecioVenta=999999 WHERE ProductoID=5"
curl -s -b $C $A/ordenes/<id>     # la línea sigue con el precio viejo
Q "UPDATE Productos SET PrecioVenta=32000 WHERE ProductoID=5"

# el precio no se puede fijar desde el cuerpo
curl -s -b $C -X POST $A/ordenes/<id>/repuestos -H 'Content-Type: application/json' \
  -d '{"productoId":5,"cantidad":1,"precioUnitario":1}'     # 400

# criterio 4: cantidad por encima de la existencia
Q "SELECT SUM(ExistenciaActual) FROM ExistenciasProductos WHERE ProductoID=5"
curl -s -b $C -X POST $A/ordenes/<id>/repuestos -H 'Content-Type: application/json' \
  -d '{"productoId":5,"cantidad":9999}'
curl -s -b $C -X POST $A/ordenes/<id>/repuestos -H 'Content-Type: application/json' \
  -d '{"productoId":5,"cantidad":9999,"autorizaExcedente":true}'   # con el permiso
curl -s -b /tmp/qam.txt -X POST $A/ordenes/<id>/repuestos -H 'Content-Type: application/json' \
  -d '{"productoId":5,"cantidad":9999,"autorizaExcedente":true}'   # sin el permiso: rechazado

# criterio 5: el total, y que coincida con las otras dos pantallas
curl -s -b $C $A/ordenes/<id> | python3 -c 'import json,sys;print(json.load(sys.stdin)["total"])'
curl -s -b $C $A/clientes/<cliente>/reparaciones   # el mismo número para esta orden

# agregar una línea NO descuenta inventario (eso es el #70)
Q "SELECT SUM(ExistenciaActual) FROM ExistenciasProductos WHERE ProductoID=5"
```

Checklist antes de pedir revisión:

- [ ] El precio se **congela** al insertar y **no se puede fijar desde el cuerpo**
- [ ] Cambiar el catálogo **no mueve** las líneas ya guardadas
- [ ] La existencia mostrada es la **suma entre bodegas** (§2.b)
- [ ] La cantidad por encima de la existencia **advierte** y exige el permiso
- [ ] El total calculado **coincide** con el del historial del cliente (#43) y del vehículo (#47)
- [ ] Agregar líneas **no toca** `ExistenciasProductos`
- [ ] El descuento del criterio 1 quedó **explicado en el PR** (§2.a), no metido en el precio
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **No hay columna de descuento por línea** (§2.a). Meterlo en el precio unitario rompe la
   trazabilidad del criterio 3.
2. **El precio lo pone el servidor**, no el cliente.
3. **La existencia es por bodega** (§2.b): sumá, y usá el mismo criterio que el #55.
4. **Agregar una línea no descuenta inventario**: eso es el #70. Si este tiquete descuenta, el #70 va
   a descontar dos veces.
5. **El total no es una columna** (§2.e): calculalo igual que el #43 o los números se contradicen
   entre pantallas.
6. **El permiso de autorizar excedente no existe** (§2.d): coordiná el nombre con el #93.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #68`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. Lo que hay que resolver antes de escribir código son dos cosas: **qué se hace con el
descuento** (§2.a) y **cómo se llama el permiso de autorizar excedente** (§2.d), porque el #93 lo va a
reusar.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/68-servicios-y-repuestos-de-la-orden
# ... trabajo
git add -A && git commit -m "feat(api): servicios y repuestos autorizados de la orden (#68)"
git push -u origin feat/68-servicios-y-repuestos-de-la-orden
```
