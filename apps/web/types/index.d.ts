import { ReactNode } from 'react';
import {
    ConversionEnOrden,
    EventoDeOrden,
    FiltrosDeOrdenes,
    MecanicoAsignable,
    MecanicoDeOrden,
    LineaDeOrdenNueva,
    OrdenDeTrabajo,
    OrdenDeTrabajoNueva,
    RepuestoDeOrden,
    ServicioDeOrden,
    ResolucionDeCotizacion,
    TipoDeResolucion,
    CambiosDeCotizacion,
    Cotizacion,
    CotizacionNueva,
    FiltrosDeCotizaciones,
    PrecargaDeCotizacion,
    RepuestoDeCotizacion,
    RepuestoDeCotizacionNuevo,
    RepuestoPrecargado,
    ServicioDeCotizacion,
    ServicioDeCotizacionNuevo,
    ServicioPrecargado,
    CambiosDeDiagnostico,
    EventoDeDiagnostico,
    Diagnostico,
    DiagnosticoNuevo,
    FiltrosDeDiagnosticos,
    MecanicoDelDiagnostico,
    RepuestoDelDiagnostico,
    ServicioDelDiagnostico,
    FotoDeRecepcion,
    AccesorioDeRecepcion,
    DanioDeRecepcion,
    Recepcion,
    RecepcionNueva,
    UltimoKilometraje,
    FiltrosDeRecepciones,
    ConflictoDeAgenda,
    DisponibilidadDelMecanico,
    CambiosDeCita,
    CambioDeEstadoDeCita,
    CatalogosDeCitas,
    Cita,
    CitaNueva,
    FiltrosDeCitas,
    OpcionDeCita,
    CambiosDeElemento,
    ClaveDeCatalogo,
    DefinicionDeCatalogo,
    ElementoDeCatalogo,
    ElementoNuevo,
    CambioDeEstado,
    DiagnosticoDelHistorial,
    HistorialDelVehiculo,
    KilometrajeRegistrado,
    LineaDeOrden,
    OrdenDelHistorial,
    CatalogosDeVehiculos,
    OpcionDeCatalogo,
    OpcionDeModelo,
    Vehiculo,
    VehiculoNuevo,
    Cliente,
    ClienteNuevo,
    CompraDelCliente,
    ConsultaPermisos,
    FacturaDelCliente,
    FacturacionDelCliente,
    PagoDeFactura,
    ReparacionDelCliente,
    VehiculoDelCliente,
    Empleado,
    PaginaDePermisos,
    Permiso,
    PermisoNuevo,
    Rol,
    RolAsignado,
    RolNuevo,
    TipoCliente,
    Usuario,
    UsuarioNuevo,
    CatalogoDeLineasDeOrden,
    LineaDeRepuestoNueva,
    LineaDeServicioNueva,
    OpcionDeProductoDeOrden,
    OpcionDeServicioDeOrden,
    ActividadDeOrden,
    CambioDeEstadoDeOrden,
    CambioDeEstadoDeOrdenNuevo,
    EstadoDeOrden,
    MecanicoAsignadoALaOrden,
    ContextoDeEntrega,
    EntregaDeVehiculo,
    EntregaNueva,
    AutorizacionDeEntrega,
    PendienteDeOrden,
    EmpleadoNuevo,
    SugerenciasDeEmpleado,
    CambiosDeEmpleado,
    CambioDeEstadoLaboral,
    Servicio,
    Producto,
    CompatibilidadDeProducto,
    CompatibilidadNueva,
    Bodega,
    BodegaNueva,
    CambiosDeBodega,
    TipoDeMovimiento,
    MovimientoDeInventario,
    ExistenciaDeProducto,
    MovimientoNuevo,
    FiltrosDeMovimientos,
    AjusteDeInventario,
    BajaPorDanio,
    TrasladoEntreBodegas,
    AlertaDeInventario,
    Proveedor,
    ProveedorNuevo,
    ProductoDelProveedor,
    ContactoDelProveedor,
    ContactoNuevo,
    CompraDelProveedor,
    PaginaDeCompras,
    SaldosDelProveedor,
    FiltrosDeComprasDeProveedor,
    Compra,
    CompraNueva,
    LineaDeCompra,
    LineaDeCompraNueva,
    PagoDeCompra,
    ModalidadDeCompra,
    FiltrosDeCompras,
    PaginaDeComprasLista,
    EstadoDeCompra,
    FormaDePago,
    Venta,
    VentaNueva,
    LineaDeVenta,
    LineaDeVentaNueva,
    EstadoDeVenta,
    ConfiguracionDeVentas,
    FacturaDeVenta,
    DevolucionDeVenta,
    DevolucionNueva,
    MotivoDeAnulacion,
    FiltrosDeVentas,
    PaginaDeVentas,
    Factura,
    FacturaNueva,
    LineaDeFactura,
    EstadoDeFactura,
    DatosDelTaller,
    MotivoDeAnulacionFactura,
    FacturaParaImpresion,
    PagoAplicado,
    CuadreDeFactura,
    CoberturaDeGarantia,
    EstadoDeGarantia,
    CatalogosDeGarantias,
    Garantia,
    GarantiaNueva,
    PagoListado,
    ArqueoPorForma,
    FiltrosDePagos,
    PaginaDePagos,
    CajeroConPagos,
    LineaDeCobro,
    PagoNuevo,
    FiltrosDeFacturas,
    PaginaDeFacturas
} from './dominio';
import {
    MenuProps,
    MenuModel,
    LayoutConfig,
    LayoutState,
    LayoutContextProps,
    MenuContextProps,
    AppConfigProps,
    NodeRef,
    AppTopbarRef,
    AppMenuItemProps,
    AppMenuItem
} from './layout';


