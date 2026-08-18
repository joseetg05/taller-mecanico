# Contexto del proyecto — Sistema web para la administración de un taller mecánico

> Archivo de contexto para **crear los tiquetes** del proyecto en Claude Code / GitHub Projects.
> Contiene la lista completa de **requerimientos** y **casos de uso**. Ubicación sugerida en el repo: `docs/CONTEXTO.md`.

**Stack:** React + PrimeReact (SPA) · API NestJS (Controller → Service → Repository, TypeORM) · SQL Server · monorepo.

**Totales:** 78 requerimientos funcionales · 29 no funcionales · 176 casos de uso.

---

## Cómo convertir esto en tiquetes

Recomendación para un equipo de 4 personas (evitar 280 micro-tiquetes):

- Crear **una épica (issue) por módulo** y usar sus casos de uso y requerimientos como **criterios de aceptación** (checklist).
- Alternativamente, un issue por **caso de uso de escritura** (registrar/editar/aprobar/anular…) y dejar los de solo consulta dentro de la épica del módulo.
- Etiquetar por prioridad: los requerimientos marcados **Alta** son obligatorios (autenticación, autorización, órdenes, inventario, ventas, facturación).
- Cada caso de uso y requerimiento tiene un **código** (ej. `USR-01`, `RF-008`) para referenciarlo en el título o cuerpo del issue.

Orden sugerido de fases (milestones): Seguridad y accesos → Clientes/Vehículos → Recepción/Diagnóstico/Cotización → Órdenes/Entrega → Inventario/Compras → Ventas/Facturación/Pagos → Garantías/Notificaciones → Reportes/Panel → Auditoría/Configuración.

---

## Actores del sistema

| Actor | Descripción |
| --- | --- |
| Administrador | Acceso total. Administra usuarios, roles, permisos y la configuración general del sistema. |
| Recepcionista | Atiende clientes y vehículos, agenda citas, registra recepciones, gestiona cotizaciones y entregas. |
| Mecánico | Registra diagnósticos, ejecuta las órdenes de trabajo y reporta actividades y horas. |
| Encargado de inventario | Administra productos, proveedores, compras y los movimientos de inventario. |
| Vendedor | Realiza las ventas de productos y repuestos. |
| Cajero | Emite facturas y registra los pagos. |
| Supervisor / Gerente | Aprueba diagnósticos y órdenes, autoriza excepciones (descuentos, anulaciones, existencias) y consulta reportes. |
| Sistema | Ejecuta acciones automáticas: notificaciones, actualización de inventario, bloqueo por intentos fallidos, cálculo de saldos, generación de consecutivos y registro en bitácora. |
| Cliente (externo) | Beneficiario del servicio. No inicia sesión; sus decisiones (aprobar o rechazar) las registra el personal del taller. |

> La asignación de actores es referencial: al basarse en roles y permisos configurables, otro rol puede ejecutar un caso de uso si se le otorga el permiso.

---

## 1. Requerimientos funcionales

### Autenticación y control de acceso

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-001 | El sistema deberá autenticar a los usuarios mediante nombre de usuario o correo electrónico y contraseña. | Alta | SEG-01 |
| RF-002 | El sistema deberá permitir cerrar la sesión de forma segura. | Alta | SEG-02 |
| RF-003 | El sistema deberá permitir a cada usuario cambiar su propia contraseña. | Media | SEG-03 |
| RF-004 | El sistema deberá permitir restablecer la contraseña de un usuario. | Media | SEG-04, USR-04 |
| RF-005 | El sistema deberá bloquear temporalmente una cuenta después de varios intentos fallidos de inicio de sesión. | Alta | SEG-05 |
| RF-006 | El sistema deberá registrar la fecha y hora del último acceso de cada usuario. | Media | SEG-06 |
| RF-007 | El sistema deberá impedir el acceso a módulos o funciones para los cuales el usuario no posee autorización, según sus roles y permisos. | Alta | SEG-07 |

### Usuarios, roles y permisos

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-008 | El sistema deberá permitir registrar, modificar y activar o desactivar usuarios. Los usuarios desactivados no podrán iniciar sesión. | Alta | USR-01, USR-02, USR-03 |
| RF-009 | El sistema deberá permitir asignar uno o varios roles a cada usuario. | Alta | USR-04 |
| RF-010 | El sistema deberá permitir consultar y buscar usuarios. | Media | USR-05 |
| RF-011 | El sistema deberá permitir administrar roles: registrarlos, modificarlos y activarlos o desactivarlos. | Alta | ROL-01, ROL-02, ROL-03 |
| RF-012 | El sistema deberá permitir asignar permisos a los roles y administrar los permisos disponibles. | Alta | ROL-04, PER-01, PER-02 |
| RF-013 | El sistema deberá implementar como mínimo los roles: Administrador, Recepcionista, Mecánico, Encargado de inventario, Vendedor, Cajero y Supervisor o Gerente. | Alta | ROL-01 |
| RF-014 | Los permisos deberán controlar como mínimo: consultar, registrar, modificar, eliminar o desactivar, aprobar diagnósticos, aprobar órdenes, registrar pagos, aplicar descuentos, anular ventas o facturas, consultar reportes y administrar usuarios, roles y permisos. | Alta | PER-01 |

### Clientes

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-015 | El sistema deberá permitir registrar clientes físicos o jurídicos con nombre, identificación, teléfono, correo y dirección. | Alta | CLI-01 |
| RF-016 | El sistema deberá permitir modificar y activar o desactivar clientes. | Media | CLI-02, CLI-03 |
| RF-017 | El sistema deberá permitir buscar clientes por nombre, identificación, teléfono o correo electrónico. | Media | CLI-04 |
| RF-018 | El sistema deberá permitir consultar el historial de vehículos, reparaciones, compras, facturas y pagos de un cliente. | Media | CLI-05, CLI-06, CLI-07 |

