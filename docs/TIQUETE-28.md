# Arranque — #28 Cambiar contraseña propia

> Documento de acción para el tiquete
> [#28 [SEG-03] Cambiar contraseña propia](https://github.com/joseetg05/taller-mecanico/issues/28).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md` y `docs/plantilla-tiquetes.md`.
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `backend`, `seguridad`.

---

## 1. Dónde encaja

```
#25 Guard de la API    #24 Roles N:M    #26 Login con usuario o correo    #27 Cerrar sesión
  ↓
#28 Cambiar contraseña propia    ← este
  ↓
#29 Restablecer contraseña (Administrador)    ← reutiliza el MISMO procedimiento
```

Tercero del ciclo de sesión. A diferencia de la #26 y la #27, **acá casi nada está hecho**: es
el primer tiquete de autoservicio del usuario, y hoy la única forma de cambiar una contraseña es
el PATCH de administración de `/usuarios`.

**Ojo con la #29**: su criterio 6 dice explícitamente
`sp_Usuarios_ActualizarContrasenia (el mismo de #28, no se duplica)`. El procedimiento se crea
acá y tiene que servir para las dos, así que conviene diseñarlo mirando de reojo la #29 (ver §7).

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Pedir actual, nueva y confirmación | **FALTA.** No hay pantalla ni endpoint de autoservicio |
| 2 — `'La contraseña actual es incorrecta.'` | **FALTA.** Nada compara la contraseña actual del usuario logueado |
| 3 — `'Las contraseñas no coinciden.'` / `'La contraseña debe tener al menos 8 caracteres.'` | **FALTA**, y hoy el mínimo del proyecto es **6**, no 8 (ver abajo) |
| 4 — Guardar hash + sal, mensaje de éxito, bitácora sin valores | **A medias.** Hashear y guardar hash+sal ya se sabe hacer; la bitácora es una llamada más |
| 5 — `'No se pudo cambiar la contraseña, intente nuevamente.'` | **FALTA** |
| 6 — `sp_Usuarios_ActualizarContrasenia` | **FALTA.** Hoy la contraseña se cambia con `sp_Usuarios_Actualizar`, que es el de administración |
| 7 — Diseño (PrimeReact) | Libre |

### El mínimo de 8 caracteres choca con lo que ya hay

Hoy el proyecto valida **6**, en los dos lados:

```ts
// apps/api/src/modules/usuarios/dto/crear-usuario.dto.ts
@MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres.' })

// apps/web/app/(main)/usuarios/page.tsx
} else if (formulario.contrasenia && formulario.contrasenia.length < 6) {
    nuevos.contrasenia = 'La contraseña debe tener al menos 6 caracteres.';
```

El criterio 3 pide el mensaje literal con **8**. Hay que decidir y dejarlo escrito:

- **Recomendado**: subir todo el proyecto a 8 y unificar el mensaje. La semilla `admin123` tiene
  exactamente 8, así que no se rompe; y tener dos mínimos distintos según la pantalla es peor que
  el cambio.
- Lo mínimo indispensable: aplicar 8 sólo al cambio propio y dejar el alta en 6. Queda incoherente
  — un administrador podría crear una contraseña que su dueño no puede volver a poner.

### La contraseña actual: hoy no hay forma de leerla

El único punto que devuelve el hash es `buscarPorNombreOCorreoConContrasenia(identificador)`
(#26), que busca **por nombre o correo**, no por id. La sesión da `usuarioId`, no el nombre.

Dos caminos, y conviene elegir uno a conciencia:

- **Reutilizar el SP de la #26**: `obtener(usuarioId)` ya devuelve `usuario`, y `NombreUsuario` es
  único, así que `sp_Usuarios_ObtenerPorNombreOCorreo` con ese valor trae la fila exacta. Sin SPs
  nuevos, pero son dos lecturas.
- **Que el propio `sp_Usuarios_ActualizarContrasenia` valide**: recibe el hash nuevo y verifica
  contra el guardado. **No sirve**: bcrypt compara en la aplicación, no en SQL Server — la base no
  puede saber si la contraseña actual es correcta. Descartado, pero vale dejarlo escrito para que
  nadie lo intente.

### Piezas que ya existen y conviene reutilizar

- **`UsuariosService.hashear()`**: bcrypt con 10 vueltas y el truco de `Usuarios.Sal`
  (`VARBINARY(64) NOT NULL`): bcrypt lleva la sal dentro del hash, así que se guarda el prefijo de
  29 caracteres. Es privado; con el cambio de contraseña pasa a tener dos usos.
- **`BitacorasService.registrar(evento)`** y `sp_Bitacoras_Insertar`: ya se auditan los 403 (#25),
  los ingresos (#26) y las salidas (#27). Este evento es la cuarta acción, sin SQL nuevo.
- **El guard global**: un endpoint **sin** `@RequierePermiso` igual exige sesión válida. Es
  exactamente lo que necesita el autoservicio: no hace falta inventar un permiso de catálogo
  —hoy sólo existen `usuarios/consultar`, `registrar`, `modificar` y `desactivar`— y ninguno de
  ellos debe ser requisito para cambiar la contraseña propia.
- **`SesionesService.cerrarLasDe(usuarioId)`**, que sigue sin usarse. Ver §7.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre 'Cambiar contraseña', el sistema debe pedir contraseña actual,
   contraseña nueva y confirmación de la nueva (SEG-03, RF-003).
2. Cuando la contraseña actual no coincide, el sistema debe mostrar
   `'La contraseña actual es incorrecta.'` y no aplicar el cambio.
3. Cuando la nueva contraseña y su confirmación no coinciden, el sistema debe mostrar
   `'Las contraseñas no coinciden.'`; si tiene menos de 8 caracteres debe mostrar
   `'La contraseña debe tener al menos 8 caracteres.'`
4. Cuando el cambio es válido, el sistema debe guardar el nuevo hash con su sal, mostrar
   `'Contraseña actualizada correctamente.'` y registrar el evento en la bitácora **sin guardar
   ningún valor de contraseña** (RNF-002, AUD-01).
5. Si el cambio falla, el sistema debe mostrar `'No se pudo cambiar la contraseña, intente
   nuevamente.'` y conservar los datos ingresados salvo las contraseñas.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Usuarios_ActualizarContrasenia`—, versionados en
   `sql/procedimientos/usuarios.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) El procedimiento

En `sql/procedimientos/usuarios.sql`:

```sql
sp_Usuarios_ActualizarContrasenia @UsuarioID, @ContraseniaHash, @Sal
```

- Actualiza **sólo** `ContraseniaHash` y `Sal`. Nada más: es lo que lo distingue de
  `sp_Usuarios_Actualizar`, que puede tocar nombre, correo, empleado, roles y estado. Que el
  endpoint de contraseña no pueda cambiar un rol por descuido es justamente el punto.
- Hash y sal viajan **juntos o ninguno**: una sal que no corresponda al hash deja la cuenta
  inutilizable.
- Rechazar el usuario inexistente con el `50202` que ya usa el archivo, para que `ejecutar()` lo
  traduzca al 404 de siempre.
- La base **no valida la contraseña actual**: eso es bcrypt, en la API. El SP recibe el hash ya
  calculado — la contraseña en claro nunca llega a la base, igual que en el alta.
- Conviene resetear `IntentosFallidos` a 0 en el mismo UPDATE: quien acaba de probar que conoce su
  contraseña no tiene por qué arrastrar intentos viejos. Ojo que eso se cruza con la #30, así que
  si se hace hay que decirlo en el PR.

Recordar la trampa 9 de `CONTEXTO-DESARROLLO.md`: el driver tipa los parámetros por su valor, así
que la sal se pasa por una variable (`DECLARE @sal VARBINARY(64) = CONVERT(VARBINARY(64), @N)`)
porque `EXEC` no acepta expresiones como argumento. Acá la sal nunca es nula, pero el patrón es el
mismo que ya usa `actualizar()`.

### b) El endpoint

Va en el módulo **auth**, no en usuarios: es autoservicio, no administración.

```
POST /api/auth/contrasenia    { contraseniaActual, contraseniaNueva }
```

- **Sin `@RequierePermiso`**: el guard ya exige sesión y el usuario sale de la cookie, nunca del
  cuerpo. Aceptar un `usuarioId` del cliente sería dejar que cualquiera cambie la contraseña de
  otro — eso es la #29 y va con permiso.
- Compara `contraseniaActual` con `bcrypt.compare` y responde
  `'La contraseña actual es incorrecta.'` (401 o 400; alcanza con que el mensaje llegue tal cual al
  toast, que es como funciona el contrato de errores del proyecto).
- La confirmación es del formulario: si igual se manda al servidor, validarla también, pero el
  criterio 3 se cumple en el front.

### c) La bitácora, sin valores (criterio 4)

```ts
bitacoras.registrar({ usuarioId, direccionIp: direccionIpDe(peticion), modulo: 'auth',
                      accion: 'Cambio de contraseña', ... })
```

**Nada de contraseñas en `valoresAnteriores` ni `valoresNuevos`** — ni en claro ni hasheadas, ni
en el log del servidor. La descripción alcanza. Y como en la #26 y la #27: si la bitácora falla, el
cambio ya está hecho y la respuesta sigue su curso.

### d) La pantalla

La ruta del issue es *Barra superior > menú del usuario > 'Cambiar contraseña'*, y hoy **no hay
menú de usuario**: `AppTopbar` muestra el nombre con sus roles y, al lado, el botón de cerrar
sesión. Hay que agregar el punto de entrada — un `Menu` de PrimeReact colgado del bloque del
usuario, o directamente un ítem más — y un diálogo con los tres campos (`Password` de PrimeReact,
como ya hace el diálogo de usuarios).

Del criterio 5: al fallar, **el diálogo no se cierra** y se limpian sólo los tres campos de
contraseña. No hay otros datos que conservar, pero el diálogo abierto es la parte visible de ese
criterio.

### e) El modo mock

`services/local/` guarda la contraseña **en claro** (la semilla es `admin123`) y el login del mock
la compara así. El cambio propio tiene que funcionar igual sin `NEXT_PUBLIC_API_URL`: comparar la
actual en claro, guardar la nueva en claro y mostrar los mismos mensajes. Hay que sumar el método
al contrato de `services/` (hoy `UsuariosService` no tiene nada de contraseña propia) para que la
pantalla siga importando desde `services/` y no de `api/` o `local/`.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/cookies.txt

curl -s -c $C -o /dev/null -w "login %{http_code}\n" -X POST $A/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"admin","contrasenia":"admin123"}'

# criterio 2: la actual no coincide
curl -s -b $C -X POST $A/auth/contrasenia -H 'Content-Type: application/json' \
  -d '{"contraseniaActual":"otra","contraseniaNueva":"nuevaClave1"}'

# criterio 3 del lado del servidor: menos de 8
curl -s -b $C -X POST $A/auth/contrasenia -H 'Content-Type: application/json' \
  -d '{"contraseniaActual":"admin123","contraseniaNueva":"corta"}'

# criterio 4: cambio válido, y después entrar con la nueva
curl -s -b $C -o /dev/null -w "cambio %{http_code}\n" -X POST $A/auth/contrasenia \
  -H 'Content-Type: application/json' -d '{"contraseniaActual":"admin123","contraseniaNueva":"nuevaClave1"}'
curl -s -o /dev/null -w "login nueva %{http_code}\n" -X POST $A/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"admin","contrasenia":"nuevaClave1"}'   # 200
curl -s -o /dev/null -w "login vieja %{http_code}\n" -X POST $A/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"admin","contrasenia":"admin123"}'      # 401

