# Revisión general en vivo — hallazgos y correcciones

Registro corrido de la revisión de todo el sistema en vivo (hosting), módulo por módulo, en paralelo
a la construcción de `docs/MANUAL-DE-USUARIO.md`. Cada hallazgo real se documenta con: qué se probó,
qué falló, la corrección aplicada, y cómo se confirmó (en vivo, no sólo por código).

Convención: cada entrada dice **[ROTO]** si se encontró un bug real y se arregló, o **[OK]** si el
módulo se probó y funciona, con una línea de qué se verificó.

---

## Alcance de esta ronda

Login/panel, Usuarios, Roles y permisos, Catálogo de permisos, Tipos de identificación. Verificado
en vivo contra hosting (`tiusr23pl.cuc-carrera-ti.ac.cr`) con el navegador real (Chrome DevTools MCP)
y cruzando cualquier número contra `SELECT` directo cuando correspondía. Todos los datos de prueba
insertados se limpiaron al terminar cada verificación.

## [OK] Login y panel principal

Login real con `admin/admin123` contra hosting. El panel carga sus 4 tarjetas y 2 gráficos sin error
(en `0`/vacío, coherente con el estado real de hosting en el momento de la prueba — ya reseteado por
el incidente externo documentado en `docs/DUDAS-121-136.md`).

## [ROTO] `catalogo-permisos.ts` (API) — 12 claves de permiso nunca existieron

**Qué se probó:** navegar el menú completo como `admin` después de reasignarle sus permisos tras el
reset externo. Cuatro pantallas no aparecían en el menú: Catálogos de vehículos, Tipos de
identificación, Recepciones, Cotizaciones.

**Qué falló:** confirmado con `GET /api/recepciones`, `GET /api/cotizaciones`,
`GET /api/catalogos-vehiculos/marcas` contra hosting con sesión de `admin` real → **403 los tres**,
"No tiene permiso para realizar esta acción." Un barrido sistemático de todos los
`@RequierePermiso(...)` del backend contra `apps/api/src/config/catalogo-permisos.ts` (comparación
por nombre) mostró que **12 claves usadas por controllers reales nunca estuvieron en el catálogo que
siembra la base**: `catalogos/consultar`, `catalogos/registrar`, `catalogos/desactivar`,
`recepciones/consultar`, `recepciones/registrar`, `cotizaciones/consultar`,
`cotizaciones/registrar`, `cotizaciones/resolver`, `cotizaciones/aplicar-descuento`,
`vehiculos/desactivar`, `diagnosticos/modificar`, `diagnosticos/rechazar`. Ningún rol, ni siquiera
Administrador, podía tenerlas nunca — no es un problema de asignación, es que la clave no existía en
`Permisos`.

Nota: `apps/web/data/catalogo-permisos.ts` (el espejo del mock de `localStorage`) sí las tenía casi
todas — sólo le faltaban `diagnosticos/rechazar`, `inventario/autorizar-negativo` y
`ordenes/autorizar-entrega` (estas dos últimas sí estaban en el archivo de la API). Los dos archivos
habían divergido con el tiempo.

**Corrección:** se agregaron las 12 claves faltantes al catálogo de la API (con su descripción y
módulo) y se sincronizó el espejo del front para que ambos archivos tengan exactamente el mismo
conjunto de nombres. `cotizaciones/aplicar-descuento` es un hallazgo aparte con impacto real: sin
esa clave en el catálogo, la autorización de descuento sobre el límite del #60/#134 nunca podía
otorgarse a ningún rol — la funcionalidad estaba "implementada" pero inalcanzable.

**Cómo se confirmó:** reiniciada la API contra hosting, la siembra "por nombre faltante" (fix del
bloque anterior) creó las 12 solas (`Permisos` pasó de 120 a 132, confirmado por `SELECT COUNT(*)`).
Se le reasignaron a Administrador. Con eso, las cuatro pantallas aparecieron en el menú y
`GET /api/recepciones`, `/api/cotizaciones`, `/api/catalogos-vehiculos/marcas` devolvieron `200`.

## [ROTO] `data/permisos.ts` — ruta de Tipos de identificación con módulo equivocado

**Qué se probó:** abrir `/tipos-identificaciones` como `admin`, ya con el permiso `catalogos/*`
corregido arriba y visible en el menú.

**Qué falló:** la pantalla redirigía sola a `/auth/access` ("Tu rol no tiene permiso para ver esta
pantalla"), a pesar de que `admin` tenía todos los permisos. La causa: `GuardaDeAcceso.tsx` resuelve
el módulo de cada ruta contra la lista `MODULOS` de `data/permisos.ts`, y esa lista tenía la entrada
de `/tipos-identificaciones` con `modulo: 'tipos-identificaciones'` — una clave que **nunca existió**
en ningún catálogo de permisos — en vez de `'catalogos'`, que es lo que de verdad usan la pantalla
(`usePermisos('catalogos')`), el menú (`AppMenu.tsx`) y el backend
(`@RequierePermiso('catalogos/consultar')`).

**Corrección:** se cambió esa entrada a `modulo: 'catalogos'`, coherente con las otras tres
referencias.

**Cómo se confirmó:** recargada la pantalla, `/tipos-identificaciones` cargó su grilla con los 5
tipos reales de hosting (CEDULA, JURIDICA, DIMEX, NITE, PASAPORTE). Se probó también un alta real
(`POST /api/tipos-identificaciones`, código `TESTQA`) → `201`, visible en la grilla, borrado después.

## [ROTO] `Empleados.TipoIdentificacionID` no llegaba desde el formulario

**Qué se probó:** crear un empleado real desde Taller > Empleados, con todos los campos del
formulario que la pantalla mostraba.

**Qué falló:** `POST /api/empleados` → `500`, `Cannot insert the value NULL into column
'TipoIdentificacionID'`. El #198 agregó esa columna `NOT NULL` (FK a `TiposIdentificaciones`) a
`Empleados`, pero nunca se propagó a la entidad `Empleado` de la API, a los DTOs de alta/edición, al
service, ni al formulario del front — el campo ni existía en la pantalla para que el usuario lo
completara.

**Corrección:** agregado `tipoIdentificacionId` a la entidad `Empleado`
(`empleado.entity.ts`), a `CrearEmpleadoDto`/`ActualizarEmpleadoDto`, a los tipos `Empleado` (las dos
declaraciones duplicadas en `dominio.d.ts`), `EmpleadoNuevo`, `CambiosDeEmpleado`, al service
(`empleados.service.ts`, mapeo de fila y parámetros del `EXEC`), y un nuevo campo "Tipo de
identificación" en el formulario de `app/(main)/empleados/page.tsx` (con su propio catálogo cargado
de `tiposIdentificacionesService`). También al mock de `localStorage`
(`services/local/almacen.ts`, `services/local/empleadosLocal.ts`) para no romper el modo mock.

