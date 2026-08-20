# Arranque — #58 Registrar rechazo del cliente

> Documento de acción para el tiquete
> [#58 [DIA-07] Registrar rechazo del cliente](https://github.com/joseetg05/taller-mecanico/issues/58).
> Leer antes: `docs/TIQUETE-57.md` — es su espejo, y conviene que los dos se resuelvan igual.
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `backend`, `diagnostico`.

---

## 1. Dónde encaja

Es la otra salida del diagnóstico: donde el #57 aprueba, este rechaza. Y **cierra la puerta del módulo
siguiente**: un diagnóstico rechazado no se puede cotizar (criterio 3).

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Pedir el motivo antes de continuar | Por construir; **el motivo no tiene columna** (§2.a) |
| 2 — Estado `'Rechazado por el cliente'` y guardar usuario, fecha, hora y motivo | Por construir; mismo problema (§2.a) |
| 3 — No cotizar un rechazado: `'No se puede cotizar un diagnóstico rechazado.'` | Por construir; **la regla vive en el #60** (§2.b) |
| 4 — `'Rechazo registrado correctamente.'` y reflejarlo en la lista | Por construir |
| 5 — `'No se pudo registrar el rechazo, intente nuevamente.'` manteniendo el estado | Por construir |
| 6 — `sp_Diagnosticos_RegistrarRechazo` | Por construir |
| 7 — Diseño | Por construir |

### a) El motivo, otra vez sin columna

Igual que el motivo de cancelación de la cita (#50) y el "quién aprobó" del #57: `Diagnosticos` no tiene
dónde guardar el motivo del rechazo ni quién lo registró.

Lo que hay disponible:

- **`Bitacoras`** —usuario, fecha, IP y `Descripcion`— que es donde el #57 pone la aprobación. Coherente,
  auditado, y **el motivo se puede leer de ahí**.
- **`Diagnosticos.Recomendaciones`**, que es un campo de negocio y ensuciarlo sería peor.

Recomendado: **bitácora, obligatoria y en la misma transacción**, exactamente como el #57. Si los dos
tiquetes lo resuelven distinto, el módulo queda con dos formas de contar la misma historia.

Y si el detalle tiene que mostrar el motivo, el endpoint que exponga los eventos del diagnóstico —el que
el #56 ya necesitaba— sirve para los tres casos.

### b) El criterio 3 se cumple en otro tiquete

*"no debe permitir generar una cotización a partir de él"*. Esa validación **no vive acá**: vive en
`sp_Cotizacion_Insertar` (#60). Este tiquete puede:

- dejar el estado en `'Rechazado por el cliente'`, que es la condición que el #60 va a mirar;
- y **escribir la regla** —con el literal exacto— para que el #60 la implemente.

Si el #60 ya está hecho, este tiquete la agrega allá. Si no, queda anotado. Lo que no sirve es esconder
el botón "Cotizar" y considerarlo cumplido: es la lección de siempre.

### c) Simetría con el #57

Las dos acciones se parecen tanto que conviene resolverlas juntas o copiar una en la otra:

| | #57 Aprobar | #58 Rechazar |
|---|---|---|
| Desde qué estado | `Finalizado` | **el issue no lo dice** (§2.d) |
| Confirmación | `'¿Desea aprobar este diagnóstico?'` | pide **motivo**, no sólo confirmar |
| Permiso | `diagnosticos/aprobar` | **ninguno propio** (§2.d) |
| Auditoría | obligatoria y transaccional | igual |
| Habilita / bloquea | cotizar | **impide** cotizar |

### d) Dos cosas que el issue no define

- **¿Desde qué estados se puede rechazar?** El #57 exige `Finalizado`. Acá no se dice nada: ¿se puede
  rechazar un diagnóstico `Pendiente`? Lo razonable es **desde `Finalizado` también** —el cliente rechaza
  algo que ya se le presentó— y quizá desde `Aprobado`, si el cliente cambia de opinión. Hay que
  decidirlo y escribirlo; el procedimiento lo valida.
- **¿Qué permiso?** El catálogo tiene `diagnosticos/consultar`, `registrar` y `aprobar`. El rechazo lo
  registra el Recepcionista según la historia de usuario, y **no hay una clave para eso**. Opciones:
  reusar `diagnosticos/registrar`, usar `aprobar` (raro: aprobar y rechazar no son lo mismo), o agregar
  una clave. Sexta vez que aparece este problema en la fase.

---

## 3. Criterios de aceptación

1. Cuando el Recepcionista registra el rechazo, el sistema debe pedir el motivo indicado por el cliente
   antes de continuar (DIA-07, RF-029).
2. Cuando se confirma el rechazo, el sistema debe cambiar el estado a `'Rechazado por el cliente'` y
   guardar usuario, fecha, hora y motivo.
3. Cuando un diagnóstico queda rechazado, el sistema no debe permitir generar una cotización a partir de
   él: debe mostrar `'No se puede cotizar un diagnóstico rechazado.'`
4. Cuando el registro se completa, el sistema debe mostrar `'Rechazo registrado correctamente.'` y
   reflejar el nuevo estado en la lista.
5. Si el registro falla, el sistema debe mostrar `'No se pudo registrar el rechazo, intente
   nuevamente.'` y mantener el estado original.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Diagnosticos_RegistrarRechazo`—, versionados en
   `sql/procedimientos/diagnosticos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Diagnosticos_RegistrarRechazo @DiagnosticoID, @UsuarioID, @Motivo`**: valida el estado de origen
  (§2.d), cambia a `'Rechazado por el cliente'` y devuelve el diagnóstico.
- **La auditoría con el motivo**, obligatoria y en la misma transacción (§2.a).
- **`POST /diagnosticos/:id/rechazo`** con el permiso decidido en §2.d — endpoint propio, como el #57.
- **Front**: diálogo con el motivo **obligatorio** (no un `confirm` simple), y el estado reflejado en la
  lista sin recargar.
- **La regla del criterio 3**, implementada en el #60 o anotada para él.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# criterio 1 y 2
curl -s -b $C -X POST $A/diagnosticos/<id>/rechazo -H 'Content-Type: application/json' \
  -d '{"motivo":"El cliente no autoriza el gasto"}'
curl -s -b $C -X POST $A/diagnosticos/<otro>/rechazo -H 'Content-Type: application/json' -d '{}'   # sin motivo: rechazado
Q "SELECT e.Nombre FROM Diagnosticos d JOIN EstadosDiagnosticos e ON e.EstadoDiagnosticoID=d.EstadoDiagnosticoID WHERE d.DiagnosticoID=<id>"
Q "SELECT TOP 2 UsuarioID, Accion, Descripcion, FechaHora FROM Bitacoras ORDER BY BitacoraID DESC"

# criterio 3 (en el #60): cotizar un rechazado
curl -s -b $C -X POST $A/cotizaciones -H 'Content-Type: application/json' -d '{"diagnosticoId":<id>}'

# criterio 5: con la bitácora rota, el estado no debe cambiar
Q "EXEC sp_rename 'dbo.sp_Bitacoras_Insertar','sp_Bitacoras_Insertar_off'"
curl -s -b $C -X POST $A/diagnosticos/<otro>/rechazo -H 'Content-Type: application/json' -d '{"motivo":"prueba"}'
Q "EXEC sp_rename 'dbo.sp_Bitacoras_Insertar_off','sp_Bitacoras_Insertar'"
```

Checklist antes de pedir revisión:

- [x] El diálogo **exige el motivo**; sin motivo no se registra (también por `curl`) — los tres casos por
      `curl`: cuerpo vacío, motivo en blanco y motivo de dos letras → 400 `'Debe indicar el motivo del
      rechazo del cliente.'` Hubo que agregar `@IsDefined` con su mensaje: con `stopAtFirstError` el
      cuerpo vacío respondía `'motivo must be shorter than or equal to 500 characters'`, cierto pero
      incomprensible
- [x] Rechazado correctamente → estado `'Rechazado por el cliente'`, motivo y usuario auditados, y el
      literal del criterio 4 — 200, y en `Bitacoras`: `'Rechazo del cliente | … rechazado por el
      cliente. Motivo: El cliente no autoriza el gasto ahora | usuario=1'`
- [~] La lista refleja el estado sin recargar — el endpoint devuelve la fila y la pantalla la reemplaza
      en el estado local. **No se vio en el navegador**
- [x] **Cotizar un rechazado** → `'No se puede cotizar un diagnóstico rechazado.'` (acá o en el #60,
      pero verificado) — **este tiquete escribe la regla como procedimiento**
      (`sp_Diagnosticos_ValidarCotizable`) para que el #60 la llame, en vez de dejarla como una nota.
      Verificado con los tres casos: `Rechazado` → el literal exacto; `Finalizado` → `'Solo se puede
      cotizar un diagnóstico aprobado. Este está en 'Finalizado'.'`; `Aprobado` → pasa
- [x] Un rechazado tampoco se puede modificar (#56) ni aprobar (#57) — 409 en los tres caminos, y
      rechazarlo dos veces también
- [x] Queda decidido **desde qué estados** se puede rechazar (§2.d) — **`Finalizado` y `Aprobado`**.
      Verificado que `Pendiente` y `En revisión` se rechazan con un mensaje que dice en qué estado
      está. El porqué de cada uno está en el procedimiento y en `DUDAS` §58.b
- [~] Con la bitácora caída, el estado **no** cambia (transacción) — el `UPDATE` y el `INSERT` van en la
      misma transacción con `registrarObligatorio`, igual que el #57. **No se provocó un fallo de la
      bitácora**
- [x] El permiso quedó decidido y documentado (§2.d) — **`diagnosticos/rechazar`**, nueva. No se reusó
      `aprobar` porque aprobar y rechazar **no son la misma capacidad**. Asignada a `Administrador`,
      `Supervisor` y **`Recepcionista`** —quien habla con el cliente—. `qa_mecanico` y `qa_operador` →
      403
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — `diagnosticosLocal` replica el
      motivo obligatorio, los dos estados de §2.d y el registro. **No puede replicar** la atomicidad ni
      el usuario real. 76 tablas, tsc y lint limpios

---

## 6. Trampas

1. **El motivo no tiene columna**: bitácora, y **igual que el #57** para no tener dos formas.
2. **El criterio 3 se cumple en el #60**: anotarlo o implementarlo allá; esconder el botón no cuenta.
3. **El issue no dice desde qué estados se rechaza** (§2.d): decidirlo.
4. **No hay permiso propio para rechazar** (§2.d).
5. **El motivo es obligatorio**: un `confirm` sin texto no cumple el criterio 1.
6. **La auditoría es transaccional**, como en el #57.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #58`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos, y con el #57 hecho es casi una copia con dos diferencias: el motivo obligatorio y el efecto
inverso sobre la cotización. **Conviene hacerlos juntos** —o este inmediatamente después— para que
compartan procedimiento de auditoría y decisión de estados.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/58-rechazo-del-cliente
# ... trabajo
git add -A && git commit -m "feat(api): registrar el rechazo del cliente en el diagnostico (#58)"
git push -u origin feat/58-rechazo-del-cliente
```
