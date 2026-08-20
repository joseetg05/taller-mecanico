# Arranque — #46 Consultar y buscar vehículos

> Documento de acción para el tiquete
> [#46 [VEH-04] Consultar y buscar vehículos](https://github.com/joseetg05/taller-mecanico/issues/46).
> Leer antes: `docs/TIQUETE-44.md` y **`docs/TIQUETE-42.md`** / `docs/TIQUETE-34.md`, que resolvieron
> el procedimiento de lectura, el reintento y el bug del buscador.
> Estimación del tablero: 2 puntos, prioridad media, labels `frontend`, `vehiculos`.
> **El label sólo-`frontend` no incluye el criterio 6**, que pide dos procedimientos. Cuarta vez.

---

## 1. Dónde encaja

Depende del #44. Es el **cuarto** tiquete de "listar con búsqueda, orden y paginación": usuarios
(#34), roles (#37), clientes (#42) y este. Todo está decidido; lo que hay que hacer es no repetir los
errores conocidos.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Listar placa, cliente, marca, modelo, año, kilometraje y estado | Por construir; **cliente, marca y modelo son FK** (§2.a) |
| 2 — Buscar por placa, VIN, cliente, marca o modelo, sin distinguir mayúsculas | Por construir; sale del filtro global si se hace bien |
| 3 — Paginar y ordenar por cualquier columna | Por construir; molde conocido |
| 4 — Filtrar por cliente muestra sólo los de ese cliente | Por construir; **es un filtro aparte del buscador** (§2.b) |
| 5 — `'No se pudieron cargar los vehículos, intente nuevamente.'` con reintento | Por construir; bloque ya escrito |
| 6 — `sp_Vehiculos_Listar`, `sp_Vehiculos_Obtener` | Por construir |
| 7 — Diseño | Por construir |

### a) La lista necesita texto, no identificadores

`Vehiculos` guarda `ClienteID`, `MarcaID` y `ModeloID`. El criterio 1 pide **cliente, marca y modelo**
como texto, así que los `JOIN` van **en el procedimiento** —con `Clientes`, `MarcasVehiculos` y
`ModelosVehiculos`— igual que el #43 resolvió el historial y el #34 los roles del usuario.

Consecuencia para el criterio 2: si el nombre del cliente y la marca vienen en la fila, **el buscador
del cliente puede filtrar por ellos sin ninguna consulta extra**. Si no vinieran, habría que buscar en
el servidor y ahí se pierde el "sin distinguir mayúsculas" gratis de PrimeReact.

### b) El criterio 4 es un filtro, no el buscador

*"Cuando filtra por cliente, el sistema debe mostrar únicamente los vehículos de ese cliente"* — eso no
es escribir en el buscador, es **un selector de cliente** que restringe la lista. Dos formas:

- **En el cliente**: un `Dropdown` de clientes que filtra la lista ya cargada. Simple, coherente con
  el resto de la pantalla, y no toca la API.
- **En el servidor**: `sp_Vehiculos_Listar @ClienteID = NULL` y un parámetro en el `GET`. Necesario el
  día que haya miles de vehículos, y **es lo que el #47 y las pantallas de citas van a querer** para
  traer "los vehículos de este cliente" sin traerlos todos.

Recomendado: **el parámetro opcional en el procedimiento** —cuesta lo mismo escribirlo ahora— y el
selector en la pantalla usándolo. Así el endpoint queda listo para el resto de las fases y no hay que
volver.

### c) Lo que se copia y lo que no hay que repetir

- **El buscador va por la entrada `global` de `filters`**, con `useMemo`. Con la prop `globalFilter`
  la pantalla queda en blanco al escribir: pasó en usuarios y en roles.
- **Tres estados de la grilla** (sin datos / sin coincidencias / falló la carga), como pidió el #42.
- **El bloque de error con reintento** en la pantalla, no un toast.
- **Sin N+1**: los `JOIN` en el procedimiento, no una consulta por fila.
- **Columnas enumeradas** en el `SELECT`, no `SELECT *`.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/vehiculos`, el sistema debe listar placa, cliente, marca, modelo, año,
   kilometraje y estado (VEH-04, RF-020).
2. Cuando escribe en el buscador, el sistema debe filtrar por placa, VIN, cliente, marca o modelo, sin
   distinguir mayúsculas.
3. Cuando la lista supera una página, el sistema debe paginar y permitir ordenar por cualquier columna
   (RF-078).
4. Cuando filtra por cliente, el sistema debe mostrar únicamente los vehículos de ese cliente (regla
   de negocio 2).
5. Si la consulta falla, el sistema debe mostrar
   `'No se pudieron cargar los vehículos, intente nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Vehiculos_Listar`, `sp_Vehiculos_Obtener`—,
   versionados en `sql/procedimientos/vehiculos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_Vehiculos_Listar`** con `@ClienteID` opcional (§2.b) y los `JOIN` de §2.a, y
  **`sp_Vehiculos_Obtener`** con la misma forma —una sola función de mapeo, como enseñó el #34—.
- Si el #44 dejó las lecturas por repositorio, este tiquete las pasa a procedimiento: **las dos
  juntas**, no una.
- **Front**: las siete columnas del criterio 1 (todas ordenables), buscador con los cinco campos del
  criterio 2, selector de cliente, tres estados y reintento.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1 y 6: la fila trae texto, no identificadores
curl -s -b $C $A/vehiculos | python3 -m json.tool | head -25
Q "SELECT OBJECT_NAME(object_id), execution_count FROM sys.dm_exec_procedure_stats
   WHERE OBJECT_NAME(object_id) IN ('sp_Vehiculos_Listar','sp_Vehiculos_Obtener')"

# criterio 4
curl -s -b $C "$A/vehiculos?clienteId=1" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(len(d),"vehiculos, todos del cliente 1:", all(v["clienteId"]==1 for v in d))'

# en el navegador, escribiendo de verdad:
#   una placa parcial, un VIN, el nombre del cliente, una marca y un modelo
#   'zzz' -> el mensaje de sin coincidencias
```

Checklist antes de pedir revisión:

- [x] Las siete columnas del criterio 1, con cliente/marca/modelo como **texto** — placa, cliente,
      marca, modelo, año, kilometraje y estado. Los tres textos los resuelven los `JOIN` del
      procedimiento; el kilometraje se agregó en este tiquete (el #44 mostraba combustible)
- [~] **El buscador funciona** (probarlo escribiendo) y filtra por los **cinco** campos del criterio 2
      — los cinco verificados ejecutando `FilterService.filters[CONTAINS]` con los
      `globalFilterFields` reales: placa (`abc`), VIN (`1hgcm`), cliente (`hermanos`), marca
      (`TOYOTA`, `mitsu`), modelo (`corolla`, `L200`); `zzz` no matchea. Un VIN en `null` no lo rompe.
      **Escribir en el navegador sigue pendiente**
- [x] Mayúsculas indistintas; y si hay marcas con acento, también — `JOSE` y `pérez` encuentran
      `'José Pérez'`; `TOYOTA` encuentra `'Toyota'`. Los acentos los resuelve `removeAccents` de
      PrimeReact **de los dos lados**
- [x] El filtro por cliente muestra sólo los de ese cliente, y limpiarlo devuelve todos — con dos
      clientes reales: `?clienteId=2` → `[ABC123, AAA111]`, `?clienteId=3` → `[QA46-111]`, sin filtro →
      los tres. Un cliente inexistente → lista vacía, no 404 (es un filtro, no una lectura de fila)
- [~] Todas las columnas ordenan en los dos sentidos — las siete llevan `sortable`, y las dos que usan
      `body` (kilometraje y estado) ordenan por el campo real y no por lo que muestran. No ejercitado en
      el navegador
- [~] Paginación con más de 10 vehículos — `paginator rows={10}`; en la base hay 3, así que la segunda
      página no se vio
- [x] Tres estados distintos: sin datos, sin coincidencias, falló la carga — y con un matiz que el
      criterio 4 obliga: **un filtro por cliente activo también cuenta como búsqueda**. Con el cliente
      filtrado y sin resultados, 'No hay vehículos cargados.' sería mentira
- [~] 5xx → el literal del criterio 5 **con botón que reintenta y funciona** — el bloque es el del #42
      y el 403 recorre el mismo camino; no se forzó un 5xx ni se hizo clic en Reintentar
- [x] Sin N+1: `sp_Vehiculos_Listar` una vez por lectura, sin consultas por fila — `execution_count`
      sube 1 por petición. Los seis `JOIN` van en la consulta, no en un bucle
- [x] Sin `vehiculos/consultar`: sin menú y `GET` 403 — verificado en el #44 con `qa_operador`
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — `vehiculosLocal.listar`
      acepta el mismo `clienteId` y filtra igual. 76 tablas, tsc y lint limpios. El mock no se ejercitó

---

## 6. Trampas

1. **El bug del buscador ya apareció dos veces**: `filters` con entrada `global`, y probarlo
   escribiendo.
2. **El criterio 4 no es el buscador**: es un filtro por cliente, y conviene que el procedimiento lo
   soporte porque el #47 y las citas lo van a necesitar.
3. **Texto, no identificadores**: los `JOIN` van en el procedimiento.
4. **Las dos lecturas juntas**: dejar `obtener()` con el ORM y `listar()` con procedimiento deja el
   módulo con dos criterios.
5. **Sin `SELECT *`**, para no publicar una columna nueva sin decidirlo.
6. **Los procedimientos se aplican a mano.**
7. **En el PR usar `Closes #46`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Dos puntos de frontend y un criterio 6 que es API — cuarta vez con la misma redacción de tablero. A
esta altura conviene asumirlo en la estimación en vez de descubrirlo.

Lo único con decisión propia es §2.b: **el filtro por cliente en el servidor o en el cliente**. Hacerlo
en el procedimiento ahora ahorra volver en la Fase 3.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/46-consultar-y-buscar-vehiculos
# ... trabajo
git add -A && git commit -m "feat(api): lecturas de vehiculos por procedimiento, buscador y filtro por cliente (#46)"
git push -u origin feat/46-consultar-y-buscar-vehiculos
```
