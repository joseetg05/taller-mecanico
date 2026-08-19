'use client';

import { puedeEditar, puedeVer } from '../data/permisos';
import { useSesion } from '../layout/context/sesioncontext';

export interface Permisos {
    /** `modulo/consultar` otorgado. */
    puedeVer: boolean;
    /** `modulo/modificar` otorgado. */
    puedeEditar: boolean;
    /** `true` mientras se resuelve la sesión: evita que la UI parpadee de lectura a edición. */
    cargando: boolean;
    /** Cualquier otra clave del catálogo: `tiene('citas/cancelar')`. */
    tiene: (clave: string) => boolean;
}

/**
 * Permisos del usuario logueado sobre un módulo.
 *
 * Mantiene la firma que ya consumían las pantallas (`puedeVer`, `puedeEditar`,
 * `cargando`) resolviendo internamente `modulo/consultar` y `modulo/modificar`, y
 * agrega `tiene` para las acciones que no son ninguna de esas dos.
 */
export function usePermisos(modulo: string): Permisos {
    // `permisos` es la unión de los permisos de todos los roles activos, ya resuelta
    // por el contexto (issue #24): acá no hay que volver a unir nada.
    const { permisos: claves, cargando } = useSesion();

    return {
        puedeVer: puedeVer(claves, modulo),
        puedeEditar: puedeEditar(claves, modulo),
        cargando,
        tiene: (clave: string) => (claves ?? []).includes(clave)
    };
}
