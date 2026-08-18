import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { EmpleadosService } from './empleados.service';

/**
 * Sólo consulta: alta y edición de empleados son de la Fase de personal. Acá existe
 * para alimentar el desplegable de empleados en la pantalla de usuarios (issue #147).
 */
@Controller('empleados')
export class EmpleadosController {
    constructor(private readonly empleadosService: EmpleadosService) {}

    @Get()
    listar() {
        return this.empleadosService.listar();
    }

    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.empleadosService.obtener(id);
    }
}
