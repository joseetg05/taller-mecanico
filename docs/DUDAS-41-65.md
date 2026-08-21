# Decisiones tomadas sin consulta — tiquetes #41 a #65

Este archivo es el registro de **todo lo que hubo que decidir** durante la implementación de los
tiquetes #41 al #65 sin poder preguntar, más lo que quedó **bloqueado** o **sin verificar**.

Cómo leerlo: cada entrada dice qué se decidió, **por qué** (casi siempre porque el documento del
tiquete ya recomendaba esa salida), y **qué habría que revisar** si la decisión no es la que se
quería. Nada de acá es irreversible; lo que sí es irreversible está marcado.

Convención de las marcas:

- **[decisión]** — se eligió una de dos salidas posibles y se aplicó igual en todos los tiquetes
  siguientes.
- **[bloqueado]** — no se pudo terminar porque falta algo que no está en nuestras manos.
- **[no verificado]** — se implementó pero no se pudo ejecutar la comprobación.

---

## Decisiones transversales

Estas cuatro venían indicadas en el encargo y se resolvieron la primera vez que aparecieron. Se
aplican igual de ahí en adelante.

### T1. Permisos de cotizaciones **[decisión]** — afecta #60 a #64

El catálogo de `Permisos.Nombre` (formato `modulo/pantalla`) **no tiene módulo `cotizaciones`**. Los
de `ordenes` sí existen.

→ **Se agregan las claves `cotizaciones/*`** siguiendo el formato del catálogo, y se sigue.

*Estado: **aplicada**. Las cuatro claves creadas y asignadas están en **60.b**; el #62 usa `cotizaciones/resolver` (**62.g**) y el #63, `ordenes/registrar` (**63.f**).*

### T2. `OrdenesTrabajo.CotizacionID` es `NOT NULL` **[decisión + bloqueado]** — afecta #63 y #65

El "Nueva orden" que pide el #65 —una orden de trabajo sin cotización previa— **no es representable
en la base de hoy**: la columna no admite nulos.

→ Se aplica la recomendación del documento: `sp_OrdenesTrabajo_Insertar` se diseña con
`@CotizacionID` **opcional**, y el `INSERT` exige la cotización **sólo porque la base lo exige hoy**.
El día que la columna admita nulos, el procedimiento ya está listo y no hay que rediseñarlo.

→ **Hay que pedirle al dueño del esquema que `OrdenesTrabajo.CotizacionID` admita nulos.** Es lo
único que separa al #65 de cumplir su criterio de "Nueva orden" por completo. No lo hicimos nosotros
porque el esquema no es nuestro (`sys.tables` tiene que seguir en 76).

*Estado: **aplicada y todavía bloqueada**. El detalle de lo construido está en **65.a**, con el cuadro de las cuatro columnas que hay que pedirle al dueño del esquema.*

### T3. Mapeo de líneas cotización → orden **[decisión]** — afecta #63

Las líneas de servicio de una cotización **no calzan 1 a 1** con las de una orden de trabajo.

→ Recomendación del documento del #63, aplicada:

- `Cantidad` ← `HorasManoObra`
- `PrecioUnitario` ← `CostoManoObra / HorasManoObra`
- con **guarda** para horas nulas o cero, que si no es una división por cero.

*Estado: **aplicada y medida**. Ver **63.a** y **65.h**: el cálculo vive en el procedimiento y en `data/ordenes.ts`, y se verificó que conserva el importe.*

### T4. Semilla de `EstadosOrdenTrabajo` **[decisión]**

La hace el **#65**, que va antes del #63 en el orden de implementación. El #63 sólo la consume: no
vuelve a sembrar nada.

*Estado: **aplicada**. `sp_OrdenesTrabajo_SembrarEstados` siembra los seis estados del ciclo
(Registrada · En proceso · En espera de repuestos · Finalizada · Entregada · Cancelada). Ver **65.j**.*

---

## #41 — Modificar y activar o desactivar cliente

### 41.a El mensaje del criterio 4 **sí** dice qué hay asociado **[decisión]**

§2.b del documento dejaba abiertas dos salidas: mensaje genérico, o el literal del criterio más el
detalle de cuánto hay asociado.

→ **Se eligió el literal completo primero, y el detalle después**:

```
No se puede eliminar: el cliente tiene información asociada. Tiene 1 vehículo(s).
```

Dos razones: el #36 ya lo había hecho así con los roles (consistencia), y el procedimiento **ya
cuenta** las siete tablas para decidir el rechazo — no decir el resultado sería tirar un dato que ya
está calculado. El literal del criterio va **primero y completo**, así que quien busque el texto
exacto lo encuentra.

Si se prefiere el texto genérico a secas: es una línea en `sp_Clientes_Eliminar`, el `CONCAT` final.

### 41.b La confirmación del criterio 2 pregunta en **los dos** sentidos **[decisión]**

El criterio dice *"cuando cambia el estado"*, no *"cuando lo desactiva"*. El #36 —su equivalente en
roles— sólo advertía al desactivar.

→ **Acá pregunta también al activar.** Es lo que dice el criterio literalmente, y es la opción
conservadora: una confirmación de más no rompe nada, una de menos incumple el criterio.

La aclaración de §2.d (*desactivar no borra nada*) va como **segunda línea** del diálogo, en gris y
sólo al desactivar. Así el literal del criterio queda exacto y buscable en una línea propia.

### 41.c El borrado existe, con `clientes/desactivar` **[decisión]**

El criterio 4 restringe un borrado que el tiquete no nombra. Se creó `sp_Clientes_Eliminar` y
`DELETE /api/clientes/:id`, con el **mismo permiso que el cambio de estado** —
`clientes/desactivar` — porque es la misma capacidad (dejar un cliente sin efecto) en su versión
irreversible. Es lo que ya hacía usuarios.

### 41.d El criterio 3 se cumple a medias, y la otra mitad quedó escrita

Las cuatro pantallas que el criterio nombra —citas, recepciones, ventas, facturas— **no existen
todavía**. Lo que sí se hizo:

- `GET /api/clientes` devuelve `activo` y **no filtra por estado**: los inactivos siguen listados con
  su tag, porque desactivar no es borrar y el #43 depende de poder abrirlos.
- La regla para las pantallas futuras quedó escrita en **`docs/CONTEXTO-DESARROLLO.md` §4**, con el
  patrón `activos ∪ { el ya asignado }` y la explicación de por qué el `∪` no es decorativo (al
  editar una cita vieja cuyo cliente se desactivó después, sin el asignado el formulario se abre en
  blanco y guardar lo cambia por otro).

**No está marcado como "hecho" ni como "imposible".** Cuando se construya la primera de esas cuatro
pantallas, esa es la que termina de cumplir el criterio 3.

### 41.e El mock simula el criterio 4 con la semilla **[no verificado en navegador]**

`clientesLocal.eliminar` rechaza el borrado de los clientes **sembrados** (ids 1, 2 y 3), que son los
que en la base tendrían historial. Las siete tablas que cuenta el procedimiento no existen en
`localStorage` —vehículos es el #44—, así que ésta es la sustitución que §4.c del documento sugería.

El mock **no es más permisivo que la API**: replica las cuatro reglas (obligatorios, tipo válido,
identificación repetida excluyendo al propio cliente, y el rechazo del borrado) y los literales salen
del mismo `data/clientes.ts`.

Cuando exista el módulo de vehículos, `tieneInformacionAsociada()` pasa a contar sobre su almacén; la
función está aislada justamente para eso.

### 41.f Lo que quedó sin verificar **[no verificado]**

Todo lo de la API y los procedimientos se ejecutó de verdad (curl + sqlcmd, ver el checklist del
documento del tiquete). Lo que **no** se ejercitó:

1. **Los diálogos en el navegador.** La confirmación del criterio 2, el "cancelar no cambia nada" y
   el diálogo de "no se puede eliminar → ¿desea desactivarlo?" están escritos con todo el trabajo
   dentro de `accept` —el patrón del #36, que ya funcionaba— pero no se abrió el navegador. `tsc` y
   `next lint` están limpios.
2. **El modo mock.** `.env.local` tiene `NEXT_PUBLIC_API_URL`, así que el front corre contra la API y
   el mock no se ejecuta. Está alineado por construcción y compila.
3. **Un 5xx real en la actualización** (criterio 5). Los dos literales —alta y edición— están
   separados y el respaldo se elige con `editando ? … : …`; se revisó leyendo el código, no
   forzando la caída.
4. **Seis de las siete tablas del criterio 4.** Se fabricó la asociación con un **vehículo** y el
   rechazo salió con el literal correcto. Las otras seis usan la misma consulta dentro del mismo
   `STRING_AGG`, así que el riesgo es bajo, pero no se probaron una por una: cada una habría pedido
   sembrar su propia cadena de catálogos.

### 41.g Nota al margen: los catálogos de vehículos están vacíos

Para poder fabricar la asociación del criterio 4 hubo que sembrar a mano una fila en
`MarcasVehiculos`, `ModelosVehiculos`, `TiposVehiculos`, `TiposCombustible` y `CategoriasVehiculos`
— **todas estaban vacías**. Se borraron después (`sys.tables` sigue en 76 y no quedó ninguna fila
`QA41`).

Eso es trabajo del **#48 (catálogos de vehículos)**. Vale saberlo antes de llegar al #44, que
necesita esos catálogos poblados para poder registrar un vehículo.

---

## #42 — Buscar clientes

### 42.a Las ramas se encadenan, no salen de `main` **[decisión]** — afecta a toda la serie

`feat/42` salía de un `main` que **no tiene el #40 ni el #41**: los dos son PR abiertos, sin mergear.
Rebasar contra `main` habría dejado la rama sin el módulo de clientes, y el #42 no tiene dónde
apoyarse.

→ **Cada tiquete se rebasa sobre la rama del tiquete del que depende**, no sobre `main`. Para el #42
eso fue `feat/41-modificar-y-cambiar-estado-cliente`.

