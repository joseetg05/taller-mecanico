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
    /**
     * TypeORM crea/actualiza tablas al arrancar. Va SIEMPRE en `false`: el DDL lo
     * define únicamente `sql/01_TallerMecanico_Schema.sql` y SQL Server no distingue
     * mayúsculas en los identificadores, así que con `true` la API le alteraría las
     * tablas a la base compartida.
     */
    sincronizar: boolean;
}

export interface Configuracion {
    entorno: string;
    puerto: number;
    prefijoApi: string;
    origenesPermitidos: string[];
    /**
     * `secure` de la cookie de sesión. En desarrollo va apagada (http://localhost no
     * acepta cookies `secure`); al desplegar con HTTPS se enciende con `COOKIE_SEGURA`
     * (issue #142).
     */
    cookieSegura: boolean;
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
        cookieSegura: booleano(process.env.COOKIE_SEGURA, entorno === 'production'),
        baseDeDatos: {
            host: process.env.DB_HOST ?? 'localhost',
            puerto: numero(process.env.DB_PORT, 1433),
            usuario: process.env.DB_USER ?? 'sa',
            contrasenia: process.env.DB_PASSWORD ?? '',
            base: process.env.DB_NAME ?? 'taller_mecanico',
            cifrado: booleano(process.env.DB_ENCRYPT, false),
            confiarEnCertificado: booleano(process.env.DB_TRUST_SERVER_CERTIFICATE, true),
            // Siempre apagado y sin variable de entorno que lo encienda: el DDL lo define
            // `sql/01_TallerMecanico_Schema.sql`, que mantiene la otra persona del equipo.
            // Dejarlo configurable permitía alterarle las tablas a la base compartida.
            sincronizar: false
        }
    };
};
