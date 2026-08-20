import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { DiagnosticosService } from './diagnosticos.service';
import { CrearDiagnosticoDto } from './dto/crear-diagnostico.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';

/**
 * Diagnósticos (#55 a #59).
 *
 * Permisos: `diagnosticos/consultar`, `diagnosticos/registrar`, `diagnosticos/aprobar` —los tres ya
 * estaban— y **`diagnosticos/modificar`, que este tiquete agrega** (§2.d del #55): el catálogo no lo
 * tenía y el #56 es «modificar diagnóstico». Quinta vez que pasa en estas fases.
 */
@Controller('diagnosticos')
export class DiagnosticosController {
    constructor(private readonly diagnosticosService: DiagnosticosService) {}

    @RequierePermiso('diagnosticos/consultar')
    @Get()
    listar(
        @Query('recepcionId') recepcionId?: string,
        @Query('estadoDiagnosticoId') estadoDiagnosticoId?: string,
        @Query('vehiculoId') vehiculoId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string
    ) {
        return this.diagnosticosService.listar({
            recepcionId: recepcionId ? Number(recepcionId) : undefined,
            estadoDiagnosticoId: estadoDiagnosticoId ? Number(estadoDiagnosticoId) : undefined,
            vehiculoId: vehiculoId ? Number(vehiculoId) : undefined,
            desde,
            hasta
        });
    }

    @RequierePermiso('diagnosticos/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.diagnosticosService.obtener(id);
    }

    /** Criterio 5: nace en `'Pendiente'`, que lo fija el procedimiento y no el DTO. */
    @RequierePermiso('diagnosticos/registrar')
    @Post()
    crear(@Body() datos: CrearDiagnosticoDto) {
        return this.diagnosticosService.crear(datos);
    }
}
