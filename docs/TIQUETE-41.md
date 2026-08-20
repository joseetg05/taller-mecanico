# Arranque — #41 Modificar y activar o desactivar cliente

> Documento de acción para el tiquete
> [#41 [CLI-02/03] Modificar y activar o desactivar cliente](https://github.com/joseetg05/taller-mecanico/issues/41).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/TIQUETE-40.md` y **`docs/TIQUETE-33.md`**, que es
> este mismo tiquete para usuarios y ya resolvió el endpoint de estado y la confirmación.
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `backend`, `clientes`.

---

## 1. Dónde encaja

```
#40 Registrar cliente (CLI-01)     ← estrena el módulo
  ↓
#41 Modificar y activar/desactivar (CLI-02/03)   ← este
#42 Buscar clientes      #43 Historial del cliente
```

Depende del #40: sin la entidad, el servicio y `sql/procedimientos/clientes.sql` no hay dónde poner
nada de esto. Conviene hacerlo **después** y rebasar.

A diferencia del #33 —su espejo en usuarios— acá **no hay agujero de seguridad**: un cliente no tiene
sesión, así que no existe el problema de "desactivarse a uno mismo". Lo que sí hay es una regla de
integridad con más aristas de las que parece (§2.b).

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Precargar todo y modificar por `PATCH /api/clientes/:id` | Por construir (el #40 deja el molde) |
| 2 — Confirmar con `'¿Desea cambiar el estado de este cliente?'` | Por construir; el patrón es el del #33 |
| 3 — Un cliente desactivado no se ofrece en citas, recepciones, ventas ni facturas, pero conserva su historial | **Parcialmente imposible hoy** (§2.c) |
| 4 — `'No se puede eliminar: el cliente tiene información asociada.'` y ofrecer desactivar | Por construir, y **son siete tablas, no tres** (§2.b) |
| 5 — `'No se pudo actualizar el cliente, intente nuevamente.'` | Por construir; literal propio, distinto del alta |
| 6 — `sp_Clientes_Actualizar`, `sp_Clientes_CambiarEstado` | Por construir |
| 7 — Diseño | Por construir |

### a) Lo que el #33 ya decidió y acá se copia

- **Endpoint propio para el estado**: `PATCH /api/clientes/:id/estado` con
  `@RequierePermiso('clientes/desactivar')`, resuelto por `sp_Clientes_CambiarEstado`, que **sólo
  toca `Estado`**. El `PATCH` general queda para los datos y **no acepta `activo`** — el #36 cerró ese
  segundo camino en roles y quedó bien: una sola vía para cada cosa.
- **La confirmación con todo el trabajo dentro de `accept`**, para que cancelar no dispare nada.
- **El literal de la edición separado del alta** (`'actualizar'` contra `'guardar'`), elegido según si
  se está editando, con `detalleDelFallo`.
- **Conservar lo editado al fallar**, que es lo que se decidió en el #33 cuando el criterio pedía
  "mantener los valores originales": los originales siguen en la grilla y descartar lo escrito por un
  fallo del servidor es hostil. Acá el criterio 5 dice lo mismo, así que **se resuelve igual y se
  escribe**.

### b) El criterio 4: son siete tablas

Medido: siete tablas referencian a `Clientes`.

```
Vehiculos.ClienteID      OrdenesTrabajo.ClienteID     Facturas.ClienteID
Ventas.ClienteID         Citas.ClienteID              Recepciones.ClienteID
Cotizacion.ClienteID
```

El criterio nombra "vehículos, órdenes o facturas", pero **la llave foránea va a rechazar el `DELETE`
por cualquiera de las siete**. Si el procedimiento sólo cuenta tres, un cliente con una cita o una
cotización va a fallar con un error de FK crudo (547) en vez del mensaje del criterio.

Lo correcto es que `sp_Clientes_Eliminar` —que el tiquete no nombra, pero hace falta para que exista
el borrado que el criterio 4 restringe— **cuente en las siete** y lance el mensaje del criterio. El
molde está en `sp_Roles_Eliminar` (#36), que cuenta usuarios y arma el texto con la cantidad.

Dos decisiones:

- **¿El mensaje dice qué hay asociado?** El criterio pide un texto genérico
  —`'No se puede eliminar: el cliente tiene información asociada.'`— pero el #36 mostró que decir
  *cuántos* ayuda. Se puede cumplir el literal y agregar el detalle en la descripción, o dejarlo
  genérico. Hay que elegir.
- **¿Existe el borrado?** El criterio 4 lo restringe, así que tiene que existir el endpoint. Con
  `clientes/desactivar` como permiso, igual que en usuarios.

### c) El criterio 3 no se puede cumplir del todo hoy

*"…no debe ofrecerlo al registrar nuevas citas, recepciones, ventas ni facturas"*.

Ninguna de esas cuatro pantallas existe todavía: citas, recepciones, ventas y facturas son de fases
posteriores. Lo único que este tiquete puede hacer es **dejar el dato disponible y la regla escrita**:

- que `GET /api/clientes` devuelva el estado (lo hace el #40) y que el listado no filtre por su
  cuenta — la grilla tiene que **seguir mostrando los inactivos** con su tag, porque el criterio dice
  que el historial se conserva visible;
- y que quede documentado —en `CONTEXTO-DESARROLLO.md` y en el PR— que **los selectores de cliente
  de las pantallas futuras deben ofrecer sólo activos, incluyendo el ya asignado al editar**. Ese es
  exactamente el patrón de `rolesDisponibles` y `empleadosDisponibles` (#32), y si no queda escrito,
  la primera pantalla de citas lo va a resolver de otra manera.

Marcar el criterio 3 como "hecho" sería mentir; marcarlo como "imposible" también. Lo honesto: la
mitad que depende de este módulo se cumple, la otra queda como regla escrita para quien construya
esas pantallas.

### d) El estado y el historial

Vale entender qué significa desactivar un cliente: **no se borra nada**. Sus vehículos, órdenes y
facturas siguen existiendo y visibles (eso es el #43). Lo único que cambia es que no se lo ofrece para
operaciones nuevas. Conviene que el texto de la confirmación no sugiera otra cosa — el criterio 2 pide
un literal corto, así que la explicación puede ir en el diálogo, como se hizo en el #36 con los roles.

---

## 3. Criterios de aceptación

1. Cuando el usuario edita un cliente, el sistema debe precargar todos sus datos y permitir
   modificarlos mediante `PATCH /api/clientes/:id` (CLI-02, RF-016).
2. Cuando cambia el estado, el sistema debe pedir confirmación con
   `'¿Desea cambiar el estado de este cliente?'` antes de aplicarlo (CLI-03).
3. Cuando un cliente queda desactivado, el sistema no debe ofrecerlo al registrar nuevas citas,
   recepciones, ventas ni facturas, pero debe conservar su historial visible.
4. Cuando el cliente tiene vehículos, órdenes o facturas asociadas, el sistema no debe permitir
   eliminarlo: debe mostrar `'No se puede eliminar: el cliente tiene información asociada.'` y
   ofrecer desactivarlo (RF-077).
5. Si la actualización falla, el sistema debe mostrar
   `'No se pudo actualizar el cliente, intente nuevamente.'` y mantener los valores originales.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Clientes_Actualizar`, `sp_Clientes_CambiarEstado`—,
   versionados en `sql/procedimientos/clientes.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE
   directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) Los procedimientos

- **`sp_Clientes_Actualizar`**: parámetros en `NULL` dejan la columna como está, para servir un PATCH
  parcial sin releer —el molde es `sp_Usuarios_Actualizar`—, con el chequeo de **identificación
  repetida excluyendo al propio cliente** (§2.b del #40) y la validación del `CHECK` de `TipoCliente`.
- **`sp_Clientes_CambiarEstado`**: sólo `Estado`, con el `THROW` de "el cliente no existe" que el
  servicio traduce al 404.
- **`sp_Clientes_Eliminar`**: cuenta en las siete tablas y lanza el mensaje del criterio 4 antes de
  intentar el `DELETE`.

### b) La API y el front

Endpoints, confirmación, literales y el `detalleDelFallo` con el respaldo de la edición. Y en la
grilla: el botón de estado por fila y el de borrado, con la alternativa de desactivar cuando el
borrado se rechaza (§2.b).

### c) El mock

`clientesLocal` replica la identificación repetida en la edición y el rechazo del borrado con
información asociada — en el mock eso es "tiene vehículos en `localStorage`", que existirá cuando se
construya el módulo de vehículos; hasta entonces, la regla se puede simular con la semilla.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1: el PATCH parcial no pisa lo que no viaja
curl -s -b $C -X PATCH $A/clientes/<id> -H 'Content-Type: application/json' -d '{"telefono":"22223333"}'
Q "SELECT Nombre, Identificacion, Telefono, Correo FROM Clientes WHERE ClienteID = <id>"

# criterio 2 y el endpoint propio
curl -s -b $C -o /dev/null -w "estado: %{http_code}\n" -X PATCH $A/clientes/<id>/estado \
  -H 'Content-Type: application/json' -d '{"activo":false}'
curl -s -b $C -X PATCH $A/clientes/<id> -H 'Content-Type: application/json' -d '{"activo":false}'   # 400

# criterio 4: hace falta un cliente con algo asociado. Sin módulo de vehículos todavía,
# se crea la fila a mano para probar el rechazo:
Q "INSERT INTO Vehiculos (ClienteID, Placa, MarcaID, ModeloID, Anio, TipoVehiculoID,
   TipoCombustibleID, CategoriaVehiculoID, Estado) VALUES (<id>, 'QA-001', 1, 1, 2020, 1, 1, 1, 1)"
curl -s -b $C -X DELETE $A/clientes/<id>
Q "DELETE FROM Vehiculos WHERE Placa = 'QA-001'"
curl -s -b $C -o /dev/null -w "borrado sin nada asociado: %{http_code}\n" -X DELETE $A/clientes/<id>
```

Checklist antes de pedir revisión:

- [x] Editar precarga **todos** los datos y un PATCH parcial no pisa los campos que no viajan
      — `PATCH {"telefono":"22223333"}` dejó nombre, identificación, correo y dirección intactos;
      `{"telefono":""}` sí lo borró a NULL sin tocar el correo
- [x] Identificación repetida en la **edición** → el mismo mensaje que en el alta (#40)
      — 409 `'Ya existe un cliente con esa identificación.'`
- [~] El cambio de estado pide confirmación con el literal, y **cancelar no cambia nada**
      — el endpoint responde 200 y sólo toca `Estado` (verificado); el diálogo está escrito con
      todo el trabajo dentro de `accept`, pero **no se ejercitó en el navegador** (ver §5 del PR)
- [x] El `PATCH` general **no** acepta `activo` (una sola vía para el estado)
      — 400 `'property activo should not exist'`
- [x] Un cliente desactivado **sigue visible** en la grilla, con su tag — `GET /api/clientes`
      devuelve el cliente 1 con `activo:false` y el servicio no filtra por estado
- [x] Borrar un cliente con **cualquiera** de las siete asociaciones → el literal del criterio 4, y se
      ofrece desactivarlo — con un vehículo fabricado a mano: 400 `'No se puede eliminar: el cliente
      tiene información asociada. Tiene 1 vehículo(s).'` La alternativa la ofrece el diálogo (front,
      no ejercitado en navegador). Sólo se probó **una** de las siete tablas: las otras seis usan la
      misma consulta en el mismo `STRING_AGG`
- [x] Borrar un cliente sin nada asociado funciona — 204 tras quitar el vehículo
- [x] Con la actualización fallando (5xx) → `'No se pudo actualizar el cliente, intente nuevamente.'`,
      y el alta sigue mostrando su propio literal — los dos literales están separados en
      `data/clientes.ts` y el respaldo se elige con `editando ? … : …` (revisión de código; no se
      forzó un 5xx real)
- [x] Sin `clientes/modificar` no hay botón de editar; sin `clientes/desactivar` no hay estado ni
      borrado, y los endpoints responden 403 — con `qa_mecanico` (sólo `clientes/consultar`):
      GET 200, PATCH 403, PATCH /estado 403, DELETE 403
- [x] Queda escrita la regla del criterio 3 para las pantallas futuras
      — `docs/CONTEXTO-DESARROLLO.md` §4, con el patrón `activos ∪ { el ya asignado }`
- [~] Modo mock: los mismos mensajes — `clientesLocal` replica las cuatro reglas y los literales
      salen del mismo `data/clientes.ts`; **no se ejercitó** porque `.env.local` tiene
      `NEXT_PUBLIC_API_URL` y el front corre contra la API
- [x] `sys.dm_exec_procedure_stats` muestra los procedimientos nuevos — los cuatro, con
      `execution_count` > 0
- [x] `sys.tables` en **76**; `npx tsc --noEmit` y `npm run lint` limpios — 76 tablas, tsc limpio en
      `apps/web` y `apps/api`, `next lint` sin avisos

---

## 6. Trampas

1. **Son siete tablas, no tres.** Contar sólo vehículos, órdenes y facturas deja pasar citas,
   recepciones, ventas y cotizaciones, y ahí el `DELETE` falla con un 547 crudo.
2. **El criterio 3 depende de pantallas que no existen.** Cumplir la mitad y **escribir** la regla
   para las otras, en vez de marcarlo hecho.
3. **Un cliente inactivo tiene que seguir viéndose** en la grilla y en su historial: desactivar no es
   borrar.
4. **El literal del criterio 5 no es el del alta** (#40): son dos textos.
5. **Un solo camino para el estado**: si el `PATCH` general también acepta `activo`, hay dos lugares
   donde poner cada regla futura.
6. **La identificación repetida también en la edición**, o el #40 queda a medias.
7. **Para probar el criterio 4 hay que fabricar la asociación a mano**: no hay módulo de vehículos
   todavía. Y hay que borrar esa fila después.
8. **Los procedimientos se aplican a mano** tras traer el branch.
9. **No corras `npm run build` con el dev server levantado**: rompe `.next`.
10. **En el PR usar `Closes #41`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos, y con el #40 mergeado es mayormente copiar el #33 con otro sustantivo. Las dos decisiones
reales: **si el mensaje del criterio 4 dice qué hay asociado** y **cómo se deja escrita la regla del
criterio 3** para las pantallas que vienen.

Y la coordinación: los cuatro tiquetes de clientes tocan los mismos archivos. Orden #40 → #41 → #42 →
#43, rebasando cada uno.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/41-modificar-y-cambiar-estado-cliente
# ... trabajo
git add -A && git commit -m "feat(api): edicion y estado de clientes por procedimiento (#41)"
git push -u origin feat/41-modificar-y-cambiar-estado-cliente
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
