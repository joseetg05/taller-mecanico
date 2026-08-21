# Decisiones tomadas sin consulta — tiquetes #66 a #90

Registro de **todo lo que hubo que decidir** durante la implementación de los diecinueve tiquetes del
bloque —órdenes de trabajo, empleados, entrega, servicios, productos e inventario— sin poder preguntar,
más lo que quedó **sin verificar** o **implementado pero no disparable**.

Cómo leerlo: cada entrada dice **qué se asumió**, **por qué**, **qué habría que confirmar** si la
decisión no era la que se quería, y **dónde quedó en el código**.

> **Sobre las referencias al código.** Cada tiquete vive en su propia rama y ninguno está mergeado
> todavía, así que un número de línea de hoy no va a coincidir con el de después del merge. Las
> referencias son **archivo + símbolo** (procedimiento, función, constante), que sobrevive al merge y se
> encuentra con un `grep`. Donde el archivo no existe en `main`, se indica la rama.

Convención de las marcas:

- **[decisión]** — se eligió una de dos o más salidas posibles.
- **[esquema]** — la decisión existe porque el esquema no alcanza; hay una petición asociada al final.
- **[no verificable]** — se implementó el contrato real, pero hoy no hay con qué dispararlo.
- **[no verificado]** — se implementó y se probó por API, pero no se ejercitó en el navegador.

---

## Decisiones transversales

Estas seis se resolvieron la primera vez que aparecieron y se aplicaron igual de ahí en adelante.

### T1. La base de las ramas del bloque de órdenes **[decisión]** — afecta #66 a #72, #76 y #77

**Qué asumí:** las ramas de órdenes salen de `integracion/cotizaciones-y-ordenes`, no de `main`.

**Por qué:** el módulo `ordenes` que el #65 creó **no está en `main`** —medido: `main` no tiene
`apps/api/src/modules/ordenes`— y esa rama de integración es `main` + los tiquetes #61 al #65, sin
divergencia. Sin ella, los siete tiquetes de órdenes no tienen dónde apoyarse.

**Qué habría que confirmar:** si la intención era mergear la integración a `main` antes del bloque. Si
se hace, los PR se pueden re-apuntar a `main` sin tocar una línea de código.