### Vehículos y catálogos

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-019 | El sistema deberá permitir registrar vehículos asociados a un cliente, incluyendo placa, VIN, marca, modelo, año, tipo, combustible, color, cilindraje, kilometraje y observaciones. | Alta | VEH-01 |
| RF-020 | El sistema deberá permitir modificar, activar o desactivar y consultar vehículos. | Media | VEH-02, VEH-03, VEH-04 |
| RF-021 | El sistema deberá permitir consultar el historial completo de un vehículo: servicios, diagnósticos, reparaciones, repuestos utilizados y kilometrajes. | Media | VEH-05 |
| RF-022 | El sistema deberá permitir administrar los catálogos de marcas, modelos, tipos de vehículo, tipos de combustible y categorías. No se deberá eliminar información de catálogo asociada a registros históricos; deberá usarse activación o desactivación. | Media | CAT-01 a CAT-05 |

### Citas y recepción

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-023 | El sistema deberá permitir registrar, reprogramar, confirmar, cancelar y cambiar el estado de las citas. | Media | CIT-01 a CIT-05 |
| RF-024 | El sistema deberá evitar asignar el mismo mecánico o espacio de trabajo a dos citas incompatibles en el mismo horario. | Alta | CIT-06 |
| RF-025 | El sistema deberá permitir consultar la agenda de citas. | Media | CIT-07 |
| RF-026 | El sistema deberá permitir registrar la recepción de un vehículo con número consecutivo único, incluyendo kilometraje, nivel de combustible, motivo, daños visibles, accesorios y persona que recibe. | Alta | REC-01 |
| RF-027 | El sistema deberá permitir adjuntar fotografías del vehículo a la recepción y consultar las recepciones. | Media | REC-02, REC-03 |

### Diagnóstico y cotización

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-028 | El sistema deberá permitir que uno o varios mecánicos registren el diagnóstico del vehículo con problemas, pruebas, causas, recomendaciones, servicios, repuestos, mano de obra, costo y fecha. | Alta | DIA-01, DIA-02, DIA-03 |
| RF-029 | El sistema deberá manejar los estados del diagnóstico: Pendiente, En revisión, Finalizado, Aprobado y Rechazado por el cliente. | Alta | DIA-05, DIA-07 |
| RF-030 | El sistema deberá permitir aprobar el diagnóstico únicamente a usuarios con el permiso correspondiente. | Alta | DIA-06 |
| RF-031 | El sistema deberá permitir modificar y consultar diagnósticos. | Media | DIA-04, DIA-08 |
| RF-032 | El sistema deberá permitir generar una cotización a partir del diagnóstico con servicios, mano de obra, repuestos, impuestos, descuentos, subtotal, total y fechas de emisión y vencimiento. | Alta | COT-01 |
| RF-033 | El sistema deberá permitir enviar, modificar, aprobar total o parcialmente y rechazar la cotización, guardando el usuario, la fecha y la hora de la resolución. | Alta | COT-02 a COT-05 |
| RF-034 | El sistema deberá permitir convertir una cotización aprobada en una orden de trabajo, y consultar cotizaciones. | Alta | COT-06, COT-07 |

### Órdenes de trabajo

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-035 | El sistema deberá generar una orden de trabajo con número consecutivo único una vez aprobada la cotización. | Alta | ORD-01 |
| RF-036 | El sistema deberá permitir aprobar la orden de trabajo únicamente a usuarios con el permiso correspondiente. | Alta | ORD-02 |
| RF-037 | El sistema deberá permitir asignar uno o varios mecánicos a la orden y registrar su actividad, fechas, horas trabajadas y costo por hora. | Alta | ORD-03, ORD-06 |
| RF-038 | El sistema deberá permitir registrar los servicios y repuestos autorizados y descontar del inventario los repuestos consumidos. | Alta | ORD-04, ORD-05, ORD-07 |
| RF-039 | El sistema deberá manejar los estados de la orden y conservar un historial de cambios de estado con usuario, fecha, hora y observación. | Alta | ORD-08, ORD-09 |
| RF-040 | El sistema deberá permitir consultar las órdenes de trabajo. | Media | ORD-10 |

### Empleados

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-041 | El sistema deberá permitir administrar empleados (registrar, modificar, cambiar estado laboral y consultar), incluyendo puesto, especialidad y usuario asociado cuando corresponda. | Media | EMP-01 a EMP-04 |

### Servicios, productos e inventario

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-042 | El sistema deberá permitir administrar el catálogo de servicios con código, nombre, descripción, categoría, precio base, tiempo estimado e impuestos. | Media | SRV-01, SRV-02, SRV-04 a SRV-06 |
| RF-043 | El sistema deberá permitir modificar el precio de los servicios únicamente a usuarios autorizados. | Alta | SRV-03 |
| RF-044 | El sistema deberá permitir administrar productos y repuestos con todos sus datos, indicando si corresponde a repuesto, herramienta, accesorio, lubricante u otro. | Alta | PRD-01 a PRD-03, PRD-07 |
| RF-045 | El sistema deberá permitir asociar un repuesto con marcas, modelos y años de vehículos compatibles, y administrar categorías y unidades de medida. | Media | PRD-04, PRD-05, PRD-06 |
| RF-046 | El sistema deberá controlar los movimientos de inventario (compra, venta, uso, devoluciones, ajustes, dañado, traslado) registrando existencia anterior y posterior. | Alta | INV-02 a INV-05 |
| RF-047 | El sistema deberá actualizar automáticamente las existencias al confirmar compras, ventas y consumos en órdenes. | Alta | INV-06 |
| RF-048 | El sistema no deberá permitir vender o utilizar una cantidad mayor a la existencia disponible, salvo autorización expresa; las existencias no podrán quedar negativas sin autorización. | Alta | INV-09 |
| RF-049 | El sistema deberá generar alertas cuando un producto alcance o se encuentre por debajo de la existencia mínima. | Media | INV-07 |
| RF-050 | El sistema deberá permitir administrar bodegas y consultar el kardex de movimientos. | Media | INV-01, INV-08 |

