/**
 * Los cinco catálogos de vehículos (#48), como configuración.
 *
 * **Los procedimientos están escritos uno por uno** —el criterio 6 del #39 prohíbe el SQL
 * dinámico por concatenación, así que no hay un `sp_Catalogos_Insertar @Tabla`—. Pero los
 * *nombres* de esos procedimientos sí se arman acá: `sp_<Entidad>_<Operacion>` es una
 * convención estable del proyecto, y componer el nombre no es lo mismo que componer una
 * consulta. Lo que viaja a la base como parámetro sigue siendo sólo el dato.
 *
 * La clave (`marcas`, `modelos`, …) es la que usa la ruta: `GET /catalogos-vehiculos/marcas`.
 * Es corta y en español, no el nombre de la tabla, para que la URL no dependa del esquema.
 */
export const CATALOGOS = {
    marcas: {
        entidad: 'MarcasVehiculos',
        /** El singular, para los mensajes de la pantalla. */
        etiqueta: 'Marca',
        /** El plural que ve el usuario en la pestaña. */
        titulo: 'Marcas',
        /** Sólo los modelos tienen marca: es el único con un campo extra (criterio 2). */
        exigeMarca: false,
        largoNombre: 100
    },
    modelos: {
        entidad: 'ModelosVehiculos',
        etiqueta: 'Modelo',
        titulo: 'Modelos',
        exigeMarca: true,
        largoNombre: 100
    },
    tipos: {
        entidad: 'TiposVehiculos',
        etiqueta: 'Tipo de vehículo',
        titulo: 'Tipos de vehículo',
        exigeMarca: false,
        largoNombre: 50
    },
    combustibles: {
        entidad: 'TiposCombustibles',
        etiqueta: 'Tipo de combustible',
        titulo: 'Tipos de combustible',
        exigeMarca: false,
        largoNombre: 50
    },
    categorias: {
        entidad: 'CategoriasVehiculos',
        etiqueta: 'Categoría',
        titulo: 'Categorías',
        exigeMarca: false,
        largoNombre: 50
    }
} as const;

export type ClaveDeCatalogo = keyof typeof CATALOGOS;

export const CLAVES_DE_CATALOGO = Object.keys(CATALOGOS) as ClaveDeCatalogo[];

/**
 * `true` si la clave es una de las cinco. Lo usa el controlador para responder 404 en vez de
 * dejar que un `EXEC sp_Cualquiera_Listar` llegue a la base: **la clave viene de la URL**, así
 * que validarla contra la lista blanca es lo que separa esto de armar SQL con lo que mande el
 * cliente.
 */
export const esClaveDeCatalogo = (valor: string): valor is ClaveDeCatalogo => (CLAVES_DE_CATALOGO as string[]).includes(valor);
