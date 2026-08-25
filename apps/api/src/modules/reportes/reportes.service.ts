import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { enIsoUtc } from '../../common/fechas';
import { FiltroReporteDto } from './dto/filtro-reporte.dto';

interface FilaTrabajoPorPeriodo {
    OrdenTrabajoID: number;
    CodigoOrdenTrabajo: string;
    FechaApertura: Date | string;
    Cliente: string;
    Placa: string;
    Estado: string;
    TotalRegistros: number;
}

interface FilaTrabajoPorMecanico {
    EmpleadoID: number;
    Mecanico: string;
    TrabajosRealizados: number;
}

interface FilaHorasPorEmpleado {
    EmpleadoID: number;
    Empleado: string;
    HorasTrabajadas: number | string;
}

interface FilaServicioMasSolicitado {
    ServicioID: number;
    Servicio: string;
    VecesSolicitado: number;
    CantidadTotal: number | string;
}

interface FilaVehiculoPorMarcaYModelo {
    MarcaVehiculoID: number;
    Marca: string;
    ModeloVehiculoID: number;
    Modelo: string;
    CantidadVehiculos: number;
}

interface FilaClienteConVisitas {
    ClienteID: number;
    Cliente: string;
    Visitas: number;
}

interface FilaClienteConFacturacion {
    ClienteID: number;
    Cliente: string;
    TotalFacturado: number | string;
    CantidadFacturas: number;
}

/** `Recepciones`/`Diagnosticos`/`Servicios`/`Repuestos` llegan como texto JSON (`FOR JSON PATH`). */
interface FilaHistorialVehiculo {
    VehiculoID: number;
    Placa: string;
    Marca: string;
    Modelo: string;
    KilometrajeActual: number;
    Cliente: string;
    Recepciones: string | null;
    Diagnosticos: string | null;
    Servicios: string | null;
    Repuestos: string | null;
}

interface FilaVentaPorPeriodo {
    VentaID: number;
    CodigoVenta: string;
    FechaHora: Date | string;
    Cliente: string;
    Total: number | string;
    TotalRegistros: number;
    TotalGeneral: number | string;
}

interface FilaVentaPorVendedor {
    EmpleadoID: number;
    Vendedor: string;
    CantidadVentas: number;
    TotalVendido: number | string;
}

interface FilaVentaPorCategoria {
    CategoriaProductoID: number;
    Categoria: string;
    CantidadVendida: number | string;
    TotalVendido: number | string;
}

interface FilaProductoMasVendido {
    ProductoID: number;
    Producto: string;
    CantidadVendida: number | string;
    TotalVendido: number | string;
}

interface FilaProductoConPocaExistencia {
    ProductoID: number;
    Producto: string;
    ExistenciaMinima: number | string;
    ExistenciaTotal: number | string;
}

interface FilaProductoSinMovimiento {
    ProductoID: number;
    Producto: string;
}

interface FilaCompraPorProveedor {
    ProveedorID: number;
    Proveedor: string;
    CantidadCompras: number;
    TotalComprado: number | string;
}

interface FilaIngresoPorServicio {
    ServicioID: number;
    Servicio: string;
    CantidadFacturada: number | string;
    TotalIngresos: number | string;
}

interface FilaIngresoPorProducto {
    ProductoID: number;
    Producto: string;
    CantidadFacturada: number | string;
    TotalIngresos: number | string;
}

interface FilaFacturaPendiente {
    FacturaID: number;
    CodigoFactura: string;
    FechaHora: Date | string;
    Cliente: string;
    Total: number | string;
    SaldoPendiente: number | string;
    Estado: string;
    DiasDesdeEmision: number;
}

interface FilaUtilidadPorProducto {
    ProductoID: number;
    Producto: string;
    CantidadFacturada: number | string;
    TotalPrecioAplicado: number | string;
    CostoUnitarioEstimado: number | string | null;
    UtilidadEstimada: number | string | null;
}

interface FilaUtilidadPorOrden {
    OrdenTrabajoID: number;
    CodigoOrdenTrabajo: string;
    IngresoManoObra: number | string;
    IngresoRepuestos: number | string;
    CostoManoObra: number | string;
    CostoRepuestosEstimado: number | string | null;
    TieneRepuestosSinCosto: boolean;
}

interface FilaEstadoDeOrdenes {
    Categoria: string;
    Cantidad: number;
}

interface FilaVehiculosEnTaller {
    Cantidad: number;
}

/**
 * REP-01 a REP-04 (#122). Cada método es un `EXEC` directo: son reportes de sólo lectura, sin
 * reglas de negocio que traducir más allá de las que ya resuelve el procedimiento.
 */
