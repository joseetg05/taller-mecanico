import { IsDefined, IsInt, IsNumber, IsPositive, Max, Min } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CANTIDAD_INVALIDA } from '../mensajes';

const MAXIMO_CANTIDAD = 100000;

/**
 * Cuerpo de `POST /ordenes/:id/servicios` (#68).
 *
 * **Sin `precioUnitario` a propósito** (criterio 3): el precio lo lee el procedimiento del catálogo y
 * lo congela en la línea. Con `forbidNonWhitelisted` activo (§5.2 de la guía), mandarlo **no se
 * ignora en silencio**: responde 400. Eso es deliberado — un cliente que cree que fijó el precio y no
 * lo fijó es peor que un error.
 */
export class AgregarServicioDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    servicioId: number;

    @IsDefined({ message: MENSAJE_CANTIDAD_INVALIDA })
    @IsNumber({}, { message: MENSAJE_CANTIDAD_INVALIDA })
    @Min(0.01, { message: MENSAJE_CANTIDAD_INVALIDA })
    @Max(MAXIMO_CANTIDAD)
    cantidad: number;
}

/**
 * Cuerpo de `POST /ordenes/:id/repuestos` (#68).
 *
 * **Sin `precioUnitario` y sin bandera de autorización.** La autorización del criterio 4 la resuelve
 * el servidor mirando el permiso `inventario/autorizar-negativo` del usuario que opera: una bandera
 * en el cuerpo la manda cualquiera y no autorizaría nada.
 */
export class AgregarRepuestoDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    productoId: number;

    @IsDefined({ message: MENSAJE_CANTIDAD_INVALIDA })
    @IsNumber({}, { message: MENSAJE_CANTIDAD_INVALIDA })
    @Min(0.01, { message: MENSAJE_CANTIDAD_INVALIDA })
    @Max(MAXIMO_CANTIDAD)
    cantidad: number;
}