### Proveedores y compras

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-051 | El sistema deberá permitir administrar proveedores, sus contactos y los productos que suministran, y consultar sus compras y saldos pendientes. | Media | PRV-01 a PRV-07 |
| RF-052 | El sistema deberá permitir registrar compras de contado, a crédito o parcialmente pagadas, con detalle de productos, cantidades, costos, impuestos y descuentos. | Alta | CMP-01, CMP-03 |
| RF-053 | El sistema deberá actualizar automáticamente el inventario al confirmar una compra. | Alta | CMP-02 |
| RF-054 | El sistema deberá permitir anular compras con autorización y consultar las compras. | Media | CMP-04, CMP-05 |

### Ventas, facturación y pagos

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-055 | El sistema deberá permitir realizar ventas de productos sin asociarlas a una orden de trabajo, validando la existencia disponible y reduciendo automáticamente el inventario. | Alta | VTA-01, VTA-02, VTA-03 |
| RF-056 | El sistema deberá generar una factura o comprobante para la venta, permitir devoluciones y anulaciones con autorización, y conservar la información histórica de los precios aplicados. | Alta | VTA-04, VTA-05, VTA-06 |
| RF-057 | El sistema deberá permitir consultar las ventas. | Media | VTA-07 |
| RF-058 | El sistema deberá generar facturas relacionadas con órdenes de trabajo, ventas directas, servicios independientes o combinaciones, con número consecutivo único. | Alta | FAC-01 |
| RF-059 | El sistema deberá manejar los estados de la factura (Pendiente, Pagada, Parcialmente pagada, Anulada, Reembolsada). Las facturas pagadas no podrán eliminarse y solo podrán anularse mediante un proceso controlado y auditado. | Alta | FAC-02, FAC-03 |
| RF-060 | El sistema deberá permitir visualizar e imprimir la factura en formato PDF y consultar facturas. | Alta | FAC-04, FAC-05 |
| RF-061 | El sistema deberá permitir registrar pagos mediante efectivo, tarjeta, transferencia, Sinpe Móvil, crédito o combinación de varias formas de pago. | Alta | PAG-01, PAG-03 |
| RF-062 | El sistema deberá permitir pagos parciales, calcular automáticamente el saldo pendiente y consultar los pagos. | Alta | PAG-02, PAG-04, PAG-05 |

### Entrega y garantías

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-063 | El sistema deberá permitir registrar la entrega del vehículo con kilometraje de salida, confirmación de trabajos, recomendaciones, próxima fecha de servicio, estado de pago y aceptación del cliente. | Alta | ENT-01, ENT-02, ENT-03 |
| RF-064 | El sistema no deberá permitir marcar una orden como entregada si existen requisitos pendientes o la orden está en proceso, salvo autorización de un usuario con permisos especiales. | Alta | ENT-04 |
| RF-065 | El sistema deberá permitir registrar garantías de servicios, mano de obra, repuestos y productos, y consultar garantías. | Media | GAR-01, GAR-02 |
| RF-066 | El sistema deberá permitir registrar y resolver reclamos de garantía. | Media | GAR-03, GAR-04 |

### Notificaciones, reportes y panel

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-067 | El sistema deberá generar notificaciones internas (cotizaciones pendientes, vehículos listos, existencia mínima, citas próximas, facturas pendientes, saldos vencidos, garantías por vencer, órdenes atrasadas y repuestos pendientes) y, de manera opcional, enviarlas por correo. | Media | NOT-01 a NOT-04 |
| RF-068 | El sistema deberá generar como mínimo los 21 reportes definidos, con filtros por fechas, estados, clientes, empleados, productos y servicios. | Alta | REP-01 a REP-21 |
| RF-069 | Al menos tres reportes deberán incluir gráficos. | Media | REP-01 a REP-21 |
| RF-070 | El sistema deberá mostrar un panel principal según el rol del usuario, con indicadores y gráficos, respetando los permisos. | Media | PAN-01 a PAN-03 |

### Auditoría y configuración

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-071 | El sistema deberá mantener una bitácora de las acciones relevantes (accesos, intentos fallidos, cambios de usuarios, roles y precios, descuentos, ajustes de inventario, anulaciones y eliminaciones), registrando usuario, fecha, hora, dirección IP, módulo y valores anteriores y nuevos. | Alta | AUD-01 |
| RF-072 | El sistema deberá permitir consultar y filtrar la bitácora de auditoría. | Media | AUD-02, AUD-03 |
| RF-073 | El sistema deberá permitir configurar los parámetros generales del taller: datos, impuestos, moneda, formatos de numeración, límites de descuento, horarios, plazos de garantía, existencias mínimas y estados de los procesos. | Media | CFG-01 a CFG-06 |

### Reglas de negocio transversales

