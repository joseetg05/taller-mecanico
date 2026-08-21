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

*Estado: pendiente de llegar al #60. Se documentará acá el detalle exacto de las claves creadas.*

### T2. `OrdenesTrabajo.CotizacionID` es `NOT NULL` **[decisión + bloqueado]** — afecta #63 y #65

El "Nueva orden" que pide el #65 —una orden de trabajo sin cotización previa— **no es representable
en la base de hoy**: la columna no admite nulos.

→ Se aplica la recomendación del documento: `sp_OrdenesTrabajo_Insertar` se diseña con
`@CotizacionID` **opcional**, y el `INSERT` exige la cotización **sólo porque la base lo exige hoy**.
El día que la columna admita nulos, el procedimiento ya está listo y no hay que rediseñarlo.

→ **Hay que pedirle al dueño del esquema que `OrdenesTrabajo.CotizacionID` admita nulos.** Es lo
único que separa al #65 de cumplir su criterio de "Nueva orden" por completo. No lo hicimos nosotros
porque el esquema no es nuestro (`sys.tables` tiene que seguir en 76).

*Estado: pendiente de llegar al #65.*

### T3. Mapeo de líneas cotización → orden **[decisión]** — afecta #63

Las líneas de servicio de una cotización **no calzan 1 a 1** con las de una orden de trabajo.

→ Recomendación del documento del #63, aplicada:

- `Cantidad` ← `HorasManoObra`
- `PrecioUnitario` ← `CostoManoObra / HorasManoObra`
- con **guarda** para horas nulas o cero, que si no es una división por cero.

*Estado: pendiente de llegar al #63.*

### T4. Semilla de `EstadosOrdenTrabajo` **[decisión]**

La hace el **#65**, que va antes del #63 en el orden de implementación. El #63 sólo la consume: no
vuelve a sembrar nada.

*Estado: pendiente de llegar al #65.*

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
