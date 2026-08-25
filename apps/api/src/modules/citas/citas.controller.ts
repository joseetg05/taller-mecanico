import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { CitasService, ORDENES_DE_CITAS, OrdenDeCitas } from './citas.service';
import { ActualizarCitaDto } from './dto/actualizar-cita.dto';
import { CambiarEstadoCitaDto } from './dto/cambiar-estado-cita.dto';
import { CrearCitaDto } from './dto/crear-cita.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';
import { ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';

@ApiTags('Citas')
@ApiErroresDeSesion()
@Controller('citas')
export class CitasController {
    constructor(private readonly citasService: CitasService) {}

    /**
     * La lista, con los filtros de la agenda (#52). `desde`/`hasta` son ISO 8601 y el rango es
     * **cerrado-abierto** —`>= desde`, `< hasta`— que es lo que hace que «el día 5» sea
     * `desde=2026-09-05&hasta=2026-09-06` sin tener que pensar en el último milisegundo.
     */
    /**
     * #292 (RF-078/TRV-03): si la petición manda `pagina`, `tamanioPagina`, `orden` o `busqueda`
     * —los que usa la pestaña de lista—, la respuesta es `{ items, total }` y la resuelve
     * `sp_Citas_Listar` con `OFFSET/FETCH`. Sin ellos, se mantiene el arreglo de siempre: es lo
     * que sigue consumiendo la agenda (#52), que necesita el rango completo para el calendario.
     */
    @RequierePermiso('citas/consultar')
    @ApiOperation({ summary: 'Listar citas', description: 'Filtra por rango de fechas, mecánico, estado y cliente del lado del servidor. Con pagina/tamanioPagina/orden/busqueda devuelve una página paginada en la base (RNF-020); sin ellos, el arreglo completo del rango que usa la agenda.' })
    @ApiQuery({ name: 'desde', required: false, type: String })
    @ApiQuery({ name: 'hasta', required: false, type: String })
    @ApiQuery({ name: 'empleadoId', required: false, type: String })
    @ApiQuery({ name: 'estadoCitaId', required: false, type: String })
    @ApiQuery({ name: 'clienteId', required: false, type: String })
    @ApiQuery({ name: 'busqueda', required: false, type: String })
    @ApiQuery({ name: 'pagina', required: false, type: String })
    @ApiQuery({ name: 'tamanioPagina', required: false, type: String })
    @ApiQuery({ name: 'orden', required: false, type: String, enum: ORDENES_DE_CITAS })
    @Get()
    listar(
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('empleadoId') empleadoId?: string,
        @Query('estadoCitaId') estadoCitaId?: string,
        @Query('clienteId') clienteId?: string,
        @Query('busqueda') busqueda?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string,
        @Query('orden') orden?: string
    ) {
        const filtros = {
            desde,
            hasta,
            empleadoId: empleadoId ? Number(empleadoId) : undefined,
            estadoCitaId: estadoCitaId ? Number(estadoCitaId) : undefined,
            clienteId: clienteId ? Number(clienteId) : undefined
        };

        if (pagina || tamanioPagina || orden || busqueda) {
            return this.citasService.listarPaginado({
                ...filtros,
                busqueda,
                pagina: pagina ? Number(pagina) : undefined,
                tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined,
                orden: (ORDENES_DE_CITAS as readonly string[]).includes(orden ?? '') ? (orden as OrdenDeCitas) : undefined
            });
        }

        return this.citasService.listar(filtros);
    }

    /**
     * Disponibilidad del mecánico (#51). Es una **consulta**, no la validación: sirve para que
     * la pantalla avise antes de guardar.
     *
     * La regla la imponen `sp_Citas_Insertar` y `sp_Citas_CambiarEstado`, que rechazan con 409
     * aunque nadie haya llamado a esto. Es el criterio 4: **la validación va en el servidor y no
     * sólo en el navegador**, y no llamar a este endpoint no evade nada.
     *
     * `GET` y no `POST` porque no cambia nada: los parámetros van en la querystring.
     */
    @RequierePermiso('citas/consultar')
    @ApiOperation({ summary: 'Consultar los conflictos de un mecánico', description: 'Es una consulta, no la validación: sirve para avisar antes de guardar. La regla que no se puede evadir vive en el alta y en la reprogramación.' })
    @ApiQuery({ name: 'empleadoId', required: true, type: String })
    @ApiQuery({ name: 'fechaHora', required: true, type: String })
    @ApiQuery({ name: 'duracionEstimadaMin', required: false, type: String })
    @ApiQuery({ name: 'citaId', required: false, type: String })
    @Get('disponibilidad')
    consultarDisponibilidad(
        @Query('empleadoId') empleadoId: string,
        @Query('fechaHora') fechaHora: string,
        @Query('duracionEstimadaMin') duracionEstimadaMin?: string,
        @Query('citaId') citaId?: string
    ) {
        return this.citasService.consultarDisponibilidad(
            Number(empleadoId),
            fechaHora,
            duracionEstimadaMin ? Number(duracionEstimadaMin) : undefined,
            citaId ? Number(citaId) : undefined
        );
    }

    /** Va antes de `:id` para que `'catalogos'` no lo tome como identificador. */
    @RequierePermiso('citas/consultar')
    @ApiOperation({ summary: 'Catálogos para el alta de una cita', description: 'Servicios, mecánicos y estados. Los clientes y los vehículos los sirven sus propios módulos, para no tener dos listas que se desincronizan.' })
    @ApiQuery({ name: 'citaId', required: false, type: String })
    @Get('catalogos')
    listarCatalogos(@Query('citaId') citaId?: string) {
        return this.citasService.listarCatalogos(citaId ? Number(citaId) : undefined);
    }

    @RequierePermiso('citas/consultar')
    @ApiOperation({ summary: 'Obtener una cita' })
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.citasService.obtener(id);
    }

    /**
     * Criterio 4: la cita nace en `'Programada'` con su código consecutivo, **los dos puestos
     * por el procedimiento**. El DTO no acepta ni uno ni otro.
     */
    @RequierePermiso('citas/registrar')
    @ApiOperation({ summary: 'Registrar una cita', description: 'Nace en Programada y con su código consecutivo, generado dentro del procedimiento. Valida que el vehículo sea del cliente elegido —dos llaves foráneas que hay que comprobar como par— y que el mecánico esté libre en ese horario.' })
    @Post()
    crear(@Body() datos: CrearCitaDto) {
        return this.citasService.crear(datos);
    }

    /**
     * Los datos de la cita (#50). **No** el estado: `estadoCitaId` no es parte del DTO y
     * mandarlo responde 400. Mover la fecha por acá revalida la disponibilidad del mecánico.
     */
    @RequierePermiso('citas/modificar')
    @ApiOperation({ summary: 'Modificar una cita', description: 'No acepta el estado: eso va por su propio endpoint. Si cambia la fecha o el mecánico, se revalida la disponibilidad.' })
    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarCitaDto) {
        return this.citasService.actualizar(id, cambios);
    }

    /**
     * El estado (#50, criterios 1 a 5). Endpoint aparte porque es el que valida la **máquina de
     * estados**, exige la fecha nueva al reprogramar y el motivo al cancelar.
     *
     * Pide `citas/cancelar` y no `citas/modificar`: cancelar una cita es la operación que este
     * endpoint expone junto con las demás, y el catálogo ya tenía esa clave separada. Un rol
     * que puede corregir la hora de una cita no necesariamente puede cancelarla.
     *
     * `@UsuarioActual()` y la IP para la auditoría: quién cambió el estado y con qué motivo lo
     * sabe la petición, no la base.
     *
     * Devuelve la cita actualizada —no un 204— porque el criterio 5 pide reflejar el cambio sin
     * recargar la página.
     */
    @RequierePermiso('citas/cancelar')
    @ApiOperation({ summary: 'Cambiar el estado de una cita', description: 'Máquina de estados: Atendida y Cancelada son terminales, y Cliente ausente no lo es. Cancelar exige motivo, que queda en las observaciones y en la bitácora; reprogramar exige la fecha nueva y revalida el horario del mecánico.' })
    @Patch(':id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: CambiarEstadoCitaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.citasService.cambiarEstado(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
