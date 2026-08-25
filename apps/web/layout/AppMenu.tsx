'use client';

import AppMenuitem from './AppMenuitem';
import { MenuProvider } from './context/menucontext';
import { useSesion } from './context/sesioncontext';
import { AppMenuItem } from '@/types';
import { puedeVer } from '../data/permisos';

/** Cada entrada declara el módulo que la habilita; ver `data/permisos.ts`. */
interface EntradaDelMenu extends AppMenuItem {
    modulo?: string;
    items?: EntradaDelMenu[];
}

const MENU: EntradaDelMenu[] = [
    {
        label: 'Inicio',
        items: [{ label: 'Dashboard', icon: 'pi pi-fw pi-home', to: '/', modulo: 'inicio' }]
    },
    {
        label: 'Administración',
        items: [
            { label: 'Usuarios', icon: 'pi pi-fw pi-users', to: '/usuarios', modulo: 'usuarios' },
            { label: 'Roles y permisos', icon: 'pi pi-fw pi-shield', to: '/roles', modulo: 'roles' },
            { label: 'Catálogo de permisos', icon: 'pi pi-fw pi-key', to: '/permisos', modulo: 'permisos' }
        ]
    },
    {
        label: 'Taller',
        items: [
            { label: 'Clientes', icon: 'pi pi-fw pi-id-card', to: '/clientes', modulo: 'clientes' },
            { label: 'Vehículos', icon: 'pi pi-fw pi-car', to: '/vehiculos', modulo: 'vehiculos' },
            { label: 'Catálogos de vehículos', icon: 'pi pi-fw pi-tags', to: '/catalogos-vehiculos', modulo: 'catalogos' },
            { label: 'Tipos de identificación', icon: 'pi pi-fw pi-id-card', to: '/tipos-identificaciones', modulo: 'catalogos' },
            { label: 'Citas', icon: 'pi pi-fw pi-calendar', to: '/citas', modulo: 'citas' },
            { label: 'Recepciones', icon: 'pi pi-fw pi-inbox', to: '/recepciones', modulo: 'recepciones' },
            { label: 'Diagnósticos', icon: 'pi pi-fw pi-search-plus', to: '/diagnosticos', modulo: 'diagnosticos' },
            { label: 'Cotizaciones', icon: 'pi pi-fw pi-file-edit', to: '/cotizaciones', modulo: 'cotizaciones' },
            { label: 'Empleados', icon: 'pi pi-fw pi-id-card', to: '/empleados', modulo: 'empleados' },
            { label: 'Puestos de empleados', icon: 'pi pi-fw pi-briefcase', to: '/puestos-empleados', modulo: 'empleados' },

            { label: 'Servicios', icon: 'pi pi-fw pi-wrench', to: '/servicios', modulo: 'servicios' },

            { label: 'Productos', icon: 'pi pi-fw pi-box', to: '/productos', modulo: 'productos' },
            { label: 'Categorías y unidades', icon: 'pi pi-fw pi-tags', to: '/productos-repuestos', modulo: 'productos' },
            { label: 'Proveedores', icon: 'pi pi-fw pi-truck', to: '/proveedores', modulo: 'proveedores' },
            { label: 'Compras', icon: 'pi pi-fw pi-shopping-cart', to: '/compras', modulo: 'compras' },
            { label: 'Ventas', icon: 'pi pi-fw pi-dollar', to: '/ventas', modulo: 'ventas' },
            { label: 'Facturas', icon: 'pi pi-fw pi-receipt', to: '/facturas', modulo: 'facturas' },
            { label: 'Pagos', icon: 'pi pi-fw pi-wallet', to: '/pagos', modulo: 'pagos' },
            { label: 'Garantías', icon: 'pi pi-fw pi-verified', to: '/garantias', modulo: 'garantias' },
            { label: 'Bodegas', icon: 'pi pi-fw pi-building', to: '/inventario/bodegas', modulo: 'inventario' },
            { label: 'Movimientos', icon: 'pi pi-fw pi-arrow-right-arrow-left', to: '/inventario/movimientos', modulo: 'inventario' },
            { label: 'Bajo mínimo', icon: 'pi pi-fw pi-exclamation-triangle', to: '/inventario/bajo-minimo', modulo: 'inventario' },
            { label: 'Historial de movimientos', icon: 'pi pi-fw pi-book', to: '/inventario/kardex', modulo: 'inventario' },
            { label: 'Órdenes de trabajo', icon: 'pi pi-fw pi-wrench', to: '/ordenes', modulo: 'ordenes' }
        ]
    },
    {
        label: 'Gestión',
        items: [{ label: 'Reportes', icon: 'pi pi-fw pi-chart-bar', to: '/reportes', modulo: 'reportes' }]
    }
];

const AppMenu = () => {
    // La unión de los permisos de todos los roles activos, ya resuelta (issue #24).
    const { permisos } = useSesion();

    // Se ocultan las entradas sin permiso de lectura y los grupos que quedan vacíos.
    const model = MENU.map((grupo) => ({
        ...grupo,
        items: grupo.items?.filter((item) => !item.modulo || puedeVer(permisos, item.modulo))
    })).filter((grupo) => grupo.items && grupo.items.length > 0);

    return (
        <MenuProvider>
            <ul className="layout-menu">
                {model.map((item, i) => {
                    return !item?.seperator ? <AppMenuitem item={item} root={true} index={i} key={item.label} /> : <li className="menu-separator"></li>;
                })}
            </ul>
        </MenuProvider>
    );
};

export default AppMenu;
