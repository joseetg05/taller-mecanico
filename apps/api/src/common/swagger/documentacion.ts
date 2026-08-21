import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** La cookie de sesión que emite `POST /auth/login` (#25). El nombre real, no un ejemplo. */
const COOKIE_DE_SESION = 'taller.sesion';

/**
 * Los módulos del API, en el orden del flujo del taller y no alfabético: quien abre la
 * documentación por primera vez lee el recorrido real —cliente, vehículo, cita, recepción,
 * diagnóstico, cotización, orden— en vez de una lista ordenada por casualidad.
 */
const MODULOS: { nombre: string; descripcion: string }[] = [
    { nombre: 'Sesión', descripcion: 'Ingreso, salida, sesión vigente y cambio de contraseña propia.' },
    { nombre: 'Usuarios', descripcion: 'Alta, edición, estado y restablecimiento de contraseña.' },
    { nombre: 'Roles', descripcion: 'Roles y las claves de permiso que cada uno concede.' },
    { nombre: 'Permisos', descripcion: 'El catálogo de claves `modulo/pantalla` que el guard valida.' },
    { nombre: 'Clientes', descripcion: 'Clientes del taller y su historial de vehículos, reparaciones, compras y facturas.' },
    { nombre: 'Vehículos', descripcion: 'Vehículos, sus catálogos y el historial de cada uno.' },
    { nombre: 'Catálogos de vehículos', descripcion: 'Marcas, modelos, tipos, combustibles y categorías.' },
    { nombre: 'Citas', descripcion: 'Agenda, estados de la cita y disponibilidad del mecánico.' },
    { nombre: 'Recepciones', descripcion: 'Ingreso del vehículo al taller, con accesorios, daños y fotografías.' },
    { nombre: 'Diagnósticos', descripcion: 'Diagnóstico del mecánico, su aprobación y el rechazo del cliente.' },
    { nombre: 'Cotizaciones', descripcion: 'Presupuesto, envío al cliente, resolución y conversión en orden.' },
    { nombre: 'Órdenes de trabajo', descripcion: 'El trabajo autorizado que entra al taller.' },
    { nombre: 'Empleados', descripcion: 'Consulta de empleados para asignar mecánicos.' },
    { nombre: 'Bitácoras', descripcion: 'La auditoría del sistema (AUD-01).' },
    { nombre: 'Estado del servicio', descripcion: 'Chequeo de vida, sin sesión.' }
];

const DESCRIPCION = `
API del sistema de gestión de taller mecánico.

## Cómo autenticarse

1. \`POST /api/auth/login\` con \`{ "usuario": "...", "contrasenia": "..." }\`.
2. La respuesta trae el usuario, sus roles y **la unión de sus permisos**, y deja una cookie
   \`${COOKIE_DE_SESION}\` **\`httpOnly\`**: el cliente no la lee ni la manda a mano, la maneja el navegador.
3. Toda petición posterior viaja con esa cookie (\`credentials: 'include'\` desde un navegador).

Desde esta página, **usá primero el endpoint de login**: el navegador guarda la cookie y el resto de
los endpoints queda habilitado sin pegar ningún token.

## Permisos

Cada endpoint declara la clave que exige, con el formato \`modulo/pantalla\` (por ejemplo
\`cotizaciones/resolver\`). El guard global la resuelve **en cada petición** contra los roles del
usuario, así que quitarle un rol a alguien surte efecto en su próxima llamada, sin reiniciar la sesión.
Sin la clave, la respuesta es **403** aunque la sesión sea válida.

## Convenciones que valen para toda la API

- **Todas las escrituras pasan por procedimientos almacenados.** El ORM no emite INSERT, UPDATE ni
  DELETE: las reglas de negocio viven en la base y no se pueden evadir llamando a la API directo.
- **Las fechas viajan en ISO 8601 y en UTC** (\`2026-08-21T06:07:37.972Z\`). Si mandás una fecha con
  desplazamiento, la API la convierte; si la mandás sin zona, la toma como hora local del servidor.
- **Los errores tienen una sola forma** (ver el esquema \`RespuestaDeError\`), y el \`message\` es un
  arreglo cuando viene del validador y una cadena cuando lo lanza una regla de negocio.
- **Un campo que el DTO no declara hace fallar la petición con 400**, en vez de ignorarse en silencio.
`;

/**
 * Monta la documentación interactiva en \`/api/docs\` (y el JSON en \`/api/docs-json\`).
 *
 * Va **después** del prefijo global y de los pipes para que lo que la página muestre sea lo que la
 * API hace de verdad.
 */
export function montarDocumentacion(app: INestApplication, prefijo: string): string {
    const constructor = new DocumentBuilder()
        .setTitle('API Taller Mecánico')
        .setDescription(DESCRIPCION)
        .setVersion('1.0')
        .addCookieAuth(COOKIE_DE_SESION, {
            type: 'apiKey',
            in: 'cookie',
            name: COOKIE_DE_SESION,
            description: 'Sesión emitida por `POST /auth/login`. Es `httpOnly`: la maneja el navegador.'
        });

    for (const modulo of MODULOS) {
        constructor.addTag(modulo.nombre, modulo.descripcion);
    }

    const documento = SwaggerModule.createDocument(app, constructor.build());
    const ruta = `${prefijo}/docs`;

    SwaggerModule.setup(ruta, app, documento, {
        jsonDocumentUrl: `${prefijo}/docs-json`,
        customSiteTitle: 'API Taller Mecánico',
        swaggerOptions: {
            // Con la cookie de sesión no hace falta reautenticar: conviene que el orden y el
            // buscador queden a mano, que es lo que se usa en una API de 77 endpoints.
            docExpansion: 'none',
            filter: true,
            tagsSorter: 'none',
            operationsSorter: 'method',
            persistAuthorization: true,
            withCredentials: true
        }
    });

    return ruta;
}
