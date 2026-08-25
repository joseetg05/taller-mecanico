import { Global, Module } from '@nestjs/common';
import { BitacorasController } from './bitacoras.controller';
import { BitacorasService } from './bitacoras.service';

/**
 * Global: el guard de autorización audita desde fuera de cualquier módulo de dominio,
 * y desde la #128 se registran eventos desde todos los módulos sin importarlo en cada
 * uno. El controlador de consulta (#129) no necesita esa globalidad, pero vive en el
 * mismo módulo porque no hay ninguna razón para separar lectura y escritura de la
 * misma tabla en dos módulos.
 */
@Global()
@Module({
    controllers: [BitacorasController],
    providers: [BitacorasService],
    exports: [BitacorasService]
})
export class BitacorasModule {}
