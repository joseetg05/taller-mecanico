import { Global, Module } from '@nestjs/common';
import { BitacorasService } from './bitacoras.service';

/**
 * Global: el guard de autorización audita desde fuera de cualquier módulo de dominio,
 * y la #128 va a registrar eventos desde todos los módulos sin importarlo en cada uno.
 */
@Global()
@Module({
    providers: [BitacorasService],
    exports: [BitacorasService]
})
export class BitacorasModule {}
