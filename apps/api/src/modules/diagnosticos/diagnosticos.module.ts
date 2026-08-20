import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DiagnosticosController } from './diagnosticos.controller';
import { DiagnosticosService } from './diagnosticos.service';
import { Diagnostico } from './diagnostico.entity';

@Module({
    imports: [TypeOrmModule.forFeature([Diagnostico])],
    controllers: [DiagnosticosController],
    providers: [DiagnosticosService],
    exports: [DiagnosticosService]
})
export class DiagnosticosModule {}