| ID | Requerimiento | Prioridad | Casos de uso |
| --- | --- | --- | --- |
| RF-074 | El sistema deberá generar un número consecutivo único para cada recepción, cotización, orden de trabajo, venta, compra y factura. | Alta | TRV-01 |
| RF-075 | El sistema deberá requerir autorización para aplicar descuentos superiores al límite establecido. | Alta | TRV-02 |
| RF-076 | El sistema deberá conservar el costo y el precio aplicados en cada operación, aunque posteriormente cambien. | Alta | TRV-04 |
| RF-077 | El sistema no deberá eliminar físicamente registros que formen parte de operaciones históricas; utilizará activación o desactivación. | Alta | — |
| RF-078 | El sistema deberá permitir búsquedas, filtros, ordenamiento y paginación en los listados. | Media | TRV-03 |

---

## 2. Requerimientos no funcionales

### Seguridad

| ID | Requerimiento | Prioridad |
| --- | --- | --- |
| RNF-001 | El sistema deberá utilizar un mecanismo de autenticación seguro basado en sesiones. | Alta |
| RNF-002 | Las contraseñas deberán almacenarse mediante funciones de resumen criptográfico (hash) y sal. | Alta |
| RNF-003 | El sistema deberá implementar autorización basada en roles y permisos, impidiendo el acceso a funciones no autorizadas. | Alta |
| RNF-004 | El sistema deberá evitar la inyección SQL. | Alta |
| RNF-005 | El sistema deberá evitar ataques de scripts maliciosos (XSS). | Alta |
| RNF-006 | El sistema deberá implementar protección contra solicitudes no autorizadas (CSRF). | Alta |
| RNF-007 | El sistema deberá utilizar sesiones seguras y, para el hosting público, comunicación cifrada mediante HTTPS. | Alta |

### Integridad y fiabilidad

| ID | Requerimiento | Prioridad |
| --- | --- | --- |
| RNF-008 | El sistema deberá utilizar transacciones en los procesos críticos: ventas, compras, inventario y facturación. | Alta |
| RNF-009 | El sistema deberá implementar control de errores y excepciones, mostrando mensajes claros. | Alta |
| RNF-010 | El sistema deberá aplicar validaciones tanto en el cliente como en el servidor. | Alta |
| RNF-011 | El sistema deberá garantizar la integridad de los datos mediante claves primarias, foráneas y restricciones de integridad. | Alta |

### Base de datos

| ID | Requerimiento | Prioridad |
| --- | --- | --- |
| RNF-012 | La base de datos deberá estar normalizada como mínimo hasta la tercera forma normal, con tipos de datos apropiados y sin duplicidad de información. | Alta |
| RNF-013 | La base de datos deberá incluir índices en los campos de búsqueda frecuente. | Media |
| RNF-014 | La base de datos deberá incluir procedimientos almacenados, funciones o vistas cuando corresponda. | Media |
| RNF-015 | La base de datos deberá incluir datos de prueba suficientes (mínimo: 50 clientes, 75 vehículos, 15 empleados, 10 usuarios, 7 roles, 30 permisos, 50 productos, 15 servicios, 10 proveedores, 100 órdenes, 150 movimientos de inventario, 100 ventas y 100 facturas). | Media |

### Usabilidad e interfaz

| ID | Requerimiento | Prioridad |
| --- | --- | --- |
| RNF-016 | El sistema deberá aplicar un diseño adaptable para computadoras, tabletas y teléfonos. | Alta |
| RNF-017 | El sistema deberá permitir búsquedas, filtros, ordenamiento y paginación. | Media |
| RNF-018 | El sistema deberá mostrar mensajes claros de éxito, advertencia y error. | Media |
| RNF-019 | El sistema deberá mostrar la información y las opciones respetando los permisos del rol del usuario. | Media |

### Rendimiento

| ID | Requerimiento | Prioridad |
| --- | --- | --- |
| RNF-020 | El sistema deberá paginar los listados extensos para mantener tiempos de respuesta razonables. | Media |
| RNF-021 | El sistema deberá responder a las operaciones habituales de consulta y registro en un tiempo aceptable para el usuario. | Media |

### Mantenibilidad y arquitectura

| ID | Requerimiento | Prioridad |
| --- | --- | --- |
| RNF-022 | El sistema deberá implementarse mediante una arquitectura web cliente-servidor con separación entre presentación, lógica de negocio y acceso a datos. | Alta |
| RNF-023 | El sistema deberá aplicar programación orientada a objetos. | Media |
| RNF-024 | El código deberá mantener nombres claros y consistentes e incluir comentarios únicamente donde sean necesarios. | Media |
| RNF-025 | El desarrollo deberá utilizar control de versiones mediante Git. | Alta |

### Portabilidad y disponibilidad

| ID | Requerimiento | Prioridad |
| --- | --- | --- |
| RNF-026 | El sistema deberá ser una aplicación web accesible desde navegadores modernos. | Alta |
| RNF-027 | El sistema deberá estar alojado en un hosting de acceso público. | Alta |

### Trazabilidad y auditoría

| ID | Requerimiento | Prioridad |
| --- | --- | --- |
| RNF-028 | El sistema deberá mantener una bitácora de auditoría de las acciones relevantes de los usuarios. | Alta |

### Calidad y pruebas

| ID | Requerimiento | Prioridad |
| --- | --- | --- |
| RNF-029 | El sistema deberá contar con pruebas documentadas de los flujos críticos: inicio de sesión, restricción de acceso por permisos, gestión de clientes y vehículos, citas, recepción, cotizaciones, órdenes, asignación de mecánicos, consumo de repuestos, inventario, compras, ventas, facturación, pagos parciales y completos, anulación controlada de documentos, reportes y validación de datos obligatorios. | Media |

---

## 3. Casos de uso

