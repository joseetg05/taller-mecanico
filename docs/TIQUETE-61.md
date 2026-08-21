# Arranque — #61 Modificar y enviar cotización

> Documento de acción para el tiquete
> [#61 [COT-02/03]](https://github.com/joseetg05/taller-mecanico/issues/61).
> Leer antes: `docs/TIQUETE-60.md` y `docs/TIQUETE-56.md` (el estado que bloquea la edición).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `cotizaciones`.

---

## 1. Dónde encaja

Depende del #60. Repite el patrón del #56 —el estado decide si se puede editar— y agrega algo nuevo:
**"enviar al cliente"**, que es la primera acción del sistema que sugiere salir hacia afuera (§2.b).

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Modificar en borrador o enviada sin resolución | Por construir; **los nombres de estado hay que fijarlos** (§2.a) |
| 2 — Recalcular subtotal, impuestos y total al cambiar una línea | Por construir; **el cálculo es del servidor** (§2.a) |
| 3 — Registrar fecha de envío, estado `'Enviada'` y `'Cotización enviada al cliente.'` | Por construir; **no hay columna de fecha de envío** (§2.b) |
| 4 — `'No se puede modificar una cotización ya resuelta.'` | Por construir |
| 5 — `'No se pudo enviar la cotización, intente nuevamente.'` | Por construir |
| 6 — `sp_Cotizaciones_Actualizar`, `sp_Cotizaciones_RegistrarEnvio` | Por construir |
| 7 — Diseño | Por construir |

### a) Los estados y el recálculo

El criterio 1 habla de **"borrador o enviada sin resolución"** y el 4 de **"ya resuelta"**. Con el #62
(aprobada/rechazada) y el criterio 4 del #62 (vencida), los estados del módulo son al menos:
`Borrador`, `Enviada`, `Aprobada`, `Rechazada` y quizá `Vencida`.

`EstadosCotizaciones` está **vacía**, así que el #60 debería sembrarlos; si no lo hizo, acá se define la
lista completa —mirando también el #62 y el #64— y se siembra por nombre.

Lo de "resuelta": `Cotizacion` tiene `UsuarioResuelveID` y `FechaResolucion`, así que **"resuelta" se
puede leer de esos campos** además del estado. Conviene que la regla mire el estado (más claro) y que los
dos queden consistentes.

**El recálculo del criterio 2** es el mismo principio del #60: lo hace el servidor al guardar. En la
pantalla también se recalcula para que la persona vea el total mientras edita, pero **el valor guardado
es el que calcula SQL** — si el front manda un total y el servidor lo acepta, el documento puede quedar
con un total que no corresponde a sus líneas.

### b) "Enviar al cliente": qué significa y qué no

El criterio 3 pide tres cosas: **registrar la fecha de envío**, cambiar el estado y mostrar un mensaje.
No pide mandar un correo — y conviene no asumirlo, porque eso sería integrar un servicio de mail que el
proyecto no tiene y que nadie pidió.

El problema es la fecha: `Cotizacion` tiene `FechaEmision`, `FechaVencimiento` y `FechaResolucion`, **no
`FechaEnvio`**. Salidas:

- **`Bitacoras`**, como el resto de los "quién y cuándo" de esta fase (#50, #56, #57, #58). Consistente y
  auditado.
- **Reusar `FechaEmision`** como "fecha de envío": no, porque son cosas distintas y `FechaEmision` la fija
  el #60 al generar.

Recomendado: bitácora, con el patrón ya establecido. Y **si más adelante se quiere enviar por correo de
verdad**, que quede dicho que es otro tiquete: el criterio no lo pide.

Ojo también con qué significa "enviada" para el resto del flujo: el #62 resuelve cotizaciones, y conviene
decidir si **se puede aprobar una que nunca se envió**. El issue no lo dice; lo razonable es permitirlo
(el cliente puede aprobar en mostrador) y escribirlo.

### c) La edición de las líneas

El criterio 1 permite modificar **servicios, repuestos, cantidades, precios, descuentos y vencimiento**.
O sea que la edición reemplaza el detalle completo: mismo patrón que `sp_RolesXUsuarios_Asignar` (#24) y
`sp_PermisosXRoles_Asignar` (#23) — borrar lo que no viene y insertar lo nuevo, **en la misma
transacción** que el recálculo de totales.

Y una consecuencia del #60: **los precios de las líneas son los congelados**. Si acá se permite
editarlos, hay que aceptar que un precio editado a mano es tan válido como el del catálogo — es una
cotización, no una factura. Lo que **no** debería pasar es que al editar se "refresquen" los precios
contra el catálogo sin pedirlo: eso rompería la trazabilidad que el #47 verifica.

### d) El `Aprobado` por línea

`ServiciosXCotizaciones.Aprobado` y `ProductosXCotizaciones.Aprobado` son del #62. Si la edición
reemplaza las líneas, **se pierde lo que el #62 hubiera marcado** — pero eso está bien, porque el
criterio 4 impide editar una cotización ya resuelta. Vale verificar que las dos reglas juntas no dejen un
hueco: editar una `Enviada` sin resolución no debería poder pisar aprobaciones que no existen todavía.

---

## 3. Criterios de aceptación

1. Cuando la cotización está en estado borrador o enviada sin resolución, el sistema debe permitir
   modificar servicios, repuestos, cantidades, precios, descuentos y fecha de vencimiento (COT-02,
   RF-033).
2. Cuando se modifica cualquier línea, el sistema debe recalcular subtotal, impuestos y total
   automáticamente.
3. Cuando el usuario presiona 'Enviar al cliente', el sistema debe registrar la fecha de envío, cambiar
   el estado a `'Enviada'` y mostrar `'Cotización enviada al cliente.'` (COT-03).
4. Cuando la cotización ya fue aprobada o rechazada, el sistema no debe permitir modificarla: debe
   mostrar `'No se puede modificar una cotización ya resuelta.'`
5. Si el envío falla, el sistema debe mostrar `'No se pudo enviar la cotización, intente nuevamente.'` y
   mantener el estado anterior.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Cotizaciones_Actualizar`,
   `sp_Cotizaciones_RegistrarEnvio`—, versionados en `sql/procedimientos/cotizaciones.sql`; el ORM no debe
   emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Cotizaciones_Actualizar`**: valida el estado (criterios 1 y 4), reemplaza las líneas y
  **recalcula** subtotal, impuestos y total, todo en una transacción.
- **`sp_Cotizaciones_RegistrarEnvio`**: cambia el estado a `Enviada` y deja el registro de §2.b.
- **Front**: edición con recálculo en vivo, botón "Enviar al cliente" con su literal, y los botones
  escondidos cuando el estado no permite.
- **La decisión de §2.b** (dónde vive la fecha de envío y que no se manda correo), escrita.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1 y 2: cambiar una cantidad y ver los totales
Q "SELECT Subtotal, Impuestos, Total FROM Cotizacion WHERE CotizacionID=<id>"
curl -s -b $C -X PATCH $A/cotizaciones/<id> -H 'Content-Type: application/json' -d '{
  "productos":[{"productoId":1,"cantidad":5,"precioUnitario":12500}]}'
Q "SELECT Subtotal, Impuestos, Total FROM Cotizacion WHERE CotizacionID=<id>"

# el total mandado a mano se ignora
curl -s -b $C -X PATCH $A/cotizaciones/<id> -H 'Content-Type: application/json' -d '{"total":1}'
Q "SELECT Total FROM Cotizacion WHERE CotizacionID=<id>"

# criterio 3
curl -s -b $C -X POST $A/cotizaciones/<id>/envio
Q "SELECT e.Nombre FROM Cotizacion c JOIN EstadosCotizaciones e ON e.EstadoCotizacionID=c.EstadoCotizacionID WHERE c.CotizacionID=<id>"
Q "SELECT TOP 2 Accion, Descripcion, FechaHora FROM Bitacoras ORDER BY BitacoraID DESC"

# criterio 4: resolverla (#62) y después intentar editarla
curl -s -b $C -X POST $A/cotizaciones/<id>/resolucion -H 'Content-Type: application/json' -d '{"aprobada":true}'
curl -s -b $C -X PATCH $A/cotizaciones/<id> -H 'Content-Type: application/json' -d '{"descuentos":1000}'
```

Checklist antes de pedir revisión:

- [ ] Editable en borrador y en enviada sin resolución
- [ ] Ya resuelta → `'No se puede modificar una cotización ya resuelta.'`, **también por `curl`**
- [ ] Cambiar una línea recalcula subtotal, impuestos y total **en la base**
- [ ] Un total mandado por el cliente se ignora
- [ ] La edición **reemplaza** el detalle sin dejar líneas huérfanas
- [ ] Editar **no refresca** los precios contra el catálogo por su cuenta (§2.c)
- [ ] Enviar cambia a `Enviada`, deja el registro de la fecha y muestra el literal
- [ ] 5xx en el envío → el literal del criterio 5 y **el estado anterior intacto**
- [ ] Queda escrito dónde vive la fecha de envío y que **no** se manda correo (§2.b)
- [ ] Queda decidido si se puede aprobar una cotización nunca enviada
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **"Enviar" no es mandar un correo**: el criterio no lo pide, y asumirlo agrega una integración que
   nadie pidió.
2. **No hay `FechaEnvio`** (§2.b): bitácora, no reusar `FechaEmision`.
3. **El total lo calcula el servidor**, siempre.
4. **No refrescar precios al editar**: rompería la trazabilidad del #47.
5. **La regla del estado va en el procedimiento**, no en el botón.
6. **Los estados por nombre**; y si el #60 no los sembró, definir la lista completa mirando el #62 y el
   #64.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #61`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos: la edición con reemplazo de líneas y recálculo es la mitad, el envío es chico. **La decisión
que evita desbordarse es §2.b**: dejar claro que "enviar" es un cambio de estado con registro, no una
integración de correo.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/61-modificar-y-enviar-cotizacion
# ... trabajo
git add -A && git commit -m "feat(api): edicion y envio de cotizaciones (#61)"
git push -u origin feat/61-modificar-y-enviar-cotizacion
```
