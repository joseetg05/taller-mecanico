import { Body, Controller, Get, Param, ParseIntPipe, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EntregasService } from './entregas.service';
import { RegistrarEntregaDto } from './dto/registrar-entrega.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';
import { ApiErrorDeConflicto, ApiErrorDeValidacion, ApiErrorNoEncontrado, ApiErroresDeSesion } from '../../common/swagger/decoradores';

/**
 * Entrega del vehículo (#76).
 *
 * Cuelga de `ordenes/:id` porque **la entrega es de la orden**: no hay entrega sin orden, y el
 * identificador natural del recurso es la orden que se entrega.
 *
 * Pide `ordenes/cerrar`, que **ya existe y ya está asignada** a Administrador y Supervisor: cerrar el
 * trabajo y entregar el vehículo son la misma responsabilidad, y agregar una clave nueva obligaría a
 * asignarla a mano (lección del #44).
 */
@ApiTags('Entregas de vehículos')
@ApiErroresDeSesion()
@Controller('ordenes')
export class EntregasController {
    constructor(private readonly entregasService: EntregasService) {}

    /**
     * Lo que el formulario necesita **antes** de abrirse (criterio 1).
     *
     * Sobre todo el **kilometraje de ingreso**: es contra lo que el criterio 2 valida, y sin él la
     * pantalla dejaría el campo libre para que el usuario descubra el rechazo después de llenar once
     * campos.
     */
    @RequierePermiso('ordenes/cerrar')
    @ApiOperation({
        summary: 'Contexto para registrar la entrega',
        description:
            'Trae el **kilometraje de ingreso** —de la recepción de esa orden, o del vehículo si el camino `Cotización → Diagnóstico → Recepción` está incompleto—, el plazo de garantía por omisión, los estados de pago y si la orden ya tiene entrega.'
    })
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @Get(':id/entrega/contexto')
    obtenerContexto(@Param('id', ParseIntPipe) id: number) {
        return this.entregasService.obtenerContexto(id);
    }

    @RequierePermiso('ordenes/consultar')
    @ApiOperation({ summary: 'Entrega registrada de una orden', description: 'Devuelve `null` si la orden todavía no se entregó.' })
    @Get(':id/entrega')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.entregasService.obtenerPorOrden(id);
    }

    /**
     * Registro de la entrega (criterios 1 a 6).
     *
     * **`POST` de acción**, como aprobar (#66): es un hecho del negocio, no la edición de un campo.
     *
     * Y esta es la única puerta a `'Entregada'`: **el `PATCH` genérico de estado del #71 rechaza ese
     * destino**, o se podría marcar una orden como entregada sin kilometraje, sin persona que recibe y
     * sin aceptación del cliente.
     */
    @RequierePermiso('ordenes/cerrar')
    @ApiOperation({
        summary: 'Registrar la entrega del vehículo',
        description:
            'Inserta la entrega, deja la orden en `Entregada`, escribe el historial y actualiza el kilometraje del vehículo, **todo en una transacción**. El kilometraje de salida menor al de ingreso **se rechaza** —al contrario de la recepción (#53), que advierte y permite continuar—. La garantía de los trabajos **no se registra acá**: es el #114.'
    })
    @ApiErrorDeValidacion('Faltan las confirmaciones, o el kilometraje de salida es menor al de ingreso.')
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @ApiErrorDeConflicto('La orden ya tiene una entrega registrada.')
    @Post(':id/entrega')
    registrar(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: RegistrarEntregaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.entregasService.registrar(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