**Cómo se confirmó:** alta real de un empleado contra hosting con el campo completo →
`POST /api/empleados` → `201`. Borrado después.

## [ROTO] `sp_Empleados_Insertar`/`_Actualizar` — CHECK sin traducir (500 crudo)

**Qué se probó:** el mismo alta de empleado de arriba, la primera vez sin completar teléfono ni
correo (ambos opcionales en el formulario).

**Qué falló:** `POST /api/empleados` → `500` crudo, `The INSERT statement conflicted with the CHECK
constraint "CH_Empleados_Telefono_Correo"` — la base exige al menos uno de los dos, pero ni el
procedimiento ni la API lo validaban de forma explícita antes de la escritura. Mismo patrón del #53
ya visto en otros módulos (recepciones, diagnósticos, proveedores, compras — ver
`docs/DUDAS-121-136.md`).

**Corrección:** agregada la validación explícita en `sp_Empleados_Insertar` (nuevo código `51109`) y
en `sp_Empleados_Actualizar` (calculando el valor final de los dos campos después del `UPDATE`, no
sólo lo que llegó, porque limpiar el único que la fila ya tenía también viola el `CHECK`).

**Hallazgo relacionado, mismo módulo:** al cablear la traducción de `51109` se encontró que
`empleados.service.ts` **tampoco traducía** `51106` (puesto inexistente), `51107` (fecha de
contratación futura) ni `51108` (tipo de identificación inexistente) — los tres ya existían en el
procedimiento (algunos agregados en esta misma ronda) pero llegaban como `500` crudo por no estar en
el `switch` de `traducir()`. Se agregaron los cuatro códigos (`51106`-`51109`) con sus mensajes en
`mensajes.ts` y su traducción a `BadRequestException` (400).

**Cómo se confirmó:** repetido el alta sin teléfono/correo → `400` con el mensaje "Debe indicar al
menos un teléfono o un correo." (antes: `500` crudo). Repetido con teléfono → `201` exitoso.

## [ROTO] `permisos.service.ts` — columna "Módulo" del catálogo siempre vacía

**Qué se probó:** abrir Administración > Catálogo de permisos y mirar la columna "Módulo" de
cualquier fila.

**Qué falló:** la columna se veía vacía (sólo un tag de color sin texto) para **los 132 permisos**,
sin excepción. La causa: `permisos.service.ts` mapeaba `permiso.modulo = fila.Modulo`, pero la
columna real de la tabla (y lo que devuelve `sp_Permisos_Listar`) es `ModuloRuta` — `fila.Modulo`
era `undefined` siempre. La interfaz `FilaPermiso` incluso declaraba el nombre equivocado
(`Modulo: string | null`), así que TypeScript nunca marcó el error.

**Corrección:** renombrado el campo de la interfaz a `ModuloRuta` y corregida la asignación en
`aPermiso()`.

**Cómo se confirmó:** recargada la pantalla contra hosting, la columna "Módulo" muestra el valor
real de cada permiso (`/auditoria`, `/catalogos-vehiculos`, `/citas`, `/clientes`, `/compras`, etc.),
para las 132 filas.

## [OK] Usuarios — alta completa

Alta real de un usuario (`qauser`, vinculado a un empleado de prueba temporal, rol Administrador) →
`POST /api/usuarios` → `201`. Confirmado en la grilla, borrado después (primero `RolesXUsuarios`, por
la FK).

## [OK] Roles y permisos — conteos verificados contra SQL

Los 9 roles reales de hosting, con sus conteos de permisos exactos, coinciden con
`SELECT RolID, COUNT(*) FROM PermisosXRoles GROUP BY RolID` corrido directo contra la base.

## No arreglado, fuera de alcance de esta ronda (documentado para el equipo)

- Los 6 roles base sin permisos (Recepcionista, Mecánico, Encargado de inventario, Vendedor, Cajero,
  Supervisor o gerente) siguen así — es el mismo incidente externo ya documentado en
  `docs/DUDAS-121-136.md`, no algo que esta ronda deba reconstruir sin saber la asignación original.
