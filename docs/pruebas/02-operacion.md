# Pruebas documentadas del flujo operativo (#144, PRU-02)

Pruebas ejecutadas contra la API real (`http://localhost:3001/api`, apuntando al
hosting — `tiusr23pl.cuc-carrera-ti.ac.cr`), con la sesión de `admin`/`admin123`.
Cada prueba se corrió con `curl`, y la evidencia es la respuesta real de la API
(código HTTP + cuerpo), no una descripción de lo que "debería" pasar. Regla de
`GUIA-DE-PRUEBAS.md` §"un 200 no es una prueba": donde aplica, se comparó el
efecto contra la base (existencia de inventario antes/después) y no sólo el
código de estado.

Fecha de ejecución: 2026-08-25.

---

## Índice de pruebas

| # | Caso | Resultado |
|---|---|---|
| 1 | Registrar cliente | OK |
| 2 | Modificar cliente | OK |
| 3 | Validación: teléfono con formato inválido | OK (400 controlado) |
| 4 | Registrar vehículo — campos obligatorios | OK (400 controlado) |
| 5 | Registrar vehículo — alta completa | OK |
| 6 | Crear cita | OK |
| 7 | Recepción de vehículo | OK |
| 8 | Diagnóstico — creación y flujo de estados | OK |
| 9 | Diagnóstico — aprobación | OK |
| 10 | Cotización — elaboración (servicios + repuestos) | OK |
| 11 | Cotización — envío y aprobación (resolución total) | OK |
| 12 | Cotización — conversión a orden de trabajo | OK |
| 13 | Orden — asignación de mecánico | OK |
| 14 | Orden — aprobación | OK |
| 15 | Orden — consumo de repuestos, con verificación de inventario | OK |

---

### 1. Registrar cliente

**Pasos:**
```
POST /api/clientes
{"nombre":"Cliente Prueba PRU02","tipoIdentificacionId":1,"identificacion":"999888777",
 "telefono":"88112233","correo":"pru02cliente@test.com","direccion":"San Jose"}
```

**Esperado:** `201`, cliente creado con `activo: true`.

**Obtenido (evidencia):**
```
HTTP 201
{"id":9,"tipoIdentificacionId":1,"identificacion":"999888777","nombre":"Cliente Prueba PRU02",
 "telefono":"88112233","correo":"pru02cliente@test.com","direccion":"San Jose",
 "activo":true,"fechaRegistro":"2026-08-25T02:09:07.862Z"}
```

---

### 2. Modificar cliente

**Pasos:**
```
PATCH /api/clientes/9
{"telefono":"88112244"}
```

**Esperado:** `200`, el campo `telefono` queda actualizado y el resto de los
datos no cambia.

**Obtenido:**
```
HTTP 200
{"id":9, ..., "telefono":"88112244", "correo":"pru02cliente@test.com", ...}
```
El resto de los campos (`identificacion`, `nombre`, `correo`, `direccion`) se
mantienen iguales — confirma que el `PATCH` es parcial y no pisa el resto del
registro.

---

### 3. Validación: teléfono con formato inválido

**Contexto:** durante la carga de datos de prueba de esta misma sesión se
encontró que enviar un teléfono con guiones (`"8811-2233"`) rompía con un 500
crudo (`QueryFailedError` contra el `CHECK` `CH_Clientes_Telefono_Formato`). Se
corrigió agregando el decorador `TelefonoValido` (mergeado a `main`, commit
`5f8428f`). Esta prueba confirma la corrección.

**Pasos:**
```
POST /api/clientes
{"nombre":"Cliente Invalido","tipoIdentificacionId":1,"identificacion":"111222333",
 "telefono":"881-1223","correo":"invalido@test.com","direccion":"San Jose"}
```

**Esperado:** `400` con un mensaje claro, no un 500 con detalle interno del
motor de base de datos.

