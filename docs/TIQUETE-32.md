# Arranque — #32 Registrar usuario

> Documento de acción para el tiquete
> [#32 [USR-01] Registrar usuario](https://github.com/joseetg05/taller-mecanico/issues/32).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y `docs/TIQUETE-26.md`.
> Estimación del tablero: 3 puntos, prioridad alta, labels `frontend`, `backend`, `usuarios`.

---

## 1. Dónde encaja

```
Fase 1 — Seguridad y accesos
#22 #23 #24 #25   permisos y guard
#26 … #31         ciclo de sesión completo    ← todos mergeados
  ↓
#32 Registrar usuario    ← este
```

**Es un tiquete de ajuste, no de construcción.** El alta de usuarios existe y funciona desde la #147
y la #24: hay diálogo, endpoint, procedimiento y hash con sal. Lo que este tiquete trae son
**mensajes literales que hoy dicen otra cosa** y **dos validaciones que faltan**.

Conviene leerlo con esa expectativa: si se aborda como "hacer el alta", se reescribe algo que ya
anda; si se aborda como "cerrar las diferencias", son unas pocas horas.

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Pedir usuario, correo, contraseña, empleado, roles y estado | **Hecho**, salvo el detalle de **empleados activos** (§2.a) |
| 1 — El empleado es obligatorio | **Hecho.** `Usuarios.EmpleadoID` es `NOT NULL` y se valida en el front, en el DTO y en el SP |
| 2 — `'Debe completar los campos obligatorios.'` | **A medias.** El SP ya devuelve ese literal (error 50204); el front muestra mensajes por campo (§2.b) |
| 3 — `'El usuario o correo ya está registrado.'` | **FALTA.** Hoy dice `'Ya existe un usuario con ese nombre.'` y **el correo duplicado no se valida en ningún lado** (§2.c) |
| 4 — `POST /api/usuarios`, hash con sal, `'Usuario creado correctamente.'` | **A medias.** El endpoint y el hash están; el toast dice `'Usuario creado'` con el nombre como detalle |
| 5 — `'No se pudo guardar el usuario, intente nuevamente.'` conservando los datos | **A medias.** El diálogo ya no se cierra al fallar, pero el mensaje es el que venga del servidor (§2.d) |
| 6 — `sp_Usuarios_Insertar` | **Hecho** desde la #24. Habrá que **modificarlo** si se valida el correo (§4.a) |
| 7 — Diseño (PrimeReact) | Ya construido |

### a) "Desplegable de empleados activos"

El concepto existe: la columna es **`Empleados.EstadoLaboral`** (`BIT NOT NULL`), que la entidad mapea
como `activo`. Pero **nadie filtra**:

```ts
// apps/api/src/modules/empleados/empleados.service.ts
listar(): Promise<Empleado[]> {
    return this.empleados.find({ order: { nombre: 'ASC' } });   // trae todos
}
```

```tsx
// el diálogo de /usuarios
<Dropdown inputId="empleado" options={empleados} ... />          // sin filtrar
```

Y acá está la trampa: **filtrar a secas rompe la edición**. Si un empleado deja el taller
(`EstadoLaboral = 0`) y su usuario se edita, el `Dropdown` no tendría su opción y el campo aparecería
vacío — el mismo problema que ya se resolvió con los roles, que agrega los ya asignados aunque estén
inactivos:

```ts
const rolesDisponibles = (() => {
    const activos = roles.filter((rol) => rol.activo);
    const yaAsignados = roles.filter((rol) => !rol.activo && formulario.rolesIds.includes(rol.id));
    return [...activos, ...yaAsignados].sort(...);
})();
```

Hay que hacer lo mismo con empleados. Y decidir **dónde** filtrar: en la API el endpoint es
`GET /api/empleados` y lo consume sólo esta pantalla, así que filtrar en el front deja el endpoint
reutilizable y no rompe nada; filtrar en la API obliga a exponer el inactivo de alguna forma para la
edición.

> Hoy en la base hay **un solo empleado y está activo**, así que este criterio **no se puede probar
> sin crear un empleado inactivo**. No hay pantalla de empleados todavía: se hace con un `UPDATE`
> directo, y conviene dejarlo dicho en el PR para que quien revise pueda repetirlo.

### b) El mensaje único vs. los mensajes por campo

El criterio 2 pide un literal: `'Debe completar los campos obligatorios.'` Hoy el diálogo dice, campo
por campo, `'El usuario es obligatorio.'`, `'Seleccioná un empleado.'`, `'La contraseña es
obligatoria.'`, `'El correo es obligatorio.'`…

Los mensajes por campo son mejor experiencia y ya funcionan; el literal es lo que pide el criterio.
Lo razonable es **las dos cosas**: conservar la marca por campo y mostrar el literal como resumen del
diálogo (un `Message` arriba, como hace el login). Así el criterio se cumple sin empeorar la
pantalla. Lo que **no** conviene es reemplazar los específicos por el genérico.

La API ya está alineada: `sp_Usuarios_Insertar` lanza `50204` con ese texto exacto y el servicio lo
traduce a `400`.

### c) El correo duplicado no se valida — y esto toca la #26

Verificado: ni el front, ni el DTO, ni `sp_Usuarios_Insertar` miran si el correo ya existe. El SP sólo
comprueba el nombre:

```sql
IF EXISTS (SELECT 1 FROM dbo.Usuarios WHERE LOWER(NombreUsuario) = LOWER(@NombreUsuario))
    THROW 50203, 'Ya existe un usuario con ese nombre.', 1;
```

El criterio 3 pide un mensaje que habla de los dos, así que hay que agregar la validación del correo.
**Y esto se conecta con la #26**: ahí el login acepta entrar con el correo y, como `Correo` **no tiene
restricción de unicidad en el DDL** (eso es la #17, de la otra persona), se resolvió **rechazar el
ingreso por ambigüedad** cuando dos cuentas comparten correo.

Validar en el alta **reduce** ese caso pero no lo elimina:

- los duplicados que ya existan en la base siguen ahí (hoy no hay ninguno, lo verifiqué);
- **el PATCH de edición no valida el correo**, así que se puede crear un duplicado editando.

Decisión a tomar y dejar escrita: si se valida en el alta, **validar también en
`sp_Usuarios_Actualizar`**, o el agujero queda abierto por el otro lado y la #26 seguirá teniendo que
rechazar por ambigüedad para siempre.

### d) El criterio 5 y el error del servidor

Hoy el `catch` del diálogo hace:

```ts
const detalle = error instanceof ErrorDeNegocio ? error.message : 'Ocurrió un error inesperado.';
```

Y `pedir()` lanza `ErrorHttp extends ErrorDeNegocio` para **cualquier** código, así que un 5xx
muestra el texto interno del servidor en vez del literal del criterio 5. **Es exactamente el defecto
que se corrigió en la #28**, y ahí quedó el patrón para copiar:

```ts
function detalleDelFallo(excepcion: unknown): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : MENSAJE_GUARDADO_FALLIDO;
    }
    return excepcion instanceof ErrorDeNegocio ? excepcion.message : MENSAJE_GUARDADO_FALLIDO;
}
```

La otra mitad del criterio —conservar los datos ingresados— ya se cumple: el diálogo no se cierra en
el `catch`. Vale confirmarlo y no romperlo.

### Piezas que ya existen y conviene reutilizar

- **`sp_Usuarios_Insertar`** (#24): crea el usuario y asigna sus roles en una transacción, valida
  empleado y roles, y devuelve la fila. Sólo hay que sumarle el chequeo del correo.
- **`UsuariosService.hashear()`**: bcrypt con 10 vueltas y el prefijo de 29 caracteres en
  `Usuarios.Sal`, que es `NOT NULL` (criterio 4, RNF-002).
- **`data/contrasenia.ts`** y `common/contrasenia.ts` (#28): el mínimo de 8 compartido entre front y
  API. Los literales nuevos de este tiquete conviene ponerlos junto a los que ya están ahí.
- **El permiso `usuarios/registrar`**, que ya protege el `POST`. El criterio no lo menciona, pero
  existe y no hay que tocarlo.

---

## 3. Criterios de aceptación

1. Cuando el Administrador abre el diálogo de alta, el sistema debe pedir nombre de usuario, correo,
   contraseña, empleado asociado (desplegable de empleados activos), roles y estado; el empleado es
   obligatorio porque `Usuarios.EmpleadoID` no admite nulos (USR-01, RF-008).
2. Cuando intenta guardar con nombre de usuario, contraseña o empleado vacíos, el sistema debe
   mostrar `'Debe completar los campos obligatorios.'` y no guardar.
3. Cuando el nombre de usuario o el correo ya existen, el sistema debe mostrar
   `'El usuario o correo ya está registrado.'` y no guardar.
4. Cuando guarda con datos válidos, el sistema debe persistir el usuario mediante
   `POST /api/usuarios` almacenando la contraseña como hash con sal, y mostrar
   `'Usuario creado correctamente.'` (RNF-002).
5. Si el guardado falla, el sistema debe mostrar `'No se pudo guardar el usuario, intente
   nuevamente.'` y conservar los datos ingresados.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Usuarios_Insertar`—, versionados en
   `sql/procedimientos/usuarios.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) El procedimiento: validar el correo

En `sp_Usuarios_Insertar`, junto al chequeo del nombre:

- rechazar cuando el correo ya exista, sin distinguir mayúsculas y **ignorando los nulos**
  (`Correo` admite `NULL`, y dos cuentas sin correo no son un duplicado);
- unificar el mensaje de los dos casos en `'El usuario o correo ya está registrado.'`, que es lo que
  pide el criterio 3. El código de error `50203` ya está tomado por "ya existe un usuario con ese
  nombre": lo más limpio es reutilizarlo con el texto nuevo y ajustar la traducción del servicio, o
  agregar uno propio para el correo — cualquiera de las dos, pero decidida y anotada en el archivo,
  donde ya hay una lista de códigos.
- Si se decide cerrar el agujero de §2.c, el mismo chequeo va en `sp_Usuarios_Actualizar`,
  excluyendo al propio usuario (`UsuarioID <> @UsuarioID`), igual que ya hace con el nombre.

**Los procedimientos se aplican a mano** tras traer el branch.

### b) El front

- **Empleados activos** en el `Dropdown`, con los ya asignados incluidos para no romper la edición
  (§2.a).
- **Los tres literales** (criterios 2, 4 y 5) junto a los de `data/contrasenia.ts`, para que no queden
  sueltos en el JSX.
- **El resumen del criterio 2** arriba del diálogo, conservando los mensajes por campo.
- **`detalleDelFallo`** para el criterio 5, con el patrón de la #28.

### c) El modo mock

`usuariosLocal.crear` valida el nombre duplicado y los roles, pero **no el correo**. Tiene que
rechazar con el mismo mensaje, o el flujo se prueba distinto en el modo en el que se desarrolla la
pantalla (trampa 4 del contexto). El mock de empleados tampoco filtra por `activo`.

### d) Lo que **no** hay que tocar

- El endpoint, el permiso y el hash: ya cumplen el criterio 4.
- La contraseña mínima de 8 (#28): este tiquete no la cambia, y el criterio 2 sólo habla de vacíos.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -c $C -o /dev/null -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}'

# criterio 4: alta válida, y la contraseña guardada como hash con sal
curl -s -b $C -X POST $A/usuarios -H 'Content-Type: application/json' \
  -d '{"usuario":"qa32","correo":"qa32@taller.local","contrasenia":"qaClave321","empleadoId":1,"rolesIds":[1]}'
Q "SELECT LEFT(ContraseniaHash,7) AS hash, DATALENGTH(Sal) AS bytesDeSal FROM Usuarios WHERE NombreUsuario='qa32'"

# criterio 3: nombre repetido, y correo repetido con otro nombre
curl -s -b $C -X POST $A/usuarios -H 'Content-Type: application/json' \
  -d '{"usuario":"qa32","correo":"otro@taller.local","contrasenia":"qaClave321","empleadoId":1,"rolesIds":[1]}'
curl -s -b $C -X POST $A/usuarios -H 'Content-Type: application/json' \
  -d '{"usuario":"qa32bis","correo":"QA32@taller.local","contrasenia":"qaClave321","empleadoId":1,"rolesIds":[1]}'

# criterio 2: faltan obligatorios
curl -s -b $C -X POST $A/usuarios -H 'Content-Type: application/json' \
  -d '{"usuario":"","correo":"x@x.com","contrasenia":"","empleadoId":null,"rolesIds":[1]}'

# criterio 1: para probar el filtro hace falta un empleado inactivo (no hay pantalla de empleados)
Q "UPDATE Empleados SET EstadoLaboral = 0 WHERE EmpleadoID = 2"
curl -s -b $C $A/empleados | python3 -m json.tool | grep -c '"activo": false'
# ... y al terminar:
Q "UPDATE Empleados SET EstadoLaboral = 1 WHERE EmpleadoID = 2"
```

Checklist antes de pedir revisión:

- [ ] Alta válida → `'Usuario creado correctamente.'` y la fila aparece en la grilla
- [ ] La contraseña queda hasheada (`$2b$…`) con su sal, y **nunca** viaja de vuelta
- [ ] Nombre repetido → `'El usuario o correo ya está registrado.'`
- [ ] Correo repetido, **con distinta capitalización**, con otro nombre de usuario → el mismo mensaje
- [ ] Dos usuarios **sin** correo no se pisan entre sí (los nulos no son duplicados)
- [ ] Usuario, contraseña o empleado vacíos → `'Debe completar los campos obligatorios.'` y no se
      guarda, conservando los mensajes por campo
- [ ] Con el guardado fallando a propósito (5xx) → `'No se pudo guardar el usuario, intente
      nuevamente.'` y el diálogo **sigue abierto con los datos**
- [ ] El desplegable de empleados no ofrece inactivos…
- [ ] …y al **editar** un usuario cuyo empleado está inactivo, el campo sigue mostrando su empleado
- [ ] Sin `usuarios/registrar` el botón 'Nuevo' no aparece y el `POST` responde 403
- [ ] Si se validó el correo también en la edición, probar el PATCH con un correo ajeno
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: los mismos mensajes, incluido el del correo repetido
- [ ] `sys.dm_exec_procedure_stats` muestra `sp_Usuarios_Insertar`
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] La semilla quedó intacta (`admin/admin123` entra), el usuario de prueba borrado y
      `Empleados.EstadoLaboral` como estaba
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **Filtrar empleados activos rompe la edición** si no se incluyen los ya asignados. El patrón está
   en `rolesDisponibles`, a diez líneas de ahí.
2. **`Empleados` no tiene columna `Estado`**: se llama **`EstadoLaboral`**. Buscar por `Estado` no
   encuentra nada y hace pensar que el concepto no existe.
3. **Los correos nulos no son duplicados.** `Correo` admite `NULL` y comparar sin excluirlos deja de
   poder crear un segundo usuario sin correo.
4. **Validar el correo sólo en el alta deja el agujero abierto por la edición**, y con él la
   ambigüedad de login que la #26 tuvo que resolver.
5. **El 5xx no puede mostrar el texto del servidor** (criterio 5). Es el mismo defecto que se corrigió
   en la #28: copiar `detalleDelFallo`.
6. **No esparcir la entidad en el formulario** (trampa 3 del contexto): el payload se arma campo por
   campo. `id`, `nombre`, `roles` y `ultimoAcceso` (#31) no van, o el `whitelist` responde
   `400 property … should not exist`.
7. **No cambiar el genérico por los específicos.** El criterio pide el literal; la pantalla ya tiene
   algo mejor. Sumar, no reemplazar.
8. **El mock es más permisivo que la API** (trampa 4): si no se le agrega la validación del correo, el
   caso no se ve durante el desarrollo.
9. **Los procedimientos se aplican a mano** tras traer el branch.
10. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve 500
    con `app-paths-manifest.json` corrupto:
    `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
11. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba el
    puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
12. **En el PR usar `Closes #32`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Los 3 puntos alcanzan de sobra: son tres literales, un filtro con su excepción y una validación en el
SP. El riesgo no es el tamaño, es **tocar de más**: la pantalla de alta ya funciona y se usó para
probar la mitad de la Fase 1.

Dos cosas que conviene resolver **antes** de escribir:

- **¿Se valida el correo también en la edición?** Es una línea en `sp_Usuarios_Actualizar` y cierra un
  agujero real; dejarlo afuera es una decisión válida, pero hay que escribirla.
- **¿Dónde se filtran los empleados activos?** En el front o en la API. Si es en la API, hay que
  resolver cómo sigue viéndose el empleado inactivo de un usuario existente.

Y una observación sobre el tablero: **#32 está en el milestone de la Fase 1** aunque sea un tiquete de
`usuarios` (USR-01), así que probablemente vengan #33 y siguientes con el resto del CRUD —editar,
desactivar, eliminar—, que también están **ya implementados** desde la #24. Vale revisarlos con la
misma lupa: seguramente sean, como éste, diferencias de mensajes y validaciones puntuales, no
construcción. Medir antes de estimar.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/32-registrar-usuario
# ... trabajo
git add -A && git commit -m "feat(api): validar correo repetido y mensajes del alta de usuario (#32)"
git push -u origin feat/32-registrar-usuario
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
