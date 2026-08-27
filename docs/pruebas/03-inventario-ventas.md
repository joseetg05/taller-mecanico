# Pruebas documentadas — Inventario, ventas y facturación (#145, PRU-03)

Sigue el criterio de `docs/GUIA-DE-PRUEBAS.md`: **un 200 no es una prueba**. Cada caso
compara lo que la API respondió contra el estado real de la base (existencias de
inventario, saldo de la factura/compra) antes y después de la operación.

**Entorno:** API contra el hosting real (`tiusr23pl.cuc-carrera-ti.ac.cr`), sesión
`admin`/`admin123` (rol Administrador, todos los permisos). Evidencia capturada con
`curl` el 2026-08-25. Se reutilizaron los datos de prueba insertados en esta misma
sesión (productos 13-18, compras 6-7, ventas 9-10, facturas 8-9).

---

## Índice

1. [Actualización de inventario al confirmar una compra](#1-actualización-de-inventario-al-confirmar-una-compra)
2. [Doble confirmación de una compra](#2-doble-confirmación-de-una-compra)
3. [Cobro: pago parcial y pago que completa el saldo](#3-cobro-pago-parcial-y-pago-que-completa-el-saldo)
4. [Rechazo de un pago que supera el saldo](#4-rechazo-de-un-pago-que-supera-el-saldo)
5. [Venta que dejaría existencia negativa, sin autorización](#5-venta-que-dejaría-existencia-negativa-sin-autorización)
6. [Anulación de venta: reversión completa del inventario](#6-anulación-de-venta-reversión-completa-del-inventario)
7. [Doble anulación de una venta](#7-doble-anulación-de-una-venta)
8. [Registro y anulación de una factura pendiente](#8-registro-y-anulación-de-una-factura-pendiente)
9. [Anulación de una compra confirmada: reversión del inventario](#9-anulación-de-una-compra-confirmada-reversión-del-inventario)
10. [Manejo de errores: mensajes claros, sin detalles internos](#10-manejo-de-errores-mensajes-claros-sin-detalles-internos)
11. [Resumen](#11-resumen)

---

## 1. Actualización de inventario al confirmar una compra

**Caso:** confirmar una compra a crédito debe sumar la cantidad comprada a la
existencia de la bodega indicada, y registrar el movimiento `Compra`.

**Pasos:**
1. `GET /api/inventario/existencias?productoId=17` (Batería 12V 65Ah) — estado antes.
2. `PATCH /api/compras/6/confirmar?bodegaId=1` (compra 6: proveedor Lubricantes del
   Este S.A., 5 unidades de Batería 12V 65Ah, modalidad crédito).
3. `GET /api/inventario/existencias?productoId=17` — estado después.

**Resultado esperado:** la existencia de la Bodega principal sube de 1 a 6 (1 + 5); las
otras bodegas no cambian; la compra queda en estado `Confirmada`.

**Resultado obtenido:** exactamente eso.

**Evidencia:**
```
ANTES  → bodegaId 1 (Bodega principal): existenciaActual = 1
PATCH  → 200, compra 6: {"estadoId":2,"estado":"Confirmada", ...}
DESPUÉS→ bodegaId 1 (Bodega principal): existenciaActual = 6
```

---

## 2. Doble confirmación de una compra

**Caso:** confirmar una compra ya confirmada no debe duplicar el inventario ni romper
con un error crudo.

**Pasos:** repetir `PATCH /api/compras/6/confirmar?bodegaId=1` sobre la misma compra
del caso 1.

**Resultado esperado:** rechazo controlado, sin tocar el inventario de nuevo.

**Resultado obtenido:**
```
HTTP 409 — {"statusCode":409,"message":"La compra ya fue confirmada."}
```

---

## 3. Cobro: pago parcial y pago que completa el saldo

**Caso:** una factura con saldo pendiente admite un pago parcial (queda
`Parcialmente pagada`) y, al completarse el saldo con un segundo pago, pasa a
`Pagada`.

**Pasos:**
1. Factura 9 antes: total ₡12 000, ya tenía un pago de ₡5 000 → saldo ₡7 000,
   estado `Parcialmente pagada`.
2. `POST /api/facturas/9/pagos` con `{"monto":3000,"formas":[{"formaPagoId":1,"monto":3000}]}`.
3. `POST /api/facturas/9/pagos` con `{"monto":4000,"formas":[{"formaPagoId":1,"monto":4000}]}`.

**Resultado esperado:** tras el pago de ₡3 000 el saldo baja a ₡4 000, sigue
`Parcialmente pagada`; tras el de ₡4 000 el saldo llega a ₡0 y el estado cambia a
`Pagada`.

**Resultado obtenido:** exactamente eso — ver `saldoPendiente` y `estado` en cada
respuesta:
```
Antes:        saldoPendiente=7000  estado="Parcialmente pagada"
Tras 3000:    saldoPendiente=4000  estado="Parcialmente pagada"  (201)
Tras 4000:    saldoPendiente=0     estado="Pagada"               (201)
```
Los tres pagos (₡5 000 + ₡3 000 + ₡4 000 = ₡12 000, el total de la factura) quedan
listados en `pagos[]` de la factura.

---

## 4. Rechazo de un pago que supera el saldo

**Caso:** no se puede cobrar más de lo que la factura debe, ni sobre una factura ya
pagada.

**Pasos:** con la factura 9 ya en `Pagada` (saldo ₡0), `POST /api/facturas/9/pagos`
con `{"monto":1000, ...}`.

**Resultado esperado:** rechazo con mensaje claro, la factura no cambia.

**Resultado obtenido:**
```
HTTP 409 — {"statusCode":409,"message":"El monto supera el saldo pendiente de la factura."}
```

---

## 5. Venta que dejaría existencia negativa, sin autorización

**Caso:** vender más unidades de las que hay en existencia debe rechazarse si el
usuario no indica el motivo de autorización de existencia negativa (#93) — esto es
la prueba de "reversión completa ante error" del criterio 3: la operación no debe
dejar el inventario a medio actualizar.

**Pasos:**
1. `GET /api/inventario/existencias?productoId=13` (Aceite sintético 5W-30 4L,
   Bodega de repuestos = 0 unidades) — estado antes.
2. `POST /api/ventas` con una línea de 9 999 unidades de ese producto en esa bodega,
   **sin** `motivoAutorizacion`.
3. `GET /api/inventario/existencias?productoId=13` — estado después.

**Resultado esperado:** la API rechaza la venta antes de tocar el inventario (nada
de "vendió y luego falló al descontar"); las existencias quedan idénticas a las de
antes.

**Resultado obtenido:**
```
POST → 400 — {"statusCode":400,"message":"Debe indicar el motivo de la autorización de existencia negativa."}
Existencias antes y después: bodega 3 = 30, bodega 2 = 0, bodega 1 = 0 (sin cambios)
```
Nótese que el primer intento (sin `precioUnitario` en la línea) también fue
rechazado por validación del DTO (`400`, "precioUnitario should not be null or
undefined") antes de llegar siquiera a evaluar el inventario — confirma que la
validación de entrada corre antes que cualquier escritura.

---

## 6. Anulación de venta: reversión completa del inventario

**Caso:** anular una venta confirmada debe devolver exactamente las cantidades
vendidas a la bodega de origen.

**Pasos:**
1. Venta 9: línea de 4 unidades de Bujía de encendido (producto 18), salidas de la
   Bodega de repuestos (bodegaId 2, existencia 44 antes de anular).
2. `PATCH /api/ventas/9/anular` con motivo.
3. `GET /api/inventario/existencias?productoId=18` — estado después.

**Resultado esperado:** la existencia de la Bodega de repuestos sube de 44 a 48
(44 + 4); la venta queda `estaAnulada:true`, estado `Anulada`.

**Resultado obtenido:** exactamente eso.
```
ANTES  → bodegaId 2 (Bodega de repuestos): existenciaActual = 44
PATCH  → 200, venta 9: {"estadoId":4,"estado":"Anulada","estaAnulada":true}
DESPUÉS→ bodegaId 2 (Bodega de repuestos): existenciaActual = 48
```

---

## 7. Doble anulación de una venta

**Caso:** anular dos veces la misma venta no debe duplicar la reversión de
inventario.

**Pasos:** repetir `PATCH /api/ventas/9/anular` sobre la venta del caso 6.

**Resultado esperado:** rechazo controlado.

**Resultado obtenido:**
```
HTTP 409 — {"statusCode":409,"message":"La venta ya fue anulada."}
```

---

## 8. Registro y anulación de una factura pendiente

**Caso:** emitir una factura de servicios independientes y anularla antes de que
tenga pagos.

**Pasos:**
1. `POST /api/facturas` con cliente 6 y una línea de servicio (Alineado y balanceo,
   ₡8 000).
2. `PATCH /api/facturas/10/anular` con motivo.
3. `POST /api/facturas/10/pagos` sobre la factura ya anulada.

**Resultado esperado:** la factura se crea `Pendiente`; se anula sin problema por no
tener pagos; un intento de cobro posterior se rechaza porque está anulada.

**Resultado obtenido:**
```
POST factura  → 201, id 10, estado "Pendiente", saldoPendiente 8000
PATCH anular  → 200, estado "Anulada"
POST pago     → 409 — {"statusCode":409,"message":"La factura está anulada y no admite pagos."}
```

---

## 9. Anulación de una compra confirmada: reversión del inventario

**Caso:** anular una compra ya confirmada (sin pagos) debe revertir exactamente lo
que la confirmación sumó al inventario.

**Pasos:**
1. Compra 6 del caso 1, ya confirmada (Bodega principal en 6 unidades de Batería).
2. `PATCH /api/compras/6/anular` con motivo.
3. `GET /api/inventario/existencias?productoId=17` — estado después.

**Resultado esperado:** la existencia de la Bodega principal vuelve a 1 (6 − 5).

**Resultado obtenido:**
```
ANTES  → bodegaId 1: existenciaActual = 6
PATCH  → 200, compra 6: {"estadoId":5,"estado":"Anulada"}
DESPUÉS→ bodegaId 1: existenciaActual = 1
```

---

## 10. Manejo de errores: mensajes claros, sin detalles internos

**Caso:** distintos errores de negocio deben responder con un mensaje entendible
para el usuario, código HTTP apropiado (400/404/409, no un 500 crudo) y sin exponer
nombres de tabla, stored procedures ni stack traces.

**Casos probados y evidencia:**

| Caso | Petición | Respuesta |
|---|---|---|
| Anular factura inexistente | `PATCH /api/facturas/99999/anular` | `404` — `"La factura indicada no existe."` |
| Anular factura sin motivo | `PATCH /api/facturas/8/anular` con `{}` | `400` — `["Debe indicar el motivo de la anulación."]` |
| Pago que excede el saldo | `POST /api/facturas/9/pagos` de más | `409` — `"El monto supera el saldo pendiente de la factura."` |
| Pago sobre factura anulada | `POST /api/facturas/10/pagos` | `409` — `"La factura está anulada y no admite pagos."` |
| Venta sin autorización de existencia negativa | `POST /api/ventas` | `400` — `"Debe indicar el motivo de la autorización de existencia negativa."` |
| Confirmar compra dos veces | `PATCH /api/compras/6/confirmar` | `409` — `"La compra ya fue confirmada."` |
| Anular venta dos veces | `PATCH /api/ventas/9/anular` | `409` — `"La venta ya fue anulada."` |

En ningún caso la respuesta incluyó texto de SQL Server, nombre de procedimiento,
ni traza de pila — todos los mensajes están en español, orientados al usuario, y el
`statusCode` corresponde al tipo de error (dato faltante → 400, recurso no
encontrado → 404, conflicto de estado/negocio → 409). No se encontró ningún caso
que devolviera 500 durante esta ronda de pruebas.

*Nota:* el fix de validación de formato de teléfono (ver `docs/DUDAS-289-292.md` y
el commit `merge: validar formato de telefono...` en `main`), encontrado en la
sesión de datos de prueba anterior a este documento, es un ejemplo de lo contrario
—un 500 crudo por falta de validación— que ya fue corregido antes de escribir este
documento; no se repitió el defecto en esta ronda.

---

## 11. Resumen

| Criterio de aceptación del #145 | Cubierto por |
|---|---|
| 1. Actualización de inventario, compras, ventas, facturas | Casos 1, 5, 6, 8 |
| 2. Pagos parciales/completos y anulación controlada | Casos 3, 4, 6, 7, 8, 9 |
| 3. Reversión completa ante error (sin inventario/documentos a medias) | Casos 2, 5, 7, 9 |
| 4. Mensajes de error claros, sin detalles internos | Caso 10 |
| 5. Pruebas fallidas registradas con su issue | No aplica — ninguna prueba de esta ronda falló contra el sistema; no se creó ningún issue nuevo |

Ninguna prueba de esta ronda encontró un defecto nuevo. Todos los flujos críticos de
inventario, compras, ventas, pagos y facturación revierten de forma consistente y
responden con errores controlados.
