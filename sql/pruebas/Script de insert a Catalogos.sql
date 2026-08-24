/* ============================================================
   DATOS DE CATÁLOGOS
   BASE: tiusr23pl_TallerMecanicoDB
   Este script SOLO inserta datos en tablas de catálogo.
   No inserta clientes, empleados, vehículos, órdenes,
   ventas, facturas, compras, etc.

   Cambios respecto a la versión anterior:
   - Se eliminó el INSERT a "TiposIdentificaciones": esa tabla
     NO existe en el schema. El tipo de identificación de
     Proveedores es un CHECK ('Fisica','Juridica'), no un catálogo.
   - Se agregó el llenado de "PuestosEmpleados", que existe en el
     schema (Empleados.PuestoEmpleadoID es NOT NULL) pero no se
     estaba llenando.
   - Se amplió "Permisos" para cubrir explícitamente todas las
     acciones mínimas del requerimiento 2 (consultar, registrar,
     modificar, eliminar/desactivar, aprobar diagnósticos, aprobar
     órdenes de trabajo, registrar pagos, aplicar descuentos,
     anular ventas/facturas, consultar reportes, administrar
     usuarios/roles/permisos) y todos los módulos mínimos
     (proveedores, compras, garantías, configuración general, etc.)
   ============================================================ */

USE tiusr23pl_TallerMecanicoDB;
GO


/* ============================================================
   1. ROLES
   Requerimiento: mínimo 7 roles
   ============================================================ */

INSERT INTO Roles (Nombre, Descripcion)
SELECT v.Nombre, v.Descripcion
FROM (VALUES
    ('Administrador', 'Acceso completo al sistema'),
    ('Recepcionista', 'Gestiona clientes, vehículos, citas y recepciones'),
    ('Mecánico', 'Gestiona diagnósticos y trabajos mecánicos'),
    ('Encargado de inventario', 'Gestiona productos, repuestos e inventario'),
    ('Vendedor', 'Gestiona ventas de productos y repuestos'),
    ('Cajero', 'Gestiona pagos y cobros'),
    ('Supervisor o gerente', 'Supervisa operaciones y consulta reportes')
) v(Nombre, Descripcion)
WHERE NOT EXISTS (
    SELECT 1
    FROM Roles r
    WHERE r.Nombre = v.Nombre
);
GO


/* ============================================================
   2. PERMISOS
   Requerimiento: mínimo 30 permisos, cubriendo como mínimo:
   consultar, registrar, modificar, eliminar/desactivar,
   aprobar diagnósticos, aprobar órdenes de trabajo, registrar
   pagos, aplicar descuentos, anular ventas/facturas, consultar
   reportes y administrar usuarios/roles/permisos.
   ============================================================ */

INSERT INTO Permisos (Codigo, Nombre, Descripcion, ModuloRuta)
SELECT
    v.Codigo,
    v.Nombre,
    v.Descripcion,
    v.ModuloRuta
