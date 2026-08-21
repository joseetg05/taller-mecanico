# Arranque — #59 Consultar diagnósticos

> Documento de acción para el tiquete
> [#59 [DIA-08] Consultar diagnósticos](https://github.com/joseetg05/taller-mecanico/issues/59).
> Leer antes: `docs/TIQUETE-52.md` (filtros en el servidor) y `docs/TIQUETE-55.md`.
> Estimación del tablero: 2 puntos, prioridad media, labels `frontend`, `diagnostico`.
> **Sexta vez** que un tiquete de consulta con label sólo-`frontend` pide procedimientos en su criterio 6.

---

## 1. Dónde encaja

Cierra el módulo de diagnóstico. Depende del #55, y su detalle (criterio 3) es la pantalla donde el #56,
#57 y #58 cuelgan sus acciones — conviene que **uno de los cuatro construya ese detalle** y los otros lo
usen, decidido de antemano.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Listar código, vehículo, cliente, mecánico, fecha, costo estimado y estado | Por construir; **`Diagnosticos` no tiene código ni cliente ni vehículo** (§2.a) |
| 2 — Filtrar por estado, mecánico y rango de fechas, con orden y paginación | Por construir; **filtros en el servidor** como el #52 |
| 3 — Detalle con problemas, pruebas, causas, recomendaciones, servicios, repuestos, mano de obra y tiempo | Por construir; §2.b |
| 4 — Sin permiso: sin menú y **403** | Por construir; `diagnosticos/consultar` existe |
| 5 — `'No se pudieron cargar los diagnósticos, intente nuevamente.'` con reintento | Por construir; bloque conocido |
| 6 — `sp_Diagnosticos_Listar`, `sp_Diagnosticos_Obtener` | Por construir |
| 7 — Diseño | Por construir |

### a) La lista pide datos que no están en la tabla

`Diagnosticos` tiene: `DiagnosticoID, RecepcionID, EmpleadoResponsableID, FechaHora,
ProblemasEncontrados, PruebasRealizadas, PosiblesCausas, Recomendaciones, ManoObraEstimadaHoras,
TiempoEstimadoReparacion, CostoEstimado, EstadoDiagnosticoID`.

El criterio 1 pide **código, vehículo y cliente**, y ninguno está ahí:

- **Código**: `Diagnosticos` **no tiene** `CodigoDiagnostico`. Los consecutivos existen en citas,
  recepciones, órdenes, cotizaciones y facturas — **no en diagnósticos**. Así que "código" tiene que ser
  otra cosa: lo natural es **el código de la recepción** (`Recepciones.CodigoRecepcion`), que es de donde
  nace el diagnóstico, o el `DiagnosticoID` mostrado como identificador. Hay que decidirlo y escribirlo;
  inventar un consecutivo nuevo sin columna donde guardarlo no es opción.
- **Vehículo y cliente**: se llegan por `RecepcionID` → `Recepciones.VehiculoID` / `ClienteID`, y de ahí
  a `Vehiculos.Placa` y `Clientes.Nombre`. Son **tres `JOIN` en cadena**, más el mecánico y el estado:
  cinco en total, resueltos en el procedimiento.

### b) El detalle necesita las tres listas del #55

Servicios, repuestos y mecánicos viven en los tres puentes. Y ya sabemos que **dos recordsets no
llegan**: van como JSON en la fila (patrón del #34, #43 y #54).

Ojo con lo que el #55 dejó decidido: **el precio no se guarda** en el diagnóstico. Así que el detalle
muestra los servicios y repuestos con **el precio vigente del catálogo** —y conviene que la pantalla lo
diga, para que nadie lo confunda con un precio congelado como el de las órdenes (#47)—.

### c) Los filtros, en el servidor

Como las citas (#52) y a diferencia de usuarios/roles/clientes/vehículos: los diagnósticos crecen sin
techo y el criterio pide **rango de fechas**. `sp_Diagnosticos_Listar` con `@Desde`, `@Hasta`,
`@EmpleadoID` y `@EstadoDiagnosticoID` opcionales.

### d) El detalle es compartido

El criterio 3 describe la pantalla donde el #56 pone "editar" y "cambiar estado", el #57 el botón
"Aprobar" y el #58 "Registrar rechazo". Cuatro tiquetes sobre la misma vista.

Conviene decidir **quién la construye**: lo natural es este, que es el de consulta, y que los otros tres
sólo agreguen sus acciones. Si cada uno la arma por su lado, hay cuatro versiones del detalle.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/diagnosticos`, el sistema debe listar código, vehículo, cliente, mecánico
   responsable, fecha, costo estimado y estado (DIA-08, RF-031).
2. Cuando filtra por estado, mecánico o rango de fechas, el sistema debe actualizar la lista con el
   resultado, con ordenamiento y paginación (RF-078).
3. Cuando abre el detalle, el sistema debe mostrar problemas, pruebas, causas, recomendaciones,
   servicios requeridos, repuestos necesarios, mano de obra y tiempo estimado.
4. Cuando el usuario no tiene permiso de consultar diagnósticos, el sistema no debe mostrar la opción en
   el menú y la API debe responder 403.
5. Si la consulta falla, el sistema debe mostrar
   `'No se pudieron cargar los diagnósticos, intente nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Diagnosticos_Listar`, `sp_Diagnosticos_Obtener`—,
   versionados en `sql/procedimientos/diagnosticos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Diagnosticos_Listar`** con los filtros de §2.c y los cinco `JOIN` de §2.a, y
  **`sp_Diagnosticos_Obtener`** con la misma forma más las tres listas en JSON (§2.b).
- **`GET /diagnosticos`** y **`GET /diagnosticos/:id`** con `diagnosticos/consultar`.
- **La pantalla** `/diagnosticos` con las siete columnas, los tres filtros, el detalle de §2.b y el
  bloque de error con reintento. Más el módulo en `MODULOS`.
- **La decisión de §2.a** sobre qué es el "código", escrita.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -b $C $A/diagnosticos | python3 -m json.tool | head -25
Q "SELECT OBJECT_NAME(object_id), execution_count FROM sys.dm_exec_procedure_stats
   WHERE OBJECT_NAME(object_id) IN ('sp_Diagnosticos_Listar','sp_Diagnosticos_Obtener')"

# criterio 2
curl -s -b $C "$A/diagnosticos?estado=Pendiente" | python3 -c 'import json,sys;print(len(json.load(sys.stdin)),"pendientes")'
curl -s -b $C "$A/diagnosticos?empleadoId=2&desde=2026-09-01&hasta=2026-09-30" | python3 -c 'import json,sys;print(len(json.load(sys.stdin)))'

# criterio 3
curl -s -b $C $A/diagnosticos/<id> | python3 -m json.tool | head -35

# criterio 4
curl -s -b /tmp/sinpermiso.txt -o /dev/null -w "sin permiso: %{http_code}\n" $A/diagnosticos
```

Checklist antes de pedir revisión:

- [x] Las siete columnas, con vehículo, cliente y mecánico como **texto** — código, vehículo (placa),
      cliente, mecánico responsable, fecha, costo estimado y estado. Los tres textos salen de **cinco
      `JOIN` en cadena** —`Diagnosticos → Recepciones → Clientes/Vehiculos`, más el mecánico y el
      estado— resueltos en el procedimiento
- [x] Queda escrito qué se muestra como "código" (§2.a) — **`Diagnosticos` no tiene
      `CodigoDiagnostico`**: los consecutivos existen en citas, recepciones, órdenes, cotizaciones y
      facturas, **no acá**. Se muestra el **código de la recepción** —de donde nace el diagnóstico, y el
      número que el cliente ya tiene anotado del #53— con el id del diagnóstico al lado
      (`REC-2026-0001 · D4`), para poder referirse a uno concreto cuando una recepción tiene más de uno.
      **Inventar un consecutivo no era opción**: no hay columna donde guardarlo
- [x] Los tres filtros funcionan solos y combinados; orden y paginación en todas las columnas — los ocho
      casos verificados. Y el filtro de mecánico incluye **a los asignados y no sólo al responsable**:
      si sólo mirara `EmpleadoResponsableID`, «los diagnósticos de Ana» dejaría afuera los que Ana
      trabajó sin serlo — y el criterio 4 del #55 existe justamente porque puede haber varios
- [x] El detalle trae las tres listas **en una sola lectura** (sin N+1) — `servicios=1 repuestos=1
      mecanicos=2` en un solo `EXEC`; las tres van como `FOR JSON PATH` anidado. `execution_count` sube
      1 por petición
- [x] El detalle indica que los precios son **los vigentes del catálogo**, no congelados — el aviso del
      #55 está en el detalle y en el diálogo: *«Los precios son los vigentes del catálogo y sirven para
      estimar. El precio en firme se congela en la cotización.»*
- [x] Sin `diagnosticos/consultar`: sin menú y `GET` **403** — `qa_operador` → 403
- [~] 5xx → el literal del criterio 5 con reintento que funciona — el literal es propio de la consulta
      (`'No se pudieron cargar los diagnósticos…'`) y el bloque con reintento es el del #42. **No se
      forzó un 5xx**
- [x] El detalle es **el mismo** que usan el #56, #57 y #58 (§2.d) — **una sola vista**: este tiquete la
      construyó y los otros tres sólo le agregaron sus acciones (editar y cambiar estado del #56,
      Aprobar del #57, Registrar rechazo del #58). No hay cuatro versiones del detalle
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — `diagnosticosLocal` aplica los
      mismos filtros, **incluido el de mecánico con la misma regla** (responsable o asignado). 76 tablas,
      tsc y lint limpios. No ejercitado

---

## 6. Trampas

1. **`Diagnosticos` no tiene código**: decidir qué se muestra y no inventar un consecutivo sin columna.
2. **Vehículo y cliente están a tres `JOIN`** de distancia, vía `Recepciones`.
3. **Las tres listas en una sola fila**: dos recordsets no llegan.
4. **Los precios del detalle son vigentes, no congelados** (#55 §2.a): decirlo en la pantalla.
5. **El detalle lo comparten cuatro tiquetes**: decidir quién lo construye.
6. **Filtros en el servidor**, como el #52.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #59`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Dos puntos para la pantalla; el criterio 6 es API — sexta vez con esta redacción de tablero, ya conviene
asumirlo al estimar.

Lo que puede sorprender es §2.a: **el criterio 1 pide tres datos que la tabla no tiene**, y dos se
resuelven con `JOIN` pero el "código" es una decisión.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/59-consultar-diagnosticos
# ... trabajo
git add -A && git commit -m "feat(api): listado y detalle de diagnosticos por procedimiento (#59)"
git push -u origin feat/59-consultar-diagnosticos
```
