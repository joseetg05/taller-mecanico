'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ProgressSpinner } from 'primereact/progressspinner';
import { ChildContainerProps } from '@/types';
import { moduloDeRuta, puedeVer } from '../data/pantallas';
import { useSesion } from './context/sesioncontext';

/**
 * Protege todas las pantallas del layout principal:
 *
 * - sin sesión            -> /auth/login
 * - sin permiso de lectura sobre el módulo de la ruta -> /auth/access
 *
 * Es una guarda de cliente: sirve para la UX, no es seguridad. La autorización real
 * la impone la API cuando exista (hoy cualquiera puede leer el localStorage).
 */
const GuardaDeAcceso = ({ children }: ChildContainerProps) => {
    const { usuario, rol, cargando } = useSesion();
    const router = useRouter();
    const pathname = usePathname();

    const modulo = moduloDeRuta(pathname ?? '/');
    const autorizado = Boolean(usuario) && (!modulo || puedeVer(rol?.pantallas, modulo.modulo));

    useEffect(() => {
        if (cargando) {
            return;
        }

        if (!usuario) {
            router.replace('/auth/login');
            return;
        }

        if (modulo && !puedeVer(rol?.pantallas, modulo.modulo)) {
            router.replace('/auth/access');
        }
    }, [cargando, usuario, rol, modulo, router]);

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
