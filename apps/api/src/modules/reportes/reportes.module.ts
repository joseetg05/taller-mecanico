import { Module } from '@nestjs/common';
import { ReportesController } from './reportes.controller';
import { ReportesService } from './reportes.service';

/**
 * #123 al #125 pueden sumar sus propios controladores/servicios si conviene separarlos —
 * arranca con el catálogo del #121 y los cuatro reportes del #122 en un único
 * controlador/servicio, porque comparten el mismo `FiltroReporteDto` y no hay todavía razón
 * para separarlos.
 */
@Module({
    controllers: [ReportesController],
    providers: [ReportesService]
})
export class ReportesModule {}
