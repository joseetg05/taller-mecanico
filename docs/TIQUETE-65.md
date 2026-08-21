# Arranque — #65 Generar orden de trabajo

> Documento de acción para el tiquete
> [#65 [ORD-01]](https://github.com/joseetg05/taller-mecanico/issues/65).
> Leer antes: `docs/TIQUETE-63.md` (la otra puerta a la misma tabla) y `docs/TIQUETE-53.md`.
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `ordenes`.
> **Último tiquete de la fase.**

---

## 1. Dónde encaja

Abre el módulo de órdenes de trabajo, que es el corazón operativo del taller. Y comparte tabla con el
#63: hay **dos caminos hacia `OrdenesTrabajo`** —desde una cotización aprobada, o "Nueva orden" a mano—.
Conviene implementar **este primero** y que el #63 reutilice su procedimiento, no al revés.

---

## 2. Punto de partida

Medido (las seis tablas de órdenes están vacías; `EstadosOrdenTrabajo` también):

```
OrdenesTrabajo   CodigoOrdenTrabajo varchar(20) NOT NULL, CotizacionID NOT NULL,
                 ClienteID NOT NULL, VehiculoID NOT NULL, FechaApertura NOT NULL,
                 FechaEstimadaEntrega NULL, Prioridad varchar(15) NOT NULL,
                 EstadoOrdenID NOT NULL, Observaciones varchar(300) NULL
                 CHECK (Prioridad IN ('Baja','Media','Alta'))
```

| Criterio | Estado |
|---|---|
| 1 — Registrar consecutivo, cliente, vehículo, apertura, entrega estimada, prioridad, estado, observaciones | Por construir; **una de las columnas es un problema** (§2.a) |
| 2 — Precargar desde una cotización aprobada y dejar la referencia | Por construir; se solapa con el #63 (§2.b) |
| 3 — Rechazar sin vehículo o sin fecha estimada | Por construir; **el criterio y la base no coinciden** (§2.c) |
| 4 — Estado `'Registrada'` y primer registro del historial | Por construir; **la tabla de estados está vacía** (§2.d) |
| 5 — Literales de éxito y fallo, conservando los datos | Por construir |
| 6 — `sp_OrdenesTrabajo_Insertar` con transacción propia | Por construir |
| 7 — Diseño | Por construir |

### a) El hallazgo importante: `CotizacionID` es NOT NULL

El criterio 1 describe una orden **creada desde cero** —el botón es *"Nueva orden"*— y el criterio 2
trata la cotización como un caso *opcional* (*"cuando la orden proviene de una cotización aprobada…"*).
Pero en la base **`OrdenesTrabajo.CotizacionID` no admite nulos**: en el esquema, **toda orden nace de
una cotización**.

O sea que el flujo "Nueva orden sin cotización" **no es representable** tal como está la tabla. Las
salidas, en orden de honestidad:

1. **Pedir que la columna se vuelva nullable.** Es lo correcto: hace que el esquema diga lo que el
   requerimiento dice. Pero `sql/esquema` **es de la otra persona**, así que es una conversación, no un
   commit nuestro.
2. **Aceptar el esquema y exigir cotización siempre.** Es defendible como regla de negocio ("no se
   trabaja sin presupuesto aprobado") y de hecho es buena práctica de taller. Pero entonces el #65 deja
   de ser "nueva orden" y se vuelve un duplicado del #63.
3. **Crear una cotización mínima automática** para las órdenes directas. Es la peor: mete datos falsos en
   el módulo del dinero para satisfacer una llave.

**Recomendación: la 1, y mientras se resuelve, la 2.** Es decir: escribir el procedimiento con
`@CotizacionID` como parámetro **opcional** desde el primer día, dejar la pantalla lista para ambos
casos, y que el insert exija cotización sólo porque la base lo exige hoy. El día que la columna admita
nulos, no hay que reescribir nada. **Esto hay que preguntarlo antes de empezar**, es la única decisión
del tiquete que no se puede tomar solo.

### b) El solapamiento con el #63

Los criterios 1 y 2 de este tiquete y el #63 completo hacen casi lo mismo. La forma limpia:

- **`sp_OrdenesTrabajo_Insertar`** (este tiquete) es el único que inserta en `OrdenesTrabajo`,
  `ServiciosXOrdenTrabajo`, `RepuestosXOrdenTrabajo` e `HistorialEstadosOrdenesTrabajo`. Recibe la
  cabecera y las líneas en JSON.
- **`sp_Cotizaciones_ConvertirEnOrden`** (#63) valida lo suyo, arma las líneas aprobadas y **llama a
  este**.

Así el consecutivo, el estado inicial y el historial se generan en un solo lugar. Si cada tiquete escribe
su propio insert, van a divergir.

### c) El criterio 3 pide más de lo que la base exige

*"sin vehículo o sin fecha estimada de entrega"* → pero **`FechaEstimadaEntrega` es nullable** en la
tabla. O sea que la obligatoriedad de la fecha es **regla de aplicación**, no de base: hay que validarla
en el DTO y en el procedimiento, porque la base la va a dejar pasar.

`VehiculoID` sí es `NOT NULL`, así que la regla de negocio 3 —*toda orden asociada a un vehículo*— ya
está garantizada por el esquema. Igual conviene el mensaje amable en vez del error de llave.

Y el cliente: `ClienteID` es `NOT NULL` y **no está en la lista de campos obligatorios del criterio 3**.
Lo natural es **derivarlo del vehículo** (`Vehiculos.ClienteID`) en vez de pedirlo, que además evita la
incoherencia de una orden cuyo cliente no es el dueño del carro. Si se pide en el formulario, hay que
validar que coincida.

### d) El estado `'Registrada'` no existe todavía

`EstadosOrdenTrabajo` tiene **0 filas**. El criterio 4 exige dejar la orden en `'Registrada'`, así que
**este tiquete siembra la tabla**, con el ciclo que la fase va a necesitar:

```
Registrada · En proceso · En espera de repuestos · Finalizada · Entregada · Cancelada
```

Cuidado con el nombre: la columna en la cabecera es **`EstadoOrdenID`**, la llave en el catálogo es
**`EstadoOrdenTrabajoID`**. Nombres desalineados, como `CategoriasVehiculos` en el #44.

Y el historial: `HistorialEstadosOrdenesTrabajo(OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID,
FechaHora, Observaciones)` tiene todo lo necesario y **`UsuarioID` es NOT NULL** — el procedimiento
necesita recibir el usuario, igual que en el #57.

### e) El quinto y último consecutivo

`CodigoOrdenTrabajo` es `varchar(20)` y cierra la serie de la fase (citas, recepciones, cotizaciones,
órdenes, facturas). Se genera **dentro del procedimiento**, con el mismo mecanismo que el #49 dejó, y
`ConfiguracionesGenerales.FormatoCodigos` sigue disponible si se quiere respetar el formato configurado.

### f) Prioridad

`varchar(15) NOT NULL` con `CHECK ('Baja','Media','Alta')`. **No hay tabla de prioridades**, así que el
combo del front va contra una constante del código —y el DTO tiene que validar los tres valores exactos,
con mayúscula inicial y sin acentos, o el CHECK rebota con un error de base en vez del mensaje del
criterio 5.

---

## 3. Criterios de aceptación

1. Cuando se genera la orden, el sistema debe registrar número consecutivo, cliente, vehículo, fecha de
   apertura, fecha estimada de entrega, prioridad, estado y observaciones (ORD-01, RF-035, RF-074).
2. Cuando la orden proviene de una cotización aprobada, el sistema debe precargar los servicios y
   repuestos autorizados y dejar la referencia a la cotización de origen.
3. Cuando intenta guardar sin vehículo o sin fecha estimada de entrega, el sistema debe mostrar
   `'Debe completar los campos obligatorios.'` y no guardar; toda orden debe estar asociada a un vehículo
   (regla de negocio 3).
4. Cuando la orden se crea, el sistema debe dejarla en estado `'Registrada'` y anotar el primer registro
   del historial de estados (RF-039).
5. Cuando la creación es exitosa, el sistema debe mostrar `'Orden de trabajo creada correctamente.'`; si
   falla debe mostrar `'No se pudo crear la orden, intente nuevamente.'` conservando los datos.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_OrdenesTrabajo_Insertar`—, versionados en
   `sql/procedimientos/ordenes.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer ROLLBACK completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **La semilla de `EstadosOrdenTrabajo`** (§2.d) — la consume también el #63.
- **`sp_OrdenesTrabajo_Insertar`**: genera el consecutivo, inserta cabecera, líneas de servicios y
  repuestos desde JSON, y el primer registro del historial. Una transacción, `ROLLBACK` completo.
  `@CotizacionID` como parámetro **explícito y preparado para ser opcional** (§2.a).
- **`POST /ordenes`** con permiso **`ordenes/registrar`** (existe en el catálogo).
- **Front `/ordenes` + "Nueva orden"**: formulario con vehículo (que deriva el cliente), fecha estimada,
  prioridad, observaciones, y el modo "desde cotización" que precarga las líneas aprobadas y muestra la
  referencia de origen.
- **Entrada en el menú y en `apps/web/data/pantallas.ts`.**

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# la semilla, antes que nada
Q "SELECT EstadoOrdenTrabajoID, Nombre, Estado FROM EstadosOrdenTrabajo"

# criterio 3: sin vehículo y sin fecha estimada
curl -s -b $C -X POST $A/ordenes -H 'Content-Type: application/json' -d '{"prioridad":"Media"}'
curl -s -b $C -X POST $A/ordenes -H 'Content-Type: application/json' -d '{"vehiculoId":1,"prioridad":"Media"}'

# prioridad inválida: debe dar mensaje, no error de CHECK (§2.f)
curl -s -b $C -X POST $A/ordenes -H 'Content-Type: application/json' \
  -d '{"vehiculoId":1,"fechaEstimadaEntrega":"2026-09-01","prioridad":"Urgente"}'

# criterios 1 y 4
curl -s -b $C -X POST $A/ordenes -H 'Content-Type: application/json' -d '{
  "vehiculoId":1,"cotizacionId":1,"fechaEstimadaEntrega":"2026-09-01",
  "prioridad":"Alta","observaciones":"Cambio de frenos"}'
Q "SELECT CodigoOrdenTrabajo, ClienteID, VehiculoID, CotizacionID, FechaApertura,
          FechaEstimadaEntrega, Prioridad, EstadoOrdenID FROM OrdenesTrabajo"
Q "SELECT e.Nombre, h.UsuarioID, h.FechaHora FROM HistorialEstadosOrdenesTrabajo h
   JOIN EstadosOrdenTrabajo e ON e.EstadoOrdenTrabajoID=h.EstadoOrdenTrabajoID"

# el cliente sale del vehículo (§2.c)
Q "SELECT o.ClienteID, v.ClienteID FROM OrdenesTrabajo o JOIN Vehiculos v ON v.VehiculoID=o.VehiculoID"

# dos órdenes seguidas: consecutivos distintos
Q "SELECT CodigoOrdenTrabajo FROM OrdenesTrabajo ORDER BY OrdenTrabajoID"

# ROLLBACK: fallo a mitad no debe dejar cabecera sin líneas ni sin historial
Q "SELECT COUNT(*) FROM OrdenesTrabajo; SELECT COUNT(*) FROM HistorialEstadosOrdenesTrabajo"
```

Checklist antes de pedir revisión:

- [ ] **La decisión de §2.a está tomada y anotada** (cotización obligatoria u opcional)
- [ ] `EstadosOrdenTrabajo` sembrada con el ciclo completo
- [ ] El consecutivo se genera **dentro** del procedimiento y no se repite
- [ ] Sin vehículo o sin fecha estimada → literal del criterio 3, **sin guardar**
- [ ] Una prioridad fuera de `('Baja','Media','Alta')` da mensaje, no error de base
- [ ] `ClienteID` coincide con el dueño del vehículo
- [ ] La orden queda en `'Registrada'` y el historial tiene su primer registro con usuario y fecha
- [ ] Desde una cotización aprobada, precarga **sólo las líneas autorizadas** y guarda la referencia
- [ ] Un fallo a mitad no deja cabecera sin líneas (ROLLBACK verificado)
- [ ] El fallo muestra el literal del criterio 5 **conservando lo escrito** en el formulario
- [ ] La bitácora registra la creación
- [ ] Permiso `ordenes/registrar` exigido
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **`OrdenesTrabajo.CotizacionID` es NOT NULL** (§2.a): el "Nueva orden" del issue no es representable
   hoy. Es la única decisión que hay que consultar antes de empezar.
2. **Duplicar el insert con el #63** (§2.b): un solo procedimiento inserta en la tabla.
3. **`FechaEstimadaEntrega` es nullable en la base** pero obligatoria por criterio (§2.c): validar en la
   aplicación.
4. **`EstadosOrdenTrabajo` está vacía** (§2.d): sin semilla no hay `'Registrada'`.
5. **`EstadoOrdenID` vs `EstadoOrdenTrabajoID`**: nombres desalineados.
6. **`HistorialEstadosOrdenesTrabajo.UsuarioID` es NOT NULL**: el procedimiento necesita el usuario.
7. **El CHECK de `Prioridad`** rebota con error de base si el DTO no valida los tres valores exactos
   (§2.f).
8. **Derivar `ClienteID` del vehículo**, o validar que coincida.
9. **La transacción es explícita en el criterio 6**: cuatro tablas, un solo ROLLBACK.
10. **Los procedimientos se aplican a mano** después del checkout.
11. **En el PR usar `Closes #65`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y el más delicado de los últimos porque **abre un módulo y comparte tabla con otro
tiquete**. Antes de escribir código hay que cerrar dos cosas: la nulabilidad de `CotizacionID` (§2.a,
requiere hablar con el dueño del esquema) y el acuerdo de que este procedimiento es el único que inserta
órdenes (§2.b).

Con esto cierra la fase: 40 tiquetes documentados, del #26 al #65.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/65-generar-orden-de-trabajo
# ... trabajo
git add -A && git commit -m "feat(api): generacion de ordenes de trabajo (#65)"
git push -u origin feat/65-generar-orden-de-trabajo
```
