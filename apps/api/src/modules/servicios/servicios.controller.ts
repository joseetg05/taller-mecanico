import { Body, Controller, Get, Param, ParseIntPipe, Patch, Req } from '@nestjs/common';
import { Request } from 'express';
import { ServiciosService } from './servicios.service';
import { ActualizarPrecioDto } from './dto/actualizar-precio.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Servicios (#79).
 *
 * **Las claves `servicios/*` las estrena este tiquete**: el catálogo no tenía ninguna. Son dos, y la
 * distinción es el punto del criterio 1: `servicios/consultar` para ver la tarifa y
 * **`servicios/modificar-precio`, sólo para Administrador**, para cambiarla. Se puede poder corregir el
 * nombre de un servicio sin poder cambiar su precio.
 *
 * El alta y la edición general del servicio son el **#78**, que extiende este módulo.
 */
@Controller('servicios')
export class ServiciosController {
    constructor(private readonly serviciosService: ServiciosService) {}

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
        @Req() peticion: Request
    ) {
        return this.serviciosService.actualizarPrecio(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
