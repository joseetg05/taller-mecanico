# Arranque — #116 Registrar reclamo de garantía

> Documento de acción para el tiquete
> [#116 [GAR-03]](https://github.com/joseetg05/taller-mecanico/issues/116).
> Leer antes: `docs/TIQUETE-115.md` (§2.b y §2.c: la notificación y la vigencia calculada) y
> `docs/GUIA-TECNICA.md` §11.4 (por qué la advertencia del criterio 2 no va en un `confirmDialog` con
> campo).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `garantias`.

---

## 1. Dónde encaja

Registra lo que el cliente reclama. Su continuación es el #117, y las dos mitades comparten la misma tabla.

---

## 2. Punto de partida

Medido — vacías:

```
ReclamosGarantias         ReclamoGarantiaID, GarantiaID NOTNULL, FechaReclamo datetime2 NOTNULL,
                          DescripcionProblema varchar **NULL**, Resolucion NULL, FechaResolucion NULL,
                          UsuarioRegistroID NOTNULL, EstadoReclamoGarantiaID NOTNULL
EstadosReclamosGarantias  EstadoReclamoGarantiaID, Nombre, Estado    — vacía
Notificaciones            … UsuarioDestinoID NOTNULL                  ← el criterio 4 (§2.c)
```

| Criterio | Estado |
|---|---|
| 1 — Garantía, fecha, descripción, estado inicial | Todo tiene columna |
| 2 — Advertir si la garantía está vencida y **seguir de todos modos** | La vigencia se calcula (§2.a) |
| 3 — Sin descripción → literal | **La columna es nullable**: la regla es de la API (§2.b) |
| 4 — Estado pendiente y **notificar a quienes pueden resolver** | Requiere resolver «quiénes» (§2.c) |
| 5 — Fallo → conservar los datos ingresados | Front (§2.d) |
| 6 — `sp_ReclamosGarantias_Insertar` | En `garantias.sql`; el criterio **no** pide transacción (§2.c) |

### a) El criterio 2 es una advertencia, no un bloqueo

*«¿Desea registrar el reclamo de todos modos?»* → El reclamo sobre una garantía vencida **se puede
registrar**. O sea: la API **no** debe rechazarlo, y el front pregunta antes.

Dos cosas que se hacen mal seguido:

- **La vigencia se calcula por fecha** (#115 §2.c), no se le cree al `EstadoGarantiaID` guardado, que nadie
  actualiza al vencer. Si acá se consulta el estado almacenado, la advertencia no aparece nunca.
- **Que la advertencia sea sólo del front es frágil**: un `curl` la salta. → Devolvé la vigencia en el
  detalle de la garantía (ya sale del #115) y **dejá que el DTO traiga un `confirmadoVencida: boolean`**:
  si la garantía está vencida y ese campo no viene, la API responde 409 con el mensaje del criterio 2; con
  el campo en `true`, guarda. Así la regla vive en el servidor y el front sólo la muestra. Es el mismo
  patrón de «dos caminos» que el #77 usó con `@OmitirPendientes`.

### b) `DescripcionProblema` es nullable, y el criterio 3 la exige

La columna permite nulos, así que la obligatoriedad tiene que estar en **el DTO y en el procedimiento**, no
en la base. Poné las dos: `@IsNotEmpty()` en el DTO y un `THROW` en el procedimiento con el literal exacto.
Que la base lo permita no significa que el sistema deba.

Y ojo con el largo: es `varchar`, verificá el tamaño real con
`SELECT max_length FROM sys.columns` antes de decidir el `@MaxLength`. Si es corto, el front tiene que
avisar mientras el usuario escribe, no al enviar.

### c) El criterio 4: «notificar a los usuarios con permiso para resolverlo»

Esto es lo genuinamente difícil del tiquete, y son tres problemas encadenados:

1. **Quiénes.** «Con permiso para resolverlo» = los usuarios cuyos roles tienen la clave
   `garantias/resolver` — la que el #117 necesita y que **hoy no existe** (medido: no hay ninguna clave de
   garantías). → La consulta es `Usuarios` → `Roles` → `PermisosXRoles` → `Permisos`, y hay que coordinar el
   nombre de la clave con el #114 y el #117 **una sola vez**.
   Si nadie tiene el permiso, **no es un error**: cero notificaciones y el reclamo se guarda igual.
2. **Cómo.** `Notificaciones.UsuarioDestinoID` es `NOT NULL` → **una fila por usuario destino**. No hay
   notificación «para un rol». Con `TablaReferencia = 'ReclamosGarantias'` y
   `RegistroReferenciaID = <id del reclamo>` para que la campana pueda enlazar.
   Y `TiposNotificaciones` necesita un tipo `Reclamo de garantía` sembrado con `NOT EXISTS`, coordinado con
   el #91, el #115 y el #118 para no terminar con cuatro nombres parecidos.
   **Si el #118 ya tiene `sp_Notificaciones_Insertar`, usalo**; no escribas la tabla directo.
3. **Si falla, ¿falla el reclamo?** El criterio 6 **no pide transacción** para este procedimiento, a
   diferencia de casi todos los demás del rango. → Lectura razonable: el reclamo es lo importante y la
   notificación es **best-effort** (regla del #79: el dato del reclamo vive en su tabla, no en la
   notificación). **Pero envolvé el `INSERT` del reclamo y de las notificaciones en una transacción de
   todos modos** —cuesta nada— y hacé que un fallo de notificación **no** revierta el reclamo: `TRY/CATCH`
   alrededor de esa parte. Escribí en el PR cuál elegiste.

### d) El criterio 5 es del front y se olvida siempre

*«Conservar los datos ingresados»* → si la API falla, **el diálogo no se cierra y el texto sigue ahí**. El
patrón contrario —cerrar y limpiar en el `finally`— le borra al usuario un párrafo que acaba de escribir.
Limpiá sólo en el camino de éxito.

Y el criterio 2 necesita un `Dialog` propio: un `confirmDialog` **no puede hospedar un campo de texto
obligatorio** (guía §11.4), y acá hay una descripción larga más una confirmación.

### e) La semilla de estados

`EstadosReclamosGarantias` vacía. El criterio 4 pide «pendiente» y el #117 va a necesitar los de cierre. →
Sembrá acá: `Pendiente`, `Procede`, `No procede` —los tres que los dos tiquetes usan— con `NOT EXISTS`.
**Los nombres son el contrato del #117**; acordalos antes.

`EstadoReclamoGarantiaID` **sí** lleva `ID`, a diferencia de `TipoCuberturaGarantia` del #114. En el mismo
archivo hay de las dos formas: cuidado al copiar.

---

## 3. Criterios de aceptación

1. Cuando el usuario registra un reclamo, el sistema debe pedir la garantía relacionada, la fecha del
   reclamo, la descripción del problema reportado y el estado inicial (GAR-03, RF-066).
2. Cuando la garantía está vencida, el sistema debe advertir
   `'La garantía está vencida. ¿Desea registrar el reclamo de todos modos?'` antes de continuar.
3. Cuando intenta guardar sin descripción del problema, el sistema debe mostrar
   `'Debe describir el problema reportado.'` y no guardar.
4. Cuando el reclamo se registra, el sistema debe dejarlo en estado pendiente y notificar a los usuarios con
   permiso para resolverlo (RF-067).
5. Si el registro falla, el sistema debe mostrar `'No se pudo registrar el reclamo, intente nuevamente.'` y
   conservar los datos ingresados.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos almacenados
   creados en este mismo tiquete —`sp_ReclamosGarantias_Insertar`—, versionados en
   `sql/procedimientos/garantias.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **Las tres semillas de `EstadosReclamosGarantias`** (§2.e) y el tipo de notificación (§2.c).
- **`sp_ReclamosGarantias_Insertar`**: valida garantía existente, descripción (criterio 3), la confirmación
  de vencida (§2.a), inserta en estado `Pendiente` y genera las notificaciones (§2.c).
- **`POST /garantias/:id/reclamos`** con `garantias/registrar`, DTO con `descripcionProblema` obligatoria y
  `confirmadoVencida`.
- **Front**: en el detalle de la garantía, el `Dialog` con la descripción, la advertencia del criterio 2 y el
  manejo de error que **no borra lo escrito** (§2.d).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt; O='Origin: http://localhost:3000'
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT EstadoReclamoGarantiaID, Nombre FROM EstadosReclamosGarantias"
Q "SELECT max_length FROM sys.columns WHERE object_id=OBJECT_ID('ReclamosGarantias') AND name='DescripcionProblema'"
Q "SELECT TipoNotificacionID, Nombre FROM TiposNotificaciones"

# criterio 3
curl -s -b $C -X POST $A/garantias/1/reclamos -H "$O" -H 'Content-Type: application/json' -d '{}'

# criterio 2: garantía vencida, sin confirmar
Q "UPDATE Garantias SET FechaVencimiento='2020-01-01' WHERE GarantiaID=1"
curl -s -b $C -X POST $A/garantias/1/reclamos -H "$O" -H 'Content-Type: application/json' \
  -d '{"descripcionProblema":"Vuelve a sonar el freno"}' -w '\n%{http_code}\n'     # **409** con el literal
curl -s -b $C -X POST $A/garantias/1/reclamos -H "$O" -H 'Content-Type: application/json' \
  -d '{"descripcionProblema":"Vuelve a sonar el freno","confirmadoVencida":true}'  # **guarda**

# criterios 1 y 4
Q "SELECT ReclamoGarantiaID, GarantiaID, FechaReclamo, EstadoReclamoGarantiaID, UsuarioRegistroID FROM ReclamosGarantias"
Q "SELECT n.UsuarioDestinoID, n.Mensaje, n.TablaReferencia, n.RegistroReferenciaID, n.NotificacionLeida
   FROM Notificaciones n ORDER BY n.NotificacionID DESC"
# una fila por usuario con el permiso de resolver:
Q "SELECT u.UsuarioID FROM Usuarios u JOIN PermisosXRoles pr ON pr.RolID = u.RolID
   JOIN Permisos p ON p.PermisoID = pr.PermisoID WHERE p.Nombre = 'garantias/resolver'"

# §2.c punto 1: sin nadie con el permiso, el reclamo se guarda igual
Q "SELECT * INTO #bk FROM PermisosXRoles WHERE PermisoID IN (SELECT PermisoID FROM Permisos WHERE Nombre='garantias/resolver');
   DELETE FROM PermisosXRoles WHERE PermisoID IN (SELECT PermisoID FROM Permisos WHERE Nombre='garantias/resolver')"
curl -s -b $C -X POST $A/garantias/2/reclamos -H "$O" -H 'Content-Type: application/json' \
  -d '{"descripcionProblema":"Otro caso"}' -w '\n%{http_code}\n'     # 201
# (restaurar la asignación después)

# criterio 5: el diálogo conserva el texto — verificar en el navegador
Q "EXEC sp_rename 'dbo.ReclamosGarantias','RG_off'"
# intentar guardar desde la pantalla: aparece el literal y **el texto sigue escrito**
Q "EXEC sp_rename 'dbo.RG_off','ReclamosGarantias'"
```

Checklist antes de pedir revisión:

- [ ] La vigencia se **calcula por fecha**, no se lee del estado guardado (§2.a)
- [ ] La advertencia del criterio 2 **vive en el servidor** (409 + `confirmadoVencida`), no sólo en el front
- [ ] La descripción es obligatoria en **DTO y procedimiento** (§2.b), con el literal exacto
- [ ] El `@MaxLength` coincide con el largo real de la columna
- [ ] Las notificaciones son **una fila por usuario**, con `TablaReferencia` y `RegistroReferenciaID` (§2.c)
- [ ] **Nadie con el permiso ⇒ cero notificaciones, reclamo guardado** (§2.c)
- [ ] Un fallo de notificación **no** revierte el reclamo, y el PR dice qué se eligió (§2.c)
- [ ] El tipo de notificación **coordinado** con el #91, el #115 y el #118 (§2.c)
- [ ] Las tres semillas de estado, con los nombres acordados con el #117 (§2.e)
- [ ] `EstadoReclamoGarantiaID` **con** `ID` (§2.e)
- [ ] El error **no borra lo escrito** (§2.d), verificado en el navegador
- [ ] `Dialog` propio, no `confirmDialog` (guía §11.4)
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **Creerle al estado de la garantía** (§2.a): la advertencia no aparecería nunca.
2. **La advertencia sólo en el front** (§2.a): un `curl` la salta.
3. **La columna nullable no es permiso para guardar vacío** (§2.b).
4. **No hay notificación por rol** (§2.c): una fila por usuario.
5. **La clave `garantias/resolver` todavía no existe** (§2.c): coordinala con el #114 y el #117.
6. **Escribir `Notificaciones` directo** si el #118 ya tiene su procedimiento (§2.c).
7. **Limpiar el formulario en el `finally`** (§2.d): le borra el texto al usuario.
8. **En el PR usar `Closes #116`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y tres se van en el criterio 4. Si el bloque de notificaciones (#118–#120) no existe todavía,
implementá la inserción acá con el tipo sembrado y **dejá anotado** que el #118 debe absorberla.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/116-registrar-reclamo-garantia
# ... trabajo
git add -A && git commit -m "feat(garantias): registro de reclamos de garantia con notificacion (#116)"
git push -u origin feat/116-registrar-reclamo-garantia
```
