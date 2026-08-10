import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Rol } from '../modules/roles/rol.entity';
import { Usuario } from '../modules/usuarios/usuario.entity';

/**
 * Datos mínimos para poder entrar al sistema en una base vacía: los mismos que
 * siembra el mock del front (`apps/web/services/local/almacen.ts`).
 *
 * Sólo corre si no hay roles cargados, así que nunca pisa datos existentes.
 */
@Injectable()
export class SemillaService implements OnApplicationBootstrap {
    private readonly logger = new Logger(SemillaService.name);

    constructor(
        @InjectRepository(Rol) private readonly roles: Repository<Rol>,
        @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>
    ) {}

    async onApplicationBootstrap(): Promise<void> {
        if ((await this.roles.count()) > 0) {
            return;
        }

        const administrador = await this.roles.save(
            this.roles.create({
                nombre: 'Administrador',
                descripcion: 'Acceso total al sistema',
                pantallas: 'inicio/ver,usuarios/ver,usuarios/editar,roles/ver,roles/editar',
                activo: true
            })
        );

        await this.roles.save(
            this.roles.create({
                nombre: 'Operador',
                descripcion: 'Consulta de usuarios, sin edición',
                pantallas: 'inicio/ver,usuarios/ver',
                activo: true
            })
        );

        if ((await this.usuarios.count()) === 0) {
            await this.usuarios.save(
                this.usuarios.create({
                    usuario: 'admin',
                    nombre: 'Administrador',
                    correo: 'admin@taller.local',
                    contrasenia: await bcrypt.hash('admin123', 10),
                    rolId: administrador.id,
                    activo: true
                })
            );
        }

        this.logger.log('Semilla aplicada: roles Administrador y Operador, usuario admin.');
    }
}
