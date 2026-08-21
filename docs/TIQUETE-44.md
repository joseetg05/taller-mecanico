# Arranque — #44 Registrar vehículo

> Documento de acción para el tiquete
> [#44 [VEH-01] Registrar vehículo](https://github.com/joseetg05/taller-mecanico/issues/44).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/TIQUETE-40.md` (el molde de alta) y este documento
> completo, porque **hay un bloqueo de datos que conviene resolver antes de escribir** (§2.a).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `vehiculos`.

---

## 1. Dónde encaja

```
Fase 2 — Clientes y vehículos
#40 … #43   clientes
#44 Registrar vehículo (VEH-01)      ← este
#45 Modificar/estado   #46 Consultar y buscar   #47 Historial   #48 Catálogos
```

Depende de clientes (#40): un vehículo **necesita** un cliente. Y depende de algo más que el tablero
pone después: **los catálogos del #48**.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Pedir cliente, placa, VIN, marca, modelo, año, tipo, combustible, color, cilindraje, kilometraje, fecha e observaciones | Por construir. **Cinco de esos campos son catálogos vacíos** (§2.a) |
| 2 — Filtrar modelos por marca | Por construir; `ModelosVehiculos.MarcaID` lo permite |
| 3 — `'Debe completar los campos obligatorios.'` | Por construir; literal ya existente |
| 4 — `'Ya existe un vehículo con esa placa o VIN.'` | Por construir, y **la base no lo impide** (§2.b) |
| 5 — `POST /api/vehiculos` y `'Vehículo creado correctamente.'` | Por construir |
| 6 — `sp_Vehiculos_Insertar` en `sql/procedimientos/vehiculos.sql` | Archivo nuevo |
| 7 — Diseño | Por construir |

### a) El bloqueo: los cinco catálogos están vacíos

`Vehiculos` exige `MarcaID`, `ModeloID`, `TipoVehiculoID`, `TipoCombustibleID` y
`CategoriaVehiculoID`. Medido ahora:

```
MarcasVehiculos      0 filas
ModelosVehiculos     0 filas
TiposVehiculos       0 filas
TiposCombustible     0 filas
CategoriasVehiculos  0 filas
```

**No se puede registrar un vehículo hasta que esas tablas tengan datos**, y su pantalla es el #48, que
el tablero pone cuatro tiquetes después. Tres salidas:

- **Hacer el #48 primero** y cambiar el orden del tablero. Es lo más limpio: el alta de vehículos
  queda usable de verdad el día que se termina.
- **Sembrar los catálogos** en este tiquete —unas marcas, modelos, tipos, combustibles y categorías
  reales— con el patrón de la semilla del #35, y que el #48 después administre lo sembrado. Rinde
  rápido y no bloquea.
- Insertar filas a mano por SQL sólo para probar. Alcanza para cerrar el tiquete y deja el problema
  para el siguiente.

**Recomendado: la segunda**, con la semilla creada por procedimiento y sin pisar lo existente, y
decirlo en el PR. Sea cual sea, **hay que decidirlo antes de escribir el diálogo**, porque el criterio
1 pide cinco desplegables que hoy no tienen nada que mostrar.

Y un detalle de nombres que muerde en los `JOIN`: la PK de `CategoriasVehiculos` se llama
**`CatVehiculoID`**, no `CategoriaVehiculoID` como la columna de `Vehiculos`.

### b) Placa y VIN no son únicos en la base

`Vehiculos` tiene **un solo índice: la PK**. No hay restricción única sobre `Placa` ni sobre `VIN`.

Es la tercera vez que aparece este patrón —el correo en usuarios (#32), la identificación en clientes
(#40)— así que ya hay molde: el chequeo va en `sp_Vehiculos_Insertar` **y** en
`sp_Vehiculos_Actualizar` (#45) excluyendo al propio vehículo, sin distinguir mayúsculas.

Con un matiz propio: **el VIN es opcional** (`VIN` admite nulos) y la placa no. Dos vehículos sin VIN
no son un duplicado — el mismo cuidado que se tuvo con los correos nulos en el #32.

### c) Lo que ya está resuelto y se copia

- El molde de alta del #40: procedimiento con validaciones y su rango de códigos, literales
  centralizados, `@SinEtiquetas()` (#39), `detalleDelFallo`, mock alineado.
- **El desplegable dependiente** (criterio 2) es nuevo en el proyecto, pero el patrón de "sólo activos,
  más el ya asignado" ya está tres veces (roles, empleados, y clientes en el #41): los modelos se
  filtran por marca **y** por estado activo, incluyendo el ya asignado al editar.
- `Vehiculos.FechaIngresoRegistro` la pone la base, como `FechaRegistro` en clientes.

### d) Falta un permiso

El catálogo tiene `vehiculos/consultar`, `vehiculos/registrar` y `vehiculos/modificar`. **No hay
`vehiculos/desactivar`**, y el #45 pide cambiar estado y eliminar. Este tiquete sólo necesita
`registrar`, pero conviene **decidirlo acá** —usar `vehiculos/modificar` para el estado, o agregar la
clave al catálogo del #22— y dejarlo escrito, porque el #45 se topa con eso de entrada.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre el diálogo de alta, el sistema debe pedir cliente, placa, VIN, marca,
   modelo, año, tipo de vehículo, tipo de combustible, color, cilindraje, kilometraje, fecha de
   ingreso y observaciones (VEH-01, RF-019).
2. Cuando selecciona una marca, el sistema debe filtrar el desplegable de modelos para mostrar solo
   los de esa marca.
3. Cuando intenta guardar sin cliente, placa o marca y modelo, el sistema debe mostrar
   `'Debe completar los campos obligatorios.'` y no guardar.
4. Cuando la placa o el VIN ya están registrados, el sistema debe mostrar
   `'Ya existe un vehículo con esa placa o VIN.'` y no guardar (regla de negocio 1).
5. Cuando guarda con datos válidos, el sistema debe persistir el vehículo mediante
   `POST /api/vehiculos` y mostrar `'Vehículo creado correctamente.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Vehiculos_Insertar`—, versionados en
   `sql/procedimientos/vehiculos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) Los datos de los catálogos

Lo de §2.a, decidido primero.

### b) `sql/procedimientos/vehiculos.sql` con `sp_Vehiculos_Insertar`

Encabezado con propósito y **rango de códigos de error propio** (usuarios usa 502xx, roles 501xx,
clientes el que eligió el #40). Valida obligatorios, que las cinco FK existan y estén activas —un
vehículo no puede nacer con una marca desactivada— y **placa/VIN no repetidos** (§2.b).

### c) La API y el front

Entidad, DTO con los largos reales, endpoints con `vehiculos/registrar` y `vehiculos/consultar`,
pantalla `/vehiculos` con grilla y diálogo, el módulo agregado a `MODULOS` de `data/permisos.ts`, y el
buscador **por la entrada `global` de `filters`** desde el primer día.

El desplegable de cliente: **sólo clientes activos**, más el ya asignado al editar (§2.c). Es
justamente la regla que el #41 dejó escrita.

### d) El mock

`vehiculosLocal` con la misma validación y la semilla de catálogos, o la pantalla se desarrolla contra
desplegables vacíos.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# 0. los catálogos tienen que tener datos (§2.a)
Q "SELECT (SELECT COUNT(*) FROM MarcasVehiculos) AS marcas, (SELECT COUNT(*) FROM ModelosVehiculos) AS modelos,
          (SELECT COUNT(*) FROM TiposVehiculos) AS tipos, (SELECT COUNT(*) FROM TiposCombustible) AS combustibles,
          (SELECT COUNT(*) FROM CategoriasVehiculos) AS categorias"

# criterio 5
curl -s -b $C -X POST $A/vehiculos -H 'Content-Type: application/json' \
  -d '{"clienteId":1,"placa":"ABC123","vin":"1HGCM82633A004352","marcaId":1,"modeloId":1,"anio":2020,"tipoVehiculoId":1,"tipoCombustibleId":1,"categoriaVehiculoId":1,"color":"Rojo","kilometrajeActual":15000,"activo":true}'

# criterio 4: placa repetida, y VIN repetido con otra placa
curl -s -b $C -X POST $A/vehiculos -H 'Content-Type: application/json' -d '{"clienteId":1,"placa":"abc123","marcaId":1,"modeloId":1,"anio":2021,"tipoVehiculoId":1,"tipoCombustibleId":1,"categoriaVehiculoId":1,"activo":true}'
curl -s -b $C -X POST $A/vehiculos -H 'Content-Type: application/json' -d '{"clienteId":1,"placa":"XYZ789","vin":"1HGCM82633A004352","marcaId":1,"modeloId":1,"anio":2021,"tipoVehiculoId":1,"tipoCombustibleId":1,"categoriaVehiculoId":1,"activo":true}'

# dos vehículos SIN VIN no son duplicados
curl -s -b $C -X POST $A/vehiculos -H 'Content-Type: application/json' -d '{"clienteId":1,"placa":"AAA111","marcaId":1,"modeloId":1,"anio":2019,"tipoVehiculoId":1,"tipoCombustibleId":1,"categoriaVehiculoId":1,"activo":true}'
curl -s -b $C -X POST $A/vehiculos -H 'Content-Type: application/json' -d '{"clienteId":1,"placa":"BBB222","marcaId":1,"modeloId":1,"anio":2019,"tipoVehiculoId":1,"tipoCombustibleId":1,"categoriaVehiculoId":1,"activo":true}'
```

Checklist antes de pedir revisión:

- [x] Los cinco desplegables tienen opciones (los catálogos, resueltos) — sembrados por
      `sp_Vehiculos_SembrarCatalogos`: 10 marcas, 26 modelos, 8 tipos, 5 combustibles, 5 categorías.
      `GET /vehiculos/catalogos` los devuelve los cinco. La semilla es **idempotente**: correrla dos
      veces dio los mismos números
- [~] Elegir marca filtra los modelos, y cambiar de marca limpia el modelo elegido — los modelos
      vienen con su `marcaId` y `modelosDeLaMarca` filtra por él; `elegirMarca` limpia el modelo. Y el
      procedimiento **además** rechaza un modelo de otra marca (verificado: 400 `'El modelo
      seleccionado no corresponde a la marca elegida.'`). **El desplegable no se probó en el navegador**
- [x] Alta válida → `'Vehículo creado correctamente.'` — 201 con los cinco catálogos resueltos como
      texto (`marca: "Toyota"`, `modelo: "Corolla"`, …)
- [x] Placa repetida (con otra capitalización) y VIN repetido → `'Ya existe un vehículo con esa placa o
      VIN.'` — `'abc123'` contra `'ABC123'` → 409; VIN en minúsculas con otra placa → 409
- [x] **Dos vehículos sin VIN se pueden crear** (los nulos no son duplicados) — `AAA111` y `BBB222`,
      los dos 201
- [x] Sin cliente, sin placa o sin marca/modelo → `'Debe completar los campos obligatorios.'` — el
      literal exacto en los tres casos. Hubo que poner `message:` explícito en los ids del DTO: sin eso
      la API respondía `'clienteId must be a positive number'`, que no cumple el criterio
- [~] El desplegable de cliente ofrece **sólo activos** — `clientesDisponibles` filtra por `activo`, y
      la API **además** rechaza un cliente inactivo (verificado: 400 `'El cliente no existe o está
      inactivo.'` con el cliente 1, que está desactivado). El desplegable no se vio en el navegador
- [x] Una marca desactivada no se puede usar en un alta — desactivada a mano: 400 `'La marca
      seleccionada no existe o está inactiva.'`
- [x] `FechaIngresoRegistro` la puso la base — presente en las tres filas sin que la API la mande
- [x] `<script>` en observaciones o color se rechaza (#39) — 400 `'El texto no puede contener etiquetas
      HTML.'`, también en la placa
- [x] Sin `vehiculos/registrar`: sin botón y `POST` 403; sin `vehiculos/consultar`: sin menú y `GET` 403
      — `qa_mecanico` (tiene consultar, no registrar): GET 200, catálogos 200, POST **403**.
      `qa_operador` (ninguno): GET **403**
- [x] El buscador de la grilla nueva funciona (probarlo escribiendo) — ejecutado contra
      `FilterService.filters[CONTAINS]` con los `globalFilterFields` reales: `abc`, `TOYOTA`,
      `corolla`, `jose`, `PÉREZ`, `1HGCM`, `l200` encuentran lo que deben; `zzz` nada. Un VIN en `null`
      no lo rompe. **Escribir en el navegador sigue pendiente**
- [~] Modo mock con los mismos mensajes — `vehiculosLocal` replica las cuatro reglas (obligatorios,
      cliente activo, placa repetida, VIN sólo si viene) y `CATALOGOS_DE_VEHICULOS` tiene los mismos
      nombres que la semilla de la base. No ejercitado (`.env.local` apunta a la API)
- [x] `sys.dm_exec_procedure_stats` muestra `sp_Vehiculos_Insertar`; `sys.tables` en **76** — los cinco
      procedimientos con `execution_count > 0`, y 76 tablas
- [x] `npx tsc --noEmit` y `npm run lint` limpios — en `apps/web` y `apps/api`

---

## 6. Trampas

1. **Los cinco catálogos están vacíos**: sin resolver §2.a, el alta no se puede ni probar.
2. **Placa y VIN no son únicos en la base**: lo impone el procedimiento, y también en la edición (#45).
3. **El VIN es opcional**: dos vehículos sin VIN no son un duplicado.
4. **`CategoriasVehiculos.CatVehiculoID`** no se llama como la columna que la referencia.
5. **Cliente activo solamente** en el desplegable, con el ya asignado al editar (regla del #41).
6. **No hay `vehiculos/desactivar`** en el catálogo de permisos (§2.d): decidirlo acá le ahorra el
   tropiezo al #45.
7. **El buscador por `filters`**, no por la prop `globalFilter`.
8. **Los procedimientos se aplican a mano**; `vehiculos.sql` es un archivo nuevo.
9. **En el PR usar `Closes #44`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Los 5 puntos se justifican por los trece campos del criterio 1 y el desplegable dependiente. Pero
**el trabajo que puede desbordar es §2.a**: si los catálogos se resuelven sembrando, son un par de
horas; si se decide hacer el #48 antes, este tiquete queda esperando.

Decidir eso primero, y anotar en el PR la decisión del permiso de §2.d.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/44-registrar-vehiculo
# ... trabajo
git add -A && git commit -m "feat(api): alta de vehiculos con procedimiento y validaciones (#44)"
git push -u origin feat/44-registrar-vehiculo
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