### Autenticación y control de acceso

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| SEG-01 | Iniciar sesión | Todos los usuarios | Autenticarse mediante nombre de usuario o correo electrónico y contraseña. |
| SEG-02 | Cerrar sesión | Todos los usuarios | Cerrar la sesión de forma segura. |
| SEG-03 | Cambiar contraseña propia | Todos los usuarios | Modificar la contraseña de la cuenta propia. |
| SEG-04 | Restablecer contraseña | Administrador | Restablecer la contraseña de un usuario. |
| SEG-05 | Bloquear cuenta por intentos fallidos | Sistema | Bloquear temporalmente la cuenta tras varios intentos fallidos de inicio de sesión. |
| SEG-06 | Registrar último acceso | Sistema | Guardar la fecha y hora del último acceso exitoso. |
| SEG-07 | Validar autorización por permisos | Sistema | Impedir el acceso a módulos o funciones para los cuales el usuario no posee permiso. Se incluye en la mayoría de los casos de uso. |

### Usuarios

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| USR-01 | Registrar usuario | Administrador | Crear una nueva cuenta de usuario. |
| USR-02 | Modificar usuario | Administrador | Actualizar la información de un usuario. |
| USR-03 | Activar o desactivar usuario | Administrador | Habilitar o inhabilitar el acceso de un usuario. |
| USR-04 | Asignar roles a usuario | Administrador | Relacionar uno o varios roles con un usuario. |
| USR-05 | Consultar usuarios | Administrador | Listar y buscar usuarios del sistema. |

### Roles y permisos

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| ROL-01 | Registrar rol | Administrador | Crear un nuevo rol de autorización. |
| ROL-02 | Modificar rol | Administrador | Actualizar los datos de un rol. |
| ROL-03 | Activar o desactivar rol | Administrador | Habilitar o inhabilitar un rol. |
| ROL-04 | Asignar permisos a rol | Administrador | Definir el conjunto de permisos de un rol. |
| ROL-05 | Consultar roles | Administrador | Listar los roles y sus permisos. |
| PER-01 | Registrar permiso | Administrador | Crear un permiso que controle una acción del sistema. |
| PER-02 | Modificar permiso | Administrador | Actualizar un permiso existente. |
| PER-03 | Consultar permisos | Administrador | Listar los permisos disponibles. |

### Clientes

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| CLI-01 | Registrar cliente | Recepcionista | Registrar un cliente físico o jurídico. |
| CLI-02 | Modificar cliente | Recepcionista | Actualizar los datos del cliente. |
| CLI-03 | Activar o desactivar cliente | Recepcionista | Habilitar o inhabilitar un cliente. |
| CLI-04 | Buscar cliente | Recepcionista, Vendedor | Buscar clientes por nombre, identificación, teléfono o correo electrónico. |
| CLI-05 | Consultar historial de vehículos | Recepcionista | Ver los vehículos asociados a un cliente. |
| CLI-06 | Consultar historial de reparaciones | Recepcionista | Ver las reparaciones realizadas al cliente. |
| CLI-07 | Consultar compras, facturas y pagos | Recepcionista, Cajero | Ver las compras, facturas y pagos del cliente. |

### Vehículos y catálogos

_No se permite eliminar información de catálogo asociada a registros históricos; en estos casos se utiliza la activación o desactivación._

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| VEH-01 | Registrar vehículo | Recepcionista | Registrar un vehículo y asociarlo a un cliente. |
| VEH-02 | Modificar vehículo | Recepcionista | Actualizar los datos del vehículo. |
| VEH-03 | Activar o desactivar vehículo | Recepcionista | Habilitar o inhabilitar un vehículo. |
| VEH-04 | Consultar vehículo | Recepcionista, Mecánico | Buscar y consultar la información de un vehículo. |
| VEH-05 | Consultar historial del vehículo | Recepcionista, Mecánico | Ver servicios, diagnósticos, reparaciones, repuestos utilizados y kilometrajes. |
| CAT-01 | Administrar marcas | Administrador, Encargado de inventario | Registrar, modificar y activar o desactivar marcas. |
| CAT-02 | Administrar modelos | Administrador, Encargado de inventario | Registrar, modificar y activar o desactivar modelos. |
| CAT-03 | Administrar tipos de vehículo | Administrador | Registrar, modificar y activar o desactivar tipos de vehículo. |
| CAT-04 | Administrar tipos de combustible | Administrador | Registrar, modificar y activar o desactivar tipos de combustible. |
| CAT-05 | Administrar categorías de vehículos | Administrador | Registrar, modificar y activar o desactivar categorías. |

### Citas y agenda

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| CIT-01 | Registrar cita | Recepcionista | Agendar una cita para un cliente y vehículo. |
| CIT-02 | Reprogramar cita | Recepcionista | Modificar la fecha, hora o asignación de una cita. |
| CIT-03 | Confirmar cita | Recepcionista | Marcar una cita como confirmada. |
| CIT-04 | Cancelar cita | Recepcionista | Cancelar una cita programada. |
| CIT-05 | Cambiar estado de cita | Recepcionista | Actualizar el estado (Atendida, Cliente ausente, etc.). |
| CIT-06 | Validar disponibilidad | Sistema | Evitar asignar el mismo mecánico o espacio a dos citas incompatibles en el mismo horario. |
| CIT-07 | Consultar agenda | Recepcionista | Visualizar la agenda de citas. |

### Recepción de vehículos

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| REC-01 | Registrar recepción | Recepcionista | Crear la recepción del vehículo al ingresar al taller; genera un número consecutivo único. |
| REC-02 | Adjuntar fotografías | Recepcionista | Agregar fotografías del estado del vehículo a la recepción. |
| REC-03 | Consultar recepción | Recepcionista, Mecánico | Ver el detalle de una recepción. |

