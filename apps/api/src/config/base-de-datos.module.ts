import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfiguracionBaseDeDatos } from './configuracion';

/**
 * Conexión a SQL Server. Las entidades se registran solas (`autoLoadEntities`)
 * a medida que cada módulo hace `TypeOrmModule.forFeature([...])`.
 */
@Module({
    imports: [
        TypeOrmModule.forRootAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: (config: ConfigService) => {
                const baseDeDatos = config.getOrThrow<ConfiguracionBaseDeDatos>('baseDeDatos');

                return {
                    type: 'mssql' as const,
                    host: baseDeDatos.host,
                    port: baseDeDatos.puerto,
                    username: baseDeDatos.usuario,
                    password: baseDeDatos.contrasenia,
                    database: baseDeDatos.base,
                    autoLoadEntities: true,
                    synchronize: baseDeDatos.sincronizar,
                    options: {
                        encrypt: baseDeDatos.cifrado,
                        trustServerCertificate: baseDeDatos.confiarEnCertificado,
                        /*
                         * Las columnas `datetime2` no llevan zona y la base guarda en UTC
                         * (`SYSDATETIME()` == `GETUTCDATE()` en este entorno). Sin esto el
                         * driver arma el `Date` interpretando esa hora de pared con el huso
                         * del PROCESO, así que un valor de las 05:14 UTC salía como
                         * 11:14Z: seis horas en el futuro (issue #31).
                         *
                         * Es el único punto de conversión del sistema: con el instante bien
                         * armado acá, la respuesta JSON lleva un ISO con `Z` y el navegador
                         * muestra la hora local con `toLocaleString()`.
                         */
                        useUTC: true
                    }
                };
            }
        })
    ]
})
export class BaseDeDatosModule {}