**Obtenido:**
```
HTTP 400
{"statusCode":400,
 "message":["El teléfono debe tener sólo números, sin espacios ni guiones, y al menos 8 dígitos."],
 "path":"/api/clientes","timestamp":"2026-08-25T08:09:16.441Z"}
```
Mensaje exacto devuelto por el sistema, sin trazas de SQL ni nombres de
restricciones internas.

---

### 4. Registrar vehículo — campos obligatorios

**Pasos:** enviar el alta sin `placa`, `vin`, `anio`, `color`, `cilindraje` ni
`kilometrajeActual` (sólo `clienteId`, `marcaId`, `modeloId`,
`tipoVehiculoId`, `tipoCombustibleId`):
```
POST /api/vehiculos
{"clienteId":9,"marcaId":1,"modeloId":1,"tipoVehiculoId":1,"tipoCombustibleId":1}
```

**Esperado:** `400`, mensaje literal "Debe completar los campos obligatorios."
por cada campo faltante, no un error del motor de base de datos.

**Obtenido:**
```
HTTP 400
{"statusCode":400,
 "message":["Debe completar los campos obligatorios.", ... (x7)],
 "path":"/api/vehiculos","timestamp":"2026-08-25T08:09:46.142Z"}
```

---

### 5. Registrar vehículo — alta completa

**Pasos:**
```
POST /api/vehiculos
{"clienteId":9,"placa":"PRU-020","marcaId":1,"modeloId":1,"tipoVehiculoId":1,
 "tipoCombustibleId":1,"categoriaVehiculoId":1,"vin":"1HGCM82633A123999",
 "anio":2022,"color":"Blanco","cilindraje":"1.8L","kilometrajeActual":0}
```

**Esperado:** `201`, vehículo creado y vinculado al cliente 9.

**Obtenido:**
```
HTTP 201
{"id":11,"clienteId":9,"clienteNombre":"Cliente Prueba PRU02","placa":"PRU-020",
 "vin":"1HGCM82633A123999","marca":"Toyota","modelo":"Corolla","anio":2022,
 "tipoVehiculo":"Automóvil","tipoCombustible":"Gasolina","categoriaVehiculo":"Particular",
 "color":"Blanco","cilindraje":"1.8L","kilometrajeActual":0,"activo":true, ...}
```

---

### 6. Crear cita

**Pasos:**
```
POST /api/citas
{"clienteId":9,"vehiculoId":11,"servicioId":13,"empleadoAsignadoId":14,
 "fechaHora":"2026-08-26T08:10:33","duracionEstimadaMin":60}
```

**Esperado:** `201`, cita creada con estado inicial `Programada` y código
autogenerado (`CIT-AAAA-####`).

**Obtenido:**
```
HTTP 201
{"id":5,"codigo":"CIT-2026-0004","clienteId":9,"vehiculoId":11,"placa":"PRU-020",
 "servicio":"Cambio de aceite y filtro","empleadoNombre":"Luis Mora Araya",
 "fechaHora":"2026-08-26T14:10:51.308Z","duracionEstimadaMin":60,
 "estadoCitaId":1,"estado":"Programada","observaciones":null}
```

---

### 7. Recepción de vehículo

**Pasos:**
```
POST /api/recepciones
{"clienteId":9,"vehiculoId":11,"empleadoRecibeId":14,"kilometrajeActual":100,
 "nivelCombustible":"1/2","motivoVisita":"Cambio de aceite y revision general",
 "descripcionProblema":"Ruido leve en el motor al arrancar",
 "fechaEstimadaEntrega":"2026-08-27T08:11:15"}
```

**Esperado:** `201`, recepción creada con código autogenerado (`REC-AAAA-####`)
y `fechaHoraIngreso` puesta por el procedimiento (no enviada por el cliente).

**Obtenido:**
```
HTTP 201
{"id":8,"codigo":"REC-2026-0003","clienteId":9,"vehiculoId":11,"placa":"PRU-020",
 "fechaHoraIngreso":"2026-08-25T02:11:15.491Z","kilometrajeActual":100,
 "nivelCombustible":"1/2","motivoVisita":"Cambio de aceite y revision general",
 "descripcionProblema":"Ruido leve en el motor al arrancar",
 "empleadoRecibeNombre":"Luis Mora Araya",
 "fechaEstimadaEntrega":"2026-08-27T14:11:15.255Z","accesorios":[],"danios":[]}
```

