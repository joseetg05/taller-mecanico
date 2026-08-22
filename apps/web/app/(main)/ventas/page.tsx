'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { Calendar } from 'primereact/calendar';
import { DataTable, DataTableFilterMeta, DataTablePageEvent } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Cliente, ConfiguracionDeVentas, DevolucionDeVenta, Empleado, EstadoDeVenta, FacturaDeVenta, FormaDePago, LineaDeVenta, LineaDeVentaNueva, MotivoDeAnulacion, Producto, Venta } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_ANULACION_REPONE,
    AVISO_CLIENTE_CONTADO,
    AVISO_MOTIVO_SOLO_BITACORA,
    CLAVE_ANULAR_VENTA,
    CONFIRMAR_ANULACION_VENTA,
    LARGO_MOTIVO_ANULACION_VENTA,
    MENSAJE_ANULACION_VENTA_FALLIDA,
    MENSAJE_MOTIVO_ANULACION_VENTA,
    AVISO_MOTIVO_DESDE_BITACORA,
    AVISO_PRECIOS_HISTORICOS,
    ETIQUETA_ANULADA,
    MENSAJE_SIN_MOTIVO,
    MENSAJE_VENTAS_FALLIDAS,
    MENSAJE_VENTA_ANULADA_OK,
    TITULO_DETALLE_VENTA,
    TITULO_ANULAR_VENTA,
    AVISO_DEVOLUCION_TOTAL,
    AVISO_SALDO_FACTURA,
    MENSAJE_DEVOLUCION_FALLIDA,
    MENSAJE_DEVOLUCION_REGISTRADA,
    MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO,
    MENSAJE_SIN_LINEAS_DEVOLVIBLES,
    TITULO_DEVOLUCION,
    AVISO_PDF_ES_OTRO_TIQUETE,
    AVISO_SALDO_INICIAL,
    CLAVE_FACTURAR,
    MENSAJE_COMPROBANTE_FALLIDO,
    MENSAJE_COMPROBANTE_GENERADO,
    TITULO_COMPROBANTE,
    esYaTieneComprobante,
    AVISO_VENTA_SIN_EXISTENCIA,
    CLAVE_APLICAR_DESCUENTO,
    CLAVE_AUTORIZAR_NEGATIVO,
    ETIQUETA_EXISTENCIA_DISPONIBLE,
    ETIQUETA_EXISTENCIA_RESTANTE,
    LARGO_MOTIVO,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_DESCUENTO_SUPERA_LINEA,
    MENSAJE_GUARDADO_FALLIDO,
    MENSAJE_MOTIVO_REQUERIDO,
    MENSAJE_SIN_LINEAS,
    MENSAJE_SIN_VENTAS,
    MENSAJE_SIN_VENTAS_FILTRADAS,
    MENSAJE_VENTA_REGISTRADA,
    TITULO_AUTORIZAR_NEGATIVO,
    TITULO_VENTAS,
    esDescuentoSobreLimite,
    esFaltaDeExistencia,
    severidadDeEstadoVenta
} from '../../../data/ventas';
import { ErrorDeNegocio, ErrorHttp, clientesService, empleadosService, comprasService, movimientosService, productosService, ventasService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const enMoneda = (valor: number): string => valor.toLocaleString('es-CR', { style: 'currency', currency: 'CRC', minimumFractionDigits: 2 });
const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

/** Para los filtros: el día del taller, que el procedimiento traduce con `AT TIME ZONE`. */
const soloFecha = (valor: Date | null): string | undefined => {
    if (!valor) {
        return undefined;
    }

    const mes = String(valor.getMonth() + 1).padStart(2, '0');
    const dia = String(valor.getDate()).padStart(2, '0');

    return `${valor.getFullYear()}-${mes}-${dia}`;
};

interface LineaEnEdicion extends LineaDeVentaNueva {
    nombre: string;
}

/**
 * Registro de ventas (#101).
 *
 * Tres cosas que no se ven y conviene saber:
 *
 * 1. **Sin cliente elegido la venta va al cliente genérico de contado.** `Ventas.ClienteID` es
 *    `NOT NULL`, así que «cliente cuando corresponda» se resuelve con una fila genérica y no con un
 *    nulo que la columna no admite.
 * 2. **El inventario lo mueve el procedimiento**, delegando en el único escritor. Acá no se descuenta
 *    nada.
 * 3. **Las dos autorizaciones salen de los permisos de la sesión**: vender sin existencia (#93) y
 *    pasar el límite de descuento. El cuerpo no trae ninguna bandera que las conceda.
 */
const VentasPage = () => {
    const toast = useRef<Toast>(null);
    const permisos = usePermisos('ventas');
    const puedeRegistrar = permisos.tiene('ventas/registrar');
    const puedeAutorizarNegativo = permisos.tiene(CLAVE_AUTORIZAR_NEGATIVO);
    const puedeAplicarDescuento = permisos.tiene(CLAVE_APLICAR_DESCUENTO);
    /* #102: clave propia. Emitir una factura no es lo mismo que registrar la venta. */
    const puedeFacturar = permisos.tiene(CLAVE_FACTURAR);
    /* #104: clave propia, ya sembrada y asignada a Administrador y Supervisor. */
    const puedeAnularVenta = permisos.tiene(CLAVE_ANULAR_VENTA);

    const [ventas, setVentas] = useState<Venta[]>([]);
    const [totalVentas, setTotalVentas] = useState(0);
    const [primeraFila, setPrimeraFila] = useState(0);
    const [estadosVenta, setEstadosVenta] = useState<EstadoDeVenta[]>([]);
    /* #105 — los filtros del criterio 2, resueltos **en el servidor**. */
    const [filtroCliente, setFiltroCliente] = useState<number | null>(null);
    const [filtroVendedor, setFiltroVendedor] = useState<number | null>(null);
    const [filtroEstado, setFiltroEstado] = useState<number | null>(null);
    const [filtroDesde, setFiltroDesde] = useState<Date | null>(null);
    const [filtroHasta, setFiltroHasta] = useState<Date | null>(null);
    const [fallo, setFallo] = useState(false);

    /* #105, criterios 3 y 4 — el detalle y el motivo de la anulación. */
    const [detalle, setDetalle] = useState<Venta | null>(null);
    const [detalleVisible, setDetalleVisible] = useState(false);
    const [motivoDelDetalle, setMotivoDelDetalle] = useState<MotivoDeAnulacion | null>(null);
    const [clientes, setClientes] = useState<Cliente[]>([]);
    const [empleados, setEmpleados] = useState<Empleado[]>([]);
    const [productos, setProductos] = useState<Producto[]>([]);
    const [formasDePago, setFormasDePago] = useState<FormaDePago[]>([]);
    const [configuracion, setConfiguracion] = useState<ConfiguracionDeVentas | null>(null);
    const [cargando, setCargando] = useState(true);
    const [busqueda, setBusqueda] = useState('');

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [clienteId, setClienteId] = useState<number | null>(null);
    const [vendedorId, setVendedorId] = useState<number | null>(null);
    const [cajeroId, setCajeroId] = useState<number | null>(null);
    const [formaPagoId, setFormaPagoId] = useState<number | null>(null);
    const [lineas, setLineas] = useState<LineaEnEdicion[]>([]);
    const [productoElegido, setProductoElegido] = useState<number | null>(null);
    const [cantidad, setCantidad] = useState<number | null>(null);
    const [precioUnitario, setPrecioUnitario] = useState<number | null>(null);
    const [descuentoLinea, setDescuentoLinea] = useState<number | null>(null);
    /** Criterio 2: la existencia del producto elegido, para mostrar la restante **antes** de agregar. */
    const [existencia, setExistencia] = useState<number | null>(null);
    const [errores, setErrores] = useState<Record<string, string>>({});
    const [guardando, setGuardando] = useState(false);

    /* #104 — la anulación. */
    const [anulacionVentaVisible, setAnulacionVentaVisible] = useState(false);
    const [ventaAAnular, setVentaAAnular] = useState<Venta | null>(null);
    const [motivoAnulacion, setMotivoAnulacion] = useState('');
    const [errorAnulacion, setErrorAnulacion] = useState<string | null>(null);
    const [anulandoVenta, setAnulandoVenta] = useState(false);

    /* #103 — la devolución. */
    const [devolucionVisible, setDevolucionVisible] = useState(false);
    const [ventaDevolucion, setVentaDevolucion] = useState<Venta | null>(null);
    const [devolucionesPrevias, setDevolucionesPrevias] = useState<DevolucionDeVenta[]>([]);
    const [lineaADevolver, setLineaADevolver] = useState<number | null>(null);
    const [motivoDevolucion, setMotivoDevolucion] = useState('');
    const [errorDevolucion, setErrorDevolucion] = useState<string | null>(null);
    const [devolviendo, setDevolviendo] = useState(false);

    /* #102 — el comprobante generado, o el que ya existía. */
    const [comprobante, setComprobante] = useState<FacturaDeVenta | null>(null);
    const [comprobanteVisible, setComprobanteVisible] = useState(false);

    /*
     * El diálogo de autorización de existencia negativa. **`Dialog` y no `confirmDialog`**: el motivo
     * es un campo obligatorio y `confirmDialog` no puede hospedar uno (§11.4). Es el molde del #93.
     */
    const [autorizacionVisible, setAutorizacionVisible] = useState(false);
    const [motivo, setMotivo] = useState('');
    const [errorMotivo, setErrorMotivo] = useState<string | null>(null);

    const filtros = useMemo<DataTableFilterMeta>(
        () => ({ global: { value: busqueda, matchMode: FilterMatchMode.CONTAINS } }),
        [busqueda]
    );

    const TAMANIO_PAGINA = 10;

    const filtrosLista = useMemo(
        () => ({
            clienteId: filtroCliente ?? undefined,
            vendedorId: filtroVendedor ?? undefined,
            estadoVentaId: filtroEstado ?? undefined,
            desde: soloFecha(filtroDesde),
            hasta: soloFecha(filtroHasta)
        }),
        [filtroCliente, filtroVendedor, filtroEstado, filtroDesde, filtroHasta]
    );

    const cargarPagina = useCallback(
        async (primera: number) => {
            setCargando(true);
            setFallo(false);

            try {
                const pagina = await ventasService.listar({
                    ...filtrosLista,
                    pagina: Math.floor(primera / TAMANIO_PAGINA) + 1,
                    tamanioPagina: TAMANIO_PAGINA
                });

                setVentas(pagina.ventas);
                setTotalVentas(pagina.total);
            } catch {
                setVentas([]);
                setTotalVentas(0);
                setFallo(true);
            } finally {
                setCargando(false);
            }
        },
        [filtrosLista]
    );

    /* Al cambiar un filtro se vuelve a la primera página: la página 3 de otro filtro no existe. */
    useEffect(() => {
        setPrimeraFila(0);
        void cargarPagina(0);
    }, [cargarPagina]);

    const cargar = useCallback(async () => {
        await cargarPagina(primeraFila);
    }, [cargarPagina, primeraFila]);

    /**
     * #105, criterios 3 y 4 — el detalle, con el **motivo de la anulación** si la venta está anulada.
     *
     * El motivo sale de la bitácora: `Ventas` no tiene columna para él (#104 §2.b).
     */
    const abrirDetalleVenta = async (venta: Venta) => {
        setDetalle(venta);
        setMotivoDelDetalle(null);
        setDetalleVisible(true);

        if (venta.estaAnulada) {
            setMotivoDelDetalle(await ventasService.obtenerMotivoAnulacion(venta.id).catch(() => null));
        }
    };

    useEffect(() => {
        void (async () => {
            try {
                const [listaClientes, listaEmpleados, listaProductos, listaFormas, config, listaEstados] = await Promise.all([
                    clientesService.listar(),
                    empleadosService.listar(),
                    productosService.listar(),
                    /* El catálogo lo estrenó el #97 y **se reusa**: dos grafías partirían los reportes. */
                    comprasService.listarFormasDePago(),
                    ventasService.obtenerConfiguracion(),
                    /* Los ids **vienen del servidor** (§11.5). */
                    ventasService.listarEstados()
                ]);

                setClientes(listaClientes);
                setEmpleados(listaEmpleados);
                setProductos(listaProductos);
                setFormasDePago(listaFormas);
                setConfiguracion(config);
                setEstadosVenta(listaEstados);
            } catch {
                toast.current?.show({ severity: 'error', summary: MENSAJE_CARGA_FALLIDA, life: 5000 });
            }
        })();
    }, []);

    /**
     * Criterio 2 — la existencia disponible del producto elegido.
     *
     * Se pide al elegir, para poder mostrar **la restante** antes de que la línea se agregue. La
     * validación de verdad la hace el procedimiento; esto evita que el usuario arme la venta entera
     * para que se la rechacen al final.
     */
    const consultarExistencia = useCallback(async (idProducto: number) => {
        setExistencia(null);

        try {
            const filas = await movimientosService.listarExistencias(idProducto);

            setExistencia(filas.reduce((suma, fila) => suma + fila.existenciaActual, 0));
        } catch {
            /* Sin el dato la línea se puede agregar igual: quien decide es el procedimiento. */
        }
    }, []);

    /** Lo que quedaría si se agrega esta línea, contando lo ya puesto en el carrito. */
    const existenciaRestante = useMemo(() => {
        if (existencia === null || !productoElegido) {
            return null;
        }

        const yaEnElCarrito = lineas.filter((linea) => linea.productoId === productoElegido).reduce((suma, linea) => suma + linea.cantidad, 0);

        return existencia - yaEnElCarrito - (cantidad ?? 0);
    }, [existencia, productoElegido, lineas, cantidad]);

    const previsualizacion = useMemo(() => {
        const subtotal = lineas.reduce((suma, linea) => suma + linea.cantidad * linea.precioUnitario, 0);
        const descuentos = lineas.reduce((suma, linea) => suma + (linea.descuentos ?? 0), 0);
        const porcentaje = configuracion?.porcentajeImpuestoDefault ?? 0;
        /* El descuento **antes** del impuesto, con la misma fórmula del procedimiento. */
        const impuestos = Math.round((subtotal - descuentos) * (porcentaje / 100) * 100) / 100;

        return {
            subtotal,
            descuentos,
            impuestos,
            total: subtotal - descuentos + impuestos,
            porcentajeDescuento: subtotal === 0 ? 0 : (descuentos * 100) / subtotal
        };
    }, [lineas, configuracion]);

    /** §2.d: el límite viene del servidor. Con `0` no hay límite configurado y no se avisa nada. */
    const superaLimite = useMemo(
        () => Boolean(configuracion && configuracion.limiteDescuentos > 0 && previsualizacion.porcentajeDescuento > configuracion.limiteDescuentos),
        [configuracion, previsualizacion]
    );

    const limpiar = () => {
        setClienteId(configuracion?.clienteContadoId ?? null);
        setVendedorId(null);
        setCajeroId(null);
        setFormaPagoId(null);
        setLineas([]);
        setProductoElegido(null);
        setCantidad(null);
        setPrecioUnitario(null);
        setDescuentoLinea(null);
        setExistencia(null);
        setErrores({});
        setMotivo('');
    };

    const agregarLinea = () => {
        if (!productoElegido || !cantidad || precioUnitario === null) {
            return;
        }

        if ((descuentoLinea ?? 0) > cantidad * precioUnitario) {
            setErrores({ descuentoLinea: MENSAJE_DESCUENTO_SUPERA_LINEA });
            return;
        }

        const producto = productos.find((candidato) => candidato.id === productoElegido);

        setLineas((previas) => [
            ...previas,
            { productoId: productoElegido, cantidad, precioUnitario, descuentos: descuentoLinea ?? 0, nombre: producto?.nombre ?? '' }
        ]);
        setProductoElegido(null);
        setCantidad(null);
        setPrecioUnitario(null);
        setDescuentoLinea(null);
        setExistencia(null);
        setErrores({});
    };

    const registrar = async (motivoAutorizacion?: string) => {
        const nuevos: Record<string, string> = {};

        if (lineas.length === 0) {
            nuevos.lineas = MENSAJE_SIN_LINEAS;
        }

        if (!vendedorId) {
            nuevos.vendedor = 'Elegí el vendedor.';
        }

        if (!formaPagoId) {
            nuevos.formaPago = 'Elegí la forma de pago.';
        }

        if (Object.keys(nuevos).length > 0) {
            setErrores(nuevos);
            return;
        }

        setGuardando(true);

        try {
            const registrada = await ventasService.crear({
                lineas: lineas.map(({ productoId, cantidad: unidades, precioUnitario: precio, descuentos }) => ({
                    productoId,
                    cantidad: unidades,
                    precioUnitario: precio,
                    descuentos
                })),
                empleadoVendedorId: vendedorId as number,
                formaPagoId: formaPagoId as number,
                /* Sin cliente elegido va el genérico: lo resuelve el procedimiento si llega nulo. */
                clienteId: clienteId ?? undefined,
                empleadoCajeroId: cajeroId ?? undefined,
                motivoAutorizacion
            });

            /* Criterio 5, literal exacto, con el consecutivo que generó la base. */
            toast.current?.show({ severity: 'success', summary: MENSAJE_VENTA_REGISTRADA, detail: registrada.codigo, life: 6000 });
            setAutorizacionVisible(false);
            setDialogoVisible(false);
            limpiar();
            await cargar();
        } catch (excepcion) {
            const detalle = detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO);

            /*
             * Criterio 3 — **los dos rechazos que la pantalla puede resolver.**
             *
             * Con `inventario/autorizar-negativo` el usuario nunca ve «existencia insuficiente»: recibe
             * «falta el motivo», porque la API ya le pasó la autorización. Reconocer sólo el primer
             * mensaje dejaría al supervisor sin el diálogo — es el defecto que apareció en el #93.
             */
            if (esFaltaDeExistencia(detalle) && puedeAutorizarNegativo) {
                setErrorMotivo(null);
                setAutorizacionVisible(true);
            } else if (esDescuentoSobreLimite(detalle) && !puedeAplicarDescuento) {
                toast.current?.show({
                    severity: 'error',
                    summary: detalle,
                    detail: `Límite configurado: ${configuracion?.limiteDescuentos ?? 0}%. Pedí autorización a un supervisor.`,
                    life: 10000
                });
            } else {
                toast.current?.show({ severity: 'error', summary: MENSAJE_GUARDADO_FALLIDO, detail: detalle, life: 8000 });
            }
        } finally {
            setGuardando(false);
        }
    };

    const confirmarAutorizacion = async () => {
        const texto = motivo.trim();

        if (!texto) {
            setErrorMotivo(MENSAJE_MOTIVO_REQUERIDO);
            return;
        }

        await registrar(texto);
    };

    /**
     * #102 — genera el comprobante, o **ofrece abrir el que ya existe**.
     *
     * El 409 del criterio 3 llega sin la factura adentro: el filtro de excepciones del proyecto da una
     * forma única a todos los errores y descarta los campos extra. Por eso, cuando el rechazo es «ya
     * tiene comprobante», la pantalla lo **pide con un `GET`** y lo abre — que es lo que el criterio
     * llama «ofrecer abrirlo».
     */
    const generarComprobante = async (venta: Venta) => {
        try {
            const factura = await ventasService.generarComprobante(venta.id);

            setComprobante(factura);
            setComprobanteVisible(true);
            toast.current?.show({ severity: 'success', summary: MENSAJE_COMPROBANTE_GENERADO, detail: factura.codigo, life: 6000 });
        } catch (excepcion) {
            const detalle = detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO);

            if (esYaTieneComprobante(detalle)) {
                const existente = await ventasService.obtenerComprobante(venta.id).catch(() => null);

                if (existente) {
                    setComprobante(existente);
                    setComprobanteVisible(true);
                }

                toast.current?.show({ severity: 'warn', summary: detalle, detail: existente ? `Se abrió ${existente.codigo}.` : undefined, life: 8000 });
                return;
            }

            toast.current?.show({ severity: 'error', summary: MENSAJE_COMPROBANTE_FALLIDO, detail: detalle, life: 8000 });
        }
    };

    /**
     * #103 — abre la devolución con **las líneas que todavía se pueden devolver**.
     *
     * La tabla no impide devolver dos veces la misma línea —la `PK` es propia—, así que la pantalla no
     * las ofrece y el procedimiento además lo valida con candado.
     */
    const abrirDevolucion = async (venta: Venta) => {
        setVentaDevolucion(venta);
        setLineaADevolver(null);
        setMotivoDevolucion('');
        setErrorDevolucion(null);

        try {
            setDevolucionesPrevias(await ventasService.listarDevoluciones(venta.id));
        } catch {
            setDevolucionesPrevias([]);
        }

        setDevolucionVisible(true);
    };

    const registrarDevolucion = async () => {
        const texto = motivoDevolucion.trim();

        if (!texto) {
            setErrorDevolucion(MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO);
            return;
        }

        if (!lineaADevolver || !ventaDevolucion) {
            setErrorDevolucion('Elegí la línea que se devuelve.');
            return;
        }

        setDevolviendo(true);

        try {
            /* **Sin `cantidad`**: se devuelve la línea completa (§2.a). */
            await ventasService.registrarDevolucion(ventaDevolucion.id, { detalleVentaId: lineaADevolver, motivo: texto });

            toast.current?.show({ severity: 'success', summary: MENSAJE_DEVOLUCION_REGISTRADA, life: 5000 });
            setDevolucionVisible(false);
            await cargar();
        } catch (excepcion) {
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_DEVOLUCION_FALLIDA,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 9000
            });
        } finally {
            setDevolviendo(false);
        }
    };

    /** Las líneas que todavía no se devolvieron. */
    const lineasDevolvibles = useMemo(
        () =>
            (ventaDevolucion?.lineas ?? [])
                .filter((linea) => !devolucionesPrevias.some((previa) => previa.detalleVentaId === linea.id))
                .map((linea) => ({ label: `${linea.producto} — ${linea.cantidad} x ${enMoneda(linea.precioUnitario)}`, value: linea.id })),
        [ventaDevolucion, devolucionesPrevias]
    );

    /**
     * #104 — anula la venta.
     *
     * `Dialog` y no `confirmDialog`: el criterio 2 pide confirmación **y** motivo, y `confirmDialog`
     * no valida campos (§11.4).
     */
    const anularVenta = async () => {
        const texto = motivoAnulacion.trim();

        if (!texto) {
            setErrorAnulacion(MENSAJE_MOTIVO_ANULACION_VENTA);
            return;
        }

        if (!ventaAAnular) {
            return;
        }

        setAnulandoVenta(true);

        try {
            await ventasService.anular(ventaAAnular.id, texto);
            toast.current?.show({ severity: 'success', summary: MENSAJE_VENTA_ANULADA_OK, detail: ventaAAnular.codigo, life: 6000 });
            setAnulacionVentaVisible(false);
            await cargar();
        } catch (excepcion) {
            /* El diálogo **no se cierra**: los dos rechazos propios explican qué hacer en su lugar. */
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_ANULACION_VENTA_FALLIDA,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 10000
            });
        } finally {
            setAnulandoVenta(false);
        }
    };

    const cabecera = (
        <div className="flex flex-wrap align-items-center justify-content-between gap-2">
            <h5 className="m-0">{TITULO_VENTAS}</h5>
            <div className="flex gap-2">
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={busqueda} onChange={(evento) => setBusqueda(evento.target.value)} placeholder="Buscar venta" />
                </span>
                {puedeRegistrar && (
                    <Button
                        label="Nueva venta"
                        icon="pi pi-plus"
                        onClick={() => {
                            limpiar();
                            setDialogoVisible(true);
                        }}
                    />
                )}
            </div>
        </div>
    );

    return (
        <div className="grid">
            <Toast ref={toast} />
            <div className="col-12">
                <div className="card">
                    {/* Criterio 5: el literal exacto **y** el botón de reintentar. */}
                    {fallo && (
                        <div className="flex align-items-center gap-3 mb-3">
                            <Message severity="error" text={MENSAJE_VENTAS_FALLIDAS} />
                            <Button label="Reintentar" icon="pi pi-refresh" outlined onClick={() => void cargarPagina(primeraFila)} loading={cargando} />
                        </div>
                    )}

                    {/* Criterio 2 — los filtros se resuelven **en el servidor**, no sobre la página. */}
                    <div className="formgrid grid align-items-end mb-3">
                        <div className="field col-12 md:col-3">
                            <label htmlFor="filtroCliente">Cliente</label>
                            <Dropdown inputId="filtroCliente" value={filtroCliente} options={clientes} optionLabel="nombre" optionValue="id" filter showClear placeholder="Todos" onChange={(evento) => setFiltroCliente(evento.value ?? null)} className="w-full" />
                        </div>
                        <div className="field col-12 md:col-3">
                            <label htmlFor="filtroVendedor">Vendedor</label>
                            <Dropdown inputId="filtroVendedor" value={filtroVendedor} options={empleados} optionLabel="nombre" optionValue="id" filter showClear placeholder="Todos" onChange={(evento) => setFiltroVendedor(evento.value ?? null)} className="w-full" />
                        </div>
                        <div className="field col-12 md:col-2">
                            <label htmlFor="filtroEstadoVenta">Estado</label>
                            <Dropdown inputId="filtroEstadoVenta" value={filtroEstado} options={estadosVenta} optionLabel="nombre" optionValue="estadoVentaId" showClear placeholder="Todos" onChange={(evento) => setFiltroEstado(evento.value ?? null)} className="w-full" />
                        </div>
                        <div className="field col-12 md:col-2">
                            <label htmlFor="filtroDesdeVenta">Desde</label>
                            <Calendar inputId="filtroDesdeVenta" value={filtroDesde} onChange={(evento) => setFiltroDesde((evento.value as Date) ?? null)} dateFormat="yy-mm-dd" showIcon showButtonBar className="w-full" />
                        </div>
                        <div className="field col-12 md:col-2">
                            <label htmlFor="filtroHastaVenta">Hasta</label>
                            <Calendar inputId="filtroHastaVenta" value={filtroHasta} onChange={(evento) => setFiltroHasta((evento.value as Date) ?? null)} dateFormat="yy-mm-dd" showIcon showButtonBar className="w-full" />
                        </div>
                    </div>

                    <DataTable
                        value={ventas}
                        loading={cargando}
                        dataKey="id"
                        header={cabecera}
                        filters={filtros}
                        globalFilterFields={['codigo', 'cliente', 'vendedor', 'estado']}
                        emptyMessage={busqueda ? MENSAJE_SIN_VENTAS_FILTRADAS : MENSAJE_SIN_VENTAS}
                        /* Paginación **del servidor**: es la tabla que más rápido crece. */
                        lazy
                        paginator
                        first={primeraFila}
                        rows={TAMANIO_PAGINA}
                        totalRecords={totalVentas}
                        onPage={(evento: DataTablePageEvent) => {
                            setPrimeraFila(evento.first);
                            void cargarPagina(evento.first);
                        }}
                        /* Criterio 4 — la venta anulada **se ve distinta**, no sólo por su etiqueta. */
                        rowClassName={(fila: Venta) => (fila.estaAnulada ? 'surface-200 text-500' : '')}
                        responsiveLayout="scroll"
                    >
                        <Column field="codigo" header="Número" sortable style={{ minWidth: '10rem' }} />
                        <Column field="cliente" header="Cliente" sortable style={{ minWidth: '13rem' }} />
                        <Column field="vendedor" header="Vendedor" body={(fila: Venta) => fila.vendedor ?? '—'} style={{ minWidth: '11rem' }} />
                        <Column header="Fecha" body={(fila: Venta) => enFechaHora(fila.fechaHora)} sortable sortField="fechaHora" style={{ minWidth: '12rem' }} />
                        <Column header="Descuentos" body={(fila: Venta) => enMoneda(fila.descuentos)} style={{ minWidth: '9rem' }} />
                        <Column header="Total" body={(fila: Venta) => <strong>{enMoneda(fila.total)}</strong>} style={{ minWidth: '10rem' }} />
                        <Column field="formaPago" header="Forma de pago" body={(fila: Venta) => fila.formaPago ?? '—'} style={{ minWidth: '10rem' }} />
                        <Column
                            field="estado"
                            header="Estado"
                            sortable
                            style={{ minWidth: '9rem' }}
                            body={(fila: Venta) => <Tag severity={severidadDeEstadoVenta(fila.estado)} value={fila.estado ?? '—'} />}
                        />
                        <Column
                            header="Acciones"
                            style={{ minWidth: '18rem' }}
                            /* Criterio 1: sólo desde una venta **confirmada**. La API rechaza igual. */
                            body={(fila: Venta) =>
                                <div className="flex gap-2">
                                    {puedeFacturar && fila.estado === 'Confirmada' && (
                                        <Button icon="pi pi-file" label="Comprobante" size="small" outlined onClick={() => void generarComprobante(fila)} />
                                    )}
                                    {/* Criterio 3 del #105: el detalle con los precios de la venta. */}
                                    <Button icon="pi pi-eye" size="small" rounded outlined severity="secondary" onClick={() => void abrirDetalleVenta(fila)} tooltip="Detalle" />
                                    {/* Criterio 4 del #103: no sobre una venta anulada. */}
                                    {puedeRegistrar && fila.estado === 'Confirmada' && (
                                        <Button icon="pi pi-replay" size="small" rounded outlined severity="secondary" onClick={() => void abrirDevolucion(fila)} tooltip="Devolución" />
                                    )}
                                    {/*
                                     * Criterio 1 del #104: **el botón sólo con el permiso**. La API
                                     * rechaza igual con 403; esconderlo es comodidad, no seguridad.
                                     */}
                                    {puedeAnularVenta && fila.estado === 'Confirmada' && (
                                        <Button
                                            icon="pi pi-ban"
                                            size="small"
                                            rounded
                                            outlined
                                            severity="danger"
                                            onClick={() => {
                                                setVentaAAnular(fila);
                                                setMotivoAnulacion('');
                                                setErrorAnulacion(null);
                                                setAnulacionVentaVisible(true);
                                            }}
                                            tooltip="Anular"
                                        />
                                    )}
                                </div>
                            }
                        />
                    </DataTable>
                </div>
            </div>

            <Dialog
                header="Nueva venta"
                visible={dialogoVisible}
                style={{ width: '60rem' }}
                modal
                onHide={() => setDialogoVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setDialogoVisible(false)} disabled={guardando} />
                        <Button label="Registrar" icon="pi pi-check" onClick={() => void registrar()} loading={guardando} />
                    </>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-4">
                        <label htmlFor="cliente">Cliente</label>
                        <Dropdown
                            inputId="cliente"
                            value={clienteId}
                            options={clientes}
                            optionLabel="nombre"
                            optionValue="id"
                            filter
                            showClear
                            placeholder="Cliente de contado"
                            onChange={(evento) => setClienteId(evento.value ?? null)}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="vendedor">
                            Vendedor <span className="text-red-500">*</span>
                        </label>
                        <Dropdown
                            inputId="vendedor"
                            value={vendedorId}
                            options={empleados}
                            optionLabel="nombre"
                            optionValue="id"
                            filter
                            placeholder="Elegí el vendedor"
                            onChange={(evento) => setVendedorId(evento.value ?? null)}
                            className={`w-full ${errores.vendedor ? 'p-invalid' : ''}`}
                        />
                        {errores.vendedor && <small className="p-error">{errores.vendedor}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="cajero">Cajero</label>
                        <Dropdown
                            inputId="cajero"
                            value={cajeroId}
                            options={empleados}
                            optionLabel="nombre"
                            optionValue="id"
                            filter
                            showClear
                            placeholder="Opcional"
                            onChange={(evento) => setCajeroId(evento.value ?? null)}
                            className="w-full"
                        />
                    </div>

                    <div className="col-12">
                        <Message severity="info" className="w-full justify-content-start mb-2" text={AVISO_CLIENTE_CONTADO} />
                    </div>

                    {/* ---- Las líneas ---- */}
                    <div className="col-12">
                        <h6 className="mt-2 mb-2">Productos</h6>
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="producto">Producto</label>
                        <Dropdown
                            inputId="producto"
                            value={productoElegido}
                            options={productos}
                            optionLabel="nombre"
                            optionValue="id"
                            filter
                            showClear
                            placeholder="Elegí un producto"
                            onChange={(evento) => {
                                setProductoElegido(evento.value ?? null);

                                const elegido = productos.find((candidato) => candidato.id === evento.value);

                                /* El precio de venta del catálogo como punto de partida; se puede cambiar. */
                                setPrecioUnitario(elegido?.precioVenta ?? null);

                                if (evento.value) {
                                    void consultarExistencia(evento.value);
                                }
                            }}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-2">
                        <label htmlFor="cantidad">Cantidad</label>
                        {/* §11.2: `InputNumber` confirma al perder el foco; `onValueChange` es el evento. */}
                        <InputNumber inputId="cantidad" value={cantidad} onValueChange={(evento) => setCantidad(evento.value ?? null)} min={0} className="w-full" />
                    </div>

                    <div className="field col-12 md:col-2">
                        <label htmlFor="precio">Precio</label>
                        <InputNumber
                            inputId="precio"
                            value={precioUnitario}
                            onValueChange={(evento) => setPrecioUnitario(evento.value ?? null)}
                            mode="currency"
                            currency="CRC"
                            locale="es-CR"
                            min={0}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-2">
                        <label htmlFor="descuento">Descuento</label>
                        <InputNumber
                            inputId="descuento"
                            value={descuentoLinea}
                            onValueChange={(evento) => setDescuentoLinea(evento.value ?? null)}
                            mode="currency"
                            currency="CRC"
                            locale="es-CR"
                            min={0}
                            className={`w-full ${errores.descuentoLinea ? 'p-invalid' : ''}`}
                        />
                    </div>

                    <div className="field col-12 md:col-2 flex align-items-end">
                        <Button label="Agregar" icon="pi pi-plus" outlined onClick={agregarLinea} disabled={!productoElegido || !cantidad || precioUnitario === null} className="w-full" />
                    </div>

                    {errores.descuentoLinea && (
                        <div className="col-12">
                            <small className="p-error">{errores.descuentoLinea}</small>
                        </div>
                    )}

                    {/*
                     * Criterio 2 — **la existencia disponible y la restante**, antes de agregar la
                     * línea. Si quedara negativa se avisa acá, aunque quien decide es el procedimiento.
                     */}
                    {productoElegido !== null && existencia !== null && (
                        <div className="col-12">
                            <Message
                                severity={existenciaRestante !== null && existenciaRestante < 0 ? 'warn' : 'info'}
                                className="w-full justify-content-start mb-2"
                                text={`${ETIQUETA_EXISTENCIA_DISPONIBLE}: ${existencia}${
                                    existenciaRestante !== null ? ` · ${ETIQUETA_EXISTENCIA_RESTANTE} ${existenciaRestante}` : ''
                                }`}
                            />
                        </div>
                    )}

                    <div className="col-12">
                        <DataTable value={lineas} dataKey="productoId" emptyMessage={MENSAJE_SIN_LINEAS}>
                            <Column field="nombre" header="Producto" />
                            <Column field="cantidad" header="Cantidad" />
                            <Column header="Precio" body={(fila: LineaEnEdicion) => enMoneda(fila.precioUnitario)} />
                            <Column header="Descuento" body={(fila: LineaEnEdicion) => enMoneda(fila.descuentos ?? 0)} />
                            <Column header="Importe" body={(fila: LineaEnEdicion) => enMoneda(fila.cantidad * fila.precioUnitario - (fila.descuentos ?? 0))} />
                            <Column
                                header=""
                                body={(_fila: LineaEnEdicion, opciones) => (
                                    <Button icon="pi pi-trash" rounded text severity="danger" onClick={() => setLineas((previas) => previas.filter((__, indice) => indice !== opciones.rowIndex))} />
                                )}
                            />
                        </DataTable>
                        {errores.lineas && <small className="p-error">{errores.lineas}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="formaPago">
                            Forma de pago <span className="text-red-500">*</span>
                        </label>
                        {/* Los ids **vienen del servidor** (§11.5). */}
                        <Dropdown
                            inputId="formaPago"
                            value={formaPagoId}
                            options={formasDePago}
                            optionLabel="nombre"
                            optionValue="formaPagoId"
                            placeholder="Elegí una forma"
                            onChange={(evento) => setFormaPagoId(evento.value ?? null)}
                            className={`w-full ${errores.formaPago ? 'p-invalid' : ''}`}
                        />
                        {errores.formaPago && <small className="p-error">{errores.formaPago}</small>}
                    </div>

                    <div className="col-12 md:col-8">
                        <div className="surface-100 border-round p-3">
                            <div className="flex justify-content-between">
                                <span>Subtotal</span>
                                <span>{enMoneda(previsualizacion.subtotal)}</span>
                            </div>
                            <div className="flex justify-content-between">
                                <span>Descuentos</span>
                                <span>-{enMoneda(previsualizacion.descuentos)}</span>
                            </div>
                            <div className="flex justify-content-between">
                                <span>Impuestos ({configuracion?.porcentajeImpuestoDefault ?? 0}%)</span>
                                <span>{enMoneda(previsualizacion.impuestos)}</span>
                            </div>
                            <div className="flex justify-content-between font-bold mt-2 pt-2 border-top-1 surface-border">
                                <span>Total</span>
                                <span>{enMoneda(previsualizacion.total)}</span>
                            </div>
                        </div>
                    </div>

                    {/*
                     * §2.d — el aviso del límite, con el porcentaje **del servidor**. Se muestra al
                     * armar la venta y no al recibir el rechazo: rehacer el carrito cuesta más que leer.
                     */}
                    {superaLimite && (
                        <div className="col-12">
                            <Message
                                severity={puedeAplicarDescuento ? 'warn' : 'error'}
                                className="w-full justify-content-start"
                                text={
                                    puedeAplicarDescuento
                                        ? `El descuento es ${previsualizacion.porcentajeDescuento.toFixed(2)}% y el límite es ${configuracion?.limiteDescuentos}%. Tu usuario puede autorizarlo.`
                                        : `El descuento es ${previsualizacion.porcentajeDescuento.toFixed(2)}% y supera el límite de ${configuracion?.limiteDescuentos}%. Requiere autorización de un supervisor.`
                                }
                            />
                        </div>
                    )}
                </div>
            </Dialog>

            {/*
              * #105, criterios 3 y 4 — el detalle.
              *
              * Los precios son **los de la venta**, no los del catálogo de hoy: salen de
              * `DetallesVentas`. Y si está anulada, se muestra el motivo leído de la bitácora.
              */}
            <Dialog header={TITULO_DETALLE_VENTA} visible={detalleVisible} style={{ width: '48rem' }} modal onHide={() => setDetalleVisible(false)}>
                {detalle && (
                    <div className="grid">
                        <div className="col-12 md:col-6">
                            <div className="text-500 text-sm">Venta</div>
                            <div className="text-xl font-bold">{detalle.codigo}</div>
                            <div className="mt-2">{detalle.cliente}</div>
                            <div className="text-500">Vendedor: {detalle.vendedor ?? '—'}</div>
                            <div className="text-500">{enFechaHora(detalle.fechaHora)}</div>
                            <Tag className="mt-2" severity={severidadDeEstadoVenta(detalle.estado)} value={detalle.estado ?? '—'} />
                        </div>

                        <div className="col-12 md:col-6">
                            <div className="surface-100 border-round p-3">
                                <div className="flex justify-content-between">
                                    <span>Subtotal</span>
                                    <span>{enMoneda(detalle.subtotal)}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span>Descuentos</span>
                                    <span>-{enMoneda(detalle.descuentos)}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span>Impuestos</span>
                                    <span>{enMoneda(detalle.impuestos)}</span>
                                </div>
                                <div className="flex justify-content-between font-bold mt-2 pt-2 border-top-1 surface-border">
                                    <span>Total</span>
                                    <span>{enMoneda(detalle.total)}</span>
                                </div>
                                <div className="flex justify-content-between mt-1">
                                    <span>Forma de pago</span>
                                    <span>{detalle.formaPago ?? '—'}</span>
                                </div>
                            </div>
                        </div>

                        {/* Criterio 4 — la venta anulada, con su motivo. */}
                        {detalle.estaAnulada && (
                            <div className="col-12">
                                <Message
                                    severity="error"
                                    className="w-full justify-content-start"
                                    content={
                                        <div>
                                            <div className="font-bold mb-1">{ETIQUETA_ANULADA}</div>
                                            <div>{motivoDelDetalle?.motivo ?? MENSAJE_SIN_MOTIVO}</div>
                                            {motivoDelDetalle && (
                                                <div className="text-sm mt-1">
                                                    {motivoDelDetalle.usuario ?? '—'} · {enFechaHora(motivoDelDetalle.fechaHora)}
                                                </div>
                                            )}
                                        </div>
                                    }
                                />
                            </div>
                        )}

                        <div className="col-12">
                            <DataTable value={detalle.lineas} dataKey="id" responsiveLayout="scroll">
                                <Column field="codigoInterno" header="Código" />
                                <Column field="producto" header="Producto" />
                                <Column field="cantidad" header="Cantidad" />
                                <Column header="Precio aplicado" body={(fila: LineaDeVenta) => enMoneda(fila.precioUnitario)} />
                                <Column header="Descuento" body={(fila: LineaDeVenta) => enMoneda(fila.descuentos)} />
                                <Column header="Importe" body={(fila: LineaDeVenta) => enMoneda(fila.importe)} />
                            </DataTable>
                        </div>

                        <div className="col-12">
                            <Message severity="info" className="w-full justify-content-start mb-2" text={AVISO_PRECIOS_HISTORICOS} />
                            {detalle.estaAnulada && <Message severity="info" className="w-full justify-content-start" text={AVISO_MOTIVO_DESDE_BITACORA} />}
                        </div>
                    </div>
                )}
            </Dialog>

            {/* #104 — la anulación. `Dialog`, porque el motivo es obligatorio (§11.4). */}
            <Dialog
                header={TITULO_ANULAR_VENTA}
                visible={anulacionVentaVisible}
                style={{ width: '34rem' }}
                modal
                onHide={() => setAnulacionVentaVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setAnulacionVentaVisible(false)} disabled={anulandoVenta} />
                        <Button label="Anular" icon="pi pi-ban" severity="danger" onClick={() => void anularVenta()} loading={anulandoVenta} />
                    </>
                }
            >
                <div className="grid formgrid">
                    <div className="col-12">
                        <p className="mt-0 font-medium">{CONFIRMAR_ANULACION_VENTA}</p>
                        <div className="text-500 mb-2">{ventaAAnular?.codigo ?? ''}</div>
                    </div>

                    <div className="field col-12">
                        <label htmlFor="motivoAnulacionVenta">
                            Motivo <span className="text-red-500">*</span>
                        </label>
                        <InputTextarea
                            id="motivoAnulacionVenta"
                            value={motivoAnulacion}
                            onChange={(evento) => {
                                setMotivoAnulacion(evento.target.value);
                                setErrorAnulacion(null);
                            }}
                            rows={3}
                            maxLength={LARGO_MOTIVO_ANULACION_VENTA}
                            className={`w-full ${errorAnulacion ? 'p-invalid' : ''}`}
                            autoResize
                        />
                        {errorAnulacion && <small className="p-error">{errorAnulacion}</small>}
                    </div>

                    <div className="col-12">
                        <Message severity="warn" className="w-full justify-content-start mb-2" text={AVISO_ANULACION_REPONE} />
                        <Message severity="info" className="w-full justify-content-start" text={AVISO_MOTIVO_SOLO_BITACORA} />
                    </div>
                </div>
            </Dialog>

            {/*
              * #103 — la devolución.
              *
              * **La cantidad se muestra y no se edita**: `DevolucionesVentas` no tiene dónde guardarla,
              * así que se devuelve la línea completa. La pantalla lo dice en vez de simular un campo
              * que no se persiste.
              */}
            <Dialog
                header={TITULO_DEVOLUCION}
                visible={devolucionVisible}
                style={{ width: '36rem' }}
                modal
                onHide={() => setDevolucionVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setDevolucionVisible(false)} disabled={devolviendo} />
                        <Button label="Registrar devolución" icon="pi pi-check" onClick={() => void registrarDevolucion()} loading={devolviendo} disabled={lineasDevolvibles.length === 0} />
                    </>
                }
            >
                <div className="grid formgrid">
                    <div className="col-12">
                        <div className="text-500 text-sm">Venta</div>
                        <div className="text-xl font-bold mb-3">{ventaDevolucion?.codigo ?? ''}</div>
                    </div>

                    {lineasDevolvibles.length === 0 ? (
                        <div className="col-12">
                            <Message severity="info" className="w-full justify-content-start" text={MENSAJE_SIN_LINEAS_DEVOLVIBLES} />
                        </div>
                    ) : (
                        <>
                            <div className="field col-12">
                                <label htmlFor="lineaDevolucion">
                                    Línea a devolver <span className="text-red-500">*</span>
                                </label>
                                <Dropdown
                                    inputId="lineaDevolucion"
                                    value={lineaADevolver}
                                    options={lineasDevolvibles}
                                    placeholder="Elegí la línea"
                                    onChange={(evento) => {
                                        setLineaADevolver(evento.value ?? null);
                                        setErrorDevolucion(null);
                                    }}
                                    className="w-full"
                                />
                            </div>

                            <div className="field col-12">
                                <label htmlFor="motivoDevolucion">
                                    Motivo <span className="text-red-500">*</span>
                                </label>
                                <InputTextarea
                                    id="motivoDevolucion"
                                    value={motivoDevolucion}
                                    onChange={(evento) => {
                                        setMotivoDevolucion(evento.target.value);
                                        setErrorDevolucion(null);
                                    }}
                                    rows={3}
                                    maxLength={300}
                                    className={`w-full ${errorDevolucion ? 'p-invalid' : ''}`}
                                    autoResize
                                />
                                {errorDevolucion && <small className="p-error">{errorDevolucion}</small>}
                            </div>
                        </>
                    )}

                    {devolucionesPrevias.length > 0 && (
                        <div className="col-12">
                            <h6 className="mb-2">Ya devueltas</h6>
                            <DataTable value={devolucionesPrevias} dataKey="id" responsiveLayout="scroll">
                                <Column field="producto" header="Producto" />
                                <Column field="cantidad" header="Cantidad" />
                                <Column field="motivo" header="Motivo" body={(fila: DevolucionDeVenta) => fila.motivo ?? '—'} />
                            </DataTable>
                        </div>
                    )}

                    <div className="col-12 mt-2">
                        <Message severity="warn" className="w-full justify-content-start mb-2" text={AVISO_DEVOLUCION_TOTAL} />
                        <Message severity="info" className="w-full justify-content-start" text={AVISO_SALDO_FACTURA} />
                    </div>
                </div>
            </Dialog>

            {/* #102 — el comprobante. **Sin PDF**: eso es el #109. */}
            <Dialog header={TITULO_COMPROBANTE} visible={comprobanteVisible} style={{ width: '46rem' }} modal onHide={() => setComprobanteVisible(false)}>
                {comprobante && (
                    <div className="grid">
                        <div className="col-12 md:col-6">
                            <div className="text-500 text-sm">Factura</div>
                            <div className="text-xl font-bold">{comprobante.codigo}</div>
                            <div className="mt-2">{comprobante.cliente}</div>
                            <div className="text-500">Desde la venta {comprobante.venta ?? '—'}</div>
                            <div className="text-500">{enFechaHora(comprobante.fechaHora)}</div>
                            <Tag className="mt-2" severity="warning" value={comprobante.estado ?? '—'} />
                        </div>

                        <div className="col-12 md:col-6">
                            <div className="surface-100 border-round p-3">
                                <div className="flex justify-content-between">
                                    <span>Subtotal</span>
                                    <span>{enMoneda(comprobante.subtotal)}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span>Descuentos</span>
                                    <span>-{enMoneda(comprobante.descuentos)}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span>Impuestos</span>
                                    <span>{enMoneda(comprobante.impuestos)}</span>
                                </div>
                                <div className="flex justify-content-between font-bold mt-2 pt-2 border-top-1 surface-border">
                                    <span>Total</span>
                                    <span>{enMoneda(comprobante.total)}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span>Saldo</span>
                                    <span className="text-orange-600">{enMoneda(comprobante.saldoPendiente)}</span>
                                </div>
                            </div>
                        </div>

                        <div className="col-12">
                            <DataTable value={comprobante.productos} dataKey="id" responsiveLayout="scroll">
                                <Column field="codigoInterno" header="Código" />
                                <Column field="producto" header="Producto" />
                                <Column field="cantidad" header="Cantidad" />
                                <Column header="Precio" body={(fila: { precioUnitario: number }) => enMoneda(fila.precioUnitario)} />
                                <Column header="Importe" body={(fila: { importe: number }) => enMoneda(fila.importe)} />
                            </DataTable>
                        </div>

                        <div className="col-12">
                            <Message severity="info" className="w-full justify-content-start mb-2" text={AVISO_SALDO_INICIAL} />
                            <Message severity="info" className="w-full justify-content-start" text={AVISO_PDF_ES_OTRO_TIQUETE} />
                        </div>
                    </div>
                )}
            </Dialog>

            {/*
              * #93 aplicado a la venta: el diálogo de autorización de existencia negativa.
              *
              * `Dialog` y no `confirmDialog`, porque el motivo es obligatorio (§11.4).
              */}
            <Dialog
                header={TITULO_AUTORIZAR_NEGATIVO}
                visible={autorizacionVisible}
                style={{ width: '34rem' }}
                modal
                onHide={() => setAutorizacionVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setAutorizacionVisible(false)} disabled={guardando} />
                        <Button label="Autorizar y registrar" icon="pi pi-check" severity="warning" onClick={() => void confirmarAutorizacion()} loading={guardando} />
                    </>
                }
            >
                <div className="grid formgrid">
                    <div className="field col-12">
                        <label htmlFor="motivoVenta">
                            Motivo <span className="text-red-500">*</span>
                        </label>
                        <InputTextarea
                            id="motivoVenta"
                            value={motivo}
                            onChange={(evento) => {
                                setMotivo(evento.target.value);
                                setErrorMotivo(null);
                            }}
                            rows={3}
                            maxLength={LARGO_MOTIVO}
                            className={`w-full ${errorMotivo ? 'p-invalid' : ''}`}
                            autoResize
                        />
                        {errorMotivo && <small className="p-error">{errorMotivo}</small>}
                    </div>

                    <div className="col-12">
                        <Message severity="warn" className="w-full justify-content-start" text={AVISO_VENTA_SIN_EXISTENCIA} />
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default VentasPage;
