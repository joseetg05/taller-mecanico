# Arranque — #292 Paginar, filtrar y ordenar los `sp_*_Listar` restantes

> Documento de acción para el tiquete
> [#292 [RF-078/TRV-03]](https://github.com/joseetg05/taller-mecanico/issues/292).
> Leer antes: `sql/procedimientos/permisos.sql` (`sp_Permisos_Listar`, el molde ya establecido) y
> `docs/GUIA-TECNICA.md` §12.2 (por qué el #135 no llegó a estos).
> Estimación del tablero: 13 puntos → **dividir en varios tiquetes**, uno o dos módulos por vez.
> Prioridad baja, labels `backend`, `base-de-datos`.

---

## 1. Dónde encaja

El #135 (TRV-03) aplicó paginación/filtro/orden sólo a los procedimientos de listado **nuevos** de
ese bloque (`sp_Bitacoras_Listar`, `sp_Reportes_TrabajosPorPeriodo`,
`sp_Reportes_FacturasPendientesDePago`) y a los que ya paginaban antes. El resto —los `sp_*_Listar`
de los módulos operativos ya existentes— quedaron sin tocar, documentado como deuda declarada desde
el arranque del bloque #121-#136 (§2.f: "5 puntos no alcanzan para los ~67 listados").

Este documento **mide de nuevo, contra el código actual**, cuáles ya paginan y cuáles no —el número
"~49" del título del issue es una estimación del momento en que se escribió, no un conteo exacto.

---

## 2. Punto de partida

Medido con un barrido de todos los `CREATE PROCEDURE dbo.sp_*_Listar*` en `sql/procedimientos/*.sql`
y si su firma incluye `@Pagina`/`@TamanioPagina`:

```
YA PAGINAN (11):
  sp_Bitacoras_Listar             sp_Compras_Listar            sp_Facturas_ListarEstados
  sp_Garantias_Listar             sp_Productos_ListarBajoMinimo  sp_Notificaciones_Listar
  sp_Notificaciones_ListarPorUsuario  sp_PagosFacturas_Listar    sp_Permisos_Listar
  sp_Proveedores_ListarCompras    sp_Ventas_Listar
  (+ sp_Reportes_TrabajosPorPeriodo y sp_Reportes_FacturasPendientesDePago, del propio #135)

SIN PAGINAR, LISTADO PRINCIPAL DE UN MÓDULO OPERATIVO (candidatos reales de este tiquete):
  sp_Clientes_Listar         sp_Vehiculos_Listar        sp_Citas_Listar
  sp_Diagnosticos_Listar     sp_Empleados_Listar         sp_OrdenesTrabajo_Listar
  sp_Productos_Listar        sp_Proveedores_Listar       sp_Recepciones_Listar
  sp_Roles_Listar            sp_Servicios_Listar         sp_Usuarios_Listar
  sp_ExistenciasProductos_Listar

SIN PAGINAR, PERO SON CATÁLOGOS/AUXILIARES CHICOS POR NATURALEZA (no crecen con el volumen de
operaciones — mismo argumento que ya usó el #135 para no tocarlos):
  sp_*_ListarEstados, sp_*_ListarCatalogos, sp_Empleados_ListarPuestos,
  sp_MarcasVehiculos_Listar y los otros 4 catálogos de vehículos,
  sp_Citas_ListarConflictos, sp_Clientes_ListarVehiculos/ListarReparaciones/ListarFacturasYPagos,
  sp_PermisosXRoles_ListarPorRol, sp_RolesXUsuarios_ListarPorUsuario,
  sp_ProductosXProveedores_ListarPorProveedor, sp_ContactosProveedor_ListarPorProveedor,
  sp_ProductosXVehiculosCompatibles_ListarPorProducto, sp_Vehiculos_ListarHistorial,
  sp_DevolucionesVentas_ListarPorVenta, sp_EmpleadosXOrdenTrabajo_ListarMecanicos,
  sp_OrdenesTrabajo_ListarCatalogoDeLineas, sp_HistorialEstadosOrdenesTrabajo_Listar,
  sp_EntregasVehiculos_Listar, sp_OrdenesTrabajo_ListarPendientes, sp_ReclamosGarantias_*
```

**El conteo real de "candidatos" es más chico que 49** (12, no 49) si se aplica el mismo criterio
que ya usó el #135 para decidir qué paginar: *listados que crecen sin límite con el volumen de
operaciones del taller*, no catálogos ni sub-listados acotados por naturaleza (un vehículo tiene un
puñado de reparaciones en su historial, no miles). El número "~49" de los títulos de este tiquete y
del #135 contaba **todos** los `_Listar*` del proyecto, catálogos incluidos — conviene corregir esa
cifra cuando se reparta el trabajo, para no sobreestimar el esfuerzo.

De esos 12, hay que priorizar por volumen esperado real, no alfabéticamente:

| Prioridad | Procedimiento | Por qué crece sin límite |
|---|---|---|
| Alta | `sp_Citas_Listar` | Una fila por cita agendada, para siempre |
| Alta | `sp_Diagnosticos_Listar` | Una fila por diagnóstico, para siempre |
| Alta | `sp_OrdenesTrabajo_Listar` | Una fila por orden, para siempre |
| Alta | `sp_Recepciones_Listar` | Una fila por recepción, para siempre |
| Media | `sp_Clientes_Listar` | Crece con la base de clientes, más lento que las operativas |
| Media | `sp_Vehiculos_Listar` | Idem |
| Media | `sp_Empleados_Listar` | Crece con la planilla, lento |
| Media | `sp_Proveedores_Listar` | Crece con la cartera de proveedores, lento |
| Media | `sp_Productos_Listar` | Crece con el catálogo, moderado |
| Media | `sp_Usuarios_Listar` | Uno por persona con acceso, lento |
| Baja | `sp_Servicios_Listar` | El catálogo de servicios de un taller es acotado en la práctica |
| Baja | `sp_Roles_Listar` | Un puñado de roles, nunca crece de verdad |
| Baja | `sp_ExistenciasProductos_Listar` | Acotado por productos × bodegas, no por operaciones |

| Criterio | Estado |
|---|---|
| 1 — `@Busqueda`/`@Pagina`/`@TamanioPagina`/`@Orden` con el molde de `sp_Permisos_Listar` | Por construir, módulo por módulo |
| 2 — Endpoint + frontend paginando | Por construir |
| 3 — Sin parámetros sin uso real | Recordatorio, no trabajo nuevo |
| 4 — Priorizar los que crecen sin límite | Ya resuelto en la tabla de arriba |
| 5 — Verificación en vivo con `TotalRegistros` contra `SELECT COUNT(*)` | Por hacer en cada módulo |
| 6 — Diseño libre | — |

---

## 3. Criterios de aceptación

(copiados del issue)

1. Cuando se ataque un módulo, sus `sp_*_Listar` deben recibir `@Busqueda` (si tiene sentido para
   ese listado), `@Pagina`, `@TamanioPagina` y `@Orden`, con el mismo patrón ya usado por
   `sp_Permisos_Listar`/`sp_Clientes_Listar` (`OFFSET/FETCH`, `COUNT(*) OVER()`, `CASE` para el
   orden, sin concatenar SQL).
2. El endpoint REST correspondiente debe recibir y pasar esos parámetros, y el frontend debe
   paginar en vez de traer todo de una vez.
3. No se agrega ningún parámetro sin uso real en la pantalla (evitar la "trampa 6" ya documentada:
   parámetros que ningún filtro de pantalla usa).
4. Se prioriza primero los listados que ya hoy pueden crecer sin límite con el uso del taller
   (operaciones: citas, compras, cotizaciones, diagnósticos, facturas, órdenes, recepciones, ventas)
   por sobre los catálogos que quedan chicos por naturaleza (marcas, tipos, categorías, roles,
   permisos).
5. Cada módulo se verifica en vivo (no sólo por código) contra datos reales antes de cerrarse, con
   cruce de `TotalRegistros` contra un `SELECT COUNT(*)` de control.
6. El diseño visual queda a criterio del desarrollador respetando el design system actual.

**Nota sobre el criterio 4**: la lista de "compras, cotizaciones, facturas" que menciona el criterio
**ya paginan** (medido en §2) — el trabajo real de este tiquete, según la tabla de prioridad de
arriba, es Citas, Diagnósticos, OrdenesTrabajo y Recepciones primero (los que de verdad faltan y más
crecen), no los que el criterio nombra de ejemplo.

---

## 4. Lo que hay que construir (por módulo — repetir el mismo patrón en cada uno)

Para cada `sp_X_Listar` de la tabla de prioridad:

1. **En el procedimiento**: agregar `@Busqueda VARCHAR(...) = NULL`, `@Pagina INT = 1`,
   `@TamanioPagina INT = 25`, `@Orden VARCHAR(30) = NULL`; `OFFSET/FETCH` con
   `COUNT(*) OVER() AS TotalRegistros`; un `CASE @Orden WHEN '...' THEN ... END` para las columnas
   ordenables reales de esa pantalla (no genéricas) — mismo molde que `sp_Permisos_Listar`.
   `@Busqueda` sólo si hay un campo de texto libre real que la pantalla ya use (criterio 3).
2. **En el service de la API**: pasar `pagina`/`tamanioPagina`/`orden`/`busqueda` del DTO de filtro
   al `EXEC`, y devolver `{ items, total }` (o el shape que ya usan los módulos paginados).
3. **En el frontend**: cambiar el `DataTable` de "traer todo" a lazy-loading con el `total` que
   ahora devuelve la API (mismo patrón que ya usan Clientes/Permisos/Bitácora en las pantallas que
   sí paginan).
4. **Verificar en vivo**: insertar más filas que el tamaño de página, confirmar que pagina de
   verdad y que `TotalRegistros` coincide con `SELECT COUNT(*)`.

---

## 5. Cómo verificar (ejemplo con `sp_Citas_Listar`, repetir por módulo)

```bash
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S tiusr23pl.cuc-carrera-ti.ac.cr \
        -U AdminTallerMecanico -P 'TallerMecanico123' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT COUNT(*) FROM Citas"
# EXEC directo con paginación chica y comparar TotalRegistros contra el COUNT de arriba
Q "EXEC sp_Citas_Listar @Pagina=1, @TamanioPagina=2"

# por API
curl -s -b cookies.txt "http://localhost:3001/api/citas?pagina=1&tamanioPagina=2" | jq '.total'
curl -s -b cookies.txt "http://localhost:3001/api/citas?pagina=2&tamanioPagina=2" | jq '.items | length'

# EN NAVEGADOR REAL: confirmar que la pantalla pagina (no trae todo de una), que el buscador (si
# se agregó @Busqueda) filtra, y que ordenar por una columna real cambia el resultado
```

Checklist antes de pedir revisión (por módulo):

- [ ] `@Pagina`/`@TamanioPagina`/`@Orden` con el molde de `sp_Permisos_Listar`
- [ ] `@Busqueda` sólo si hay un campo de texto libre real en la pantalla (criterio 3)
- [ ] `TotalRegistros` coincide con `SELECT COUNT(*)` de control
- [ ] El frontend pagina de verdad (lazy-loading), no "traer todo y paginar en memoria"
- [ ] Probado en navegador real con más filas que el tamaño de página

---

## 6. Trampas

1. **Agregar `@Busqueda` porque "por si acaso"**, sin que ningún filtro de la pantalla lo use —
   la misma trampa 6 que el propio `clientes.sql` ya evitó.
2. **Paginar en memoria en el frontend** (traer todo con `@TamanioPagina` grande y cortar en el
   cliente) en vez de que la base pagine de verdad — no resuelve RNF-020 (no traer todo a memoria).
3. **Atacar los 49 de una** en vez de partirlo por módulo, como ya recomendó el #135 — la
   estimación de 13 puntos del issue asume que se divide.
4. **Confundir "catálogo chico" con "no importa"**: aunque no se paginen, conviene revisar en algún
   momento si necesitan al menos `@Busqueda` para las pantallas con muchas filas de catálogo (por
   ejemplo, `ModelosVehiculos` puede crecer bastante) — pero eso es un criterio de prioridad, no
   parte de este tiquete tal como está redactado.

---

## 7. Alcance sugerido

13 puntos totales — **dividir en al menos 3 tiquetes** siguiendo la tabla de prioridad de la §2:
uno para los 4 de prioridad alta (Citas, Diagnósticos, Órdenes, Recepciones), uno para los 6 de
prioridad media, y evaluar aparte si los 3 de prioridad baja valen la pena.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/292-paginacion-citas-diagnosticos-ordenes-recepciones   # primer sub-tiquete
# ... trabajo
git add -A && git commit -m "feat(citas,diagnosticos,ordenes,recepciones): paginacion (#292, parte 1)"
git push -u origin feat/292-paginacion-citas-diagnosticos-ordenes-recepciones
```
