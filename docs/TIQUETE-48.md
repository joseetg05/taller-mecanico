# Arranque — #48 Catálogos de vehículos

> Documento de acción para el tiquete
> [#48 [CAT-01..05] Catálogos de vehículos](https://github.com/joseetg05/taller-mecanico/issues/48).
> Leer antes: `docs/TIQUETE-44.md` (que hoy está bloqueado por esto) y `docs/TIQUETE-35.md`.
> Estimación del tablero: 8 puntos, prioridad media, labels `frontend`, `backend`, `catalogos`,
> `vehiculos`.

---

## 1. Dónde encaja

```
#44 Registrar vehículo   ← NO se puede usar sin esto (§2.a)
#48 Catálogos de vehículos (CAT-01..05)   ← este
```

**El tablero lo pone último del módulo y en la práctica es el primero.** Los cinco catálogos que este
tiquete administra son las cinco llaves foráneas obligatorias de `Vehiculos`: sin datos ahí, el alta
del #44 no funciona.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Una pestaña por catálogo, con alta, edición y estado | Por construir; **son cinco CRUD** (§2.b) |
| 2 — Modelo exige marca y no se repite dentro de la marca | Por construir; la FK existe (§2.c) |
| 3 — `'Debe ingresar el nombre.'` / `'Ya existe un registro con ese nombre.'` | Por construir |
| 4 — No eliminar si está asociado: `'No se puede eliminar: el registro está asociado a información histórica.'` | Por construir; **cada catálogo tiene sus propias dependencias** (§2.d) |
| 5 — Un elemento inactivo no se ofrece en altas pero sigue visible donde ya se usa | **El patrón ya existe tres veces** (§2.e) |
| 6 — Cuatro procedimientos por catálogo, en `catalogos-vehiculos.sql` | **Veinte procedimientos** (§2.b) |
| 7 — Diseño | Por construir |

### a) Este tiquete desbloquea el #44

Medido: las cinco tablas están **vacías**.

```
MarcasVehiculos 0 | ModelosVehiculos 0 | TiposVehiculos 0 | TiposCombustible 0 | CategoriasVehiculos 0
```

Si el #44 se hace primero, tiene que sembrarlas o quedarse sin poder probar el alta. Por eso conviene
**adelantar este tiquete** o, al menos, acordar quién siembra. Está anotado también en el #44.

### b) Son cinco CRUD y veinte procedimientos

Las cinco tablas son casi idénticas:

```
MarcasVehiculos      MarcaVehiculoID, Nombre, Estado
ModelosVehiculos     ModeloVehiculoID, MarcaID, Nombre, Estado
TiposVehiculos       TipoVehiculoID, Nombre, Estado
TiposCombustible     TipoCombustibleID, Nombre, Estado
CategoriasVehiculos  CatVehiculoID, Nombre, Estado
```

El criterio 6 pide `Insertar`, `Actualizar`, `CambiarEstado` y `Listar` **para cada uno**: veinte
procedimientos. Ahí está la mayor parte de los 8 puntos, y es trabajo repetitivo con una trampa: **la
tentación de un procedimiento genérico con el nombre de la tabla por parámetro**. Eso sería SQL
dinámico por concatenación, que el criterio 6 del **#39 prohíbe explícitamente**. Hay que escribir los
veinte, o cuatro por catálogo con nombres propios.

Del lado del front, en cambio, **sí conviene un solo componente parametrizado**: cinco pestañas que
comparten grilla, diálogo y validaciones, con el catálogo como configuración. Una pantalla, no cinco.

Ojo con los nombres: cada PK se llama distinto y **`CategoriasVehiculos` usa `CatVehiculoID`**, que no
coincide con `Vehiculos.CategoriaVehiculoID`.

### c) El criterio 2: unicidad por marca

`'Corolla'` puede existir en Toyota y en otra marca, pero no dos veces en Toyota. O sea que la
comparación es `LOWER(Nombre)` **más `MarcaID`**, no sólo el nombre. En los otros cuatro catálogos el
nombre es único a secas.

Y el desplegable de marca del alta de modelos: **sólo marcas activas**, más la ya asignada al editar
—el patrón de siempre—.

### d) El criterio 4: quién depende de cada catálogo

No es una sola pregunta, son cinco:

| Catálogo | Lo usan |
|---|---|
| `MarcasVehiculos` | `Vehiculos.MarcaID`, `ModelosVehiculos.MarcaID` **y probablemente productos** |
| `ModelosVehiculos` | `Vehiculos.ModeloID` |
| `TiposVehiculos` | `Vehiculos.TipoVehiculoID` |
| `TiposCombustible` | `Vehiculos.TipoCombustibleID` |
| `CategoriasVehiculos` | `Vehiculos.CategoriaVehiculoID` |

El criterio menciona "vehículos o productos", así que **hay que verificar las llaves foráneas reales
de cada tabla antes de escribir cada `Eliminar`** — el enunciado nombra dos casos y la base puede
tener más, como pasó en el #41 (siete tablas donde el criterio decía tres) y en el #45 (cuatro donde
decía dos). Una consulta a `sys.foreign_keys` por catálogo, y el conteo en el procedimiento.

