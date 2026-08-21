import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { RecepcionesService } from './recepciones.service';
import { CrearRecepcionDto } from './dto/crear-recepcion.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';

/**
 * Recepciones (#53 y #54).
 *
 * Permisos: `recepciones/consultar` y `recepciones/registrar`. **Las dos claves las estrena este
 * tiquete** — el catálogo no tenía ninguna de recepciones (§2.e), cuarta vez que pasa en estas
 * fases.
 *
 * **No hay `desactivar`**: una recepción no se desactiva ni se borra. Es un hecho que ocurrió —el
 * vehículo entró al taller— y ninguno de los dos tiquetes del módulo pide anularla.
 */
@Controller('recepciones')
export class RecepcionesController {
    constructor(private readonly recepcionesService: RecepcionesService) {}

    @RequierePermiso('recepciones/consultar')
    @Get()
    listar(
        @Query('clienteId') clienteId?: string,
        @Query('vehiculoId') vehiculoId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string
    ) {
        return this.recepcionesService.listar({
            clienteId: clienteId ? Number(clienteId) : undefined,
            vehiculoId: vehiculoId ? Number(vehiculoId) : undefined,
            desde,
            hasta
        });
    }

    /**
     * El último kilometraje del vehículo (criterio 4). Va **antes** de `:id` para que no lo tome
     * como identificador.
     *
     * Es una consulta para poder advertir antes de guardar; la regla la impone el alta, que
     * rechaza un kilometraje menor sin confirmar aunque nadie llame a esto. Misma separación que
     * el #51 con la disponibilidad.
     */
    @RequierePermiso('recepciones/registrar')
    @Get('ultimo-kilometraje/:vehiculoId')
    ultimoKilometraje(@Param('vehiculoId', ParseIntPipe) vehiculoId: number) {
        return this.recepcionesService.ultimoKilometraje(vehiculoId);
    }

    @RequierePermiso('recepciones/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.recepcionesService.obtener(id);
    }

    /**
     * Criterio 2: el consecutivo lo genera el procedimiento y viene en la respuesta, que es lo
     * que la pantalla muestra («mostrarlo en pantalla»).
     */
    @RequierePermiso('recepciones/registrar')
    @Post()
    crear(@Body() datos: CrearRecepcionDto) {
        return this.recepcionesService.crear(datos);
    }
}
