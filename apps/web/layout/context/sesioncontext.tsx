'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ChildContainerProps, Rol, Usuario } from '@/types';
import { useRouter } from 'next/navigation';
import { AVISO_SIN_NOTIFICAR, cerrarSesion, dejarAvisoDeCierre, iniciarSesion, sesionActual, SesionResuelta } from '../../services/sesion';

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
    /**
     * `true` mientras la contraseña vigente sea la temporal de un restablecimiento
     * (#29, criterio 3): `GuardaDeAcceso` no muestra ninguna pantalla hasta que el
     * usuario defina la nueva. La API impone lo mismo por su cuenta.
     */
    debeCambiarContrasenia: boolean;
    /** `true` mientras se resuelve la sesión guardada: nada debe decidir antes de que termine. */
    cargando: boolean;
    /**
     * Abre la sesión y devuelve lo que resolvió el servidor. El login la necesita para
     * elegir a qué panel mandar al usuario según sus permisos (criterio 5 de la #26):
     * el estado del contexto todavía no está aplicado cuando `entrar` retorna.
     */
    entrar: (usuario: string, contrasenia: string) => Promise<SesionResuelta>;
    /**
     * Cierra la sesión y saca al usuario al login (#27, SEG-02). Contra la API la
     * invalida también del lado del servidor y, si eso no se pudo, deja el aviso del
     * criterio 5 para que lo muestre el login.
     *
     * Vive acá y no en cada botón porque hay más de una salida — el topbar y la pantalla
     * de acceso denegado — y las dos tienen que cerrar y redirigir igual.
     */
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
    const [debeCambiarContrasenia, setDebeCambiarContrasenia] = useState(false);
    const [cargando, setCargando] = useState(true);
    const router = useRouter();

    /**
     * `sesionActual()` devuelve `null` sólo cuando el servidor dice que no hay sesión
     * (401). Un fallo de otra clase —5xx, la base caída, la red cortada— **llega acá como
     * excepción y no se traduce a «sin sesión»**: si ya había un usuario resuelto se
     * conserva, porque la sesión vive en memoria de la API y sigue siendo válida; lo que
     * falló fue la consulta de permisos. Antes, cualquier error ponía el usuario en `null`
     * y la guarda echaba al login a alguien que estaba trabajando.
     *
     * Si todavía no había usuario —el primer arranque— no hay nada que conservar y el
     * estado queda vacío, que es el comportamiento anterior.
     */
    const releer = useCallback(async () => {
        try {
            const sesion = await sesionActual();

            setUsuario(sesion?.usuario ?? null);
            setRoles(sesion?.roles ?? []);
            setPermisos(sesion?.permisos ?? []);
            setDebeCambiarContrasenia(sesion?.debeCambiarContrasenia ?? false);
        } catch {
            setUsuario((previo) => previo);
        }
    }, []);

    useEffect(() => {
        releer().finally(() => setCargando(false));
    }, [releer]);

    const entrar = useCallback(async (nombreUsuario: string, contrasenia: string) => {
        const sesion = await iniciarSesion(nombreUsuario, contrasenia);
        setUsuario(sesion.usuario);
        setRoles(sesion.roles);
        setPermisos(sesion.permisos);
        setDebeCambiarContrasenia(sesion.debeCambiarContrasenia);

        return sesion;
    }, []);

    const salir = useCallback(async () => {
        const { notificado } = await cerrarSesion();

        setUsuario(null);
        setRoles([]);
        setPermisos([]);
        setDebeCambiarContrasenia(false);

        // El aviso lo muestra el login: el cierre redirige, así que un toast de la
        // pantalla que se está dejando no llegaría a verse (criterio 5 de la #27).
        if (!notificado) {
            dejarAvisoDeCierre(AVISO_SIN_NOTIFICAR);
        }

        // `refresh()` es parte del criterio 3: sin él el App Router puede volver a servir
        // la pantalla protegida desde su cache de cliente al apretar atrás.
        router.replace('/auth/login');
        router.refresh();
    }, [router]);

    /**
     * Revalida la sesión cuando el usuario **vuelve** a una página ya renderizada
     * (criterio 3 de la #27).
     *
     * Al apretar atrás el navegador restaura el documento del cache de navegación sin
     * remontar React: el efecto de arriba no se vuelve a correr, `GuardaDeAcceso` no
     * reevalúa nada y la pantalla protegida queda a la vista aunque la sesión ya esté
     * cerrada. Releyendo acá, `usuario` pasa a `null` y la guarda saca al usuario.
     *
     * `pageshow` con `persisted` cubre la restauración del navegador y `popstate` la
     * navegación hacia atrás dentro del mismo documento. Recargar nunca fue el problema:
     * ahí React se monta de nuevo y todo esto es redundante.
     */
    useEffect(() => {
        const revalidar = () => {
            void releer();
        };

        const alVolverAMostrar = (evento: PageTransitionEvent) => {
            if (evento.persisted) {
                revalidar();
            }
        };

        window.addEventListener('pageshow', alVolverAMostrar);
        window.addEventListener('popstate', revalidar);

        return () => {
            window.removeEventListener('pageshow', alVolverAMostrar);
            window.removeEventListener('popstate', revalidar);
        };
    }, [releer]);

    const valor = useMemo<SesionContextProps>(
        () => ({ usuario, roles, permisos, debeCambiarContrasenia, cargando, entrar, salir, refrescar: releer }),
        [usuario, roles, permisos, debeCambiarContrasenia, cargando, entrar, salir, releer]
    );

    return <SesionContext.Provider value={valor}>{children}</SesionContext.Provider>;
};
