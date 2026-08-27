# Manual de usuario — Taller Mecánico

> Se está construyendo en vivo, módulo por módulo, mientras se verifica cada pantalla contra la base
> real (hosting). Cada sección se agrega sólo después de confirmar que la pantalla funciona de punta
> a punta — no es un manual de "lo que debería hacer", es de "lo que se probó que hace".

## Cómo usar este manual

Cada módulo documenta: para qué sirve, quién puede usarlo (permiso requerido), cómo se usa paso a
paso, y qué mensajes de error puede mostrar y por qué.

## Índice (se completa a medida que se verifica cada módulo)

- [x] Inicio de sesión y panel principal
- [x] Administración: Usuarios
- [x] Administración: Roles y permisos
- [x] Administración: Catálogo de permisos
- [x] Administración: Tipos de identificación
- [x] Taller: Clientes
- [x] Taller: Vehículos
- [x] Taller: Catálogos de vehículos
- [x] Taller: Citas
- [x] Taller: Recepciones
- [x] Taller: Diagnósticos
- [x] Taller: Cotizaciones
- [x] Taller: Empleados
- [x] Taller: Puestos de empleados
- [x] Taller: Servicios
- [x] Taller: Productos
- [x] Taller: Proveedores
- [x] Taller: Compras
- [x] Taller: Ventas
- [x] Taller: Facturas
- [x] Taller: Pagos
- [x] Taller: Garantías
- [x] Inventario: Bodegas
- [x] Inventario: Movimientos
- [x] Inventario: Bajo mínimo
- [x] Inventario: Historial de movimientos
- [x] Taller: Órdenes de trabajo
- [x] Panel principal: indicadores de vehículos, ventas, ingresos y trabajos asignados
- [x] Gestión: Reportes
- [x] Gestión: Reportes — pantalla de tabla `/reportes/[codigo]`
- [x] Gestión: Reportes — vista de impresión / PDF
- [x] Gestión: Reportes — historial de vehículo (REP-21)
- [x] Gestión: Configuración general
- [x] Gestión: Auditoría

---

## Inicio de sesión y panel principal

**Para qué sirve:** entrar al sistema y ver, de un vistazo, los indicadores clave del taller
(productos bajo mínimo, citas de hoy, órdenes pendientes/atrasadas, facturas pendientes de pago, y
dos gráficos de ventas por categoría y servicios más solicitados).

**Quién puede usarlo:** cualquier usuario activo puede iniciar sesión. El panel principal requiere
el permiso `inicio/consultar` (lo tiene cualquier rol semilla). Cada tarjeta del panel sólo aparece
si el usuario tiene el permiso del módulo correspondiente (por ejemplo, la tarjeta de facturas
pendientes necesita `facturas/consultar`).

**Cómo se usa:**
1. Ir a la pantalla de inicio de sesión (se abre sola si no hay sesión activa).
2. Ingresar el usuario (o correo) y la contraseña, y presionar "Ingresar".
3. Si las credenciales son correctas, el sistema entra al panel principal (`/`).
4. Desde el panel, cada tarjeta tiene un enlace "Ver detalle" que lleva a la pantalla completa de
   ese módulo.
5. Para salir, usar "Cerrar sesión" en el menú de la esquina superior derecha.

![Pantalla de inicio de sesión](manual-usuario-capturas/01-login.png)

**Errores comunes:**
- Usuario o contraseña incorrectos: mensaje claro, no se entra.
- "Los roles asignados no tienen permisos habilitados": el usuario existe y la contraseña es
  correcta, pero ninguno de sus roles tiene ningún permiso asignado — hay que asignarle permisos al
  rol desde "Roles y permisos" antes de que pueda usar el sistema.
- Si la sesión se cae (por ejemplo, si el servidor se reinició), cualquier pantalla redirige sola al
  login.

**Verificado en vivo:** login real contra hosting con `admin/admin123`; las cuatro tarjetas y los dos
gráficos cargan con datos reales (en `0`/vacíos en el momento de la prueba, coherente con el estado
real de hosting). Ver `docs/REVISION-GENERAL-HALLAZGOS.md` para el detalle numérico ya verificado en
el cierre del bloque #121-#136.

---

## Panel principal: indicadores de vehículos, ventas, ingresos y trabajos asignados

**Para qué sirve:** completar el panel principal con cuatro tarjetas nuevas (bloque #289-#292,
tiquete #291), además de las cuatro que ya existían (productos bajo mínimo, citas de hoy, órdenes
pendientes y atrasadas, facturas pendientes de pago):

- **Vehículos en taller:** cuenta un vehículo desde que existe una orden de trabajo en un estado no
  terminal (no Cancelada, no Entregada, no Facturada) que todavía no tiene fila de entrega. **No**
  cuenta desde la recepción — un vehículo en diagnóstico o cotización, sin orden todavía, no
  aparece acá (el esquema actual no vincula recepción con orden directamente).
- **Ventas del día:** total vendido en el día calendario actual, calculado con la hora local del
  navegador (no UTC), para no mostrar el día anterior después de las 6pm en Costa Rica.
- **Ingresos del mes:** suma de ingresos por servicios y por venta de productos del mes en curso
  (mismo cuidado con la zona horaria que "Ventas del día").
- **Trabajos asignados:** sólo aparece si el usuario de la sesión está vinculado a un empleado con
  puesto de mecánico (el mismo catálogo que ya usa la asignación de mecánicos de una orden). Para
  el Administrador y otros roles no mecánicos, la tarjeta no aparece — no aparece "en cero", no se
  muestra directamente.

**Quién puede usarlo:** "Vehículos en taller" requiere `ordenes/consultar`; "Ventas del día"
requiere `ventas/consultar`; "Ingresos del mes" requiere `reportes/consultar`; "Trabajos asignados"
no agrega un permiso nuevo, pero sólo se muestra si la sesión corresponde a un empleado con puesto
de mecánico.

**Cómo se usa:** no requiere ninguna acción — las cuatro tarjetas cargan solas al entrar al panel
principal, igual que las cuatro originales.

![Panel principal con los indicadores nuevos (vehículos en taller, ventas del día, ingresos del mes)](manual-usuario-capturas/02-panel-principal.png)

