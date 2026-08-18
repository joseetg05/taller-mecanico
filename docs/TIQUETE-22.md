# Arranque — #22 Catálogo de permisos

> Documento de acción para el tiquete
> [#22 [PER-01/02/03] Catálogo de permisos con 30 permisos semilla](https://github.com/joseetg05/taller-mecanico/issues/22).
> Leer antes: `docs/CONTEXTO-DESARROLLO.md` (estado general y convenciones)
> y `docs/plantilla-tiquetes.md` (patrón de procedimientos almacenados).

---

## 1. Por qué este tiquete primero

Es el primero de la cadena que reemplaza el modelo de permisos actual, que **no cumple el
enunciado**: hoy el rol guarda un campo de texto `pantallas` con un CSV, y RF-014 exige una
tabla de permisos con mínimo 30 registros.

```
#22  Catálogo de permisos          ← este
  ↓
#23  Asignar permisos a rol        (PermisosXRoles, reescribe data/pantallas.ts)
  ↓
#24  Roles N:M por usuario         (RolesXUsuarios)
  ↓
#25  Guard de autorización en la API
```

Sin #22 los tres siguientes no tienen contra qué trabajar.

---

## 2. Punto de partida real

**Hay trabajo empezado sin commitear** en el árbol de trabajo. No arranques de cero: revisá y
completá lo que está.

| Archivo | Estado |
|---|---|
| `apps/api/src/modules/permisos/permiso.entity.ts` | **Hecho.** Mapea a `Permisos` con `PermisoID`, `Nombre`, `Descripcion`, `Modulo`, `Estado` — coincide con el schema |
| `apps/api/src/config/catalogo-permisos.ts` | **Hecho.** 44 permisos definidos (el mínimo son 30) |
| `apps/api/src/modules/permisos/permisos.controller.ts` | **Hecho.** CRUD completo: `GET`, `GET :id`, `POST`, `PATCH :id`, `DELETE :id` |
| `apps/api/src/modules/permisos/permisos.service.ts` | **A revisar.** Usa `Repository` de TypeORM: hay que pasarlo a procedimientos almacenados (ver punto 4) |
| `apps/api/src/modules/permisos/dto/` | **Hecho** |
| `PermisosModule` en `app.module.ts` | **FALTA.** No está registrado, así que la API todavía no expone `/api/permisos` |
| `sql/procedimientos/permisos.sql` | **FALTA.** Ni siquiera existe la carpeta |
| Siembra de los 44 permisos | **FALTA.** `semilla.service.ts` no referencia `CATALOGO_PERMISOS` |
| Pantalla `/permisos` en el front | **FALTA** |

Además, en este mismo branch va un **fix de una línea ya aplicado** (sin commitear):
`synchronize` quedó fijo en `false` y se eliminó la variable `DB_SYNCHRONIZE`, para que nadie
pueda alterarle las tablas a la base compartida. Está alineado en `.env.example`,
`apps/api/README.md` y `docs/CONTEXTO-DESARROLLO.md`.

---

## 3. Criterios de aceptación

Los del issue, textuales:

1. Cuando el Administrador abre `/permisos`, el sistema debe listar los permisos con nombre,
   descripción, módulo y estado, con búsqueda, ordenamiento y paginación (PER-03, RF-078).
2. Cuando registra o modifica un permiso, el sistema debe pedir nombre, descripción y módulo, y
   persistirlo en la tabla `Permisos` mediante `POST /api/permisos` o `PATCH /api/permisos/:id`
   (PER-01, PER-02).
3. Cuando intenta guardar sin nombre o sin módulo, el sistema debe mostrar
   `'Debe completar los campos obligatorios.'` y no guardar; si el nombre ya existe debe mostrar
   `'Ya existe un permiso con ese nombre.'`
4. Cuando se despliega el sistema por primera vez, la semilla debe incluir al menos 30 permisos
   que cubran como mínimo: consultar, registrar, modificar, eliminar o desactivar, aprobar
   diagnósticos, aprobar órdenes de trabajo, registrar pagos, aplicar descuentos, anular ventas
   o facturas, consultar reportes y administrar usuarios, roles y permisos (RF-014, RNF-015).
5. Cuando un permiso está asignado a algún rol, el sistema no debe permitir eliminarlo: debe
   mostrar `'No se puede eliminar: el permiso está asignado a uno o más roles.'` y ofrecer
   desactivarlo (RF-077).
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Permisos_Insertar`, `sp_Permisos_Actualizar`,
   `sp_Permisos_Eliminar`, `sp_Permisos_Listar`—, versionados en `sql/procedimientos/permisos.sql`;
   el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact).

---

## 4. Lo que falta, en orden

### a) Los procedimientos almacenados

Crear `sql/procedimientos/permisos.sql` con cuatro procedimientos:

```sql
sp_Permisos_Insertar    @Nombre, @Descripcion, @Modulo
sp_Permisos_Actualizar  @PermisoID, @Nombre, @Descripcion, @Modulo, @Estado
sp_Permisos_Eliminar    @PermisoID
sp_Permisos_Listar      @Busqueda = NULL, @Pagina = 1, @TamanioPagina = 10, @Orden = NULL
```

Reglas que vienen de la convención:

- **Nada de SQL dinámico por concatenación.** Si el listado necesita orden variable, se resuelve
  con `CASE` sobre columnas conocidas (#39).
- **`sp_Permisos_Listar` pagina en la base**, no en memoria (#135).
- `sp_Permisos_Insertar` valida el nombre duplicado y devuelve un error de negocio claro; la
  unicidad por índice es responsabilidad de #17, que hace la otra persona.
- `sp_Permisos_Eliminar` rechaza el borrado si el permiso está en `PermisosXRoles`, devolviendo
  la cantidad de roles que lo usan para armar el mensaje del criterio 5.

### b) Adaptar el servicio

`permisos.service.ts` hoy usa `Repository`. Las escrituras y el listado deben pasar a
`dataSource.query('EXEC sp_...', [...])` con parámetros, nunca interpolando valores.
El repositorio puede quedarse para lecturas puntuales de apoyo.

### c) Registrar el módulo

`PermisosModule` no está en `app.module.ts`. Sin eso `/api/permisos` no existe.

### d) Sembrar los 44 permisos

`semilla.service.ts` ya crea empleado, usuario y roles. Falta que inserte `CATALOGO_PERMISOS`
si la tabla `Permisos` está vacía. Sembrar **antes** que los roles, porque #23 va a necesitar
asignarles permisos.

### e) La pantalla

`apps/web/app/(main)/permisos/page.tsx`, siguiendo el patrón ya usado en usuarios y roles:
una sola pantalla con la grilla y el alta/edición en diálogo. Sumar:

- `services/contratos.ts` → interfaz `PermisosService`
- `services/api/permisosApi.ts` y `services/local/permisosLocal.ts`
- `services/index.ts` → exportar `permisosService`
- `layout/AppMenu.tsx` → entrada del módulo

---

## 5. Cómo verificar

```bash
# base limpia con el schema oficial, igual que lo hace la otra persona
npm run db:up
docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
  -P 'Taller_2026!' -C -Q "CREATE DATABASE taller_mecanico"
# aplicar sql/01_TallerMecanico_Schema.sql y después sql/procedimientos/permisos.sql

npm run api:dev     # debe sembrar los 44 permisos y exponer /api/permisos
npm run dev         # la pantalla /permisos
```

Checklist antes de pedir revisión:

- [ ] `GET /api/permisos` devuelve los 44 sembrados, con búsqueda y paginación
- [ ] `POST` con nombre repetido responde `409` con el mensaje del criterio 3
- [ ] `DELETE` de un permiso asignado a un rol responde `400` con el mensaje del criterio 5
- [ ] En SQL Server, `SELECT COUNT(*) FROM sys.procedures` muestra los 4 procedimientos
- [ ] La huella del schema no cambió: `sys.tables` sigue en **76**
- [ ] `npx tsc --noEmit` y `npm run lint` limpios en `apps/web` y `apps/api`
- [ ] El modo mock sigue funcionando sin `NEXT_PUBLIC_API_URL`

---

## 6. Trampas

1. **No corras `npm run build` con el dev server levantado.** Rompe `.next` y deja workers
   huérfanos que provocan un bucle de recargas. Receta:
   `pkill -f "next dev"; rm -rf apps/web/.next; npm run dev`.
2. **No esparzas la entidad en el payload.** `{...permiso}` arrastra el `id` y el `whitelist`
   del `ValidationPipe` responde `400 property id should not exist`. Armá el objeto campo por
   campo.
3. **El mock es más permisivo que la API.** Probá en el modo que vas a entregar.
4. **No toques `sql/01_TallerMecanico_Schema.sql`.** Es de la otra persona. Los procedimientos
   van en archivos aparte dentro de `sql/procedimientos/`.
5. **Ojo con el orden de la semilla**: los permisos van antes que los roles.

---

## 7. Flujo

```bash
git checkout -b feat/22-catalogo-permisos
# ... trabajo (incluye el fix de synchronize ya aplicado)
git add -A && git commit -m "feat(api): catalogo de permisos con SPs y semilla (#22)"
git push -u origin feat/22-catalogo-permisos
```

Después: pedir revisión → PR → la persona dueña del repo mergea.
En commits y PRs **no se menciona la herramienta de IA**.
