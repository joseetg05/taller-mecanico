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

