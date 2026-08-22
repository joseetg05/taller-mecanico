# Arranque — #120 Enviar notificaciones por correo

> Documento de acción para el tiquete
> [#120 [NOT-04]](https://github.com/joseetg05/taller-mecanico/issues/120).
> Leer antes: `docs/TIQUETE-118.md` (§2.a: el único escritor de `Notificaciones`) y
> `docs/TIQUETE-109.md` (§2.a: el precedente de «esta decisión es de toda la aplicación»).
> Estimación del tablero: 5 puntos, prioridad **baja**, labels `backend`, `notificaciones`.

---

## 1. Dónde encaja

Último tiquete del rango, y el primero que **saca información del sistema hacia afuera**. Eso cambia el tipo
de cuidado: un error acá no rompe una pantalla, le manda un correo a la persona equivocada.

---

## 2. Punto de partida

Medido:

```
Notificaciones        … EnviadaPorCorreo bit NOTNULL          ← la marca del criterio 1 existe
TiposNotificaciones   TipoNotificacionID, Nombre, Estado
                      → **no hay ninguna columna que diga «este tipo se envía por correo»**
Usuarios              UsuarioID, NombreUsuario, **Correo**, ContraseniaHash, Sal, Estado, …
Empleados             … **Correo** …                          ← hay dos correos (§2.b)
```

Y no hay librería de correo instalada: `apps/api/package.json` no tiene `nodemailer` ni equivalente.

| Criterio | Estado |
|---|---|
| 1 — Tipos **marcados** para envío + marcar `EnviadaPorCorreo` | **La marca del tipo no tiene columna** (§2.a) |
| 2 — Sin correo, omitir sin error | `Usuarios.Correo` puede ser nulo (§2.b) |
| 3 — Reintentar y dejar constancia sin bloquear | Requiere decidir dónde vive la constancia (§2.c) |
| 4 — Credenciales en variables de entorno | `apps/api/.env` ya existe (§2.d) |
| 5 — Asunto, detalle y **enlace** | El enlace necesita la URL base (§2.e) |
| 6 — `sp_Notificaciones_MarcarEnviadaPorCorreo` | En `notificaciones.sql` |

### a) «Un tipo marcado para envío por correo» no existe en la tabla

`TiposNotificaciones` tiene `TipoNotificacionID`, `Nombre` y `Estado`. Nada que distinga «este va por
correo».

→ Tres salidas:

1. **Pedir `TiposNotificaciones.EnviarPorCorreo bit NOT NULL DEFAULT 0`.** Es una columna con default, la
   petición más barata de todo el rango, y es exactamente lo que el criterio describe. ← **recomendada**
2. **Una lista en configuración de la API** (variable de entorno o constante): funciona hoy, pero mover un
   tipo a correo pasa a ser un despliegue en lugar de un dato. Aceptable como puente.
3. Usar `Estado` para eso → **no**: `Estado` significa activo/inactivo en todas las tablas del proyecto, y
   reinterpretarlo en una sola es un defecto esperando.

→ **Recomendación: (1) pedida, (2) implementado como puente**, con la lista en un solo lugar del código y
**dicho en el PR**. Cuando llegue la columna, se cambia la fuente y nada más.

### b) Hay dos correos y el criterio dice «del usuario destino»

`Usuarios.Correo` y `Empleados.Correo`. `Usuarios.EmpleadoID` los relaciona.

→ El criterio 1 dice «la dirección del usuario destino» → **`Usuarios.Correo`**, y si está vacío, el
criterio 2 manda: **omitir sin error**. No caigas al del empleado como respaldo silencioso: son dos
direcciones que el negocio mantiene por separado, y mandar a la que no se esperaba es peor que no mandar.
Si el negocio quiere el respaldo, es una decisión suya: preguntala, no la asumas.

Y validá que **parezca** un correo antes de intentar: una dirección basura hace que el envío falle y
disparás el reintento del criterio 3 sin razón.

### c) El criterio 3: reintentos y constancia

*«Reintentarlo y, si no lo logra, dejar constancia del fallo sin bloquear la operación de negocio.»*

- **El envío es asíncrono y desacoplado del negocio.** Nunca dentro de la transacción que generó la
  notificación: un SMTP lento colgaría un guardado. La notificación queda en la tabla (ya la creó el #118) y
  el envío es un paso posterior que lee las no enviadas.
- **Reintentos acotados**: dos o tres, con espera creciente, y **fin**. Un reintento infinito con un SMTP mal
  configurado manda miles de intentos.
- **La constancia**: `Notificaciones` **no tiene un contador de intentos ni un campo de error** →
  las opciones son el log de la API o `Bitacoras` best-effort. → **Recomendación: log estructurado + una
  entrada en `Bitacoras`** por fallo definitivo, para que quede en la base. Y anotá la petición de
  `IntentosEnvio int` + `UltimoErrorEnvio varchar(300)` en `Notificaciones`, que es lo que haría esto
  prolijo.
- **`EnviadaPorCorreo` se marca sólo cuando el envío tuvo éxito**, con
  `sp_Notificaciones_MarcarEnviadaPorCorreo`. Y **la selección de pendientes tiene que ser segura ante
  concurrencia**: si dos instancias del proceso corren a la vez, el mismo correo sale dos veces. Marcá con
  `UPDATE … OUTPUT` o un candado, no `SELECT` y después `UPDATE`.

### d) El criterio 4 es el que no se negocia

Credenciales **sólo** de variables de entorno. Concretamente:

- `apps/api/.env` **existe y está fuera de git** — verificá que siga en `.gitignore` antes de agregar nada.
- Agregá las claves a `.env.example` **con valores vacíos**, para documentar sin filtrar.
- **Ningún valor por defecto que sea una credencial real** en el código, ni en comentarios, ni en el ejemplo.
- Y lo más fácil de olvidar: **no logueés la configuración SMTP** al arrancar. Un `console.log(config)` con
  la contraseña adentro es una filtración en cada arranque.
- Si falta la configuración, el servicio **arranca igual** y deja el envío desactivado con una advertencia.
  Que el correo mal configurado no tumbe la API es parte del criterio 3.

### e) El enlace del criterio 5

El correo lleva un enlace al registro: `<URL base>/facturas/123`. La URL base **también es configuración**
(`.env`), porque en desarrollo es `localhost:3000` y en producción no.

Y el mapa `TablaReferencia → ruta` es **el mismo que el #119 §2.c** construyó para la campana. → **Compartilo**,
no lo escribas dos veces: si divergen, el correo y la campana llevan a lugares distintos. Y una notificación
sin referencia se manda **sin enlace**, no con una URL rota.

El contenido: asunto corto con el tipo, cuerpo con el mensaje de la notificación y el enlace. Texto plano
alcanza; si va HTML, **escapá el mensaje** —viene de datos del sistema, pero un código de producto con `<`
rompe el correo o peor—.

### f) Prioridad baja: qué significa acá

Es el único tiquete `prioridad-baja` del rango, y es el más fácil de dejar a medias sin que se note: nadie ve
un correo que no llegó. → **Verificalo de verdad** con un SMTP de prueba local (MailHog, Mailpit o
`smtp-server`), no con «el código parece bien». Y **si no se puede probar el envío real, decilo en el PR** en
lugar de marcarlo como verificado. Este proyecto ya tuvo dos verificaciones falsas positivas; una que
depende de un servicio externo es la candidata perfecta para la tercera.

---

## 3. Criterios de aceptación

1. Cuando una notificación es de un tipo marcado para envío por correo, el sistema debe enviarla a la
   dirección del usuario destino y marcar `EnviadaPorCorreo` (NOT-04, RF-067).
2. Cuando el usuario no tiene correo registrado, el sistema debe omitir el envío sin generar error y dejar la
   notificación disponible dentro de la aplicación.
3. Cuando el envío falla, el sistema debe reintentarlo y, si no lo logra, dejar constancia del fallo sin
   bloquear la operación de negocio.
4. Cuando el administrador configura el correo saliente, las credenciales deben leerse de variables de
   entorno y nunca quedar escritas en el código (RNF-002).
5. Cuando se envía el correo, el mensaje debe incluir el asunto, el detalle del evento y un enlace al registro
   relacionado.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos almacenados
   creados en este mismo tiquete —`sp_Notificaciones_MarcarEnviadaPorCorreo`—, versionados en
   `sql/procedimientos/notificaciones.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system actual.

---

## 4. Lo que hay que construir

- **`sp_Notificaciones_ListarPendientesDeEnvio`** —hace falta aunque el criterio 6 no la nombre— y
  **`sp_Notificaciones_MarcarEnviadaPorCorreo`**, con la selección segura ante concurrencia (§2.c).
- **El servicio de correo** en la API: transporte configurado desde `.env` (§2.d), reintentos acotados,
  plantilla con enlace (§2.e).
- **El disparador**: el mismo mecanismo que el barrido del #118 (§2.b de ese documento) — no inventes un
  segundo programador.
- **Las claves en `.env.example`** vacías, y la URL base.
- **La lista de tipos que van por correo** en un solo lugar (§2.a), con la petición de la columna anotada.

---

## 5. Cómo verificar

```bash
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# §2.d: nada de credenciales en git
git check-ignore -v apps/api/.env
grep -rn "smtp\|SMTP" apps/api/src --include=*.ts | grep -v "process.env"    # **vacío**
grep -rn "MAIL_\|SMTP_" apps/api/.env.example                                # claves con valor vacío
grep -rn "console.log" apps/api/src/modules/notificaciones 2>/dev/null        # sin volcar la config

# un SMTP de prueba local
npx --yes maildev &        # o mailhog; SMTP en 1025, web en 1080

Q "SELECT TipoNotificacionID, Nombre FROM TiposNotificaciones"
Q "SELECT UsuarioID, NombreUsuario, Correo FROM Usuarios"

# criterio 1
Q "SELECT NotificacionID, UsuarioDestinoID, EnviadaPorCorreo FROM Notificaciones WHERE EnviadaPorCorreo = 0"
# disparar el proceso de envío
Q "SELECT NotificacionID, EnviadaPorCorreo FROM Notificaciones"    # las de tipos marcados en **1**
open http://localhost:1080                                          # y el correo llegó

# criterio 2: usuario sin correo
Q "UPDATE Usuarios SET Correo = NULL WHERE UsuarioID = 1"
# disparar de nuevo: **sin error**, y la notificación sigue visible en la campana
Q "SELECT NotificacionID, EnviadaPorCorreo FROM Notificaciones WHERE UsuarioDestinoID = 1"   # sigue en 0

# criterio 3: con el SMTP caído
kill %1
# disparar: reintenta un número acotado, deja constancia y **la API sigue respondiendo**
Q "SELECT TOP 3 Descripcion FROM Bitacoras ORDER BY BitacoraID DESC"
Q "SELECT EnviadaPorCorreo FROM Notificaciones"     # **0**: no se marca lo que no salió

# §2.c: dos procesos a la vez no duplican el correo
# (disparar el envío dos veces en paralelo y contar los correos en la bandeja de prueba)

# criterio 5: el enlace apunta a algo real
Q "SELECT DISTINCT TablaReferencia FROM Notificaciones"
# cada uno con ruta en el mapa compartido con el #119; las nulas van sin enlace

# criterio 4: sin configuración, la API arranca igual
# (quitar las variables de .env y reiniciar: advertencia, envío desactivado, API funcionando)
```

Checklist antes de pedir revisión:

- [ ] La marca «va por correo» está en **un solo lugar**, y la petición de la columna anotada (§2.a)
- [ ] Se usa **`Usuarios.Correo`**, sin caer silenciosamente al del empleado (§2.b)
- [ ] Sin correo ⇒ **omitir sin error**, notificación intacta en la campana (§2.b)
- [ ] El envío es **asíncrono**, fuera de cualquier transacción de negocio (§2.c)
- [ ] Reintentos **acotados**; el fallo definitivo deja constancia (§2.c)
- [ ] `EnviadaPorCorreo` se marca **sólo** en éxito, y **dos procesos no duplican** el correo (§2.c)
- [ ] Credenciales **sólo** de `.env`; `.env.example` con valores vacíos; `.env` ignorado por git (§2.d)
- [ ] **Nada de la config SMTP en los logs** (§2.d)
- [ ] Sin configuración, **la API arranca** con el envío desactivado (§2.d)
- [ ] El mapa `tabla → ruta` **compartido con el #119** (§2.e)
- [ ] La URL base viene de configuración; sin referencia, correo **sin enlace** (§2.e)
- [ ] **Probado con un SMTP real de prueba**, y si no se pudo, **dicho en el PR** (§2.f)
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **No hay columna que marque el tipo** (§2.a): pedila, no reinterpretes `Estado`.
2. **Dos correos en el esquema** (§2.b): no caigas al del empleado sin preguntar.
3. **Enviar dentro de la transacción de negocio** (§2.c): un SMTP lento cuelga un guardado.
4. **Reintentos sin techo** (§2.c).
5. **`SELECT` y después `UPDATE`** (§2.c): dos procesos mandan el correo dos veces.
6. **Loguear la configuración SMTP** (§2.d): filtra la contraseña en cada arranque.
7. **Que la falta de configuración tumbe la API** (§2.d).
8. **Dar por verificado un envío que nunca se probó** (§2.f).
9. **En el PR usar `Closes #120`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, prioridad baja. Es un buen candidato a dejar para el final del bloque — pero si se hace, se
verifica de verdad (§2.f). Un envío por correo «implementado y no probado» es peor que no tenerlo: el
negocio va a contar con avisos que no llegan.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/120-notificaciones-por-correo
# ... trabajo
git add -A && git commit -m "feat(notificaciones): envio de notificaciones por correo (#120)"
git push -u origin feat/120-notificaciones-por-correo
```
