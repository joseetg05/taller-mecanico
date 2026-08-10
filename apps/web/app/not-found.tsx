import React from 'react';
import Link from 'next/link';

const NotFoundPage = () => {
    return (
        <div className="surface-ground flex align-items-center justify-content-center min-h-screen min-w-screen overflow-hidden">
            <div className="w-full surface-card py-7 px-5 sm:px-8 border-round-2xl shadow-2 text-center" style={{ maxWidth: '30rem' }}>
                <span className="text-primary font-bold text-3xl">404</span>
                <h1 className="text-900 font-bold text-4xl mb-2">Página no encontrada</h1>
                <div className="text-600 mb-5">El recurso solicitado no existe.</div>
                <Link href="/" className="p-button p-component">
                    Volver al inicio
                </Link>
            </div>
        </div>
    );
};

export default NotFoundPage;
