# Arranque — #79 Modificar precio de servicio con autorización

> Documento de acción para el tiquete
> [#79 [SRV-03]](https://github.com/joseetg05/taller-mecanico/issues/79).
> Leer antes: `docs/TIQUETE-68.md` (§2.b: por qué el precio se copia a la línea) y
> `docs/TIQUETE-29.md` (la bitácora obligatoria).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `servicios`,
> `seguridad`, `auditoria`.

---

## 1. Dónde encaja

Es el único tiquete de servicios de este lote: **el #78 (registrar), el #80 y el #81 se delegaron**. Eso
importa mucho, porque este tiquete **necesita la pantalla de detalle del servicio que crea el #78**.

→ **Coordinalo.** Si el #78 todavía no está, este tiquete puede hacer **la API completa** y una acción
mínima; o esperar. Lo que no conviene es construir una pantalla de servicios en paralelo a la del #78:
van a chocar.

---

## 2. Punto de partida

Medido:

```
Servicios  ServicioID, CodigoInterno varchar(15), Nombre varchar(100),
           Descripcion varchar(300) NULL, CategoriaServicioID,
           PrecioBase decimal(9,2), ImpuestoID, Estado bit      — 6 filas
```

| Criterio | Estado |
|---|---|
| 1 — Permiso de modificar precios, 403 sin él | **No existe ninguna clave `servicios/*`** (§2.a) |
| 2 — Confirmar mostrando anterior y nuevo | Por construir |
| 3 — Bitácora con valor anterior y nuevo | **`Bitacoras` tiene las dos columnas justas** (§2.b) |
| 4 — Los documentos emitidos conservan su precio | **Ya está resuelto por el esquema** (§2.c) |
| 5 — Precio cero o negativo | Por construir |
| 6 — `sp_Servicios_ActualizarPrecio` con transacción | `servicios.sql` lo crea el #78 (§1) |

### a) No hay permisos de servicios todavía

Medido: los módulos con permisos sembrados son `permisos`, `usuarios`, `roles`, `clientes`, `vehiculos`,
`citas`, `recepciones`, `diagnosticos`, `cotizaciones`, `ordenes` e `inventario`. **`servicios` no
tiene ninguno.**

→ Las claves de servicios las crea el **#78**. Este tiquete necesita una **específica y distinta**:
**`servicios/modificar-precio`**, aparte de `servicios/modificar`. Es el punto del criterio 1 — se puede
poder editar el nombre de un servicio sin poder cambiar su tarifa.

Asignala **sólo a Administrador**. Y **coordiná con quien tome el #78** quién siembra qué, o van a
quedar dos semillas del mismo módulo.

### b) La bitácora acá cae justo, y es obligatoria

`Bitacoras` tiene **`ValoresAnteriores` y `ValoresNuevos`** (`varchar(max)`) más `TablaAfectada`,
`RegistroAfectadoID` y `TipoOperacion`. O sea que el criterio 3 se cumple **sin columnas nuevas**:

```sql
INSERT INTO Bitacoras (UsuarioID, FechaHora, DireccionIP, Modulo, Accion, TipoOperacion,
                       TablaAfectada, RegistroAfectadoID, ValoresAnteriores, ValoresNuevos, Descripcion)
VALUES (@UsuarioID, SYSUTCDATETIME(), @DireccionIP, 'servicios', 'Modificar precio', 'UPDATE',
        'Servicios', @ServicioID,
        CONCAT('{"precioBase":', @PrecioAnterior, '}'),
        CONCAT('{"precioBase":', @PrecioNuevo, '}'), @Descripcion);
```

Y **es obligatoria y transaccional**: `Servicios.PrecioBase` sólo guarda el precio *actual*, así que **el
precio anterior no existe en ningún otro lado**. Si la bitácora falla, `ROLLBACK` — o el precio viejo se
pierde para siempre. Es la regla de `docs/GUIA-TECNICA.md` §7.3 y el molde del #29.

**No hay tabla de histórico de precios** y no hace falta pedirla: la bitácora es el histórico.

### c) El criterio 4 ya está cumplido — comprobalo, no lo construyas

*"Los documentos ya emitidos deben conservar el precio que tenían"*. Medido, el esquema **ya lo
garantiza**: `ServiciosXOrdenTrabajo.PrecioUnitario` y `DetalleServiciosXFacturas.PrecioUnitario`
guardan **una copia** del precio, no una referencia a `Servicios.PrecioBase`. Es exactamente lo que el
#68 §2.b decidió.

→ Este tiquete **no tiene que hacer nada** para el criterio 4, más que **verificarlo**: cambiar el precio
y confirmar que una orden vieja sigue mostrando el precio viejo y su total sin cambios. Es una de las
verificaciones más valiosas del lote, porque atrapa el defecto contrario: si alguien en el #68 hubiera
leído el precio con un `JOIN` en vez de copiarlo, **cambiar una tarifa reescribiría el historial
completo del taller**.

Y ahí hay una excepción a mirar: **`ServiciosXCotizaciones` no tiene columna de precio** — sólo
`HorasManoObra` y `CostoManoObra`. Si alguna pantalla del #61/#62 calcula el total de una cotización
leyendo `Servicios.PrecioBase`, **ese total sí va a cambiar** al modificar el precio. **Medilo antes de
cerrar el tiquete**; si pasa, es un hallazgo para reportar, no para arreglar acá.

### d) El precio cero y el negativo

`PrecioBase` es `decimal(9,2)` **`NOT NULL`** y la base no impide el cero ni el negativo.

→ Validá en el procedimiento (`> 0`), no sólo en el DTO. Y en el front, `InputNumber` con `min={0}`
—recordá que **`InputNumber` confirma en el blur** (`docs/GUIA-TECNICA.md` §11.2): si se guarda mientras
el campo tiene foco, se manda el valor viejo. Es el defecto que apareció tres veces en el bloque
anterior.

---

## 3. Criterios de aceptación

1. Cuando el usuario no tiene el permiso de modificar precios, el sistema no debe mostrar la acción y
   la API debe rechazar el cambio con 403 (SRV-03, RF-043).
2. Cuando modifica el precio, el sistema debe pedir confirmación mostrando el precio anterior y el
   nuevo antes de aplicar el cambio.
3. Cuando el cambio se aplica, el sistema debe registrarlo en la bitácora con usuario, fecha, hora,
   valor anterior y valor nuevo (RF-071, AUD-01).
4. Cuando el precio cambia, los documentos ya emitidos deben conservar el precio que tenían: el cambio
   solo aplica a operaciones nuevas (RF-076, regla de negocio 8).
5. Cuando el precio ingresado es cero o negativo, el sistema debe mostrar
   `'El precio debe ser mayor a cero.'` y no guardar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Servicios_ActualizarPrecio`—, versionados en
   `sql/procedimientos/servicios.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **El permiso `servicios/modificar-precio`**, sólo para Administrador (§2.a), coordinado con el #78.
- **`sp_Servicios_ActualizarPrecio`**: valida `> 0`, lee el precio anterior **dentro** de la transacción
  (con `WITH (UPDLOCK)`, para que dos cambios simultáneos no registren el mismo «anterior»), hace el
  `UPDATE` y escribe la bitácora. `ROLLBACK` completo ante cualquier error.
- **`PATCH /servicios/:id/precio`** con `@RequierePermiso('servicios/modificar-precio')`.
- **Front**: la acción visible sólo con el permiso y un `confirmDialog` que muestre **anterior → nuevo**.
  Recordá el `style={{ maxWidth: '32rem' }}`: sin eso el diálogo ocupa toda la pantalla, que es el
  defecto que apareció tres veces en el bloque anterior.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT ServicioID, Nombre, PrecioBase FROM Servicios"

# criterio 1
curl -s -b /tmp/qam.txt -X PATCH $A/servicios/1/precio -H 'Content-Type: application/json' \
  -d '{"precioBase":50000}' -o /dev/null -w '%{http_code}\n'                     # 403

# criterio 5
curl -s -b $C -X PATCH $A/servicios/1/precio -H 'Content-Type: application/json' -d '{"precioBase":0}'
curl -s -b $C -X PATCH $A/servicios/1/precio -H 'Content-Type: application/json' -d '{"precioBase":-100}'

# criterios 2 y 3 — antes, guardá el total de una orden que use ese servicio
Q "SELECT o.OrdenTrabajoID, s.PrecioUnitario, s.Cantidad FROM ServiciosXOrdenTrabajo s
   JOIN OrdenesTrabajo o ON o.OrdenTrabajoID=s.OrdenTrabajoID WHERE s.ServicioID=1"
curl -s -b $C $A/ordenes/<id> | python3 -c 'import json,sys;print(json.load(sys.stdin)["total"])'

curl -s -b $C -X PATCH $A/servicios/1/precio -H 'Content-Type: application/json' -d '{"precioBase":99999}'
Q "SELECT TOP 1 ValoresAnteriores, ValoresNuevos, UsuarioID, FechaHora, TablaAfectada, RegistroAfectadoID
   FROM Bitacoras WHERE Modulo='servicios' ORDER BY BitacoraID DESC"

# criterio 4 — el total de la orden vieja NO cambió
curl -s -b $C $A/ordenes/<id> | python3 -c 'import json,sys;print(json.load(sys.stdin)["total"])'
# §2.c — y revisá la cotización, que no guarda precio
curl -s -b $C $A/cotizaciones/<id> | python3 -c 'import json,sys;print(json.load(sys.stdin)["total"])'

# criterio 6: ROLLBACK
Q "EXEC sp_rename 'dbo.Bitacoras','B_off'"
curl -s -b $C -X PATCH $A/servicios/2/precio -H 'Content-Type: application/json' -d '{"precioBase":123}'
Q "SELECT PrecioBase FROM Servicios WHERE ServicioID=2"       # sin cambio
Q "EXEC sp_rename 'dbo.B_off','Bitacoras'"

# y dejá los precios como estaban
```

Checklist antes de pedir revisión:

- [ ] `servicios/modificar-precio` es **distinto** de `servicios/modificar` (§2.a)
- [ ] El `confirmDialog` muestra **anterior → nuevo** y tiene `maxWidth`
- [ ] La bitácora guarda anterior y nuevo, y es **transaccional** (`ROLLBACK` verificado)
- [ ] **El total de una orden vieja no cambió** (§2.c) — verificado, no asumido
- [ ] Revisado si el total de una **cotización** cambia (§2.c); si cambia, **reportado**
- [ ] Cero y negativo rechazados **en el procedimiento**, no sólo en el DTO
- [ ] El precio anterior se lee **dentro** de la transacción, con candado
- [ ] Coordinado con el #78 quién siembra los permisos y quién crea `servicios.sql`
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **El #78 está delegado** (§1): coordiná la pantalla, el archivo SQL y la semilla de permisos.
2. **Clave de permiso propia** (§2.a), no `servicios/modificar`.
3. **La bitácora acá es obligatoria** (§2.b): el precio anterior no vive en ningún otro lado.
4. **El criterio 4 se verifica, no se construye** (§2.c) — y ojo con la cotización, que no guarda precio.
5. **`InputNumber` confirma en el blur** (§2.d).
6. **`confirmDialog` sin `maxWidth`** ocupa toda la pantalla.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #79`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y de esos, buena parte es **verificación** (§2.c). El código es corto; lo que hay que
resolver antes es la coordinación con el #78.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/79-modificar-precio-de-servicio
# ... trabajo
git add -A && git commit -m "feat(api): modificacion de precio de servicio con autorizacion y bitacora (#79)"
git push -u origin feat/79-modificar-precio-de-servicio
```