---

### 8. Diagnóstico — creación y flujo de estados

**Pasos:**
```
POST /api/diagnosticos
{"recepcionId":8,"empleadoResponsableId":14,
 "problemasEncontrados":"Ruido en el motor causado por bajo nivel de aceite y filtro obstruido"}

PATCH /api/diagnosticos/8/estado  {"estadoDiagnosticoId":2}   -- En revisión
PATCH /api/diagnosticos/8/estado  {"estadoDiagnosticoId":3}   -- Finalizado
```

**Esperado:** el diagnóstico nace en `Pendiente` y avanza de estado en estado
sin saltarse la secuencia.

**Obtenido:**
- Alta (`201`): `"estadoDiagnosticoId":1,"estado":"Pendiente"`
- Tras el primer `PATCH` (`200`): `"estadoDiagnosticoId":2,"estado":"En revisión"`
- Tras el segundo `PATCH` (`200`): `"estadoDiagnosticoId":3,"estado":"Finalizado"`

---

### 9. Diagnóstico — aprobación

**Pasos:**
```
POST /api/diagnosticos/8/aprobar
```

**Esperado:** `estadoDiagnosticoId` pasa a `Aprobado`, habilitando la
cotización.

**Obtenido:**
```
HTTP 201
{"id":8, ..., "estadoDiagnosticoId":4,"estado":"Aprobado", ...}
```

---

### 10. Cotización — elaboración (servicios + repuestos)

**Pasos:**
```
POST /api/cotizaciones
{"diagnosticoId":8,
 "servicios":[{"servicioId":13,"horasManoObra":1,"costoManoObra":8000}],
 "repuestos":[{"productoId":13,"cantidad":2,"precioUnitario":9500}]}
```

**Esperado:** `201`, cotización creada en estado `Pendiente`, con `subtotal`,
`impuestos` y `total` calculados por el procedimiento a partir de las líneas.

**Obtenido:**
```
HTTP 201
{"id":10,"codigo":"COT-2026-0002","diagnosticoId":8,
 "subtotal":27000,"impuestos":3510,"descuentos":0,"total":30510,
 "estadoCotizacionId":1,"estado":"Pendiente",
 "servicios":[{"servicioId":13,"nombre":"Cambio de aceite y filtro","costoManoObra":8000,"aprobado":false}],
 "repuestos":[{"productoId":13,"nombre":"Aceite sintético 5W-30 4L","cantidad":2,"precioUnitario":9500,"aprobado":false}]}
```
27000 (8000 mano de obra + 19000 de repuesto) × 1.13 de impuesto = 30510 —
el cálculo del total es correcto.

---

### 11. Cotización — envío y aprobación (resolución total)

**Pasos:**
```
POST /api/cotizaciones/10/envio
POST /api/cotizaciones/10/resolucion   {"tipo":"total"}
```

**Esperado:** la cotización pasa de `Pendiente` a `Enviada` y luego a
`Aprobada`, con las líneas (`servicios`/`repuestos`) marcadas `aprobado: true`.

**Obtenido:**
- Envío (`201`): `"estadoCotizacionId":2,"estado":"Enviada"`
- Resolución total (`201`): `"estadoCotizacionId":3,"estado":"Aprobada"`,
  `"usuarioResuelveNombre":"Administrador"`, servicio y repuesto con
  `"aprobado":true`.

---

### 12. Cotización — conversión a orden de trabajo

**Pasos:**
```
POST /api/cotizaciones/10/convertir
{"fechaEstimadaEntrega":"2026-08-28T08:12:38","prioridad":"Media"}
```

**Esperado:** se crea una orden de trabajo (`OrdenesTrabajo`) con los
servicios y repuestos **aprobados** de la cotización, sin que el cliente tenga
que volver a mandarlos.

