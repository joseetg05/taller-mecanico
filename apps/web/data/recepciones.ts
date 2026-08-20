/**
 * Literales y opciones del módulo de recepciones (#53 y #54).
 *
 * Los que también redacta la API están copiados palabra por palabra.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from './errores';

/** Criterio 5 del #53: el literal del alta correcta. */
export const MENSAJE_ALTA_EXITOSA = 'Recepción registrada correctamente.';

/** Criterio 5 del #53: el fallo, con los datos conservados en el diálogo. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo registrar la recepción, intente nuevamente.';

/**
 * Criterio 4 del #53, **literal exacto**. Es una **advertencia con confirmación**, no un rechazo:
 * el mismo alta con `kilometrajeConfirmado: true` pasa.
 *
 * Contra la API el mensaje llega con el kilometraje que encontró («… (90000 km). ¿Desea
 * continuar?»); éste es el literal que el criterio pide y el que usa el diálogo.
 */
export const CONFIRMAR_KILOMETRAJE_MENOR = 'El kilometraje es menor al último registrado. ¿Desea continuar?';

export const MENSAJE_RECEPCION_INEXISTENTE = 'La recepción no existe.';
export const MENSAJE_CLIENTE_INVALIDO = 'El cliente no existe o está inactivo.';

/** Los tres estados de la grilla, con el criterio del #42. */
export const MENSAJE_SIN_RECEPCIONES = 'No hay recepciones registradas.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron recepciones con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar las recepciones, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer la lista de recepciones.';

export const SIN_VEHICULOS_DEL_CLIENTE = 'Este cliente no tiene vehículos activos. Registre uno antes de recibir el vehículo.';
export const SIN_ACCESORIOS = 'No se registraron accesorios.';
export const SIN_DANIOS = 'No se registraron daños visibles.';

/**
 * El nivel de combustible. `NivelCombustible` es **`varchar(20)`**, no un número ni una FK: el
 * criterio 1 pide el «nivel aproximado», así que las opciones las define la pantalla y no un
 * catálogo — no hay tabla de niveles en el esquema.
 *
 * Se ofrecen como desplegable en vez de texto libre para que la lista del #54 sea comparable: con
 * texto libre, «1/2», «medio» y «Medio tanque» serían tres valores distintos para lo mismo.
 */
export const NIVELES_DE_COMBUSTIBLE = ['Reserva', '1/4', '1/2', '3/4', 'Lleno'];

/**
 * Las zonas del vehículo para los daños. Mismo caso: `ZonaVehiculo` es **texto** en la tabla, así
 * que este juego de valores es de la UI. Se deja `editable` en el desplegable para no encerrar a
 * quien recibe si el daño está en un lugar que no está en la lista.
 */
export const ZONAS_DEL_VEHICULO = [
    'Parachoques delantero',
    'Parachoques trasero',
    'Capó',
    'Techo',
    'Puerta delantera izquierda',
    'Puerta delantera derecha',
    'Puerta trasera izquierda',
    'Puerta trasera derecha',
    'Guardabarros izquierdo',
    'Guardabarros derecho',
    'Baúl',
    'Parabrisas',
    'Espejo izquierdo',
    'Espejo derecho',
    'Llantas',
    'Interior'
];

/** Un tope de sensatez, el mismo que el DTO: veinte renglones es un formulario, no una lista. */
export const MAXIMO_RENGLONES = 20;

/* --- #54: fotografías --- */

/**
 * Criterio 2 del #54, **literal exacto**. El mismo texto que la API: el navegador avisa antes de
 * subir 20 MB al vacío, y la API es la que no se puede evadir.
 */
export const MENSAJE_ARCHIVO_INVALIDO = 'Solo se permiten imágenes de hasta 5 MB.';

/** Criterio 5 del #54: el fallo de la subida, **sin perder las ya cargadas**. */
export const MENSAJE_SUBIDA_FALLIDA = 'No se pudo subir la fotografía, intente nuevamente.';

/** Criterio 4 del #54, **literal exacto**. */
export const CONFIRMAR_BORRADO_DE_FOTO = '¿Desea eliminar esta fotografía?';

export const MENSAJE_BORRADO_DE_FOTO_FALLIDO = 'No se pudo eliminar la fotografía, intente nuevamente.';
export const SIN_FOTOS = 'No hay fotografías adjuntas.';

/** 5 MB exactos, no 5 000 000. El mismo número que `TAMANIO_MAXIMO` de la API. */
export const TAMANIO_MAXIMO = 5 * 1024 * 1024;

/**
 * Los tipos que el navegador declara para las imágenes que aceptamos.
 *
 * **Esto no es la validación real.** La API verifica los **primeros bytes** del archivo, porque el
 * `type` que da el navegador sale de la extensión y del sistema operativo, no del contenido: un
 * script renombrado a `.jpg` llega con `image/jpeg`. Esto sólo evita el viaje.
 */
export const TIPOS_DE_IMAGEN = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

/**
 * La URL para mostrar una foto.
 *
 * Contra la API, `ruta` es relativa (`'5/uuid.jpg'`) y la sirve el estático en `/fotos/` —fuera del
 * prefijo `/api`, porque es un archivo y no un endpoint—. En modo mock, `ruta` **ya es un `data:`
 * URL** y se usa tal cual.
 */
export const urlDeFoto = (ruta: string): string => {
    if (ruta.startsWith('data:') || ruta.startsWith('http')) {
        return ruta;
    }

    const base = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/api\/?$/, '').replace(/\/$/, '');

    return `${base}/fotos/${ruta}`;
};