@Injectable()
export class ReportesService {
    constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

    async trabajosPorPeriodo(filtro: FiltroReporteDto) {
        const filas: FilaTrabajoPorPeriodo[] = await this.dataSource.query('EXEC sp_Reportes_TrabajosPorPeriodo @0, @1, @2, @3', [
            filtro.desde ?? null,
            filtro.hasta ?? null,
            filtro.pagina ?? null,
            filtro.tamanioPagina ?? null
        ]);

        return filas.map((fila) => ({
            ordenTrabajoId: fila.OrdenTrabajoID,
            codigo: fila.CodigoOrdenTrabajo,
            fechaApertura: enIsoUtc(fila.FechaApertura),
            cliente: fila.Cliente,
            placa: fila.Placa,
            estado: fila.Estado
        }));
    }

    async trabajosPorMecanico(filtro: FiltroReporteDto) {
        const filas: FilaTrabajoPorMecanico[] = await this.dataSource.query('EXEC sp_Reportes_TrabajosPorMecanico @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            empleadoId: fila.EmpleadoID,
            mecanico: fila.Mecanico,
            trabajosRealizados: fila.TrabajosRealizados
        }));
    }

    async horasPorEmpleado(filtro: FiltroReporteDto) {
        const filas: FilaHorasPorEmpleado[] = await this.dataSource.query('EXEC sp_Reportes_HorasPorEmpleado @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            empleadoId: fila.EmpleadoID,
            empleado: fila.Empleado,
            horasTrabajadas: Number(fila.HorasTrabajadas)
        }));
    }

    async serviciosMasSolicitados(filtro: FiltroReporteDto) {
        const filas: FilaServicioMasSolicitado[] = await this.dataSource.query('EXEC sp_Reportes_ServiciosMasSolicitados @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            servicioId: fila.ServicioID,
            servicio: fila.Servicio,
            vecesSolicitado: fila.VecesSolicitado,
            cantidadTotal: Number(fila.CantidadTotal)
        }));
    }

    async vehiculosPorMarcaYModelo() {
        const filas: FilaVehiculoPorMarcaYModelo[] = await this.dataSource.query('EXEC sp_Reportes_VehiculosPorMarcaYModelo');

        return filas.map((fila) => ({
            marcaId: fila.MarcaVehiculoID,
            marca: fila.Marca,
            modeloId: fila.ModeloVehiculoID,
            modelo: fila.Modelo,
            cantidadVehiculos: fila.CantidadVehiculos
        }));
    }

    async clientesConMasVisitas(filtro: FiltroReporteDto) {
        const filas: FilaClienteConVisitas[] = await this.dataSource.query('EXEC sp_Reportes_ClientesConMasVisitas @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            clienteId: fila.ClienteID,
            cliente: fila.Cliente,
            visitas: fila.Visitas
        }));
    }

    async clientesConMayorFacturacion(filtro: FiltroReporteDto) {
        const filas: FilaClienteConFacturacion[] = await this.dataSource.query('EXEC sp_Reportes_ClientesConMayorFacturacion @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            clienteId: fila.ClienteID,
            cliente: fila.Cliente,
            totalFacturado: Number(fila.TotalFacturado),
            cantidadFacturas: fila.CantidadFacturas
        }));
    }

    async historialVehiculo(vehiculoId: number) {
        let filas: FilaHistorialVehiculo[];

        try {
            filas = await this.dataSource.query('EXEC sp_Reportes_HistorialVehiculo @0', [vehiculoId]);
        } catch (error) {
            const { number: numero } = error as { number?: number };

            if (numero === 52101) {
                throw new NotFoundException('El vehículo no existe.');
            }

            throw error;
        }

        if (filas.length === 0) {
            throw new NotFoundException('El vehículo no existe.');
        }

        const fila = filas[0];
        const lista = <T>(json: string | null): T[] => (json ? JSON.parse(json) : []);

        return {
            vehiculoId: fila.VehiculoID,
            placa: fila.Placa,
            marca: fila.Marca,
            modelo: fila.Modelo,
            kilometrajeActual: fila.KilometrajeActual,
            cliente: fila.Cliente,
            recepciones: lista<{ RecepcionID: number; CodigoRecepcion: string; FechaHoraIngreso: string; KilometrajeActual: number; MotivoVisita: string }>(fila.Recepciones).map((r) => ({
                recepcionId: r.RecepcionID,
                codigo: r.CodigoRecepcion,
                fechaHoraIngreso: enIsoUtc(r.FechaHoraIngreso),
                kilometraje: r.KilometrajeActual,
                motivoVisita: r.MotivoVisita
            })),
            diagnosticos: lista<{ DiagnosticoID: number; FechaHora: string; ProblemasEncontrados: string; Estado: string }>(fila.Diagnosticos).map((d) => ({
                diagnosticoId: d.DiagnosticoID,
                fechaHora: enIsoUtc(d.FechaHora),
                problemasEncontrados: d.ProblemasEncontrados,
                estado: d.Estado
            })),
            servicios: lista<{ ServicioXOrdenTrabajoID: number; ServicioID: number; Nombre: string; CodigoOrdenTrabajo: string; FechaApertura: string }>(fila.Servicios).map((s) => ({
                servicioId: s.ServicioID,
                nombre: s.Nombre,
                ordenTrabajo: s.CodigoOrdenTrabajo,
                fecha: enIsoUtc(s.FechaApertura)
            })),
            repuestos: lista<{ RepuestoXOrdenTrabajoID: number; ProductoID: number; Nombre: string; Cantidad: number; CodigoOrdenTrabajo: string; FechaApertura: string }>(fila.Repuestos).map((r) => ({
                productoId: r.ProductoID,
                nombre: r.Nombre,
                cantidad: r.Cantidad,
                ordenTrabajo: r.CodigoOrdenTrabajo,
                fecha: enIsoUtc(r.FechaApertura)
            }))
        };
    }

    async ventasPorPeriodo(filtro: FiltroReporteDto) {
        const filas: FilaVentaPorPeriodo[] = await this.dataSource.query('EXEC sp_Reportes_VentasPorPeriodo @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            ventaId: fila.VentaID,
            codigo: fila.CodigoVenta,
            fechaHora: enIsoUtc(fila.FechaHora),
            cliente: fila.Cliente,
            total: Number(fila.Total)
        }));
    }

    async ventasPorVendedor(filtro: FiltroReporteDto) {
        const filas: FilaVentaPorVendedor[] = await this.dataSource.query('EXEC sp_Reportes_VentasPorVendedor @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            empleadoId: fila.EmpleadoID,
            vendedor: fila.Vendedor,
            cantidadVentas: fila.CantidadVentas,
            totalVendido: Number(fila.TotalVendido)
        }));
    }

    async ventasPorCategoria(filtro: FiltroReporteDto) {
        const filas: FilaVentaPorCategoria[] = await this.dataSource.query('EXEC sp_Reportes_VentasPorCategoria @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            categoriaId: fila.CategoriaProductoID,
            categoria: fila.Categoria,
            cantidadVendida: Number(fila.CantidadVendida),
            totalVendido: Number(fila.TotalVendido)
        }));
    }

    async productosMasVendidos(filtro: FiltroReporteDto) {
        const filas: FilaProductoMasVendido[] = await this.dataSource.query('EXEC sp_Reportes_ProductosMasVendidos @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            productoId: fila.ProductoID,
            producto: fila.Producto,
            cantidadVendida: Number(fila.CantidadVendida),
            totalVendido: Number(fila.TotalVendido)
        }));
    }

    async productosConPocaExistencia() {
        const filas: FilaProductoConPocaExistencia[] = await this.dataSource.query('EXEC sp_Reportes_ProductosConPocaExistencia');

        return filas.map((fila) => ({
            productoId: fila.ProductoID,
            producto: fila.Producto,
            existenciaMinima: Number(fila.ExistenciaMinima),
            existenciaTotal: Number(fila.ExistenciaTotal)
        }));
    }

    async productosSinMovimiento(filtro: FiltroReporteDto) {
        const filas: FilaProductoSinMovimiento[] = await this.dataSource.query('EXEC sp_Reportes_ProductosSinMovimiento @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            productoId: fila.ProductoID,
            producto: fila.Producto
        }));
    }

    async comprasPorProveedor(filtro: FiltroReporteDto) {
        const filas: FilaCompraPorProveedor[] = await this.dataSource.query('EXEC sp_Reportes_ComprasPorProveedor @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            proveedorId: fila.ProveedorID,
            proveedor: fila.Proveedor,
            cantidadCompras: fila.CantidadCompras,
            totalComprado: Number(fila.TotalComprado)
        }));
    }

    async ingresosPorServicios(filtro: FiltroReporteDto) {
        const filas: FilaIngresoPorServicio[] = await this.dataSource.query('EXEC sp_Reportes_IngresosPorServicios @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            servicioId: fila.ServicioID,
            servicio: fila.Servicio,
            cantidadFacturada: Number(fila.CantidadFacturada),
            totalIngresos: Number(fila.TotalIngresos)
        }));
    }

    async ingresosPorVentaDeProductos(filtro: FiltroReporteDto) {
        const filas: FilaIngresoPorProducto[] = await this.dataSource.query('EXEC sp_Reportes_IngresosPorVentaDeProductos @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            productoId: fila.ProductoID,
            producto: fila.Producto,
            cantidadFacturada: Number(fila.CantidadFacturada),
            totalIngresos: Number(fila.TotalIngresos)
        }));
    }

    async facturasPendientesDePago(filtro: FiltroReporteDto) {
        const filas: FilaFacturaPendiente[] = await this.dataSource.query('EXEC sp_Reportes_FacturasPendientesDePago @0, @1', [filtro.pagina ?? null, filtro.tamanioPagina ?? null]);

        return filas.map((fila) => ({
            facturaId: fila.FacturaID,
            codigo: fila.CodigoFactura,
            fechaHora: enIsoUtc(fila.FechaHora),
            cliente: fila.Cliente,
            total: Number(fila.Total),
            saldoPendiente: Number(fila.SaldoPendiente),
            estado: fila.Estado,
            diasDesdeEmision: fila.DiasDesdeEmision
        }));
    }

    /**
     * REP-18, `[esquema]` (docs/DUDAS-121-136.md, bloqueo b): `costoUnitarioEstimado` y
     * `utilidadEstimada` salen `null` cuando el producto nunca tuvo una compra registrada —no
     * hay con qué estimar, y no es lo mismo que una utilidad de cero.
     */
    async utilidadEstimadaPorProducto(filtro: FiltroReporteDto) {
        const filas: FilaUtilidadPorProducto[] = await this.dataSource.query('EXEC sp_Reportes_UtilidadEstimadaPorProducto @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => ({
            productoId: fila.ProductoID,
            producto: fila.Producto,
            cantidadFacturada: Number(fila.CantidadFacturada),
            totalPrecioAplicado: Number(fila.TotalPrecioAplicado),
            costoUnitarioEstimado: fila.CostoUnitarioEstimado === null ? null : Number(fila.CostoUnitarioEstimado),
            utilidadEstimada: fila.UtilidadEstimada === null ? null : Number(fila.UtilidadEstimada),
            esEstimado: true
        }));
    }

    /** REP-19, mismo `[esquema]` que REP-18 para el costo de repuestos. */
    async utilidadEstimadaPorOrden(filtro: FiltroReporteDto) {
        const filas: FilaUtilidadPorOrden[] = await this.dataSource.query('EXEC sp_Reportes_UtilidadEstimadaPorOrden @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

        return filas.map((fila) => {
            const costoRepuestos = fila.CostoRepuestosEstimado === null ? null : Number(fila.CostoRepuestosEstimado);
            const costoManoObra = Number(fila.CostoManoObra);
            const ingresoTotal = Number(fila.IngresoManoObra) + Number(fila.IngresoRepuestos);

            return {
                ordenTrabajoId: fila.OrdenTrabajoID,
                codigo: fila.CodigoOrdenTrabajo,
                ingresoManoObra: Number(fila.IngresoManoObra),
                ingresoRepuestos: Number(fila.IngresoRepuestos),
                costoManoObra,
                costoRepuestosEstimado: costoRepuestos,
                tieneRepuestosSinCosto: Boolean(fila.TieneRepuestosSinCosto),
                utilidadEstimada: costoRepuestos === null ? null : ingresoTotal - costoManoObra - costoRepuestos,
                esEstimado: true
            };
        });
    }

    async estadoDeOrdenes() {
        const filas: FilaEstadoDeOrdenes[] = await this.dataSource.query('EXEC sp_Reportes_EstadoDeOrdenes');

        return filas.map((fila) => ({
            categoria: fila.Categoria,
            cantidad: fila.Cantidad
        }));
    }

    /**
     * #291, PAN-02: "vehículos en taller" — definición acordada en `docs/DUDAS-289-292.md`
     * sección #291. Un vehículo cuenta desde que existe una `OrdenTrabajo` en estado no
     * terminal sin fila en `EntregasVehiculos`; no desde la recepción (no hay ese vínculo
     * en el esquema hoy).
     */
    async vehiculosEnTaller() {
        const filas: FilaVehiculosEnTaller[] = await this.dataSource.query('EXEC sp_Reportes_VehiculosEnTaller');

        return { cantidad: Number(filas[0]?.Cantidad ?? 0) };
    }
}