FROM (VALUES

    -- Usuarios
    ('USU_CONSULTAR', 'Consultar usuarios',
     'Permite consultar usuarios', '/usuarios'),
    ('USU_REGISTRAR', 'Registrar usuarios',
     'Permite registrar nuevos usuarios', '/usuarios'),
    ('USU_MODIFICAR', 'Modificar usuarios',
     'Permite modificar datos de usuarios', '/usuarios'),
    ('USU_DESACTIVAR', 'Activar o desactivar usuarios',
     'Permite activar o desactivar usuarios', '/usuarios'),
    ('USU_RESET_PASSWORD', 'Restablecer contraseñas',
     'Permite restablecer o forzar el cambio de contraseñas', '/usuarios'),

    -- Roles y permisos
    ('ROL_ADMINISTRAR', 'Administrar roles',
     'Permite crear, modificar y desactivar roles', '/roles'),
    ('PER_ADMINISTRAR', 'Administrar permisos',
     'Permite asignar y administrar permisos', '/permisos'),

    -- Clientes
    ('CLI_CONSULTAR', 'Consultar clientes',
     'Permite consultar clientes', '/clientes'),
    ('CLI_REGISTRAR', 'Registrar clientes',
     'Permite registrar clientes', '/clientes'),
    ('CLI_MODIFICAR', 'Modificar clientes',
     'Permite modificar datos de clientes', '/clientes'),
    ('CLI_DESACTIVAR', 'Activar o desactivar clientes',
     'Permite activar o desactivar clientes', '/clientes'),

    -- Vehículos
    ('VEH_CONSULTAR', 'Consultar vehículos',
     'Permite consultar vehículos', '/vehiculos'),
    ('VEH_REGISTRAR', 'Registrar vehículos',
     'Permite registrar vehículos', '/vehiculos'),
    ('VEH_MODIFICAR', 'Modificar vehículos',
     'Permite modificar datos de vehículos', '/vehiculos'),
    ('VEH_DESACTIVAR', 'Activar o desactivar vehículos',
     'Permite activar o desactivar vehículos', '/vehiculos'),

    -- Catálogos de vehículos (marcas, modelos, tipos, categorías)
    ('CATVEH_ADMINISTRAR', 'Administrar catálogos de vehículos',
     'Permite administrar marcas, modelos, tipos y categorías de vehículos', '/catalogos-vehiculos'),

    -- Empleados
    ('EMP_CONSULTAR', 'Consultar empleados',
     'Permite consultar empleados', '/empleados'),
    ('EMP_REGISTRAR', 'Registrar empleados',
     'Permite registrar empleados', '/empleados'),
    ('EMP_MODIFICAR', 'Modificar empleados',
     'Permite modificar datos de empleados', '/empleados'),
    ('EMP_ASIGNAR', 'Asignar empleados a trabajos',
     'Permite asignar empleados a órdenes de trabajo', '/empleados'),

    -- Citas
    ('CIT_ADMINISTRAR', 'Administrar citas',
     'Permite programar, confirmar y cancelar citas', '/citas'),

    -- Recepción de vehículos
    ('REC_ADMINISTRAR', 'Administrar recepciones',
     'Permite registrar recepciones de vehículos', '/recepciones'),

    -- Diagnósticos
    ('DIA_REGISTRAR', 'Registrar diagnósticos',
     'Permite registrar diagnósticos mecánicos', '/diagnosticos'),
    ('DIA_APROBAR', 'Aprobar diagnósticos',
     'Permite aprobar o rechazar diagnósticos', '/diagnosticos'),

    -- Cotizaciones
    ('COT_ADMINISTRAR', 'Administrar cotizaciones',
     'Permite crear y modificar cotizaciones', '/cotizaciones'),
    ('COT_APROBAR', 'Aprobar cotizaciones',
     'Permite aprobar o rechazar cotizaciones', '/cotizaciones'),

    -- Órdenes de trabajo
    ('OT_CONSULTAR', 'Consultar órdenes de trabajo',
     'Permite consultar órdenes de trabajo', '/ordenes-trabajo'),
    ('OT_REGISTRAR', 'Registrar órdenes de trabajo',
     'Permite registrar órdenes de trabajo', '/ordenes-trabajo'),
    ('OT_MODIFICAR', 'Modificar órdenes de trabajo',
     'Permite modificar órdenes de trabajo', '/ordenes-trabajo'),
    ('OT_APROBAR', 'Aprobar órdenes de trabajo',
     'Permite aprobar órdenes de trabajo', '/ordenes-trabajo'),

    -- Servicios (catálogo comercial)
    ('SER_CONSULTAR', 'Consultar servicios',
     'Permite consultar el catálogo de servicios', '/servicios'),
    ('SER_ADMINISTRAR', 'Administrar servicios',
     'Permite registrar y modificar servicios', '/servicios'),
    ('SER_PRECIO_MODIFICAR', 'Modificar precios de servicios',
     'Permite modificar el precio base de los servicios', '/servicios'),

    -- Productos y repuestos
    ('PRO_CONSULTAR', 'Consultar productos',
     'Permite consultar productos y repuestos', '/productos'),
    ('PRO_ADMINISTRAR', 'Administrar productos',
     'Permite registrar y modificar productos y repuestos', '/productos'),
    ('PRO_PRECIO_MODIFICAR', 'Modificar precios de productos',
     'Permite modificar el precio de venta de productos', '/productos'),
    ('PRO_DESACTIVAR', 'Activar o desactivar productos',
     'Permite activar o desactivar productos', '/productos'),

    -- Inventario
    ('INV_CONSULTAR', 'Consultar inventario',
     'Permite consultar existencias y movimientos de inventario', '/inventario'),
    ('INV_AJUSTAR', 'Ajustar inventario',
     'Permite registrar ajustes de inventario', '/inventario'),
    ('INV_AUTORIZAR_NEGATIVO', 'Autorizar existencias negativas',
     'Permite autorizar ventas o usos que dejen existencias negativas', '/inventario'),

    -- Proveedores
    ('PROV_CONSULTAR', 'Consultar proveedores',
     'Permite consultar proveedores', '/proveedores'),
    ('PROV_ADMINISTRAR', 'Administrar proveedores',
     'Permite registrar y modificar proveedores', '/proveedores'),

    -- Compras
    ('COM_CONSULTAR', 'Consultar compras',
     'Permite consultar compras realizadas', '/compras'),
    ('COM_REGISTRAR', 'Registrar compras',
     'Permite registrar compras a proveedores', '/compras'),

    -- Ventas
    ('VEN_ADMINISTRAR', 'Administrar ventas',
     'Permite registrar y administrar ventas', '/ventas'),
    ('VEN_ANULAR', 'Anular ventas',
     'Permite anular ventas con autorización', '/ventas'),

    -- Facturación
    ('FAC_ADMINISTRAR', 'Administrar facturas',
     'Permite emitir y administrar facturas', '/facturas'),
    ('FAC_ANULAR', 'Anular facturas',
     'Permite anular facturas mediante un proceso controlado', '/facturas'),

    -- Pagos
    ('PAG_REGISTRAR', 'Registrar pagos',
     'Permite registrar pagos parciales o completos', '/pagos'),

    -- Descuentos
    ('DES_APLICAR', 'Aplicar descuentos',
     'Permite aplicar descuentos autorizados', '/ventas'),

    -- Garantías
    ('GAR_ADMINISTRAR', 'Administrar garantías',
     'Permite registrar garantías y reclamos de garantía', '/garantias'),

    -- Reportes
    ('REP_CONSULTAR', 'Consultar reportes',
     'Permite consultar reportes del sistema', '/reportes'),

    -- Auditoría
    ('AUD_CONSULTAR', 'Consultar auditoría',
     'Permite consultar la bitácora de auditoría', '/auditoria'),

    -- Configuración general
    ('CONF_ADMINISTRAR', 'Administrar configuración general',
     'Permite modificar la configuración general del taller', '/configuracion')

) v(Codigo, Nombre, Descripcion, ModuloRuta)
WHERE NOT EXISTS (
    SELECT 1
    FROM Permisos p
    WHERE p.Codigo = v.Codigo
);
GO


