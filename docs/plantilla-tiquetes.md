# Plantilla de tiquete — Historia de Usuario

Formato base para crear los tiquetes del proyecto **Taller Mecánico**.
Cada tiquete debe poder trazarse a un caso de uso / requerimiento (usa su código: `USR-01`, `RF-008`, etc.).

---

## Plantilla en limpio

```markdown
## Historia de Usuario
Como [actor/rol], quiero [acción], para [beneficio o razón].

## Ruta
[Módulo] > [Pantalla] (/ruta) > [acción o componente]

## Criterios de Aceptación
1. Cuando [evento o acción del usuario], el sistema debe [comportamiento esperado].
2. [Validación de campos obligatorios, con el mensaje exacto entre comillas].
3. [Acción de guardado: qué persiste y con qué mecanismo; mensaje de éxito].
4. [Confirmación para acciones destructivas, con el texto exacto].
5. [Manejo de error: mensaje exacto y que no se pierdan los datos].
6. El diseño visual queda a criterio del desarrollador respetando el design system actual.

## Estimación
Story Points: [1/2/3/5/8/13] | Prioridad: [Alta/Media/Baja] | Labels: ["frontend"]

```

**Escala de Story Points (Fibonacci):** 1 y 2 = trivial · 3 = pequeño · 5 = mediano · 8 = grande · 13 = dividir en varios tiquetes.
**Prioridad:** Alta = obligatorio (autenticación, autorización, órdenes, inventario, ventas, facturación) · Media · Baja.
**Trazabilidad:** incluye el código del caso de uso o requerimiento en el título del issue, p. ej. `[USR-01] Registrar usuario`.

---

## Ejemplo 1 — Registrar usuario (USR-01 / RF-008)

## Historia de Usuario
Como Administrador, quiero registrar nuevos usuarios con su rol y estado, para dar acceso al sistema al personal del taller.

## Ruta
Usuarios > Lista de usuarios (/usuarios) > botón 'Nuevo usuario' (formulario usuarios/registrar)

## Criterios de Aceptación
1. Cuando el usuario con permiso hace clic en 'Nuevo usuario', el sistema debe abrir el formulario con los campos nombre de usuario, correo, contraseña, rol (desplegable de roles activos) y estado.
2. Cuando intenta guardar con nombre de usuario, correo o contraseña vacíos, el sistema debe mostrar 'Debe completar los campos obligatorios.' y no guardar.
3. Cuando el correo o el nombre de usuario ya existen, el sistema debe mostrar 'El usuario o correo ya está registrado.' y no guardar.
4. Cuando guarda con datos válidos, el sistema debe persistir el usuario (fase actual: `usuariosService.crear` en localStorage; API real: POST /api/usuarios), volver a la lista y mostrar 'Usuario creado correctamente.'
5. Si el guardado falla, el sistema debe mostrar 'No se pudo guardar el usuario, intente nuevamente.' y conservar los datos ingresados.
6. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

## Estimación
Story Points: 3 | Prioridad: Alta | Labels: ["frontend", "usuarios"]

---

## Ejemplo 2 — Asignar pantallas (permisos) a un rol (RF-012)

## Historia de Usuario
Como Administrador, quiero definir a qué pantallas tiene acceso cada rol, para controlar qué puede ver y hacer cada usuario según su rol.

## Ruta
Roles y permisos > Lista de roles (/roles) > 'Nuevo rol' o editar (formulario roles/registrar)

## Criterios de Aceptación
1. Cuando abre el formulario de rol, el sistema debe mostrar el catálogo de pantallas disponibles agrupadas por módulo, con casillas de selección.
2. Cuando selecciona pantallas y guarda, el sistema debe almacenar las rutas seleccionadas en un único campo `pantallas`, separadas por coma (ej. `usuarios/registrar,usuarios/lista`).
3. Cuando edita un rol existente, el sistema debe marcar como seleccionadas las pantallas ya guardadas (parseando el campo por coma).
4. Cuando intenta guardar sin nombre de rol, el sistema debe mostrar 'Debe ingresar el nombre del rol.' y no guardar.
5. Cuando guarda correctamente, el sistema debe persistir (fase actual: `rolesService`; API real: POST /api/roles) y mostrar 'Rol guardado correctamente.'
6. El diseño visual queda a criterio del desarrollador respetando el design system actual.

## Estimación
Story Points: 5 | Prioridad: Alta | Labels: ["frontend", "roles"]

---

## Ejemplo 3 — Anular factura (FAC-03 / RF-059)

## Historia de Usuario
Como Supervisor o Gerente, quiero anular una factura mediante un proceso controlado, para corregir errores de facturación sin eliminar información histórica.

