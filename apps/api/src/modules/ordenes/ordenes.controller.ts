import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { OrdenesService } from './ordenes.service';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Órdenes de trabajo (#65).
 *
 * **Los permisos `ordenes/*` ya existían en el catálogo** desde el #22 —al contrario de los de
 * cotizaciones, que el #60 tuvo que crear—, pero **no estaban asignados a ningún rol operativo**:
 * `sql/procedimientos/ordenes.sql` los asigna a los roles que ya pueden registrar diagnósticos. Es la
 * lección del #44: una clave en `Permisos` sin fila en `PermisosXRoles` da 403 hasta al administrador.
 */
@Controller('ordenes')
export class OrdenesController {
    constructor(private readonly ordenesService: OrdenesService) {}

    @RequierePermiso('ordenes/consultar')
    @Get()
    listar(
        @Query('clienteId') clienteId?: string,
        @Query('vehiculoId') vehiculoId?: string,
        @Query('cotizacionId') cotizacionId?: string,
        @Query('estadoOrdenId') estadoOrdenId?: string,
        @Query('prioridad') prioridad?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string
    ) {
        return this.ordenesService.listar({
            clienteId: clienteId ? Number(clienteId) : undefined,
            vehiculoId: vehiculoId ? Number(vehiculoId) : undefined,
            cotizacionId: cotizacionId ? Number(cotizacionId) : undefined,
            estadoOrdenId: estadoOrdenId ? Number(estadoOrdenId) : undefined,
            prioridad,
            desde,
            hasta
        });
    }

    @RequierePermiso('ordenes/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.ordenesService.obtener(id);
    }

    /**
     * Alta (#65). El consecutivo, el estado `'Registrada'` y el primer registro del historial los pone
     * el procedimiento.
     *
     * **El cliente no viaja en el cuerpo**: se deriva del vehículo (§2.c).
     */
    @RequierePermiso('ordenes/registrar')
    @Post()
    crear(@Body() datos: CrearOrdenDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.ordenesService.crear(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Aprobación (#66). `POST` y no `PATCH`: aprobar es **una acción de negocio**, como en el #57 y el
     * #62, no la edición de un campo.
     *
     * `ordenes/aprobar` **ya estaba en el catálogo y asignado** a Administrador y Supervisor (§2.c del
     * #66): es la excepción de la serie, no hay nada que sembrar. Y significa que **el Mecánico no
     * puede aprobar su propia orden**, que es justo lo que el criterio 1 quiere.
     *
     * Sin cuerpo: la observación del historial la pone el procedimiento.
     */
    @RequierePermiso('ordenes/aprobar')
    @Post(':id/aprobar')
    aprobar(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.ordenesService.aprobar(id, actual.usuarioId, direccionIpDe(peticion));
    }
}
