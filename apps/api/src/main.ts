import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { FiltroDeExcepciones } from './common/filters/filtro-de-excepciones';

async function bootstrap(): Promise<void> {
    const app = await NestFactory.create(AppModule);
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

    await app.listen(puerto);

    new Logger('Bootstrap').log(`API escuchando en http://localhost:${puerto}/${prefijo}`);
}

void bootstrap();
