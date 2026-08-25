import { useEffect, useState } from 'react';
import { ConfiguracionRespuesta } from '@/types';
import { pedir } from '../../../services/api/cliente';

/**
 * #289: datos del taller para el encabezado de la vista de impresión, de `GET /api/configuracion`
 * (#130). Esa ruta exige el permiso `configuracion/administrar` —no todo el que puede ver
 * reportes lo tiene—, así que un 403 (o cualquier otro fallo) se traga en silencio: el encabezado
 * sale sin esos datos, pero el reporte se sigue pudiendo imprimir. No es el criterio 5 del
 * tiquete (ese es sobre la generación del documento, no sobre datos decorativos del encabezado).
 */
export function useEncabezadoTaller(): ConfiguracionRespuesta | null {
    const [taller, setTaller] = useState<ConfiguracionRespuesta | null>(null);

    useEffect(() => {
        let vigente = true;

        pedir<ConfiguracionRespuesta>('/configuracion', {}, { redirigirEn401: false })
            .then((datos) => vigente && setTaller(datos))
            .catch(() => vigente && setTaller(null));

        return () => {
            vigente = false;
        };
    }, []);

    return taller;
}
