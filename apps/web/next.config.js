/** @type {import('next').NextConfig} */
const nextConfig = {
    // En Windows, node_modules resuelto por rutas con distinta capitalización (p. ej.
    // C:\Inetpub vs c:\inetpub) hace que webpack empaquete React dos veces y rompa los
    // hooks de contexto (useContext devuelve null). La compilación multi-hilo agrava la
    // inconsistencia porque cada worker puede normalizar el cwd de forma distinta.
    experimental: {
        workerThreads: false,
        cpus: 1
    },
    webpack: (config) => {
        config.resolve.symlinks = false;
        return config;
    },
    async rewrites() {
        // Reenvía /api/* al backend real desde el servidor de Next, así el navegador
        // sólo habla con este mismo origen y la cookie de sesión (SameSite=Lax) sigue
        // siendo same-site aunque la API viva en otro dominio/puerto.
        const destino = 'http://tiusr23pl.cuc-carrera-ti.ac.cr:3001';

        return [{ source: '/api/:ruta*', destination: `${destino}/api/:ruta*` }];
    }
}

module.exports = nextConfig
