import { Injectable, Logger } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';

/**
 * El transporte SMTP (#120).
 *
 * Tres cosas del criterio 4 que se cumplen acá y no en otro lado:
 *
 * - **las credenciales salen sólo de variables de entorno**, sin ningún valor por omisión que sea una
 *   credencial real;
 * - **la configuración no se registra en el log**: un `console.log(config)` con la contraseña adentro es
 *   una filtración en cada arranque. Se registra si está activo y a qué host, nada más;
 * - **sin configuración el servicio arranca igual** y deja el envío desactivado. Que el correo mal
 *   configurado no tumbe la API es parte del criterio 3.
 */
@Injectable()
export class CorreoService {
    private readonly logger = new Logger(CorreoService.name);
    private transporte: Transporter | null = null;

    constructor() {
        const host = process.env.CORREO_HOST?.trim();

        if (!host) {
            /* Ni el host: no hay nada que filtrar en este mensaje. */
            this.logger.warn('Correo saliente desactivado: falta CORREO_HOST.');
            return;
        }

        const usuario = process.env.CORREO_USUARIO?.trim();
        const contrasenia = process.env.CORREO_CONTRASENIA;

        this.transporte = createTransport({
            host,
            port: Number(process.env.CORREO_PUERTO ?? 1025),
            secure: process.env.CORREO_SEGURO === 'true',
            /* Sin usuario no se manda `auth`: un SMTP de pruebas suele no pedir autenticación. */
            auth: usuario ? { user: usuario, pass: contrasenia ?? '' } : undefined
        });

        /* **Sin la contraseña ni el usuario**: sólo el destino, que es lo que sirve para diagnosticar. */
        this.logger.log(`Correo saliente activo hacia ${host}.`);
    }

    get activo(): boolean {
        return this.transporte !== null;
    }

    /** Los tipos que se mandan por correo. La tabla no tiene la marca: ver `notificaciones.sql`. */
    get tipos(): string[] {
        return (process.env.CORREO_TIPOS ?? '')
            .split(',')
            .map((tipo) => tipo.trim())
            .filter(Boolean);
    }

    get reintentos(): number {
        const configurados = Number(process.env.CORREO_REINTENTOS ?? 3);

        /* Acotados a propósito: un reintento infinito con un SMTP caído manda miles de intentos. */
        return Number.isFinite(configurados) && configurados > 0 ? Math.min(configurados, 5) : 3;
    }

    get urlBase(): string {
        return (process.env.APP_URL_BASE ?? 'http://localhost:3000').replace(/\/$/, '');
    }

    async enviar(destino: string, asunto: string, cuerpo: string): Promise<void> {
        if (!this.transporte) {
            throw new Error('El correo saliente no está configurado.');
        }

        await this.transporte.sendMail({
            from: process.env.CORREO_REMITENTE ?? 'Taller Mecánico <no-reply@taller.local>',
            to: destino,
            subject: asunto,
            text: cuerpo
        });
    }
}
