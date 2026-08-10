'use client';

import { useRouter } from 'next/navigation';
import React, { useContext, useEffect, useState } from 'react';
import { Button } from 'primereact/button';
import { Message } from 'primereact/message';
import { Password } from 'primereact/password';
import { InputText } from 'primereact/inputtext';
import { classNames } from 'primereact/utils';
import { LayoutContext } from '../../../../layout/context/layoutcontext';
import { useSesion } from '../../../../layout/context/sesioncontext';
import { ErrorDeNegocio } from '../../../../services';

const LoginPage = () => {
    const [usuario, setUsuario] = useState('');
    const [contrasenia, setContrasenia] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [ingresando, setIngresando] = useState(false);

    const { layoutConfig } = useContext(LayoutContext);
    const { usuario: usuarioLogueado, cargando, entrar } = useSesion();
    const router = useRouter();

    // Con la sesión abierta no tiene sentido mostrar el login.
    useEffect(() => {
        if (!cargando && usuarioLogueado) {
            router.replace('/');
        }
    }, [cargando, usuarioLogueado, router]);

    const containerClassName = classNames('surface-ground flex align-items-center justify-content-center min-h-screen min-w-screen overflow-hidden', { 'p-input-filled': layoutConfig.inputStyle === 'filled' });

    const ingresar = async () => {
        setError(null);

        if (!usuario.trim() || !contrasenia) {
            setError('Ingresá usuario y contraseña.');
            return;
        }

        setIngresando(true);

        try {
            await entrar(usuario, contrasenia);
            router.replace('/');
        } catch (excepcion) {
            setError(excepcion instanceof ErrorDeNegocio ? excepcion.message : 'No se pudo iniciar sesión.');
        } finally {
            setIngresando(false);
        }
    };

    const alPresionarEnter = (evento: React.KeyboardEvent) => {
        if (evento.key === 'Enter') {
            ingresar();
        }
    };

    return (
        <div className={containerClassName}>
            <div className="w-full surface-card py-7 px-5 sm:px-8 border-round-2xl shadow-2" style={{ maxWidth: '30rem' }}>
                <div className="text-center mb-5">
                    <div className="text-900 text-3xl font-medium mb-2">Taller Mecánico</div>
                    <span className="text-600 font-medium">Ingresá para continuar</span>
                </div>

                {error && <Message severity="error" text={error} className="w-full mb-4" />}

                <label htmlFor="usuario" className="block text-900 font-medium mb-2">
                    Usuario
                </label>
                <InputText id="usuario" type="text" placeholder="Usuario" value={usuario} onChange={(e) => setUsuario(e.target.value)} onKeyDown={alPresionarEnter} className="w-full mb-4 p-3" autoFocus />

                <label htmlFor="contrasenia" className="block text-900 font-medium mb-2">
                    Contraseña
                </label>
                <Password
                    inputId="contrasenia"
                    value={contrasenia}
                    onChange={(e) => setContrasenia(e.target.value)}
                    onKeyDown={alPresionarEnter}
                    placeholder="Contraseña"
                    toggleMask
                    feedback={false}
                    className="w-full mb-4"
                    inputClassName="w-full p-3"
                />

                <Button label="Ingresar" className="w-full p-3" onClick={ingresar} loading={ingresando} />
            </div>
        </div>
    );
};

export default LoginPage;
