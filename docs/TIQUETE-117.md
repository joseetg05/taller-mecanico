# Arranque — #117 Resolver reclamo de garantía

> Documento de acción para el tiquete
> [#117 [GAR-04]](https://github.com/joseetg05/taller-mecanico/issues/117).
> Leer antes: `docs/TIQUETE-116.md` (§2.e: los nombres de estado son el contrato) y
> `docs/TIQUETE-63.md` (la conversión a orden de trabajo: el criterio 2 es ese mismo problema).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `garantias`,
> `ordenes`.

---

## 1. Dónde encaja

Cierra el módulo de garantías. **Y el criterio 2 lo conecta con órdenes de trabajo**, que es la parte con
más aristas: una orden «sin costo para el cliente».

---

## 2. Punto de partida

Medido:

```
ReclamosGarantias   ReclamoGarantiaID, GarantiaID, FechaReclamo, DescripcionProblema NULL,
                    Resolucion varchar NULL, FechaResolucion datetime2 NULL,
                    UsuarioRegistroID NOTNULL, EstadoReclamoGarantiaID NOTNULL
                    → **no hay UsuarioResuelveID, ni columna de resultado aparte**
Permisos            **ninguna clave de garantías existe** (§2.c)
```

| Criterio | Estado |
|---|---|
| 1 — Resultado (procede / no procede), descripción y fecha | El resultado va **en el estado** (§2.a) |
| 2 — Orden de trabajo asociada **sin costo** | «Sin costo» no tiene columna (§2.b) |
| 3 — Sin permiso: acción oculta **y 403** | **La clave hay que crearla** (§2.c) |
| 4 — Cambiar estado y guardar **usuario**, fecha y hora | **No hay columna para el usuario que resuelve** (§2.d) |
| 5 — Fallo → estado original | `ROLLBACK` |
| 6 — `sp_ReclamosGarantias_Resolver` | En `garantias.sql` |

### a) El «resultado» no es una columna: es el estado

No hay `Resultado` ni `Procede bit`. Lo que hay es `EstadoReclamoGarantiaID` + `Resolucion` (texto) +
`FechaResolucion`.

→ El resultado del criterio 1 se representa **con el estado**: `Procede` / `No procede`, los que el #116
§2.e siembra. Es coherente y no requiere pedir nada. **Los nombres son el contrato entre los dos
tiquetes**: acordalos una sola vez, porque un `Aprobado` de un lado y un `Procede` del otro rompe el flujo en
silencio.

Y validá: **un reclamo ya resuelto no se resuelve otra vez**. `EstadoReclamoGarantiaID` con
`WITH (UPDLOCK, HOLDLOCK)` dentro de la transacción; sin eso, dos clics dejan dos resoluciones y la última
gana sin dejar rastro de la primera.

`Resolucion` es `varchar` nullable → obligatoria por DTO y por procedimiento (criterio 1), con el largo real
verificado en `sys.columns`. Es el mismo caso que la descripción del #116 §2.b.

### b) El criterio 2: una orden «sin costo para el cliente»

*«Permitir generar una orden de trabajo asociada sin costo para el cliente.»* Tres huecos:

1. **No existe una marca de «sin costo»** ni en `OrdenesTrabajo` ni en sus líneas. Las órdenes se facturan
   por el #106, que toma los precios de las líneas.
   → Salidas: **líneas con precio cero** —se puede hoy, y el total sale cero—, o pedir
   `OrdenesTrabajo.EsGarantia bit` + `MotivoSinCosto`. → **Recomendación: precio cero implementado y la
   columna pedida.** Precio cero funciona; lo que no queda es la **razón** por la que esa orden no se cobró,
   que es exactamente para lo que sirve la columna. Y sin ella, el reporte «cuánto nos costó la garantía»
   del bloque de reportes no se puede hacer. Anotalo.
2. **¿Quién crea la orden?** `sp_OrdenesTrabajo_Insertar` ya existe (bloque #63/#66). → **Llamalo**; no
   escribas `OrdenesTrabajo` desde `garantias.sql`. Es la misma decisión que el #63 tomó al convertir la
   cotización, y la regla del proyecto: **un solo procedimiento inserta cada entidad**.
3. **¿El vehículo?** Una orden necesita vehículo. Si la garantía viene de una **venta**, no hay vehículo
   (#115 §2.a) → **el criterio 2 no aplica a garantías de venta**. Es un `IF`, no un error: ocultá la opción
   y decilo en el PR.

Y para que el `ROLLBACK` funcione: `sp_OrdenesTrabajo_Insertar` tiene que soportar el patrón de transacción
anidada. **Verificalo** antes de asumirlo; si abre y cierra su propia transacción, un fallo posterior deja
la orden creada y el reclamo sin resolver.

### c) El criterio 3 pide un permiso que no existe

Medido: **`Permisos` no tiene ninguna clave de garantías**. → Hay que crear `garantias/resolver` **y
asignarla en `PermisosXRoles`** — la lección del #44: la clave sola deja la acción inaccesible para todos,
incluido el administrador. Y el **#116 la necesita para su criterio 4** (notificar a quienes pueden
resolver), así que el nombre se acuerda entre los tres tiquetes de garantías **una sola vez**:
`garantias/consultar`, `garantias/registrar`, `garantias/resolver`.

Las dos mitades: acción oculta en el front **y** 403 en la API. Probá con `qa_operador` / `QaRev66!`.

### d) El criterio 4 pide el usuario y no hay columna

*«Guardar usuario, fecha y hora.»* `FechaResolucion` existe; **`UsuarioResuelveID` no** — sólo está
`UsuarioRegistroID`, que es quien **abrió** el reclamo, y pisarlo sería borrar un dato.

→ Igual que el motivo de anulación del #104: **la bitácora es el registro**, y por lo tanto acá es
**obligatoria y transaccional** (regla del #79), no best-effort.

Y las trampas conocidas: `Bitacoras.Descripcion` es `varchar(300)` **CP1252** → truncá contando el prefijo y
escribí `->`, nunca `→` (defecto que apareció en seis tiquetes).

Petición a anotar: `ReclamosGarantias.UsuarioResuelveID int NULL`. Es una columna y es fácil de defender.

### e) La fecha, y una diferencia con el #114

`FechaResolucion` es **`datetime2`**, no `date` como las de `Garantias`. → Acá **sí** aplica todo lo de UTC:
guardá con `aUtc()` en la entrada, serializá con `enIsoUtc` (`apps/api/src/common/fechas.ts`), y si el
criterio 1 deja al usuario elegir la fecha, recordá que SQL Server **descarta el offset** al convertir a
`datetime2`. En el mismo módulo hay columnas `date` y `datetime2` con reglas opuestas: mirá el tipo antes de
copiar código del #114.

---

## 3. Criterios de aceptación

1. Cuando el usuario resuelve un reclamo, el sistema debe pedir el resultado (procede o no procede), la
   descripción de la resolución y la fecha (GAR-04, RF-066).
2. Cuando el reclamo procede y requiere trabajo, el sistema debe permitir generar una orden de trabajo
   asociada sin costo para el cliente.
3. Cuando el usuario no tiene permiso para resolver reclamos, el sistema no debe mostrar la acción y la API
   debe rechazarla con 403.
4. Cuando la resolución se registra, el sistema debe cambiar el estado del reclamo, guardar usuario, fecha y
   hora, y mostrar `'Reclamo resuelto correctamente.'`
5. Si la resolución falla, el sistema debe mostrar `'No se pudo resolver el reclamo, intente nuevamente.'` y
   mantener el estado original.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos almacenados
   creados en este mismo tiquete —`sp_ReclamosGarantias_Resolver`—, versionados en
   `sql/procedimientos/garantias.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_ReclamosGarantias_Resolver`** (`@ReclamoGarantiaID`, `@EstadoDestinoID`, `@Resolucion`, `@Fecha`,
  `@GenerarOrden`, `@UsuarioID`, `@DireccionIp`): candado sobre el estado, actualiza, **bitácora dentro de la
  transacción** (§2.d) y, si corresponde, **llama a `sp_OrdenesTrabajo_Insertar`** (§2.b).
- **La clave `garantias/resolver`** creada y asignada (§2.c).
- **`POST /garantias/reclamos/:id/resolver`** con `PermisosGuard`.
- **Front**: en el detalle del reclamo, el `Dialog` con resultado, descripción obligatoria, fecha y la
  casilla de generar orden —oculta si la garantía viene de una venta (§2.b)—. Al terminar, si se creó la
  orden, **ofrecer abrirla** (patrón del #63).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt; O='Origin: http://localhost:3000'
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT PermisoID, Nombre FROM Permisos WHERE Nombre LIKE 'garantias%'"
Q "SELECT p.Nombre, r.Nombre FROM PermisosXRoles pr JOIN Permisos p ON p.PermisoID=pr.PermisoID
   JOIN Roles r ON r.RolID=pr.RolID WHERE p.Nombre='garantias/resolver'"
Q "SELECT EstadoReclamoGarantiaID, Nombre FROM EstadosReclamosGarantias"

# criterio 3
curl -s -c /tmp/op.txt -X POST $A/auth/login -H "$O" -H 'Content-Type: application/json' \
  -d '{"usuario":"qa_operador","contrasena":"QaRev66!"}' -o /dev/null
curl -s -b /tmp/op.txt -X POST $A/garantias/reclamos/1/resolver -H "$O" -H 'Content-Type: application/json' \
  -d '{"estado":"Procede","resolucion":"x"}' -w '\n%{http_code}\n'      # **403**

# criterio 1: sin resolución, 400
curl -s -b $C -X POST $A/garantias/reclamos/1/resolver -H "$O" -H 'Content-Type: application/json' \
  -d '{"estado":"Procede"}'

# criterios 1 y 4
curl -s -b $C -X POST $A/garantias/reclamos/1/resolver -H "$O" -H 'Content-Type: application/json' -d '{
  "estado":"No procede","resolucion":"El desgaste no esta cubierto por la garantia.","fecha":"2026-08-21T15:00:00Z"}'
Q "SELECT ReclamoGarantiaID, EstadoReclamoGarantiaID, Resolucion, FechaResolucion, UsuarioRegistroID
   FROM ReclamosGarantias"
Q "SELECT TOP 2 Descripcion, UsuarioID, Fecha FROM Bitacoras ORDER BY BitacoraID DESC"   # el usuario que resolvió

# §2.a: no se resuelve dos veces
curl -s -b $C -X POST $A/garantias/reclamos/1/resolver -H "$O" -H 'Content-Type: application/json' \
  -d '{"estado":"Procede","resolucion":"otra vez"}'

# criterio 2
curl -s -b $C -X POST $A/garantias/reclamos/2/resolver -H "$O" -H 'Content-Type: application/json' -d '{
  "estado":"Procede","resolucion":"Se repite el cambio de pastillas.","generarOrden":true}'
Q "SELECT TOP 1 OrdenTrabajoID, CodigoOrden, VehiculoID FROM OrdenesTrabajo ORDER BY OrdenTrabajoID DESC"
Q "SELECT TOP 3 PrecioUnitario FROM ServiciosXOrdenTrabajo ORDER BY ServicioOrdenTrabajoID DESC"   # **0**

# §2.b punto 3: garantía de venta → sin opción de orden
# §2.e: la fecha no se corre
Q "SELECT FechaResolucion, FechaResolucion AT TIME ZONE 'UTC'
      AT TIME ZONE 'Central America Standard Time' AS Local FROM ReclamosGarantias"

# criterios 5 y 6: ROLLBACK, con la bitácora transaccional
Q "EXEC sp_rename 'dbo.Bitacoras','B_off'"
curl -s -b $C -X POST $A/garantias/reclamos/3/resolver -H "$O" -H 'Content-Type: application/json' \
  -d '{"estado":"Procede","resolucion":"x"}' -o /dev/null -w '%{http_code}\n'
Q "SELECT EstadoReclamoGarantiaID, Resolucion FROM ReclamosGarantias WHERE ReclamoGarantiaID=3"  # **intacto**
Q "EXEC sp_rename 'dbo.B_off','Bitacoras'"

# y que la orden no quede huérfana si falla después
Q "SELECT COUNT(*) FROM OrdenesTrabajo"
```

Checklist antes de pedir revisión:

- [ ] El resultado se representa **con el estado**, y los nombres coinciden con los del #116 (§2.a)
- [ ] Un reclamo resuelto **no se resuelve dos veces** (§2.a)
- [ ] `Resolucion` obligatoria en DTO **y** procedimiento, con el largo real de la columna
- [ ] La orden se crea **llamando a `sp_OrdenesTrabajo_Insertar`**, no escribiendo la tabla (§2.b)
- [ ] Las líneas quedan en **precio cero**, y la petición de `EsGarantia` está anotada (§2.b)
- [ ] Las garantías **de venta** no ofrecen generar orden, y el PR lo dice (§2.b)
- [ ] Si el `ROLLBACK` ocurre después de crear la orden, **la orden no queda** (§2.b): probado
- [ ] La clave `garantias/resolver` **creada y asignada**; 403 probado con `curl` (§2.c)
- [ ] El usuario que resuelve queda en la **bitácora transaccional**, con `->` y 300 caracteres (§2.d)
- [ ] La petición de `UsuarioResuelveID` anotada (§2.d)
- [ ] `FechaResolucion` en UTC con `aUtc`/`enIsoUtc` — **distinto** de las `date` del #114 (§2.e)
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **Los nombres de estado son un contrato con el #116** (§2.a).
2. **No hay marca de «sin costo»** (§2.b): precio cero y la columna pedida.
3. **Escribir `OrdenesTrabajo` desde garantías** (§2.b): llamá al procedimiento dueño.
4. **Las garantías de venta no tienen vehículo** (§2.b): el criterio 2 no aplica.
5. **Sin transacción anidada, la orden queda huérfana** (§2.b).
6. **No hay `UsuarioResuelveID`** (§2.d): bitácora obligatoria y transaccional.
7. **`date` vs `datetime2` en el mismo módulo** (§2.e): reglas opuestas.
8. **Ninguna clave de garantías existe** (§2.c).
9. **En el PR usar `Closes #117`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y el criterio 2 es la mitad. Si aprieta el tiempo, la resolución sin generar orden es un
entregable completo y honesto: entregá eso y **decí** que el criterio 2 queda para un seguimiento.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/117-resolver-reclamo-garantia
# ... trabajo
git add -A && git commit -m "feat(garantias): resolucion de reclamos con orden de trabajo asociada (#117)"
git push -u origin feat/117-resolver-reclamo-garantia
```
