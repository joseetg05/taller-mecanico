import { Module } from '@nestjs/common';
import { ReportesController } from './reportes.controller';

/**
 * #122 al #125 agregan sus propios controladores/servicios a este módulo (uno por reporte o por
 * familia de reportes, según convenga) — arranca sólo con el catálogo del #121.
 */
@Module({
    controllers: [ReportesController]
})
export class ReportesModule {}
