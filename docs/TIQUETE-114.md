# Arranque — #114 Registrar garantía

> Documento de acción para el tiquete
> [#114 [GAR-01]](https://github.com/joseetg05/taller-mecanico/issues/114).
> Leer antes: `docs/TIQUETE-95.md` (§2.a: el mismo tipo de choque entre el criterio y la tabla) y el
> documento de dudas #66–#90, donde se decidió **esperar a este tiquete** para la garantía de la entrega.
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `garantias`.

---

## 1. Dónde encaja

Abre el módulo de garantías. **Y hay una decisión previa esperando acá**: durante la revisión del bloque
#66–#90 se acordó que la garantía de la entrega de vehículo se resolvería en este tiquete, no en el #77.

---

## 2. Punto de partida

Medido — las cinco tablas están **vacías**:

```
Garantias                  GarantiaID, OrdenTrabajoID NULL, VentaID NULL, FechaInicio date NOTNULL,
                           FechaVencimiento date NOTNULL, Condiciones varchar NULL,
                           EstadoGarantiaID NOTNULL, Observaciones varchar NULL
                           → **no hay ProductoID ni ServicioID, ni ClienteID**
TiposCuberturasGarantias   TipoCuberturaGarantia, Nombre, Estado      (PK sin 'ID')
TiposCuberturaXGarantias   GarantiaID, TipoCuberturaGarantia          (PK compuesta)
EstadosGarantias           EstadoGarantiaID, Nombre, Estado
ConfiguracionesGenerales   PlazoGarantiasDefault int NULL             ← el criterio 4
```

| Criterio | Estado |
|---|---|
| 1 — Nueve datos, incluido **producto o servicio cubierto** | **No tiene columna** (§2.a) |
| 2 — Cuatro tipos de cobertura, varios a la vez | `TiposCuberturaXGarantias` es exactamente eso (§2.b) |
| 3 — Vencimiento anterior al inicio → literal | Comparación de `date`, sin zona (§2.c) |
| 4 — Sin vencimiento, calcularlo con el plazo configurado | `PlazoGarantiasDefault` existe y es **nullable** (§2.c) |
| 5 — Literales | Front |
| 6 — Dos procedimientos, `garantias.sql` nuevo | Rango nuevo (§2.e) |

### a) «Producto o servicio cubierto» no tiene dónde ir

El criterio 1 lo pide. `Garantias` sólo tiene `OrdenTrabajoID` y `VentaID` —el **documento**, no la línea—.
Es el mismo choque del #95 con `ContactosProveedores` y del #103 con la cantidad devuelta.

Lo que **sí** representa el esquema es la **cobertura por tipo** (`TiposCuberturaXGarantias`): «esta orden
tiene garantía de mano de obra y de repuestos instalados». O sea: la garantía es **del documento**, con
tipos de cobertura, no de una línea específica.

→ Dos salidas:

1. **Pedir `Garantias.ProductoID int NULL` y `Garantias.ServicioID int NULL`** (o una tabla de líneas
   cubiertas, que es más caro y menos probable que concedan). Es la petición correcta si el negocio quiere
   garantías por repuesto.
2. **Implementar la garantía a nivel de documento + tipos de cobertura**, que es lo que la tabla dice, y
   dejar el detalle en `Observaciones` cuando el usuario quiera precisar.

→ **Recomendación: (2) implementado y (1) pedida.** La cobertura por tipo cubre el criterio 2 completo y el
criterio 1 al 90 %; y una garantía «de la orden con cobertura de mano de obra» es exactamente lo que un
taller entrega en papel. **Decilo en el PR**, porque es visible.

**Y el cliente**: `Garantias` **no tiene `ClienteID`**. Sale por la orden (`OrdenTrabajoID` → vehículo →
cliente) o por la venta (`VentaID` → `ClienteID`). → El #115 lo necesita para su criterio 1: las dos rutas
hay que resolverlas en el procedimiento de consulta, y **una garantía sin orden ni venta no tendría
cliente**. → Exigí que **al menos una de las dos** venga llena; ningún criterio lo dice, pero sin eso la
garantía queda huérfana y el #115 no la puede listar.

### b) El criterio 2 encaja perfecto, con dos cuidados

`TiposCuberturaXGarantias` con PK compuesta `(GarantiaID, TipoCuberturaGarantia)`:

- **La PK impide duplicados sola** — la misma ventaja que el #95 aprovechó: mandar dos veces el mismo tipo
  da error de clave, no una fila repetida. Validalo antes con un mensaje claro, o filtrá duplicados del DTO.
- **`TiposCuberturasGarantias` está vacía**: sembrá los cuatro del criterio 2 con `NOT EXISTS` —
  `Servicios realizados`, `Mano de obra`, `Repuestos instalados`, `Productos vendidos`—. Y la PK se llama
  **`TipoCuberturaGarantia`**, sin `ID` (familia de la guía §11.7): un `JOIN` por analogía revienta con
  `Msg 207`. Igual `EstadosGarantias`, que **sí** lleva `ID` — o sea que en el mismo archivo hay una de cada
  forma. Cuidado al copiar y pegar.
- **`EstadosGarantias` vacía**: al menos `Vigente` y `Vencida` (los que el #115 diferencia) y `Anulada` si
  hace falta. Los nombres son el contrato del #115 y del #116.

### c) Las fechas: `date`, plazo nullable, y una trampa que acá **no** aplica

`FechaInicio` y `FechaVencimiento` son **`date`**, no `datetime2`. → **No hay zona horaria que convertir**:
la comparación del criterio 3 es directa y **no** hay que usar `AT TIME ZONE`. Es la única parte del
proyecto donde esa conversión sobra, y meterla desplaza las fechas un día. Notalo.

Criterio 4: `FechaVencimiento` es **`NOT NULL`**, así que si el usuario no la manda **hay que calcularla o
fallar**. `PlazoGarantiasDefault` es `int NULL` → si está nulo, no hay con qué calcular: el mensaje tiene
que decir que falta configurar el plazo, no reventar con un error de base. Probá ese caso.

El cálculo: `DATEADD(DAY, @Plazo, @FechaInicio)` — asumiendo que el plazo está **en días**. La columna no lo
aclara. Si el negocio lo piensa en meses, la garantía sale 30 veces más corta. → **Escribí el supuesto en el
PR** y, si podés, confirmalo.

### d) La decisión que quedó pendiente del #77

En la revisión del bloque #66–#90 se decidió esperar a este tiquete para vincular la garantía con la
entrega del vehículo. → Al hacer este tiquete, revisá `docs/DUDAS-66-90.md` y `docs/TIQUETE-77.md`: si la
entrega debe ofrecer «registrar garantía», **este es el momento**, y es una línea en el front de entregas
más nada en la base (la garantía se cuelga de `OrdenTrabajoID`, que la entrega ya conoce).

### e) El archivo, el rango y **los permisos que no existen**

`sql/procedimientos/garantias.sql` es nuevo. Rango: **`521xx`** si el #111 tomó `520xx` — confirmalo en
`docs/GUIA-TECNICA.md` §4.3.

Y medido: **no hay ninguna clave de permiso de garantías** en `Permisos`. Ni `garantias/consultar`, ni
`garantias/registrar`, ni nada. → Hay que **crearlas y asignarlas** en `PermisosXRoles`, porque la lección
del #44 es que la clave sola deja la pantalla inaccesible **para todos, incluido el administrador**. Y
registrar `/garantias` en `apps/web/data/pantallas.ts`.

El #117 va a necesitar además una clave para **resolver reclamos**. Coordinen los nombres una sola vez:
`garantias/consultar`, `garantias/registrar`, `garantias/resolver`.

---

## 3. Criterios de aceptación

1. Cuando el usuario registra una garantía, el sistema debe pedir fecha de inicio, fecha de vencimiento,
   condiciones, orden de trabajo o venta relacionada, producto o servicio cubierto, estado y observaciones
   (GAR-01, RF-065).
2. Cuando elige el tipo de cobertura, el sistema debe permitir servicios realizados, mano de obra, repuestos
   instalados y productos vendidos, pudiendo cubrir varios tipos.
3. Cuando la fecha de vencimiento es anterior a la de inicio, el sistema debe mostrar
   `'La fecha de vencimiento no puede ser anterior a la de inicio.'` y no guardar.
4. Cuando no se indica la fecha de vencimiento, el sistema debe calcularla con el plazo de garantía
   configurado en la configuración general (CFG-05).
5. Cuando la garantía se guarda, el sistema debe mostrar `'Garantía registrada correctamente.'`; si falla
   debe mostrar `'No se pudo registrar la garantía, intente nuevamente.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos almacenados
   creados en este mismo tiquete —`sp_Garantias_Insertar`, `sp_TiposCuberturaXGarantias_Asignar`—,
   versionados en `sql/procedimientos/garantias.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos. El procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier
   error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/garantias.sql`** con las semillas de los cuatro tipos de cobertura y los estados
  (§2.b).
- **`sp_Garantias_Insertar`**: valida las fechas (criterio 3), calcula el vencimiento si falta (criterio 4),
  exige orden **o** venta (§2.a), inserta y asigna las coberturas en la misma transacción.
- **`sp_TiposCuberturaXGarantias_Asignar`**, tolerante a duplicados con mensaje propio (§2.b).
- **Las claves de permiso** y la entrada en `pantallas.ts` (§2.e).
- **`POST /garantias`** y **`/garantias`** en el front con el diálogo de alta y un `MultiSelect` para las
  coberturas.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt; O='Origin: http://localhost:3000'
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT TipoCuberturaGarantia, Nombre FROM TiposCuberturasGarantias"   # los cuatro
Q "SELECT EstadoGarantiaID, Nombre FROM EstadosGarantias"
Q "SELECT PlazoGarantiasDefault FROM ConfiguracionesGenerales"
Q "SELECT p.Nombre, r.Nombre FROM PermisosXRoles pr JOIN Permisos p ON p.PermisoID=pr.PermisoID
   JOIN Roles r ON r.RolID=pr.RolID WHERE p.Nombre LIKE 'garantias%'"

# criterio 3
curl -s -b $C -X POST $A/garantias -H "$O" -H 'Content-Type: application/json' -d '{
  "ordenTrabajoId":1,"fechaInicio":"2026-08-21","fechaVencimiento":"2026-08-01","coberturas":[2]}'

# criterio 4: sin vencimiento
curl -s -b $C -X POST $A/garantias -H "$O" -H 'Content-Type: application/json' -d '{
  "ordenTrabajoId":1,"fechaInicio":"2026-08-21","coberturas":[1,2],"condiciones":"Cubre mano de obra"}'
Q "SELECT GarantiaID, FechaInicio, FechaVencimiento FROM Garantias"   # inicio + PlazoGarantiasDefault días

# §2.c: con el plazo nulo, mensaje claro y no 500
Q "UPDATE ConfiguracionesGenerales SET PlazoGarantiasDefault = NULL"
curl -s -b $C -X POST $A/garantias -H "$O" -H 'Content-Type: application/json' \
  -d '{"ordenTrabajoId":1,"fechaInicio":"2026-08-21","coberturas":[1]}' -w '\n%{http_code}\n'
Q "UPDATE ConfiguracionesGenerales SET PlazoGarantiasDefault = 90"

# criterio 2: varias coberturas, y el duplicado
Q "SELECT * FROM TiposCuberturaXGarantias"
curl -s -b $C -X POST $A/garantias -H "$O" -H 'Content-Type: application/json' -d '{
  "ordenTrabajoId":2,"fechaInicio":"2026-08-21","coberturas":[1,1,2]}'

# §2.a: sin orden ni venta
curl -s -b $C -X POST $A/garantias -H "$O" -H 'Content-Type: application/json' \
  -d '{"fechaInicio":"2026-08-21","coberturas":[1]}'

# §2.c: la fecha no se corre un día
Q "SELECT FechaInicio, FechaVencimiento FROM Garantias"     # exactamente lo enviado

# criterio 6: ROLLBACK
Q "EXEC sp_rename 'dbo.TiposCuberturaXGarantias','TCG_off'"
curl -s -b $C -X POST $A/garantias -H "$O" -H 'Content-Type: application/json' \
  -d '{"ordenTrabajoId":1,"fechaInicio":"2026-08-21","coberturas":[1]}' -o /dev/null -w '%{http_code}\n'
Q "SELECT COUNT(*) FROM Garantias"
Q "EXEC sp_rename 'dbo.TCG_off','TiposCuberturaXGarantias'"
```

Checklist antes de pedir revisión:

- [ ] La garantía es **del documento con tipos de cobertura**, y el hueco del criterio 1 está **dicho en el
      PR** con la petición anotada (§2.a)
- [ ] Se exige **orden o venta**; ninguna garantía queda sin cliente derivable (§2.a)
- [ ] Los cuatro tipos y los estados sembrados con `NOT EXISTS`, con los nombres del criterio 2 (§2.b)
- [ ] `JOIN` por **`TipoCuberturaGarantia`** (sin `ID`) y por **`EstadoGarantiaID`** (con `ID`) — son
      distintos (§2.b)
- [ ] El duplicado de cobertura da un mensaje claro, no un error de clave crudo
- [ ] **Sin `AT TIME ZONE`**: son `date`, y convertirlas corre las fechas un día (§2.c)
- [ ] El cálculo del criterio 4 funciona, y con `PlazoGarantiasDefault` **nulo** da mensaje, no 500 (§2.c)
- [ ] El supuesto «el plazo está en días» **escrito en el PR** (§2.c)
- [ ] Las claves de permiso **creadas y asignadas**; `/garantias` en `pantallas.ts` (§2.e)
- [ ] Revisado si la entrega del #77 debe ofrecer registrar garantía (§2.d)
- [ ] `ROLLBACK` verificado; `sys.tables` en **76**

---

## 6. Trampas

1. **No hay columna para el producto o servicio cubierto** (§2.a): resolvelo por cobertura y decilo.
2. **No hay `ClienteID`** (§2.a): se deriva, y sin orden ni venta no se puede.
3. **`TipoCuberturaGarantia` sin `ID` y `EstadoGarantiaID` con `ID`**, en el mismo archivo (§2.b).
4. **`AT TIME ZONE` sobre `date`** (§2.c): corre las fechas.
5. **`PlazoGarantiasDefault` nullable** (§2.c), y su unidad no está documentada.
6. **No existe ninguna clave de permiso de garantías** (§2.e): crearlas **y** asignarlas.
7. **En el PR usar `Closes #114`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. Decidí §2.a antes de escribir el DTO.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/114-registrar-garantia
# ... trabajo
git add -A && git commit -m "feat(garantias): registro de garantias con tipos de cobertura (#114)"
git push -u origin feat/114-registrar-garantia
```