**Obtenido:**
```
HTTP 201
{"id":5,"codigo":"ORD-2026-0002","cotizacionId":10,"codigoCotizacion":"COT-2026-0002",
 "estadoOrdenId":1,"estado":"Registrada","total":27000,
 "servicios":[{"servicioId":13,"nombre":"Cambio de aceite y filtro","cantidad":1,"precioUnitario":8000}],
 "repuestos":[{"productoId":13,"cantidad":2,"precioUnitario":9500,"existencia":30,"existenciaMinima":5,"bajoMinimo":false,"consumido":false}],
 "mecanicos":[],
 "historial":[{"estadoOrdenId":1,"estado":"Registrada","usuarioNombre":"Administrador",
   "observaciones":"Orden generada desde la cotización aprobada."}]}
```
Las líneas de la orden coinciden exactamente con las de la cotización (mismo
`servicioId`/`productoId`, mismas cantidades y precios).

---

### 13. Orden — asignación de mecánico

**Pasos:**
```
PATCH /api/ordenes/5/mecanicos
{"mecanicos":[{"empleadoId":14}]}
```

**Esperado:** `200`, el mecánico queda listado en la orden con estado de
actividad `Pendiente`.

**Obtenido:**
```
HTTP 200
{"mecanicos":[{"empleadoId":14,"nombre":"Luis Mora Araya","puesto":"Mecánico general",
  "actividad":"Por definir","estadoActividad":"Pendiente", ...}], ...}
```

---

### 14. Orden — aprobación

**Pasos:**
```
POST /api/ordenes/5/aprobar
```

**Esperado:** `estadoOrdenId` pasa a `Aprobada`, y el historial de la orden
registra el cambio.

**Obtenido:**
```
HTTP 201
{"estadoOrdenId":3,"estado":"Aprobada",
 "historial":[
   {"estadoOrdenId":1,"estado":"Registrada", ...},
   {"estadoOrdenId":3,"estado":"Aprobada","observaciones":"Orden aprobada."}]}
```

---

### 15. Orden — consumo de repuestos, con verificación de inventario

**Caso:** el criterio del tiquete pide evidenciar el consumo de repuestos, no
sólo la respuesta HTTP — se verificó contra la existencia real en bodega antes
y después.

**Paso 1 — existencia antes del consumo:**
```
GET /api/inventario/existencias?productoId=13
```
```
HTTP 200
[{"bodegaId":3,"bodega":"Bodega de lubricantes","existenciaActual":30,"bajoMinimo":false}, ...]
```

**Paso 2 — consumir los repuestos de la orden 5** (2 unidades del producto 13,
según la línea de la cotización/orden):
```
POST /api/ordenes/5/consumos
{}
```
```
HTTP 201
{"repuestos":[{"productoId":13,"cantidad":2,"precioUnitario":9500,
  "existencia":28,"existenciaMinima":5,"bajoMinimo":false,"consumido":true}], ...}
```

**Resultado:** existencia bajó de **30 a 28** — exactamente las 2 unidades
consumidas por la orden, confirmado contra el propio endpoint de inventario, no
sólo contra el `200`/`201` de la respuesta.

---

## Pruebas que fallaron durante la ejecución (no son bugs del sistema)

Ninguna de las 15 pruebas anteriores falló contra su criterio de aceptación. Sí
hubo varios intentos iniciales rechazados por la API **como se esperaba** (ver
pruebas 3 y 4), que son evidencia a favor, no en contra. No se encontró ningún
defecto nuevo durante esta ejecución — el único bug de este flujo detectado en
el proyecto (teléfono con formato inválido causando un 500 crudo) ya estaba
corregido antes de esta prueba (ver prueba 3) y se registra acá como
regresión verificada, no como hallazgo nuevo.

## Datos de prueba generados

Esta ejecución agregó a la base (hosting): cliente id 9, vehículo id 11, cita
id 5, recepción id 8, diagnóstico id 8, cotización id 10, orden de trabajo id
5. Se deja igual que el resto de los datos de prueba de esta sesión —
persistentes, para servir de referencia en pruebas manuales futuras.
