'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ChildContainerProps, Rol, Usuario } from '@/types';
import { cerrarSesion, iniciarSesion, sesionActual } from '../../services/sesion';

export interface SesionContextProps {
    usuario: Usuario | null;
    rol: Rol | null;
    /** `true` mientras se resuelve la sesión guardada: nada debe decidir antes de que termine. */
    cargando: boolean;
    entrar: (usuario: string, contrasenia: string) => Promise<void>;
    /** Cierra la sesión: contra la API la invalida también del lado del servidor. */
    salir: () => Promise<void>;
    /** Vuelve a leer usuario y rol. Se llama al editar los permisos propios. */
    refrescar: () => Promise<void>;
}

export const SesionContext = createContext({} as SesionContextProps);

export const useSesion = () => useContext(SesionContext);

export const SesionProvider = ({ children }: ChildContainerProps) => {
    const [usuario, setUsuario] = useState<Usuario | null>(null);
    const [rol, setRol] = useState<Rol | null>(null);
    const [cargando, setCargando] = useState(true);

    const releer = useCallback(async () => {
        const sesion = await sesionActual();
        setUsuario(sesion?.usuario ?? null);
        setRol(sesion?.rol ?? null);
    }, []);

    useEffect(() => {
        releer().finally(() => setCargando(false));
    }, [releer]);

    const entrar = useCallback(async (nombreUsuario: string, contrasenia: string) => {
        const { usuario: usuarioIngresado, rol: rolIngresado } = await iniciarSesion(nombreUsuario, contrasenia);
        setUsuario(usuarioIngresado);
        setRol(rolIngresado);
    }, []);

    const salir = useCallback(async () => {
        await cerrarSesion();
        setUsuario(null);
        setRol(null);
    }, []);

    const valor = useMemo<SesionContextProps>(() => ({ usuario, rol, cargando, entrar, salir, refrescar: releer }), [usuario, rol, cargando, entrar, salir, releer]);

    return <SesionContext.Provider value={valor}>{children}</SesionContext.Provider>;
};
