'use client';

import { NivelAcceso, nivelDeAcceso } from '../data/pantallas';
import { useSesion } from '../layout/context/sesioncontext';

export interface Permisos {
    nivel: NivelAcceso;
    puedeVer: boolean;
    puedeEditar: boolean;
    /** `true` mientras se resuelve la sesión: evita que la UI parpadee de lectura a edición. */
    cargando: boolean;
}

/** Nivel de acceso del usuario logueado sobre un módulo. */
export function usePermisos(modulo: string): Permisos {
    const { rol, cargando } = useSesion();
    const nivel = nivelDeAcceso(rol?.pantallas, modulo);

    return {
        nivel,
        puedeVer: nivel !== 'ninguno',
        puedeEditar: nivel === 'edicion',
        cargando
    };
}
