# Arranque — #76 Registrar entrega del vehículo

> Documento de acción para el tiquete
> [#76 [ENT-01/02/03]](https://github.com/joseetg05/taller-mecanico/issues/76).
> Leer antes: `docs/TIQUETE-53.md` (la recepción, que es el espejo de este tiquete) y
> `docs/TIQUETE-71.md` (§2.e: la transición a `'Entregada'`).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `ordenes`, `entrega`.

---

## 1. Dónde encaja

Es **el cierre del ciclo**: el vehículo entró por una recepción (#53) y sale por acá. Y es el espejo de
ese tiquete —kilometraje, persona que recibe, observaciones, transacción— así que el molde está hecho.

Lo que no está hecho es cuadrar **los once datos que el criterio 1 pide** con **las nueve columnas que
la tabla tiene**.

---

## 2. Punto de partida

Medido — la tabla **existe** y está vacía:

```
EntregasVehiculos  EntregaVehiculoID, OrdenTrabajoID,
                   KilometrajeSalida int NULL, FechaHoraEntrega datetime2,
                   PersonaRecibe varchar(150) NULL, Observaciones varchar(300) NULL,
                   Recomendaciones varchar(300) NULL, ProximaFechaServicio date NULL,
                   EstadoPagoID int NOT NULL, AceptacionCliente bit
                   FK → OrdenesTrabajo, FK → EstadosPagos
```

| Criterio | Estado |
|---|---|
| 1 — Once datos | **Dos no tienen columna** (§2.a) |
| 2 — Kilometraje menor al de ingreso | **Acá sí rechaza**, al revés del #53 (§2.b) |
| 3 — Confirmar trabajos y aceptación | `AceptacionCliente` existe; **«trabajos realizados» no** (§2.a) |
| 4 — Estado `'Entregada'` + historial | **Ese estado existe**; la transición la cierra el #71 (§2.c) |
| 5 — Literal y conservar los datos | Por construir |
| 6 — Un procedimiento con transacción | **`entregas.sql` es un archivo nuevo** |

### a) Dos de los once datos no tienen dónde ir

Cruzando el criterio con la tabla:

| Dato del criterio 1 | Columna |
|---|---|
| kilometraje de salida | `KilometrajeSalida` |
| fecha y hora de entrega | `FechaHoraEntrega` |
| persona que recibe | `PersonaRecibe` |
| observaciones finales | `Observaciones` |
| recomendaciones de mantenimiento | `Recomendaciones` |
| próxima fecha sugerida de servicio | `ProximaFechaServicio` |
| estado de pago | `EstadoPagoID` |
| aceptación del cliente | `AceptacionCliente` |
| **confirmación de trabajos realizados** | **no existe** |
| **garantía de los trabajos** | **no existe acá** → §2.d |

→ Para la **confirmación de trabajos realizados**: es un `bit` que falta. Dos salidas: pedir la columna,
o **tratarla como una condición de la operación y no como un dato guardado** — el criterio 3 la exige
para poder guardar, así que si la entrega existe es porque se confirmó. → **Recomendación: la segunda**,
con la marca viajando en la petición (como `kilometrajeConfirmado` del #53) y **dicho en el PR**: no
queda registro de *quién* confirmó los trabajos más allá de la bitácora.

Si el negocio necesita ese registro, es una columna y es petición de esquema.

### b) El kilometraje acá **sí** rechaza — no copies el #53

Ojo con el reflejo: en el #53 un kilometraje menor **advierte y permite continuar**, porque el odómetro
puede haberse reiniciado. Acá el criterio 2 dice *"debe mostrar … y no guardar"*: **rechaza**.

Y tiene sentido: el vehículo estuvo en el taller, no puede salir con menos kilómetros de los que entró.
→ Validación dura, sin marca de confirmación. **Es la diferencia entre los dos tiquetes y conviene
anotarla en el procedimiento**, o alguien va a "unificar" las dos reglas.

De dónde sale el kilometraje de ingreso: de la **recepción** de esa orden. Y ahí hay un salto que la
base no da directo — `OrdenesTrabajo` no apunta a `Recepciones`: el camino es
`OrdenesTrabajo → Cotizacion → Diagnosticos → Recepciones`. Medilo antes de escribir el `JOIN`; si
resulta demasiado indirecto, la alternativa es `Vehiculos.KilometrajeActual`, que el #53 mantiene
actualizado.

### c) La transición a `'Entregada'` es de este tiquete, y el #71 tiene que cerrarla

`'Entregada'` **ya está sembrado** (el #65 puso seis estados). Lo que hay que garantizar es que **el
endpoint genérico del #71 la rechace**, con un mensaje que diga *"use la acción de registrar la
entrega"* — si no, se puede marcar una orden como entregada sin registrar la entrega, sin kilometraje y
sin aceptación del cliente.

Es la misma dependencia que el #57 tuvo con el #56. **Decilo en el PR** y coordinalo.

### d) La garantía de los trabajos es otro módulo

`Garantias(GarantiaID, OrdenTrabajoID NULL, VentaID NULL, FechaInicio, FechaVencimiento, Condiciones,
EstadoGarantiaID, Observaciones)` **existe**, y su alta es el **#114**.

→ Dos salidas: crear la garantía desde acá (invadiendo el #114) o **pedir sus datos en la pantalla y
delegar**. → **Recomendación: no la crees.** Mostrá en el formulario el plazo de garantía —
`ConfiguracionesGenerales.PlazoGarantiasDefault` existe— como información, y dejá el alta al #114. Si se
crea acá, cuando el #114 llegue van a haber dos caminos para el mismo registro.

**Y decilo en el PR**: el criterio 1 pide «garantía de los trabajos» y este tiquete la **muestra** pero
no la **registra**.

### e) Una entrega por orden, y la base no lo impide

**No hay índice único** en `EntregasVehiculos.OrdenTrabajoID` (medido). Nada impide registrar dos
entregas de la misma orden.

→ Validalo en el procedimiento —`WITH (UPDLOCK, HOLDLOCK)` dentro de la transacción, como el #63 hizo
con la conversión— y **anotá el índice único como petición de esquema**. Es la misma clase de riesgo
conocido que el #63 dejó documentado.

### f) `EstadosPagos` está vacía

`EstadoPagoID` es **`NOT NULL`** con FK a `EstadosPagos`, y esa tabla tiene **cero filas**. Sin sembrar,
**el `INSERT` no puede funcionar**.

→ Sembrá los estados de pago mínimos —`Pendiente`, `Pagado parcial`, `Pagado`— con `NOT EXISTS`. Es la
misma situación que el #49 con `EstadosCitas` y el #65 con `EstadosOrdenTrabajo`. Y coordiná los nombres
con el módulo de pagos (#111–#113), que va a usar la misma tabla.

---

## 3. Criterios de aceptación

1. Cuando el usuario registra la entrega, el sistema debe pedir confirmación de trabajos realizados,
   kilometraje de salida, fecha y hora de entrega, persona que recibe el vehículo, observaciones
   finales, recomendaciones de mantenimiento, próxima fecha sugerida de servicio, garantía de los
   trabajos, estado de pago y aceptación del cliente (ENT-01, ENT-02, ENT-03, RF-063).
2. Cuando el kilometraje de salida es menor al de ingreso, el sistema debe mostrar
   `'El kilometraje de salida no puede ser menor al de ingreso.'` y no guardar.
3. Cuando falta confirmar los trabajos realizados o la aceptación del cliente, el sistema debe mostrar
   `'Debe confirmar los trabajos realizados y la aceptación del cliente.'` y no guardar.
4. Cuando la entrega se registra, el sistema debe cambiar el estado de la orden a `'Entregada'`, anotar
   el cambio en el historial y mostrar `'Entrega registrada correctamente.'`
5. Si el registro falla, el sistema debe mostrar
   `'No se pudo registrar la entrega, intente nuevamente.'` y conservar los datos ingresados.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_EntregasVehiculos_Insertar`—, versionados en
   `sql/procedimientos/entregas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/entregas.sql`** nuevo, con su rango de códigos (el siguiente libre después del
  #73 es **`512xx`**; verificá en `docs/GUIA-TECNICA.md` §4.3).
- **La semilla de `EstadosPagos`** (§2.f).
- **`sp_EntregasVehiculos_Insertar`**: valida el kilometraje contra el de ingreso, la aceptación y la
  confirmación, inserta la entrega, cambia el estado de la orden y **escribe el historial** — todo en
  **una** transacción, con `ROLLBACK` completo.
- **`POST /ordenes/:id/entrega`** con `@RequierePermiso('ordenes/cerrar')` — la clave existe y está
  asignada a Administrador y Supervisor.
- **Front**: el diálogo con los once campos, el aviso de garantía (§2.d), y **conservar lo escrito
  cuando falla** (criterio 5), que es lo que el #53 y el #60 ya hacen: el diálogo no se cierra.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT EstadoPagoID, Nombre FROM EstadosPagos"     # sembrados

# el kilometraje de ingreso de esa orden (§2.b)
Q "SELECT v.KilometrajeActual FROM OrdenesTrabajo o JOIN Vehiculos v ON v.VehiculoID=o.VehiculoID WHERE o.OrdenTrabajoID=<id>"

# criterio 3 y 2
curl -s -b $C -X POST $A/ordenes/<id>/entrega -H 'Content-Type: application/json' \
  -d '{"kilometrajeSalida":300000,"personaRecibe":"Ana","estadoPagoId":1}'      # sin aceptación
curl -s -b $C -X POST $A/ordenes/<id>/entrega -H 'Content-Type: application/json' \
  -d '{"kilometrajeSalida":1,"personaRecibe":"Ana","estadoPagoId":1,"aceptacionCliente":true,"trabajosConfirmados":true}'

# criterio 1 y 4
curl -s -b $C -X POST $A/ordenes/<id>/entrega -H 'Content-Type: application/json' \
  -d '{"kilometrajeSalida":300010,"personaRecibe":"Ana Ramírez","estadoPagoId":1,"aceptacionCliente":true,"trabajosConfirmados":true,"observaciones":"Sin novedades","recomendaciones":"Revisar frenos en 5000 km","proximaFechaServicio":"2027-02-01"}'
Q "SELECT * FROM EntregasVehiculos WHERE OrdenTrabajoID=<id>"
Q "SELECT e.Nombre, h.FechaHora, h.UsuarioID FROM HistorialEstadosOrdenesTrabajo h
   JOIN EstadosOrdenTrabajo e ON e.EstadoOrdenTrabajoID=h.EstadoOrdenTrabajoID
   WHERE h.OrdenTrabajoID=<id> ORDER BY h.HistorialEstadoOTID DESC"

# §2.e: dos entregas de la misma orden
curl -s -b $C -X POST $A/ordenes/<id>/entrega -H 'Content-Type: application/json' -d '{...}'
Q "SELECT COUNT(*) FROM EntregasVehiculos WHERE OrdenTrabajoID=<id>"      # 1

# §2.c: el genérico del #71 no debe poder marcar 'Entregada'
curl -s -b $C -X PATCH $A/ordenes/<otra>/estado -H 'Content-Type: application/json' \
  -d '{"estadoOrdenId":<entregada>,"observaciones":"x"}'                  # 409

# criterio 6: ROLLBACK. Romper el historial y comprobar que no queda entrega
Q "EXEC sp_rename 'dbo.HistorialEstadosOrdenesTrabajo','H_off'"
curl -s -b $C -X POST $A/ordenes/<otra>/entrega -H 'Content-Type: application/json' -d '{...}'
Q "SELECT COUNT(*) FROM EntregasVehiculos"
Q "EXEC sp_rename 'dbo.H_off','HistorialEstadosOrdenesTrabajo'"
```

Checklist antes de pedir revisión:

- [ ] `EstadosPagos` sembrada, con nombres coordinados con el módulo de pagos
- [ ] El kilometraje menor **rechaza** (no advierte: §2.b)
- [ ] Sin aceptación o sin confirmación de trabajos, no guarda
- [ ] La entrega, el estado de la orden y el historial se escriben en **una transacción**
      (`ROLLBACK` verificado)
- [ ] **Una sola entrega por orden** (§2.e)
- [ ] El genérico del #71 **no puede** marcar `'Entregada'` (§2.c)
- [ ] El fallo **conserva lo escrito** en el diálogo
- [ ] El PR dice qué quedó fuera: la confirmación de trabajos no se persiste y la garantía **no se
      registra** (§2.a, §2.d)
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **Acá el kilometraje rechaza, en el #53 advierte** (§2.b). No unifiques las dos reglas.
2. **`EstadosPagos` está vacía y la FK es `NOT NULL`** (§2.f): sin semilla no hay `INSERT`.
3. **Dos de los once datos no tienen columna** (§2.a): decidí y decilo.
4. **No crees la garantía acá** (§2.d): es el #114.
5. **No hay índice único por orden** (§2.e): validalo con candado y anotá el pedido.
6. **El #71 tiene que cerrar `'Entregada'`** (§2.c).
7. **El camino de la orden a su recepción es indirecto** (§2.b): medilo antes de escribir el `JOIN`.
8. **Los procedimientos se aplican a mano.**
9. **En el PR usar `Closes #76`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. Lo que hay que cerrar antes de empezar son tres decisiones: **la confirmación de
trabajos** (§2.a), **la garantía** (§2.d) y **los nombres de `EstadosPagos`** (§2.f), que los comparte
con el módulo de pagos.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/76-registrar-entrega-del-vehiculo
# ... trabajo
git add -A && git commit -m "feat(api): registro de entrega del vehiculo (#76)"
git push -u origin feat/76-registrar-entrega-del-vehiculo
```