/* ============================================================
   3. PUESTOS DE EMPLEADOS
   Requerido por Empleados.PuestoEmpleadoID (NOT NULL, FK)
   ============================================================ */

INSERT INTO PuestosEmpleados (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('GERENTE', 'Gerente general'),
    ('SUPERVISOR', 'Supervisor de taller'),
    ('RECEPCIONISTA', 'Recepcionista'),
    ('MECANICO_GENERAL', 'Mecánico general'),
    ('MECANICO_ESPECIALISTA', 'Mecánico especialista'),
    ('TECNICO_ELECTRICO', 'Técnico electricista'),
    ('ENCARGADO_INVENTARIO', 'Encargado de inventario'),
    ('VENDEDOR', 'Vendedor'),
    ('CAJERO', 'Cajero'),
    ('ASISTENTE_ADMIN', 'Asistente administrativo')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM PuestosEmpleados p
    WHERE p.Codigo = v.Codigo
);
GO


/* ============================================================
   4. MARCAS DE VEHÍCULOS
   ============================================================ */

INSERT INTO MarcasVehiculos (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Toyota'),
    ('Honda'),
    ('Nissan'),
    ('Hyundai'),
    ('Kia'),
    ('Ford'),
    ('Chevrolet'),
    ('Mazda'),
    ('Mitsubishi'),
    ('Volkswagen'),
    ('Suzuki'),
    ('Subaru'),
    ('BMW'),
    ('Mercedes-Benz'),
    ('Audi')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM MarcasVehiculos m
    WHERE m.Nombre = v.Nombre
);
GO


