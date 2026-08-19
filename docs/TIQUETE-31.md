# Arranque — #31 Registrar y mostrar el último acceso

> Documento de acción para el tiquete
> [#31 [SEG-06] Registrar y mostrar el último acceso](https://github.com/joseetg05/taller-mecanico/issues/31).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y `docs/TIQUETE-26.md`.
> Estimación del tablero: 2 puntos, prioridad media, labels `frontend`, `backend`, `usuarios`, `seguridad`.

---

## 1. Dónde encaja

```
#26 Login con usuario o correo    #27 Cerrar sesión    #28 Cambiar contraseña
#29 Restablecer contraseña        #30 Bloqueo por intentos fallidos
  ↓
#31 Registrar y mostrar el último acceso    ← este, y cierra la Fase 1
```

**Es el más chico de la fase, y más de lo que dice el tablero**: la mitad de "registrar" quedó hecha
en la #26 y la #30 le dejó el procedimiento haciendo exactamente esto y nada más. Lo que falta es
**mostrarlo**.

---

## 2. Punto de partida: qué ya está hecho

Conviene medirlo antes de estimar, porque **cuatro de los seis criterios técnicos ya se cumplen**.

| Criterio | Estado |
|---|---|
| 1 — Guardar la fecha y hora al entrar | **Hecho** en la #26. `sp_Usuarios_RegistrarAcceso` sella `UltimoAcceso` en cada ingreso |
| 4 — Un login fallido no toca el último acceso | **Hecho.** Verificado en la #26 y otra vez en la #30 |
| 5 — Si el registro falla, el login se completa igual | **Hecho.** `dejarConstanciaDelAcceso` lo envuelve en `try/catch` y sólo lo loguea; probado rompiendo el SP a propósito: el login sigue dando 200 |
| 6 — `sp_Usuarios_RegistrarAcceso` | **Hecho.** Existe desde la #24 y **desde la #30 hace sólo esto**: antes también reiniciaba `IntentosFallidos`, y esa responsabilidad se fue a `sp_Usuarios_ReiniciarIntentos` |
| 2 — Mostrar el último acceso, y `'Nunca'` si no ingresó | **FALTA.** La API no expone el campo y la grilla no tiene la columna |
| 3 — Al ordenar descendente, los que nunca ingresaron van al final | **FALTA**, y probablemente sale gratis (§4.c) |
| 7 — Diseño (PrimeReact) | Libre |

### Lo que falta del lado de la API

`Usuario` (la entidad) ya tiene el campo mapeado:

```ts
@Column({ name: 'UltimoAcceso', type: 'datetime2', nullable: true })
ultimoAcceso: Date | null;
```

Pero `UsuarioRespuesta` **no lo incluye**, así que el front nunca lo ve. Y `listar()` ya trae la
entidad completa (`this.usuarios.find({ relations: ... })`), así que exponerlo es **mapear un campo
más**: no agrega ni una consulta.

### El estado real de los datos, ahora mismo

En la base están justo los dos casos del criterio 2, así que se puede probar sin preparar nada:

```
UsuarioID  NombreUsuario  UltimoAcceso
1          admin          2026-08-19 05:14:34.658
1005       chino          NULL          -> tiene que mostrar 'Nunca'
```

### Piezas que ya existen y conviene reutilizar

- **`sp_Usuarios_RegistrarAcceso`**: no hay que crear ni modificar procedimientos. **Este tiquete no
  toca `sql/`**, así que tampoco hay nada que aplicar a mano tras traer el branch.
- **La grilla de `/usuarios`** ya tiene columnas ordenables (`sortable`) y el patrón de columna con
  `body` para lo que no es texto plano (`columnaRoles`, `columnaEstado`).
- **La guarda de la pantalla** ya exige `usuarios/consultar`: no hace falta ningún permiso nuevo.

---

## 3. Criterios de aceptación

1. Cuando un usuario inicia sesión correctamente, el sistema debe guardar la fecha y hora en
   `Usuarios.UltimoAcceso` (SEG-06, RF-006).
2. Cuando el Administrador consulta la lista de usuarios, el sistema debe mostrar el último acceso en
   formato de fecha y hora local, y `'Nunca'` cuando el usuario aún no ha ingresado.
3. Cuando la columna se ordena, el sistema debe ubicar los usuarios que nunca ingresaron al final del
   orden descendente.
4. Cuando el inicio de sesión falla, el sistema no debe modificar el último acceso.
5. Si la actualización del último acceso falla, el inicio de sesión debe completarse igualmente: es
   información de seguimiento y no debe bloquear el acceso.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Usuarios_RegistrarAcceso`—, versionados en
   `sql/procedimientos/usuarios.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) Exponer el campo

