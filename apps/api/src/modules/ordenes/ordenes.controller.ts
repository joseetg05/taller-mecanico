import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { OrdenesService } from './ordenes.service';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { CambiarEstadoOrdenDto } from './dto/cambiar-estado-orden.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';
import { ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { ApiErrorDeConflicto, ApiErrorDeValidacion, ApiErrorNoEncontrado, ApiErroresDeSesion } from '../../common/swagger/decoradores';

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

    /**
     * El desplegable del criterio 1 del #71.
     *
     * **`catalogos/estados` y no `estados`**: una ruta de un solo segmento competiría con
     * `GET /ordenes/:id` y `ParseIntPipe` rebotaría con un 400 según el orden de declaración.
     */
    @RequierePermiso('ordenes/consultar')
    @ApiOperation({
        summary: 'Listar los diez estados de la orden',
        description: 'El catálogo **desde el servidor**: los ids arrancan en 1002, así que una constante del front numerada 1..10 consultaría estados que no existen (§11.5 de la guía técnica).'
    })
    @Get('catalogos/estados')
    listarEstados() {
        return this.ordenesService.listarEstados();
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
     * El historial de la pestaña (#71, criterio 4), con **el estado anterior derivado**.
     */
    @RequierePermiso('ordenes/consultar')
    @ApiOperation({
        summary: 'Historial de estados de la orden',
        description:
            'Orden cronológico con usuario, fecha, hora, **estado anterior y nuevo** y observación. El anterior **se deriva** con `LAG`: la tabla guarda un solo estado por fila, y guardarlo duplicado permitiría que las dos versiones se contradigan. El orden desempata por id, porque dos cambios del mismo segundo dejarían el anterior equivocado.'
    })
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @Get(':id/historial')
    listarHistorial(@Param('id', ParseIntPipe) id: number) {
        return this.ordenesService.listarHistorial(id);
    }

    /**
     * Cambio de estado (#71).
     *
     * `PATCH` porque es **la edición de un campo con reglas**, a diferencia de aprobar (#66) o entregar
     * (#76), que son acciones de negocio con su propio `POST`.
     *
     * Y este endpoint **rechaza `'Aprobada'` y `'Entregada'`** a propósito: si los aceptara, el permiso
     * y la confirmación de esos dos tiquetes se evadirían con una línea de `curl`.
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({
        summary: 'Cambiar el estado de la orden',
        description:
            'La observación es **obligatoria** (criterio 2) aunque la columna admita nulos. La máquina de transiciones vive en el procedimiento. **`Aprobada` y `Entregada` se rechazan**: tienen su propia acción (#66 y #76), y aceptarlas acá evadiría su permiso y su confirmación. `Entregada` y `Cancelada` son terminales.'
    })
    @ApiErrorDeValidacion('Falta la observación, o el estado indicado no existe.')
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @ApiErrorDeConflicto('La transición no está permitida desde el estado actual, o el destino tiene su propia acción.')
    @Patch(':id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: CambiarEstadoOrdenDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ordenesService.cambiarEstado(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
