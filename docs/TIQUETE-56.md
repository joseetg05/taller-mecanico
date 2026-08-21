# Arranque — #56 Modificar diagnóstico y cambiar su estado

> Documento de acción para el tiquete
> [#56 [DIA-04/05]](https://github.com/joseetg05/taller-mecanico/issues/56).
> Leer antes: `docs/TIQUETE-55.md` y **`docs/TIQUETE-50.md`**, que estrenó las máquinas de estado.
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `diagnostico`.

---

## 1. Dónde encaja

Depende del #55. Es la **segunda máquina de estados** del proyecto —después de las citas— y la primera
donde el estado **restringe la edición**: un diagnóstico aprobado no se puede tocar. Eso es una regla
nueva y es el corazón del tiquete.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Modificar sólo en `'Pendiente'` o `'En revisión'` | Por construir; **la regla vive en el servidor** (§2.a) |
| 2 — `'No se puede modificar un diagnóstico aprobado o rechazado.'` | Por construir |
| 3 — Sólo Pendiente, En revisión y Finalizado en el cambio de estado | Por construir; **la aprobación es del #57 y el rechazo del #58** (§2.b) |
| 4 — Registrar **quién y cuándo** cambió el estado | **`Diagnosticos` no tiene esas columnas** (§2.c) |
| 5 — `'No se pudo actualizar el diagnóstico, intente nuevamente.'` | Por construir |
| 6 — `sp_Diagnosticos_Actualizar`, `sp_Diagnosticos_CambiarEstado` | Por construir |
| 7 — Diseño | Por construir |

### a) El estado restringe la edición, y eso va en el servidor

Los criterios 1 y 2 son la misma regla: **el estado decide si se puede editar**. Hasta ahora las
ediciones del proyecto sólo validaban datos (unicidad, obligatorios); ésta valida **en qué situación
está el registro**.

Dónde ponerla: en `sp_Diagnosticos_Actualizar`, al principio —lee el estado y lanza si no corresponde—.
Ponerla sólo en el front (escondiendo el botón) es lo que este proyecto ya corrigió tres veces (#33,
#36, #51): un `PATCH` a mano se la saltea.

Y conviene que el listado (#59) devuelva el estado para que la pantalla pueda esconder el botón
**además**.

### b) El criterio 3 divide el flujo en tres tiquetes

Los estados del módulo son cinco —Pendiente, En revisión, Finalizado, Aprobado, Rechazado por el
cliente— pero **este tiquete sólo puede mover entre los tres primeros**. Aprobado es del #57 y Rechazado
del #58, cada uno con su procedimiento y su regla.

Eso significa que `sp_Diagnosticos_CambiarEstado` **tiene que rechazar** un intento de pasar a Aprobado
o Rechazado por acá, aunque el nombre del estado exista. Si no, el #57 y el #58 quedan siendo una
formalidad que se puede evadir con el endpoint genérico — el mismo problema que el #36 resolvió cerrando
el `PATCH` general para `activo`.

Si el #50 dejó las transiciones como un `CASE` en el procedimiento (era la recomendación), acá se copia
la forma.

### c) El criterio 4 no tiene dónde guardarse

`Diagnosticos` tiene: `DiagnosticoID, RecepcionID, EmpleadoResponsableID, FechaHora,
ProblemasEncontrados, PruebasRealizadas, PosiblesCausas, Recomendaciones, ManoObraEstimadaHoras,
TiempoEstimadoReparacion, CostoEstimado, EstadoDiagnosticoID`.

**No hay columnas de "quién cambió el estado" ni "cuándo"**. Y el criterio 4 las pide.

Comparación útil: `Cotizacion` **sí** tiene `UsuarioResuelveID` y `FechaResolucion`. O sea que el
esquema previó eso para la cotización y no para el diagnóstico.

La salida natural es **`Bitacoras`**, que existe, tiene usuario, fecha, IP y descripción, y es
justamente para lo que se creó (#25). El #57 ya pide explícitamente registrar la aprobación ahí, así que
usar el mismo mecanismo para los cambios de estado deja el módulo coherente. Lo que hay que aceptar:
**el "quién y cuándo" se consulta en la bitácora, no en la fila del diagnóstico**, y si la pantalla lo
tiene que mostrar hace falta leerla — o registrarlo también en `Recomendaciones`, que sería ensuciar un
campo de negocio.

Recomendado: bitácora, y decirlo. Y si el detalle tiene que mostrar el histórico, exponerlo desde la
bitácora con un endpoint propio, que además sirve para el #59.

---

## 3. Criterios de aceptación

1. Cuando el diagnóstico está en estado `'Pendiente'` o `'En revisión'`, el sistema debe permitir
   modificarlo mediante `PATCH /api/diagnosticos/:id` (DIA-04, RF-031).
2. Cuando el diagnóstico ya está `'Aprobado'` o `'Rechazado por el cliente'`, el sistema no debe
   permitir modificarlo: debe mostrar
   `'No se puede modificar un diagnóstico aprobado o rechazado.'`
3. Cuando cambia el estado, el sistema debe ofrecer únicamente los estados válidos del flujo:
   Pendiente, En revisión y Finalizado; la aprobación y el rechazo tienen su propio proceso (DIA-05,
   RF-029).
4. Cuando el cambio de estado se aplica, el sistema debe registrar quién lo hizo y cuándo, y mostrar
   `'Estado del diagnóstico actualizado.'`
5. Si la actualización falla, el sistema debe mostrar
   `'No se pudo actualizar el diagnóstico, intente nuevamente.'` y conservar los datos en pantalla.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Diagnosticos_Actualizar`,
   `sp_Diagnosticos_CambiarEstado`—, versionados en `sql/procedimientos/diagnosticos.sql`; el ORM no debe
   emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Diagnosticos_Actualizar`**: valida el estado antes de tocar nada (§2.a), PATCH parcial, y —si el
  #55 dejó los tres puentes— decide si la edición también reemplaza servicios, repuestos y mecánicos.
  **Eso hay que definirlo**: el criterio 1 dice "modificarlo" sin aclarar si incluye las listas. Lo
  razonable es sí, con la misma transacción del #55.
- **`sp_Diagnosticos_CambiarEstado`**: sólo entre los tres estados del criterio 3 (§2.b), con el usuario
  para la bitácora.
- **El registro de §2.c**, decidido.
- **Front**: edición con los campos y las listas, selector de estado con **sólo tres opciones**, y los
  botones escondidos cuando el estado no permite editar.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1: editable en Pendiente
curl -s -b $C -X PATCH $A/diagnosticos/<id> -H 'Content-Type: application/json' -d '{"recomendaciones":"Cambiar discos también"}'

# criterio 3: los tres estados válidos, y el rechazo de los otros dos POR API
curl -s -b $C -X PATCH $A/diagnosticos/<id>/estado -H 'Content-Type: application/json' -d '{"estado":"En revisión"}'
curl -s -b $C -X PATCH $A/diagnosticos/<id>/estado -H 'Content-Type: application/json' -d '{"estado":"Finalizado"}'
curl -s -b $C -X PATCH $A/diagnosticos/<id>/estado -H 'Content-Type: application/json' -d '{"estado":"Aprobado"}'   # debe rechazar

# criterio 2: aprobarlo por su vía (#57) y después intentar editarlo
curl -s -b $C -X POST $A/diagnosticos/<id>/aprobar
curl -s -b $C -X PATCH $A/diagnosticos/<id> -H 'Content-Type: application/json' -d '{"recomendaciones":"otra cosa"}'

# criterio 4
Q "SELECT TOP 5 UsuarioID, Accion, Descripcion, FechaHora FROM Bitacoras ORDER BY BitacoraID DESC"
```

Checklist antes de pedir revisión:

- [x] Editable en Pendiente y En revisión — `PATCH` con `costoEstimado` en `Finalizado`: 200. Y la
      transición `Finalizado → En revisión` también se permite, que es lo que hace que un diagnóstico
      finalizado se pueda corregir sin perder el rastro
- [x] En Aprobado o Rechazado → `'No se puede modificar un diagnóstico aprobado o rechazado.'`,
      **también por `curl`** — 409 con el literal exacto, en los dos estados y por los dos caminos
      (`PATCH` de datos y `PATCH` de estado). Puse el estado a mano en la base porque el #57 y el #58
      no existen todavía
- [x] El cambio de estado ofrece **sólo** Pendiente, En revisión y Finalizado — la tabla del
      procedimiento permite `Pendiente ↔ En revisión`, `Pendiente/En revisión → Finalizado` y
      `Finalizado → En revisión`. **`Finalizado → Pendiente` se rechaza**: retroceder dos pasos
      borraría el rastro de que el diagnóstico estuvo completo
- [x] Intentar pasar a **Aprobado o Rechazado por el endpoint genérico se rechaza** (o el #57 y el #58
      se evaden) — 409, y con un mensaje que dice **por dónde va cada uno**: `'La aprobación del
      diagnóstico tiene su propio proceso: use la acción de aprobar.'` Un «no permitido» a secas
      mandaría a buscar un bug que no existe
- [x] Cada cambio de estado queda registrado con usuario y fecha (§2.c), y queda escrito **dónde** —
      en **`Bitacoras`**, porque `Diagnosticos` **no tiene esas columnas** (`Cotizacion` sí las tiene:
      el esquema lo previó para una y no para la otra). Verificado: `'Cambio de estado de diagnóstico
      | Administrador | Diagnóstico de REC-2026-0001: En revisión -> Finalizado'`. Y como el histórico
      vive ahí, se agregó `sp_Diagnosticos_ListarHistorialDeEstados` **y un endpoint** para que el
      detalle lo pueda mostrar — si no, el criterio se cumpliría «en algún lugar del sistema» y no
      donde el usuario mira
- [x] Cambio correcto → `'Estado del diagnóstico actualizado.'` — el literal está en
      `data/diagnosticos.ts` y el endpoint devuelve la fila actualizada, así que se refleja sin
      recargar
- [~] 5xx → `'No se pudo actualizar el diagnóstico, intente nuevamente.'` conservando lo escrito — los
      dos literales están separados (alta y edición) y el respaldo se elige con `editando ? … : …`. **No
      se forzó un 5xx**
- [x] Queda definido si la edición reemplaza servicios, repuestos y mecánicos — **reemplaza entero**, y
      la distinción está verificada: `[]` **vacía** la lista (servicios=0), un arreglo la **reemplaza**
      (servicios=1), y **omitir la clave la deja como está** (servicios=1). Sin esa distinción no habría
      forma de quitar el último repuesto. Y el responsable **siempre queda** en la lista de mecánicos
- [x] El permiso de modificación quedó resuelto (falta en el catálogo, ver #55 §2.d) —
      `diagnosticos/modificar`, agregada y asignada por el #55. `qa_operador` → 403 en los dos endpoints
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — `diagnosticosLocal` replica
      la regla del estado editable, la máquina completa **incluido el rechazo de Aprobado y Rechazado**,
      el reemplazo de listas y el historial. **Lo que el mock no puede replicar** es el usuario real del
      historial: registra `'Modo local'`. 76 tablas, tsc y lint limpios

---

## 6. Trampas

1. **La regla del estado va en el servidor**: esconder el botón no alcanza.
2. **El endpoint genérico de estado no puede llegar a Aprobado ni Rechazado**, o los tiquetes #57 y #58
   son decorativos.
3. **`Diagnosticos` no tiene columnas de auditoría** (§2.c): la bitácora es la salida, y hay que
   escribirlo.
4. **Los estados por nombre**, no por id: el catálogo lo siembra el #55.
5. **Definir si la edición toca las listas** del #55.
6. **Falta el permiso de modificación** en el catálogo.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #56`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos. El trabajo real son **dos reglas** —el estado que bloquea la edición y el flujo de tres
estados— más la decisión de §2.c. Si el #50 dejó las transiciones bien resueltas, buena parte es copiar.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/56-modificar-diagnostico
# ... trabajo
git add -A && git commit -m "feat(api): edicion y estados del diagnostico (#56)"
git push -u origin feat/56-modificar-diagnostico
```
