import { ReactNode } from 'react';
import { CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo } from './dominio';
import { MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, AppMenuItem } from './layout';

type ChildContainerProps = {
    children: ReactNode;
};

export type { MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };
