/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { classNames } from 'primereact/utils';
import React, { forwardRef, useContext, useImperativeHandle, useRef } from 'react';
import { AppTopbarRef, Rol } from '@/types';
import { LayoutContext } from './context/layoutcontext';
import { useSesion } from './context/sesioncontext';
import { useRouter } from 'next/navigation';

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
    const { usuario, roles, salir } = useSesion();
    const router = useRouter();
    const menubuttonRef = useRef(null);
    const topbarmenuRef = useRef(null);
    const topbarmenubuttonRef = useRef(null);

    const cerrar = async () => {
        await salir();
        router.replace('/auth/login');
    };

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
                {usuario && (
                    <div className="flex align-items-center gap-2 mr-2">
                        <i className="pi pi-user" />
                        <div className="flex flex-column">
                            <span className="font-medium">{usuario.nombre}</span>
                            <span className="text-500 text-sm" title={roles.map((rol) => rol.nombre).join(', ')}>
                                {resumenDeRoles(roles)}
                            </span>
                        </div>
                    </div>
                )}
                <button type="button" className="p-link layout-topbar-button" onClick={cerrar} title="Cerrar sesión">
                    <i className="pi pi-sign-out"></i>
                    <span>Cerrar sesión</span>
                </button>
            </div>
        </div>
    );
});

AppTopbar.displayName = 'AppTopbar';

export default AppTopbar;
