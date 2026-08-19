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
import { rutaInicial } from '../../../../data/permisos';
import { ErrorDeNegocio } from '../../../../services';
import { tomarAvisoDeCierre } from '../../../../services/sesion';

const LoginPage = () => {
    const [usuario, setUsuario] = useState('');
    const [contrasenia, setContrasenia] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [ingresando, setIngresando] = useState(false);
    const [aviso, setAviso] = useState<string | null>(null);

    const { layoutConfig } = useContext(LayoutContext);
    const { usuario: usuarioLogueado, permisos, debeCambiarContrasenia, cargando, entrar } = useSesion();
    const router = useRouter();

    // Mensaje que dejó el cierre de sesión cuando no pudo notificar al servidor
    // (criterio 5 de la #27). Se muestra acá y no en el topbar porque el topbar se
    // desmonta al redirigir; `tomarAvisoDeCierre` lo consume, así que no reaparece.
    useEffect(() => {
        setAviso(tomarAvisoDeCierre());
    }, []);

    // Con la sesión abierta no tiene sentido mostrar el login: se va al panel que le
    // corresponde al rol, igual que después de ingresar.
    useEffect(() => {
        if (!cargando && usuarioLogueado) {
            router.replace(debeCambiarContrasenia ? '/' : (rutaInicial(permisos) ?? '/auth/access'));
        }
    }, [cargando, usuarioLogueado, permisos, debeCambiarContrasenia, router]);

    const containerClassName = classNames('surface-ground flex align-items-center justify-content-center min-h-screen min-w-screen overflow-hidden', { 'p-input-filled': layoutConfig.inputStyle === 'filled' });

    const ingresar = async () => {
        setError(null);

        if (!usuario.trim() || !contrasenia) {
            setError('Ingresá usuario y contraseña.');
            return;
        }

        setIngresando(true);

        try {
            const sesion = await entrar(usuario, contrasenia);

            /*
             * Con la contraseña temporal sin cambiar no se elige panel: se entra al
             * layout principal, donde la guarda muestra el cambio obligatorio (#29,
             * criterio 3). `/auth/access` sería un callejón: está fuera de ese layout.
             */
            if (sesion.debeCambiarContrasenia) {
                router.replace('/');
                return;
            }

            // El panel principal que corresponde al rol: la primera pantalla que sus
            // permisos habilitan (criterio 5 de la #26). Sin ninguna, `/` sería un
            // rebote contra la guarda, así que va derecho a la pantalla de acceso
            // denegado.
            router.replace(rutaInicial(sesion.permisos) ?? '/auth/access');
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

                {aviso && <Message severity="warn" text={aviso} className="w-full mb-4" />}

                {error && <Message severity="error" text={error} className="w-full mb-4" />}

                <label htmlFor="usuario" className="block text-900 font-medium mb-2">
                    Usuario o correo
                </label>
                <InputText id="usuario" type="text" placeholder="Usuario o correo" value={usuario} onChange={(e) => setUsuario(e.target.value)} onKeyDown={alPresionarEnter} className="w-full mb-4 p-3" autoFocus />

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