type ChildContainerProps = {
    children: ReactNode;
};

export type { ConversionEnOrden, EventoDeOrden, FiltrosDeOrdenes, MecanicoAsignable, MecanicoDeOrden, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, CatalogoDeLineasDeOrden, LineaDeRepuestoNueva, LineaDeServicioNueva, OpcionDeProductoDeOrden, OpcionDeServicioDeOrden,  FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, ActividadDeOrden, MecanicoDeOrden,  FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, CambioDeEstadoDeOrden, CambioDeEstadoDeOrdenNuevo, EstadoDeOrden,  FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, MecanicoAsignadoALaOrden, FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, ContextoDeEntrega, EntregaDeVehiculo, EntregaNueva,  FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, AutorizacionDeEntrega, ContextoDeEntrega, EntregaDeVehiculo, EntregaNueva, PendienteDeOrden,  FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, EmpleadoNuevo, SugerenciasDeEmpleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, EmpleadoNuevo, CambiosDeEmpleado, CambioDeEstadoLaboral, SugerenciasDeEmpleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, Servicio, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, Producto, CompatibilidadDeProducto, CompatibilidadNueva, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, Bodega, BodegaNueva, CambiosDeBodega, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, Bodega, TipoDeMovimiento, MovimientoDeInventario, ExistenciaDeProducto, MovimientoNuevo, FiltrosDeMovimientos, BodegaNueva, CambiosDeBodega, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, Bodega, TipoDeMovimiento, MovimientoDeInventario, ExistenciaDeProducto, MovimientoNuevo, AjusteDeInventario, BajaPorDanio, FiltrosDeMovimientos, BodegaNueva, CambiosDeBodega, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, Bodega, TipoDeMovimiento, MovimientoDeInventario, ExistenciaDeProducto, MovimientoNuevo, AjusteDeInventario, BajaPorDanio, TrasladoEntreBodegas, FiltrosDeMovimientos, BodegaNueva, CambiosDeBodega, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };

export type { ConversionEnOrden, EventoDeOrden, FiltrosDeOrdenes, LineaDeOrdenNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden, ResolucionDeCotizacion, TipoDeResolucion, CambiosDeCotizacion, Cotizacion, CotizacionNueva, FiltrosDeCotizaciones, PrecargaDeCotizacion, RepuestoDeCotizacion, RepuestoDeCotizacionNuevo, RepuestoPrecargado, ServicioDeCotizacion, ServicioDeCotizacionNuevo, ServicioPrecargado, MenuProps, MenuModel, LayoutConfig, LayoutState, LayoutContextProps, MenuContextProps, AppConfigProps, NodeRef, AppTopbarRef, AppMenuItemProps, ChildContainerProps, AppMenuItem, CambiosDeDiagnostico, EventoDeDiagnostico, Diagnostico, DiagnosticoNuevo, FiltrosDeDiagnosticos, MecanicoDelDiagnostico, RepuestoDelDiagnostico, ServicioDelDiagnostico, FotoDeRecepcion, AccesorioDeRecepcion, DanioDeRecepcion, Recepcion, RecepcionNueva, UltimoKilometraje, FiltrosDeRecepciones, ConflictoDeAgenda, DisponibilidadDelMecanico, CambiosDeCita, CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, FiltrosDeCitas, OpcionDeCita, CambiosDeElemento, ClaveDeCatalogo, DefinicionDeCatalogo, ElementoDeCatalogo, ElementoNuevo, CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, CatalogosDeVehiculos, OpcionDeCatalogo, OpcionDeModelo, Vehiculo, VehiculoNuevo, Cliente, ClienteNuevo, CompraDelCliente, ConsultaPermisos, FacturaDelCliente, FacturacionDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente, Empleado, Bodega, TipoDeMovimiento, MovimientoDeInventario, ExistenciaDeProducto, MovimientoNuevo, AjusteDeInventario, BajaPorDanio, AlertaDeInventario, Proveedor, ProveedorNuevo, ProductoDelProveedor, ContactoDelProveedor, ContactoNuevo, CompraDelProveedor, PaginaDeCompras, SaldosDelProveedor, FiltrosDeComprasDeProveedor, Compra, CompraNueva, LineaDeCompra, LineaDeCompraNueva, PagoDeCompra, ModalidadDeCompra, FiltrosDeCompras, PaginaDeComprasLista, EstadoDeCompra, FormaDePago, Venta, VentaNueva, LineaDeVenta, LineaDeVentaNueva, EstadoDeVenta, ConfiguracionDeVentas, FacturaDeVenta, DevolucionDeVenta, DevolucionNueva, MotivoDeAnulacion, FiltrosDeVentas, PaginaDeVentas, Factura, FacturaNueva, LineaDeFactura, EstadoDeFactura, DatosDelTaller, MotivoDeAnulacionFactura, FacturaParaImpresion, PagoAplicado, CuadreDeFactura, CoberturaDeGarantia, EstadoDeGarantia, CatalogosDeGarantias, Garantia, GarantiaNueva, PagoListado, ArqueoPorForma, FiltrosDePagos, PaginaDePagos, CajeroConPagos, LineaDeCobro, PagoNuevo, FiltrosDeFacturas, PaginaDeFacturas, TrasladoEntreBodegas, FiltrosDeMovimientos, BodegaNueva, CambiosDeBodega, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolAsignado, RolNuevo, TipoCliente, Usuario, UsuarioNuevo };