**Dónde quedó en el código:** en la base de cada PR (#199 a #205, #209 y #210) y dicho en su descripción.

### T2. Los tiquetes que dependen de otro del lote incluyen su rama **[decisión]**

**Qué asumí:** el #74 y el #75 incluyen la rama del #73; el #77, la del #76; el #88, la del #87; el #89,
la del #88; el #90, la del #89.

**Por qué:** comparten **el mismo archivo `.sql` y el mismo módulo de la API**, y varios **modifican** un
procedimiento del anterior —el #77 reemplaza `sp_EntregasVehiculos_Insertar`, el #88 y el #89 extienden
`sp_MovimientosInventario_Insertar`—. Una rama sacada de `main` a secas no compilaría ni se podría
probar, y el encargo pedía verificar cada criterio.

**Qué habría que confirmar:** el orden de merge, que está escrito al principio de cada PR dependiente.
No hay cadenas más largas de una: cada rama incluye a su predecesora, no a la predecesora de ésta —salvo
el módulo de inventario, que es una cadena real de cinco (#86 → #87 → #88 → #89 → #90)—.

**Dónde quedó en el código:** en la primera línea de la descripción de los PR #207, #208, #210, #216,
#217 y #218.

### T3. Rangos de códigos de error por módulo **[decisión]**

**Qué asumí:** `511xx` empleados, `512xx` entregas, `513xx` servicios, `514xx` productos, `515xx`
inventario. Los de órdenes siguen en `5100x`–`5102x`, como los dejó el #65.

**Por qué:** la guía técnica §4.3 marca `511xx` como el siguiente libre y cinco tiquetes del bloque
estrenan archivo. Se repartieron en orden de aparición.

**Qué habría que confirmar:** **hay una colisión real**. El #70 —que se implementó antes del #86— creó
`sql/procedimientos/inventario.sql` con el núcleo de movimientos usando `511xx`, que es el rango que el
#73 tomó para empleados. Funciona, porque cada servicio traduce sólo los suyos, pero **conviene
renumerar el núcleo del #70 a `515xx`** al mergear. El #87 ya lo trae renumerado.

**Dónde quedó en el código:** `sql/procedimientos/inventario.sql` (encabezado, rama del #86) y
`sql/procedimientos/empleados.sql` (encabezado, rama del #73).

### T4. Los permisos nuevos se crean en SQL, no sólo en la constante **[decisión]**

**Qué asumí:** toda clave de permiso nueva se inserta en `dbo.Permisos` desde el `.sql` del tiquete,
**además** de agregarla a `config/catalogo-permisos.ts`.

**Por qué:** `semilla.service.ts` siembra el catálogo **sólo cuando la tabla está vacía** —medido—, así
que en una base que ya tiene sus permisos la constante no crea nada. Es la misma razón por la que el #60
creó las suyas en SQL. Y siempre con su `INSERT` en `PermisosXRoles`: una clave sin asignar da 403 hasta
al administrador.

**Qué habría que confirmar:** nada; es el patrón que el proyecto ya usaba. Vale para
`inventario/autorizar-negativo` (#68), `empleados/*` (#73), `ordenes/autorizar-entrega` (#77),
`servicios/*` (#79), `productos/*` (#83) e `inventario/bodegas` (#86).

**Dónde quedó en el código:** al final de cada `sql/procedimientos/<modulo>.sql`, en el bloque comentado
«Los permisos del módulo».

### T5. Una sola clave para autorizar la existencia negativa **[decisión]**

**Qué asumí:** la clave es **`inventario/autorizar-negativo`**, la que creó el #68.

**Por qué:** el #68 la necesitó para su criterio 4 y el #70 la usa; el documento del **#87 §2.c propone
otro nombre** (`inventario/existencia-negativa`) y el #93 es el que define la definitiva. **Dos claves
para autorizar lo mismo dejarían la mitad de los roles autorizando y la otra mitad no**, así que se
reusó la que ya existía y estaba asignada.

**Qué habría que confirmar:** con quien tome el **#93**. Si elige el otro nombre, es un renombre en un
solo lugar —la constante `PERMISO_AUTORIZAR_NEGATIVO`— más el `INSERT` de la semilla.

**Dónde quedó en el código:** `apps/api/src/modules/ordenes/mensajes.ts`
(`PERMISO_AUTORIZAR_NEGATIVO`, ramas del #68 y del #70) y
`apps/api/src/modules/inventario/mensajes.ts` (misma constante, rama del #87).

### T6. La pantalla no se ejercitó en el navegador **[no verificado]** — afecta a los diecinueve

**Qué asumí:** verificar por API y por procedimiento, con `tsc` y `lint` limpios, y **decirlo** en cada
PR donde un criterio dependa de la interacción real.

**Por qué:** el entorno de esta corrida no incluyó una sesión de navegador. Todo lo que un `curl` puede
probar está probado —y en varios casos con pruebas que el documento no pedía—, pero los criterios de
confirmación visual, los diálogos y los literales en pantalla quedan **verificados por lectura del
código**, no por uso.

**Qué habría que confirmar:** los criterios marcados con ⚠️ en cada PR. Son, en general, los de
«mostrar confirmación con el literal X» y «conservar los datos al fallar».

**Dónde quedó en el código:** en la tabla de verificación de cada PR.

---

## #66 — Aprobar orden de trabajo

### 66.a Se aprueba desde `'Registrada'` **o** `'Pendiente de aprobación'` **[decisión]**

**Qué asumí:** la salida (c) del documento —aprobar desde los dos estados—, y el literal del criterio 3
para todos los demás.

**Por qué:** el estado que el criterio 3 nombra **no existía** y **ninguna transición llegaba a él**: el
#65 crea las órdenes en `'Registrada'`. Aplicar el criterio al pie de la letra dejaba un botón que nunca
se podía usar.

**Qué habría que confirmar:** cuando el #71 agregue la transición `Registrada → Pendiente de aprobación`,
quitar `'registrada'` de la lista de estados de partida. El resto no cambia.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`, `sp_OrdenesTrabajo_Aprobar` (la lista
está en el `IF ... NOT IN`).

### 66.b Los cuatro estados que faltaban se siembran acá **[decisión]**

**Qué asumí:** sembrar `Pendiente de aprobación`, `Aprobada`, `Suspendida` y `Facturada` en
`sp_OrdenesTrabajo_SembrarEstados`, y ejecutar la semilla al final del archivo.

**Por qué:** el #66 necesita dos de ellos y el #71 los diez. El riesgo real no era duplicar filas —el
`NOT EXISTS` lo evita— sino **dos nombres para el mismo estado**. Y el catálogo **no se siembra en el
arranque de la API**: `semilla.service.ts` no lo toca, así que aplicar el archivo tiene que dejarlo listo.

**Qué habría que confirmar:** que el #71 use exactamente estos diez nombres. Lo hace.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`, `sp_OrdenesTrabajo_SembrarEstados` y el
`EXEC` del final.

### 66.c El historial va en la transacción; la bitácora, best-effort **[decisión]**

**Qué asumí:** el registro de `HistorialEstadosOrdenesTrabajo` dentro de la transacción del
procedimiento, y la bitácora fuera.

**Por qué:** acá el «quién y cuándo» **tiene tabla propia**, al contrario del #57 —donde `Diagnosticos`
no tenía columnas y el dato sólo vivía en `Bitacoras`—. No es una incoherencia entre tiquetes: depende de
si el dato tiene dónde vivir (§7.4 de la guía).

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `apps/api/src/modules/ordenes/ordenes.service.ts`, método `aprobar`.

---

## #67 — Asignar mecánicos a la orden

### 67.a «Mecánico» es «activo y con especialidad» **[decisión]**

**Qué asumí:** reusar **el mismo filtro del #49** —`EstadoLaboral = 1 AND Especialidad IS NOT NULL`, con
su cláusula de respaldo— en vez de filtrar por `Puesto`.

**Por qué:** `Empleados.Especialidad` es texto libre sin CHECK ni catálogo, así que «ser mecánico» es una
convención, no un dato. Dos desplegables con criterios distintos mostrarían gente distinta y nadie
entendería por qué.

**Qué habría que confirmar:** si el negocio quiere un catálogo de especialidades de verdad. Es un tiquete
propio y toca el DDL.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`,
`sp_EmpleadosXOrdenTrabajo_ListarMecanicos`.

### 67.b Inactivo y suspendido se rechazan igual **[decisión] [esquema]**

**Qué asumí:** tratar `EstadoLaboral = 0` como «no disponible», sin distinguir suspendido, y **no
prometer** que el sistema los distingue.

**Por qué:** la columna es `bit`. Para *este* criterio la distinción no cambia nada —los dos casos se
rechazan con el mismo literal—, así que no valía bloquear el tiquete.

**Qué habría que confirmar:** la petición de esquema del #74 (ver la sección final). El #74 es el que
administra el estado.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`, `sp_EmpleadosXOrdenTrabajo_Asignar`.

### 67.c La asignación con actividad **no se borra**: se marca **[decisión]**

**Qué asumí:** al quitar un mecánico, si la fila tiene actividad se marca
`EstadoActividad = 'Retirado'`; si está vacía, se borra. Y la confirmación del criterio 3 **viaja en la
petición** (`?confirmar=true`).

**Por qué:** el #69 suma `HorasTrabajadas * CostoHora` al total de la orden. Borrar la fila **pierde
plata**. Y una advertencia que sólo vive en la pantalla la evade un `curl`, que es lo que el proyecto ya
aprendió con el kilometraje del #53.

**Qué habría que confirmar:** que **el #69 y el #72 excluyan las retiradas al listar asignaciones e
incluyan sus horas al sumar costos**. Es la consecuencia directa de esta decisión.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`, `sp_EmpleadosXOrdenTrabajo_Quitar`, y la
constante `ESTADO_ACTIVIDAD_RETIRADO` en `apps/api/src/modules/ordenes/mensajes.ts`.

### 67.d La asignación es aditiva, no un reemplazo **[decisión]**

**Qué asumí:** `PATCH /ordenes/:id/mecanicos` **agrega**; quitar es el `DELETE`.

**Por qué:** la misma tabla guarda las horas trabajadas, así que interpretar «la lista completa» borraría
actividad que nadie pidió borrar.

**Qué habría que confirmar:** nada, pero explica por qué el DTO rechaza una lista vacía: no significa
«quitar a todos», significa que el cliente se equivocó.

**Dónde quedó en el código:** `apps/api/src/modules/ordenes/dto/asignar-mecanicos.dto.ts`.

---

## #68 — Servicios y repuestos de la orden

### 68.a El descuento del criterio 1 **no se implementa por línea** **[decisión] [esquema]**

**Qué asumí:** la salida (b) del documento: no hay descuento por línea, y el de la cotización —a nivel
documento— sigue siendo el único.

**Por qué:** `ServiciosXOrdenTrabajo` tiene exactamente `Cantidad` y `PrecioUnitario`. Lo que **no** se
hizo es la salida (c) —meterlo en el precio unitario—, porque eso haría que el historial del vehículo
(#47) mintiera sobre lo que costó el trabajo.

**Qué habría que confirmar:** si el negocio descuenta por línea en la orden. Es una columna y está en la
sección final.

**Dónde quedó en el código:** `apps/web/data/ordenes.ts`, `AVISO_SIN_DESCUENTO_POR_LINEA`, y el
encabezado del bloque «Líneas de la orden» en `sql/procedimientos/ordenes.sql`.

### 68.b La autorización del excedente es un permiso **[decisión]**

**Qué asumí:** crear `inventario/autorizar-negativo` y mirarla **del usuario que opera**, no de una
bandera del cuerpo.

**Por qué:** una bandera que manda el cliente no autoriza nada. Es el patrón del descuento sobre el
límite del #60.

**Qué habría que confirmar:** ver **T5**. El #93 define el nombre definitivo.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql` (el `INSERT` en `dbo.Permisos`) y
`ordenes.service.ts`, método `agregarRepuesto`.

### 68.c El total se calcula con la fórmula del #43 **[decisión]**

**Qué asumí:** `total` = servicios + repuestos, **igual que `sp_Clientes_ListarReparaciones`**, y la mano
de obra aparte en `totalManoObra`.

**Por qué:** `OrdenesTrabajo` no tiene columna de total, y si acá se sumara distinto, el historial del
cliente, el del vehículo y el detalle de la orden mostrarían tres números para lo mismo.

**Qué habría que confirmar:** **el #69 cambia esta fórmula**: incluye la mano de obra en las tres
lecturas. Al mergear, **gana la del #69**.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`, columna `Total` de
`sp_OrdenesTrabajo_Listar` (rama del #68) y las tres fórmulas de la rama del #69.

### 68.d Se agregan los dos `_Eliminar` que el criterio 6 no nombra **[decisión]**

**Qué asumí:** implementarlos igual.

**Por qué:** una pantalla que agrega y no quita no sirve; la línea equivocada se corrige quitándola.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`,
`sp_ServiciosXOrdenTrabajo_Eliminar` y `sp_RepuestosXOrdenTrabajo_Eliminar`.

### 68.e Las líneas no se editan en los estados terminales **[decisión]**

**Qué asumí:** bloquear la edición en `Finalizada`, `Facturada`, `Entregada` y `Cancelada`, aunque ningún
criterio del #68 lo pida.

**Por qué:** editar el detalle de una orden entregada cambia lo que el cliente ya pagó.

**Qué habría que confirmar:** al mergear con el #71, **queda su versión** de
`sp_OrdenesTrabajo_ValidarEditable` —que además acepta la autorización de `ordenes/cerrar`— y el #68 debe
pasarle el permiso.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`, `sp_OrdenesTrabajo_ValidarEditable` (dos
versiones: rama del #68 y rama del #71).

---

## #69 — Actividad y horas del empleado

### 69.a Registrar actividad **actualiza** la asignación, no inserta **[decisión]**

**Qué asumí:** la salida (a) del documento: un mecánico tiene **una** actividad por orden.

**Por qué:** el esquema puso la asignación y la actividad en la misma fila, y así el #67 sigue viendo un
solo mecánico por asignación.

**Qué habría que confirmar:** si el negocio necesita varias jornadas por mecánico. Es una tabla de
detalle y está en la sección final.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`,
`sp_EmpleadosXOrdenTrabajo_RegistrarActividad` (es un `UPDATE`).

### 69.b Las **tres** fórmulas del total cambian en este tiquete **[decisión]**

**Qué asumí:** sumar la mano de obra en `sp_OrdenesTrabajo_Listar`, `sp_Clientes_ListarReparaciones`
(#43) y `sp_Vehiculos_ListarHistorial` (#47).

**Por qué:** «sumar el costo al total» no tiene dónde guardarse —no hay columna de total—, así que
significa entrar en la fórmula. Y tocar una sola dejaría la misma orden con dos totales según la
pantalla.

**Qué habría que confirmar:** que el número nuevo es el esperado por el negocio: **el total de las
órdenes sube** respecto de lo que el #43 y el #47 devolvían antes. Verificado: 156000 en las tres.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`, `sql/procedimientos/clientes.sql` y
`sql/procedimientos/vehiculos.sql`, columna `Total` en las tres (rama del #69).

### 69.c La pertenencia se exime con `ordenes/aprobar` **[decisión]**

**Qué asumí:** el mecánico sólo registra **su propio** empleado y **sólo en órdenes asignadas**; quien
tiene `ordenes/aprobar` puede registrar la de otro. Lo que **nadie** puede es registrar horas de un
mecánico no asignado.

**Por qué:** el criterio nombra al Mecánico, y un Supervisor que corrige horas no debería quedar
bloqueado. Se reusó una clave existente y asignada en vez de crear otra.

**Qué habría que confirmar:** si «Gerente» —que la historia menciona y la semilla no tiene— debería
tenerla también.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`,
`sp_EmpleadosXOrdenTrabajo_RegistrarActividad` (el bloque `@EsSupervisor`), y `PERMISO_SUPERVISION` en
`apps/api/src/modules/ordenes/mensajes.ts`.

### 69.d `EstadoActividad` con tres valores sostenidos por el código **[decisión]**

**Qué asumí:** `Pendiente`, `En proceso`, `Finalizada`, validados en el DTO **y** en el procedimiento.

**Por qué:** la columna es `varchar(20)` sin CHECK ni catálogo; sin la validación, un `curl` deja
cualquier texto.

**Qué habría que confirmar:** los tres nombres con el negocio.

**Dónde quedó en el código:** `ESTADOS_DE_ACTIVIDAD` en `apps/api/src/modules/ordenes/mensajes.ts` y el
`IF ... NOT IN` del procedimiento.

### 69.e No hay tarifa de referencia por empleado **[esquema]**

**Qué asumí:** el costo por hora se escribe a mano en cada registro, y la pantalla lo dice.

**Por qué:** `Empleados` no tiene columna de tarifa —medido—.

**Qué habría que confirmar:** si el negocio quiere una tarifa por empleado o por puesto.

**Dónde quedó en el código:** `AVISO_COSTO_HORA_MANUAL` en `apps/web/data/ordenes.ts`.

---

## #70 — Consumir repuestos

### 70.a Este tiquete escribe el núcleo del inventario **[decisión]**

**Qué asumí:** crear `sql/procedimientos/inventario.sql` con la semilla de los nueve tipos (ids fijos
1..9), `fn_SignoMovimientoInventario` y `sp_MovimientosInventario_Insertar` —con candado, `MERGE` y
patrón de transacción anidada—, aunque su dueño sea el #87.

**Por qué:** el consumo de repuestos no se puede hacer sin descontar, y el documento del #70 pide
explícitamente **no escribir un segundo descuento**. Escribirlo una vez y bien era la única salida que no
dejaba dos caminos a `ExistenciasProductos`.

**Qué habría que confirmar:** al mergear, el #87 trae **el mismo núcleo renumerado a `515xx`**: hay que
quedarse con una copia. Ver **T3**.

**Dónde quedó en el código:** `sql/procedimientos/inventario.sql` (rama del #70) y el mismo archivo en la
rama del #87.

### 70.b La bodega de salida es `Productos.BodegaID` **[decisión]**

**Qué asumí:** cada línea sale de la bodega propia de su producto, con el parámetro opcional para el día
que la pantalla quiera elegir.

**Por qué:** la orden no tiene bodega y hoy hay **una sola** bodega, así que cualquier otra cosa era
trabajo que no se podía ni probar.

**Qué habría que confirmar:** el #89 (traslados) es donde esto empieza a importar. El parámetro ya está.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`,
`sp_OrdenesTrabajo_ConsumirRepuestos` (`@BodegaID`).

### 70.c «Ya consumido» se deriva de los movimientos **[decisión] [esquema]**

**Qué asumí:** una línea está consumida si existe un movimiento de «uso en orden de trabajo» con el
código de la orden como `DocumentoReferencia` para ese producto. Consumir dos veces no descuenta dos
veces, y «nada que consumir» **no es un error**.

**Por qué:** `RepuestosXOrdenTrabajo` no tiene columna que lo diga, y el rastro queda donde alguien lo va
a buscar.

**Qué habría que confirmar:** la columna `Consumido bit` o `FechaConsumo` (sección final). Con ella, la
derivación se reemplaza por una lectura directa.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`, el `NOT EXISTS` de
`sp_OrdenesTrabajo_ConsumirRepuestos`, y la columna `consumido` de `sp_OrdenesTrabajo_Listar`.

### 70.d La alerta de mínimo viaja pero **no se persiste** **[decisión]** — resuelto en el #90

**Qué asumí:** devolver `bajoMinimo` en la respuesta y mostrarlo; no escribir nada.

**Por qué:** cuando se implementó el #70 no había tabla de alertas en uso —`Notificaciones` vacía— y la
alerta de mínimo es el #91.

**Qué habría que confirmar:** **el #90 sí la persiste** (ver 90.d). Al mergear, la señal del #70 sigue
sirviendo para la pantalla y la notificación la genera el procedimiento del inventario.

**Dónde quedó en el código:** columna `bajoMinimo` de `sp_OrdenesTrabajo_Listar` (rama del #70) y el
bloque de alerta en `sp_MovimientosInventario_Insertar` (rama del #90).

---

## #71 — Estados e historial de la orden

### 71.a El `PATCH` genérico rechaza `'Aprobada'` y `'Entregada'` **[decisión]**

**Qué asumí:** rechazarlos con un mensaje que dice **por dónde va cada uno**.

**Por qué:** si el genérico los aceptara, el permiso, la confirmación y los datos obligatorios del #66 y
del #76 se evadirían con una línea de `curl`. Es lo que el #56 tuvo que cerrar para el #57 y el #58.

**Qué habría que confirmar:** `'Facturada'` probablemente sea del #106; hoy el genérico la permite desde
`'Finalizada'`.

**Dónde quedó en el código:** `sql/procedimientos/ordenes.sql`,
`sp_OrdenesTrabajo_ValidarTransicion`.

### 71.b La tabla de transiciones propuesta, con `Cancelada` desde todo **[decisión]**

**Qué asumí:** la tabla del §4 del documento, con `Cancelada` alcanzable desde cualquier estado no
terminal y `Entregada`/`Cancelada` terminales.

**Por qué:** cancelar es siempre posible mientras el trabajo no se haya entregado, y repetirlo nueve
veces en la tabla la haría ilegible.

**Qué habría que confirmar:** la tabla con el negocio. Está en un solo procedimiento y es una lista de
pares.

**Dónde quedó en el código:** el `VALUES` de `sp_OrdenesTrabajo_ValidarTransicion`.

### 71.c La observación es obligatoria en **todas** las transiciones **[decisión]**

**Qué asumí:** exigirla siempre, que es lo conservador.

**Por qué:** el criterio dice «un cambio de estado», sin distinguir. El #66 aprueba por su propio
endpoint con una observación por omisión (`'Orden aprobada.'`), así que no choca.

**Qué habría que confirmar:** si el negocio quiere exigirla sólo al suspender y cancelar.

**Dónde quedó en el código:** `sp_OrdenesTrabajo_CambiarEstado` y
`apps/api/src/modules/ordenes/dto/cambiar-estado-orden.dto.ts`.

### 71.d «Permisos especiales» del criterio 3 es `ordenes/cerrar` **[decisión]**

**Qué asumí:** reusar esa clave, y que `'Facturada'`, `'Entregada'` y `'Cancelada'` **no se levanten** con
ella.

**Por qué:** ya existe y está asignada a Administrador y Supervisor; y cambiar el detalle de una orden
facturada no es una edición, es una nota de crédito.

**Qué habría que confirmar:** que el #68 y el #69 llamen a `sp_OrdenesTrabajo_ValidarEditable` pasándole
el permiso. Hoy el #68 tiene su propia versión sin ese parámetro (ver 68.e).

**Dónde quedó en el código:** `sp_OrdenesTrabajo_ValidarEditable` y `PERMISO_EDITAR_FINALIZADA` en
`apps/api/src/modules/ordenes/mensajes.ts`.

### 71.e El estado anterior se deriva con `LAG` **[decisión]**

**Qué asumí:** calcularlo, no guardarlo, y ordenar por `FechaHora` **más** `HistorialEstadoOTID`.

**Por qué:** guardarlo duplicado permitiría que las dos versiones se contradigan. Y `FechaHora` sola no
desempata dos cambios del mismo segundo, que pasa cuando un procedimiento hace dos transiciones seguidas.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `sp_HistorialEstadosOrdenesTrabajo_Listar`.

---

## #72 — Consultar órdenes de trabajo

### 72.a El total incluye la mano de obra **[decisión]**

**Qué asumí:** la fórmula del #69.

**Por qué:** el documento del #72 pide explícitamente que el total coincida con el del #43 y el #47, y el
#69 los cambió.

**Qué habría que confirmar:** **este tiquete depende del #69**. En su rama, `clientes.sql` y
`vehiculos.sql` son los de base, así que con datos de mano de obra y sin el #69 mergeado los tres números
no coincidirían.

**Dónde quedó en el código:** columna `Total` de `sp_OrdenesTrabajo_Listar` (rama del #72).

### 72.b El rango de fechas se traduce con `AT TIME ZONE` **[decisión]**

**Qué asumí:** la pantalla manda **días** (`2026-08-21`) y el procedimiento traduce el borde del día del
taller a UTC.

**Por qué:** `FechaApertura` está en UTC y comparar el día tal cual toma las 00:00 UTC como borde —las
18:00 del día anterior en hora del taller—. Es el defecto que el #64 pagó.

**Qué habría que confirmar:** que ninguna otra pantalla mande un instante ISO completo a estos
parámetros. Hoy sólo la de órdenes y la de movimientos los usan, y las dos mandan días.

**Dónde quedó en el código:** `sp_OrdenesTrabajo_Listar` (`@DesdeUtc` / `@HastaUtc`) y
`sp_MovimientosInventario_Listar`.

### 72.c «Atrasada» excluye cuatro estados y las órdenes sin fecha **[decisión]**

**Qué asumí:** `FechaEstimadaEntrega IS NOT NULL`, menor a `SYSUTCDATETIME()`, y estado **no** en
`finalizada`, `facturada`, `entregada`, `cancelada`. Bandera calculada.

**Por qué:** una orden sin fecha estimada no está atrasada; y comparar por un nombre suelto se rompe en
silencio cuando alguien agrega un estado.

**Qué habría que confirmar:** los cuatro estados «cerrados» con el negocio.

**Dónde quedó en el código:** columna `EstaAtrasada` de `sp_OrdenesTrabajo_Listar`.

### 72.d El atajo del Mecánico usa el mismo filtro **[decisión]**

**Qué asumí:** precargar `empleadoId` con `usuario.empleadoId`; si no hay empleado vinculado, **no se
ofrece**.

**Por qué:** un solo camino en el procedimiento, y el atajo es comodidad de pantalla.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `apps/web/app/(main)/ordenes/page.tsx`, `alternarMisOrdenes`.

---

## #73 — Registrar empleado

### 73.a `Usuarios.EmpleadoID` es `NOT NULL`: el criterio 4 no es representable **[esquema] [no verificable]**

**Qué asumí:** el parámetro `usuarioId` queda **opcional por diseño** y el rechazo **dice la verdad**: que
todo usuario ya tiene empleado porque la columna no admite nulos.

**Por qué:** es el hallazgo que el documento del tiquete no anticipaba. **No existe ningún usuario sin
empleado**, así que vincular sería *mover* un usuario de un empleado a otro — justo lo que el criterio
prohíbe. Es el mismo tratamiento que el #65 le dio a `OrdenesTrabajo.CotizacionID`.

**Qué habría que confirmar:** si se quiere el flujo, hace falta que la columna sea nullable (sección
final). El día que lo sea, **la validación empieza a pasar sola**.

Y una precisión: el criterio dice «un usuario no puede estar vinculado a dos empleados», que es
**imposible por construcción**. Lo que sí puede pasar —y es lo que el procedimiento impide— es **dos
usuarios apuntando al mismo empleado**, porque esa columna no tiene índice único.

**Dónde quedó en el código:** `sql/procedimientos/empleados.sql`, `sp_Empleados_Insertar` (el bloque
`@UsuarioID`), y `MENSAJE_VINCULO_NO_REPRESENTABLE` en
`apps/api/src/modules/empleados/mensajes.ts`.

### 73.b `Puesto` obligatorio por aplicación **[decisión]**

**Qué asumí:** exigirlo en el DTO **y** en el procedimiento, con tope **50**.

**Por qué:** la columna es nullable y el criterio 2 lo pide. Ser más restrictivo que la columna no
contradice el criterio: el criterio dice qué tiene que fallar, no qué tiene permitido pasar.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `sp_Empleados_Insertar` y
`apps/api/src/modules/empleados/dto/crear-empleado.dto.ts`.

### 73.c No se crea catálogo de puestos ni especialidades **[decisión]**

**Qué asumí:** dejarlos como texto libre y **sugerir** los valores ya usados.

**Por qué:** de `Especialidad` sale «quién es mecánico» en toda la aplicación (67.a). Un catálogo cerrado
acá movería esa regla sin que nadie lo pidiera. Y sin la sugerencia terminan conviviendo `Mecanico`,
`Mecánico` y `mecanico` como tres puestos distintos.

**Qué habría que confirmar:** si el negocio quiere catálogos. Son dos tablas nuevas.

**Dónde quedó en el código:** `sp_Empleados_ListarPuestos`.

### 73.d El `GET` se migró de `usuarios/consultar` a `empleados/consultar` **[decisión]**

**Qué asumí:** migrar la lectura y el permiso en este tiquete, junto con el alta.

**Por qué:** el `GET` usaba la clave de usuarios —un atajo del #49—, así que **quien podía ver usuarios
veía empleados por una puerta que nadie revisó**. Y dejar la lectura por repositorio mientras el alta iba
por procedimiento habría dejado dos caminos a la misma tabla.

**Qué habría que confirmar:** que ninguna pantalla dependiera de esa puerta. El desplegable de empleados
de `/usuarios` la usa, y los roles que tienen `usuarios/consultar` recibieron también
`empleados/consultar`.

**Dónde quedó en el código:** `apps/api/src/modules/empleados/empleados.controller.ts` y el bloque de
permisos de `sql/procedimientos/empleados.sql`.

---

## #74 — Modificar empleado y estado laboral

### 74.a Dos estados laborales, no tres **[decisión] [esquema]**

**Qué asumí:** la salida (b) del documento: **Activo e Inactivo**, y **decirlo** en la pantalla.

**Por qué:** `EstadoLaboral` es `bit`. Lo que **no** se hizo es mapear «Suspendido» a `0` y mostrarlo como
si existiera: funcionalmente no cambia nada —la asignación rechaza igual a los dos— pero la pantalla
estaría mintiendo sobre el dato, y un reporte por estado laboral no podría separarlos.

**Qué habría que confirmar:** la petición de esquema (sección final). **El criterio 2 queda cumplido en
dos tercios.**

**Dónde quedó en el código:** `ESTADOS_LABORALES` en `apps/web/data/empleados.ts`,
`AVISO_SUSPENDIDO_PENDIENTE` en el mismo archivo, y el encabezado del bloque del #74 en
`sql/procedimientos/empleados.sql`.

### 74.b El aviso del criterio 4 es una señal, y desactivar el acceso es otra llamada **[decisión]**

**Qué asumí:** el procedimiento devuelve `tieneUsuarioActivo`; si el usuario acepta, la pantalla llama a
`PATCH /usuarios/:id/estado` (#33).

**Por qué:** es un aviso con acción opcional, no una validación. Y **ese endpoint no se reimplementa**:
ahí vive la regla de que nadie puede desactivarse a sí mismo, y copiarla la dejaría desincronizada.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `sp_Empleados_CambiarEstadoLaboral` (el `SELECT` final) y
`confirmarCambioDeEstado` en `apps/web/app/(main)/empleados/page.tsx`.

### 74.c El criterio 3 ya se cumplía: se verificó, no se construyó **[decisión]**

**Qué asumí:** no tocar `sp_Citas_ListarCatalogos`.

**Por qué:** medido, **ya filtra `EstadoLaboral = 1`** y conserva al ya asignado con
`OR em.EmpleadoID = @Empleado` — la regla `activos ∪ { el ya asignado }` de `CONTEXTO-DESARROLLO.md` §4.
Verificado de punta a punta: al desactivar un mecánico desaparece del desplegable y sus citas anteriores
siguen mostrándolo.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `sql/procedimientos/citas.sql`, `sp_Citas_ListarCatalogos` (sin cambios).

---

## #75 — Consultar empleados

### 75.a El buscador se queda en el cliente **[decisión]**

**Qué asumí:** `filters` + entrada `global` + `useMemo`, con nombre, identificación y puesto.

**Por qué:** `FilterService.contains` de PrimeReact aplica `removeAccents` de los dos lados, así que
`jose` encuentra `José` gratis; en SQL Server eso dependería del *collation*.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `apps/web/app/(main)/empleados/page.tsx`, `filtros`.

### 75.b El filtro de especialidad se arma con los valores reales **[decisión]**

**Qué asumí:** llenar el desplegable con `sp_Empleados_ListarPuestos`, y agregar un atajo «Solo
mecánicos» que filtra por «tiene especialidad».

**Por qué:** una lista escrita a mano no podría filtrar una especialidad nueva; y si llevara ids
inventados, se repetiría el defecto del #59 y el #64. El atajo es lo que el criterio 3 realmente busca.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `esMecanico` en `apps/web/data/empleados.ts`.

---

## #76 — Registrar la entrega del vehículo

### 76.a La confirmación de trabajos es condición, no dato **[decisión] [esquema]**

**Qué asumí:** la marca viaja en la petición y **no se guarda**: si la entrega existe, es porque se
confirmó.

**Por qué:** no hay columna. Es el mismo patrón del `kilometrajeConfirmado` del #53, con una diferencia
que conviene notar: allá la marca **permite continuar**; acá **habilita** la operación.

**Qué habría que confirmar:** **no queda registro de quién confirmó los trabajos** más allá de la
bitácora. Si el negocio lo necesita, es una columna (sección final).

**Dónde quedó en el código:** `sp_EntregasVehiculos_Insertar` (`@TrabajosConfirmados`) y el encabezado de
`sql/procedimientos/entregas.sql`.

### 76.b La garantía se muestra y **no se registra** **[decisión] [no verificable]**

**Qué asumí:** informar el plazo de `ConfiguracionesGenerales.PlazoGarantiasDefault` y no crear la
garantía.

**Por qué:** `Garantias` existe pero su alta es el **#114**; crearla acá dejaría dos caminos al mismo
registro.

**Qué habría que confirmar:** el criterio 1 pide «garantía de los trabajos» y **queda mostrada, no
registrada**. Cuando el #114 exista, el formulario puede delegar.

**Dónde quedó en el código:** `avisoDeGarantia` en `apps/web/data/entregas.ts` y `PlazoGarantiaDias` en
`sp_EntregasVehiculos_ObtenerContexto`.

### 76.c El kilometraje **rechaza**, al revés del #53 **[decisión]**

**Qué asumí:** validación dura, sin marca de confirmación.

**Por qué:** el criterio 2 dice «y no guardar», y el vehículo estuvo en el taller: no puede salir con
menos kilómetros de los que entró. **Está comentado en el procedimiento** para que nadie unifique las dos
reglas.

**Qué habría que confirmar:** nada. El kilometraje de ingreso sale de la recepción por el camino
`Cotizacion → Diagnosticos → Recepciones` —medido y funcionando—, con `Vehiculos.KilometrajeActual` como
respaldo.

**Dónde quedó en el código:** `sp_EntregasVehiculos_Insertar` (el `THROW 51204`).

### 76.d La entrega actualiza el kilometraje del vehículo **[decisión]**

**Qué asumí:** dejar `Vehiculos.KilometrajeActual` al día con el de salida, sólo hacia arriba.

**Por qué:** es el último dato real del odómetro, y el #53 lo usa como «anterior» en la próxima recepción.
Sin esto, la próxima recepción advertiría un retroceso que no ocurrió.

**Qué habría que confirmar:** nada, pero **no lo pide ningún criterio**: es una consecuencia que conviene
que esté escrita.

**Dónde quedó en el código:** el último `UPDATE` de `sp_EntregasVehiculos_Insertar`.

### 76.e `EstadosPagos` sembrado con tres valores **[decisión]**

**Qué asumí:** `Pendiente`, `Pagado parcial`, `Pagado`.

**Por qué:** la tabla estaba **vacía** y `EstadoPagoID` es `NOT NULL` con FK: sin sembrarla el `INSERT` no
podía funcionar.

**Qué habría que confirmar:** **los nombres con el módulo de pagos (#111–#113)**, que usa la misma tabla.
Si allá se siembra `'Pagada'`, quedan dos filas para lo mismo.

**Dónde quedó en el código:** `sp_EstadosPagos_Sembrar`.

---

## #77 — Autorizar entrega con pendientes

### 77.a Qué cuenta como «pendiente», en una sola lista **[decisión]**

**Qué asumí:** tres cosas —la orden que no está terminada, las actividades sin cerrar y la factura con
saldo— en `sp_OrdenesTrabajo_ListarPendientes`, usada **por las dos rutas**.

**Por qué:** si la entrega comprobara una lista y la autorización otra, la autorización podría saltarse
cosas que el camino normal bloquea. Y se devuelve **la lista, no un `bit`**: quien firma la excepción
tiene que ver qué firma.

**Qué habría que confirmar:** la lista con el negocio. Y una corrección al documento: **el §2.a del #77
habla de una tabla `ActividadesOrdenesTrabajo` que no existe** —la actividad vive en
`EmpleadosXOrdenTrabajo` (#67 y #69)—.

**Dónde quedó en el código:** `sql/procedimientos/entregas.sql`,
`sp_OrdenesTrabajo_ListarPendientes`.

### 77.b El motivo se guarda sólo en la bitácora **[decisión] [esquema]**

**Qué asumí:** la bitácora **obligatoria y transaccional** —si falla, no hay autorización— y el motivo
**además** en el historial de la orden.

**Por qué:** `EntregasVehiculos` no tiene columna de motivo ni marca de autorización. El historial es lo
único que se ve desde una pantalla: sin él, la excepción sería invisible en el detalle.

**Qué habría que confirmar:** las cuatro columnas de la sección final. **El criterio 3 queda cumplido en
lo esencial y no en lo visible.**

**Dónde quedó en el código:** `sp_EntregasVehiculos_AutorizarConPendientes` y
`autorizarConPendientes` en `apps/api/src/modules/entregas/entregas.service.ts`.

### 77.c Clave propia, no `ordenes/cerrar` **[decisión]**

**Qué asumí:** crear `ordenes/autorizar-entrega`, sólo Administrador y Supervisor, y controlar **por
clave y no por nombre de rol**.

**Por qué:** quien registra una entrega normal no es por eso quien autoriza la excepción; si compartieran
clave, el criterio 2 sería indistinguible del #76. Y validar por nombre de rol repetiría el acoplamiento
que el #69 dejó anotado.

**Qué habría que confirmar:** si «Gerente» debería tenerla. El rol no existe en la semilla.

**Dónde quedó en el código:** el `INSERT` de permisos al final de `sql/procedimientos/entregas.sql`.

### 77.d La autorización **delega** en la entrega normal **[decisión]**

**Qué asumí:** `sp_EntregasVehiculos_AutorizarConPendientes` llama a `_Insertar` con
`@OmitirPendientes = 1`, y esa marca **no viaja desde la API**.

**Por qué:** copiar el cuerpo dejaría la autorización con la versión vieja de cada validación. Y si el
front pudiera mandar la marca, el criterio 1 no existiría.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** los dos procedimientos en `sql/procedimientos/entregas.sql`.

### 77.e El criterio 4 está implementado y no se puede disparar **[no verificable]**

**Qué asumí:** consultar `Facturas.SaldoPendiente > 0`, que **hoy no encuentra nada**.

**Por qué:** la tabla está vacía y la facturación es el **#105** en adelante. Está escrito para que el día
que exista funcione sin tocar nada; inventar la advertencia con datos falsos sería peor.

**Qué habría que confirmar:** volver a probarlo cuando exista el #105.

**Dónde quedó en el código:** el tercer `SELECT` de `sp_OrdenesTrabajo_ListarPendientes`.

---

## #79 — Modificar el precio de un servicio

### 79.a Este tiquete estrena el módulo de servicios **[decisión]**

**Qué asumí:** crear `sql/procedimientos/servicios.sql`, el módulo de la API y la pantalla, con lo mínimo
—lectura y precio—.

**Por qué:** la tarifa no se puede cambiar sin una pantalla desde donde verla, y el dueño del catálogo
(#78) no está en este lote.

**Qué habría que confirmar:** **coordinar con quien tome el #78** quién siembra las claves. El `NOT
EXISTS` evita filas repetidas, no evita dos nombres para la misma capacidad.

**Dónde quedó en el código:** `sql/procedimientos/servicios.sql` completo.

### 79.b Clave propia para el precio **[decisión]**

**Qué asumí:** `servicios/modificar-precio`, sólo Administrador, distinta de `servicios/modificar`.

**Por qué:** es el punto del criterio 1: se puede poder corregir el nombre de un servicio sin poder
cambiar su tarifa. Por eso el precio tiene **su propia puerta** y no es un campo del `PATCH` general.

**Qué habría que confirmar:** con el #78, que va a tener el `PATCH` general.

**Dónde quedó en el código:** `PERMISO_MODIFICAR_PRECIO` en
`apps/api/src/modules/servicios/mensajes.ts`.

### 79.c La bitácora es el histórico de precios **[decisión]**

**Qué asumí:** obligatoria y transaccional, y **no pedir** una tabla de histórico.

**Por qué:** `PrecioBase` guarda sólo el precio actual, así que el anterior **no existe en ningún otro
lado**; y `Bitacoras` tiene `ValoresAnteriores` y `ValoresNuevos`, que es exactamente esto.

**Qué habría que confirmar:** si el negocio quiere consultar el histórico desde una pantalla. Hoy se mira
en la bitácora.

**Dónde quedó en el código:** `actualizarPrecio` en
`apps/api/src/modules/servicios/servicios.service.ts`.

### 79.d El criterio 4 se verificó, no se construyó **[decisión]**

**Qué asumí:** no tocar nada.

**Por qué:** el esquema ya lo garantiza —`ServiciosXOrdenTrabajo.PrecioUnitario` es una copia—. Con el
precio del servicio 9 en 999999, los totales de las seis órdenes **y de las cotizaciones** no se movieron.
La excepción que el documento temía —`ServiciosXCotizaciones` sin columna de precio— **tampoco es un
problema**: el total sale de `CostoManoObra`, que también es una copia. **No hay hallazgo que reportar.**

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** la verificación está en el PR #211.

---

## #83 — Compatibilidad de repuestos

### 83.a Un solo rango de años por modelo **[decisión] [esquema]**

**Qué asumí:** no cambiar la llave, detectar el duplicado antes del `INSERT` y responder `409` con un
mensaje que dice qué hacer.

**Por qué:** la `PK` es `(ProductoID, MarcaVehiculoID, ModeloVehiculoID)`: **los años no son parte de la
clave**. Una pieza que sirve para el Corolla 2005–2010 y otra vez para el 2015–2020 **no es
representable**. Lo que no se hizo es dejar salir el error de llave como un 500.

**Qué habría que confirmar:** la petición de esquema (sección final). **El criterio 1 se cumple con un
rango por modelo.**

**Dónde quedó en el código:** `sp_ProductosXVehiculosCompatibles_Insertar` (el `THROW 51405`).

### 83.b El borrado recibe las tres claves **[decisión]**

**Qué asumí:** `DELETE /productos/:id/compatibilidades/:marcaVehiculoId/:modeloVehiculoId`.

**Por qué:** la tabla **no tiene columna de id**. Es el único borrado del proyecto con esta forma, y
conviene que la URL lo diga.

**Qué habría que confirmar:** nada; cambia si llega el id propio.

**Dónde quedó en el código:** `sp_ProductosXVehiculosCompatibles_Eliminar` y el controlador de productos.

### 83.c El filtro de compatibilidad viene apagado **[decisión]**

**Qué asumí:** dos parámetros separados —`compatibleConVehiculo` marca, `soloCompatibles` filtra— y el
segundo apagado por omisión. Y `esCompatible` es **`null`** cuando no se preguntó, distinto de `false`.

**Por qué:** hoy la tabla está casi vacía: filtrar de una no devolvería ningún producto y el #68
parecería roto. Y **un producto sin compatibilidades no es incompatible**: es un producto sin datos, así
que la pantalla marca «Sin datos» y **nunca bloquea**.

**Qué habría que confirmar:** cuándo encender el filtro por omisión. Cuando el catálogo esté cargado.

**Dónde quedó en el código:** `sp_Productos_Listar` (`@SoloCompatibles`) y `AVISO_FILTRO_APAGADO` en
`apps/web/data/productos.ts`.

### 83.d El #68 todavía no usa el filtro **[decisión]**

**Qué asumí:** dejar el endpoint listo y **no tocar el #68**.

**Por qué:** está en otra rama, y el encargo pide no arreglar defectos fuera de su rama.

**Qué habría que confirmar:** que el #68 use `GET /productos?compatibleConVehiculo=<id>` en su
desplegable de repuestos. Es un cambio de una línea en `listarCatalogoDeLineas`.

**Dónde quedó en el código:** pendiente, en `sql/procedimientos/ordenes.sql`
(`sp_OrdenesTrabajo_ListarCatalogoDeLineas`, rama del #68).

---

## #86 — Administrar bodegas

### 86.a `ExistenciasProductos` es la verdad **[decisión]** — afecta #87 a #90

**Qué asumí:** `ExistenciasProductos` dice dónde está un producto; `Productos.BodegaID` es sólo su
**bodega por omisión**.

**Por qué:** las dos columnas existen y no las creamos nosotros. La primera tiene cantidad y permite el
mismo producto en varias bodegas. Consecuencias ya fijadas: un traslado **no toca** `Productos.BodegaID`,
y toda cuenta de existencias va contra `ExistenciasProductos`.

**Qué habría que confirmar:** nada, pero es la decisión que evita que el #87 al #90 la tomen distinto.

**Dónde quedó en el código:** encabezado de `sql/procedimientos/inventario.sql`.

### 86.b No hay campo de descripción **[esquema]**

**Qué asumí:** implementar con nombre, ubicación y estado, y **no mostrar** un campo que no se guarda.

**Por qué:** la columna no existe. Un campo que no persiste es peor que no tenerlo.

**Qué habría que confirmar:** la petición de esquema. **El criterio 1 se cumple con tres de cuatro
datos.**

**Dónde quedó en el código:** `AVISO_SIN_DESCRIPCION` en `apps/web/data/inventario.ts` y el `TODO(#86)`
del encabezado del `.sql`.

### 86.c El borrado no se implementa **[decisión]**

**Qué asumí:** no crear `sp_Bodegas_Eliminar`; devolver `TieneMovimientos` y **explicar en la pantalla**,
donde estaría el botón, por qué no está.

**Por qué:** el criterio 6 no lo lista, el proyecto desactiva catálogos en vez de borrarlos (#38, #40), y
borrar una bodega con movimientos **rompería la trazabilidad que el #87 existe para dar**.

**Qué habría que confirmar:** si el revisor quiere el `DELETE` que devuelve el literal del criterio 4.
Sería cumplirlo literalmente y peor producto.

**Dónde quedó en el código:** `sp_Bodegas_Listar` (columna `TieneMovimientos`) y el encabezado del
archivo.

### 86.d La cuenta del criterio 3 es de existencias mayores que cero **[decisión]**

**Qué asumí:** contar `ExistenciaActual > 0`, y poner el número **aparte del literal**.

**Por qué:** la tabla guarda también filas en cero, y contarlas todas dejaría una bodega vacía imposible
de desactivar. El literal es fijo, así que el conteo no puede ir adentro.

**Qué habría que confirmar:** nada. Verificado: una fila en cero no bloquea.

**Dónde quedó en el código:** `sp_Bodegas_CambiarEstado`.

---

## #87 — Movimientos de inventario

### 87.a El núcleo se reusa del #70 **[decisión]**

**Qué asumí:** conservar `sp_MovimientosInventario_Insertar`, la semilla de los nueve tipos y
`fn_SignoMovimientoInventario` tal como el #70 los escribió, renumerados a `515xx`, y agregarles la
lectura con filtros.

**Por qué:** repetirlos habría dejado **dos caminos a `ExistenciasProductos`**, que es justo lo que este
tiquete existe para evitar.

**Qué habría que confirmar:** el merge —ver **T3** y **70.a**—.

**Dónde quedó en el código:** `sql/procedimientos/inventario.sql`, bloque «Movimientos de inventario».

### 87.b El signo depende de los ids **[decisión] [esquema]**

**Qué asumí:** ids fijos 1..9 por semilla y la traducción en **un solo lugar**.

**Por qué:** `TiposMovimientosInventario` **no tiene columna que diga si suma o resta**. Si cada tiquete
copiara el `CASE`, el día que cambie un id se rompen cinco.

**Qué habría que confirmar:** la petición de `Naturaleza char(1)`. El día que llegue, los ids dejan de
importar y la función la lee.

**Dónde quedó en el código:** `fn_SignoMovimientoInventario`.

### 87.c El candado y el `MERGE`, dentro de la transacción **[decisión]**

**Qué asumí:** `UPDLOCK, HOLDLOCK` **antes** de calcular, `MERGE` dentro del candado, y
`ExistenciaAnterior`/`Posterior` **siempre** llenas (`0`, no `NULL`, cuando la fila no existía).

**Por qué:** sin candado, dos salidas simultáneas pierden una; y sin `MERGE`, el producto que nunca estuvo
en la bodega **no falla y no se actualiza** —el defecto más probable del módulo—. Verificado con la fila
borrada: `0 → 7` y fila creada.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `sp_MovimientosInventario_Insertar`.

### 87.d El traslado se rechaza por la vía general **[decisión]**

**Qué asumí:** rechazarlo con el camino que sí sirve, y **no ofrecerlo** en el desplegable del alta.

**Por qué:** toca dos bodegas y son dos movimientos. Es lo mismo que el #71 hace con `'Entregada'`.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** el `THROW 51515` de `_Insertar` y `DisponibleEnAltaGeneral` en
`sp_TiposMovimientosInventario_Listar`.

---

## #88 — Ajustes y producto dañado

### 88.a El literal del negativo lo elige quien llama **[decisión]**

**Qué asumí:** `_Insertar` recibe `@MensajeNegativo`; el ajuste manda el del criterio 5 del #88 y el
movimiento general el del criterio 4 del #87.

**Por qué:** son **la misma validación con dos textos**. Escribir dos comprobaciones paralelas es la forma
más segura de que se desincronicen. Verificado: los dos literales salen por sus rutas.

**Qué habría que confirmar:** nada. El #89 usa el mismo mecanismo para su criterio 3.

**Dónde quedó en el código:** `sp_MovimientosInventario_Insertar` (`@MensajeNegativo`).

### 88.b Los dos procedimientos delegan y eligen el tipo **[decisión]**

**Qué asumí:** `_RegistrarAjuste` y `_RegistrarDanio` sólo exigen el motivo y eligen el tipo; **el tipo
nunca llega desde la petición**, y la cantidad se pasa **en valor absoluto**.

**Por qué:** si el tipo viniera del cliente, un «ajuste» podría registrarse como «compra» y la bitácora
quedaría diciendo otra cosa. Y el signo lo pone el tipo: mandar `-3` con «ajuste negativo» restaría dos
veces.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** los dos procedimientos, y el `ABS(@Cantidad)` del ajuste.

### 88.c La bitácora es obligatoria, con un matiz **[decisión]**

**Qué asumí:** obligatoria y transaccional.

**Por qué:** `MovimientosInventario` **ya guarda** usuario, fecha, anterior y posterior, así que podría
argumentarse best-effort. Se eligió obligatoria porque **un ajuste es la operación con la que alguien
podría tapar un faltante**, y la bitácora es donde eso se mira.

**Qué habría que confirmar:** si el equipo prefiere best-effort, es quitar la transacción del servicio.
Sería peor producto.

**Dónde quedó en el código:** `registrarConAuditoria` en
`apps/api/src/modules/inventario/inventario.service.ts`.

### 88.d No se creó ninguna clave **[decisión]**

**Qué asumí:** usar `inventario/ajustar`, que ya existía, y sólo **asegurar** que Administrador y
Supervisor la tengan.

**Por qué:** es exactamente la clave que el criterio 2 nombra. Y no se le quitó a nadie: quitar un permiso
que alguien ya usa no es de este tiquete.

**Qué habría que confirmar:** si «Encargado de inventario» debería conservarla. Hoy la tiene.

**Dónde quedó en el código:** el `INSERT` en `PermisosXRoles` al final del bloque del #88.

---

## #89 — Traslados entre bodegas

### 89.a Un tipo, dos filas, ligadas por el documento **[decisión]**

**Qué asumí:** un solo tipo —«traslado entre bodegas»— y las dos filas ligadas por
`DocumentoReferencia` = `TRA-<año>-<4 dígitos>`, con las observaciones diciendo la dirección.

**Por qué:** dos tipos serían más limpios pero **contradicen la enumeración de nueve del criterio 2 del
#87**. Y sin el documento, la lista muestra dos filas idénticas salvo la bodega y nadie puede reconstruir
el par.

**Qué habría que confirmar:** nada, pero el #92 (kardex) va a querer agrupar por ese documento.

**Dónde quedó en el código:** `sp_MovimientosInventario_Trasladar` (el consecutivo `@Documento`).

### 89.b `_Insertar` gana `@SignoForzado`, sólo para el traslado **[decisión]**

**Qué asumí:** un parámetro que **sólo el traslado usa**; cualquier otro llamador lo deja en `NULL`.

**Por qué:** es el único caso del proyecto en que el signo no lo puede poner el tipo, porque un tipo cubre
las dos direcciones. Con el signo forzado desde la API, una compra podría restar.

**Qué habría que confirmar:** que ningún otro llamador lo use. Está comentado en el parámetro.

**Dónde quedó en el código:** `sp_MovimientosInventario_Insertar` (`@SignoForzado`).

### 89.c Sin autorización que salte la validación **[decisión]**

**Qué asumí:** llamar a `_Insertar` **siempre con `@PermiteNegativo = 0`** y no exponer el parámetro.

**Por qué:** un traslado que deja el origen en negativo no tiene sentido de negocio: si el material no
estaba, no se movió. No es una decisión, es aritmética.

**Qué habría que confirmar:** nada. Está comentado para que nadie lo unifique con el #87 y el #88.

**Dónde quedó en el código:** las dos llamadas a `_Insertar` en `_Trasladar`.

### 89.d Los candados en orden fijo **[decisión]**

**Qué asumí:** tomarlos por `BodegaID` ascendente, **antes** de comprobar la existencia.

**Por qué:** en orden origen→destino, dos traslados cruzados simultáneos (A→B y B→A) quedan en *deadlock*.
Y comprobar antes de bloquear deja pasar dos traslados que juntos vacían más de lo que hay.

**Qué habría que confirmar:** nada. Es una línea y es la clase de error que sólo aparece en producción.

**Dónde quedó en el código:** `@Primera` / `@Segunda` en `_Trasladar`.

---

## #90 — Actualización automática de existencias

### 90.a Los criterios 1 y 2 son contrato, no código que corra **[no verificable]**

**Qué asumí:** documentar **cómo** se conectan compras y ventas y **no** construir los llamadores.

**Por qué:** compras es el **#96** en adelante y ventas el **#101**; las dos tablas están vacías y no hay
`compras.sql` ni `ventas.sql`.

**Qué habría que confirmar:** que el #96 y el #101 sigan el contrato: llamar a
`sp_ExistenciasProductos_Actualizar` **al confirmar** (nunca al crear el borrador), **dentro de su
transacción**, con cantidad positiva y el código legible como documento de referencia.

**Dónde quedó en el código:** encabezado del bloque del #90 en `sql/procedimientos/inventario.sql`.

### 90.b `sp_ExistenciasProductos_Actualizar` es un envoltorio **[decisión]**

**Qué asumí:** crearlo como el criterio 6 pide, llamando a `_Insertar`.

**Por qué:** el #87 ya construyó lo que el criterio describe. Un segundo procedimiento que escribiera
existencias sería exactamente lo que el criterio 4 quiere evitar. El envoltorio cumple el criterio al pie
de la letra y deja **un solo lugar** que escribe `ExistenciasProductos`.

**Qué habría que confirmar:** nada.

**Dónde quedó en el código:** `sp_ExistenciasProductos_Actualizar`.

### 90.c El criterio 3 ya estaba, y por el camino correcto **[decisión]**

**Qué asumí:** no tocar el consumo del #70.

**Por qué:** medido —`ordenes.sql` **no escribe `ExistenciasProductos`** por ningún lado—: el consumo abre
su transacción y llama a `_Insertar` con el código de la orden como documento. No había camino viejo que
borrar.

**Qué habría que confirmar:** que al mergear siga siendo así.

**Dónde quedó en el código:** `sp_OrdenesTrabajo_ConsumirRepuestos` (rama del #70).

### 90.d La alerta: dentro de la operación, best-effort, sólo al cruzar **[decisión] [esquema]**

**Qué asumí:** generarla en `_Insertar` con su propio `TRY/CATCH` que **se traga el error**; comparar
contra **la suma de todas las bodegas**; generarla **sólo cuando cruza** el mínimo; y **una notificación
por usuario** con `inventario/consultar`.

**Por qué:** el criterio pide «en la misma operación», pero que una alerta no se pueda escribir **no debe
tumbar un consumo de repuestos**. `Productos.ExistenciaMinima` es una sola por producto mientras la
existencia vive por bodega, así que mirar una sola alertaría sin motivo. Y `UsuarioDestinoID` es una sola
columna: no hay notificación «por rol».

**Qué habría que confirmar:** si se quiere notificación por rol, hace falta esquema (sección final). Y si
el mínimo debería ser por bodega, es otra columna.

**Dónde quedó en el código:** el bloque «La alerta de existencia mínima» dentro de
`sp_MovimientosInventario_Insertar`, y `sp_TiposNotificaciones_SembrarInventario`.

---

## Peticiones de esquema

Ninguna es un capricho: cada una tiene el caso concreto que la justifica y el tiquete que la necesita.
Todas se implementaron **sin** el cambio, de forma que el día que llegue sólo haya que borrar una
validación o ensanchar un parámetro.

| # | Cambio | Caso concreto que lo justifica | Tiquete |
|---|---|---|---|
| 1 | `Usuarios.EmpleadoID` **nullable** | Hoy **no existe ningún usuario sin empleado**, así que «vincular un usuario al crear el empleado» **no es representable**: cualquier usuario elegido ya tiene uno | #73 |
| 2 | `Usuarios.EmpleadoID` con **índice único** | Nada impide que **dos usuarios apunten al mismo empleado**; el puente usuario→empleado del #69 y del #72 se vuelve ambiguo y la lista de empleados podría duplicar filas | #69, #72, #73 |
| 3 | `Empleados.EstadoLaboral` a **`TINYINT`** con catálogo (`1 Activo · 2 Inactivo · 3 Suspendido`) | La columna es `bit` y el criterio 2 del #74 pide **tres** estados. Hoy el sistema **no promete** distinguir «Suspendido», y un reporte por estado laboral no puede separarlos | #74, #67 |
| 4 | `Empleados` con **tarifa de referencia** | El costo por hora se escribe a mano en cada registro de actividad | #69 |
| 5 | Tabla de **detalle de jornadas** de `EmpleadosXOrdenTrabajo` | Un mecánico tiene **una** actividad por orden: dos jornadas del mismo mecánico en la misma orden no se pueden registrar | #69 |
| 6 | **Índice único** en `EmpleadosXOrdenTrabajo(OrdenTrabajoID, EmpleadoID)` | La no-duplicación la sostiene el procedimiento; dos `PATCH` simultáneos con el mismo empleado podrían crear dos filas y el #69 sumaría su costo dos veces | #67 |
| 7 | `ServiciosXOrdenTrabajo.Descuento` y `RepuestosXOrdenTrabajo.Descuento` | El criterio 1 del #68 pide descuento por línea y **no hay columna**. Meterlo en el precio unitario haría mentir al historial del vehículo | #68 |
| 8 | `TiposMovimientosInventario.Naturaleza char(1)` (`'E'`/`'S'`) | El signo del movimiento depende hoy de **ids fijos por semilla**: una base sembrada en otro orden invertiría los signos en silencio | #87, #70 |
| 9 | `RepuestosXOrdenTrabajo.Consumido bit` o `FechaConsumo` | «Ya consumido» se **deriva** de `MovimientosInventario`; con la columna es una lectura directa | #70 |
| 10 | **Índice único** en `EntregasVehiculos.OrdenTrabajoID` | Nada impide **dos entregas de la misma orden**; lo sostiene un `UPDLOCK` en el procedimiento | #76 |
| 11 | `EntregasVehiculos.TrabajosConfirmados bit` | La confirmación de trabajos del criterio 1 del #76 **no queda registrada** más que en la bitácora: no se sabe quién confirmó | #76 |
| 12 | `EntregasVehiculos.AutorizadaConPendientes bit`, `MotivoAutorizacion varchar(300)`, `UsuarioAutorizaID`, `FechaHoraAutorizacion` | La excepción del #77 vive **sólo en la bitácora**, que no se consulta desde una pantalla: el detalle de la orden no puede mostrar quién autorizó ni por qué | #77 |
| 13 | `ProductosXVehiculosCompatibles`: años **en la clave** o **id propio** | Un producto tiene **un solo rango por modelo**: una pieza que sirve para el Corolla 2005–2010 y otra vez para el 2015–2020 **no se puede expresar** | #83 |
| 14 | `Bodegas.Descripcion varchar(300) NULL` | El criterio 1 del #86 pide descripción **y** ubicación; la tabla sólo tiene ubicación | #86 |
| 15 | `Notificaciones` **por rol** (o tabla puente) | `UsuarioDestinoID` es una sola columna, así que la alerta de existencia mínima se **duplica una vez por usuario** con `inventario/consultar` | #90 |
| 16 | `OrdenesTrabajo.CotizacionID` **nullable** y con índice único | Ya pedido por el #63 y el #65; sigue vigente: **no existen órdenes directas** | #65 (heredado) |

---

## Defectos encontrados en tiquetes ya implementados

**No se arreglaron**, salvo donde el tiquete dueño es de este lote. Cada uno con cómo reproducirlo.

### D1. Los ids de estado de orden del front no son los de la base — **arreglado en el #71**

`apps/web/data/ordenes.ts` traía `ESTADOS_DE_ORDEN` con ids **1..6** mientras `EstadosOrdenTrabajo` los
tiene en **1002..1007**. El filtro por estado de `/ordenes` consultaba un estado inexistente y devolvía la
lista vacía **sin ningún error** — la trampa §11.5 de la guía, que ya había costado dos pantallas.

**Reproducir:** en la rama del #65, abrir `/ordenes` y filtrar por cualquier estado.

**Estado:** **arreglado en el #71**, que es el tiquete dueño del catálogo: los ids salen de
`GET /ordenes/catalogos/estados` y la constante quedó sin ids.

### D2. `sp_OrdenesTrabajo_Insertar` no normaliza la fecha estimada a UTC — **no arreglado**

El #65 pasa `datos.fechaEstimadaEntrega` tal como llega al procedimiento, sin `toISOString()`. Según la
§11.3 de la guía, SQL Server **descarta el desplazamiento** al convertir a `datetime2`, así que una fecha
con `-06:00` se guarda con la hora local como si fuera UTC.

**Reproducir:** `POST /ordenes` con `"fechaEstimadaEntrega": "2026-09-01T18:00:00-06:00"` y comparar con
la columna.

**Impacto:** bajo —es una fecha de día, y la pantalla manda `toISOString()`— pero un cliente de API la
puede correr seis horas.

**Estado:** **no arreglado**: es del #65, que está fuera de este lote.

### D3. Los rangos de códigos de error del módulo de inventario colisionan — **a resolver al mergear**

El #70 creó `inventario.sql` con `511xx`, que es el rango que el #73 tomó para empleados. Funciona porque
cada servicio traduce sólo los suyos, pero dos módulos comparten numeración.

**Reproducir:** `grep "THROW 511" sql/procedimientos/` en las ramas del #70 y del #73.

**Estado:** el #87 ya trae el núcleo renumerado a `515xx`. **Al mergear hay que quedarse con esa
versión.**

### D4. El documento del #77 menciona una tabla que no existe

El §2.a del #77 habla de `ActividadesOrdenesTrabajo`. **No existe**: la actividad vive en
`EmpleadosXOrdenTrabajo` (#67 y #69).

**Reproducir:** `SELECT name FROM sys.tables WHERE name LIKE '%Actividad%'` → cero filas.

**Estado:** la implementación usa la tabla real; el documento queda con el error.

### D5. `CategoriasServicios.CatServicioID` y `CategoriasProductos.CatProductoID`

Dos nombres desalineados más de la familia de `CategoriasVehiculos.CatVehiculoID` (§11.7 de la guía). No
son defectos nuestros y **no se renombra nada**, pero conviene que estén en la lista: un `JOIN` escrito
por analogía con el resto del esquema falla con `Msg 207`.

**Reproducir:** `JOIN dbo.CategoriasServicios cs ON cs.CategoriaServicioID = s.CategoriaServicioID`.

**Estado:** los `JOIN` del #79 y del #83 usan el nombre real, con el comentario al lado.

---

## Criterios implementados y no verificables

Todos tienen **el contrato real escrito**; lo que falta es con qué dispararlos.

| Criterio | Por qué no se puede verificar | De qué depende |
|---|---|---|
| **#77, criterio 4** — advertir si la factura está pendiente de pago | `Facturas` está **vacía** y la consulta no encuentra nada. La advertencia está escrita y funcionará sin tocar código | **#105** en adelante (facturación) |
| **#90, criterio 1** — la compra confirmada suma | El módulo de **compras no existe**: `Compras` vacía y sin `compras.sql`. El contrato está documentado | **#96** en adelante |
| **#90, criterio 2** — la venta confirmada resta | Igual: **ventas no existe** | **#101** en adelante |
| **#73, criterio 4** — vincular el empleado a un usuario | `Usuarios.EmpleadoID` es `NOT NULL`: **no hay usuarios libres**. La rama de rechazo sí está verificada | Petición de esquema 1 |
| **#76, criterio 1** — la garantía de los trabajos | `Garantias` existe pero su alta es otro tiquete. Se **muestra** el plazo, no se registra | **#114** |
| **#74, criterio 2** — tres estados laborales | La columna es `bit`: **dos de tres** | Petición de esquema 3 |
| **#86, criterio 4** — no eliminar una bodega con movimientos | **El borrado no existe** a propósito. El literal se muestra donde estaría el botón | Decisión, no dependencia |
| **#68, criterio 1** — descuento por línea | **No hay columna.** El descuento vive en la cotización, a nivel documento | Petición de esquema 7 |
| **#83, criterio 1** — rango de años | **Un solo rango por modelo**: la llave no incluye los años | Petición de esquema 13 |

---

## Revisión del 21 de agosto de 2026

Lo que salió de verificar los diecinueve tiquetes en vivo —API, navegador y base—. Las tres primeras
entradas son decisiones que la implementación tomó y no habían quedado anotadas; la cuarta es un defecto
encontrado y arreglado durante la revisión.

### R1. El desplegable de estados ofrece sólo los destinos válidos **[decisión confirmada]** — #71

**Qué encontré:** el criterio 1 del #71 enumera los diez estados, y el desplegable ofrece **sólo los
alcanzables desde el estado actual** (en una orden `Finalizada`, `Facturada` y `Cancelada`), espejando
`TRANSICIONES_DE_ORDEN` con `sp_OrdenesTrabajo_ValidarTransicion`.

**Qué asumí:** nada — se consultó y **se confirmó dejarlo así**.

**Por qué:** ofrecer un estado que la API va a rechazar con 409 es peor experiencia, y la tabla del
front es espejo declarado del procedimiento.

**Qué habría que confirmar:** ya está confirmado. Si algún día se quiere enseñar la máquina completa, la
variante es mostrar los diez con los inválidos deshabilitados.

**Dónde quedó en el código:** `destinosDesde()` en `apps/web/data/ordenes.ts`.

### R2. El alta de empleado no pide estado laboral **[decisión]** — #73

**Qué encontré:** el criterio 1 del #73 lista «estado laboral» entre los datos del diálogo, y el
formulario de alta **no lo muestra**: todo empleado nace activo.

**Qué asumí:** dejarlo así.

**Por qué:** no hay caso de negocio para dar de alta un empleado ya inactivo, y el cambio de estado
—con su confirmación y su aviso de usuario vinculado— es el criterio 2 del #74. Un `InputSwitch` en el
alta duplicaría ese camino sin la confirmación.

**Qué habría que confirmar:** si el negocio registra empleados que todavía no arrancan. Es un campo en
el diálogo y `activo` ya viaja en el DTO.

**Dónde quedó en el código:** `CrearEmpleadoDto.activo` (opcional, por omisión `true`) y el diálogo de
`apps/web/app/(main)/empleados/page.tsx`.

### R3. La entrega del #76 depende del #77 para cumplir su propio control **[dependencia]**

**Qué encontré:** en la rama del #76 **se puede entregar una orden `En proceso`**. El bloqueo del
criterio 1 del #77 —`No se puede entregar el vehículo: la orden tiene requisitos pendientes.`— vive en
`sp_OrdenesTrabajo_ListarPendientes`, que crea el #77, y las dos rutas lo comparten (77.a).

**Qué asumí:** que el orden de merge lo resuelve.

**Por qué:** es la decisión de 77.a, y es la correcta: una sola lista de pendientes para las dos rutas.

**Qué habría que confirmar:** nada, pero **el #76 no debe mergearse sin el #77**. Verificado: con el
#77 aplicado, la misma llamada responde 409 y `GET /ordenes/:id/pendientes` explica el motivo.

**Dónde quedó en el código:** `sp_EntregasVehiculos_Insertar` (`@OmitirPendientes`) en
`sql/procedimientos/entregas.sql`.

### R4. La flecha de la bitácora se guardaba como `?` **[defecto arreglado]** — #71, #79, #87, #88, #89, #90

**Qué encontré:** `Bitacoras.Descripcion` es `varchar(300)`, no `nvarchar`. El carácter `→` (U+2192) no
existe en la página de códigos de la columna, así que SQL Server lo guardaba como `?`. En la base había
quedado `Orden ORD-2026-0003: En proceso ? Finalizada.`

Los acentos **sí** sobreviven —están en CP1252—, así que el defecto sólo aparece con caracteres fuera de
esa página, y por eso pasó desapercibido.

**Qué se hizo:** cambiar `→` por `->` en las seis ramas que lo tenían, un commit por rama. No se pide la
columna en `nvarchar`: es esquema ajeno y el arreglo cuesta un carácter.

**Verificado después del arreglo:** `Precio del servicio 9: 20000 -> 21000.`

**Dónde quedó en el código:** las plantillas `descripcion:` de `ordenes.service.ts`,
`servicios.service.ts` e `inventario.service.ts`.

### R5. Lo que la revisión confirmó que **no** era un problema

- **El total de las cotizaciones no se mueve al cambiar un precio** (la duda de §2.c del documento del
  #79). Subir el servicio 9 a 26 500 y bajarlo de vuelta dejó los ocho totales idénticos:
  `ServiciosXCotizaciones` guarda `CostoManoObra` por línea. El historial del taller no se reescribe por
  ahí tampoco.
- **El `MERGE` del #87 funciona con un producto que nunca estuvo en la bodega**: una entrada de 7
  unidades a una bodega nueva dejó `0 -> 7` y creó la fila. Era el defecto más probable del tiquete
  según su propio documento.
- **La alerta de mínimo del #90 sólo se genera al cruzar**: la primera salida que dejó el producto en 2
  con mínimo 2 generó tres notificaciones (una por usuario con `inventario/consultar`) y la siguiente
  salida no generó ninguna más.

---

## Resoluciones de la ronda de dudas — 21 de agosto de 2026

Lo que se consultó una por una después de la revisión, con la decisión tomada. Reemplaza lo que estas
mismas entradas asumían más arriba.

| # | Duda | Decisión |
|---|---|---|
| 1 | Se puede pasar a `En proceso` sin aprobar la orden (`Pendiente de aprobación → En proceso` existe en la tabla del #71) | **Se dejan los dos caminos.** La aprobación del #66 registra quién autorizó y **no bloquea** el arranque del trabajo |
| 2 | `EstadoLaboral` es `bit` y los criterios piden tres estados | **Se queda el `bit`.** «Suspendido» se registra como motivo en bitácora u observaciones, sin columna nueva |
| 3 | El descuento por línea del criterio 1 del #68 no tiene columna | **Alcanza el descuento de la cotización**, a nivel documento. Editar el criterio para que no prometa el campo |
| 4 | El signo del movimiento depende de ids fijos de la semilla | **Se pide `TiposMovimientosInventario.Naturaleza char(1)`** |
| 5 | De qué bodega sale el consumo cuando el producto está en varias | **El mecánico elige la bodega**: desplegable con las bodegas con existencia. Cambia el #70 |
| 6 | La entrega muestra el plazo de garantía y no registra la garantía | **Se espera al #114.** Queda informativo |
| 7 | El motivo de la entrega autorizada vive sólo en bitácora | **Se piden las cuatro columnas** de autorización en `EntregasVehiculos` |
| 8 | Un solo rango de años por producto y modelo | **Un rango alcanza.** No se pide el cambio de llave |
| 9 | `Usuarios.EmpleadoID` es `NOT NULL` y no es único | **Se piden las dos cosas**: nullable y índice único |
| 10 | Registrar actividad dos veces reemplaza las horas de la primera | **Acumula.** El registro suma a lo ya cargado. Cambia el #69 |
| 11 | El costo por hora se escribe a mano en cada actividad | **Se pide tarifa de referencia en `Empleados`** |
| 12 | La alerta de mínimo se duplica una vez por usuario | **Se deja por usuario.** Se revisa si la bandeja del #118 crece |
| 13 | `Bodegas` no tiene `Descripcion` | **Alcanza la ubicación.** Editar el criterio 1 del #86 |
| 14 | No queda registro de quién confirmó los trabajos realizados | **Alcanza con que la entrega exista.** Editar el criterio 1 del #76 |
| 15 | El histórico de precios vive sólo en la bitácora | **Alcanza la bitácora.** Se consultará cuando exista la bandeja (#118/#119) |
| 16 | La observación del cambio de estado es obligatoria siempre | **Obligatoria siempre.** Una sola regla, historial sin huecos |
| 17 | «Ser mecánico» depende de un texto libre | **Catálogo de especialidades.** Tiquete creado: **#220** |
| 18 | El filtro de compatibilidad viene apagado | **Nunca automático**: el buscador marca compatible / sin datos y la casilla queda a mano de quien busca |
| 19 | Las bodegas no se pueden eliminar | **Sin borrado.** Editar el criterio 4 del #86 para que hable de desactivar |

### Peticiones de esquema que quedan vigentes

De las 16 de la lista original, se piden **cinco**:

| # original | Cambio | Duda |
|---|---|---|
| 1 | `Usuarios.EmpleadoID` **nullable** | 9 |
| 2 | `Usuarios.EmpleadoID` con **índice único** | 9 |
| 4 | Tarifa de referencia por hora en `Empleados` | 11 |
| 8 | `TiposMovimientosInventario.Naturaleza char(1)` | 4 |
| 12 | Las cuatro columnas de autorización en `EntregasVehiculos` | 7 |

Se descartan la 3, 5, 7, 11, 13, 14 y 15. Siguen pendientes de consultar la 6 y la 10 —los dos índices
únicos que evitan filas duplicadas en `EmpleadosXOrdenTrabajo` y `EntregasVehiculos`—, la 9
(`RepuestosXOrdenTrabajo.Consumido`, hoy derivado y funcionando) y la 16
(`OrdenesTrabajo.CotizacionID` nullable, heredada del #63 y del #65).

### Cambios de código que salen de esta ronda

1. **#69** — el registro de actividad **acumula** horas en vez de reemplazarlas (duda 10).
2. **#70** — el consumo pide **la bodega de salida** en vez de usar la de defecto (duda 5).
3. **#74** — al elegir «Suspendido» se registra el motivo en bitácora u observaciones (duda 2).

### Criterios de tiquete que conviene editar

Para que ninguno prometa algo que el sistema no hace: **#68** (descuento por línea), **#76** (garantía y
confirmación de trabajos), **#86** (descripción de bodega y borrado) y **#74** (los tres estados
laborales).
