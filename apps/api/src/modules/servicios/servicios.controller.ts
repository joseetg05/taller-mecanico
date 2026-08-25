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
import { ServiciosService } from './servicios.service';
import { ActualizarPrecioDto } from './dto/actualizar-precio.dto';
import { CrearServicioDto } from './dto/crear-servicio.dto';
import { ActualizarServicioDto } from './dto/actualizar-servicio.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Servicios (#79, #78).
 *
 * **Las claves `servicios/*` las estrena el #79**. Son tres:
 *   - `servicios/consultar` — ver el catálogo y sus tarifas
 *   - `servicios/modificar` — alta, edición general y cambio de estado (#78)
 *   - `servicios/modificar-precio` — cambio de precio, sólo Administrador (#79)
 *
 * La distinción entre `modificar` y `modificar-precio` es el punto del criterio 1 del #79:
 * se puede poder corregir el nombre de un servicio sin poder cambiar su tarifa.
 */
@Controller('servicios')
export class ServiciosController {
    constructor(private readonly serviciosService: ServiciosService) {}

    /* ============================================================
       Lectura
       ============================================================ */

    @RequierePermiso('servicios/consultar')
    @Get()
    listar() {
        return this.serviciosService.listar();
    }

    @RequierePermiso('servicios/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.serviciosService.obtener(id);
    }

    /* ============================================================
       Alta (#78)
       ============================================================ */

    @RequierePermiso('servicios/modificar')
    @Post()
    insertar(
        @Body() datos: CrearServicioDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request,
    ) {
        return this.serviciosService.insertar(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /* ============================================================
       Edición general (#78)
       ============================================================ */

    @RequierePermiso('servicios/modificar')
    @Patch(':id')
    actualizar(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: ActualizarServicioDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request,
    ) {
        return this.serviciosService.actualizar(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /* ============================================================
       Cambio de estado (#78)
       ============================================================ */

    @RequierePermiso('servicios/modificar')
    @Patch(':id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body('estado') estado: boolean,
    ) {
        return this.serviciosService.cambiarEstado(id, estado);
    }

    /* ============================================================
       Eliminación (#78)
       ============================================================ */

    @RequierePermiso('servicios/modificar')
    @HttpCode(HttpStatus.NO_CONTENT)
    @Delete(':id')
    eliminar(
        @Param('id', ParseIntPipe) id: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request,
    ) {
        return this.serviciosService.eliminar(id, actual.usuarioId, direccionIpDe(peticion));
    }

    /* ============================================================
       Cambio de precio (#79)
       ============================================================ */

    /**
     * Cambio de precio (#79).
     *
     * `PATCH` de un sub-recurso y **no un campo del `PATCH` general**: el precio tiene su propia clave,
     * así que tiene que tener su propia puerta. Si viajara en el cuerpo del `PATCH` del #78, quien
     * pudiera editar el nombre podría cambiar la tarifa.
     */
    @RequierePermiso('servicios/modificar-precio')
    @Patch(':id/precio')
    actualizarPrecio(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: ActualizarPrecioDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request,
    ) {
        return this.serviciosService.actualizarPrecio(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}