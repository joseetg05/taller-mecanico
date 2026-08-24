import { AjusteDeInventario, AlertaDeInventario, ProductoBajoMinimo, KardexDeProducto, AutorizacionDeNegativo, BajaPorDanio, TrasladoEntreBodegas, ExistenciaDeProducto, FiltrosDeMovimientos, MovimientoDeInventario, MovimientoNuevo, TipoDeMovimiento } from '@/types';
import { ErrorDeNegocio, MovimientosService } from '../contratos';
import { demora } from './almacen';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import { MENSAJE_MISMA_BODEGA, MENSAJE_ORIGEN_SIN_EXISTENCIA, PREFIJO_TRASLADO, MENSAJE_AJUSTE_CERO, MENSAJE_AJUSTE_SUPERA_EXISTENCIA, MENSAJE_CANTIDAD_INVALIDA, MENSAJE_EXISTENCIA_NEGATIVA, MENSAJE_MOTIVO_REQUERIDO, MENSAJE_USE_TRASLADO } from '../../data/inventario';

/**
 * Movimientos en memoria (#87).
 *
 * Los nueve tipos con **los mismos ids y los mismos signos** que la semilla de la base: si el mock los
 * numerara distinto, una compra podría restar cuando se pasa a la API.
 *
 * **Más pobre que la API en dos cosas, y anotado**:
 *
 *   - no conoce los permisos de la sesión, así que **nunca autoriza** la existencia negativa —lo más
 *     estricto, nunca más permisivo—;
 *   - la existencia arranca de la semilla de repuestos y hay **una sola bodega**, así que el par
 *     (producto, bodega) sin fila no se puede reproducir.
 */
const TIPOS: TipoDeMovimiento[] = [
    { tipoMovimientoId: 1, nombre: 'Compra', signo: 1, disponibleEnAltaGeneral: true },
    { tipoMovimientoId: 2, nombre: 'Venta', signo: -1, disponibleEnAltaGeneral: true },
    { tipoMovimientoId: 3, nombre: 'Uso en orden de trabajo', signo: -1, disponibleEnAltaGeneral: true },
    { tipoMovimientoId: 4, nombre: 'Devolución de cliente', signo: 1, disponibleEnAltaGeneral: true },
    { tipoMovimientoId: 5, nombre: 'Devolución a proveedor', signo: -1, disponibleEnAltaGeneral: true },
    { tipoMovimientoId: 6, nombre: 'Ajuste positivo', signo: 1, disponibleEnAltaGeneral: true },
    { tipoMovimientoId: 7, nombre: 'Ajuste negativo', signo: -1, disponibleEnAltaGeneral: true },
    { tipoMovimientoId: 8, nombre: 'Producto dañado', signo: -1, disponibleEnAltaGeneral: true },
    /* El traslado toca dos bodegas: no se ofrece en el alta general (§2.d). */
    { tipoMovimientoId: 9, nombre: 'Traslado entre bodegas', signo: 0, disponibleEnAltaGeneral: false }
];

const BODEGA_UNICA = { id: 1, nombre: 'Bodega principal' };

let movimientos: MovimientoDeInventario[] = [];
let existencias: Record<number, number> = Object.fromEntries(CATALOGOS_DE_DIAGNOSTICOS.repuestos.map((item) => [item.id, item.existenciaDisponible]));

