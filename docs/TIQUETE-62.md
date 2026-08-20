# Arranque — #62 Aprobar total o parcialmente y rechazar cotización

> Documento de acción para el tiquete
> [#62 [COT-04/05]](https://github.com/joseetg05/taller-mecanico/issues/62).
> Leer antes: `docs/TIQUETE-57.md` (la primera aprobación del sistema) y `docs/TIQUETE-60.md`.
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `cotizaciones`.

---

## 1. Dónde encaja

Es la **segunda aprobación** del sistema y la más compleja: el #57 aprobaba un registro entero, acá se
puede aprobar **línea por línea**. Y lo que quede aprobado es lo que el #63 convierte en orden de
trabajo, así que este tiquete define qué se va a trabajar de verdad.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Aprobación total o **parcial**, eligiendo qué líneas | Por construir; **el esquema lo previó** (§2.a) |
| 2 — Guardar usuario, fecha y hora de la resolución | Por construir; **acá sí hay columnas** (§2.b) |
| 3 — Rechazo con motivo y estado `'Rechazada'` | Por construir; el motivo, a bitácora |
| 4 — Advertir si está vencida y **permitir continuar** | Por construir; **es una advertencia** (§2.c) |
| 5 — Literales según el caso y bitácora | Por construir |
| 6 — `sp_Cotizaciones_RegistrarResolucion` | **Uno para tres operaciones** (§2.d) |
| 7 — Diseño | Por construir |

### a) La aprobación parcial ya tiene dónde guardarse

```
ServiciosXCotizaciones   ... Aprobado BIT NOT NULL
ProductosXCotizaciones   ... Aprobado BIT NOT NULL
```

La columna `Aprobado` por línea **existe en las dos tablas**, y es exactamente lo que el criterio 1
necesita. El #60 las inicializa; acá se marcan.

Dos decisiones:

- **Qué significa cada valor.** Medido: **las dos columnas son `BIT NOT NULL`**, o sea dos estados. Pero
  el flujo tiene tres: *sin resolver*, *aprobado* y *no aprobado*. Sin nulos, `0` significa las dos
  cosas, y la única forma de distinguirlas es **el estado de la cabecera**: si la cotización todavía no
  está resuelta, todos los `0` son "sin resolver"; si ya está resuelta, los `0` son "no aprobado". Hay
  que escribirlo así en el procedimiento y en el front, porque no hay tercer valor disponible.
- **Qué estado queda en la cabecera** cuando la aprobación es parcial. `'Aprobada'` a secas pierde el
  matiz; una `'Aprobada parcialmente'` necesita estar en `EstadosCotizaciones`. Lo simple y honesto:
  sembrar ese estado y usarlo, porque el #63 va a tener que saber que sólo parte está autorizada.

### b) Acá sí hay columnas de resolución

`Cotizacion` tiene **`UsuarioResuelveID`** y **`FechaResolucion`**. O sea que el criterio 2 se cumple
**en la tabla**, sin depender de la bitácora — al contrario del #57, donde `Diagnosticos` no las tenía.

Eso es una buena noticia y una inconsistencia del esquema que vale anotar: dos aprobaciones del mismo
sistema, una con columnas y otra sin ellas. La bitácora del criterio 5 va igual (AUD-01), pero acá es
**auditoría además del dato**, no en lugar del dato.

### c) El criterio 4 es una advertencia, como el kilometraje del #53

*"debe advertir … ¿Desea registrar la resolución de todos modos?"*. Igual que el #53: **el servidor no
puede rechazarlo**, porque el criterio permite continuar. Así que:

- la pantalla compara `FechaVencimiento` con hoy y pregunta;
- y el `POST` acepta una **marca explícita de confirmación**, para distinguir "el usuario aceptó" de "la
  advertencia no se mostró".

Sin esa marca, el criterio se cumple sólo si nadie llama a la API directo.

### d) Un procedimiento para tres operaciones

El criterio 6 nombra **uno**: `sp_Cotizaciones_RegistrarResolucion`. Pero las operaciones son tres
—aprobar total, aprobar parcial y rechazar— y tienen efectos distintos: dos marcan líneas, una pide
motivo.

Se puede resolver con un solo procedimiento que reciba el tipo de resolución y la lista de líneas
aprobadas (JSON, como el resto de la fase). Es lo que el criterio pide y es razonable: **una sola
transacción** que actualiza la cabecera, las líneas y deja el registro.

Y hay que definir la precondición: **¿desde qué estados se puede resolver?** Lo lógico es desde
`Enviada` y —si el #61 lo permitió— desde `Borrador`. Lo que no puede pasar es resolver dos veces: la
segunda vez tiene que dar el mensaje de "ya resuelta" que el #61 usa para bloquear la edición.

### e) Qué pasa con lo no aprobado

Pregunta que el issue no responde y el #63 va a necesitar: si el cliente aprueba 3 de 5 líneas, **¿las
otras 2 quedan en la cotización marcadas como no aprobadas, o se descartan?**

En el esquema quedan: la columna `Aprobado` distingue. Y eso es lo correcto —el documento conserva lo
que se ofreció y lo que se aceptó—. Conviene escribirlo, porque el #63 tiene que copiar **sólo las
aprobadas** a la orden.

---

## 3. Criterios de aceptación

1. Cuando el usuario aprueba una cotización, el sistema debe permitir aprobarla en forma total o parcial,
   seleccionando en el caso parcial qué servicios y repuestos quedan autorizados (COT-04, RF-033).
2. Cuando se registra la aprobación o el rechazo, el sistema debe guardar el usuario, la fecha y la hora
   de la resolución (RF-033).
3. Cuando se rechaza, el sistema debe pedir el motivo y cambiar el estado a `'Rechazada'` (COT-05).
4. Cuando la cotización está vencida, el sistema debe advertir
   `'La cotización está vencida. ¿Desea registrar la resolución de todos modos?'` antes de continuar.
5. Cuando la resolución se registra, el sistema debe mostrar `'Cotización aprobada correctamente.'` o
   `'Cotización rechazada correctamente.'` según corresponda, y registrar el evento en la bitácora.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Cotizaciones_RegistrarResolucion`—, versionados en
   `sql/procedimientos/cotizaciones.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Cotizaciones_RegistrarResolucion`** con el tipo de resolución, las líneas aprobadas en JSON, el
  motivo y el usuario: actualiza cabecera —estado, `UsuarioResuelveID`, `FechaResolucion`— y líneas, en
  una transacción.
- **El estado `'Aprobada parcialmente'`** en la semilla, si se toma la recomendación de §2.a.
- **`POST /cotizaciones/:id/resolucion`** con permiso propio. Ojo: **no hay permisos de cotizaciones en
  el catálogo** —octava vez en la fase— así que hay que decidir cuál se usa o agregarlos.
- **Front**: diálogo de resolución con selección de líneas, motivo obligatorio al rechazar, y la
  advertencia de vencimiento con su confirmación explícita (§2.c).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1: aprobación parcial de una de dos líneas
curl -s -b $C -X POST $A/cotizaciones/<id>/resolucion -H 'Content-Type: application/json' -d '{
  "tipo":"parcial","servicios":[1],"productos":[]}'
Q "SELECT ServicioID, Aprobado FROM ServiciosXCotizaciones WHERE CotizacionID=<id>;
   SELECT ProductoID, Aprobado FROM ProductosXCotizaciones WHERE CotizacionID=<id>"
Q "SELECT e.Nombre, c.UsuarioResuelveID, c.FechaResolucion FROM Cotizacion c
   JOIN EstadosCotizaciones e ON e.EstadoCotizacionID=c.EstadoCotizacionID WHERE c.CotizacionID=<id>"

# criterio 3: rechazo sin motivo
curl -s -b $C -X POST $A/cotizaciones/<otra>/resolucion -H 'Content-Type: application/json' -d '{"tipo":"rechazo"}'

# criterio 4: una cotización vencida
Q "UPDATE Cotizacion SET FechaVencimiento = DATEADD(DAY,-1,SYSDATETIME()) WHERE CotizacionID=<otra>"
curl -s -b $C -X POST $A/cotizaciones/<otra>/resolucion -H 'Content-Type: application/json' -d '{"tipo":"total"}'

# resolver dos veces
curl -s -b $C -X POST $A/cotizaciones/<id>/resolucion -H 'Content-Type: application/json' -d '{"tipo":"total"}'
```

Checklist antes de pedir revisión:

- [ ] Aprobación **total** marca todas las líneas; **parcial** sólo las elegidas
- [ ] El estado de la cabecera distingue total de parcial (§2.a)
- [ ] Con la cotización resuelta, un `Aprobado = 0` se lee como **no aprobado**, no como pendiente
- [ ] `UsuarioResuelveID` y `FechaResolucion` quedan guardados **en la tabla**
- [ ] El rechazo **exige motivo** y deja el estado `'Rechazada'`
- [ ] Una cotización **vencida** advierte y permite continuar con confirmación explícita
- [ ] Resolver dos veces se rechaza
- [ ] La bitácora registra la resolución con usuario e IP
- [ ] Los literales del criterio 5, según el caso
- [ ] Las líneas **no aprobadas quedan en el documento** marcadas como tales (§2.e)
- [ ] Después de resolver, la cotización **no se puede editar** (#61)
- [ ] El permiso quedó decidido (no hay claves de cotizaciones en el catálogo)
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **La aprobación parcial tiene tres valores por línea** —sin resolver, aprobada, no aprobada— y las
   columnas son `BIT NOT NULL`: el tercer estado sale del estado de la cabecera (§2.a).
2. **El estado de la cabecera tiene que distinguir total de parcial**, o el #63 no sabe qué copiar.
3. **Acá sí hay columnas de resolución** (§2.b): usarlas, y la bitácora **además**, no en lugar.
4. **La advertencia de vencimiento no rechaza**: necesita confirmación explícita hacia la API (#53).
5. **Resolver dos veces**: bloquearlo.
6. **Las líneas no aprobadas se conservan** (§2.e).
7. **No hay permisos de cotizaciones** en el catálogo — octava vez en la fase.
8. **Los procedimientos se aplican a mano.**
9. **En el PR usar `Closes #62`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y son de los mejor puestos de la fase: la aprobación parcial es genuinamente más compleja
que todo lo anterior. **La decisión que hay que tomar antes** es el estado de cabecera para
la aprobación parcial (§2.a) — condiciona directamente el #63.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/62-resolver-cotizacion
# ... trabajo
git add -A && git commit -m "feat(api): resolucion total o parcial de cotizaciones (#62)"
git push -u origin feat/62-resolver-cotizacion
```
