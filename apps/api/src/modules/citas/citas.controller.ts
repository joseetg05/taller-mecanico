import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { CitasService } from './citas.service';
import { CrearCitaDto } from './dto/crear-cita.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';

@Controller('citas')
export class CitasController {
    constructor(private readonly citasService: CitasService) {}

    /**
     * La lista, con los filtros de la agenda (#52). `desde`/`hasta` son ISO 8601 y el rango es
     * **cerrado-abierto** —`>= desde`, `< hasta`— que es lo que hace que «el día 5» sea
     * `desde=2026-09-05&hasta=2026-09-06` sin tener que pensar en el último milisegundo.
     */
    @RequierePermiso('citas/consultar')
    @Get()
    listar(
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('empleadoId') empleadoId?: string,
        @Query('estadoCitaId') estadoCitaId?: string,
        @Query('clienteId') clienteId?: string
    ) {
        return this.citasService.listar({
            desde,
            hasta,
            empleadoId: empleadoId ? Number(empleadoId) : undefined,
            estadoCitaId: estadoCitaId ? Number(estadoCitaId) : undefined,
            clienteId: clienteId ? Number(clienteId) : undefined
        });
    }

    /** Va antes de `:id` para que `'catalogos'` no lo tome como identificador. */
    @RequierePermiso('citas/consultar')
    @Get('catalogos')
    listarCatalogos(@Query('citaId') citaId?: string) {
        return this.citasService.listarCatalogos(citaId ? Number(citaId) : undefined);
    }

    @RequierePermiso('citas/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.citasService.obtener(id);
    }

    /**
     * Criterio 4: la cita nace en `'Programada'` con su código consecutivo, **los dos puestos
     * por el procedimiento**. El DTO no acepta ni uno ni otro.
     */
    @RequierePermiso('citas/registrar')
    @Post()
    crear(@Body() datos: CrearCitaDto) {
        return this.citasService.crear(datos);
    }
}
