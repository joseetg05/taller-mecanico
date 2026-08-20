# Arranque — #53 Registrar recepción del vehículo

> Documento de acción para el tiquete
> [#53 [REC-01] Registrar recepción del vehículo](https://github.com/joseetg05/taller-mecanico/issues/53).
> Leer antes: `docs/TIQUETE-49.md` (el consecutivo) y `docs/TIQUETE-44.md`.
> Estimación del tablero: 8 puntos, prioridad alta, labels `frontend`, `backend`, `recepcion`.

---

## 1. Dónde encaja

Es el **primer tiquete del proyecto que escribe en tres tablas de una sola operación** —recepción,
accesorios y daños— y su criterio 6 lo dice explícito: transacción propia con `ROLLBACK` completo. Hasta
ahora sólo `sp_Usuarios_Insertar` y `sp_Roles_Insertar` escribían en dos.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Doce campos, más accesorios y daños como listas | Por construir; las tres tablas existen (§2.a) |
| 2 — Número consecutivo único | Por construir; **mismo problema que el #49** (§2.b) |
| 3 — `'Debe completar los campos obligatorios.'` | Por construir |
| 4 — Advertir si el kilometraje es menor al último y **permitir confirmar** | Por construir; **es una advertencia, no un rechazo** (§2.c) |
| 5 — `'Recepción registrada correctamente.'` y **actualizar el kilometraje del vehículo** | Por construir; §2.d |
| 6 — Tres procedimientos, con transacción y `ROLLBACK` | Por construir |
| 7 — Diseño | Por construir |

### a) Las tres tablas, medidas

```
Recepciones            RecepcionID, CodigoRecepcion, ClienteID, VehiculoID, FechaHoraIngreso,
                       KilometrajeActual, NivelCombustible, MotivoVisita, DescripcionProblema,
                       EmpleadoRecibeID, FechaEstimadaEntrega, Observaciones
RecepcionesAccesorios  RecepcionAccesorioID, RecepcionID, Descripcion
RecepcionesDanios      RecepcionDaniosID, RecepcionID, Descripcion, ZonaVehiculo
```

Los doce campos del criterio 1 están todos, y accesorios y daños son **listas de texto libre** —no
catálogos—, así que el diálogo necesita dos sub-formularios de "agregar renglón", que es un patrón
nuevo en este proyecto: hasta ahora los diálogos eran de campos fijos más multiselección de catálogo.

`RecepcionesDanios.ZonaVehiculo` es texto: si se quiere un desplegable de zonas, el valor lo define la
UI, no una tabla.

### b) El consecutivo, otra vez

`CodigoRecepcion` es el segundo de cinco consecutivos del sistema (citas, recepciones, órdenes,
cotizaciones, facturas). Si el #49 ya resolvió cómo se generan —dentro del procedimiento, con la
transacción, mirando `ConfiguracionesGenerales.FormatoCodigos`— **acá se reusa esa decisión**. Si no,
este tiquete la toma y queda como molde.

Lo que no puede pasar es que cada módulo invente su forma.

### c) El criterio 4 es una advertencia, y eso cambia el diseño

*"debe advertir … y permitir confirmar"*. No es una validación que rechaza: es un **aviso con
confirmación**. Eso significa que:

- **el servidor no puede rechazarlo**, porque el criterio permite continuar;
- así que la comparación con el último kilometraje tiene que estar **disponible para el front antes de
  guardar** —el `GET` del vehículo ya trae `KilometrajeActual`— y el diálogo pregunta;
- y conviene que el `POST` acepte una marca explícita de "confirmado" para que quede claro que no fue
  un descuido. Es la diferencia entre "el usuario aceptó el aviso" y "el aviso no se mostró".

Sin esa marca, el criterio se cumple sólo si nadie llama a la API directo — y este proyecto ya aprendió
tres veces que eso no alcanza (#33, #36, #51).

### d) El criterio 5 escribe en una cuarta tabla

*"…y actualizar el kilometraje del vehículo"*. O sea que la operación toca **`Vehiculos` también**, y
eso tiene que estar **dentro de la misma transacción**: si la recepción se guarda y el kilometraje no,
el historial queda inconsistente. El criterio 6 pide `ROLLBACK` completo, así que el `UPDATE` de
`Vehiculos` va adentro.

Ojo: el kilometraje del vehículo **sólo debería subir**. Si el criterio 4 permite registrar uno menor,
hay que decidir si el vehículo se actualiza igual —y queda con un valor menor al histórico— o si se
conserva el mayor. El issue no lo dice; lo razonable es **actualizar siempre con lo recibido** (es el
dato real de este ingreso) y que el historial del #47 muestre la serie. Pero hay que escribirlo.

Y esto se conecta con un hallazgo del #47: **ahí se buscó una serie histórica de kilometraje y no
existe**. `Recepciones.KilometrajeActual` **es esa serie**. Vale avisarle al #47.

### e) Falta el permiso

El catálogo **no tiene claves de recepción**: hay `ordenes/*` pero nada de `recepciones/*`. Cuarta vez
que un tiquete de estas fases se topa con esto (#45, #47, #48). Hay que decidir: reusar `ordenes/*`,
usar `citas/*`, o agregar claves al catálogo del #22 — que es lo consistente y lo que el enunciado
sugiere al hablar del Recepcionista.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre el formulario, el sistema debe pedir cliente, vehículo, fecha y hora de
   ingreso, kilometraje actual, nivel aproximado de combustible, motivo de la visita, descripción del
   problema indicado por el cliente, accesorios entregados, daños visibles, persona que recibe, fecha
   estimada de entrega y observaciones (REC-01, RF-026).
2. Cuando guarda, el sistema debe generar el número consecutivo único de la recepción y mostrarlo en
   pantalla (RF-074, TRV-01).
3. Cuando intenta guardar sin cliente, vehículo, kilometraje o persona que recibe, el sistema debe
   mostrar `'Debe completar los campos obligatorios.'` y no guardar.
4. Cuando el kilometraje ingresado es menor al último registrado para ese vehículo, el sistema debe
   advertir `'El kilometraje es menor al último registrado. ¿Desea continuar?'` y permitir confirmar.
5. Cuando la recepción se guarda correctamente, el sistema debe mostrar
   `'Recepción registrada correctamente.'` y actualizar el kilometraje del vehículo; si falla debe
   mostrar `'No se pudo registrar la recepción, intente nuevamente.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Recepciones_Insertar`,
   `sp_RecepcionesAccesorios_Insertar`, `sp_RecepcionesDanios_Insertar`—, versionados en
   `sql/procedimientos/recepciones.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/recepciones.sql`** con los tres procedimientos. El de recepción **orquesta**:
  abre la transacción, genera el código, inserta la cabecera, llama a los otros dos por cada renglón y
  actualiza `Vehiculos.KilometrajeActual`, todo con `ROLLBACK` completo. El molde de "un SP que llama a
  otro dentro de su transacción" es `sp_Usuarios_Insertar` con `sp_RolesXUsuarios_Asignar`.
- **Cómo viajan las listas**: accesorios y daños llegan como arreglos desde el front. Dos opciones —CSV
  con `STRING_SPLIT` (lo que ya hace el proyecto con roles y permisos) o JSON con `OPENJSON`—. Los daños
  tienen **dos campos** (descripción y zona), así que el CSV no alcanza: **JSON**, y anotarlo porque es
  el primero del proyecto.
- **La validación del cliente/vehículo** (regla de negocio 2): el vehículo tiene que ser del cliente,
  validado en el servidor.
- **API y front** con el molde de siempre, más los dos sub-formularios de renglones y la confirmación
  del criterio 4.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1, 2, 5 y 6: alta con dos accesorios y un daño
curl -s -b $C -X POST $A/recepciones -H 'Content-Type: application/json' -d '{
  "clienteId":1,"vehiculoId":1,"fechaHoraIngreso":"2026-09-01T08:00:00","kilometrajeActual":42000,
  "nivelCombustible":"1/2","motivoVisita":"Mantenimiento","descripcionProblema":"Ruido al frenar",
  "empleadoRecibeId":2,"fechaEstimadaEntrega":"2026-09-03",
  "accesorios":[{"descripcion":"Gata"},{"descripcion":"Llanta de repuesto"}],
  "danios":[{"descripcion":"Rayón","zonaVehiculo":"Puerta delantera izquierda"}]}'

Q "SELECT CodigoRecepcion, KilometrajeActual FROM Recepciones; SELECT COUNT(*) FROM RecepcionesAccesorios; SELECT COUNT(*) FROM RecepcionesDanios"
Q "SELECT KilometrajeActual FROM Vehiculos WHERE VehiculoID = 1"    # criterio 5

# criterio 6: el ROLLBACK. Con un daño inválido, NO debe quedar la cabecera ni los accesorios
curl -s -b $C -X POST $A/recepciones -H 'Content-Type: application/json' -d '{
  "clienteId":1,"vehiculoId":1,"kilometrajeActual":43000,"empleadoRecibeId":2,
  "accesorios":[{"descripcion":"Gata"}],
  "danios":[{"descripcion":null,"zonaVehiculo":"X"}]}'
Q "SELECT COUNT(*) FROM Recepciones"    # tiene que ser el mismo de antes

# criterio 4: kilometraje menor
curl -s -b $C -X POST $A/recepciones -H 'Content-Type: application/json' \
  -d '{"clienteId":1,"vehiculoId":1,"kilometrajeActual":100,"empleadoRecibeId":2}'
```

Checklist antes de pedir revisión:

- [x] Alta con accesorios y daños guarda **las tres tablas** — 201 con `REC-2026-0001`, 2 accesorios y
      2 daños. Y el tercer accesorio, que venía con `"  "`, **se descartó**: un renglón en blanco en un
      formulario es lo normal, no un error
- [x] El código consecutivo es único y **se muestra en pantalla** — `REC-2026-0001`, con el patrón del
      #49. Y se muestra en dos lugares: el toast y **el detalle que se abre solo al registrar**, porque
      es el número que el cliente se lleva anotado y un toast de tres segundos lo perdería
- [x] Dos altas simultáneas no repiten el código — **cinco peticiones en paralelo** dieron `0004` a
      `0008`, cinco códigos distintos; en la base `total=8 distintos=8`
- [x] **`ROLLBACK` verificado**: un renglón inválido no deja cabecera ni renglones a medias — forcé un
      fallo **dentro** de la transacción (JSON de accesorios inválido, que revienta en el `OPENJSON`
      después del `INSERT` de la cabecera): `recepciones` quedó en 3, el kilometraje del vehículo en 0,
      y `@@TRANCOUNT` en 0. Nada parcial y ninguna transacción abierta
- [x] `Vehiculos.KilometrajeActual` queda actualizado, **dentro de la misma transacción** — pasó de
      `NULL` a 90000 con el alta, y a 50000 con la siguiente. El `ROLLBACK` de arriba lo prueba del
      otro lado: cuando el alta falla, **el kilometraje tampoco se mueve**
- [x] Kilometraje menor al último → la advertencia con su literal, y **se puede confirmar** — 50000
      sobre 90000 sin confirmar: 409 `'El kilometraje es menor al último registrado (90000 km). ¿Desea
      continuar?'`; el mismo alta con `kilometrajeConfirmado: true`: **201**
- [x] La confirmación es explícita hacia la API (§2.c), no sólo un `confirm` del navegador — es
      `@KilometrajeConfirmado` en el procedimiento y `kilometrajeConfirmado` en el DTO. Sin la marca, el
      alta se rechaza aunque venga por `curl`
- [x] Sin cliente, vehículo, kilometraje o persona que recibe → `'Debe completar los campos
      obligatorios.'` — el literal exacto. Y **`0` km se acepta**: un vehículo nuevo tiene cero, así
      que la validación compara contra `null` y no por *falsy*
- [x] El vehículo tiene que ser del cliente, validado en el servidor — 400 `'El vehículo seleccionado
      no pertenece al cliente elegido.'` Tercera vez que aparece este patrón (#44, #49, #53): dos FK
      válidas por separado no garantizan que el par tenga sentido
- [~] 5xx → `'No se pudo registrar la recepción, intente nuevamente.'` conservando lo escrito — el
      literal está separado y el diálogo no se cierra en el `catch`. **No se forzó un 5xx**
- [x] El permiso quedó decidido (§2.e) — **dos claves nuevas**: `recepciones/consultar` y
      `recepciones/registrar`, asignadas a los roles que ya tienen `citas/registrar`
      (`Administrador`, `Recepcionista`). **No hay `desactivar`**: una recepción no se anula
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — `recepcionesLocal` replica
      los cuatro obligatorios, el vehículo del cliente, el criterio 4 con su marca, el descarte de
      renglones vacíos **y la actualización del kilometraje**. 76 tablas, tsc y lint limpios. No
      ejercitado

---

## 6. Trampas

1. **Cuatro tablas en una operación** (tres del criterio 6 más `Vehiculos`): todas dentro de la misma
   transacción, o el kilometraje queda desincronizado.
2. **Probar el `ROLLBACK` de verdad**, con un renglón inválido: es lo único que el criterio 6 pide
   explícitamente y lo más fácil de dar por hecho.
3. **El criterio 4 advierte, no rechaza**: el servidor no puede bloquearlo, y la confirmación tiene que
   ser explícita.
4. **Los daños tienen dos campos**: el CSV con `STRING_SPLIT` no alcanza; va JSON.
5. **El consecutivo es el segundo de cinco**: reusar la decisión del #49.
6. **`Recepciones.KilometrajeActual` es la serie histórica que el #47 buscó y no encontró**: avisarle.
7. **No hay permisos de recepción** en el catálogo (§2.e).
8. **Los procedimientos se aplican a mano**; el archivo es nuevo.
9. **En el PR usar `Closes #53`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Ocho puntos honestos: doce campos, dos listas dinámicas, un consecutivo, una transacción de cuatro
tablas y una advertencia con confirmación. **Lo que más rinde hacer bien es la transacción**, porque es
el molde de las órdenes y las facturas, que son más grandes.

Antes de escribir: resolver el consecutivo (o reusar el del #49), la forma de las listas (JSON) y el
permiso.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/53-registrar-recepcion
# ... trabajo
git add -A && git commit -m "feat(api): alta de recepciones con accesorios y danios en una transaccion (#53)"
git push -u origin feat/53-registrar-recepcion
```