Caso especial: **borrar una marca que tiene modelos**. No es "información histórica" pero igual la FK
lo rechaza. Conviene un mensaje que se entienda ("tiene modelos asociados") o aceptar el genérico del
criterio.

### e) El criterio 5 ya está resuelto tres veces

"No ofrecerlo en altas pero seguir mostrándolo donde ya se usa" es exactamente `rolesDisponibles`
(#24), `empleadosDisponibles` (#32) y lo que el #44 hace con clientes: **activos + el ya asignado**.
Acá aplica a los cinco desplegables del alta de vehículos, así que el #44 y este tiquete tienen que
coincidir. Si el #44 ya lo hizo, este sólo tiene que no romperlo.

### f) Falta decidir el permiso

El catálogo de permisos **no tiene claves de catálogos**: hay `vehiculos/*` e `inventario/*`, nada de
`catalogos/*`. Hay que decidir:

- reusar `vehiculos/modificar` —simple, pero un encargado de inventario que administra marcas no
  debería necesitar permiso de vehículos—;
- o agregar claves al catálogo del #22.

La historia de usuario habla de "Administrador o Encargado de inventario", así que la segunda opción
refleja mejor el enunciado. Cualquiera sirve, pero hay que escribirla — y es la tercera vez que un
tiquete de estas fases se topa con un permiso que no existe (#45 y #47 también).

---

## 3. Criterios de aceptación

1. Cuando el usuario abre la pantalla, el sistema debe ofrecer una pestaña por catálogo: marcas,
   modelos, tipos de vehículo, tipos de combustible y categorías, cada una con alta, edición y cambio
   de estado (CAT-01 a CAT-05, RF-022).
2. Cuando registra un modelo, el sistema debe exigir la marca a la que pertenece y no permitir dos
   modelos con el mismo nombre dentro de la misma marca.
3. Cuando intenta guardar sin nombre, el sistema debe mostrar `'Debe ingresar el nombre.'` y no
   guardar; si el nombre ya existe debe mostrar `'Ya existe un registro con ese nombre.'`
4. Cuando un elemento de catálogo está asociado a vehículos o productos existentes, el sistema no debe
   permitir eliminarlo: debe mostrar
   `'No se puede eliminar: el registro está asociado a información histórica.'` y ofrecer desactivarlo
   (RF-022, RF-077).
5. Cuando un elemento queda desactivado, el sistema no debe ofrecerlo en los desplegables de alta,
   pero debe seguir mostrándose en los registros que ya lo usan.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_MarcasVehiculos_*`, `sp_ModelosVehiculos_*`,
   `sp_TiposVehiculos_*`, `sp_TiposCombustible_*`, `sp_CategoriasVehiculos_*` (Insertar, Actualizar,
   CambiarEstado y Listar para cada catálogo)—, versionados en
   `sql/procedimientos/catalogos-vehiculos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) `sql/procedimientos/catalogos-vehiculos.sql`

Los veinte procedimientos, más los `Eliminar` que el criterio 4 necesita (el criterio 6 no los nombra,
pero sin ellos no hay borrado que restringir — la misma situación que el #41 con clientes). Un rango de
códigos de error propio y el encabezado con la lista, como los otros archivos.

**Sin SQL dinámico** (§2.b).

### b) La API

Un módulo `catalogos` con cinco recursos, o cinco módulos chicos. Recomendado: **uno** con rutas
`/catalogos/marcas`, `/catalogos/modelos`, etc., para que el front tenga un solo servicio y el permiso
se decida en un lugar (§2.f).

### c) El front

`/catalogos/vehiculos` con `TabView` y **un componente de catálogo reutilizable**: grilla + diálogo +
literales, parametrizado por catálogo. El de modelos es el único con un campo extra (marca) y una
validación distinta (§2.c), así que conviene que el componente acepte "campos extra" en vez de
duplicarse.

Y agregar el módulo a `MODULOS` de `data/permisos.ts` para el menú y la guarda.

### d) La semilla

Si este tiquete va antes del #44, **conviene sembrar valores reales** —unas marcas y modelos comunes,
los combustibles habituales, los tipos y categorías del enunciado— para que el alta de vehículos
funcione desde el primer día. Con el patrón del #35: por nombre faltante, sin pisar lo existente.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# antes de escribir: las dependencias reales de cada catálogo (§2.d)
Q "SELECT OBJECT_NAME(fk.referenced_object_id) AS catalogo, OBJECT_NAME(fk.parent_object_id) AS usadoEn
   FROM sys.foreign_keys fk
   WHERE fk.referenced_object_id IN (OBJECT_ID('dbo.MarcasVehiculos'), OBJECT_ID('dbo.ModelosVehiculos'),
     OBJECT_ID('dbo.TiposVehiculos'), OBJECT_ID('dbo.TiposCombustible'), OBJECT_ID('dbo.CategoriasVehiculos'))
   ORDER BY catalogo"

# criterio 2: el mismo modelo en dos marcas sí, dos veces en la misma no
curl -s -b $C -X POST $A/catalogos/modelos -H 'Content-Type: application/json' -d '{"marcaId":1,"nombre":"Corolla","activo":true}'
curl -s -b $C -X POST $A/catalogos/modelos -H 'Content-Type: application/json' -d '{"marcaId":2,"nombre":"Corolla","activo":true}'   # permitido
curl -s -b $C -X POST $A/catalogos/modelos -H 'Content-Type: application/json' -d '{"marcaId":1,"nombre":"corolla","activo":true}'   # rechazado

# criterio 4: con un vehículo usando la marca
curl -s -b $C -X DELETE $A/catalogos/marcas/1
```

Checklist antes de pedir revisión:

- [~] Las cinco pestañas con alta, edición y cambio de estado — `GET /catalogos-vehiculos` devuelve las
      cinco definiciones y los cinco `GET` responden (10 marcas, 26 modelos, 8 tipos, 5 combustibles, 5
      categorías). Alta, edición y estado verificados por API. **El render de las pestañas no se vio en
      el navegador**
- [x] Sin nombre → `'Debe ingresar el nombre.'`; repetido → `'Ya existe un registro con ese nombre.'`
      — 400 y 409 con los literales exactos, y el repetido probado con **otra capitalización**
      (`'sedán'` contra `'Sedán'`)
- [x] El mismo nombre de modelo **en dos marcas distintas se permite**; repetido en la misma, no —
      `'Corolla'` en Mazda: **201**; `'COROLLA'` otra vez en Mazda: **409**
- [x] Un modelo sin marca se rechaza — 400 `'Debe seleccionar la marca del modelo.'` Y al revés
      también: mandar `marcaId` a un catálogo que no la tiene responde 400 en vez de ignorarlo en
      silencio
- [x] Borrar un elemento en uso → el literal del criterio 4, y se ofrece desactivarlo — un tipo de
      vehículo con 3 vehículos: 400 `'No se puede eliminar: el registro está asociado a información
      histórica. Tiene 3 vehículo(s).'` La alternativa la ofrece el diálogo (front, no ejercitado)
- [x] Borrar un elemento **sin** uso funciona — 204
- [x] Borrar una marca **con modelos** da un mensaje entendible, no un 547 crudo — 400 `'... Tiene 3
      modelo(s).'` **Los propios modelos son una dependencia que el criterio 4 no nombra**, y sin
      contarla esto habría sido un 547
- [x] Un elemento desactivado **no aparece** en los desplegables del alta de vehículos, pero **sí** en
      el diálogo de un vehículo que ya lo usa — verificado de punta a punta y cruzando dos tiquetes:
      desactivado un tipo, `GET /catalogos-vehiculos/tipos` **sigue mostrándolo** (con `activo:false`)
      y `GET /vehiculos/catalogos` **ya no lo ofrece**. El `∪ { el ya asignado }` lo hace el
      `@VehiculoID` de `sp_Vehiculos_ListarCatalogos` (#44), no ejercitado en el navegador
- [x] Los veinte procedimientos aparecen en `sys.dm_exec_procedure_stats` al usarlos — son **treinta**:
      los 25 del criterio 6 más los 5 `_Validar` compartidos. Los ejercitados figuran; los cinco
      catálogos se probaron con `Listar`, `Insertar`, `Actualizar`, `CambiarEstado` y `Eliminar`
- [x] **Ningún procedimiento arma SQL por concatenación** (#39, criterio 6) — los 25 están escritos uno
      por uno con su tabla literal. Lo único que se compone es el **nombre** del procedimiento en el
      servicio (`sp_<Entidad>_<Operacion>`), a partir de una constante del código, y la clave que llega
      por la URL se valida contra una lista blanca antes: `/catalogos-vehiculos/inventado` responde 404
      `'El catálogo solicitado no existe.'`
- [x] El permiso quedó decidido y documentado (§2.f) — **tres claves nuevas**: `catalogos/consultar`,
      `catalogos/registrar` y `catalogos/desactivar`, asignadas a los roles que ya administran
      vehículos. `qa_mecanico` y `qa_operador` (que no las tienen) → 403 en GET, POST y DELETE
- [x] El alta de vehículos del #44 funciona con los catálogos sembrados — los cinco desplegables de
      `GET /vehiculos/catalogos` traen opciones, y el alta del #44 se probó contra ellos
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — el mock replica las dos
      reglas del criterio 3, la unicidad por marca del criterio 2 y el rechazo del criterio 4. 76
      tablas, tsc y lint limpios. **Una diferencia conocida del mock**: un catálogo agregado ahí no
      aparece en el alta de vehículos hasta recargar (ver `DUDAS` §48.e)

---

## 6. Trampas

1. **Este tiquete desbloquea el #44**: si el tablero se sigue al pie de la letra, el alta de vehículos
   queda sin poder probarse.
2. **Nada de procedimientos genéricos con el nombre de tabla por parámetro**: es SQL dinámico y el #39
   lo prohíbe. Veinte procedimientos escritos.
3. **En el front sí conviene un componente único** para las cinco pestañas: cinco copias es cinco
   veces el mantenimiento.
4. **La unicidad de modelo es por marca**, no global.
5. **`CategoriasVehiculos.CatVehiculoID`** no se llama como la columna que la referencia.
6. **Verificar las FK reales de cada catálogo** antes de escribir su `Eliminar`: el criterio nombra dos
   casos y la base suele tener más (pasó en el #41 y el #45).
7. **Una marca con modelos** no es "información histórica" pero igual bloquea el borrado.
8. **El permiso de catálogos no existe** (§2.f).
9. **Los procedimientos se aplican a mano**; el archivo es nuevo.
10. **En el PR usar `Closes #48`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Ocho puntos, y son honestos: veinte procedimientos más una pantalla con cinco pestañas. Pero **la
mitad del trabajo se ahorra decidiendo bien dos cosas**: un componente de catálogo reutilizable en el
front, y un módulo con cinco recursos en la API en vez de cinco módulos.

Y una recomendación de secuencia: **hacerlo antes del #44**. Cambia el orden del tablero, pero el #44
depende de esto y no al revés.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/48-catalogos-de-vehiculos
# ... trabajo
git add -A && git commit -m "feat(api): catalogos de vehiculos con sus procedimientos (#48)"
git push -u origin feat/48-catalogos-de-vehiculos
```