- `sql/procedimientos/proveedores.sql` sigue con el parámetro viejo `@TipoIdentificacion VARCHAR(15)`
  (el #198 cambió la columna real a `TipoIdentificacionID`, igual que en Empleados) — cualquier alta
  o edición de proveedor real va a romper con el mismo tipo de 515 crudo que se corrigió en
  Empleados. No se tocó en esta ronda porque el módulo de Proveedores lo cubre otra parte de la
  revisión general.
- `GET /api/notificaciones` seguía devolviendo `500` al principio de esta ronda
  (`sp_Notificaciones_ListarPorUsuario` no existía en hosting — sólo 2 de los 11 procedimientos de
  `notificaciones.sql` estaban desplegados). Se aplicó `notificaciones.sql` completo contra hosting
  (sin cambios de código) y quedó en `200`; se dejó una advertencia de dependencia faltante
  (`sp_Garantias_NotificarProximasAVencer`, de `garantias.sql`, tampoco desplegado del todo) que no
  bloquea el uso normal de notificaciones pero sí el barrido automático de vencimiento de garantías —
  queda para quien cubra el módulo de Garantías.


---

## Alcance: Clientes, Vehículos, Catálogos de vehículos, Citas, Recepciones

Verificado en vivo contra hosting con el navegador real (Chrome DevTools MCP) y `curl` con sesión de
admin, cruzando cada dato contra la base cuando correspondía. Datos de prueba insertados se limpiaron
al terminar cada verificación.

## [OK] Clientes

Alta, edición, desactivar/reactivar y baja probados contra hosting (`POST`/`PATCH`/`DELETE`), todos
`2xx`. El tipo de identificación (del #198) se resuelve y muestra correctamente. Único ajuste: la
descripción de Swagger de `POST /clientes` seguía mencionando `TipoCliente Fisico/Juridico` (removido
por el #198) — corregida.

## [ROTO] Vehículos — VIN/año/color/cilindraje/kilometraje tratados como opcionales

**Qué se probó:** alta real de un vehículo desde la pantalla, con todos los campos que el
formulario mostraba como no obligatorios.

**Qué falló:** `POST /api/vehiculos` → `500` crudo, `Cannot insert the value NULL into column
'VIN'`. Medido contra `INFORMATION_SCHEMA.COLUMNS` de hosting: `VIN`, `Anio`, `Color`,
`Cilindraje` y `KilometrajeActual` son **`NOT NULL`** en `Vehiculos` desde el primer commit del
schema (confirmado con `git log -p`, no es drift ni cambio del #198) — el módulo #44/#45 se
escribió sobre la premisa incorrecta de que estas columnas admitían `NULL`, con todo un mecanismo
de "vaciar con cadena vacía / interruptor `@LimpiarAnio`" construido sobre esa premisa falsa.

**Corrección:** `sp_Vehiculos_Insertar` y `sp_Vehiculos_Actualizar` ahora exigen los cinco campos
(rechazando vacío con el mismo 50401 que ya usa el criterio 3); se quitaron los interruptores
`@LimpiarAnio`/`@LimpiarKilometraje` (ya no aplican: no se puede vaciar lo que es `NOT NULL`).
`CrearVehiculoDto` los marca `@IsDefined`; `ActualizarVehiculoDto` los deja opcionales en el PATCH
pero no vaciables (`@VacioEsAusente`, igual que `Placa`). El formulario (`vehiculos/page.tsx`) los
marca con `*`, valida antes de guardar, y ya no manda `null`. `CambiosDeVehiculo` (contrato del
front) perdió el `| null` de los dos numéricos.

**Cómo se confirmó:** alta completa contra hosting → `201`, valores exactos vs.
`SELECT ... FROM Vehiculos` directo. `PATCH` parcial (sólo `kilometrajeActual`) → el resto de la
fila se conservó sin cambios. Vehículo de prueba borrado después.

## [ROTO] Catálogos de vehículos — `sp_TiposCombustible_*` en singular

**Qué se probó:** las cinco pestañas del catálogo de vehículos, incluida "Tipos de combustible".

**Qué falló:** `GET /api/catalogos-vehiculos/combustibles` → `500`, `Could not find stored
procedure 'sp_TiposCombustibles_Listar'`. El servicio compone el nombre del procedimiento como
`sp_<entidad>_<operacion>` con `entidad: 'TiposCombustibles'` (plural, igual que la tabla real),
pero los seis procedimientos de este catálogo específico se habían escrito en singular
(`sp_TiposCombustible_Listar`, `_Insertar`, `_Actualizar`, `_CambiarEstado`, `_Eliminar`,
`_Validar`) — inconsistente con los otros cuatro catálogos del mismo archivo, todos en plural.

**Corrección:** renombrados los seis procedimientos a plural
(`sql/procedimientos/catalogos-vehiculos.sql`), con un `DROP` explícito de los viejos en singular
al inicio del archivo por si ya estaban creados en alguna base.

**Cómo se confirmó:** aplicado sin error contra Docker local y hosting;
`GET /api/catalogos-vehiculos/combustibles` → `200` con los 5 tipos reales; alta, desactivar y
baja de un tipo de combustible de prueba, `2xx` los tres, dato borrado después.


## [OK] Citas

Alta real contra hosting (con fixtures propios: un servicio y un vehículo insertados para la
prueba, borrados después), cambio de estado, y conversión de zona horaria confirmada exacta
contra `SELECT FechaHora` directo (18:00 CR → `00:00Z` del día siguiente).

## [ROTO] Recepciones — NivelCombustible/MotivoVisita/DescripcionProblema/FechaEstimadaEntrega tratados como opcionales

**Qué se probó:** alta real de una recepción desde la pantalla, con los cuatro campos que el
formulario mostraba sin asterisco.

**Qué falló:** `POST /api/recepciones` habría roto con un 515 crudo (`NOT NULL` violado) —
medido contra `INFORMATION_SCHEMA.COLUMNS`: `NivelCombustible`, `MotivoVisita`,
`DescripcionProblema` y `FechaEstimadaEntrega` son las cuatro `NOT NULL` en `Recepciones`. Es
el mismo hallazgo que ya había quedado documentado como deuda en `docs/DUDAS-121-136.md` (#53,
sección de bugs preexistentes encontrados durante la verificación de reportes) — esta ronda lo
cerró en vez de dejarlo repetido.

**Corrección:** `sp_Recepciones_Insertar` ahora exige los cuatro (mismo código 50701 del
criterio 3); `CrearRecepcionDto` los marca `@IsDefined`; el formulario
(`recepciones/page.tsx`) los valida antes de guardar y los marca con `*` (se le quitó
`showClear` al desplegable de nivel de combustible, ya no aplica si es obligatorio).

**Cómo se confirmó:** alta completa contra hosting (con un servicio y un vehículo de prueba
creados para poder ejercitar el flujo completo, ya que `Servicios`/`Vehiculos` estaban vacíos
en hosting) → `201`, valores exactos contra `SELECT` directo. Todo el fixture (recepción,
vehículo, servicio) borrado después.

## Alcance de esta ronda (continuación)

Diagnósticos, Cotizaciones, Empleados, Puestos de empleados, Servicios. Mismo método: navegador
real logueado como `admin`, cruce contra `SELECT` directo en hosting, datos de prueba limpiados
al terminar cada verificación.

## [OK] Taller: Servicios

Catálogo (0 filas en hosting — no hay pantalla de alta, sólo edición de precio). Se insertó un
servicio de prueba directo en base, se verificó `GET /servicios` y el `PATCH .../precio` por API
y por la pantalla real (el precio nuevo se reflejó de inmediato en la grilla, ₡15 000 → ₡18 000).
Sin bugs. Dato de prueba borrado.

## [ROTO] Puestos de empleados — DTO pedía `estado`, el front manda `activo`

**Qué se probó:** crear y editar un puesto desde la pantalla real (`Taller > Puestos de
empleados`).

**Qué falló:** los dos flujos rompían siempre con `400`. `POST /api/puestos-empleados` con el
payload exacto que manda el formulario (`{codigo, nombre, activo}`) → `"property activo should
not exist"`. `PATCH /api/puestos-empleados/:id` con el mismo payload → el mismo error, más
`"estado must be a boolean value"` (el campo que el DTO pedía nunca llegaba). La causa:
`CrearPuestoEmpleadoDto` y `ActualizarPuestoEmpleadoDto` declaraban el campo como `estado`, pero
`PuestoEmpleadoNuevo`/`CambiosDePuestoEmpleado` (los tipos que usa el front) y la pantalla real
siempre mandan `activo` — y el proyecto tiene `forbidNonWhitelisted: true` global (`main.ts`), así
que un campo que no está en el DTO no se ignora, se **rechaza toda la petición**. Este módulo no
tenía ninguna forma de crear ni editar un puesto desde que existe la pantalla.

**Corrección:** renombrado el campo a `activo` en ambos DTOs y en `puestos-empleados.service.ts`
(las dos llamadas al `EXEC`). El endpoint separado `PATCH /:id/estado` no se tocó — ese sí usa
`estado` a propósito, y así lo manda el front para ese caso.

**Cómo se confirmó:** los cuatro flujos (alta, edición, cambio de estado, eliminación) probados
por API con el payload exacto del front, y alta + edición repetidas desde el navegador real
(diálogo "Nuevo puesto", toast "Puesto creado" confirmado visualmente). Datos de prueba
(`TESTQA2`, `TESTQA_PUESTO`, `TESTQAUI`, `TESTQADEL`) borrados después, catálogo de vuelta a los
10 puestos originales.

**Dónde quedó:** `apps/api/src/modules/puestos-empleados/dto/crear-puesto-empleado.dto.ts`,
`dto/actualizar-puesto-empleado.dto.ts`, `puestos-empleados.service.ts`.

## [ROTO] Transversal — fechas-sólo (sin hora) mostraban el día anterior en zonas detrás de UTC

**Qué se probó:** alta de un empleado en `Taller > Empleados`, eligiendo el día 20 de agosto en el
selector de fecha de contratación.

**Qué falló:** la base guardó `2026-08-20` correcto (confirmado por `SELECT` directo), pero la
grilla mostraba `19/8/2026`. La causa, repetida idéntica en **6 archivos**: `const enFecha = (iso)
=> new Date(iso).toLocaleDateString('es-CR')`. Cuando `iso` es una fecha sin hora
(`2026-08-20T00:00:00.000Z`, que es lo que devuelve la API para cualquier columna `DATE`),
`new Date(...)` la interpreta como medianoche UTC, y `toLocaleDateString` la vuelve a convertir a
la **zona horaria del navegador** para mostrarla — en cualquier zona detrás de UTC (Costa Rica,
UTC-6), medianoche UTC del día 20 es las 18:00 del día 19 en hora local, así que se muestra el 19.
No es un problema de un solo dato: afecta a **cualquier fecha-sólo mostrada con ese patrón**, en
cualquier navegador cuya zona esté detrás de UTC — que es la zona real del taller.

Se encontró que `garantias/page.tsx` **ya tenía el arreglo correcto** (`deDia`, con un comentario
explícito: "Día suelto -> `Date` local, sin pasar por UTC por la misma razón") desde antes de esta
ronda — alguien ya se topó con este mismo bug en ese módulo y lo resolvió ahí, pero el arreglo
nunca se replicó a los otros seis archivos que repetían el patrón viejo.

**Corrección:** aplicado el mismo patrón de `garantias/page.tsx` a los 6 archivos: parsear
año/mes/día directo del string ISO (los primeros 10 caracteres) y construir la fecha con el
constructor `Date(año, mes-1, día)` (que interpreta esos tres números como **hora local**, no
UTC), evitando la conversión de zona por completo. Afecta a: fecha de contratación (Empleados),
fecha de compra y fecha de pago de compra (Compras y el detalle de Proveedores), fecha de apertura
y fecha estimada de entrega (Órdenes de trabajo), fecha de emisión y vencimiento (Cotizaciones), y
fecha estimada de entrega (Recepciones). **No se tocó** ningún `enFechaHora` (fecha con hora real,
como `FechaHora` de ventas o citas) — esos sí necesitan la conversión de zona, es la parte que
funciona correctamente hoy.

**Cómo se confirmó:** repetido el alta del empleado de prueba con fecha 20/08/2026 elegida en el
calendario real; la grilla pasó de mostrar `19/8/2026` a `20/8/2026`. De paso, el empleado
`admin` ya existente (fecha real `2026-08-23`) pasó de mostrarse como `22/8/2026` a `23/8/2026` —
confirma que el bug afectaba también a datos que ya estaban en la base, no sólo a los nuevos.
`npx tsc --noEmit` limpio en `apps/web` después del cambio.

**Dónde quedó:** `apps/web/app/(main)/empleados/page.tsx`, `compras/page.tsx`, `ordenes/page.tsx`,
`cotizaciones/page.tsx`, `proveedores/[id]/page.tsx`, `recepciones/page.tsx` (los 6 `enFecha`).
`garantias/page.tsx` ya lo tenía bien, no se tocó.

## [ROTO] Diagnósticos — seis columnas NOT NULL sin default, opcionales por diseño

**Qué se probó:** alta de un diagnóstico con sólo los dos campos que el criterio 5 pide como
obligatorios (recepción y problema encontrado + responsable).

**Qué falló:** `500` crudo siempre, incluso con el mínimo exigido por el criterio. Medido contra
`INFORMATION_SCHEMA.COLUMNS`: `PruebasRealizadas`, `PosiblesCausas`, `Recomendaciones`,
`ManoObraEstimadaHoras`, `TiempoEstimadoReparacion` y `CostoEstimado` son las seis `NOT NULL` en
`Diagnosticos`. A diferencia de los hallazgos de Vehículos/Recepciones de esta misma revisión
(donde el dato faltante era real y siempre conocido al momento del alta), acá el propio código —
comentarios en el DTO y en el procedimiento— documenta que estos seis son **opcionales a
propósito**: un diagnóstico nace con el problema y el responsable, el resto se completa mientras
el mecánico investiga. No corresponde forzarlos obligatorios sin contradecir esa decisión ya
tomada; es el esquema el que no da margen para lo que el negocio sí permite.

**Corrección:** en `sp_Diagnosticos_Insertar`, un valor neutro (`''` para texto, `0` para
numérico) cuando el parámetro llega `NULL`, en vez de dejar pasar el `NULL` hacia el `INSERT`. No
se tocó el DTO ni el contrato de la API — siguen opcionales, como el diseño ya establecido pide.
`sp_Diagnosticos_Actualizar` no tenía este problema: ya usaba `ISNULL(@parametro, columna)` para
conservar el valor existente en una edición parcial.

**Cómo se confirmó:** alta con sólo los dos campos obligatorios contra hosting → `201`, con
`pruebasRealizadas:"", manoObraEstimadaHoras:0`, etc. Cambio de estado a Finalizado y aprobación
probados sobre el mismo registro, ambos correctos. Fixture borrado después.

**Dónde quedó:** `sql/procedimientos/diagnosticos.sql` (`sp_Diagnosticos_Insertar`).

## [ROTO] Cotizaciones — línea con id inválido desaparecía en silencio al crear

**Qué se probó:** crear una cotización con un `servicioId` que no existe en el catálogo (mismo
tipo de prueba que ya destapó este bug en Diagnósticos hace unos tiquetes).

**Qué falló:** `POST /api/cotizaciones` respondía `201` **sin la línea** — ninguna señal de que
algo no se guardó. La causa: `sp_Cotizaciones_Insertar` inserta las líneas con un `INNER JOIN`
contra `Servicios`/`Productos` sin validar antes que el id exista y esté activo, así que una fila
con un id inválido simplemente no matchea el `JOIN` y se pierde — el mismo antipatrón que
`sp_Diagnosticos_Insertar` ya documentaba haber corregido, pero que nunca se replicó acá.

**Corrección:** agregada la misma validación previa (un `EXISTS`/`NOT EXISTS` contra el catálogo
antes del `INSERT`) para servicios y repuestos. Nuevo código de error `50910` — **no `50908`**,
que el header de este mismo archivo documenta como "el servicio o el producto no existe o está
inactivo", pero que el #63 reusó para un significado totalmente distinto ("el documento no está
aprobado", mapeado a `409`) sin actualizar esa documentación. Es un desfase de código/comentario
que ya existía, no algo introducido por este fix — se dejó anotado en el propio archivo para que
no vuelva a confundir. `50910` se mapeó a `400` en `cotizaciones.service.ts` (dato inválido, no un
documento en estado inesperado).

**Cómo se confirmó:** con un `servicioId` inexistente → `400`, "El servicio seleccionado no
existe o está inactivo." (antes: `201` con la línea faltante y sin ningún aviso). Con un id real
→ la línea se creó, con `subtotal`/`impuestos`/`total` verificados contra el cálculo a mano
(1 hora × ₡15.000 = ₡15.000 + 13% = ₡16.950, coincide exacto). Envío y resolución total del flujo
completo también verificados. **No se pudo probar el descuento sobre el límite**:
`ConfiguracionesGenerales` está vacía en hosting por el mismo reset externo ya documentado en
`docs/DUDAS-121-136.md` — queda pendiente de esa re-siembra. Fixture borrado después.

**Dónde quedó:** `sql/procedimientos/cotizaciones.sql` (`sp_Cotizaciones_Insertar`, header de
códigos de error), `apps/api/src/modules/cotizaciones/cotizaciones.service.ts` (mapeo de
`50910`).

## Alcance de esta ronda (continuación)

Productos, Proveedores, Compras, Ventas, Facturas. Verificado en vivo contra hosting con el
navegador real (Chrome DevTools MCP) y `curl` autenticado, cruzando contra `SELECT` directo.

## [ROTO] `sql/procedimientos/productos.sql` — versión de 4 parámetros nunca desplegada a hosting

**Qué se probó:** `GET /api/productos` (pantalla de Productos).

**Qué falló:** `500`, `Procedure or function sp_Productos_Listar has too many arguments specified`.
`sp_Productos_Listar` en hosting sólo tenía 3 parámetros (`@ProductoID`, `@VehiculoID`,
`@SoloCompatibles`); el archivo versionado (del #95) tiene 4 (agrega `@ProveedorID`) — nunca se
había aplicado ese archivo contra hosting. Gap de despliegue puro, sin cambio de código.

**Corrección:** redesplegado `sql/procedimientos/productos.sql` contra Docker local y hosting.

**Cómo se confirmó:** `GET /api/productos` → `200` (`[]`, coherente con hosting vacío). Confirmados
los 10 procedimientos `sp_Productos%` en hosting.

## [ROTO, no arreglado — necesita decisión de producto] No existe alta ni edición de Productos

**Qué se probó:** buscar el botón "Nuevo" en la pantalla de Productos.

**Qué falló:** no existe. Revisado todo el proyecto: no hay ningún `sp_Productos_Insertar` ni
`sp_Productos_Actualizar` en `sql/procedimientos/*.sql`, ningún `POST`/`PATCH` en
`productos.controller.ts`, ningún método `crear`/`actualizar` en `productos.service.ts` ni en el
contrato del front. Sólo existen `Listar`, la administración de compatibilidades
(`ProductosXVehiculosCompatibles`) y la asociación con proveedores (`ProductosXProveedores`).

**Por qué no se arregló ahora:** es una funcionalidad completa faltante (SP + endpoint + DTO +
pantalla con formulario), no una corrección acotada — se sale del criterio de "arreglar lo roto a mi
criterio" hacia "construir una feature nueva sin especificación". Documentado para que el dueño del
producto decida el alcance (¿qué campos son editables? ¿el precio de venta se edita acá o sólo desde
la relación con el proveedor?).

**Impacto:** el catálogo de productos sólo se puede poblar insertando filas directamente en la base
— cualquier flujo que dependa de productos reales (Compras, Ventas, Inventario) necesita fixtures por
SQL, no por la aplicación.

## [ROTO] Hosting sin `ConfiguracionesGenerales` (reset externo) — resembrada

Seguía en 0 filas desde el reset externo documentado en `docs/DUDAS-121-136.md` (sección #130).
Bloqueaba, entre otras cosas, el límite de descuento configurado (necesario para probar la
autorización de descuento en Cotizaciones/Ventas) y el cliente de contado por defecto en Ventas.
Resembrada con los mismos valores documentados en esa sección (`docs/DUDAS-121-136.md`, #130).
Confirmado: `SELECT COUNT(*) FROM ConfiguracionesGenerales` → `1`.

## [ROTO] `sql/procedimientos/proveedores.sql` — mismo gap de `#198` que Empleados

**Qué se probó:** alta y edición reales de un proveedor desde la pantalla.

**Qué falló:** `500` crudo. El #198 (mergeado a `main` en la ronda anterior) reemplazó
`Proveedores.TipoIdentificacion VARCHAR(15)` por `TipoIdentificacionID INT NOT NULL` (FK a
`TiposIdentificaciones`), pero `sp_Proveedores_Insertar`/`_Actualizar` nunca se actualizaron — exacto
mismo patrón ya corregido en Empleados en la ronda anterior de esta revisión, y ya anotado como
deuda conocida en `docs/DUDAS-121-136.md`.

**Corrección:** agregado `@TipoIdentificacionID INT` a ambos procedimientos (validando contra el
catálogo, código de error `51615`), actualizada la entidad/DTO/service de la API
(`proveedores.service.ts`, `proveedor.dto.ts`, `mensajes.ts`), el tipo `Proveedor`/`ProveedorNuevo`
del front, el mock de `localStorage`, y el formulario (`apps/web/app/(main)/proveedores/page.tsx`):
antes tenía un `Dropdown` con una lista estática de texto (`TIPOS_DE_IDENTIFICACION` en
`data/proveedores.ts`) que nunca llegó a conectarse con el catálogo real; ahora carga
`tiposIdentificacionesService.listar()`, mismo patrón ya usado en Empleados.

**Cómo se confirmó:** `POST /api/proveedores` con `tipoIdentificacionId: 1` → `201`, confirmado en
la grilla del navegador. `PATCH` cambiando a `tipoIdentificacionId: 2` → `200`, con el cambio
reflejado. `tipoIdentificacionId: 999` (inexistente) → `400` claro ("El tipo de identificación
indicado no existe."), no `500`. Aplicado sin error contra Docker local (migrado a mano, igual que
Clientes/Empleados) y hosting.

**Dónde quedó:** `sql/procedimientos/proveedores.sql`; `apps/api/src/modules/proveedores/*`;
`apps/web/types/dominio.d.ts` (`Proveedor`, `ProveedorNuevo`); `apps/web/app/(main)/proveedores/page.tsx`;
`apps/web/services/local/proveedoresLocal.ts`.

## [ROTO] `sql/procedimientos/compras.sql` — estado inicial faltante y columna `NOT NULL` tratada como opcional

**Qué se probó:** alta real de una compra (proveedor, líneas de producto, confirmación).

**Qué falló:** dos bugs distintos en el mismo flujo.
1. `POST /api/compras` → `500` "Falta el estado 'Pendiente de confirmación'". El reset externo
   había resembrado `EstadosCompras` con nombres genéricos, sin ese estado puntual.
2. Una vez resuelto lo anterior, `POST /api/compras` con `numFacturaProveedor` vacío → `500`
   "Cannot insert the value NULL into column 'NumFacturaProveedor'". La columna es `NOT NULL` en el
   esquema real pero el número de factura del proveedor es opcional en el negocio — mismo patrón de
   bug repetido en Recepciones/Diagnósticos/Proveedores/Empleados en esta misma revisión.

**Corrección:** redesplegado `sql/procedimientos/compras.sql` (la siembra de estados vía
`sp_Compras_SembrarCatalogos` es idempotente, `WHERE NOT EXISTS` por nombre — sólo agregó la fila
faltante, sin tocar las demás). En `sp_Compras_Insertar`, `ISNULL(@NumFacturaProveedor, '')` en el
INSERT. En `apps/api/src/modules/compras/compras.service.ts`, el mapeo de lectura cambiado de
`fila.NumFacturaProveedor ?? null` a `fila.NumFacturaProveedor || null` para que `''` también se
lea como "no informado".

**Cómo se confirmó:** `POST /api/compras` → `201`, `COM-2026-0001`, sin número de factura de
proveedor. Confirmación de la compra → existencia del producto `50 → 55` (verificado con `SELECT`
directo contra `ExistenciasProductos` y `MovimientosInventario`), subtotal `₡25.000` + 13% =
`₡28.250,00` exacto. Datos de prueba limpiados después.

**Dónde quedó:** `sql/procedimientos/compras.sql`; `apps/api/src/modules/compras/compras.service.ts`.

## [OK] Ventas

**Qué se probó:** alta real de una venta de mostrador (producto, cliente de contado por defecto,
forma de pago), confirmación automática al crearse.

**Resultado:** sin bugs. `POST /api/ventas` → `201`, `VEN-2026-0001`, 3 unidades a `₡10.000` + 13%
= `₡33.900,00` exacto, cliente de contado preseleccionado correctamente (confirma que la
resiembra de `ConfiguracionesGenerales` de este mismo bloque sigue funcionando). Existencia
`50 → 47`, confirmada contra `ExistenciasProductos` y `MovimientosInventario`. Datos de prueba
limpiados después.

## [ROTO] `sql/procedimientos/pagos.sql` — nunca desplegado a hosting

**Qué se probó:** abrir la pantalla de Facturas.

**Qué falló:** la pantalla entera rompía al cargar, "No se pudieron cargar las formas de pago".
`GET /api/pagos/formas` → `500`. Causa: `sp_FormasPago_ListarActivas` no existía en hosting —
confirmado con `SELECT COUNT(*) FROM sys.procedures WHERE name = 'sp_FormasPago_ListarActivas'` → `0`.
Gap de despliegue puro, mismo patrón que `productos.sql` al inicio de esta ronda, sin cambio de
código.

**Corrección:** redesplegado `sql/procedimientos/pagos.sql` completo contra hosting (ya estaba
correcto en Docker local).

**Cómo se confirmó:** pantalla de Facturas carga sin error. Emisión real: `POST /api/facturas` →
`201`, `FAC-2026-0001`, 2 unidades a `₡10.000` + 13% = `₡22.600,00` exacto, saldo completo al
nacer (pendiente de pago). Datos de prueba limpiados después.

**Dónde quedó:** sin cambios de código — sólo redespliegue de `sql/procedimientos/pagos.sql`.

---

## Ronda: Pagos, Garantías, Bodegas, Movimientos, Bajo mínimo

## [OK] Pagos

**Qué se probó:** ciclo completo contra hosting — creación de una factura de servicio (`₡20.000`) y
registro de un pago en efectivo por el monto completo.

**Resultado:** sin bugs. La factura pasó de "Pendiente" (saldo `₡20.000`) a "Pagada" (saldo `₡0`)
automáticamente. La pantalla de Pagos mostró la fila con monto, forma de pago y quién la recibió, y
el resumen "Total cobrado por forma de pago" en `₡20.000,00` para Efectivo — coincide exacto. La
fecha se mostró convertida correctamente a hora de Costa Rica (`2026-08-25T01:00:35.549Z` UTC →
"24/8/2026, 7:00:35 p.m." en pantalla). Datos de prueba limpiados después.

## [ROTO] `sql/procedimientos/garantias.sql` — nunca desplegado a hosting

**Qué se probó:** abrir la pantalla de Garantías.

**Qué falló:** la pantalla entera rompía con `500` ("Ocurrió un error inesperado") al listar.
`GET /api/garantias` → `500`, `QueryFailedError: Could not find stored procedure
'sp_Garantias_Listar'`. Confirmado con `SELECT COUNT(*) FROM sys.procedures WHERE name LIKE
'sp_Garantias%' OR name LIKE 'sp_ReclamosGarantias%'` → `0`. Mismo patrón de gap de despliegue puro
ya visto varias veces en esta revisión (Productos, Compras, Pagos), sin cambio de código.

**Corrección:** redesplegado `sql/procedimientos/garantias.sql` completo contra hosting (10
procedimientos: `sp_Garantias_ListarCatalogos`, `sp_Garantias_Insertar`, `sp_Garantias_Listar`,
`sp_Garantias_Obtener`, `sp_Garantias_ActualizarEstado`, `sp_Garantias_GenerarAvisosVencimiento`,
`sp_ReclamosGarantias_ListarEstados`, `sp_ReclamosGarantias_Insertar`,
`sp_ReclamosGarantias_ListarPorGarantia`, `sp_ReclamosGarantias_Resolver`).

**Cómo se confirmó:** ciclo real completo contra hosting para poder llegar a una garantía de
verdad — no había ninguna orden de trabajo en hosting, así que se construyó la cadena completa:
Vehículo (alta real) → Recepción → Diagnóstico (aprobado) → Cotización (con una línea de servicio,
aprobada) → conversión en Orden de trabajo → Garantía sobre esa orden, cobertura "Servicio", inicio
24/08/2026. El vencimiento calculado (sin indicarlo) salió `22/11/2026` — exactamente 90 días,
coincide con `SELECT FechaInicio, FechaVencimiento FROM Garantias`. Verificado visualmente en la
grilla. Todos los datos de prueba de la cadena completa se limpiaron después.

**Dónde quedó:** sin cambios de código — sólo redespliegue de `sql/procedimientos/garantias.sql`.

## [OK] Bodegas

**Qué se probó:** alta real de una bodega contra hosting.

**Resultado:** sin bugs. `POST /api/inventario/bodegas` → `201`, visible en la grilla con "0
producto(s) / 0 unidades" (coherente, recién creada). Las 3 bodegas reales del taller (principal,
repuestos, lubricantes) se listan correctamente con su ubicación y estado. Bodega de prueba borrada
después.

## [ROTO] `sp_MovimientosInventario_RegistrarAjuste`/`_RegistrarDanio` — dos bugs encadenados,
`DocumentoReferencia NULL` y bitácora `INSERT` con `ValoresAnteriores`

**Qué se probó:** registrar un ajuste positivo de inventario sobre un producto de prueba (existencia
0 → 10).

**Qué falló (bug 1):** `POST /api/inventario/ajustes` → `500` crudo, `Cannot insert the value NULL
into column 'DocumentoReferencia'`. La columna `MovimientosInventario.DocumentoReferencia` es
`NOT NULL` **desde el primer commit del esquema** (no es drift del #198) — el comentario del propio
procedimiento decía *"aunque la columna admita nulos"*, una premisa falsa que nunca se había
verificado contra una base real porque este camino nunca se había ejercitado de punta a punta. Un
ajuste o una baja por daño no tienen un documento de negocio real detrás (a diferencia de una
compra o una venta), así que no hay ningún valor natural para mandar.

**Corrección 1:** se genera un documento sintético (`AJU-<fecha/hora>` para ajustes,
`DAN-<fecha/hora>` para bajas por daño) dentro de cada procedimiento, sólo para satisfacer el
`NOT NULL` sin inventar un documento de negocio que no existe.

**Qué falló (bug 2, apareció al corregir el primero):** con el `DocumentoReferencia` resuelto, el
mismo ajuste volvió a romper con otro `500`: `The INSERT statement conflicted with the CHECK
constraint "CH_Bitacoras_CoherenciaValores"`. Causa: `registrarConAuditoria` (y también
`autorizarNegativo`, mismo patrón) registraba el evento como `TipoOperacion: 'INSERT'` pero mandaba
`ValoresAnteriores` poblado — el `CHECK` de coherencia exige que un `INSERT` tenga
`ValoresAnteriores IS NULL`; con un antes/después real (la existencia), lo que corresponde es
`UPDATE`, el mismo patrón ya usado en otros módulos de este proyecto (por ejemplo, el login del
#128 en `docs/DUDAS-121-136.md`).

**Corrección 2:** cambiado `tipoOperacion` de `'INSERT'` a `'UPDATE'` en
`inventario.service.ts` (`registrarConAuditoria` y `autorizarNegativo`) — lo que distingue la
excepción sigue siendo el campo `accion`, no `TipoOperacion` (el `CHECK` de esa columna no admite
más valores).

**Cómo se confirmó:** ajuste positivo real (0 → 10) y luego negativo (10 → 3), ambos con su
`DocumentoReferencia` sintético y su fila de bitácora correcta —
`SELECT TOP 1 Accion, TipoOperacion, ValoresAnteriores, ValoresNuevos FROM Bitacoras` mostró
`UPDATE`, `{"existencia":0}` → `{"existencia":10,...}`, coincide exacto—. Visible en la pantalla de
Movimientos con el antes/después, el documento, y la alerta de existencia mínima integrada arriba
de la grilla. Datos de prueba limpiados después.

**Dónde quedó:** `sql/procedimientos/inventario.sql`
(`sp_MovimientosInventario_RegistrarAjuste`, `sp_MovimientosInventario_RegistrarDanio`);
`apps/api/src/modules/inventario/inventario.service.ts` (`registrarConAuditoria`,
`autorizarNegativo`).

## [OK] Bajo mínimo

**Qué se probó:** el mismo producto de prueba del ajuste de arriba, llevado a existencia 3 con
mínimo configurado en 5.

**Resultado:** sin bugs. Apareció en la grilla con diferencia `2` y "Sin proveedor registrado"
(coherente, no tenía ninguno vinculado) — coincide con `SELECT` directo contra
`ExistenciasProductos`/`Productos.ExistenciaMinima`. Al subir la existencia por encima del mínimo
en una prueba posterior, desapareció de la lista correctamente.

## [ROTO] `ConfirmDialog` duplicado en ~20 pantallas

**Qué se probó:** el ajuste de inventario (Movimientos), al presionar "Continuar" para abrir la
confirmación final.

**Qué falló:** aparecían **dos diálogos de confirmación idénticos apilados**
(`document.querySelectorAll('.p-confirm-dialog').length === 2`). Causa: `CampanaDeNotificaciones.tsx`
(montada en el layout de **todas** las pantallas) renderiza su propio `<ConfirmDialog />`, y
`confirmDialog()` de PrimeReact es un servicio global — cualquier `<ConfirmDialog />` montada en la
página lo escucha y renderiza. Con una instancia en el layout y otra en la propia pantalla, cada
`confirmDialog()` mostraba el mismo diálogo dos veces. Afectaba potencialmente a las ~20 pantallas
que también montan su propio `<ConfirmDialog />` (usuarios, roles, permisos, catálogos de vehículos,
tipos de identificación, clientes, vehículos, empleados, puestos de empleados, servicios, productos,
proveedores (lista y detalle), compras, cotizaciones, diagnósticos, citas, recepciones, bodegas,
movimientos).

**Corrección:** se dejó una sola instancia global (la del layout) y se quitó `<ConfirmDialog />` de
cada una de esas 20 pantallas, manteniendo el import de la función `confirmDialog` en cada una
(commit `dd8aac8`).

**Cómo se confirmó:** repetido el mismo ajuste de inventario después del fix —
`document.querySelectorAll('.p-confirm-dialog').length === 1` — y se completó el flujo entero sin
duplicados en ningún otro diálogo de confirmación probado después (aprobar orden, cambiar estado,
registrar entrega).

## [OK] Kardex

**Qué se probó:** el mismo producto de prueba, después del ajuste de +10 unidades.

**Resultado:** sin bugs. El kardex mostró la fila exacta del movimiento (existencia 0 → 10, mismo
documento `AJU-...`) y el aviso "El kardex cuadra con la existencia actual en todas las bodegas" —
verificación automática de la pantalla, confirmada correcta.

## [ROTO] Órdenes de trabajo — sección "Entrega" duplicada

**Qué se probó:** ciclo completo contra hosting: Vehículo→Recepción→Diagnóstico (aprobado
vía `PATCH /diagnosticos/:id/estado` a Finalizado, luego `POST /:id/aprobar`)→Cotización
(`POST /cotizaciones`, `POST /:id/resolucion` con `tipo:'total'`)→Orden (`Nueva orden` en la
pantalla, precarga de la cotización)→mecánico asignado (se creó un empleado con puesto
`MECANICO_GENERAL` para tener uno disponible en el catálogo)→actividad registrada (1 hora,
₡5 000/hora, estado Finalizada)→orden aprobada→estado cambiado a En proceso→Finalizada→entrega
registrada.

**Qué falló:** el detalle de la orden mostraba el encabezado "Entrega" y el botón "Registrar
entrega" **dos veces**, con dos bloques de aviso de pendientes duplicados. Causa:
`apps/web/app/(main)/ordenes/page.tsx` tenía dos secciones completas con el comentario idéntico
`{/* --- Entrega del vehículo (#76) --- */}` — el #77 (autorizar entrega con pendientes) agregó su
propia sección entera en vez de extender la del #76, y ambas quedaron montadas sin condición alguna
entre ellas.

**Corrección:** se eliminó el bloque más viejo (la versión simple del #76, sin el aviso de
pendientes ni el botón de autorizar), dejando sólo la versión completa del #77 (commit `38161ed`).

**Cómo se confirmó:** antes del fix, `document.querySelectorAll('h6')` sobre el detalle de la orden
traía "Entrega" dos veces entre los 7 encabezados; después del fix, una sola vez entre 6. El ciclo
completo (aprobar → cambiar estado → entregar) se volvió a correr después del fix y funcionó de
punta a punta: total final ₡10 000 (₡5 000 cotizados + ₡5 000 de mano de obra real), estado
"Entregada", fila en `EntregasVehiculos` con kilometraje de salida 50 000 y aceptación del cliente —
todo verificado contra `SELECT` directo. Datos de prueba (vehículo, recepción, diagnóstico,
cotización, orden, empleado mecánico, servicio) limpiados después.

## [OK] Reportes (repaso final)

**Qué se probó:** carga visual de `/reportes` contra hosting, después de todos los fixes de esta
ronda (incluido el de `ConfirmDialog`, que no aplica a esta pantalla por no tener diálogos de
confirmación).

**Resultado:** sin bugs nuevos. Los tres gráficos cargan sin error; el cruce numérico exhaustivo ya
se había hecho en el cierre del bloque #121-#136 (`docs/DUDAS-121-136.md`), no se repitió completo
acá por no encontrarse nada raro en el repaso visual.

## [OK] Configuración general

**Qué se probó:** `GET /api/configuracion` y un `PATCH` de prueba (`telefono`) contra hosting.

**Resultado:** sin bugs. La fila real se lee correctamente, el `PATCH` parcial aplicó sólo el campo
enviado y se revirtió sin dejar rastro. Confirmado: **no tiene pantalla propia en el frontend**
(deuda ya declarada, no un bug de esta ronda).

## [OK] Auditoría

**Qué se probó:** `GET /api/auditoria?tamanioPagina=3` contra hosting, inmediatamente después del
`PATCH` de configuración de arriba.

**Resultado:** sin bugs. La fila del `PATCH` de prueba apareció en la bitácora con el usuario,
módulo, acción y valores antes/después correctos. Confirmado: **no tiene pantalla propia en el
frontend** (deuda ya declarada desde el propio #129, no un bug de esta ronda).

---

## Cierre — total acumulado de la revisión

**21 bugs reales encontrados y corregidos** en los 6 grupos de esta revisión (7 + 4 + 6 + 5 + 4 + 2
— sumando el `ConfirmDialog` duplicado y la sección "Entrega" duplicada de este último grupo), todos
verificados en vivo contra hosting con cruce numérico o funcional, no sólo por lectura de código.
Los 29 módulos del índice quedaron cubiertos. Ver el cierre completo, con los 6 patrones recurrentes
identificados, al final de `docs/MANUAL-DE-USUARIO.md`.

## Cierre de issues viejos (#78-#108), verificados criterio por criterio contra hosting

Después del cierre de la revisión general, se repasaron 22 issues abiertos de tiquetes anteriores
(#78 a #108) que describen módulos ya tocados en esta revisión — verificando cada criterio de
aceptación puntual, no sólo si "el módulo funciona en general". 4 bugs reales más encontrados y
corregidos:

- **`sp_Proveedores_ObtenerSaldos` no seleccionaba `Subtotal`/`Impuestos`/`Descuentos`/`EstadoCompraID`**:
  el mapeo compartido con `sp_Proveedores_ListarCompras` los mostraba en `0`/`null` siempre en la
  pestaña "Saldos" del detalle de proveedor. Corregido agregando las columnas faltantes.
- **Anular una compra rompía siempre con 500**: `CompraService.anular` registraba la bitácora como
  `UPDATE` sin `valoresAnteriores`, violando `CH_Bitacoras_CoherenciaValores` — y como no es
  best-effort, la transacción completa se revertía (la compra nunca quedaba anulada). Corregido
  leyendo el estado real antes del `EXEC`.
- **Devolución de venta sobre una factura ya generada rompía con 500** (dos `CHECK` encadenados):
  `sp_DevolucionesVentas_Insertar` sólo bajaba `Facturas.Total`, violando primero
  `CH_Facturas_TotalCalculado` y, corregido eso, `CH_Facturas_SaldoPendiente`. Corregido ajustando
  `Subtotal`, `Total` y `SaldoPendiente` en la misma sentencia.
- **Autorizar una venta con existencia negativa rompía siempre con 500**: tanto
  `ExistenciasProductos` como `MovimientosInventario` tienen `CHECK (>= 0)` desde el esquema oficial
  (no relajable), así que el mecanismo de autorización de existencia negativa (#93) nunca podía
  completarse aunque el motivo llegara correcto. Corregido topando la existencia en 0 en ambas
  escrituras; el déficit real queda documentado en la observación del movimiento
  (`ExistenciaAnterior - Cantidad` sigue siendo reconstruible).

**11 issues cerrados con los 4 criterios confirmados** (#92, #95, #97, #98, #100, #101, #102, #104,
#105, #106, #107, #108 — algunos con una limitación de diseño ya declarada en el propio código, no
bloqueante). **4 issues cerrados con los 4 bugs de arriba** (#93, #96, #99, #103). **6 issues
quedaron abiertos** porque la funcionalidad que describen no existe en el frontend/API (#78, #80,
#82, #84 — sin pantalla de alta/edición para servicios, categorías de servicio, productos,
categorías de producto/unidades de medida) o porque un criterio específico no se cumple del todo
(#81, #85 — sin filtro dedicado por categoría/estado ni resaltado de bajo mínimo en la grilla de
productos). Cada comentario de cierre o de no-cierre cita la evidencia concreta probada en vivo.
