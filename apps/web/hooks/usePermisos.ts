'use client';

import { useEffect, useState } from 'react';
import { NivelAcceso, nivelDeAcceso } from '../data/pantallas';
import { rolDeLaSesion } from '../services/sesion';

export interface Permisos {
    nivel: NivelAcceso;
    puedeVer: boolean;
    puedeEditar: boolean;
    /** `true` mientras se resuelve el rol: evita que la UI parpadee de solo lectura a edición. */
    cargando: boolean;
}

/**
 * Nivel de acceso del usuario logueado sobre un módulo.
 *
 * Hasta que exista el login (#8), `rolDeLaSesion()` devuelve el rol Administrador,
 * así que en desarrollo todo se ve en modo edición. Cuando se implemente la sesión
 * real, esta pantalla no cambia: sólo cambia de dónde sale el rol.
 */
export function usePermisos(modulo: string): Permisos {
    const [pantallas, setPantallas] = useState<string | null>(null);
    const [cargando, setCargando] = useState(true);

    useEffect(() => {
        let vigente = true;

        rolDeLaSesion()
            .then((rol) => {
                if (vigente) {
                    setPantallas(rol?.pantallas ?? '');
                }
            })
            .finally(() => {
                if (vigente) {
                    setCargando(false);
                }
            });

        return () => {
            vigente = false;
        };
    }, []);

    const nivel = nivelDeAcceso(pantallas, modulo);

    return {
        nivel,
        puedeVer: nivel !== 'ninguno',
        puedeEditar: nivel === 'edicion',
        cargando
    };
}
