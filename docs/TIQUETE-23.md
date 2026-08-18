# Arranque — #23 Asignar permisos a rol

> Documento de acción para el tiquete
> [#23 [ROL-04] Asignar permisos a rol y migrar el campo pantallas](https://github.com/joseetg05/taller-mecanico/issues/23).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md` y `docs/plantilla-tiquetes.md`.

---

## 1. Dónde encaja

```
#22  Catálogo de permisos          hecho (PR #149)
  ↓
#23  Asignar permisos a rol        ← este
  ↓
#24  Roles N:M por usuario         (RolesXUsuarios)
  ↓
#25  Guard de autorización en la API
```

Este es el tiquete que **cierra la deuda con RF-014**. Es también el más invasivo de la cadena:
reescribe el modelo de permisos del frontend, que hoy tienen tocado seis archivos.

---

## 2. Punto de partida real

#22 dejó un **puente** que conviene entender antes de tocar nada, porque cambia qué falta:

- La tabla `PermisosXRoles` **ya se está escribiendo**. `roles.service.ts` recibe el CSV
  `pantallas`, resuelve los nombres contra la tabla `Permisos` y guarda la relación.
- El campo `pantallas` **ya no es una columna**: la API lo arma como CSV de los nombres de los
  permisos asignados. `Roles` en el schema sólo tiene `RolID`, `Nombre`, `Descripcion`, `Estado`.
- Las claves ya usan los nombres reales del catálogo: `usuarios/consultar`, `usuarios/modificar`.

O sea: la persistencia está encaminada. Lo que falta es el **modelo de permisos del front** y los
**procedimientos almacenados**.

### El problema concreto a resolver

El front sigue pensando en **tres niveles por módulo** (`Sin acceso` / `Solo lectura` / `Edición`),
que se traducen a sólo dos permisos: `modulo/consultar` y `modulo/modificar`.

Pero el catálogo tiene **43 permisos en 15 módulos**, con acciones que ese modelo no puede
expresar:

```
citas/cancelar            diagnosticos/aprobar        ordenes/aprobar
ventas/aplicar-descuento  ventas/anular               pagos/registrar
inventario/ajustar        reportes/consultar          ...
```

**Hoy es imposible asignarle a un rol cualquiera de esos permisos desde la interfaz.** Eso es lo
que pide el criterio 1: casillas sobre el catálogo real, no un selector de tres niveles.

Otro detalle: el front declara sólo 4 módulos en `data/pantallas.ts` (`inicio`, `usuarios`,
`roles`, `permisos`), los que tienen pantalla. El diálogo de roles no puede depender de esa lista:
tiene que agrupar por los **15 módulos que vengan del catálogo**.

### Estado de los archivos

| Archivo | Qué pasa con él |
|---|---|
| `apps/api/src/modules/roles/roles.service.ts` | Escribe `PermisosXRoles` con `roles.save()`. **Hay que pasarlo a SPs** |
| `sql/procedimientos/roles.sql` | **No existe** |
| `apps/web/data/pantallas.ts` | Modelo de 3 niveles. **Se reescribe** |
| `apps/web/hooks/usePermisos.ts` | Deriva de `nivelDeAcceso`. **Se adapta** |
| `apps/web/layout/GuardaDeAcceso.tsx` | Usa `puedeVer(rol.pantallas, modulo)`. **Se adapta** |
| `apps/web/layout/AppMenu.tsx` | Filtra con `puedeVer`. **Se adapta** |
| `apps/web/app/(main)/roles/page.tsx` | `SelectButton` de 3 niveles. **Se reescribe el diálogo** |
| `apps/web/app/(main)/usuarios/page.tsx` y `permisos/page.tsx` | Usan `usePermisos('modulo')`. Deberían seguir funcionando si se mantiene la firma del hook |
| `apps/web/services/local/almacen.ts` | Semilla del mock con niveles. **Se adapta** |

---

## 3. Criterios de aceptación

1. Cuando abre el diálogo de un rol, el sistema debe mostrar el catálogo de permisos agrupado por
   módulo con casillas de selección, marcando los que el rol ya tiene (ROL-04, RF-012).
2. Cuando guarda, el sistema debe persistir la relación en la tabla `PermisosXRoles`, reemplazando
   la implementación actual del campo de texto `pantallas` separado por coma, que no cumple RF-014.
3. Cuando se migra un rol existente, el sistema debe convertir sus valores actuales
   (`modulo/ver`, `modulo/editar`) a los permisos equivalentes del catálogo, sin que ningún rol
   pierda accesos en el proceso.
4. Cuando el rol queda sin ningún permiso seleccionado, el sistema debe mostrar
   `'Debe asignar al menos un permiso al rol.'` y no guardar.
5. Cuando el Administrador intenta quitarle a su propio rol el permiso de administrar roles y
   permisos, el sistema debe mostrar `'No puede quitarle a su propio rol el permiso de administrar
   roles: quedaría sin forma de administrar los accesos.'` y conservar la selección anterior.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_PermisosXRoles_Asignar`,
   `sp_PermisosXRoles_ListarPorRol`—, versionados en `sql/procedimientos/roles.sql`; el ORM no debe
   emitir INSERT, UPDATE ni DELETE directos. El procedimiento debe abrir su propia transacción y
   hacer ROLLBACK completo ante cualquier error.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact).

---

## 4. La decisión a tomar primero

**¿El contrato de la API sigue exponiendo `pantallas` como CSV, o pasa a una lista de permisos?**

El CSV fue el puente de #22. Con casillas sobre 43 permisos, lo natural es una lista explícita:

```ts
// hoy
{ id: 1, nombre: 'Administrador', pantallas: 'inicio/consultar,usuarios/modificar', activo: true }

// propuesta
{ id: 1, nombre: 'Administrador', permisos: ['inicio/consultar', 'usuarios/modificar'], activo: true }
```

Conviene decidirlo antes de escribir código, porque cambia `usePermisos`, `GuardaDeAcceso`,
`AppMenu`, el tipo `Rol` y el mock. Recomendación: **pasar a `permisos: string[]`** y borrar el
CSV, que ya no representa nada en la base. Si se prefiere no tocar el contrato ahora, el CSV
funciona igual, pero queda un formato intermedio sin razón de ser.

---

## 5. Lo que falta, en orden

### a) Los procedimientos almacenados

`sql/procedimientos/roles.sql`:

```sql
sp_PermisosXRoles_Asignar      @RolID, @Permisos  -- reemplaza el conjunto completo
sp_PermisosXRoles_ListarPorRol @RolID
```

- `Asignar` recibe la lista de permisos y **reemplaza** los del rol: borra los que ya no están e
  inserta los nuevos, **todo en una transacción** con `ROLLBACK` (criterio 6).
- Para pasar la lista, usar un **parámetro con valores de tabla** (`TYPE ... AS TABLE`) o un
  `VARCHAR` con `STRING_SPLIT`. Lo segundo es más simple y suficiente acá.
- Validar que cada permiso exista y esté activo; si no, error de negocio claro.
- El rol sin ningún permiso se rechaza en el SP además de en la UI (criterio 4).

### b) Adaptar el servicio de roles

`roles.service.ts` usa `roles.save()` con `rol.permisos = [...]`, que hace que TypeORM emita
`INSERT`/`DELETE` sobre `PermisosXRoles`. Hay que pasar esa parte a
`dataSource.query('EXEC sp_PermisosXRoles_Asignar @0, @1', [...])`.

Ojo: `eliminar()` también limpia `PermisosXRoles` con `save()` para no dejar filas huérfanas.

### c) Reescribir el modelo de permisos del front

`data/pantallas.ts` deja de girar alrededor de `NivelAcceso`. Lo que se necesita:

- **`moduloDeRuta(ruta)`** se conserva: sigue siendo lo que usa la guarda para saber qué módulo
  protege cada ruta.
- **`puedeVer` / `puedeEditar`** pasan a preguntar por permisos concretos:
  `tienePermiso(permisos, 'usuarios/consultar')`. Conviene mantener helpers por módulo para no
  esparcir nombres de permiso por las pantallas.
- **`usePermisos(modulo)`** puede conservar su firma actual (`puedeVer`, `puedeEditar`, `cargando`)
  resolviendo internamente contra `modulo/consultar` y `modulo/modificar`. Así las pantallas de
  usuarios y permisos no se tocan.
- Todo lo de niveles (`NIVELES`, `NivelesPorModulo`, `nivelesACsv`, `nivelesDesdeCsv`,
  `nivelDeAcceso`) se elimina.

### d) El diálogo de roles

Reemplazar el `SelectButton` de tres niveles por el catálogo agrupado por módulo con casillas.
Los permisos vienen de `permisosService.listar()`, no de la lista de `MODULOS` del front.

Con 43 permisos en 15 módulos, considerar un acordeón por módulo con «marcar todo el módulo»,
para que no sea una lista plana interminable.

### e) La protección contra auto-bloqueo (criterio 5)

Hoy es `niveles.roles !== 'edicion'`. Pasa a: si el rol que se está editando es el del usuario
logueado, la selección debe conservar `roles/modificar`. Revisar también `permisos/modificar`,
porque sin él tampoco se puede administrar el catálogo.

### f) La migración del criterio 3

Mapear `modulo/ver` → `modulo/consultar` y `modulo/editar` → `modulo/modificar`.

En la base de desarrollo actual no hay nada que migrar (se recreó y la semilla ya usa los nombres
nuevos), pero el criterio pide el mecanismo. Un script idempotente en
`sql/procedimientos/roles.sql` o un `sql/migraciones/` alcanza. Dejar constancia de que se
verificó que ningún rol pierde accesos.

---

## 6. Cómo verificar

```bash
npm run db:up
# reaplicar sql/01_TallerMecanico_Schema.sql + sql/procedimientos/*.sql
npm run api:dev
npm run dev
```

Checklist antes de pedir revisión:

- [ ] El diálogo de rol muestra los **43 permisos agrupados en 15 módulos**, con los del rol marcados
- [ ] Asignar `citas/cancelar` a un rol y verificarlo en `PermisosXRoles` — es un permiso que antes
      no se podía asignar
- [ ] Guardar un rol sin permisos → `'Debe asignar al menos un permiso al rol.'`
- [ ] Quitarle `roles/modificar` al rol propio → mensaje del criterio 5 y selección conservada
- [ ] `sys.dm_exec_procedure_stats` muestra ejecuciones de `sp_PermisosXRoles_Asignar`
- [ ] Forzar un error a mitad del `Asignar` y comprobar que **no** quedan permisos a medio asignar
- [ ] Un rol con `Solo lectura` sigue viendo el menú y no puede editar (la guarda sigue funcionando)
- [ ] Huella del schema sin cambios: `sys.tables` en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en ambas apps
- [ ] Modo mock funcionando sin `NEXT_PUBLIC_API_URL`

---

## 7. Trampas

1. **Este tiquete rompe seis archivos del front a la vez.** Hacerlo de una sola pasada; dejarlo a
   medias deja el sistema sin guardas coherentes.
2. **No corras `npm run build` con el dev server levantado.** Rompe `.next`.
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
3. **No esparzas la entidad en el payload**: el `whitelist` responde
   `400 property id should not exist`.
4. **El mock tiene su propio espejo del catálogo** (`apps/web/data/catalogo-permisos.ts`). Si
   cambia la forma de los permisos, hay que actualizarlo o el modo mock queda desalineado.
5. **No toques `sql/01_TallerMecanico_Schema.sql`**: es de la otra persona.
6. **Cuidado con el orden de la semilla**: los permisos van antes que los roles.
7. **Los cambios de esquema y de SPs se aplican a mano.** No hay migraciones ni script que los
   corra en orden; si la base queda vieja, la API falla con `synchronize` en `false`.

---

## 8. Flujo

```bash
git checkout main && git pull        # después de mergear el PR #149
git checkout -b feat/23-permisos-por-rol
# ... trabajo
git add -A && git commit -m "feat(web): asignar permisos por rol desde el catalogo (#23)"
git push -u origin feat/23-permisos-por-rol
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
En commits y PRs **no se menciona la herramienta de IA**.
