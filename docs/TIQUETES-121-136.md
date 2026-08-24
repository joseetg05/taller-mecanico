# Arranque — bloque #121 al #136 (reportes, panel, auditoría, configuración y transversales)

Documento de arranque del último bloque del backlog. A diferencia de los bloques
anteriores —donde cada tiquete traía su propio `docs/TIQUETE-NNN.md`— acá va uno
solo para los dieciséis, porque **el bloque se sostiene entre sí**: los reportes
(#121–#126) leen lo que los transversales (#133–#136) prometen guardar, el panel
(#127) repite los mismos indicadores que los reportes, y la auditoría (#128) es la
que registra los cambios de configuración (#130–#132).

Leerlos por separado esconde justamente lo que hay que decidir primero.

---

## 1. Dónde encaja

Los bloques #1 al #120 construyeron la operación: usuarios y permisos, clientes,
vehículos, citas, recepciones, diagnósticos, cotizaciones, órdenes, entregas,
inventario, proveedores, compras, ventas, facturas, pagos, garantías y
notificaciones. Todo eso ya está en `main` y aplicado contra la base.

Este bloque **no agrega operación nueva**: agrega la lectura de lo que ya se
registró (reportes y panel), la trazabilidad de quién lo hizo (auditoría), los
parámetros con que se hace (configuración) y cuatro reglas que ya deberían valer
en todos los módulos (transversales).

Eso cambia el tipo de trabajo. Un tiquete de operación se prueba con un alta. Un
tiquete de este bloque se prueba **contra datos que ya existen**, y su defecto más
probable no es un 500: es un número que sale mal y nadie nota.

| Tiquete | Qué es | SP nuevos | Archivo SQL |
|---|---|---|---|
| #121 | Base de reportes: catálogo, filtros, exportación | (vistas de apoyo) | `reportes.sql` |
| #122 | REP-01..04 trabajos, mecánicos, horas, servicios | 4 | `reportes.sql` |
| #123 | REP-05/06/07/21 clientes y vehículos | 4 | `reportes.sql` |
| #124 | REP-08..13 ventas y productos | 6 | `reportes.sql` |
| #125 | REP-14..20 compras, ingresos y utilidad | 7 | `reportes.sql` |
| #126 | RF-069 gráficos en reportes clave | — (frontend) | — |
| #127 | PAN-01/02/03 panel por rol | 1 | `panel.sql` |
| #128 | AUD-01 escribir en la bitácora | 1 | `bitacora.sql` |
| #129 | AUD-02/03 consultar la bitácora | 1 | `bitacora.sql` |
| #130 | CFG-01/02 datos del taller, impuestos, moneda | 2 | `configuracion.sql` |
| #131 | CFG-03/04 numeración y límite de descuento | — (reusa #130) | `configuracion.sql` |
| #132 | CFG-05/06 horarios, garantías, existencias, estados | 1 | `configuracion.sql` |
| #133 | TRV-01 consecutivos únicos | 1 | `transversales.sql` |
| #134 | TRV-02 descuento con autorización | 1 | `transversales.sql` |
| #135 | TRV-03 búsqueda, filtros, orden y paginación | — (retrofit) | todos |
| #136 | TRV-04/RF-077 precios históricos y no eliminar | — (retrofit) | todos |

---

## 2. Punto de partida: lo que la base dice hoy

Todo lo de abajo está **medido contra la base**, no leído de un documento. Es la
regla §4 de la guía técnica: cuando el documento y la base se contradicen, gana la
base.

### a) #128 no se puede cumplir como está escrito. `Bitacoras` lo prohíbe.

Este es el hallazgo que hay que resolver **antes** de tocar el bloque, porque #130,
#132 y #134 también escriben en la bitácora.

La tabla tiene dos restricciones:

```
CH_Bitacoras_TipoOperacion
  TipoOperacion IN ('INSERT','UPDATE','DELETE')       -- y la columna es NOT NULL

CH_Bitacoras_CoherenciaValores
  INSERT → ValoresAnteriores IS NULL  Y  ValoresNuevos     con contenido
  DELETE → ValoresNuevos     IS NULL  Y  ValoresAnteriores con contenido
  UPDATE → los dos con contenido
```

Es decir: **`Bitacoras` es un registro de cambios de filas**, no un registro de
eventos. Pero el criterio 2 del #128 exige registrar «inicio y cierre de sesión» e
«intentos fallidos de acceso», que no son el INSERT, UPDATE ni DELETE de ninguna
fila y no tienen valores anteriores ni nuevos.

No es teórico. Al apuntar la API al hosting, el intento de registrar un login falló así:

```
Cannot insert the value NULL into column 'TipoOperacion', table 'Bitacoras'
```

y por eso hoy **los accesos no se registran**: `BitacorasService` los intenta,
la base los rechaza, y el `catch` los deja pasar en silencio (que es el criterio 4
del #128 funcionando, pero tapando el problema).

Las tres salidas, para decidir con el dueño del esquema:

1. **Pedir el cambio de esquema**: `TipoOperacion` nullable, o agregar `'ACCESO'`
   y `'LOGIN_FALLIDO'` al CHECK, y relajar `CH_Bitacoras_CoherenciaValores` para
   esos tipos. Es lo que el criterio pide de verdad.
2. **Forzar los eventos al molde**: registrar un login como `INSERT` sobre
   `Usuarios` con `ValoresNuevos = {"ultimoAcceso": "..."}`. Cumple la restricción
   y es defendible —el login **sí** actualiza `UltimoAcceso`—, pero convierte la
   consulta del #129 en algo que hay que interpretar.
3. **Dos destinos**: los cambios de fila a `Bitacoras`, y los eventos de sesión a
   otra tabla o al log del servidor. Deja el #129 mostrando sólo la mitad.

**No elijas por tu cuenta.** El #128 vale 8 puntos y esta decisión define su diseño
entero.

### b) #125 y #136 no tienen dónde guardar el costo

`Productos` tiene **`PrecioVenta` y nada más**: no existe ninguna columna de costo.

Y las líneas de detalle guardan sólo el precio:

| tabla | columnas de dinero |
|---|---|
| `DetallesVentas` | `PrecioUnitario` |
| `DetalleProductosXFacturas` | `PrecioUnitario` |
| `ProductosXCotizaciones` | `PrecioUnitario` |
| `RepuestosXOrdenTrabajo` | `PrecioUnitario` |
| `DetallesCompras` | `CostoUnitario` ← el único costo del sistema |
| `ProductosXProveedores` | `PrecioCompra` |

Consecuencias concretas:

- **REP-18 y REP-19 (#125, criterio 4)** piden «utilidad = precio aplicado menos
  costo aplicado, usando los valores históricos de cada operación». El precio
  histórico está; **el costo histórico no**. Sólo se puede estimar contra el costo
  de compra (`DetallesCompras.CostoUnitario`) o el del proveedor
  (`ProductosXProveedores.PrecioCompra`), que no es «el costo de esa venta».
- **#136, criterio 1** pide guardar «el precio y el costo vigentes en ese momento
  en el propio detalle». Para el costo **no hay columna donde escribirlo**.

Salidas: pedir `CostoUnitario` en las tablas de detalle (lo correcto para RF-076),
o aceptar que la utilidad es **estimada** contra el último costo de compra y
decirlo en la pantalla. Lo segundo es más barato y probablemente suficiente para
un reporte llamado «utilidad **estimada**», pero hay que escribirlo.

### c) #131 pide seis formatos y hay una sola columna de veinte caracteres

`ConfiguracionesGenerales.FormatoCodigos` es **un `varchar(20)`**. El criterio 1
del #131 pide «el formato o prefijo de **cada** tipo de documento: recepción,
cotización, orden, venta, compra y factura». Seis formatos no caben en veinte
caracteres.

Y hoy el prefijo no sale de ahí: está **hardcodeado en cada procedimiento**.

Salidas: pedir una tabla `FormatosDocumento` (tipo → formato), guardar un JSON en
esos 20 caracteres (no cabe), o reducir el alcance del criterio a un prefijo común
y documentarlo.

### d) #133: el mecanismo ya es seguro, pero está copiado ocho veces

El criterio 2 pide que dos usuarios simultáneos no reciban el mismo número. **Eso
ya se cumple**: el patrón usa `UPDLOCK, HOLDLOCK` dentro de la transacción, que
serializa a los concurrentes.

```sql
DECLARE @Siguiente INT =
    ISNULL((SELECT MAX(CAST(RIGHT(CodigoOrdenTrabajo, 4) AS INT))
            FROM dbo.OrdenesTrabajo WITH (UPDLOCK, HOLDLOCK)
            WHERE CodigoOrdenTrabajo LIKE @Prefijo + '[0-9][0-9][0-9][0-9]'), 0) + 1;
```

El problema es otro: **está duplicado en ocho archivos** —citas, compras,
cotizaciones, facturas, órdenes, inventario, recepciones y ventas—, cada uno con su
prefijo escrito a mano. Eso es lo que #133 viene a centralizar.

Dos detalles que conviene resolver de paso:

- **El sufijo es de cuatro dígitos**: `RIGHT(CONCAT('000', @Siguiente), 4)`. El
  documento 10 000 de un año rompe el patrón en silencio.
- **No hay tabla de consecutivos.** El «servicio central» del criterio 1 puede
  seguir siendo MAX+1 sobre la tabla de cada documento (sin esquema nuevo) o pasar a
  una tabla de contadores (más limpio, pero es petición de esquema). El criterio 4
  —«el consecutivo consumido no debe dejar huecos silenciosos»— es fácil con MAX+1
  (no consume nada hasta insertar) y **difícil** con contadores.

### e) #134 nombra una tabla que no existe

El criterio 6 pide `sp_AutorizacionesDescuento_Insertar`, pero **no hay tabla
`AutorizacionesDescuento`** en el esquema. El criterio 3 quiere guardar «quién
autorizó, la fecha, la hora, el porcentaje aplicado y el motivo»: eso necesita
dónde vivir.

El límite sí existe: `ConfiguracionesGenerales.LimiteDescuentos decimal(5,·)`.
Y los permisos también: `ventas/aplicar-descuento` y
`cotizaciones/aplicar-descuento` ya están en el catálogo.

Salidas: pedir la tabla, o registrar la autorización **sólo en la bitácora** (que
el criterio 4 pide igual) y aceptar que no hay una entidad consultable. Lo segundo
choca con el punto (a): la bitácora hoy no acepta eventos que no sean cambios de
fila.

### f) #135 es un retrofit de sesenta y siete procedimientos

Medido en `sql/procedimientos/`:

| | cantidad |
|---|---|
| `sp_*_Listar` en total | **67** |
| declaran `@Pagina` / `@TamanioPagina` | 18 |
| declaran `@Busqueda` | 1 |
| declaran `@Orden` | 2 |
| usan `OFFSET … FETCH` | 7 |

El criterio 6 pide que **todos** reciban los cuatro parámetros y resuelvan filtrado
y paginación dentro de la base. Son unos cincuenta procedimientos por reescribir,
más sus servicios y pantallas.

Cinco puntos de estimación no alcanzan. Conviene partirlo por módulo, o acordar que
el criterio aplica **a los listados nuevos y a los que ya paginan**, dejando el
resto como deuda declarada en §12 de la guía técnica.

### g) Lo que sí está listo

No todo es problema:

- **`ConfiguracionesGenerales` cubre #130 y #132 completo**: `NombreTaller`,
  `IdentificacionJuridica`, `Direccion`, `Telefono`, `Correo`, `RutaLogotipo`,
  `Moneda`, `PorcentajeImpuestoDefault`, `HorarioApertura`, `HorarioCierre`,
  `PlazoGarantiasDefault`, `ExistenciaMinimaDefault`. Nada que pedir.
- **`reportes/consultar` ya existe** en el catálogo de permisos: el criterio 3 del
  #121 se apoya en algo real.
- **La cadena de datos que los reportes necesitan funciona.** Se verificó de punta
  a punta: compra → confirmar → venta → factura → pago → garantía, con el
  inventario moviéndose correcto (10 → +25 → 35 → −5 → 30), un movimiento de kardex
  por operación y el saldo de la factura recalculándose solo.

### h) Permisos que hay que crear

`auditoria/consultar` (#129) y `configuracion/administrar` (#130–#132) **no
existen**. Se siembran con el patrón del bloque anterior, y desde el #262 el
`INSERT` a `Permisos` lleva `Codigo` y la columna es `ModuloRuta`, no `Modulo`:

```sql
INSERT INTO dbo.Permisos (Codigo, Nombre, Descripcion, ModuloRuta, Estado)
SELECT UPPER(REPLACE(REPLACE(c.Nombre, '/', '_'), '-', '_')), c.Nombre, c.Descripcion, 'auditoria', 1
FROM (VALUES ('auditoria/consultar', 'Consultar la bitácora de auditoría')) AS c(Nombre, Descripcion)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permisos p WHERE p.Nombre = c.Nombre);
```

---

## 3. Lo que cambió por la base nueva, y aplica a todo el bloque

El bloque anterior se escribió antes de alinear el repo con el esquema oficial del
hosting. Estas cuatro cosas ya no son opcionales:

1. **`SET QUOTED_IDENTIFIER ON` al inicio de cada archivo `.sql` nuevo**
   (`reportes.sql`, `panel.sql`, `bitacora.sql`, `configuracion.sql`,
   `transversales.sql`). El hosting tiene **ocho índices filtrados** —Clientes,
   Servicios, Facturas, Proveedores, Productos, Empleados ×2, Notificaciones— y SQL
   Server exige esa opción en `ON` para escribir en cualquier tabla que tenga uno.
   El valor queda fijo **al crear** el procedimiento, no al llamarlo, así que sin el
   `SET` el archivo se crea con el `OFF` que trae `sqlcmd` y el primer `INSERT`
   revienta. Es el #264.

2. **El destino real es SQL Server 2019**, no 2022. `STRING_AGG` sí, pero **sin
   `WITHIN GROUP`** (es exclusiva de 2022). Los reportes agregan mucho: es la
   trampa más probable de este bloque.

3. **Nada de `FOR XML PATH ... .value(...)`.** Usar `STRING_AGG`. Ese método de
   tipo XML depende de `QUOTED_IDENTIFIER` de una forma que ya costó tres
   correcciones en el bloque anterior.

4. **Los catálogos de estado llevan `Codigo`.** Si algún tiquete siembra un
   catálogo, `EstadosCitas`, `EstadosCompras`, `EstadosCotizaciones`,
   `EstadosDiagnosticos`, `EstadosFacturas`, `EstadosGarantias`,
   `EstadosOrdenesTrabajo`, `EstadosPagos`, `EstadosReclamosGarantias`,
   `EstadosVentas` y `TiposMovimientosInventario` tienen `Codigo NOT NULL`.
   `FormasPago`, `TiposNotificaciones` y `TiposCoberturasGarantias` **no** lo
   tienen: verificar antes de agregarlo.

Y una advertencia sobre dónde probar: **el hosting tiene 197 de los 265
procedimientos**. Los 68 del bloque #91–#120 no se aplicaron todavía porque las
semillas nuevas usan un vocabulario de catálogos distinto al que el hosting ya
tiene sembrado (`EstadosGarantias`: el hosting dice *Activa/Cancelada*, la semilla
insertaría *Vigente/Anulada*) y, al ser `NOT EXISTS` por nombre, **agregarían filas
en paralelo**. Mientras eso no se decida, el bloque se desarrolla y se prueba
contra el Docker local, que sí tiene los 265.

---

## 4. Orden sugerido

El bloque tiene dependencias reales. Este orden evita rehacer trabajo:

1. **#128 primero, y con la decisión de (a) tomada.** #130, #132 y #134 escriben en
   la bitácora; si su diseño cambia después, los tres se rehacen.
2. **#133 y #136** —los transversales de datos—, porque #125 (utilidad) depende de
   qué se guarde y #131 (formatos) depende del servicio de consecutivos.
3. **#130 → #131 → #132**, en ese orden: los tres comparten
   `sp_ConfiguracionesGenerales_Actualizar` y el #131 necesita el #133.
4. **#121** (base de reportes) antes de #122–#125, que cuelgan de su catálogo y sus
   filtros.
5. **#122, #123, #124, #125** en cualquier orden: son independientes entre sí.
6. **#126** (gráficos) después de #124, que trae dos de los tres reportes que
   grafica.
7. **#127** (panel) al final de los reportes: repite sus indicadores y conviene
   reusar sus consultas.
8. **#129** cuando #128 ya escriba, o no hay nada que listar.
9. **#135** al final, o partido por módulo desde el principio.

---

## 5. Cómo verificar

La guía de pruebas del proyecto está en **`docs/GUIA-DE-PRUEBAS.md`**: trae el
entorno, la cadena de humo, los comandos de verificación contra la base y la lista
de trampas que ya nos costaron tiempo.

Para este bloque en particular, tres cosas que no se pueden probar «abriendo la
pantalla»:

- **Un reporte con 200 no es un reporte correcto.** Todo el bloque #121–#127
  devuelve números. Hay que contrastar cada total contra un `SELECT` escrito a mano
  sobre las mismas filas. El defecto típico de un reporte no es un error: es un
  `INNER JOIN` que debía ser `LEFT`, o una factura anulada que no se excluyó.
- **Los reportes que excluyen anulados hay que probarlos con un anulado.** REP-07,
  REP-09 y REP-10 dicen «excluyendo las anuladas». Con datos donde no hay ninguna
  anulada, un reporte que no las excluye pasa la prueba igual.
- **La bitácora se prueba mirando la tabla, no la pantalla.** El criterio 4 del
  #128 dice que un fallo al registrar **no revierte** la operación: es decir, la
  pantalla se ve bien exactamente igual cuando la bitácora funciona y cuando no.

---

## 6. Trampas

- **`Bitacoras` rechaza en silencio.** Ver §2.a. `BitacorasService` atrapa el error
  y sigue: si asumís que registró, no te vas a enterar. Verificá con un `SELECT`.
- **`WITHIN GROUP` en `STRING_AGG`** compila en el Docker local (2022) y **revienta
  en el hosting** (2019). Los reportes son el lugar donde más tienta usarla.
- **El sufijo de cuatro dígitos** de los consecutivos (§2.d) no avisa cuando se
  desborda.
- **`FormatoCodigos` no lo lee nadie hoy.** Si el #131 lo empieza a leer, los ocho
  procedimientos que hardcodean el prefijo tienen que cambiar a la vez o quedan dos
  fuentes de verdad.
- **`RepuestosXOrdenTrabajo` está en singular**, mientras
  `ServiciosXOrdenesTrabajo` y `EmpleadosXOrdenesTrabajo` están en plural. Es una
  inconsistencia del esquema oficial, no un error del repo: el código ya usa el
  nombre correcto de cada una. No «arreglar» por analogía.
- **Los reportes de existencia leen `ExistenciasProductos.ExistenciaActual`**, que
  se llama así (no `CantidadDisponible`) y vive por producto **y bodega**: sumar sin
  agrupar por bodega da un total que no cuadra con ninguna pantalla.

---

## 7. Alcance sugerido

Tres tiquetes están subestimados y conviene decirlo antes de empezar:

- **#128 (8 pts)** no incluye la decisión de esquema de §2.a. Con la decisión
  tomada, 8 está bien; sin ella, no se puede empezar.
- **#135 (5 pts)** son ~50 procedimientos por reescribir (§2.f). O se parte, o se
  reduce el criterio.
- **#125 (8 pts)** incluye dos reportes de utilidad que hoy **no se pueden
  calcular** como el criterio los define (§2.b).

Los demás parecen bien dimensionados.

---

## 8. Flujo

El de siempre (§10 de la guía técnica): una rama por tiquete, PR con los criterios
verificados, y lo que quedó sin verificar se dice. Con dos añadidos de este bloque:

- **Las decisiones de §2 van a `docs/DUDAS-121-136.md`** conforme se tomen, con la
  medición que las respalda. Es el patrón de `DUDAS-91-120.md`.
- **Cada reporte nuevo se entrega con el `SELECT` de contraste** que se usó para
  validar sus números, en el PR. Sin eso no hay forma de saber si el total está
  bien.
