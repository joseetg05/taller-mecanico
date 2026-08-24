/**
 * Catálogo de permisos que se siembra en la tabla `Permisos` (RF-014 pide un mínimo
 * de 30, RNF-015). Es la lista de acciones concretas que puede habilitar un rol.
 *
 * Convención del nombre: `modulo/accion`, en minúsculas y sin acentos. El `modulo`
 * agrupa la pantalla de permisos y es el mismo prefijo que usa el front.
 *
 * Los verbos se mantienen uniformes a propósito (`consultar`, `registrar`,
 * `modificar`, `desactivar`) y sólo se agregan verbos propios cuando la acción es
 * realmente distinta: `aprobar`, `anular`, `cerrar`, `ajustar`, `aplicar-descuento`.
 */
export interface PermisoSemilla {
    nombre: string;
    descripcion: string;
    modulo: string;
}

export const CATALOGO_PERMISOS: PermisoSemilla[] = [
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
    /* Faltaba: `vehiculos.controller.ts` exige `vehiculos/desactivar` para el `PATCH` de estado desde
       siempre, y nunca estuvo en el catálogo — 403 para cualquiera, incluido `admin`. */
    { nombre: 'vehiculos/desactivar', descripcion: 'Desactivar vehículos', modulo: 'vehiculos' },

    /*
     * Revisión general en vivo posterior al bloque #121-#136. **Nunca existió ninguna clave
     * `catalogos/*`**, a pesar de que `catalogos-vehiculos.controller.ts` y
     * `tiposIdentificaciones.controller.ts` ya la exigían con `@RequierePermiso` desde que se
     * escribieron — medido en vivo: `GET /api/catalogos-vehiculos/marcas` devolvía 403 incluso para
     * `admin`, y las pantallas "Catálogos de vehículos" y "Tipos de identificación" nunca aparecían
     * en el menú de nadie. `modulo: 'catalogos'` agrupa ambas pantallas porque las dos son catálogos
     * de apoyo (marca/modelo/tipo/categoría de vehículo, y tipos de identificación), no porque sean
     * el mismo dato.
     */
    { nombre: 'catalogos/consultar', descripcion: 'Ver los catálogos de vehículos y tipos de identificación', modulo: 'catalogos' },
    { nombre: 'catalogos/registrar', descripcion: 'Crear elementos de catálogo', modulo: 'catalogos' },
    { nombre: 'catalogos/desactivar', descripcion: 'Desactivar elementos de catálogo', modulo: 'catalogos' },

    // Taller
    { nombre: 'citas/consultar', descripcion: 'Ver la agenda de citas', modulo: 'citas' },
    { nombre: 'citas/registrar', descripcion: 'Agendar citas', modulo: 'citas' },
    { nombre: 'citas/modificar', descripcion: 'Reprogramar citas', modulo: 'citas' },
    { nombre: 'citas/cancelar', descripcion: 'Cancelar citas', modulo: 'citas' },

    /*
     * Mismo hallazgo que `catalogos/*` arriba: `recepciones.controller.ts` exige
     * `recepciones/consultar`/`recepciones/registrar` desde que se escribió y esa clave nunca
     * estuvo en el catálogo — `GET /api/recepciones` devolvía 403 incluso para `admin`.
     */
    { nombre: 'recepciones/consultar', descripcion: 'Ver las recepciones de vehículos', modulo: 'recepciones' },
    { nombre: 'recepciones/registrar', descripcion: 'Registrar recepciones de vehículos', modulo: 'recepciones' },

    { nombre: 'diagnosticos/consultar', descripcion: 'Ver diagnósticos', modulo: 'diagnosticos' },
    { nombre: 'diagnosticos/registrar', descripcion: 'Registrar diagnósticos', modulo: 'diagnosticos' },
    /* Faltaban: `diagnosticos.controller.ts` exige `diagnosticos/modificar` (editar) y
       `diagnosticos/rechazar` desde siempre, y ninguna de las dos estuvo nunca en el catálogo. */
    { nombre: 'diagnosticos/modificar', descripcion: 'Editar diagnósticos', modulo: 'diagnosticos' },
    { nombre: 'diagnosticos/aprobar', descripcion: 'Aprobar diagnósticos', modulo: 'diagnosticos' },
    { nombre: 'diagnosticos/rechazar', descripcion: 'Rechazar diagnósticos', modulo: 'diagnosticos' },

    /*
     * Mismo hallazgo que `catalogos/*`/`recepciones/*` arriba: `cotizaciones.controller.ts` exige
     * `cotizaciones/consultar`/`registrar`/`resolver` desde que se escribió y esa clave nunca estuvo
     * en el catálogo — `GET /api/cotizaciones` devolvía 403 incluso para `admin`.
     * `cotizaciones/aplicar-descuento` ya existía (usada por #134), no se duplica.
     */
    { nombre: 'cotizaciones/consultar', descripcion: 'Ver cotizaciones', modulo: 'cotizaciones' },
    { nombre: 'cotizaciones/registrar', descripcion: 'Registrar y editar cotizaciones', modulo: 'cotizaciones' },
    { nombre: 'cotizaciones/resolver', descripcion: 'Aprobar o rechazar cotizaciones', modulo: 'cotizaciones' },
    /*
     * Este también faltaba: `cotizaciones.service.ts` lee `PERMISO_APLICAR_DESCUENTO =
     * 'cotizaciones/aplicar-descuento'` para decidir si el descuento sobre el límite queda
     * autorizado (#60/#134), pero nunca estuvo en el catálogo — nadie podía tener este permiso de
     * verdad, así que la autorización siempre fallaba en silencio.
     */
    { nombre: 'cotizaciones/aplicar-descuento', descripcion: 'Aplicar descuentos sobre el límite en una cotización', modulo: 'cotizaciones' },

    { nombre: 'ordenes/consultar', descripcion: 'Ver órdenes de trabajo', modulo: 'ordenes' },
    { nombre: 'ordenes/registrar', descripcion: 'Crear órdenes de trabajo', modulo: 'ordenes' },
    { nombre: 'ordenes/aprobar', descripcion: 'Aprobar órdenes de trabajo', modulo: 'ordenes' },
    { nombre: 'ordenes/cerrar', descripcion: 'Cerrar órdenes de trabajo', modulo: 'ordenes' },
    /*
     * #77. **No se reusa `ordenes/cerrar`**: quien registra una entrega normal no es por eso quien
     * autoriza la excepción. Se asigna sólo a Administrador y Supervisor en `entregas.sql`, que además
     * la crea —la constante no alcanza en una base ya sembrada—.
     */
    { nombre: 'ordenes/autorizar-entrega', descripcion: 'Autorizar la entrega de un vehículo con requisitos pendientes', modulo: 'ordenes' },

    /*
     * #73. **No había ninguna clave de `empleados`**: el `GET` del módulo usaba `usuarios/consultar`,
     * un atajo del #49. Agregarlas acá alcanza sólo en una base nueva —`semilla.service.ts` siembra el
     * catálogo con la tabla vacía—, así que `sql/procedimientos/empleados.sql` las crea y las asigna.
     */
    { nombre: 'empleados/consultar', descripcion: 'Ver y consultar empleados', modulo: 'empleados' },
    { nombre: 'empleados/registrar', descripcion: 'Registrar empleados', modulo: 'empleados' },
    { nombre: 'empleados/modificar', descripcion: 'Modificar empleados', modulo: 'empleados' },
    { nombre: 'empleados/desactivar', descripcion: 'Cambiar el estado laboral de un empleado', modulo: 'empleados' },

    /*
     * #79. **El catálogo no tenía ninguna clave `servicios/*`.** Son dos, y la distinción es el punto
     * del criterio 1: se puede poder corregir el nombre de un servicio sin poder cambiar su tarifa.
     * `sql/procedimientos/servicios.sql` las crea y las asigna —`modificar-precio` sólo a
     * Administrador—. Coordinar con el #78, que es el dueño del catálogo.
     */
    { nombre: 'servicios/consultar', descripcion: 'Ver el catálogo de servicios y sus tarifas', modulo: 'servicios' },
    { nombre: 'servicios/modificar-precio', descripcion: 'Modificar el precio base de un servicio', modulo: 'servicios' },

    /*
     * #83. **El catálogo no tenía ninguna clave `productos/*`.** Las crea también
     * `sql/procedimientos/productos.sql` —la constante no alcanza en una base ya sembrada— con
     * `NOT EXISTS` para que el #82, que es el dueño del catálogo, no las duplique.
     */
    { nombre: 'productos/consultar', descripcion: 'Ver el catálogo de productos y repuestos', modulo: 'productos' },
    { nombre: 'productos/modificar', descripcion: 'Modificar productos y su compatibilidad con vehículos', modulo: 'productos' },

    // Inventario y compras
    { nombre: 'inventario/consultar', descripcion: 'Consultar existencias', modulo: 'inventario' },
    { nombre: 'inventario/ajustar', descripcion: 'Registrar movimientos y ajustes de inventario', modulo: 'inventario' },
    /*
     * #68, §2.d. La clave que el criterio 4 necesita para «requerir autorización» al pasarse de la
     * existencia. **El #93 (INV-09) tiene que reusar esta misma clave**, no crear otra: dos claves
     * para la misma capacidad dejarían la mitad de los roles autorizando y la otra mitad no.
     *
     * `sql/procedimientos/ordenes.sql` la asigna a los roles que ya pueden aprobar órdenes.
     */
    { nombre: 'inventario/autorizar-negativo', descripcion: 'Autorizar trabajo por encima de la existencia disponible', modulo: 'inventario' },

    /*
     * #86. Clave propia para administrar bodegas: **no se reusa `inventario/ajustar`**, que es la del
     * #88 —ajustar existencias no es lo mismo que crear bodegas—. La crea y la asigna
     * `sql/procedimientos/inventario.sql`, porque la constante no alcanza en una base ya sembrada.
     */
    { nombre: 'inventario/bodegas', descripcion: 'Administrar bodegas', modulo: 'inventario' },

    // Proveedores (#94). Creadas **y asignadas** en `sql/procedimientos/proveedores.sql`: la semilla
    // sólo corre con la tabla vacía, así que en una base viva esta constante no crea nada.
    { nombre: 'proveedores/consultar', descripcion: 'Ver el catálogo de proveedores', modulo: 'proveedores' },
    { nombre: 'proveedores/registrar', descripcion: 'Registrar proveedores nuevos', modulo: 'proveedores' },
    { nombre: 'proveedores/modificar', descripcion: 'Modificar los datos de un proveedor', modulo: 'proveedores' },
    { nombre: 'proveedores/desactivar', descripcion: 'Activar y desactivar proveedores', modulo: 'proveedores' },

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
