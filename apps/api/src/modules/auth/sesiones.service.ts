import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';

/** Sesión abierta del lado del servidor. El cliente sólo conoce el identificador. */
interface SesionAbierta {
    usuarioId: number;
    creada: Date;
    ultimoUso: Date;
}

/**
 * Almacén de sesiones del servidor.
 *
 * El enunciado pide autenticación **basada en sesiones** (RNF-001, RNF-007) y
 * protección CSRF (RNF-006), que sólo tiene sentido con la credencial en cookie. Por
 * eso no hay JWT: el navegador guarda una cookie `httpOnly` con un identificador
 * opaco y el estado vive acá.
 *
 * Guardarlas en memoria alcanza para el alcance del proyecto (un solo proceso): un
 * reinicio de la API cierra las sesiones, que es el comportamiento seguro. Si algún
 * día hay más de una instancia, lo único que cambia es esta clase.
 *
 * Lo que NO se guarda son los permisos: se resuelven contra la base en cada petición,
 * porque cachearlos rompería el criterio 5 (desactivar un usuario, un rol o quitar un
 * permiso tiene que pegar en la petición siguiente, sin volver a entrar).
 */
@Injectable()
export class SesionesService {
    private readonly sesiones = new Map<string, SesionAbierta>();

    /** Vida máxima de una sesión inactiva. */
    private readonly duracionEnMilisegundos = 8 * 60 * 60 * 1000;

    abrir(usuarioId: number): string {
        const identificador = randomBytes(32).toString('hex');
        const ahora = new Date();

        this.sesiones.set(identificador, { usuarioId, creada: ahora, ultimoUso: ahora });

        return identificador;
    }

    /** Devuelve el usuario de la sesión y le renueva la vigencia, o `null` si no vale. */
    usuarioDe(identificador: string | undefined): number | null {
        if (!identificador) {
            return null;
        }

        const sesion = this.sesiones.get(identificador);

        if (!sesion) {
            return null;
        }

        if (Date.now() - sesion.ultimoUso.getTime() > this.duracionEnMilisegundos) {
            this.sesiones.delete(identificador);
            return null;
        }

        sesion.ultimoUso = new Date();

        return sesion.usuarioId;
    }

    cerrar(identificador: string | undefined): void {
        if (identificador) {
            this.sesiones.delete(identificador);
        }
    }

    /**
     * Cierra todas las sesiones de un usuario (desactivación, cambio de contraseña).
     *
     * `conservar` deja viva una: al cambiar la propia contraseña (#28) se cierran las
     * demás pero se mantiene la de quien acaba de probar que la conoce, que si no
     * quedaría expulsado por su propio cambio.
     */
    cerrarLasDe(usuarioId: number, conservar?: string): void {
        for (const [identificador, sesion] of this.sesiones) {
            if (sesion.usuarioId === usuarioId && identificador !== conservar) {
                this.sesiones.delete(identificador);
            }
        }
    }
}
