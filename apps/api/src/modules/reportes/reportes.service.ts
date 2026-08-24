import { Injectable } from '@nestjs/common';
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

/**
 * REP-01 a REP-04 (#122). Cada método es un `EXEC` directo: son reportes de sólo lectura, sin
 * reglas de negocio que traducir más allá de las que ya resuelve el procedimiento.
 */
@Injectable()
export class ReportesService {
    constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

    async trabajosPorPeriodo(filtro: FiltroReporteDto) {
        const filas: FilaTrabajoPorPeriodo[] = await this.dataSource.query('EXEC sp_Reportes_TrabajosPorPeriodo @0, @1', [filtro.desde ?? null, filtro.hasta ?? null]);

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
}
