'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ChildContainerProps, Rol, Usuario } from '@/types';
import { cerrarSesion, iniciarSesion, sesionActual, SesionResuelta } from '../../services/sesion';

export interface SesionContextProps {
    usuario: Usuario | null;
    /**
     * Todos los roles activos del usuario (RF-009, issue #24). Es para mostrar y para
     * preguntar "¿este rol es mío?"; para decidir qué puede hacer, lo que vale es
     * `permisos`.
     */
    roles: Rol[];
    /**
     * Unión de los permisos de todos los roles activos, tal como la resolvió el
     * servidor. Se expone acá ya unida para que el menú, la guarda y `usePermisos` no
     * la vuelvan a calcular cada uno por su lado.
     */
    permisos: string[];
    /** `true` mientras se resuelve la sesión guardada: nada debe decidir antes de que termine. */
    cargando: boolean;
    /**
     * Abre la sesión y devuelve lo que resolvió el servidor. El login la necesita para
     * elegir a qué panel mandar al usuario según sus permisos (criterio 5 de la #26):
     * el estado del contexto todavía no está aplicado cuando `entrar` retorna.
     */
    entrar: (usuario: string, contrasenia: string) => Promise<SesionResuelta>;
    /** Cierra la sesión: contra la API la invalida también del lado del servidor. */
    salir: () => Promise<void>;
    /** Vuelve a leer usuario, roles y permisos. Se llama al editar los accesos propios. */
    refrescar: () => Promise<void>;
}

export const SesionContext = createContext({} as SesionContextProps);

export const useSesion = () => useContext(SesionContext);

export const SesionProvider = ({ children }: ChildContainerProps) => {
    const [usuario, setUsuario] = useState<Usuario | null>(null);
    const [roles, setRoles] = useState<Rol[]>([]);
    const [permisos, setPermisos] = useState<string[]>([]);
    const [cargando, setCargando] = useState(true);

    const releer = useCallback(async () => {
        const sesion = await sesionActual();
        setUsuario(sesion?.usuario ?? null);
        setRoles(sesion?.roles ?? []);
        setPermisos(sesion?.permisos ?? []);
    }, []);

    useEffect(() => {
        releer().finally(() => setCargando(false));
    }, [releer]);

    const entrar = useCallback(async (nombreUsuario: string, contrasenia: string) => {
        const sesion = await iniciarSesion(nombreUsuario, contrasenia);
        setUsuario(sesion.usuario);
        setRoles(sesion.roles);
        setPermisos(sesion.permisos);

        return sesion;
    }, []);

    const salir = useCallback(async () => {
        await cerrarSesion();
        setUsuario(null);
        setRoles([]);
        setPermisos([]);
    }, []);

    const valor = useMemo<SesionContextProps>(
        () => ({ usuario, roles, permisos, cargando, entrar, salir, refrescar: releer }),
        [usuario, roles, permisos, cargando, entrar, salir, releer]
    );

    return <SesionContext.Provider value={valor}>{children}</SesionContext.Provider>;
};
