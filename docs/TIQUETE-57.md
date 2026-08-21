# Arranque — #57 Aprobar diagnóstico

> Documento de acción para el tiquete
> [#57 [DIA-06] Aprobar diagnóstico](https://github.com/joseetg05/taller-mecanico/issues/57).
> Leer antes: `docs/TIQUETE-56.md` (que tiene que dejar cerrado el camino genérico a este estado).
> Estimación del tablero: 5 puntos, prioridad **alta**, labels `frontend`, `backend`, `seguridad`,
> `diagnostico`.

---

## 1. Dónde encaja

Es la **primera aprobación del proyecto**: una acción que cambia el estado de un registro, exige un
permiso propio, se audita y **habilita el paso siguiente del negocio** (la cotización del #60). El #62
(aprobar cotización) y el #65 (generar orden) siguen el mismo patrón, así que lo que se decida acá se
repite.

Tiene label `seguridad` por algo: su criterio 1 es de autorización.

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Botón sólo con el permiso, y **403 en la API** | Por construir; **el permiso ya existe** (§2.a) |
| 2 — Confirmar con `'¿Desea aprobar este diagnóstico?'` | Por construir; patrón conocido |
| 3 — Sólo desde `'Finalizado'`: `'Solo se puede aprobar un diagnóstico finalizado.'` | Por construir; regla de estado |
| 4 — Estado `'Aprobado'`, **usuario, fecha y hora**, bitácora y literal | **Las columnas no existen** (§2.b) |
| 5 — `'No se pudo aprobar el diagnóstico, intente nuevamente.'` manteniendo el estado | Por construir |
| 6 — `sp_Diagnosticos_Aprobar` | Por construir |
| 7 — Diseño | Por construir |

### a) El permiso existe, y es la mitad del tiquete

`diagnosticos/aprobar` **ya está en el catálogo** (#22) — es uno de los pocos permisos "de acción" que
el catálogo tiene, junto con `citas/cancelar`, `ordenes/aprobar`, `ordenes/cerrar`, `facturas/anular` y
`pagos/registrar`. O sea que el criterio 1 no necesita tocar la semilla, sólo usarlo:
`@RequierePermiso('diagnosticos/aprobar')`.

Y las **dos mitades**: esconder el botón (`usePermisos('diagnosticos').tiene('diagnosticos/aprobar')`) y
que la API rechace con 403. El criterio lo pide explícito, y el guard del #25 ya lo audita solo.

Nota para los roles: el #35 sembró siete roles con sus permisos. **Hay que revisar quién tiene
`diagnosticos/aprobar`** — probablemente Supervisor y Administrador. Si ninguno de los roles operativos
lo tiene, la aprobación no se puede probar sin tocar los permisos de un rol.

### b) El criterio 4 pide guardar lo que la tabla no tiene

`Diagnosticos` no tiene `UsuarioApruebaID` ni `FechaAprobacion` — lo mismo que descubrió el #56 con los
cambios de estado. `Cotizacion` **sí** tiene `UsuarioResuelveID` y `FechaResolucion`, así que el esquema
lo previó para una y no para la otra.

El propio criterio da la salida: pide **registrar el evento en la bitácora** (AUD-01). Así que el
"usuario, fecha y hora" vive ahí: `Bitacoras` guarda `UsuarioID`, `FechaHora`, `DireccionIP`, `Accion` y
`Descripcion`, con `RegistroAfectadoID` para apuntar al diagnóstico. Es exactamente el patrón del #29 con
el restablecimiento.

Y acá hay una decisión que el #29 ya enfrentó: **¿ese registro es best-effort o obligatorio?** Si el
"quién aprobó" sólo existe en la bitácora, **es obligatorio**: perderlo deja un diagnóstico aprobado sin
responsable. O sea `registrarObligatorio` y **en la misma transacción** que el cambio de estado — el
patrón que el #29 dejó en `actualizarContraseniaAuditada`.

### c) La regla de estado y el camino único

El criterio 3 exige que sólo se apruebe desde `Finalizado`. Y para que este tiquete **sea** el único
camino a `Aprobado`, el #56 tiene que cerrar su endpoint genérico (está anotado allá). Si los dos existen,
la confirmación, el permiso y la auditoría se evaden con un `PATCH`.

Vale verificarlo como parte de este tiquete: **intentar llegar a `Aprobado` por el endpoint de estado y
comprobar que se rechaza**.

### d) Lo que habilita

Aprobar es lo que permite cotizar (#60), y el #58 lo bloquea al rechazar. O sea que **el estado del
diagnóstico es la precondición del módulo siguiente**: conviene que `sp_Cotizacion_*` lo valide del lado
del servidor, no que la pantalla lo suponga.

---

## 3. Criterios de aceptación

1. Cuando el usuario tiene el permiso 'Aprobar diagnósticos', el sistema debe mostrar el botón
   'Aprobar'; en caso contrario no debe mostrarlo y la API debe rechazar la operación con 403 (DIA-06,
   RF-030).
2. Cuando presiona 'Aprobar', el sistema debe pedir confirmación con
   `'¿Desea aprobar este diagnóstico?'` antes de continuar.
3. Cuando el diagnóstico no está en estado `'Finalizado'`, el sistema no debe permitir aprobarlo: debe
   mostrar `'Solo se puede aprobar un diagnóstico finalizado.'`
4. Cuando se aprueba, el sistema debe cambiar el estado a `'Aprobado'`, guardar el usuario, la fecha y
   la hora de la aprobación, registrar el evento en la bitácora y mostrar
   `'Diagnóstico aprobado correctamente.'` (RF-029, AUD-01).
5. Si la aprobación falla, el sistema debe mostrar
   `'No se pudo aprobar el diagnóstico, intente nuevamente.'` y mantener el estado original.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Diagnosticos_Aprobar`—, versionados en
   `sql/procedimientos/diagnosticos.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Diagnosticos_Aprobar @DiagnosticoID, @UsuarioID`**: valida el estado `Finalizado` (§2.c), cambia
  a `Aprobado` y devuelve el diagnóstico. Con `THROW` propio para el literal del criterio 3.
- **La auditoría obligatoria en la misma transacción** (§2.b), con el molde de
  `actualizarContraseniaAuditada` (#29).
- **`POST /diagnosticos/:id/aprobar`** con `@RequierePermiso('diagnosticos/aprobar')` — endpoint propio,
  no un `PATCH` de estado, para que el permiso y la auditoría no se puedan evitar.
- **Front**: botón condicionado al permiso, `confirmDialog` con el literal, y el estado actualizado en la
  lista sin recargar.
- **Revisar los roles** de §2.a.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

# quién tiene el permiso (§2.a)
Q "SELECT r.Nombre FROM Roles r JOIN PermisosXRoles pr ON pr.RolID=r.RolID
   JOIN Permisos p ON p.PermisoID=pr.PermisoID WHERE p.Nombre='diagnosticos/aprobar'"

# criterio 3: aprobar uno que no está Finalizado
curl -s -b $C -X POST $A/diagnosticos/<pendiente>/aprobar

# criterio 4: aprobar uno Finalizado
curl -s -b $C -X PATCH $A/diagnosticos/<id>/estado -H 'Content-Type: application/json' -d '{"estado":"Finalizado"}'
curl -s -b $C -X POST $A/diagnosticos/<id>/aprobar
Q "SELECT d.DiagnosticoID, e.Nombre FROM Diagnosticos d JOIN EstadosDiagnosticos e ON e.EstadoDiagnosticoID=d.EstadoDiagnosticoID WHERE d.DiagnosticoID=<id>"
Q "SELECT TOP 3 UsuarioID, Accion, RegistroAfectadoID, Descripcion, FechaHora FROM Bitacoras ORDER BY BitacoraID DESC"

# criterio 1: con un usuario sin el permiso
curl -s -b /tmp/sinpermiso.txt -o /dev/null -w "sin permiso: %{http_code}\n" -X POST $A/diagnosticos/<id>/aprobar

# §2.c: el camino genérico no puede llegar a Aprobado
curl -s -b $C -X PATCH $A/diagnosticos/<otro>/estado -H 'Content-Type: application/json' -d '{"estado":"Aprobado"}'

# criterio 5: con la bitácora rota, la aprobación NO debe quedar a medias
Q "EXEC sp_rename 'dbo.sp_Bitacoras_Insertar','sp_Bitacoras_Insertar_off'"
curl -s -b $C -X POST $A/diagnosticos/<otro finalizado>/aprobar
Q "EXEC sp_rename 'dbo.sp_Bitacoras_Insertar_off','sp_Bitacoras_Insertar'"
Q "SELECT e.Nombre FROM Diagnosticos d JOIN EstadosDiagnosticos e ON e.EstadoDiagnosticoID=d.EstadoDiagnosticoID WHERE d.DiagnosticoID=<otro>"
```

Checklist antes de pedir revisión:

- [x] Con el permiso: el botón aparece y la aprobación funciona — `POST /diagnosticos/:id/aprobar` desde
      `Finalizado`: 200 con `estado: 'Aprobado'`
- [x] Sin el permiso: el botón **no** aparece y el endpoint responde **403** (auditado por el guard) —
      `qa_mecanico` y `qa_operador`: **403** los dos. El botón se esconde con `puedeAprobar`
- [~] Confirmación con el literal exacto; cancelar no aprueba — el `confirmDialog` lleva el literal y
      todo el trabajo dentro de `accept`. **No se ejercitó en el navegador**
- [x] Aprobar uno que no está Finalizado → `'Solo se puede aprobar un diagnóstico finalizado.'` — desde
      `Pendiente`, `En revisión`, `Rechazado por el cliente` y **desde `Aprobado`** (aprobar dos veces):
      409 con el literal exacto en los cuatro
- [x] Aprobado correctamente → estado `Aprobado`, bitácora con **usuario, fecha e IP**, y el literal —
      `'Aprobación de diagnóstico | Diagnóstico de REC-2026-0001 aprobado. Costo estimado: 88000. |
      usuario=1 | ip=::1'`
- [x] **El endpoint genérico de estado no puede llegar a `Aprobado`** — 409 `'La aprobación del
      diagnóstico tiene su propio proceso: use la acción de aprobar.'` Es lo que hace que este tiquete
      sea el único camino, y por lo tanto que la confirmación, el permiso y la auditoría no se puedan
      evadir. **El #56 lo dejó cerrado a propósito**
- [~] Con la bitácora caída, **la aprobación no queda a medias** (transacción, §2.b) — el `UPDATE` y el
      `INSERT` de la bitácora van en **la misma transacción** (`dataSource.transaction` +
      `registrarObligatorio(evento, manager)`), que es el patrón que el #29 dejó en
      `actualizarContraseniaAuditada`. **No se provocó un fallo de la bitácora** para verlo
- [x] Un diagnóstico aprobado ya no se puede modificar (#56) — verificado en el #56: 409 `'No se puede
      modificar un diagnóstico aprobado o rechazado.'` por los dos caminos
- [x] Queda escrito **dónde** vive el "quién aprobó" (§2.b) — en `Bitacoras`, y por qué: `Diagnosticos`
      no tiene `UsuarioApruebaID` ni `FechaAprobacion`, mientras `Cotizacion` sí tiene sus equivalentes.
      Escrito en el procedimiento, en los mensajes, en el servicio y en `DUDAS` §57.a. Y **se puede
      consultar** desde `GET /diagnosticos/:id/historial`, que el #56 agregó
- [x] Algún rol operativo tiene el permiso, o queda anotado que sólo Administrador aprueba — **medido**:
      lo tienen `Administrador` y `Supervisor`. No hubo que tocar la semilla de roles: es lo que el #35
      ya había repartido, y tiene sentido —aprobar un diagnóstico es una decisión de supervisión—
- [~] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios — `diagnosticosLocal.aprobar`
      replica la regla del criterio 3 con el literal exacto y registra el evento. **Lo que no puede
      replicar es la atomicidad**: en memoria no hay transacción que emular. 76 tablas, tsc y lint
      limpios

---

## 6. Trampas

1. **Es la primera aprobación del proyecto**: el patrón se repite en el #62 y el #65.
2. **Endpoint propio, no `PATCH` de estado**: si no, el permiso y la auditoría se evitan.
3. **El #56 tiene que cerrar el camino genérico** a `Aprobado`. Verificarlo acá.
4. **`Diagnosticos` no tiene columnas de aprobación**: la bitácora es la fuente, y por eso **es
   obligatoria y transaccional**, no best-effort.
5. **Revisar qué rol tiene `diagnosticos/aprobar`** antes de probar.
6. **Aprobar habilita cotizar** (#60): esa precondición se valida en el servidor allá.
7. **Los procedimientos se aplican a mano.**
8. **En el PR usar `Closes #57`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos y prioridad alta correctas: es poco código con tres reglas que se cruzan (permiso, estado,
auditoría) y **es el molde de las otras dos aprobaciones del sistema**. Conviene hacerlo bien y dejarlo
documentado como patrón.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/57-aprobar-diagnostico
# ... trabajo
git add -A && git commit -m "feat(api): aprobacion de diagnosticos con permiso y auditoria (#57)"
git push -u origin feat/57-aprobar-diagnostico
```
