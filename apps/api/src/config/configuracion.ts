/**
 * Configuración tipada leída del entorno. Un único lugar donde se nombran las
 * variables, para que no aparezcan `process.env.X` sueltos por el código.
 */
export interface ConfiguracionBaseDeDatos {
    host: string;
    puerto: number;
    usuario: string;
    contrasenia: string;
    base: string;
    /** Azure SQL exige TLS; el contenedor local no tiene certificado válido. */
    cifrado: boolean;
    confiarEnCertificado: boolean;
    /** Sólo para desarrollo: TypeORM crea/actualiza las tablas al arrancar. */
    sincronizar: boolean;
}

export interface Configuracion {
    entorno: string;
    puerto: number;
    prefijoApi: string;
    origenesPermitidos: string[];
    baseDeDatos: ConfiguracionBaseDeDatos;
}

const booleano = (valor: string | undefined, porDefecto: boolean): boolean => {
    if (valor === undefined || valor === '') {
        return porDefecto;
    }

    return valor.toLowerCase() === 'true' || valor === '1';
};

const numero = (valor: string | undefined, porDefecto: number): number => {
    const convertido = Number(valor);

    return Number.isFinite(convertido) && valor !== undefined && valor !== '' ? convertido : porDefecto;
};

export const configuracion = (): Configuracion => {
    const entorno = process.env.NODE_ENV ?? 'development';

    return {
        entorno,
        puerto: numero(process.env.PORT, 3001),
        prefijoApi: process.env.API_PREFIX ?? 'api',
        origenesPermitidos: (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(',').map((origen) => origen.trim()),
        baseDeDatos: {
            host: process.env.DB_HOST ?? 'localhost',
            puerto: numero(process.env.DB_PORT, 1433),
            usuario: process.env.DB_USER ?? 'sa',
            contrasenia: process.env.DB_PASSWORD ?? '',
            base: process.env.DB_NAME ?? 'taller_mecanico',
            cifrado: booleano(process.env.DB_ENCRYPT, false),
            confiarEnCertificado: booleano(process.env.DB_TRUST_SERVER_CERTIFICATE, true),
            // Nunca en producción: puede alterar tablas con datos reales.
            sincronizar: booleano(process.env.DB_SYNCHRONIZE, entorno !== 'production')
        }
    };
};
