# Arranque — #113 Consultar pagos

> Documento de acción para el tiquete
> [#113 [PAG-05]](https://github.com/joseetg05/taller-mecanico/issues/113).
> Leer antes: `docs/TIQUETE-110.md` (mismo molde de lista) y `docs/TIQUETE-44.md` (§2.b: la clave que no
> existe todavía).
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `pagos`.

---

## 1. Dónde encaja

Cierra el bloque de pagos y es **la pantalla de arqueo de caja**. Sólo lectura, con un criterio que pide un
permiso que no está sembrado.

---

## 2. Punto de partida

Medido:

```
PagosFacturas  PagoFacturaID, FacturaID, Monto, FormaPagoID, NumeroReferencia, FechaHora,
               UsuarioRecibeID, Observaciones
Permisos       42 pagos/registrar   ← **es la única clave de pagos**: no existe pagos/consultar
FormasPago     vacía hoy (la siembra el #111)
```

| Criterio | Estado |
|---|---|
| 1 — Siete columnas | Todas salen con tres `JOIN` (§2.a) |
| 2 — Filtros, orden, paginación | En SQL (§2.d) |
| 3 — **Total del período agrupado por forma de pago** | Es lo nuevo del tiquete (§2.b) |
| 4 — Sin permiso: opción oculta **y 403** | **La clave hay que crearla** (§2.c) |
| 5 — Literal de error + reintentar | Front |
| 6 — `sp_PagosFacturas_Listar` | En `pagos.sql`; sin escrituras |

### a) Las siete columnas y los `JOIN` que hay que hacer con cuidado

`fecha`, `factura relacionada`, `cliente`, `monto`, `forma de pago`, `número de referencia`, `usuario que
recibió`.

- **El cliente no está en `PagosFacturas`**: sale por `Facturas.ClienteID`. Dos saltos.
- **`FormasPago` está vacía** si el #111 no se hizo → **`LEFT JOIN`**, o la lista sale vacía y parece que no
  hay pagos. Es el mismo cuidado del #96 §2.b y del #110 §2.c; van tres.
- **`NumeroReferencia` es nullable** → en la tabla se ve como blanco, no como «null».
- **El usuario**: `UsuarioRecibeID` → `Usuarios`, y mostrá el nombre, no el id.
- **El pago combinado del #111 son N filas** (#111 §2.a) → un pago de dos formas se ve como **dos líneas**.
  Para el arqueo está bien, pero **decilo en el PR** para que no se lea como un bug de duplicados.

### b) El criterio 3 es lo nuevo: el arqueo por forma de pago

*«Debe mostrar el total cobrado en ese período agrupado por forma de pago.»* Dos decisiones:

1. **Dónde se calcula.** Con paginación, el navegador sólo ve una página → **el total lo devuelve el
   procedimiento**, sobre el rango filtrado completo, no sobre la página. Si esto se hace mal, el arqueo da
   cualquier cosa y nadie lo nota hasta que no cuadra la caja. Es el defecto más probable del tiquete.
2. **Qué rango.** El criterio dice «cuando se consulta un rango de fechas» → el total aplica **a los mismos
   filtros de la lista**, incluidos forma de pago y usuario. Si el usuario filtró por cajero, el arqueo es
   de ese cajero.

Devolvelo como una lista aparte en la misma respuesta —`{ datos, total, resumen: [{formaPago, monto,
cantidad}] }`— y pintalo con un `DataTable` chico o el footer agrupado de PrimeReact.

Y **el día del taller, no UTC**: `FechaHora` está en UTC y «el movimiento del día» significa el día local.
`AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time'` para los límites del rango —y también para
**agrupar por día** si se agrega esa vista—. Un arqueo desplazado seis horas es un arqueo mal hecho.

### c) El criterio 4 pide un permiso que no existe

Medido: la única clave de pagos es `pagos/registrar` (42). **No hay `pagos/consultar`.**

→ Hay que **crearla y asignarla**. Y la lección del #44: una clave sembrada en `Permisos` **sin fila en
`PermisosXRoles` da 403 hasta al administrador** — así que sembrar la clave sin la asignación deja la
pantalla inaccesible para todos, que es peor que no tener el permiso.

Las dos mitades del criterio: opción oculta en el menú **y** 403 en la API. Probá el `curl` con
`qa_operador` / `QaRev66!`; ocultar el menú no es autorizar.

Y como es un módulo nuevo en el front, revisá que la ruta `/pagos` esté en `apps/web/data/pantallas.ts` con
la clave correcta, o el menú y el guard no coinciden.

### d) Paginación, filtros y las trampas del front

`sp_PagosFacturas_Listar` recibe `@FormaPagoID`, `@UsuarioID`, `@Desde`, `@Hasta`, `@Pagina`,
`@TamanoPagina`; devuelve la página, **el total de filas** y **el resumen del criterio 3**. Junto con
facturas y ventas, es de las tablas que más crecen: paginar en el navegador no es opción.

Del front, lo que ya costó defectos: `filters` + `global` + `useMemo`, nunca `globalFilter` (guía §11.1);
**ningún id de forma de pago en `apps/web/data/`** (§11.5) —vienen del servidor—; y el mock de
`services/local/` puede ser más pobre pero **nunca más permisivo**: si la API pagina y resume, el mock
pagina y resume.

`FOR JSON PATH` si el resumen viaja anidado: omite claves nulas (`?? null`) y emite datetimes sin zona
(`enIsoUtc` en `apps/api/src/common/fechas.ts`).

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/pagos`, el sistema debe listar fecha, factura relacionada, cliente, monto,
   forma de pago, número de referencia y usuario que recibió el pago (PAG-05, RF-062).
2. Cuando filtra por forma de pago, usuario o rango de fechas, el sistema debe actualizar la lista con
   ordenamiento y paginación (RF-078).
3. Cuando se consulta un rango de fechas, el sistema debe mostrar el total cobrado en ese período agrupado
   por forma de pago.
4. Cuando el usuario no tiene permiso de consultar pagos, el sistema no debe mostrar la opción y la API debe
   rechazar con 403.
5. Si la consulta falla, el sistema debe mostrar `'No se pudieron cargar los pagos, intente nuevamente.'` y
   ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_PagosFacturas_Listar`—, versionados en
   `sql/procedimientos/pagos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_PagosFacturas_Listar`**: filtros como parámetros, `OFFSET/FETCH`, total de filas y **el resumen por
  forma de pago sobre el rango completo** (§2.b). Cero escrituras.
- **La clave `pagos/consultar`** sembrada **y asignada** en `PermisosXRoles` (§2.c).
- **`GET /pagos`** con esa clave.
- **La entrada en `apps/web/data/pantallas.ts`** para `/pagos`.
- **Front**: `/pagos` con la tabla, los tres filtros, el bloque de arqueo por forma de pago y el estado de
  error con reintento.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt; O='Origin: http://localhost:3000'
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT PermisoID, Nombre FROM Permisos WHERE Nombre LIKE 'pagos%'"
Q "SELECT p.Nombre, r.Nombre FROM PermisosXRoles pr
   JOIN Permisos p ON p.PermisoID=pr.PermisoID JOIN Roles r ON r.RolID=pr.RolID
   WHERE p.Nombre='pagos/consultar'"

# criterio 1
curl -s -b $C "$A/pagos?pagina=1&tamano=10" | python3 -m json.tool | head -40

# criterio 2: la paginación es del servidor
curl -s -b $C "$A/pagos?pagina=1&tamano=1" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(len(d["datos"]),d.get("total"))'
curl -s -b $C "$A/pagos?formaPagoId=1"
curl -s -b $C "$A/pagos?usuarioId=1"
curl -s -b $C "$A/pagos?desde=2026-08-01&hasta=2026-08-31"

# criterio 3: **el resumen es del rango, no de la página**
curl -s -b $C "$A/pagos?desde=2026-08-01&hasta=2026-08-31&pagina=1&tamano=1" | python3 -m json.tool
Q "SELECT fp.Nombre, SUM(p.Monto) AS Total, COUNT(*) AS Cantidad
   FROM PagosFacturas p LEFT JOIN FormasPago fp ON fp.FormaPagoID = p.FormaPagoID
   WHERE p.FechaHora AT TIME ZONE 'UTC' AT TIME ZONE 'Central America Standard Time'
         >= '2026-08-01' GROUP BY fp.Nombre"
# los montos del resumen deben coincidir con esta consulta

# §2.a: con FormasPago vacía los pagos no desaparecen
Q "SELECT COUNT(*) FROM FormasPago"
curl -s -b $C "$A/pagos" | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["datos"]))'

