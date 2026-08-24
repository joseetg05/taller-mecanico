# Arranque — #119 Consultar notificaciones y marcarlas como leídas

> Documento de acción para el tiquete
> [#119 [NOT-02/03]](https://github.com/joseetg05/taller-mecanico/issues/119).
> Leer antes: `docs/TIQUETE-118.md` (§2.a: **`sp_Notificaciones_MarcarLeida` ya existe**) y
> `sql/procedimientos/inventario.sql` línea ~1544.
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `notificaciones`.

---

## 1. Dónde encaja

Es la campana. La única pantalla del sistema que **todos** los usuarios van a ver en cada sesión, así que
las decisiones de rendimiento importan más que en cualquier lista.

---

## 2. Punto de partida

Medido en la base:

```
Notificaciones   NotificacionID, TipoNotificacionID, Mensaje, UsuarioDestinoID NOTNULL,
                 TablaReferencia varchar NULL, RegistroReferenciaID int NULL,
                 FechaGeneracion, NotificacionLeida bit NOTNULL, EnviadaPorCorreo bit NOTNULL
```

Y en el repositorio: **`sp_Notificaciones_MarcarLeida` ya existe** (`sql/procedimientos/inventario.sql`
línea ~1544, escrito por el #90) junto con `sp_Notificaciones_ListarInventario`.

| Criterio | Estado |
|---|---|
| 1 — Ordenadas, con contador de no leídas | El contador es del servidor (§2.b) |
| 2 — Marcar leída y descontar | **El procedimiento ya existe** (§2.a) |
| 3 — Llevar al registro relacionado | `TablaReferencia` + `RegistroReferenciaID` son texto e int (§2.c) |
| 4 — Vacío con literal | Front |
| 5 — Marcar todas, con confirmación | Un procedimiento aparte (§2.d) |
| 6 — Dos procedimientos, `notificaciones.sql` | **No los dupliques** (§2.a) |

### a) Uno de los dos procedimientos ya está escrito

El criterio 6 pide `sp_Notificaciones_ListarPorUsuario` y `sp_Notificaciones_MarcarLeida`. El segundo
**existe desde el #90**, dentro de `inventario.sql`.

→ **No lo dupliques.** El #118 §2.a lo mueve a `notificaciones.sql` generalizado; si el #118 ya se hizo,
usalo tal cual y decilo en el PR. Si este tiquete va primero, **movelo acá** —el archivo nuevo es
`notificaciones.sql`— y dejá `inventario.sql` llamándolo.

Y una validación que el original puede no tener: **un usuario sólo marca leídas las notificaciones propias**.
`sp_Notificaciones_MarcarLeida` tiene que recibir `@UsuarioID` y filtrar por `UsuarioDestinoID`; si no,
cualquiera marca las de otro pasando un id. Es un IDOR de libro, y en una campana pasa desapercibido.
**Verificalo con `curl`**, no leyendo el código.

### b) El contador y la lista: lo que hace que la campana no pese

Esta consulta corre en **cada carga de página** para **cada usuario**. Tres reglas:

- **El contador lo devuelve el servidor** (`COUNT` sobre no leídas del usuario), no se calcula contando la
  lista: la lista viene paginada o limitada, y el contador sería el de la página. Es el mismo error del
  arqueo del #113 §2.b.
- **La lista no se trae completa.** Un `TOP 20` en el panel más un «ver todas» aparte. Sin límite, un
  usuario con dos años de notificaciones arrastra miles de filas en cada carga.
- **Un solo viaje**: contador y lista en la misma respuesta, no dos endpoints que el front llama en
  paralelo.

Orden: `FechaGeneracion DESC` (criterio 1) — o `NotificacionID DESC`, que con `datetime2` de igual valor
desempata de forma estable. Y `FechaGeneracion` está en **UTC** → serializá con `enIsoUtc`
(`apps/api/src/common/fechas.ts`) o el navegador la lee como local; y si se muestra «hace 2 horas», calculalo
contra UTC.

Y el índice: `Notificaciones` no tiene ninguno propio más allá de la PK. → El filtro es
`(UsuarioDestinoID, NotificacionLeida)`. Cuando la tabla crezca, ese índice es la diferencia entre una
campana instantánea y una lenta. **Pedilo** —no lo crees vos: la regla del proyecto es no tocar el esquema—
y anotalo en el PR. El #18 ya hizo esto mismo para los campos de búsqueda frecuente, así que hay
precedente.

### c) El criterio 3: el enlace es texto libre, y ahí está el riesgo

`TablaReferencia` es `varchar` y `RegistroReferenciaID` es `int`. → Para llevar al registro, el front necesita
un **mapa `tabla → ruta`**: `'Facturas'` → `/facturas/:id`, `'OrdenesTrabajo'` → `/ordenes/:id`, etc.

Tres cuidados:

- **Los nombres los escribe quien inserta** (el #118 y los módulos). Si uno manda `'Factura'` en singular, el
  enlace muere. → **Acordá los nombres con el #118** —lo natural: el nombre exacto de la tabla— y en el front
  **una notificación sin ruta conocida no rompe: se muestra sin enlace**. Nunca un `undefined` en la URL.
- **Las dos columnas son nullable**: una notificación puede no apuntar a nada. Mismo trato.
- **El destino puede no existir** (registro borrado, o el usuario sin permiso sobre esa pantalla). → El clic
  lleva a la ruta y la pantalla destino resuelve su propio 403/404; no intentes validarlo desde la campana.

Y aprovechá: marcar leída **al hacer clic** es lo que el usuario espera, además del botón explícito.

### d) El criterio 5: marcar todas

Un `sp_Notificaciones_MarcarTodasLeidas @UsuarioID` —un `UPDATE` filtrado por usuario— y **confirmación en el
front** (`confirmDialog` sirve acá: no hay campo de texto, así que la trampa de la guía §11.4 no aplica).

Detalle: «dejar el contador en cero» significa **recargar del servidor**, no poner `0` en el estado local. Si
llegó una notificación entre el clic y la respuesta, el cero local la esconde para siempre.

### e) Front: la campana en el layout

Va en la barra superior, o sea **en el layout**, o sea que se monta en todas las pantallas. Tres cosas:

- **No un `setInterval` de 5 segundos.** Refrescá al abrir el panel y, si se quiere algo periódico, un minuto o
  más — y sólo con la pestaña visible. Esta consulta se multiplica por todos los usuarios conectados.
- **La sesión vive en memoria** (`SesionesService`): si la API se reinicia, la campana empieza a dar 401. Que
  el componente **no** muestre un toast de error en bucle; que falle callado y reintente.
- Nada de ids de tipo de notificación en `apps/web/data/` (guía §11.5): vienen del servidor. Y el mock de
  `services/local/` puede ser más pobre, **nunca más permisivo**: si la API filtra por usuario, el mock
  filtra.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre el panel, el sistema debe mostrar sus notificaciones ordenadas de más reciente a más
   antigua, con un contador de no leídas (NOT-02, RF-067).
2. Cuando marca una notificación como leída, el sistema debe actualizar su estado y descontarla del contador
   (NOT-03).
3. Cuando hace clic en una notificación, el sistema debe llevarlo al registro relacionado, por ejemplo la
   factura o la orden que la originó.
4. Cuando no tiene notificaciones, el sistema debe mostrar `'No tenés notificaciones pendientes.'`
5. Cuando marca todas como leídas, el sistema debe pedir confirmación y dejar el contador en cero.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos almacenados
   creados en este mismo tiquete —`sp_Notificaciones_ListarPorUsuario`, `sp_Notificaciones_MarcarLeida`—,
   versionados en `sql/procedimientos/notificaciones.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Notificaciones_ListarPorUsuario`**: lista limitada + contador, filtrada por `UsuarioDestinoID`
  (§2.b).
- **`sp_Notificaciones_MarcarLeida`** consolidado y **con filtro por usuario** (§2.a).
- **`sp_Notificaciones_MarcarTodasLeidas`** (§2.d).
- **`GET /notificaciones`, `POST /notificaciones/:id/leida`, `POST /notificaciones/leidas`** — el usuario sale
  **de la sesión**, nunca de un parámetro.
- **La campana** en la barra superior, con `Badge`, `OverlayPanel`/`Sidebar`, el vacío del criterio 4, el
  enlace del criterio 3 y la confirmación del criterio 5.
- **La petición del índice** `(UsuarioDestinoID, NotificacionLeida)` anotada (§2.b).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; O='Origin: http://localhost:3000'
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# §2.a: que no haya dos versiones del mismo procedimiento
grep -rn "sp_Notificaciones_MarcarLeida" sql/procedimientos/

curl -s -c /tmp/a.txt -X POST $A/auth/login -H "$O" -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasena":"admin123"}' -o /dev/null
curl -s -c /tmp/m.txt -X POST $A/auth/login -H "$O" -H 'Content-Type: application/json' \
  -d '{"usuario":"qa_mecanico","contrasena":"QaRev66!"}' -o /dev/null

# criterio 1: sólo las propias, ordenadas, con contador del servidor
curl -s -b /tmp/a.txt $A/notificaciones | python3 -m json.tool | head -30
Q "SELECT UsuarioDestinoID, COUNT(*) FROM Notificaciones WHERE NotificacionLeida = 0 GROUP BY UsuarioDestinoID"
curl -s -b /tmp/m.txt $A/notificaciones | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d["noLeidas"], len(d["datos"]))'

# §2.a: **el IDOR** — marcar una notificación ajena
Q "SELECT TOP 1 NotificacionID, UsuarioDestinoID FROM Notificaciones WHERE UsuarioDestinoID = 1"
curl -s -b /tmp/m.txt -X POST $A/notificaciones/1/leida -H "$O" -w '\n%{http_code}\n'    # **404/403**
Q "SELECT NotificacionID, NotificacionLeida FROM Notificaciones WHERE NotificacionID = 1"  # **0**

# criterio 2
curl -s -b /tmp/a.txt -X POST $A/notificaciones/1/leida -H "$O"
curl -s -b /tmp/a.txt $A/notificaciones | python3 -c 'import sys,json;print(json.load(sys.stdin)["noLeidas"])'

# criterio 3: los nombres de tabla que llegan
Q "SELECT DISTINCT TablaReferencia FROM Notificaciones"
# cada uno debe tener ruta en el mapa del front; y las nulas se muestran sin enlace

# criterio 5
curl -s -b /tmp/a.txt -X POST $A/notificaciones/leidas -H "$O"
Q "SELECT COUNT(*) FROM Notificaciones WHERE UsuarioDestinoID = 1 AND NotificacionLeida = 0"   # 0
Q "SELECT COUNT(*) FROM Notificaciones WHERE UsuarioDestinoID <> 1 AND NotificacionLeida = 0"  # **sin tocar**

# criterio 4: con un usuario sin notificaciones, el literal en pantalla

# §2.b: la lista viene limitada
Q "SELECT COUNT(*) FROM Notificaciones"
curl -s -b /tmp/a.txt $A/notificaciones | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["datos"]))'
```

Checklist antes de pedir revisión:

- [ ] **`sp_Notificaciones_MarcarLeida` no está duplicado** (§2.a): un solo archivo
- [ ] **El IDOR está cerrado**: un usuario no marca las de otro, probado con `curl` (§2.a)
- [ ] El usuario sale de **la sesión**, nunca de un parámetro
- [ ] El contador lo calcula el **servidor**, y la lista viene **limitada** (§2.b)
- [ ] Contador y lista en **una sola respuesta**
- [ ] `FechaGeneracion` serializada con `enIsoUtc`; «hace X» calculado contra UTC (§2.b)
- [ ] La petición del índice `(UsuarioDestinoID, NotificacionLeida)` anotada (§2.b)
- [ ] Los nombres de `TablaReferencia` **acordados con el #118**; sin ruta conocida se muestra **sin enlace**,
      nunca con `undefined` (§2.c)
- [ ] «Marcar todas» sólo toca las del usuario, y el contador **se recarga del servidor** (§2.d)
- [ ] Sin `setInterval` agresivo; el 401 tras reiniciar la API **no** produce toasts en bucle (§2.e)
- [ ] El literal del criterio 4 se ve
- [ ] Ningún id de tipo en el front; el mock filtra por usuario igual que la API

---

## 6. Trampas

1. **Duplicar `sp_Notificaciones_MarcarLeida`** (§2.a): ya existe desde el #90.
2. **Marcar leídas las de otro usuario** (§2.a): IDOR, y en una campana no se nota.
3. **Contar la lista en lugar de pedir el contador** (§2.b).
4. **Traer todas las notificaciones** en cada carga de página (§2.b).
5. **Poner el contador en cero localmente** (§2.d): esconde lo que llegó mientras.
6. **`TablaReferencia` mal escrita o nula** (§2.c): el enlace tiene que degradar, no romper.
7. **`setInterval` corto en un componente del layout** (§2.e).
8. **En el PR usar `Closes #119`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, la mayoría en el front. Lo que hay que hacer con cuidado es el filtro por usuario (§2.a) y no
duplicar lo que ya existe.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/119-campana-de-notificaciones
# ... trabajo
git add -A && git commit -m "feat(notificaciones): panel de notificaciones y marcado como leidas (#119)"
git push -u origin feat/119-campana-de-notificaciones
```
