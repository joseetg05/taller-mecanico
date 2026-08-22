'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Compra, FormaDePago, LineaDeCompraNueva, ModalidadDeCompra, Producto, Proveedor } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_FORMA_DE_PAGO,
    AVISO_MOTIVO_EN_BITACORA,
    AVISO_REVIERTE_INVENTARIO,
    CLAVE_ANULAR,
    CONFIRMAR_ANULACION,
    ESTADO_ANULADA,
    ESTADO_CONFIRMADA,
    LARGO_MOTIVO_ANULACION,
    MENSAJE_ANULACION_FALLIDA,
    MENSAJE_COMPRA_ANULADA,
    MENSAJE_MOTIVO_ANULACION_REQUERIDO,
    CONFIRMAR_COMPRA,
    ESTADO_PENDIENTE,
    MENSAJE_COMPRA_CONFIRMADA,
    MENSAJE_CONFIRMACION_FALLIDA,
    severidadDeEstado,
    AVISO_SIN_INVENTARIO,
    LARGO_NUM_FACTURA,
    LARGO_REFERENCIA,
    MENSAJE_ABONO_SUPERA_TOTAL,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_COMPRA_REGISTRADA,
    MENSAJE_FORMA_PAGO_REQUERIDA,
    MENSAJE_GUARDADO_FALLIDO,
    MENSAJE_SIN_COMPRAS,
    MENSAJE_SIN_COMPRAS_FILTRADAS,
    MENSAJE_SIN_LINEAS,
    MODALIDADES,
    TITULO_COMPRAS,
    etiquetaDeModalidad,
    severidadDeModalidad
} from '../../../data/compras';
import { ErrorDeNegocio, ErrorHttp, comprasService, productosService, proveedoresService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const enMoneda = (valor: number): string => valor.toLocaleString('es-CR', { style: 'currency', currency: 'CRC', minimumFractionDigits: 2 });
const enFecha = (iso: string | null): string => (iso ? new Date(iso).toLocaleDateString('es-CR') : '—');

/**
 * El instante que corresponde al día elegido, **en hora del taller**.
 *
 * **No se manda `'2026-08-22'` a secas**, y esto costó un defecto real: una cadena de sólo fecha la
 * interpreta JavaScript como **medianoche UTC**, que en UTC-6 son las 18:00 del día anterior. La compra
 * registrada el 22 aparecía fechada el 21.
 *
 * Mandando el `Date` del calendario —que ya está en medianoche local— su `toISOString()` da las 06:00Z,
 * que vuelve a leerse como el día 22 en el taller. `Compras.Fecha` es `datetime2`, o sea un instante:
 * si fuera una columna `date` no habría que convertir nada (§11.3).
 */
const instanteDelDia = (valor: Date | null): string | undefined => (valor ? valor.toISOString() : undefined);

interface LineaEnEdicion extends LineaDeCompraNueva {
    /** Sólo para mostrar mientras se arma la compra; lo que se manda es `productoId`. */
    nombre: string;
}

/**
 * Registro de compras (#97).
 *
 * **Abre el módulo** y es el primer documento del proyecto que suma dinero hacia afuera.
 *
 * Dos cosas que no se ven en la pantalla y conviene saber:
 *
 * 1. **La forma de pago no va en la compra**, va en el pago. `Compras` no tiene `FormaPagoID`; una
 *    compra a crédito se paga en varios abonos, cada uno con su forma.
 * 2. **La modalidad no se guarda**: se deriva del saldo. Acá sólo decide qué pago se crea.
 *
 * Y los totales los calcula **el procedimiento**: lo que se muestra en vivo es una previsualización
 * con la misma fórmula, no la fuente de verdad.
 */
const ComprasPage = () => {
    const toast = useRef<Toast>(null);
    const permisos = usePermisos('compras');
    const puedeRegistrar = permisos.tiene('compras/registrar');
    /* #99: clave propia. Quien registra compras no es necesariamente quien puede deshacerlas. */
    const puedeAnular = permisos.tiene(CLAVE_ANULAR);

    const [compras, setCompras] = useState<Compra[]>([]);
    const [proveedores, setProveedores] = useState<Proveedor[]>([]);
    const [productos, setProductos] = useState<Producto[]>([]);
    const [formasDePago, setFormasDePago] = useState<FormaDePago[]>([]);
    const [cargando, setCargando] = useState(true);
    const [busqueda, setBusqueda] = useState('');

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [proveedorId, setProveedorId] = useState<number | null>(null);
    const [numFactura, setNumFactura] = useState('');
    const [fecha, setFecha] = useState<Date | null>(new Date());
    const [impuestos, setImpuestos] = useState<number | null>(13);
    const [descuentos, setDescuentos] = useState<number | null>(0);
    const [modalidad, setModalidad] = useState<ModalidadDeCompra>('credito');
    const [montoAbonado, setMontoAbonado] = useState<number | null>(null);
    const [formaPagoId, setFormaPagoId] = useState<number | null>(null);
    const [numeroReferencia, setNumeroReferencia] = useState('');
    const [lineas, setLineas] = useState<LineaEnEdicion[]>([]);
    const [productoElegido, setProductoElegido] = useState<number | null>(null);
    const [cantidad, setCantidad] = useState<number | null>(null);
    const [costoUnitario, setCostoUnitario] = useState<number | null>(null);
    const [errores, setErrores] = useState<Record<string, string>>({});
    const [guardando, setGuardando] = useState(false);

    /*
     * #99 — el diálogo de anulación. **Un `Dialog` y no `confirmDialog`**: el criterio 2 pide
     * confirmación **y** motivo, y `confirmDialog` no puede hospedar un campo obligatorio (§11.4).
     */
    const [anulacionVisible, setAnulacionVisible] = useState(false);
    const [compraAAnular, setCompraAAnular] = useState<Compra | null>(null);
    const [motivoAnulacion, setMotivoAnulacion] = useState('');
    const [errorMotivo, setErrorMotivo] = useState<string | null>(null);
    const [anulando, setAnulando] = useState(false);

    /* §11.1: `filters` con `global` envuelto en `useMemo`. Con `globalFilter` a secas la grilla revienta. */
    const filtros = useMemo<DataTableFilterMeta>(
        () => ({ global: { value: busqueda, matchMode: FilterMatchMode.CONTAINS } }),
        [busqueda]
    );

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            const [listaCompras, listaProveedores, listaProductos, listaFormas] = await Promise.all([
                comprasService.listar(),
                /* Sólo activos: el criterio 4 del #94 dice que un desactivado no se ofrece en compras nuevas. */
                proveedoresService.listar(true),
                productosService.listar(),
                comprasService.listarFormasDePago()
            ]);

            setCompras(listaCompras);
            setProveedores(listaProveedores);
            setProductos(listaProductos);
            setFormasDePago(listaFormas);
        } catch {
            toast.current?.show({ severity: 'error', summary: MENSAJE_CARGA_FALLIDA, life: 5000 });
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    /**
     * §2.c — el costo del proveedor es **una sugerencia**.
     *
     * Se trae al elegir el producto para no escribirlo a mano, pero lo que se guarda es lo que quede en
     * el campo: el costo queda congelado en la línea y no sigue al precio del proveedor.
     */
    const sugerirCosto = useCallback(
        async (idProducto: number) => {
            if (!proveedorId) {
                return;
            }

            try {
                const asociados = await proveedoresService.listarProductos(proveedorId);
                const sugerido = asociados.find((asociado) => asociado.productoId === idProducto);

                if (sugerido) {
                    setCostoUnitario(sugerido.precioCompra);
                }
            } catch {
                /* Sin sugerencia se escribe a mano: no es un error que valga interrumpir el alta. */
            }
        },
        [proveedorId]
    );

    /* Previsualización con **la misma fórmula del procedimiento**. La fuente de verdad es la base. */
    const previsualizacion = useMemo(() => {
        const subtotal = lineas.reduce((suma, linea) => suma + linea.cantidad * linea.costoUnitario, 0);
        const montoDescuentos = Math.round(subtotal * ((descuentos ?? 0) / 100) * 100) / 100;
        /* El descuento se aplica **antes** del impuesto: al revés cobraría impuesto sobre lo no pagado. */
        const montoImpuestos = Math.round((subtotal - montoDescuentos) * ((impuestos ?? 0) / 100) * 100) / 100;

        return { subtotal, montoDescuentos, montoImpuestos, total: subtotal - montoDescuentos + montoImpuestos };
    }, [lineas, impuestos, descuentos]);

    const limpiar = () => {
        setProveedorId(null);
        setNumFactura('');
        setFecha(new Date());
        setImpuestos(13);
        setDescuentos(0);
        setModalidad('credito');
        setMontoAbonado(null);
        setFormaPagoId(null);
        setNumeroReferencia('');
        setLineas([]);
        setProductoElegido(null);
        setCantidad(null);
        setCostoUnitario(null);
        setErrores({});
    };

    const agregarLinea = () => {
        if (!productoElegido || !cantidad || costoUnitario === null) {
            return;
        }

        const producto = productos.find((candidato) => candidato.id === productoElegido);

        setLineas((previas) => [...previas, { productoId: productoElegido, cantidad, costoUnitario, nombre: producto?.nombre ?? '' }]);
        setProductoElegido(null);
        setCantidad(null);
        setCostoUnitario(null);
        setErrores((previos) => {
            const { lineas: _descartado, ...resto } = previos;

            return resto;
        });
    };

    const guardar = async () => {
        const nuevos: Record<string, string> = {};

        /* Criterio 3, con el literal exacto. La API valida igual: esto evita ir y volver. */
        if (!proveedorId) {
            nuevos.proveedor = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (lineas.length === 0) {
            nuevos.lineas = MENSAJE_SIN_LINEAS;
        }

        if (modalidad === 'parcial') {
            if (!montoAbonado || montoAbonado <= 0) {
                nuevos.montoAbonado = MENSAJE_CAMPOS_OBLIGATORIOS;
            } else if (montoAbonado > previsualizacion.total) {
                /* La misma regla del procedimiento: sin ella el saldo quedaría negativo. */
                nuevos.montoAbonado = MENSAJE_ABONO_SUPERA_TOTAL;
            }
        }

        if (modalidad !== 'credito' && !formaPagoId) {
            nuevos.formaPago = MENSAJE_FORMA_PAGO_REQUERIDA;
        }

        if (Object.keys(nuevos).length > 0) {
            setErrores(nuevos);
            return;
        }

        setGuardando(true);

        try {
            const registrada = await comprasService.crear({
                proveedorId: proveedorId as number,
                lineas: lineas.map(({ productoId, cantidad: unidades, costoUnitario: costo }) => ({ productoId, cantidad: unidades, costoUnitario: costo })),
                numFacturaProveedor: numFactura.trim() || undefined,
                fecha: instanteDelDia(fecha),
                impuestos: impuestos ?? 0,
                descuentos: descuentos ?? 0,
                modalidad,
                montoAbonado: modalidad === 'parcial' ? (montoAbonado as number) : undefined,
                formaPagoId: modalidad === 'credito' ? undefined : (formaPagoId as number),
                numeroReferencia: numeroReferencia.trim() || undefined
            });

            /* Criterio 5, literal exacto, con el consecutivo que generó la base. */
            toast.current?.show({ severity: 'success', summary: MENSAJE_COMPRA_REGISTRADA, detail: registrada.codigo, life: 6000 });
            setDialogoVisible(false);
            limpiar();
            await cargar();
        } catch (excepcion) {
            /* El diálogo **no se cierra**: el usuario corrige sin volver a armar la compra entera. */
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_GUARDADO_FALLIDO,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 8000
            });
        } finally {
            setGuardando(false);
        }
    };

    /**
     * #98 — confirma la compra y actualiza el inventario.
     *
     * `confirmDialog` **con `maxWidth`** (§11.4) y sin campos dentro: acá no se pide nada, sólo se
     * confirma. El aviso dice que la operación no se deshace desde esta pantalla, porque revertirla es
     * anular la compra (#99).
     */
    const confirmar = (compra: Compra) => {
        confirmDialog({
            message: CONFIRMAR_COMPRA,
            header: compra.codigo,
            icon: 'pi pi-exclamation-triangle',
            style: { maxWidth: '32rem' },
            acceptLabel: 'Confirmar',
            rejectLabel: 'Cancelar',
            accept: async () => {
                try {
                    await comprasService.confirmar(compra.id);
                    /* Criterio 4, literal exacto. */
                    toast.current?.show({ severity: 'success', summary: MENSAJE_COMPRA_CONFIRMADA, detail: compra.codigo, life: 6000 });
                    await cargar();
                } catch (excepcion) {
                    /* Criterio 5, literal exacto, con el detalle del rechazo debajo. */
                    toast.current?.show({
                        severity: 'error',
                        summary: MENSAJE_CONFIRMACION_FALLIDA,
                        detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                        life: 8000
                    });
                }
            }
        });
    };

    const abrirAnulacion = (compra: Compra) => {
        setCompraAAnular(compra);
        setMotivoAnulacion('');
        setErrorMotivo(null);
        setAnulacionVisible(true);
    };

    const anular = async () => {
        const motivo = motivoAnulacion.trim();

        if (!motivo) {
            setErrorMotivo(MENSAJE_MOTIVO_ANULACION_REQUERIDO);
            return;
        }

        if (!compraAAnular) {
            return;
        }

        setAnulando(true);

        try {
            await comprasService.anular(compraAAnular.id, motivo);
            /* Criterio 5, literal exacto. */
            toast.current?.show({ severity: 'success', summary: MENSAJE_COMPRA_ANULADA, detail: compraAAnular.codigo, life: 6000 });
            setAnulacionVisible(false);
            await cargar();
        } catch (excepcion) {
            /*
             * El diálogo **no se cierra**: si faltó la autorización del criterio 4, el mensaje lo dice
             * y quien tenga el permiso puede reintentar sin volver a escribir el motivo.
             */
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_ANULACION_FALLIDA,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 10000
            });
        } finally {
            setAnulando(false);
        }
    };

    const cabecera = (
        <div className="flex flex-wrap align-items-center justify-content-between gap-2">
            <h5 className="m-0">{TITULO_COMPRAS}</h5>
            <div className="flex gap-2">
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={busqueda} onChange={(evento) => setBusqueda(evento.target.value)} placeholder="Buscar compra" />
                </span>
                {puedeRegistrar && (
                    <Button
                        label="Nueva compra"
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
            <ConfirmDialog />
            <div className="col-12">
                <div className="card">
                    <DataTable
                        value={compras}
                        loading={cargando}
                        dataKey="id"
                        header={cabecera}
                        filters={filtros}
                        globalFilterFields={['codigo', 'proveedor', 'numFacturaProveedor', 'estado']}
                        emptyMessage={busqueda ? MENSAJE_SIN_COMPRAS_FILTRADAS : MENSAJE_SIN_COMPRAS}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        responsiveLayout="scroll"
                    >
                        <Column field="codigo" header="Número" sortable style={{ minWidth: '10rem' }} />
                        <Column field="proveedor" header="Proveedor" sortable style={{ minWidth: '14rem' }} />
                        <Column field="numFacturaProveedor" header="Factura" body={(fila: Compra) => fila.numFacturaProveedor ?? '—'} style={{ minWidth: '9rem' }} />
                        <Column header="Fecha" body={(fila: Compra) => enFecha(fila.fecha)} sortable sortField="fecha" style={{ minWidth: '9rem' }} />
                        <Column header="Total" body={(fila: Compra) => enMoneda(fila.total)} style={{ minWidth: '10rem' }} />
                        <Column
                            header="Saldo"
                            style={{ minWidth: '10rem' }}
                            body={(fila: Compra) => (fila.saldoPendiente > 0 ? <strong className="text-orange-600">{enMoneda(fila.saldoPendiente)}</strong> : enMoneda(0))}
                        />
                        <Column
                            header="Modalidad"
                            style={{ minWidth: '10rem' }}
                            /* Derivada del saldo por la base: la pantalla sólo la rotula. */
                            body={(fila: Compra) => <Tag severity={severidadDeModalidad(fila.modalidad)} value={etiquetaDeModalidad(fila.modalidad)} />}
                        />
                        <Column
                            field="estado"
                            header="Estado"
                            sortable
                            style={{ minWidth: '12rem' }}
                            body={(fila: Compra) => <Tag severity={severidadDeEstado(fila.estado)} value={fila.estado ?? '—'} />}
                        />
                        <Column
                            header="Acciones"
                            style={{ minWidth: '15rem' }}
                            body={(fila: Compra) =>
                                /*
                                 * El botón se ofrece **sólo en `Pendiente de confirmación`**: la API lo
                                 * rechaza igual, pero ofrecer una acción que va a fallar confunde (§6.4).
                                 */
                                <div className="flex gap-2">
                                    {puedeRegistrar && fila.estado === ESTADO_PENDIENTE && (
                                        <Button icon="pi pi-check" label="Confirmar" size="small" outlined onClick={() => confirmar(fila)} />
                                    )}
                                    {/*
                                     * Criterio 1: **el botón sólo con el permiso**, y sólo si no está
                                     * ya anulada. La API rechaza igual con 403; esto evita ofrecer una
                                     * acción que va a fallar (§6.4).
                                     */}
                                    {puedeAnular && fila.estado !== ESTADO_ANULADA && (
                                        <Button icon="pi pi-ban" label="Anular" size="small" outlined severity="danger" onClick={() => abrirAnulacion(fila)} />
                                    )}
                                </div>
                            }
                        />
                    </DataTable>
                </div>
            </div>

            <Dialog
                header="Nueva compra"
                visible={dialogoVisible}
                style={{ width: '58rem' }}
                modal
                onHide={() => setDialogoVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setDialogoVisible(false)} disabled={guardando} />
                        <Button label="Registrar" icon="pi pi-check" onClick={() => void guardar()} loading={guardando} />
                    </>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-5">
                        <label htmlFor="proveedor">
                            Proveedor <span className="text-red-500">*</span>
                        </label>
                        <Dropdown
                            inputId="proveedor"
                            value={proveedorId}
                            options={proveedores}
                            optionLabel="razonSocial"
                            optionValue="id"
                            filter
                            showClear
                            placeholder="Elegí un proveedor"
                            onChange={(evento) => setProveedorId(evento.value ?? null)}
                            className={`w-full ${errores.proveedor ? 'p-invalid' : ''}`}
                        />
                        {errores.proveedor && <small className="p-error">{errores.proveedor}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="numFactura">Factura del proveedor</label>
                        <InputText id="numFactura" value={numFactura} onChange={(evento) => setNumFactura(evento.target.value)} maxLength={LARGO_NUM_FACTURA} className="w-full" />
                    </div>

                    <div className="field col-12 md:col-3">
                        <label htmlFor="fecha">Fecha</label>
                        <Calendar inputId="fecha" value={fecha} onChange={(evento) => setFecha((evento.value as Date) ?? null)} dateFormat="yy-mm-dd" showIcon className="w-full" />
                    </div>

                    {/* ---- Las líneas ---- */}
                    <div className="col-12">
                        <h6 className="mt-2 mb-2">Productos</h6>
                    </div>

                    <div className="field col-12 md:col-5">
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

                                if (evento.value) {
                                    void sugerirCosto(evento.value);
                                }
                            }}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-2">
                        <label htmlFor="cantidad">Cantidad</label>
                        {/* §11.2: `InputNumber` confirma **al perder el foco**. `onValueChange` es el evento correcto. */}
                        <InputNumber inputId="cantidad" value={cantidad} onValueChange={(evento) => setCantidad(evento.value ?? null)} min={0} minFractionDigits={0} className="w-full" />
                    </div>

                    <div className="field col-12 md:col-3">
                        <label htmlFor="costo">Costo unitario</label>
                        <InputNumber
                            inputId="costo"
                            value={costoUnitario}
                            onValueChange={(evento) => setCostoUnitario(evento.value ?? null)}
                            mode="currency"
                            currency="CRC"
                            locale="es-CR"
                            min={0}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-2 flex align-items-end">
                        <Button label="Agregar" icon="pi pi-plus" outlined onClick={agregarLinea} disabled={!productoElegido || !cantidad || costoUnitario === null} className="w-full" />
                    </div>

                    <div className="col-12">
                        <DataTable value={lineas} dataKey="productoId" emptyMessage={MENSAJE_SIN_LINEAS} className={errores.lineas ? 'p-invalid' : ''}>
                            <Column field="nombre" header="Producto" />
                            <Column field="cantidad" header="Cantidad" />
                            <Column header="Costo" body={(fila: LineaEnEdicion) => enMoneda(fila.costoUnitario)} />
                            <Column header="Importe" body={(fila: LineaEnEdicion) => enMoneda(fila.cantidad * fila.costoUnitario)} />
                            <Column
                                header=""
                                body={(_fila: LineaEnEdicion, opciones) => (
                                    <Button
                                        icon="pi pi-trash"
                                        rounded
                                        text
                                        severity="danger"
                                        onClick={() => setLineas((previas) => previas.filter((__, indice) => indice !== opciones.rowIndex))}
                                    />
                                )}
                            />
                        </DataTable>
                        {errores.lineas && <small className="p-error">{errores.lineas}</small>}
                    </div>

                    {/* ---- Totales ---- */}
                    <div className="field col-12 md:col-3">
                        <label htmlFor="impuestos">Impuestos (%)</label>
                        <InputNumber inputId="impuestos" value={impuestos} onValueChange={(evento) => setImpuestos(evento.value ?? null)} min={0} max={100} suffix=" %" className="w-full" />
                    </div>

                    <div className="field col-12 md:col-3">
                        <label htmlFor="descuentos">Descuentos (%)</label>
                        <InputNumber inputId="descuentos" value={descuentos} onValueChange={(evento) => setDescuentos(evento.value ?? null)} min={0} max={100} suffix=" %" className="w-full" />
                    </div>

                    <div className="col-12 md:col-6">
                        {/* Previsualización: la fuente de verdad es el procedimiento. */}
                        <div className="surface-100 border-round p-3">
                            <div className="flex justify-content-between">
                                <span>Subtotal</span>
                                <span>{enMoneda(previsualizacion.subtotal)}</span>
                            </div>
                            <div className="flex justify-content-between">
                                <span>Descuentos</span>
                                <span>-{enMoneda(previsualizacion.montoDescuentos)}</span>
                            </div>
                            <div className="flex justify-content-between">
                                <span>Impuestos</span>
                                <span>{enMoneda(previsualizacion.montoImpuestos)}</span>
                            </div>
                            <div className="flex justify-content-between font-bold mt-2 pt-2 border-top-1 surface-border">
                                <span>Total</span>
                                <span>{enMoneda(previsualizacion.total)}</span>
                            </div>
                        </div>
                    </div>

                    {/* ---- Modalidad ---- */}
                    <div className="col-12">
                        <h6 className="mt-3 mb-2">Modalidad de pago</h6>
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="modalidad">Modalidad</label>
                        <Dropdown
                            inputId="modalidad"
                            value={modalidad}
                            options={MODALIDADES}
                            onChange={(evento) => setModalidad(evento.value as ModalidadDeCompra)}
                            className="w-full"
                        />
                    </div>

                    {modalidad === 'parcial' && (
                        <div className="field col-12 md:col-3">
                            <label htmlFor="abono">
                                Monto abonado <span className="text-red-500">*</span>
                            </label>
                            <InputNumber
                                inputId="abono"
                                value={montoAbonado}
                                onValueChange={(evento) => setMontoAbonado(evento.value ?? null)}
                                mode="currency"
                                currency="CRC"
                                locale="es-CR"
                                min={0}
                                className={`w-full ${errores.montoAbonado ? 'p-invalid' : ''}`}
                            />
                            {errores.montoAbonado && <small className="p-error">{errores.montoAbonado}</small>}
                        </div>
                    )}

                    {modalidad !== 'credito' && (
                        <>
                            <div className="field col-12 md:col-3">
                                <label htmlFor="formaPago">
                                    Forma de pago <span className="text-red-500">*</span>
                                </label>
                                {/* Los ids **vienen del servidor** (§11.5): los del front no son los de la base. */}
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

                            <div className="field col-12 md:col-2">
                                <label htmlFor="referencia">Referencia</label>
                                <InputText id="referencia" value={numeroReferencia} onChange={(evento) => setNumeroReferencia(evento.target.value)} maxLength={LARGO_REFERENCIA} className="w-full" />
                            </div>
                        </>
                    )}

                    <div className="col-12">
                        <Message severity="info" className="w-full justify-content-start mb-2" text={AVISO_FORMA_DE_PAGO} />
                        <Message severity="warn" className="w-full justify-content-start" text={AVISO_SIN_INVENTARIO} />
                    </div>
                </div>
            </Dialog>

            {/*
              * #99 — la anulación. `Dialog` y no `confirmDialog`, porque el criterio 2 pide
              * confirmación **y** un motivo obligatorio, y `confirmDialog` no valida campos (§11.4).
              */}
            <Dialog
                header={compraAAnular?.codigo ?? ''}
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
                        <p className="mt-0 font-medium">{CONFIRMAR_ANULACION}</p>
                    </div>

                    {/* Quien anula una compra confirmada tiene que saber que esto mueve existencias. */}
                    {compraAAnular?.estado === ESTADO_CONFIRMADA && (
                        <div className="col-12">
                            <Message severity="warn" className="w-full justify-content-start mb-2" text={AVISO_REVIERTE_INVENTARIO} />
                        </div>
                    )}

                    <div className="field col-12">
                        <label htmlFor="motivoAnulacion">
                            Motivo <span className="text-red-500">*</span>
                        </label>
                        <InputTextarea
                            id="motivoAnulacion"
                            value={motivoAnulacion}
                            onChange={(evento) => {
                                setMotivoAnulacion(evento.target.value);
                                setErrorMotivo(null);
                            }}
                            rows={3}
                            maxLength={LARGO_MOTIVO_ANULACION}
                            className={`w-full ${errorMotivo ? 'p-invalid' : ''}`}
                            autoResize
                        />
                        {errorMotivo && <small className="p-error">{errorMotivo}</small>}
                    </div>

                    <div className="col-12">
                        <Message severity="info" className="w-full justify-content-start" text={AVISO_MOTIVO_EN_BITACORA} />
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default ComprasPage;
