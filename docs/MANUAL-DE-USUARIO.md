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
- [ ] Taller: Clientes
- [ ] Taller: Vehículos
- [ ] Taller: Catálogos de vehículos
- [ ] Taller: Citas
- [ ] Taller: Recepciones
- [ ] Taller: Diagnósticos
- [ ] Taller: Cotizaciones
- [ ] Taller: Empleados
- [ ] Taller: Puestos de empleados
- [ ] Taller: Servicios
- [ ] Taller: Productos
- [ ] Taller: Proveedores
- [ ] Taller: Compras
- [ ] Taller: Ventas
- [ ] Taller: Facturas
- [ ] Taller: Pagos
- [ ] Taller: Garantías
- [ ] Inventario: Bodegas
- [ ] Inventario: Movimientos
- [ ] Inventario: Bajo mínimo
- [ ] Inventario: Kardex
- [ ] Taller: Órdenes de trabajo
- [ ] Gestión: Reportes
- [ ] Gestión: Configuración general
- [ ] Gestión: Auditoría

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

