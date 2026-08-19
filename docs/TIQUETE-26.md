# Arranque — #26 Iniciar sesión con usuario o correo

> Documento de acción para el tiquete
> [#26 [SEG-01] Iniciar sesión con usuario o correo](https://github.com/joseetg05/taller-mecanico/issues/26).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md` y `docs/plantilla-tiquetes.md`.

---

## 1. Dónde encaja

La cadena de permisos quedó cerrada:

```
#22 Catálogo de permisos    #23 Permisos por rol
#25 Guard de la API         #24 Roles N:M por usuario     ← todos mergeados
  ↓
#26 Iniciar sesión con usuario o correo    ← este
```

Es el primero de los tiquetes de **ciclo de sesión** (#26 a #31). Es chico comparado con los
anteriores: la mayor parte del login ya existe desde #25, y este tiquete completa lo que falta.

---

## 2. Punto de partida: qué ya está hecho

Conviene medirlo antes de estimar, porque **cuatro de los siete criterios ya se cumplen**.

| Criterio | Estado |
|---|---|
| 2 — `'Ingresá usuario y contraseña.'` | **Hecho.** Está en `login/page.tsx`, y no llama a la API |
| 3 — `'Usuario o contraseña incorrectos.'` | **Hecho.** Mismo mensaje para usuario inexistente y clave mala |
| 4 — `'El usuario está inactivo. Contactá a un administrador.'` | **Hecho** |
| 5 — Abrir la sesión | **Hecho** en #25 (cookie `httpOnly`) |
| 1 — Entrar con **correo** | **FALTA.** Hoy la búsqueda es sólo por nombre de usuario |
| 5 — Registrar el acceso en la bitácora | **FALTA** |
| 5 — Redirigir al panel **según el rol** | **FALTA.** Hoy siempre va a `/` |
| 6 — `sp_Usuarios_ObtenerPorNombreOCorreo` | **FALTA.** Hoy es un `createQueryBuilder` del ORM |

### El detalle del criterio 1

```ts
// usuarios.service.ts — buscarPorNombreConContrasenia
.where('LOWER(usuario.usuario) = LOWER(:nombre)', { nombre: nombreUsuario.trim() })
```

Sólo mira `NombreUsuario`. Escribir el correo en el campo de login devuelve
`'Usuario o contraseña incorrectos.'` aunque la cuenta exista.

### Piezas que ya existen y conviene reutilizar

- **`sp_Usuarios_RegistrarAcceso`** ya está creado (vino con #24) y `usuariosService` ya lo
  invoca en un método propio. **Nadie lo llama todavía desde el login.** Engancharlo es
  prácticamente todo el trabajo del criterio 5 en su parte de "último acceso" — y adelanta #31.
- **`BitacorasService.registrar(evento)`** ya existe (vino con #25) y se usa en el guard para los
  403. Registrar el acceso exitoso es una llamada más, sin escribir SQL nuevo.
- **`sp_Bitacoras_Insertar`** ya existe.

---

## 3. Criterios de aceptación

1. Cuando el usuario ingresa nombre de usuario **o** correo electrónico junto con su contraseña,
   el sistema debe autenticarlo contra `POST /api/auth/login`; hoy solo se acepta el nombre de
   usuario (SEG-01, RF-001).
2. Cuando deja vacío el usuario o la contraseña, el sistema debe mostrar
   `'Ingresá usuario y contraseña.'` y no llamar a la API.
3. Cuando las credenciales son incorrectas, el sistema debe mostrar
   `'Usuario o contraseña incorrectos.'` sin indicar cuál de los dos falló, para no revelar qué
   cuentas existen.
4. Cuando el usuario está desactivado, el sistema debe mostrar
   `'El usuario está inactivo. Contactá a un administrador.'` y no iniciar sesión
   (RF-008, regla de negocio 13).
5. Cuando la autenticación es exitosa, el sistema debe abrir la sesión, registrar el acceso en la
   bitácora y redirigir al panel principal correspondiente al rol.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Usuarios_ObtenerPorNombreOCorreo`—, versionados
   en `sql/procedimientos/usuarios.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact).

---

## 4. Lo que hay que construir

### a) El procedimiento

En `sql/procedimientos/usuarios.sql`:

```sql
sp_Usuarios_ObtenerPorNombreOCorreo @Identificador
```

- Busca por `NombreUsuario` **o** `Correo`, sin distinguir mayúsculas.
- Devuelve el hash y la sal: es el único punto del sistema que necesita esas columnas, igual que
  hoy hace `buscarPorNombreConContrasenia` con `addSelect`.
- **No filtra por `Estado`**: el usuario inactivo tiene que encontrarse para poder devolver el
  mensaje del criterio 4. Si el SP lo escondiera, el login diría "credenciales incorrectas" y se
  perdería ese criterio.
- `Correo` admite nulos y **no tiene restricción de unicidad** (eso es #17, de la otra persona).
  Si dos cuentas comparten correo, el SP devolvería dos filas: conviene decidir qué hacer —
  lo más seguro es **rechazar el login por ambigüedad** en vez de elegir una al azar.

### b) Enganchar la búsqueda

`buscarPorNombreConContrasenia` pasa a ejecutar el SP. Ojo: hoy trae `empleado` y `roles` con
`leftJoinAndSelect`; el SP devuelve sólo la fila de `Usuarios`, así que los roles se resuelven
aparte con `sp_RolesXUsuarios_ListarPorUsuario`, que ya existe.

### c) El registro del acceso (criterio 5)

Dos cosas distintas que conviene no confundir:

- **Bitácora**: `bitacoras.registrar({ usuarioId, modulo: 'auth', accion: 'Inicio de sesión', ... })`
  con IP, igual que hace el guard con los 403.
- **Último acceso**: llamar a `sp_Usuarios_RegistrarAcceso`, que ya existe y nadie usa.
  Con eso #31 queda prácticamente hecho.

Si el registro falla, **el login debe completarse igual**: es información de seguimiento y no
puede dejar a nadie afuera del sistema.

### d) El panel según el rol (criterio 5)

Hoy el login siempre redirige a `/`. El criterio pide "el panel principal correspondiente al rol".

Con permisos por módulo, la regla natural es: **redirigir a la primera pantalla que el usuario
pueda ver**, en el orden del menú. Si tiene `inicio/consultar` va a `/`; si no, a la primera de
`/usuarios`, `/roles`, `/permisos` que le corresponda; y si no puede ver ninguna, a
`/auth/access` con el mensaje correspondiente.

Ese último caso hoy no está contemplado y es real: un rol sin `inicio/consultar` entra a `/` y la
guarda lo rebota.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api

# criterio 1: las dos formas deben funcionar
curl -s -o /dev/null -w "%{http_code}\n" -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}'              # 200
curl -s -o /dev/null -w "%{http_code}\n" -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin@taller.local","contrasenia":"admin123"}' # 200  <- hoy da 401

# criterio 3: el mensaje no debe distinguir
curl -s -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"noexiste","contrasenia":"loquesea"}'
```

Checklist antes de pedir revisión:

- [ ] Login con **nombre de usuario** y con **correo**, ambos con y sin mayúsculas
- [ ] Usuario inexistente y contraseña incorrecta devuelven **el mismo** mensaje
- [ ] Usuario desactivado devuelve el mensaje del criterio 4, no el genérico
- [ ] Tras un login exitoso hay una fila nueva en `Bitacoras` con la IP
- [ ] Tras un login exitoso, `Usuarios.UltimoAcceso` quedó actualizado
- [ ] Un login fallido **no** actualiza el último acceso
- [ ] Un usuario sin `inicio/consultar` aterriza en una pantalla que sí puede ver, no en un rebote
- [ ] `sys.dm_exec_procedure_stats` muestra `sp_Usuarios_ObtenerPorNombreOCorreo`
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps
- [ ] Modo mock funcionando sin `NEXT_PUBLIC_API_URL`, aceptando también el correo

---

## 6. Trampas

1. **El SP no debe filtrar por `Estado`**, o se pierde el criterio 4.
2. **`Correo` no es único todavía** (#17): decidir qué hacer ante duplicados y dejarlo escrito.
3. **El fallo al registrar en bitácora no puede tumbar el login.**
4. **El mock también acepta correo**: `services/local/` compara sólo el nombre de usuario.
5. **No corras `npm run build` con el dev server levantado**: rompe `.next`.
6. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado, se corre al 3001 y le roba
   el puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
7. **Los procedimientos se aplican a mano** tras traer el branch.
8. **En el PR usar `Closes #26`**, en inglés.

---

## 7. Alcance sugerido

El tiquete es chico y toca las mismas piezas que **#31 (último acceso)**, que quedaría hecho de
paso al enganchar `sp_Usuarios_RegistrarAcceso`. Vale la pena confirmarlo antes de arrancar: si
se hace, conviene decirlo en el PR y cerrar los dos.

**#30 (bloqueo por intentos fallidos)** también vive en el mismo método de login y usa las
columnas `IntentosFallidos` y `BloqueadoHasta`, que ya existen en el schema. Es un tiquete aparte,
pero si se van a tocar las mismas líneas dos veces, quizá convenga juntarlos.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/26-login-usuario-o-correo
# ... trabajo
git add -A && git commit -m "feat(api): permitir iniciar sesion con usuario o correo (#26)"
git push -u origin feat/26-login-usuario-o-correo
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
En commits y PRs **no se menciona la herramienta de IA**.
