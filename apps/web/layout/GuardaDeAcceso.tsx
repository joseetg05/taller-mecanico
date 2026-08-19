'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ProgressSpinner } from 'primereact/progressspinner';
import { ChildContainerProps } from '@/types';
import { moduloDeRuta, puedeVer } from '../data/permisos';
import CambiarContraseniaDialog from './CambiarContraseniaDialog';
import { useSesion } from './context/sesioncontext';

/**
 * Protege todas las pantallas del layout principal:
 *
 * - sin sesión            -> /auth/login
 * - sin permiso de lectura sobre el módulo de la ruta -> /auth/access
 * - con la contraseña temporal sin cambiar -> el diálogo obligatorio, en vez de la
 *   pantalla pedida (#29, criterio 3)
 *
 * Es una guarda de cliente: sirve para la UX, no es seguridad. La autorización real la
 * impone la API — que además responde 409 a todo mientras la contraseña sea temporal,
 * así que el criterio 3 no se esquiva salteando esta guarda.
 */
const GuardaDeAcceso = ({ children }: ChildContainerProps) => {
    // Lo que decide es la unión de los permisos de todos los roles activos (issue #24).
    const { usuario, permisos, debeCambiarContrasenia, cargando } = useSesion();
    const router = useRouter();
    const pathname = usePathname();

    const modulo = moduloDeRuta(pathname ?? '/');
    const autorizado = Boolean(usuario) && (!modulo || puedeVer(permisos, modulo.modulo));

    useEffect(() => {
        if (cargando) {
            return;
        }

        if (!usuario) {
            router.replace('/auth/login');
            return;
        }

        // Con la contraseña temporal no se navega a ningún lado: el diálogo obligatorio
        // reemplaza la pantalla, y mandarlo a `/auth/access` lo sacaría del layout donde
        // ese diálogo vive (#29, criterio 3).
        if (debeCambiarContrasenia) {
            return;
        }

        if (modulo && !puedeVer(permisos, modulo.modulo)) {
            router.replace('/auth/access');
        }
    }, [cargando, usuario, permisos, debeCambiarContrasenia, modulo, router]);

    /*
     * Contraseña temporal sin cambiar (#29, criterio 3): no se muestra ninguna
     * pantalla, sólo el diálogo. Va antes que el chequeo de permisos porque el usuario
     * puede tener todos y aun así no poder entrar a nada todavía.
     *
     * El diálogo no se puede cerrar y sólo ofrece guardar o cerrar sesión; al guardar
     * relee la sesión, `debeCambiarContrasenia` pasa a `false` y recién ahí aparece la
     * pantalla que se había pedido.
     */
    if (!cargando && usuario && debeCambiarContrasenia) {
        return <CambiarContraseniaDialog visible obligatorio onHide={() => undefined} />;
    }

    // Mientras se resuelve o se redirige no se muestra el contenido protegido.
    if (cargando || !autorizado) {
        return (
            <div className="flex justify-content-center align-items-center" style={{ minHeight: '60vh' }}>
                <ProgressSpinner style={{ width: '3rem', height: '3rem' }} />
            </div>
        );
    }

    return <>{children}</>;
};

export default GuardaDeAcceso;
