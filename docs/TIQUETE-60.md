# Arranque — #60 Generar cotización desde el diagnóstico

> Documento de acción para el tiquete
> [#60 [COT-01]](https://github.com/joseetg05/taller-mecanico/issues/60).
> Leer antes: `docs/TIQUETE-55.md` (§2.a: los precios viven acá, no en el diagnóstico), `docs/TIQUETE-53.md`
> (la transacción) y `docs/TIQUETE-49.md` (el consecutivo).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `cotizaciones`.

---

## 1. Dónde encaja

Arranca el módulo de cotizaciones y **es donde el sistema empieza a manejar dinero**. Todo lo anterior
guardaba texto, fechas y estados; acá hay subtotales, impuestos, descuentos y totales, con un límite
autorizado y una regla de negocio nueva (§2.c).

Depende del #57: sólo se cotiza un diagnóstico **aprobado**.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Precargar cliente, vehículo, servicios con horas y precio, y repuestos | Por construir; **el esquema lo soporta bien** (§2.a) |
| 2 — Subtotal, impuestos, descuentos, total, fechas y condiciones | Por construir; **las columnas existen; el cálculo es la decisión** (§2.b) |
| 3 — Descuento sobre el límite exige autorización de un permiso `'Aplicar descuentos'` | **Ese permiso no existe** (§2.c) |
| 4 — Consecutivo único y `'Cotización generada correctamente.'` | Por construir; cuarto consecutivo del sistema |
| 5 — `'Solo se puede cotizar un diagnóstico aprobado.'` | Por construir; **acá va también la regla del #58** (§2.d) |
| 6 — Tres procedimientos con transacción y `ROLLBACK` | Por construir |
| 7 — Diseño | Por construir |

### a) Acá sí están las columnas de precio

```
Cotizacion               CotizacionID, CodigoCotizacion, DiagnosticoID, ClienteID, VehiculoID,
                         FechaEmision, FechaVencimiento, Subtotal, Impuestos, Descuentos, Total,
                         Condiciones, EstadoCotizacionID, UsuarioResuelveID, FechaResolucion
ServiciosXCotizaciones   ServicioXCotizacionID, CotizacionID, ServicioID, HorasManoObra, CostoManoObra, Aprobado
ProductosXCotizaciones   ProductoXCotizacionID, CotizacionID, ProductoID, Cantidad, PrecioUnitario, Aprobado
```

Esto confirma lo que el #55 dedujo: **el diagnóstico dice qué hace falta, la cotización pone precio**. Y
el `PrecioUnitario` de la línea es el que después el #47 mostró como "precio aplicado en ese momento" en
las órdenes: **la cotización es donde el precio se congela**.

Dos consecuencias:

- **Al precargar (criterio 1)**, los precios salen del catálogo vigente —`Servicios.PrecioBase`,
  `Productos.PrecioVenta`— y **se copian** a las líneas. A partir de ahí son de la cotización y no
  cambian si cambia el catálogo. Eso hay que dejarlo escrito, porque es la regla que sostiene toda la
  trazabilidad de precios del sistema.
- `Aprobado` por línea existe **para el #62** (aprobación parcial). Este tiquete lo inicializa; decidir en
  qué —probablemente `NULL` o `0`, "sin resolver"— y anotarlo, porque el #62 va a distinguir "no aprobado"
  de "todavía no resuelto".

### b) El cálculo del documento

Las columnas están; lo que hay que decidir es **quién calcula**:

- **En el procedimiento**, sumando las líneas: es la única forma de que subtotal, impuestos y total sean
  consistentes con el detalle, sin importar quién llame a la API. **Recomendado.**
- En el front, mandando los totales: rápido, y cualquiera puede mandar un total que no corresponde al
  detalle.

El impuesto: `Servicios.ImpuestoID` y `Productos.ImpuestoID` apuntan a `Impuestos(Porcentaje)`, y esa
tabla **está vacía** — hay que sembrarla (IVA local) o el cálculo de impuestos es cero. Otro catálogo que
bloquea, como los de vehículos y citas.

`FechaVencimiento`: el issue no dice cuántos días. `ConfiguracionesGenerales` tiene
`PlazoGarantiasDefault` pero **no un plazo de cotización**, así que hay que elegir un valor y hacerlo
visible —o editable— en vez de esconderlo en el código.

### c) El criterio 3 pide un permiso que no existe

`'Aplicar descuentos'` **no está en el catálogo**: los permisos son 43 y ninguno se llama así. Séptima
vez en esta fase que un criterio nombra un permiso inexistente.

Y hay algo más: `ConfiguracionesGenerales.LimiteDescuentos` **sí existe**, así que el "límite
configurado" tiene dónde vivir. O sea que el criterio es implementable con dos cosas: leer ese límite y
agregar la clave al catálogo.

Ojo con el diseño de la autorización. *"exigir autorización de un usuario con el permiso"* puede
significar dos cosas muy distintas:

- **el usuario que está operando** tiene ese permiso (simple: es un `@RequierePermiso` condicional);
- **otro usuario autoriza** en el momento, con sus credenciales (un "override de supervisor", que implica
  pedir usuario y contraseña en un diálogo y validarlos sin abrir sesión).

Lo segundo es lo que suele significar en un taller, y es **bastante más trabajo** —y toca autenticación—.
Hay que decidirlo y escribirlo; si se elige lo primero, decirlo explícitamente para que nadie asuma lo
segundo al revisar.

### d) La precondición del criterio 5, y la del #58

El criterio 5 exige diagnóstico **aprobado**. Y el #58 pide, con su propio literal, que un diagnóstico
**rechazado** no se pueda cotizar: `'No se puede cotizar un diagnóstico rechazado.'`

Son dos mensajes distintos para dos situaciones distintas, y **los dos se validan acá**, en el servidor.
Conviene implementarlos juntos: si el estado es `Rechazado por el cliente`, el mensaje del #58; si es
cualquier otro que no sea `Aprobado`, el del criterio 5.

---

## 3. Criterios de aceptación

1. Cuando el usuario genera la cotización desde un diagnóstico, el sistema debe precargar los datos del
   cliente, del vehículo, los servicios recomendados con sus horas y precio de mano de obra, y los
   repuestos requeridos (COT-01, RF-032).
2. Cuando se calcula el documento, el sistema debe mostrar subtotal, impuestos, descuentos autorizados,
   total estimado, fecha de emisión, fecha de vencimiento y condiciones u observaciones.
3. Cuando se aplica un descuento superior al límite configurado, el sistema debe exigir autorización de
   un usuario con el permiso 'Aplicar descuentos' antes de guardar (RF-075, TRV-02).
4. Cuando guarda, el sistema debe generar el número consecutivo único de la cotización y mostrar
   `'Cotización generada correctamente.'` (RF-074).
5. Cuando el diagnóstico no está aprobado, el sistema no debe permitir generar la cotización: debe
   mostrar `'Solo se puede cotizar un diagnóstico aprobado.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Cotizaciones_Insertar`,
   `sp_ServiciosXCotizaciones_Insertar`, `sp_ProductosXCotizaciones_Insertar`—, versionados en
   `sql/procedimientos/cotizaciones.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos. El
   procedimiento debe abrir su propia transacción y hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **Las semillas**: `EstadosCotizaciones` (borrador/enviada/aprobada/rechazada/vencida, según lo que el
  #61 y #62 nombran) y **`Impuestos`** (§2.b).
- **`sql/procedimientos/cotizaciones.sql`** con los tres procedimientos: transacción, `ROLLBACK`,
  consecutivo, **cálculo de totales en SQL** (§2.b) y las dos validaciones de estado del diagnóstico
  (§2.d).
- **La decisión y la clave del permiso** de §2.c.
- **API y front**: la pantalla se abre **desde el diagnóstico** con todo precargado y editable, con los
  totales recalculándose y el aviso del límite de descuento.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT (SELECT COUNT(*) FROM EstadosCotizaciones) AS estados, (SELECT COUNT(*) FROM Impuestos) AS impuestos,
          (SELECT LimiteDescuentos FROM ConfiguracionesGenerales) AS limite"

# criterio 5 y la regla del #58
curl -s -b $C -X POST $A/cotizaciones -H 'Content-Type: application/json' -d '{"diagnosticoId":<pendiente>}'
curl -s -b $C -X POST $A/cotizaciones -H 'Content-Type: application/json' -d '{"diagnosticoId":<rechazado>}'

# criterio 1, 2, 4 y 6: desde un diagnóstico aprobado
curl -s -b $C -X POST $A/cotizaciones -H 'Content-Type: application/json' -d '{
  "diagnosticoId":<aprobado>,"fechaVencimiento":"2026-09-30","condiciones":"Válida por 15 días",
  "servicios":[{"servicioId":1,"horasManoObra":2,"costoManoObra":30000}],
  "productos":[{"productoId":1,"cantidad":2,"precioUnitario":12500}],"descuentos":0}'
Q "SELECT CodigoCotizacion, Subtotal, Impuestos, Descuentos, Total FROM Cotizacion"

# el total tiene que salir de las líneas: mandar un total falso no debería cambiarlo
curl -s -b $C -X POST $A/cotizaciones -H 'Content-Type: application/json' -d '{"diagnosticoId":<otro>,"total":1}'

# criterio 3: descuento sobre el límite
curl -s -b $C -X POST $A/cotizaciones -H 'Content-Type: application/json' -d '{"diagnosticoId":<otro>,"descuentos":999999}'
```

Checklist antes de pedir revisión:

- [ ] Los estados de cotización y los impuestos sembrados
- [ ] Sólo se cotiza un diagnóstico **Aprobado**; los otros estados dan el literal del criterio 5, y el
      **rechazado** da el literal del #58
- [ ] Precarga cliente, vehículo, servicios y repuestos del diagnóstico
- [ ] Los precios se **copian** del catálogo a las líneas, y cambiar el catálogo después **no** altera la
      cotización
- [ ] Subtotal, impuestos y total los calcula el servidor a partir de las líneas; un total mandado a mano
      se ignora
- [ ] Consecutivo único (probar dos altas casi simultáneas)
- [ ] Descuento sobre `LimiteDescuentos` exige la autorización decidida en §2.c
- [ ] **`ROLLBACK` verificado** con una línea inválida
- [ ] `Aprobado` por línea queda inicializado de forma que el #62 pueda distinguir "sin resolver"
- [ ] Queda escrito el plazo de vencimiento y de dónde sale
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **Los totales los calcula el servidor**: si los manda el front, el detalle y el total pueden no
   coincidir.
2. **`Impuestos` está vacía**: sin sembrarla el cálculo de impuestos es cero y nadie lo nota.
3. **El permiso `'Aplicar descuentos'` no existe** (§2.c), y "exigir autorización de un usuario" tiene dos
   lecturas muy distintas: decidir cuál.
4. **`LimiteDescuentos` sí existe** en `ConfiguracionesGenerales`: leerlo, no hardcodearlo.
5. **Acá se congela el precio** para todo el flujo posterior (#47): copiar del catálogo, no referenciar.
6. **Dos validaciones de estado**, con dos literales (§2.d).
7. **`Aprobado` por línea es del #62**: inicializarlo con criterio.
8. **Cuarto consecutivo**: reusar la decisión del #49.
9. **Los procedimientos se aplican a mano**; el archivo es nuevo.
10. **En el PR usar `Closes #60`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos que se pueden ir de las manos por el criterio 3. **Decidir primero qué significa "exigir
autorización"**: si es "el usuario actual tiene el permiso", el tiquete entra en cinco puntos; si es un
override con credenciales de otro usuario, es más y toca autenticación.

Lo demás es el molde del #53 con dinero: transacción, consecutivo, cálculo en SQL.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/60-generar-cotizacion
# ... trabajo
git add -A && git commit -m "feat(api): generar cotizacion desde el diagnostico (#60)"
git push -u origin feat/60-generar-cotizacion
```
