import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@ApiTags('Estado del servicio')
@Controller('health')
export class HealthController {
    constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

    /** Chequeo de vida: responde 200 aunque la base esté caída, informando su estado. */
    @ApiOperation({
        summary: 'Chequeo de vida',
        description:
            'El único endpoint sin sesión además del login. Responde 200 incluso con la base caída, informando su estado en el cuerpo: sirve para saber si el problema es la API o la base.'
    })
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
