'use client';
import { useRouter } from 'next/navigation';
import React, { useContext, useState } from 'react';
import { Button } from 'primereact/button';
import { Password } from 'primereact/password';
import { LayoutContext } from '../../../../layout/context/layoutcontext';
import { InputText } from 'primereact/inputtext';
import { classNames } from 'primereact/utils';

const LoginPage = () => {
    const [usuario, setUsuario] = useState('');
    const [contrasenia, setContrasenia] = useState('');
    const { layoutConfig } = useContext(LayoutContext);

    const router = useRouter();
    const containerClassName = classNames('surface-ground flex align-items-center justify-content-center min-h-screen min-w-screen overflow-hidden', { 'p-input-filled': layoutConfig.inputStyle === 'filled' });

    const iniciarSesion = () => {
        // TODO: reemplazar por autenticación real (mock localStorage -> API)
        router.push('/');
    };

    return (
        <div className={containerClassName}>
            <div className="w-full surface-card py-7 px-5 sm:px-8 border-round-2xl shadow-2" style={{ maxWidth: '30rem' }}>
                <div className="text-center mb-5">
                    <div className="text-900 text-3xl font-medium mb-2">Taller Mecánico</div>
                    <span className="text-600 font-medium">Ingresá para continuar</span>
                </div>

                <label htmlFor="usuario" className="block text-900 font-medium mb-2">
                    Usuario
                </label>
                <InputText id="usuario" type="text" placeholder="Usuario" value={usuario} onChange={(e) => setUsuario(e.target.value)} className="w-full mb-4 p-3" />

                <label htmlFor="contrasenia" className="block text-900 font-medium mb-2">
                    Contraseña
                </label>
                <Password inputId="contrasenia" value={contrasenia} onChange={(e) => setContrasenia(e.target.value)} placeholder="Contraseña" toggleMask feedback={false} className="w-full mb-4" inputClassName="w-full p-3" />

                <Button label="Ingresar" className="w-full p-3" onClick={iniciarSesion} />
            </div>
        </div>
    );
};

export default LoginPage;