Consecuencia que hay que tener en cuenta al revisar: **los PR de una misma cadena se apilan**, así que
el diff del #42 contra `main` incluye el #41 hasta que el #41 se mergee. Al mergear en orden
(#40 → #41 → #42 → …) el ruido desaparece solo. Si se prefiere mergear en otro orden, avisá y se
rebasan.

Las cadenas de la serie: clientes (#40→#43), vehículos (#44→#47), citas (#49→#52), recepción
(#53→#54), diagnóstico (#55→#59) y cotizaciones/órdenes (#60→#62→#65→#63→#64).

### 42.b El buscador se queda en el cliente **[decisión]**

El criterio 2 pide que `'jose'` encuentre `'José'`. Eso lo resuelve PrimeReact gratis
—`FilterService.contains` aplica `removeAccents` + `toLocaleLowerCase` **de los dos lados**— y en SQL
Server dependería del *collation* de la base, que no controlamos.

→ **`sp_Clientes_Listar` no filtra ni pagina**, y no lleva un `@Busqueda` "por si acaso": un
parámetro que nadie usa es código muerto que el próximo va a creer necesario (trampa 6 del documento).

Lo verifiqué de verdad, no de palabra: corrí `FilterService.filters[CONTAINS]` con los
`globalFilterFields` reales de la pantalla y las ocho búsquedas del documento. `jose`, `JOSE`, `pérez`
y `PÉREZ` encuentran `'José Pérez'`; `zzz` no encuentra nada.

**Si algún día el filtrado se mueve al servidor, el criterio 2 se rompe** salvo que se resuelva el
collation. Vale saberlo antes de "optimizar" esta pantalla.

### 42.c Las dos lecturas salen del mismo procedimiento **[decisión]**

`sp_Clientes_Listar` tiene un `@ClienteID` opcional: `NULL` devuelve la lista, un id devuelve la fila.
Así hay **un solo mapeo** (`deFila`) en vez de dos formas de la misma fila que se desincronizan cuando
alguien agrega una columna — es lo que el #34 aprendió dejándolas distintas un rato.

El 404 lo decide el **servicio**, no el procedimiento: un `THROW` dentro de `sp_Clientes_Listar`
rompería el listado, y el que sabe que la lectura era de una sola fila es el método `obtener()`.

Con esto el `Repository<Cliente>` de TypeORM dejó de usarse en el servicio. La entidad sigue
registrada en el módulo (`TypeOrmModule.forFeature`), que es lo que le da a TypeORM la metadata de la
tabla; lo que ya no hay es ninguna consulta por el ORM.

### 42.d No se agregó la cuenta de vehículos al listado **[decisión]**

§2.c lo dejaba abierto: el #37 sumó "cantidad de usuarios" por rol y quedó útil, y el equivalente acá
sería la cantidad de vehículos.

→ **No se agregó**: el criterio 1 del #42 no lo pide, y la opción conservadora es no publicar una
columna que nadie pidió. Queda anotado en el procedimiento que si el **#43** la necesita, sale de ahí
y no de una segunda lectura.

### 42.e Lo que quedó sin verificar **[no verificado]**

Lo de la base y la API se ejecutó. Lo del navegador, no — y en este tiquete pesa más que en el #41,
porque **la trampa 1 dice explícitamente que leer el código no muestra el crash del buscador**:

1. **Escribir en el buscador.** El defecto que apareció en `/usuarios` y `/roles` está descartado por
   construcción —entrada `global` de `filters` + `useMemo`, nunca la prop `globalFilter`— y es la
   tercera pantalla que sale del molde ya corregido. Pero no se tipeó en el navegador. **Si hay una
   sola cosa de este tiquete que valga probar a mano, es ésta.**
2. **Ordenar y paginar.** Las seis columnas llevan `sortable` y el estado ordena por `sortField`, no
   por lo que muestra el `body`. En la base hay 5 clientes, así que la segunda página no se vio.
3. **Un 5xx real y el clic en Reintentar.** El 403 de `qa_operador` recorre el mismo camino y confirma
   que el fallo llega al bloque de error; el botón llama a `cargar`, el mismo del efecto inicial.
4. **El modo mock.** Nada del buscador ni de los tres estados depende del modo —todo es del cliente—,
   pero no se ejecutó.

### 42.f Al margen: `/usuarios` y `/roles` siguen con el mensaje confundido

En esas dos pantallas el `emptyMessage` es único, así que **buscar algo que no existe muestra
'No hay usuarios cargados.'**, que es engañoso. Acá el criterio 4 lo pide explícito y esta pantalla
nace con los tres estados separados.

Arreglarlo allá es **la misma línea** (`mensajeDeGrillaVacia`), pero es otro tiquete: no lo toqué para
no meter cambios ajenos en este PR. Da para un tiquete chico de consistencia, y lo menciona el propio
documento del #42 en §7.

---

## #43 — Historial del cliente

El más grande de los cuatro de clientes, y el que traía **tres decisiones abiertas** y una
contradicción entre criterios. Las cuatro resueltas acá.

### 43.a De dónde sale el total de una reparación **[decisión]**

`OrdenesTrabajo` **no tiene columna de total** y el criterio 3 lo pide. §2.a dejaba dos candidatos, y
dan números distintos cuando hay descuentos o la orden no se facturó:

| Opción | Qué es |
|---|---|
| **(a) suma del detalle** — repuestos + servicios de la orden | el total **del trabajo** |
| (b) total de la factura asociada | lo que efectivamente **se cobró** |

→ **Se eligió (a)**, y la columna se rotula **'Total del trabajo'** para que diga qué muestra.

Razones: es el total *de la orden*, existe desde que se carga el detalle y no depende de que alguien
haya facturado; y (b) ya está a un clic, en la pestaña de facturas, que es donde alguien lo va a
buscar. Con (b) una orden sin factura mostraría un guion aunque tuviera el trabajo entero cargado.

**`NULL` no es `0`.** Una orden sin ningún detalle devuelve `null` y la pantalla muestra `—`. Un cero
diría "este trabajo no cuesta nada", que es distinto de "todavía no se cargó qué lleva". En el
procedimiento eso es un `CASE` y no un `ISNULL` suelto, para que con **una** de las dos sumas presente
esa mande.

Si se prefiere (b): es el `CASE` de `sp_Clientes_ListarReparaciones` y el rótulo de la columna.

### 43.b «Compras» es `Ventas`, y hay una contradicción entre el criterio 1 y el 6 **[decisión]**

Dos cosas que el issue no dice:

**Qué es la pestaña.** `Compras` en el schema es a **proveedores** y no tiene `ClienteID`: no puede
ser esa tabla. Lo que un cliente compra son las **`Ventas`**. → La pestaña se llama **«Compras»** en
la pantalla —es lo que se entiende desde el mostrador— y es `Ventas` en el código y en la base. Está
anotado en el tipo, en el procedimiento, en el controlador y en la pestaña.

**La contradicción.** El criterio 1 pide cinco bloques (uno es compras); el criterio 6 nombra
**exactamente tres** procedimientos y **ninguno** de ventas. Las dos salidas incumplen algo:

- un cuarto procedimiento → contradice el criterio 6;
- sin pestaña de compras → contradice el criterio 1.

→ **Las ventas viajan dentro de `sp_Clientes_ListarFacturasYPagos`**, que es el de la plata y donde
`Facturas.VentaID` ya las relaciona. Así se cumplen los dos criterios al pie de la letra: cinco
bloques, tres procedimientos.

Cómo: el procedimiento devuelve **una fila con dos columnas JSON**, `Facturas` (con los pagos
anidados) y `Ventas`. La API expone **dos endpoints** —`/compras` y `/facturas`— que llaman al mismo
procedimiento y cada uno se queda con su mitad. Eso es deliberado y no un descuido: si compartieran
endpoint compartirían permiso, y quien puede ver facturas no necesariamente puede ver ventas.

El costo es que cada una de esas dos llamadas calcula los dos JSON y descarta uno. Sobre el volumen de
un cliente es irrelevante, y me pareció mejor que inventar un cuarto procedimiento que el criterio no
autoriza. **Si preferís el cuarto procedimiento, decilo y lo separo**: son diez líneas.

### 43.c Cada pestaña exige el permiso de su módulo **[decisión]**

§2.d lo dejaba planteado y pedía escribirlo. El criterio 5 sólo habla de facturación, pero si las
otras pestañas no pidieran nada, **un usuario con sólo `clientes/consultar` vería todo el historial**
—las órdenes, las ventas— de módulos que no puede consultar.

→ Regla elegida, la conservadora, que **generaliza** el criterio 5 en vez de tratarlo como excepción:

| Pestaña | Permiso |
|---|---|
| Vehículos | `vehiculos/consultar` |
| Reparaciones | `ordenes/consultar` |
| Compras | `ventas/consultar` |
| Facturas y pagos | `facturas/consultar` ← el del criterio 5 |

Los cuatro **ya estaban en el catálogo** (#22): no hubo que inventar ninguno.

Y el permiso se exige **en el endpoint**, no sólo escondiendo la pestaña: esconderla es UX y un `curl`
la traería igual (trampa 7). Verificado con `qa_mecanico`, que tiene vehículos y órdenes pero no
ventas ni facturas: 200, 200, **403**, **403**.

Consecuencia de diseño: las cuatro pestañas se piden **por separado, no en un `Promise.all`**. Con un
`Promise.all`, un 403 en una tumbaría las otras tres y el usuario vería todo vacío — es exactamente lo
que le pasó a la pantalla de usuarios en el #34 con los catálogos. Y un 403 se muestra como
*'No tiene permiso para consultar esta información.'*, no como un fallo: mostrar "no se pudo cargar"
sobre un permiso que falta manda a buscar un problema que no existe.

### 43.d Los datos de prueba: un fixture, no una semilla **[decisión]**

La base estaba **vacía de verdad**: `Vehiculos = 0`, `OrdenesTrabajo = 0`, `Facturas = 0`,
`Ventas = 0`, y hasta los catálogos (marcas, modelos, tipos, estados, formas de pago, servicios,
productos, impuestos, bodegas) en cero. Sin fabricar datos este tiquete no se verifica y el PR no se
revisa.

§2.c daba dos caminos y el mejor —un script de datos de prueba del proyecto— **hay que coordinarlo con
la otra persona** (es el criterio 4 del #38) y no puedo preguntarle.

→ Salida intermedia: **un fixture de verificación propio de este tiquete**, versionado, en
`sql/pruebas/`, con estas propiedades para que **no compita** con la semilla del #38:

- todo lo que inserta lleva el prefijo **`QA43`** en su nombre o código;
- **sabe borrarse** (`historial-cliente-43-limpiar.sql`), y el fixture corre esa limpieza al empezar,
  así que es idempotente;
- **no crea tablas** (`sys.tables` sigue en 76);
- **no se adelanta a la semilla de `EstadosOrdenTrabajo`**, que es del #65 (decisión T4): mete sus
  propios estados con nombre `QA43 ...` y se los lleva.

**Lo dejé borrado al terminar**, así que la base está como estaba. Para ver las pestañas con datos:

```bash
docker cp sql/pruebas/historial-cliente-43.sql taller-sqlserver:/tmp/fix43.sql
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
  -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -i /tmp/fix43.sql
# imprime el ClienteID y los totales esperados
```

**Si preferís que esto no viva en el repo, se borra y no se pierde nada** — pero entonces el próximo
que toque el historial vuelve a pagar el rato de fabricar la cadena.

### 43.e Cuánto arrastra este schema: hallazgo para el #53, el #55, el #60 y el #65

Fabricar **una** orden de trabajo obligó a fabricar toda esta cadena, porque cada eslabón es `NOT NULL`:

```
recepción → diagnóstico → cotización → orden de trabajo → factura → pago
```

más los catálogos de vehículo (marca, modelo, tipo, combustible, categoría), de servicio (impuesto,
categoría) y de producto (marca, categoría, tipo, unidad, bodega).

Dos consecuencias concretas para los tiquetes que vienen:

- **Ninguno de #53 (recepción), #55 (diagnóstico), #60 (cotización) y #65 (orden) se puede verificar
  sin el anterior.** El fixture del #43 ya tiene la cadena mínima armada y sirve de molde.
- **`Cotizacion.DiagnosticoID` es `NOT NULL`**, igual que `OrdenesTrabajo.CotizacionID` (T2). Es la
  misma clase de problema: la cadena no admite empezar por el medio. Vale mencionárselo al dueño del
  esquema junto con T2.

### 43.f Los pagos no son una pestaña aparte **[decisión]**

El criterio 1 los nombra junto a las facturas, y en la base **no existen sin una**: `PagosFacturas` no
tiene `ClienteID`, se llega por `FacturaID`. → Son la **fila expandible** de cada factura, que es
donde alguien los busca. La pestaña se llama 'Facturas y pagos', como el criterio.

Y viajan **anidados en la fila de su factura**, no en un segundo recordset: `query()` del driver
entrega sólo el primero y el segundo se perdería en silencio (trampa 5, lo descubrió el #34).

### 43.g El total adeudado lo calcula la API, no la pantalla **[decisión]**

§4.a daba dos opciones: columna repetida en cada fila, o sumar en el front. Ninguna me convenció del
todo, así que **lo suma el servicio** y viaja como un campo aparte (`totalAdeudado`).

Repetir el mismo número en N filas invita a que alguien lea el de una fila cualquiera y lo tome por el
total; sumarlo en el front lo obliga a derivar un dato de negocio. Así hay **un** número, y el mock
usa la misma línea. Verificado: `53000`, igual que `SUM(SaldoPendiente)` en la base.

El criterio 4 lo pide **visible**, así que va arriba del `TabView` y no dentro de la pestaña: se ve sin
tener que abrirla. Y sólo si el usuario puede ver facturación — si no, ni el número.

### 43.h Lo que quedó sin verificar **[no verificado]**

La API y los procedimientos se ejecutaron completos contra datos reales. Del navegador, nada:

1. **Las cinco pestañas en pantalla**, la expansión de una factura para ver sus pagos, y el `TabView`
   con sólo algunas pestañas visibles según permiso. El comportamiento está verificado a nivel de
   endpoint (200/200/403/403); lo que no se vio es el render.
2. **Los mensajes de pestaña vacía.** Los cuatro literales existen y son el `emptyMessage` de su
   grilla, y con la base vacía los endpoints devuelven `[]`. No se vio dibujado.
3. **El modo mock.** `data/historial-cliente.ts` replica la misma forma que el fixture —vehículo sin
   año, orden sin total, factura sin pagos, cliente sin nada— y lanza el 404 igual que la API, pero no
   se ejecutó.
4. **El 403 con el diálogo abierto** (permiso revocado en caliente). El camino existe —el `catch` de
   cada pestaña distingue el 403— pero no se provocó.

---

## #44 — Registrar vehículo

Traía **dos decisiones que el documento pedía resolver antes de escribir una línea**.

### 44.a Los cinco catálogos estaban vacíos: se siembran acá **[decisión]**

`Vehiculos` exige `MarcaID`, `ModeloID`, `TipoVehiculoID`, `TipoCombustibleID` y
`CategoriaVehiculoID`, y las cinco tablas tenían **cero filas**. Sin datos, el criterio 1 pide cinco
desplegables que no tienen nada que mostrar y el alta no se puede ni probar. Su pantalla de
administración es el **#48**, cuatro tiquetes después.

§2.a daba tres salidas y **recomendaba la segunda**: sembrar acá. Aplicada.

`sp_Vehiculos_SembrarCatalogos` mete un juego mínimo y creíble —10 marcas, 26 modelos, 8 tipos, 5
combustibles, 5 categorías— y el #48 después administra lo sembrado. Dos propiedades:

- **No pisa nada**: cada INSERT va con `NOT EXISTS` por nombre. Correrlo dos veces da los mismos
  números (verificado), y si alguien ya cargó sus marcas las respeta. Es el patrón de la semilla del
  #35.
- **Varios modelos por marca**, a propósito: con uno por marca el filtro del criterio 2 no se puede ver
  funcionando.

No cambié el orden del tablero (la primera salida de §2.a) porque eso es decisión tuya, no mía. Si
preferís hacer el #48 primero, la semilla se borra y no se pierde nada más que un rato.

### 44.b Faltaba `vehiculos/desactivar` en el catálogo: se agrega **[decisión]**

El catálogo tenía `vehiculos/consultar`, `registrar` y `modificar`. **No `desactivar`** — y el #45 pide
cambiar estado y eliminar, así que se topa con esto de entrada (§2.d lo anticipaba).

→ **Se agrega la clave** en vez de reusar `vehiculos/modificar`, por dos razones: el módulo queda con
las mismas cuatro que usuarios, roles y clientes; y un rol que puede corregir una placa mal escrita no
necesariamente puede sacar un vehículo de circulación — esa separación es el criterio del #23.

Está agregada en los dos lados: `data/catalogo-permisos.ts` y un `INSERT ... WHERE NOT EXISTS` al final
de `sql/procedimientos/vehiculos.sql`. Va en ese archivo y no en `permisos.sql` porque la convención
del proyecto es que **el tiquete que necesita algo lo trae**.

Es la **misma clase de decisión que T1** (las claves `cotizaciones/*` que faltan del #60 al #64), y la
resuelvo igual por consistencia.

### 44.c El literal del criterio 3 hubo que forzarlo en el DTO

Primera versión: los ids obligatorios con `@IsInt() @IsPositive()` a secas. La API respondía
`'clienteId must be a positive number'` — **no guardaba, que es la mitad del criterio, pero no decía el
literal**, que es la otra mitad.

Corregido: los seis ids y la placa llevan `@IsDefined/@IsInt/@IsPositive` con
`message: MENSAJE_CAMPOS_OBLIGATORIOS`. Vale como recordatorio para los módulos que vienen: **un
criterio que pide un literal exacto también aplica al 400 de la API**, no sólo al aviso del formulario.

Efecto colateral que hubo que arreglar: con seis campos faltantes el `ValidationPipe` devuelve el mismo
texto seis veces y el toast lo mostraba media docena de veces. Se deduplica en `pedir()`
(`services/api/cliente.ts`), así que **todas** las pantallas se benefician.

### 44.d Tres campos obligatorios que el criterio 3 no nombra

El criterio 3 nombra cliente, placa, marca y modelo. Pero `TipoVehiculoID`, `TipoCombustibleID` y
`CategoriaVehiculoID` son **`NOT NULL` en la tabla**: sin ellos el alta falla igual, con un error crudo
del motor en vez del literal del criterio.

→ Se exigen los siete, con el mismo literal. Es más restrictivo que el criterio pero no lo contradice:
el criterio dice qué **tiene** que fallar, no qué tiene permitido pasar.

### 44.e Dos reglas que ninguna FK impone, y el procedimiento sí

- **El modelo tiene que ser de la marca elegida.** El desplegable del criterio 2 ya lo filtra, pero un
  `POST` directo puede mandar un modelo de otra marca y **ninguna llave foránea lo nota**: las dos
  columnas son válidas por separado. `sp_Vehiculos_ValidarReferencias` lo rechaza (verificado).
- **Los cinco catálogos y el cliente tienen que estar activos**, no sólo existir. Es la regla que el
  #41 dejó escrita en `CONTEXTO-DESARROLLO.md` §4, aplicada por primera vez: un vehículo no nace con
  una marca desactivada ni a un cliente dado de baja.

Las dos validaciones viven en un procedimiento propio (`sp_Vehiculos_ValidarReferencias`) porque el #45
las necesita iguales en la edición, y las mismas seis reglas escritas en dos lugares se desincronizan
en el tercero.

### 44.f Lo que quedó sin verificar **[no verificado]**

La API se ejercitó completa (alta, los dos casos del criterio 4, el NULL-VIN, los tres del criterio 3,
cliente inactivo, marca desactivada, modelo de otra marca, XSS, y los 403 de los dos permisos). Del
navegador:

1. **El desplegable dependiente del criterio 2** — que elegir marca filtre y cambiar de marca limpie el
   modelo. La lógica está y el procedimiento la respalda, pero es lo que más valdría ver a mano.
2. **Escribir en el buscador.** El filtro está verificado ejecutando `FilterService`, pero no tipeado.
3. **El diálogo entero**: trece campos, y el aviso de 'Sin clientes disponibles' cuando falta
   `clientes/consultar`.
4. **El modo mock.**

---

## #45 — Modificar y activar o desactivar vehículo

Casi todo es el #41 con otro sustantivo. Tres cosas propias.

### 45.a El criterio 4 son cuatro tablas, no dos — y se detectó con una cita

Cuatro tablas referencian a `Vehiculos`: `Citas`, `Recepciones`, `OrdenesTrabajo` y `Cotizacion`. El
criterio nombra «órdenes o recepciones». `sp_Vehiculos_Eliminar` cuenta en las cuatro.

**Verificado con el caso que importa**: fabriqué una **cita** —una de las dos que el criterio no
nombra— y el rechazo salió con el literal correcto y el detalle (`'Tiene 1 cita(s).'`). Contando sólo
dos, ése habría sido un 547 crudo. Es el mismo hallazgo del #41 con las siete tablas de `Clientes`,
repetido en el módulo siguiente: **vale asumir que el patrón se repite en cada módulo que tenga
borrado**.

### 45.b La clave de permiso existía y no la tenía nadie **[decisión]**

El #44 agregó `vehiculos/desactivar` al catálogo. Pero `Permisos` es sólo el catálogo: quién puede está
en `PermisosXRoles`. Sin asignar, **el `PATCH /estado` daba 403 hasta al admin** — así lo encontré.

→ Se asigna **a los roles que ya tienen `clientes/desactivar`**, que hoy es sólo `Administrador`. No lo
supuse: lo medí. `Recepcionista` tiene `vehiculos/modificar` y `vehiculos/registrar` pero **no**
`clientes/desactivar`, así que darle el de vehículos le ampliaría el alcance por la ventana.

Colgarlo de `vehiculos/modificar` habría sido más fácil y habría incluido a `Recepcionista` — justo lo
que el #23 separó: corregir una placa mal escrita no es lo mismo que sacar un vehículo de circulación.

**Si querés que `Recepcionista` también lo tenga**, es una fila en `PermisosXRoles` desde la pantalla
de roles: no hace falta tocar el SQL.

Nota para los tiquetes que vienen: **agregar una clave al catálogo no alcanza**, hay que asignarla. Lo
mismo va a valer para las claves `cotizaciones/*` de T1.

### 45.c Los numéricos no tienen «cadena vacía», y hubo que inventarles una

El patrón del proyecto para un PATCH parcial es: `undefined` conserva, `''` borra. Funciona para texto.
Para `Anio` y `KilometrajeActual` **no hay cadena vacía de un `int`**, así que un kilometraje mal
cargado no se podría borrar nunca.

→ `null` explícito significa «bórralo», y el procedimiento lo recibe como dos interruptores
(`@LimpiarAnio`, `@LimpiarKilometraje`).

Es fiero, y lo escribo por si preferís otra cosa. El detalle que lo hace funcionar: en el servicio la
distinción entre «mandó `null`» y «no mandó nada» se hace con `hasOwnProperty`, no con `=== null` — en
JSON un `undefined` llega como **clave ausente**, no como `null`.

Los tres comportamientos quedaron verificados por separado, y la placa es el cuarto caso: es
obligatoria, así que `''` **no** la borra —conserva la que había—, porque dejar un vehículo sin placa no
es un caso de uso sino un dato perdido.

### 45.d Un `never` en el DTO habría abierto el agujero que venía a cerrar

Escribí `activo?: never` en `ActualizarVehiculoDto` "para documentar que no se acepta". Está mal, y
vale anotarlo porque parece razonable: **una propiedad declarada es una propiedad que el `whitelist`
acepta**. Con eso, mandar `activo` habría pasado la validación y se habría ignorado en silencio — lo
contrario de lo que el criterio pide.

Ausente, el `ValidationPipe` responde 400. La documentación va en un comentario, no en el tipo.

### 45.e El par marca/modelo en la edición

Si sólo viaja la marca, el modelo a comparar es **el que ya está en la fila**. Sin eso, cambiar de marca
sin cambiar de modelo dejaría el par inconsistente y ninguna llave foránea lo notaría.

`sp_Vehiculos_Actualizar` lee la fila y valida el par completo. Verificado: cambiar sólo a otra marca →
400 `'El modelo seleccionado no corresponde a la marca elegida.'`; cambiar a la misma → 200. El mock
hace lo mismo.

### 45.f Lo que quedó sin verificar **[no verificado]**

La API completa (PATCH parcial, los cuatro comportamientos de borrado de campo, unicidad en la edición
y sobre sí mismo, el par marca/modelo, estado, borrado con y sin asociación, los tres 403). Del
navegador: los diálogos de confirmación, el "no se puede eliminar → ¿desea desactivarlo?", el diálogo
de edición con los trece campos precargados, y el modo mock.

---

## #46 — Consultar y buscar vehículos

Este tiquete llegó **casi hecho**: el #44 ya había construido `sp_Vehiculos_Listar` con sus seis
`JOIN`, la grilla con el buscador por la entrada `global` de `filters`, los tres estados y el bloque de
reintento. Lo propio fueron tres cosas.

### 46.a `sp_Vehiculos_Obtener` existe y **delega** **[decisión]**

El criterio 6 nombra **dos** procedimientos de lectura. La fila suelta ya la servía
`sp_Vehiculos_Listar @VehiculoID`, así que había dos salidas: no crearlo —incumpliendo el criterio— o
duplicar el `SELECT` con sus seis `JOIN`.

→ Ninguna: existe con el nombre que el criterio pide y **delega** en `sp_Vehiculos_Listar`. Una sola
consulta, un solo lugar donde agregar una columna, y las dos lecturas siguen devolviendo la misma forma
—que es lo que §4 pide y lo que el #34 aprendió a fuerza de tenerlas distintas—.

Que sea de una línea es la señal de que está bien: si mañana la lista y la fila suelta necesitan formas
distintas, ahí se separan sin tocar a quien lo llama.

### 46.b El filtro por cliente va al servidor **[decisión]**

§2.b daba dos formas y **recomendaba el parámetro en el procedimiento**. Aplicada: el selector llama a
`GET /vehiculos?clienteId=`, no filtra la lista ya cargada.

Cuesta lo mismo escribirlo ahora, y es **lo que el #47 y las pantallas de citas van a querer** para
traer «los vehículos de este cliente» sin traerlos todos. El parámetro ya estaba en el procedimiento
desde el #44.

Dos detalles que no son obvios:

- **`showClear` en el `Dropdown` no es cosmético.** Sin él, elegir un cliente por error deja la lista
  restringida y no hay forma de volver a «todos» salvo recargar la página.
- **Un cliente filtrado sin resultados muestra «sin coincidencias», no «no hay vehículos».** El filtro
  cuenta como búsqueda: hay vehículos, pero no de ése. Decir lo contrario sería mentira, y es el tipo
  de detalle que el #42 vino a arreglar.

### 46.c Los clientes se piden también en modo lectura

En el #44 los clientes se pedían sólo si el usuario podía registrar, porque eran para el diálogo. Desde
el #46 alimentan **también el filtro del criterio 4**, que un usuario de sólo lectura tiene todo el
derecho de usar. Los catálogos siguen siendo sólo para el diálogo.

### 46.d Lo que quedó sin verificar **[no verificado]**

La API y el filtro por cliente, ejecutados con dos clientes reales. El buscador, ejecutado contra
`FilterService` con los cinco campos. Del navegador: escribir en el buscador, usar el selector, ordenar,
paginar (hay 3 vehículos, no se ve la segunda página), el clic en Reintentar, y el modo mock.

---

## #47 — Historial del vehículo

### 47.a «Kilometrajes registrados»: la serie sale de las recepciones **[decisión]**

El criterio 1 pide kilometrajes en plural, y **el esquema no guarda una serie**:
`Vehiculos.KilometrajeActual` es un solo valor que se sobrescribe, y no hay tabla de historial de
odómetro.

§2.b daba tres salidas y recomendaba **revisar `Recepciones` primero**. Lo hice, y **tiene
`KilometrajeActual`**: se anota el kilometraje en cada ingreso del vehículo. Ahí está la serie.

→ La serie se deriva de `Recepciones`, ordenada de más reciente a más antigua, y el kilometraje de la
ficha se muestra aparte como «actual». No hubo que pedir una tabla nueva ni mentir sobre el criterio.

Dos precisiones que quedaron en el código y en la pantalla:

- **Una recepción sin kilometraje no es un punto de la serie**, es un dato que no se tomó — el
  procedimiento filtra `IS NOT NULL`. Verificado con una tercera recepción sin el dato: no aparece.
- **La pantalla dice de dónde sale la serie** («se toma de los kilometrajes anotados al recibir el
  vehículo; el esquema no guarda un historial de odómetro aparte»), para que nadie la lea como un
  registro completo.

La limitación real que queda: **si un vehículo nunca pasó por recepción, no hay serie** — sólo el
actual. Eso es lo que la base permite hoy.

### 47.b Todo el detalle viaja en la lectura inicial **[decisión]**

El criterio 2 pide ver el detalle de una orden «sin salir del contexto», y el criterio 6 nombra **un
solo procedimiento**. §2.c daba dos caminos y recomendaba el primero: **traer todo**.

Aplicado. Cada orden viene con sus servicios, sus repuestos y sus cambios de estado anidados
(`FOR JSON PATH`), así que expandir una fila **no va al servidor** y el criterio 2 sale sin un segundo
procedimiento que contradiga el 6.

El riesgo que el documento anticipaba —traer mucho de más para un vehículo con años de historia— sigue
en pie. Si aparece, **paginar el historial es un tiquete propio**: no lo resolví por adelantado.

### 47.c El criterio 4 sale gratis, y la trampa es «mejorarlo»

`RepuestosXOrdenTrabajo.PrecioUnitario` **ya guarda el precio aplicado**. El criterio 4 no pide
construir nada: pide **no** hacer `JOIN` con `Productos` para traer `PrecioVenta`.

El `JOIN` con `Productos` está, pero **sólo para el nombre y el código**. Y lo verifiqué de la única
forma que sirve: subí el precio del producto de 15.000 a **99.999** y el historial siguió devolviendo
15.000. Después lo devolví.

En la pantalla la columna se rotula **«Precio aplicado»** y no «Precio», con una nota al pie: son dos
números distintos y el criterio pide el histórico. Sin el rótulo, el próximo que lea la pantalla va a
pensar que está viendo el precio del catálogo y «arreglarlo».

### 47.d Servicios, reparaciones y repuestos **no** son tres pestañas **[decisión]**

El criterio 1 enumera cinco cosas, y la lectura fácil es hacer cinco pestañas. No lo hice, porque
**tres de esas cinco no son paralelas**: una reparación **es** una orden de trabajo, y sus servicios y
repuestos son su detalle.

Con tres pestañas separadas, el mismo servicio aparecería dos veces y se perdería de qué orden es. Van
como la **fila expandible de su orden**, que además es exactamente lo que el criterio 2 pide. Quedan
tres pestañas: Reparaciones (con el detalle adentro), Diagnósticos y Kilometrajes.

Los cinco bloques están; lo que no hice es partirlos donde el dominio no se parte.

### 47.e El permiso: `ordenes/consultar`, igual que el #43

§4 pedía que los dos módulos respondieran igual, y el #43 ya había decidido: **cada bloque exige el
permiso de su módulo**. El historial del vehículo devuelve órdenes, diagnósticos y precios, así que
pide **`ordenes/consultar`** y no `vehiculos/consultar`.

Si pidiera sólo el de vehículos, un usuario sin `ordenes/consultar` vería por esta ventana exactamente
lo que el #43 le niega por la otra. Verificado: `qa_mecanico` (que lo tiene) 200, `qa_operador` (que
no) **403**.

### 47.f El fixture se extendió, no se duplicó

El #43 dejó `sql/pruebas/historial-cliente-43.sql`. En vez de escribir otro, lo **extendí** y lo
renombré a **`sql/pruebas/historial-43-47.sql`** (con su `-limpiar`): agrega dos recepciones con
kilometraje, una sin, y el historial de estados de la orden. Sigue siendo idempotente, sigue sin crear
tablas, y **quedó borrado al terminar**.

```bash
docker cp sql/pruebas/historial-43-47.sql taller-sqlserver:/tmp/fix.sql
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
  -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -i /tmp/fix.sql
# imprime el ClienteID, el VehiculoID y los totales esperados
```

### 47.g Un detalle de `FOR JSON` que muerde

**`FOR JSON PATH` omite las claves nulas.** Un diagnóstico sin `PruebasRealizadas` no trae la clave, así
que al parsear queda `undefined` y no `null` — y el JSON de la API tendría campos **ausentes** donde el
contrato promete `string | null`, obligando al front a manejar los dos casos.

Resuelto con un `?? null` en el mapeo. Vale para todo procedimiento que devuelva JSON: **los tres del
#43 tienen la misma característica**, aunque ahí los campos anulables eran menos.

### 47.h Lo que quedó sin verificar **[no verificado]**

La API completa, con datos reales: los cuatro órdenes de ordenamiento, el detalle anidado, el precio
histórico contra un producto reprecidado, el vehículo sin historial, el 404 y los dos permisos.

Del navegador: el diálogo, expandir una orden, las tres pestañas, el clic en Reintentar, y el modo mock
—que replica la misma forma, incluido el repuesto cuyo precio aplicado difiere del de hoy—.

---

## #48 — Catálogos de vehículos

El más grande de la serie hasta acá: cinco CRUD, **treinta procedimientos** y tres claves de permiso
nuevas.

### 48.a Veinticinco procedimientos escritos uno por uno **[decisión]**

El criterio 6 pide `Listar`, `Insertar`, `Actualizar` y `CambiarEstado` **para cada** catálogo, más
`Eliminar` que el criterio 4 restringe: **veinticinco**. Y §2.b advertía de la tentación obvia —un
genérico con el nombre de la tabla por parámetro— que sería **SQL dinámico por concatenación, que el
criterio 6 del #39 prohíbe explícitamente**.

→ Están los veinticinco, cada uno con su tabla literal. Más cinco `sp_<Catalogo>_Validar` compartidos
por `Insertar` y `Actualizar`, porque las dos reglas del criterio 3 escritas dos veces por catálogo se
desincronizan a la tercera. **Treinta en total.**

Del lado del front sí hay **un solo componente** con cinco pestañas y **un solo servicio** con la clave
como parámetro: ahí la repetición no compra seguridad, sólo cinco lugares donde arreglar el mismo bug.

Lo único que se compone es el **nombre** del procedimiento (`sp_<Entidad>_<Operacion>`), a partir de una
constante del código, y **la clave que llega por la URL se valida contra una lista blanca antes de
llegar al servicio**. Ése es el detalle que lo separa del SQL dinámico: no hay ningún camino por el que
algo que escriba el usuario termine dentro de la sentencia. Verificado:
`/catalogos-vehiculos/inventado` → 404.

### 48.b Las dependencias del criterio 4, medidas: aparece una que el criterio no nombra

El criterio dice «vehículos o productos». `sys.foreign_keys` dice:

| Catálogo | Lo referencian |
|---|---|
| `MarcasVehiculos` | `Vehiculos`, **`ModelosVehiculos`**, `ProductosXVehiculosCompatibles` |
| `ModelosVehiculos` | `Vehiculos`, `ProductosXVehiculosCompatibles` |
| `TiposVehiculos` | `Vehiculos` |
| `TiposCombustible` | `Vehiculos` |
| `CategoriasVehiculos` | `Vehiculos` |

Dos cosas:

- **`ProductosXVehiculosCompatibles` es el «productos» del criterio.** No hay que adivinar: está medido.
- **Las marcas dependen de sus propios modelos**, y eso el criterio no lo nombra. Borrar una marca con
  modelos no es «información histórica», pero la FK lo rechaza igual. Verificado: 400 con `'Tiene 3
  modelo(s).'` — sin contarlo, un 547 crudo.

Es la **tercera vez** en la serie que el conteo real supera al del criterio: el #41 (siete donde decía
tres), el #45 (cuatro donde decía dos) y ahora éste. **A esta altura lo doy por patrón**: en cada
módulo con borrado, medir las FK antes de escribir el `Eliminar`.

### 48.c Tres claves de permiso nuevas **[decisión]**

§2.f: el catálogo de `Permisos` tenía claves de `vehiculos` y de `inventario`, **ninguna de catálogos**.

→ Se agregan **tres**, con la granularidad del resto del proyecto: `catalogos/consultar`,
`catalogos/registrar`, `catalogos/desactivar`.

Colgar la pantalla de `vehiculos/modificar` habría sido más corto, pero la historia de usuario habla de
«Administrador o **Encargado de inventario**», y eso diría que un encargado de inventario necesita
permiso de vehículos para agregar una marca.

Asignación, medida y no supuesta: `consultar` y `registrar` **a los roles que ya tienen
`vehiculos/registrar`** (`Administrador` y `Recepcionista`); `desactivar` a los que ya tienen
`vehiculos/desactivar` (sólo `Administrador`), siguiendo el criterio del #45.

Es la **cuarta vez** en esta serie que un tiquete se topa con un permiso que no existe (#44, #45, #47,
#48). Y con `cotizaciones/*` de T1 va a ser la quinta. La nota que vale repetir: **agregar la clave no
alcanza, hay que asignarla** — `Permisos` es el catálogo y `PermisosXRoles` es quién puede.

### 48.d El criterio 5, verificado cruzando dos tiquetes

«No ofrecerlo en altas pero seguir mostrándolo donde ya se usa» son **dos lecturas con dos propósitos**,
y confundirlas es el error fácil:

- `sp_<Catalogo>_Listar` (#48) **no filtra por estado**: la pantalla de administración tiene que ver los
  inactivos para poder reactivarlos.
- `sp_Vehiculos_ListarCatalogos` (#44) **sí filtra**, y agrega el ya asignado por `@VehiculoID`.

Verificado de punta a punta: desactivé un tipo de vehículo y `GET /catalogos-vehiculos/tipos` **siguió
mostrándolo** (con `activo:false`) mientras `GET /vehiculos/catalogos` **ya no lo ofrecía**.

### 48.e Una diferencia conocida del mock **[no verificado]**

En modo mock los catálogos viven en memoria del módulo `catalogosVehiculosLocal`, mientras
`vehiculosLocal` lee su copia de sólo lectura de `data/vehiculos.ts`. Consecuencia honesta: **un
catálogo agregado en la pantalla de catálogos no aparece en el alta de vehículos hasta recargar**.
Contra la API sí aparece.

No lo unifiqué porque implicaría mover los catálogos a `localStorage` y reescribir el mock del #44, y el
mock es andamio: lo que importa es que **no sea más permisivo** que la API, y no lo es. Está anotado en
el propio archivo.

### 48.f Un `Msg 113` que vale conocer

Escribir `modulo` seguido de asterisco dentro de un comentario **abre un comentario anidado en T-SQL** y
rompe el archivo (`Missing end comment mark '*/'`). Pasó documentando las claves de permiso, y el
archivo se aplicó "sin error" salvo esa línea — el `INSERT` de los permisos no corrió y lo noté porque
las claves no aparecían.

Vale para todo el proyecto: **al documentar claves de permiso en un comentario SQL, no usar el asterisco
como comodín.**

### 48.g Este tiquete y el #44 se pisan, y quedó resuelto

§2.a decía que este tiquete desbloquea el #44 (los cinco catálogos vacíos). El #44 fue primero y los
**sembró** por `sp_Vehiculos_SembrarCatalogos`, con `NOT EXISTS` por nombre. Este tiquete **administra
lo sembrado** y no vuelve a sembrar nada: los dos conviven, y la semilla sigue siendo idempotente.

Si preferís que la semilla viva acá y no en `vehiculos.sql`, es mover un procedimiento de archivo.

### 48.h Lo que quedó sin verificar **[no verificado]**

La API completa: los cinco catálogos, las dos reglas del criterio 3, la unicidad por marca del criterio
2 en los dos sentidos, el modelo sin marca, el `marcaId` de más, las etiquetas HTML, el borrado con y
sin uso, la marca con modelos, la clave inventada, el criterio 5 cruzado con el #44, y los 403 de las
tres claves.

Del navegador: las cinco pestañas, cambiar de pestaña, el diálogo con y sin desplegable de marca, los
diálogos de confirmación, y el modo mock.

---

## #49 — Registrar cita

Este tiquete estrena dos cosas en el proyecto: el módulo de citas y **el primer código consecutivo
legible**.

### 49.a El consecutivo (RF-074): decidido acá y escrito para las otras cuatro veces **[decisión]**

`Citas.CodigoCita` es `varchar(20) NOT NULL` y **nadie lo generaba**: hasta este tiquete todo se
identificaba por `IDENTITY`. Y §2.a avisaba que **la decisión se repite cinco veces**
(`OrdenesTrabajo`, `Facturas`, `Cotizacion`, `Ventas`).

→ Formato `CIT-<año>-<4 dígitos>`, contador **por año**, generado **dentro del procedimiento** con
`WITH (UPDLOCK, HOLDLOCK)` en la transacción del `INSERT`. El patrón completo, con el porqué de cada
pieza, quedó escrito en **`docs/CONTEXTO-DESARROLLO.md` §4** para que las otras cuatro lo copien igual.

Lo verifiqué de la única forma que sirve: **seis peticiones en paralelo**. Dieron `CIT-2026-0006` a
`CIT-2026-0011` — seis códigos distintos, sin huecos, y `total=12 distintos=12` en la base. Sin el
candado las seis habrían leído el mismo máximo.

Sobre `ConfiguracionesGenerales.FormatoCodigos`: §2.a sugería mirarlo antes de inventar un formato. Lo
miré — **la tabla tiene 0 filas**, así que no hay formato configurado y manda el valor por omisión. El
procedimiento está escrito para que el día que se configure se lea de ahí.

**Y ninguna de esas tablas tiene índice único sobre la columna del código.** La garantía es del
procedimiento y del candado, no de una restricción. Si querés cinturón y tirantes, un índice único es
una línea de DDL — pero eso cambia el esquema y la regla del proyecto es no tocarlo.

### 49.b Tres bloqueos de datos, sembrados acá **[decisión]**

§2.b: **no se podía insertar ni una cita.** `EstadosCitas` en 0 filas (y el criterio 4 exige
`'Programada'`), `Servicios` en 0 (`ServicioID` es `NOT NULL`) y `Empleados` con una sola fila, el
Administrador, sin especialidad.

→ Se siembran los tres, con `NOT EXISTS` e idempotentes:

- **`EstadosCitas`**: los **seis** que el #50 enumera, no sólo `'Programada'`. Sembrar uno ahora
  obligaría a sembrar cinco después.
- **`Servicios`**: seis servicios reales, más el `Impuesto` y las `CategoriasServicios` que la tabla
  arrastra —también vacíos—. **Su administración no tiene tiquete en esta fase**: esto es andamio para
  que el módulo arranque usable.
- **Mecánicos**: tres empleados con `Especialidad` poblada. No es capricho: **el #51 los necesita para
  poder probar solapamientos**, y con un solo empleado no hay conflicto que provocar.

Dos cosas que no son de este módulo y quedaron tocadas: `Servicios` y `Empleados`. Está anotado en el
procedimiento. Si preferís que la semilla de empleados viva en el #32, es mover un bloque.

Y una trampa del esquema que vale repetir: **`Empleados` usa `EstadoLaboral`, no `Estado`**. El #32 ya
se la había encontrado; el nombre no sigue la convención del resto.

### 49.c La duración es obligatoria en la API aunque la columna admita NULL **[decisión]**

§2.d daba dos opciones y recomendaba ésta. Aplicada: `DuracionEstimadaMin` admite `NULL` en la tabla,
pero el DTO la exige y el diálogo propone **60 minutos**.

El motivo es el #51: **con `NULL` no puede calcular solapamientos**, y su criterio 1 quedaría a medias
sin que se note. Es más restrictivo que la columna, pero no contradice ningún criterio.

Techo de 480 minutos (media jornada): más que eso es un error de tipeo, no un turno.

### 49.d La regla de negocio 2 no la impone ninguna llave foránea

El criterio 2 dice «limitar el desplegable a los vehículos del cliente». Eso es UX. **La regla real es
que el vehículo sea del cliente**, y `Citas` tiene dos FK independientes: `ClienteID` y `VehiculoID`
son válidas por separado, así que un `POST` directo puede mandar el vehículo de otro cliente y **nada
lo nota**.

`sp_Citas_ValidarReferencias` lo rechaza (verificado: 400 con el mensaje que dice cuál de las dos cosas
pasó). Es la misma clase de agujero que el par marca/modelo del #44 — **tercera vez que aparece este
patrón**: dos FK que hay que validar como par.

### 49.e El criterio 1 pide «estado» y el criterio 4 lo fija: se muestra, no se elige

El criterio 1 enumera «estado» entre los campos del diálogo. El criterio 4 dice que la cita nace en
`'Programada'`. Se tensionan.

→ El diálogo **muestra** el estado —el usuario tiene que saber en qué va a quedar la cita— como un tag
con la aclaración «toda cita nueva se registra en este estado; se cambia después desde la lista». **No
se elige**, y el DTO ni lo declara: mandarlo responde 400.

Dejarlo elegir habría sido un segundo camino para algo que el criterio 4 fija, y el #50 es el tiquete
que lo cambia.

### 49.f Clientes y vehículos no están en `sp_Citas_ListarCatalogos`

Los desplegables del diálogo son cinco, y el procedimiento sirve **tres**: servicios, mecánicos y
estados. Clientes y vehículos los sirven sus propios módulos.

Dos razones: duplicarlos sería tener dos listas de clientes que se desincronizan; y el criterio 2
necesita pedir los vehículos **después** de elegir el cliente, que es una segunda petición por
definición (`GET /vehiculos?clienteId=`, el filtro que el #46 dejó servido).

### 49.g Lo que quedó sin verificar **[no verificado]**

La API completa: los dos seeds, el alta, el estado inicial, el consecutivo bajo concurrencia real, los
cinco obligatorios, la regla de negocio 2, el rechazo de `codigo` y `estadoCitaId`, la duración fuera
de rango, y los 403.

Del navegador: el diálogo, el desplegable dependiente cliente→vehículo, el `Calendar` con hora, el
aviso de «este cliente no tiene vehículos activos», y el modo mock.

---

## #50 — Estados de la cita

### 50.a Una máquina de estados, no sólo la regla del criterio 4 **[decisión]**

§2.a daba dos caminos y **recomendaba la tabla de transiciones**. Aplicada, y vale explicar por qué
importa: el criterio 4 prohíbe **una** transición (reprogramar desde Atendida o Cancelada), pero deja
sin responder las que un usuario va a intentar igual — ¿confirmar una cita cancelada? ¿atender una en
la que el cliente no vino? ¿cancelar una ya atendida? **Con sólo la regla del criterio 4, las tres
pasan.**

La tabla, en `sp_Citas_ValidarTransicion`:

| Desde | Puede pasar a |
|---|---|
| Programada | Confirmada, Atendida, Reprogramada, Cancelada, Cliente ausente |
| Confirmada | Atendida, Reprogramada, Cancelada, Cliente ausente |
| Reprogramada | Confirmada, Atendida, Reprogramada, Cancelada, Cliente ausente |
| Cliente ausente | Reprogramada, Cancelada |
| **Atendida** | (ninguna — terminal) |
| **Cancelada** | (ninguna — terminal) |

Dos decisiones dentro de la tabla:

- **`Atendida` y `Cancelada` son terminales.** El criterio 4 lo dice para reprogramar; extenderlo a
  todo es lo conservador — una cita atendida no vuelve atrás, y una cancelada se reemplaza por otra
  nueva, no se resucita.
- **`Cliente ausente` NO es terminal.** El cliente no vino, pero puede volver a agendar. Si fuera
  terminal, la recepcionista tendría que crear una cita nueva y perdería la relación con la original.

**Esto es el molde del #56, #57, #62 y #65**, que son máquinas de estados también. Está escrito como
tal en el encabezado del archivo.

Y la regla vive en el procedimiento, **no en el front**: la pantalla tiene una tabla espejo que sólo
decide qué botones ofrecer —ofrecer una acción que va a fallar es peor que no ofrecerla— pero un `PATCH`
a mano recibe el 409. Están duplicadas a propósito y **hay que mantenerlas alineadas**; está anotado en
los dos lados.

### 50.b El motivo de la cancelación va en dos lados **[decisión]**

§2.b: **`Citas` no tiene columna de motivo** y el criterio 3 lo pide. Las tres salidas eran
`Observaciones`, `Bitacoras`, o pedir una columna (que cambia el DDL, y no lo tocamos).

→ **Las dos primeras juntas**, que es lo que el documento recomendaba:

- **En `Observaciones`**, anexado como `'Cancelada: <motivo>'` — para que se **vea en el detalle**. Se
  anexa y no reemplaza: lo que ya estaba escrito es información de alguien. Y con `LEFT(..., 300)`,
  porque la columna es `varchar(300)` y anexar sin truncar fallaría justo en la operación que menos
  conviene que falle.
- **En `Bitacoras`**, con usuario, fecha, IP, estado anterior y nuevo — para que quede **auditado**
  (AUD-01).

Sí, es el mismo dato en dos lugares. Es el precio de que el esquema no tenga la columna, y me pareció
mejor que elegir entre «se ve pero no se audita» o «se audita pero no se ve». **Si preferís una sola,
la de `Observaciones` es la que el criterio necesita.**

La auditoría se escribe **en el servicio y no en el procedimiento**: el usuario y la IP los conoce la
petición, no la base. Y con `registrar` y no `registrarObligatorio` — que la auditoría falle no puede
deshacer un cambio de estado que el usuario ya vio aplicado. Es la regla del proyecto desde el #29.

### 50.c `sp_Citas_ValidarDisponibilidad` nace acá pero **es del #51** **[decisión]**

§2.c: el criterio 2 pide «validar la disponibilidad del mecánico», y eso **es literalmente el trabajo
del #51**. El documento decía «conviene hacer el #51 antes o los dos juntos», y el orden del tablero
pone este primero.

→ El procedimiento nace acá con **lo mínimo que el criterio 2 necesita** —el solapamiento— y el #51 es
su dueño: es el que le va a agregar el horario del taller, los días no laborables y lo que su documento
pida. Sin esto, el criterio 2 del #50 quedaría a medias.

Tres decisiones que ya quedaron tomadas y que el #51 hereda:

- **Intervalos abiertos**: dos citas pegadas no se pisan. Verificado — reprogramar a las 10:00 cuando la
  otra termina a las 10:00 se acepta.
- **Las citas terminales no ocupan agenda.** Una cancelada o con el cliente ausente no bloquea el
  horario; sería absurdo que una cancelación siguiera reservando al mecánico.
- **El fin sale de `FechaHora + DuracionEstimadaMin`**, que es exactamente la razón por la que el #49
  hizo obligatoria la duración.

Y el mensaje dice **con qué cita** choca (`'... ya tiene la cita CIT-2026-0008 de 02/11/2026 09:00 a
10:00.'`), no sólo que está ocupado: sin eso el usuario tiene que ir a buscarla.

### 50.d El permiso del cambio de estado: `citas/cancelar` **[decisión]**

El catálogo ya tenía `citas/consultar`, `citas/registrar`, `citas/modificar` y **`citas/cancelar`** —por
una vez, no hubo que agregar nada—.

→ El endpoint de estado pide **`citas/cancelar`** y el PATCH general pide `citas/modificar`. La razón:
cancelar es la operación más fuerte que ese endpoint expone, y el catálogo la tenía separada a propósito
— un rol que puede corregir la hora de una cita no necesariamente puede cancelarla.

**La consecuencia a revisar:** con esto, quien tiene `citas/cancelar` puede aplicar **los seis** estados,
no sólo cancelar. Separar «confirmar» de «cancelar» pediría dos endpoints o un permiso por estado, y eso
no está en ningún criterio. Si preferís que confirmar/atender vayan por `citas/modificar` y sólo cancelar
por `citas/cancelar`, es partir el endpoint en dos — decilo y lo hago.

### 50.e Un detalle del mapeo de errores que hubo que corregir

El servicio mapeaba el código 50601 al literal genérico `'Debe completar los campos obligatorios.'`, y
eso **tapaba los dos mensajes precisos** que el #50 agrega: falta el motivo, falta la fecha nueva. El
usuario veía «complete los campos obligatorios» sin saber cuál de los dos condicionales no mandó.

Corregido: se pasa el mensaje del procedimiento. El caso del #49 no cambia, porque
`sp_Citas_Insertar` lanza el 50601 **con el literal exacto del criterio**.

### 50.f Lo que quedó sin verificar **[no verificado]**

La API completa: las seis transiciones válidas, los dos terminales por los dos caminos, el motivo
obligatorio y su longitud mínima, la fecha obligatoria al reprogramar, el solapamiento y el caso pegado,
la revalidación en el PATCH general, el rechazo de `estadoCitaId` en el PATCH general, la auditoría en
`Bitacoras` y el 403.

Del navegador: el diálogo de confirmación de cancelación, el diálogo de cambio de estado con sus dos
variantes (fecha / motivo), los botones de transición por fila, y el modo mock.

---

## #51 — Disponibilidad del mecánico

El #50 había dejado una versión mínima de esto porque su criterio 2 la necesitaba. **Este tiquete es el
dueño** y la reescribió con la forma que su §2.b pide, que no es la obvia.

### 51.a El procedimiento devuelve filas, no un sí/no **[decisión]**

§2.b: el criterio 2 no pide sólo rechazar, pide **indicar con cuál choca**. Un `BIT` no alcanza.

→ Quedaron **dos** procedimientos:

| Procedimiento | Qué hace |
|---|---|
| `sp_Citas_ListarConflictos` | devuelve las citas que se solapan (0..n) |
| `sp_Citas_ValidarDisponibilidad` | las consulta y lanza el 50608 con el literal + el detalle |

El primero sirve para que la pantalla **avise antes de guardar**; el segundo es la regla. Esa separación
**es el criterio 4**: lo primero es comodidad, lo segundo es lo que no se puede evadir.

Una consecuencia de diseño que decidí a conciencia: **el botón de guardar no se deshabilita cuando el
aviso dice que hay conflicto.** Si lo deshabilitara, la pantalla quedaría más restrictiva que el
servidor por un aviso que puede estar desactualizado (otro usuario liberó el horario mientras el diálogo
estaba abierto). El usuario puede intentarlo y recibir el rechazo real.

Y hay **una duplicación de la consulta** entre los dos procedimientos, a propósito: `EXEC` devolvería el
recordset del primero al cliente, y esta validación se llama **desde dentro** de `sp_Citas_Insertar`,
cuyo recordset es la fila creada. La alternativa era una tabla temporal por cada alta. Está anotado en el
código.

### 51.b ¿«Reprogramada» ocupa? **Sí** **[decisión]**

§2.c dejaba la pregunta abierta y decía que la respuesta **depende de cómo el #50 lo implemente**. Con el
#50 en la mano: **actualiza `FechaHora` en la misma fila**, no crea una cita nueva.

→ Entonces una cita reprogramada está en su horario **nuevo**, y ese horario está ocupado de verdad. **Sí
ocupa.** Verificado.

Si el #50 hubiera creado una cita nueva, la vieja no debería ocupar — y ahí la respuesta sería la
contraria. Lo dejo escrito porque es exactamente el tipo de cosa que se rompe si alguien cambia el #50.

### 51.c Los bordes: intervalos abiertos

El error clásico de esta comparación. Una cita que termina 10:00 y otra que empieza 10:00 **no** se
solapan. La condición es `inicioA < finB AND inicioB < finA`, con `<` y no `<=`.

Verificado en los dos sentidos —pegada al inicio y pegada al final— y no sólo consultando: el alta pegada
devolvió **201**.

### 51.d La duración nula: las dos salidas de §2.a, juntas

§2.a recomendaba obligatoria en el DTO **y** `ISNULL` en el procedimiento, «porque las filas viejas o
cargadas a mano pueden tener nulos». Las dos están: el #49 la hizo obligatoria, y acá va
`ISNULL(DuracionEstimadaMin, 60)`.

Lo probé de la única forma que sirve: **puse un `NULL` a mano** en una cita y la validación siguió
funcionando. Sin el `ISNULL`, esa cita no habría bloqueado nada y el hueco habría pasado desapercibido.

### 51.e El #49 había dejado el alta sin validar, y era de este tiquete

`sp_Citas_Insertar` no llamaba a la validación de disponibilidad: el #49 la dejó afuera porque era del
#51. **Acá se agregó.** Sin eso se podía crear una cita encima de otra del mismo mecánico, y el criterio
4 quedaría a medias justo en la operación más común.

Vale como nota de coordinación: cuando un tiquete deja algo «para el siguiente», el siguiente tiene que
volver a mirar el anterior. Este es el segundo caso en la serie (el otro fue la clave de permiso del #44
que el #45 tuvo que asignar).

### 51.f Lo que el criterio 5 reconoce, y dónde quedó escrito

**No hay tabla de espacios ni áreas de trabajo en el esquema.** Verificado. Así que la disponibilidad
cubre **sólo al mecánico**, y la validación por espacio queda pendiente hasta que esa tabla exista.

Está escrito en tres lugares: el encabezado del procedimiento, este archivo, y —lo que me parece más
importante— **en la propia pantalla**: el aviso de disponibilidad dice *«Se valida solo la agenda del
mecánico. El sistema no controla la disponibilidad de espacios o bahías.»* Sin eso, alguien puede leer
«el mecánico está libre» y creer que el sistema garantizó que hay una bahía.

### 51.g Lo que quedó sin verificar **[no verificado]**

La API completa, y **toda por `curl`**, que es lo que el criterio 4 pide: los cuatro casos de
solapamiento, los dos bordes, otro mecánico, los dos estados que no ocupan, Reprogramada que sí ocupa, la
exclusión de la propia cita, la duración nula, y el rechazo real en el alta y en la reprogramación.

Del navegador: el aviso de disponibilidad en el diálogo —que aparezca al elegir mecánico/fecha/duración,
que muestre los conflictos, y que **no** deshabilite el guardado—. Y el modo mock, que replica la misma
regla de intervalos abiertos y los mismos estados que no ocupan.

---

## #52 — Agenda de citas

### 52.a El «calendario» es una agrupación por día, y **no se sumó ninguna dependencia** **[decisión]**

§2.a era la decisión importante del tiquete: **PrimeReact no trae un componente de calendario de
eventos** —su `Calendar` es un selector de fechas— y daba tres caminos. El documento recomendaba el
tercero.

→ Aplicado: la vista de calendario es una **agrupación por día**, con tarjetas que muestran
`09:00 – 10:00` y los cuatro datos restantes del criterio 1. Cumple el espíritu —ver la ocupación de un
vistazo— con el design system actual.

**El camino que no tomé, y por qué:** sumar FullCalendar o similar sería **la primera dependencia de UI
del proyecto** desde su arranque, que hasta ahora se sostiene con PrimeReact y nada más. Eso merece una
decisión tuya, no un `npm install` al pasar. Una vista de cuadrícula completa —con arrastrar para
reprogramar— **es un tiquete propio**, y ahí sí valdría la pena discutir la dependencia.

Si preferís la cuadrícula ahora, decilo: la lógica de agrupación y el detalle ya están, cambia el
dibujo.

### 52.b Los filtros van al servidor — por primera vez desde el #22 **[decisión]**

§2.b: en usuarios, roles, clientes y vehículos el filtrado quedó en el cliente porque **las listas son
chicas**. Las citas son distintas: crecen sin techo con el tiempo, y el criterio 2 pide filtrar por
**rango de fechas**, que es exactamente el filtro que evita traerlas todas.

→ Los tres filtros del criterio 2 —rango, mecánico, estado— van a `sp_Citas_Listar`. Es el segundo
procedimiento del proyecto que filtra del lado del servidor, después de `sp_Permisos_Listar` (#22).

Dos detalles:

- **El rango es cerrado-abierto** (`>= desde`, `< hasta`). Es lo que hace que «hoy» sea de medianoche a
  medianoche sin pensar en el último milisegundo, y el mock usa la misma convención — si no, la agenda
  se vería distinta según el modo.
- **El rango arranca hoy a medianoche, no «ahora»**: una agenda de hoy tiene que incluir la cita de las
  8 aunque ya sean las 10.

**El buscador de texto sí quedó en el cliente**, y es deliberado: el criterio 2 no lo pide, y moverlo al
servidor perdería el «sin acentos» gratis que el #42 documentó. Lo implementé con `normalize('NFD')`
para que la vista de calendario —que no usa `DataTable`— busque igual que la lista.

### 52.c El criterio 4 choca con el permiso único del #50

El criterio dice «las acciones de estado disponibles **según sus permisos**», y §2.d proponía mostrar
«Reprogramar» con `citas/modificar` y «Cancelar» con `citas/cancelar`.

**No se puede hacer sin mentir.** El #50 puso los seis cambios de estado en **un solo endpoint** que
pide `citas/cancelar` (ver §50.d): si la pantalla mostrara «Reprogramar» a alguien que tiene
`citas/modificar` pero no `citas/cancelar`, el botón daría 403.

→ El detalle muestra las acciones si el usuario tiene `citas/cancelar`, y si no lo tiene lo dice. **La
pantalla refleja lo que la API permite, no lo que el documento imaginaba.**

Si querés la separación de §2.d, hay que partir el endpoint del #50 en dos —uno para cancelar, otro para
los demás estados— y entonces la pantalla puede distinguirlos. Es la misma pregunta que dejé abierta en
§50.d; **las dos se resuelven con la misma decisión tuya.**

### 52.d Los catálogos se piden también en modo lectura

Igual que el ajuste que el #46 hizo con los clientes en vehículos: desde el #52 los catálogos alimentan
**los filtros del criterio 2**, que un usuario de sólo lectura tiene todo el derecho de usar. Los
clientes siguen siendo sólo para el diálogo de alta.

### 52.e Un detalle de TypeScript que vale conocer

`[...map.entries()]` **no compila** en este proyecto: el `target` del `tsconfig` no habilita
`downlevelIteration`. Hay que usar `Array.from(map.entries())`. Vale para cualquier iterador de `Map` o
`Set` en el front.

### 52.f Lo que quedó sin verificar **[no verificado]**

La API: los ocho casos de filtrado (solos y combinados), los seis datos resueltos en una sola consulta y
el `execution_count` que confirma que no hay N+1.

Del navegador —que en este tiquete es casi todo, porque es un tiquete de UI—: las dos vistas, el cambio
de pestaña, los tres filtros dibujados, **la diferenciación visual del criterio 3**, el clic que abre el
detalle, y el modo mock.

Es el tiquete de la serie donde más pesa no haber abierto el navegador. Si vas a probar algo a mano,
empezaría por acá.

---

## #53 — Registrar recepción

### 53.a El criterio 4 es una advertencia, y eso necesita una marca explícita **[decisión]**

§2.c: *«debe advertir … y permitir confirmar»*. **No es una validación que rechaza.** Y eso rompe el
patrón de todo el resto del proyecto, donde el servidor rechaza y punto.

La salida: `@KilometrajeConfirmado` / `kilometrajeConfirmado`. El procedimiento rechaza un kilometraje
menor **sólo si viene sin confirmar**; con la marca sigue de largo.

Por qué importa: sin la marca, el criterio se cumpliría sólo si nadie llama a la API directo, y este
proyecto ya aprendió tres veces que eso no alcanza (#33, #36, #51). Con la marca, **la diferencia entre
«el usuario aceptó el aviso» y «el aviso no se mostró» queda en la petición**.

Detalle de HTTP: el rechazo es **409 y no 400**. Un 400 diría «arreglá el dato», y el dato puede estar
perfecto — si el odómetro se cambió o se reinició, el valor menor es el correcto. Es un conflicto con el
estado que el usuario puede aceptar.

### 53.b El kilometraje del vehículo se actualiza **siempre con lo recibido** **[decisión]**

§2.d dejaba la pregunta abierta: si el criterio 4 permite registrar uno menor, ¿el vehículo se actualiza
igual o se conserva el mayor?

→ **Se actualiza con lo recibido**, incluso si es menor. Es el dato de **este** ingreso, y si el
odómetro se cambió o se reinició, el valor menor es el correcto. La serie histórica no se pierde:
`Recepciones.KilometrajeActual` la conserva.

Si preferís conservar el mayor, es un `CASE` en el `UPDATE` — pero entonces la ficha del vehículo diría
un kilometraje que el vehículo no tiene.

### 53.c El dato que el #47 buscaba estaba acá

El #47 buscó una serie histórica de kilometraje y no encontró tabla dedicada.
**`Recepciones.KilometrajeActual` es esa serie** — y el #47 ya la usa así, porque la encontré al
implementarlo. Este tiquete es el que la llena.

Está anotado en el encabezado del procedimiento y en la entidad, para que nadie «optimice» esa columna
pensando que duplica la ficha del vehículo. **No la duplica: la ficha se sobrescribe y esto no.**

### 53.d El consecutivo se reusó, no se reinventó

Segundo de cinco. El #49 dejó el patrón escrito en `CONTEXTO-DESARROLLO.md` §4 y acá se aplicó igual con
el prefijo `REC-`: dentro de la transacción, `WITH (UPDLOCK, HOLDLOCK)`, contador por año derivado de los
códigos existentes.

Verificado con cinco peticiones en paralelo: cinco códigos distintos, sin huecos. **La decisión del #49
funciona en el segundo módulo sin cambios**, que era el punto de escribirla.

### 53.e Los accesorios y los daños viajan como JSON, no una llamada por renglón **[decisión]**

El criterio 6 pide **una transacción con `ROLLBACK` completo** sobre cuatro tablas. Si la API insertara
los accesorios uno por uno llamando a `sp_RecepcionesAccesorios_Insertar`, un fallo en el tercero
dejaría los dos primeros guardados — y no hay forma de que la API abra una transacción que abarque las
cuatro llamadas sin manejarla ella, que es justo lo que el criterio pone en el procedimiento.

→ Van como **JSON en un parámetro**, y el procedimiento los inserta con `OPENJSON` dentro de su
transacción. Los dos procedimientos que el criterio 6 nombra **existen igual** —el #54 puede necesitar
agregar un accesorio a una recepción ya creada— pero el alta no los usa.

Lo verifiqué de la única forma que sirve: le pasé un JSON inválido, que revienta **después** del
`INSERT` de la cabecera. Resultado: nada guardado, kilometraje sin mover, `@@TRANCOUNT` en 0.

### 53.f Dos juegos de valores que son de la UI, no del esquema

- **`NivelCombustible` es `varchar(20)`**, no un número ni una FK. El criterio 1 pide el «nivel
  aproximado», así que las opciones (`Reserva`, `1/4`, `1/2`, `3/4`, `Lleno`) las define la pantalla. Se
  ofrecen como desplegable y no como texto libre para que **la lista del #54 sea comparable**: con texto
  libre, «1/2», «medio» y «Medio tanque» serían tres valores distintos para lo mismo.
- **`ZonaVehiculo` también es texto.** Hay dieciséis zonas sugeridas, pero el desplegable queda
  **`editable`**: encerrar a quien recibe el vehículo en una lista fija sería peor que dejarlo escribir,
  y la tabla no lo impide.

Si querés que alguno de los dos sea un catálogo de verdad, necesita tabla — y eso cambia el DDL.

### 53.g Los permisos: dos claves, y ninguna de borrado **[decisión]**

§2.e: el catálogo **no tenía ninguna clave de recepciones**. Cuarta vez en estas fases (#45, #47, #48).

→ `recepciones/consultar` y `recepciones/registrar`, asignadas a los roles que ya tienen
`citas/registrar` —los que atienden el mostrador—. Medido, no supuesto.

**No hay `desactivar` ni `eliminar`, a propósito**: una recepción es un hecho que ocurrió —el vehículo
entró al taller— y ninguno de los dos tiquetes del módulo pide anularla. Si algún día hace falta, será
una **anulación con motivo** y no un borrado, y tendrá su propia clave. Por eso el contrato del servicio
tampoco tiene `actualizar` ni `eliminar`.

### 53.h Lo que quedó sin verificar **[no verificado]**

La API completa: el alta con las tres tablas, el descarte de renglones vacíos, el consecutivo bajo
concurrencia, **el `ROLLBACK` forzado**, la actualización del kilometraje en los dos sentidos, el
criterio 4 sin y con confirmación, los cuatro obligatorios, el `0` km, el vehículo de otro cliente y el
rechazo de `codigo`.

Del navegador: el diálogo con sus doce campos, **los dos sub-formularios de accesorios y daños** —que es
un patrón nuevo en el proyecto—, el aviso de kilometraje en el campo, el diálogo de confirmación, el
detalle que se abre al registrar, y el modo mock.

---

## #54 — Fotografías y consulta de recepción

### 54.a Los archivos van a disco, y **la limitación queda dicha** **[decisión + bloqueado a medias]**

§2.a: `RecepcionesFotos.RutaArchivo` es texto, la base guarda **dónde está** la imagen, y el esquema no
dice dónde es eso. Tres caminos, y el de `VARBINARY` **no se puede sin cambiar el DDL** — descartado.

→ **Disco del servidor**, carpeta configurable por `FOTOS_RECEPCIONES_DIR` (por omisión
`apps/api/almacen/recepciones/`, agregada al `.gitignore`), servida como estático en `/fotos/`.

**Lo que hay que saber, y está escrito en cuatro lugares** (el almacén, el procedimiento,
`CONTEXTO-DESARROLLO.md` §4 y el PR):

- **Las fotos no están en git ni en la base.** Si el proyecto se entrega como repositorio + script SQL,
  **no viajan**. En un hosting efímero se pierden en cada despliegue.
- Eso es una consecuencia del esquema, no un descuido. **La alternativa real es pedir una columna
  `VARBINARY`** al dueño del esquema, o sumar un servicio externo con credenciales que el proyecto hoy
  no tiene.

Lo anoto acá porque es el tipo de cosa que un revisor descubre en el peor momento.

### 54.b El criterio 2 se verifica por los **primeros bytes**, no por la extensión

`'Solo se permiten imágenes de hasta 5 MB.'` en el navegador y en la API. Pero en la API la
verificación no es la obvia: **el `Content-Type` y la extensión los escribe quien sube el archivo.**

→ `AlmacenDeFotos` mira los *magic numbers* —los primeros bytes— para JPEG, PNG, GIF y WEBP.

Lo probé con el caso que importa: **un archivo `.jpg` cuyo contenido es `<?php system($_GET["c"]); ?>`**.
Llega con `image/jpeg` y extensión válida, y se rechaza. Sin la verificación de bytes, ese archivo
habría quedado en el disco del servidor.

Y hubo que **envolver el `FileInterceptor`**: el `limits.fileSize` de multer respondía
`413 'File too large'` — correcto como HTTP, pero no es el literal del criterio y el usuario vería un
mensaje en inglés del middleware. La alternativa (subir el límite y dejar que el almacén rechace) habría
cargado 500 MB en memoria antes de mirar nada. **El límite queda en el interceptor; lo que se cambia es
el mensaje.**

### 54.c El criterio 5 decide la forma del endpoint **[decisión]**

«sin perder las ya cargadas» significa que **la subida es incremental**: un endpoint por foto, y la
pantalla las sube **de a una y en serie**, agregando cada una al estado antes de intentar la siguiente.

Consecuencia que vale marcar: **acá no hay transacción, al revés del #53.** Cada foto es una operación
independiente — envolver tres subidas en una transacción sería exactamente lo contrario de lo que el
criterio pide.

En serie y no en paralelo, además: con `Promise.all` un fallo dejaría en duda cuáles llegaron, y el orden
en que aparecen sería el del azar de la red.

### 54.d Las imágenes son accesibles sin sesión **[decisión — revisá esto]**

El estático de `/fotos/` **no pasa por el guard**: `GET /fotos/5/uuid.jpg` sin cookie devuelve **200**.
Verificado.

Es deliberado: son archivos y no endpoints, y el `ValidationPipe` y el guard de permisos no tienen nada
que hacer con un JPEG. La URL es un UUID no adivinable, así que no está listada ni indexada — pero **no
es un secreto**: quien tenga el link la ve.

Para el alcance de este proyecto me parece aceptable y lo dejo explícito. **Si las fotos tienen que ser
privadas** —y en un taller, la foto de un auto con su placa puede ser dato personal— hay que servirlas
por un endpoint con el guard leyendo el archivo, y eso es un tiquete propio. Está escrito en `main.ts`.

### 54.e Lo que el mock no puede replicar

`recepcionesLocal.subirFoto` guarda un `data:` URL en memoria: no hay disco ni servidor. Replica las
validaciones de **tamaño y tipo**, así que no es más permisivo en lo que se puede comparar.

**Lo que no puede replicar es la verificación por los primeros bytes**: el navegador da el `type` que el
sistema operativo declaró, no el contenido real. Contra la API un `.jpg` que es un script se rechaza; en
modo mock pasaría. Está anotado en el propio archivo.

### 54.f El orden de las dos mitades del borrado

El criterio 4 borra **dos cosas**: la fila y el archivo. El orden importa:

- **Primero la fila, después el archivo.** Al revés, si el borrado de la fila fallara, el detalle
  mostraría una imagen rota — y una imagen rota es peor que un archivo de más en el disco.
- **El procedimiento devuelve la ruta** para que la API sepa qué borrar. Sin eso, la fila se iría y el
  archivo quedaría huérfano sin que nadie sepa cuál era.
- **Si el archivo no se puede borrar, la operación no falla** (§2.e): la fila ya no está y el criterio se
  cumplió. Va al log, igual que la bitácora best-effort del #26.

Y en la subida el orden es el inverso, por la misma razón: **primero el archivo, después la fila**, y si
la fila falla el archivo se borra. Una fila que apunta a un archivo inexistente es una imagen rota; un
archivo sin fila es basura invisible.

### 54.g Un input nativo y no el `FileUpload` de PrimeReact **[decisión]**

`FileUpload` arma su propia petición y no deja poner `credentials: 'include'` sin pelear, que es lo que
manda la cookie de sesión. Con un `<input type="file">` oculto, la subida la hace el servicio como
cualquier otra llamada del proyecto.

Y en `recepcionesApi.subirFoto` **no se usa el helper `pedir`**: ese pone
`Content-Type: application/json`, y en un `multipart/form-data` el navegador tiene que poner el suyo
**con el `boundary`**. Fijarlo a mano rompe la subida de una forma que el error no explica.

### 54.h Lo que quedó sin verificar **[no verificado]**

La API completa: las subidas válidas, los **tres** rechazos del criterio 2 (tipo real, extensión
mentirosa y tamaño), el nombre generado, el detalle con los cuatro conjuntos, el borrado de la fila **y**
del archivo, el 404 del segundo borrado, el estático sirviendo la imagen, y los 403.

Del navegador: la galería, el botón de agregar, la subida en serie de varias fotos, el diálogo de
confirmación del criterio 4, y el modo mock. Tampoco se provocó un fallo de disco para ver el
best-effort del borrado del archivo.

---

## #55 — Registrar diagnóstico

### 55.a Los criterios 2 y 3 piden columnas que el esquema no tiene **[bloqueado a medias]**

**Es el hallazgo más importante de este tiquete.** Medido:

```
ServiciosXDiagnosticos   DiagnosticoID, ServicioID              ← sin cantidad, sin precio
RepuestosXDiagnosticos   DiagnosticoID, ProductoID, Cantidad    ← sin precio
```

El criterio 2 pide servicios «con su cantidad y precio» y el criterio 3 repuestos «con cantidad y
precio». **No hay dónde guardar la cantidad del servicio ni el precio de ninguno de los dos.**

Y no es un olvido del esquema. Mirá la cotización, cinco tiquetes después:

```
ServiciosXCotizaciones   ..., HorasManoObra, CostoManoObra, Aprobado
ProductosXCotizaciones   ..., Cantidad, PrecioUnitario, Aprobado
```

**El esquema pone los precios en la cotización, no en el diagnóstico**, y tiene sentido de negocio: el
diagnóstico dice *qué hace falta*, la cotización dice *cuánto cuesta* y es la que congela el precio —
que es exactamente lo que el #47 verificó en las órdenes.

→ Se aplicó la salida recomendada de §2.a:

- se guarda **qué** servicios y **qué** repuestos, con la cantidad de los repuestos (la única que la
  tabla admite);
- la lectura **calcula** el `precioVigente` del catálogo y lo devuelve;
- ese cálculo alimenta `Diagnosticos.CostoEstimado`, **una columna que sí existe** y es donde el esquema
  quiere el número.

**Lo que no se hizo, a propósito:** inventar un `VARCHAR` para meter el precio adentro, ni pedir columnas
nuevas.

**La consecuencia, que está dicha en la pantalla:** el precio del diagnóstico es el **vigente hoy**, no
uno congelado. Si el catálogo cambia, el costo estimado de un diagnóstico viejo cambia con él. El aviso
dice literalmente *«Los precios son los vigentes del catálogo y sirven para estimar. El precio en firme
se congela en la cotización.»* Sin eso, alguien lee el total como un compromiso.

**Si querés que el diagnóstico congele precios, hay que pedir columnas** —`PrecioUnitario` en los dos
puentes y `Cantidad` en el de servicios— al dueño del esquema. Es la segunda petición de DDL de esta
serie, después de la de T2.

### 55.b La existencia disponible se **suma** entre bodegas **[decisión]**

§2.b: `ExistenciasProductos` la guarda **por bodega**, así que había que elegir entre sumar todas o
mostrar una.

→ **Se suman.** Decir «hay 4» cuando hay 3 en una bodega y 1 en otra es cierto; elegir una escondería el
resto y el usuario pediría un repuesto que sí existe.

Y el aviso de existencia insuficiente **es un aviso, no un bloqueo**: un diagnóstico puede pedir un
repuesto que hay que encargar. Bloquearlo impediría diagnosticar lo que realmente hace falta.

### 55.c Tres reglas de las tablas puente que no son obvias

Las tres tablas son puentes **sin clave propia**, y eso decide cómo se tratan los duplicados:

- **Servicios: se deduplican.** El mismo servicio dos veces sería una fila indistinguible sin
  significado. `DISTINCT` en el alta, `NOT EXISTS` en el procedimiento individual. Y en silencio: agregar
  dos veces el mismo servicio es un doble clic, no un error que valga interrumpir.
- **Repuestos: se suman.** Acá el duplicado **sí significa algo** —hacen falta más unidades— así que las
  cantidades se acumulan (`GROUP BY` en el alta, `UPDATE` en el individual). Verificado: 2 + 3 quedó
  como una fila de 5.
- **Mecánicos: el responsable se agrega solo.** Si no estuviera en `MecanicosXDiagnosticos`, la consulta
  del #59 mostraría un diagnóstico «sin mecánicos» que sí tiene uno. El criterio 4 habla de asociar
  *varios*; el responsable es el primero.

### 55.d Dos catálogos más que estaban vacíos **[decisión]**

`Productos` y `ExistenciasProductos` estaban en **cero filas**, igual que `Servicios` en el #49. Es el
mismo caso: **catálogos de negocio sin tiquete de administración en esta fase**.

→ `sp_Diagnosticos_SembrarProductos` siembra 8 productos con sus seis catálogos (marca, categoría, tipo,
unidad, impuesto, bodega) **y existencias en la bodega principal** — sin existencias, el criterio 3
mostraría «0 disponibles» para todo y no se podría ver funcionando.

**Una consecuencia que hay que saber:** la pantalla lee los catálogos de servicios y repuestos de
`data/diagnosticos-semilla.ts` **incluso contra la API**, porque no hay endpoint que los liste. La
semilla replica los mismos códigos, nombres y precios que los procedimientos siembran, así que los ids
coinciden. Cuando exista el módulo de inventario, eso se cambia por una llamada y nada más. Está anotado
en la página.

### 55.e El permiso que faltaba, otra vez

El catálogo tenía `diagnosticos/consultar`, `registrar` y `aprobar`, pero **no `modificar`** — y el #56
es «modificar diagnóstico».

→ Agregado y asignado acá, en el primer tiquete del módulo, para que el #56 no arranque tropezando. A
los roles que ya tienen `diagnosticos/registrar`: el mecánico que escribe el diagnóstico es el que lo
corrige.

**Quinta vez en esta serie** (#45, #47, #48, #53, #55). A esta altura vale como observación general: **el
catálogo de permisos del #22 se armó para las fases 1 y 2, y las fases 3 y 4 le van a faltar claves de
forma sistemática.**

### 55.f Lo que quedó sin verificar **[no verificado]**

La API completa: los cinco estados, los tres casos de obligatorios, el alta con las tres listas, las tres
reglas de duplicados, el rechazo de `estadoDiagnosticoId`, la lectura con precios y existencias, **el
`ROLLBACK` forzado** y el 403.

Del navegador: el diálogo con sus nueve campos, el `MultiSelect` de servicios, el sub-formulario de
repuestos con la existencia a la vista, el aviso de existencia insuficiente, el costo sugerido, el
detalle, y el modo mock.

---

## #56 — Modificar diagnóstico

### 56.a El criterio 4 no tiene dónde guardarse: va a `Bitacoras` **[decisión]**

**`Diagnosticos` no tiene columnas de «quién cambió el estado» ni «cuándo».** Medido, y el criterio 4
las pide.

El dato que hace la decisión: **`Cotizacion` sí las tiene** (`UsuarioResuelveID`, `FechaResolucion`). O
sea que el esquema previó eso para la cotización y **no** para el diagnóstico. No es que falte una
convención: falta esa columna en esa tabla.

→ El «quién y cuándo» va a **`Bitacoras`** (§2.c, la salida recomendada), que existe, tiene usuario,
fecha, IP y descripción, y es para lo que se creó (#25). El #57 ya pide registrar la aprobación ahí, así
que el módulo queda coherente.

**Y la otra mitad, que el documento marcaba:** si el histórico vive en la bitácora, la pantalla tiene
que poder leerlo. Por eso agregué `sp_Diagnosticos_ListarHistorialDeEstados` y
`GET /diagnosticos/:id/historial`, y el detalle lo muestra como línea de tiempo. **Sin eso, el criterio
4 se cumpliría «en algún lugar del sistema» y no donde el usuario mira.**

Lo que hay que aceptar: **el histórico se consulta en la bitácora, no en la fila del diagnóstico.** Si
querés que esté en la fila, hay que pedir dos columnas —como las de `Cotizacion`—. Tercera petición de
DDL de la serie.

### 56.b El criterio 3 divide el flujo, y el genérico tiene que cerrarse **[decisión]**

Los cinco estados están repartidos en tres tiquetes: `Pendiente`, `En revisión` y `Finalizado` son de
acá; `Aprobado` es del #57 y `Rechazado por el cliente` del #58.

→ `sp_Diagnosticos_CambiarEstado` **rechaza** el intento de pasar a esos dos, aunque los nombres existan
en el catálogo. Si no, el #57 y el #58 serían **una formalidad evitable con el endpoint genérico** — el
mismo problema que el #36 resolvió cerrando el `PATCH` general para `activo`.

Y el mensaje dice **por dónde va cada uno**: *«La aprobación del diagnóstico tiene su propio proceso: use
la acción de aprobar.»* Un «no permitido» a secas mandaría a buscar un bug que no existe.

Tres decisiones dentro de la tabla de transiciones:

- **`Finalizado` no es terminal**: puede volver a `En revisión`. Un diagnóstico finalizado que el cliente
  no aprobó todavía puede necesitar una corrección, y el #57 sólo aprueba desde `Finalizado`. Si fuera
  terminal, un error de tipeo en un diagnóstico finalizado no tendría arreglo.
- **`Finalizado → Pendiente` no se permite.** Retroceder dos pasos borra el rastro de que el diagnóstico
  estuvo completo; el camino es de a uno.
- **`Aprobado` y `Rechazado` son terminales**, y entrar en ellos no es de este procedimiento.

### 56.c La primera edición del proyecto que valida la **situación** y no los datos

Los criterios 1 y 2 son la misma regla: **el estado decide si se puede editar**. Hasta acá todas las
ediciones del proyecto validaban datos —unicidad, obligatorios, referencias—; ésta valida en qué momento
del flujo está el registro.

Vive en `sp_Diagnosticos_ValidarEditable`, al principio del `Actualizar`, y en un procedimiento propio
porque el #57 y el #58 lo necesitan igual antes de resolver. **En el servidor y no en el front**: la
pantalla esconde el botón, pero un `PATCH` a mano recibe el 409 (#33, #36, #51).

### 56.d Las tres listas se reemplazan enteras, y `[]` no es lo mismo que ausente **[decisión]**

La pregunta que el checklist pedía definir. **Se reemplazan enteras**, con tres comportamientos:

| Se manda | Qué pasa |
|---|---|
| ausente (`undefined`) | la lista **no se toca** |
| `[]` | la lista se **vacía** |
| `[…]` | la lista se **reemplaza** |

Sin la distinción entre ausente y `[]` **no habría forma de quitar el último repuesto** de un
diagnóstico. Los tres casos están verificados.

Y el reemplazo es borrar + insertar y no un `MERGE`, porque los puentes **no tienen clave propia** y no
hay nada que actualizar en su lugar. Todo dentro de una transacción: a mitad de camino el diagnóstico
quedaría sin líneas.

**El responsable siempre queda** en `MecanicosXDiagnosticos`, incluso si la lista nueva no lo incluye —
si no, cambiar los mecánicos podría dejarlo afuera y el #59 mostraría un diagnóstico «sin mecánicos»
teniendo uno.

### 56.e Lo que el mock no puede replicar

`diagnosticosLocal` replica la regla del estado editable, la máquina completa —incluido el rechazo de
`Aprobado` y `Rechazado`—, el reemplazo de listas y el historial.

**Lo que no puede es el usuario real**: no hay sesión ni IP en `localStorage`, así que el historial
registra `'Modo local'`. Contra la API queda el usuario de verdad. Está anotado en el archivo.

### 56.f Lo que quedó sin verificar **[no verificado]**

La API completa: las cuatro transiciones válidas, las tres rechazadas (incluidas las dos que van por el
#57 y el #58), la edición en estado editable, el rechazo en los dos estados terminales por los dos
caminos, los tres comportamientos de las listas, el rechazo de `estadoDiagnosticoId` en el PATCH general,
el historial en `Bitacoras` y los dos 403.

Del navegador: el diálogo en modo edición con los campos precargados, los botones de transición del
detalle, la línea de tiempo del historial, y el modo mock.

---

## #57 — Aprobar diagnóstico

### 57.a El «quién aprobó» vive en `Bitacoras`, y por eso el registro es **obligatorio** **[decisión]**

`Diagnosticos` no tiene `UsuarioApruebaID` ni `FechaAprobacion`. El criterio 4 los pide, y **el propio
criterio da la salida**: registrar el evento en la bitácora (AUD-01).

Pero eso arrastra una decisión que §2.b marcaba y que el #29 ya había enfrentado: **si el «quién aprobó»
sólo existe en la bitácora, ese registro no puede ser best-effort.**

→ Se escribe con **`registrarObligatorio` dentro de la misma transacción** que el cambio de estado
(`dataSource.transaction` + `registrarObligatorio(evento, manager)`), que es exactamente el patrón de
`actualizarContraseniaAuditada` del #29.

Es la **segunda excepción** a la regla del proyecto —auditar es best-effort en todo el resto— y por el
mismo motivo: perder el registro dejaría **un diagnóstico aprobado sin responsable**, y ese dato es el
que respalda la cotización que viene después (#60). Es preferible que la aprobación falle y se reintente.

Detalle de implementación que salió de esto: hubo que **separar la traducción de errores** de `ejecutar`
en un método `traducir`, porque `aprobar` corre su sentencia por el `manager` de la transacción y
necesita el mismo mapeo. Si el mapeo viviera sólo dentro del `try` de `ejecutar`, la aprobación
devolvería un 500 con el texto crudo del motor.

### 57.b Este tiquete es el único camino, y eso lo garantizó el #56

§2.c: para que la confirmación, el permiso y la auditoría **no se puedan evadir**, este tiene que ser el
único camino a `'Aprobado'`.

Lo está: el `PATCH /estado` del #56 **rechaza** ese destino con 409 y un mensaje que dice por dónde va.
Verificado como parte de este tiquete, que es donde el checklist lo pedía.

Vale marcarlo porque es una dependencia real entre dos tiquetes: **si alguien "arregla" el #56 abriendo
el genérico, este tiquete queda sin efecto** y nadie se enteraría — el estado seguiría llegando a
`Aprobado`, sólo sin permiso, sin confirmación y sin auditoría.

### 57.c `POST` y no `PATCH` **[decisión]**

`POST /diagnosticos/:id/aprobar`, no `PATCH /diagnosticos/:id/estado`.

Aprobar **no es editar un campo**: es ejecutar una acción de negocio con su propia regla (sólo desde
`Finalizado`), su propia auditoría obligatoria y su propio permiso. Un `PATCH` sugeriría que es lo mismo
que cambiar el costo estimado, y el resto del proyecto usa `PATCH` para datos.

Es el primer endpoint «de acción» del proyecto. El #58 va a tener el suyo, y el #62 y el #65 también.

### 57.d El permiso ya existía, y los roles ya estaban repartidos

`diagnosticos/aprobar` **estaba en el catálogo** (#22) — es uno de los pocos permisos «de acción» que el
proyecto tiene, junto con `citas/cancelar`, `ordenes/aprobar`, `ordenes/cerrar` y `facturas/anular`.
**Primera vez en esta serie que no hubo que agregar una clave.**

Y lo tienen **`Administrador` y `Supervisor`** — medido, no supuesto. No hubo que tocar la semilla del
#35: aprobar un diagnóstico es una decisión de supervisión, y que el mecánico que lo escribió no pueda
aprobarlo solo es razonable.

### 57.e La segunda línea del diálogo no es del criterio, y la puse igual

El criterio 2 pide el literal `'¿Desea aprobar este diagnóstico?'`. El diálogo lo lleva exacto, **más
una segunda línea** en gris: *«Una vez aprobado, el diagnóstico ya no se puede modificar y queda listo
para cotizar.»*

Aprobar es **irreversible desde la pantalla** —el #56 cierra la edición y no hay «desaprobar»— y decir
qué habilita antes de confirmar es lo que hace que la decisión no sea a ciegas. El literal del criterio
queda en su propia línea y buscable.

### 57.f Lo que quedó sin verificar **[no verificado]**

La API completa: la aprobación desde `Finalizado`, el rechazo desde los **cuatro** otros estados
(incluido aprobar dos veces), el evento en `Bitacoras` con usuario e IP, el cierre del endpoint genérico,
y los dos 403.

Del navegador: el botón, el diálogo de confirmación, y el modo mock. **Y no se provocó un fallo de la
bitácora** para ver la atomicidad — está por construcción, con el mismo patrón que el #29, pero no
forzada.

---

## #58 — Rechazo del cliente

### 58.a Simétrico al #57, a propósito

Las dos acciones se parecen tanto que resolverlas distinto habría dejado el módulo **con dos formas de
contar la misma historia**. Así que el rechazo copia el #57: `POST` de acción, procedimiento propio,
transacción, `registrarObligatorio`, y el mismo tratamiento del error.

Lo único que cambia es lo que el criterio pide de más: **el motivo**.

### 58.b Desde qué estados se rechaza — el issue no lo define **[decisión]**

§2.d marcaba el hueco. El #57 exige `Finalizado`; acá el issue no dice nada.

→ **`Finalizado` y `Aprobado`**:

- **`Finalizado`**, como el #57: el cliente rechaza algo que ya se le presentó.
- **`Aprobado` también**, y es la parte que vale explicar: el cliente **puede cambiar de opinión después
  de haber aprobado**, y eso pasa. Si no se permitiera, el único camino sería crear un diagnóstico nuevo
  y se perdería la relación con el original.
- **No** desde `'Pendiente'` ni `'En revisión'`: ahí no hay nada que el cliente haya visto, así que no
  hay nada que pueda rechazar. Un diagnóstico que el taller abandona a mitad de camino **no es un rechazo
  del cliente** — eso sería otro estado, y no está pedido.

Verificado: los dos que se permiten y los dos que no, con un mensaje que dice en qué estado está.

### 58.c El criterio 3 se aplica en el #60 — así que acá se escribe como procedimiento **[decisión]**

§2.b es explícito: *«esa validación no vive acá: vive en `sp_Cotizacion_Insertar` (#60)»*.

Podría haberlo dejado como una nota. **No lo hice**, porque una nota no es un criterio cumplido. En su
lugar, este tiquete **escribe la regla como procedimiento** —`sp_Diagnosticos_ValidarCotizable`, con el
literal exacto— y el #60 la llama. Así el criterio 3 queda implementado y verificado acá, y el #60 no
tiene que redescubrir el texto.

Y valida **dos** condiciones, no una:

| Estado | Resultado |
|---|---|
| `Rechazado por el cliente` | `'No se puede cotizar un diagnóstico rechazado.'` ← el literal del criterio |
| `Pendiente` / `En revisión` / `Finalizado` | `'Solo se puede cotizar un diagnóstico aprobado. Este está en …'` |
| `Aprobado` | pasa |

El criterio 3 nombra el rechazo porque es el caso que le importa, pero **la precondición real es la
aprobación** — cotizar es justamente lo que el #57 habilita. Si sólo validara el rechazo, se podría
cotizar un diagnóstico en `Pendiente`.

### 58.d El motivo, tercera vez sin columna

Van tres en estas fases: el motivo de cancelación de la cita (#50), el «quién aprobó» (#57) y ahora el
motivo del rechazo. **`Diagnosticos` no tiene dónde guardarlo.**

→ `Bitacoras`, obligatoria y transaccional, **igual que el #57**. La otra opción era
`Diagnosticos.Recomendaciones`, y ensuciar un campo de negocio con otra cosa es peor que consultarlo en
la bitácora. Se lee desde `GET /diagnosticos/:id/historial`, que el #56 ya había agregado para esto.

Nota que vale para el dueño del esquema: **entre el #50, el #56, el #57 y el #58, el patrón es que las
tablas de este esquema no tienen columnas de resolución** (quién, cuándo, por qué), salvo `Cotizacion`,
que sí las tiene. Si se quisiera unificar, serían tres o cuatro columnas por tabla.

### 58.e El permiso: `diagnosticos/rechazar`, y por qué no se reusó `aprobar` **[decisión]**

Sexta vez que falta una clave (#45, #47, #48, #53, #55, #58).

Las opciones eran reusar `diagnosticos/registrar` —la del mecánico que escribe el diagnóstico, no la de
quien atiende al cliente— o `diagnosticos/aprobar`, que sería decir que **aprobar y rechazar son la misma
capacidad**. No lo son: la historia de usuario pone el rechazo en el **Recepcionista** —quien habla con
el cliente— y la aprobación en el **Supervisor**.

→ Clave nueva, asignada a los roles que tienen `diagnosticos/aprobar` **más** los que tienen
`recepciones/registrar`. Resultado medido: `Administrador`, `Supervisor` y `Recepcionista`.

### 58.f Un detalle de `stopAtFirstError` que vale conocer

El `ValidationPipe` global tiene `stopAtFirstError: true`, así que informa **el primer validador que
falla** — y con un cuerpo vacío ése no es necesariamente el que uno espera. `{ }` respondía
`'motivo must be shorter than or equal to 500 characters'`: cierto e incomprensible.

Se arregla poniendo **`@IsDefined` con su propio mensaje y primero**. Vale para cualquier DTO donde el
campo ausente tenga que dar un mensaje entendible.

### 58.g Lo que quedó sin verificar **[no verificado]**

La API completa: los tres casos del motivo, los dos estados que permiten y los dos que no, el evento en
`Bitacoras` con el motivo y el usuario, el cierre del endpoint genérico, los tres caminos que un
rechazado ya no admite, los tres casos de `ValidarCotizable`, y los dos 403.

Del navegador: el botón, **el diálogo del motivo** —que es lo propio de este tiquete—, y el modo mock.
Tampoco se provocó un fallo de la bitácora para ver la atomicidad.

---

## #59 — Consultar diagnósticos

Llegó casi hecho: el #55 construyó `sp_Diagnosticos_Listar` con sus cinco `JOIN` y sus tres listas, y el
#56, el #57 y el #58 fueron agregando acciones a la misma pantalla. Lo propio fueron tres cosas.

### 59.a El «código» del criterio 1 no existe **[decisión]**

§2.a: **`Diagnosticos` no tiene `CodigoDiagnostico`.** Los consecutivos legibles existen en `Citas`,
`Recepciones`, `OrdenesTrabajo`, `Cotizacion`, `Facturas` y `Ventas` — **no en diagnósticos**.

Dos candidatos: el `DiagnosticoID` como identificador, o el código de la recepción.

→ **El de la recepción**, con el id del diagnóstico al lado: `REC-2026-0001 · D4`.

El porqué: la recepción es de donde nace el diagnóstico, y su código es **el número que el cliente ya
tiene anotado** del #53 — si en el mostrador alguien pregunta por su diagnóstico, va a decir el de la
recepción. El `D4` está para poder referirse a uno concreto cuando una recepción tiene más de uno, que es
posible (un diagnóstico rechazado y otro nuevo sobre el mismo ingreso).

**Inventar un consecutivo nuevo no era opción**: el patrón del #49 necesita una columna donde guardarlo,
y no la hay. Si se quisiera uno de verdad, es una columna más para pedirle al dueño del esquema.

### 59.b El filtro de mecánico incluye a los asignados, no sólo al responsable **[decisión]**

El criterio 2 pide filtrar «por mecánico». La lectura fácil es `EmpleadoResponsableID = @EmpleadoID`.

**Está mal**, y el propio módulo lo dice: el criterio 4 del #55 existe porque **un diagnóstico puede
tener varios mecánicos**. Filtrar sólo por el responsable dejaría afuera los diagnósticos que un mecánico
trabajó sin ser el responsable — y «los diagnósticos de Ana» tiene que incluirlos.

→ El filtro es `responsable = @EmpleadoID OR EXISTS (… MecanicosXDiagnosticos …)`. Verificado con los dos
casos: el mecánico responsable y el asignado devuelven los mismos dos diagnósticos.

### 59.c Un solo detalle para cuatro tiquetes

§2.d marcaba el riesgo: el criterio 3 describe la pantalla donde el #56 pone «editar» y «cambiar estado»,
el #57 el botón «Aprobar» y el #58 «Registrar rechazo». **Cuatro tiquetes sobre la misma vista.**

→ **Este tiquete es el dueño del detalle** —es el de consulta— y los otros tres sólo le agregaron sus
acciones. No hay cuatro versiones.

En la práctica lo hice al revés en el tiempo: el detalle nació en el #55 y los siguientes le fueron
sumando. El resultado es el mismo —una sola vista— y es lo que el documento pedía evitar.

### 59.d Los filtros van al servidor, como en el #52

Segunda pantalla de la serie que filtra del lado del servidor, por la misma razón: **los diagnósticos
crecen sin techo** y el criterio pide rango de fechas.

Un detalle que cambia respecto de la agenda: **acá el rango va hacia atrás** («últimos 30 días») y no
hacia adelante. Un diagnóstico es un hecho que ya pasó; una cita es algo que va a pasar. La convención
cerrado-abierto es la misma.

Y **el buscador de texto queda en el cliente**, igual que en el #52, para conservar el «sin acentos»
gratis de PrimeReact que el #42 documentó.

### 59.e Lo que quedó sin verificar **[no verificado]**

La API: las siete columnas con su texto resuelto, los ocho casos de filtrado, el filtro de mecánico por
las dos vías, el detalle sin N+1, el 404 y el 403.

Del navegador: la barra de filtros dibujada, el orden y la paginación, el detalle completo, y el modo
mock —que aplica los mismos filtros incluido el de mecánico con la misma regla—.

---

## #60 — Generar cotización

### 60.a «Exigir autorización» se resolvió como **permiso del usuario que opera** `[decisión]`

El criterio 3 dice «debe exigir autorización de un usuario con el permiso *Aplicar descuentos*». §2.c
del documento ya había marcado que eso tiene **dos lecturas muy distintas**:

1. **el usuario que está operando tiene el permiso** — se comprueba y se sigue;
2. **un override**: el usuario sin permiso pide en pantalla las credenciales de un supervisor, que se
   validan en el momento y autorizan *ese* descuento.

Se implementó **la primera**, que es la conservadora. La segunda toca autenticación —una segunda
validación de credenciales dentro de una petición ya autenticada, con su propia auditoría y su propio
riesgo de que alguien se acostumbre a dictar la contraseña del jefe— y el §7 del documento estimaba
que eso solo se sale del alcance del tiquete.

**Qué significa en concreto:** la API mira los permisos de la sesión (los que el guard ya resolvió) y
le pasa al procedimiento una bandera `@DescuentoAutorizado`. La bandera **no viaja en el cuerpo de la
petición**: si viajara, cualquiera se autorizaría solo mandando un `true`.

**Lo que un revisor no debe suponer:** el override **no existe**. Si el negocio lo quiere, es otro
tiquete y toca el módulo de autenticación.

### 60.b Las cuatro claves `cotizaciones/*` — la decisión T1 aplicada

Primera vez que se aplica la decisión transversal T1: el catálogo de permisos **no tenía módulo
`cotizaciones`**. Se agregaron cuatro claves en `sql/procedimientos/cotizaciones.sql` y en
`apps/web/data/catalogo-permisos.ts`:

| Clave | Para qué | Roles |
| --- | --- | --- |
| `cotizaciones/consultar` | leer (#60, #64) | Administrador, Mecánico |
| `cotizaciones/registrar` | generar (#60) y modificar (#61) | Administrador, Mecánico |
| `cotizaciones/resolver` | aprobar o rechazar (#62) | Administrador, Supervisor, Vendedor |
| `cotizaciones/aplicar-descuento` | el criterio 3 | Administrador, Supervisor, Vendedor |

Los roles se eligieron **copiando quién tiene ya la capacidad equivalente** en otro módulo, no a
gusto: `resolver` va donde está `diagnosticos/aprobar` más el Vendedor —es quien habla del precio con
el cliente—, y `registrar` donde está `diagnosticos/registrar`.

`aplicar-descuento` es **una capacidad aparte de generar** a propósito: si fueran la misma clave,
nadie podría generar una cotización sin poder además descontar por encima del límite.

Y la lección del #44 aplicada sin tropezar: **cada clave se insertó en `Permisos` *y* se asignó en
`PermisosXRoles`**. Verificado por consulta, no por suposición.

### 60.c El descuento se resta **después** de los impuestos `[decisión]`

`sp_Cotizaciones_Recalcular` calcula subtotal → impuestos por línea → total, y **resta el descuento
del total**, no del subtotal.

Es la opción conservadora: descontar antes de calcular el impuesto **reduce el impuesto**, y eso es
una decisión fiscal, no técnica. Si en Costa Rica corresponde lo contrario para este tipo de
documento, es un cambio de una línea en el procedimiento — pero que lo diga quien firma los
impuestos, no el software.

El **límite** (`ConfiguracionesGenerales.LimiteDescuentos`, que **sí existe**: 10) se interpretó como
**porcentaje sobre subtotal + impuestos**, que es lo que un límite de descuento significa en un
taller. La columna es un número sin unidad, así que la interpretación queda escrita acá.

El impuesto se calcula **por línea**, con el porcentaje del `ImpuestoID` de cada servicio y de cada
producto: un repuesto exento y uno gravado en la misma cotización dan impuestos distintos, y un
porcentaje único sobre el subtotal los mezclaría.

### 60.d El orden de los dos rechazos del descuento

Un descuento **mayor que el total** se rechaza *antes* de comprobar el límite, con
`'El descuento no puede ser mayor que el total del documento.'`. Es a propósito: un descuento de
₡999.999 sobre un documento de ₡251.425 es un error de tipeo, y decirle a quien lo escribió que
«requiere autorización de un supervisor» lo manda a buscar un permiso cuando lo que tiene que hacer
es corregir el número.

### 60.e `Aprobado` por línea nace en `0`, y eso **no alcanza** para el #62 `[bloqueado]`

`ServiciosXCotizaciones.Aprobado` y `ProductosXCotizaciones.Aprobado` son `bit NOT NULL`. Nacen en
`0`, que es lo único que la columna admite.

**Consecuencia para el #62:** un `0` **no distingue** «línea rechazada» de «línea todavía sin
resolver». Para saberlo hay que mirar **el estado de la cotización**: si está `'Pendiente'` o
`'Enviada'`, ningún `0` es un rechazo. Queda anotado en el encabezado del archivo SQL y en el tipo
del front para que el #62 no lo redescubra.

Lo correcto sería que la columna fuera `bit NULL`. **Hay que pedírselo al dueño del esquema**, junto
con lo de `OrdenesTrabajo.CotizacionID` (T2).

### 60.f El plazo de vencimiento: 15 días, y de dónde sale

El issue no dice cuántos días y `ConfiguracionesGenerales` **no tiene** un plazo de cotización (tiene
`PlazoGarantiasDefault`, que es otra cosa). Se usan **15 días** como valor de arranque y el parámetro
es **opcional y editable desde la pantalla**, que es mejor que esconder el número en el código.

Si el negocio quiere un plazo configurable, la columna no existe: es un cambio de esquema.

### 60.g Un total mandado a mano no se «ignora»: se **rechaza** con 400

La checklist del documento pedía que un total mandado a mano se ignorara. Lo que pasa es más
estricto: el `ValidationPipe` global tiene `forbidNonWhitelisted`, así que
`{"diagnosticoId":4,"total":1}` responde **400 `property total should not exist`**.

Se dejó así a propósito: ignorar en silencio un campo que el cliente mandó le hace creer que se
guardó. Verificado.

### 60.h Catálogos sembrados por este tiquete

`sp_Cotizaciones_SembrarCatalogos` deja, con `NOT EXISTS` y de forma idempotente:

- los **cinco** `EstadosCotizaciones`: Pendiente, Enviada, Aprobada, Rechazada, Vencida;
- una fila en `ConfiguracionesGenerales` con `LimiteDescuentos = 10` si la tabla estaba vacía;
- el **IVA del 13 %** en `Impuestos`, que estaba vacía — y sin ella el cálculo de impuestos daba
  cero y nadie lo notaba (trampa 2 del documento).

Es andamiaje, igual que en el #48 al #55: la pantalla de administración de esos catálogos es de otra
fase. **No se creó ninguna tabla**: `sys.tables` sigue en **76**, medido al terminar.

### 60.i `EstaVencida` se calcula, no se guarda

`'Vencida'` es un estado del catálogo **y** una condición del reloj. Una cotización `'Enviada'` cuya
fecha de vencimiento ya pasó **está vencida de hecho** aunque nadie haya cambiado su estado.

`sp_Cotizaciones_Listar` la devuelve como bandera calculada, así que no hace falta un proceso que
recorra la tabla cambiando estados. El #62 y el #64 la consumen.

### 60.j El mock: el impuesto es uno solo, y se dice

El mock impone **las mismas reglas** que la API: diagnóstico aprobado con los dos literales en el
mismo orden, consecutivo `COT-<año>-<4 dígitos>`, totales con el mismo cálculo, límite de descuento
con el mismo mensaje —y **mirando los permisos de la sesión del mock**, para lo que se agregó
`permisosDeLaSesion()` en `services/local/almacen.ts`.

La única diferencia, escrita en el código: el mock **no tiene catálogo de impuestos**, así que usa el
único que la base trae sembrado (13 %) para todas las líneas. Contra la API cada línea trae el suyo.
Es una limitación del mock, no una permisividad.

### 60.k Lo verificado y lo que quedó sin verificar

**Verificado, ejecutado:**

- los cinco estados, el IVA y el límite sembrados (`5 · 1 · 10.00`);
- criterio 1: la precarga trae cliente, vehículo, servicios con horas repartidas y precio de
  catálogo, y repuestos con cantidad, precio y existencia;
- criterio 5 por **las dos puertas** (el alta y la precarga), con el literal y el estado real; y el
  literal del #58 con el diagnóstico rechazado;
- criterio 2: subtotal 222 500, impuestos 28 925, total 250 425 con descuento de 1 000 — calculado
  por el servidor;
- criterio 3 **de punta a punta por HTTP**: el mismo descuento del 19,89 % **pasa** con el permiso y
  responde **409 con el porcentaje y el límite medidos** sin él (se le quitó la clave al rol
  Administrador, se probó, y se le devolvió); y un descuento bajo el límite pasa sin la clave;
- criterio 4: consecutivo único con **cuatro altas simultáneas** → `COT-2026-0001` a `0004`, sin
  repetidos ni huecos;
- `ROLLBACK` completo: con el descuento rechazado y con una lista de líneas con JSON roto **después**
  del INSERT de la cabecera, `Cotizacion` quedó en cero filas nuevas las dos veces;
- el precio **congelado**: se subió el catálogo del repuesto a 99 999 y la cotización siguió
  mostrando 32 000 y el mismo total;
- el 400 por campos de más (`total`, `subtotal`);
- `tsc` y `lint` limpios en los dos paquetes; `sys.tables` en 76; la ruta `/cotizaciones` responde
  200.

**Sin verificar `[no verificado]`:**

- **el navegador.** No se abrió la pantalla: el diálogo de generación, el recálculo en vivo de los
  totales, el aviso del límite en sus dos variantes (con permiso y sin él), el diálogo de detalle y
  la entrada del menú están escritos y compilan, pero **no se vieron funcionando**;
- **el modo mock**, por lo mismo: sus reglas están escritas espejando el procedimiento y compilan,
  pero no se ejecutaron.

---

## #61 — Modificar y enviar cotización

### 61.a `'Pendiente'` **es** el borrador `[decisión]`

§2.a del documento habla de un estado `'Borrador'`. El #60 ya había sembrado el catálogo con
**`'Pendiente'`** como estado inicial, y renombrarlo ahora obligaba a migrar filas ya guardadas para
no ganar nada.

Se dejó `'Pendiente'`. Editable: `'Pendiente'` y `'Enviada'`. Los cinco estados del módulo son
Pendiente, Enviada, Aprobada, Rechazada y Vencida — la lista completa mirando el #62 y el #64, como
pedía la trampa 6.

### 61.b La fecha de envío vive en `Bitacoras`, y **no se manda ningún correo** `[decisión]`

`Cotizacion` tiene `FechaEmision`, `FechaVencimiento` y `FechaResolucion`; **no tiene `FechaEnvio`**.

Se eligió la bitácora, que es la recomendación de §2.b y lo que el proyecto ya hace con todos los
«quién y cuándo» de esta fase (#50, #56, #57, #58). **No se reusó `FechaEmision`**: la fija el #60 al
generar y son cosas distintas.

Y lo más importante para el revisor: **«enviar al cliente» no manda un correo.** El criterio 3 pide
registrar la fecha, cambiar el estado y mostrar un literal. Un servicio de mail es una integración
que el proyecto no tiene y que nadie pidió (trampa 1). La confirmación de la pantalla lo dice con
todas las letras, para que nadie crea que el cliente recibió algo: *«El sistema no envía correos: la
cotización se le hace llegar al cliente por el medio de siempre.»*

Si el negocio quiere el correo de verdad, es otro tiquete.

**El registro del envío no es best-effort**: va con `registrarObligatorio` dentro de la misma
transacción que el cambio de estado, porque la fecha **sólo existe ahí**. Es la misma decisión que el
#57 tomó con la aprobación. Y es además lo que hace verdadero el criterio 5: si el registro falla, el
`ROLLBACK` deja el estado anterior intacto.

### 61.c Vencida **no es** «resuelta»: le toca otro texto `[decisión]`

El criterio 4 da el literal para «ya aprobada o rechazada». Una cotización **vencida** no está
resuelta, así que no le corresponde ese literal; pero el criterio 1 tampoco la habilita para editar.

Se rechaza con un texto propio: *«Solo se puede modificar una cotización pendiente o enviada. Esta
está en 'Vencida'.»* Editar una vencida sería revivir un precio que ya caducó sin dejar rastro de que
caducó; lo correcto es generar una nueva.

La regla mira **el estado y también `UsuarioResuelveID`**, como pedía §2.a. Si por alguna razón los
dos no coincidieran, la lectura que gana es la que **impide** editar.

### 61.d Se puede aprobar una cotización que nunca se envió `[decisión]`

El issue no lo dice y §2.b pedía decidirlo: **sí se puede**. El cliente puede aprobar en mostrador
mirando la pantalla, y exigir un envío que no existe como paso técnico sería inventar una traba.

En consecuencia, `sp_Cotizaciones_RegistrarEnvio` **también acepta reenviar** una que ya está
`'Enviada'`: reenviar una cotización que el cliente dice no haber recibido es normal, y cada envío
deja su propio registro en la bitácora.

Lo que **no** se puede enviar es una cuya fecha de vencimiento ya pasó: mandarle al cliente un
documento que nació vencido es peor que no mandarlo. Se corrige la fecha y se envía.

### 61.e Editar **no refresca** los precios contra el catálogo

`sp_Cotizaciones_Actualizar` guarda los precios que le llegan y **no vuelve a leer el catálogo**
(§2.c). Si lo hiciera, cambiar la cantidad de un repuesto «refrescaría» de paso su precio y rompería
la trazabilidad que el #47 verifica.

La pantalla carga las líneas **de la cotización**, no de la precarga: la precarga se usa sólo para
conocer los porcentajes de impuesto, que la base no guarda por línea.

Verificado: con el catálogo subido a 99 999, un `PATCH` que sólo cambiaba las condiciones dejó la
línea en 32 000.

### 61.f La edición reemplaza el detalle completo

Mismo patrón que `sp_PermisosXRoles_Asignar` (#23) y `sp_RolesXUsuarios_Asignar` (#24): borrar lo que
no viene e insertar lo nuevo, en la misma transacción que el recálculo. `undefined` conserva la
lista, `[]` la vacía — sin esa distinción, mandar sólo el descuento borraría el detalle.

Se pierde el `Aprobado` que el #62 hubiera marcado, y **está bien**: el criterio 4 impide editar una
cotización resuelta, así que no hay aprobaciones que pisar (§2.d). Las dos reglas juntas no dejan
hueco — verificado.

### 61.g Lo verificado y lo que quedó sin verificar

**Verificado, ejecutado por HTTP:**

- criterios 1 y 2: cambiar la cantidad de un repuesto de 2 a 5 movió subtotal, impuestos y total
  **en la base** (210 000 · 27 300 · 237 300);
- la lista ausente se conserva y `[]` la vacía, **sin dejar líneas huérfanas** (contadas en las dos
  tablas puente);
- un total mandado a mano responde **400** (`property total should not exist`), no se ignora en
  silencio;
- criterio 3: el envío dejó el estado en `'Enviada'` y la bitácora con la acción, la descripción y la
  **fecha**;
- criterio 1 en `'Enviada'`: sigue editable, y el descuento recalculó el total;
- criterio 4: con la cotización resuelta (simulada desde la base, porque el #62 todavía no existe),
  el `PATCH` **y** el envío responden 409 con el literal exacto;
- el texto propio de la vencida, el 404 de la inexistente, y el rechazo del envío de una vencida por
  fecha — que dejó el estado anterior intacto, que es el criterio 5;
- §2.c: editar no refresca los precios;
- `tsc` y `lint` limpios; `sys.tables` en **76**.

**Sin verificar `[no verificado]`:**

- **el navegador**: el diálogo en modo edición, los botones que se esconden según el estado, la
  confirmación del envío con su texto, y el toast de cada literal. Escrito y compila, no visto;
- **el modo mock**, por lo mismo. Sus reglas espejan el procedimiento —incluido el texto distinto de
  la vencida— pero no se ejecutaron. Y tiene una diferencia dicha en el código: **en el mock no hay
  bitácora**, así que la única señal del envío es el estado.

---

## #62 — Resolver la cotización (aprobar total, parcial o rechazar)

### 62.a El estado de la aprobación parcial: `'Aprobada parcialmente'` `[decisión]`

La decisión que §2.a pedía tomar antes de escribir código, porque condiciona el #63.

Se sembró un sexto estado, **`'Aprobada parcialmente'`**. `'Aprobada'` a secas habría perdido el
matiz, y el #63 necesita saber que sólo parte del documento está autorizada **antes** de copiarlo a
una orden de trabajo.

Y una regla que no estaba en el documento: **una parcial que abarca todas las líneas queda
`'Aprobada'`**, no «parcialmente». El tipo que manda la pantalla es una intención; el estado que
queda describe el hecho, y decir «parcialmente» cuando se aprobó todo le mentiría al #63. Verificado.

### 62.b Los tres valores de `Aprobado` en dos bits `[bloqueado]`

Ya anotado en 60.e y acá es donde muerde. `ServiciosXCotizaciones.Aprobado` y
`ProductosXCotizaciones.Aprobado` son `bit NOT NULL`, y el flujo tiene **tres** valores: sin
resolver, aprobada, no aprobada.

La solución, que no tiene alternativa con este esquema: **el tercer valor sale del estado de la
cabecera.** Mientras la cotización está `'Pendiente'` o `'Enviada'`, todos los `0` son «sin
resolver»; una vez resuelta, los `0` son «no aprobada».

Está escrito en tres lugares para que nadie lo redescubra: el encabezado del bloque SQL, `mensajes.ts`
y la función `etiquetaDeLinea` del front, que es la que evita que una cotización recién generada
muestre «no aprobada» en cada línea.

**Lo correcto sería que la columna fuera `bit NULL`.** Es la segunda cosa que hay que pedirle al dueño
del esquema, junto con `OrdenesTrabajo.CotizacionID` (T2).

### 62.c Acá **sí** hay columnas de resolución, y es una inconsistencia del esquema

`Cotizacion` tiene `UsuarioResuelveID` y `FechaResolucion`, así que el criterio 2 se cumple **en la
tabla**. Es lo contrario del #57, donde `Diagnosticos` no las tenía y la bitácora era el único lugar
donde el «quién y cuándo» existía.

Consecuencia práctica en el código: **acá la bitácora es best-effort** (`registrar`), mientras en el
#57 y en el envío del #61 es obligatoria y transaccional (`registrarObligatorio`). No es una
incoherencia nuestra: es que en un caso el dato tiene columna y en el otro no.

**Lo que sí sólo vive en la bitácora es el motivo del rechazo**: `Cotizacion` no tiene columna para
él. Va en la descripción del registro.

### 62.d La advertencia de vencimiento se pide **de los dos lados** (§2.c)

El criterio 4 pide advertir **y permitir continuar**, así que el servidor no puede simplemente
rechazar. La solución es la del kilometraje del #53: el `POST` acepta una **marca explícita**
(`confirmaVencida`), y sin ella el procedimiento se niega con el literal exacto del criterio —signo
de pregunta incluido, porque es una pregunta.

Así el criterio se cumple aunque alguien llame a la API directo, que era el agujero que §2.c
señalaba. La pantalla pregunta primero con un `confirmDialog` y sólo entonces manda la marca.

Vencida se detecta **por fecha y por estado**: las dos cosas significan lo mismo para quien lee.

### 62.e Resolver dos veces usa el literal del #61 `[decisión]`

El intento de resolver una cotización ya resuelta responde
`'No se puede modificar una cotización ya resuelta.'` — el mismo literal que el #61 usa para bloquear
la edición.

Es deliberado: para quien opera es la misma situación —el documento ya está cerrado— y dos textos
distintos para la misma causa sólo confunden. Se verificó que después de resolver, la edición del #61
también queda bloqueada.

### 62.f Las listas son identificadores **de línea**, no de servicio ni de producto

`{"tipo":"parcial","servicios":[3],"repuestos":[7]}` son `ServicioXCotizacionID` y
`ProductoXCotizacionID`. La misma cotización puede tener dos líneas del mismo repuesto, y aprobar «el
repuesto 5» sería ambiguo. La lectura ya devuelve ese `id` en cada línea, así que la pantalla lo
tiene a mano.

Y una regla propia: **una parcial sin ninguna línea marcada se rechaza** pidiendo que se registre un
rechazo. Aprobar nada no es aprobar.

### 62.g El permiso: `cotizaciones/resolver`

La trampa 7 avisaba que no había claves de cotizaciones en el catálogo. El #60 ya las creó (ver
60.b), así que acá sólo se usó **`cotizaciones/resolver`**.

No se reusó `cotizaciones/registrar`: **generar una cotización y decidir si el cliente la acepta no
son la misma capacidad**. La historia pone lo primero en el mecánico y lo segundo en quien atiende al
cliente. Está en Administrador, Supervisor y Vendedor.

### 62.h Lo verificado y lo que quedó sin verificar

**Verificado, ejecutado por HTTP:**

- criterio 1 **parcial**: aprobando sólo la línea de mano de obra, el servicio quedó en `true`, el
  repuesto en `false` y la cabecera en `'Aprobada parcialmente'`;
- criterio 1 **total**: todas las líneas en `true` y estado `'Aprobada'`;
- una parcial que abarca **todas** las líneas quedó `'Aprobada'`, no «parcialmente»;
- criterio 2: `UsuarioResuelveID` y `FechaResolucion` **en la tabla**, y el nombre resuelto en la
  lectura;
- criterio 3: el rechazo sin motivo responde 400 con el literal, y con motivo deja `'Rechazada'`, las
  líneas en `false` y **el motivo en la bitácora**;
- criterio 4: sin `confirmaVencida` responde 409 con el literal exacto; con la marca, continúa;
- resolver dos veces → 409; y después de resolver, el `PATCH` del #61 también → 409;
- una parcial sin líneas → 400; un tipo inválido → 400; una cotización inexistente → 404;
- criterio 5: la bitácora con la acción, el estado anterior y el nuevo, y el conteo de aprobadas;
- `tsc` y `lint` limpios; `sys.tables` en **76**; la ruta `/cotizaciones` responde 200.

**Sin verificar `[no verificado]`:**

- **el navegador**: el diálogo de resolución con sus tres modos, la lista de casillas de la parcial,
  el motivo obligatorio, la confirmación de la vencida y las etiquetas por línea del detalle. Escrito
  y compila, no visto;
- **el modo mock**, por lo mismo. Impone las mismas reglas —incluido el ascenso de parcial a
  `'Aprobada'` cuando se marca todo— pero no se ejecutó.

---

## #64 — Consultar cotizaciones

Casi todo el tiquete ya estaba construido: el #60 escribió `sp_Cotizaciones_Listar` con sus dos listas
anidadas y la pantalla con sus tres estados de grilla, y el #61 y el #62 le agregaron las acciones. Lo
que este tiquete hizo fue **cerrar las cuatro cosas que faltaban**, y una de ellas cambió una regla ya
escrita.

### 64.a «Vencida sin resolución» ahora se mide con `UsuarioResuelveID IS NULL` `[decisión]`

El #60 calculaba la bandera comparando la fecha **y** el nombre del estado
(`IN ('pendiente', 'enviada')`). §2.c del #64 recomienda otra cosa, y tiene razón: se cambió a
**`UsuarioResuelveID IS NULL`**, la columna que llena el #62.

Dos motivos:

1. **No depende de los nombres de los estados.** Si alguien renombra `'Enviada'`, la comparación por
   nombre deja de destacar filas y nadie se entera.
2. **Con el sexto estado del #62 la lista por nombre estaba incompleta**: faltaban
   `'Aprobada parcialmente'` y `'Vencida'`, y una cotización en estado `'Vencida'` **sin resolver**
   tiene que destacarse — con la regla anterior no lo hacía.

Y lo que el criterio 3 pide de verdad: **una vencida ya resuelta no se destaca**. Verificado con dos
cotizaciones vencidas, una resuelta y la otra no: `estaVencida` salió `false` y `true`
respectivamente.

El «hoy» es el del servidor de base, no el del navegador.

### 64.b El día `hasta` es **inclusivo**, y eso rompe la convención de los tiquetes anteriores `[decisión]`

El #52 y el #59 usaban rango **cerrado-abierto** con el front mandando el límite exclusivo
(`>= desde`, `< hasta`).

Acá no: el filtro es un calendario donde el usuario elige un día, y «hasta el 31» incluye el 31. El
procedimiento cierra el rango con `< DATEADD(DAY, 1, CAST(@Hasta AS DATE))`, que es la trampa 2 del
documento resuelta en el único lugar donde no se puede olvidar.

**Es una inconsistencia deliberada** entre dos pantallas del mismo sistema, y la anoto porque un
revisor la va a ver: en la agenda y en los diagnósticos el rango lo cierra el front; en cotizaciones
lo cierra el procedimiento. La razón es la interfaz: allá el usuario elige «últimos 30 días», acá
elige dos fechas. El mock hace lo mismo, con la función `finDelDia` compartida.

### 64.c El reloj del contenedor no es el del navegador `[no verificado]` — y afecta al filtro

Encontrado al verificar: `FechaEmision` la pone `SYSDATETIME()`, que en el contenedor
`taller-sqlserver` corre en **UTC**, mientras el front manda la fecha **local del usuario**. Con el
host en `2026-08-20 20:48` y la base en `2026-08-21 02:48`, filtrar «hoy» desde la pantalla **no
traía la cotización recién creada**.

No es un bug del filtro —se verificó correcto usando la fecha de la base— pero **sí es un problema
real en cuanto el taller opere con un servidor en otra zona**: un usuario en Costa Rica que filtre
«hoy» a las 7 de la noche no vería lo que acaba de emitir.

No lo arreglé en este tiquete porque la solución no es local: hay que decidir **en qué zona guarda
fechas el sistema** (`SYSDATETIME()` vs `SYSUTCDATETIME()`, y qué hace el front al mostrar), y esa
decisión afecta a `Recepciones`, `Citas`, `Diagnosticos` y `Cotizacion` — los cuatro módulos de la
fase. Es un tiquete de plataforma, no un ajuste de la lista de cotizaciones.

### 64.d `sp_Cotizaciones_Obtener` existe y **delega**

El criterio 6 lo nombra, así que existe; pero **no duplica la consulta** (§2.d, trampa 5): ejecuta
`sp_Cotizaciones_Listar` con el identificador puesto. Mismo patrón que `sp_Vehiculos_Obtener` (#44) y
`sp_Diagnosticos_Obtener` (#59).

Existe igual porque un `GET /cotizaciones/:id` que ejecuta un procedimiento llamado «Listar» se lee
mal, y porque si el detalle algún día necesita algo que la lista no trae, ese es el lugar donde
agregarlo sin volver más caro el listado.

### 64.e El total de la lista es `Cotizacion.Total`, sin recalcular

La trampa 1: si la lista sumara las líneas, dos pantallas podrían mostrar cifras distintas para la
misma cotización. `sp_Cotizaciones_Listar` **lee la cabecera y nada más**; los totales los
materializó el #60 y los mantiene `sp_Cotizaciones_Recalcular`. Verificado comparando la respuesta
del detalle con las cuatro columnas de la tabla.

### 64.f El resaltado no es sólo un color

La fila vencida sin resolver lleva fondo (`.fila-vencida`, con las variables del tema para que se vea
igual en claro y en oscuro) **y** su etiqueta «Vencida» en la columna de estado, más una leyenda
arriba de la grilla que explica qué significa el color.

Un color solo no es accesible para quien no lo distingue, y un color sin leyenda no significa nada
para quien entra por primera vez.

### 64.g Lo verificado y lo que quedó sin verificar

**Verificado, ejecutado por HTTP:**

- criterio 1: las siete columnas en la respuesta, con el texto ya resuelto;
- criterio 2: los tres filtros **combinados**; el rango con `hasta = hoy` trae lo emitido hoy y con
  `hasta = ayer` no trae nada; un cliente inexistente devuelve lista vacía, no error;
- criterio 3: de dos cotizaciones vencidas, la sin resolver marcó `estaVencida: true` y **la resuelta
  `false`**;
- criterio 4: el detalle por `sp_Cotizaciones_Obtener` con subtotal, impuestos, descuentos, total y
  las dos listas;
- §2.a: los cuatro montos de la respuesta coinciden con las cuatro columnas de la cabecera;
- el 401 sin sesión;
- `tsc` y `lint` limpios; `sys.tables` en **76**; la ruta `/cotizaciones` compila y responde 200 con
  el dev server levantado.

**Sin verificar `[no verificado]`:**

- **el navegador**: el panel de filtros dibujado, el resaltado de la fila, el orden por total y por
  fecha, la paginación, y el literal del criterio 5 con su botón de reintentar apagando la API. La
  ruta compila y responde 200, pero no se vio la pantalla;
- **el modo mock** con los filtros nuevos, incluido el `hasta` inclusivo;
- **la zona horaria** (64.c), que es un problema real pero de plataforma.

---

## #65 — Generar orden de trabajo

Se implementó **antes del #63**, aunque tenga número mayor: `sp_OrdenesTrabajo_Insertar` es el único
procedimiento que inserta en `OrdenesTrabajo`, y el #63 lo llama (§2.b). Al revés, los dos habrían
escrito su propio `INSERT` y el consecutivo, el estado inicial y el historial habrían divergido.

### 65.a `OrdenesTrabajo.CotizacionID` es `NOT NULL` — **la decisión T2 aplicada** `[bloqueado]`

Lo que el tiquete pedía consultar antes de empezar, y la razón por la que el criterio 1 no se puede
cumplir literalmente.

El criterio 1 describe una orden creada desde cero —el botón es **«Nueva orden»**— y el criterio 2
trata la cotización como un caso *opcional*. Pero en la base **toda orden nace de una cotización**,
así que **el flujo «Nueva orden sin cotización» no es representable hoy**.

Lo que hice, que es la recomendación del propio documento:

- **`@CotizacionID` es opcional por diseño** en todo el camino: procedimiento, DTO, servicio,
  contrato del front, mock y tipo `OrdenDeTrabajo` (donde `cotizacionId` es `number | null`);
- el `INSERT` la exige **únicamente porque la columna lo exige hoy**, y el mensaje lo dice con esas
  palabras: *«Hoy toda orden de trabajo debe partir de una cotización: la columna
  OrdenesTrabajo.CotizacionID no admite nulos. Genere la cotización primero.»*;
- la pantalla muestra ese motivo **antes** de que el usuario intente guardar, para que nadie busque
  el botón que el requerimiento promete y no existe;
- **el día que la columna admita nulos, se borra una validación y nada más.** No hay que reescribir
  el procedimiento, el DTO, el contrato ni la pantalla.

Lo que **no** hice, y conviene que se sepa: no se crea una «cotización mínima automática» para las
órdenes directas. Eso metería datos falsos en el módulo del dinero para satisfacer una llave.

**Esto es lo tercero que hay que pedirle al dueño del esquema**, y es el más importante de los tres:

| Columna | Qué pasa hoy | Qué debería ser |
| --- | --- | --- |
| `OrdenesTrabajo.CotizacionID` | `NOT NULL`: no hay órdenes directas | nullable |
| `ServiciosXCotizaciones.Aprobado` | `bit NOT NULL`: un `0` es «sin resolver» **o** «no aprobada» | nullable |
| `ProductosXCotizaciones.Aprobado` | igual | nullable |

### 65.b El cliente se deriva del vehículo `[decisión]`

`ClienteID` es `NOT NULL` pero **no está entre los obligatorios del criterio 3**, así que se toma de
`Vehiculos.ClienteID` en vez de pedirlo. Pedirlo permitiría registrar una orden cuyo cliente no es el
dueño del carro.

Y el procedimiento además verifica que **el vehículo de la orden y el de la cotización sean el
mismo**: si no, la orden diría una cosa y el presupuesto otra. Verificado: `o.ClienteID` y
`v.ClienteID` coincidieron.

### 65.c La fecha estimada es obligatoria por aplicación, no por base

`FechaEstimadaEntrega` es **nullable en la tabla** y el criterio 3 la pide obligatoria. La regla se
valida en los dos lados: en el DTO con el literal del criterio, y en el procedimiento **porque un
`curl` no pasa por el DTO**.

`VehiculoID` sí es `NOT NULL`, así que la regla de negocio 3 ya la garantiza el esquema; igual lleva
el mensaje amable en vez del error de llave.

### 65.d La prioridad se valida antes de que el CHECK rebote

`Prioridad` es `varchar(15) NOT NULL` con `CHECK ('Baja','Media','Alta')` y **no hay tabla de
prioridades**. Si el DTO no validara, `'Urgente'` llegaría a la base y el usuario vería un error de
constraint en vez del mensaje del criterio 5.

Los tres valores exactos están en un solo lugar por capa —`mensajes.ts` en la API, `data/ordenes.ts`
en el front— con mayúscula inicial y sin acentos. Verificado: `'Urgente'` responde 400 con *«La
prioridad debe ser Baja, Media o Alta.»*

### 65.e El historial de estados **sí** tiene tabla propia — tercera variante del mismo problema

`HistorialEstadosOrdenesTrabajo(OrdenTrabajoID, EstadoOrdenTrabajoID, UsuarioID, FechaHora,
Observaciones)` existe y tiene todo lo necesario, así que el criterio 4 se cumple **en su tabla**.

Vale registrar el patrón completo de la fase, porque es desparejo y confunde:

| Módulo | Dónde vive el «quién y cuándo» |
| --- | --- |
| `Diagnosticos` (#56–#58) | **`Bitacoras`**: no hay columnas ni tabla |
| `Cotizacion` (#61–#62) | columnas `UsuarioResuelveID` y `FechaResolucion`; el **envío**, en `Bitacoras` |
| `OrdenesTrabajo` (#65) | **tabla propia de historial** |

Tres soluciones distintas para la misma necesidad, decididas por lo que cada tabla tenía. Ninguna es
un capricho nuestro.

`UsuarioID` es `NOT NULL` ahí, así que el procedimiento recibe el usuario — igual que la aprobación
del #57. El primer registro se escribe **en la misma transacción** que la cabecera.

### 65.f Un nombre desalineado más

La columna de la cabecera es **`EstadoOrdenID`**; la llave del catálogo es
**`EstadoOrdenTrabajoID`**. Están desparejos en el esquema oficial, como `CategoriasVehiculos` en el
#44. No se renombra nada: el esquema no es nuestro. Queda escrito para que el próximo no pierda diez
minutos.

### 65.g Los permisos ya existían — pero no estaban asignados

`ordenes/consultar`, `ordenes/registrar`, `ordenes/aprobar` y `ordenes/cerrar` **estaban en el
catálogo desde el #22**, al contrario de las claves de cotizaciones que el #60 tuvo que crear.

Pero la mitad que importa faltaba: **ninguna estaba en `PermisosXRoles` para los roles operativos**.
Es exactamente la lección del #44 —una clave sin asignación da 403 hasta al administrador—, así que
`ordenes.sql` asigna `consultar` y `registrar` a los roles que ya pueden registrar diagnósticos. Es
el mismo trabajo de taller.

Medido después: Administrador (las cuatro), Mecánico (consultar + registrar), Supervisor (consultar,
aprobar, cerrar), Encargado de inventario (consultar).

### 65.h El mapeo de líneas cotización → orden (decisión T3), escrito acá para que el #63 lo use

`ServiciosXCotizaciones` guarda `HorasManoObra` y `CostoManoObra` **total**;
`ServiciosXOrdenTrabajo` guarda `Cantidad` y `PrecioUnitario`. **No hay correspondencia 1 a 1.**

La conversión, en `lineaDeServicioParaOrden`:

- **cantidad ← horas**, **precio unitario ← costo / horas**;
- con horas **nulas o en cero** la división no existe: la línea va con **cantidad 1 y el costo
  completo como precio unitario**, que conserva el importe.

Perder el importe sería peor que perder el detalle de las horas: el importe es lo que el cliente
aprobó.

Los repuestos sí van 1 a 1 (`Cantidad`, `PrecioUnitario`).

### 65.i Una cotización no se convierte dos veces

Regla propia, no del issue: el selector **excluye las cotizaciones que ya tienen orden**. Convertir
dos veces la misma cotización duplicaría el trabajo del taller. La validación está hoy sólo en el
front; el #63 la va a necesitar también en el procedimiento, y ahí es donde corresponde ponerla.

### 65.j Lo verificado y lo que quedó sin verificar

**Verificado, ejecutado (SQL directo y HTTP):**

- los **seis estados** sembrados de forma idempotente, con el ciclo completo;
- criterio 3: sin vehículo y sin fecha estimada, el literal exacto y **sin guardar** (0 filas);
- la prioridad inválida con su propio mensaje, no el error del CHECK;
- §2.a: sin cotización, 409 con el mensaje que explica que es la columna y no una regla del taller;
- vehículo inexistente o inactivo, con su mensaje;
- criterios 1, 2 y 4: la orden creada con las ocho columnas, `'Registrada'`, **el primer registro del
  historial con su usuario y su observación**, la referencia a la cotización de origen y las líneas
  con sus precios heredados;
- §2.c: `OrdenesTrabajo.ClienteID` coincide con `Vehiculos.ClienteID`;
- el consecutivo con **cuatro altas simultáneas** → `ORD-2026-0002` a `0005`, sin repetidos;
- **`ROLLBACK` completo**: con una lista de repuestos de JSON roto **después** del INSERT de la
  cabecera, quedaron 5 órdenes y 5 registros de historial —los mismos de antes— y **cero cabeceras
  sin historial**;
- la lista, el filtro por prioridad y el 404 del detalle;
- `tsc` y `lint` limpios; `sys.tables` en **76**; la ruta `/ordenes` compila y responde 200.

**Sin verificar `[no verificado]`:**

- **el navegador**: el diálogo de alta con el aviso de §2.a, la precarga del trabajo autorizado, el
  detalle con su línea de tiempo del historial, y el literal del criterio 5 **conservando lo escrito**
  —el diálogo no se cierra al fallar, que es la parte que sí está en el código—;
- **el modo mock**, por lo mismo. Impone las mismas reglas, incluida la cotización obligatoria con el
  mismo mensaje;
- **el criterio 2 con una cotización parcialmente aprobada**: la pantalla filtra por `aprobado` y el
  mapeo está escrito y compila, pero el recorrido completo cotización parcial → orden se verifica en
  el **#63**, que es el tiquete que lo hace del lado del servidor.

---

## #63 — Convertir la cotización en orden de trabajo

Se implementó **al final**, después del #65, por la razón que el usuario indicó al arrancar:
`sp_OrdenesTrabajo_Insertar` es el único procedimiento que inserta en `OrdenesTrabajo`, y
`sp_Cotizaciones_ConvertirEnOrden` **lo llama** en vez de escribir su propio `INSERT`. Así el
consecutivo, el estado inicial y el primer registro del historial se generan en un solo lugar.

Consecuencia visible en el código: la conversión corre `EXEC sp_OrdenesTrabajo_Insertar` **dentro de
su propia transacción**, así que el `ROLLBACK` de acá deshace también la cabecera, las líneas y el
historial que ese procedimiento escribe. Verificado.

### 63.a El mapeo de servicios — la decisión T3, ahora medida

| Cotización | Orden |
| --- | --- |
| `ServiciosXCotizaciones(ServicioID, HorasManoObra, CostoManoObra)` | `ServiciosXOrdenTrabajo(ServicioID, Cantidad, PrecioUnitario)` |
| `ProductosXCotizaciones(ProductoID, Cantidad, PrecioUnitario)` | `RepuestosXOrdenTrabajo(ProductoID, Cantidad, PrecioUnitario)` |

Los repuestos calzan 1 a 1. Los servicios **no**: se usó
**`Cantidad ← HorasManoObra`** y **`PrecioUnitario ← CostoManoObra / HorasManoObra`**, que es la
recomendación de §2.b y conserva las horas — el dato que las órdenes por horas van a necesitar.

Con `HorasManoObra` **nula o en cero** —las dos son posibles— la división no existe: la línea cae a
**cantidad 1 con el costo completo como precio unitario**, que conserva **el importe**. Perder el
importe sería peor que perder el detalle de las horas: el importe es lo que el cliente aprobó.

El cálculo vive en **dos lugares que dicen lo mismo**: el procedimiento y `data/ordenes.ts`
(`lineaDeServicioParaOrden`, que usan la pantalla del #65 y el mock). No hay una tercera versión.

Verificado: horas 2,5 y costo 50 000 → cantidad 2,50 y precio unitario 20 000, o sea el mismo importe.

### 63.b La fecha estimada de entrega **es obligatoria también por esta puerta** `[decisión]`

§2.e de este documento decía que `FechaEstimadaEntrega` podía quedar vacía y completarse después
—cierto: la columna es nullable—. Pero **el criterio 3 del #65 dice que ninguna orden se guarda sin
ella**.

Es la misma tabla por dos puertas distintas, así que **gana la regla más estricta**: el diálogo de
conversión pide la fecha, y el procedimiento la exige con su propio mensaje —*«Debe indicar la fecha
estimada de entrega de la orden.»*— en vez de dejar que salte el literal genérico de obligatorios del
#65, que no diría *qué* falta a alguien que cree que sólo está convirtiendo un documento.

Si las dos puertas tuvieran obligatorios distintos, `OrdenesTrabajo` quedaría a medio llenar según
por dónde entró cada fila.

### 63.c La carrera del criterio 4 queda abierta, y es un riesgo conocido `[bloqueado]`

El criterio 4 se valida leyendo `OrdenesTrabajo WHERE CotizacionID = @CotizacionID`, que es lo que
§2.c recomienda y además da el identificador que el criterio pide para «ofrecer abrirla».

Lo que **no** hay es un **índice único** en `CotizacionID`: dos conversiones simultáneas de la misma
cotización podrían pasar las dos. Cerrarlo de verdad es un `UNIQUE` de una línea, y
**`sql/esquema` no es nuestro**.

Lo que sí se hizo: la lectura va con **`WITH (UPDLOCK, HOLDLOCK)` dentro de la transacción**, que
serializa a los que compiten por la misma cotización. Es una mitigación fuerte, no una garantía: la
garantía es el índice.

**Cuarta cosa para pedirle al dueño del esquema**, y la más barata de las cuatro.

### 63.d El mensaje del criterio 4 lleva el código de la orden

El criterio pide **ofrecer abrirla**. El procedimiento devuelve
*«Esta cotización ya tiene una orden de trabajo asociada. Orden ORD-2026-0001.»* — con el código
adentro, porque sin él la pantalla tendría que hacer una segunda consulta sólo para armar el enlace.

El literal del criterio queda intacto como prefijo.

### 63.e Los dos traductores de error

La conversión puede fallar por reglas de **dos módulos**: las de cotizaciones (`509xx`: no aprobada,
ya tiene orden) y las de órdenes (`510xx`: prioridad inválida, vehículo inactivo, falta el estado
`'Registrada'`), porque el procedimiento del #65 corre adentro.

El servicio prueba **primero el traductor de órdenes** y, si no reconoce el código, el de
cotizaciones. Al revés, un `51001` habría caído en el `return error` de este módulo y habría llegado
como **500 con el texto crudo del motor**.

Por la misma razón el módulo de cotizaciones importa el de órdenes: reusa su `deFila` para que **la
orden se vea igual pedida por `POST /cotizaciones/:id/convertir` que por `GET /ordenes/:id`**. Dos
mapeos habrían divergido.

### 63.f El permiso es `ordenes/registrar`, no uno de cotizaciones `[decisión]`

Lo que se está creando es **una orden**. Quien puede convertir es quien puede abrir trabajo en el
taller, no quien puede presupuestarlo. Es también lo que §4 del documento recomendaba, y evita que
alguien con `cotizaciones/registrar` mande trabajo al taller sin tener acceso al módulo de órdenes.

### 63.g Una cotización aprobada sin líneas autorizadas

No debería existir —el #62 rechaza la parcial sin líneas— pero si llega, el procedimiento se niega:
una orden vacía no le sirve a nadie. El mock hace lo mismo.

### 63.h Lo verificado y lo que quedó sin verificar

**Verificado, ejecutado por HTTP y por SQL:**

- criterio 3: convertir una cotización sin resolver → 409 con el literal exacto;
- criterio 2 **con una aprobación genuinamente parcial** (una línea aprobada de tres): la orden quedó
  con **sólo el repuesto autorizado**, sin servicios y sin el segundo repuesto;
- el mapeo de horas: 2,5 h y ₡50 000 → cantidad 2,50 y precio unitario ₡20 000;
- criterio 4: la segunda conversión → 409 **con el código de la orden existente**, y
  `COUNT(*) = 1` en la base;
- criterio 5: la respuesta es **la orden**, con su código, su estado `'Registrada'`, su prioridad y su
  primer registro de historial con el usuario resuelto;
- la prioridad inválida → 400 con su mensaje; sin fecha estimada → 400 con el literal de obligatorios;
- **`ROLLBACK` completo**: renombrando el estado `'Registrada'` para que
  `sp_OrdenesTrabajo_Insertar` falle **después** de que la conversión abrió su transacción, quedaron
  las mismas órdenes y registros de historial que antes y **cero líneas de servicio huérfanas**;
- la bitácora con la conversión, la cotización de origen y la orden creada;
- `tsc` y `lint` limpios; `sys.tables` en **76**; `/cotizaciones` y `/ordenes` responden 200.

**Sin verificar `[no verificado]`:**

- **el navegador**: el botón condicionado al estado, el diálogo de conversión con su aviso de cuántas
  líneas se copian, y **la redirección al detalle de la orden** del criterio 5 — que en el código
  navega a `/ordenes`, la lista, porque **no hay pantalla de detalle por ruta**: el detalle es un
  diálogo dentro de la lista. Es una diferencia con la letra del criterio y la anoto: para abrir el
  detalle de una orden concreta desde otra pantalla haría falta una ruta `/ordenes/[id]`, que ningún
  tiquete de la fase pide;
- **el modo mock**, por lo mismo. Delega en el mock de órdenes igual que el procedimiento delega en el
  del #65, y comparte el mapeo de líneas;
- **la carrera de dos conversiones simultáneas** (63.c): no se puede verificar que *no* pase sin el
  índice único. Lo que sí se verificó es que la segunda conversión secuencial se rechaza.
