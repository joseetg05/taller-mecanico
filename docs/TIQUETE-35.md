# Arranque — #35 Registrar rol

> Documento de acción para el tiquete
> [#35 [ROL-01] Registrar rol](https://github.com/joseetg05/taller-mecanico/issues/35).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md`, `docs/plantilla-tiquetes.md` y `docs/TIQUETE-32.md`
> —que es este mismo tiquete pero para usuarios, y sirve de plantilla.
> Estimación del tablero: 3 puntos, prioridad alta, labels `frontend`, `backend`, `roles`.

---

## 1. Dónde encaja

```
#22 #23   catálogo de permisos y asignación a roles     ← mergeados
#32 #33 #34   el mismo trío para usuarios (USR-01/02/03/05)
  ↓
#35 Registrar rol (ROL-01)            ← este
#36 Modificar y activar/desactivar rol (ROL-02/03)
#37 Consultar roles y sus permisos (ROL-05)
```

Los tres de roles son el **espejo** de los tres de usuarios, y conviene tratarlos igual: el alta
de roles existe y funciona desde la #23, así que esto es **ajuste de literales**… salvo un criterio
que no es ajuste ninguno: **los siete roles de la semilla** (§2.b).

---

## 2. Punto de partida: qué ya está hecho

| Criterio | Estado |
|---|---|
| 1 — Pedir nombre, descripción, estado y permisos del catálogo | **Hecho** desde la #23: el diálogo marca casillas sobre el catálogo real, agrupadas por módulo |
| 2 — `'Debe ingresar el nombre del rol.'` | **FALTA el literal.** Hoy el front dice `'El nombre es obligatorio.'` y el SP lanza `'Debe completar los campos obligatorios.'` (50101) |
| 3 — `'Ya existe un rol con ese nombre.'`, sin distinguir mayúsculas | **Hecho.** `sp_Roles_Insertar` compara con `LOWER(...)` y el 50102 se traduce a ese literal exacto |
| 4 — `POST /api/roles` y `'Rol guardado correctamente.'` | **A medias.** El endpoint y la persistencia están; el toast dice `'Rol creado'` con el nombre como detalle |
| 5 — Siete roles como mínimo al desplegar | **FALTA, y es el trabajo real** (§2.b) |
| 6 — `sp_Roles_Insertar` | **Hecho** desde la #23 |
| 7 — Diseño (PrimeReact) | Ya construido |

### a) Lo que ya resuelve la #23

El alta de un rol no es sólo insertar una fila: hay que escribir `PermisosXRoles`. Eso ya está y
conviene no tocarlo:

- **`sp_Roles_Insertar`** crea el rol y asigna sus permisos en una transacción, valida el nombre
  repetido (50102), los campos obligatorios (50101), que la lista de permisos no venga vacía
  (50105) y que todas las claves existan en el catálogo y estén activas (50106).
- **`sp_PermisosXRoles_Asignar`** reemplaza el conjunto completo de permisos, con el mismo patrón
  que `sp_RolesXUsuarios_Asignar`.
- El diálogo ya valida en el cliente: nombre, descripción y al menos un permiso, más la protección
  de la #23 —no dejarse sin las claves de administración al editar el rol propio—.

### b) Los siete roles de la semilla

Hoy la base tiene **dos** roles:

```
RolID  Nombre         permisos  usuarios
1      Administrador  43        2
2      Operador       2         0
```

Y la semilla (`apps/api/src/config/semilla.service.ts`) crea exactamente esos dos. El criterio 5
pide, como mínimo: **Administrador, Recepcionista, Mecánico, Encargado de inventario, Vendedor,
Cajero y Supervisor o Gerente** (RF-013). Faltan cinco, y `Operador` no está en la lista.

Tres decisiones que hay que tomar antes de escribir una línea:

1. **Qué permisos lleva cada rol.** El criterio pide que los roles existan, no dice con qué. Pero
   un rol sin permisos no sirve para nada —y ojo: `sp_Roles_Insertar` **rechaza** la lista vacía
   (50105), así que hay que decidir sí o sí. El catálogo de la #22 tiene 43 claves con formato
   `modulo/accion`, así que se puede repartir por módulo con criterio: `Recepcionista` → citas y
   clientes; `Mecánico` → diagnósticos y órdenes; `Encargado de inventario` → inventario y compras;
   `Vendedor` → ventas y cotizaciones; `Cajero` → pagos y facturas; `Supervisor` → consultar casi
   todo más reportes. Lo importante es que quede **escrito en el PR** por qué cada uno tiene lo que
   tiene, porque es una decisión de negocio que nadie más va a poder deducir del código.
2. **Qué pasa con `Operador`.** No está en la lista del criterio. No tiene usuarios asignados, así
   que se puede quitar; pero es el rol con el que se probó media Fase 1. Lo prudente es **dejarlo**
   y sumar los que faltan: el criterio dice "como mínimo".
3. **Cómo se siembra sin pisar nada.** Hoy la semilla sólo corre **si la tabla `Roles` está
   vacía** — es la salvaguarda para no tocar los datos de la otra persona—, así que agregar roles
   al arreglo **no los crea en una base que ya tiene datos**. Hay que sembrar por **nombre
   faltante**: para cada rol de la lista, crearlo sólo si no existe uno con ese nombre, sin
   modificar los permisos de los que ya están. Si no, el criterio 5 se cumple en una base nueva y
   no en la que estamos usando.

### c) Los dos literales

- **Criterio 2**: el front dice `'El nombre es obligatorio.'` y el criterio pide
  `'Debe ingresar el nombre del rol.'` Alcanza con cambiar el texto del error de campo — acá **no**
  hace falta el resumen arriba del diálogo que se hizo en la #32, porque el criterio nombra un
  campo puntual y no "los obligatorios".
- **Criterio 4**: el toast pasa a `'Rol guardado correctamente.'` Ojo con la edición: el mismo
  diálogo sirve para las dos operaciones y el criterio habla del alta. El literal dice "guardado",
  que sirve para ambas, pero la #36 no pide cambiar el de edición: lo más simple es usar el literal
  para el alta y dejar `'Rol actualizado'` como está, igual que se hizo en usuarios.

### Piezas que ya existen y conviene reutilizar

- **`data/usuarios.ts`** y **`modules/usuarios/mensajes.ts`** (#32/#33): el patrón de literales
  centralizados. Este tiquete estrena los equivalentes de roles —`data/roles.ts` y
  `modules/roles/mensajes.ts`—, y conviene crearlos ya, porque la #36 y la #37 suman más textos.
- **`detalleDelFallo`** de la pantalla de usuarios: el criterio 4 no pide mensaje de fallo, pero la
  #37 sí (`'No se pudieron cargar los roles…'`), así que vale mirar cómo quedó allá antes de
  inventar otra forma.
- **El catálogo de permisos** ya se lee con tolerancia al 403 (#32): si falta
  `permisos/consultar`, la pantalla avisa y no se cae.

---

## 3. Criterios de aceptación

1. Cuando el Administrador abre el diálogo de alta, el sistema debe pedir nombre, descripción,
   estado y la selección de permisos del catálogo (ROL-01, RF-011).
2. Cuando intenta guardar sin nombre, el sistema debe mostrar `'Debe ingresar el nombre del rol.'`
   y no guardar.
3. Cuando el nombre de rol ya existe, sin distinguir mayúsculas, el sistema debe mostrar
   `'Ya existe un rol con ese nombre.'` y no guardar.
4. Cuando guarda correctamente, el sistema debe persistir el rol y sus permisos mediante
   `POST /api/roles` y mostrar `'Rol guardado correctamente.'`
5. Cuando se despliega el sistema, deben existir como mínimo los roles Administrador,
   Recepcionista, Mecánico, Encargado de inventario, Vendedor, Cajero y Supervisor o Gerente
   (RF-013).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Roles_Insertar`—, versionados en
   `sql/procedimientos/roles.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact)
   actual.

---

## 4. Lo que hay que construir

### a) La semilla de roles (criterio 5)

En `apps/api/src/config/semilla.service.ts`, con las tres decisiones de §2.b resueltas:

- la lista de los siete nombres, cada uno con sus claves de permiso;
- creación **por nombre faltante**, no "sólo si la tabla está vacía";
- **por `sp_Roles_Insertar`**, no por el ORM (criterio 6 y regla del proyecto). Ojo: ese
  procedimiento rechaza la lista de permisos vacía, así que cada rol nuevo necesita las suyas.

Y una salvaguarda que conviene mantener: la semilla **no toca** los roles que ya existen. Cambiarle
los permisos a `Administrador` en un arranque sería exactamente el tipo de sorpresa que la
salvaguarda actual evita.

### b) Los dos literales

Ver §2.c. Van a `apps/web/data/roles.ts` y —el que redacta la API— a
`apps/api/src/modules/roles/mensajes.ts`, con el mismo criterio que la #32: los textos que piden
los criterios no viven sueltos en el JSX.

### c) El modo mock

`services/local/rolesLocal.ts` valida el nombre repetido (hay que alinear el literal si difiere) y
la semilla del mock (`services/local/almacen.ts`) tiene los mismos dos roles que la API. Para que
el criterio 5 se pueda ver sin base, **la semilla del mock también necesita los siete**.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api
C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

curl -s -c $C -o /dev/null -X POST $A/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"admin","contrasenia":"admin123"}'

# criterio 5: los siete, con sus permisos, después de reiniciar la API
Q "SELECT r.RolID, r.Nombre, r.Estado,
          (SELECT COUNT(*) FROM PermisosXRoles WHERE RolID = r.RolID) AS permisos
   FROM Roles r ORDER BY r.RolID"

# criterio 4: alta válida
curl -s -b $C -X POST $A/roles -H 'Content-Type: application/json' \
  -d '{"nombre":"QA 35","descripcion":"prueba","permisos":["usuarios/consultar"],"activo":true}'

# criterio 3: repetido, con otra capitalización
curl -s -b $C -X POST $A/roles -H 'Content-Type: application/json' \
  -d '{"nombre":"qa 35","descripcion":"otra","permisos":["usuarios/consultar"],"activo":true}'

# criterio 2 y el rol sin permisos
curl -s -b $C -X POST $A/roles -H 'Content-Type: application/json' \
  -d '{"nombre":"","descripcion":"x","permisos":["usuarios/consultar"],"activo":true}'
curl -s -b $C -X POST $A/roles -H 'Content-Type: application/json' \
  -d '{"nombre":"QA vacío","descripcion":"x","permisos":[],"activo":true}'
```

Checklist antes de pedir revisión:

- [ ] Tras reiniciar la API existen **al menos los siete roles** del criterio 5, cada uno con
      permisos
- [ ] Un segundo arranque **no duplica** ni modifica los roles existentes (probarlo dos veces)
- [ ] `Administrador` conserva sus 43 permisos y sus usuarios asignados
- [ ] Guardar sin nombre → `'Debe ingresar el nombre del rol.'`, y no se guarda
- [ ] Nombre repetido con otra capitalización → `'Ya existe un rol con ese nombre.'`
- [ ] Alta válida → `'Rol guardado correctamente.'` y el rol aparece en la grilla con sus permisos
- [ ] Un rol sin permisos se rechaza (front y API)
- [ ] Sin `roles/registrar`: el botón no aparece y el `POST` responde 403
- [ ] El login sigue funcionando y los permisos del usuario no cambiaron (la semilla no pisó nada)
- [ ] Modo mock sin `NEXT_PUBLIC_API_URL`: los siete roles y los mismos mensajes
- [ ] `sys.dm_exec_procedure_stats` muestra `sp_Roles_Insertar`
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps

---

## 6. Trampas

1. **La semilla actual sólo corre si `Roles` está vacía.** Agregar nombres al arreglo no alcanza:
   en la base que estamos usando no se crearía ninguno. Sembrar por nombre faltante.
2. **La semilla no puede pisar lo que ya existe.** Cambiarle los permisos a `Administrador` en un
   arranque rompería accesos sin que nadie lo pida.
3. **`sp_Roles_Insertar` rechaza la lista de permisos vacía** (50105): cada rol de la semilla
   necesita sus claves decididas.
4. **Los permisos de cada rol son una decisión de negocio.** Que quede escrita en el PR: del código
   no se deduce por qué el Cajero tiene lo que tiene.
5. **`Operador` no está en la lista del criterio** pero es con el que se probó media Fase 1. El
   criterio dice "como mínimo": conviene dejarlo.
6. **El literal del criterio 4 es del alta.** La edición conserva el suyo, como en usuarios.
7. **El mock también necesita los siete**, o el criterio 5 no se puede ver sin base (trampa 4 del
   contexto).
8. **Los procedimientos se aplican a mano** si se los toca.
9. **No corras `npm run build` con el dev server levantado**: rompe `.next`. Si el front devuelve
   500 con `app-paths-manifest.json` corrupto:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
10. **Cuidado con el puerto 3001.** Si Next arranca con el 3000 ocupado se corre al 3001 y le roba
    el puerto a la API; el síntoma es que `curl /api/health` devuelve HTML en vez de JSON.
11. **En el PR usar `Closes #35`**, en inglés. En commits y PRs no se menciona la herramienta de IA.

---

## 7. Alcance sugerido

Los literales son media hora. Los 3 puntos están en la semilla: **decidir qué puede hacer cada uno
de los siete roles** es el trabajo, y es una decisión que conviene consultar antes de inventarla.

Y un aviso de coordinación, importante: **la #36 y la #37 tocan los mismos tres archivos que este
tiquete** (`sql/procedimientos/roles.sql`, `roles.service.ts`, `app/(main)/roles/page.tsx`). Igual
que pasó con la #33 y la #34 en usuarios, conviene **mergear en orden** —#35, después #36, después
#37— y rebasar cada uno sobre `main` antes de seguir. Si se trabajan en paralelo, el segundo y el
tercero van a tener conflictos en los mismos lugares.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/35-registrar-rol
# ... trabajo
git add -A && git commit -m "feat(api): sembrar los roles del enunciado y mensajes del alta de rol (#35)"
git push -u origin feat/35-registrar-rol
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
