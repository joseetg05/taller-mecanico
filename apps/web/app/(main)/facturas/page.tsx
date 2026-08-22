'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { Calendar } from 'primereact/calendar';
import { Checkbox } from 'primereact/checkbox';
import { DataTable, DataTablePageEvent } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { InputTextarea } from 'primereact/inputtextarea';
import { Cliente, CuadreDeFactura, DatosDelTaller, EstadoDeFactura, Factura, FiltrosDeFacturas, FormaDePago, LineaDeCobro, LineaDeFactura, MotivoDeAnulacionFactura, PagoAplicado, Producto, Servicio } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_ANULACION_NO_TOCA_INVENTARIO,
    AVISO_FORMA_PAGO_EN_PAGOS,
    AVISO_MOTIVO_FACTURA_EN_BITACORA,
    CLAVE_ANULAR_FACTURA,
    CONFIRMAR_ANULACION_FACTURA,
    ESTADO_ANULADA,
    ETIQUETA_VER_PDF,
    LARGO_MOTIVO_ANULACION,
    MENSAJE_ANULACION_FALLIDA,
    MENSAJE_FACTURA_ANULADA,
    MENSAJE_MOTIVO_ANULACION_FACTURA,
    MENSAJE_SIN_MOTIVO_FACTURA,
    TITULO_ANULAR_FACTURA,
    AVISO_NO_SE_ELIMINAN,
    AVISO_SALDO_DERIVADO,
    AVISO_SIN_MANO_DE_OBRA,
    CLAVE_APLICAR_DESCUENTO,
    CLAVE_FACTURAR,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_FACTURA_FALLIDA,
    MENSAJE_FACTURA_GENERADA,
    MENSAJE_SIN_DETALLE,
    MENSAJE_SIN_FACTURAS,
    MENSAJE_SIN_FACTURAS_FILTRADAS,
    TITULO_DETALLE_FACTURA,
    TITULO_FACTURAS,
    TITULO_NUEVA_FACTURA,
    esDescuentoSobreLimite,
    severidadDeEstadoFactura,
    AVISO_SIN_VENCIMIENTO_FACTURA,
    DIAS_PARA_RESALTAR,
    ETIQUETA_CON_SALDO,
    MENSAJE_FACTURAS_FALLIDAS,
    MENSAJE_SIN_PAGOS,
    TITULO_PAGOS_APLICADOS
} from '../../../data/facturas';
import {
    AVISO_COMBINADO_SIN_AGRUPAR,
    AVISO_CREDITO,
    CLAVE_REGISTRAR_PAGO,
    ETIQUETA_COBRAR,
    MENSAJE_FORMAS_CARGA_FALLIDA,
    MENSAJE_PAGO_FALLIDO,
    MENSAJE_PAGO_REGISTRADO,
    MENSAJE_SIN_FORMAS,
    MENSAJE_SUMA_NO_COINCIDE,
    TITULO_REGISTRAR_PAGO,
    AVISO_SIN_ANULAR_PAGOS,
    ETIQUETA_FACTURADO,
    ETIQUETA_PAGADO,
    ETIQUETA_SALDO,
    MENSAJE_CUADRE_FALLIDO,
    MENSAJE_DISCREPANCIA,
    TITULO_PAGOS_Y_SALDO
} from '../../../data/pagos';
import { useRouter } from 'next/navigation';
import { ErrorDeNegocio, ErrorHttp, clientesService, facturasService, pagosService, productosService, serviciosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const enMoneda = (valor: number): string => valor.toLocaleString('es-CR', { style: 'currency', currency: 'CRC', minimumFractionDigits: 2 });
const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

interface LineaEnEdicion {
    tipo: 'producto' | 'servicio';
    referenciaId: number;
    nombre: string;
    cantidad: number;
    precioUnitario: number;
}

/**
 * Facturación (#106) y consulta de facturas (#110).
 *
 * Dos cosas del criterio 2 que **no se pueden mostrar** y la pantalla lo dice:
 *
 * - **la forma de pago** no está en `Facturas`; vive en `PagosFacturas` y la factura nace sin pago;
 * - **la mano de obra** no tiene columna ni forma de derivarse.
 *
 * Y el criterio 3 —el límite de descuento— usa **el mismo límite y la misma clave que el #101**, no
 * unos propios de facturación.
 *
 * Del #110: el listado **pagina y filtra en el servidor** (§4 de la guía; facturas es de las tablas que
 * más crecen), y su criterio 3 se cumple **a medias**: se destaca el saldo, no el vencimiento, porque
 * `Facturas` no tiene fecha de vencimiento ni plazo de crédito. Ver `AVISO_SIN_VENCIMIENTO_FACTURA`.
 */
const FacturasPage = () => {
    const toast = useRef<Toast>(null);
    const router = useRouter();
    const permisos = usePermisos('facturas');
    const puedeFacturar = permisos.tiene(CLAVE_FACTURAR);
    const puedeAplicarDescuento = permisos.tiene(CLAVE_APLICAR_DESCUENTO);
    /* #108, criterio 4: sin la clave, ni botón ni API. */
    const puedeAnular = permisos.tiene(CLAVE_ANULAR_FACTURA);
    /* #111 — el cobro tiene su propia clave, distinta de la de emitir. */
    const permisosDePagos = usePermisos('pagos');
    const puedeCobrar = permisosDePagos.tiene(CLAVE_REGISTRAR_PAGO);

    const [facturas, setFacturas] = useState<Factura[]>([]);
    /* #110 — el total lo manda el servidor: el `DataTable` es `lazy`. */
    const [totalFacturas, setTotalFacturas] = useState(0);
    const [primeraFila, setPrimeraFila] = useState(0);
    const [tamanioPagina, setTamanioPagina] = useState(10);
    const [estados, setEstados] = useState<EstadoDeFactura[]>([]);
    const [filtroCliente, setFiltroCliente] = useState<number | null>(null);
    const [filtroEstado, setFiltroEstado] = useState<number | null>(null);
    const [filtroDesde, setFiltroDesde] = useState<Date | null>(null);
    const [filtroHasta, setFiltroHasta] = useState<Date | null>(null);
    const [soloConSaldo, setSoloConSaldo] = useState(false);
    /* Criterio 5: el aviso queda **en la pantalla** con su reintento, no sólo en un toast que se va. */
    const [fallo, setFallo] = useState(false);
    const [clientes, setClientes] = useState<Cliente[]>([]);
    const [productos, setProductos] = useState<Producto[]>([]);
    const [servicios, setServicios] = useState<Servicio[]>([]);
    const [taller, setTaller] = useState<DatosDelTaller | null>(null);
    const [cargando, setCargando] = useState(true);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [clienteId, setClienteId] = useState<number | null>(null);
    const [lineas, setLineas] = useState<LineaEnEdicion[]>([]);
    const [tipoLinea, setTipoLinea] = useState<'producto' | 'servicio'>('servicio');
    const [referenciaId, setReferenciaId] = useState<number | null>(null);
    const [cantidad, setCantidad] = useState<number | null>(null);
    const [precioUnitario, setPrecioUnitario] = useState<number | null>(null);
    const [descuentos, setDescuentos] = useState<number | null>(0);
    const [errores, setErrores] = useState<Record<string, string>>({});
    const [guardando, setGuardando] = useState(false);

    const [detalle, setDetalle] = useState<Factura | null>(null);
    const [detalleVisible, setDetalleVisible] = useState(false);
    const [motivoDelDetalle, setMotivoDelDetalle] = useState<MotivoDeAnulacionFactura | null>(null);

    /* #108 — la anulación. `Dialog`, porque el motivo es obligatorio (§11.4). */
    const [anulacionVisible, setAnulacionVisible] = useState(false);
    const [facturaAAnular, setFacturaAAnular] = useState<Factura | null>(null);
    const [motivoAnulacion, setMotivoAnulacion] = useState('');
    const [errorAnulacion, setErrorAnulacion] = useState<string | null>(null);
    const [anulando, setAnulando] = useState(false);

    /* #111 — el cobro. */
    const [formasDePago, setFormasDePago] = useState<FormaDePago[]>([]);
    const [cobroVisible, setCobroVisible] = useState(false);
    const [facturaACobrar, setFacturaACobrar] = useState<Factura | null>(null);
    const [lineasDeCobro, setLineasDeCobro] = useState<LineaDeCobro[]>([]);
    const [observacionesCobro, setObservacionesCobro] = useState('');
    const [errorCobro, setErrorCobro] = useState<string | null>(null);
    const [cobrando, setCobrando] = useState(false);

    /* #112 — el cuadre del detalle. */
    const [cuadre, setCuadre] = useState<CuadreDeFactura | null>(null);
    const [cuadreFallido, setCuadreFallido] = useState(false);

    /** Los filtros que viajan al procedimiento. Nada se filtra en el navegador (§4). */
    const filtrosActivos = useMemo<FiltrosDeFacturas>(
        () => ({
            clienteId: filtroCliente ?? undefined,
            estadoFacturaId: filtroEstado ?? undefined,
            /* La fecha va como **instante**: mandar `'2026-08-22'` la corre un día (lección del #97). */
            desde: filtroDesde ? filtroDesde.toISOString() : undefined,
            hasta: filtroHasta ? filtroHasta.toISOString() : undefined,
            soloConSaldo: soloConSaldo || undefined,
            pagina: Math.floor(primeraFila / tamanioPagina) + 1,
            tamanioPagina
        }),
        [filtroCliente, filtroEstado, filtroDesde, filtroHasta, soloConSaldo, primeraFila, tamanioPagina]
    );

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            const pagina = await facturasService.listar(filtrosActivos);

            setFacturas(pagina.facturas);
            setTotalFacturas(pagina.total);
            setFallo(false);
        } catch {
            setFacturas([]);
            setTotalFacturas(0);
            /* Criterio 5, literal exacto. */
            setFallo(true);
            toast.current?.show({ severity: 'error', summary: MENSAJE_FACTURAS_FALLIDAS, life: 5000 });
        } finally {
            setCargando(false);
        }
    }, [filtrosActivos]);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    useEffect(() => {
        void (async () => {
            try {
                const [listaClientes, listaProductos, listaServicios, datos, listaEstados] = await Promise.all([
                    clientesService.listar(),
                    productosService.listar(),
                    serviciosService.listar(),
                    /* Los datos del taller y el límite, **del servidor** (§11.5). */
                    facturasService.obtenerDatosDelTaller(),
                    /* Los ids de estado también: nada de listas quemadas en `data/` (§11.5). */
                    facturasService.listarEstados()
                ]);

                setEstados(listaEstados);
                setClientes(listaClientes);
                setProductos(listaProductos);
                setServicios(listaServicios);
                setTaller(datos);
            } catch {
                toast.current?.show({ severity: 'error', summary: MENSAJE_CARGA_FALLIDA, life: 5000 });
            }
        })();
    }, []);

    /* Las formas de pago, aparte: sin la clave de cobro la petición daría 403 y no hace falta. */
    useEffect(() => {
        if (!puedeCobrar) {
            return;
        }

        void (async () => {
            try {
                setFormasDePago(await pagosService.listarFormasDePago());
            } catch {
                toast.current?.show({ severity: 'warn', summary: MENSAJE_FORMAS_CARGA_FALLIDA, life: 5000 });
            }
        })();
    }, [puedeCobrar]);

    /**
     * #111, criterio 2 — el total del cobro es **la suma de las líneas**, recalculada en cada cambio.
     *
     * No hay un campo «monto» aparte que el usuario pueda dejar sin confirmar: `InputNumber` confirma al
     * perder el foco (§11.2) y un total escrito a mano se enviaría viejo. Acá el total es derivado, así
     * que no puede desincronizarse.
     */
    const totalDelCobro = useMemo(
        () => lineasDeCobro.reduce((suma, linea) => suma + (linea.monto ?? 0), 0),
        [lineasDeCobro]
    );

    const opcionesDeLinea = useMemo(
        () =>
            tipoLinea === 'producto'
                ? productos.map((producto) => ({ label: producto.nombre, value: producto.id, precio: producto.precioVenta }))
                : servicios.map((servicio) => ({ label: servicio.nombre, value: servicio.id, precio: servicio.precioBase })),
        [tipoLinea, productos, servicios]
    );

    /* La misma fórmula del procedimiento: el descuento **antes** del impuesto. */
    const previsualizacion = useMemo(() => {
        const subtotal = lineas.reduce((suma, linea) => suma + linea.cantidad * linea.precioUnitario, 0);
        const descuento = descuentos ?? 0;
        const porcentaje = taller?.porcentajeImpuestoDefault ?? 0;
        const impuestos = Math.round((subtotal - descuento) * (porcentaje / 100) * 100) / 100;

        return {
            subtotal,
            descuento,
            impuestos,
            total: subtotal - descuento + impuestos,
            porcentajeDescuento: subtotal === 0 ? 0 : (descuento * 100) / subtotal
        };
    }, [lineas, descuentos, taller]);

    /* §2.c del #106: el límite viene del servidor. Con `0` no hay límite configurado. */
    const superaLimite = useMemo(
        () => Boolean(taller && taller.limiteDescuentos > 0 && previsualizacion.porcentajeDescuento > taller.limiteDescuentos),
        [taller, previsualizacion]
    );

    const limpiar = () => {
        setClienteId(null);
        setLineas([]);
        setTipoLinea('servicio');
        setReferenciaId(null);
        setCantidad(null);
        setPrecioUnitario(null);
        setDescuentos(0);
        setErrores({});
    };

    const agregarLinea = () => {
        if (!referenciaId || !cantidad || precioUnitario === null) {
            return;
        }

        const opcion = opcionesDeLinea.find((candidata) => candidata.value === referenciaId);

        setLineas((previas) => [...previas, { tipo: tipoLinea, referenciaId, nombre: opcion?.label ?? '', cantidad, precioUnitario }]);
        setReferenciaId(null);
        setCantidad(null);
        setPrecioUnitario(null);
        setErrores({});
    };

    const emitir = async () => {
        const nuevos: Record<string, string> = {};

        if (!clienteId) {
            nuevos.cliente = 'Elegí el cliente.';
        }

        if (lineas.length === 0) {
            nuevos.lineas = MENSAJE_SIN_DETALLE;
        }

        if (Object.keys(nuevos).length > 0) {
            setErrores(nuevos);
            return;
        }

        setGuardando(true);

        try {
            const factura = await facturasService.crear({
                clienteId: clienteId as number,
                productos: lineas.filter((linea) => linea.tipo === 'producto').map((linea) => ({ productoId: linea.referenciaId, cantidad: linea.cantidad, precioUnitario: linea.precioUnitario })),
                servicios: lineas.filter((linea) => linea.tipo === 'servicio').map((linea) => ({ servicioId: linea.referenciaId, cantidad: linea.cantidad, precioUnitario: linea.precioUnitario })),
                /* **Montos**, no porcentajes: la factura los guarda tal cual. */
                impuestos: previsualizacion.impuestos,
                descuentos: previsualizacion.descuento
            });

            /* Criterio 5, literal exacto. */
            toast.current?.show({ severity: 'success', summary: MENSAJE_FACTURA_GENERADA, detail: factura.codigo, life: 6000 });
            setDialogoVisible(false);
            limpiar();
            await cargar();
        } catch (excepcion) {
            const detalleDelError = detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO);

            /* Criterio 3: si faltó la clave, el mensaje dice el límite en vez de repetir el rechazo. */
            if (esDescuentoSobreLimite(detalleDelError) && !puedeAplicarDescuento) {
                toast.current?.show({
                    severity: 'error',
                    summary: detalleDelError,
                    detail: `Límite configurado: ${taller?.limiteDescuentos ?? 0}%. Pedí autorización a un supervisor.`,
                    life: 10000
                });
            } else {
                toast.current?.show({ severity: 'error', summary: MENSAJE_FACTURA_FALLIDA, detail: detalleDelError, life: 8000 });
            }
        } finally {
            setGuardando(false);
        }
    };

    /** #108 — anula la factura. El motivo es obligatorio aunque el criterio 1 no lo nombre. */
    const anular = async () => {
        const texto = motivoAnulacion.trim();

        if (!texto) {
            setErrorAnulacion(MENSAJE_MOTIVO_ANULACION_FACTURA);
            return;
        }

        if (!facturaAAnular) {
            return;
        }

        setAnulando(true);

        try {
            await facturasService.anular(facturaAAnular.id, texto);
            toast.current?.show({ severity: 'success', summary: MENSAJE_FACTURA_ANULADA, detail: facturaAAnular.codigo, life: 6000 });
            setAnulacionVisible(false);
            await cargar();
        } catch (excepcion) {
            /* Criterio 5: el literal exacto, y el estado original queda intacto por el `ROLLBACK`. */
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_ANULACION_FALLIDA,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 9000
            });
        } finally {
            setAnulando(false);
        }
    };

    const abrirCobro = (factura: Factura) => {
        setFacturaACobrar(factura);
        setLineasDeCobro([{ formaPagoId: null, monto: factura.saldoPendiente, numeroReferencia: '' }]);
        setObservacionesCobro('');
        setErrorCobro(null);
        setCobroVisible(true);
    };

    const cambiarLinea = (indice: number, cambios: Partial<LineaDeCobro>) => {
        setLineasDeCobro((previas) => previas.map((linea, posicion) => (posicion === indice ? { ...linea, ...cambios } : linea)));
        setErrorCobro(null);
    };

    /** #111 — registra el cobro y **recarga la factura desde la API** (§2.f). */
    const cobrar = async () => {
        if (!facturaACobrar) {
            return;
        }

        const formas = lineasDeCobro
            .filter((linea) => linea.formaPagoId && (linea.monto ?? 0) > 0)
            .map((linea) => ({
                formaPagoId: linea.formaPagoId as number,
                monto: linea.monto as number,
                numeroReferencia: linea.numeroReferencia.trim() || undefined
            }));

        if (formas.length === 0) {
            setErrorCobro(MENSAJE_SIN_FORMAS);
            return;
        }

        const suma = formas.reduce((total, forma) => total + forma.monto, 0);

        /* La validación de verdad está en el procedimiento; ésta ahorra el viaje y usa el mismo literal. */
        if (suma !== totalDelCobro) {
            setErrorCobro(MENSAJE_SUMA_NO_COINCIDE);
            return;
        }

        setCobrando(true);

        try {
            const actualizada = await pagosService.registrar(facturaACobrar.id, {
                monto: suma,
                formas,
                observaciones: observacionesCobro.trim() || undefined
            });

            /* Criterio 5, literal exacto. */
            toast.current?.show({
                severity: 'success',
                summary: MENSAJE_PAGO_REGISTRADO,
                detail: `${actualizada.codigo}: saldo ${enMoneda(actualizada.saldoPendiente)}`,
                life: 6000
            });
            setCobroVisible(false);

            /* El saldo nuevo lo dice el servidor. Nada se resta en el estado local (§2.f). */
            if (detalleVisible && detalle?.id === actualizada.id) {
                setDetalle(actualizada);
                void cargarCuadre(actualizada.id);
            }

            await cargar();
        } catch (excepcion) {
            setErrorCobro(detalleDelFallo(excepcion, MENSAJE_PAGO_FALLIDO));
        } finally {
            setCobrando(false);
        }
    };

    /** #112 — pide el cuadre. Si falla, la factura se sigue viendo: es un aviso, no un error. */
    const cargarCuadre = async (facturaId: number) => {
        setCuadre(null);
        setCuadreFallido(false);

        try {
            setCuadre(await pagosService.obtenerCuadre(facturaId));
        } catch {
            setCuadreFallido(true);
        }
    };

    /** El detalle carga además el motivo si la factura está anulada (#110 lo va a reusar). */
    const abrirDetalle = async (factura: Factura) => {
        setDetalle(factura);
        setMotivoDelDetalle(null);
        setDetalleVisible(true);

        /* #112 — el cuadre lo calcula el servidor sobre **todos** los pagos, no la pantalla. */
        void cargarCuadre(factura.id);

        if (factura.estado === ESTADO_ANULADA) {
            setMotivoDelDetalle(await facturasService.obtenerMotivoAnulacion(factura.id).catch(() => null));
        }
    };

    /** Cualquier cambio de filtro vuelve a la primera página: si no, se queda en una página vacía. */
    const alFiltrar = (aplicar: () => void) => {
        aplicar();
        setPrimeraFila(0);
    };

    const limpiarFiltros = () =>
        alFiltrar(() => {
            setFiltroCliente(null);
            setFiltroEstado(null);
            setFiltroDesde(null);
            setFiltroHasta(null);
            setSoloConSaldo(false);
        });

    const hayFiltros = Boolean(filtroCliente || filtroEstado || filtroDesde || filtroHasta || soloConSaldo);

    const cabecera = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-wrap align-items-center justify-content-between gap-2">
                <h5 className="m-0">{TITULO_FACTURAS}</h5>
                <div className="flex gap-2">
                {puedeFacturar && (
                    <Button
                        label="Nueva factura"
                        icon="pi pi-plus"
                        onClick={() => {
                            limpiar();
                            setDialogoVisible(true);
                        }}
                    />
                )}
                </div>
            </div>

            {/* Criterio 2 — los cuatro filtros, todos resueltos en SQL. */}
            <div className="formgrid grid">
                <div className="field col-12 md:col-3 mb-0">
                    <label htmlFor="filtroClienteFactura" className="text-sm">
                        Cliente
                    </label>
                    <Dropdown
                        inputId="filtroClienteFactura"
                        value={filtroCliente}
                        options={clientes}
                        optionLabel="nombre"
                        optionValue="id"
                        filter
                        showClear
                        placeholder="Todos"
                        onChange={(evento) => alFiltrar(() => setFiltroCliente(evento.value ?? null))}
                        className="w-full"
                    />
                </div>

                <div className="field col-12 md:col-2 mb-0">
                    <label htmlFor="filtroEstadoFactura" className="text-sm">
                        Estado
                    </label>
                    <Dropdown
                        inputId="filtroEstadoFactura"
                        value={filtroEstado}
                        options={estados}
                        optionLabel="nombre"
                        optionValue="id"
                        showClear
                        placeholder="Todos"
                        onChange={(evento) => alFiltrar(() => setFiltroEstado(evento.value ?? null))}
                        className="w-full"
                    />
                </div>

                <div className="field col-6 md:col-2 mb-0">
                    <label htmlFor="filtroDesdeFactura" className="text-sm">
                        Desde
                    </label>
                    <Calendar
                        inputId="filtroDesdeFactura"
                        value={filtroDesde}
                        onChange={(evento) => alFiltrar(() => setFiltroDesde((evento.value as Date) ?? null))}
                        dateFormat="dd/mm/yy"
                        showButtonBar
                        className="w-full"
                    />
                </div>

                <div className="field col-6 md:col-2 mb-0">
                    <label htmlFor="filtroHastaFactura" className="text-sm">
                        Hasta
                    </label>
                    <Calendar
                        inputId="filtroHastaFactura"
                        value={filtroHasta}
                        onChange={(evento) => alFiltrar(() => setFiltroHasta((evento.value as Date) ?? null))}
                        dateFormat="dd/mm/yy"
                        showButtonBar
                        className="w-full"
                    />
                </div>

                <div className="field col-12 md:col-3 mb-0 flex align-items-end gap-3">
                    <div className="flex align-items-center gap-2">
                        <Checkbox
                            inputId="filtroSaldoFactura"
                            checked={soloConSaldo}
                            onChange={(evento) => alFiltrar(() => setSoloConSaldo(Boolean(evento.checked)))}
                        />
                        <label htmlFor="filtroSaldoFactura" className="text-sm mb-0">
                            Sólo con saldo
                        </label>
                    </div>
                    {hayFiltros && <Button label="Limpiar" icon="pi pi-filter-slash" text size="small" onClick={limpiarFiltros} />}
                </div>
            </div>
        </div>
    );

    return (
        <div className="grid">
            <Toast ref={toast} />
            <div className="col-12">
                <div className="card">
                    {/* Criterio 5 — el aviso se queda y ofrece reintentar. */}
                    {fallo && (
                        <Message
                            severity="error"
                            className="w-full justify-content-start mb-3"
                            content={
                                <div className="flex flex-wrap align-items-center gap-3">
                                    <span>{MENSAJE_FACTURAS_FALLIDAS}</span>
                                    <Button label="Reintentar" icon="pi pi-refresh" size="small" outlined onClick={() => void cargar()} loading={cargando} />
                                </div>
                            }
                        />
                    )}

                    <DataTable
                        value={facturas}
                        loading={cargando}
                        dataKey="id"
                        header={cabecera}
                        emptyMessage={hayFiltros ? MENSAJE_SIN_FACTURAS_FILTRADAS : MENSAJE_SIN_FACTURAS}
                        /* Paginación **del servidor**: el navegador nunca tiene la tabla entera. */
                        lazy
                        paginator
                        first={primeraFila}
                        rows={tamanioPagina}
                        totalRecords={totalFacturas}
                        onPage={(evento: DataTablePageEvent) => {
                            setPrimeraFila(evento.first);
                            setTamanioPagina(evento.rows);
                        }}
                        rowsPerPageOptions={[10, 25, 50]}
                        responsiveLayout="scroll"
                    >
                        <Column field="codigo" header="Número" sortable style={{ minWidth: '10rem' }} />
                        <Column field="cliente" header="Cliente" sortable style={{ minWidth: '13rem' }} />
                        <Column
                            header="Origen"
                            style={{ minWidth: '11rem' }}
                            /* Los orígenes del criterio 1, ya resueltos en SQL para poder ordenar por ellos. */
                            body={(fila: Factura) => fila.origen}
                        />
                        <Column header="Fecha" body={(fila: Factura) => enFechaHora(fila.fechaHora)} sortable sortField="fechaHora" style={{ minWidth: '12rem' }} />
                        <Column header="Total" body={(fila: Factura) => <strong>{enMoneda(fila.total)}</strong>} style={{ minWidth: '10rem' }} />
                        <Column
                            header="Saldo"
                            style={{ minWidth: '10rem' }}
                            /* #110, criterio 3 —la mitad computable—: se destaca el saldo, no el vencimiento. */
                            body={(fila: Factura) =>
                                fila.tieneSaldo ? (
                                    <div className="flex align-items-center gap-2">
                                        <span className="text-orange-600 font-medium">{enMoneda(fila.saldoPendiente)}</span>
                                        <Tag severity="warning" value={ETIQUETA_CON_SALDO} />
                                        {fila.diasDesdeEmision >= DIAS_PARA_RESALTAR && <span className="text-500 text-sm">{fila.diasDesdeEmision} d</span>}
                                    </div>
                                ) : (
                                    enMoneda(fila.saldoPendiente)
                                )
                            }
                        />
                        <Column
                            field="estado"
                            header="Estado"
                            sortable
                            style={{ minWidth: '11rem' }}
                            body={(fila: Factura) => <Tag severity={severidadDeEstadoFactura(fila.estado)} value={fila.estado ?? '—'} />}
                        />
                        <Column
                            header="Acciones"
                            style={{ minWidth: '13rem' }}
                            body={(fila: Factura) => (
                                <div className="flex gap-2">
                                    <Button icon="pi pi-eye" rounded outlined severity="secondary" onClick={() => void abrirDetalle(fila)} tooltip="Detalle" />
                                    {/* #109 — el documento imprimible. El PDF lo hace el diálogo del navegador. */}
                                    <Button icon="pi pi-print" rounded outlined onClick={() => router.push(`/facturas/${fila.id}/imprimir`)} tooltip={ETIQUETA_VER_PDF} />
                                    {/* #111 — cobrar. Sólo si hay saldo y la factura no está anulada. */}
                                    {puedeCobrar && fila.tieneSaldo && (
                                        <Button icon="pi pi-dollar" rounded outlined severity="success" onClick={() => abrirCobro(fila)} tooltip={ETIQUETA_COBRAR} />
                                    )}
                                    {/* Criterio 4 del #108: **sin la clave, sin botón**. La API rechaza igual. */}
                                    {puedeAnular && fila.estado !== ESTADO_ANULADA && (
                                        <Button
                                            icon="pi pi-ban"
                                            rounded
                                            outlined
                                            severity="danger"
                                            onClick={() => {
                                                setFacturaAAnular(fila);
                                                setMotivoAnulacion('');
                                                setErrorAnulacion(null);
                                                setAnulacionVisible(true);
                                            }}
                                            tooltip="Anular"
                                        />
                                    )}
                                </div>
                            )}
                        />
                    </DataTable>

                    <Message severity="info" className="w-full mt-3 justify-content-start" text={`${AVISO_SALDO_DERIVADO} ${AVISO_NO_SE_ELIMINAN}`} />
                    {/* No se afirma que algo venció: no hay con qué. */}
                    <Message severity="warn" className="w-full mt-2 justify-content-start" text={AVISO_SIN_VENCIMIENTO_FACTURA} />
                </div>
            </div>

            {/* ---- Alta ---- */}
            <Dialog
                header={TITULO_NUEVA_FACTURA}
                visible={dialogoVisible}
                style={{ width: '56rem' }}
                modal
                onHide={() => setDialogoVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setDialogoVisible(false)} disabled={guardando} />
                        <Button label="Emitir" icon="pi pi-check" onClick={() => void emitir()} loading={guardando} />
                    </>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-6">
                        <label htmlFor="clienteFactura">
                            Cliente <span className="text-red-500">*</span>
                        </label>
                        <Dropdown
                            inputId="clienteFactura"
                            value={clienteId}
                            options={clientes}
                            optionLabel="nombre"
                            optionValue="id"
                            filter
                            placeholder="Elegí el cliente"
                            onChange={(evento) => setClienteId(evento.value ?? null)}
                            className={`w-full ${errores.cliente ? 'p-invalid' : ''}`}
                        />
                        {errores.cliente && <small className="p-error">{errores.cliente}</small>}
                    </div>

                    <div className="col-12">
                        <h6 className="mt-2 mb-2">Detalle</h6>
                    </div>

                    <div className="field col-12 md:col-2">
                        <label htmlFor="tipoLinea">Tipo</label>
                        <Dropdown
                            inputId="tipoLinea"
                            value={tipoLinea}
                            options={[
                                { label: 'Servicio', value: 'servicio' },
                                { label: 'Producto', value: 'producto' }
                            ]}
                            onChange={(evento) => {
                                setTipoLinea(evento.value);
                                setReferenciaId(null);
                                setPrecioUnitario(null);
                            }}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="referencia">{tipoLinea === 'producto' ? 'Producto' : 'Servicio'}</label>
                        <Dropdown
                            inputId="referencia"
                            value={referenciaId}
                            options={opcionesDeLinea}
                            filter
                            showClear
                            placeholder="Elegí"
                            onChange={(evento) => {
                                setReferenciaId(evento.value ?? null);

                                const opcion = opcionesDeLinea.find((candidata) => candidata.value === evento.value);

                                /* El precio del catálogo como punto de partida; se puede cambiar y **se copia**. */
                                setPrecioUnitario(opcion?.precio ?? null);
                            }}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-2">
                        <label htmlFor="cantidadFactura">Cantidad</label>
                        {/* §11.2: `InputNumber` confirma al perder el foco. */}
                        <InputNumber inputId="cantidadFactura" value={cantidad} onValueChange={(evento) => setCantidad(evento.value ?? null)} min={0} className="w-full" />
                    </div>

                    <div className="field col-12 md:col-2">
                        <label htmlFor="precioFactura">Precio</label>
                        <InputNumber inputId="precioFactura" value={precioUnitario} onValueChange={(evento) => setPrecioUnitario(evento.value ?? null)} mode="currency" currency="CRC" locale="es-CR" min={0} className="w-full" />
                    </div>

                    <div className="field col-12 md:col-2 flex align-items-end">
                        <Button label="Agregar" icon="pi pi-plus" outlined onClick={agregarLinea} disabled={!referenciaId || !cantidad || precioUnitario === null} className="w-full" />
                    </div>

                    <div className="col-12">
                        <DataTable value={lineas} emptyMessage={MENSAJE_SIN_DETALLE}>
                            <Column header="Tipo" body={(fila: LineaEnEdicion) => (fila.tipo === 'producto' ? 'Producto' : 'Servicio')} />
                            <Column field="nombre" header="Descripción" />
                            <Column field="cantidad" header="Cantidad" />
                            <Column header="Precio" body={(fila: LineaEnEdicion) => enMoneda(fila.precioUnitario)} />
                            <Column header="Importe" body={(fila: LineaEnEdicion) => enMoneda(fila.cantidad * fila.precioUnitario)} />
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
                        <label htmlFor="descuentoFactura">Descuento (monto)</label>
                        <InputNumber inputId="descuentoFactura" value={descuentos} onValueChange={(evento) => setDescuentos(evento.value ?? null)} mode="currency" currency="CRC" locale="es-CR" min={0} className="w-full" />
                    </div>

                    <div className="col-12 md:col-8">
                        <div className="surface-100 border-round p-3">
                            <div className="flex justify-content-between">
                                <span>Subtotal</span>
                                <span>{enMoneda(previsualizacion.subtotal)}</span>
                            </div>
                            <div className="flex justify-content-between">
                                <span>Descuentos</span>
                                <span>-{enMoneda(previsualizacion.descuento)}</span>
                            </div>
                            <div className="flex justify-content-between">
                                <span>Impuestos ({taller?.porcentajeImpuestoDefault ?? 0}%)</span>
                                <span>{enMoneda(previsualizacion.impuestos)}</span>
                            </div>
                            <div className="flex justify-content-between font-bold mt-2 pt-2 border-top-1 surface-border">
                                <span>Total</span>
                                <span>{enMoneda(previsualizacion.total)}</span>
                            </div>
                        </div>
                    </div>

                    {/* Criterio 3 — el aviso **al armar**, no al recibir el rechazo. */}
                    {superaLimite && (
                        <div className="col-12">
                            <Message
                                severity={puedeAplicarDescuento ? 'warn' : 'error'}
                                className="w-full justify-content-start"
                                text={
                                    puedeAplicarDescuento
                                        ? `El descuento es ${previsualizacion.porcentajeDescuento.toFixed(2)}% y el límite es ${taller?.limiteDescuentos}%. Tu usuario puede autorizarlo.`
                                        : `El descuento es ${previsualizacion.porcentajeDescuento.toFixed(2)}% y supera el límite de ${taller?.limiteDescuentos}%. Requiere autorización de un supervisor.`
                                }
                            />
                        </div>
                    )}

                    <div className="col-12">
                        <Message severity="info" className="w-full justify-content-start mb-2" text={AVISO_FORMA_PAGO_EN_PAGOS} />
                        <Message severity="info" className="w-full justify-content-start" text={AVISO_SIN_MANO_DE_OBRA} />
                    </div>
                </div>
            </Dialog>

            {/* ---- Detalle ---- */}
            <Dialog header={TITULO_DETALLE_FACTURA} visible={detalleVisible} style={{ width: '50rem' }} modal onHide={() => setDetalleVisible(false)}>
                {detalle && (
                    <div className="grid">
                        <div className="col-12 md:col-6">
                            {/* Criterio 2: los datos del taller, desde la configuración. */}
                            <div className="text-500 text-sm">{taller?.nombreTaller ?? 'Taller'}</div>
                            <div className="text-500 text-sm">{taller?.identificacionJuridica ?? ''}</div>
                            <div className="text-xl font-bold mt-2">{detalle.codigo}</div>
                            <div className="mt-2">{detalle.cliente}</div>
                            <div className="text-500">{enFechaHora(detalle.fechaHora)}</div>
                            <div className="text-500">Emitida por {detalle.usuarioEmite ?? '—'}</div>
                            <Tag className="mt-2" severity={severidadDeEstadoFactura(detalle.estado)} value={detalle.estado ?? '—'} />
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
                                <div className="flex justify-content-between">
                                    <span>Saldo</span>
                                    <span className={detalle.saldoPendiente > 0 ? 'text-orange-600' : ''}>{enMoneda(detalle.saldoPendiente)}</span>
                                </div>
                            </div>
                        </div>

                        {/* #108 — la factura anulada muestra su motivo, leído de la bitácora. */}
                        {detalle.estado === ESTADO_ANULADA && (
                            <div className="col-12">
                                <Message
                                    severity="error"
                                    className="w-full justify-content-start"
                                    content={
                                        <div>
                                            <div className="font-bold mb-1">{ESTADO_ANULADA}</div>
                                            <div>{motivoDelDetalle?.motivo ?? MENSAJE_SIN_MOTIVO_FACTURA}</div>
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

                        {detalle.servicios.length > 0 && (
                            <div className="col-12">
                                <h6 className="mb-2">Servicios</h6>
                                <DataTable value={detalle.servicios} dataKey="id" responsiveLayout="scroll">
                                    <Column field="nombre" header="Servicio" />
                                    <Column field="cantidad" header="Cantidad" />
                                    <Column header="Precio" body={(fila: LineaDeFactura) => enMoneda(fila.precioUnitario)} />
                                    <Column header="Importe" body={(fila: LineaDeFactura) => enMoneda(fila.importe)} />
                                </DataTable>
                            </div>
                        )}

                        {detalle.productos.length > 0 && (
                            <div className="col-12">
                                <h6 className="mb-2 mt-3">Productos</h6>
                                <DataTable value={detalle.productos} dataKey="id" responsiveLayout="scroll">
                                    <Column field="codigoInterno" header="Código" />
                                    <Column field="nombre" header="Producto" />
                                    <Column field="cantidad" header="Cantidad" />
                                    <Column header="Precio" body={(fila: LineaDeFactura) => enMoneda(fila.precioUnitario)} />
                                    <Column header="Importe" body={(fila: LineaDeFactura) => enMoneda(fila.importe)} />
                                </DataTable>
                            </div>
                        )}

                        {/* #112, criterios 2 y 5 — los tres totales, calculados por el servidor. */}
                        <div className="col-12">
                            <h6 className="mb-2 mt-3">{TITULO_PAGOS_Y_SALDO}</h6>
                            {cuadreFallido && <Message severity="warn" className="w-full justify-content-start mb-2" text={MENSAJE_CUADRE_FALLIDO} />}
                            {cuadre && (
                                <>
                                    <div className="grid">
                                        <div className="col-12 md:col-4">
                                            <div className="text-500 text-sm">{ETIQUETA_FACTURADO}</div>
                                            <div className="text-xl">{enMoneda(cuadre.facturado)}</div>
                                        </div>
                                        <div className="col-12 md:col-4">
                                            <div className="text-500 text-sm">{ETIQUETA_PAGADO}</div>
                                            <div className="text-xl text-green-600">{enMoneda(cuadre.pagado)}</div>
                                        </div>
                                        <div className="col-12 md:col-4">
                                            <div className="text-500 text-sm">{ETIQUETA_SALDO}</div>
                                            <div className={`text-xl ${cuadre.saldoCalculado > 0 ? 'text-orange-600' : ''}`}>{enMoneda(cuadre.saldoCalculado)}</div>
                                        </div>
                                    </div>

                                    {/* Criterio 5 — **aviso, no error**: se muestran los dos números y la factura se sigue viendo. */}
                                    {cuadre.hayDiscrepancia && (
                                        <Message
                                            severity="warn"
                                            className="w-full justify-content-start mt-2"
                                            content={
                                                <div>
                                                    <div className="font-bold mb-1">{cuadre.aviso ?? MENSAJE_DISCREPANCIA}</div>
                                                    <div className="text-sm">
                                                        Guardado {enMoneda(cuadre.saldoAlmacenado)} · calculado {enMoneda(cuadre.saldoCalculado)}
                                                    </div>
                                                </div>
                                            }
                                        />
                                    )}
                                </>
                            )}
                        </div>

                        {/* #110, criterio 4 — los pagos aplicados **con su forma de pago**. */}
                        <div className="col-12">
                            <h6 className="mb-2 mt-3">{TITULO_PAGOS_APLICADOS}</h6>
                            <DataTable value={detalle.pagos} dataKey="id" emptyMessage={MENSAJE_SIN_PAGOS} responsiveLayout="scroll">
                                <Column header="Fecha" body={(fila: PagoAplicado) => enFechaHora(fila.fechaHora)} />
                                {/* `LEFT JOIN` en SQL: una forma de pago desactivada no hace desaparecer el pago. */}
                                <Column header="Forma de pago" body={(fila: PagoAplicado) => fila.formaPago ?? '—'} />
                                <Column header="Referencia" body={(fila: PagoAplicado) => fila.numeroReferencia ?? '—'} />
                                <Column header="Recibió" body={(fila: PagoAplicado) => fila.recibio ?? '—'} />
                                <Column header="Monto" body={(fila: PagoAplicado) => enMoneda(fila.monto)} />
                            </DataTable>
                            {/* #112, criterio 4 — **bloqueado por esquema**, y dicho donde se buscaría el botón. */}
                            {detalle.pagos.length > 0 && <Message severity="info" className="w-full justify-content-start mt-2" text={AVISO_SIN_ANULAR_PAGOS} />}
                        </div>

                        <div className="col-12">
                            <Message severity="info" className="w-full justify-content-start mb-2" text={AVISO_FORMA_PAGO_EN_PAGOS} />
                            <Message severity="info" className="w-full justify-content-start" text={AVISO_SIN_MANO_DE_OBRA} />
                        </div>
                    </div>
                )}
            </Dialog>

            {/* #108 — la anulación. `Dialog` y no `confirmDialog`: el motivo es obligatorio (§11.4). */}
            <Dialog
                header={TITULO_ANULAR_FACTURA}
                visible={anulacionVisible}
                style={{ width: '34rem' }}
                modal
                onHide={() => setAnulacionVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setAnulacionVisible(false)} disabled={anulando} />
                        <Button label="Anular" icon="pi pi-ban" severity="danger" onClick={() => void anular()} loading={anulando} />
                    </>
                }
            >
                <div className="grid formgrid">
                    <div className="col-12">
                        <p className="mt-0 font-medium">{CONFIRMAR_ANULACION_FACTURA}</p>
                        <div className="text-500 mb-2">{facturaAAnular?.codigo ?? ''}</div>
                    </div>

                    <div className="field col-12">
                        <label htmlFor="motivoAnulacionFactura">
                            Motivo <span className="text-red-500">*</span>
                        </label>
                        <InputTextarea
                            id="motivoAnulacionFactura"
                            value={motivoAnulacion}
                            onChange={(evento) => {
                                setMotivoAnulacion(evento.target.value);
                                setErrorAnulacion(null);
                            }}
                            rows={3}
                            maxLength={LARGO_MOTIVO_ANULACION}
                            className={`w-full ${errorAnulacion ? 'p-invalid' : ''}`}
                            autoResize
                        />
                        {errorAnulacion && <small className="p-error">{errorAnulacion}</small>}
                    </div>

                    <div className="col-12">
                        <Message severity="warn" className="w-full justify-content-start mb-2" text={AVISO_ANULACION_NO_TOCA_INVENTARIO} />
                        <Message severity="info" className="w-full justify-content-start" text={AVISO_MOTIVO_FACTURA_EN_BITACORA} />
                    </div>
                </div>
            </Dialog>
            {/* ---- #111: el cobro ---- */}
            <Dialog
                header={TITULO_REGISTRAR_PAGO}
                visible={cobroVisible}
                style={{ width: '46rem' }}
                modal
                onHide={() => setCobroVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setCobroVisible(false)} disabled={cobrando} />
                        <Button label={ETIQUETA_COBRAR} icon="pi pi-check" onClick={() => void cobrar()} loading={cobrando} />
                    </>
                }
            >
                {facturaACobrar && (
                    <div className="grid formgrid">
                        <div className="col-12">
                            <div className="surface-100 border-round p-3 flex flex-wrap justify-content-between gap-2">
                                <span className="font-bold">{facturaACobrar.codigo}</span>
                                <span>{facturaACobrar.cliente}</span>
                                <span>
                                    Saldo pendiente <strong className="text-orange-600">{enMoneda(facturaACobrar.saldoPendiente)}</strong>
                                </span>
                            </div>
                        </div>

                        {/* Criterio 2 — una línea por forma de pago; se pueden combinar. */}
                        {lineasDeCobro.map((linea, indice) => (
                            <React.Fragment key={indice}>
                                <div className="field col-12 md:col-4">
                                    <label htmlFor={`formaPago${indice}`}>
                                        Forma de pago <span className="text-red-500">*</span>
                                    </label>
                                    <Dropdown
                                        inputId={`formaPago${indice}`}
                                        value={linea.formaPagoId}
                                        options={formasDePago}
                                        optionLabel="nombre"
                                        optionValue="formaPagoId"
                                        placeholder="Elegí"
                                        onChange={(evento) => cambiarLinea(indice, { formaPagoId: evento.value ?? null })}
                                        className="w-full"
                                    />
                                </div>

                                <div className="field col-12 md:col-3">
                                    <label htmlFor={`montoPago${indice}`}>Monto</label>
                                    <InputNumber
                                        inputId={`montoPago${indice}`}
                                        value={linea.monto}
                                        onValueChange={(evento) => cambiarLinea(indice, { monto: evento.value ?? null })}
                                        mode="currency"
                                        currency="CRC"
                                        locale="es-CR"
                                        min={0}
                                        className="w-full"
                                    />
                                </div>

                                <div className="field col-12 md:col-4">
                                    <label htmlFor={`refPago${indice}`}>Referencia</label>
                                    <InputText
                                        id={`refPago${indice}`}
                                        value={linea.numeroReferencia}
                                        onChange={(evento) => cambiarLinea(indice, { numeroReferencia: evento.target.value })}
                                        className="w-full"
                                    />
                                </div>

                                <div className="field col-12 md:col-1 flex align-items-end">
                                    {lineasDeCobro.length > 1 && (
                                        <Button
                                            icon="pi pi-trash"
                                            rounded
                                            text
                                            severity="danger"
                                            onClick={() => setLineasDeCobro((previas) => previas.filter((__, posicion) => posicion !== indice))}
                                        />
                                    )}
                                </div>
                            </React.Fragment>
                        ))}

                        <div className="col-12 flex flex-wrap align-items-center justify-content-between gap-2">
                            <Button
                                label="Agregar forma de pago"
                                icon="pi pi-plus"
                                outlined
                                size="small"
                                onClick={() => setLineasDeCobro((previas) => [...previas, { formaPagoId: null, monto: null, numeroReferencia: '' }])}
                            />
                            {/* El total es **derivado de las líneas**: no hay un campo que quede sin confirmar (§11.2). */}
                            <span>
                                Total del pago <strong>{enMoneda(totalDelCobro)}</strong>
                            </span>
                        </div>

                        <div className="field col-12">
                            <label htmlFor="observacionesCobro">Observaciones</label>
                            <InputTextarea
                                id="observacionesCobro"
                                value={observacionesCobro}
                                onChange={(evento) => setObservacionesCobro(evento.target.value)}
                                rows={2}
                                maxLength={300}
                                className="w-full"
                                autoResize
                            />
                        </div>

                        {errorCobro && (
                            <div className="col-12">
                                <Message severity="error" className="w-full justify-content-start" text={errorCobro} />
                            </div>
                        )}

                        <div className="col-12">
                            <Message severity="info" className="w-full justify-content-start mb-2" text={AVISO_COMBINADO_SIN_AGRUPAR} />
                            <Message severity="info" className="w-full justify-content-start" text={AVISO_CREDITO} />
                        </div>
                    </div>
                )}
            </Dialog>
        </div>
    );
};

export default FacturasPage;
