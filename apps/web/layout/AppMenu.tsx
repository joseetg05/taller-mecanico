'use client';

import AppMenuitem from './AppMenuitem';
import { MenuProvider } from './context/menucontext';
import { useSesion } from './context/sesioncontext';
import { AppMenuItem } from '@/types';
import { puedeVer } from '../data/pantallas';

/** Cada entrada declara el módulo que la habilita; ver `data/pantallas.ts`. */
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
    }
];

const AppMenu = () => {
    const { rol } = useSesion();

    // Se ocultan las entradas sin permiso de lectura y los grupos que quedan vacíos.
    const model = MENU.map((grupo) => ({
        ...grupo,
        items: grupo.items?.filter((item) => !item.modulo || puedeVer(rol?.pantallas, item.modulo))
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
