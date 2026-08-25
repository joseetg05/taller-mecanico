import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { DiagnosticosService, ORDENES_DE_DIAGNOSTICOS, OrdenDeDiagnosticos } from './diagnosticos.service';
import { ActualizarDiagnosticoDto, CambiarEstadoDiagnosticoDto } from './dto/actualizar-diagnostico.dto';
import { RechazarDiagnosticoDto } from './dto/rechazar-diagnostico.dto';
import { CrearDiagnosticoDto } from './dto/crear-diagnostico.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';
import { ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';

/**
 * Diagnósticos (#55 a #59).
 *
 * Permisos: `diagnosticos/consultar`, `diagnosticos/registrar`, `diagnosticos/aprobar` —los tres ya
 * estaban— y **`diagnosticos/modificar`, que este tiquete agrega** (§2.d del #55): el catálogo no lo
 * tenía y el #56 es «modificar diagnóstico». Quinta vez que pasa en estas fases.
 */
@ApiTags('Diagnósticos')
@ApiErroresDeSesion()
@Controller('diagnosticos')
export class DiagnosticosController {
    constructor(private readonly diagnosticosService: DiagnosticosService) {}

    @RequierePermiso('diagnosticos/consultar')
    @ApiOperation({ summary: 'Listar diagnósticos', description: 'El filtro por mecánico incluye a los asignados y no sólo al responsable: un diagnóstico puede tener varios.' })
    @ApiQuery({ name: 'recepcionId', required: false, type: String })
    @ApiQuery({ name: 'estadoDiagnosticoId', required: false, type: String })
    @ApiQuery({ name: 'vehiculoId', required: false, type: String })
    @ApiQuery({ name: 'desde', required: false, type: String })
    @ApiQuery({ name: 'hasta', required: false, type: String })
    @ApiQuery({ name: 'empleadoId', required: false, type: String })
    @ApiQuery({ name: 'busqueda', required: false, type: String })
    @ApiQuery({ name: 'pagina', required: false, type: String })
    @ApiQuery({ name: 'tamanioPagina', required: false, type: String })
    @ApiQuery({ name: 'orden', required: false, type: String, enum: ORDENES_DE_DIAGNOSTICOS })
    @Get()
    listar(
        @Query('recepcionId') recepcionId?: string,
        @Query('estadoDiagnosticoId') estadoDiagnosticoId?: string,
        @Query('vehiculoId') vehiculoId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('empleadoId') empleadoId?: string,
        @Query('busqueda') busqueda?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string,
        @Query('orden') orden?: string
    ) {
        const filtros = {
            recepcionId: recepcionId ? Number(recepcionId) : undefined,
            estadoDiagnosticoId: estadoDiagnosticoId ? Number(estadoDiagnosticoId) : undefined,
            vehiculoId: vehiculoId ? Number(vehiculoId) : undefined,
            desde,
            hasta,
            empleadoId: empleadoId ? Number(empleadoId) : undefined
        };

        /*
         * #292: sólo con `pagina`/`tamanioPagina`/`orden`/`busqueda` la respuesta pasa a
         * `{ items, total }`. Sin ellos, se mantiene el arreglo de siempre.
         */
        if (pagina || tamanioPagina || orden || busqueda) {
            return this.diagnosticosService.listarPaginado({
                ...filtros,
                busqueda,
                pagina: pagina ? Number(pagina) : undefined,
                tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined,
                orden: (ORDENES_DE_DIAGNOSTICOS as readonly string[]).includes(orden ?? '') ? (orden as OrdenDeDiagnosticos) : undefined
            });
        }

        return this.diagnosticosService.listar(filtros);
    }

    /**
     * El catálogo de estados. **Va declarado antes de `:id`**: al revés, Nest tomaría `estados`
     * como un id y el `ParseIntPipe` respondería 400.
     */
    @RequierePermiso('diagnosticos/consultar')
    @ApiOperation({
        summary: 'Catálogo de estados de diagnóstico',
        description:
            'Con los identificadores de la base. Existe porque tomarlos de una constante del cliente hacía que el filtro por estado consultara un estado distinto del elegido.'
    })
    @Get('estados')
    listarEstados() {
        return this.diagnosticosService.listarEstados();
    }

    @RequierePermiso('diagnosticos/consultar')
    @ApiOperation({ summary: 'Obtener un diagnóstico', description: 'Con sus servicios, repuestos y mecánicos anidados.' })
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.diagnosticosService.obtener(id);
    }

    /** Criterio 5: nace en `'Pendiente'`, que lo fija el procedimiento y no el DTO. */
    /**
     * El historial de estados (#56, criterio 4). Va **antes** de `:id` no haría falta —`:id/historial`
     * no colisiona— pero se deja junto a la lectura para que se lea como parte de ella.
     *
     * Sale de `Bitacoras`, porque `Diagnosticos` no tiene columnas de «quién y cuándo».
     */
    @RequierePermiso('diagnosticos/consultar')
    @ApiOperation({ summary: 'Historial de cambios del diagnóstico', description: 'Sale de la bitácora: Diagnosticos no tiene columnas de quién cambió el estado ni cuándo.' })
    @Get(':id/historial')
    listarHistorial(@Param('id', ParseIntPipe) id: number) {
        return this.diagnosticosService.listarHistorial(id);
    }

    @RequierePermiso('diagnosticos/registrar')
    @ApiOperation({ summary: 'Registrar un diagnóstico', description: 'Nace en Pendiente. Guarda qué servicios y qué repuestos hacen falta; los precios no se congelan acá —el esquema los pone en la cotización— así que el costo estimado se calcula con los precios vigentes del catálogo.' })
    @Post()
    crear(@Body() datos: CrearDiagnosticoDto) {
        return this.diagnosticosService.crear(datos);
    }

    /**
     * Los datos del diagnóstico (#56, criterios 1 y 2). **No** el estado.
     *
     * Pide **`diagnosticos/modificar`**, la clave que el #55 agregó al catálogo porque no existía.
     */
    @RequierePermiso('diagnosticos/modificar')
    @ApiOperation({ summary: 'Modificar un diagnóstico', description: 'Sólo en Pendiente o En revisión: aprobado o rechazado responde 409. Las tres listas se reemplazan completas, y una lista vacía las vacía; el mecánico responsable siempre queda asignado.' })
    @Patch(':id')
    actualizar(
        @Param('id', ParseIntPipe) id: number,
        @Body() cambios: ActualizarDiagnosticoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.diagnosticosService.actualizar(id, cambios, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Aprobación (#57). **El único camino a `'Aprobado'`**: el `PATCH` de estado del #56 rechaza ese
     * destino justamente para que lo sea — si los dos existieran, la confirmación, este permiso y la
     * auditoría se evadirían con un `PATCH`.
     *
     * Pide **`diagnosticos/aprobar`**, que **ya estaba en el catálogo** (#22): es uno de los pocos
     * permisos «de acción» que el proyecto tiene, junto con `citas/cancelar`, `ordenes/aprobar`,
     * `ordenes/cerrar` y `facturas/anular`. Lo tienen `Administrador` y `Supervisor` — medido.
     *
     * `POST` y no `PATCH`: aprobar no es editar un campo, es **ejecutar una acción de negocio** con
     * su propia regla, su propia auditoría obligatoria y su propio permiso.
     */
    @RequierePermiso('diagnosticos/aprobar')
    @ApiOperation({ summary: 'Aprobar el diagnóstico', description: 'Sólo desde Finalizado. El cambio de estado y su registro en la bitácora van en la misma transacción: como el quién y el cuándo sólo existen en la bitácora, si ese registro falla la aprobación no ocurre.' })
    @Post(':id/aprobar')
    aprobar(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.diagnosticosService.aprobar(id, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Rechazo del cliente (#58). **El único camino a `'Rechazado por el cliente'`**, igual que la
     * aprobación: el `PATCH` de estado del #56 rechaza ese destino.
     *
     * Pide **`diagnosticos/rechazar`**, una clave **nueva** que este tiquete agrega (§2.d). No se
     * reusó `diagnosticos/aprobar` porque **aprobar y rechazar no son la misma capacidad**: la
     * historia de usuario pone el rechazo en el Recepcionista —quien habla con el cliente— y la
     * aprobación en el Supervisor. Está asignada a los dos grupos.
     *
     * `POST` y no `PATCH`, por lo mismo que la aprobación: es una acción de negocio con su regla, su
     * auditoría obligatoria y su permiso.
     */
    @RequierePermiso('diagnosticos/rechazar')
    @ApiOperation({ summary: 'Registrar el rechazo del cliente', description: 'Desde Finalizado o Aprobado: el cliente puede cambiar de opinión después de haber aprobado. Exige motivo, que queda en la bitácora porque la tabla no tiene columna para él.' })
    @Post(':id/rechazar')
    registrarRechazo(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: RechazarDiagnosticoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.diagnosticosService.registrarRechazo(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * El estado (#56, criterios 3 y 4). Endpoint aparte porque es el que valida la máquina de estados
     * y registra el «quién y cuándo».
     *
     * **Sólo mueve entre `Pendiente`, `En revisión` y `Finalizado`**: la aprobación es del #57 y el
     * rechazo del #58, cada uno con su propio proceso y su propio permiso.
     */
    @RequierePermiso('diagnosticos/modificar')
    @ApiOperation({ summary: 'Cambiar el estado del diagnóstico', description: 'Sólo entre Pendiente, En revisión y Finalizado. Aprobar y rechazar tienen su propio endpoint, su propio permiso y su propia auditoría, así que este responde 409 si se los pide.' })
    @Patch(':id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: CambiarEstadoDiagnosticoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.diagnosticosService.cambiarEstado(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
