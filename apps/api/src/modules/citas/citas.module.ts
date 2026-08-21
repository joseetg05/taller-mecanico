import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CitasController } from './citas.controller';
import { CitasService } from './citas.service';
import { Cita } from './cita.entity';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

@Module({
    imports: [TypeOrmModule.forFeature([Cita]), BitacorasModule],
    controllers: [CitasController],
    providers: [CitasService],
    exports: [CitasService]
})
export class CitasModule {}
