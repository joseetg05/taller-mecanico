import { CATALOGO_PERMISOS } from './catalogo-permisos';

/**
 * Los roles que tienen que existir al desplegar (criterio 5 de la #35, RF-013):
 * Administrador, Recepcionista, Mecánico, Encargado de inventario, Vendedor, Cajero y
 * Supervisor. El criterio dice «como mínimo», así que `Operador` —el rol con el que se
 * probó media Fase 1— se conserva al final de la lista en vez de borrarse: no tiene
 * usuarios asignados, pero quitarlo rompería las pruebas que lo usan y nadie lo pidió.
 *
 * ── QUÉ PUEDE HACER CADA ROL: PROPUESTA A REVISAR ─────────────────────────────
 *
 * El criterio pide que los roles existan; no dice con qué permisos. Y no se puede
 * dejar la lista vacía: `sp_Roles_Insertar` rechaza el alta sin permisos (50105). Así
 * que el reparto de abajo es una **propuesta del equipo de desarrollo, pendiente de
 * validación con el dueño del negocio**, armada con un criterio explícito:
 *
 *   1. Todos arrancan con `inicio/consultar`: sin esa clave el usuario no puede abrir
 *      ninguna pantalla del layout y `rutaInicial` lo manda a `/auth/access`.
 *   2. Cada rol recibe los módulos de su tarea, y dentro del módulo sólo los verbos
 *      que esa tarea necesita: `consultar` para mirar, y los verbos de escritura sólo
 *      donde la persona es la que produce el dato.
 *   3. Los módulos de seguridad —`usuarios`, `roles`, `permisos`— son exclusivos de
 *      Administrador, salvo la consulta de usuarios y roles que se le da a Supervisor
 *      para poder auditar quién tiene qué. Ninguno de los dos puede modificarlos.
 *   4. Los verbos que deshacen o autorizan plata y trabajo —`ventas/anular`,
 *      `facturas/anular`, `ventas/aplicar-descuento`, `diagnosticos/aprobar`,
 *      `ordenes/aprobar`— se concentran en Supervisor, con la única excepción del
 *      descuento del Vendedor, que es parte de cerrar una venta.
 *
 * Dos huecos conocidos del catálogo de la #22, que la propuesta no puede tapar:
 * **no hay módulo de cotizaciones** (el Vendedor se queda con `ventas/*`) y no hay
 * `pagos/consultar` (el Cajero mira los cobros por `facturas/consultar`). Si el
 * negocio los pide, son permisos nuevos del catálogo, no de este archivo.
 */
export interface RolSemilla {
    nombre: string;
    descripcion: string;
    permisos: string[];
}

/** Consulta de todos los módulos operativos, sin los de seguridad. Base del Supervisor. */
const CONSULTAS_OPERATIVAS = CATALOGO_PERMISOS.filter(
    // 'auditoria' se suma a la exclusión en el #129: AUD-02 lo pide para
    // "Administrador" y ningún otro rol de este catálogo lo tenía asignado.
    (permiso) => permiso.nombre.endsWith('/consultar') && !['roles', 'permisos', 'auditoria'].includes(permiso.modulo)
).map((permiso) => permiso.nombre);

export const ROLES_SEMILLA: RolSemilla[] = [
    {
        nombre: 'Administrador',
        descripcion: 'Acceso total al sistema',
        // Acceso total es el catálogo completo: si mañana se agrega un permiso, el rol
        // Administrador de una base nueva lo tiene sin tocar esta lista.
        permisos: CATALOGO_PERMISOS.map((permiso) => permiso.nombre)
    },
    {
        nombre: 'Recepcionista',
        descripcion: 'Atiende al cliente: agenda citas y mantiene clientes y vehículos',
        permisos: [
            'inicio/consultar',
            'clientes/consultar',
            'clientes/registrar',
            'clientes/modificar',
            'vehiculos/consultar',
            'vehiculos/registrar',
            'vehiculos/modificar',
            'citas/consultar',
            'citas/registrar',
            'citas/modificar',
            'citas/cancelar'
        ]
    },
    {
        nombre: 'Mecánico',
        descripcion: 'Diagnostica y ejecuta el trabajo del taller',
        permisos: [
            'inicio/consultar',
            'clientes/consultar',
            'vehiculos/consultar',
            'citas/consultar',
            'diagnosticos/consultar',
            'diagnosticos/registrar',
            'ordenes/consultar',
            'ordenes/registrar',
            // Ve existencias para saber si tiene el repuesto; no las ajusta.
            'inventario/consultar'
        ]
    },
    {
        nombre: 'Encargado de inventario',
        descripcion: 'Controla existencias y compras a proveedores',
        permisos: ['inicio/consultar', 'inventario/consultar', 'inventario/ajustar', 'compras/consultar', 'compras/registrar', 'ordenes/consultar']
    },
    {
        nombre: 'Vendedor',
        descripcion: 'Cotiza y registra ventas de repuestos y servicios',
        permisos: [
            'inicio/consultar',
            'clientes/consultar',
            'clientes/registrar',
            'vehiculos/consultar',
            'inventario/consultar',
            'ventas/consultar',
            'ventas/registrar',
            // Parte de cerrar una venta; anular no, eso es del Supervisor.
            'ventas/aplicar-descuento'
        ]
    },
    {
        nombre: 'Cajero',
        descripcion: 'Cobra facturas y registra los pagos',
        permisos: ['inicio/consultar', 'clientes/consultar', 'ventas/consultar', 'facturas/consultar', 'pagos/registrar']
    },
    {
        nombre: 'Supervisor',
        descripcion: 'Autoriza el trabajo del taller y consulta los reportes',
        permisos: [
            ...CONSULTAS_OPERATIVAS,
            'diagnosticos/aprobar',
            'ordenes/aprobar',
            'ordenes/cerrar',
            'ventas/anular',
            'ventas/aplicar-descuento',
            'facturas/anular',
            // Consulta de roles para auditar quién tiene qué; no los modifica.
            'roles/consultar'
        ]
    },
    {
        nombre: 'Operador',
        descripcion: 'Consulta de usuarios, sin edición',
        permisos: ['inicio/consultar', 'usuarios/consultar']
    }
];
