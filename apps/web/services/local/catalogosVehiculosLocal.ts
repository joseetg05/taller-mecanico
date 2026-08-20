import { ClaveDeCatalogo, ElementoDeCatalogo, ElementoNuevo } from '@/types';
import { CatalogosVehiculosService, ErrorDeNegocio } from '../contratos';
import { demora } from './almacen';
import { CATALOGOS_DE_VEHICULOS } from '../../data/vehiculos';
import { DEFINICIONES_DE_CATALOGO, MENSAJE_MARCA_REQUERIDA, MENSAJE_NOMBRE_REPETIDO, MENSAJE_NOMBRE_REQUERIDO, MENSAJE_REGISTRO_EN_USO, MENSAJE_REGISTRO_INEXISTENTE } from '../../data/catalogos-vehiculos';

const normalizar = (texto: string) => texto.trim().toLowerCase();

/**
 * Los cinco catálogos en `localStorage`. La semilla sale de `CATALOGOS_DE_VEHICULOS`, la misma
 * que usa el mock del alta de vehículos (#44), así que las dos pantallas ven lo mismo.
 *
 * Vive en memoria del módulo y no en `almacen.ts` porque los catálogos no se comparten con
 * otros servicios del mock: `vehiculosLocal` lee su copia de `data/vehiculos.ts`, que es de
 * sólo lectura. La consecuencia honesta es que **en modo mock un catálogo agregado acá no
 * aparece en el alta de vehículos hasta recargar**, y contra la API sí. Está anotado en
 * `docs/DUDAS-41-65.md`.
 */
const almacen: Record<ClaveDeCatalogo, ElementoDeCatalogo[]> = {
    marcas: CATALOGOS_DE_VEHICULOS.marcas.map((m) => ({ ...m })),
    modelos: CATALOGOS_DE_VEHICULOS.modelos.map((m) => ({ ...m, marca: CATALOGOS_DE_VEHICULOS.marcas.find((x) => x.id === m.marcaId)?.nombre ?? null })),
    tipos: CATALOGOS_DE_VEHICULOS.tipos.map((m) => ({ ...m })),
    combustibles: CATALOGOS_DE_VEHICULOS.combustibles.map((m) => ({ ...m })),
    categorias: CATALOGOS_DE_VEHICULOS.categorias.map((m) => ({ ...m }))
};

const exigeMarca = (catalogo: ClaveDeCatalogo) => catalogo === 'modelos';

const siguienteId = (elementos: ElementoDeCatalogo[]) => elementos.reduce((max, item) => Math.max(max, item.id), 0) + 1;

/**
 * Las mismas dos reglas del criterio 3 que `sp_<Catalogo>_Validar`, y **el mock no es más
 * permisivo**: la unicidad de modelos se compara **dentro de la marca** (criterio 2), y la de
 * los otros cuatro a secas.
 */
function validar(catalogo: ClaveDeCatalogo, nombre: string, marcaId: number | undefined, idAExcluir?: number): void {
    if (!nombre.trim()) {
        throw new ErrorDeNegocio(MENSAJE_NOMBRE_REQUERIDO);
    }

    const repetido = almacen[catalogo].some(
        (item) => normalizar(item.nombre) === normalizar(nombre) && item.id !== idAExcluir && (!exigeMarca(catalogo) || item.marcaId === marcaId)
    );

    if (repetido) {
        throw new ErrorDeNegocio(MENSAJE_NOMBRE_REPETIDO);
    }
}

/**
 * Criterio 4. Contra la API esto lo cuentan las llaves foráneas reales; en el mock se simula
 * con la semilla —los elementos sembrados son los que "están en uso"— igual que hizo el #41
 * con clientes y el #45 con vehículos. Los que se crean desde la pantalla se pueden borrar.
 */
const estaEnUso = (catalogo: ClaveDeCatalogo, id: number): boolean => {
    const semilla = CATALOGOS_DE_VEHICULOS[catalogo === 'tipos' ? 'tipos' : catalogo === 'combustibles' ? 'combustibles' : catalogo === 'categorias' ? 'categorias' : catalogo === 'modelos' ? 'modelos' : 'marcas'];

    return semilla.some((item) => item.id === id);
};

export const catalogosVehiculosLocal: CatalogosVehiculosService = {
    async listarDefiniciones() {
        return demora(DEFINICIONES_DE_CATALOGO);
    },

    async listar(catalogo, marcaId) {
        // Sin filtrar por estado: la pantalla de administración ve los inactivos (criterio 5).
        const elementos = almacen[catalogo];

        return demora(marcaId ? elementos.filter((item) => item.marcaId === marcaId) : [...elementos]);
    },

    async crear(catalogo, datos: ElementoNuevo) {
        if (exigeMarca(catalogo) && !datos.marcaId) {
            throw new ErrorDeNegocio(MENSAJE_MARCA_REQUERIDA);
        }

        validar(catalogo, datos.nombre, datos.marcaId);

        const nuevo: ElementoDeCatalogo = {
            id: siguienteId(almacen[catalogo]),
            nombre: datos.nombre.trim(),
            activo: datos.activo ?? true
        };

        if (exigeMarca(catalogo)) {
            nuevo.marcaId = datos.marcaId;
            nuevo.marca = almacen.marcas.find((m) => m.id === datos.marcaId)?.nombre ?? null;
        }

        almacen[catalogo] = [...almacen[catalogo], nuevo];

        return demora(nuevo);
    },

    async actualizar(catalogo, id, cambios) {
        const actual = almacen[catalogo].find((item) => item.id === id);

        if (!actual) {
            throw new ErrorDeNegocio(MENSAJE_REGISTRO_INEXISTENTE);
        }

        /*
         * La marca a comparar es la que quede después del cambio: mover un modelo a otra marca
         * puede chocar con uno que ya existe ahí, aunque el nombre no cambie.
         */
        const marcaId = exigeMarca(catalogo) ? cambios.marcaId ?? actual.marcaId : undefined;
        const nombre = cambios.nombre?.trim() ?? actual.nombre;

        validar(catalogo, nombre, marcaId, id);

        const fusionado: ElementoDeCatalogo = { ...actual, nombre };

        if (exigeMarca(catalogo)) {
            fusionado.marcaId = marcaId;
            fusionado.marca = almacen.marcas.find((m) => m.id === marcaId)?.nombre ?? null;
        }

        almacen[catalogo] = almacen[catalogo].map((item) => (item.id === id ? fusionado : item));

        return demora(fusionado);
    },

    async cambiarEstado(catalogo, id, activo) {
        const actual = almacen[catalogo].find((item) => item.id === id);

        if (!actual) {
            throw new ErrorDeNegocio(MENSAJE_REGISTRO_INEXISTENTE);
        }

        const cambiado = { ...actual, activo };
        almacen[catalogo] = almacen[catalogo].map((item) => (item.id === id ? cambiado : item));

        return demora(cambiado);
    },

    async eliminar(catalogo, id) {
        if (!almacen[catalogo].some((item) => item.id === id)) {
            throw new ErrorDeNegocio(MENSAJE_REGISTRO_INEXISTENTE);
        }

        if (estaEnUso(catalogo, id)) {
            throw new ErrorDeNegocio(MENSAJE_REGISTRO_EN_USO);
        }

        almacen[catalogo] = almacen[catalogo].filter((item) => item.id !== id);

        await demora(undefined);
    }
};
