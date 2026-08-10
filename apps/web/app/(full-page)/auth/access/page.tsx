import React from 'react';
import Link from 'next/link';

const AccessDeniedPage = () => {
    return (
        <div className="surface-ground flex align-items-center justify-content-center min-h-screen min-w-screen overflow-hidden">
            <div className="w-full surface-card py-7 px-5 sm:px-8 border-round-2xl shadow-2 text-center" style={{ maxWidth: '30rem' }}>
                <i className="pi pi-lock text-5xl text-primary mb-4" />
                <h1 className="text-900 font-bold text-4xl mb-2">Acceso denegado</h1>
                <div className="text-600 mb-5">No tenés permisos para ver esta pantalla.</div>
                <Link href="/" className="p-button p-component">
                    Volver al inicio
                </Link>
            </div>
        </div>
    );
};

export default AccessDeniedPage;
