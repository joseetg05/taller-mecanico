# Arranque — #112 Pagos parciales y cálculo de saldo

> Documento de acción para el tiquete
> [#112 [PAG-02/04]](https://github.com/joseetg05/taller-mecanico/issues/112).
> Leer antes: `docs/TIQUETE-107.md` (§2.b y §2.c) y `docs/TIQUETE-111.md` (§2.c). **Los tres tiquetes
> piden el mismo cálculo con tres nombres distintos**; este documento existe sobre todo para que no
> queden tres.
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `pagos`,
> `facturacion`.

---

## 1. Dónde encaja

Este es el tiquete que **hay que leer antes de escribir código**, porque la mayor parte de lo que pide ya
existe si el #107 y el #111 se hicieron bien. Lo genuinamente nuevo es el criterio 4 —anular un pago— y ahí
el esquema no ayuda.

---

## 2. Punto de partida

Medido:

```
PagosFacturas   PagoFacturaID, FacturaID, Monto, FormaPagoID, NumeroReferencia, FechaHora,
                UsuarioRecibeID, Observaciones
                → **sin EstadoPagoID, sin campo de anulación**
EstadosPagos    **3 filas sembradas**, y ninguna tabla las referencia
```

| Criterio | Estado |
|---|---|
| 1 — Saldo = total − suma de pagos | **Es exactamente el #107** (§2.a) |
| 2 — Mostrar facturado, pagado y saldo | Front + una consulta (§2.b) |
| 3 — Saldo cero → `Pagada` | **Es el criterio 2 del #107** (§2.a) |
| 4 — **Anular un pago** y recalcular | **No hay cómo anular un pago** (§2.c) |
| 5 — El saldo mostrado siempre cuadra; advertir discrepancias | Se puede, y es la parte útil del tiquete (§2.d) |
| 6 — `sp_Facturas_CalcularSaldo`, `pagos.sql` | **No lo dupliques** (§2.a) |

### a) `sp_Facturas_CalcularSaldo` y `sp_Facturas_ActualizarEstadoYSaldo` son lo mismo

El criterio 6 nombra `sp_Facturas_CalcularSaldo`. El #107 ya pidió
`sp_Facturas_ActualizarEstadoYSaldo` con el mismo cálculo y el mismo cambio de estado. Los criterios 1 y 3
de este tiquete son, palabra por palabra, los criterios 3 y 2 del #107.

→ **Un solo procedimiento.** Dos opciones honestas:

1. **Reusar el del #107** y en el PR decir: *«el criterio 6 se cumple con
   `sp_Facturas_ActualizarEstadoYSaldo`, creado en el #107; crear un segundo procedimiento con el mismo
   cálculo introduciría dos fuentes de verdad»*. ← **recomendada**
2. Si se quiere el nombre del tiquete, que `sp_Facturas_CalcularSaldo` sea **sólo lectura** (devuelve
   facturado, pagado y saldo calculado, sin escribir) y el que escribe siga siendo el del #107. También es
   defendible, y sirve para el criterio 5.

Lo que **no** puede pasar es que dos procedimientos escriban `Facturas.SaldoPendiente`. El proyecto ya pagó
ese precio con `ExistenciasProductos`: tres tiquetes escribiendo existencias, tres tiquetes para
desenredarlo. **Decilo explícitamente en el PR** para que la revisión no lo lea como un criterio omitido.

Si este tiquete se hace **antes** del #107, entonces el procedimiento nace acá y el #107 lo consume. Lo
importante es que haya uno.

### b) El criterio 2 es la pantalla, y ahí sí hay trabajo

Mostrar en el detalle **total facturado, total pagado y saldo pendiente**, más la lista de pagos. Tres
cuidados:

- **`FormasPago` puede estar vacía** si el #111 no se hizo aún → `LEFT JOIN`, o los pagos desaparecen.
- **Los montos con `decimal`**, formateados con `Moneda` de `ConfiguracionesGenerales`.
- **El total pagado se pide al servidor**, no se suma en el navegador con la página actual de una tabla
  paginada. Es el error que convierte un saldo correcto en uno inventado.

### c) El criterio 4 no se puede cumplir como está escrito

*«Cuando se anula un pago, el sistema debe recalcular el saldo…»* Pero `PagosFacturas` **no tiene
`EstadoPagoID`** ni ningún campo de anulación. Las únicas formas son:

1. **`DELETE` de la fila** → contradice la regla del proyecto de no borrar histórico (la misma razón por la
   que el #94 quedó sin borrado de proveedores y el #104 no borra la venta). **No.**
2. **Pedir `PagosFacturas.EstadoPagoID int NULL`** —FK a `EstadosPagos`, que **ya está sembrada con 3
   filas y no la usa nadie**: es evidentemente la intención original del esquema— más
   `MotivoAnulacion varchar(300) NULL`. ← **la petición correcta, y es la más fácil de defender de todo el
   rango**: la tabla de estados ya existe.
3. **Un pago negativo compensatorio.** Cuadra el saldo, no borra nada… y ensucia el arqueo de caja del #113
   con montos negativos que nadie pidió.

→ **Recomendación: pedir (2), y mientras no exista, no implementar la anulación de pagos.** Documentá el
criterio 4 como bloqueado por esquema —en el PR y en el tiquete— y **dejá el recálculo listo**: cuando la
columna llegue, anular es un `UPDATE` más una llamada al procedimiento de §2.a. Lo que no hay que hacer es
inventar el camino 1 o el 3 sin decirlo.

Y ojo: el #108 §2.c ya toma nota de esto desde el otro lado. La petición es una sola para los dos tiquetes.

### d) El criterio 5 es la parte más valiosa del tiquete

*«El saldo mostrado debe coincidir siempre con la diferencia real; cualquier discrepancia debe
advertirse.»* Eso es un **chequeo de integridad**, y es genuinamente útil porque atrapa errores del #107 y
del #111.

Implementación sensata: el procedimiento de lectura devuelve `SaldoPendiente` (el almacenado) **y** el
calculado; si difieren, la API lo marca y la pantalla muestra un aviso —no un error—: la factura se sigue
viendo. Y **registralo en la bitácora**, best-effort: una discrepancia es un síntoma que alguien tiene que
ver, y si sólo aparece en pantalla se pierde.

Con `decimal`, la comparación es exacta: no metas tolerancias, porque una tolerancia esconde justamente el
bug que este criterio busca.

---

## 3. Criterios de aceptación

1. Cuando se registra un pago menor al total, el sistema debe calcular automáticamente el saldo pendiente
   como total menos la suma de los pagos aplicados (PAG-02, PAG-04, RF-062).
2. Cuando quedan pagos parciales, el sistema debe mostrar en el detalle el total facturado, el total pagado
   y el saldo pendiente.
3. Cuando el saldo llega a cero, el sistema debe cambiar el estado de la factura a `'Pagada'`
   automáticamente.
4. Cuando se anula un pago, el sistema debe recalcular el saldo y devolver la factura al estado que
   corresponda.
5. Cuando el saldo pendiente se muestra, debe coincidir siempre con la diferencia real entre el total y los
   pagos registrados; cualquier discrepancia debe advertirse.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Facturas_CalcularSaldo`—, versionados en
   `sql/procedimientos/pagos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.

---

## 4. Lo que hay que construir

- **`sp_Facturas_CalcularSaldo`** de **sólo lectura** (§2.a opción 2): devuelve facturado, pagado, saldo
  almacenado y saldo calculado. Sirve al criterio 2 y al 5.
- **`GET /facturas/:id/saldo`** —o incorporarlo al detalle del #110, que es mejor: una llamada menos—.
- **Front**: la sección «Pagos y saldo» en el detalle de la factura, con los tres totales, la lista de
  pagos y el aviso de discrepancia (§2.d).
- **La petición de `EstadoPagoID` + `MotivoAnulacion`** anotada, y el criterio 4 documentado como
  bloqueado (§2.c).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT name FROM sys.columns WHERE object_id=OBJECT_ID('PagosFacturas')"   # ¿ya hay EstadoPagoID?
Q "SELECT EstadoPagoID, Nombre FROM EstadosPagos"

# §2.a: que no haya dos escritores del saldo
grep -rn "SaldoPendiente[[:space:]]*=" sql/procedimientos/*.sql
# **un solo** procedimiento debe aparecer con un UPDATE sobre SaldoPendiente

# criterios 1 y 2
Q "SELECT Total, SaldoPendiente FROM Facturas WHERE FacturaID=1"
curl -s -b $C $A/facturas/1/saldo | python3 -m json.tool
Q "SELECT f.Total, ISNULL(SUM(p.Monto),0) AS Pagado, f.Total-ISNULL(SUM(p.Monto),0) AS Calculado, f.SaldoPendiente
   FROM Facturas f LEFT JOIN PagosFacturas p ON p.FacturaID=f.FacturaID
   WHERE f.FacturaID=1 GROUP BY f.Total, f.SaldoPendiente"

# criterio 3: completar el saldo con el #111 y ver el estado
# criterio 5: **forzar una discrepancia a propósito**
Q "UPDATE Facturas SET SaldoPendiente = 12345 WHERE FacturaID = 1"
curl -s -b $C $A/facturas/1/saldo | python3 -m json.tool     # debe venir marcada la discrepancia
Q "SELECT TOP 2 Descripcion FROM Bitacoras ORDER BY BitacoraID DESC"
# y la pantalla la muestra como aviso, sin romperse
Q "EXEC sp_Facturas_ActualizarEstadoYSaldo @FacturaID=1, @UsuarioID=1"   # queda corregida

# §2.b: con FormasPago vacía los pagos siguen apareciendo
Q "SELECT COUNT(*) FROM FormasPago"
curl -s -b $C $A/facturas/1 | python3 -m json.tool | grep -ci pago

# criterio 6: sólo lectura
grep -n "INSERT\|UPDATE\|DELETE" sql/procedimientos/pagos.sql | grep -i CalcularSaldo || echo "solo lectura: correcto"
```

Checklist antes de pedir revisión:

- [ ] **`grep` confirma un solo `UPDATE` sobre `SaldoPendiente`** en todo `sql/procedimientos/` (§2.a)
- [ ] El PR **dice explícitamente** cómo se cumplen los criterios 1, 3 y 6 sin duplicar el #107 (§2.a)
- [ ] El total pagado lo calcula el servidor, no el navegador (§2.b)
- [ ] `LEFT JOIN` a `FormasPago` (§2.b)
- [ ] El criterio 4 está **documentado como bloqueado por esquema**, con la petición de `EstadoPagoID`
      anotada — y **no** se implementó con `DELETE` ni con pagos negativos (§2.c)
- [ ] La discrepancia del criterio 5 se **probó forzándola**, se ve como aviso y quedó en bitácora (§2.d)
- [ ] Sin tolerancias en la comparación de `decimal`
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **Crear un segundo procedimiento que escriba el saldo** (§2.a): es la trampa central del tiquete.
2. **El criterio 4 no es implementable hoy** (§2.c): pedí la columna, no inventes el camino.
3. **`DELETE` de un pago** (§2.c): contradice la regla de no borrar histórico.
4. **Sumar los pagos en el navegador** (§2.b).
5. **Tolerancias en la comparación** (§2.d): esconden el bug que el criterio busca.
6. **`FormasPago` vacía + `JOIN` interno** (§2.b).
7. **En el PR usar `Closes #112`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos en el tablero, pero **el trabajo real es menor** si el #107 y el #111 están hechos: la pantalla
del criterio 2 y el chequeo del criterio 5. Lo que hay que invertir es en **decir bien** por qué los
criterios 1, 3 y 6 no producen código nuevo, y por qué el 4 queda pendiente. Un PR que reimplemente todo
para «cumplir» es peor que uno que explique.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/112-saldo-y-pagos-parciales
# ... trabajo
git add -A && git commit -m "feat(pagos): saldo de factura y pagos parciales en el detalle (#112)"
git push -u origin feat/112-saldo-y-pagos-parciales
```
