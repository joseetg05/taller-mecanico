import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { OrdenesService } from './ordenes.service';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { RegistrarActividadDto } from './dto/registrar-actividad.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';
import { ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { ApiErrorDeValidacion, ApiErrorNoEncontrado, ApiErroresDeSesion } from '../../common/swagger/decoradores';

/**
 * Órdenes de trabajo (#65).
 *
 * **Los permisos `ordenes/*` ya existían en el catálogo** desde el #22 —al contrario de los de
 * cotizaciones, que el #60 tuvo que crear—, pero **no estaban asignados a ningún rol operativo**:
 * `sql/procedimientos/ordenes.sql` los asigna a los roles que ya pueden registrar diagnósticos. Es la
 * lección del #44: una clave en `Permisos` sin fila en `PermisosXRoles` da 403 hasta al administrador.
 */
@ApiTags('Órdenes de trabajo')
@ApiErroresDeSesion()
@Controller('ordenes')
export class OrdenesController {
    constructor(private readonly ordenesService: OrdenesService) {}

    @RequierePermiso('ordenes/consultar')
    @ApiOperation({ summary: 'Listar órdenes de trabajo', description: 'Filtra por estado y prioridad. Cada orden trae sus servicios, sus repuestos y su historial de estados.' })
    @ApiQuery({ name: 'clienteId', required: false, type: String })
    @ApiQuery({ name: 'vehiculoId', required: false, type: String })
    @ApiQuery({ name: 'cotizacionId', required: false, type: String })
    @ApiQuery({ name: 'estadoOrdenId', required: false, type: String })
    @ApiQuery({ name: 'prioridad', required: false, type: String })
    @ApiQuery({ name: 'desde', required: false, type: String })
    @ApiQuery({ name: 'hasta', required: false, type: String })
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
    @ApiOperation({ summary: 'Obtener una orden de trabajo', description: 'Con el trabajo autorizado y la línea de tiempo de sus cambios de estado.' })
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
    @ApiOperation({ summary: 'Generar una orden de trabajo', description: 'Nace en Registrada, con su código consecutivo y el primer registro del historial, todo en una transacción. El cliente se deriva del vehículo, así que no se puede registrar una orden cuyo cliente no sea el dueño del carro. Hoy toda orden exige una cotización: OrdenesTrabajo.CotizacionID no admite nulos en el esquema actual, y el parámetro ya está preparado para ser opcional el día que eso cambie.' })
    @Post()
    crear(@Body() datos: CrearOrdenDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.ordenesService.crear(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Registro de actividad y horas (#69).
     *
     * Pide `ordenes/registrar` —la capacidad— y **la pertenencia va aparte**: el criterio 5 no es un
     * permiso, es una relación entre el usuario y el registro, y la resuelve el procedimiento. Un
     * mecánico con la clave puede registrar horas, pero **sólo en sus órdenes**.
     *
     * `POST` y no `PATCH` aunque adentro sea un `UPDATE`: para el usuario es «registrar mi actividad»,
     * no «editar un campo de una fila».
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({
        summary: 'Registrar la actividad y las horas de un mecánico',
        description:
            '**Actualiza la fila de la asignación** (#67) en vez de insertar otra: el esquema puso la asignación y la actividad en la misma fila, así que un mecánico tiene una actividad por orden. Un mecánico sólo puede registrar **la suya y en órdenes que tiene asignadas**; con `ordenes/aprobar` se puede registrar la de otro. El costo de la mano de obra entra en el total de la orden, que **se calcula** —no hay columna—.'
    })
    @ApiErrorDeValidacion('Fechas invertidas, horas menores o iguales a cero, o estado de actividad fuera de la lista.')
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @Post(':id/actividad')
    registrarActividad(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: RegistrarActividadDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ordenesService.registrarActividad(id, datos, actual, direccionIpDe(peticion));
    }
}