- `UsuarioRespuesta` suma `ultimoAcceso: string | null` y `aRespuesta()` lo mapea.
- El tipo `Usuario` del front (`apps/web/types/dominio.d.ts`) suma el mismo campo, **de sólo
  lectura**: nadie lo escribe desde la UI, igual que `nombre`.
- `null` significa "nunca ingresó". **No** convertirlo a `''` ni a `'Nunca'` en la API: el texto es
  cosa de la vista, y además el `null` es lo que hace funcionar el criterio 3 (§4.c).

### b) La zona horaria — la trampa grande de este tiquete

Medido en este entorno:

```
base de datos (contenedor):  2026-08-19 05:18:24 UTC   (SYSDATETIME() == GETUTCDATE())
máquina / navegador:         2026-08-18 23:18:24 CST (-0600)
```

O sea: `UltimoAcceso` se guarda **en UTC**, en una columna `datetime2` que **no lleva zona**. El
criterio 2 pide "fecha y hora **local**", así que en algún punto hay que convertir, y ahí está el
riesgo: si el valor se trata como si ya fuera hora local, la columna muestra un acceso **seis horas
en el futuro**.

Es exactamente el mismo tipo de dato que en la #30 hizo que un bloqueo vencido se viera como
vigente: *"el driver entrega DATETIME2 sin zona y el proceso lo interpretaba con su propio huso"*.
Ahí se resolvió comparando en la base; acá no se puede, porque el que tiene que mostrar la hora
local es el navegador.

Lo que hay que hacer: decidir **un** punto de conversión y probarlo con el reloj en la mano. La
verificación no es "¿aparece una fecha?", es **"¿la fecha que aparece es la hora en que acabo de
entrar?"**. Si la API serializa el `Date` a ISO con `Z`, el front puede hacer
`new Date(valor).toLocaleString()` y listo; si serializa sin zona, hay que marcarlo como UTC antes
de convertir.

### c) La columna, y por qué el criterio 3 sale casi gratis

```tsx
<Column field="ultimoAcceso" header="Último acceso" sortable body={columnaUltimoAcceso} />
```

Con `body` para el formato y `'Nunca'` cuando es `null`, y **ordenando por el campo real**, no por
el texto que se muestra.

Eso último es la clave del criterio 3. PrimeReact 10.2.1 ordena con `nullSortOrder = 1` por defecto
—*"Excel like sort nulls at bottom"*— y en `ObjectUtils.sort` eso deja los vacíos **al final en los
dos sentidos**. Así que si el valor llega como `null`, los usuarios que nunca ingresaron ya quedan
al final del descendente sin escribir nada.

Se rompe solo, en cambio, si:

- la API manda `''` o la cadena `'Nunca'` en vez de `null`;
- la columna se ordena por el texto renderizado en vez de por `ultimoAcceso`.

Igual hay que **probarlo** en los dos sentidos: es un default de la librería, no una decisión
nuestra, y conviene dejar en el PR que se verificó.

### d) El modo mock

`services/local/` no registra nada al entrar: la semilla no tiene `ultimoAcceso` y el login del mock
sólo guarda `taller.sesion`. Sin tocarlo, la columna mostraría `'Nunca'` para todos y el criterio 2
no se puede probar sin API.

Alcanza con que el login del mock selle la fecha en el usuario de `localStorage`, que es el
equivalente de lo que hace el SP. Es la trampa 4 del contexto al revés: acá el mock sería *menos*
capaz que la API, y la pantalla se desarrolla contra el mock.

### e) Lo que **no** hay que construir

- **Ningún procedimiento**: el criterio 6 nombra uno que ya existe.
- **Ninguna migración**: la columna está en el esquema oficial.
- **Ningún permiso nuevo**: la columna vive en una pantalla que ya exige `usuarios/consultar`.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# el estado antes: quién tiene fecha y quién no
Q "SELECT UsuarioID, NombreUsuario, ISNULL(CONVERT(VARCHAR(30),UltimoAcceso),'NUNCA') FROM Usuarios"

