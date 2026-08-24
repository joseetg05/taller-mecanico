# Arranque — #104 Anular venta con autorización

> Documento de acción para el tiquete
> [#104 [VTA-06]](https://github.com/joseetg05/taller-mecanico/issues/104).
> Leer antes: `docs/TIQUETE-99.md` (anular compra: es el tiquete hermano, mismo molde) y
> `docs/TIQUETE-44.md` (§2.b, por qué una clave sin fila en `PermisosXRoles` da 403 hasta al admin).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `ventas`,
> `seguridad`, `auditoria`.

---

## 1. Dónde encaja

Gemelo del #99, con dos diferencias que importan: acá **el permiso ya existe** y **el motivo no tiene
columna donde guardarse**.

---

## 2. Punto de partida

Medido:

```
Permisos: 38 ventas/anular   ← **ya sembrado**
Ventas:   VentaID, CodigoVenta, ClienteID, OrdenTrabajoID, EmpleadoVendedorID, EmpleadoCajeroID,
          FechaHora, Subtotal, Impuestos, Descuentos, Total, FormaPagoID, EstadoVentaID
          → **no hay MotivoAnulacion, ni FechaAnulacion, ni UsuarioAnulaID**
```

| Criterio | Estado |
|---|---|
| 1 — Permiso, botón oculto y **403** | La clave existe; falta verificar `PermisosXRoles` (§2.a) |
| 2 — Confirmación **y motivo** | El motivo no se persiste en `Ventas` (§2.b) |
| 3 — Movimientos contrarios y estado `Anulada` | Molde del #99; delegación del #90 (§2.c) |
| 4 — Factura **pagada** bloquea | `PagosFacturas` y `EstadosFactura` existen (§2.d) |
| 5 — Bitácora con usuario, fecha, hora y motivo | **La bitácora es el único lugar** (§2.b) |
| 6 — `sp_Ventas_Anular` con transacción | En `ventas.sql` |

### a) La clave existe pero eso no basta

`ventas/anular` es el `PermisoID` 38. Pero la lección del #44 es que **una clave sin fila en
`PermisosXRoles` da 403 incluso al administrador**. Antes de dar el tiquete por terminado:

```sql
SELECT r.Nombre FROM PermisosXRoles pr JOIN Roles r ON r.RolID = pr.RolID WHERE pr.PermisoID = 38
```

Si eso vuelve vacío, el criterio 1 «debe mostrar el botón» no se cumple para nadie y hay que sembrar la
asignación —al menos Administrador, y Supervisor/Gerente según la historia—.

Y el criterio 1 pide **las dos mitades**: botón oculto en el front **y** 403 en la API. Probá con
`qa_operador` (contraseña `QaRev66!`) que el `curl` directo también rebota; ocultar el botón no es
autorizar.

### b) El motivo no tiene columna: la bitácora es el registro

`Ventas` no tiene `MotivoAnulacion`. El criterio 5 pide que el motivo quede en la bitácora, así que el
requisito **se cumple** — pero con una consecuencia: **el motivo sólo existe en `Bitacoras`**.

Y eso cambia dos cosas:

1. **La bitácora acá es obligatoria y transaccional**, no «mejor esfuerzo». Es exactamente la regla que el
   proyecto fijó en el #79: si el dato no vive en ningún otro lado, la bitácora falla junto con la
   operación. Ponela **dentro** de la transacción del procedimiento.
2. **El criterio 4 del #105** —«mostrar la venta anulada con su motivo»— tiene que leer de `Bitacoras`.
   Coordinalo con quien tome el #105, porque si no, ese criterio no tiene fuente.

Y la trampa de siempre: `Bitacoras.Descripcion` es `varchar(300)`. El motivo lo escribe el usuario →
**truncá a 300 contando el prefijo**, y **nada de caracteres fuera de CP1252** (`→` se guarda como `?`;
usá `->`). Ese defecto ya apareció en seis tiquetes.

→ Anotá la petición de `MotivoAnulacion varchar(300) NULL`, `FechaAnulacion datetime2 NULL` y
`UsuarioAnulaID int NULL` en `Ventas`. Es la misma petición que el #99 hizo para `Compras`: si se concede
una, se conceden las dos.

### c) Los movimientos contrarios, delegando

Criterio 3: devolver los productos al inventario **con movimientos contrarios, sin borrar el registro**.
El tipo: **el mismo `Devolución de cliente` del #103** —no inventes uno nuevo; el #99 tomó esa misma
decisión con `Devolución a proveedor`—, y el aumento **delegando** en
`sp_ExistenciasProductos_Actualizar` del #90.

Dos cuidados:

- **La venta ya anulada no se anula otra vez**, o el inventario sube dos veces. Validá el estado con
  `UPDLOCK` en la misma transacción.
- **Si la venta ya tuvo devoluciones (#103)**, esas líneas ya volvieron al inventario. Anular y devolver
  todo otra vez **duplica la existencia**. → Descontá lo ya devuelto, o —más simple y defendible—
  **no permitas anular una venta con devoluciones registradas** y decilo con un mensaje claro.
  **Elegí una y escribila en el PR**: es el defecto más probable de este tiquete.

### d) El criterio 4: qué es «factura pagada»

Medido: existen `PagosFacturas` y `EstadosFactura`. Dos formas de saber si está pagada: el estado, o
`SaldoPendiente = 0`.

→ **Recomendación: el estado** —`EstadoFactura` con nombre `Pagada`—, con `SaldoPendiente = 0` como
respaldo si la tabla de estados todavía está vacía (lo está hoy: la siembra el #102 o el #107). Es la
misma decisión del criterio 3 del #98: por estado, no reconstruyendo desde los movimientos.

Y el literal del criterio 4 remite al **#110** (anulación de facturas), que todavía no existe. Está bien:
el mensaje es correcto aunque el proceso llegue después.

---

## 3. Criterios de aceptación

1. Cuando el usuario tiene el permiso «Anular ventas o facturas», el sistema debe mostrar el botón
   `'Anular'`; en caso contrario no debe mostrarlo y la API debe rechazar con 403 (VTA-06, RF-056).
2. Cuando presiona `'Anular'`, el sistema debe pedir confirmación con `'¿Desea anular esta venta?'` y
   solicitar el motivo antes de continuar.
3. Cuando se confirma la anulación, el sistema debe devolver los productos al inventario mediante
   movimientos contrarios y cambiar el estado de la venta a `'Anulada'`, sin borrar el registro (RF-077).
4. Cuando la venta tiene una factura pagada asociada, el sistema no debe permitir la anulación directa:
   debe indicar `'La factura asociada está pagada; debe anularse mediante el proceso de anulación de
   facturas.'` (reglas de negocio 10 y 11).
5. Cuando se anula, el sistema debe registrar el evento en la bitácora con usuario, fecha, hora y motivo,
   y mostrar `'Venta anulada correctamente.'` (AUD-01).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Ventas_Anular`—, versionados en
   `sql/procedimientos/ventas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Ventas_Anular`** (`@VentaID`, `@Motivo`, `@UsuarioID`, `@DireccionIp`): valida estado con candado,
  factura pagada (§2.d), devoluciones previas (§2.c), delega los movimientos contrarios, cambia el estado
  y **escribe la bitácora dentro de la transacción** (§2.b).
- **`POST /ventas/:id/anular`** con `PermisosGuard` sobre `ventas/anular`, y `@Motivo` obligatorio en el
  DTO (`@MaxLength(300)`).
- **La asignación en `PermisosXRoles`** si falta (§2.a).
- **Front**: el botón condicionado al permiso —usá el helper de permisos existente, no una lista
  hardcodeada de roles— y un `Dialog` con el motivo (no `confirmDialog`, guía §11.4).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt; O='Origin: http://localhost:3000'
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# §2.a
Q "SELECT r.Nombre FROM PermisosXRoles pr JOIN Roles r ON r.RolID=pr.RolID WHERE pr.PermisoID=38"

# criterio 1: la mitad de la API, con un usuario sin el permiso
curl -s -c /tmp/op.txt -X POST $A/auth/login -H "$O" -H 'Content-Type: application/json' \
  -d '{"usuario":"qa_operador","contrasena":"QaRev66!"}' -o /dev/null
curl -s -b /tmp/op.txt -X POST $A/ventas/1/anular -H "$O" -H 'Content-Type: application/json' \
  -d '{"motivo":"prueba"}' -w '\n%{http_code}\n'          # **403**

# criterio 2: sin motivo, 400
curl -s -b $C -X POST $A/ventas/1/anular -H "$O" -H 'Content-Type: application/json' -d '{}'

# criterio 3
Q "SELECT ProductoID, ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=3"
curl -s -b $C -X POST $A/ventas/1/anular -H "$O" -H 'Content-Type: application/json' \
  -d '{"motivo":"Cliente se arrepintio"}'
Q "SELECT v.CodigoVenta, e.Nombre FROM Ventas v JOIN EstadosVentas e ON e.EstadoVentaID=v.EstadoVentaID"
Q "SELECT ProductoID, ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=3"   # subió
Q "SELECT COUNT(*) FROM Ventas WHERE VentaID=1"                                        # 1: no se borró

# §2.c: anular dos veces no vuelve a subir el inventario
curl -s -b $C -X POST $A/ventas/1/anular -H "$O" -H 'Content-Type: application/json' -d '{"motivo":"otra vez"}'
Q "SELECT ProductoID, ExistenciaActual FROM ExistenciasProductos WHERE ProductoID=3"   # igual

# criterio 5: el motivo completo, y sin '?'
Q "SELECT TOP 3 Descripcion, Fecha, UsuarioID FROM Bitacoras ORDER BY BitacoraID DESC"

# criterio 4: con la factura marcada como pagada
# criterio 6: ROLLBACK
Q "EXEC sp_rename 'dbo.Bitacoras','B_off'"
curl -s -b $C -X POST $A/ventas/2/anular -H "$O" -H 'Content-Type: application/json' \
  -d '{"motivo":"x"}' -o /dev/null -w '%{http_code}\n'
Q "SELECT EstadoVentaID FROM Ventas WHERE VentaID=2"     # **sin cambiar**: la bitácora es transaccional
Q "EXEC sp_rename 'dbo.B_off','Bitacoras'"
```

Checklist antes de pedir revisión:

- [ ] `PermisosXRoles` tiene la asignación, y el 403 se probó **con `curl`**, no sólo ocultando el botón
- [ ] El motivo llega **completo** a la bitácora, truncado a 300 y **sin caracteres fuera de CP1252**
- [ ] **La bitácora es transaccional acá** (§2.b), verificado con el renombre
- [ ] Anular dos veces **no** vuelve a subir el inventario (§2.c)
- [ ] La interacción con las devoluciones del #103 está **decidida y escrita en el PR** (§2.c)
- [ ] La factura pagada bloquea, con el literal exacto (§2.d)
- [ ] La venta **no se borra**
- [ ] La petición de `MotivoAnulacion`/`FechaAnulacion`/`UsuarioAnulaID` anotada, junto con la del #99
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **La clave existe; la asignación puede no** (§2.a): es el defecto del #44 otra vez.
2. **El motivo vive sólo en la bitácora** (§2.b) → obligatoria, transaccional, 300 caracteres, CP1252.
3. **Anular una venta con devoluciones duplica el inventario** (§2.c): la trampa principal.
4. **No inventes un tipo de movimiento**: reusá `Devolución de cliente`.
5. **«Pagada» se decide por estado** (§2.d), no reconstruyendo pagos.
6. **El #105 necesita leer este motivo**: avisale a quien lo tome.
7. **En el PR usar `Closes #104`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y casi todo es el #99 ya escrito. Lo nuevo es §2.c.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/104-anular-venta
# ... trabajo
git add -A && git commit -m "feat(ventas): anulacion de ventas con autorizacion y bitacora (#104)"
git push -u origin feat/104-anular-venta
```
