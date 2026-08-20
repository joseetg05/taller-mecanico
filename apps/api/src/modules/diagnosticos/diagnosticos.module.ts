import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DiagnosticosController } from './diagnosticos.controller';
import { DiagnosticosService } from './diagnosticos.service';
import { Diagnostico } from './diagnostico.entity';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

@Module({
    imports: [TypeOrmModule.forFeature([Diagnostico]), BitacorasModule],
    controllers: [DiagnosticosController],
    providers: [DiagnosticosService],
    exports: [DiagnosticosService]
})
export class DiagnosticosModule {}
