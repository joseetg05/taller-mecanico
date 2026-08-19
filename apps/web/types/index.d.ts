import { ReactNode } from 'react';
import { ConsultaPermisos, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, Usuario, UsuarioNuevo } from './dominio';
import { MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, AppMenuItem } from './layout';

type ChildContainerProps = {
    children: ReactNode;
};

export type { MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, ConsultaPermisos, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, Usuario, UsuarioNuevo };