# criterio 1 y 4: mirá la hora de tu reloj antes de esto
date '+ahora son las %H:%M:%S %Z'
curl -s -o /dev/null -w "fallido: %{http_code}\n" -X POST $A/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"admin","contrasenia":"mala"}'
Q "SELECT ISNULL(CONVERT(VARCHAR(30),UltimoAcceso),'NUNCA') FROM Usuarios WHERE NombreUsuario='admin'"  # sin cambios
curl -s -c /tmp/c.txt -o /dev/null -w "exitoso: %{http_code}\n" -X POST $A/auth/login \
  -H 'Content-Type: application/json' -d '{"usuario":"admin","contrasenia":"admin123"}'
Q "SELECT ISNULL(CONVERT(VARCHAR(30),UltimoAcceso),'NUNCA') FROM Usuarios WHERE NombreUsuario='admin'"

# criterio 2: el campo ya viaja al front
curl -s -b /tmp/c.txt $A/usuarios | python3 -m json.tool | grep -i ultimoAcceso
```

Y después, en el navegador, lo que de verdad importa: **entrar y comprobar que la columna dice la
hora a la que acabás de entrar**, no seis horas más (§4.b).

Checklist antes de pedir revisión:

- [ ] La columna muestra la fecha y hora **local correcta**: comparada contra el reloj, no sólo
      "aparece algo"
- [ ] Un usuario que nunca ingresó muestra `'Nunca'` (hoy `chino` sirve para probarlo)
- [ ] Orden **descendente**: los `'Nunca'` quedan al final
- [ ] Orden **ascendente**: probado también, y dicho en el PR qué hace
- [ ] Un login fallido no cambia el valor
- [ ] Un login exitoso lo actualiza
- [ ] Con `sp_Usuarios_RegistrarAcceso` roto a propósito, el login se completa igual (criterio 5)
- [ ] El campo es de sólo lectura: el diálogo de alta/edición no lo manda, y el `whitelist` del
      `ValidationPipe` no se queja
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: la columna se llena al entrar
- [ ] **Sin cambios en `sql/`** y sin procedimientos nuevos que aplicar
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **La base guarda UTC y la columna no lleva zona.** Mostrar el valor sin convertir da una hora seis
   horas en el futuro. Probarlo con el reloj, no de memoria.
2. **`null` tiene que llegar como `null`.** Si la API manda `''` o `'Nunca'`, el criterio 3 se rompe
   y encima queda un texto donde se esperaba una fecha.
3. **Ordenar por el campo, no por el texto renderizado.** Con `body` es fácil olvidarse de que el
   orden usa `field`.
4. **No esparcir la entidad en el formulario** (trampa 3 del contexto): `ultimoAcceso` es de sólo
   lectura y si viaja en el payload de alta o edición, el `whitelist` responde
   `400 property ultimoAcceso should not exist`. Es lo mismo que ya pasó con `id`.
5. **El mock no registra el ingreso**: sin tocarlo, la pantalla se desarrolla contra datos que
   siempre dicen `'Nunca'`.
6. **El "último acceso" del usuario logueado es el de ahora**, no el anterior: el SP sella la fecha
   antes de responder el login y sobrescribe el valor previo sin devolverlo. Para la grilla del
   administrador da igual, pero si alguna vez se quiere un "tu último acceso" en el dashboard, ese
   dato ya no está — habría que leerlo antes de sellarlo. No es de este tiquete; conviene no
   prometerlo.
7. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve 500
   con `app-paths-manifest.json` corrupto:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
8. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba el
   puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
9. **En el PR usar `Closes #31`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Los 2 puntos del tablero están holgados: son un campo en la respuesta, una columna en la grilla y una
línea en el mock. El trabajo real es **la zona horaria** y **probar el orden**.

Como cierra la Fase 1, vale aprovechar el PR para dejar constancia de cómo quedó el ciclo de sesión
completo (#26 a #31) y actualizar `docs/CONTEXTO-DESARROLLO.md`, que hoy documenta hasta la #26.

Dos cosas que aparecen al lado y **no** son de este tiquete:

- **Ordenar y filtrar del lado del servidor.** La grilla de usuarios ordena en el cliente sobre la
  lista completa. Con pocos usuarios está bien; el día que sean cientos, esto y el resto de las
  columnas se mueven juntos (la de permisos ya pagina contra el servidor, así que hay patrón).
- **"Cuentas sin uso".** La historia de usuario habla de *detectar* cuentas sin uso, y una columna
  ordenable alcanza para eso. Un filtro tipo "sin ingresar en los últimos N días" es otro tiquete.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/31-ultimo-acceso
# ... trabajo
git add -A && git commit -m "feat(web): mostrar el ultimo acceso en la lista de usuarios (#31)"
git push -u origin feat/31-ultimo-acceso
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
