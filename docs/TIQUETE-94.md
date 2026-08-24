# Arranque — #94 Administrar proveedores

> Documento de acción para el tiquete
> [#94 [PRV-01/02/03]](https://github.com/joseetg05/taller-mecanico/issues/94).
> Leer antes: `docs/TIQUETE-38.md` (el molde de alta con identificación única y desactivar en vez de
> borrar) y `docs/TIQUETE-198.md` (el catálogo de tipos de cédula, que toca esta tabla).
> Estimación del tablero: 5 puntos, prioridad alta, labels `frontend`, `backend`, `proveedores`.

---

## 1. Dónde encaja

**Abre el módulo de compras**: sin proveedores no hay compra que registrar (#97), ni productos
suministrados (#95), ni saldos (#96). Va primero de los tres.

Y es un CRUD de catálogo con el molde ya resuelto tres veces —clientes (#38), vehículos (#44),
bodegas (#86)—: identificación única, desactivar en vez de borrar, buscador en el cliente.

---

## 2. Punto de partida

Medido — la tabla **existe y está vacía**:

```
Proveedores  ProveedorID, TipoIdentificacion varchar(15) NULL, Identificacion varchar(20),
             RazonSocial varchar(150), Telefono varchar(20) NULL, Correo varchar(100) NULL,
             Direccion varchar(200) NULL, CondicionesPago varchar(100) NULL, Estado bit
```

| Criterio | Estado |
|---|---|
| 1 — Nueve datos, incluido **contacto principal** | **Ocho columnas; el contacto no tiene dónde ir** (§2.a) |
| 2 — Identificación y nombre obligatorios | Los dos son `NOT NULL`: la base acompaña |
| 3 — Identificación repetida | **No hay índice único** (§2.b) |
| 4 — Desactivar sin perder historial | `Estado bit`; el molde del #38 |
| 5 — No eliminar con compras | `Compras` está vacía: hoy nunca dispara (§2.c) |
| 6 — Tres procedimientos en `proveedores.sql` | **Archivo nuevo** |

### a) El «contacto principal» del criterio 1 no tiene columna

`Proveedores` no tiene ni `ContactoPrincipal` ni nada parecido, y **`ContactosProveedores` tampoco
existe** —lo verifiqué: la tabla que el #95 nombra no está en el esquema—.

→ Tres salidas: pedir la columna en `Proveedores`; pedir la tabla del #95 y que este tiquete no muestre
el campo; o meterlo en `Direccion`, que sería mentir.

→ **Recomendación: no muestres el campo y decilo en el PR.** El contacto es del #95, y ese tiquete
necesita la tabla de todas formas: pedir las dos cosas por separado duplica la negociación de esquema.
Anotá **una** petición: `ContactosProveedores(ContactoProveedorID, ProveedorID, Nombre, Cargo, Telefono,
Correo, EsPrincipal bit, Estado)`, que resuelve el criterio 1 de acá y el criterio 2 del #95.

Y la regla que ya se aplicó en el #86: **no pongas un campo en el formulario si no se guarda**.

### b) La identificación no tiene índice único

Medido: no hay índice único en `Proveedores.Identificacion`. Igual que pasó con clientes.

→ Validalo en el procedimiento con `sp_Proveedores_ValidarIdentificacion` —el molde del #73— y anotá la
petición de índice. Y ojo con el largo: **`varchar(20)`**, más corto que el de clientes; el DTO tiene que
decir 20, no 25 ni «un número redondo». Tres tiquetes del bloque anterior fallaron por eso.

### c) `TipoIdentificacion` es texto libre, y ya hay un tiquete que lo arregla

`varchar(15)` sin `CHECK` ni catálogo. El **#198** lo convierte en catálogo —y explícitamente incluye
`Proveedores.TipoIdentificacion` junto con `Clientes.TipoCliente`—.

→ Mientras el #198 no exista: un desplegable **con los valores del #198 escritos en una constante del
front**, no un campo de texto. Así el día que llegue el catálogo se cambia el origen de la lista y nada
más. Escribirlo libre ahora obliga a migrar datos después.

### d) El criterio 5 no se puede disparar todavía

`Compras` tiene **cero filas** y el módulo es el #97. Igual que el criterio 4 del #77 con las facturas.

→ Implementá la validación **contra `Compras`**, que hoy no encuentra nada y por lo tanto no bloquea.
Eso es correcto: el día que haya compras funciona sin tocar código. Y **decilo en el PR**: el criterio 5
está implementado y no es verificable hasta el #97.

Ojo con el detalle del #86: el criterio 5 habla de **eliminar**, y el criterio 6 no nombra un
`sp_Proveedores_Eliminar`. Misma decisión que allá: **no implementes el borrado**, dejá el desactivar y
explicalo en la pantalla.

---

## 3. Criterios de aceptación

1. Cuando registra o modifica un proveedor, el sistema debe pedir identificación jurídica o personal,
   nombre o razón social, teléfono, correo, dirección, contacto principal, condiciones de pago y estado
   (PRV-01, PRV-02, RF-051).
2. Cuando intenta guardar sin identificación o nombre, el sistema debe mostrar
   `'Debe completar los campos obligatorios.'` y no guardar.
3. Cuando la identificación ya existe, el sistema debe mostrar
   `'Ya existe un proveedor con esa identificación.'` y no guardar.
4. Cuando desactiva un proveedor, el sistema debe dejar de ofrecerlo en compras nuevas pero conservar su
   historial (PRV-03, RF-077).
5. Cuando el proveedor tiene compras registradas, el sistema no debe permitir eliminarlo: debe mostrar
   `'No se puede eliminar: el proveedor tiene compras asociadas.'`
6. Cuando la operación toca la base de datos, la API debe ejecutarla mediante los procedimientos
   almacenados creados en este mismo tiquete —`sp_Proveedores_Insertar`, `sp_Proveedores_Actualizar`,
   `sp_Proveedores_CambiarEstado`—, versionados en `sql/procedimientos/proveedores.sql`; el ORM no debe
   emitir INSERT, UPDATE ni DELETE directos.
7. El diseño visual queda a criterio del desarrollador respetando el design system (PrimeReact) actual.

---

## 4. Lo que hay que construir

- **`sql/procedimientos/proveedores.sql`** nuevo, con su rango de códigos —el siguiente libre después de
  inventario (`515xx`) es **`516xx`**; verificalo en `docs/GUIA-TECNICA.md` §4.3—.
- **Las claves de permiso**: `proveedores/consultar`, `proveedores/registrar`, `proveedores/modificar`,
  `proveedores/desactivar`. Medido: **no existe ninguna** `proveedores/*`. Se crean **y se asignan** en
  el `.sql`, o dan 403 hasta al administrador (lección del #44).
- **Los cuatro procedimientos** (los tres del criterio 6 más `_Listar` con `@ProveedorID` opcional, para
  que el detalle delegue) y el validador de identificación.
- **`GET/POST/PATCH /proveedores`** y el módulo Nest.
- **Front**: `/proveedores` con el molde de catálogo, buscador con el patrón del #42 y el desplegable de
  tipo de identificación (§2.c).

---

## 5. Cómo verificar

```bash
A=http://localhost:3001/api; C=/tmp/admin.txt
Q() { docker exec taller-sqlserver /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa \
        -P 'Taller_2026!' -C -d tiusr23pl_TallerMecanicoDB -h-1 -W -Q "SET NOCOUNT ON; $1"; }

Q "SELECT Modulo+'/'+Nombre FROM Permisos WHERE Modulo='proveedores'"     # las cuatro claves

# criterio 2
curl -s -b $C -X POST $A/proveedores -H 'Content-Type: application/json' -d '{"razonSocial":"Sin cedula"}'

# criterio 1 y el largo real de la columna (§2.b)
curl -s -b $C -X POST $A/proveedores -H 'Content-Type: application/json' \
  -d '{"identificacion":"3101234567","tipoIdentificacion":"Jurídica","razonSocial":"Repuestos del Valle S.A.","telefono":"22001100","correo":"ventas@repuestosdelvalle.cr","direccion":"San José, Pavas","condicionesPago":"Crédito 30 días"}'
curl -s -b $C -X POST $A/proveedores -H 'Content-Type: application/json' \
  -d '{"identificacion":"123456789012345678901234567","razonSocial":"Largo"}'   # 400, no 500

# criterio 3
curl -s -b $C -X POST $A/proveedores -H 'Content-Type: application/json' \
  -d '{"identificacion":"3101234567","razonSocial":"Otro"}'

# criterio 4: desactivar y comprobar que el catálogo de compras no lo ofrece
curl -s -b $C -X PATCH $A/proveedores/1/estado -H 'Content-Type: application/json' -d '{"activo":false}'
curl -s -b $C "$A/proveedores?soloActivos=true" | python3 -c 'import json,sys;print(len(json.load(sys.stdin)))'

# criterio 5: hoy no dispara (§2.d). Con una compra en la tabla, sí
Q "SELECT COUNT(*) FROM Compras"

# limpieza
Q "DELETE FROM Proveedores WHERE Identificacion LIKE '310123%'"
```

Checklist antes de pedir revisión:

- [ ] El formulario **no muestra** el contacto principal, y la petición de `ContactosProveedores` está
      anotada (§2.a)
- [ ] La identificación repetida da un mensaje humano, y el DTO respeta **20** caracteres (§2.b)
- [ ] El tipo de identificación es **desplegable**, no texto libre (§2.c)
- [ ] Desactivar no borra: el histórico queda y el catálogo de compras no lo ofrece
- [ ] El criterio 5 está implementado y **dicho en el PR** como no verificable hasta el #97 (§2.d)
- [ ] Las cuatro claves creadas **y asignadas**
- [ ] Buscador con el patrón del #42; `confirmDialog` con `maxWidth`
- [ ] Modo mock alineado; `sys.tables` en **76**; `tsc` y `lint` limpios

---

## 6. Trampas

1. **El contacto principal no tiene columna** (§2.a): una sola petición de esquema, compartida con el
   #95.
2. **`Identificacion` es `varchar(20)`** (§2.b): el DTO dice 20.
3. **`TipoIdentificacion` es texto libre** (§2.c): desplegable ahora, catálogo con el #198.
4. **No implementes el borrado** (§2.d), como en el #86.
5. **Las claves se crean en el `.sql`**, no sólo en la constante del catálogo.
6. **En el PR usar `Closes #94`**, en inglés. Sin mencionar la herramienta de IA.

---

## 7. Alcance sugerido

Cinco puntos, y **va primero** de los tres de proveedores. Lo que hay que cerrar antes de empezar es la
petición de `ContactosProveedores`, porque el #95 no puede arrancar sin ella.

---

## 8. Flujo

```bash
git checkout main && git pull
git checkout -b feat/94-administrar-proveedores
# ... trabajo
git add -A && git commit -m "feat(proveedores): alta, edicion y estado de proveedores (#94)"
git push -u origin feat/94-administrar-proveedores
```
