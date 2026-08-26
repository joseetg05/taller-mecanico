import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { configuracion } from './config/configuracion';
import { OrigenGuard } from './common/guards/origen.guard';
import { BaseDeDatosModule } from './config/base-de-datos.module';
import { SemillaService } from './config/semilla.service';
import { HealthModule } from './health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { PermisosGuard } from './modules/auth/permisos.guard';
import { BitacorasModule } from './modules/bitacoras/bitacoras.module';
import { CatalogosVehiculosModule } from './modules/catalogos-vehiculos/catalogos-vehiculos.module';
import { ConfiguracionModule } from './modules/configuracion/configuracion.module';
import { ReportesModule } from './modules/reportes/reportes.module';
import { CitasModule } from './modules/citas/citas.module';
import { ClientesModule } from './modules/clientes/clientes.module';
import { DiagnosticosModule } from './modules/diagnosticos/diagnosticos.module';
import { CotizacionesModule } from './modules/cotizaciones/cotizaciones.module';
import { OrdenesModule } from './modules/ordenes/ordenes.module';
import { EntregasModule } from './modules/entregas/entregas.module';
import { EmpleadosModule } from './modules/empleados/empleados.module';
import { ServiciosModule } from './modules/servicios/servicios.module';
import { ProductosModule } from './modules/productos/productos.module';
import { ProveedoresModule } from './modules/proveedores/proveedores.module';
import { ComprasModule } from './modules/compras/compras.module';
import { VentasModule } from './modules/ventas/ventas.module';
import { FacturasModule } from './modules/facturas/facturas.module';
import { PagosModule } from './modules/pagos/pagos.module';
import { GarantiasModule } from './modules/garantias/garantias.module';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module';
import { InventarioModule } from './modules/inventario/inventario.module';
import { PermisosModule } from './modules/permisos/permisos.module';
import { RecepcionesModule } from './modules/recepciones/recepciones.module';
import { VehiculosModule } from './modules/vehiculos/vehiculos.module';
import { RolesModule } from './modules/roles/roles.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';
import { PuestosEmpleadosModule } from './modules/puestos-empleados/puestos-empleados.module';
import { Empleado } from './modules/empleados/empleado.entity';
import { Permiso } from './modules/permisos/permiso.entity';
import { Rol } from './modules/roles/rol.entity';
import { Usuario } from './modules/usuarios/usuario.entity';
import { TiposIdentificacionesModule } from './modules/tiposIdentificaciones/tiposIdentificaciones.module';
import { UnidadesMedidaModule } from './modules/unidades-medida/unidades-medida.module';
import { CategoriasProductosModule } from './modules/categorias-productos/categorias-productos.module'; 
import {CategoriasServiciosModule } from './modules/categorias-servicios/categorias-servicios.module';
import { MarcasProductosModule } from './modules/marcas-productos/marcas-productos.module';
import { TiposProductosModule } from './modules/tipos-productos/tipos-productos.module';
import { ImpuestosModule } from './modules/impuestos/impuestos.module';

@Module({
    /*
     * Los dos guards son GLOBALES y el ORDEN importa: se ejecutan en el orden en que
     * están declarados.
     *
     * `OrigenGuard` va primero (#39, criterio 3): una escritura desde un origen ajeno se
     * corta antes de mirar la cookie, así que no se gasta una consulta de permisos en una
     * petición que va a rechazarse igual. Va también antes que el login, y a propósito:
     * es la única escritura pública, y es justo la que conviene proteger.
     *
     * `PermisosGuard` (#25): un endpoint sin `@RequierePermiso` queda cerrado (exige
     * sesión), nunca abierto. Sólo la lista blanca del guard pasa sin sesión.
     */
    providers: [
        SemillaService,
        { provide: APP_GUARD, useClass: OrigenGuard },
        { provide: APP_GUARD, useClass: PermisosGuard }
    ],
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            load: [configuracion],
            envFilePath: ['.env.local', '.env']
        }),
        BaseDeDatosModule,
        BitacorasModule,
        HealthModule,
        EmpleadosModule,
        PuestosEmpleadosModule,
        InventarioModule,
        ProveedoresModule,
        ComprasModule,
        VentasModule,
        FacturasModule,
        PagosModule,
        GarantiasModule,
        NotificacionesModule,
        ProductosModule,
        ServiciosModule,
        ClientesModule,
        VehiculosModule,
        CatalogosVehiculosModule,
        ConfiguracionModule,
        ReportesModule,
        CitasModule,
        RecepcionesModule,
        DiagnosticosModule,
        CotizacionesModule,
        OrdenesModule,
        EntregasModule,
        UsuariosModule,
        RolesModule,
        PermisosModule,
        AuthModule,
        TiposIdentificacionesModule,
        UnidadesMedidaModule,
        CategoriasProductosModule,
        CategoriasServiciosModule,
        MarcasProductosModule,
        TiposProductosModule,
        ImpuestosModule,
        TypeOrmModule.forFeature([Rol, Empleado, Permiso, Usuario])
    ]
})
export class AppModule {}