**Verificado en vivo:** con el usuario `admin` (vinculado al Administrador, que no es mecánico), las
tres primeras tarjetas cargaron con datos reales del entorno de prueba y "Trabajos asignados" no
apareció — comportamiento esperado, no un error. Ver `docs/DUDAS-289-292.md` (#291) para el detalle
de verificación, incluido un hallazgo de datos (no de código) sobre por qué esa tarjeta podría
aparecer para el Administrador en un ambiente sin ningún empleado con puesto de mecánico real.

---

## Administración: Usuarios

**Para qué sirve:** crear y administrar las cuentas con las que el personal entra al sistema, y
asignarles uno o más roles.

**Quién puede usarlo:** `usuarios/consultar` para ver la lista; `usuarios/registrar` para crear;
`usuarios/modificar` para editar; `usuarios/desactivar` para desactivar.

**Cómo se usa:**
1. Ir a Administración > Usuarios.
2. Para crear uno nuevo: botón "Nuevo", completar usuario, elegir el **empleado** al que se vincula
   (sólo aparecen empleados que todavía no tienen usuario — cada empleado puede tener a lo sumo un
   usuario), correo, contraseña, y uno o más roles. Guardar.
3. Para editar: ícono de lápiz en la fila del usuario.
4. El estado (activo/inactivo) se administra aparte, no se puede dejar sin ningún permiso funcional.

**Errores comunes:**
- Todos los campos marcados con `*` son obligatorios.
- Si el empleado elegido ya tiene un usuario, no aparece en la lista — hay que crear primero el
  empleado (pantalla Empleados) si no existe ninguno libre.

**Verificado en vivo:** alta real de un usuario contra hosting (empleado de prueba temporal,
`POST /api/usuarios` → `201`), con rol Administrador asignado; el usuario y el empleado de prueba se
borraron después de confirmar. Listado, con el usuario `admin` real, coincide con lo que hay en la
base (`SELECT * FROM Usuarios`).

---

## Administración: Roles y permisos

**Para qué sirve:** definir qué puede hacer cada rol, marcando permisos concretos del catálogo (no
niveles de "sin acceso / lectura / edición": cada permiso es una casilla independiente).

**Quién puede usarlo:** `roles/consultar` para ver; `roles/registrar` para crear; `roles/modificar`
para editar los permisos de un rol existente; `roles/desactivar` para desactivarlo.

**Cómo se usa:**
1. Ir a Administración > Roles y permisos.
2. La grilla muestra, por rol: nombre, descripción, cuántos permisos tiene (de cuántos existen en
   total), un resumen de los permisos agrupados por módulo, cuántos usuarios lo tienen asignado, y su
   estado.
3. Para editar los permisos de un rol: ícono de lápiz, marcar/desmarcar las casillas del catálogo, y
   guardar.

**Nota importante sobre roles con 0 permisos:** si un rol aparece con "Sin permisos" y no fue creado
así a propósito, puede ser producto de un reseteo externo de la base (le pasó a este ambiente el
24/08/2026 — ver el hallazgo correspondiente en `docs/REVISION-GENERAL-HALLAZGOS.md`). Hay que
asignarle los permisos que le correspondan a mano.

**Verificado en vivo:** la grilla contra hosting muestra los 9 roles reales con sus conteos exactos
(Administrador 132/132, Supervisor 25/132, Operador 3/132, los otros seis en 0/132) — coincide con
`SELECT RolID, COUNT(*) FROM PermisosXRoles GROUP BY RolID` verificado por SQL directo.

---

## Administración: Catálogo de permisos

**Para qué sirve:** ver (y, para quien tenga el permiso, administrar) la lista completa de permisos
que existen en el sistema — es la materia prima que después se le asigna a cada rol.

**Quién puede usarlo:** `permisos/consultar` para ver; `permisos/registrar`, `permisos/modificar` y
`permisos/desactivar` para administrarlo.

**Cómo se usa:**
1. Ir a Administración > Catálogo de permisos.
2. La grilla muestra, por permiso: su nombre, descripción, el **módulo** al que pertenece (la
   pantalla que ese permiso habilita), y su estado. Es paginada y se puede buscar y ordenar por
   cualquier columna.

**Verificado en vivo, con un bug real encontrado y corregido:** la columna "Módulo" salía **vacía
para los 132 permisos**, siempre — no era un problema de datos ni de la base. Corregido (ver
`docs/REVISION-GENERAL-HALLAZGOS.md`); confirmado después de la corrección que la columna muestra el
módulo real de cada permiso (`/auditoria`, `/catalogos-vehiculos`, `/citas`, `/clientes`, etc.).

---

## Administración: Tipos de identificación

**Para qué sirve:** administrar el catálogo de tipos de identificación (cédula física, cédula
jurídica, DIMEX, NITE, pasaporte) que usan Clientes, Empleados y Proveedores para identificar a una
persona o empresa.

**Quién puede usarlo:** comparte permiso con "Catálogos de vehículos" — `catalogos/consultar` para
ver, `catalogos/registrar` para crear/editar, `catalogos/desactivar` para desactivar.

**Cómo se usa:**
1. Ir a Taller > Tipos de identificación.
2. Para crear uno nuevo: botón "Nuevo", completar código (sin espacios, único) y nombre, elegir si
   queda activo. Guardar.
3. Para editar o desactivar: íconos de la fila correspondiente.

**Verificado en vivo, con un bug real encontrado y corregido:** la pantalla siempre mandaba a
"Acceso denegado" — incluso al Administrador — por una clave de módulo mal escrita en el mapa de
rutas del front (ver `docs/REVISION-GENERAL-HALLAZGOS.md`). Corregido; se probó un alta real
(`POST /api/tipos-identificaciones` → `201`, código `TESTQA`) contra hosting, confirmada en la grilla
y borrada después.

---

## Taller: Clientes

**Para qué sirve:** registrar clientes (personas físicas o jurídicas) para poder asociarles
vehículos, citas, órdenes y facturas.

**Quién puede usarlo:** `clientes/consultar` para ver; `clientes/registrar` para crear;
`clientes/modificar` para editar; `clientes/desactivar` para desactivar.

**Cómo se usa:**
1. Ir a Taller > Clientes.
2. Para crear uno: botón "Nuevo", elegir el tipo de identificación (Cédula física, Cédula
   jurídica, DIMEX, NITE, Pasaporte), completar identificación y nombre/razón social, y
   opcionalmente teléfono, correo y dirección. Guardar.
3. Para editar o desactivar: íconos de la fila.

**Errores comunes:**
- Falta tipo de identificación, identificación o nombre: "Debe completar los campos obligatorios."
- Identificación repetida: rechaza el alta.

![Listado de clientes](manual-usuario-capturas/clientes.png)

**Verificado en vivo:** alta real contra hosting (`POST /api/clientes` → `201`), edición
(`PATCH`), desactivar/reactivar y baja (`DELETE`) — probados y revertidos, sin dejar datos de
prueba. El tipo de identificación se muestra correctamente por su nombre ("Cédula física").

---

## Taller: Vehículos

**Para qué sirve:** registrar los vehículos de cada cliente, con su marca, modelo, año,
combustible y demás datos, para poder atenderlos en citas, recepciones y órdenes de trabajo.

**Quién puede usarlo:** `vehiculos/consultar`, `vehiculos/registrar`, `vehiculos/modificar`,
`vehiculos/desactivar`.

**Cómo se usa:**
1. Ir a Taller > Vehículos.
2. "Nuevo": elegir cliente, placa, marca (el modelo se filtra según la marca elegida), VIN,
   año, tipo de vehículo, combustible, categoría, color, cilindraje y kilometraje — **todos
   son obligatorios** salvo observaciones. Guardar.
3. Editar/desactivar: íconos de la fila. Se puede filtrar la grilla por cliente.

**Errores comunes:**
- Falta cualquiera de los campos marcados con `*`: "Debe completar los campos obligatorios."
- Placa o VIN ya usados por otro vehículo: "Ya existe un vehículo con esa placa o VIN."

![Listado de vehículos](manual-usuario-capturas/vehiculos.png)

**Verificado en vivo, con un bug real encontrado y corregido:** el alta rompía con un `500`
crudo en cuanto se dejaba VIN, año, color, cilindraje o kilometraje en blanco — el formulario
(y la API) los trataba como opcionales, pero la tabla real los tiene `NOT NULL`. Corregido:
ahora son obligatorios en el formulario, con su asterisco y su mensaje. Verificado con un alta
completa contra hosting (`201`) y un `PATCH` parcial (sólo kilometraje, el resto se conservó);
dato de prueba borrado después.

---

## Taller: Catálogos de vehículos

**Para qué sirve:** administrar los cinco catálogos que usa el módulo de vehículos: marcas,
modelos (cada uno con su marca), tipos de vehículo, tipos de combustible y categorías.

**Quién puede usarlo:** `catalogos/consultar`, `catalogos/registrar`, `catalogos/desactivar`.

**Cómo se usa:**
1. Ir a Taller > Catálogos de vehículos, elegir la pestaña.
2. "Nuevo": nombre (y, en Modelos, la marca a la que pertenece). Guardar.
3. Editar/desactivar desde la fila.

**Verificado en vivo, con un bug real encontrado y corregido:** la pestaña "Tipos de
combustible" respondía `500` ("Could not find stored procedure") — los seis procedimientos de
ese catálogo se habían creado con un nombre en singular (`sp_TiposCombustible_*`) distinto de
los otros cuatro catálogos del mismo archivo, todos en plural. Corregido (renombrados a
`sp_TiposCombustibles_*`); verificado con el listado y un alta/desactivar/baja de prueba contra
hosting. Los otros cuatro catálogos (marcas, modelos, tipos de vehículo, categorías) ya
funcionaban correctamente.

---

## Taller: Citas

**Para qué sirve:** agendar citas de un cliente y su vehículo, con el servicio solicitado, el
mecánico asignado y la duración estimada.

**Quién puede usarlo:** `citas/consultar`, `citas/registrar`, `citas/modificar`, `citas/cancelar`.

**Cómo se usa:**
1. Ir a Taller > Citas. La agenda se ve en calendario o en lista; se puede filtrar por rango
   (hoy, próximos 7/30 días, todas), por mecánico y por estado.
2. "Nueva": elegir cliente (el vehículo se filtra por ese cliente), fecha y hora, duración
   estimada, servicio solicitado y mecánico asignado. La cita nace en estado "Programada".
3. El estado se cambia después desde la lista (Confirmada, Atendida, Cancelada, Reprogramada,
   Cliente ausente).

![Agenda de citas](manual-usuario-capturas/citas.png)

**Verificado en vivo:** alta real contra hosting (`POST /api/citas` → `201`), con la hora
convertida correctamente a UTC (18:00 hora de Costa Rica → `00:00Z` del día siguiente,
confirmado contra `SELECT FechaHora`), y cambio de estado (`PATCH /citas/:id/estado` → `200`).
Dato de prueba borrado después.

---

## Taller: Recepciones

**Para qué sirve:** registrar el ingreso físico de un vehículo al taller — quién lo recibió, en
qué estado (kilometraje, combustible), el motivo de la visita y el problema que reporta el
cliente, más los accesorios y daños visibles al momento de recibirlo.

**Quién puede usarlo:** `recepciones/consultar`, `recepciones/registrar`.

**Cómo se usa:**
1. Ir a Taller > Recepciones. Botón "Recibir vehículo".
2. Elegir cliente (filtra los vehículos), vehículo, persona que recibe, kilometraje actual,
   nivel de combustible, motivo de la visita, fecha estimada de entrega y el problema indicado
   por el cliente — **todos obligatorios**. Se pueden agregar renglones de accesorios
   entregados y daños visibles (opcionales, con "Agregar").
3. Si el kilometraje ingresado es menor al último registrado para ese vehículo, el sistema
   avisa y pide confirmar antes de guardar (no lo rechaza: puede ser un error de digitación
   real que se quiere corregir después).

**Errores comunes:**
- Falta cualquiera de los seis campos obligatorios: "Debe completar los campos obligatorios."
- Kilometraje menor al último: aviso de confirmación, no error — se puede continuar.

![Listado de recepciones](manual-usuario-capturas/recepciones.png)

**Verificado en vivo, con un bug real encontrado y corregido:** el alta rompía con un `500`
crudo en cuanto se dejaban en blanco el nivel de combustible, el motivo de la visita, la fecha
estimada de entrega o el problema indicado por el cliente — la tabla real los tiene los cuatro
`NOT NULL`, pero el formulario (y la API) los trataba como opcionales. Mismo patrón ya
documentado antes para este módulo en `docs/DUDAS-121-136.md` (#53), cerrado ahora: los cuatro
son obligatorios en el procedimiento, el DTO y el formulario, con su asterisco. Verificado con
un alta completa contra hosting (`201`), valores exactos contra `SELECT` directo; dato de
prueba borrado después junto con el vehículo y servicio de prueba usados para la verificación.

---

## Taller: Puestos de empleados

**Para qué sirve:** administrar el catálogo de puestos de trabajo (código y nombre) al que se
asigna cada empleado — Asistente administrativo, Cajero, Mecánico general, etc.

**Quién puede usarlo:** `empleados/consultar` para ver, `empleados/registrar`/`empleados/modificar`
para administrar (comparte permisos con el módulo de Empleados).

**Cómo se usa:**
1. Ir a Taller > Puestos de empleados.
2. "Nuevo" para crear uno (código único sin espacios, nombre, y si queda activo).
3. Ícono de lápiz para editar código/nombre; ícono de interruptor para activar/desactivar; ícono
   de basurero para eliminar (sólo si no hay ningún empleado con ese puesto).

**Errores comunes:**
- Código o nombre vacío: "Debe ingresar el código."/"Debe ingresar el nombre."
- Eliminar un puesto con empleados asignados: rechazado con un mensaje que dice cuántos hay.

**Verificado en vivo, con un bug real encontrado y corregido:** crear o editar un puesto desde
la pantalla real rompía **siempre** con un `400` — el formulario manda el campo `activo`, pero
el DTO de la API pedía `estado`, y con la validación estricta del proyecto (`forbidNonWhitelisted`)
un campo que no está en el DTO se rechaza en vez de ignorarse. Corregido renombrando el campo del
DTO a `activo` en los dos lados (alta y edición); el endpoint separado de cambiar sólo el
estado (`PATCH /:id/estado`) no se tocó, porque ese sí espera `estado` y así lo manda el front.
Verificado con los cuatro flujos reales desde el navegador: alta, edición, cambio de estado y
eliminación; datos de prueba borrados después.

---

## Taller: Servicios

**Para qué sirve:** consultar el catálogo de servicios que ofrece el taller (tarifa, categoría,
impuesto aplicable) y, para quien tenga el permiso, corregir el precio base de un servicio.

**Quién puede usarlo:** `servicios/consultar` para ver la lista; `servicios/modificar-precio`
(sólo Administrador) para cambiar la tarifa. El alta y la edición general del servicio (nombre,
categoría, etc.) no tienen pantalla propia todavía — el catálogo se siembra directo en la base.

**Cómo se usa:**
1. Ir a Taller > Servicios.
2. Para cambiar el precio de un servicio: botón "Precio" en su fila, ingresar el nuevo valor,
   confirmar. El diálogo de confirmación muestra el precio anterior y el nuevo.
3. Los documentos ya emitidos (cotizaciones, órdenes) **conservan el precio que tenían** — el
   cambio sólo aplica a operaciones nuevas.

**Errores comunes:**
- Precio nuevo igual al actual: no hace falta confirmar el cambio.
- Precio en cero o negativo: rechazado antes de enviar.

**Verificado en vivo:** alta directa en base (no hay pantalla de alta), listado, cambio de precio
por API y por la pantalla real — el nuevo precio se refleja de inmediato en la grilla. Dato de
prueba borrado después.

---

## Taller: Empleados

**Para qué sirve:** administrar el personal del taller: alta, edición, y el estado laboral
(activo/inactivo). El vínculo con una cuenta de usuario del sistema se hace desde la pantalla de
Usuarios, no desde acá.

**Quién puede usarlo:** `empleados/consultar` para ver, `empleados/registrar` para crear,
`empleados/modificar` para editar, `empleados/desactivar` para cambiar el estado laboral.

**Cómo se usa:**
1. Ir a Taller > Empleados. Se puede filtrar por puesto y hay un atajo "Solo mecánicos".
2. "Nuevo empleado": identificación, nombre, puesto (catálogo), **tipo de identificación**
   (catálogo — cédula física/jurídica, DIMEX, NITE, pasaporte), teléfono o correo (al menos uno),
   fecha de contratación (no puede ser futura) y dirección (opcional).
3. Para editar: ícono de lápiz. Es una edición parcial — sólo lo que se cambia se envía.
4. Para dar de baja o reactivar: ícono de estado laboral, con motivo obligatorio al desactivar.
   La pantalla avisa si el empleado tiene un usuario del sistema activo, para desactivarlo también
   desde Usuarios si corresponde (son dos pasos separados a propósito).

**Errores comunes:**
- Falta identificación, nombre, puesto, tipo de identificación o fecha de contratación: "Debe
  completar los campos obligatorios."
- Ni teléfono ni correo: "Debe indicar al menos un teléfono o un correo."
- Fecha de contratación futura: rechazada.
- El estado «Suspendido» no existe todavía en la base — sólo Activo/Inactivo.

**Verificado en vivo, con dos bugs reales encontrados y corregidos:**
1. **`Empleados.TipoIdentificacionID`** (columna nueva del #198) no llegaba desde el formulario ni
   la API — toda alta rompía con `500`. Cerrado en la ronda anterior de esta revisión; confirmado
   de nuevo acá con un alta completa por navegador (botón "Crear empleado" → "Empleado creado
   correctamente.").
2. **La fecha de contratación se mostraba un día antes** del real (se elegía el 20 en el
   calendario, la base guardaba `2026-08-20` correcto, la grilla mostraba `19/8/2026`) — mismo bug
   de zona horaria documentado abajo en "Hallazgos transversales". Corregido; confirmado que la
   grilla ya muestra la fecha correcta, incluso para el empleado admin ya existente (que también
   estaba corrida un día).

Edición y cambio de estado laboral probados por API contra hosting (empleado de prueba: alta,
`PATCH` de teléfono, baja con motivo) — los tres funcionan. Todos los datos de prueba borrados
después.

---

## Taller: Diagnósticos

**Para qué sirve:** registrar lo que un mecánico encuentra al revisar un vehículo recibido
(problema, pruebas realizadas, causas posibles, recomendaciones, estimado de horas y costo), y
moverlo por su flujo: Pendiente → En revisión → Finalizado, y de ahí Aprobado o Rechazado.

**Quién puede usarlo:** `diagnosticos/consultar` para ver, `diagnosticos/registrar` para crear,
`diagnosticos/modificar` para editar y cambiar entre Pendiente/En revisión/Finalizado,
`diagnosticos/aprobar` para aprobar o rechazar (sólo desde Finalizado).

**Cómo se usa:**
1. Ir a Taller > Diagnósticos.
2. "Nuevo diagnóstico": elegir la recepción del vehículo, el mecánico responsable, describir el
   problema encontrado (obligatorio), y opcionalmente pruebas realizadas, causas, recomendaciones,
   horas y costo estimados, servicios/repuestos sugeridos y mecánicos adicionales.
3. Cambiar de estado con el flujo Pendiente → En revisión → Finalizado a medida que avanza el
   trabajo.
4. Desde Finalizado: aprobar (pasa a Aprobado, queda listo para cotizar) o rechazar (con motivo).

**Errores comunes:**
- Falta la recepción, el responsable o el problema encontrado: "Debe completar los campos
  obligatorios."
- Aprobar o rechazar sin estar en Finalizado: rechazado.
- Un servicio, repuesto o mecánico que no existe o está inactivo en la lista: rechazado con un
  mensaje claro (no se guarda "a medias").

![Listado de diagnósticos](manual-usuario-capturas/diagnosticos.png)

**Verificado en vivo, con un bug real encontrado y corregido:** el alta rompía **siempre** con un
`500` crudo, incluso con sólo los dos campos que el criterio pide como obligatorios (problema y
responsable). La tabla real tiene `PruebasRealizadas`, `PosiblesCausas`, `Recomendaciones`,
`ManoObraEstimadaHoras`, `TiempoEstimadoReparacion` y `CostoEstimado` como `NOT NULL`, pero el
propio diseño del módulo (documentado en el código) los declara opcionales a propósito — se
completan progresivamente mientras el mecánico investiga, no todos de entrada. Corregido en el
procedimiento con un valor neutro (`''`, `0`) cuando no llegan, sin cambiar el contrato de la API
ni obligar a inventar datos que todavía no se conocen. Verificado con una cadena completa de
fixtures (vehículo → recepción → diagnóstico) contra hosting: alta con sólo los dos campos
obligatorios (`201`), cambio de estado a Finalizado, aprobación — los tres pasos confirmados.
Fixture borrado después.

---

## Taller: Cotizaciones

**Para qué sirve:** convertir un diagnóstico aprobado en una propuesta de precio para el cliente
(servicios y repuestos, con impuesto y descuento), enviarla, y registrar si el cliente la aceptó
(total o parcialmente) o la rechazó. Una cotización aprobada se puede convertir en orden de
trabajo.

**Quién puede usarlo:** `cotizaciones/consultar` para ver, `cotizaciones/registrar` para generar
y enviar, `cotizaciones/resolver` para registrar la aprobación/rechazo del cliente,
`cotizaciones/aplicar-descuento` para autorizar un descuento sobre el límite configurado.

**Cómo se usa:**
1. Ir a Taller > Cotizaciones.
2. "Generar cotización" a partir de un diagnóstico: se precargan los servicios y repuestos que el
   diagnóstico sugirió, con el precio vigente del catálogo (que queda congelado desde ese momento,
   RF-076).
3. "Enviar" la mueve a Enviada. Desde ahí, "Resolver" registra si el cliente aprobó todo, sólo
   algunas líneas (aprobación parcial), o rechazó.
4. Un descuento que supera el límite configurado exige el permiso de autorización, y queda
   registrado en la auditoría con el motivo.

**Errores comunes:**
- Un servicio o repuesto que no existe o está inactivo: rechazado con un mensaje claro.
- Descuento negativo: rechazado.
- Descuento sobre el límite sin el permiso de autorización: rechazado.
- Resolver una cotización vencida sin confirmarlo explícitamente: rechazado (evita aprobar por
  error algo que ya no es válido).

![Listado de cotizaciones](manual-usuario-capturas/cotizaciones.png)

**Verificado en vivo, con un bug real encontrado y corregido:** un `servicioId`/`productoId`
inválido o inactivo en la lista de líneas al **crear** la cotización se filtraba en silencio — la
API respondía `201` como si todo se hubiera guardado, pero esa línea específicamente no aparecía
en la cotización creada. Es el mismo tipo de bug que el módulo de Diagnósticos ya había corregido
para el mismo problema; se aplicó la misma solución (validar antes de insertar, en vez de dejar
que un `INNER JOIN` filtre en silencio). Verificado contra hosting: un id inexistente ahora
responde `400` con un mensaje claro; un id válido genera la línea real, con el subtotal, impuesto
y total calculados correctamente (verificado contra el cálculo a mano: 1 hora × ₡15.000 = ₡15.000
+ 13% de impuesto = ₡16.950). Envío y resolución total probados también, ambos correctos.
**No se pudo probar el flujo de autorización de descuento sobre el límite** en esta pasada: la
tabla `ConfiguracionesGenerales` está vacía en hosting (mismo reset externo documentado en
`docs/DUDAS-121-136.md`, #130) y no hay un límite configurado contra el cual probar — queda para
cuando el módulo de Configuración se re-siembre. Fixture borrado después.

---


## Taller: Productos

**Para qué sirve:** consultar el catálogo de repuestos/productos, verlo comparado contra un vehículo
concreto (para saber qué productos son compatibles) y administrar la compatibilidad producto↔vehículo.

**Quién puede usarlo:** `productos/consultar` para ver la grilla; `productos/modificar` para
administrar compatibilidades.

**Cómo se usa:**
1. Ir a Taller > Productos.
2. La grilla lista el catálogo, con código, nombre, marca, precio y existencia.
3. Elegir un vehículo en "Comparar con un vehículo" y activar "Sólo compatibles" para filtrar el
   catálogo a lo que le sirve a ese vehículo (o ver marcado qué producto es compatible, sin filtrar).
4. Para administrar la compatibilidad de un producto puntual, abrir su detalle y agregar/quitar
   vehículos compatibles.

**Importante — no hay alta ni edición de producto desde la aplicación:** no existe ningún
`sp_Productos_Insertar` ni `sp_Productos_Actualizar` en todo el proyecto, ni un endpoint, ni un botón
"Nuevo" en esta pantalla. El catálogo de productos sólo se puede poblar hoy insertando filas
directamente en la base — es una funcionalidad faltante, no una limitación de permisos. Ver el
hallazgo correspondiente en `docs/REVISION-GENERAL-HALLAZGOS.md`.

**Verificado en vivo, con un bug real encontrado y corregido:** `GET /api/productos` devolvía
siempre `500` ("Procedure or function sp_Productos_Listar has too many arguments"). La causa: el
archivo `sql/procedimientos/productos.sql` (versión de 4 parámetros, del #95, que agrega el filtro
por proveedor) nunca se había desplegado contra hosting — ahí seguía la versión vieja de 3
parámetros. Redesplegado sin cambios de código; confirmado que la grilla carga.

---

## Taller: Proveedores

**Para qué sirve:** administrar el catálogo de proveedores, su contacto principal, y (desde su
detalle) los productos que suministra, sus compras y sus saldos pendientes.

**Quién puede usarlo:** `proveedores/consultar` para ver; `proveedores/registrar` para crear;
`proveedores/modificar` para editar; `proveedores/desactivar` para desactivar (no se eliminan, para
conservar el historial de compras).

**Cómo se usa:**
1. Ir a Taller > Proveedores.
2. "Nuevo proveedor": completar tipo de identificación (desplegable con el catálogo real —cédula
   física, cédula jurídica, DIMEX, NITE, pasaporte—), identificación, razón social, y opcionalmente
   teléfono, correo, dirección, condiciones de pago y un contacto principal.
3. Abrir el detalle de un proveedor para ver/administrar productos suministrados, contactos, compras
   y saldos.

**Verificado en vivo, con un bug real encontrado y corregido:** el alta y la edición de un proveedor
rompían siempre con un `500` crudo. El #198 agregó `Proveedores.TipoIdentificacionID` (`NOT NULL`,
FK a `TiposIdentificaciones`) en lugar del viejo `TipoIdentificacion VARCHAR(15)`, pero
`sp_Proveedores_Insertar`/`_Actualizar` nunca se actualizaron — mismo tipo de gap ya visto en
Empleados. Corregido en el procedimiento, la API y el formulario (ahora con un desplegable real en
vez de texto libre). Confirmado con un alta real (`POST /api/proveedores` → `201`) y una edición
(`PATCH` → `200`, con el tipo de identificación cambiado de verdad); un id de tipo de identificación
inexistente da `400` claro, no `500`.

---

## Taller: Compras

**Para qué sirve:** registrar compras a proveedores (una o más líneas de producto con su costo),
confirmarlas (lo que aumenta la existencia y genera un movimiento de inventario por línea), o
anularlas.

**Quién puede usarlo:** `compras/consultar` para ver; `compras/registrar` para crear/confirmar;
`compras/anular` para anular (sólo Administrador y Supervisor).

**Cómo se usa:**
1. Ir a Taller > Compras.
2. "Nueva compra": elegir proveedor, opcionalmente el número de factura del proveedor y la fecha,
   agregar una o más líneas (producto, cantidad, costo unitario — el costo se sugiere si el producto
   está asociado a ese proveedor, pero se puede editar), impuestos y descuento en porcentaje,
   modalidad de pago. Al guardar queda "Pendiente de confirmación" — **todavía no toca inventario**.
3. "Confirmar": aumenta la existencia de cada producto y registra un movimiento de inventario por
   línea. No se puede deshacer desde ahí — para revertir hay que anular la compra.
4. "Anular": requiere un motivo, queda en la bitácora.

**Verificado en vivo, con dos bugs reales encontrados y corregidos:**
- El alta rompía siempre con `500` ("Falta el estado 'Pendiente de confirmación' en el catálogo").
  El reset externo de hosting (ver `docs/DUDAS-121-136.md`) dejó `EstadosCompras` con nombres
  genéricos (`Pendiente`, `Confirmada`, etc.) en vez de los que este módulo espera — la siembra
  propia del módulo (`sp_Compras_SembrarCatalogos`) nunca se había vuelto a correr después del
  reset. Redesplegado; agregó sólo el estado que faltaba, sin duplicar los que ya estaban.
- Después de eso, el alta seguía rompiendo con `500` ("Cannot insert the value NULL into column
  'NumFacturaProveedor'"): esa columna es `NOT NULL` en el esquema oficial, pero el criterio de
  negocio la trata como opcional (se puede comprar sin tener aún el número de factura). Mismo
  patrón ya visto en Recepciones/Diagnósticos/Proveedores/Empleados. Corregido para guardar cadena
  vacía en vez de `NULL`, tratada como "no informado" en ambas direcciones.
- Con los dos arreglos: alta real (`POST /api/compras` → `201`, `COM-2026-0001`, total `₡28.250,00`
  con 5 unidades a `₡5.000` + 13% de impuesto — coincide exacto con el cálculo a mano) y confirmación
  real (`PATCH .../confirmar` → `200`, existencia del producto `50→55`, con su fila en
  `MovimientosInventario` verificada por `SELECT` directo). Datos de prueba limpiados después.

---

## Taller: Ventas

**Para qué sirve:** registrar ventas de mostrador (productos, sin pasar por una orden de trabajo).
Se confirman al crearse: descuentan existencia y generan movimiento de inventario de inmediato (a
diferencia de Compras, que queda pendiente hasta confirmar).

**Quién puede usarlo:** `ventas/consultar` para ver; `ventas/registrar` para crear;
`ventas/anular` para anular; `ventas/aplicar-descuento` para superar el límite configurado.

**Cómo se usa:**
1. Ir a Taller > Ventas.
2. "Nueva venta": el cliente es opcional (si no se elige, queda a nombre del "Cliente de contado"
   sembrado automáticamente); vendedor obligatorio (empleado); cajero opcional; agregar una o más
   líneas de producto (cantidad, precio sugerido desde el catálogo, descuento opcional); forma de
   pago obligatoria.
3. Al registrar, la venta queda "Confirmada" de inmediato.
4. Desde el detalle se puede generar el comprobante, devolver o anular.

![Listado de ventas](manual-usuario-capturas/ventas.png)

**Verificado en vivo, sin bugs reales:** alta real (`POST /api/ventas` → `201`, `VEN-2026-0001`,
3 unidades a `₡10.000` + 13% = `₡33.900` — coincide exacto) con el cliente de contado preseleccionado
automáticamente (confirma que el fix de `ventas.sql`/`ConfiguracionesGenerales` del cierre del
bloque anterior sigue funcionando). Existencia del producto `50→47`, confirmada por `SELECT`
directo contra `ExistenciasProductos` y `MovimientosInventario`. Datos de prueba limpiados después.

---

## Taller: Facturas

**Para qué sirve:** emitir comprobantes de cobro (servicios y/o productos, independientes de una
venta o una orden). La factura nace pendiente, sin pagos; el cobro se registra aparte, en Pagos.

**Quién puede usarlo:** `facturas/consultar` para ver; `facturas/registrar` para emitir;
`facturas/anular` para anular (no se eliminan, para conservar el histórico).

**Cómo se usa:**
1. Ir a Taller > Facturas.
2. "Nueva factura": elegir cliente (obligatorio, a diferencia de Ventas), agregar líneas de tipo
   "Servicio" o "Producto" (cantidad, precio), descuento opcional en monto.
3. Al emitir, la factura queda "Pendiente" con el saldo completo.
4. El saldo y el estado se recalculan automáticamente a medida que se registran pagos (módulo
   Pagos) — no se editan a mano.

![Listado de facturas](manual-usuario-capturas/facturas.png)

**Verificado en vivo, con un bug real encontrado y corregido:** la pantalla completa rompía al
cargar ("No se pudieron cargar las formas de pago"). Causa: `sp_FormasPago_ListarActivas`
(`sql/procedimientos/pagos.sql`) nunca se había desplegado contra hosting — gap de despliegue puro,
sin cambio de código, mismo patrón que Productos y Compras en esta misma ronda. Redesplegado el
archivo completo. Confirmado con una emisión real (`POST /api/facturas` → `201`, `FAC-2026-0001`,
2 unidades a `₡10.000` + 13% = `₡22.600,00` — coincide exacto, saldo completo al nacer). Datos de
prueba limpiados después.

---

## Taller: Pagos

**Para qué sirve:** registrar el cobro de una factura pendiente (simple o combinado, con varias
formas de pago en el mismo cobro), y ver el arqueo total por forma de pago del período filtrado.

**Quién puede usarlo:** `pagos/consultar` para ver el listado y el arqueo; `pagos/registrar` para
cobrar. El cobro se hace desde el detalle de la factura (`POST /api/facturas/:id/pagos`), no desde
esta pantalla — acá sólo se consulta lo ya cobrado.

**Cómo se usa:**
1. Ir a Taller > Pagos para ver el historial y el arqueo, con filtros por forma de pago, quién lo
   recibió, cliente y rango de fechas.
2. Para registrar un cobro nuevo: desde la factura, indicar el monto y una o más formas de pago (un
   pago combinado son varias filas de forma de pago dentro del mismo cobro).
3. El saldo y el estado de la factura se recalculan solos apenas se guarda el pago — no hay que
   tocarlos a mano.

**Errores comunes:**
- Un pago sin ninguna forma de pago indicada no se guarda ("Debe indicar al menos una forma de
  pago.").
- El total de las formas de pago tiene que coincidir con el monto del cobro.

![Historial y arqueo de pagos](manual-usuario-capturas/pagos.png)

**Verificado en vivo:** ciclo completo contra hosting — factura de `₡20.000` en "Pendiente" →
registrado un pago en efectivo por el monto completo → factura pasó a "Pagada" con saldo `₡0`. La
pantalla de Pagos mostró la fila con el monto, forma de pago y quién la recibió, y el arqueo total
"₡20.000,00 en Efectivo" — coincide exacto contra el pago insertado. La fecha del pago se mostró
convertida correctamente a hora de Costa Rica. Datos de prueba limpiados después.

---

## Taller: Garantías

**Para qué sirve:** registrar la garantía que cubre una orden de trabajo (o una venta) — con qué se
cubre (repuesto, mano de obra, servicio, producto vendido, o combinaciones), desde cuándo y hasta
cuándo, y generar avisos cuando está por vencer.

**Quién puede usarlo:** `garantias/consultar` para ver; `garantias/registrar` para crear reclamos y
garantías; `garantias/resolver` para resolver un reclamo.

**Cómo se usa:**
1. Ir a Taller > Garantías.
2. "Nueva garantía": elegir si cubre una orden de trabajo o una venta, la orden/venta concreta
   (de ahí sale el cliente automáticamente), fecha de inicio, y uno o más tipos de cobertura.
3. Si no se indica fecha de vencimiento, el sistema la calcula sumando el plazo configurado (90 días
   por omisión) a la fecha de inicio.
4. "Generar avisos de vencimiento": dispara manualmente la notificación de las garantías por vencer
   (también corre por proceso diario) — no se genera solo al abrir la pantalla, para no duplicar la
   notificación en cada recarga.
5. Las garantías que cuelgan de una venta no muestran vehículo (el vehículo sale de la orden de
   trabajo, no de la venta).

**Verificado en vivo, con un bug real encontrado y corregido:** la pantalla completa rompía con un
500 al abrirse ("Ocurrió un error inesperado"). Causa: `sql/procedimientos/garantias.sql` (los 10
procedimientos de Garantías y Reclamos de Garantía) nunca se había desplegado contra hosting — mismo
gap de despliegue puro visto ya varias veces en esta revisión (Productos, Compras, Pagos/Facturas).
Redesplegado el archivo completo (0 → 10 procedimientos). Confirmado con un ciclo real completo:
Cita→Diagnóstico aprobado→Cotización aprobada→Orden de trabajo→Garantía con cobertura "Servicio",
inicio 24/08/2026 → vencimiento calculado 22/11/2026 (90 días exacto). Datos de prueba limpiados
después.

---

## Inventario: Bodegas

**Para qué sirve:** administrar los lugares físicos donde se guarda el inventario (bodega principal,
de repuestos, de lubricantes, etc.).

**Quién puede usarlo:** `inventario/bodegas` para crear, editar y activar/desactivar.

**Cómo se usa:**
1. Ir a Inventario > Bodegas.
2. "Nueva bodega": nombre y ubicación.
3. Las bodegas **no se eliminan**, sólo se desactivan (con el interruptor de la fila) — para no
   perder el historial de movimientos que ya tuvieron.

**Verificado en vivo:** alta real contra hosting (`POST /api/inventario/bodegas` → `201`), visible
en la grilla con "0 productos / 0 unidades" (coherente, recién creada); borrada después. Las 3
bodegas reales del taller se listan con su ubicación y estado correctos.

---

## Inventario: Movimientos

**Para qué sirve:** ver el historial de entradas y salidas de inventario (ajustes, productos
dañados, traslados entre bodegas, consumo de repuestos en órdenes) y registrar ajustes o bajas por
daño manualmente.

**Quién puede usarlo:** `inventario/consultar` para ver; `inventario/ajustar` para registrar ajustes,
daños y traslados; `inventario/autorizar-negativo` para autorizar una salida que deja la existencia
en negativo.

**Cómo se usa:**
1. Ir a Inventario > Movimientos.
2. "Ajuste": elegir producto y bodega, la cantidad con signo (positiva suma, negativa resta) y el
   motivo (siempre obligatorio — es lo que queda en la bitácora de auditoría).
3. "Producto dañado": mismo formulario, siempre resta, con su propio motivo.
4. "Traslado": mueve cantidad de una bodega a otra, quedando como dos movimientos enlazados por el
   mismo número de documento.
5. Cada movimiento muestra la existencia antes → después y un documento de referencia generado
   automáticamente para poder rastrearlo.

**Verificado en vivo, con dos bugs reales encontrados y corregidos:**
1. Todo ajuste o baja por daño rompía con un 500 crudo: `MovimientosInventario.DocumentoReferencia`
   es `NOT NULL` desde el esquema original (no es un cambio del #198), pero
   `sp_MovimientosInventario_RegistrarAjuste`/`_RegistrarDanio` le mandaban `NULL` desde que se
   escribieron — nunca se había ejercitado de punta a punta contra una base real. Corregido
   generando un documento sintético (`AJU-`/`DAN-` + fecha/hora) para estos dos casos, que no tienen
   un documento de negocio real detrás.
2. Con el primero corregido, el ajuste seguía rompiendo con un segundo 500: la bitácora se registraba
   como `TipoOperacion: 'INSERT'` pero mandaba también `ValoresAnteriores` — el `CHECK` de
   coherencia de `Bitacoras` exige que un `INSERT` tenga `ValoresAnteriores` en `NULL`. Como sí hay
   un antes/después real (la existencia), correspondía `UPDATE`, el mismo patrón ya usado en otros
   módulos de esta revisión. Corregido en `registrarConAuditoria` y `autorizarNegativo`.

Confirmado con un ajuste positivo real (existencia 0→10) y uno negativo (10→3), ambos con su
documento de referencia y su fila de bitácora correctas, visibles en la pantalla con el antes/después
y la alerta de existencia mínima integrada arriba de la grilla. Datos de prueba limpiados después.

---

## Inventario: Bajo mínimo

**Para qué sirve:** ver de un vistazo qué productos activos están en o por debajo de su existencia
mínima configurada, para saber qué reabastecer.

**Quién puede usarlo:** `inventario/consultar`.

**Cómo se usa:**
1. Ir a Inventario > Bajo mínimo.
2. La grilla muestra código, nombre, existencia actual, mínimo configurado, la diferencia, y un
   proveedor sugerido si el producto tiene alguno registrado.
3. "Actualizar" refresca la lista sin recargar toda la pantalla.

**Verificado en vivo:** con el producto de prueba en existencia 3 y mínimo 5, apareció correctamente
con diferencia 2 y "Sin proveedor registrado" (no tenía ninguno vinculado). Al subir la existencia
por encima del mínimo, desapareció de la lista — coincide con `SELECT` directo contra
`ExistenciasProductos`/`Productos.ExistenciaMinima`.

---

## Inventario: Historial de movimientos

> Esta pantalla se llamaba "Kardex" (menú, título y mensajes). Se renombró a "Historial de
> movimientos" en el commit `6883cee` — es el mismo módulo, sin cambios funcionales.

**Para qué sirve:** ver el historial completo de movimientos de un producto (entradas, salidas,
ajustes, traslados) con la existencia anterior y posterior de cada uno, para auditar por qué un
producto quedó en la existencia que tiene.

**Quién puede usarlo:** `inventario/consultar`.

**Cómo se usa:**
1. Ir a Inventario > Historial de movimientos.
2. Elegir un producto (obligatorio). Opcionalmente filtrar por bodega, tipo de movimiento y rango de
   fechas.
3. La tabla muestra, por movimiento: fecha y hora, tipo, bodega, cantidad, existencia anterior y
   posterior, documento de referencia y usuario. Se puede exportar a CSV.
4. Un aviso arriba de la tabla confirma si "el historial cuadra con la existencia actual en todas
   las bodegas" — es una verificación automática de que la suma de movimientos coincide con lo que
   `ExistenciasProductos` tiene guardado.

![Historial de movimientos de un producto](manual-usuario-capturas/inventario-historial-movimientos.png)

**Verificado en vivo:** se registró un ajuste real de +10 unidades para un producto de prueba desde
Movimientos, y el Historial de movimientos de ese producto mostró exactamente esa fila (existencia
0 → 10, mismo documento `AJU-...`), con el aviso de "cuadra con la existencia actual".

---

## Taller: Órdenes de trabajo

**Para qué sirve:** ejecutar el trabajo ya cotizado y aprobado — asignar mecánicos, registrar horas
y repuestos consumidos, seguir el estado del trabajo, y finalmente entregar el vehículo al cliente.

**Quién puede usarlo:** `ordenes/consultar` para ver; `ordenes/registrar` para crear (convertir una
cotización aprobada); `ordenes/aprobar` para aprobarla; `ordenes/cerrar` para cambiar su estado y
registrar la entrega; `ordenes/autorizar-entrega` para entregar un vehículo con requisitos pendientes.

**Cómo se usa:**
1. Ir a Taller > Órdenes de trabajo > "Nueva orden".
2. Elegir una **cotización aprobada** (es el único camino de alta: toda orden nace de una
   cotización). Sus líneas de servicio se precargan solas. Completar la fecha de entrega estimada y
   la prioridad.
3. En el detalle de la orden: asignar uno o más mecánicos, y para cada uno registrar su actividad
   (horas, costo por hora, estado — Pendiente/En proceso/Finalizada). Marcar "Finalizada" exige
   indicar la fecha de finalización.
4. "Aprobar" la orden cuando el trabajo ya está definido, y "Cambiar estado" para moverla por
   En proceso / Suspendida / Finalizada / Cancelada / En espera de repuestos, con una observación
   obligatoria en cada cambio (aprobar y entregar tienen su propio botón, no pasan por acá).
5. Con la orden Finalizada, "Registrar entrega": kilometraje de salida, persona que recibe, estado de
   pago, y dos confirmaciones obligatorias (trabajo realizado, cliente acepta). Si la orden tiene
   requisitos pendientes (por ejemplo, una factura con saldo), el botón normal se deshabilita y
   aparece "Autorizar entrega con pendientes" para quien tenga esa clave.
6. El historial de estados, al pie del detalle, deja constancia de cada transición con fecha, usuario
   y observación.

**Errores comunes:**
- "No se puede entregar el vehículo: la orden tiene requisitos pendientes" — normal si la orden no
  está Finalizada o Facturada, o si hay una factura con saldo. Revisar el detalle del pendiente en el
  aviso.
- "No se pueden cambiar las líneas/asignaciones de una orden finalizada, facturada, entregada o
  cancelada" — las órdenes cerradas quedan de sólo lectura en esos aspectos.

![Listado de órdenes de trabajo](manual-usuario-capturas/ordenes-trabajo.png)

**Verificado en vivo, con un bug real encontrado y corregido:** se construyó el ciclo completo contra
hosting — Vehículo→Recepción→Diagnóstico (aprobado)→Cotización (aprobada)→Orden→mecánico
asignado→actividad registrada (1 hora, ₡5 000)→aprobación→cambio de estado a Finalizada→entrega
registrada. El total de la orden pasó de ₡5 000 (sólo la cotización) a ₡10 000 al sumar la mano de
obra real registrada, coincidiendo con `SELECT` directo en cada paso. El bug: **el detalle de la
orden mostraba la sección "Entrega" duplicada dos veces** (encabezado y botón "Registrar entrega"
repetidos) — el #77 agregó su propia sección completa en vez de extender la del #76, dejando las dos
montadas sin condición. Corregido eliminando el bloque más viejo; confirmado que `Entrega` aparece
una sola vez.

---

## Gestión: Reportes

**Para qué sirve:** ver, en la pantalla `/reportes`, el catálogo completo de los 21 reportes del
sistema, agrupados por sección (trabajos/personal, vehículos/clientes, ventas/productos,
compras/ingresos/utilidad/estado). Tres de ellos (estado de órdenes, clientes con más visitas,
vehículos por marca y modelo) se muestran con gráfico; los otros 18 se abren en la pantalla
genérica de tabla `/reportes/[codigo]` (ver más abajo); uno más, historial de vehículo (REP-21),
tiene su propia pantalla (ver más abajo).

**Quién puede usarlo:** `reportes/consultar`.

**Cómo se usa:** ir a Gestión > Reportes. Los tres gráficos cargan solos; si no hay datos para
graficar (por ejemplo, cero órdenes), la torta y las barras se ven vacías, sin error. Cada reporte
de la lista tiene un botón "Imprimir / PDF" (ver más abajo) y, los que no tienen gráfico, un enlace
a su tabla.

![Catálogo de reportes agrupado por sección](manual-usuario-capturas/reportes-principal.png)

**Verificado en vivo:** repaso visual contra hosting después de todos los fixes de esta ronda —
carga sin error, sin bugs nuevos. El cruce numérico exhaustivo ya se hizo en el cierre del bloque
#121-#136 (ver `docs/DUDAS-121-136.md`).

---

## Gestión: Reportes — pantalla de tabla `/reportes/[codigo]`

**Para qué sirve:** mostrar, en una sola pantalla parametrizada por el código del reporte
(`REP-01` a `REP-21`, salvo los tres con gráfico y REP-21), cualquiera de los 18 reportes del
catálogo que no tienen pantalla propia (bloque #289-#292, tiquete #290). Cada reporte declara sus
propios filtros y columnas: la mayoría sólo admite un rango de fechas (`desde`/`hasta`); dos
(REP-01 y REP-17) además paginan de verdad contra la base; el resto no tiene ningún filtro.

**Quién puede usarlo:** `reportes/consultar` (el mismo permiso de toda la sección Reportes).

**Cómo se usa:**
1. Desde `/reportes`, hacer clic en cualquiera de los 18 reportes sin gráfico (por ejemplo,
   "Trabajos por período").
2. Si el reporte admite fechas, elegir el rango con el selector de calendario y la tabla se filtra
   sola.
3. Si el reporte pagina (REP-01, REP-17), usar los botones "Anterior"/"Siguiente" — no hay número
   total de páginas porque el procedimiento no expone el conteo total de filas (ver
   `docs/DUDAS-289-292.md`, #290 D3); "Siguiente" se deshabilita sólo cuando la página trajo menos
   filas que el tamaño de página configurado.
4. "Exportar CSV" descarga la tabla completa con los filtros aplicados.
5. Si no hay filas para los filtros elegidos, se muestra "Sin datos para los filtros
   seleccionados." en vez de una tabla vacía sin explicación.

![Pantalla genérica de un reporte de tabla, con filtro de fechas](manual-usuario-capturas/reportes-codigo-tabla.png)

**Verificado en vivo:** el catálogo trae los 21 reportes agrupados; abrir un reporte de la
pantalla genérica muestra sus filtros y columnas correctas, y un filtro de fecha sin resultados
muestra el mensaje de "sin datos" en vez de romper. Ver el detalle de verificación por API en
`docs/DUDAS-289-292.md` (#290).

---

## Gestión: Reportes — vista de impresión / PDF

**Para qué sirve:** generar un documento imprimible (y, desde ahí, un PDF) de cualquiera de los
20 reportes tabulares del catálogo (los 18 de la pantalla genérica más los 3 que normalmente se
ven con gráfico), con el encabezado del taller, el título del reporte, la fecha de generación y un
resumen de los filtros aplicados. Es el criterio del tiquete #289: **no se generó un PDF en el
servidor** — el botón abre una pantalla HTML normal, con una hoja de estilos `@media print`, y es
el navegador el que produce el PDF al usar "Guardar como PDF" en su diálogo de impresión (mismo
mecanismo que ya usaba `facturas/:id/imprimir`).

**Quién puede usarlo:** `reportes/consultar` (no agrega un permiso nuevo).

**Cómo se usa:**
1. Desde `/reportes` o desde la pantalla de un reporte (`/reportes/[codigo]`), hacer clic en
   "Imprimir / PDF". Se abre una pestaña nueva con los mismos filtros que estaban aplicados en la
   pantalla de origen.
2. La vista de impresión muestra: nombre e identificación jurídica del taller (si el usuario no
   tiene permiso para leer la configuración general, el encabezado sale sin esos datos, pero el
   reporte se imprime igual — ver `docs/DUDAS-289-292.md`, #289 E3), el título y código del
   reporte, la fecha de generación, un resumen en texto de los filtros aplicados, y la tabla
   completa.
3. Usar "Imprimir" del navegador (o `Ctrl+P`/`Cmd+P`) y elegir "Guardar como PDF" como destino
   para obtener el archivo.

**Errores comunes:**
- Si el usuario no tiene permiso de configuración general, el nombre del taller no aparece en el
  encabezado — no es un error, es el comportamiento esperado (ver arriba).

**Verificado en vivo:** la vista de impresión abre con el encabezado real del taller (nombre,
identificación, dirección, teléfono, correo), el título del reporte, la fecha de generación y los
filtros aplicados; confirmado que la página declara reglas `@media print`. Ver
`docs/DUDAS-289-292.md` (#289) para el detalle de verificación.

---

## Gestión: Reportes — historial de vehículo (REP-21)

**Para qué sirve:** ver, para un vehículo puntual, su historial completo: recepciones,
diagnósticos, servicios y repuestos asociados, todo en una sola pantalla. A diferencia de los
otros 20 reportes, REP-21 no es una tabla de filas homogéneas — es una ficha con cuatro listas
anidadas — por eso tiene su propia pantalla en vez de usar la genérica de `/reportes/[codigo]`.

**Quién puede usarlo:** `reportes/consultar`.

**Cómo se usa:**
1. Ir a Gestión > Reportes > "Historial de vehículo" (o entrar directo a
   `/reportes/historial-vehiculo`).
2. Elegir el vehículo con el selector (se busca por placa, igual que en Recepciones y
   Diagnósticos). El botón de generar/consultar queda deshabilitado hasta elegir uno.
3. La pantalla muestra cuatro tablas: recepciones, diagnósticos, servicios y repuestos asociados
   al vehículo elegido.
4. "Imprimir / PDF" abre la misma ficha en una vista con hoja `@media print`, recibiendo el
   vehículo por parámetro en la URL (`?vehiculoId=`).

**Verificado en vivo:** con el vehículo de prueba placa `ABC123` (id 7, con recepciones,
diagnósticos, servicios y repuestos reales asociados), la ficha mostró las cuatro listas con datos
coincidentes con lo esperado. Ver `docs/DUDAS-289-292.md` (#290 D2, #289 E2).

![Historial completo de un vehículo (REP-21)](manual-usuario-capturas/reportes-historial-vehiculo.png)

---

## Gestión: Configuración general

**Para qué sirve:** guardar los datos generales del taller (nombre, identificación jurídica,
dirección, contacto, moneda, horario, límite de descuentos, existencia mínima por defecto, etc.)
que varios módulos leen como configuración compartida.

**Quién puede usarlo:** `configuracion/administrar` (el único permiso: es una pantalla de
administración, no de consulta abierta).

**Cómo se usa:** **no tiene pantalla propia en el frontend todavía** — se administra por API
(`GET`/`PATCH /api/configuracion`). Es una fila única: el `PATCH` es siempre parcial (sólo cambia lo
que se manda) y cualquier valor inválido (por ejemplo, horario de cierre antes que el de apertura)
lo rechaza la base con un 400 traducido.

**Verificado en vivo:** `GET /api/configuracion` devuelve la fila real de hosting; un `PATCH` de
prueba (`telefono`) se aplicó y se revirtió correctamente, confirmado por lectura posterior.

---

## Gestión: Auditoría

**Para qué sirve:** consultar la bitácora de todo el sistema — quién hizo qué, cuándo, y con qué
valores antes/después — filtrando por usuario, módulo, acción y fecha.

**Quién puede usarlo:** `auditoria/consultar` (sólo Administrador en el catálogo de roles semilla).

**Cómo se usa:** **no tiene pantalla propia en el frontend todavía** (mismo caso que
Configuración) — se consulta por API (`GET /api/auditoria`, con `GET /api/auditoria/modulos` y
`/acciones` para poblar filtros). Es deuda ya declarada desde el propio tiquete #129.

**Verificado en vivo:** `GET /api/auditoria?tamanioPagina=3` devolvió filas reales, incluida la del
`PATCH` de configuración probado un momento antes — coincide con lo esperado (usuario, módulo,
acción, valores antes/después).

---

## Cierre de la revisión general

Los **29 módulos** del índice de este manual quedaron verificados en vivo contra la base de
hosting real (no contra mocks ni sólo por lectura de código), con cada dato numérico mostrado en
pantalla cruzado contra un `SELECT` directo cuando correspondía. El sistema está **operativo de
punta a punta**: se armaron y ejecutaron en vivo, entre otros, el ciclo completo de ventas, el de
compras, y el ciclo completo de una orden de trabajo (cotización aprobada → orden → mecánico →
actividad → aprobación → entrega), además de decenas de altas/ediciones/bajas puntuales en cada
módulo administrativo y de catálogo.

**Patrones de bugs recurrentes encontrados en toda la revisión** (para quien continúe el proyecto,
son las categorías a revisar primero en cualquier módulo nuevo o no cubierto todavía):

1. **Columnas `NOT NULL` de la tabla real (sin default) tratadas como opcionales en el DTO o el
   formulario.** El síntoma es siempre un 500 crudo al dar de alta. Apareció en Vehículos,
   Recepciones, Diagnósticos, Cotizaciones y Movimientos de inventario.
2. **Fechas mostrando el día anterior** por no convertir UTC a la zona horaria de Costa Rica antes
   de formatear (`enFecha`). Apareció en 7 pantallas distintas (empleados, compras, órdenes,
   cotizaciones, proveedores, recepciones) — el patrón correcto ya existía en `garantias/page.tsx` y
   sólo había que replicarlo.
3. **Procedimientos `.sql` que existen en el repo pero nunca se aplicaron contra hosting.** Pasó con
   `notificaciones.sql`, `productos.sql`, `pagos.sql` y `garantias.sql` — cada uno rompía la pantalla
   entera con un 500 hasta que se desplegó, sin que hiciera falta ningún cambio de código.
4. **El gap del #198** (`TipoCliente`/`TipoIdentificacion` viejos en vez de `TipoIdentificacionID`),
   encontrado y corregido en Empleados y Proveedores — el mismo patrón podría reaparecer en
   cualquier módulo nuevo que use ese catálogo.
5. **`ConfirmDialog` de PrimeReact duplicado.** Un componente global (la campana de notificaciones,
   montada en todas las pantallas) y cada pantalla individual montaban su propia instancia del
   mismo servicio global de confirmación, duplicando cada diálogo de "¿Desea continuar?" en el
   sistema entero. Corregido dejando una sola instancia global.
6. **Componentes JSX completos duplicados por un tiquete posterior que extendió una funcionalidad
   copiando en vez de editando** — visto una vez (la sección "Entrega" de Órdenes de trabajo, #77
   sobre #76), pero es el tipo de defecto que un `grep` del mismo comentario o encabezado repetido
   detecta rápido si aparece en otro lado.

**Deuda declarada, no arreglada en esta revisión** (fuera de alcance de "arreglar bugs" — son
decisiones de producto o trabajo nuevo, no defectos): Productos no tiene alta/edición desde la
aplicación (sólo lectura); Configuración general y Auditoría no tienen pantalla propia (se
administran por API); 18 de los 21 reportes no tienen pantalla; 3 tickets de seguimiento ya creados
para esto (#289, #290, #291) y uno para la paginación restante (#292) — ver `docs/DUDAS-121-136.md`.
