# Arranque — #118 Generar notificaciones automáticas

> Documento de acción para el tiquete
> [#118 [NOT-01]](https://github.com/joseetg05/taller-mecanico/issues/118).
> Leer antes: `sql/procedimientos/inventario.sql` alrededor de la línea 1400 —**ya hay notificaciones
> implementadas ahí**— y `docs/TIQUETE-91.md` (§2: la idempotencia).
> Estimación del tablero: 8 puntos, prioridad media, labels `backend`, `notificaciones`, `transversal`.

---

## 1. Dónde encaja

Es el motor de notificaciones de todo el sistema: **nueve eventos de siete módulos**. Y arranca con una
particularidad que hay que ver antes de escribir nada: **parte del módulo ya existe**, escrito por el #90.

---

## 2. Punto de partida

Medido en la base:

```
Notificaciones        NotificacionID, TipoNotificacionID NOTNULL, Mensaje NOTNULL,
                      UsuarioDestinoID NOTNULL, TablaReferencia NULL, RegistroReferenciaID NULL,
                      FechaGeneracion NOTNULL, NotificacionLeida NOTNULL, EnviadaPorCorreo NOTNULL
TiposNotificaciones   1 fila: **'Existencia mínima'** (sembrada por el #90)
```

Y medido en el repositorio — **esto es lo importante**:

```
sql/procedimientos/inventario.sql
  · INSERT INTO dbo.Notificaciones                        (línea ~673)
  · sp_TiposNotificaciones_SembrarInventario              (línea ~1420)
  · sp_Notificaciones_ListarInventario                    (línea ~1508)
  · sp_Notificaciones_MarcarLeida                         (línea ~1544)
```

O sea: **`sp_Notificaciones_MarcarLeida` ya existe** —justo el nombre que el #119 pide—, y el #90 ya escribe
`Notificaciones` directamente desde inventario.

| Criterio | Estado |
|---|---|
| 1 — Nueve eventos de siete módulos | Uno ya está; ocho por hacer (§2.b) |
| 2 — Siete campos por notificación | Todos tienen columna |
| 3 — No duplicar mientras el evento siga vigente | Es el criterio central (§2.c) |
| 4 — No notificar a quien no tiene permiso | `Usuarios` → `Roles` → `PermisosXRoles` (§2.d) |
| 5 — Un fallo no afecta la operación de negocio | Best-effort **por diseño** (§2.e) |
| 6 — Dos procedimientos, `notificaciones.sql` nuevo | **Hay que consolidar lo del #90** (§2.a) |

### a) Lo primero es consolidar, no construir

El #90 dejó tres procedimientos de notificaciones dentro de `inventario.sql` y un `INSERT` directo a la
tabla. Este tiquete crea `sql/procedimientos/notificaciones.sql` con `sp_Notificaciones_Insertar`.

→ Si no se consolida, quedan **dos escritores de `Notificaciones`**, que es exactamente el problema que
`ExistenciasProductos` tuvo con el #68, el #70 y el #88 y que costó tres tiquetes desenredar.

**Plan recomendado:**

1. Crear `sp_Notificaciones_Insertar` y `sp_Notificaciones_ExistePendiente` en `notificaciones.sql`.
2. **Mover** `sp_Notificaciones_ListarInventario` y `sp_Notificaciones_MarcarLeida` a ese archivo —el
   segundo generalizado, porque el #119 lo va a usar para todas las notificaciones, no sólo las de
   inventario—.
3. **Reemplazar el `INSERT` directo** de la línea ~673 de `inventario.sql` por una llamada a
   `sp_Notificaciones_Insertar`. Es un cambio chico y es el corazón del tiquete.
4. `sp_TiposNotificaciones_SembrarInventario` se generaliza a `sp_TiposNotificaciones_Sembrar` con los
   **nueve** tipos.

Y **avisale a quien tenga #91, #115 y #116**: los tres iban a insertar notificaciones. Después de este
tiquete, todos llaman al mismo procedimiento. Si esos tiquetes se hicieron antes, este los reencamina.

### b) Los nueve eventos, y de dónde sale cada uno

| Evento | Fuente | Módulo / permiso |
|---|---|---|
| Cotizaciones pendientes de aprobación | `Cotizaciones` por estado | cotizaciones |
| Vehículos listos para entrega | orden `Finalizada` sin entrega | entregas |
| Productos con existencia mínima | **ya implementado** (#90) | inventario |
| Citas próximas | `Citas` por fecha | citas |
| Facturas pendientes | `Facturas` con saldo | facturas |
| Saldos vencidos | **no se puede** (§2.f) | facturas |
| Garantías próximas a vencer | `Garantias.FechaVencimiento` | garantias |
| Órdenes atrasadas | `OrdenesTrabajo` por fecha estimada | ordenes |
| Repuestos pendientes de recibir | compras confirmadas sin recepción | compras |

Dos formas de generarlos, y conviene no mezclarlas:

- **Por evento** (una cotización se crea → se notifica): el módulo llama a `sp_Notificaciones_Insertar` en su
  propio flujo.
- **Por barrido** (garantías por vencer, citas próximas, órdenes atrasadas): un procedimiento que recorre y
  notifica lo que corresponde, disparado periódicamente.

La mayoría de los nueve son **de barrido**, porque dependen del paso del tiempo, no de una acción. →
`sp_Notificaciones_GenerarPendientes` que llama a un bloque por evento, y **cada bloque idempotente** (§2.c).
Cómo se dispara —cron, un endpoint que el front llama al abrir, un job— es una decisión de este tiquete:
**escribila**. Lo más simple y honesto: un endpoint protegido más una nota de que falta el programador de
tareas.

**Todos los cálculos de «próximo» y «atrasado» en día del taller**, no UTC:
`AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time'`. Y ojo: `Garantias.FechaVencimiento` es
`date` → esa **no** se convierte (#114 §2.c). En el mismo procedimiento hay columnas de los dos tipos.

### c) El criterio 3 es el que decide si el módulo sirve

Sin idempotencia, cada barrido crea nueve notificaciones nuevas por usuario y la campana queda inútil en dos
días. `sp_Notificaciones_ExistePendiente` es la pieza: **no insertar si ya existe una notificación no leída
del mismo tipo, para el mismo usuario, apuntando al mismo `(TablaReferencia, RegistroReferenciaID)`**.

Y el borde que el #91 §2 ya identificó: **si el usuario la leyó y el evento sigue vigente, ¿se vuelve a
notificar?** Si sí, la campana vuelve a llenarse; si no, un evento que sigue mal desaparece. →
**Recomendación: no reinsertar mientras la condición no cambie de categoría** (por ejemplo, existencia que
baja del mínimo al cero, o garantía que pasa de 30 a 7 días). Es una regla por evento, y **la decisión va
escrita en el PR** porque afecta a los nueve.

Hacé el `SELECT` de existencia **en el mismo procedimiento que inserta**, con el filtro completo. Un chequeo
en la API y un `INSERT` en SQL es una carrera.

### d) El criterio 4: sólo a quien tiene el permiso del módulo

`UsuarioDestinoID` es `NOT NULL` → **no hay notificación por rol**: una fila por usuario. Los destinatarios
salen de `Usuarios` → `Roles` → `PermisosXRoles` → `Permisos`, con la clave del módulo del evento.

Tres cuidados:

- **La clave tiene que existir y estar asignada.** Varias no existen todavía: garantías no tiene ninguna
  (#114 §2.e), pagos no tiene `consultar` (#113 §2.c). Un mapa de evento → clave con una clave inexistente
  produce **cero notificaciones en silencio**, que es el peor resultado posible. → Validá el mapa completo
  con un `SELECT` y **fallá ruidosamente en desarrollo** si una clave no existe.
- **Usuarios inactivos no reciben**: filtrá por `Usuarios.Estado`.
- **Cero destinatarios no es un error** (§2.e).

### e) El criterio 5: best-effort de verdad

*«Un fallo de notificación no debe afectar la operación de negocio.»* Es la regla del #79 y acá es
explícita. → En las notificaciones **por evento**, `TRY/CATCH` alrededor de la llamada; el negocio sigue.
Y el criterio 6 **no pide transacción** para estos procedimientos, coherente con eso.

Cuidado con lo contrario: en los tiquetes donde la notificación es lo único que se pide (#91), un fallo
silencioso deja al usuario sin la alerta. → Registrá el fallo —log o bitácora best-effort— para que exista
en algún lado.

### f) «Saldos vencidos» no se puede generar

El criterio 1 lo lista. Pero **`Facturas` no tiene fecha de vencimiento** — medido, y ya documentado en el
#110 §2.b y el #96 §2.a. Sin vencimiento no hay vencido.

→ **Ocho de los nueve eventos se implementan; ese queda pendiente de la columna
`Facturas.FechaVencimiento`.** Anotá la petición (es la tercera vez que aparece en el rango: si se concede
una, se conceden las tres) y **decilo en el PR y en el tiquete**. No inventes un vencimiento a N días de la
emisión: el usuario le va a creer.

### g) Los tipos y el archivo

`TiposNotificaciones` tiene **una** fila (`Existencia mínima`). Sembrá los otros ocho con `NOT EXISTS`,
**reusando el nombre existente** para inventario. Y `notificaciones.sql` es nuevo: rango **`522xx`** si el
#114 tomó `521xx` — confirmalo en `docs/GUIA-TECNICA.md` §4.3.

---

## 3. Criterios de aceptación

1. Cuando ocurre un evento relevante, el sistema debe generar una notificación interna para los usuarios con
   permiso sobre ese módulo, cubriendo: cotizaciones pendientes de aprobación, vehículos listos para entrega,
   productos con existencia mínima, citas próximas, facturas pendientes, saldos vencidos, garantías próximas
   a vencer, órdenes atrasadas y repuestos pendientes de recibir (NOT-01, RF-067).
2. Cuando se genera una notificación, el sistema debe guardar tipo, mensaje, usuario destino, tabla y
   registro de referencia, y fecha de generación.
3. Cuando el mismo evento sigue vigente, el sistema no debe duplicar la notificación en cada revisión.
4. Cuando el usuario destino no tiene permiso sobre el módulo del evento, el sistema no debe generarle la
   notificación (RNF-019).
5. Cuando falla la generación de una notificación, la operación de negocio que la originó no debe verse
   afectada.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos almacenados
   creados en este mismo tiquete —`sp_Notificaciones_Insertar`, `sp_Notificaciones_ExistePendiente`—,
   versionados en `sql/procedimientos/notificaciones.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/notificaciones.sql`**: `sp_Notificaciones_Insertar` (con la idempotencia adentro),
  `sp_Notificaciones_ExistePendiente`, `sp_TiposNotificaciones_Sembrar` con los nueve tipos, y **los
  procedimientos movidos desde `inventario.sql`** (§2.a).
- **`sp_Notificaciones_GenerarPendientes`** con un bloque por evento de barrido (§2.b).
- **El reemplazo del `INSERT` directo** en `inventario.sql` (§2.a punto 3).
- **El mapa evento → clave de permiso**, validado (§2.d).
- **El disparador**: endpoint protegido o job, **documentado** (§2.b).
- **Front**: nada; la campana es el #119.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# §2.a: **un solo escritor**
grep -rn "INSERT INTO dbo.Notificaciones\|INSERT INTO Notificaciones" sql/procedimientos/
# debe aparecer **sólo** dentro de sp_Notificaciones_Insertar

Q "SELECT TipoNotificacionID, Nombre FROM TiposNotificaciones ORDER BY TipoNotificacionID"   # nueve
Q "SELECT COUNT(*) FROM Notificaciones"

# §2.d: el mapa de claves existe de verdad
Q "SELECT Nombre FROM Permisos WHERE Nombre IN
   ('cotizaciones/consultar','entregas/consultar','inventario/consultar','citas/consultar',
    'facturas/consultar','garantias/consultar','ordenes/consultar','compras/consultar')"
# las que falten producirían cero notificaciones en silencio

# criterio 3: **la idempotencia**, que es el criterio central
Q "EXEC sp_Notificaciones_GenerarPendientes"
Q "SELECT COUNT(*) FROM Notificaciones"
Q "EXEC sp_Notificaciones_GenerarPendientes; EXEC sp_Notificaciones_GenerarPendientes"
Q "SELECT COUNT(*) FROM Notificaciones"        # **el mismo número**

# criterio 2
Q "SELECT TOP 5 t.Nombre, n.Mensaje, n.UsuarioDestinoID, n.TablaReferencia, n.RegistroReferenciaID,
      n.FechaGeneracion, n.NotificacionLeida
   FROM Notificaciones n JOIN TiposNotificaciones t ON t.TipoNotificacionID=n.TipoNotificacionID
   ORDER BY n.NotificacionID DESC"

# criterio 4: un usuario sin el permiso del módulo no recibe
Q "SELECT u.UsuarioID, u.NombreUsuario FROM Usuarios u WHERE u.Estado = 1"
Q "SELECT DISTINCT UsuarioDestinoID FROM Notificaciones"     # sólo los autorizados
Q "SELECT UsuarioDestinoID FROM Notificaciones n JOIN Usuarios u ON u.UsuarioID=n.UsuarioDestinoID
   WHERE u.Estado = 0"                                        # **vacío**: los inactivos no reciben

# criterio 5: con la tabla caída, el negocio sigue
Q "EXEC sp_rename 'dbo.Notificaciones','N_off'"
# ejecutar un ajuste de inventario que baje del mínimo (#90): **debe funcionar**
Q "EXEC sp_rename 'dbo.N_off','Notificaciones'"

# §2.f: 'saldos vencidos' no genera nada, y está documentado
Q "SELECT name FROM sys.columns WHERE object_id=OBJECT_ID('Facturas') AND name='FechaVencimiento'"

# fechas: 'próximo' y 'atrasado' en día del taller
Q "SELECT TOP 3 Mensaje, FechaGeneracion,
      FechaGeneracion AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time' AS Local
   FROM Notificaciones ORDER BY NotificacionID DESC"
```

Checklist antes de pedir revisión:

- [ ] **`grep` confirma un solo `INSERT INTO Notificaciones`** en todo `sql/procedimientos/` (§2.a)
- [ ] El `INSERT` directo del #90 fue **reemplazado por la llamada**, y el inventario sigue notificando
- [ ] `sp_Notificaciones_MarcarLeida` quedó **generalizado y en un solo archivo** (§2.a)
- [ ] Los nueve tipos sembrados con `NOT EXISTS`, **reusando** `Existencia mínima` (§2.g)
- [ ] **El barrido corrido tres veces no duplica** (§2.c): probado
- [ ] La regla de re-notificación tras la lectura está **decidida y escrita** (§2.c)
- [ ] El chequeo de existencia está **dentro** del procedimiento que inserta, no en la API (§2.c)
- [ ] El mapa evento → permiso **validado**; las claves faltantes fallan ruidosamente en desarrollo (§2.d)
- [ ] Los usuarios **inactivos** no reciben (§2.d)
- [ ] Con `Notificaciones` caída, **la operación de negocio sigue** (§2.e): probado
- [ ] «Saldos vencidos» documentado como **pendiente de `Facturas.FechaVencimiento`** (§2.f)
- [ ] Fechas en día del taller, y **sin convertir las `date`** (§2.b)
- [ ] El disparador del barrido está documentado (§2.b)
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **El #90 ya escribe `Notificaciones`** (§2.a): consolidalo o quedan dos escritores.
2. **`sp_Notificaciones_MarcarLeida` ya existe** (§2.a): el #119 pide ese mismo nombre.
3. **Sin idempotencia la campana muere en dos días** (§2.c).
4. **Chequear en la API e insertar en SQL** es una carrera (§2.c).
5. **Una clave de permiso inexistente en el mapa da cero notificaciones en silencio** (§2.d).
6. **No hay notificación por rol** (§2.d): una fila por usuario.
7. **«Saldos vencidos» no es implementable** (§2.f): decilo.
8. **`date` vs `datetime2`** en el mismo barrido (§2.b).
9. **En el PR usar `Closes #118`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Ocho puntos y es un tiquete transversal: toca siete módulos. Si hay que partirlo, el corte natural es
**consolidación + idempotencia + tres eventos** primero, y los demás después — pero el motor (§2.a y §2.c)
no se parte: es lo que hace que los ocho eventos restantes sean después una consulta cada uno.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/118-notificaciones-automaticas
# ... trabajo
git add -A && git commit -m "feat(notificaciones): motor de notificaciones automaticas idempotentes (#118)"
git push -u origin feat/118-notificaciones-automaticas
```
