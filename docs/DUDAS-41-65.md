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
