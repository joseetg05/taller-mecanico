/**
 * Espejo en el front del catálogo que siembra la API
 * (`apps/api/src/config/catalogo-permisos.ts`). Sólo lo usa el modo mock de
 * `localStorage`: contra la API real los permisos vienen de la tabla `Permisos`.
 *
 * Si se agrega un permiso allá, se agrega acá. Son las mismas claves
 * `modulo/accion` que consume `data/permisos.ts`.
 */
export interface PermisoDeCatalogo {
    nombre: string;
    descripcion: string;
    modulo: string;
}

export const CATALOGO_PERMISOS: PermisoDeCatalogo[] = [
    // Inicio
    { nombre: 'inicio/consultar', descripcion: 'Ver el panel de inicio', modulo: 'inicio' },

    // Seguridad
    { nombre: 'usuarios/consultar', descripcion: 'Ver la lista de usuarios', modulo: 'usuarios' },
    { nombre: 'usuarios/registrar', descripcion: 'Crear usuarios', modulo: 'usuarios' },
    { nombre: 'usuarios/modificar', descripcion: 'Editar usuarios existentes', modulo: 'usuarios' },
    { nombre: 'usuarios/desactivar', descripcion: 'Desactivar o eliminar usuarios', modulo: 'usuarios' },
    { nombre: 'roles/consultar', descripcion: 'Ver la lista de roles', modulo: 'roles' },
    { nombre: 'roles/registrar', descripcion: 'Crear roles', modulo: 'roles' },
    { nombre: 'roles/modificar', descripcion: 'Editar roles y sus permisos', modulo: 'roles' },
    { nombre: 'roles/desactivar', descripcion: 'Desactivar o eliminar roles', modulo: 'roles' },
    { nombre: 'permisos/consultar', descripcion: 'Ver el catálogo de permisos', modulo: 'permisos' },
    { nombre: 'permisos/registrar', descripcion: 'Crear permisos', modulo: 'permisos' },
    { nombre: 'permisos/modificar', descripcion: 'Editar permisos existentes', modulo: 'permisos' },
    { nombre: 'permisos/desactivar', descripcion: 'Desactivar permisos', modulo: 'permisos' },

    // Clientes y vehículos
    { nombre: 'clientes/consultar', descripcion: 'Ver la lista de clientes', modulo: 'clientes' },
    { nombre: 'clientes/registrar', descripcion: 'Registrar clientes', modulo: 'clientes' },
    { nombre: 'clientes/modificar', descripcion: 'Editar clientes existentes', modulo: 'clientes' },
    { nombre: 'clientes/desactivar', descripcion: 'Desactivar clientes', modulo: 'clientes' },
    { nombre: 'vehiculos/consultar', descripcion: 'Ver la lista de vehículos', modulo: 'vehiculos' },
    { nombre: 'vehiculos/registrar', descripcion: 'Registrar vehículos', modulo: 'vehiculos' },
    { nombre: 'vehiculos/modificar', descripcion: 'Editar vehículos existentes', modulo: 'vehiculos' },
    /*
     * Lo agregó el #44 (§2.d de su documento): el catálogo tenía consultar, registrar y
     * modificar, pero **no** `desactivar`, y el #45 pide cambiar estado y eliminar. Se
     * agrega en vez de reusar `vehiculos/modificar` para que el módulo tenga las mismas
     * cuatro claves que usuarios, roles y clientes — un rol que puede corregir una placa no
     * necesariamente puede sacar un vehículo de circulación.
     */
    { nombre: 'vehiculos/desactivar', descripcion: 'Desactivar o eliminar vehículos', modulo: 'vehiculos' },
    /*
     * Las tres claves de catálogos las estrena el #48 (§2.f): el catálogo tenía claves de
     * vehículos y de inventario, pero ninguna de catálogos. La historia de usuario habla de
     * «Administrador o Encargado de inventario», así que colgar la pantalla de
     * `vehiculos/modificar` habría exigido permiso de vehículos para agregar una marca.
     */
    { nombre: 'catalogos/consultar', descripcion: 'Ver los catálogos de vehículos', modulo: 'catalogos' },
    { nombre: 'catalogos/registrar', descripcion: 'Registrar y editar elementos de catálogo', modulo: 'catalogos' },
    { nombre: 'catalogos/desactivar', descripcion: 'Desactivar o eliminar elementos de catálogo', modulo: 'catalogos' },
    /*
     * Las dos de recepciones las estrena el #53 (§2.e): el catálogo no tenía ninguna. **No hay
     * `desactivar`**: una recepción es un hecho que ocurrió —el vehículo entró al taller— y
     * ninguno de los dos tiquetes del módulo pide anularla.
     */
    { nombre: 'recepciones/consultar', descripcion: 'Ver las recepciones de vehículos', modulo: 'recepciones' },
    { nombre: 'recepciones/registrar', descripcion: 'Registrar la recepción de un vehículo', modulo: 'recepciones' },
    /*
     * `diagnosticos/modificar` la agrega el #55 (§2.d): el catálogo tenía consultar, registrar y
     * aprobar, pero no la de modificación — y el #56 es «modificar diagnóstico». Quinta vez que un
     * tiquete de estas fases se topa con un permiso que no existe.
     */
    { nombre: 'diagnosticos/modificar', descripcion: 'Modificar diagnósticos existentes', modulo: 'diagnosticos' },
    /* Faltaba acá aunque `diagnosticos.controller.ts` la exige desde siempre: revisión general en
       vivo posterior al bloque #121-#136 (espejo API estaba igual de desactualizado). */
    { nombre: 'diagnosticos/rechazar', descripcion: 'Rechazar diagnósticos', modulo: 'diagnosticos' },
    /*
     * Las cuatro de cotizaciones las estrena el #60. El catálogo **no tenía módulo
     * `cotizaciones`** —sí tiene `ordenes/*`, `facturas/*` y `diagnosticos/*`—, así que las agrega
     * este tiquete y las usan el #60 al #64. Sexta vez que pasa en estas fases.
     *
     * `aplicar-descuento` es la del criterio 3 del #60: **una capacidad aparte de generar**, porque
     * si fuera la misma nadie podría cotizar sin poder descontar por encima del límite.
     */
    /* Las cuatro de empleados las estrena el #73: el catálogo **no tenía módulo `empleados`**. */
    { nombre: 'empleados/consultar', descripcion: 'Ver y consultar empleados', modulo: 'empleados' },
    { nombre: 'empleados/registrar', descripcion: 'Registrar empleados', modulo: 'empleados' },
    { nombre: 'empleados/modificar', descripcion: 'Modificar empleados', modulo: 'empleados' },
    { nombre: 'empleados/desactivar', descripcion: 'Cambiar el estado laboral de un empleado', modulo: 'empleados' },

    /* Las dos de servicios las estrena el #79: el catálogo **no tenía módulo `servicios`**. */
    { nombre: 'servicios/consultar', descripcion: 'Ver el catálogo de servicios y sus tarifas', modulo: 'servicios' },
    { nombre: 'servicios/modificar-precio', descripcion: 'Modificar el precio base de un servicio', modulo: 'servicios' },

    /* Las dos de productos las estrena el #83: el catálogo **no tenía módulo `productos`**. */
    { nombre: 'productos/consultar', descripcion: 'Ver el catálogo de productos y repuestos', modulo: 'productos' },
    { nombre: 'productos/modificar', descripcion: 'Modificar productos y su compatibilidad con vehículos', modulo: 'productos' },

    /* #86: clave propia para administrar bodegas. **No se reusa `inventario/ajustar`**, que es la del #88. */
    { nombre: 'inventario/bodegas', descripcion: 'Administrar bodegas', modulo: 'inventario' },

    // Proveedores (#94). Creadas **y asignadas** en `sql/procedimientos/proveedores.sql`: la semilla
    // sólo corre con la tabla vacía, así que en una base viva esta constante no crea nada.
    { nombre: 'proveedores/consultar', descripcion: 'Ver el catálogo de proveedores', modulo: 'proveedores' },
    { nombre: 'proveedores/registrar', descripcion: 'Registrar proveedores nuevos', modulo: 'proveedores' },
    { nombre: 'proveedores/modificar', descripcion: 'Modificar los datos de un proveedor', modulo: 'proveedores' },
    { nombre: 'proveedores/desactivar', descripcion: 'Activar y desactivar proveedores', modulo: 'proveedores' },

    { nombre: 'cotizaciones/consultar', descripcion: 'Ver cotizaciones', modulo: 'cotizaciones' },
    { nombre: 'cotizaciones/registrar', descripcion: 'Generar y modificar cotizaciones', modulo: 'cotizaciones' },
    { nombre: 'cotizaciones/resolver', descripcion: 'Aprobar o rechazar cotizaciones', modulo: 'cotizaciones' },
    { nombre: 'cotizaciones/aplicar-descuento', descripcion: 'Aplicar descuentos sobre el límite configurado', modulo: 'cotizaciones' },

    // Taller
    { nombre: 'citas/consultar', descripcion: 'Ver la agenda de citas', modulo: 'citas' },
    { nombre: 'citas/registrar', descripcion: 'Agendar citas', modulo: 'citas' },
    { nombre: 'citas/modificar', descripcion: 'Reprogramar citas', modulo: 'citas' },
    { nombre: 'citas/cancelar', descripcion: 'Cancelar citas', modulo: 'citas' },
    { nombre: 'diagnosticos/consultar', descripcion: 'Ver diagnósticos', modulo: 'diagnosticos' },
    { nombre: 'diagnosticos/registrar', descripcion: 'Registrar diagnósticos', modulo: 'diagnosticos' },
    { nombre: 'diagnosticos/aprobar', descripcion: 'Aprobar diagnósticos', modulo: 'diagnosticos' },
    { nombre: 'ordenes/consultar', descripcion: 'Ver órdenes de trabajo', modulo: 'ordenes' },
    { nombre: 'ordenes/registrar', descripcion: 'Crear órdenes de trabajo', modulo: 'ordenes' },
    { nombre: 'ordenes/aprobar', descripcion: 'Aprobar órdenes de trabajo', modulo: 'ordenes' },
    { nombre: 'ordenes/cerrar', descripcion: 'Cerrar órdenes de trabajo', modulo: 'ordenes' },
    /* Faltaba acá (espejo API estaba igual): #77, sólo se asigna a Administrador y Supervisor en
       `entregas.sql`. */
    { nombre: 'ordenes/autorizar-entrega', descripcion: 'Autorizar la entrega de un vehículo con requisitos pendientes', modulo: 'ordenes' },

    // Inventario y compras
    { nombre: 'inventario/consultar', descripcion: 'Consultar existencias', modulo: 'inventario' },
    { nombre: 'inventario/ajustar', descripcion: 'Registrar movimientos y ajustes de inventario', modulo: 'inventario' },
    /* Faltaba acá (espejo API estaba igual): #68/#93, requerir autorización al pasarse de la
       existencia disponible. */
    { nombre: 'inventario/autorizar-negativo', descripcion: 'Autorizar trabajo por encima de la existencia disponible', modulo: 'inventario' },
    { nombre: 'compras/consultar', descripcion: 'Ver compras a proveedores', modulo: 'compras' },
    { nombre: 'compras/registrar', descripcion: 'Registrar compras a proveedores', modulo: 'compras' },

    // Compras (#99). `compras/anular` se crea y se asigna en `sql/procedimientos/compras.sql`,
    // sólo a Administrador y Supervisor: quien registra compras no es quien las deshace.
    { nombre: 'compras/anular', descripcion: 'Anular compras registradas o confirmadas', modulo: 'compras' },

    // Ventas, facturación y cobros
    { nombre: 'ventas/consultar', descripcion: 'Ver ventas', modulo: 'ventas' },
    { nombre: 'ventas/registrar', descripcion: 'Registrar ventas', modulo: 'ventas' },
    { nombre: 'ventas/anular', descripcion: 'Anular ventas', modulo: 'ventas' },
    { nombre: 'ventas/aplicar-descuento', descripcion: 'Aplicar descuentos en una venta', modulo: 'ventas' },
    { nombre: 'facturas/consultar', descripcion: 'Ver facturas', modulo: 'facturas' },

    // Facturación (#102). `facturas/registrar` se crea y se asigna en
    // `sql/procedimientos/facturas.sql`: el módulo tenía consultar y anular, pero no registrar.
    { nombre: 'facturas/registrar', descripcion: 'Emitir facturas y comprobantes', modulo: 'facturas' },
    { nombre: 'facturas/anular', descripcion: 'Anular facturas', modulo: 'facturas' },
    { nombre: 'pagos/registrar', descripcion: 'Registrar pagos de facturas', modulo: 'pagos' },
    /* La estrena el #113: antes la única clave de pagos era `pagos/registrar`. */
    { nombre: 'pagos/consultar', descripcion: 'Consultar pagos y el arqueo por forma de pago', modulo: 'pagos' },
    /* Las tres las estrena el #114: el catálogo no tenía ninguna clave de garantías. */
    { nombre: 'garantias/consultar', descripcion: 'Consultar garantías y sus reclamos', modulo: 'garantias' },
    { nombre: 'garantias/registrar', descripcion: 'Registrar garantías y reclamos de garantía', modulo: 'garantias' },
    { nombre: 'garantias/resolver', descripcion: 'Resolver reclamos de garantía', modulo: 'garantias' },

    // Reportes
    { nombre: 'reportes/consultar', descripcion: 'Consultar los reportes del sistema', modulo: 'reportes' },

    // Auditoría (la estrena el #129: antes no había ninguna clave de auditoría).
    { nombre: 'auditoria/consultar', descripcion: 'Consultar y filtrar la bitácora de auditoría', modulo: 'auditoria' },

    // Configuración (la estrena el #130: antes no había ninguna clave de configuración).
    { nombre: 'configuracion/administrar', descripcion: 'Configurar los parámetros generales del taller', modulo: 'configuracion' }
];
