# Arranque — #47 Consultar historial del vehículo

> Documento de acción para el tiquete
> [#47 [VEH-05] Consultar historial del vehículo](https://github.com/joseetg05/taller-mecanico/issues/47).
> Leer antes: `docs/TIQUETE-44.md` y **`docs/TIQUETE-43.md`**, que es el historial del cliente y ya
> peleó con las mismas tablas.
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `vehiculos`.

---

## 1. Dónde encaja

Cierra el módulo de vehículos y, como el #43, **lee tablas cuyas pantallas son de fases posteriores**:
diagnósticos (Fase 3), órdenes y repuestos (Fase 4). Las tablas existen; los datos, no.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Servicios, diagnósticos, reparaciones, repuestos y kilometrajes, de más reciente a más antiguo | Por construir; **"kilometrajes registrados" no tiene dónde vivir** (§2.b) |
| 2 — Ver el detalle de una orden sin salir del contexto | Por construir; decisión de UI (§2.c) |
| 3 — `'Este vehículo aún no tiene servicios registrados.'` | Por construir; es el estado **normal** hoy |
| 4 — Repuestos con **el precio aplicado en ese momento** | **Se puede: la columna existe** (§2.a) |
| 5 — `'No se pudo cargar el historial, intente nuevamente.'` con reintento | Por construir |
| 6 — `sp_Vehiculos_ListarHistorial` | Por construir, **uno solo para cinco bloques** (§2.d) |
| 7 — Diseño | Por construir |

### a) El criterio 4 sí se puede, y es lo mejor del tiquete

`RepuestosXOrdenTrabajo` guarda `RepuestoXOrdenTrabajoID, OrdenTrabajoID, ProductoID, Cantidad,
PrecioUnitario`.

**`PrecioUnitario` está en la línea**, no se lee del producto. O sea que el precio histórico es un
`SELECT` de esa columna y **no hay que hacer nada especial** para cumplir RF-076/TRV-04: lo único que
hay que cuidar es **no "mejorarlo"** haciendo `JOIN` con `Productos` para traer el precio actual. El
criterio pide justo lo contrario, y es el tipo de cosa que un `JOIN` de más rompe en silencio.

Conviene que la columna de la pantalla lo diga —"precio aplicado"— para que nadie lo confunda con el
vigente.

### b) "Kilometrajes registrados" no tiene dónde vivir

`Vehiculos.KilometrajeActual` es **un solo valor**: se sobrescribe. No hay tabla de historial de
kilometraje en el esquema —lo verifiqué— así que el criterio 1 pide algo que la base no guarda.

Opciones honestas:

- **Derivarlo de las recepciones**: `Recepciones` es donde se anota el estado del vehículo al entrar;
  si tiene kilometraje, ahí está la serie. Hay que verificar sus columnas al construir el #53.
- **Mostrar sólo el actual** y decir en el PR que la serie histórica no existe en el esquema.
- Pedir una tabla al dueño de la base — cambia el DDL, y la regla del proyecto es no tocarlo.

Recomendado: revisar `Recepciones` primero; si no tiene el dato, cumplir con el actual y **escribir la
limitación**. Marcar el criterio como hecho sin serie sería mentir.

### c) El criterio 2 y el criterio 6 se tensionan

*"Ver su detalle completo sin salir del contexto del vehículo"* sugiere un diálogo o un panel
expandible con el detalle de la orden: servicios, repuestos, estados. Pero el criterio 6 nombra **un
solo procedimiento**, `sp_Vehiculos_ListarHistorial`.

Dos caminos:

- **Traer todo el historial con su detalle** en la lectura inicial, con los repuestos y servicios de
  cada orden como JSON en la fila (el patrón del #34). Un procedimiento, una consulta, y el detalle
  abre sin ir al servidor. Con el riesgo de traer mucho de más para un vehículo con años de historia.
- **Traer el resumen y pedir el detalle al abrir**, que necesita un segundo procedimiento y contradice
  el criterio 6 tal como está escrito.

Recomendado: **el primero**, que además hace el criterio 2 trivial. Y si el volumen crece, la
paginación del historial es un tiquete propio.

### d) Un procedimiento, cinco bloques

Como el #43, hay que resolver la forma: **dos recordsets no llegan** —`query()` entrega sólo el
primero—. Así que el historial es **una fila por orden de trabajo** con sus servicios y repuestos como
JSON, más el diagnóstico asociado. Ordenado de más reciente a más antiguo (criterio 1), que en
`OrdenesTrabajo` es `FechaApertura DESC`.

Las tablas: `OrdenesTrabajo`, `ServiciosXOrdenTrabajo`, `RepuestosXOrdenTrabajo`, `Diagnosticos`,
`HistorialEstadosOrdenesTrabajo` — las cinco existen.

### e) Los datos, otra vez

Igual que el #43: para ver algo hay que fabricar cliente → vehículo → orden → servicios → repuestos.
Si el #43 dejó un script de datos de prueba, **este tiquete lo extiende** en vez de escribir otro. Si
no, es el momento de hacerlo: a partir de acá todas las fases lo van a necesitar.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre el historial de un vehículo, el sistema debe mostrar sus servicios,
   diagnósticos, reparaciones, repuestos utilizados y kilometrajes registrados, ordenados de más
   reciente a más antiguo (VEH-05, RF-021).
2. Cuando abre una orden del historial, el sistema debe permitir ver su detalle completo sin salir del
   contexto del vehículo.
3. Cuando el vehículo no tiene historial, el sistema debe mostrar
   `'Este vehículo aún no tiene servicios registrados.'`
4. Cuando se muestran los repuestos utilizados, el sistema debe indicar el precio aplicado en ese
   momento, aunque hoy el producto tenga otro precio (RF-076, TRV-04).
5. Si la consulta falla, el sistema debe mostrar `'No se pudo cargar el historial, intente
   nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Vehiculos_ListarHistorial`—, versionados en
   `sql/procedimientos/vehiculos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_Vehiculos_ListarHistorial @VehiculoID`**: lo de §2.c y §2.d, con `THROW` si el vehículo no
  existe (404), texto resuelto para estados y servicios, y `PrecioUnitario` **de la línea** (§2.a).
- **La pantalla**: detalle del vehículo con el historial, cada orden expandible, el mensaje del
  criterio 3 —que va a ser lo que se vea casi siempre— y el bloque de error con reintento.
- **El permiso**: decidir si el historial exige `ordenes/consultar` además de `vehiculos/consultar`.
  Es la misma pregunta que dejó abierta el #43 con facturación; conviene que los dos módulos respondan
  igual.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# hay que fabricar el historial (§2.e)
Q "SELECT (SELECT COUNT(*) FROM OrdenesTrabajo) AS ordenes, (SELECT COUNT(*) FROM RepuestosXOrdenTrabajo) AS repuestos"

curl -s -b $C $A/vehiculos/<id>/historial | python3 -m json.tool | head -30

# criterio 4: el precio de la línea no cambia si cambia el del producto
Q "SELECT PrecioUnitario FROM RepuestosXOrdenTrabajo WHERE OrdenTrabajoID = <orden>"
Q "UPDATE Productos SET PrecioVenta = PrecioVenta + 1000 WHERE ProductoID = <producto>"
curl -s -b $C $A/vehiculos/<id>/historial | grep -i precio     # tiene que seguir igual
```

Checklist antes de pedir revisión:

- [x] El historial trae órdenes de más reciente a más antigua — `ORDER BY FechaApertura DESC`, y los
      **cuatro** bloques ordenados igual: órdenes, diagnósticos, cambios de estado (el de julio 24
      antes que el de julio 21) y kilometrajes (84.500 antes que 78.000)
- [x] Cada orden muestra sus servicios y repuestos, con **el precio de la línea** — servicio
      2×25.000 = 50.000, repuesto 3×15.000 = 45.000, total 95.000. El `JOIN` con `Productos` es sólo
      para el nombre y el código
- [x] Cambiar el precio del producto **no** cambia lo que muestra el historial — **la prueba que
      importa**: subí `Productos.PrecioVenta` de 15.000 a **99.999** y el historial siguió devolviendo
      `precioUnitario: 15000` y `subtotal: 45000`. Después lo devolví a 15.000
- [~] El detalle de una orden se abre **sin salir** de la pantalla del vehículo — el detalle **ya viene
      cargado** en la única llamada (servicios, repuestos y cambios de estado anidados), así que
      expandir no va al servidor. **El render no se vio en el navegador**
- [x] Un vehículo sin historial muestra `'Este vehículo aún no tiene servicios registrados.'` — el
      vehículo 7 devolvió `ordenes: 0, diagnosticos: 0, kilometrajes: 0`, y ese literal es el
      `emptyMessage` de la grilla de órdenes
- [~] 5xx → `'No se pudo cargar el historial, intente nuevamente.'` con reintento que funciona — el 403
      de `qa_operador` recorre el mismo `catch` y verifica que el fallo llega al bloque; **no se forzó
      un 5xx** ni se hizo clic en Reintentar. El 403 se muestra con su propio texto y **sin** botón de
      reintentar, porque volver a pedirlo daría 403 otra vez
- [x] Queda escrito qué se hizo con "kilometrajes registrados" (§2.b) — **la serie se deriva de
      `Recepciones.KilometrajeActual`**, que sí guarda el de cada ingreso. `Vehiculos.KilometrajeActual`
      es un solo valor que se sobrescribe y no hay tabla de historial de odómetro. Escrito en el
      procedimiento, en el tipo, en la propia pantalla y en `DUDAS` §47.a. Y una recepción **sin**
      kilometraje no es un punto de la serie: verificado, la tercera recepción del fixture no aparece
- [x] `GET /vehiculos/999999/historial` → 404 — `'El vehículo no existe.'`
- [x] Sin N+1: una lectura, no una por orden — un solo `EXEC`; servicios, repuestos y estados van como
      `FOR JSON PATH` anidado dentro de la misma consulta
- [x] Queda escrito en el PR **cómo se fabricaron los datos** — el fixture del #43 se **extendió** en
      vez de escribir otro (pasó a llamarse `sql/pruebas/historial-43-47.sql`), con dos recepciones con
      kilometraje, una sin, y el historial de estados de la orden. El PR trae el comando
- [x] `sys.tables` en **76**; `tsc` y `lint` limpios — y el fixture quedó borrado: órdenes, recepciones
      y diagnósticos de vuelta en 0

---

## 6. Trampas

1. **No hacer `JOIN` con `Productos` para el precio**: el criterio pide el histórico, que ya está en
   `RepuestosXOrdenTrabajo.PrecioUnitario`. Un `JOIN` "de mejora" rompe el criterio en silencio.
2. **No existe historial de kilometraje** en el esquema: resolver §2.b y **escribirlo**.
3. **Dos recordsets no llegan a la API**: el detalle viaja como JSON en la fila.
4. **Lo normal es un vehículo sin historial**: el mensaje del criterio 3 es la vista principal, no un
   caso borde.
5. **Sin datos fabricados no se puede revisar** este tiquete.
6. **El criterio 2 y el 6 se tensionan**: un solo procedimiento obliga a traer el detalle de una vez.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #47`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y como en el #43 **una parte es datos y no código**. Lo demás es un procedimiento con
JSON anidado y una pantalla de lectura.

Tres decisiones antes de escribir: **qué se hace con los kilometrajes** (§2.b), **si el detalle viene
completo** (§2.c) y **qué permiso exige el historial** (§4).

Y una observación de secuencia: este tiquete lee lo que producen las fases 3 y 4. Hacerlo ahora deja
la pantalla lista y vacía; hacerlo después la deja lista y con datos. Vale plantear el orden.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/47-historial-del-vehiculo
# ... trabajo
git add -A && git commit -m "feat(api): historial del vehiculo por procedimiento (#47)"
git push -u origin feat/47-historial-del-vehiculo
```