### Diagnóstico mecánico

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| DIA-01 | Registrar diagnóstico | Mecánico | Registrar el diagnóstico del vehículo (problemas, pruebas, causas, recomendaciones, costos). |
| DIA-02 | Registrar servicios requeridos | Mecánico | Indicar los servicios necesarios según el diagnóstico. |
| DIA-03 | Registrar repuestos necesarios | Mecánico | Indicar los repuestos necesarios según el diagnóstico. |
| DIA-04 | Modificar diagnóstico | Mecánico | Actualizar un diagnóstico en revisión. |
| DIA-05 | Cambiar estado del diagnóstico | Mecánico, Supervisor / Gerente | Cambiar el estado (Pendiente, En revisión, Finalizado). |
| DIA-06 | Aprobar diagnóstico | Supervisor / Gerente | Aprobar un diagnóstico. Requiere el permiso correspondiente. |
| DIA-07 | Registrar rechazo del cliente | Recepcionista | Registrar el rechazo del diagnóstico por parte del cliente. |
| DIA-08 | Consultar diagnóstico | Mecánico, Recepcionista | Ver el detalle de un diagnóstico. |

### Cotizaciones

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| COT-01 | Generar cotización | Recepcionista | Generar una cotización a partir de un diagnóstico. |
| COT-02 | Modificar cotización | Recepcionista | Actualizar los detalles de una cotización. |
| COT-03 | Enviar cotización al cliente | Recepcionista | Enviar la cotización al cliente. |
| COT-04 | Aprobar cotización | Recepcionista, Supervisor / Gerente | Registrar la aprobación total o parcial; guarda usuario, fecha y hora. |
| COT-05 | Rechazar cotización | Recepcionista | Registrar el rechazo de la cotización; guarda usuario, fecha y hora. |
| COT-06 | Convertir cotización en orden | Recepcionista | Generar una orden de trabajo a partir de una cotización aprobada. |
| COT-07 | Consultar cotización | Recepcionista | Ver el detalle de una cotización. |

### Órdenes de trabajo

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| ORD-01 | Generar orden de trabajo | Recepcionista, Supervisor / Gerente | Crear la orden de trabajo con número consecutivo único. |
| ORD-02 | Aprobar orden de trabajo | Supervisor / Gerente | Aprobar la orden. Requiere el permiso correspondiente. |
| ORD-03 | Asignar mecánicos | Supervisor / Gerente, Recepcionista | Asignar uno o varios mecánicos a la orden. |
| ORD-04 | Registrar servicios autorizados | Recepcionista | Registrar los servicios autorizados en la orden. |
| ORD-05 | Registrar repuestos autorizados | Encargado de inventario, Recepcionista | Registrar los repuestos autorizados en la orden. |
| ORD-06 | Registrar actividad del empleado | Mecánico | Registrar actividad, fechas, horas trabajadas y estado por empleado. |
| ORD-07 | Consumir repuestos | Mecánico, Encargado de inventario | Descontar del inventario los repuestos utilizados en la orden. |
| ORD-08 | Cambiar estado de la orden | Mecánico, Supervisor / Gerente | Cambiar el estado de la orden; todo cambio queda en el historial. |
| ORD-09 | Consultar historial de estados | Supervisor / Gerente | Ver el historial de cambios de estado con usuario, fecha, hora y observación. |
| ORD-10 | Consultar orden de trabajo | Recepcionista, Mecánico, Supervisor / Gerente | Ver el detalle de una orden de trabajo. |

### Empleados

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| EMP-01 | Registrar empleado | Administrador | Registrar un empleado del taller. |
| EMP-02 | Modificar empleado | Administrador | Actualizar los datos del empleado. |
| EMP-03 | Cambiar estado laboral | Administrador | Activar, desactivar o suspender a un empleado. |
| EMP-04 | Consultar empleados | Administrador, Supervisor / Gerente | Listar y consultar empleados. |

### Servicios

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| SRV-01 | Registrar servicio | Administrador | Registrar un servicio ofrecido por el taller. |
| SRV-02 | Modificar servicio | Administrador | Actualizar los datos de un servicio. |
| SRV-03 | Modificar precio de servicio | Usuario autorizado | Cambiar el precio del servicio; sólo usuarios autorizados. |
| SRV-04 | Activar o desactivar servicio | Administrador | Habilitar o inhabilitar un servicio. |
| SRV-05 | Administrar categorías de servicio | Administrador | Registrar, modificar y activar o desactivar categorías. |
| SRV-06 | Consultar servicios | Todos los usuarios | Listar y consultar los servicios. |

### Productos y repuestos

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| PRD-01 | Registrar producto | Encargado de inventario | Registrar un producto o repuesto con sus datos y existencias. |
| PRD-02 | Modificar producto | Encargado de inventario | Actualizar los datos de un producto. |
| PRD-03 | Activar o desactivar producto | Encargado de inventario | Habilitar o inhabilitar un producto. |
| PRD-04 | Asociar compatibilidad | Encargado de inventario | Asociar un repuesto con marcas, modelos y años de vehículos compatibles. |
| PRD-05 | Administrar categorías de producto | Encargado de inventario | Registrar, modificar y activar o desactivar categorías. |
| PRD-06 | Administrar unidades de medida | Encargado de inventario | Registrar, modificar y activar o desactivar unidades de medida. |
| PRD-07 | Consultar productos | Todos los usuarios | Listar y buscar productos y repuestos. |