export const movimientosLocal: MovimientosService = {
    async listarTipos() {
        return demora(TIPOS);
    },

    async listar(filtros: FiltrosDeMovimientos = {}) {
        let resultado = [...movimientos];

        if (filtros.productoId) {
            resultado = resultado.filter((item) => item.productoId === filtros.productoId);
        }

        if (filtros.bodegaId) {
            resultado = resultado.filter((item) => item.bodegaId === filtros.bodegaId);
        }

        if (filtros.tipoMovimientoId) {
            resultado = resultado.filter((item) => item.tipoMovimientoId === filtros.tipoMovimientoId);
        }

        /*
         * **Más pobre que la API y anotado**: compara con la hora local del navegador en vez de traducir
         * el borde del día del taller con `AT TIME ZONE`. El intervalo sigue siendo el mismo, pero en
         * otra zona el borde puede correrse.
         */
        if (filtros.desde) {
            const inicio = new Date(`${filtros.desde}T00:00:00`);
            resultado = resultado.filter((item) => new Date(item.fechaHora ?? 0) >= inicio);
        }

        if (filtros.hasta) {
            const limite = new Date(`${filtros.hasta}T00:00:00`);
            limite.setDate(limite.getDate() + 1);
            resultado = resultado.filter((item) => new Date(item.fechaHora ?? 0) < limite);
        }

        resultado.sort((a, b) => (b.fechaHora ?? '').localeCompare(a.fechaHora ?? ''));

        return demora(resultado);
    },

    async listarExistencias(productoId?: number) {
        return demora(
            CATALOGOS_DE_DIAGNOSTICOS.repuestos
                .filter((item) => !productoId || item.id === productoId)
                .map<ExistenciaDeProducto>((item) => ({
                    productoId: item.id,
                    producto: item.nombre,
                    codigoProducto: item.codigoInterno,
                    existenciaMinima: null,
                    bodegaId: BODEGA_UNICA.id,
                    bodega: BODEGA_UNICA.nombre,
                    existenciaActual: existencias[item.id] ?? 0,
                    bajoMinimo: (existencias[item.id] ?? 0) <= 0
                }))
        );
    },

    /**
     * Criterios 1, 3 y 4. **Las mismas reglas que `sp_MovimientosInventario_Insertar`**:
     *
     *   - cantidad `> 0`, con el literal del procedimiento;
     *   - el traslado **se rechaza** (§2.d);
     *   - el negativo **se rechaza siempre** —el mock no puede autorizar—;
     *   - existencia anterior y posterior **siempre** llenas.
     */
    async registrar(datos: MovimientoNuevo) {
        if (!(datos.cantidad > 0)) {
            throw new ErrorDeNegocio(MENSAJE_CANTIDAD_INVALIDA);
        }

        const tipo = TIPOS.find((item) => item.tipoMovimientoId === datos.tipoMovimientoId);

        if (!tipo) {
            throw new ErrorDeNegocio('El tipo de movimiento indicado no existe o está inactivo.');
        }

        if (tipo.signo === 0) {
            throw new ErrorDeNegocio(MENSAJE_USE_TRASLADO);
        }

        const producto = CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === datos.productoId);

        if (!producto) {
            throw new ErrorDeNegocio('El producto seleccionado no existe o está inactivo.');
        }

        const anterior = existencias[datos.productoId] ?? 0;
        const posterior = anterior + tipo.signo * datos.cantidad;

        if (posterior < 0) {
            throw new ErrorDeNegocio(MENSAJE_EXISTENCIA_NEGATIVA);
        }

        const nuevo: MovimientoDeInventario = {
            id: movimientos.reduce((maximo, item) => Math.max(maximo, item.id), 0) + 1,
            productoId: datos.productoId,
            producto: producto.nombre,
            codigoProducto: producto.codigoInterno,
            bodegaId: datos.bodegaId,
            bodega: BODEGA_UNICA.nombre,
            tipoMovimientoId: tipo.tipoMovimientoId,
            tipoMovimiento: tipo.nombre,
            signo: tipo.signo,
            cantidad: datos.cantidad,
            fechaHora: new Date().toISOString(),
            usuarioId: 0,
            usuario: null,
            documentoReferencia: datos.documentoReferencia?.trim() || null,
            existenciaAnterior: anterior,
            existenciaPosterior: posterior,
            observaciones: datos.observaciones?.trim() || null
        };

        existencias = { ...existencias, [datos.productoId]: posterior };
        movimientos = [...movimientos, nuevo];

        return demora(nuevo);
    },

    /**
     * Criterios 1 y 5 del #88. **Las mismas reglas que `sp_MovimientosInventario_RegistrarAjuste`**:
     * motivo obligatorio, cantidad distinta de cero, **el tipo lo elige el signo** y la cantidad se pasa
     * en positivo.
     *
     * **Más pobre que la API y anotado**: sin bitácora, así que el registro del criterio 4 no existe sin
     * API; y sin permisos, así que **nunca autoriza** pasarse de la existencia.
     */
    async registrarAjuste(datos: AjusteDeInventario) {
        if (!datos.motivo?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_MOTIVO_REQUERIDO);
        }

        if (!datos.cantidad) {
            throw new ErrorDeNegocio(MENSAJE_AJUSTE_CERO);
        }

        const tipoId = datos.cantidad > 0 ? 6 : 7;
        const anterior = existencias[datos.productoId] ?? 0;

        if (anterior - Math.abs(datos.cantidad) < 0 && datos.cantidad < 0) {
            throw new ErrorDeNegocio(MENSAJE_AJUSTE_SUPERA_EXISTENCIA);
        }

        return this.registrar({
            productoId: datos.productoId,
            bodegaId: datos.bodegaId,
            tipoMovimientoId: tipoId,
            /* En positivo: el signo ya está en el tipo elegido arriba. */
            cantidad: Math.abs(datos.cantidad),
            observaciones: datos.motivo.trim()
        });
    },

    /** Criterio 3 del #88: siempre una salida de tipo «producto dañado», con su motivo. */
    async registrarDanio(datos: BajaPorDanio) {
        if (!datos.motivo?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_MOTIVO_REQUERIDO);
        }

        if (!(datos.cantidad > 0)) {
            throw new ErrorDeNegocio(MENSAJE_CANTIDAD_INVALIDA);
        }

        const anterior = existencias[datos.productoId] ?? 0;

        if (anterior - datos.cantidad < 0) {
            throw new ErrorDeNegocio(MENSAJE_AJUSTE_SUPERA_EXISTENCIA);
        }

        return this.registrar({
            productoId: datos.productoId,
            bodegaId: datos.bodegaId,
            tipoMovimientoId: 8,
            cantidad: datos.cantidad,
            observaciones: datos.motivo.trim()
        });
    },

    /**
     * Criterios 1 a 5 del #89. **Las mismas reglas que `sp_MovimientosInventario_Trasladar`**: origen
     * distinto de destino, cantidad `> 0`, existencia suficiente **en el origen** y **sin autorización
     * que lo salte**.
     *
     * **Más pobre que la API y anotado**: el mock tiene **una sola bodega** y una existencia por producto,
     * así que el traslado no puede mover nada de verdad —no hay a dónde—. Se valida y se registran las dos
     * filas ligadas por su documento, que es lo que la pantalla necesita para no mentir; el efecto sobre
     * las existencias sólo se ve contra la base.
     */
    async registrarTraslado(datos: TrasladoEntreBodegas) {
        if (datos.bodegaOrigenId === datos.bodegaDestinoId) {
            throw new ErrorDeNegocio(MENSAJE_MISMA_BODEGA);
        }

        if (!(datos.cantidad > 0)) {
            throw new ErrorDeNegocio(MENSAJE_CANTIDAD_INVALIDA);
        }

        const disponible = existencias[datos.productoId] ?? 0;

        if (disponible < datos.cantidad) {
            throw new ErrorDeNegocio(MENSAJE_ORIGEN_SIN_EXISTENCIA);
        }

        const producto = CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === datos.productoId);

        if (!producto) {
            throw new ErrorDeNegocio('El producto seleccionado no existe o está inactivo.');
        }

        /* El documento que **liga el par** (§2.c): sin él las dos filas son indistinguibles. */
        const documento = `${PREFIJO_TRASLADO}${new Date().getFullYear()}-${String(movimientos.filter((item) => item.documentoReferencia?.startsWith(PREFIJO_TRASLADO)).length + 1).padStart(4, '0')}`;
        const ahora = new Date().toISOString();
        let siguienteId = movimientos.reduce((maximo, item) => Math.max(maximo, item.id), 0);

        const fila = (bodegaId: number, signo: number, anterior: number, etiqueta: string): MovimientoDeInventario => {
            siguienteId += 1;

            return {
                id: siguienteId,
                productoId: datos.productoId,
                producto: producto.nombre,
                codigoProducto: producto.codigoInterno,
                bodegaId,
                bodega: bodegaId === BODEGA_UNICA.id ? BODEGA_UNICA.nombre : `Bodega ${bodegaId}`,
                tipoMovimientoId: 9,
                tipoMovimiento: 'Traslado entre bodegas',
                signo,
                cantidad: datos.cantidad,
                fechaHora: ahora,
                usuarioId: 0,
                usuario: null,
                documentoReferencia: documento,
                existenciaAnterior: anterior,
                existenciaPosterior: anterior + signo * datos.cantidad,
                observaciones: `${etiqueta}${datos.observaciones ? `. ${datos.observaciones}` : ''}`
            };
        };

        const salida = fila(datos.bodegaOrigenId, -1, disponible, `Traslado a bodega ${datos.bodegaDestinoId}`);
        const entrada = fila(datos.bodegaDestinoId, 1, 0, `Traslado desde bodega ${datos.bodegaOrigenId}`);

        /* El origen baja; el destino no se puede reflejar porque el mock tiene una sola existencia. */
        existencias = { ...existencias, [datos.productoId]: disponible - datos.cantidad };
        movimientos = [...movimientos, salida, entrada];

        return demora([entrada, salida]);
    },

    /**
     * Las alertas de existencia mínima (#90, criterio 5).
     *
     * **Más pobre que la API y anotado**: el mock no tiene `Productos.ExistenciaMinima` —la semilla de
     * repuestos no la trae— así que **no puede generar la alerta**. Devuelve la lista vacía, que es lo
     * honesto: mejor ninguna alerta que una inventada.
     */
    /**
     * #91. El mock **no recalcula el bajo mínimo**: devuelve la lista vacía.
     *
     * Es más pobre que la API a propósito, nunca más permisivo — la regla del mock. Reproducir acá el
     * `<=` contra la suma entre bodegas sería una segunda implementación de la misma regla, y la que
     * manda es la del procedimiento.
     */
    async listarBajoMinimo() {
        return demora([] as ProductoBajoMinimo[]);
    },

    /**
     * #92. El mock devuelve un kardex **vacío y que cuadra**: más pobre que la API, nunca más
     * permisivo. Inventar un descuadre acá haría que la pantalla avisara de un problema que no existe.
     */
    async consultarKardex() {
        return demora({ total: 0, pagina: 1, tamanioPagina: 25, cuadre: [], movimientos: [] } as KardexDeProducto);
    },

    /**
     * #93. El mock **rechaza siempre**: más pobre que la API, nunca más permisivo.
     *
     * Dejar pasar la autorización acá sería justo lo contrario de la regla — el mock concedería una
     * excepción de seguridad que la API concede sólo con permiso y con motivo registrado.
     */
    async autorizarNegativo(_datos: AutorizacionDeNegativo) {
        await demora(null);
        throw new ErrorDeNegocio('La autorización de existencia negativa no está disponible sin conexión.');
    },

    async listarAlertas() {
        return demora([] as AlertaDeInventario[]);
    },

    async marcarAlertaLeida() {
        return demora([] as AlertaDeInventario[]);
    }
};
