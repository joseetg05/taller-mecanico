import { CATALOGO_PERMISOS } from './catalogo-permisos';

/**
 * Espejo en el front de los roles que siembra la API
 * (`apps/api/src/config/roles-semilla.ts`), con el reparto de permisos y su
 * justificación escritos allá — este archivo no decide nada, copia.
 *
 * Sólo lo usa el modo mock de `localStorage`: contra la API real los roles vienen de la
 * tabla `Roles`. Existe para que el criterio 5 de la #35 —los siete roles al
 * desplegar— se pueda ver también sin base (trampa 7).
 *
 * Si se agrega o se cambia un rol allá, se cambia acá.
 */
export interface RolDeSemilla {
    nombre: string;
    descripcion: string;
    permisos: string[];
}

const CONSULTAS_OPERATIVAS = CATALOGO_PERMISOS.filter((permiso) => permiso.nombre.endsWith('/consultar') && !['roles', 'permisos'].includes(permiso.modulo)).map((permiso) => permiso.nombre);

export const ROLES_DE_SEMILLA: RolDeSemilla[] = [
    {
        nombre: 'Administrador',
        descripcion: 'Acceso total al sistema',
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
        permisos: ['inicio/consultar', 'clientes/consultar', 'vehiculos/consultar', 'citas/consultar', 'diagnosticos/consultar', 'diagnosticos/registrar', 'ordenes/consultar', 'ordenes/registrar', 'inventario/consultar']
    },
    {
        nombre: 'Encargado de inventario',
        descripcion: 'Controla existencias y compras a proveedores',
        permisos: ['inicio/consultar', 'inventario/consultar', 'inventario/ajustar', 'compras/consultar', 'compras/registrar', 'ordenes/consultar']
    },
    {
        nombre: 'Vendedor',
        descripcion: 'Cotiza y registra ventas de repuestos y servicios',
        permisos: ['inicio/consultar', 'clientes/consultar', 'clientes/registrar', 'vehiculos/consultar', 'inventario/consultar', 'ventas/consultar', 'ventas/registrar', 'ventas/aplicar-descuento']
    },
    {
        nombre: 'Cajero',
        descripcion: 'Cobra facturas y registra los pagos',
        permisos: ['inicio/consultar', 'clientes/consultar', 'ventas/consultar', 'facturas/consultar', 'pagos/registrar']
    },
    {
        nombre: 'Supervisor',
        descripcion: 'Autoriza el trabajo del taller y consulta los reportes',
        permisos: [...CONSULTAS_OPERATIVAS, 'diagnosticos/aprobar', 'ordenes/aprobar', 'ordenes/cerrar', 'ventas/anular', 'ventas/aplicar-descuento', 'facturas/anular', 'roles/consultar']
    },
    {
        nombre: 'Operador',
        descripcion: 'Consulta de usuarios, sin edición',
        permisos: ['inicio/consultar', 'usuarios/consultar']
    }
];
