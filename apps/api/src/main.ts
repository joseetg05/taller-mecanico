import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { FiltroDeExcepciones } from './common/filters/filtro-de-excepciones';
import { montarDocumentacion } from './common/swagger/documentacion';

async function bootstrap(): Promise<void> {
    const app = await NestFactory.create<NestExpressApplication>(AppModule);
    const config = app.get(ConfigService);

    const puerto = config.getOrThrow<number>('puerto');
    const prefijo = config.getOrThrow<string>('prefijoApi');
    const origenes = config.getOrThrow<string[]>('origenesPermitidos');

    app.setGlobalPrefix(prefijo);

    app.useGlobalPipes(
        new ValidationPipe({
            // Descarta propiedades no declaradas en el DTO en vez de persistirlas.
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
            // Un mensaje por campo: si falta el valor no se suman los errores de
            // formato encima del 'Debe completar los campos obligatorios.'
            stopAtFirstError: true
        })
    );

    app.useGlobalFilters(new FiltroDeExcepciones());

    app.enableCors({ origin: origenes, credentials: true });

    /*
     * Las fotografías de recepción (#54). `RecepcionesFotos.RutaArchivo` guarda una ruta relativa y
     * los archivos viven en disco, así que hay que servirlos: sin esto el detalle tendría las rutas
     * y ninguna forma de mostrar la imagen.
     *
     * Va **fuera del prefijo de la API** (`/fotos/...` y no `/api/fotos/...`) porque son archivos
     * estáticos y no endpoints: el guard de permisos y el `ValidationPipe` no tienen nada que hacer
     * con un JPEG.
     *
     * **Consecuencia que hay que saber:** las imágenes quedan accesibles a quien tenga la URL, que
     * es un UUID no adivinable pero no un secreto. Para el alcance de este proyecto alcanza; si las
     * fotos tuvieran que ser privadas, habría que servirlas por un endpoint con el guard, y eso es
     * un tiquete propio.
     */
    app.useStaticAssets(process.env.FOTOS_RECEPCIONES_DIR ?? join(process.cwd(), 'almacen', 'recepciones'), { prefix: '/fotos/' });

    /*
     * La documentación interactiva. Se monta al final, después del prefijo, los pipes y el filtro,
     * para que lo que la página describa sea lo que la API responde de verdad.
     */
    const rutaDeDocumentacion = montarDocumentacion(app, prefijo);

    await app.listen(puerto);

    const logger = new Logger('Bootstrap');

    logger.log(`API escuchando en http://localhost:${puerto}/${prefijo}`);
    logger.log(`Documentación en http://localhost:${puerto}/${rutaDeDocumentacion}`);
}

void bootstrap();
