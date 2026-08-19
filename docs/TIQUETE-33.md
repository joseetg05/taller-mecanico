# Arranque — #33 Modificar y activar o desactivar usuario

> Documento de acción para el tiquete
> [#33 [USR-02/03] Modificar y activar o desactivar usuario](https://github.com/joseetg05/taller-mecanico/issues/33).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y `docs/TIQUETE-32.md`.
> Estimación del tablero: 3 puntos, prioridad alta, labels `frontend`, `backend`, `usuarios`.

---

## 1. Dónde encaja

```
#26 … #31   ciclo de sesión completo     ← mergeados
#32         registrar usuario (USR-01)   ← en revisión
  ↓
#33 Modificar y activar/desactivar (USR-02/03)   ← este
#34 Consultar y buscar (USR-05)
```

Como la #32, **es un tiquete de ajuste**: editar y cambiar el estado existen desde la #147 y la
#24. Pero a diferencia de la #32, acá hay **un agujero de verdad**, no sólo literales: la API
permite que un administrador se desactive o se borre a sí mismo (§2.b).

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Precargar todo menos la contraseña; vacía conserva la actual | **Hecho.** `abrirEdicion` carga campo por campo y deja la contraseña vacía; `sp_Usuarios_Actualizar` conserva el hash cuando no viaja |
| 2 — Confirmar con `'¿Desea cambiar el estado de este usuario?'` | **FALTA.** Hoy el botón cambia el estado **sin preguntar** |
| 2 — Aplicar por `PATCH /api/usuarios/:id` | **A discutir.** Hoy va por `PATCH /api/usuarios/:id/estado` (§2.a) |
| 3 — Desactivado no puede entrar y su sesión muere en la petición siguiente | **Hecho** en la #25 y la #26 |
| 4 — `'No puede desactivar ni eliminar su propio usuario.'` | **FALTA, y es el agujero del tiquete** (§2.b) |
| 5 — `'No se pudo actualizar el usuario, intente nuevamente.'` | **FALTA.** La #32 dejó el literal del **alta**; la edición necesita el suyo (§2.c) |
| 6 — `sp_Usuarios_Actualizar`, `sp_Usuarios_CambiarEstado` | **Hechos** desde la #24; la #32 le sumó a `Actualizar` la validación del correo |
| 7 — Diseño (PrimeReact) | Ya construido |

### a) La ruta del cambio de estado

El criterio 2 dice `PATCH /api/usuarios/:id` y hoy el cambio de estado va por un endpoint propio:

```
PATCH /api/usuarios/:id/estado    -> sp_Usuarios_CambiarEstado    (permiso usuarios/desactivar)
PATCH /api/usuarios/:id           -> sp_Usuarios_Actualizar        (permiso usuarios/modificar)
```

Eso **no es un descuido**: está así porque `sp_Usuarios_CambiarEstado` sólo puede tocar `Estado`, y
el criterio 6 de este mismo tiquete lo nombra. Si el estado se cambiara por el PATCH general, el
endpoint de desactivar podría además cambiar roles o contraseña por descuido, y haría falta el
permiso `usuarios/modificar` en vez de `usuarios/desactivar`.

**Recomendación: dejar el endpoint propio y escribirlo en el PR**, explicando que el criterio 6
—que nombra el procedimiento— es el que manda. Si se decide seguir el criterio 2 al pie de la
letra, hay que resolver qué pasa con el permiso y con el alcance del SP.

### b) El agujero: uno mismo

El criterio 4 pide un mensaje que **hoy no puede aparecer nunca**, porque la UI esconde los
botones sobre la propia fila:

```tsx
{!soloLectura && !esUnoMismo(usuario) && ( … desactivar … restablecer … eliminar … )}
```

Y del lado de la API **no hay ninguna protección**: ni `cambiarEstado` ni `eliminar` saben quién
está pidiendo la operación —el controlador no les pasa el usuario de la sesión—, así que un
`PATCH /api/usuarios/<mi-id>/estado` con `{"activo": false}` o un `DELETE` sobre uno mismo
**se ejecutan**. Con la sesión ya abierta, el efecto es inmediato: la petición siguiente responde
401 porque `sp_Permisos_ListarPorUsuario` filtra por `Usuarios.Estado`, y si era el único
administrador activo **nadie puede volver a entrar a repartir accesos**.

Esconder el botón es UX; la regla la tiene que imponer la API, igual que se hizo en la #29 con el
restablecimiento sobre uno mismo:

```ts
if (id === administradorId) {
    throw new BadRequestException('Para cambiar tu propia contraseña usá "Cambiar contraseña".');
}
```

Ese es el patrón a copiar, con el literal del criterio 4 y en los **dos** endpoints.

### c) El literal del criterio 5

La #32 centralizó los mensajes y dejó
`MENSAJE_GUARDADO_FALLIDO = 'No se pudo guardar el usuario, intente nuevamente.'`, que es el del
**alta**. El criterio 5 de este tiquete pide otro texto para la **edición**:
`'No se pudo actualizar el usuario, intente nuevamente.'`

El diálogo es el mismo para las dos operaciones, así que el mensaje se elige según `editando`. Y
el patrón `detalleDelFallo` de la #32 ya está ahí: sólo hay que pasarle cuál es el literal de
respaldo.

**Ojo con la segunda mitad del criterio**: *"mantener los valores originales en pantalla"*. Hoy,
al fallar, el diálogo queda abierto **con lo editado** — que es lo que la #32 pidió explícitamente
para el alta ("conservar los datos ingresados"). Los dos criterios dicen cosas distintas, así que
hay que decidir:

- **Recomendado**: conservar lo editado también en la edición. Descartar lo que la persona acaba
  de escribir porque el servidor falló es hostil, y "los valores originales" siguen estando en la
  grilla de atrás.
- Si se toma el criterio literalmente, hay que recargar el formulario desde `editando` en el
  `catch` — y dejar dicho que un fallo de red borra el trabajo.

### Piezas que ya existen y conviene reutilizar

- **`esUnoMismo(usuario)`** en la pantalla, y `@UsuarioActual()` en la API: las dos mitades del
  criterio 4 ya tienen con qué.
- **`confirmDialog`**, ya usado para eliminar (#24) y para restablecer (#29): el criterio 2 es una
  llamada más con otro texto.
- **`detalleDelFallo`** y `data/usuarios.ts` (#32): donde van el literal nuevo y la lógica de qué
  mostrar.
- **`SesionesService.cerrarLasDe(usuarioId)`** (#28/#29). El criterio 3 ya se cumple sin esto —el
  guard mata la sesión en la petición siguiente—, pero cerrarla al desactivar es más prolijo y es
  una línea. Decisión opcional, y si se hace hay que decirlo.

---

## 3. Criterios de aceptación

1. Cuando el Administrador edita un usuario, el sistema debe precargar todos sus datos excepto la
   contraseña, que se deja vacía; dejarla vacía debe conservar la actual (USR-02, RF-008).
2. Cuando cambia el estado de un usuario, el sistema debe pedir confirmación con
   `'¿Desea cambiar el estado de este usuario?'` y aplicar el cambio mediante
   `PATCH /api/usuarios/:id` (USR-03).
3. Cuando un usuario queda desactivado, el sistema no debe permitirle iniciar sesión y debe cerrar
   su sesión activa en la siguiente petición (regla de negocio 13).
4. Cuando el Administrador intenta desactivarse o eliminarse a sí mismo, el sistema debe mostrar
   `'No puede desactivar ni eliminar su propio usuario.'` y no aplicar el cambio.
5. Si la actualización falla, el sistema debe mostrar
   `'No se pudo actualizar el usuario, intente nuevamente.'` y mantener los valores originales en
   pantalla.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Usuarios_Actualizar`,
   `sp_Usuarios_CambiarEstado`—, versionados en `sql/procedimientos/usuarios.sql`; el ORM no debe
   emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) La API: no dejar que nadie se saque a sí mismo

`cambiarEstado` y `eliminar` reciben el id del usuario de la sesión —`@UsuarioActual()`, como ya
hace el restablecimiento de la #29— y rechazan la operación sobre uno mismo con el literal del
criterio 4.

Un matiz que conviene resolver: **¿se prohíbe sólo desactivarse, o cualquier cambio de estado
sobre uno mismo?** *Activarse* a uno mismo es imposible en la práctica (con la cuenta desactivada
no hay sesión), así que lo simple y honesto es rechazar **cualquier** cambio de estado propio y
el borrado propio. Un mensaje, dos endpoints.

No hace falta tocar los procedimientos: es una regla de quién pide la operación, no de los datos.

### b) La confirmación (criterio 2)

`confirmDialog` con el texto literal, igual que el borrado y el restablecimiento. Dos detalles que
se olvidan:

- **Cancelar no debe cambiar nada** — es la mitad del criterio que nadie prueba.
- El mensaje es el mismo para activar y para desactivar: el criterio pide un literal, no dos.

### c) El literal de la edición (criterio 5)

El de §2.c, elegido según `editando`, con `detalleDelFallo` de la #32.

### d) El modo mock

`usuariosLocal.cambiarEstado` delega en `actualizar`, y `eliminar` borra sin preguntar quién pide.
El mock no tiene sesión de servidor, pero **sí sabe quién está logueado** (`taller.sesion`), así
que puede replicar la regla del criterio 4. Si no, el flujo se prueba distinto en el modo en el
que se desarrolla la pantalla (trampa 4 del contexto).

### e) Lo que **no** hay que tocar

- Los dos procedimientos: ya cumplen el criterio 6, y `sp_Usuarios_Actualizar` acaba de cambiar en
  la #32 (validación del correo). No reescribirlo.
- La precarga del formulario: cumple el criterio 1, y la trampa 3 del contexto —no esparcir la
  entidad— está resuelta ahí. Mirar antes de "mejorar".

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -c $C -o /dev/null -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}'

# criterio 4 — el agujero. HOY esto devuelve 200 y deja a admin afuera:
curl -s -b $C -o /dev/null -w "desactivarme: %{http_code}\n" -X PATCH $A/usuarios/1/estado \
  -H 'Content-Type: application/json' -d '{"activo":false}'
Q "SELECT Estado FROM Usuarios WHERE UsuarioID = 1"     # tiene que seguir en 1
curl -s -b $C -o /dev/null -w "borrarme:     %{http_code}\n" -X DELETE $A/usuarios/1

# criterio 1: la contraseña vacía conserva la actual
Q "SELECT LEFT(ContraseniaHash,15) FROM Usuarios WHERE UsuarioID = <id de prueba>"
curl -s -b $C -X PATCH $A/usuarios/<id>  -H 'Content-Type: application/json' \
  -d '{"correo":"otro@taller.local"}'
Q "SELECT LEFT(ContraseniaHash,15) FROM Usuarios WHERE UsuarioID = <id de prueba>"   # igual

# criterio 3: con la sesión abierta, desactivar corta en la petición siguiente
curl -s -c /tmp/victima.txt -o /dev/null -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"<usuario de prueba>","contrasenia":"<su clave>"}'
curl -s -b /tmp/victima.txt -o /dev/null -w "antes:   %{http_code}\n" $A/auth/sesion   # 200
curl -s -b $C -o /dev/null -X PATCH $A/usuarios/<id>/estado -H 'Content-Type: application/json' \
  -d '{"activo":false}'
curl -s -b /tmp/victima.txt -o /dev/null -w "después: %{http_code}\n" $A/auth/sesion   # 401
```

Checklist antes de pedir revisión:

- [ ] La API rechaza **desactivarse** a uno mismo con `'No puede desactivar ni eliminar su propio
      usuario.'`, y el estado no cambia
- [ ] La API rechaza **borrarse** a uno mismo con el mismo mensaje
- [ ] Sobre **otro** usuario, desactivar y eliminar siguen funcionando
- [ ] El cambio de estado pide confirmación con el literal del criterio 2, y **cancelar no cambia
      nada**
- [ ] Editar sin tocar la contraseña **conserva el hash** (comparar el prefijo antes y después)
- [ ] Editar con contraseña nueva la cambia, y desbloquea la cuenta (#30)
- [ ] Un usuario desactivado no puede entrar, y su sesión abierta muere en la petición siguiente
- [ ] Con la actualización fallando (5xx) → `'No se pudo actualizar el usuario, intente
      nuevamente.'`, no el texto interno del servidor, y **el alta sigue mostrando su propio
      literal** (#32)
- [ ] La edición no rompe lo que trajeron los tiquetes anteriores: correo repetido → 409 (#32),
      roles inactivos → 400, nombre repetido → 409
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: los mismos mensajes, incluida la regla de uno mismo
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] La semilla quedó intacta (`admin/admin123` entra y **sigue activo**) y el usuario de prueba,
      borrado
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **Probar el criterio 4 con `admin` puede dejarte afuera del sistema.** Hoy la API deja
   desactivarse; si pasa, se arregla con
   `UPDATE Usuarios SET Estado = 1 WHERE UsuarioID = 1` — pero mejor probarlo **después** de
   implementar la protección, o con un segundo administrador.
2. **Esconder el botón no es cumplir el criterio.** El mensaje tiene que existir y la API tiene que
   rechazar; si no, un `curl` se saltea la regla.
3. **La contraseña vacía conserva la actual.** Verificarlo comparando el hash, no confiando en que
   "el login sigue funcionando" — que también funcionaría si se hubiera rehasheado la misma clave.
4. **El literal del criterio 5 es distinto al de la #32** (`actualizar` vs `guardar`). Son dos
   mensajes, no uno.
5. **"Mantener los valores originales" choca con "conservar los datos ingresados" de la #32.**
   Decidir y escribirlo (§2.c).
6. **No reescribir `sp_Usuarios_Actualizar`**: la #32 le agregó la validación del correo y una
   reescritura la perdería.
7. **El endpoint de estado es propio a propósito** (§2.a). Si se lo pasa al PATCH general, hay que
   resolver permiso y alcance.
8. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve
   500 con `app-paths-manifest.json` corrupto:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
9. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba
   el puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
10. **En el PR usar `Closes #33`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos bien puestos, y el orden importa: **primero la protección de la API** (es el único
riesgo real del tiquete), después la confirmación y los literales.

Dos decisiones para tomar antes de escribir:

- **Qué se conserva en pantalla cuando la actualización falla** (§2.c).
- **Si el cambio de estado sigue teniendo endpoint propio** (§2.a). Recomendado: sí, y explicado
  en el PR.

Y una nota de coherencia: la #29 ya rechaza el restablecimiento sobre uno mismo con un mensaje
propio (`'Para cambiar tu propia contraseña usá "Cambiar contraseña".'`). Con este tiquete van a
existir **dos** reglas de "no sobre uno mismo" con mensajes distintos, y está bien: una manda a la
alternativa que sí existe, la otra prohíbe. Vale que queden juntas en `mensajes.ts` para que se
lean como una familia.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/33-modificar-y-cambiar-estado
# ... trabajo
git add -A && git commit -m "feat(api): impedir desactivarse a uno mismo y mensajes de la edicion (#33)"
git push -u origin feat/33-modificar-y-cambiar-estado
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
