# Arranque — #109 Visualizar e imprimir factura en PDF

> Documento de acción para el tiquete
> [#109 [FAC-04]](https://github.com/joseetg05/taller-mecanico/issues/109).
> Leer antes: `docs/TIQUETE-102.md` (§2.c: por qué el PDF se implementa acá y no allá) y
> `docs/TIQUETE-106.md` (§2.b: la mano de obra y la forma de pago, que el PDF tiene que mostrar).
> Estimación del tablero: 8 puntos, prioridad alta, labels `frontend`, `backend`, `facturacion`.

---

## 1. Dónde encaja

**Es el único tiquete de todo el proyecto que genera un PDF.** La decisión de con qué se genera es de acá y
va a marcar todos los documentos imprimibles que vengan después. Vale la pena escribirla en
`docs/GUIA-TECNICA.md`, no sólo en el PR.

---

## 2. Punto de partida

Medido:

```
ConfiguracionesGenerales  1 fila: NombreTaller NOTNULL, IdentificacionJuridica, Direccion, Telefono,
                          Correo, RutaLogotipo, Moneda, FormatoCodigos, LimiteDescuentos,
                          PorcentajeImpuestoDefault, HorarioApertura, HorarioCierre,
                          PlazoGarantiasDefault, ExistenciaMinimaDefault
```

Y dos huecos medidos:

- **No hay ninguna librería de PDF** en `apps/web/package.json` ni en `apps/api/package.json` (§2.a).
- **No hay módulo de configuraciones** en `apps/api/src/modules/` y **`RutaLogotipo` no se usa en ningún
  lado** del código (§2.c).

| Criterio | Estado |
|---|---|
| 1 — PDF con taller, cliente, detalle, mano de obra, impuestos, totales, estado | La data está; falta el motor (§2.a) y dos datos vienen de otro lado (§2.b) |
| 2 — La anulada debe verse anulada | Estado del #108 |
| 3 — Logotipo desde la configuración | `RutaLogotipo` existe y **nadie la sirve** (§2.c) |
| 4 — Mismo formato y numeración al imprimir/descargar | Consecuencia de generar del lado servidor (§2.a) |
| 5 — Fallo → literal, sin alterar la factura | Sólo lectura: no hay nada que alterar |
| 6 — `sp_Facturas_ObtenerParaImpresion` | En `facturas.sql`; **sin escrituras** |

### a) Dónde se genera el PDF: la decisión del tiquete

Dos caminos:

| | Servidor (NestJS) | Navegador |
|---|---|---|
| Cómo | PDFKit o Puppeteer → `GET .../pdf` devuelve `application/pdf` | jsPDF / `window.print()` con CSS |
| Criterio 4 | **Se cumple solo**: el archivo es uno | Depende del navegador y su diálogo |
| Logotipo | Se lee del disco del servidor (§2.c) | Hay que servirlo por HTTP igual |
| Peso | Puppeteer arrastra Chromium (~300 MB) | Cero dependencias nuevas |

→ **Recomendación: del lado servidor con PDFKit.** El criterio 4 —«conservar el mismo formato y
numeración»— es la razón: un `window.print()` sale distinto en cada navegador y con encabezados que el
usuario puede desactivar. PDFKit es liviano (no arrastra Chromium), no necesita binarios del sistema y el
archivo queda idéntico siempre.

Si se elige el navegador, que sea una decisión explícita y escrita, no el resultado de que era más rápido.

**Anotalo en `docs/GUIA-TECNICA.md`** con una sección corta: qué librería, dónde vive la plantilla, cómo se
prueba. El próximo documento imprimible no debería tener que volver a decidirlo.

### b) Dos datos del criterio 1 no salen de `Facturas`

Repetido del #106 §2.b porque acá se ve:

- **Mano de obra**: si el #106 la resolvió como línea de servicio, el PDF la muestra como tal; si pidió
  columna y no llegó, sale desglosada de todos modos. **Alineate con lo que el #106 hizo** — no inventes
  una tercera forma.
- **Forma de pago**: no está en `Facturas`, está en `PagosFacturas`. Una factura recién emitida **no
  tiene pagos**, así que el PDF va a mostrar la forma de pago vacía. Es correcto, pero se ve raro:
  poné «Pendiente de pago» en lugar de un espacio en blanco.

Y el **estado** del criterio 1: sale de `EstadosFactura`, cuya PK se llama **`EstadoFactura`** sin `ID`
(guía §11.7).

### c) El logotipo: hay ruta, no hay quien la sirva

`RutaLogotipo` es una columna de texto y **nadie la usa hoy** (verificado con `grep`). No hay módulo de
configuraciones generales en la API, o sea que:

- El procedimiento tiene que devolver los datos del taller **junto con la factura** —así el PDF sale de una
  sola consulta—, y no hace falta crear el módulo de configuración completo para este tiquete.
- **La ruta puede estar vacía o apuntar a un archivo que no existe.** El criterio 3 dice «cuando el taller
  tiene logotipo configurado», así que: si está y el archivo se lee → va; si no → **el PDF sale sin
  logotipo, no falla**. Probá los tres casos (nula, ruta inválida, archivo válido); el segundo es el que
  suele tirar el endpoint.
- `Moneda` también está en esa fila: usala para formatear los montos en lugar de escribir `₡` fijo. Y ojo
  con `₡` si el texto pasa por alguna columna `varchar` — es el mismo problema de CP1252 que ya mordió seis
  veces, aunque acá el PDF sí lo soporta.

### d) El criterio 2 no es un detalle cosmético

Una factura anulada que se imprime igual que una válida es un problema real de negocio. → Marca visible y
difícil de recortar: **marca de agua diagonal «ANULADA»** en el cuerpo, no una línea chica en el pie.

### e) Sólo lectura, de verdad

`sp_Facturas_ObtenerParaImpresion` **no escribe nada** —el criterio 6 no menciona transacción, a diferencia
de todos los demás del bloque— y el criterio 5 dice «sin alterar la factura». Tentación a evitar: registrar
«se imprimió» en la factura o en la bitácora. Si el negocio lo quiere, es otro tiquete.

`FOR JSON PATH` para las dos listas de detalle: omite claves nulas (`?? null` en la API) y emite datetimes
sin zona → `enIsoUtc`, y en el PDF la fecha **en hora del taller**, no UTC.

---

## 3. Criterios de aceptación

1. Cuando el usuario presiona `'Ver PDF'`, el sistema debe generar la factura en formato PDF con los datos
   del taller, el cliente, el detalle de servicios y productos, mano de obra, impuestos, descuentos,
   subtotal, total y estado (FAC-04, RF-060).
2. Cuando la factura está anulada, el PDF debe indicarlo visiblemente para que no se confunda con una
   válida.
3. Cuando el taller tiene logotipo configurado, el PDF debe incluirlo junto con los datos de la
   configuración general (CFG-01).
4. Cuando el usuario imprime o descarga, el sistema debe conservar el mismo formato y numeración del
   documento original.
5. Si la generación falla, el sistema debe mostrar `'No se pudo generar el PDF, intente nuevamente.'` sin
   alterar la factura.
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Facturas_ObtenerParaImpresion`—, versionados en
   `sql/procedimientos/facturas.sql`; el ORM no debe emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sp_Facturas_ObtenerParaImpresion`**: cabecera + cliente + los datos del taller + las dos listas de
  detalle con `FOR JSON PATH`. Cero escrituras.
- **`GET /facturas/:id/pdf`** con `facturas/consultar` (`PermisoID` 40 — verificá `PermisosXRoles`), que
  responde `application/pdf` con `Content-Disposition` usando **el número de factura** como nombre del
  archivo (criterio 4).
- **La plantilla del PDF** en la API, con la marca de anulada (§2.d) y el logotipo tolerante a fallos
  (§2.c).
- **Front**: el botón «Ver PDF» en el detalle, que abre el archivo en una pestaña, con el literal del
  criterio 5 en el error.
- **La sección en `docs/GUIA-TECNICA.md`** (§2.a).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT NombreTaller, IdentificacionJuridica, RutaLogotipo, Moneda FROM ConfiguracionesGenerales"

# criterio 1: es un PDF de verdad, no un HTML con otro Content-Type
curl -s -b $C $A/facturas/1/pdf -D /tmp/h.txt -o /tmp/f.pdf; grep -i 'content-type\|content-disposition' /tmp/h.txt
file /tmp/f.pdf                     # PDF document
python3 -c "print(open('/tmp/f.pdf','rb').read(:0) if 0 else open('/tmp/f.pdf','rb').read()[:8])"
open /tmp/f.pdf                     # revisar a ojo: taller, cliente, detalle, totales, estado

# criterio 3: los tres casos del logotipo
Q "UPDATE ConfiguracionesGenerales SET RutaLogotipo = NULL"
curl -s -b $C $A/facturas/1/pdf -o /tmp/f1.pdf -w '%{http_code}\n'          # 200, sin logo
Q "UPDATE ConfiguracionesGenerales SET RutaLogotipo = '/no/existe.png'"
curl -s -b $C $A/facturas/1/pdf -o /tmp/f2.pdf -w '%{http_code}\n'          # **200**, no 500
Q "UPDATE ConfiguracionesGenerales SET RutaLogotipo = NULL"

# criterio 2: la anulada
curl -s -b $C -X POST $A/facturas/2/anular -H 'Content-Type: application/json' \
  -H 'Origin: http://localhost:3000' -d '{"motivo":"prueba"}' -o /dev/null
curl -s -b $C $A/facturas/2/pdf -o /tmp/anulada.pdf; open /tmp/anulada.pdf   # marca visible

# criterio 4: dos descargas iguales, mismo número
curl -s -b $C $A/facturas/1/pdf -o /tmp/a.pdf; curl -s -b $C $A/facturas/1/pdf -o /tmp/b.pdf
ls -l /tmp/a.pdf /tmp/b.pdf

# criterio 5
Q "EXEC sp_rename 'dbo.DetalleProductosXFacturas','DPF_off'"
curl -s -b $C $A/facturas/1/pdf -o /dev/null -w '%{http_code}\n'
Q "SELECT EstadoFacturaID, SaldoPendiente FROM Facturas WHERE FacturaID=1"   # intactos
Q "EXEC sp_rename 'dbo.DPF_off','DetalleProductosXFacturas'"

# criterio 6: cero escrituras
grep -n "INSERT\|UPDATE\|DELETE" sql/procedimientos/facturas.sql | grep -i impresion || echo "solo lectura: correcto"
```

Checklist antes de pedir revisión:

- [ ] La decisión de librería está tomada, justificada y **escrita en `docs/GUIA-TECNICA.md`** (§2.a)
- [ ] El archivo es un PDF real (`file` lo confirma) y el nombre lleva **el número de factura**
- [ ] Los tres casos de logotipo dan **200** (§2.c) — el de la ruta inválida es el que suele fallar
- [ ] Los montos usan `Moneda` de la configuración, no un símbolo fijo
- [ ] La fecha del PDF está en **hora del taller**, no UTC
- [ ] La marca de anulada es **grande y visible** (§2.d)
- [ ] La mano de obra se muestra **como la resolvió el #106** (§2.b)
- [ ] La forma de pago vacía se ve como «Pendiente de pago», no como un blanco
- [ ] **Cero escrituras**, ni siquiera de bitácora (§2.e)
- [ ] `sys.tables` en **76**

---

## 6. Trampas

1. **Ninguna librería de PDF existe todavía** (§2.a): esta decisión es de toda la aplicación.
2. **`RutaLogotipo` puede apuntar a nada** (§2.c): el PDF sale sin logo, no con 500.
3. **La forma de pago no está en la factura** (§2.b).
4. **Marca de anulada cosmética** (§2.d): tiene que ser difícil de confundir.
5. **Registrar la impresión** (§2.e): no es de este tiquete.
6. **`EstadosFactura.EstadoFactura`** (guía §11.7).
7. **`FOR JSON PATH`**: claves nulas omitidas, datetimes sin zona.
8. **En el PR usar `Closes #109`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Ocho puntos, y la mayoría se va en la plantilla y en la decisión de §2.a. La consulta es media hora.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/109-factura-pdf
# ... trabajo
git add -A && git commit -m "feat(facturacion): generacion del PDF de la factura (#109)"
git push -u origin feat/109-factura-pdf
```
