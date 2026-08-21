# Arranque — #45 Modificar y activar o desactivar vehículo

> Documento de acción para el tiquete
> [#45 [VEH-02/03] Modificar y activar o desactivar vehículo](https://github.com/joseetg05/taller-mecanico/issues/45).
> Leer antes: `docs/TIQUETE-44.md` y **`docs/TIQUETE-41.md`**, que es este mismo tiquete para clientes
> y ya resolvió el endpoint de estado, la confirmación y el rechazo del borrado.
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `backend`, `vehiculos`.

---

## 1. Dónde encaja

Depende del #44 (sin el módulo no hay dónde poner esto). Es el tercer "modificar y activar/desactivar"
del proyecto: el #33 lo resolvió para usuarios, el #36 para roles, el #41 para clientes. **Acá se
copia, no se rediseña.**

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Precargar y modificar por `PATCH /api/vehiculos/:id` | Por construir; molde del #41 |
| 2 — Confirmar con `'¿Desea cambiar el estado de este vehículo?'` | Por construir |
| 3 — Un vehículo desactivado no admite citas, recepciones ni órdenes nuevas | **Depende de pantallas que no existen** (§2.b) |
| 4 — `'No se puede eliminar: el vehículo tiene información asociada.'` y ofrecer desactivar | Por construir; **son cuatro tablas** (§2.a) |
| 5 — `'No se pudo actualizar el vehículo, intente nuevamente.'` | Por construir; literal propio |
| 6 — `sp_Vehiculos_Actualizar`, `sp_Vehiculos_CambiarEstado` | Por construir |
| 7 — Diseño | Por construir |

### a) El criterio 4: cuatro tablas, y falta un permiso

Medido: cuatro tablas referencian a `Vehiculos`.

```
Citas.VehiculoID     Recepciones.VehiculoID     OrdenesTrabajo.VehiculoID     Cotizacion.VehiculoID
```

El criterio nombra "órdenes o recepciones", pero la llave foránea también rechaza por **citas** y
**cotizaciones**. Contar dos deja pasar un vehículo con una cita y el `DELETE` falla con un 547 crudo
en vez del mensaje del criterio — es exactamente el hallazgo del #41 con clientes, repetido.

Y el permiso: **el catálogo no tiene `vehiculos/desactivar`** (sólo `consultar`, `registrar` y
`modificar`). El #44 debería haber decidido esto; si no lo hizo, hay que resolverlo acá:

- usar `vehiculos/modificar` para el estado y el borrado —simple, pero mezcla "corregir datos" con
  "retirar de circulación"—;
- o **agregar `vehiculos/desactivar` al catálogo**, que es lo consistente con usuarios, roles y
  clientes. Implica tocar la semilla de permisos del #22 y asignarlo a los roles que corresponda
  (Administrador ya tiene todo; `Recepcionista` habría que decidir).

Recomendado: agregarlo. Y anotarlo, porque cambia el catálogo que los tres módulos anteriores dan por
cerrado.

### b) El criterio 3 no se puede cumplir hoy

Citas, recepciones y órdenes son de las fases 3 y 4. La mitad que sí toca acá es la misma que el #41
resolvió para clientes: **el listado devuelve el estado, la grilla sigue mostrando los inactivos**, y
la regla queda **escrita** para los selectores de vehículo de las pantallas futuras —sólo activos, más
el ya asignado al editar—.

Si el #41 ya dejó ese párrafo en `CONTEXTO-DESARROLLO.md`, acá se le suma vehículos en la misma lista
en vez de escribir otro.

### c) Lo que se copia del #41 sin pensarlo dos veces

- Endpoint propio `PATCH /api/vehiculos/:id/estado` con `sp_Vehiculos_CambiarEstado`, y el `PATCH`
  general **sin** aceptar `activo`.
- Confirmación con todo el trabajo dentro de `accept` (cancelar no dispara nada).
- Literal de la edición distinto del alta, elegido según `editando`, con `detalleDelFallo`.
- Conservar lo editado al fallar, con el mismo razonamiento ya escrito tres veces.
- **Placa y VIN repetidos también en la edición**, excluyendo al propio vehículo (§2.b del #44).

---

## 3. Criterios de aceptación

1. Cuando el usuario edita un vehículo, el sistema debe precargar sus datos y permitir modificarlos
   mediante `PATCH /api/vehiculos/:id` (VEH-02, RF-020).
2. Cuando cambia el estado, el sistema debe pedir confirmación con
   `'¿Desea cambiar el estado de este vehículo?'` antes de aplicarlo (VEH-03).
3. Cuando un vehículo está desactivado, el sistema no debe permitir crear citas, recepciones ni
   órdenes nuevas sobre él.
4. Cuando el vehículo tiene órdenes o recepciones asociadas, el sistema no debe permitir eliminarlo:
   debe mostrar `'No se puede eliminar: el vehículo tiene información asociada.'` y ofrecer
   desactivarlo (RF-077).
5. Si la actualización falla, el sistema debe mostrar
   `'No se pudo actualizar el vehículo, intente nuevamente.'` y mantener los valores originales.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Vehiculos_Actualizar`,
   `sp_Vehiculos_CambiarEstado`—, versionados en `sql/procedimientos/vehiculos.sql`; el ORM no debe
   emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

- **`sp_Vehiculos_Actualizar`**: PATCH parcial (los `NULL` no tocan la columna), placa y VIN no
  repetidos excluyendo al propio, y validación de las cinco FK cuando vienen.
- **`sp_Vehiculos_CambiarEstado`**: sólo `Estado`.
- **`sp_Vehiculos_Eliminar`**: cuenta en las **cuatro** tablas de §2.a y lanza el mensaje del criterio.
- **El permiso** de §2.a, decidido.
- **Front**: botón de estado por fila con su confirmación, borrado con la alternativa de desactivar,
  y el literal de la edición.
- **Mock** alineado.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1: PATCH parcial
curl -s -b $C -X PATCH $A/vehiculos/<id> -H 'Content-Type: application/json' -d '{"color":"Azul"}'
Q "SELECT Placa, VIN, Color, KilometrajeActual FROM Vehiculos WHERE VehiculoID = <id>"

# criterio 2 y el camino único del estado
curl -s -b $C -o /dev/null -w "estado: %{http_code}\n" -X PATCH $A/vehiculos/<id>/estado \
  -H 'Content-Type: application/json' -d '{"activo":false}'
curl -s -b $C -X PATCH $A/vehiculos/<id> -H 'Content-Type: application/json' -d '{"activo":false}'  # 400

# criterio 4: probar con CADA una de las cuatro asociaciones, no sólo órdenes
Q "INSERT INTO Citas (ClienteID, VehiculoID, FechaHora, EstadoCitaID) VALUES (1, <id>, SYSDATETIME(), 1)"
curl -s -b $C -X DELETE $A/vehiculos/<id>     # tiene que dar el mensaje del criterio, no un 547
Q "DELETE FROM Citas WHERE VehiculoID = <id>"
```

Checklist antes de pedir revisión:

- [x] PATCH parcial no pisa lo que no viaja — `{"color":"Azul"}` dejó placa, VIN, marca, modelo, año,
      cilindraje y kilometraje intactos. Y los tres comportamientos de borrado, verificados uno por
      uno: `{"vin":"","color":""}` → los dos a `null`; `{"kilometrajeActual":null}` → `null` sin tocar
      el año; la **placa** con `''` conserva la que había, porque es obligatoria
- [x] Placa o VIN repetidos en la **edición** → el mensaje del #44 — `{"placa":"aaa111"}` contra
      `AAA111` → 409 `'Ya existe un vehículo con esa placa o VIN.'` Y la **misma placa sobre sí mismo**
      → 200, que es la mitad que se olvida
- [~] Confirmación con el literal; **cancelar no cambia nada** — el endpoint responde 200 y sólo toca
      `Estado` (verificado); el diálogo tiene todo el trabajo dentro de `accept`, pero **no se ejercitó
      en el navegador**
- [x] El `PATCH` general no acepta `activo` — 400 `'property activo should not exist'`. Ojo: la primera
      versión del DTO declaraba `activo?: never` "para documentarlo" y eso lo habría hecho **pasar**
      —una propiedad declarada es una que el `whitelist` acepta—; se quitó
- [x] Un vehículo inactivo **sigue visible** en la grilla — desactivado y `GET /vehiculos` lo devuelve
      con `activo:false`
- [x] El borrado se rechaza con el literal por **cualquiera** de las cuatro asociaciones, y se ofrece
      desactivar — probado con una **cita**, que es una de las dos que el criterio **no** nombra: 400
      `'No se puede eliminar: el vehículo tiene información asociada. Tiene 1 cita(s).'` Contando sólo
      órdenes y recepciones, ése habría sido un 547 crudo. La alternativa la ofrece el diálogo (front,
      no ejercitado)
- [x] Borrar un vehículo sin nada asociado funciona — 204, y otra vez 204 después de quitar la cita
- [~] 5xx → `'No se pudo actualizar el vehículo, intente nuevamente.'`; el alta conserva su literal —
      los dos literales están separados y el respaldo se elige con `editando ? … : …` (revisión de
      código; no se forzó un 5xx)
- [x] El permiso del estado quedó decidido y documentado — `vehiculos/desactivar`, agregado por el #44
      y **asignado acá** a los roles que ya tenían `clientes/desactivar` (hoy sólo `Administrador`).
      Sin la asignación la clave existía y no la tenía nadie: el `PATCH /estado` daba 403 hasta al
      admin, que es cómo se detectó
- [x] Queda escrita la regla del criterio 3 para las pantallas futuras — `CONTEXTO-DESARROLLO.md` §4,
      ahora con una tabla de las **dos** entidades que la tienen (cliente por el #41, vehículo por el
      #45) y quién debe respetarla
- [x] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — el mock replica los tres
      comportamientos de borrado, la unicidad excluyendo al propio vehículo y la validación del par
      marca/modelo. **No ejercitado** (`.env.local` apunta a la API)

---

## 6. Trampas

1. **Son cuatro tablas, no dos**: citas y cotizaciones también bloquean el borrado.
2. **Falta `vehiculos/desactivar`** en el catálogo: decidir y documentar.
3. **El criterio 3 depende de fases posteriores**: cumplir la mitad y escribir la regla.
4. **Un vehículo inactivo se sigue viendo**: desactivar no es borrar, y su historial (#47) tiene que
   seguir disponible.
5. **Placa y VIN repetidos también en la edición**, o el #44 queda a medias.
6. **Un solo camino para el estado.**
7. **Para probar el criterio 4 hay que fabricar la asociación a mano** y borrarla después.
8. **Los procedimientos se aplican a mano.**
9. **En el PR usar `Closes #45`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos, y con el #44 mergeado es el #41 con otro sustantivo. Las dos decisiones reales: **el
permiso del estado** (§2.a) y **cómo se deja escrita la regla del criterio 3**.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/45-modificar-y-cambiar-estado-vehiculo
# ... trabajo
git add -A && git commit -m "feat(api): edicion y estado de vehiculos por procedimiento (#45)"
git push -u origin feat/45-modificar-y-cambiar-estado-vehiculo
```
