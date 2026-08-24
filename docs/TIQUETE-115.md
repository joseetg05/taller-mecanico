# Arranque — #115 Consultar garantías

> Documento de acción para el tiquete
> [#115 [GAR-02]](https://github.com/joseetg05/taller-mecanico/issues/115).
> Leer antes: `docs/TIQUETE-114.md` (§2.a: el cliente y el vehículo se derivan) y `docs/TIQUETE-91.md`
> (§2: la notificación, que acá vuelve a aparecer).
> Estimación del tablero: 3 puntos, prioridad media, labels `frontend`, `garantias`.

---

## 1. Dónde encaja

La pantalla de garantías. Es sólo lectura **salvo el criterio 3**, que pide generar notificaciones — o sea
que este tiquete escribe, aunque el criterio 6 no lo diga.

---

## 2. Punto de partida

Medido:

```
Garantias        GarantiaID, OrdenTrabajoID NULL, VentaID NULL, FechaInicio date, FechaVencimiento date,
                 Condiciones NULL, EstadoGarantiaID, Observaciones NULL
                 → **sin ClienteID ni VehiculoID**
Notificaciones   NotificacionID, TipoNotificacionID, Mensaje, UsuarioDestinoID, TablaReferencia NULL,
                 RegistroReferenciaID NULL, FechaGeneracion, NotificacionLeida, EnviadaPorCorreo
TiposNotificaciones  1 fila
```

| Criterio | Estado |
|---|---|
| 1 — Cliente, **vehículo**, documento, cobertura, fechas, estado | Se derivan; y el vehículo **no siempre existe** (§2.a) |
| 2 — Filtros, orden, paginación | En SQL (§2.d) |
| 3 — Próxima a vencer: destacar **y notificar** | **Este criterio escribe** (§2.b) |
| 4 — Vencida diferenciada | El estado puede estar viejo (§2.c) |
| 5 — Literal + reintentar | Front |
| 6 — `sp_Garantias_Listar`, `sp_Garantias_Obtener` | En `garantias.sql` |

### a) El cliente y el vehículo se derivan — y por dos caminos distintos

`Garantias` no tiene ninguno de los dos. Hay que llegar así:

- **Vía orden**: `OrdenTrabajoID` → `OrdenesTrabajo` → vehículo → cliente. Las dos columnas del criterio 1
  salen.
- **Vía venta**: `VentaID` → `Ventas.ClienteID`. El cliente sale; **el vehículo no existe** — una venta de
  mostrador no tiene vehículo.

→ La columna «vehículo» va a estar **vacía para las garantías de venta**, y eso es correcto, no un bug.
Mostrá un guion, no «null», y **decilo en el PR** para que la revisión no lo lea como un dato faltante.

Los dos caminos en un solo `SELECT`: `LEFT JOIN` a ambos y `COALESCE` para el cliente. Con `INNER JOIN`
desaparecen la mitad de las garantías.

La **cobertura** del criterio 1 son N filas por garantía (`TiposCuberturaXGarantias`) → concatenalas para la
lista (`STRING_AGG`) y devolvelas como lista en el detalle.

### b) El criterio 3 convierte una consulta en una escritura

*«Debe destacarla **y generar la notificación correspondiente**.»* Eso es escribir en `Notificaciones`, y
choca de frente con el criterio 6, que sólo nombra procedimientos de lectura y **no menciona transacción**.

Es el mismo problema que el #91 resolvió para la alerta de existencia mínima. → Aplicá la misma respuesta:

- **La notificación no se genera al abrir la pantalla.** Si se generara ahí, cada recarga crea filas nuevas
  y la campana se llena de duplicados. Es exactamente el defecto que el #91 §2 documenta.
- **La genera un proceso aparte** —`sp_Garantias_NotificarProximasAVencer`, idempotente— que se puede
  disparar una vez al día o desde el #120 (notificaciones). **Idempotente** significa: no insertar si ya hay
  una notificación **no leída** para esa garantía y ese tipo. Y ahí está el hueco del criterio 4 del #91:
  si el usuario ya la leyó y la garantía sigue por vencer, ¿se vuelve a notificar? → **Recomendación: no
  reinsertar mientras la garantía siga en la misma ventana**; sí cuando cambie de ventana (30 → 7 días).
  Decidilo y escribilo.
- **Coordinalo con el #118–#120**, que son los dueños de `Notificaciones`. Si el #118 ya creó
  `sp_Notificaciones_Insertar`, **usalo**; no escribas la tabla directo. Es la regla de `ExistenciasProductos`
  otra vez.
- `TiposNotificaciones` tiene **1 fila**: hace falta un tipo `Garantía por vencer`, sembrado con
  `NOT EXISTS` y coordinado con el #91 y el #118 para no duplicar nombres.

**Qué es «próxima a vencer»** no lo dice ningún criterio. → `PlazoGarantiasDefault` no sirve (es el plazo
total). Usá un umbral explícito —30 días— **definido en un solo lugar** y escrito en el PR; no lo repartas
entre el SQL y el front.

### c) El criterio 4 y el estado que envejece

`EstadosGarantias` tiene `Vigente`/`Vencida`, pero **nada actualiza el estado cuando pasa la fecha**: una
garantía vencida ayer sigue diciendo `Vigente` hasta que alguien la toque.

→ Dos formas de que el criterio 4 sea verdad:

1. **Calcular la vigencia en la consulta**: `FechaVencimiento < CAST(GETDATE() AS date)` → vencida,
   independientemente del estado almacenado. ← **recomendada**: siempre correcta, cero mantenimiento.
2. Un proceso que actualice estados. Más piezas, más cosas que fallan.

→ Hacé (1) y **mostrá las dos cosas si difieren**: el estado guardado y la vigencia real. Si el negocio
quiere que el estado se mantenga al día, es un tiquete propio. Y **la fecha del taller, no UTC**: son
columnas `date`, así que comparalas contra la fecha local del taller, no contra `GETUTCDATE()` — cerca de
medianoche eso cambia el resultado.

### d) Paginación, filtros, front

`sp_Garantias_Listar` con `@EstadoGarantiaID`, `@ClienteID`, `@Desde`, `@Hasta`, `@Pagina`,
`@TamanoPagina`; devuelve la página **y el total**. El filtro por cliente es sobre el cliente **derivado**
(§2.a), lo cual significa filtrar después de los `JOIN`: cuidado con no perder las de venta.

Front: `filters` + `global` + `useMemo`, nunca `globalFilter` (guía §11.1); **ningún id de estado en
`apps/web/data/`** (§11.5); `rowClassName` + `Tag` para vigente / por vencer / vencida —tres estados
visuales, no dos—; el mock puede ser más pobre pero **nunca más permisivo**.

---

## 3. Criterios de aceptación

1. Cuando el usuario abre `/garantias`, el sistema debe listar cliente, vehículo, documento relacionado,
   cobertura, fecha de inicio, fecha de vencimiento y estado (GAR-02, RF-065).
2. Cuando filtra por estado, cliente o rango de fechas, el sistema debe actualizar la lista con
   ordenamiento y paginación (RF-078).
3. Cuando una garantía está próxima a vencer, el sistema debe destacarla y generar la notificación
   correspondiente (RF-067).
4. Cuando una garantía ya venció, el sistema debe mostrarla claramente diferenciada de las vigentes.
5. Si la consulta falla, el sistema debe mostrar `'No se pudieron cargar las garantías, intente
   nuevamente.'` y ofrecer reintentar.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos almacenados
   creados en este mismo tiquete —`sp_Garantias_Listar`, `sp_Garantias_Obtener`—, versionados en
   `sql/procedimientos/garantias.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Garantias_Listar`** y **`sp_Garantias_Obtener`**, con los dos caminos de cliente/vehículo (§2.a), la
  vigencia calculada (§2.c) y la cobertura concatenada.
- **`sp_Garantias_NotificarProximasAVencer`**, idempotente y **fuera** de la consulta (§2.b), reusando el
  procedimiento del #118 si existe.
- **La semilla del tipo de notificación** coordinada con el #91 y el #118 (§2.b).
- **`GET /garantias` y `GET /garantias/:id`** con `garantias/consultar` —clave que **el #114 crea**; si no
  está, creala y asignala (#114 §2.e)—.
- **Front**: la tabla con los tres estados visuales, los filtros y el error con reintento.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT TipoNotificacionID, Nombre FROM TiposNotificaciones"

# criterio 1: **las de venta también aparecen**, con el vehículo vacío
Q "SELECT GarantiaID, OrdenTrabajoID, VentaID FROM Garantias"
curl -s -b $C "$A/garantias?pagina=1&tamano=10" | python3 -m json.tool | head -50

# criterio 2
curl -s -b $C "$A/garantias?pagina=1&tamano=1" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(len(d["datos"]),d.get("total"))'
curl -s -b $C "$A/garantias?clienteId=2"        # y verificá que no se pierdan las de venta

# criterio 4: la vigencia se calcula, no se cree el estado guardado
Q "UPDATE Garantias SET FechaVencimiento = '2020-01-01' WHERE GarantiaID = 1"
curl -s -b $C $A/garantias/1 | python3 -m json.tool     # **vencida**, aunque el estado diga Vigente

# criterio 3: la notificación **no** se crea al consultar
Q "SELECT COUNT(*) FROM Notificaciones"
curl -s -b $C "$A/garantias" -o /dev/null; curl -s -b $C "$A/garantias" -o /dev/null
Q "SELECT COUNT(*) FROM Notificaciones"     # **igual**: consultar no notifica

# y el proceso sí notifica, una sola vez
Q "UPDATE Garantias SET FechaVencimiento = DATEADD(DAY, 10, CAST(GETDATE() AS date)) WHERE GarantiaID=2"
Q "EXEC sp_Garantias_NotificarProximasAVencer"
Q "EXEC sp_Garantias_NotificarProximasAVencer"
Q "SELECT COUNT(*), MAX(Mensaje) FROM Notificaciones WHERE RegistroReferenciaID = 2"   # **1**

# criterio 5
Q "EXEC sp_rename 'dbo.Garantias','G_off'"
curl -s -b $C "$A/garantias" -o /dev/null -w '%{http_code}\n'
Q "EXEC sp_rename 'dbo.G_off','Garantias'"
```

Checklist antes de pedir revisión:

- [ ] `LEFT JOIN` en los dos caminos: **las garantías de venta aparecen** (§2.a)
- [ ] El vehículo vacío se ve como guion, y el PR explica por qué (§2.a)
- [ ] La cobertura sale concatenada en la lista y como lista en el detalle
- [ ] **Consultar no crea notificaciones** (§2.b): probado recargando dos veces
- [ ] El proceso de notificación es **idempotente** (§2.b), y usa el procedimiento del #118 si existe
- [ ] El umbral de «próxima a vencer» está en **un solo lugar** y escrito en el PR (§2.b)
- [ ] La vigencia se **calcula** por fecha, no se cree el estado guardado (§2.c)
- [ ] La comparación de fechas usa el día del taller, y **sin `AT TIME ZONE` sobre `date`** (§2.c)
- [ ] Tres estados visuales: vigente, por vencer, vencida
- [ ] Paginación y filtros en SQL; el filtro por cliente no pierde las de venta (§2.d)
- [ ] Ningún id de estado en el front; filtro global con `useMemo`
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **`INNER JOIN` a orden y venta** (§2.a): desaparece la mitad de las garantías.
2. **Notificar al consultar** (§2.b): la campana se llena de duplicados en cada recarga.
3. **Escribir `Notificaciones` directo** (§2.b): es del #118.
4. **Creerle al estado guardado** (§2.c): nada lo actualiza al vencer.
5. **`AT TIME ZONE` sobre columnas `date`** (§2.c).
6. **El umbral repartido** entre SQL y front (§2.b).
7. **Ids del front** (guía §11.5) y **filtro global** (§11.1).
8. **En el PR usar `Closes #115`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Tres puntos en el tablero, pero el criterio 3 arrastra la coordinación con el #118. Si eso se complica,
hacé la lista completa y dejá el proceso de notificación para el bloque de notificaciones, **diciéndolo**.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/115-consultar-garantias
# ... trabajo
git add -A && git commit -m "feat(garantias): consulta de garantias con vigencia y aviso de vencimiento (#115)"
git push -u origin feat/115-consultar-garantias
```
