# Arranque — #73 Registrar empleado

> Documento de acción para el tiquete
> [#73 [EMP-01]](https://github.com/joseetg05/taller-mecanico/issues/73).
> Leer antes: `docs/TIQUETE-32.md` (el alta de usuarios, que es el módulo hermano) y
> `docs/TIQUETE-40.md` (el alta de clientes, el molde más parecido).
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `empleados`.

---

## 1. Dónde encaja

Abre el módulo de empleados, que hoy existe **a medias**: hay tabla con 4 filas, entidad y un módulo de
**sólo lectura** en la API (`GET /empleados` y `GET /empleados/:id`, leyendo por repositorio). Las tres
filas de mecánicos las sembró el #49 para poder probar las citas.

Es un buen tiquete para delegar: **no depende de nada en curso** y desbloquea el #67 y el #69.

---

## 2. Punto de partida

Medido:

```
Empleados   EmpleadoID, Identificacion varchar(20), Nombre varchar(150),
            Telefono varchar(20) NULL, Correo varchar(100) NULL, Direccion varchar(200) NULL,
            FechaContratacion date NULL, Puesto varchar(50) NULL, Especialidad varchar(100) NULL,
            EstadoLaboral bit
```

| Criterio | Estado |
|---|---|
| 1 — Los diez campos | **Nueve están; «usuario asociado» no es columna de esta tabla** (§2.a) |
| 2 — Obligatorios | **`Puesto` es nullable en la tabla** (§2.b) |
| 3 — Identificación repetida | **No hay índice único**: lo valida el procedimiento (§2.c) |
| 4 — Vincular a un usuario, sin duplicar | Se resuelve del otro lado (§2.a) |
| 5 — `POST /api/empleados` y literal | Por construir |
| 6 — `sp_Empleados_Insertar` | **`sql/procedimientos/empleados.sql` no existe todavía** |

### a) El «usuario asociado» vive en la otra tabla

`Empleados` **no tiene** `UsuarioID`. El vínculo es **`Usuarios.EmpleadoID`**, que ya existe y que el
#32 usa al crear un usuario.

Dos consecuencias:

1. **Vincular desde el alta del empleado es escribir en `Usuarios`.** O sea que este tiquete toca dos
   tablas, y conviene que sea en **una transacción**: un empleado creado con su usuario a medias es
   peor que uno sin usuario.
2. **El criterio 4 está redactado al revés de lo que la tabla permite.** Dice *"un usuario no puede
   estar vinculado a dos empleados"* — un usuario tiene **una sola** columna `EmpleadoID`, así que eso
   es imposible por construcción. Lo que **sí** puede pasar, y hay que impedir, es lo contrario: **dos
   usuarios apuntando al mismo empleado**, porque `Usuarios.EmpleadoID` **no tiene índice único**
   (medido).

→ Validalo en el procedimiento: si el `UsuarioID` que llega ya tiene otro empleado, o si el empleado ya
tiene un usuario, se rechaza con un mensaje que diga cuál es el caso. **Y anotá el índice único como
petición de esquema** (sería la séptima; están en `docs/GUIA-TECNICA.md` §12.1).

### b) El criterio 2 exige más que la tabla

`Puesto` es **nullable**, y el criterio 2 lo pide obligatorio junto con identificación y nombre.

→ Se exige en el DTO **y** en el procedimiento, con el literal
`'Debe completar los campos obligatorios.'` — el mismo de todo el proyecto, que ya está en
`common/mensajes.ts`. Es más restrictivo que la columna y **no contradice** al criterio: el criterio
dice qué tiene que fallar, no qué tiene permitido pasar (es la misma decisión que el #44 tomó con los
tres catálogos `NOT NULL`).

Ojo con los topes: **`Puesto` es `varchar(50)`** y `Especialidad` `varchar(100)`. El DTO no puede
admitir más (el #53 pagó ese defecto tres veces: un DTO más largo que su columna da 500 en vez de 400).

### c) La identificación repetida no la impide la base

**No hay índice único** en `Empleados.Identificacion`. Es el mismo caso que `Clientes.Identificacion`
(§2.b del #40), y se resuelve igual: el procedimiento consulta antes de insertar y lanza el `THROW` con
el literal del criterio 3.

Dos detalles que el #40 ya resolvió y conviene copiar:

- comparar **sin distinguir mayúsculas** (`LOWER(...)`), o `'1-1111-1111'` y su variante pasan las dos;
- y **excluir al propio empleado** cuando esto se reuse en el #74 (la edición).

### d) `Puesto` y `Especialidad` son texto libre, y de ahí sale «quién es mecánico»

Ninguna de las dos tiene CHECK ni catálogo. Y **`Especialidad` es hoy el criterio de facto para saber
si alguien es mecánico**: `sp_Citas_ListarCatalogos` filtra `Especialidad IS NOT NULL`, y el #67 va a
hacer lo mismo.

→ **No cambies esa convención en este tiquete.** Si el negocio quiere catálogos de puestos y
especialidades, es un tiquete propio (y son dos tablas nuevas). Lo que sí conviene: **ofrecer los
valores ya usados** como sugerencia en el formulario (un `Dropdown` editable, como hizo el #53 con las
zonas del vehículo), para que no aparezcan `'Mecanico'`, `'Mecánico'` y `'mecanico'` como tres puestos
distintos.

### e) El permiso no existe

Medido: **no hay ninguna clave de `empleados`** en el catálogo. El módulo de lectura actual usa
`usuarios/consultar`, que fue un atajo del #49.

→ Cuatro claves nuevas, con la granularidad del resto: `empleados/consultar`, `empleados/registrar`,
`empleados/modificar`, `empleados/desactivar`. Y **asignalas**, que es la mitad que siempre se olvida:
recomendación, a los roles que ya tienen las de `usuarios` (Administrador; Supervisor sólo consultar).

Cuando existan, **cambiá también el módulo de lectura actual** para que use `empleados/consultar` en vez
de `usuarios/consultar`: si no, quien pueda ver usuarios va a poder ver empleados por una puerta que
nadie revisó.

---

## 3. Criterios de aceptación

1. Cuando el Administrador abre el diálogo de alta, el sistema debe pedir identificación, nombre
   completo, teléfono, correo, dirección, fecha de contratación, puesto, especialidad, estado laboral y
   usuario asociado cuando corresponda (EMP-01, RF-041).
2. Cuando intenta guardar sin identificación, nombre completo o puesto, el sistema debe mostrar
   `'Debe completar los campos obligatorios.'` y no guardar.
3. Cuando la identificación ya está registrada, el sistema debe mostrar
   `'Ya existe un empleado con esa identificación.'` y no guardar.
4. Cuando el empleado va a tener acceso al sistema, el sistema debe permitir vincularlo a un usuario;
   un usuario no puede estar vinculado a dos empleados.
5. Cuando guarda con datos válidos, el sistema debe persistir el empleado mediante `POST /api/empleados`
   y mostrar `'Empleado creado correctamente.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Empleados_Insertar`—, versionados en
   `sql/procedimientos/empleados.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/empleados.sql`** nuevo, con su bloque de códigos de error propio (los rangos
  usados están en `docs/GUIA-TECNICA.md` §4.3: el siguiente libre es **`511xx`**).
- **`sp_Empleados_Insertar`** con la identificación única, los obligatorios y el vínculo al usuario en
  **una transacción** (§2.a).
- **Las cuatro claves de permiso**, creadas **y asignadas** (§2.e).
- **`POST /empleados`** con `@RequierePermiso('empleados/registrar')`, y el `GET` existente migrado a
  `empleados/consultar` y a `sp_Empleados_Listar` (el #75 lo termina).
- **Front**: pantalla `/empleados` con el diálogo de alta, y la entrada en el menú y en
  `data/pantallas.ts`.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT Nombre FROM Permisos WHERE Modulo='empleados'"          # las cuatro, asignadas

# criterio 2 y 3
curl -s -b $C -X POST $A/empleados -H 'Content-Type: application/json' -d '{}'
curl -s -b $C -X POST $A/empleados -H 'Content-Type: application/json' \
  -d '{"identificacion":"1-1111-1111","nombre":"Ana Prueba","puesto":"Mecánico"}'
curl -s -b $C -X POST $A/empleados -H 'Content-Type: application/json' \
  -d '{"identificacion":"1-1111-1111","nombre":"Otro","puesto":"Mecánico"}'      # repetida
curl -s -b $C -X POST $A/empleados -H 'Content-Type: application/json' \
  -d '{"identificacion":"1-1111-1111 ","nombre":"Otro","puesto":"x"}'            # con espacio: también

# criterio 4: vincular y que no se pueda vincular dos veces el mismo usuario
curl -s -b $C -X POST $A/empleados -H 'Content-Type: application/json' \
  -d '{"identificacion":"2-2222-2222","nombre":"Luis Prueba","puesto":"Mecánico","usuarioId":1005}'
Q "SELECT UsuarioID, NombreUsuario, EmpleadoID FROM Usuarios WHERE EmpleadoID IS NOT NULL"
curl -s -b $C -X POST $A/empleados -H 'Content-Type: application/json' \
  -d '{"identificacion":"3-3333-3333","nombre":"Otro","puesto":"x","usuarioId":1005}'   # rechazado

# los topes reales de las columnas
curl -s -b $C -X POST $A/empleados -H 'Content-Type: application/json' \
  -d "{\"identificacion\":\"4-4\",\"nombre\":\"x\",\"puesto\":\"$(python3 -c 'print("P"*60)')\"}"   # 400, no 500

# el filtro de "mecánico" que usan las citas sigue viendo al nuevo
curl -s -b $C $A/citas/catalogos | python3 -c 'import json,sys;print([m["nombre"] for m in json.load(sys.stdin)["mecanicos"]])'
```

Checklist antes de pedir revisión:

- [ ] `empleados.sql` creado, con rango de códigos propio
- [ ] Identificación repetida rechazada, **sin distinguir mayúsculas ni espacios**
- [ ] `Puesto` obligatorio por aplicación, con tope **50**
- [ ] Vincular un usuario que ya tiene empleado se **rechaza** (§2.a)
- [ ] El empleado y su usuario se escriben en **una transacción**
- [ ] Las cuatro claves creadas **y asignadas**
- [ ] El `GET` existente migrado a `empleados/consultar` y a procedimiento
- [ ] Un empleado nuevo con especialidad **aparece** en el desplegable de mecánicos de citas
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **El «usuario asociado» no es columna de `Empleados`** (§2.a): se escribe en `Usuarios`, y eso pide
   transacción.
2. **El criterio 4 está al revés**: lo que hay que impedir es que dos usuarios apunten al mismo
   empleado, porque esa columna **no es única**.
3. **`Puesto` es nullable en la tabla** y obligatorio por criterio (§2.b).
4. **Los topes del DTO son los de las columnas**: 20, 150, 20, 100, 200, 50, 100.
5. **No hay índice único en la identificación** (§2.c): lo valida el procedimiento, sin distinguir
   mayúsculas.
6. **No cambies la convención de «quién es mecánico»** (§2.d): el #49 y el #67 dependen de ella.
7. **`EstadoLaboral` es `bit`** — el estado laboral con tres valores es del #74, no de acá.
8. **Los procedimientos se aplican a mano.**
9. **En el PR usar `Closes #73`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. Es **delegable en paralelo**: no toca ningún módulo en curso. Lo único que hay que
coordinar es que las cuatro claves de permiso nuevas van al mismo archivo que otros tiquetes podrían
estar editando (`config/catalogo-permisos.ts` y `roles-semilla.ts`).

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/73-registrar-empleado
# ... trabajo
git add -A && git commit -m "feat(api): alta de empleados con procedimiento y vinculo a usuario (#73)"
git push -u origin feat/73-registrar-empleado
```
