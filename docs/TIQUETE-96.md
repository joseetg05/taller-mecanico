# Arranque — #96 Consultar compras y saldos del proveedor

> Documento de acción para el tiquete
> [#96 [PRV-06/07]](https://github.com/joseetg05/taller-mecanico/issues/96).
> Leer antes: `docs/TIQUETE-43.md` (el historial del cliente, que es el espejo de este tiquete) y
> `docs/TIQUETE-72.md` (§2.c: cómo se calcula «vencida»).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `proveedores`.

---

## 1. Dónde encaja

Es **el espejo del #43**: allá el historial de un cliente, acá el de un proveedor. Dos pestañas de sólo
lectura sobre el detalle del #94.

Y comparte su problema principal: **la tabla que tiene que leer está vacía** hasta que exista el módulo
de compras (#97 al #100).

---

## 2. Punto de partida

Medido:

```
Compras  CompraID, CodigoCompra varchar(20), ProveedorID, NumFacturaProveedor varchar(30) NULL,
         Fecha datetime2, Subtotal, Impuestos, Descuentos, Total, SaldoPendiente decimal(12,2),
         EstadoCompraID, UsuarioID          — 0 filas

EstadosCompras  EstadoCompraID, Nombre, Estado   — 0 filas
```

| Criterio | Estado |
|---|---|
| 1 — Compras con número, fecha, total, saldo y estado | **Todas las columnas existen** |
| 2 — Total adeudado y las compras con saldo | `SaldoPendiente` está en la tabla: no hay que calcularlo |
| 3 — Filtros con paginación | Molde del #72 |
| 4 — Destacar la compra **vencida** | **Ahí está el trabajo real** (§2.a) |
| 5 — Literal y reintentar | Por construir |
| 6 — Dos procedimientos | En `proveedores.sql`, que crea el #94 |

### a) «Vencida según sus condiciones de pago» — y las condiciones son texto libre

El criterio 4 es el único que no sale de leer columnas. Y choca con lo medido:
`Proveedores.CondicionesPago` es **`varchar(100)` libre**. Adentro va a haber «Crédito 30 días»,
«30 días», «Contado», «15/30» y lo que a cada quien se le ocurra.

**No se puede calcular un vencimiento a partir de ese texto sin adivinar.** Y adivinar acá significa
marcar como vencida una compra que no lo está, delante de un proveedor.

Tres salidas:

1. **Pedir `Compras.FechaVencimiento date NULL`** —el dato que la compra debería llevar— y calcular
   `FechaVencimiento < hoy AND SaldoPendiente > 0`. Es lo correcto: el plazo se fija **al comprar**, y
   una compra no debería depender de que nadie edite después el texto del proveedor.
2. **Pedir `Proveedores.DiasCredito INT NULL`** y derivar `Fecha + DiasCredito`. Menos preciso —cambiar
   el plazo del proveedor movería los vencimientos históricos— pero más barato.
3. **Extraer el número del texto** con `PATINDEX`. Funciona en la demo y falla el día que alguien escriba
   «treinta días».

→ **Recomendación: la 1, y no bloquear.** Mientras la columna no exista, mostrá las compras con
**saldo mayor a cero** ordenadas por fecha ascendente —lo más viejo primero, que es lo que en la práctica
se paga antes— y **decí en el PR que el criterio 4 quedó sin la marca de vencida y por qué**. Es más
honesto que una marca que puede estar mal.

Y si el equipo elige la 3, que el aviso de la pantalla diga *«estimado según las condiciones de pago»*.

### b) `EstadosCompras` está vacía: la lista va a mostrar el estado en blanco

Los estados los siembra el #97 (o el #98). Hasta entonces cualquier compra que exista tendría
`EstadoCompraID` apuntando a nada.

→ Esta pantalla usa `LEFT JOIN` y muestra un guion, no `INNER JOIN`: con `INNER` la compra
**desaparecería** de la lista por no tener estado, que es el defecto más silencioso posible en una
pantalla de saldos —falta plata y nadie ve por qué—.

### c) Los totales: sumar en el procedimiento, no en la pantalla

El criterio 2 pide «el total adeudado». Ya pasó tres veces en este proyecto que el mismo número se sume
en dos lugares y dé distinto (#43, #47, #72).

→ `sp_Proveedores_ObtenerSaldos` devuelve **el total y el detalle en la misma llamada**, y la pantalla
sólo muestra. Nada de `reduce` en el front sobre una lista paginada: con paginación, sumaría la página.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre la pestaña de compras, el sistema debe listar las compras del proveedor con
   número, fecha, total, saldo pendiente y estado (PRV-06, RF-051).
2. Cuando abre la pestaña de saldos, el sistema debe mostrar el total adeudado al proveedor y el detalle
   de las compras con saldo mayor a cero (PRV-07).
3. Cuando filtra por rango de fechas o estado, el sistema debe actualizar el resultado con ordenamiento
   y paginación (RF-078).
4. Cuando una compra está vencida según sus condiciones de pago, el sistema debe destacarla visualmente.
5. Si la consulta falla, el sistema debe mostrar
   `'No se pudo cargar la información del proveedor, intente nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Proveedores_ListarCompras`,
   `sp_Proveedores_ObtenerSaldos`—, versionados en `sql/procedimientos/proveedores.sql`; el ORM no debe
   emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Proveedores_ListarCompras`** con filtros de rango y estado, `LEFT JOIN` a los estados (§2.b), y
  fechas con `AT TIME ZONE` en los bordes del día.
- **`sp_Proveedores_ObtenerSaldos`**: total y detalle en una llamada (§2.c).
- **`GET /proveedores/:id/compras`** y **`GET /proveedores/:id/saldos`**, con `proveedores/consultar`.
- **Front**: las dos pestañas del detalle, el banner de fallo con `Reintentar` y —si la columna de
  vencimiento llega— la marca de vencida con su leyenda, como la de «atrasada» del #72.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# sin datos: las dos pestañas tienen que decirlo, no quedar en blanco
curl -s -b $C $A/proveedores/1/compras | python3 -m json.tool
curl -s -b $C $A/proveedores/1/saldos  | python3 -m json.tool

# con datos, hasta que el #97 exista: sembrar a mano y borrar después
Q "INSERT INTO EstadosCompras (Nombre, Estado) VALUES ('Confirmada', 1)"
Q "INSERT INTO Compras (CodigoCompra, ProveedorID, Fecha, Subtotal, Impuestos, Descuentos, Total, SaldoPendiente, EstadoCompraID, UsuarioID)
   VALUES ('COM-QA-1', 1, '2026-06-01', 100000, 13000, 0, 113000, 113000,
           (SELECT MIN(EstadoCompraID) FROM EstadosCompras), 1)"

curl -s -b $C $A/proveedores/1/saldos | python3 -c 'import json,sys;d=json.load(sys.stdin);print("total adeudado:",d["totalAdeudado"],"| compras:",len(d["compras"]))'

# §2.b: una compra con estado inexistente **no debe desaparecer**
Q "UPDATE Compras SET EstadoCompraID = 99999 WHERE CodigoCompra='COM-QA-1'"
curl -s -b $C $A/proveedores/1/compras | python3 -c 'import json,sys;print("filas:",len(json.load(sys.stdin)))'

# criterio 5
Q "EXEC sp_rename 'dbo.sp_Proveedores_ListarCompras','sp_PC_off'"
# abrir la pestaña: literal + Reintentar
Q "EXEC sp_rename 'dbo.sp_PC_off','sp_Proveedores_ListarCompras'"

# limpieza
Q "DELETE FROM Compras WHERE CodigoCompra='COM-QA-1'; DELETE FROM EstadosCompras"
```

Checklist antes de pedir revisión:

- [ ] `LEFT JOIN` al estado: **ninguna compra desaparece** por no tenerlo (§2.b)
- [ ] El total adeudado lo calcula **el procedimiento** (§2.c), no un `reduce` sobre la página
- [ ] Las dos pestañas vacías **dicen que no hay datos**
- [ ] El criterio 4 resuelto o **explicado en el PR** con su petición de esquema (§2.a)
- [ ] Los saldos se ordenan por fecha ascendente: lo más viejo primero
- [ ] El literal del criterio 5 con `Reintentar` que recupera
- [ ] Datos sembrados a mano **borrados**; `sys.tables` en **76**

---

## 6. Trampas

1. **«Vencida» no se puede calcular** con las condiciones de pago en texto libre (§2.a).
2. **`INNER JOIN` al estado esconde compras** (§2.b): el peor defecto posible en una pantalla de saldos.
3. **El total se suma en la base** (§2.c).
4. **Las dos tablas están vacías**: la pantalla se prueba sembrando a mano, y hay que limpiar.
5. **En el PR usar `Closes #96`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y conviene hacerlo **después del #97** aunque no dependa del código: probarlo sin compras
reales obliga a sembrar a mano, y así el criterio 4 se puede decidir viendo datos de verdad.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/96-compras-y-saldos-del-proveedor
# ... trabajo
git add -A && git commit -m "feat(proveedores): compras y saldos por proveedor (#96)"
git push -u origin feat/96-compras-y-saldos-del-proveedor
```
