import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { CitasService } from './citas.service';
import { ActualizarCitaDto } from './dto/actualizar-cita.dto';
import { CambiarEstadoCitaDto } from './dto/cambiar-estado-cita.dto';
import { CrearCitaDto } from './dto/crear-cita.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

@Controller('citas')
export class CitasController {
    constructor(private readonly citasService: CitasService) {}

    /**
     * La lista, con los filtros de la agenda (#52). `desde`/`hasta` son ISO 8601 y el rango es
     * **cerrado-abierto** —`>= desde`, `< hasta`— que es lo que hace que «el día 5» sea
     * `desde=2026-09-05&hasta=2026-09-06` sin tener que pensar en el último milisegundo.
     */
    @RequierePermiso('citas/consultar')
    @Get()
    listar(
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('empleadoId') empleadoId?: string,
        @Query('estadoCitaId') estadoCitaId?: string,
        @Query('clienteId') clienteId?: string
    ) {
        return this.citasService.listar({
            desde,
            hasta,
            empleadoId: empleadoId ? Number(empleadoId) : undefined,
            estadoCitaId: estadoCitaId ? Number(estadoCitaId) : undefined,
            clienteId: clienteId ? Number(clienteId) : undefined
        });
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
    @Get('catalogos')
    listarCatalogos(@Query('citaId') citaId?: string) {
        return this.citasService.listarCatalogos(citaId ? Number(citaId) : undefined);
    }

    @RequierePermiso('citas/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.citasService.obtener(id);
    }

    /**
     * Criterio 4: la cita nace en `'Programada'` con su código consecutivo, **los dos puestos
     * por el procedimiento**. El DTO no acepta ni uno ni otro.
     */
    @RequierePermiso('citas/registrar')
    @Post()
    crear(@Body() datos: CrearCitaDto) {
        return this.citasService.crear(datos);
    }

    /**
     * Los datos de la cita (#50). **No** el estado: `estadoCitaId` no es parte del DTO y
     * mandarlo responde 400. Mover la fecha por acá revalida la disponibilidad del mecánico.
     */
    @RequierePermiso('citas/modificar')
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
