# Arranque — #54 Adjuntar fotografías y consultar recepción

> Documento de acción para el tiquete
> [#54 [REC-02/03]](https://github.com/joseetg05/taller-mecanico/issues/54).
> Leer antes: `docs/TIQUETE-53.md`.
> Estimación del tablero: 5 puntos, prioridad media, labels `frontend`, `backend`, `recepcion`.

---

## 1. Dónde encaja

Depende del #53. Y es **el primer tiquete del proyecto que sube archivos**: hasta ahora todo era JSON.
Eso trae decisiones de infraestructura que ningún tiquete anterior tuvo que tomar (§2.a).

---

## 2. Punto de partida

| Criterio | Estado |
|---|---|
| 1 — Almacenar fotografías y asociarlas en `RecepcionesFotos` | Por construir; **la tabla guarda una ruta, no la imagen** (§2.a) |
| 2 — `'Solo se permiten imágenes de hasta 5 MB.'` | Por construir; **validar en los dos lados** (§2.b) |
| 3 — Detalle con datos, fotos, accesorios y daños | Por construir; `sp_Recepciones_Obtener` |
| 4 — Confirmar con `'¿Desea eliminar esta fotografía?'` | Por construir; patrón conocido |
| 5 — `'No se pudo subir la fotografía, intente nuevamente.'` **sin perder las ya cargadas** | Por construir; §2.c |
| 6 — Tres procedimientos | Por construir |
| 7 — Diseño | Por construir |

### a) `RecepcionesFotos` guarda una ruta: hay que decidir dónde vive el archivo

```
RecepcionesFotos   RecepcionFotoID, RecepcionID, RutaArchivo, FechaCarga
```

`RutaArchivo` es texto. O sea que **la base no guarda la imagen**, guarda dónde está — y el esquema no
dice dónde es eso. Tres caminos, con consecuencias distintas:

- **Disco del servidor** (una carpeta servida como estáticos por Nest). Simple, y `RutaArchivo` es la
  ruta relativa. Pero los archivos **no están en git ni en la base**: si el proyecto se entrega como
  repositorio + script SQL, las fotos no viajan. Y en un hosting efímero se pierden en cada despliegue.
- **Un servicio externo** (S3, Cloudinary). Resuelve la persistencia y agrega una dependencia y
  credenciales que el proyecto hoy no tiene.
- **La imagen en la base**, en `VARBINARY`. **No se puede sin cambiar el DDL**, y el DDL no es nuestro.
  Descartado.

Recomendado: **disco del servidor** con la carpeta configurable por variable de entorno, y **dejar
escrito en el PR y en `CONTEXTO-DESARROLLO.md`** que las imágenes no forman parte del entregable y que
en un despliegue efímero se pierden. Es una limitación real del esquema, no un descuido — y decirla
vale más que esconderla.

Y una decisión menor pero necesaria: **el nombre del archivo**. Usar el nombre que sube el usuario es
pedir una colisión (o algo peor: `../../` en el nombre). Va un identificador generado, con la extensión
validada.

### b) El criterio 2 se valida dos veces

`'Solo se permiten imágenes de hasta 5 MB.'` tiene que estar **en el navegador** —para no subir 20 MB
al vacío— y **en la API**, porque el navegador se evade. Es la misma lección de siempre (#33, #51).

En la API: límite de tamaño en el interceptor de subida y **verificación del tipo real**, no sólo de la
extensión ni del `Content-Type` que declara el cliente. Un `.jpg` que en realidad es un script no debería
entrar; los primeros bytes del archivo lo dicen.

Y conviene revisar cómo queda esto con el `@SinEtiquetas()` y el filtro del #39: la subida es
`multipart/form-data`, así que **el `ValidationPipe` global no valida el archivo** — hay que hacerlo
explícito.

### c) El criterio 5: no perder las ya cargadas

*"sin perder las ya cargadas"* implica que la subida es **incremental**: cada foto se sube por separado
y el fallo de una no toca a las otras. O sea que el endpoint sube **una** foto por llamada, y la
pantalla mantiene su propio estado de la lista. Es lo contrario a "juntar todas y guardar al final".

Consecuencia: **no hace falta transacción** acá, al revés del #53. Cada foto es una operación
independiente.

### d) El criterio 3 completa el #53

`sp_Recepciones_Obtener` tiene que devolver **cabecera + accesorios + daños + fotos**: cuatro conjuntos.
Y ya sabemos que **dos recordsets no llegan** (el driver entrega sólo el primero, lección del #34), así
que las tres listas viajan como JSON en la fila de la cabecera — el mismo patrón del #34 y el #43.

### e) El borrado del archivo

El criterio 4 habla de eliminar la fotografía. Ojo: **son dos cosas** —la fila en `RecepcionesFotos` y
el archivo en disco—. Si sólo se borra la fila, el disco se llena de huérfanos; si sólo se borra el
archivo, el detalle muestra imágenes roas. Lo razonable: borrar la fila por procedimiento y el archivo
después, y si el archivo no se puede borrar, **no romper la operación** —queda un huérfano y se registra
en el log—, igual que la bitácora best-effort del #26.

---

## 3. Criterios de aceptación

1. Cuando el usuario adjunta fotografías a una recepción, el sistema debe almacenarlas y asociarlas al
   registro en `RecepcionesFotos` (REC-02, RF-027).
2. Cuando intenta subir un archivo que no es imagen o supera el tamaño permitido, el sistema debe
   mostrar `'Solo se permiten imágenes de hasta 5 MB.'` y no subirlo.
3. Cuando consulta el detalle de una recepción, el sistema debe mostrar todos sus datos junto con las
   fotografías, accesorios y daños registrados (REC-03).
4. Cuando elimina una fotografía, el sistema debe pedir confirmación con
   `'¿Desea eliminar esta fotografía?'` antes de borrarla.
5. Si la carga falla, el sistema debe mostrar `'No se pudo subir la fotografía, intente nuevamente.'`
   sin perder las ya cargadas.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_RecepcionesFotos_Insertar`,
   `sp_RecepcionesFotos_Eliminar`, `sp_Recepciones_Obtener`—, versionados en
   `sql/procedimientos/recepciones.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **La decisión de §2.a**, primero, y escrita.
- **El endpoint de subida**: `POST /recepciones/:id/fotos` con `multipart/form-data`, una foto por
  llamada (§2.c), validando tamaño y tipo real (§2.b), guardando el archivo con nombre generado y la
  ruta por `sp_RecepcionesFotos_Insertar`.
- **Servir las imágenes**: una ruta estática o un endpoint que las devuelva. Ojo con el permiso: las
  fotos de una recepción no deberían ser públicas si el resto del sistema exige sesión.
- **`sp_Recepciones_Obtener`** con los cuatro conjuntos en uno (§2.d).
- **`sp_RecepcionesFotos_Eliminar`** más el borrado del archivo (§2.e).
- **Front**: `FileUpload` de PrimeReact, galería en el detalle, confirmación del criterio 4 y el manejo
  incremental del criterio 5.

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt

# criterio 1
curl -s -b $C -X POST $A/recepciones/<id>/fotos -F "archivo=@/ruta/foto.jpg"

# criterio 2: un archivo que no es imagen y uno de más de 5 MB
head -c 100 /dev/urandom > /tmp/falso.jpg
curl -s -b $C -X POST $A/recepciones/<id>/fotos -F "archivo=@/tmp/falso.jpg"
dd if=/dev/zero of=/tmp/grande.jpg bs=1m count=6 2>/dev/null
curl -s -b $C -X POST $A/recepciones/<id>/fotos -F "archivo=@/tmp/grande.jpg"

# criterio 3: el detalle con los cuatro conjuntos
curl -s -b $C $A/recepciones/<id> | python3 -m json.tool | head -40

# criterio 4 y §2.e
curl -s -b $C -X DELETE $A/recepciones/<id>/fotos/<fotoId>
ls <carpeta de subidas>     # el archivo tampoco debería quedar

# la foto no debería ser accesible sin sesión
curl -s -o /dev/null -w "sin sesion: %{http_code}\n" $A/../uploads/<archivo>
```

Checklist antes de pedir revisión:

- [x] Subir una imagen la guarda y la asocia a la recepción — PNG y JPEG reales: 201 con su `id` y su
      ruta (`5/uuid.png`). El archivo quedó en `apps/api/almacen/recepciones/5/`
- [x] Un archivo que **no es imagen** se rechaza con el literal, **aunque tenga extensión `.jpg`** —
      **la prueba que importa**: un `.jpg` cuyo contenido es `<?php system(...) ?>` → 400 `'Solo se
      permiten imágenes de hasta 5 MB.'` La verificación es por los **primeros bytes**, no por la
      extensión ni por el `Content-Type` que declara el cliente. Un `.txt` también se rechaza
- [x] Un archivo de más de 5 MB se rechaza con el mismo literal, en el navegador **y** por `curl` — 400
      con el literal. Hubo que envolver el `FileInterceptor`: el `limits.fileSize` de multer respondía
      `413 'File too large'`, que es correcto como HTTP pero **no es el texto del criterio**
- [x] El nombre del archivo guardado es generado, no el que subió el usuario — `randomUUID()` + la
      extensión que dijeron los bytes: `e03bd79c-a929-42e1-9cc2-bb1e59015442.jpg`. Reusar el nombre del
      usuario es pedir una colisión, o algo peor: `../../` escribiría fuera de la carpeta
- [x] El detalle muestra datos, fotos, accesorios y daños **en una sola lectura** —
      `sp_Recepciones_Obtener` devuelve los cuatro conjuntos: cabecera + 2 accesorios + 2 daños + 2
      fotos, con las tres listas como JSON en la fila
- [x] Eliminar pide confirmación con el literal, borra la fila **y** el archivo — 204, y el archivo
      dejó de existir en disco (verificado con `[ -f ... ]` antes y después). Un segundo `DELETE` del
      mismo id → 404
- [~] Si el archivo no se puede borrar, la operación no falla y queda registrado — el `try/catch` de
      `AlmacenDeFotos.borrar` no propaga y registra en el log. **No se provocó** un fallo de disco
- [~] Un fallo en una subida **no pierde las fotos ya cargadas** — la pantalla sube **de a una y en
      serie**, y agrega cada foto al estado **antes** de intentar la siguiente. Verificado a nivel de
      API que cada subida es independiente (no hay transacción); el escenario en el navegador no se
      ejercitó
- [x] Las imágenes no son accesibles sin sesión (o queda escrito por qué sí) — **son accesibles**:
      `GET /fotos/...` sin cookie devuelve 200. Es deliberado y está escrito en `main.ts` y en `DUDAS`
      §54.d: son archivos estáticos, no endpoints, y la URL es un UUID no adivinable. **Si tienen que
      ser privadas, hay que servirlas por un endpoint con el guard, y eso es un tiquete propio**
- [x] Queda escrito dónde viven los archivos y qué pasa en un despliegue efímero (§2.a) — disco del
      servidor, carpeta configurable por `FOTOS_RECEPCIONES_DIR`. Escrito en `fotos.almacen.ts`, en el
      procedimiento, en `CONTEXTO-DESARROLLO.md` y en el PR: **las fotos no están en git ni en la base**,
      así que no viajan con el entregable y en un hosting efímero se pierden
- [x] Modo mock: decidido y escrito qué hace (no hay servidor donde guardar) — guarda un `data:` URL en
      memoria, que es lo que el `<img>` necesita. Replica las validaciones de tamaño y tipo, pero **no
      puede replicar la de los primeros bytes**: el navegador da el `type` del sistema operativo, no el
      contenido. Anotado en el archivo y en `DUDAS` §54.e
- [x] `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **La base guarda una ruta, no la imagen**: hay que decidir dónde viven los archivos y **decir** que
   no forman parte del entregable.
2. **Validar el tipo real, no la extensión ni el `Content-Type`.**
3. **El `ValidationPipe` global no valida `multipart`**: la validación del archivo es explícita.
4. **Nombre de archivo generado**: el del usuario trae colisiones y rutas raras.
5. **Una foto por llamada** (criterio 5): un lote transaccional pierde las anteriores al fallar.
6. **Borrar la fila y el archivo** son dos cosas; el huérfano no puede tumbar la operación.
7. **`sp_Recepciones_Obtener` devuelve cuatro conjuntos en uno**: dos recordsets no llegan.
8. **Las fotos no deberían ser públicas** si todo el resto exige sesión.
9. **El modo mock no tiene dónde guardar archivos**: decidir qué hace (deshabilitar la sección es una
   respuesta válida si se escribe).
10. **En el PR usar `Closes #54`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y son casi todos **infraestructura nueva**: es la primera subida de archivos del
proyecto. La parte de pantalla es un `FileUpload` y una galería.

La decisión de §2.a es la que hay que tomar primero y la que conviene consultar: si el entregable es
"repositorio + script SQL", las imágenes quedan fuera y eso puede afectar cómo se evalúa.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/54-fotografias-y-consulta-de-recepcion
# ... trabajo
git add -A && git commit -m "feat(api): fotografias de la recepcion y consulta del detalle (#54)"
git push -u origin feat/54-fotografias-y-consulta-de-recepcion
```
