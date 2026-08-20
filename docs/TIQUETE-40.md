# Arranque — #40 Registrar cliente

> Documento de acción para el tiquete
> [#40 [CLI-01] Registrar cliente](https://github.com/joseetg05/taller-mecanico/issues/40).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y **`docs/TIQUETE-32.md`**,
> que es el mismo tiquete para usuarios y sirve de molde casi línea por línea.
> Estimación del tablero: 3 puntos, prioridad alta, labels `frontend`, `backend`, `clientes`.

---

## 1. Dónde encaja

```
Fase 1 — Seguridad y accesos: #22 … #39     ← cerrada
  ↓
Fase 2 — Clientes y vehículos
#40 Registrar cliente (CLI-01)     ← este, y estrena el módulo
#41 Modificar y activar/desactivar (CLI-02/03)
#42 Buscar clientes (CLI-04)
#43 Historial del cliente (CLI-05/06/07)
```

**Acá cambia el tipo de trabajo.** Del #26 al #39 el código ya existía y los tiquetes eran ajustes;
este módulo **no existe**: no hay pantalla, ni servicio, ni entidad, ni
`sql/procedimientos/clientes.sql`. Es construcción desde cero.

La buena noticia es que **no hay que inventar nada**: usuarios y roles dejaron un molde probado
—alta con procedimiento, literales centralizados, mock alineado, `detalleDelFallo`— y los cuatro
tiquetes de clientes son ese molde otra vez. Conviene copiarlo con disciplina en vez de improvisar
uno nuevo.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Pedir tipo, identificación, nombre, teléfono, correo, dirección y estado | **Todo por construir** |
| 2 — `'Debe completar los campos obligatorios.'` | Por construir, pero el literal **ya existe** en la API (§2.c) |
| 3 — `'Ya existe un cliente con esa identificación.'` | Por construir, y **la base no lo impide** (§2.b) |
| 4 — `'El correo no tiene un formato válido.'` | Por construir; el literal ya existe en el DTO de usuarios |
| 5 — `POST /api/clientes`, `'Cliente creado correctamente.'` / `'No se pudo guardar el cliente, intente nuevamente.'` | Por construir |
| 6 — `sp_Clientes_Insertar` en `sql/procedimientos/clientes.sql` | El archivo **no existe todavía** |
| 7 — Diseño (PrimeReact) | Por construir |

### a) La tabla, medida

```
ClienteID       int            NOT NULL   (identity, PK)
TipoCliente     varchar(10)    NOT NULL   CHECK ('Fisico' | 'Juridico')
Identificacion  varchar(20)    NOT NULL
Nombre          varchar(150)   NOT NULL
Telefono        varchar(20)    null
Correo          varchar(100)   null
Direccion       varchar(200)   null
Estado          bit            NOT NULL
FechaRegistro   datetime2      NOT NULL
```

Tres cosas que salen de ahí y conviene no descubrir a mitad de camino:

- **`TipoCliente` tiene un `CHECK` y los valores son `'Fisico'` y `'Juridico'`, sin tilde.** El
  criterio 1 los llama "Físico o Jurídico" — con tilde— así que el desplegable puede mostrar la
  etiqueta acentuada, pero **lo que viaja a la base es el valor sin tilde**, o el `CHECK` rechaza el
  INSERT. Es el mismo tipo de trampa que `Empleados.EstadoLaboral` en el #32.
- **`FechaRegistro` es `NOT NULL`**: la pone la base con su `DEFAULT`, como `Usuarios.FechaCreacion`.
  No mandarla desde la API.
- **Los tres campos opcionales son opcionales de verdad** (`null`): teléfono, correo y dirección. El
  criterio 2 sólo exige tipo, identificación y nombre.

### b) La identificación no es única en la base

Verificado: `Clientes` tiene **un solo índice, el de la clave primaria**. No hay restricción única
sobre `Identificacion`.

O sea que el criterio 3 hay que imponerlo **en el procedimiento**, exactamente como el #32 tuvo que
hacer con el correo de usuarios. Y con la misma consecuencia que ahí: **si sólo se valida en el alta,
el agujero queda abierto por la edición** (#41). Conviene resolverlo de una vez y dejarlo escrito:
el chequeo va en `sp_Clientes_Insertar` **y** en `sp_Clientes_Actualizar` excluyendo al propio
cliente.

Comparación sin distinguir mayúsculas, como en usuarios y roles (`LOWER(...)`).

### c) Lo que ya está resuelto en otro módulo y hay que reusar

- **Los literales compartidos ya existen**: `'Debe completar los campos obligatorios.'` está en
  `apps/api/src/modules/usuarios/mensajes.ts` (#32) y `'El correo no tiene un formato válido.'` en el
  DTO de usuarios. Conviene **no duplicarlos con otra redacción**: o se mueven a `common/mensajes.ts`
  —que ya existe desde el #39— o el módulo de clientes importa los que corresponda. Que dos módulos
  digan lo mismo con distinto texto es lo que estos tiquetes vienen corrigiendo desde el #32.
- **El patrón de literales por módulo**: `apps/api/src/modules/<modulo>/mensajes.ts` y
  `apps/web/data/<modulo>.ts`. Este tiquete estrena los de clientes, y los tres siguientes les suman.
- **`detalleDelFallo`** (#28/#32/#33): los 4xx muestran su mensaje, el resto cae en el literal del
  criterio 5. **No** mostrar el texto interno del servidor.
- **`@SinEtiquetas()`** (#39): el validador de contenido va en los campos de texto de clientes desde
  el primer día. Si no, el módulo nuevo nace con el agujero que el #39 acaba de cerrar.
- **El molde del procedimiento de alta**: `sp_Usuarios_Insertar` valida, inserta y devuelve la fila;
  los códigos de error se traducen en `ejecutar()`. Clientes necesita su propio rango de códigos
  —usuarios usa 502xx, roles 501xx— así que conviene **elegir uno y anotarlo** en el encabezado del
  archivo nuevo, como hacen los otros dos.

### d) El módulo no está en el menú

`data/permisos.ts` sólo declara `inicio`, `usuarios`, `roles` y `permisos`. Para que `/clientes`
aparezca en el menú y la guarda de ruta funcione hay que agregarlo a `MODULOS`. Los permisos del
catálogo **ya existen** desde el #22: `clientes/consultar`, `clientes/registrar`,
`clientes/modificar` y `clientes/desactivar` — no hay que crear ninguno, sólo usarlos en los
endpoints y en la pantalla.

Y algo a tener en cuenta: **ningún rol de la semilla tiene todavía permisos de clientes**… salvo
`Administrador` (los 43) y `Recepcionista`, que el #35 sembró con citas, clientes, inicio y
vehículos. O sea que el rol del enunciado para esta pantalla ya existe y ya tiene los accesos: sirve
para probar el modo lectura y el 403.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre el diálogo de alta, el sistema debe pedir tipo de cliente (Físico o
   Jurídico), identificación, nombre o razón social, teléfono, correo, dirección y estado (CLI-01,
   RF-015).
2. Cuando intenta guardar sin tipo de cliente, identificación o nombre, el sistema debe mostrar
   `'Debe completar los campos obligatorios.'` y no guardar.
3. Cuando la identificación ya está registrada, el sistema debe mostrar
   `'Ya existe un cliente con esa identificación.'` y no guardar.
4. Cuando el correo tiene un formato inválido, el sistema debe mostrar
   `'El correo no tiene un formato válido.'` y no guardar.
5. Cuando guarda con datos válidos, el sistema debe persistir el cliente mediante
   `POST /api/clientes` y mostrar `'Cliente creado correctamente.'`; si falla debe mostrar
   `'No se pudo guardar el cliente, intente nuevamente.'` conservando los datos.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Clientes_Insertar`—, versionados en
   `sql/procedimientos/clientes.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

Es el módulo entero en su versión mínima. En orden, y cada pieza con su equivalente ya escrito:

### a) `sql/procedimientos/clientes.sql` con `sp_Clientes_Insertar`

- Encabezado con el propósito del archivo y **la lista de códigos de error** del módulo, como
  `usuarios.sql` y `roles.sql`.
- Normalizar con `LTRIM(RTRIM(...))` y pasar a `NULL` los opcionales vacíos —`NULLIF`—, que es lo que
  hace `sp_Usuarios_Insertar` con el correo.
- Validar: obligatorios presentes, `TipoCliente` dentro de los dos valores del `CHECK`, e
  **identificación no repetida** (§2.b).
- Devolver la fila insertada, para que el servicio responda el cliente creado sin una segunda lectura.

### b) La API

Entidad `Cliente` mapeada a la tabla —con los nombres de columna del schema, que están en español y
sin guiones—, DTO con `@IsIn(['Fisico','Juridico'])`, `@IsEmail` opcional, `@MaxLength` según los
largos reales de §2.a y `@SinEtiquetas()` en los textos; servicio con `ejecutar()` traduciendo los
códigos; controlador con `@RequierePermiso('clientes/registrar')` para el `POST` y
`clientes/consultar` para las lecturas.

### c) El front

- `MODULOS` suma `clientes` (§2.d).
- `app/(main)/clientes/page.tsx` con grilla y diálogo, copiando la estructura de usuarios: `usePermisos`,
  `soloLectura`, `confirmDialog`, `Toast`, y el buscador **como entrada `global` de `filters`** — no
  con la prop `globalFilter`, que es el bug que el #34 encontró en usuarios y el #37 en roles. Nace
  bien de una vez.
- `services/contratos.ts` suma `ClientesService`, con su implementación en `api/` y en `local/`.
- Literales en `data/clientes.ts`.

### d) El mock

`services/local/clientesLocal.ts` con la misma validación de identificación repetida, y la semilla con
dos o tres clientes en `almacen.ts`. **Sin esto la pantalla se desarrolla contra una lista vacía** y
los criterios 3 y 4 no se pueden ver sin base (trampa 4 del contexto).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -c $C -o /dev/null -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}'

# criterio 5: alta válida
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCliente":"Fisico","identificacion":"101110111","nombre":"Cliente de prueba","telefono":"88887777","correo":"cliente@correo.com","direccion":"San José","activo":true}'

# criterio 3: identificación repetida, con otra capitalización en el nombre
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCliente":"Juridico","identificacion":"101110111","nombre":"Otro","activo":true}'

# criterio 2 y el CHECK del tipo
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCliente":"Fisico","identificacion":"","nombre":"","activo":true}'
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCliente":"Físico","identificacion":"999","nombre":"Con tilde","activo":true}'   # debe rechazar

# criterio 4
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCliente":"Fisico","identificacion":"222","nombre":"Correo malo","correo":"no-es-correo","activo":true}'

# #39: el validador de etiquetas también acá
curl -s -b $C -X POST $A/clientes -H 'Content-Type: application/json' \
  -d '{"tipoCliente":"Fisico","identificacion":"333","nombre":"<script>alert(1)</script>","activo":true}'

Q "SELECT ClienteID, TipoCliente, Identificacion, Nombre, Estado, FechaRegistro FROM Clientes"
```

Checklist antes de pedir revisión:

- [ ] Alta válida → `'Cliente creado correctamente.'` y la fila aparece en la grilla
- [ ] `FechaRegistro` la puso la base (no viaja desde la API)
- [ ] Identificación repetida → `'Ya existe un cliente con esa identificación.'`, sin distinguir
      mayúsculas
- [ ] Sin tipo, sin identificación o sin nombre → `'Debe completar los campos obligatorios.'` y no
      guarda
- [ ] Un `TipoCliente` fuera de `Fisico`/`Juridico` se rechaza **antes** de llegar al `CHECK`
- [ ] Correo con formato inválido → `'El correo no tiene un formato válido.'`; **sin** correo se
      guarda igual (es opcional)
- [ ] Teléfono y dirección vacíos quedan como `NULL`, no como cadena vacía
- [ ] Con el guardado fallando (5xx) → `'No se pudo guardar el cliente, intente nuevamente.'`, el
      diálogo **sigue abierto con los datos**
- [ ] `<script>` en el nombre se rechaza (#39)
- [ ] Sin `clientes/registrar` el botón no aparece y el `POST` responde 403; sin `clientes/consultar`
      la opción no está en el menú y el `GET` responde 403
- [ ] El buscador de la grilla nueva **funciona** (probarlo escribiendo, no leyendo el código)
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: los mismos mensajes, incluida la identificación repetida
- [ ] `sys.dm_exec_procedure_stats` muestra `sp_Clientes_Insertar`
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **`TipoCliente` va sin tilde** (`'Fisico'`, `'Juridico'`): el `CHECK` de la tabla rechaza
   cualquier otra cosa. Etiqueta acentuada en la UI, valor sin tilde en la base.
2. **La identificación no es única en la base**: si el procedimiento no lo valida, entran duplicados.
   Y validarlo sólo en el alta deja el agujero abierto por la edición (#41).
3. **`FechaRegistro` la pone la base.** Mandarla desde la API es pedir un desfase de zona como el que
   costó la #31.
4. **No duplicar literales que ya existen** con otra redacción. Si `'Debe completar los campos
   obligatorios.'` ya está escrito, se reusa.
5. **El buscador de la grilla nueva**: usar la entrada `global` de `filters`, no la prop
   `globalFilter`. Con la prop, escribir una letra deja la pantalla en blanco — pasó en usuarios y en
   roles.
6. **`@SinEtiquetas()` desde el principio** (#39), o el módulo nuevo nace con un agujero recién
   cerrado.
7. **Elegir un rango de códigos de error propio** para `clientes.sql` y anotarlo en el encabezado:
   usuarios usa 502xx y roles 501xx.
8. **Los procedimientos se aplican a mano** tras traer el branch, y este archivo es nuevo: hay que
   agregarlo al bucle de `docs/CONTEXTO-DESARROLLO.md` que recorre `sql/procedimientos/*.sql`.
9. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve 500
   con `app-paths-manifest.json` corrupto:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
10. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba el
    puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
11. **En el PR usar `Closes #40`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos alcanzan **si se copia el molde**. El riesgo no es la dificultad, es la tentación de
rediseñar: este módulo puede quedar listo reusando lo que usuarios y roles ya resolvieron, y cada
decisión nueva que se inventa acá es una que habrá que mantener en dos lugares.

Dos cosas que conviene decidir antes de escribir:

- **Dónde viven los literales compartidos** (§2.c): moverlos a `common/mensajes.ts` y `data/` o
  importarlos del módulo de usuarios. Lo primero es más limpio y este es el momento, porque hasta
  ahora había un solo módulo que los usaba.
- **El chequeo de identificación también en la edición** (§2.b), aunque la edición sea el #41. Es una
  línea en un procedimiento que todavía no existe y evita repetir la historia del correo en usuarios.

Y un aviso de coordinación: **los cuatro tiquetes de clientes tocan los mismos archivos**
(`sql/procedimientos/clientes.sql`, el servicio, la pantalla). Igual que en usuarios y en roles,
conviene el orden #40 → #41 → #42 → #43, rebasando cada uno.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/40-registrar-cliente
# ... trabajo
git add -A && git commit -m "feat(api): alta de clientes con procedimiento y validaciones (#40)"
git push -u origin feat/40-registrar-cliente
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