# criterio 4: el evento queda, sin ningún valor de contraseña
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P 'Taller_2026!' \
  -C -d tiusr23pl_TallerMecanicoDB -Q \
  "SELECT TOP 5 UsuarioID, DireccionIP, Modulo, Accion, ValoresAnteriores, ValoresNuevos, Descripcion
   FROM Bitacoras ORDER BY BitacoraID DESC"
```

**Dejar la semilla como estaba** al terminar: volver la contraseña de `admin` a `admin123`, o el
resto de las pruebas del proyecto dejan de funcionar.

Checklist antes de pedir revisión:

- [ ] Contraseña actual incorrecta → `'La contraseña actual es incorrecta.'` y la contraseña **no**
      cambia (probar entrando con la vieja después)
- [ ] Nueva y confirmación distintas → `'Las contraseñas no coinciden.'`, sin llamar a la API
- [ ] Nueva de menos de 8 → `'La contraseña debe tener al menos 8 caracteres.'`
- [ ] Cambio válido → `'Contraseña actualizada correctamente.'`, se entra con la nueva y **no** con
      la vieja
- [ ] `Bitacoras` tiene el evento con usuario e IP y **ningún valor de contraseña** en
      `ValoresAnteriores`, `ValoresNuevos` ni `Descripcion`
- [ ] Con el cambio fallando a propósito → `'No se pudo cambiar la contraseña, intente
      nuevamente.'`, el diálogo sigue abierto y los campos de contraseña quedan vacíos