/* ============================================================
   5. MODELOS DE VEHÍCULOS
   ============================================================ */

INSERT INTO ModelosVehiculos (MarcaID, Nombre)
SELECT m.MarcaVehiculoID, v.Modelo
FROM (VALUES
    ('Toyota', 'Corolla'),
    ('Toyota', 'Yaris'),
    ('Toyota', 'Hilux'),
    ('Toyota', 'RAV4'),

    ('Honda', 'Civic'),
    ('Honda', 'Accord'),
    ('Honda', 'CR-V'),
    ('Honda', 'HR-V'),

    ('Nissan', 'Sentra'),
    ('Nissan', 'Versa'),
    ('Nissan', 'Frontier'),
    ('Nissan', 'X-Trail'),

    ('Hyundai', 'Accent'),
    ('Hyundai', 'Elantra'),
    ('Hyundai', 'Tucson'),
    ('Hyundai', 'Santa Fe'),

    ('Kia', 'Rio'),
    ('Kia', 'Sportage'),
    ('Kia', 'Sorento'),

    ('Ford', 'Ranger'),
    ('Ford', 'Escape'),
    ('Ford', 'Explorer'),

    ('Chevrolet', 'Spark'),
    ('Chevrolet', 'Tracker'),
    ('Chevrolet', 'Captiva'),

    ('Mazda', 'Mazda 2'),
    ('Mazda', 'Mazda 3'),
    ('Mazda', 'CX-5'),

    ('Mitsubishi', 'L200'),
    ('Mitsubishi', 'Outlander'),

    ('Volkswagen', 'Jetta'),
    ('Volkswagen', 'Tiguan'),

    ('Suzuki', 'Swift'),
    ('Suzuki', 'Vitara'),

    ('Subaru', 'Forester'),
    ('Subaru', 'Impreza'),

    ('BMW', 'Serie 3'),
    ('BMW', 'X3'),

    ('Mercedes-Benz', 'Clase C'),
    ('Mercedes-Benz', 'GLC'),

    ('Audi', 'A3'),
    ('Audi', 'Q5')
) v(Marca, Modelo)
INNER JOIN MarcasVehiculos m
    ON m.Nombre = v.Marca
WHERE NOT EXISTS (
    SELECT 1
    FROM ModelosVehiculos mv
    WHERE mv.MarcaID = m.MarcaVehiculoID
      AND mv.Nombre = v.Modelo
);
GO


/* ============================================================
   6. TIPOS DE VEHÍCULOS
   ============================================================ */

INSERT INTO TiposVehiculos (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Automóvil'),
    ('Sedán'),
    ('Hatchback'),
    ('SUV'),
    ('Pick-up'),
    ('Camioneta'),
    ('Motocicleta'),
    ('Van'),
    ('Microbús'),
    ('Camión')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM TiposVehiculos t
    WHERE t.Nombre = v.Nombre
);
GO


/* ============================================================
   7. CATEGORÍAS DE VEHÍCULOS
   ============================================================ */

INSERT INTO CategoriasVehiculos (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Particular'),
    ('Comercial'),
    ('Carga'),
    ('Transporte de pasajeros'),
    ('Trabajo pesado'),
    ('Motocicleta')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM CategoriasVehiculos c
    WHERE c.Nombre = v.Nombre
);
GO


/* ============================================================
   8. TIPOS DE COMBUSTIBLE
   ============================================================ */

INSERT INTO TiposCombustibles (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Gasolina'),
    ('Diésel'),
    ('Híbrido'),
    ('Eléctrico'),
    ('Gas LP')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM TiposCombustibles t
    WHERE t.Nombre = v.Nombre
);
GO


