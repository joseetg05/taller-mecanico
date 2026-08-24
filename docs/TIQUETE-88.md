# Arranque — #88 Ajustes de inventario y producto dañado

> Documento de acción para el tiquete
> [#88 [INV-03/04]](https://github.com/joseetg05/taller-mecanico/issues/88).
> Leer antes: `docs/TIQUETE-87.md` (el procedimiento general, que este tiquete reusa) y
> `docs/TIQUETE-29.md` (la bitácora obligatoria).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `inventario`,
> `auditoria`.

---

## 1. Dónde encaja

Son **las dos entradas «a mano»** del inventario: el conteo físico que no cuadra y la pieza que se
rompió. A diferencia de todo lo demás, acá **la existencia cambia sin que haya un documento detrás**, y
por eso los dos criterios que importan son el **permiso** (2) y la **bitácora** (4).

Va **después del #87**: reusa su procedimiento.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Ajuste positivo y negativo, motivo obligatorio | Los dos tipos los siembra el #87 (§2.a) |
| 2 — Permiso de ajustes, 403 sin él | **`inventario/ajustar` ya existe sembrado** (§2.b) |
| 3 — Baja por dañado descuenta y deja el motivo | Tipo «producto dañado» del #87 |
| 4 — Bitácora con anterior y posterior | **Obligatoria acá** (§2.c) |
| 5 — El ajuste negativo supera la existencia | **Choca con el criterio 4 del #87** (§2.d) |
| 6 — Dos procedimientos con transacción | Que **deleguen** en el del #87 (§2.a) |

### a) Los dos procedimientos nuevos no deben duplicar al del #87

El criterio 6 pide `sp_MovimientosInventario_RegistrarAjuste` y `_RegistrarDanio`. La tentación es
copiar el cuerpo de `_Insertar` tres veces.

→ **Que llamen a `sp_MovimientosInventario_Insertar`.** Cada uno hace lo suyo —exigir el motivo, elegir
el tipo correcto, escribir la bitácora— y **delega** el candado, el `MERGE`, la existencia anterior y
posterior y la validación del negativo. Es lo que el #46 y el #59 hicieron con `_Obtener` sobre
`_Listar`.

Un cuidado técnico: si `_Insertar` abre su propia transacción y `_RegistrarAjuste` también, quedan
transacciones anidadas. En SQL Server eso funciona —`@@TRANCOUNT` se incrementa— pero **un `ROLLBACK`
interno deshace todo, incluida la externa**, y un `COMMIT` interno no confirma nada. El patrón seguro:
que `_Insertar` detecte si ya hay transacción abierta (`IF @@TRANCOUNT = 0 BEGIN TRAN`) y sólo haga
`COMMIT` si la abrió él. Escribilo una vez, bien, y comentalo: el #89 y el #90 van a tener el mismo
problema.

Y el tipo lo elige **el procedimiento**, no el cliente: `_RegistrarAjuste` recibe la cantidad **con
signo o con una marca de dirección** y resuelve si es «ajuste positivo» o «ajuste negativo»;
`_RegistrarDanio` usa siempre «producto dañado». Si el tipo llega desde la petición, un «ajuste» podría
registrarse como «compra» y la bitácora quedaría diciendo otra cosa.

### b) El permiso ya existe — usalo, no creés otro

Medido: **`inventario/ajustar` está sembrado**. Es exactamente la clave del criterio 2. → No creés
`inventario/ajustes` ni `inventario/danio`: una sola clave para las dos acciones, que es lo que el
criterio dice (*"el permiso de registrar ajustes de inventario"*).

Lo que sí hay que revisar es **a qué roles está asignada**: si quedó en el rol Mecánico, el criterio 2 no
se cumple. Debería estar en Administrador y Supervisor. Medilo antes de dar el tiquete por hecho.

### c) La bitácora acá es obligatoria y transaccional

El criterio 4 la pide con existencia anterior y posterior. Y el caso encaja con la regla del proyecto
(`docs/GUIA-TECNICA.md` §7.3): la bitácora es *best-effort* salvo cuando el dato no existe en otro lado.

Acá hay un matiz honesto: **`MovimientosInventario` ya guarda** el usuario, la fecha, la anterior y la
posterior. O sea que el dato **sí** existe en otro lado y podría argumentarse *best-effort*.

→ **Recomendación: obligatoria de todas formas**, porque el criterio 4 dice *"debe registrarlo en la
bitácora de auditoría"* y porque un ajuste es justamente la operación que alguien podría usar para tapar
un faltante. La bitácora es el lugar donde se mira eso. Usá `ValoresAnteriores` / `ValoresNuevos` de
`Bitacoras`, que existen (medido en §2.b del #79).

Si se decide *best-effort*, **decilo en el PR** con el argumento — pero es peor producto.

### d) El criterio 5 dice algo distinto del #87, y hay que decidir cuál gana

- #87, criterio 4: `'La operación dejaría la existencia en negativo.'`
- #88, criterio 5: `'El ajuste supera la existencia disponible.'` — *"y no aplicarlo sin autorización"*.

Son **la misma validación con dos mensajes**. Y si `_RegistrarAjuste` delega en `_Insertar` (§2.a), el
mensaje que va a salir es el del #87.

→ **Recomendación: que el mensaje lo elija quien llama.** `_Insertar` recibe el literal —o un código que
la API traduce— y así el ajuste dice lo del criterio 5, el consumo del #70 dice lo suyo y el traslado del
#89 dice lo del criterio 3 de ese tiquete. Es una línea de código y evita tres validaciones paralelas
que se van a desincronizar.

Y la «autorización» es la misma de §2.c del #87: el permiso `inventario/existencia-negativa`, no una
casilla.

### e) El motivo

El criterio 1 dice *"exigiendo siempre el motivo"* y el 3 *"dejar el motivo registrado"*. La columna es
**`MovimientosInventario.Observaciones varchar(300)`**, que es nullable.

→ Obligatorio **en el procedimiento** —no sólo en el DTO— y con largo comprobado: **300**. Tres tiquetes
del bloque anterior tuvieron el defecto de un DTO que aceptaba más de lo que la columna guarda, y el
texto se cortaba en silencio o el `INSERT` fallaba con un error de driver. Y exigí algo más que un
espacio en blanco: `LEN(LTRIM(RTRIM(@Motivo))) > 0`.

---

## 3. Criterios de aceptación

1. Cuando el usuario registra un ajuste, el sistema debe permitir ajustes positivos y negativos,
   exigiendo siempre el motivo (INV-03, RF-046).
2. Cuando el usuario no tiene el permiso de registrar ajustes de inventario, el sistema no debe mostrar
   la acción y la API debe rechazarla con 403.
3. Cuando registra una baja por producto dañado, el sistema debe descontar la cantidad indicada y dejar
   el motivo registrado como movimiento de tipo `'Producto dañado'` (INV-04).
4. Cuando se confirma un ajuste o una baja, el sistema debe registrarlo en la bitácora de auditoría con
   usuario, fecha, hora, existencia anterior y posterior (RF-071, AUD-01).
5. Cuando el ajuste negativo supera la existencia disponible, el sistema debe mostrar
   `'El ajuste supera la existencia disponible.'` y no aplicarlo sin autorización.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_MovimientosInventario_RegistrarAjuste`,
   `sp_MovimientosInventario_RegistrarDanio`—, versionados en `sql/procedimientos/inventario.sql`; el
   ORM no debe emitir INSERT, UPDATE ni DELETE directos. El procedimiento debe abrir su propia
   transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **Los dos procedimientos, delegando en `_Insertar`** (§2.a), con el manejo de transacción anidada
  resuelto y comentado.
- **La bitácora obligatoria** en los dos, dentro de la transacción (§2.c).
- **`POST /inventario/ajustes`** y **`POST /inventario/danios`**, ambos con
  `@RequierePermiso('inventario/ajustar')`.
- **Front**: las dos acciones en `/inventario/movimientos`, ocultas sin el permiso, con el motivo
  obligatorio, la existencia actual visible antes de confirmar y la nueva después.
- Y una cosa que rinde: **en la lista de movimientos, distinguí visualmente los ajustes y las bajas**
  (un `Tag` de color). Es lo que alguien va a buscar cuando el inventario no cuadre.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# §2.b: a qué roles está asignado el permiso
Q "SELECT r.Nombre FROM PermisosXRoles pr JOIN Roles r ON r.RolID=pr.RolID
   JOIN Permisos p ON p.PermisoID=pr.PermisoID WHERE p.Nombre='inventario/ajustar'"

Q "SELECT ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=1 AND BodegaID=1"

# criterio 1: motivo obligatorio, y el ajuste en los dos sentidos
curl -s -b $C -X POST $A/inventario/ajustes -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"cantidad":5}'                                  # 400 sin motivo
curl -s -b $C -X POST $A/inventario/ajustes -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"cantidad":5,"motivo":"   "}'                   # 400 §2.e
curl -s -b $C -X POST $A/inventario/ajustes -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"cantidad":5,"motivo":"Conteo físico QA88"}'
curl -s -b $C -X POST $A/inventario/ajustes -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"cantidad":-2,"motivo":"Conteo físico QA88"}'
Q "SELECT t.Nombre, m.Cantidad, m.ExistenciaAnterior, m.ExistenciaPosterior, m.Observaciones
   FROM MovimientosInventario m JOIN TiposMovimientosInventario t
   ON t.TipoMovInventarioID=m.TipoMovInventarioID ORDER BY m.MovInventarioID DESC"

# criterio 3
curl -s -b $C -X POST $A/inventario/danios -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"cantidad":1,"motivo":"Se cayó de la estantería"}'
# el tipo tiene que ser 'Producto dañado', no un ajuste negativo

# criterio 2
curl -s -b /tmp/qam.txt -X POST $A/inventario/ajustes -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"cantidad":5,"motivo":"x"}' -o /dev/null -w '%{http_code}\n'  # 403

# criterio 4
Q "SELECT TOP 3 Modulo, Accion, TipoOperacion, ValoresAnteriores, ValoresNuevos, UsuarioID
   FROM Bitacoras ORDER BY BitacoraID DESC"

# criterio 5 y §2.d: el mensaje tiene que ser el del criterio 5, no el del #87
curl -s -b $C -X POST $A/inventario/ajustes -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"cantidad":-999999,"motivo":"prueba"}'

# criterio 6 y §2.c: sin bitácora no hay ajuste
Q "EXEC sp_rename 'dbo.Bitacoras','B_off'"
curl -s -b $C -X POST $A/inventario/ajustes -H 'Content-Type: application/json' \
  -d '{"productoId":1,"bodegaId":1,"cantidad":3,"motivo":"prueba"}'
Q "SELECT ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=1 AND BodegaID=1"  # sin cambio
Q "EXEC sp_rename 'dbo.B_off','Bitacoras'"

# limpieza: revertí y dejá la existencia como estaba
```

Checklist antes de pedir revisión:

- [ ] Los dos procedimientos **delegan** en `_Insertar` (§2.a), y la transacción anidada está resuelta
- [ ] **El tipo lo elige el procedimiento**, no el cliente
- [ ] El daño se registra como `'Producto dañado'`, **no** como ajuste negativo
- [ ] `inventario/ajustar` reusado y **asignado a los roles correctos** (§2.b)
- [ ] La bitácora es **obligatoria y transaccional** (`ROLLBACK` verificado)
- [ ] El mensaje del criterio 5 es **el del criterio 5** (§2.d)
- [ ] El motivo es obligatorio **en el procedimiento**, no vacío, y el DTO respeta **300** (§2.e)
- [ ] Los ajustes y las bajas se **distinguen** en la lista
- [ ] Existencias **restauradas**; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **No copies `_Insertar`** (§2.a): delegá, y resolvé la transacción anidada — el `ROLLBACK` interno
   deshace la externa.
2. **El tipo lo pone el procedimiento** (§2.a): si viene del cliente, un ajuste puede registrarse como
   compra.
3. **El permiso ya existe** (§2.b): no creés otro; revisá a qué roles está asignado.
4. **Dos mensajes para la misma validación** (§2.d): que el literal lo elija quien llama.
5. **Motivo obligatorio y `varchar(300)`** (§2.e): tres tiquetes del bloque anterior fallaron por el
   largo.
6. **La bitácora acá es obligatoria** (§2.c).
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #88`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, **después del #87**. Si el #87 quedó bien hecho, este tiquete es corto: la mayor parte es
la bitácora y el permiso.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/88-ajustes-y-producto-danado
# ... trabajo
git add -A && git commit -m "feat(inventario): ajustes y bajas por producto danado con bitacora (#88)"
git push -u origin feat/88-ajustes-y-producto-danado
```
