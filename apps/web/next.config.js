/** @type {import('next').NextConfig} */
const nextConfig = {
    async rewrites() {
        const destino = process.env.API_PROXY_DESTINO;

        if (!destino) {
            return [];
        }

        // Reenvía /api/* al backend real desde el servidor de Next, así el navegador
        // sólo habla con este mismo origen y la cookie de sesión (SameSite=Lax) sigue
        // siendo same-site aunque la API viva en otro dominio/puerto.
        return [{ source: '/api/:ruta*', destination: `${destino.replace(/\/$/, '')}/api/:ruta*` }];
    }
}

module.exports = nextConfig