### Inventario

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| INV-01 | Administrar bodegas | Encargado de inventario | Registrar, modificar y activar o desactivar bodegas. |
| INV-02 | Registrar movimiento de inventario | Encargado de inventario, Sistema | Registrar un movimiento con existencia anterior y posterior. |
| INV-03 | Registrar ajuste de inventario | Encargado de inventario | Registrar ajustes positivos o negativos. Requiere permiso. |
| INV-04 | Registrar producto dañado | Encargado de inventario | Registrar la baja de producto dañado. |
| INV-05 | Trasladar entre bodegas | Encargado de inventario | Trasladar existencias de una bodega a otra. |
| INV-06 | Actualizar existencias automáticamente | Sistema | Actualizar existencias al confirmar compras, ventas o consumos en órdenes. |
| INV-07 | Generar alerta de existencia mínima | Sistema | Alertar cuando un producto alcance o baje de la existencia mínima. |
| INV-08 | Consultar movimientos | Encargado de inventario | Consultar el kardex y los movimientos de inventario. |
| INV-09 | Autorizar existencia negativa | Supervisor / Gerente | Autorizar vender o utilizar una cantidad mayor a la disponible. Extiende a la venta y al consumo. |

### Proveedores

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| PRV-01 | Registrar proveedor | Encargado de inventario | Registrar un proveedor. |
| PRV-02 | Modificar proveedor | Encargado de inventario | Actualizar los datos del proveedor. |
| PRV-03 | Activar o desactivar proveedor | Encargado de inventario | Habilitar o inhabilitar un proveedor. |
| PRV-04 | Asociar productos suministrados | Encargado de inventario | Relacionar los productos que suministra un proveedor. |
| PRV-05 | Registrar contactos | Encargado de inventario | Registrar personas de contacto del proveedor. |
| PRV-06 | Consultar compras del proveedor | Encargado de inventario | Ver las compras realizadas a un proveedor. |
| PRV-07 | Consultar saldos pendientes | Encargado de inventario | Ver los saldos pendientes con el proveedor. |

### Compras

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| CMP-01 | Registrar compra | Encargado de inventario | Registrar una compra de productos y repuestos. |
| CMP-02 | Confirmar compra | Encargado de inventario | Confirmar la compra; actualiza automáticamente el inventario. |
| CMP-03 | Registrar modalidad de pago | Encargado de inventario | Registrar la compra de contado, a crédito o parcialmente pagada. |
| CMP-04 | Anular compra | Supervisor / Gerente | Anular una compra de forma controlada. Requiere autorización. |
| CMP-05 | Consultar compras | Encargado de inventario | Listar y consultar compras. |

### Ventas

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| VTA-01 | Registrar venta | Vendedor | Registrar una venta de productos sin asociarla a una orden de trabajo. |
| VTA-02 | Validar existencia disponible | Sistema | Validar que exista suficiente inventario antes de confirmar la venta. |
| VTA-03 | Reducir inventario | Sistema | Reducir automáticamente el inventario al confirmar la venta. |
| VTA-04 | Generar comprobante de venta | Cajero | Generar la factura o comprobante de la venta. |
| VTA-05 | Registrar devolución | Vendedor, Supervisor / Gerente | Registrar la devolución de una venta. |
| VTA-06 | Anular venta | Supervisor / Gerente | Anular una venta. Requiere autorización. |
| VTA-07 | Consultar ventas | Vendedor, Cajero | Listar y consultar ventas. |

### Facturación

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| FAC-01 | Generar factura | Cajero | Generar una factura de orden de trabajo, venta directa, servicio o mixta. |
| FAC-02 | Cambiar estado de factura | Cajero, Sistema | Actualizar el estado (Pendiente, Pagada, Parcial, Reembolsada). |
| FAC-03 | Anular factura | Supervisor / Gerente | Anular una factura mediante un proceso controlado y auditado. |
| FAC-04 | Visualizar e imprimir factura | Cajero | Visualizar e imprimir la factura en formato PDF. |
| FAC-05 | Consultar facturas | Cajero, Recepcionista | Listar y consultar facturas. |

### Pagos

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| PAG-01 | Registrar pago | Cajero | Registrar un pago asociado a una factura. |
| PAG-02 | Registrar pago parcial | Cajero | Registrar un pago parcial de una factura. |
| PAG-03 | Registrar pago combinado | Cajero | Registrar un pago con combinación de varias formas de pago. |
| PAG-04 | Calcular saldo pendiente | Sistema | Calcular automáticamente el saldo pendiente de la factura. |
| PAG-05 | Consultar pagos | Cajero | Listar y consultar pagos. |

### Entrega del vehículo

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| ENT-01 | Registrar entrega | Recepcionista | Registrar la entrega del vehículo al cliente. |
| ENT-02 | Confirmar trabajos realizados | Recepcionista, Supervisor / Gerente | Confirmar los trabajos realizados antes de la entrega. |
| ENT-03 | Registrar aceptación del cliente | Recepcionista | Registrar la firma o aceptación del cliente. |
| ENT-04 | Autorizar entrega con pendientes | Supervisor / Gerente | Autorizar la entrega cuando existen requisitos pendientes. Requiere permiso especial. |

### Garantías

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| GAR-01 | Registrar garantía | Recepcionista | Registrar una garantía de servicio, mano de obra, repuesto o producto. |
| GAR-02 | Consultar garantía | Recepcionista, Supervisor / Gerente | Consultar las garantías vigentes. |
| GAR-03 | Registrar reclamo de garantía | Recepcionista | Registrar un reclamo de garantía. |
| GAR-04 | Resolver reclamo de garantía | Supervisor / Gerente | Registrar la resolución de un reclamo. |

### Notificaciones

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| NOT-01 | Generar notificaciones | Sistema | Generar notificaciones (cotizaciones pendientes, vehículos listos, existencia mínima, citas próximas, facturas pendientes, saldos vencidos, garantías por vencer, órdenes atrasadas, repuestos pendientes). |
| NOT-02 | Consultar notificaciones | Todos los usuarios | Ver las notificaciones dentro de la aplicación. |
| NOT-03 | Marcar notificación como leída | Todos los usuarios | Marcar una notificación como leída. |
| NOT-04 | Enviar notificación por correo | Sistema | Enviar la notificación por correo electrónico (opcional). |