# criterio 4
curl -s -c /tmp/op.txt -X POST $A/auth/login -H "$O" -H 'Content-Type: application/json' \
  -d '{"usuario":"qa_operador","contrasena":"QaRev66!"}' -o /dev/null
curl -s -b /tmp/op.txt "$A/pagos" -w '\n%{http_code}\n'        # **403**, y el menú sin la opción

# criterio 5
Q "EXEC sp_rename 'dbo.PagosFacturas','P_off'"
curl -s -b $C "$A/pagos" -o /dev/null -w '%{http_code}\n'      # y la pantalla muestra el literal
Q "EXEC sp_rename 'dbo.P_off','PagosFacturas'"

# criterio 6: cero escrituras
grep -n "INSERT\|UPDATE\|DELETE" sql/procedimientos/pagos.sql | grep -i Listar || echo "solo lectura: correcto"
```

Checklist antes de pedir revisión:

- [ ] **`pagos/consultar` sembrada Y asignada** en `PermisosXRoles` (§2.c) — sin la asignación nadie entra
- [ ] El 403 probado con `curl`, no sólo el menú oculto
- [ ] `/pagos` registrada en `pantallas.ts` con la misma clave
- [ ] **El resumen del criterio 3 es del rango filtrado, no de la página**, verificado con `tamano=1` (§2.b)
- [ ] El rango y la agrupación usan el **día del taller**, no UTC (§2.b)
- [ ] `LEFT JOIN` a `FormasPago` (§2.a)
- [ ] El pago combinado se ve como N líneas, y el PR lo aclara (§2.a)
- [ ] Paginación y filtros **en SQL** (§2.d)
- [ ] Filtro global con `filters` + `useMemo`; ningún id de forma de pago en el front
- [ ] El mock pagina **y** resume igual que la API
- [ ] El literal del criterio 5 se ve, con reintento
- [ ] Cero escrituras; `sys.tables` en **76**

---

## 6. Trampas

1. **`pagos/consultar` no existe** (§2.c): crearla **y** asignarla; la clave sola bloquea a todos.
2. **Resumir la página en lugar del rango** (§2.b): el arqueo da mal y no se nota.
3. **Agrupar por día en UTC** (§2.b): el arqueo queda corrido seis horas.
4. **`FormasPago` vacía + `JOIN` interno** (§2.a): la lista sale vacía.
5. **El combinado son N filas** (§2.a): no es un duplicado.
6. **Paginar en el navegador** (§2.d).
7. **Ids del front** (guía §11.5) y **filtro global** (§11.1).
8. **En el PR usar `Closes #113`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos. El molde es el #110; lo nuevo es el resumen del criterio 3 y el permiso.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/113-consultar-pagos
# ... trabajo
git add -A && git commit -m "feat(pagos): consulta de pagos con arqueo por forma de pago (#113)"
git push -u origin feat/113-consultar-pagos
```
