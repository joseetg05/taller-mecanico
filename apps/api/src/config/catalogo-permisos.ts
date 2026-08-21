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

    /*
     * #79. **El catálogo no tenía ninguna clave `servicios/*`.** Son dos, y la distinción es el punto
     * del criterio 1: se puede poder corregir el nombre de un servicio sin poder cambiar su tarifa.
     * `sql/procedimientos/servicios.sql` las crea y las asigna —`modificar-precio` sólo a
     * Administrador—. Coordinar con el #78, que es el dueño del catálogo.
     */
    { nombre: 'servicios/consultar', descripcion: 'Ver el catálogo de servicios y sus tarifas', modulo: 'servicios' },
    { nombre: 'servicios/modificar-precio', descripcion: 'Modificar el precio base de un servicio', modulo: 'servicios' },

    // Inventario y compras
    { nombre: 'inventario/consultar', descripcion: 'Consultar existencias', modulo: 'inventario' },
    { nombre: 'inventario/ajustar', descripcion: 'Registrar movimientos y ajustes de inventario', modulo: 'inventario' },
    { nombre: 'compras/consultar', descripcion: 'Ver compras a proveedores', modulo: 'compras' },
    { nombre: 'compras/registrar', descripcion: 'Registrar compras a proveedores', modulo: 'compras' },

    // Ventas, facturación y cobros
    { nombre: 'ventas/consultar', descripcion: 'Ver ventas', modulo: 'ventas' },
    { nombre: 'ventas/registrar', descripcion: 'Registrar ventas', modulo: 'ventas' },
    { nombre: 'ventas/anular', descripcion: 'Anular ventas', modulo: 'ventas' },
    { nombre: 'ventas/aplicar-descuento', descripcion: 'Aplicar descuentos en una venta', modulo: 'ventas' },
    { nombre: 'facturas/consultar', descripcion: 'Ver facturas', modulo: 'facturas' },
    { nombre: 'facturas/anular', descripcion: 'Anular facturas', modulo: 'facturas' },
    { nombre: 'pagos/registrar', descripcion: 'Registrar pagos de facturas', modulo: 'pagos' },

    // Reportes
    { nombre: 'reportes/consultar', descripcion: 'Consultar los reportes del sistema', modulo: 'reportes' }
];
