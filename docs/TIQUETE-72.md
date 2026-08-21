# Arranque — #72 Consultar órdenes de trabajo

> Documento de acción para el tiquete
> [#72 [ORD-10]](https://github.com/joseetg05/taller-mecanico/issues/72).
> Leer antes: `docs/TIQUETE-64.md` (la lista de cotizaciones, que tiene los mismos tres problemas
> resueltos) y `docs/TIQUETE-65.md` (que ya dejó una lista básica).
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `ordenes`.

---

## 1. Dónde encaja

Es la **sexta lista** de la serie, y ya no hay nada que inventar: el patrón está hecho —filtros del
lado del servidor, tres estados de grilla, bandera calculada, `Reintentar`—. Lo que este tiquete agrega
sobre la lista que el #65 ya dejó son **los filtros, la marca de atrasada y el atajo del Mecánico**.

Dos de sus tres problemas ya los pagó el #64: **los ids de estado** y **el rango de fechas**. Leelo
antes: son literalmente los mismos.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Nueve columnas, con **mecánicos asignados** y **total** | La lista del #65 trae siete; faltan dos (§2.a) |
| 2 — Filtrar por estado, mecánico, cliente y rango | El #65 ya filtra por estado y prioridad (§2.b) |
| 3 — Destacar las atrasadas | Bandera calculada, como `EstaVencida` del #60 (§2.c) |
| 4 — Atajo «mis órdenes» para el Mecánico | Por construir; **necesita el puente usuario→empleado** (§2.d) |
| 5 — Literal de fallo y reintentar | Por construir |
| 6 — `sp_OrdenesTrabajo_Listar`, `_Obtener` | **Ya existen** del #65: se extienden, no se duplican |

### a) Las dos columnas nuevas cuestan distinto

- **El total** es la suma del detalle (§2.e del #68) y, desde el #69, incluye la mano de obra. **Usá
  la misma fórmula que el #43 y el #47**, o las pantallas se contradicen. Es el error más fácil de
  cometer acá.
- **Los mecánicos asignados** son una lista por fila. `EmpleadosXOrdenTrabajo` puede tener varias filas
  por orden, así que en un listado hay dos formas: `STRING_AGG` (un texto: *"Luis Mora, Ana Solís"*) o
  `FOR JSON PATH` (un arreglo).
  → **Recomendación: `FOR JSON PATH`**, porque el criterio 4 va a querer filtrar por mecánico y el
  front va a querer mostrar chips. Y **acordate de `enIsoUtc`** si alguna fecha viaja ahí adentro: es
  el defecto que el #65 pagó (`docs/GUIA-TECNICA.md` §11.3).

### b) Los filtros: dos ya están, dos faltan, y uno tiene trampa

`sp_OrdenesTrabajo_Listar` ya acepta estado y prioridad. Faltan **cliente**, **mecánico** y **rango de
fechas**.

- **El de mecánico** no es `EmpleadoResponsableID` —las órdenes no tienen responsable— sino
  `EXISTS (SELECT 1 FROM EmpleadosXOrdenTrabajo …)`. Es el mismo caso que el #59 resolvió con los
  diagnósticos: filtrar por el responsable dejaba afuera a los asignados.
- **El de rango**: si el filtro es un calendario que manda un día suelto (`?desde=2026-08-20`), **hay
  que traducir el borde del día del taller a UTC** con `AT TIME ZONE`, exactamente como lo arregló el
  #64. Si en cambio el front manda un instante ISO completo, no hace falta. **Decidilo y sé
  consistente con lo que hace la pantalla.**

### c) «Atrasada» se calcula, y hay que definir qué cuenta como tal

El criterio 3 dice *"supera su fecha estimada de entrega sin estar finalizada"*.

- `FechaEstimadaEntrega` es **nullable**: una orden sin fecha estimada **no está atrasada**, no es
  atrasada por omisión. Cuidado con `NULL < GETDATE()`.
- *"Sin estar finalizada"*: ¿cuáles estados cuentan como cerrados? Con los diez del #71, lo razonable
  es que **`Finalizada`, `Facturada`, `Entregada` y `Cancelada`** no se destaquen.
  → **Y no lo compares por nombre suelto**: mejor una lista explícita en el procedimiento, con el
  comentario de por qué. El #64 aprendió que comparar por nombre de estado se rompe en silencio cuando
  alguien agrega uno.
- El «hoy» es el **del servidor de base**, no del navegador.

Devolvela como columna calculada (`EstaAtrasada BIT`) igual que `EstaVencida` del #60: así el resaltado
y cualquier filtro futuro usan la misma definición.

### d) El atajo del criterio 4 necesita saber qué empleado es el usuario

*"Cuando el usuario autenticado es Mecánico"*. El puente es `Usuarios.EmpleadoID` — existe y **no tiene
índice único** (medido). El #69 se topa con lo mismo.

→ **Recomendación:** no un filtro distinto sino **el mismo filtro de mecánico**, precargado con el
empleado del usuario cuando la sesión tiene uno. Así hay un solo camino en el procedimiento y el atajo
es sólo comodidad en la pantalla.

Y si el usuario **no** tiene empleado vinculado, el atajo simplemente no se ofrece: no es un error.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/ordenes`, el sistema debe listar número, cliente, vehículo, fecha de
   apertura, fecha estimada de entrega, prioridad, mecánicos asignados, total y estado (ORD-10,
   RF-040).
2. Cuando filtra por estado, mecánico, cliente o rango de fechas, el sistema debe actualizar la lista
   con ordenamiento y paginación (RF-078).
3. Cuando una orden supera su fecha estimada de entrega sin estar finalizada, el sistema debe
   destacarla como atrasada.
4. Cuando el usuario autenticado es Mecánico, el sistema debe permitirle filtrar rápidamente las
   órdenes que tiene asignadas.
5. Si la consulta falla, el sistema debe mostrar `'No se pudieron cargar las órdenes, intente
   nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_OrdenesTrabajo_Listar`,
   `sp_OrdenesTrabajo_Obtener`—, versionados en `sql/procedimientos/ordenes.sql`; el ORM no debe emitir
   INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_OrdenesTrabajo_Listar` extendido**: tres filtros nuevos, el total, los mecánicos anidados y
  `EstaAtrasada`.
- **`GET /ordenes`** con los query params, documentados con `@ApiQuery({ required: false })` — si no,
  Swagger los marca obligatorios (lo aprendimos montando la documentación).
- **Front**: panel de filtros, fila resaltada con **tag además del color** (el color solo no es
  accesible; es lo que hizo el #64), el atajo «mis órdenes», y los **tres estados de grilla**
  distinguidos —sin datos, sin coincidencias, carga fallida—.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -b $C "$A/ordenes" | head -c 600

# los filtros, solos y combinados
curl -s -b $C "$A/ordenes?estadoOrdenId=<x>"
curl -s -b $C "$A/ordenes?empleadoId=2003"
curl -s -b $C "$A/ordenes?clienteId=2"
curl -s -b $C "$A/ordenes?desde=2026-08-01&hasta=2026-08-31"
curl -s -b $C "$A/ordenes?clienteId=2&empleadoId=2003"

# §2.b: el filtro de mecánico incluye a los asignados (no hay responsable)
Q "SELECT OrdenTrabajoID, EmpleadoID FROM EmpleadosXOrdenTrabajo"

# criterio 3: una atrasada, una sin fecha y una finalizada
Q "UPDATE OrdenesTrabajo SET FechaEstimadaEntrega=DATEADD(DAY,-3,SYSUTCDATETIME()) WHERE OrdenTrabajoID=<a>"
Q "UPDATE OrdenesTrabajo SET FechaEstimadaEntrega=NULL WHERE OrdenTrabajoID=<b>"
curl -s -b $C "$A/ordenes" | python3 -c 'import json,sys;[print(o["codigo"],o["estaAtrasada"]) for o in json.load(sys.stdin)]'

# el total coincide con las otras dos pantallas
curl -s -b $C $A/clientes/<cliente>/reparaciones
curl -s -b $C $A/vehiculos/<vehiculo>/historial

# criterio 5
Q "EXEC sp_rename 'dbo.sp_OrdenesTrabajo_Listar','sp_OT_off'"
# abrir /ordenes en el navegador: banner + Reintentar
Q "EXEC sp_rename 'dbo.sp_OT_off','sp_OrdenesTrabajo_Listar'"
```

Checklist antes de pedir revisión:

- [ ] Las nueve columnas, con los mecánicos y el total
- [ ] **El total coincide** con el del #43 y el #47
- [ ] Los cuatro filtros funcionan **combinados**
- [ ] El de mecánico usa `EmpleadosXOrdenTrabajo`, no un responsable inexistente
- [ ] El rango de fechas está **decidido y consistente** con lo que manda la pantalla (§2.b)
- [ ] Una orden **sin fecha estimada no aparece atrasada**
- [ ] Una **finalizada, facturada, entregada o cancelada** tampoco
- [ ] El resaltado tiene **tag además de color**, y hay leyenda
- [ ] El atajo del Mecánico usa el mismo filtro, y **no se ofrece** si el usuario no tiene empleado
- [ ] Los **tres estados de grilla** se distinguen, y `Reintentar` recupera
- [ ] Los query params documentados como opcionales en Swagger
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **El total tiene que dar lo mismo que en las otras dos pantallas** (§2.a). Es el error más probable.
2. **No hay mecánico responsable en la orden** (§2.b): el filtro va por la tabla de asignaciones.
3. **El rango de fechas con un día suelto se corre seis horas** si no se traduce (§2.b). El #64 lo pagó.
4. **`FechaEstimadaEntrega` es nullable** (§2.c): sin fecha no hay atraso.
5. **No compares estados por nombre suelto** (§2.c).
6. **`Usuarios.EmpleadoID` no es único** (§2.d).
7. **Extendé los procedimientos del #65**, no crees otros con el mismo propósito.
8. **En el PR usar `Closes #72`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos: con el patrón de listas hecho, lo único con criterio propio es la definición de
«atrasada» (§2.c) y el atajo del Mecánico. **Hacelo después del #69**, para que el total ya incluya la
mano de obra y no haya que tocar la fórmula dos veces.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/72-consultar-ordenes-de-trabajo
# ... trabajo
git add -A && git commit -m "feat(web): lista de ordenes con filtros y marca de atrasada (#72)"
git push -u origin feat/72-consultar-ordenes-de-trabajo
```