## Ruta
Facturación > Lista de facturas (/facturas) > detalle de factura > botón 'Anular'

## Criterios de Aceptación
1. Cuando el usuario con el permiso 'Anular ventas o facturas' presiona 'Anular', el sistema debe pedir confirmación con '¿Desea anular esta factura?' antes de continuar.
2. Cuando la factura está en estado 'Pagada', el sistema no debe permitir eliminarla; solo anularla mediante este proceso.
3. Cuando se confirma la anulación, el sistema debe cambiar el estado a 'Anulada', registrar el evento en la bitácora de auditoría y mostrar 'Factura anulada correctamente.'
4. Cuando el usuario no tiene el permiso requerido, el sistema no debe mostrar el botón 'Anular'.
5. Si la anulación falla, el sistema debe mostrar 'No se pudo anular la factura, intente nuevamente.' y mantener el estado original.
6. El diseño visual queda a criterio del desarrollador respetando el design system actual.

## Estimación
Story Points: 5 | Prioridad: Alta | Labels: ["backend", "facturacion", "auditoria"]

---

## Patrón obligatorio: los procedimientos almacenados van con su tiquete

**No existe un tiquete dedicado a los SPs.** Cada tiquete que toca la base crea, en el mismo
branch, los procedimientos almacenados de su operación. Si estás con el catálogo de permisos,
en ese tiquete va el SP del CRUD de permisos.

### Convención de nombres

`sp_<Entidad>_<Operacion>`, un procedimiento por operación:

```sql
sp_Permisos_Insertar    @Nombre, @Descripcion, @Modulo
sp_Permisos_Actualizar  @PermisoID, @Nombre, @Descripcion, @Modulo
sp_Permisos_Eliminar    @PermisoID
sp_Permisos_Listar      @Busqueda = NULL, @Pagina = 1, @TamanioPagina = 10
```

Para operaciones de negocio que no son un CRUD simple, el nombre describe la acción:
`sp_Facturas_Anular`, `sp_OrdenesTrabajo_ConsumirRepuestos`, `sp_Compras_Confirmar`.

### Dónde viven

Un archivo por módulo en `sql/procedimientos/`: `permisos.sql`, `usuarios.sql`, `ventas.sql`…
Quedan al lado del schema, que es lo que revisa el profesor como entregable.

### Reglas

- **El ORM no emite `INSERT`, `UPDATE` ni `DELETE` directos.** Toda escritura pasa por un SP.
  Las consultas de apoyo del ORM sí están permitidas.
- **Los procedimientos que tocan varias tablas manejan su propia transacción** con `ROLLBACK`
  completo ante error (RNF-008). Aplica a ventas, compras, inventario y facturación.
- **Los `sp_*_Listar` reciben paginación y búsqueda** (`@Busqueda`, `@Pagina`, `@TamanioPagina`,
  `@Orden`) para cumplir RF-078 y RNF-020 sin traer todo a memoria.
- **Los parámetros son siempre parámetros**, nunca SQL concatenado: es lo que evita la
  inyección SQL exigida por RNF-004.
- **Un SP se crea una sola vez.** Si un tiquete posterior necesita uno que ya existe, lo
  reutiliza y lo indica en su criterio.

### Cómo se refleja en el tiquete

Como criterio de aceptación, antes del criterio de diseño:

> Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
> almacenados creados en este mismo tiquete —`sp_Permisos_Insertar`, `sp_Permisos_Actualizar`,
> `sp_Permisos_Eliminar`, `sp_Permisos_Listar`—, versionados en `sql/procedimientos/permisos.sql`;
> el ORM no debe emitir INSERT, UPDATE ni DELETE directos.


---

## Versión GitHub Issue Template

Guarda esto en `.github/ISSUE_TEMPLATE/historia-de-usuario.md` del repo para que aparezca al crear un issue nuevo.

```markdown
---
name: Historia de Usuario
about: Tiquete de funcionalidad con criterios de aceptación
title: "[CODIGO] Título breve"
labels: []
assignees: []
---

## Historia de Usuario
Como [actor/rol], quiero [acción], para [beneficio o razón].

## Ruta
[Módulo] > [Pantalla] (/ruta) > [acción o componente]

## Criterios de Aceptación
1. Cuando [evento], el sistema debe [comportamiento].
2. [Validación con mensaje exacto].
3. [Guardado + mensaje de éxito].
4. [Confirmación de acciones destructivas].
5. [Manejo de error con mensaje exacto].
6. El diseño visual queda a criterio del desarrollador respetando el design system actual.

## Estimación
Story Points:  | Prioridad:  | Labels: 
```