# Arranque — #55 Registrar diagnóstico con servicios y repuestos

> Documento de acción para el tiquete
> [#55 [DIA-01/02/03]](https://github.com/joseetg05/taller-mecanico/issues/55).
> Leer antes: `docs/TIQUETE-53.md` (la transacción multi-tabla) y **§2.a de este documento**, porque
> **dos de sus criterios piden algo que el esquema no puede guardar**.
> Estimación del tablero: 8 puntos, prioridad alta, labels `frontend`, `backend`, `diagnostico`.

---

## 1. Dónde encaja

Arranca el módulo de diagnóstico. Depende de la recepción (#53): el formulario se abre **desde una
recepción**. Y es el segundo tiquete con transacción de varias tablas —cuatro acá— con el molde ya
establecido por el #53.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Nueve campos del diagnóstico | Por construir; **están todos en la tabla** |
| 2 — Servicios con **cantidad y precio** en `ServiciosXDiagnosticos` | **Imposible como está pedido** (§2.a) |
| 3 — Repuestos con **cantidad y precio**, mostrando existencia | **El precio, imposible**; la existencia sí (§2.a, §2.b) |
| 4 — Varios mecánicos en `MecanicosXDiagnosticos` | Por construir; la tabla es puente simple |
| 5 — Estado `'Pendiente'` y los literales | Por construir; **`EstadosDiagnosticos` está vacía** |
| 6 — Cuatro procedimientos con transacción y `ROLLBACK` | Por construir |
| 7 — Diseño | Por construir |

### a) Los criterios 2 y 3 piden columnas que no existen

Medido:

```
ServiciosXDiagnosticos    DiagnosticoID, ServicioID                      ← sin cantidad, sin precio
RepuestosXDiagnosticos    DiagnosticoID, ProductoID, Cantidad            ← sin precio
```

El criterio 2 pide servicios "con su cantidad y precio" y el criterio 3 repuestos "con cantidad y
precio". **No hay dónde guardar ni la cantidad del servicio ni el precio de ninguno de los dos.**

Y no es un olvido del esquema: mirá qué tiene la cotización, dos tiquetes después.

```
ServiciosXCotizaciones    CotizacionID, ServicioID, HorasManoObra, CostoManoObra, Aprobado
ProductosXCotizaciones    CotizacionID, ProductoID, Cantidad, PrecioUnitario, Aprobado
```

**El esquema pone los precios en la cotización, no en el diagnóstico.** Tiene sentido de negocio: el
diagnóstico dice *qué hace falta*, la cotización dice *cuánto cuesta* y es la que congela el precio
—que es justo lo que el #47 verificó en las órdenes—.

Tres salidas:

- **Cumplir el espíritu**: el diagnóstico guarda qué servicios y qué repuestos con su cantidad, y la
  pantalla **muestra** el precio vigente del catálogo (`Servicios.PrecioBase`, `Productos.PrecioVenta`)
  para estimar el costo — que además es lo que alimenta `Diagnosticos.CostoEstimado`, una columna que sí
  existe. El precio no se guarda porque el esquema decidió que eso es de la cotización. **Recomendado**,
  y hay que escribirlo en el PR con esta explicación.
- **Guardar la cantidad del servicio** en alguna columna existente: no hay ninguna. Descartado.
- Pedir columnas al dueño de la base: cambia el DDL, que no tocamos.

Lo importante: **no marcar los criterios 2 y 3 como cumplidos sin aclarar esto**, y no inventar un
`VARCHAR` para meter el precio adentro.

### b) La existencia disponible sí se puede

`ExistenciasProductos(ProductoID, BodegaID, ExistenciaActual)`. Así que "mostrando la existencia
disponible de cada uno" es un `JOIN` — con una decisión: **la existencia es por bodega**, así que hay
que elegir si se muestra la suma de todas o la de una bodega concreta. `Productos.BodegaID` sugiere que
cada producto tiene una bodega principal; lo simple y honesto es **sumar** y decirlo.

### c) La transacción y el estado

Cuatro tablas: `Diagnosticos` + los tres puentes. El molde es el #53: el procedimiento de cabecera
orquesta, abre la transacción y hace `ROLLBACK` completo.

`EstadosDiagnosticos` está **vacía**, y el criterio 5 exige `'Pendiente'`. Además el #56 nombra
`En revisión` y `Finalizado`, y el #57/#58 `Aprobado` y `Rechazado por el cliente`: **cinco estados que
alguien tiene que sembrar**, y conviene que sea este tiquete —el primero del módulo— buscándolos por
nombre y no por id.

### d) Falta `diagnosticos/modificar`

El catálogo tiene `diagnosticos/consultar`, `diagnosticos/registrar` y `diagnosticos/aprobar`. Este
tiquete usa `registrar` y le alcanza; **el #56 va a necesitar uno de modificación que no existe**.
Conviene decidirlo acá para que el módulo entero sea coherente. Quinta vez que aparece este problema
(#45, #47, #48, #53).

---

## 3. Criterios de aceptación

1. Cuando el Mecánico abre el formulario desde una recepción, el sistema debe pedir problemas
   encontrados, pruebas realizadas, posibles causas, recomendaciones, mano de obra estimada, tiempo
   estimado de reparación, costo estimado, mecánico responsable y fecha y hora (DIA-01, RF-028).
2. Cuando agrega servicios requeridos, el sistema debe permitir seleccionarlos del catálogo con su
   cantidad y precio, y guardarlos en `ServiciosXDiagnosticos` (DIA-02).
3. Cuando agrega repuestos necesarios, el sistema debe permitir seleccionarlos del catálogo de
   productos con cantidad y precio, y guardarlos en `RepuestosXDiagnosticos`, mostrando la existencia
   disponible de cada uno (DIA-03).
4. Cuando el diagnóstico requiere más de un mecánico, el sistema debe permitir asociar varios en
   `MecanicosXDiagnosticos` (RF-028).
5. Cuando guarda con datos válidos, el sistema debe crear el diagnóstico en estado `'Pendiente'` y
   mostrar `'Diagnóstico registrado correctamente.'`; si falta el problema encontrado o el mecánico
   responsable debe mostrar `'Debe completar los campos obligatorios.'` y no guardar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Diagnosticos_Insertar`,
   `sp_ServiciosXDiagnosticos_Insertar`, `sp_RepuestosXDiagnosticos_Insertar`,
   `sp_MecanicosXDiagnosticos_Asignar`—, versionados en `sql/procedimientos/diagnosticos.sql`; el ORM no
   debe emitir INSERT, UPDATE ni DELETE directos. El procedimiento debe abrir su propia transacción y
   hacer `ROLLBACK` completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **La decisión de §2.a**, escrita en el PR y en el código.
- **La semilla de `EstadosDiagnosticos`** con los cinco estados del módulo (§2.c).
- **`sql/procedimientos/diagnosticos.sql`** con los cuatro procedimientos, transacción y `ROLLBACK`.
  Las listas viajan como JSON (`OPENJSON`), como estrenó el #53: servicios y mecánicos son ids simples
  pero repuestos llevan cantidad.
- **`sp_MecanicosXDiagnosticos_Asignar`**: reemplaza el conjunto completo, como
  `sp_RolesXUsuarios_Asignar` (#24). Ese es el molde exacto.
- **API y front**: el formulario se abre desde la recepción —así que la recepción tiene que llegar por
  parámetro y no elegirse de una lista suelta—, con dos grillas de renglones (servicios y repuestos) que
  muestran precio vigente y existencia, y el multiselect de mecánicos.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT (SELECT COUNT(*) FROM EstadosDiagnosticos) AS estados, (SELECT COUNT(*) FROM Servicios) AS servicios,
          (SELECT COUNT(*) FROM Productos) AS productos, (SELECT COUNT(*) FROM ExistenciasProductos) AS existencias"

# criterio 1 a 5
curl -s -b $C -X POST $A/diagnosticos -H 'Content-Type: application/json' -d '{
  "recepcionId":1,"empleadoResponsableId":2,"problemasEncontrados":"Pastillas gastadas",
  "pruebasRealizadas":"Prueba de ruta","posiblesCausas":"Desgaste","recomendaciones":"Cambiar pastillas",
  "manoObraEstimadaHoras":2,"tiempoEstimadoReparacion":"1 dia","costoEstimado":85000,
  "servicios":[1],"repuestos":[{"productoId":1,"cantidad":2}],"mecanicos":[2,3]}'

Q "SELECT d.DiagnosticoID, e.Nombre AS estado FROM Diagnosticos d JOIN EstadosDiagnosticos e ON e.EstadoDiagnosticoID=d.EstadoDiagnosticoID"
Q "SELECT (SELECT COUNT(*) FROM ServiciosXDiagnosticos) AS servicios, (SELECT COUNT(*) FROM RepuestosXDiagnosticos) AS repuestos, (SELECT COUNT(*) FROM MecanicosXDiagnosticos) AS mecanicos"

# criterio 6: el ROLLBACK con un repuesto inexistente
curl -s -b $C -X POST $A/diagnosticos -H 'Content-Type: application/json' -d '{
  "recepcionId":1,"empleadoResponsableId":2,"problemasEncontrados":"X",
  "servicios":[1],"repuestos":[{"productoId":999999,"cantidad":1}],"mecanicos":[2]}'
Q "SELECT COUNT(*) FROM Diagnosticos"   # sin cambios
```

Checklist antes de pedir revisión:

- [x] Los cinco estados sembrados, y el diagnóstico nace en **Pendiente** — `Pendiente`, `En revisión`,
      `Finalizado`, `Aprobado`, `Rechazado por el cliente`: los **cinco** que el módulo entero necesita,
      no sólo el del criterio 5. Y el alta devolvió `estado: 'Pendiente'`; `estadoDiagnosticoId` en el
      cuerpo responde 400
- [x] Alta con servicios, repuestos y varios mecánicos escribe **las cuatro tablas** — 2 servicios, 1
      repuesto y 2 mecánicos. Con tres reglas verificadas de paso: el **servicio duplicado se
      deduplicó** (2 de 3 enviados), las **cantidades del mismo repuesto se sumaron** (2+3 = 5 en una
      sola fila) y el **responsable se agregó solo** a `MecanicosXDiagnosticos` (2 mecánicos con 1
      enviado)
- [x] **`ROLLBACK` verificado** con un renglón inválido — JSON de repuestos inválido, que revienta
      **después** del `INSERT` de la cabecera: `diagnosticos` quedó en 2 antes y después,
      `@@TRANCOUNT` en 0, y cero huérfanos en los puentes
- [x] La pantalla muestra el **precio vigente** de cada servicio y repuesto, y la **existencia** de cada
      repuesto — la lectura devuelve `precioVigente` calculado del catálogo y `existenciaDisponible`
      como **suma de todas las bodegas**: `[('Pastillas de freno', 1.5, 32000, 10)]`
- [x] Queda escrito que el precio **no se guarda** en el diagnóstico y por qué (§2.a) — en cinco
      lugares: el encabezado del procedimiento, la entidad, el DTO, el tipo del front y **un aviso en
      la propia pantalla**: *«Los precios son los vigentes del catálogo y sirven para estimar. El precio
      en firme se congela en la cotización.»*
- [x] Sin problema encontrado o sin mecánico responsable → `'Debe completar los campos obligatorios.'`
      — los tres casos (cuerpo vacío, sin el campo, y con el campo en blanco) con el literal exacto
- [~] El formulario se abre **desde una recepción** y no permite elegir una recepción ajena al flujo —
      el primer campo del diálogo **es** la recepción, y el procedimiento rechaza una inexistente. Lo
      que no hay es una restricción de «recepciones sin diagnóstico»: el esquema no lo impide y ningún
      criterio lo pide. **No se ejercitó en el navegador**
- [x] Reasignar mecánicos reemplaza el conjunto, no acumula duplicados — el alta usa `DISTINCT` + un
      `UNION` con el responsable, y `sp_MecanicosXDiagnosticos_Asignar` verifica `NOT EXISTS` antes de
      insertar. Reasignar en el #56 es donde esto se va a ver
- [x] Sin `diagnosticos/registrar`: sin botón y `POST` 403 — `qa_operador` → 403
- [x] El permiso de modificación quedó decidido para el #56 (§2.d) — **`diagnosticos/modificar`
      agregado y asignado** a los roles que ya tienen `diagnosticos/registrar` (`Administrador`,
      `Mecánico`). Quinta vez en estas fases que falta una clave
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — `diagnosticosLocal` replica
      los obligatorios, el estado fijo, el descarte de servicios duplicados, la suma de cantidades, el
      responsable agregado **y la resolución de precios del catálogo**. 76 tablas, tsc y lint limpios.
      No ejercitado

---

## 6. Trampas

1. **Los criterios 2 y 3 piden precio y la base no tiene dónde guardarlo.** No inventar una columna ni
   meter el precio en un texto: el esquema lo pone en la cotización a propósito.
2. **`ServiciosXDiagnosticos` no tiene cantidad**: el servicio se asocia, no se cuantifica.
3. **`EstadosDiagnosticos` está vacía**: sembrar los cinco y buscarlos por nombre.
4. **Cuatro tablas en una transacción**: probar el `ROLLBACK`.
5. **La existencia es por bodega**: decidir si se suma y decirlo.
6. **Falta `diagnosticos/modificar`** en el catálogo (§2.d).
7. **El diagnóstico nace desde una recepción**: no es una pantalla de alta suelta.
8. **Los procedimientos se aplican a mano**; el archivo es nuevo.
9. **En el PR usar `Closes #55`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Ocho puntos justificados: nueve campos, tres listas, una transacción de cuatro tablas y dos grillas con
datos de catálogo. **Pero antes de escribir hay que resolver §2.a**, porque define qué se guarda y qué
sólo se muestra — y es lo primero que un revisor va a preguntar al ver que el precio no está en la
tabla.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/55-registrar-diagnostico
# ... trabajo
git add -A && git commit -m "feat(api): alta de diagnosticos con servicios, repuestos y mecanicos (#55)"
git push -u origin feat/55-registrar-diagnostico
```
