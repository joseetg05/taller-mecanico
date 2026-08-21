# Arranque — #43 Consultar historial del cliente

> Documento de acción para el tiquete
> [#43 [CLI-05/06/07] Consultar historial del cliente](https://github.com/joseetg05/taller-mecanico/issues/43).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/TIQUETE-40.md` y `docs/TIQUETE-34.md`.
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `clientes`.

---

## 1. Dónde encaja

```
#40 Registrar    #41 Modificar/estado    #42 Buscar     ← el módulo de clientes
  ↓
#43 Historial del cliente (CLI-05/06/07)   ← este, y cierra el módulo
```

Es el más grande de los cuatro y el más distinto: **no administra clientes, lee de media base**. Y ahí
está su particularidad — **lee tablas cuyas pantallas todavía no existen**: órdenes de trabajo,
facturas y pagos son de fases posteriores. Eso no lo bloquea (las tablas están en el schema) pero
cambia cómo se verifica y qué se puede prometer (§2.c).

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Detalle con pestañas: vehículos, reparaciones, compras, facturas y pagos | Por construir; **"compras" es ambiguo** (§2.b) |
| 2 — Vehículos con placa, marca, modelo, año y estado | Por construir; **marca y modelo son FK, no texto** (§2.a) |
| 3 — Reparaciones con fecha, vehículo, estado y **total** | Por construir; **el total no existe en la tabla** (§2.a) |
| 4 — Facturas y pagos con número, fecha, total, saldo y estado, más el total adeudado | Por construir; **los datos están todos** (§2.a) |
| 5 — Sin permiso de facturación, esa pestaña no se muestra | Por construir; `facturas/consultar` **ya existe** en el catálogo |
| 6 — Tres procedimientos nuevos | Por construir |
| 7 — Diseño | Por construir |

### a) Lo que hay en el schema, medido

**`Vehiculos`**: `VehiculoID, ClienteID, Placa, VIN, MarcaID, ModeloID, Anio, TipoVehiculoID,
TipoCombustibleID, CategoriaVehiculoID, Color, Cilindraje, KilometrajeActual, FechaIngresoRegistro,
Observaciones, Estado`.

El criterio 2 pide "marca, modelo" como texto, y en la tabla son **identificadores**: hacen falta
`JOIN` con `MarcasVehiculos` y `ModelosVehiculos`. Eso va **en el procedimiento**, no resolviéndolo en
el front con otra consulta.

**`OrdenesTrabajo`**: `OrdenTrabajoID, CodigoOrdenTrabajo, CotizacionID, ClienteID, VehiculoID,
FechaApertura, FechaEstimadaEntrega, Prioridad, EstadoOrdenID, Observaciones`.

**No hay columna de total.** El criterio 3 lo pide, así que hay que decidir de dónde sale:

- **sumando el detalle** (`RepuestosXOrdenTrabajo` + `ServiciosXOrdenTrabajo`), que es el total real
  del trabajo;
- **o desde la factura asociada** (`Facturas.OrdenTrabajoID`), que es lo que efectivamente se cobró.

Los dos son defendibles y **dan números distintos** cuando hay descuentos o la orden no se facturó
todavía. Hay que elegir, escribirlo, y que la columna diga qué muestra. Ojo: una orden sin factura y
sin detalle da `NULL`, no `0` — y mostrar `0` donde no hay dato es peor que mostrar un guion.

**`Facturas`**: `FacturaID, CodigoFactura, ClienteID, OrdenTrabajoID, VentaID, FechaHora, Subtotal,
Impuestos, Descuentos, Total, SaldoPendiente, EstadoFacturaID, UsuarioEmiteID`. Está todo lo que pide
el criterio 4, y el **total adeudado del cliente** es `SUM(SaldoPendiente)`.

**`PagosFacturas`**: `PagoFacturaID, FacturaID, Monto, FormaPagoID, NumeroReferencia, FechaHora,
UsuarioRecibeID, Observaciones`. **No tiene `ClienteID`**: se llega por `Facturas`. Es la razón por la
que el criterio 6 junta facturas y pagos en un solo procedimiento.

Estados: `EstadoOrdenID` y `EstadoFacturaID` son FK a `EstadosOrdenTrabajo` y `EstadosFactura` — otro
`JOIN` para mostrar texto.

### b) "Compras" es ambiguo, y hay que resolverlo

El criterio 1 pide una pestaña de **compras**. En el schema, `Compras` es a **proveedores** —no tiene
`ClienteID`— así que no puede ser esa tabla. Lo que un cliente "compra" está en **`Ventas`**, que sí
tiene `ClienteID`.

Dos lecturas posibles:

- **La pestaña "Compras" muestra `Ventas` del cliente** (lo más probable, y lo que tiene sentido de
  negocio: lo que el cliente compró).
- **No hay pestaña de compras** y el criterio la nombra de más, porque las otras cuatro cubren el
  historial.

Recomendado: la primera, **con la etiqueta que se entienda desde el mostrador** —"Compras" para el
usuario, `Ventas` en el código— y anotado en el PR. Y ojo: el criterio 6 nombra **tres**
procedimientos (vehículos, reparaciones, facturas y pagos) y **ninguno** para ventas. Si la pestaña
existe, o hay un cuarto procedimiento —contradiciendo el criterio 6— o las ventas viajan dentro de uno
de los tres. Es la contradicción más concreta del tiquete: hay que resolverla y decirlo.

### c) No hay datos, y eso decide cómo se verifica

Medido ahora mismo:

```
Clientes = 0   Vehiculos = 0   OrdenesTrabajo = 0   Facturas = 0   Ventas = 0
```

Todo vacío. Así que **este tiquete no se puede verificar sin fabricar datos**, y fabricarlos no es
trivial: una factura necesita cliente, orden, estado y usuario emisor; una orden necesita vehículo,
que necesita marca, modelo, tipo, combustible y categoría.

Dos caminos, y conviene decidirlo antes de empezar porque cambia el tiempo del tiquete:

- **Un script de datos de prueba propio**, versionado en el repo, que inserte un cliente con dos
  vehículos, dos órdenes, dos facturas y un pago. Sirve para este tiquete y para todos los de las
  fases siguientes. Es lo que más rinde, y se conecta con el criterio 4 de la #38 —los datos de prueba
  son de la otra persona— así que **hay que coordinarlo con ella** para no escribir dos scripts que
  compiten.
- **Insertar a mano con `sqlcmd`** mientras se prueba y borrar después. Alcanza para este tiquete y no
  deja nada para el siguiente.

Sea cual sea, **el PR tiene que decir cómo se probó**, porque quien revise va a tener la base vacía y
no va a ver nada en las pestañas.

### d) El criterio 5 y el permiso

`facturas/consultar` ya existe en el catálogo (#22), así que la pestaña se esconde con
`usePermisos('facturas').puedeVer` — el mismo mecanismo que ya usan el menú y las pantallas. Dos
cosas:

- **Esconder la pestaña es UX**: el procedimiento de facturas y pagos se llama desde un endpoint, y
  ese endpoint tiene que exigir `facturas/consultar`. Si no, un `curl` la trae igual. Es la misma
  lección del criterio 4 del #33.
- Y conviene revisar los otros: `vehiculos/consultar` y `ordenes/consultar` también existen. El
  criterio 5 sólo habla de facturación, pero si las pestañas de vehículos y reparaciones no piden
  nada, un usuario con sólo `clientes/consultar` va a ver todo el historial. **Vale plantearlo**: o se
  exige el permiso de cada módulo en su endpoint, o se decide que el historial del cliente es parte de
  `clientes/consultar`. Cualquiera sirve; hay que escribirlo.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre el detalle de un cliente, el sistema debe mostrar pestañas con sus
   vehículos, reparaciones, compras, facturas y pagos (CLI-05, CLI-06, CLI-07, RF-018).
2. Cuando abre la pestaña de vehículos, el sistema debe listar placa, marca, modelo, año y estado de
   cada vehículo del cliente.
3. Cuando abre la pestaña de reparaciones, el sistema debe listar las órdenes de trabajo con fecha,
   vehículo, estado y total.
4. Cuando abre la pestaña de facturas y pagos, el sistema debe mostrar número, fecha, total, saldo
   pendiente y estado, con el total adeudado del cliente visible.
5. Cuando el usuario no tiene permiso para consultar facturación, el sistema no debe mostrar esa
   pestaña (RNF-019).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Clientes_ListarVehiculos`,
   `sp_Clientes_ListarReparaciones`, `sp_Clientes_ListarFacturasYPagos`—, versionados en
   `sql/procedimientos/clientes.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) Los tres procedimientos

Cada uno recibe `@ClienteID`, valida que el cliente exista con el `THROW` que el servicio traduce al
404, y devuelve **texto ya resuelto** —marca, modelo, estado— con sus `JOIN`, no identificadores para
que el front los busque.

- **`sp_Clientes_ListarVehiculos`**: `JOIN` con `MarcasVehiculos` y `ModelosVehiculos`.
- **`sp_Clientes_ListarReparaciones`**: `JOIN` con `Vehiculos` (para mostrar de qué auto es) y
  `EstadosOrdenTrabajo`, más el total decidido en §2.a.
- **`sp_Clientes_ListarFacturasYPagos`**: facturas con su estado, y los pagos que llegan por
  `FacturaID`. Acá hay que decidir la forma: **dos recordsets no sirven** —el driver entrega sólo el
  primero, como descubrió el #34— así que o los pagos viajan como JSON dentro de cada factura
  (`FOR JSON PATH`, el patrón del #34) o son dos procedimientos. El criterio nombra uno, así que el
  JSON es el camino.
- El **total adeudado** puede venir como columna repetida en cada fila o calcularse en el front sumando
  los saldos. Lo segundo es más simple y no miente.

### b) La pantalla

Detalle del cliente con `TabView` de PrimeReact, una pestaña por bloque, cada una con su grilla. La
pestaña de facturación se muestra según el permiso (§2.d) y el total adeudado queda visible sin entrar
a la pestaña —el criterio 4 dice "visible"—.

Y el estado vacío importa más que en otras pantallas: **lo normal va a ser que un cliente no tenga
nada**. Cada pestaña necesita su mensaje propio ("Este cliente no tiene vehículos registrados"), no
un "sin datos" genérico.

### c) Los datos para probar

Lo de §2.c, decidido y escrito.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# 1. hace falta fabricar el historial (§2.c). Mínimo: cliente -> vehículo -> orden -> factura -> pago
Q "SELECT TOP 3 MarcaID, Nombre FROM MarcasVehiculos; SELECT TOP 3 EstadoOrdenID, Nombre FROM EstadosOrdenTrabajo"
# ... y los INSERT correspondientes, o el script de datos de prueba

# 2. los tres procedimientos
Q "SELECT OBJECT_NAME(object_id), execution_count FROM sys.dm_exec_procedure_stats
   WHERE OBJECT_NAME(object_id) LIKE 'sp_Clientes_Listar%'"

# 3. los endpoints
curl -s -b $C $A/clientes/<id>/vehiculos      | python3 -m json.tool | head -20
curl -s -b $C $A/clientes/<id>/reparaciones   | python3 -m json.tool | head -20
curl -s -b $C $A/clientes/<id>/facturas       | python3 -m json.tool | head -25

# 4. criterio 5: con un usuario SIN facturas/consultar el endpoint tiene que responder 403
#    (el rol Recepcionista de la semilla no tiene facturación: sirve para esto)
curl -s -b /tmp/recepcion.txt -o /dev/null -w "sin permiso: %{http_code}\n" $A/clientes/<id>/facturas

# 5. un cliente inexistente
curl -s -b $C -o /dev/null -w "404: %{http_code}\n" $A/clientes/999999/vehiculos
```

Checklist antes de pedir revisión:

- [x] Las tres pestañas traen datos reales de un cliente con historial fabricado — y la cuarta
      (compras). Fixture `sql/pruebas/historial-cliente-43.sql`: cliente 9 con 2 vehículos, 2 órdenes,
      2 facturas, 2 pagos y 1 venta. Los cuatro endpoints devolvieron los datos completos
- [x] Vehículos muestra **marca y modelo como texto**, no identificadores — `"marca": "QA43 Toyota"`,
      `"modelo": "QA43 Corolla"`, resueltos por los dos `JOIN` del procedimiento
- [x] Reparaciones muestra el total, y **queda escrito de dónde sale**; una orden sin nada muestra un
      guion, no `0` — orden con detalle: `95000` (2×25000 servicios + 3×15000 repuestos, las **dos**
      mitades de la fórmula ejercitadas); orden sin detalle: `"total": null`, y la pantalla lo pinta
      con `enColones(null) === '—'`. De dónde sale está escrito en el procedimiento, en el tipo, en la
      columna (rótulo `'Total del trabajo'`) y en el PR
- [x] Facturas muestra número, fecha, total, saldo y estado, y **el total adeudado** coincide con
      `SUM(SaldoPendiente)` de la base — `totalAdeudado: 53000` = 33000 + 20000, el mismo número que
      devolvió `SUM(SaldoPendiente)` en la base
- [x] Los pagos de cada factura aparecen (y no se perdieron por venir en un segundo recordset) — los
      dos pagos de `QA43-FAC-001` llegaron anidados con monto, fecha, referencia y forma de pago; la
      factura sin pagos trajo `[]` y no `undefined`
- [x] Sin `facturas/consultar`: la pestaña **no se muestra** y el endpoint responde **403** — con
      `qa_mecanico` (tiene vehículos y órdenes, no ventas ni facturas): vehiculos 200,
      reparaciones 200, compras **403**, facturas **403**. La pestaña se esconde con el mismo permiso
- [x] Queda decidido y escrito qué pasa con `vehiculos/consultar` y `ordenes/consultar` (§2.d) — cada
      pestaña exige el permiso de **su** módulo, y los cuatro ya estaban en el catálogo. Escrito en el
      controlador, en el contrato y en `docs/DUDAS-41-65.md` §43.c
- [~] Un cliente **sin** historial muestra el mensaje propio de cada pestaña, no una tabla vacía sin
      explicación — los cuatro literales existen y van como `emptyMessage` de su grilla; verificado
      leyendo el código y con la base vacía los endpoints devuelven `[]`. **No se vio en el navegador**
- [x] `GET /clientes/999999/...` responde 404 — vehículos y facturas, los dos 404 con
      `'El cliente no existe.'`
- [x] Ninguna de las tres lecturas dispara una consulta por fila (sin N+1) — `execution_count` sube 1
      por **petición**; los totales son subconsultas agregadas en un `OUTER APPLY` y los pagos van en
      un `FOR JSON PATH` anidado, no en una consulta por factura
- [x] Queda escrito en el PR **cómo se fabricaron los datos** para probar — el fixture está versionado
      con su script de limpieza, y el PR dice el comando exacto
- [~] Modo mock: las pestañas funcionan con la semilla del mock — `data/historial-cliente.ts` replica
      la **misma forma** que el fixture (vehículo sin año, orden sin total, factura sin pagos) y el
      mock lanza el 404 igual que la API. **No ejercitado** (`.env.local` apunta a la API)
- [x] `sys.tables` en **76**; `npx tsc --noEmit` y `npm run lint` limpios — y el fixture se borró al
      terminar: `Vehiculos`, `OrdenesTrabajo`, `Facturas` y `Ventas` volvieron a 0

---

## 6. Trampas

1. **La base está vacía**: sin fabricar datos, este tiquete no se puede verificar y el PR no se puede
   revisar. Decidir el camino de §2.c **antes** de empezar.
2. **`OrdenesTrabajo` no tiene total**: hay que elegir de dónde sale y decirlo. Y `NULL` no es `0`.
3. **"Compras" no es la tabla `Compras`** —esa es a proveedores— sino `Ventas`. Y el criterio 6 no
   nombra un procedimiento para eso: hay que resolver la contradicción.
4. **`PagosFacturas` no tiene `ClienteID`**: se llega por `Facturas`.
5. **Dos recordsets no llegan a la API**: `query()` entrega sólo el primero. Los pagos van como JSON
   en la fila de la factura (patrón del #34) o en otro procedimiento.
6. **Marca, modelo y estados son FK**: el texto se resuelve en el procedimiento, no con más consultas
   desde el front.
7. **Esconder la pestaña no es proteger el dato**: el endpoint tiene que exigir el permiso.
8. **Lo normal es un cliente sin historial**: cada pestaña necesita su mensaje, o la pantalla parece
   rota.
9. **Los procedimientos se aplican a mano** tras traer el branch.
10. **No corras `npm run build` con el dev server levantado**: rompe `.next`.
11. **En el PR usar `Closes #43`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Los 5 puntos están bien puestos, pero **dos de ellos son datos, no código**: fabricar un historial
creíble para poder ver y probar las pestañas. Si se hace el script de datos de prueba, ese trabajo lo
aprovechan todas las fases siguientes; si se hace a mano, se paga otra vez en el próximo tiquete.

Tres decisiones antes de escribir:

- **De dónde sale el total de una reparación** (§2.a).
- **Qué es la pestaña "Compras"** y cómo se resuelve contra el criterio 6 (§2.b).
- **Qué permisos exige cada pestaña** además de facturación (§2.d).

Y una observación sobre el orden del tablero: este tiquete lee órdenes, facturas y pagos, cuyos módulos
llegan en fases posteriores. Nada impide hacerlo ahora —las tablas existen— pero **conviene aceptar que
las pestañas van a estar vacías en la práctica** hasta que esas fases avancen, y que lo que se prueba
hoy son datos fabricados. Si el objetivo es mostrar el sistema funcionando, quizá rinda más después de
la fase de órdenes.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/43-historial-del-cliente
# ... trabajo
git add -A && git commit -m "feat(api): historial del cliente por procedimientos (#43)"
git push -u origin feat/43-historial-del-cliente
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
