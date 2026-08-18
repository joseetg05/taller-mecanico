import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Empleado } from './empleado.entity';

@Injectable()
export class EmpleadosService {
    constructor(@InjectRepository(Empleado) private readonly empleados: Repository<Empleado>) {}

    listar(): Promise<Empleado[]> {
        return this.empleados.find({ order: { nombre: 'ASC' } });
    }

    async obtener(id: number): Promise<Empleado> {
        const empleado = await this.empleados.findOne({ where: { id } });

        if (!empleado) {
            throw new NotFoundException('El empleado no existe.');
        }

        return empleado;
    }
}
