# Arranque — #198 Catálogo de tipos de cédula (clientes y proveedores)

> Documento de acción para el tiquete
> [#198 [CAT-06]](https://github.com/joseetg05/taller-mecanico/issues/198).
> Leer antes: `docs/TIQUETE-48.md` (los cinco catálogos de vehículos, que son el molde) y
> `docs/TIQUETE-40.md` (el alta de clientes, que es lo que este tiquete cambia).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `catalogos`,
> `clientes`.

---

## 1. Dónde encaja

Es el sexto catálogo del sistema y **el primero que no tiene tabla**. Los cinco de vehículos —marca,
modelo, tipo, combustible y categoría— ya se administran desde el #48; este agrega el que faltaba y,
a diferencia de los otros, **cambia cómo se identifica a un cliente**.

Y es el primer tiquete de la serie que **necesita un cambio de esquema para poder existir**. Eso
condiciona todo lo demás, así que va primero.

---

## 2. Punto de partida

Medido en la base (76 tablas), no supuesto:

```
Clientes.TipoCliente        varchar(10) NOT NULL
                            CHECK CK_Clientes_TipoCliente: IN ('Fisico', 'Juridico')
Proveedores.TipoIdentificacion  varchar(15) NULL   ← texto libre, sin CHECK y sin FK
```

**No existe** ninguna tabla `TiposCedula`, `TiposIdentificacion` ni equivalente. Lo verifiqué
buscando por nombre de tabla y por nombre de columna en todo el esquema.

| Criterio | Estado |
|---|---|
| 1 — Listar, alta, edición y cambio de estado | Por construir; el molde es el #48 |
| 2 — Literales de nombre vacío y repetido | Por construir; **los mismos textos del #48** (§2.e) |
| 3 — El cliente usa el catálogo | Por construir; **es la parte invasiva** (§2.b) |
| 4 — El proveedor usa el catálogo | Por construir; **no hay módulo de proveedores todavía** (§2.d) |
| 5 — No eliminar si está en uso | Por construir; dos tablas lo van a referenciar |
| 6 — Migrar los datos existentes | Por construir; **5 clientes, 3 físicos y 2 jurídicos** (§2.c) |
| 7 — Todo por procedimiento | Por construir; archivo nuevo (§2.f) |

### a) Lo que hay que pedirle al dueño del esquema, y en qué orden

**Sin esto el tiquete no se puede terminar.** Son cuatro cambios en `sql/01_TallerMecanico_Schema.sql`,
que no es nuestro:

```sql
-- 1) la tabla del catálogo
CREATE TABLE dbo.TiposCedula (
    TipoCedulaID INT IDENTITY(1,1) CONSTRAINT PK_TiposCedula PRIMARY KEY,
    Nombre       VARCHAR(30) NOT NULL,
    Estado       BIT NOT NULL CONSTRAINT DF_TiposCedula_Estado DEFAULT 1,
    CONSTRAINT UQ_TiposCedula_Nombre UNIQUE (Nombre)
);

-- 2) la columna nueva en Clientes, y 3) el CHECK que sale
ALTER TABLE dbo.Clientes ADD TipoCedulaID INT NULL;   -- NULL mientras se migra
ALTER TABLE dbo.Clientes DROP CONSTRAINT CK_Clientes_TipoCliente;
ALTER TABLE dbo.Clientes ADD CONSTRAINT FK_Clientes_TipoCedula
    FOREIGN KEY (TipoCedulaID) REFERENCES dbo.TiposCedula(TipoCedulaID);

-- 4) lo mismo en Proveedores
ALTER TABLE dbo.Proveedores ADD TipoCedulaID INT NULL;
ALTER TABLE dbo.Proveedores ADD CONSTRAINT FK_Proveedores_TipoCedula
    FOREIGN KEY (TipoCedulaID) REFERENCES dbo.TiposCedula(TipoCedulaID);
```

**Dos decisiones que hay que acordar con esa persona antes de escribir código:**

- **¿La columna vieja se borra o se conserva?** Recomendación: **conservarla** en esta entrega.
  `TipoCliente` es `NOT NULL`, así que borrarla es irreversible y hay que hacerlo con la migración ya
  verificada. Dejarla un ciclo permite comparar las dos y volver atrás. El tiquete de limpieza sería
  otro.
- **¿`TipoCedulaID` queda `NOT NULL` al final?** Recomendación: **sí, pero en un segundo paso**,
  cuando ninguna fila tenga nulos. Con `NOT NULL` de entrada la migración no puede correr.

`UQ_TiposCedula_Nombre` no es decorativo: es lo que hace que el criterio 2 sea una garantía y no una
comprobación que dos altas simultáneas pueden esquivar. Los cinco catálogos del #48 **no lo tienen**
—su unicidad la valida el procedimiento— y por eso conviene pedirlo acá, que es tabla nueva.

### b) El criterio 3 es una migración disfrazada de desplegable

Cambiar el formulario es lo fácil. Lo que hay detrás:

**`TipoCliente` está en 12 archivos y unas 68 menciones.** Contadas:

| Archivo | Menciones |
|---|---|
| `sql/procedimientos/clientes.sql` | 16 |
| `apps/web/app/(main)/clientes/page.tsx` | 20 |
| `apps/web/services/local/clientesLocal.ts` + `almacen.ts` | 9 |
| `apps/api/.../clientes.service.ts` + `cliente.entity.ts` + `mensajes.ts` | 8 |
| los dos DTO de clientes | 7 |
| `apps/web/data/clientes.ts` + `types/dominio.d.ts` + `types/index.d.ts` | 8 |

No es un `find & replace`: cada capa lo usa distinto. En el front hay una constante
`TIPOS_DE_CLIENTE = ['Fisico', 'Juridico']` que alimenta el `@IsIn` del DTO, el `enum` de Swagger, la
etiqueta de la grilla (`etiquetaDeTipo`) y el desplegable del diálogo.

**Y ojo con la trampa del #59**, que ya nos costó dos defectos: **el id del catálogo tiene que venir
del servidor**, no de una constante del front. En cuanto un id de catálogo se manda al servidor
tomado de una lista escrita a mano, el día que la base tenga otros ids se guarda el registro
equivocado sin ningún error. Este catálogo se pide por endpoint (`GET /catalogos/tipos-cedula`) y se
usa lo que devuelva.

### c) La migración: cinco filas hoy, y el mapeo tiene tildes

En la base hay **5 clientes**: 3 con `'Fisico'` y 2 con `'Juridico'`. **Proveedores está en cero**, así
que ahí no hay nada que migrar todavía —lo cual es una suerte, porque su columna es texto libre y
podría tener cualquier cosa—.

El mapeo del criterio 6:

| Valor viejo | Tipo nuevo |
|---|---|
| `'Fisico'` | `Física` |
| `'Juridico'` | `Jurídica` |

**Los nombres nuevos van con tilde**, porque ahora son datos de una tabla y no un valor de un `CHECK`
que se comparaba en código. Es la razón por la que los viejos no la tenían (§2.a del #40): el `CHECK`
comparaba cadenas y una tilde mal puesta rompía el alta. En una tabla ese problema no existe.

La semilla del catálogo, que es lo que el negocio usa en Costa Rica:

```
Física · Jurídica · DIMEX · NITE · Pasaporte
```

**La migración va en el mismo archivo de procedimientos y es idempotente** (`WHERE TipoCedulaID IS
NULL`), para poder correrla dos veces sin duplicar nada. Y **no borra `TipoCliente`**: sólo llena la
columna nueva.

### d) El criterio 4 no tiene dónde aplicarse todavía

**No hay módulo de proveedores**: no existe `ProveedoresModule` en la API ni pantalla en el front.
Medido: la tabla existe con 0 filas y nadie la lee.

Así que el criterio 4 se cumple **hasta donde hoy es posible**:

- la llave foránea y la columna quedan puestas;
- el catálogo queda disponible para el módulo cuando exista;
- y queda **escrito en `docs/CONTEXTO-DESARROLLO.md`** que el alta de proveedores tiene que usar este
  catálogo y no texto libre.

Es el mismo tratamiento que el #41 le dio al criterio 3 —"no ofrecer un cliente desactivado en citas
y facturas" cuando esas pantallas no existían— y que el #49 terminó de cumplir. **Decilo en el PR**:
un criterio a medias que se presenta como completo es peor que uno pendiente.

### e) Los literales ya existen: reusarlos

El criterio 2 pide `'Debe ingresar el nombre.'` y `'Ya existe un registro con ese nombre.'`, y el
criterio 5 `'No se puede eliminar: el registro está asociado a información histórica.'` — **son
exactamente los tres textos del #48**, que ya están en
`apps/api/src/modules/catalogos-vehiculos/mensajes.ts` y en `apps/web/data/catalogos-vehiculos.ts`.

Reusalos desde donde están o movelos a un lugar común. **Lo que no hay que hacer es escribirlos de
nuevo**: el mismo literal en dos archivos se desincroniza en el tercero, que es la razón por la que
existe `data/errores.ts`.

### f) Dónde vive el código nuevo

Dos caminos, y conviene decidirlo antes:

| Opción | A favor | En contra |
|---|---|---|
| **Extender `catalogos-vehiculos`** | ya tiene el componente de cinco pestañas, la lista blanca de claves y el CRUD genérico | el módulo se llama *de vehículos* y el tipo de cédula no es de un vehículo |
| **Módulo nuevo `catalogos-generales`** | el nombre dice la verdad y es donde van a caer los próximos (formas de pago, unidades de medida, impuestos) | hay que replicar el andamiaje del #48 |

**Recomendación: módulo nuevo**, `sql/procedimientos/catalogos-generales.sql` y
`apps/api/src/modules/catalogos-generales/`, reusando el patrón del #48 —incluida la **lista blanca de
claves** que evita el SQL dinámico— pero no su nombre. Quedan seis tablas de catálogo sin
mantenimiento (`FormasPago`, `UnidadesMedida`, `Impuestos`, `CategoriasProductos`, `MarcasProductos`,
`TiposProductos`) y todas van a querer entrar ahí.

Si se decide extender el módulo existente, entonces **hay que renombrarlo**, y eso toca la ruta del
front y la clave de permiso: es más trabajo, no menos.

### g) Los permisos ya existen

`catalogos/consultar`, `catalogos/registrar` y `catalogos/desactivar` los creó y asignó el #48
(Administrador las tres, Recepcionista las dos primeras). **No hay que agregar claves nuevas** —
primera vez en varios tiquetes— pero sí hay que **usar las mismas**: un catálogo nuevo con una clave
propia obligaría a repartir permisos otra vez por algo que es la misma capacidad.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre la pantalla, el sistema debe listar los tipos de cédula con su nombre y su
   estado, y permitir alta, edición y cambio de estado (RF-022).
2. Cuando intenta guardar sin nombre, el sistema debe mostrar `'Debe ingresar el nombre.'` y no
   guardar; si el nombre ya existe debe mostrar `'Ya existe un registro con ese nombre.'`
3. Cuando registra o edita un cliente, el sistema debe pedir el tipo de cédula del catálogo en vez de
   los dos valores fijos actuales, ofreciendo únicamente los activos más el que el registro ya tenía.
4. Cuando registra o edita un proveedor, el sistema debe pedir el tipo de identificación del mismo
   catálogo, en vez del texto libre actual.
5. Cuando un tipo de cédula está asociado a clientes o proveedores existentes, el sistema no debe
   permitir eliminarlo: debe mostrar
   `'No se puede eliminar: el registro está asociado a información histórica.'` y ofrecer
   desactivarlo (RF-077).
6. Cuando la migración se aplica, los clientes existentes deben quedar apuntando al tipo equivalente
   sin perder información: `'Fisico'` a `Física` y `'Juridico'` a `Jurídica`.
7. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_TiposCedula_Listar`, `sp_TiposCedula_Insertar`,
   `sp_TiposCedula_Actualizar`, `sp_TiposCedula_CambiarEstado`, `sp_TiposCedula_Eliminar`—,
   versionados en `sql/procedimientos/catalogos-generales.sql`; el ORM no debe emitir INSERT, UPDATE
   ni DELETE directos.
8. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

**Antes de empezar:** los cuatro cambios de esquema de §2.a, acordados con su dueño. Todo lo demás
depende de eso.

- **`sql/procedimientos/catalogos-generales.sql`**: los cinco procedimientos, la semilla de los cinco
  tipos (`NOT EXISTS`, idempotente) y la migración de los clientes existentes.
- **`sp_TiposCedula_Eliminar`** cuenta en `Clientes` **y** en `Proveedores` antes de intentar el
  `DELETE`, y lanza el literal del criterio 5 con el detalle de cuántos hay. **Medí las llaves
  foráneas antes de escribirlo** (§2 de las trampas): ya nos pasó tres veces que el conteo real
  supera al del criterio.
- **Módulo `catalogos-generales`** en la API: controlador con la clave del catálogo validada contra
  lista blanca, servicio y DTO. Con `@ApiTags` y `@ApiOperation`, que la documentación ya está montada.
- **`GET /catalogos-generales/tipos-cedula`** consumido por la pantalla de clientes: el desplegable
  ofrece **activos ∪ { el que el cliente ya tenía }**, que es la regla escrita en
  `CONTEXTO-DESARROLLO.md` §4.
- **Clientes**: entidad, los dos DTO, el servicio, `sp_Clientes_Insertar` y `sp_Clientes_Actualizar`,
  la grilla, el diálogo y el mock. La constante `TIPOS_DE_CLIENTE` **se borra**.
- **Pantalla del catálogo**, con buscador y paginación como las cinco del #48.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# el esquema quedó como se pidió (y sin tablas de más: 77 con la nueva)
Q "SELECT COUNT(*) FROM sys.tables"
Q "SELECT name FROM sys.check_constraints WHERE parent_object_id=OBJECT_ID('dbo.Clientes')"   -- vacío
Q "SELECT name FROM sys.foreign_keys WHERE name LIKE '%TipoCedula%'"                          -- dos

# criterio 6: la migración, y que sea idempotente (correrla dos veces da lo mismo)
Q "SELECT c.Identificacion, c.TipoCliente, t.Nombre FROM Clientes c
   LEFT JOIN TiposCedula t ON t.TipoCedulaID = c.TipoCedulaID"
Q "SELECT COUNT(*) FROM Clientes WHERE TipoCedulaID IS NULL"                                  -- 0

# criterio 1 y 2
curl -s -b $C $A/catalogos-generales/tipos-cedula
curl -s -b $C -X POST $A/catalogos-generales/tipos-cedula -H 'Content-Type: application/json' -d '{"nombre":""}'
curl -s -b $C -X POST $A/catalogos-generales/tipos-cedula -H 'Content-Type: application/json' -d '{"nombre":"Física"}'
curl -s -b $C -o /dev/null -w '%{http_code}\n' $A/catalogos-generales/inventado     # 404

# criterio 3: el alta de cliente con el id del catálogo, y con uno que no existe
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCedulaId":1,"identificacion":"1-1111-1111","nombre":"Prueba"}'
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCedulaId":9999,"identificacion":"1-2222-2222","nombre":"Prueba"}'       # rechazado
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCliente":"Fisico","identificacion":"1-3333-3333","nombre":"Prueba"}'    # 400: ya no existe

# criterio 5: borrar un tipo en uso, y uno libre
curl -s -b $C -X DELETE $A/catalogos-generales/tipos-cedula/1                        # rechazado, dice cuántos
curl -s -b $C -X DELETE $A/catalogos-generales/tipos-cedula/<sin-uso>                # 204

# un tipo desactivado no se ofrece en el alta pero sigue visible donde ya se usa
curl -s -b $C -X PATCH $A/catalogos-generales/tipos-cedula/1/estado -H 'Content-Type: application/json' -d '{"activo":false}'
curl -s -b $C $A/catalogos-generales/tipos-cedula        # sigue apareciendo, con activo:false
curl -s -b $C $A/clientes                                # el cliente sigue mostrando su tipo
```

Checklist antes de pedir revisión:

- [ ] Los cuatro cambios de esquema aplicados y **acordados**, no hechos por nuestra cuenta
- [ ] `sys.tables` en **77** (una tabla nueva, ninguna de más)
- [ ] El `CHECK` viejo ya no existe y las dos llaves foráneas sí
- [ ] Los cinco tipos sembrados, y la semilla **idempotente**
- [ ] Los **5 clientes** migrados: `TipoCedulaID IS NULL` da **0**
- [ ] La migración corrida **dos veces** deja el mismo resultado
- [ ] Nombre vacío y nombre repetido con los literales del criterio 2 — **los mismos textos del #48**
- [ ] El desplegable del cliente ofrece **activos ∪ { el ya asignado }**
- [ ] Un `tipoCedulaId` inexistente se **rechaza**, no se ignora en silencio
- [ ] Mandar el viejo `tipoCliente` responde 400
- [ ] Borrar un tipo en uso se rechaza contando **clientes y proveedores**
- [ ] Un tipo desactivado no se ofrece en el alta y sigue visible donde ya se usa
- [ ] Los ids del desplegable **vienen del endpoint**, no de una constante del front
- [ ] La pantalla del catálogo tiene buscador y paginación, y los tres estados de grilla
- [ ] El criterio 4 dice en el PR **hasta dónde se cumplió** (no hay módulo de proveedores)
- [ ] Permisos `catalogos/*` reusados, sin claves nuevas
- [ ] Swagger: el módulo nuevo con sus `@ApiOperation`; `tsc` y `lint` limpios
- [ ] Modo mock alineado y **no más permisivo**

---

## 6. Trampas

1. **Sin el cambio de esquema no hay tiquete** (§2.a). Es lo primero, y no es nuestro: hay que
   coordinarlo.
2. **`TipoCedulaID` no puede nacer `NOT NULL`**: la migración no podría correr. Va nullable y se
   endurece después.
3. **No borres `TipoCliente` en esta entrega** (§2.a): es `NOT NULL` y el borrado es irreversible.
4. **Los ids del catálogo vienen del servidor** (§2.b). Es el defecto que el #59 y el #64 ya
   pagaron: una constante del front con ids inventados hace que se guarde el registro equivocado
   **sin ningún error**.
5. **Los nombres nuevos llevan tilde** y los viejos no (§2.c): el mapeo de la migración es explícito,
   no un `LOWER()` que "casi" coincide.
6. **Medí las llaves foráneas antes de escribir el `Eliminar`** (§4): tres veces en esta serie el
   conteo real superó al del criterio.
7. **Reusá los literales del #48** (§2.e), no los escribas de nuevo.
8. **El criterio 4 se cumple a medias y hay que decirlo** (§2.d): no hay módulo de proveedores.
9. **Los procedimientos se aplican a mano** después del checkout.
10. **En el PR usar `Closes #198`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos están bien **si el cambio de esquema ya está acordado**. Si hay que negociarlo, la
conversación es la mitad del tiquete.

Lo que más trabajo lleva no es el catálogo —son cinco procedimientos y una pantalla que ya tiene
molde— sino **las 68 menciones de `TipoCliente` repartidas en 12 archivos** y la migración. Conviene
hacerlo en este orden: esquema → procedimientos y migración → API de clientes → pantalla → mock.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/198-catalogo-tipos-de-cedula
# ... trabajo
git add -A && git commit -m "feat(api): catalogo de tipos de cedula y migracion de clientes (#198)"
git push -u origin feat/198-catalogo-tipos-de-cedula
```