- [ ] `POST /auth/contrasenia` sin sesión → 401
- [ ] El endpoint **no** acepta un `usuarioId` del cliente (nadie cambia la contraseña de otro)
- [ ] `sys.dm_exec_procedure_stats` muestra `sp_Usuarios_ActualizarContrasenia`
- [ ] `sp_Usuarios_Actualizar` sigue funcionando: el alta y la edición de `/usuarios` no se rompen
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: el cambio funciona y los mensajes son los mismos
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **No reutilizar `sp_Usuarios_Actualizar`.** Puede cambiar la contraseña, y por eso mismo es la
   tentación; pero también puede cambiar roles y estado, y el criterio 6 pide un procedimiento
   propio. Uno por operación, como el resto del archivo.
2. **La base no puede validar la contraseña actual**: bcrypt compara en la aplicación. Cualquier
   diseño que espere que el SP verifique la actual está mal desde el arranque.
3. **Ni una contraseña en la bitácora.** Ni en claro, ni hasheada, ni en el log del servidor
   (criterio 4, RNF-002).
4. **El `usuarioId` sale de la cookie, nunca del cuerpo.** Si el endpoint lo acepta del cliente,
   cualquier usuario autenticado cambia la contraseña de cualquier otro.
5. **Hash y sal se escriben juntos.** Una sal que no corresponda al hash deja la cuenta afuera del
   sistema, y la única salida sería la #29.
