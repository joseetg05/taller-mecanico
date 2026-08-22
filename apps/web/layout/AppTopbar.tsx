/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { Menu } from 'primereact/menu';
import { MenuItem } from 'primereact/menuitem';
import { classNames } from 'primereact/utils';
import React, { forwardRef, useContext, useImperativeHandle, useRef, useState } from 'react';
import { AppTopbarRef, Rol } from '@/types';
import CampanaDeNotificaciones from './CampanaDeNotificaciones';
import CambiarContraseniaDialog from './CambiarContraseniaDialog';
import { LayoutContext } from './context/layoutcontext';
import { useSesion } from './context/sesioncontext';

/**
 * Un usuario puede tener varios roles (RF-009, issue #24). Con uno o dos se nombran;
 * de ahí en más la barra no da para más y se muestra la cantidad, con el detalle
 * completo en el `title`.
 */
function resumenDeRoles(roles: Rol[]): string {
    if (roles.length === 0) {
        return 'Sin roles';
    }

    return roles.length <= 2 ? roles.map((rol) => rol.nombre).join(', ') : `${roles.length} roles`;
}

const AppTopbar = forwardRef<AppTopbarRef>((props, ref) => {
    const { layoutConfig, layoutState, onMenuToggle, showProfileSidebar } = useContext(LayoutContext);
    const { usuario, roles, debeCambiarContrasenia, salir } = useSesion();
    const menubuttonRef = useRef(null);
    // Menú del usuario (#28): hoy cuelga sólo 'Cambiar contraseña', pero es el lugar
    // donde van a ir el resto de las opciones de la cuenta.
    const menuDelUsuario = useRef<Menu>(null);
    const [dialogoDeContrasenia, setDialogoDeContrasenia] = useState(false);
    const topbarmenuRef = useRef(null);
    const topbarmenubuttonRef = useRef(null);

    // Con la contraseña temporal sin cambiar, el diálogo obligatorio de la guarda ya
    // está pidiendo exactamente esto (#29): ofrecerlo otra vez acá abriría un segundo
    // diálogo encima del primero.
    const opcionesDelUsuario: MenuItem[] = debeCambiarContrasenia ? [] : [{ label: 'Cambiar contraseña', icon: 'pi pi-key', command: () => setDialogoDeContrasenia(true) }];

    useImperativeHandle(ref, () => ({
        menubutton: menubuttonRef.current,
        topbarmenu: topbarmenuRef.current,
        topbarmenubutton: topbarmenubuttonRef.current
    }));

    return (
        <div className="layout-topbar">
            <Link href="/" className="layout-topbar-logo">
                <img src={`/layout/images/logo-${layoutConfig.colorScheme !== 'light' ? 'white' : 'dark'}.svg`} width="47.22px" height={'35px'} alt="logo" />
                <span>TALLER</span>
            </Link>

            <button ref={menubuttonRef} type="button" className="p-link layout-menu-button layout-topbar-button" onClick={onMenuToggle}>
                <i className="pi pi-bars" />
            </button>

            <button ref={topbarmenubuttonRef} type="button" className="p-link layout-topbar-menu-button layout-topbar-button" onClick={showProfileSidebar}>
                <i className="pi pi-ellipsis-v" />
            </button>

            <div ref={topbarmenuRef} className={classNames('layout-topbar-menu', { 'layout-topbar-menu-mobile-active': layoutState.profileSidebarVisible })}>
                {/* #119 — la campana. Sólo con sesión: sin usuario no hay a quién notificar. */}
                {usuario && <CampanaDeNotificaciones />}
                {usuario && (
                    <>
                        <Menu ref={menuDelUsuario} model={opcionesDelUsuario} popup id="menu-del-usuario" />
                        <button
                            type="button"
                            className="p-link flex align-items-center gap-2 mr-2"
                            onClick={(evento) => menuDelUsuario.current?.toggle(evento)}
                            aria-controls="menu-del-usuario"
                            aria-haspopup
                            title="Opciones de la cuenta"
                        >
                            <i className="pi pi-user" />
                            <div className="flex flex-column text-left">
                                <span className="font-medium">{usuario.nombre}</span>
                                <span className="text-500 text-sm" title={roles.map((rol) => rol.nombre).join(', ')}>
                                    {resumenDeRoles(roles)}
                                </span>
                            </div>
                            <i className="pi pi-angle-down text-500" />
                        </button>
                    </>
                )}
                <button type="button" className="p-link layout-topbar-button" onClick={() => void salir()} title="Cerrar sesión">
                    <i className="pi pi-sign-out"></i>
                    <span>Cerrar sesión</span>
                </button>
            </div>

            <CambiarContraseniaDialog visible={dialogoDeContrasenia} onHide={() => setDialogoDeContrasenia(false)} />
        </div>
    );
});

AppTopbar.displayName = 'AppTopbar';

export default AppTopbar;
