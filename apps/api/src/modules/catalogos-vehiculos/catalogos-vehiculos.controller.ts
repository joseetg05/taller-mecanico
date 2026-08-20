import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { CatalogosVehiculosService } from './catalogos-vehiculos.service';
import { CATALOGOS, ClaveDeCatalogo, esClaveDeCatalogo } from './catalogos.config';
import { ActualizarElementoDto, CambiarEstadoElementoDto, CrearElementoDto } from './dto/guardar-elemento.dto';
import { MENSAJE_CATALOGO_DESCONOCIDO } from './mensajes';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';

/**
 * Los cinco catálogos de vehículos (#48) en un solo controlador, con el catálogo en la ruta:
 * `/api/catalogos-vehiculos/marcas`, `/modelos`, `/tipos`, `/combustibles`, `/categorias`.
 *
 * Cinco controladores idénticos habrían sido cinco lugares donde arreglar el mismo bug. Del
 * lado del SQL sí hay veinticinco procedimientos escritos uno por uno, porque ahí la
 * alternativa —un genérico con la tabla por parámetro— es SQL dinámico y el criterio 6 del #39
 * lo prohíbe.
 *
 * **La clave de la URL se valida contra una lista blanca** antes de tocar el servicio: es lo
 * que impide que `/catalogos-vehiculos/cualquier-cosa` llegue a componer un `EXEC`.
 *
 * Permisos: `catalogos/consultar`, `catalogos/registrar` y `catalogos/desactivar`. **Las tres
 * claves las estrena este tiquete** — el catálogo no tenía ninguna de catálogos (§2.f), y la
 * historia de usuario habla de «Administrador o Encargado de inventario», así que colgar la
 * pantalla de `vehiculos/modificar` habría exigido permiso de vehículos para agregar una marca.
 */
@Controller('catalogos-vehiculos')
export class CatalogosVehiculosController {
    constructor(private readonly catalogosService: CatalogosVehiculosService) {}

    /**
     * Las cinco pestañas del criterio 1, con su etiqueta. La pantalla las arma con esto en vez
     * de repetir la lista: si mañana se agrega un catálogo, aparece sola.
     */
    @RequierePermiso('catalogos/consultar')
    @Get()
    listarCatalogos() {
        return Object.entries(CATALOGOS).map(([clave, config]) => ({
            clave,
            titulo: config.titulo,
            etiqueta: config.etiqueta,
            exigeMarca: config.exigeMarca
        }));
    }

    @RequierePermiso('catalogos/consultar')
    @Get(':catalogo')
    listar(@Param('catalogo') catalogo: string, @Query('marcaId') marcaId?: string) {
        return this.catalogosService.listar(this.clave(catalogo), marcaId ? Number(marcaId) : undefined);
    }

    @RequierePermiso('catalogos/registrar')
    @Post(':catalogo')
    crear(@Param('catalogo') catalogo: string, @Body() datos: CrearElementoDto) {
        return this.catalogosService.crear(this.clave(catalogo), datos);
    }

    /**
     * Los datos del elemento. **No** el estado: `activo` no es parte del DTO y mandarlo
     * responde 400.
     */
    @RequierePermiso('catalogos/registrar')
    @Patch(':catalogo/:id')
    actualizar(@Param('catalogo') catalogo: string, @Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarElementoDto) {
        return this.catalogosService.actualizar(this.clave(catalogo), id, cambios);
    }

    /** Criterio 5: desactivar no borra, sólo deja de ofrecerse en las altas. */
    @RequierePermiso('catalogos/desactivar')
    @Patch(':catalogo/:id/estado')
    cambiarEstado(@Param('catalogo') catalogo: string, @Param('id', ParseIntPipe) id: number, @Body() datos: CambiarEstadoElementoDto) {
        return this.catalogosService.cambiarEstado(this.clave(catalogo), id, datos.activo);
    }

    /** Criterio 4: se rechaza si está asociado, con el literal y el detalle. */
    @RequierePermiso('catalogos/desactivar')
    @Delete(':catalogo/:id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('catalogo') catalogo: string, @Param('id', ParseIntPipe) id: number) {
        return this.catalogosService.eliminar(this.clave(catalogo), id);
    }

    /**
     * La lista blanca. Un 404 y no un 400: `/catalogos-vehiculos/inventado` es una ruta que no
     * existe, no un cuerpo mal formado.
     *
     * Esto es lo que hace segura la composición del nombre del procedimiento en el servicio: la
     * clave nunca es texto libre del cliente, siempre es una de las cinco.
     */
    private clave(catalogo: string): ClaveDeCatalogo {
        if (!esClaveDeCatalogo(catalogo)) {
            throw new NotFoundException(MENSAJE_CATALOGO_DESCONOCIDO);
        }

        return catalogo;
    }
}
