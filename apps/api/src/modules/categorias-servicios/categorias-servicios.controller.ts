import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Req,
} from '@nestjs/common';
import { Request } from 'express';
import { CategoriasServiciosService } from './categorias-servicios.service';
import { CrearCategoriaServicioDto } from './dto/crear-categoria-servicio.dto';
import { ActualizarCategoriaServicioDto } from './dto/actualizar-categoria-servicio.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Categorías de servicios.
 *
 * Clave de permiso: `servicios/categorias/modificar` para escritura.
 * Lectura: `servicios/consultar` (quien consulta servicios necesita ver categorías).
 */
@Controller('servicios/categorias')
export class CategoriasServiciosController {
    constructor(private readonly categoriasServiciosService: CategoriasServiciosService) {}

    /* ============================================================
       Lectura
       ============================================================ */

    @RequierePermiso('servicios/consultar')
    @Get()
    listar() {
        return this.categoriasServiciosService.listar();
    }

    @RequierePermiso('servicios/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.categoriasServiciosService.obtener(id);
    }

    /* ============================================================
       Alta
       ============================================================ */

    @RequierePermiso('servicios/categorias/modificar')
    @Post()
    insertar(
        @Body() datos: CrearCategoriaServicioDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request,
    ) {
        return this.categoriasServiciosService.insertar(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /* ============================================================
       Edición
       ============================================================ */

    @RequierePermiso('servicios/categorias/modificar')
    @Patch(':id')
    actualizar(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: ActualizarCategoriaServicioDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request,
    ) {
        return this.categoriasServiciosService.actualizar(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /* ============================================================
       Cambio de estado
       ============================================================ */

    @RequierePermiso('servicios/categorias/modificar')
    @Patch(':id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body('estado') estado: boolean,
    ) {
        return this.categoriasServiciosService.cambiarEstado(id, estado);
    }

    /* ============================================================
       Eliminación
       ============================================================ */

    @RequierePermiso('servicios/categorias/modificar')
    @HttpCode(HttpStatus.NO_CONTENT)
    @Delete(':id')
    eliminar(
        @Param('id', ParseIntPipe) id: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request,
    ) {
        return this.categoriasServiciosService.eliminar(id, actual.usuarioId, direccionIpDe(peticion));
    }
}
