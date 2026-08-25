import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { InterceptorDeFoto } from './interceptor-de-foto';
import { RecepcionesService, ORDENES_DE_RECEPCIONES, OrdenDeRecepciones } from './recepciones.service';
import { CrearRecepcionDto } from './dto/crear-recepcion.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { ArchivoSubido } from './fotos.almacen';
import { ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';

/**
 * Recepciones (#53 y #54).
 *
 * Permisos: `recepciones/consultar` y `recepciones/registrar`. **Las dos claves las estrena este
 * tiquete** — el catálogo no tenía ninguna de recepciones (§2.e), cuarta vez que pasa en estas
 * fases.
 *
 * **No hay `desactivar`**: una recepción no se desactiva ni se borra. Es un hecho que ocurrió —el
 * vehículo entró al taller— y ninguno de los dos tiquetes del módulo pide anularla.
 */
@ApiTags('Recepciones')
@ApiErroresDeSesion()
@Controller('recepciones')
export class RecepcionesController {
    constructor(private readonly recepcionesService: RecepcionesService) {}

    @RequierePermiso('recepciones/consultar')
    @ApiOperation({ summary: 'Listar recepciones' })
    @ApiQuery({ name: 'clienteId', required: false, type: String })
    @ApiQuery({ name: 'vehiculoId', required: false, type: String })
    @ApiQuery({ name: 'desde', required: false, type: String })
    @ApiQuery({ name: 'hasta', required: false, type: String })
    @ApiQuery({ name: 'busqueda', required: false, type: String })
    @ApiQuery({ name: 'pagina', required: false, type: String })
    @ApiQuery({ name: 'tamanioPagina', required: false, type: String })
    @ApiQuery({ name: 'orden', required: false, type: String, enum: ORDENES_DE_RECEPCIONES })
    @Get()
    listar(
        @Query('clienteId') clienteId?: string,
        @Query('vehiculoId') vehiculoId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('busqueda') busqueda?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string,
        @Query('orden') orden?: string
    ) {
        const filtros = {
            clienteId: clienteId ? Number(clienteId) : undefined,
            vehiculoId: vehiculoId ? Number(vehiculoId) : undefined,
            desde,
            hasta
        };

        /*
         * #292: con `pagina`/`tamanioPagina`/`orden`/`busqueda` la respuesta pasa a
         * `{ items, total }`, resuelto por `sp_Recepciones_Listar` con `OFFSET/FETCH`. Sin ellos,
         * el arreglo de siempre — el dashboard y garantías siguen consumiéndolo así.
         */
        if (pagina || tamanioPagina || orden || busqueda) {
            return this.recepcionesService.listarPaginado({
                ...filtros,
                busqueda,
                pagina: pagina ? Number(pagina) : undefined,
                tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined,
                orden: (ORDENES_DE_RECEPCIONES as readonly string[]).includes(orden ?? '') ? (orden as OrdenDeRecepciones) : undefined
            });
        }

        return this.recepcionesService.listar(filtros);
    }

    /**
     * El último kilometraje del vehículo (criterio 4). Va **antes** de `:id` para que no lo tome
     * como identificador.
     *
     * Es una consulta para poder advertir antes de guardar; la regla la impone el alta, que
     * rechaza un kilometraje menor sin confirmar aunque nadie llame a esto. Misma separación que
     * el #51 con la disponibilidad.
     */
    @RequierePermiso('recepciones/registrar')
    @ApiOperation({ summary: 'Último kilometraje registrado del vehículo', description: 'Lo usa el formulario para avisar cuando el kilometraje nuevo es menor que el anterior.' })
    @Get('ultimo-kilometraje/:vehiculoId')
    ultimoKilometraje(@Param('vehiculoId', ParseIntPipe) vehiculoId: number) {
        return this.recepcionesService.ultimoKilometraje(vehiculoId);
    }

    @RequierePermiso('recepciones/consultar')
    @ApiOperation({ summary: 'Obtener una recepción', description: 'Trae accesorios, daños y fotografías en una sola lectura.' })
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.recepcionesService.obtener(id);
    }

    /**
     * Criterio 2: el consecutivo lo genera el procedimiento y viene en la respuesta, que es lo
     * que la pantalla muestra («mostrarlo en pantalla»).
     */
    @RequierePermiso('recepciones/registrar')
    @ApiOperation({ summary: 'Registrar una recepción', description: 'Cabecera, accesorios, daños y el kilometraje del vehículo se escriben en una sola transacción con ROLLBACK completo. Un kilometraje menor al último registrado responde 409 hasta que la petición traiga la confirmación explícita: el criterio pide advertir y permitir continuar, no rechazar.' })
    @Post()
    crear(@Body() datos: CrearRecepcionDto) {
        return this.recepcionesService.crear(datos);
    }

    /* --- #54: fotografías --- */

    /**
     * Sube **una** fotografía (criterios 1, 2 y 5).
     *
     * Una por llamada y no un lote: el criterio 5 pide subir «sin perder las ya cargadas», así que
     * cada foto es una operación independiente. La pantalla las sube en serie y el fallo de una no
     * toca a las otras.
     *
     * `memoryStorage` implícito: el archivo llega en un búfer y **no se escribe en disco hasta que
     * pasa las validaciones**. Con `diskStorage`, multer lo guardaría antes de que nadie mire si es
     * una imagen — y un archivo rechazado ya estaría en el servidor.
     *
     * `InterceptorDeFoto` corta la subida en el tope del criterio 2 **antes** de tener 20 MB en
     * memoria, y traduce el `413 'File too large'` de multer al literal del criterio. El
     * `AlmacenDeFotos` lo vuelve a verificar porque ese límite es configuración y la regla es la
     * del almacén.
     *
     * **El `ValidationPipe` global no toca esto**: la petición es `multipart/form-data` y no hay
     * DTO que validar. Todas las verificaciones del criterio 2 —tamaño y **tipo real por los
     * primeros bytes**— están explícitas en `AlmacenDeFotos.guardar`.
     */
    @RequierePermiso('recepciones/registrar')
    @ApiOperation({ summary: 'Subir una fotografía', description: 'Una foto por llamada, para que un fallo no arrastre a las ya cargadas. El tipo se verifica por los primeros bytes del archivo y no por la extensión ni el Content-Type, que los escribe quien sube. Máximo 5 MB.' })
    @Post(':id/fotos')
    @UseInterceptors(InterceptorDeFoto('archivo'))
    subirFoto(@Param('id', ParseIntPipe) id: number, @UploadedFile() archivo: ArchivoSubido) {
        return this.recepcionesService.subirFoto(id, archivo);
    }

    /**
     * Borra una fotografía (criterio 4). La confirmación con el literal es de la pantalla; acá
     * llega ya confirmada.
     *
     * Pide `recepciones/registrar` y no una clave de borrado: **el módulo no tiene clave de
     * borrado** —una recepción no se anula (#53)— y borrar una foto mal tomada es parte de
     * registrar la recepción, no una capacidad aparte.
     */
    @RequierePermiso('recepciones/registrar')
    @ApiOperation({ summary: 'Eliminar una fotografía', description: 'Borra primero la fila y después el archivo: al revés, un fallo dejaría una imagen rota en el detalle.' })
    @Delete('fotos/:fotoId')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminarFoto(@Param('fotoId', ParseIntPipe) fotoId: number) {
        return this.recepcionesService.eliminarFoto(fotoId);
    }
}