### Reportes

_Todos los reportes requieren el permiso «Consultar reportes» y permiten filtros por fechas, estados, clientes, empleados, productos, servicios y otros criterios. Al menos tres incluyen gráficos. Actores típicos: Supervisor / Gerente y Administrador._

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| REP-01 | Trabajos realizados por período | Supervisor / Gerente | Reporte de trabajos realizados en un rango de fechas. |
| REP-02 | Trabajos realizados por mecánico | Supervisor / Gerente | Reporte de trabajos realizados por cada mecánico. |
| REP-03 | Horas trabajadas por empleado | Supervisor / Gerente | Reporte de horas trabajadas por empleado. |
| REP-04 | Servicios más solicitados | Supervisor / Gerente | Reporte de los servicios más solicitados. |
| REP-05 | Vehículos por marca y modelo | Supervisor / Gerente | Reporte de vehículos atendidos por marca y modelo. |
| REP-06 | Clientes con más visitas | Supervisor / Gerente | Reporte de clientes con mayor cantidad de visitas. |
| REP-07 | Clientes con mayor facturación | Supervisor / Gerente | Reporte de clientes con mayor facturación. |
| REP-08 | Ventas por período | Supervisor / Gerente | Reporte de ventas en un rango de fechas. |
| REP-09 | Ventas por vendedor | Supervisor / Gerente | Reporte de ventas por vendedor. |
| REP-10 | Ventas por categoría | Supervisor / Gerente | Reporte de ventas por categoría de producto. |
| REP-11 | Productos más vendidos | Supervisor / Gerente | Reporte de los productos más vendidos. |
| REP-12 | Productos con poca existencia | Supervisor / Gerente, Encargado de inventario | Reporte de productos con poca existencia. |
| REP-13 | Productos sin movimiento | Supervisor / Gerente, Encargado de inventario | Reporte de productos sin movimiento. |
| REP-14 | Compras por proveedor | Supervisor / Gerente | Reporte de compras por proveedor. |
| REP-15 | Ingresos por servicios | Supervisor / Gerente | Reporte de ingresos generados por servicios. |
| REP-16 | Ingresos por venta de productos | Supervisor / Gerente | Reporte de ingresos por venta de productos. |
| REP-17 | Facturas pendientes de pago | Supervisor / Gerente, Cajero | Reporte de facturas pendientes de pago. |
| REP-18 | Utilidad estimada por producto | Supervisor / Gerente | Reporte de utilidad estimada por producto. |
| REP-19 | Utilidad estimada por orden | Supervisor / Gerente | Reporte de utilidad estimada por orden de trabajo. |
| REP-20 | Estado de órdenes | Supervisor / Gerente | Reporte de órdenes pendientes, atrasadas y finalizadas. |
| REP-21 | Historial completo de vehículo | Supervisor / Gerente, Recepcionista | Reporte con el historial completo de un vehículo. |

### Panel principal

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| PAN-01 | Visualizar panel principal | Todos los usuarios | Mostrar el panel principal de acuerdo con el rol del usuario. |
| PAN-02 | Visualizar indicadores | Todos los usuarios | Mostrar indicadores (vehículos en taller, órdenes pendientes y atrasadas, citas del día, ventas del día, ingresos del mes, existencias mínimas, facturas pendientes, trabajos asignados), respetando los permisos. |
| PAN-03 | Visualizar gráficos | Todos los usuarios | Mostrar gráficos de ventas y servicios. |

### Auditoría

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| AUD-01 | Registrar evento en bitácora | Sistema | Registrar las acciones relevantes (accesos, cambios de precios, ajustes, anulaciones, etc.). Se incluye en las operaciones sensibles. |
| AUD-02 | Consultar bitácora | Administrador | Consultar la bitácora de auditoría. |
| AUD-03 | Filtrar bitácora | Administrador | Filtrar la bitácora por usuario, módulo, acción o fecha. |

### Configuración general

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| CFG-01 | Configurar datos del taller | Administrador | Configurar nombre, identificación jurídica, dirección, teléfono, correo y logotipo. |
| CFG-02 | Configurar impuestos y moneda | Administrador | Configurar porcentajes de impuestos y moneda. |
| CFG-03 | Configurar numeración | Administrador | Configurar los formatos de numeración de documentos. |
| CFG-04 | Configurar límites de descuento | Administrador | Configurar el límite de descuento sin autorización. |
| CFG-05 | Configurar horarios y garantías | Administrador | Configurar el horario de atención y los plazos de garantía. |
| CFG-06 | Configurar existencias y estados | Administrador | Configurar existencias mínimas predeterminadas y los estados de los procesos. |

### Casos de uso transversales

_Aplican de forma común a varios módulos mediante relaciones «include» y «extend»._

| Código | Caso de uso | Actor(es) | Descripción |
| --- | --- | --- | --- |
| TRV-01 | Generar número consecutivo | Sistema | Generar el consecutivo único de recepciones, cotizaciones, órdenes, ventas, compras y facturas. |
| TRV-02 | Aplicar descuento con autorización | Supervisor / Gerente | Autorizar descuentos superiores al límite establecido. Requiere el permiso «Aplicar descuentos». |
| TRV-03 | Buscar, filtrar y paginar | Todos los usuarios | Realizar búsquedas, filtros, ordenamiento y paginación en los listados. |
| TRV-04 | Conservar precios históricos | Sistema | Conservar el costo y el precio aplicados en cada operación, aunque cambien posteriormente. |