# Arranque — #24 Roles múltiples por usuario

> Documento de acción para el tiquete
> [#24 [USR-04] Asignar uno o varios roles a un usuario](https://github.com/joseetg05/taller-mecanico/issues/24).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md` y `docs/plantilla-tiquetes.md`.

---

## 1. Dónde encaja

```
#22  Catálogo de permisos          hecho (PR #149)
#23  Asignar permisos a rol        hecho (PR #150)
#25  Guard de autorización         hecho (PR #151)
  ↓
#24  Roles N:M por usuario         ← este, el que quedó pendiente
```

Se salteó porque #25 no lo necesitaba. Ahora es el último de la cadena de permisos y cierra
**RF-009**: *"El sistema deberá permitir asignar uno o varios roles a cada usuario."*

---

## 2. Punto de partida: la mitad ya está hecha

La base de datos y la resolución de permisos **ya son N:M**. Lo que falta es el contrato y la UI.

### Lo que ya funciona

- **`RolesXUsuarios` ya se escribe.** La entidad `Usuario` tiene el `@ManyToMany` con su
  `@JoinTable` sobre esa tabla desde #147.
- **Los permisos ya son la unión de todos los roles activos.** `sp_Permisos_ListarPorUsuario`
  (creado en #25) recorre `RolesXUsuarios` con `DISTINCT` y filtra por
  `Usuarios.Estado`, `Roles.Estado` y `Permisos.Estado`. **El criterio 3 ya está cumplido** por
  ese procedimiento: con dos roles, el usuario recibe la unión, y un rol desactivado no aporta.
  Sólo hay que verificarlo con un caso real de dos roles.
- **El guard no necesita cambios**: consume ese mismo SP.

### Lo que falta

| Pieza | Estado |
|---|---|
| `sp_RolesXUsuarios_Asignar`, `sp_RolesXUsuarios_ListarPorUsuario` | **No existen** |
| Contrato de la API | Expone `rolId` (uno solo): `{"id":1,...,"rolId":1,"activo":true}` |
| `GET /auth/sesion` | Devuelve `rol` en singular |
| Contexto de sesión del front | `rol: Rol \| null` |
| Diálogo de usuario | `Dropdown` de rol único |
| Escrituras de usuarios en la API | **Siguen por ORM**: 3 `.save()` y 1 `.delete()` |

---

## 3. Criterios de aceptación

1. Cuando abre el diálogo de un usuario, el sistema debe permitir seleccionar varios roles activos
   en un componente de selección múltiple, no un único rol como está implementado hoy
   (USR-04, RF-009).
2. Cuando guarda, el sistema debe persistir la relación en la tabla `RolesXUsuarios`, reemplazando
   la columna de rol único actual.
3. Cuando un usuario tiene varios roles, el sistema debe otorgarle la unión de los permisos de
   todos sus roles activos; un rol desactivado no debe aportar permisos.
4. Cuando intenta guardar un usuario sin ningún rol, el sistema debe mostrar
   `'Debe asignar al menos un rol al usuario.'` y no guardar.
5. Cuando se migran los usuarios existentes, cada uno debe conservar su rol actual como único
   registro en la nueva relación, sin perder accesos.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_RolesXUsuarios_Asignar`,
   `sp_RolesXUsuarios_ListarPorUsuario`—, versionados en `sql/procedimientos/usuarios.sql`; el ORM
   no debe emitir INSERT, UPDATE ni DELETE directos. El procedimiento debe abrir su propia
   transacción y hacer ROLLBACK completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact).

---

## 4. La decisión a tomar

**El servicio de usuarios todavía escribe por ORM.** Hay 3 `usuarios.save()` y 1 `usuarios.delete()`
en `usuarios.service.ts`. Y acá hay una trampa técnica concreta:

> Si se llama a `usuarios.save(usuario)` con `usuario.roles` cargado, **TypeORM sincroniza la
> relación por su cuenta**, emitiendo `INSERT`/`DELETE` sobre `RolesXUsuarios`. Eso viola el
> criterio 6 aunque el SP exista, porque la escritura la haría el ORM.

Dos caminos:

| | Mínimo | Completo |
|---|---|---|
| Alcance | Sólo los 2 SPs de la relación; el resto del usuario sigue por `save()` | Además `sp_Usuarios_Insertar`, `_Actualizar`, `_CambiarEstado`, `_Eliminar` |
| Riesgo | Hay que asegurarse de **no** cargar `roles` en la entidad al guardar, o el ORM pisa la relación | Sin ambigüedad: ninguna escritura pasa por el ORM |
| Deuda | #32, #33 y #34 quedan con la conversión pendiente | Esos tiquetes llegan casi hechos |

**Recomendación: el camino completo.** Es el mismo criterio que se aplicó en #23, donde se
crearon los `sp_Roles_*` antes de tiempo, y evita el riesgo de que el ORM pise la relación sin
que nadie lo note. Si se elige el mínimo, dejar un comentario explícito en el `save()` advirtiendo
que `roles` no debe cargarse.

### La otra decisión: la forma del contrato

```ts
// hoy
{ id: 1, usuario: 'admin', ..., rolId: 1, activo: true }

// propuesta
{ id: 1, usuario: 'admin', ..., roles: [{ id: 1, nombre: 'Administrador' }], activo: true }
```

Devolver los roles con su nombre evita que la grilla tenga que resolverlos por su cuenta (hoy lo
hace con `nombreDelRol(rolId)`). Para escribir, un `rolesIds: number[]` es lo más simple.

---

## 5. Lo que hay que construir

### a) Los procedimientos

En `sql/procedimientos/usuarios.sql`, junto a los de #25:

```sql
sp_RolesXUsuarios_Asignar      @UsuarioID, @Roles   -- reemplaza el conjunto completo
sp_RolesXUsuarios_ListarPorUsuario @UsuarioID
```

- `Asignar` **reemplaza** los roles del usuario: borra los que ya no están e inserta los nuevos,
  **todo en una transacción** con `ROLLBACK` (criterio 6). Es el mismo patrón que
  `sp_PermisosXRoles_Asignar` de #23 — conviene mirarlo y mantener la simetría.
- Recibir la lista como `VARCHAR` con `STRING_SPLIT`, igual que en #23.
- Validar que cada rol exista y esté **activo**; si no, error de negocio claro.
- Rechazar la lista vacía con `'Debe asignar al menos un rol al usuario.'` (criterio 4), además
  de validarlo en la UI.

### b) El contrato y el contexto de sesión

`rol` en singular aparece en **cinco lugares** del front:

| Archivo | Uso |
|---|---|
| `layout/context/sesioncontext.tsx` | `rol: Rol \| null` → `roles: Rol[]` |
| `layout/AppTopbar.tsx` | Muestra `rol?.nombre` → varios nombres, o "N roles" |
| `layout/AppMenu.tsx` | `puedeVer(rol?.permisos, ...)` → unión de permisos |
| `layout/GuardaDeAcceso.tsx` | Igual que el menú |
| `hooks/usePermisos.ts` | Igual |
| `app/(main)/roles/page.tsx` | `esMiRol()` compara contra un solo rol → "¿está entre mis roles?" |

Conviene que el contexto exponga **los permisos ya unidos** (`permisos: string[]`) además de
`roles`, para que menú, guarda y `usePermisos` no tengan que unirlos cada uno por su lado.
`GET /auth/sesion` ya devuelve `permisos` resueltos por el SP: alcanza con usarlo.

**Ojo con `roles/page.tsx`**: la protección contra auto-bloqueo de #23 asume un rol propio. Con
varios roles, la pregunta pasa a ser *"¿sigo teniendo `roles/modificar` por alguno de mis roles?"*.
Si el usuario tiene dos roles y uno solo aporta ese permiso, quitárselo a ese rol **sí** lo deja
sin acceso; pero si el otro rol también lo tiene, no. La regla correcta es mirar la unión, no el
rol que se está editando.

### c) El diálogo de usuario

Cambiar el `Dropdown` por un `MultiSelect` de roles activos. Mostrar los roles del usuario en la
grilla como chips, en vez de un solo nombre.

### d) La migración del criterio 5

En la práctica no hay nada que migrar: `RolesXUsuarios` ya es la fuente y cada usuario tiene una
fila. El criterio se cumple **verificando** que ningún usuario pierda su rol al cambiar el
contrato, y dejando constancia. Si se quiere un mecanismo explícito, un `SELECT` de control que
compare la cantidad de filas antes y después alcanza.

---

## 6. Cómo verificar

Lo importante es el criterio 3 con **dos roles reales**, que es lo que nunca se probó:

```bash
# 1. crear un usuario con dos roles complementarios
#    rol A: usuarios/consultar     rol B: roles/consultar
# 2. iniciar sesión con ese usuario
curl -c galletas.txt -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"...","contrasenia":"..."}'
curl -b galletas.txt http://localhost:3001/api/auth/sesion    # debe listar la unión

# 3. debe poder entrar a AMBOS módulos
curl -b galletas.txt -o /dev/null -w "%{http_code}\n" http://localhost:3001/api/usuarios   # 200
curl -b galletas.txt -o /dev/null -w "%{http_code}\n" http://localhost:3001/api/roles      # 200

# 4. desactivar el rol B -> /roles pasa a 403, /usuarios sigue en 200
```

Checklist antes de pedir revisión:

- [ ] El diálogo permite seleccionar **varios** roles activos y la grilla los muestra
- [ ] Usuario con dos roles: `GET /auth/sesion` devuelve la **unión** de permisos
- [ ] Desactivar **uno** de los dos roles: se pierden sólo los permisos de ese rol, los del otro siguen
- [ ] Guardar un usuario sin roles → `'Debe asignar al menos un rol al usuario.'`
- [ ] Forzar un error a mitad del `Asignar` → **no** quedan roles a medio asignar
- [ ] Ningún usuario existente perdió su rol al cambiar el contrato
- [ ] `grep` de `.save(` y `.delete(` en `usuarios.service.ts` — según el camino elegido
- [ ] La protección de auto-bloqueo de `/roles` sigue funcionando con varios roles
- [ ] `sys.dm_exec_procedure_stats` muestra `sp_RolesXUsuarios_Asignar`
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps
- [ ] Modo mock funcionando sin `NEXT_PUBLIC_API_URL`

---

## 7. Trampas

1. **`usuarios.save()` con `roles` cargado pisa `RolesXUsuarios`.** Es la trampa principal de este
   tiquete: el SP puede estar perfecto y el ORM escribir igual por detrás.
2. **La protección de auto-bloqueo cambia de sentido** con varios roles: hay que mirar la unión de
   permisos, no el rol que se está editando.
3. **No cachear los permisos en el contexto de sesión** más de lo que ya se hace: #25 los resuelve
   por petición y ese comportamiento no debe romperse.
4. **El mock también tiene que soportar varios roles**: `services/local/` y la semilla de
   `almacen.ts` asumen `rolId` único.
5. **No corras `npm run build` con el dev server levantado**: rompe `.next`.
6. **Los procedimientos se aplican a mano.** Este tiquete modifica `sql/procedimientos/usuarios.sql`.
7. **En el PR usar `Closes #24`**, en inglés: `Cierra #24` no cierra el issue.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/24-roles-por-usuario
# ... trabajo
git add -A && git commit -m "feat(web): varios roles por usuario sobre RolesXUsuarios (#24)"
git push -u origin feat/24-roles-por-usuario
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
En commits y PRs **no se menciona la herramienta de IA**.
