'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from 'primereact/button';
import { useSesion } from '../../../../layout/context/sesioncontext';
import { rutaInicial } from '../../../../data/permisos';

const AccessDeniedPage = () => {
    const { permisos, salir } = useSesion();
    const router = useRouter();

    // La primera pantalla que sus permisos habilitan. Si no hay ninguna, ofrecer
    // "volver al inicio" sería mandarlo de nuevo acá: sólo queda cerrar sesión (#26).
    const destino = rutaInicial(permisos);

    const cerrar = async () => {
        await salir();
        router.replace('/auth/login');
    };

    return (
        <div className="surface-ground flex align-items-center justify-content-center min-h-screen min-w-screen overflow-hidden">
            <div className="w-full surface-card py-7 px-5 sm:px-8 border-round-2xl shadow-2 text-center" style={{ maxWidth: '30rem' }}>
                <i className="pi pi-lock text-5xl text-primary mb-4" />
                <h1 className="text-900 font-bold text-4xl mb-2">Acceso denegado</h1>
                <div className="text-600 mb-5">Tu rol no tiene permiso para ver esta pantalla.</div>
                <div className="flex justify-content-center gap-2">
                    {destino && (
                        <Link href={destino} className="p-button p-component p-button-outlined">
                            Volver al inicio
                        </Link>
                    )}
                    <Button label="Cerrar sesión" icon="pi pi-sign-out" onClick={cerrar} />
                </div>
            </div>
        </div>
    );
};

export default AccessDeniedPage;
