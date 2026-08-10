import { Controller, Get } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Controller('health')
export class HealthController {
    constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

    /** Chequeo de vida: responde 200 aunque la base esté caída, informando su estado. */
    @Get()
    async estado() {
        let baseDeDatos = 'desconectada';

        try {
            await this.dataSource.query('SELECT 1');
            baseDeDatos = 'conectada';
        } catch {
            // El detalle del error no se expone: queda en el log de TypeORM.
        }

        return {
            estado: 'ok',
            baseDeDatos,
            timestamp: new Date().toISOString()
        };
    }
}
