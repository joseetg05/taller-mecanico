# Arranque — #63 Convertir cotización en orden de trabajo

> Documento de acción para el tiquete
> [#63 [COT-06]](https://github.com/joseetg05/taller-mecanico/issues/63).
> Leer antes: `docs/TIQUETE-62.md` (define qué queda aprobado) y `docs/TIQUETE-65.md` (la otra puerta
> hacia la misma tabla).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `cotizaciones`,
> `ordenes`.

---

## 1. Dónde encaja

Es la bisagra del sistema: hasta acá todo era papeleo —cita, recepción, diagnóstico, cotización— y de
acá sale la **orden de trabajo**, que es donde el taller efectivamente trabaja. Y es el primer tiquete
que **crea registros de un módulo distinto al suyo**.

Ojo con el orden de implementación: este tiquete y el **#65** escriben en la misma tabla. Conviene hacer
el #65 primero (o al menos su procedimiento), porque el #63 puede reutilizar su lógica.

---

## 2. Punto de partida

Medido en la base (76 tablas, todas las de órdenes vacías):

```
OrdenesTrabajo          OrdenTrabajoID, CodigoOrdenTrabajo varchar(20) NOT NULL,
                        CotizacionID NOT NULL, ClienteID NOT NULL, VehiculoID NOT NULL,
                        FechaApertura NOT NULL, FechaEstimadaEntrega NULL,
                        Prioridad varchar(15) NOT NULL, EstadoOrdenID NOT NULL,
                        Observaciones varchar(300) NULL
ServiciosXOrdenTrabajo  OrdenTrabajoID, ServicioID, Cantidad, PrecioUnitario
RepuestosXOrdenTrabajo  OrdenTrabajoID, ProductoID, Cantidad, PrecioUnitario
EstadosOrdenTrabajo     EstadoOrdenTrabajoID, Nombre, Estado          -- 0 filas
HistorialEstadosOrdenesTrabajo  HistorialEstadoOTID, OrdenTrabajoID,
                        EstadoOrdenTrabajoID, UsuarioID, FechaHora, Observaciones  -- 0 filas
```

| Criterio | Estado |
|---|---|
| 1 — Botón visible sólo si está aprobada total o parcialmente | Por construir; depende del estado que fije el #62 |
| 2 — Crear la orden con consecutivo, copiando **sólo lo autorizado** | Por construir; **el mapeo de columnas no es 1 a 1** (§2.b) |
| 3 — No convertir si no está aprobada | Por construir |
| 4 — No generar dos órdenes de la misma cotización | Por construir; **hay que decidir cómo se detecta** (§2.c) |
| 5 — Literal y redirección al detalle | Por construir |
| 6 — `sp_Cotizaciones_ConvertirEnOrden` con transacción propia | Por construir |
| 7 — Diseño | Por construir |

### a) El consecutivo, y el estado inicial que no existe

`CodigoOrdenTrabajo` es el **cuarto de los cinco consecutivos** de la fase (citas, recepciones,
cotizaciones, órdenes, facturas). Se genera dentro del procedimiento, igual que en el #49.

Y `EstadosOrdenTrabajo` está **vacía**: no existe el `'Registrada'` que el #65 exige. Alguno de los dos
tiquetes tiene que sembrarla, con el ciclo completo que la fase va a necesitar
(`Registrada`, `En proceso`, `En espera de repuestos`, `Finalizada`, `Entregada`, `Cancelada`). Que lo
haga el que se implemente primero, y el otro sólo lo consuma.

Nombre a nombre, ojo: la columna es **`OrdenesTrabajo.EstadoOrdenID`** pero la llave es
**`EstadosOrdenTrabajo.EstadoOrdenTrabajoID`**. Es la misma clase de desalineación que en
`CategoriasVehiculos` (#44) — no da error, sólo confunde al escribir el JOIN.

### b) Copiar las líneas no es copiar: las columnas no coinciden

| Cotización | Orden |
|---|---|
| `ServiciosXCotizaciones(ServicioID, HorasManoObra, CostoManoObra, Aprobado)` | `ServiciosXOrdenTrabajo(ServicioID, Cantidad, PrecioUnitario)` |
| `ProductosXCotizaciones(ProductoID, Cantidad, PrecioUnitario, Aprobado)` | `RepuestosXOrdenTrabajo(ProductoID, Cantidad, PrecioUnitario)` |

Los repuestos calzan. **Los servicios no**: en la cotización un servicio tiene horas y costo de mano de
obra; en la orden tiene cantidad y precio unitario. Hay que decidir el mapeo y **escribirlo en el
procedimiento**, no improvisarlo:

- `Cantidad ← HorasManoObra` y `PrecioUnitario ← CostoManoObra / HorasManoObra`, o
- `Cantidad ← 1` y `PrecioUnitario ← CostoManoObra`.

La segunda es más simple y no pierde plata por redondeo (dividir y volver a multiplicar sí puede), pero
pierde las horas. La primera conserva la información y es la que el #47 y las órdenes por horas
necesitarían después. **Recomendación: la primera, con guarda para `HorasManoObra` nula o cero**
—ambas son nullable— cayendo a la segunda en ese caso.

Y el filtro que da sentido al tiquete: **`WHERE Aprobado = 1`**. Si se copian todas las líneas, el #62
entero pierde el propósito.

### c) Cómo se sabe que ya tiene orden

El criterio 4 no tiene bandera propia en `Cotizacion`. Pero **`OrdenesTrabajo.CotizacionID` es NOT
NULL**, así que la relación siempre existe y basta con

```sql
SELECT OrdenTrabajoID FROM OrdenesTrabajo WHERE CotizacionID = @CotizacionID
```

Eso además da el id que el criterio pide para *"ofrecer abrirla"*. Lo que **no** hay es un índice único
que lo impida a nivel de base: dos conversiones simultáneas pasarían las dos. Si se quiere cerrarlo de
verdad, el `UNIQUE` en `CotizacionID` es una línea — pero **`sql/esquema` no es nuestro** (dueño: la
otra persona), así que la validación va en el procedimiento y la carrera se anota como riesgo conocido.

### d) `CotizacionID` NOT NULL: el dato que rompe el #65

Vale adelantarlo acá porque se descubre midiendo esta tabla: **`OrdenesTrabajo.CotizacionID` no admite
nulos**, o sea que en el esquema **toda orden nace de una cotización**. El camino de este tiquete es el
único que la base soporta sin trampas, y el "Nueva orden" del #65 choca de frente con eso. Está tratado
en `docs/TIQUETE-65.md` §2.a; hay que resolverlo una vez, para los dos.

### e) Prioridad y fecha de entrega no vienen de la cotización

`Prioridad` es `NOT NULL` con CHECK `('Baja','Media','Alta')` —no hay tabla de prioridades— y la
cotización no la tiene. Así que la conversión tiene que **poner un valor**: o `'Media'` por defecto, o
pedirlo en el diálogo de conversión. `FechaEstimadaEntrega` sí es nullable, así que puede quedar vacía y
completarse después.

---

## 3. Criterios de aceptación

1. Cuando la cotización está aprobada total o parcialmente, el sistema debe mostrar el botón
   `'Convertir en orden de trabajo'` (COT-06, RF-034).
2. Cuando se convierte, el sistema debe crear la orden con número consecutivo único, copiando únicamente
   los servicios y repuestos autorizados en la aprobación (RF-035, RF-074).
3. Cuando la cotización no está aprobada, el sistema no debe permitir la conversión: debe mostrar
   `'Solo se puede convertir una cotización aprobada.'`
4. Cuando la cotización ya generó una orden, el sistema no debe permitir generar otra: debe mostrar
   `'Esta cotización ya tiene una orden de trabajo asociada.'` y ofrecer abrirla.
5. Cuando la conversión es exitosa, el sistema debe mostrar `'Orden de trabajo generada correctamente.'`
   y redirigir al detalle de la orden creada.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Cotizaciones_ConvertirEnOrden`—, versionados en
   `sql/procedimientos/cotizaciones.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer ROLLBACK completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **La semilla de `EstadosOrdenTrabajo`**, si el #65 no la hizo antes (§2.a).
- **`sp_Cotizaciones_ConvertirEnOrden`**: valida estado y no-duplicado, genera el consecutivo, inserta la
  cabecera, copia las líneas con `Aprobado = 1` haciendo el mapeo de §2.b, deja el primer registro en
  `HistorialEstadosOrdenesTrabajo` y devuelve el `OrdenTrabajoID`. Todo en una transacción con
  `ROLLBACK` completo.
- **`POST /cotizaciones/:id/convertir`** con el permiso **`ordenes/registrar`** —ese sí existe en el
  catálogo, al contrario de los de cotizaciones—.
- **Front**: botón condicionado al estado, diálogo con prioridad (§2.e), redirección al detalle de la
  orden, y el enlace "abrir la orden existente" del criterio 4.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 3: cotización no aprobada
curl -s -b $C -X POST $A/cotizaciones/<borrador>/convertir

# criterio 2: parcialmente aprobada (2 de 4 líneas)
Q "SELECT ServicioID, Aprobado FROM ServiciosXCotizaciones WHERE CotizacionID=<id>;
   SELECT ProductoID, Aprobado FROM ProductosXCotizaciones WHERE CotizacionID=<id>"
curl -s -b $C -X POST $A/cotizaciones/<id>/convertir -H 'Content-Type: application/json' -d '{"prioridad":"Media"}'
Q "SELECT CodigoOrdenTrabajo, CotizacionID, ClienteID, VehiculoID, Prioridad, EstadoOrdenID
   FROM OrdenesTrabajo WHERE CotizacionID=<id>"
Q "SELECT ServicioID, Cantidad, PrecioUnitario FROM ServiciosXOrdenTrabajo
   WHERE OrdenTrabajoID=<nueva>;
   SELECT ProductoID, Cantidad, PrecioUnitario FROM RepuestosXOrdenTrabajo
   WHERE OrdenTrabajoID=<nueva>"   -- deben ser SOLO las 2 aprobadas

# criterio 4: convertir dos veces
curl -s -b $C -X POST $A/cotizaciones/<id>/convertir
Q "SELECT COUNT(*) FROM OrdenesTrabajo WHERE CotizacionID=<id>"   -- 1

# el historial de estados quedó
Q "SELECT h.EstadoOrdenTrabajoID, e.Nombre, h.UsuarioID, h.FechaHora
   FROM HistorialEstadosOrdenesTrabajo h
   JOIN EstadosOrdenTrabajo e ON e.EstadoOrdenTrabajoID=h.EstadoOrdenTrabajoID
   WHERE h.OrdenTrabajoID=<nueva>"

# ROLLBACK: forzar fallo a mitad y confirmar que no queda nada
Q "SELECT COUNT(*) FROM OrdenesTrabajo; SELECT COUNT(*) FROM ServiciosXOrdenTrabajo"
```

Checklist antes de pedir revisión:

- [ ] Sólo se copian las líneas con `Aprobado = 1`
- [ ] El mapeo de servicios está decidido y escrito (§2.b), con guarda para horas nulas o cero
- [ ] El consecutivo de `CodigoOrdenTrabajo` es único y se genera **dentro** del procedimiento
- [ ] Convertir una cotización no aprobada se rechaza con el literal del criterio 3
- [ ] Convertir dos veces se rechaza con el literal del criterio 4 y devuelve el id de la orden existente
- [ ] `HistorialEstadosOrdenesTrabajo` tiene su primer registro con usuario y fecha
- [ ] Un fallo a mitad **no deja cabecera sin líneas** (ROLLBACK verificado)
- [ ] `Prioridad` respeta el CHECK `('Baja','Media','Alta')`
- [ ] Permiso `ordenes/registrar` exigido
- [ ] La bitácora registra la conversión
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **Copiar todas las líneas en vez de las aprobadas** anula el #62 entero.
2. **El mapeo servicio→orden no es 1 a 1** (§2.b): horas y costo de mano de obra contra cantidad y
   precio unitario.
3. **`EstadosOrdenTrabajo` está vacía**: sin semilla no hay estado inicial.
4. **`EstadoOrdenID` vs `EstadoOrdenTrabajoID`**: nombres desalineados entre tabla y llave.
5. **`OrdenesTrabajo.CotizacionID` es NOT NULL** (§2.d) — condiciona el #65.
6. **No hay índice único en `CotizacionID`**: la validación del criterio 4 vive en el procedimiento y la
   carrera queda como riesgo anotado (§2.c).
7. **`Prioridad` es obligatoria y no viene de la cotización** (§2.e).
8. **La transacción es explícita en el criterio 6**: cuatro tablas, un solo ROLLBACK.
9. **Los procedimientos se aplican a mano** después del checkout.
10. **En el PR usar `Closes #63`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos bien puestos. Lo que hay que decidir antes de escribir código son dos cosas del §2: el
**mapeo de las líneas de servicio** y **quién siembra `EstadosOrdenTrabajo`** (este tiquete o el #65).

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/63-convertir-cotizacion-en-orden
# ... trabajo
git add -A && git commit -m "feat(api): conversion de cotizacion aprobada en orden de trabajo (#63)"
git push -u origin feat/63-convertir-cotizacion-en-orden
```