6. **El mínimo de 6 que ya existe** en el DTO del alta y en el diálogo de `/usuarios`: decidir si
   sube a 8 y hacerlo de una sola pasada.
7. **El mock guarda la contraseña en claro** y la API nunca la devuelve: no hay que ensuciar el
   contrato `Usuario` del front con la contraseña para resolver esto.
8. **Dejar la semilla en `admin123`** cuando terminen las pruebas.
9. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve
   500 con `app-paths-manifest.json` corrupto:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
10. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba
    el puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
11. **Los procedimientos se aplican a mano** tras traer el branch (acá hay uno nuevo).
12. **En el PR usar `Closes #28`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Chico en superficie pero con dos decisiones que conviene tomar **antes** de escribir el SP, porque
después cuestan:

- **El mínimo de caracteres** (6 → 8, en todo el proyecto). Ver §2.
- **Qué pasa con las otras sesiones.** `SesionesService.cerrarLasDe(usuarioId)` existe y no la usa
  nadie. Cambiar la contraseña y dejar abiertas las sesiones viejas es raro: lo razonable es
  cerrar las demás y **mantener la actual**, que es la de quien acaba de probar que conoce su
  contraseña. Los criterios no lo piden, así que si se hace hay que decirlo en el PR.

Y un aviso para no pintar a la #29 en un rincón: su criterio 3 pide **obligar a cambiar la
contraseña en el próximo ingreso**, y `Usuarios` no tiene ninguna columna para eso — las once son
`UsuarioID`, `NombreUsuario`, `Correo`, `ContraseniaHash`, `Sal`, `Estado`, `FechaCreacion`,
`UltimoAcceso`, `IntentosFallidos`, `BloqueadoHasta` y `EmpleadoID`. El DDL lo manda el script y
no lo tocamos nosotros, así que la #29 va a tener que resolverlo con lo que hay. No es problema de
este tiquete, pero **el SP que se cree acá lo van a usar las dos**: dejarlo simple (id, hash, sal)
es lo que menos condiciona.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/28-cambiar-contrasenia-propia
# ... trabajo
git add -A && git commit -m "feat(api): cambiar la contrasenia propia (#28)"
git push -u origin feat/28-cambiar-contrasenia-propia
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
