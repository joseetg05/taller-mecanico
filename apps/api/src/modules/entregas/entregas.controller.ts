import { Body, Controller, Get, Param, ParseIntPipe, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EntregasService } from './entregas.service';
import { RegistrarEntregaDto } from './dto/registrar-entrega.dto';
import { AutorizarEntregaDto } from './dto/autorizar-entrega.dto';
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

    /**
     * Los pendientes de la orden (#77, §2.a).
     *
     * Pide `ordenes/consultar` y no la clave de autorización: ver qué falta es información, no una
     * excepción. Y la pantalla lo necesita **antes** de mostrar el botón de autorizar.
     */
    @RequierePermiso('ordenes/consultar')
    @ApiOperation({
        summary: 'Requisitos pendientes de la orden',
        description:
            'La **misma lista** que bloquea la entrega normal: la orden que no está terminada, las actividades sin cerrar y la factura con saldo. La de factura **hoy no devuelve nada** porque `Facturas` está vacía —la facturación es el #105— y eso es correcto: el día que exista, funciona sin tocar nada.'
    })
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @Get(':id/pendientes')
    listarPendientes(@Param('id', ParseIntPipe) id: number) {
        return this.entregasService.listarPendientes(id);
    }

    /**
     * Autorización de entrega con pendientes (#77).
     *
     * **Clave propia, `ordenes/autorizar-entrega`**, y no `ordenes/cerrar`: quien puede registrar una
     * entrega normal no es por eso quien puede autorizar la excepción, y si compartieran clave el
     * criterio 2 sería indistinguible del #76.
     *
     * El motivo es obligatorio y **su único registro es la bitácora** (§2.c): `EntregasVehiculos` no
     * tiene columna para él. Por eso acá la bitácora entra en la transacción y un fallo suyo deshace la
     * entrega.
     */
    @RequierePermiso('ordenes/autorizar-entrega')
    @ApiOperation({
        summary: 'Autorizar la entrega de un vehículo con pendientes',
        description:
            'Hace lo mismo que la entrega normal **salteando la lista de pendientes**, y deja el motivo en la bitácora **dentro de la misma transacción**: sin registro no hay autorización. El motivo queda además en el historial de la orden, para que la excepción no sea invisible en el detalle mientras las columnas de autorización no existan.'
    })
    @ApiErrorDeValidacion('Falta el motivo, faltan las confirmaciones, o el kilometraje es menor al de ingreso.')
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @ApiErrorDeConflicto('La orden ya tiene una entrega registrada.')
    @Post(':id/entrega/autorizar')
    autorizar(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AutorizarEntregaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.entregasService.autorizarConPendientes(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
