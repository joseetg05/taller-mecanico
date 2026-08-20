# Arranque — #36 Modificar y activar o desactivar rol

> Documento de acción para el tiquete
> [#36 [ROL-02/03] Modificar y activar o desactivar rol](https://github.com/joseetg05/taller-mecanico/issues/36).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y **`docs/TIQUETE-33.md`**,
> que es este mismo tiquete para usuarios y ya resolvió los dos problemas que acá se repiten.
> Estimación del tablero: 3 puntos, prioridad alta, labels `frontend`, `backend`, `roles`.

---

## 1. Dónde encaja

```
#23   permisos por rol      #24   roles N:M por usuario     ← mergeados
#33   el mismo tiquete para usuarios (USR-02/03)            ← en revisión
#35   registrar rol (ROL-01)
  ↓
#36 Modificar y activar/desactivar rol (ROL-02/03)   ← este
#37 Consultar roles y sus permisos (ROL-05)
```

Es el espejo de la #33, y **repite sus dos hallazgos**: falta un procedimiento propio para el
estado y **la API no impide desactivarse el rol a uno mismo**. La diferencia es que acá hay un
tercer criterio con trabajo real: el mensaje del borrado con la cantidad de usuarios (§2.c).

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Precargar nombre, descripción, estado y permisos | **Hecho** desde la #23 |
| 2 — Confirmar la desactivación con su literal | **FALTA.** Hoy el estado se cambia con un `InputSwitch` dentro del diálogo, sin confirmación, y la grilla no tiene botón de activar/desactivar (§2.a) |
| 3 — Un rol desactivado no aporta permisos ni aparece en el desplegable | **Hecho.** `sp_Permisos_ListarPorUsuario` filtra por `Roles.Estado` (#25) y `rolesDisponibles` en `/usuarios` sólo ofrece activos (#24) |
| 4 — `'No se puede eliminar: hay {n} usuario(s) con este rol.'` y ofrecer desactivar | **A medias.** El borrado ya se rechaza, pero el mensaje no dice cuántos ni ofrece la alternativa (§2.c) |
| 5 — `'No puede desactivar su propio rol.'` | **FALTA, y es el agujero** (§2.b) |
| 6 — `sp_Roles_Actualizar`, `sp_Roles_CambiarEstado`, `sp_Roles_Eliminar` | **Dos de tres.** `sp_Roles_CambiarEstado` **no existe** (§2.a) |
| 7 — Diseño (PrimeReact) | Ya construido |

### a) No hay procedimiento ni endpoint para el estado

`sql/procedimientos/roles.sql` tiene `sp_PermisosXRoles_ListarPorRol`, `sp_PermisosXRoles_Asignar`,
`sp_Roles_Insertar`, `sp_Roles_Actualizar`, `sp_Roles_Eliminar` y
`sp_PermisosXRoles_MigrarClavesLegado`. **`sp_Roles_CambiarEstado` no está**, y el estado hoy viaja
como un campo más del `PATCH /api/roles/:id` → `sp_Roles_Actualizar`.

O sea que activar o desactivar un rol pasa hoy por el mismo procedimiento que puede cambiarle el
nombre, la descripción y **todos los permisos**. Es exactamente la razón por la que en usuarios
existe `sp_Usuarios_CambiarEstado` con su endpoint propio, y el criterio 6 de este tiquete pide lo
mismo para roles.

**Recomendación** (el camino que ya validó la #33): crear `sp_Roles_CambiarEstado` que sólo toque
`Estado`, exponerlo en `PATCH /api/roles/:id/estado` con el permiso `roles/desactivar` —hoy ese
permiso sólo protege el `DELETE`— y dejar el `PATCH` general para los datos. Y en la grilla, el
botón de activar/desactivar por fila, como en usuarios.

### b) El agujero: el rol propio

El criterio 5 pide `'No puede desactivar su propio rol.'` Hoy:

- **La API no lo impide.** `RolesController` no recibe el usuario de la sesión en ninguna
  operación, así que un `PATCH /api/roles/<mi-rol>` con `{"activo": false}` se ejecuta. Y el efecto
  es inmediato: `sp_Permisos_ListarPorUsuario` filtra por `Roles.Estado`, así que la petición
  siguiente responde **401** si ése era el único rol activo del usuario. Es el mismo agujero que la
  #33 cerró en usuarios, con el mismo desenlace posible: **quedarse afuera del sistema**.
- **En la pantalla hay una protección parcial y por otra razón**: el `InputSwitch` del diálogo se
  deshabilita cuando `esMiUnicoRolAdministrador`, que es la regla de la #23 —no dejarse sin las
  claves de administración—. Si el usuario tiene dos roles, puede desactivar el propio sin que nada
  lo frene.

La regla la tiene que imponer la API. El patrón está en `UsuariosService.rechazarSobreUnoMismo`
(#33) y en el rechazo del restablecimiento propio (#29): el servicio recibe quién pide la operación
y compara. Acá la comparación es distinta —no es "el mismo id" sino **"este rol es uno de los
míos"**—, así que hay que resolver de dónde sale la lista de mis roles: el guard ya deja
`peticion.usuarioAutenticado`, y los roles del usuario se leen con
`sp_RolesXUsuarios_ListarPorUsuario`.

Una decisión a tomar: **¿se prohíbe desactivar cualquier rol propio, o sólo cuando es el único
activo que me queda?** Lo segundo es más permisivo y suena razonable, pero deja al usuario
quitándose accesos de a poco sin darse cuenta, y hay que calcular "qué me quedaría". El criterio
dice "su propio rol", sin excepciones: **lo simple es prohibirlo siempre**, y es lo mismo que se
decidió en la #33 para el estado propio. Cualquiera de las dos sirve; hay que escribirla.

### c) El mensaje del borrado con la cantidad (criterio 4)

El rechazo ya existe y está bien puesto — `sp_Roles_Eliminar` cuenta los usuarios antes de borrar:

```sql
(SELECT COUNT(*) FROM dbo.RolesXUsuarios WHERE RolID = @RolID);
...
THROW 50104, 'No se puede eliminar: el rol está asignado a uno o más usuarios.', 1;
```

Lo que falta es lo que el criterio pide de verdad: **el número** —`hay {n} usuario(s) con este
rol.`— y **ofrecer desactivarlo**. El procedimiento ya tiene la cuenta en una variable, así que
sumarla al mensaje es armar el texto con `CONCAT` (como ya hace el 50106 con la lista de permisos
que sobran) y ajustar la traducción del servicio para pasar el mensaje del SP tal cual.

Y "ofrecer desactivarlo" es de la pantalla: cuando el borrado falla por esto, el diálogo de
confirmación puede ofrecer la alternativa en vez de un toast que sólo dice que no se pudo.

### Piezas que ya existen y conviene reutilizar

- **`sp_Usuarios_CambiarEstado`** y su endpoint (#24/#33): el molde exacto de lo que hay que hacer
  para roles.
- **`rechazarSobreUnoMismo`** (#33) y `MENSAJE_NO_SOBRE_UNO_MISMO`: el patrón y el lugar donde
  viven estos literales.
- **`esMiRol(rol)`** en la pantalla de roles, ya usado para esconder el borrado del rol propio.
- **`confirmDialog`**, ya usado para eliminar roles: el criterio 2 es otra llamada con su texto.
- **`esMiUnicoRolAdministrador`** y `perderiaLaClave` (#23): no tocarlos. Resuelven un problema
  distinto —los permisos de administración— y siguen siendo necesarios.

---

## 3. Criterios de aceptación

1. Cuando el Administrador edita un rol, el sistema debe precargar nombre, descripción, estado y
   los permisos ya asignados (ROL-02, RF-011).
2. Cuando desactiva un rol, el sistema debe pedir confirmación con
   `'¿Desea desactivar este rol? Los usuarios que lo tengan perderán esos permisos.'` (ROL-03).
3. Cuando un rol queda desactivado, no debe aportar permisos a ningún usuario ni aparecer en el
   desplegable de asignación de roles.
4. Cuando el rol tiene usuarios asignados, el sistema no debe permitir eliminarlo: debe mostrar
   `'No se puede eliminar: hay {n} usuario(s) con este rol.'` y ofrecer desactivarlo (RF-077).
5. Cuando el Administrador intenta desactivar su propio rol, el sistema debe mostrar
   `'No puede desactivar su propio rol.'` y no aplicar el cambio.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Roles_Actualizar`, `sp_Roles_CambiarEstado`,
   `sp_Roles_Eliminar`—, versionados en `sql/procedimientos/roles.sql`; el ORM no debe emitir
   INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) `sp_Roles_CambiarEstado` y su endpoint

Un procedimiento que sólo toque `Estado`, con `THROW 50103` si el rol no existe —el servicio ya lo
traduce al 404 `'El rol no existe.'`— y su endpoint `PATCH /api/roles/:id/estado` con
`@RequierePermiso('roles/desactivar')`.

Lo que **no** hay que hacer: dejar que el estado siga viajando por el `PATCH` general. Si se
mantienen los dos caminos, la regla del criterio 5 hay que ponerla en los dos, y el día que alguien
agregue un tercero se olvida.

### b) La regla del rol propio (criterio 5)

En el servicio, con el usuario de la sesión y sus roles. Decidir §2.b —siempre, o sólo el último— y
escribirlo. El mensaje va a `modules/roles/mensajes.ts`, al lado de los otros literales del módulo,
igual que se hizo con los de usuarios.

Y hay que cubrir **los dos caminos** que dejan un rol sin efecto: el cambio de estado y —si el
`PATCH` general sigue aceptando `activo`— también ése.

### c) El {n} del borrado y la alternativa

El SP arma el mensaje con la cuenta que ya calcula; el servicio pasa el texto del 50104 tal cual
(como ya hace con el 50106). En la pantalla, cuando el borrado falla por esto, ofrecer desactivar
en el mismo lugar donde se dio la noticia.

### d) La confirmación de la desactivación (criterio 2)

`confirmDialog` con el literal completo — es largo y dice algo importante ("los usuarios que lo
tengan perderán esos permisos"), así que va tal cual. **Sólo al desactivar**: activar no necesita
advertencia. Y cancelar no puede cambiar nada.

### e) El modo mock

`rolesLocal` no valida nada de esto. Con la sesión de `taller.sesion` —que la #33 movió a
`services/local/sesionGuardada.ts` justamente para poder leerla desde el mock— se puede replicar la
regla del rol propio y el conteo de usuarios del borrado.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -c $C -o /dev/null -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}'
Q "SELECT r.RolID, r.Nombre, r.Estado,
          (SELECT COUNT(*) FROM RolesXUsuarios WHERE RolID = r.RolID) AS usuarios FROM Roles r"

# criterio 5 — el agujero. HOY esto devuelve 200 y deja a admin sin permisos:
curl -s -b $C -o /dev/null -w "desactivar mi rol (PATCH general): %{http_code}\n" \
  -X PATCH $A/roles/1 -H 'Content-Type: application/json' -d '{"activo":false}'
Q "SELECT Estado FROM Roles WHERE RolID = 1"      # tiene que seguir en 1
curl -s -b $C -o /dev/null -w "sesion después: %{http_code}\n" $A/auth/sesion

# criterio 4: el rol 1 tiene usuarios
curl -s -b $C -X DELETE $A/roles/1

# criterio 3: un rol desactivado no aporta permisos ni aparece para asignar
curl -s -b $C -o /dev/null -X PATCH $A/roles/2/estado -H 'Content-Type: application/json' \
  -d '{"activo":false}'
curl -s -b $C $A/roles | python3 -m json.tool | grep -A1 '"activo": false'
```

Checklist antes de pedir revisión:

- [ ] La API rechaza desactivar **el rol propio** con `'No puede desactivar su propio rol.'`, por el
      endpoint de estado **y** por el `PATCH` general si sigue aceptando `activo`
- [ ] Sobre un rol ajeno, activar y desactivar funcionan
- [ ] Tras desactivar un rol, el usuario que lo tenía **pierde esos permisos** en la petición
      siguiente, y el rol **no aparece** en el desplegable de `/usuarios`
- [ ] La desactivación pide confirmación con el literal completo, y **cancelar no cambia nada**
- [ ] Activar **no** pide esa confirmación
- [ ] Borrar un rol con usuarios → `'No se puede eliminar: hay 2 usuario(s) con este rol.'` con el
      número correcto, y se ofrece desactivarlo
- [ ] Borrar un rol **sin** usuarios sigue funcionando
- [ ] Editar precarga nombre, descripción, estado y permisos, y guardar no pierde permisos
- [ ] La protección de la #23 sigue viva: no puedo dejarme sin las claves de administración
- [ ] `sys.dm_exec_procedure_stats` muestra `sp_Roles_CambiarEstado`
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: los mismos mensajes y las mismas reglas
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] La semilla quedó intacta: `admin/admin123` entra y **conserva sus permisos**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **Probar el criterio 5 con el rol de `admin` puede dejarte sin permisos.** Hoy la API lo
   permite; si pasa, se arregla con `UPDATE Roles SET Estado = 1 WHERE RolID = 1`. Mejor probarlo
   **después** de implementar la protección.
2. **Dos caminos para el mismo cambio.** Si el estado se puede cambiar por el endpoint nuevo y por
   el `PATCH` general, la regla del criterio 5 va en los dos — o se cierra el `PATCH` general para
   `activo`.
3. **El `{n}` sale del SP, que ya lo cuenta.** No hacer una segunda consulta desde la API para
   averiguar lo que el procedimiento ya sabe.
4. **`esMiUnicoRolAdministrador` no es esto.** Resuelve los permisos de administración (#23) y hay
   que dejarlo. El criterio 5 es una regla nueva y distinta.
5. **La confirmación es sólo para desactivar.** Pedirla también al activar molesta y no lo pide el
   criterio.
6. **El literal del criterio 2 es largo y dice algo importante**: va completo, sin acortarlo.
7. **Un rol desactivado tiene que seguir visible en la grilla** —con su tag de Inactivo— y en el
   diálogo del usuario que ya lo tenía (#24). "No aparecer en el desplegable" es para **asignar**,
   no para mostrar.
8. **Los procedimientos se aplican a mano** tras traer el branch (hay uno nuevo).
9. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve
   500 con `app-paths-manifest.json` corrupto:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
10. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba
    el puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
11. **En el PR usar `Closes #36`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos, y el orden que conviene es el mismo que en la #33: **primero la protección del rol
propio** —es el único riesgo real—, después el procedimiento de estado con su endpoint, y al final
la confirmación y el mensaje con el número.

Dos decisiones antes de escribir:

- **¿Prohibir cualquier desactivación del rol propio, o sólo la del último activo?** (§2.b).
- **¿El `PATCH` general sigue aceptando `activo`?** Lo limpio es que no, y que el estado tenga un
  solo camino.

Y la coordinación: **la #35 y la #37 tocan los mismos tres archivos**
(`sql/procedimientos/roles.sql`, `roles.service.ts`, `app/(main)/roles/page.tsx`). Conviene el
orden #35 → #36 → #37, rebasando cada uno sobre `main`. Lo vivimos con la #33 y la #34: el segundo
merge da conflicto en las mismas líneas.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/36-modificar-y-cambiar-estado-rol
# ... trabajo
git add -A && git commit -m "feat(api): impedir desactivar el rol propio y estado de rol por procedimiento (#36)"
git push -u origin feat/36-modificar-y-cambiar-estado-rol
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