/* ============================================================
   9. ESTADOS DE CITAS
   ============================================================ */

INSERT INTO EstadosCitas (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('PROGRAMADA', 'Programada'),
    ('CONFIRMADA', 'Confirmada'),
    ('ATENDIDA', 'Atendida'),
    ('CANCELADA', 'Cancelada'),
    ('REPROGRAMADA', 'Reprogramada'),
    ('AUSENTE', 'Cliente ausente')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosCitas e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   10. ESTADOS DE ÓRDENES DE TRABAJO
   ============================================================ */

INSERT INTO EstadosOrdenesTrabajo (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('REGISTRADA', 'Registrada'),
    ('PENDIENTE_APROBACION', 'Pendiente de aprobación'),
    ('APROBADA', 'Aprobada'),
    ('EN_PROCESO', 'En proceso'),
    ('ESPERA_REPUESTOS', 'En espera de repuestos'),
    ('SUSPENDIDA', 'Suspendida'),
    ('FINALIZADA', 'Finalizada'),
    ('FACTURADA', 'Facturada'),
    ('ENTREGADA', 'Entregada'),
    ('CANCELADA', 'Cancelada')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosOrdenesTrabajo e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   11. ESTADOS DE DIAGNÓSTICOS
   ============================================================ */

INSERT INTO EstadosDiagnosticos (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('PENDIENTE', 'Pendiente'),
    ('EN_REVISION', 'En revisión'),
    ('FINALIZADO', 'Finalizado'),
    ('APROBADO', 'Aprobado'),
    ('RECHAZADO', 'Rechazado por el cliente')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosDiagnosticos e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   12. ESTADOS DE COTIZACIONES
   ============================================================ */

INSERT INTO EstadosCotizaciones (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('PENDIENTE', 'Pendiente'),
    ('ENVIADA', 'Enviada'),
    ('APROBADA', 'Aprobada'),
    ('APROBADA_PARCIAL', 'Aprobada parcialmente'),
    ('RECHAZADA', 'Rechazada'),
    ('MODIFICADA', 'Modificada'),
    ('VENCIDA', 'Vencida'),
    ('CONVERTIDA_OT', 'Convertida en orden de trabajo')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosCotizaciones e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   13. ESTADOS DE FACTURAS
   ============================================================ */

INSERT INTO EstadosFacturas (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('PENDIENTE', 'Pendiente'),
    ('PAGADA', 'Pagada'),
    ('PARCIAL', 'Parcialmente pagada'),
    ('ANULADA', 'Anulada'),
    ('REEMBOLSADA', 'Reembolsada')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosFacturas e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   14. ESTADOS DE VENTAS
   ============================================================ */

INSERT INTO EstadosVentas (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('PENDIENTE', 'Pendiente'),
    ('CONFIRMADA', 'Confirmada'),
    ('PAGADA', 'Pagada'),
    ('ANULADA', 'Anulada'),
    ('DEVUELTA', 'Devuelta')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosVentas e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   15. ESTADOS DE COMPRAS
   ============================================================ */

INSERT INTO EstadosCompras (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('PENDIENTE', 'Pendiente'),
    ('CONFIRMADA', 'Confirmada'),
    ('PARCIAL', 'Parcialmente pagada'),
    ('PAGADA', 'Pagada'),
    ('ANULADA', 'Anulada')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosCompras e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   16. TIPOS DE MOVIMIENTO DE INVENTARIO
   ============================================================ */

INSERT INTO TiposMovimientosInventario (Codigo, Nombre, Factor)
SELECT v.Codigo, v.Nombre, v.Factor
FROM (VALUES
    ('COMPRA', 'Compra', 1),
    ('VENTA', 'Venta', -1),
    ('USO_OT', 'Uso en orden de trabajo', -1),
    ('DEV_CLIENTE', 'Devolución de cliente', 1),
    ('DEV_PROVEEDOR', 'Devolución a proveedor', -1),
    ('AJUSTE_POS', 'Ajuste positivo', 1),
    ('AJUSTE_NEG', 'Ajuste negativo', -1),
    ('DANADO', 'Producto dañado', -1),
    ('TRASLADO', 'Traslado entre bodegas', 0)
) v(Codigo, Nombre, Factor)
WHERE NOT EXISTS (
    SELECT 1
    FROM TiposMovimientosInventario t
    WHERE t.Codigo = v.Codigo
);
GO


/* ============================================================
   17. ESTADOS DE GARANTÍAS
   ============================================================ */

INSERT INTO EstadosGarantias (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('ACTIVA', 'Activa'),
    ('VENCIDA', 'Vencida'),
    ('CANCELADA', 'Cancelada'),
    ('UTILIZADA', 'Utilizada')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosGarantias e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   18. ESTADOS DE RECLAMOS DE GARANTÍA
   ============================================================ */

INSERT INTO EstadosReclamosGarantias (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('REGISTRADO', 'Registrado'),
    ('EN_REVISION', 'En revisión'),
    ('APROBADO', 'Aprobado'),
    ('RECHAZADO', 'Rechazado'),
    ('RESUELTO', 'Resuelto'),
    ('CERRADO', 'Cerrado')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosReclamosGarantias e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   19. ESTADOS DE ACTIVIDADES DE ÓRDENES DE TRABAJO
   ============================================================ */

INSERT INTO EstadosActividadesOrdenesTrabajo (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('PENDIENTE', 'Pendiente'),
    ('EN_PROCESO', 'En proceso'),
    ('FINALIZADA', 'Finalizada'),
    ('CANCELADA', 'Cancelada')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosActividadesOrdenesTrabajo e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   20. ESTADOS DE PAGOS
   ============================================================ */

INSERT INTO EstadosPagos (Codigo, Nombre)
SELECT v.Codigo, v.Nombre
FROM (VALUES
    ('PENDIENTE', 'Pendiente'),
    ('APLICADO', 'Aplicado'),
    ('ANULADO', 'Anulado'),
    ('REEMBOLSADO', 'Reembolsado')
) v(Codigo, Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM EstadosPagos e
    WHERE e.Codigo = v.Codigo
);
GO


/* ============================================================
   21. CATEGORÍAS DE SERVICIOS
   ============================================================ */

INSERT INTO CategoriasServicios (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Mantenimiento'),
    ('Motor'),
    ('Transmisión'),
    ('Frenos'),
    ('Suspensión'),
    ('Dirección'),
    ('Sistema eléctrico'),
    ('Diagnóstico'),
    ('Neumáticos'),
    ('Aire acondicionado')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM CategoriasServicios c
    WHERE c.Nombre = v.Nombre
);
GO


/* ============================================================
   22. CATEGORÍAS DE PRODUCTOS
   ============================================================ */

INSERT INTO CategoriasProductos (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Aceites y lubricantes'),
    ('Filtros'),
    ('Frenos'),
    ('Suspensión'),
    ('Motor'),
    ('Transmisión'),
    ('Sistema eléctrico'),
    ('Neumáticos'),
    ('Accesorios'),
    ('Herramientas')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM CategoriasProductos c
    WHERE c.Nombre = v.Nombre
);
GO


/* ============================================================
   23. TIPOS DE PRODUCTOS
   ============================================================ */

INSERT INTO TiposProductos (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Repuesto'),
    ('Herramienta'),
    ('Accesorio'),
    ('Lubricante'),
    ('Consumible'),
    ('Otro')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM TiposProductos t
    WHERE t.Nombre = v.Nombre
);
GO


/* ============================================================
   24. UNIDADES DE MEDIDA
   ============================================================ */

INSERT INTO UnidadesMedida (Nombre, Abreviatura)
SELECT v.Nombre, v.Abreviatura
FROM (VALUES
    ('Unidad', 'und'),
    ('Litro', 'L'),
    ('Mililitro', 'ml'),
    ('Kilogramo', 'kg'),
    ('Gramo', 'g'),
    ('Metro', 'm'),
    ('Juego', 'jgo'),
    ('Par', 'par'),
    ('Galón', 'gal')
) v(Nombre, Abreviatura)
WHERE NOT EXISTS (
    SELECT 1
    FROM UnidadesMedida u
    WHERE u.Nombre = v.Nombre
       OR u.Abreviatura = v.Abreviatura
);
GO


/* ============================================================
   25. MARCAS DE PRODUCTOS
   ============================================================ */

INSERT INTO MarcasProductos (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Bosch'),
    ('Mobil'),
    ('Castrol'),
    ('Valvoline'),
    ('Shell'),
    ('Brembo'),
    ('Denso'),
    ('NGK'),
    ('Monroe'),
    ('Gates'),
    ('SKF'),
    ('ACDelco'),
    ('Mann-Filter'),
    ('K&N'),
    ('Michelin')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM MarcasProductos m
    WHERE m.Nombre = v.Nombre
);
GO


/* ============================================================
   26. FORMAS DE PAGO
   ============================================================ */

INSERT INTO FormasPago (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Efectivo'),
    ('Tarjeta'),
    ('Transferencia'),
    ('SINPE Móvil'),
    ('Crédito'),
    ('Combinado')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM FormasPago f
    WHERE f.Nombre = v.Nombre
);
GO


/* ============================================================
   27. IMPUESTOS
   ============================================================ */

INSERT INTO Impuestos (Nombre, Porcentaje)
SELECT v.Nombre, v.Porcentaje
FROM (VALUES
    ('Exento', 0.00),
    ('IVA 13%', 13.00),
    ('IVA 4%', 4.00),
    ('IVA 2%', 2.00),
    ('IVA 1%', 1.00)
) v(Nombre, Porcentaje)
WHERE NOT EXISTS (
    SELECT 1
    FROM Impuestos i
    WHERE i.Nombre = v.Nombre
);
GO


/* ============================================================
   28. BODEGAS
   ============================================================ */

INSERT INTO Bodegas (Nombre, Ubicacion)
SELECT v.Nombre, v.Ubicacion
FROM (VALUES
    ('Bodega principal', 'Área principal de almacenamiento'),
    ('Bodega de repuestos', 'Área de repuestos'),
    ('Bodega de lubricantes', 'Área de lubricantes y aceites')
) v(Nombre, Ubicacion)
WHERE NOT EXISTS (
    SELECT 1
    FROM Bodegas b
    WHERE b.Nombre = v.Nombre
);
GO


/* ============================================================
   29. TIPOS DE COBERTURA DE GARANTÍA
   ============================================================ */

INSERT INTO TiposCoberturasGarantias (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Repuesto'),
    ('Mano de obra'),
    ('Servicio'),
    ('Producto vendido'),
    ('Repuesto y mano de obra')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM TiposCoberturasGarantias t
    WHERE t.Nombre = v.Nombre
);
GO


/* ============================================================
   30. TIPOS DE NOTIFICACIONES
   ============================================================ */

INSERT INTO TiposNotificaciones (Nombre)
SELECT v.Nombre
FROM (VALUES
    ('Cotización pendiente de aprobación'),
    ('Vehículo listo para entrega'),
    ('Producto con existencia mínima'),
    ('Cita próxima'),
    ('Factura pendiente de pago'),
    ('Saldo vencido'),
    ('Garantía próxima a vencer'),
    ('Orden atrasada'),
    ('Repuesto pendiente de recibir')
) v(Nombre)
WHERE NOT EXISTS (
    SELECT 1
    FROM TiposNotificaciones t
    WHERE t.Nombre = v.Nombre
);
GO


/* ============================================================
   VERIFICACIÓN
   ============================================================ */

SELECT 'Roles' AS Tabla, COUNT(*) AS Registros FROM Roles
UNION ALL
SELECT 'Permisos', COUNT(*) FROM Permisos
UNION ALL
SELECT 'PuestosEmpleados', COUNT(*) FROM PuestosEmpleados
UNION ALL
SELECT 'MarcasVehiculos', COUNT(*) FROM MarcasVehiculos
UNION ALL
SELECT 'ModelosVehiculos', COUNT(*) FROM ModelosVehiculos
UNION ALL
SELECT 'TiposVehiculos', COUNT(*) FROM TiposVehiculos
UNION ALL
SELECT 'CategoriasVehiculos', COUNT(*) FROM CategoriasVehiculos
UNION ALL
SELECT 'TiposCombustibles', COUNT(*) FROM TiposCombustibles
UNION ALL
SELECT 'EstadosCitas', COUNT(*) FROM EstadosCitas
UNION ALL
SELECT 'EstadosOrdenesTrabajo', COUNT(*) FROM EstadosOrdenesTrabajo
UNION ALL
SELECT 'EstadosDiagnosticos', COUNT(*) FROM EstadosDiagnosticos
UNION ALL
SELECT 'EstadosCotizaciones', COUNT(*) FROM EstadosCotizaciones
UNION ALL
SELECT 'EstadosFacturas', COUNT(*) FROM EstadosFacturas
UNION ALL
SELECT 'EstadosVentas', COUNT(*) FROM EstadosVentas
UNION ALL
SELECT 'EstadosCompras', COUNT(*) FROM EstadosCompras
UNION ALL
SELECT 'TiposMovimientosInventario', COUNT(*) FROM TiposMovimientosInventario
UNION ALL
SELECT 'EstadosGarantias', COUNT(*) FROM EstadosGarantias
UNION ALL
SELECT 'EstadosReclamosGarantias', COUNT(*) FROM EstadosReclamosGarantias
UNION ALL
SELECT 'EstadosActividadesOrdenesTrabajo', COUNT(*) FROM EstadosActividadesOrdenesTrabajo
UNION ALL
SELECT 'EstadosPagos', COUNT(*) FROM EstadosPagos
UNION ALL
SELECT 'CategoriasServicios', COUNT(*) FROM CategoriasServicios
UNION ALL
SELECT 'CategoriasProductos', COUNT(*) FROM CategoriasProductos
UNION ALL
SELECT 'TiposProductos', COUNT(*) FROM TiposProductos
UNION ALL
SELECT 'UnidadesMedida', COUNT(*) FROM UnidadesMedida
UNION ALL
SELECT 'MarcasProductos', COUNT(*) FROM MarcasProductos
UNION ALL
SELECT 'FormasPago', COUNT(*) FROM FormasPago
UNION ALL
SELECT 'Impuestos', COUNT(*) FROM Impuestos
UNION ALL
SELECT 'Bodegas', COUNT(*) FROM Bodegas
UNION ALL
SELECT 'TiposCoberturasGarantias', COUNT(*) FROM TiposCoberturasGarantias
UNION ALL
SELECT 'TiposNotificaciones', COUNT(*) FROM TiposNotificaciones;
GO

SELECT * FROM Roles;
SELECT * FROM Permisos;
SELECT * FROM PuestosEmpleados;
SELECT * FROM MarcasVehiculos;
SELECT * FROM ModelosVehiculos;
SELECT * FROM TiposVehiculos;
SELECT * FROM CategoriasVehiculos;
SELECT * FROM TiposCombustibles;
SELECT * FROM EstadosCitas;
SELECT * FROM EstadosOrdenesTrabajo;
SELECT * FROM EstadosDiagnosticos;
SELECT * FROM EstadosCotizaciones;
SELECT * FROM EstadosFacturas;
SELECT * FROM EstadosVentas;
SELECT * FROM EstadosCompras;
SELECT * FROM TiposMovimientosInventario;
SELECT * FROM EstadosGarantias;
SELECT * FROM EstadosReclamosGarantias;
SELECT * FROM EstadosActividadesOrdenesTrabajo;
SELECT * FROM EstadosPagos;
SELECT * FROM CategoriasServicios;
SELECT * FROM CategoriasProductos;
SELECT * FROM TiposProductos;
SELECT * FROM UnidadesMedida;
SELECT * FROM MarcasProductos;
SELECT * FROM FormasPago;
SELECT * FROM Impuestos;
SELECT * FROM Bodegas;
SELECT * FROM TiposCoberturasGarantias;
SELECT * FROM TiposNotificaciones;