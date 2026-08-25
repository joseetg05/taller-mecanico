import { FiltrosDeRecepciones, FiltrosDeRecepcionesPaginados, PaginaDeRecepciones, FotoDeRecepcion, Recepcion, UltimoKilometraje } from '@/types';
import { RecepcionesService } from '../contratos';
import { ErrorHttp } from './cliente';
import { URL_API, pedir } from './cliente';

const consulta = (filtros: FiltrosDeRecepciones = {}): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const recepcionesApi: RecepcionesService = {
    listar: (filtros) => pedir<Recepcion[]>(`/recepciones${consulta(filtros)}`),
    /** #292: la grilla lazy. Con `pagina`/`tamanioPagina`/`orden`/`busqueda` la API devuelve `{ items, total }`. */
    listarPaginado: (filtros: FiltrosDeRecepcionesPaginados = {}) => pedir<PaginaDeRecepciones>(`/recepciones${consulta(filtros as never)}`),
    obtener: (id) => pedir<Recepcion | null>(`/recepciones/${id}`),
    crear: (datos) => pedir<Recepcion>('/recepciones', { method: 'POST', body: JSON.stringify(datos) }),
    ultimoKilometraje: (vehiculoId) => pedir<UltimoKilometraje>(`/recepciones/ultimo-kilometraje/${vehiculoId}`),

    /**
     * #54. **No usa `pedir`**: ese helper pone `Content-Type: application/json`, y en un
     * `multipart/form-data` el navegador tiene que poner el suyo **con el `boundary`**. Fijarlo a
     * mano rompe la subida de una forma que el error no explica.
     *
     * El resto se replica: `credentials: 'include'` para la cookie de sesión, y el mismo trato del
     * error —`{ message }` al estilo NestJS— para que la pantalla vea el literal del criterio 2.
     */
    async subirFoto(recepcionId, archivo) {
        const cuerpo = new FormData();
        cuerpo.append('archivo', archivo);

        const respuesta = await fetch(`${URL_API}/recepciones/${recepcionId}/fotos`, {
            method: 'POST',
            credentials: 'include',
            body: cuerpo
        });

        if (!respuesta.ok) {
            const detalle = await respuesta.json().catch(() => null);
            const mensaje = detalle?.message ?? `Error ${respuesta.status} al subir la fotografía`;

            throw new ErrorHttp(Array.isArray(mensaje) ? Array.from(new Set(mensaje)).join(' ') : mensaje, respuesta.status);
        }

        return (await respuesta.json()) as FotoDeRecepcion;
    },

    eliminarFoto: (fotoId) => pedir<void>(`/recepciones/fotos/${fotoId}`, { method: 'DELETE' })
};
