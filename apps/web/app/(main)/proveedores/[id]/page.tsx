'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { TabPanel, TabView } from 'primereact/tabview';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Calendar } from 'primereact/calendar';
import { CompraDelProveedor, ContactoDelProveedor, ContactoNuevo, PaginaDeCompras, Producto, ProductoDelProveedor, Proveedor, SaldosDelProveedor } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../../data/errores';
import { DataTablePageEvent } from 'primereact/datatable';
import {
    ANCHO_CONFIRMACION,
    AVISO_SIN_VENCIMIENTO,
    DIAS_PARA_DESTACAR,
    ETIQUETA_TOTAL_ADEUDADO,
    MENSAJE_INFO_PROVEEDOR_FALLIDA,
    MENSAJE_SIN_COMPRAS,
    MENSAJE_SIN_COMPRAS_FILTRADAS,
    MENSAJE_SIN_SALDO,
    TITULO_COMPRAS,
    TITULO_SALDOS,
    AVISO_PRINCIPAL_DERIVADO,
    CONFIRMAR_DESASOCIAR,
    CONFIRMAR_ELIMINAR_CONTACTO,
    ETIQUETA_PRINCIPAL,
    LARGO_CONTACTO_CARGO,
    LARGO_CONTACTO_NOMBRE,
    LARGO_CORREO,
    LARGO_TELEFONO,
    MENSAJE_ASOCIACION_FALLIDA,
    MENSAJE_CONTACTO_ELIMINADO,
    MENSAJE_CONTACTO_FALLIDO,
    MENSAJE_CONTACTO_GUARDADO,
    MENSAJE_CONTACTO_SIN_NOMBRE,
    MENSAJE_DETALLE_FALLIDO,
    MENSAJE_PRECIO_ACTUALIZADO,
    MENSAJE_PRODUCTO_ASOCIADO,
    MENSAJE_PRODUCTO_DESASOCIADO,
    MENSAJE_SIN_CONTACTOS,
    MENSAJE_SIN_PRODUCTOS_ASOCIADOS,
    TITULO_CONTACTOS,
    TITULO_PRODUCTOS_SUMINISTRADOS
} from '../../../../data/proveedores';
import { ErrorDeNegocio, ErrorHttp, productosService, proveedoresService } from '../../../../services';
import { usePermisos } from '../../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const enMoneda = (valor: number): string => valor.toLocaleString('es-CR', { style: 'currency', currency: 'CRC', minimumFractionDigits: 2 });

const soloFecha = (valor: Date | null): string | undefined => {
    if (!valor) {
        return undefined;
    }

    const mes = String(valor.getMonth() + 1).padStart(2, '0');
    const dia = String(valor.getDate()).padStart(2, '0');

    /* El día del taller tal cual: el borde a UTC lo traduce el procedimiento. */
    return `${valor.getFullYear()}-${mes}-${dia}`;
};

/*
 * Sólo la fecha, sin desplazarla por la zona horaria del navegador (mismo arreglo de
 * `garantias/page.tsx`, `deDia`): `new Date(iso)` interpreta un ISO sin hora local como medianoche
 * UTC, y `toLocaleDateString` la vuelve a convertir a la zona del navegador — en cualquier zona
 * detrás de UTC (Costa Rica, UTC-6) eso muestra el día anterior.
 */
const enFecha = (iso: string | null): string => {
    if (!iso) return '—';
    const [anio, mes, dia] = iso.slice(0, 10).split('-').map(Number);
    return new Date(anio, mes - 1, dia).toLocaleDateString('es-CR');
};

const CONTACTO_VACIO: ContactoNuevo = { nombre: '', cargo: '', telefono: '', correo: '' };

/**
 * Detalle del proveedor: productos suministrados y contactos (#95).
 *
 * **Las dos pestañas están completas.** El documento del #95 §2.a da la de contactos por bloqueada
 * porque «la tabla no existe»; `ContactosProveedor` sí existe —con el nombre singular que el propio
 * criterio 2 usa— y lo único que le falta es `EsPrincipal` y `Estado`.
 */
const DetalleProveedorPage = () => {
    const toast = useRef<Toast>(null);
    const router = useRouter();
    const parametros = useParams();
    const proveedorId = Number(parametros?.id);
    const permisos = usePermisos('proveedores');
    const puedeModificar = permisos.tiene('proveedores/modificar');

    const [proveedor, setProveedor] = useState<Proveedor | null>(null);
    const [asociados, setAsociados] = useState<ProductoDelProveedor[]>([]);
    const [contactos, setContactos] = useState<ContactoDelProveedor[]>([]);
    const [catalogo, setCatalogo] = useState<Producto[]>([]);
    const [cargando, setCargando] = useState(true);

    const [productoElegido, setProductoElegido] = useState<number | null>(null);
    const [precioCompra, setPrecioCompra] = useState<number | null>(null);
    const [asignando, setAsignando] = useState(false);

    /* #96 — sólo lectura. Se cargan aparte del detalle para que un fallo acá no tumbe las otras pestañas. */
    const [compras, setCompras] = useState<PaginaDeCompras | null>(null);
    const [saldos, setSaldos] = useState<SaldosDelProveedor | null>(null);
    const [primeraCompra, setPrimeraCompra] = useState(0);
    const [desde, setDesde] = useState<Date | null>(null);
    const [hasta, setHasta] = useState<Date | null>(null);
    const [soloConSaldo, setSoloConSaldo] = useState(false);
    const [cargandoCompras, setCargandoCompras] = useState(false);
    /* Se guarda para poder ofrecer **Reintentar** (criterio 5), no sólo para pintar el mensaje. */
    const [falloCompras, setFalloCompras] = useState(false);

    const [contactoVisible, setContactoVisible] = useState(false);
    const [contactoEditando, setContactoEditando] = useState<ContactoDelProveedor | null>(null);
    const [formularioContacto, setFormularioContacto] = useState<ContactoNuevo>(CONTACTO_VACIO);
    const [errorContacto, setErrorContacto] = useState<string | null>(null);
    const [guardandoContacto, setGuardandoContacto] = useState(false);

    const cargar = useCallback(async () => {
        if (!Number.isFinite(proveedorId)) {
            return;
        }

        setCargando(true);

        try {
            const [detalle, productos, listaContactos, listaCatalogo] = await Promise.all([
                proveedoresService.obtener(proveedorId),
                proveedoresService.listarProductos(proveedorId),
                proveedoresService.listarContactos(proveedorId),
                productosService.listar()
            ]);

            setProveedor(detalle);
            setAsociados(productos);
            setContactos(listaContactos);
            setCatalogo(listaCatalogo);
        } catch {
            toast.current?.show({ severity: 'error', summary: MENSAJE_DETALLE_FALLIDO, life: 5000 });
        } finally {
            setCargando(false);
        }
    }, [proveedorId]);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    const TAMANIO_COMPRAS = 10;

    /**
     * #96, criterios 1, 2 y 3.
     *
     * Las dos lecturas van juntas: el total adeudado sale del servidor y **no se recalcula sumando la
     * página**, que es el defecto que el §2.c señala y que este proyecto ya pagó tres veces.
     */
    const cargarCompras = useCallback(
        async (primera: number) => {
            if (!Number.isFinite(proveedorId)) {
                return;
            }

            setCargandoCompras(true);
            setFalloCompras(false);

            try {
                const [pagina, resumen] = await Promise.all([
                    proveedoresService.listarCompras(proveedorId, {
                        desde: soloFecha(desde),
                        hasta: soloFecha(hasta),
                        soloConSaldo,
                        pagina: Math.floor(primera / TAMANIO_COMPRAS) + 1,
                        tamanioPagina: TAMANIO_COMPRAS
                    }),
                    proveedoresService.obtenerSaldos(proveedorId)
                ]);

                setCompras(pagina);
                setSaldos(resumen);
            } catch {
                setCompras(null);
                setSaldos(null);
                setFalloCompras(true);
            } finally {
                setCargandoCompras(false);
            }
        },
        [proveedorId, desde, hasta, soloConSaldo]
    );

    useEffect(() => {
        setPrimeraCompra(0);
        void cargarCompras(0);
    }, [cargarCompras]);

    /*
     * **El desplegable no ofrece los ya asociados**, como el #67 con los mecánicos: ofrecerlos sólo
     * sirve para que el usuario choque con el rechazo del criterio 3.
     */
    const disponibles = useMemo(
        () => catalogo.filter((producto) => !asociados.some((asociado) => asociado.productoId === producto.id)),
        [catalogo, asociados]
    );

    const asignar = async () => {
        if (!productoElegido || precioCompra === null) {
            return;
        }

        setAsignando(true);

        try {
            setAsociados(await proveedoresService.asignarProducto(proveedorId, productoElegido, precioCompra));
            toast.current?.show({ severity: 'success', summary: MENSAJE_PRODUCTO_ASOCIADO, life: 4000 });
            setProductoElegido(null);
            setPrecioCompra(null);
        } catch (excepcion) {
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_ASOCIACION_FALLIDA,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 8000
            });
        } finally {
            setAsignando(false);
        }
    };

    /**
     * §2.b — corregir el precio **sin borrar la asociación**.
     *
     * `InputNumber` confirma el valor **al perder el foco** (§11.2), así que el guardado va en
     * `onValueChange` del editor de la celda, que es lo que PrimeReact dispara al terminar la edición.
     */
    const guardarPrecio = async (fila: ProductoDelProveedor, valor: number | null) => {
        if (valor === null || valor === fila.precioCompra) {
            return;
        }

        try {
            setAsociados(await proveedoresService.actualizarPrecioCompra(proveedorId, fila.productoId, valor));
            toast.current?.show({ severity: 'success', summary: MENSAJE_PRECIO_ACTUALIZADO, life: 3000 });
        } catch (excepcion) {
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_ASOCIACION_FALLIDA,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 8000
            });
            await cargar();
        }
    };

    const desasociar = (fila: ProductoDelProveedor) => {
        confirmDialog({
            message: CONFIRMAR_DESASOCIAR,
            header: fila.producto,
            icon: 'pi pi-exclamation-triangle',
            /* §11.4: sin tope de ancho se estira de borde a borde. */
            style: ANCHO_CONFIRMACION,
            acceptLabel: 'Quitar',
            rejectLabel: 'Cancelar',
            accept: async () => {
                try {
                    setAsociados(await proveedoresService.eliminarProducto(proveedorId, fila.productoId));
                    toast.current?.show({ severity: 'success', summary: MENSAJE_PRODUCTO_DESASOCIADO, life: 4000 });
                } catch (excepcion) {
                    toast.current?.show({
                        severity: 'error',
                        summary: MENSAJE_ASOCIACION_FALLIDA,
                        detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                        life: 8000
                    });
                }
            }
        });
    };

    const abrirContacto = (contacto: ContactoDelProveedor | null) => {
        setContactoEditando(contacto);
        setErrorContacto(null);
        setFormularioContacto(
            contacto
                ? { nombre: contacto.nombre, cargo: contacto.cargo ?? '', telefono: contacto.telefono ?? '', correo: contacto.correo ?? '' }
                : CONTACTO_VACIO
        );
        setContactoVisible(true);
    };

    const guardarContacto = async () => {
        if (!formularioContacto.nombre.trim()) {
            setErrorContacto(MENSAJE_CONTACTO_SIN_NOMBRE);
            return;
        }

        setGuardandoContacto(true);

        try {
            setContactos(
                contactoEditando
                    ? await proveedoresService.actualizarContacto(proveedorId, contactoEditando.id, formularioContacto)
                    : await proveedoresService.agregarContacto(proveedorId, formularioContacto)
            );

            toast.current?.show({ severity: 'success', summary: MENSAJE_CONTACTO_GUARDADO, life: 4000 });
            setContactoVisible(false);
            /* El principal puede haber cambiado, y el encabezado lo muestra. */
            await cargar();
        } catch (excepcion) {
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_CONTACTO_FALLIDO,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 8000
            });
        } finally {
            setGuardandoContacto(false);
        }
    };

    const eliminarContacto = (contacto: ContactoDelProveedor) => {
        confirmDialog({
            message: CONFIRMAR_ELIMINAR_CONTACTO,
            header: contacto.nombre,
            icon: 'pi pi-exclamation-triangle',
            style: ANCHO_CONFIRMACION,
            acceptLabel: 'Eliminar',
            acceptClassName: 'p-button-danger',
            rejectLabel: 'Cancelar',
            accept: async () => {
                try {
                    setContactos(await proveedoresService.eliminarContacto(proveedorId, contacto.id));
                    toast.current?.show({ severity: 'success', summary: MENSAJE_CONTACTO_ELIMINADO, life: 4000 });
                    await cargar();
                } catch (excepcion) {
                    toast.current?.show({
                        severity: 'error',
                        summary: MENSAJE_CONTACTO_FALLIDO,
                        detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                        life: 8000
                    });
                }
            }
        });
    };

    return (
        <div className="grid">
            <Toast ref={toast} />
            <ConfirmDialog />

            <div className="col-12">
                <div className="card">
                    <div className="flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                        <div>
                            <h5 className="m-0">{proveedor?.razonSocial ?? '—'}</h5>
                            <span className="text-500">{proveedor?.identificacion ?? ''}</span>
                        </div>
                        <Button label="Volver" icon="pi pi-arrow-left" outlined onClick={() => router.push('/proveedores')} />
                    </div>

                    <TabView>
                        <TabPanel header={TITULO_PRODUCTOS_SUMINISTRADOS}>
                            {puedeModificar && (
                                <div className="formgrid grid align-items-end mb-3">
                                    <div className="field col-12 md:col-6">
                                        <label htmlFor="producto">Producto</label>
                                        <Dropdown
                                            inputId="producto"
                                            value={productoElegido}
                                            options={disponibles}
                                            optionLabel="nombre"
                                            optionValue="id"
                                            filter
                                            showClear
                                            placeholder="Elegí un producto"
                                            onChange={(evento) => setProductoElegido(evento.value ?? null)}
                                            className="w-full"
                                            emptyMessage="No quedan productos por asociar."
                                        />
                                    </div>
                                    <div className="field col-12 md:col-4">
                                        <label htmlFor="precioCompra">Costo de referencia</label>
                                        <InputNumber
                                            inputId="precioCompra"
                                            value={precioCompra}
                                            onValueChange={(evento) => setPrecioCompra(evento.value ?? null)}
                                            mode="currency"
                                            currency="CRC"
                                            locale="es-CR"
                                            min={0}
                                            className="w-full"
                                        />
                                    </div>
                                    <div className="field col-12 md:col-2">
                                        <Button
                                            label="Asociar"
                                            icon="pi pi-plus"
                                            onClick={() => void asignar()}
                                            loading={asignando}
                                            disabled={!productoElegido || precioCompra === null}
                                            className="w-full"
                                        />
                                    </div>
                                </div>
                            )}

                            <DataTable value={asociados} loading={cargando} dataKey="productoId" emptyMessage={MENSAJE_SIN_PRODUCTOS_ASOCIADOS} responsiveLayout="scroll">
                                <Column field="codigoInterno" header="Código" style={{ minWidth: '8rem' }} />
                                <Column field="producto" header="Producto" sortable style={{ minWidth: '14rem' }} />
                                <Column
                                    field="precioCompra"
                                    header="Costo de referencia"
                                    style={{ minWidth: '13rem' }}
                                    body={(fila: ProductoDelProveedor) =>
                                        puedeModificar ? (
                                            /* §2.b: se corrige en la fila, sin borrar y volver a crear. */
                                            <InputNumber
                                                value={fila.precioCompra}
                                                onValueChange={(evento) => void guardarPrecio(fila, evento.value ?? null)}
                                                mode="currency"
                                                currency="CRC"
                                                locale="es-CR"
                                                min={0}
                                                inputClassName="w-8rem"
                                            />
                                        ) : (
                                            enMoneda(fila.precioCompra)
                                        )
                                    }
                                />
                                <Column header="Precio de venta" style={{ minWidth: '10rem' }} body={(fila: ProductoDelProveedor) => enMoneda(fila.precioVenta)} />
                                {puedeModificar && (
                                    <Column
                                        header="Acciones"
                                        style={{ minWidth: '7rem' }}
                                        body={(fila: ProductoDelProveedor) => (
                                            <Button icon="pi pi-trash" rounded outlined severity="danger" onClick={() => desasociar(fila)} tooltip="Quitar" />
                                        )}
                                    />
                                )}
                            </DataTable>
                        </TabPanel>

                        <TabPanel header={TITULO_CONTACTOS}>
                            {puedeModificar && (
                                <div className="flex justify-content-end mb-3">
                                    <Button label="Nuevo contacto" icon="pi pi-plus" onClick={() => abrirContacto(null)} />
                                </div>
                            )}

                            <DataTable value={contactos} loading={cargando} dataKey="id" emptyMessage={MENSAJE_SIN_CONTACTOS} responsiveLayout="scroll">
                                <Column
                                    field="nombre"
                                    header="Nombre"
                                    style={{ minWidth: '14rem' }}
                                    body={(fila: ContactoDelProveedor) => (
                                        <span>
                                            {fila.nombre}
                                            {fila.esPrincipal && <Tag className="ml-2" severity="info" value={ETIQUETA_PRINCIPAL} />}
                                        </span>
                                    )}
                                />
                                <Column field="cargo" header="Cargo" body={(fila: ContactoDelProveedor) => fila.cargo ?? '—'} style={{ minWidth: '10rem' }} />
                                <Column field="telefono" header="Teléfono" body={(fila: ContactoDelProveedor) => fila.telefono ?? '—'} style={{ minWidth: '9rem' }} />
                                <Column field="correo" header="Correo" body={(fila: ContactoDelProveedor) => fila.correo ?? '—'} style={{ minWidth: '13rem' }} />
                                {puedeModificar && (
                                    <Column
                                        header="Acciones"
                                        style={{ minWidth: '9rem' }}
                                        body={(fila: ContactoDelProveedor) => (
                                            <div className="flex gap-2">
                                                <Button icon="pi pi-pencil" rounded outlined onClick={() => abrirContacto(fila)} tooltip="Editar" />
                                                <Button icon="pi pi-trash" rounded outlined severity="danger" onClick={() => eliminarContacto(fila)} tooltip="Eliminar" />
                                            </div>
                                        )}
                                    />
                                )}
                            </DataTable>

                            {/* El «principal» es derivado, no elegido: conviene que se sepa. */}
                            <Message severity="info" className="w-full mt-3 justify-content-start" text={AVISO_PRINCIPAL_DERIVADO} />
                        </TabPanel>

                        <TabPanel header={TITULO_COMPRAS}>
                            {/*
                              * Criterio 5: el literal exacto **y** el botón de reintentar. Un mensaje
                              * sin salida deja al usuario recargando la página a mano.
                              */}
                            {falloCompras && (
                                <div className="flex align-items-center gap-3 mb-3">
                                    <Message severity="error" text={MENSAJE_INFO_PROVEEDOR_FALLIDA} />
                                    <Button label="Reintentar" icon="pi pi-refresh" outlined onClick={() => void cargarCompras(primeraCompra)} loading={cargandoCompras} />
                                </div>
                            )}

                            <div className="formgrid grid align-items-end mb-3">
                                <div className="field col-12 md:col-3">
                                    <label htmlFor="desde">Desde</label>
                                    <Calendar inputId="desde" value={desde} onChange={(evento) => setDesde((evento.value as Date) ?? null)} dateFormat="yy-mm-dd" showIcon showButtonBar className="w-full" />
                                </div>
                                <div className="field col-12 md:col-3">
                                    <label htmlFor="hasta">Hasta</label>
                                    <Calendar inputId="hasta" value={hasta} onChange={(evento) => setHasta((evento.value as Date) ?? null)} dateFormat="yy-mm-dd" showIcon showButtonBar className="w-full" />
                                </div>
                                <div className="field col-12 md:col-3">
                                    <Button
                                        label={soloConSaldo ? 'Viendo sólo con saldo' : 'Ver sólo con saldo'}
                                        icon={soloConSaldo ? 'pi pi-filter-fill' : 'pi pi-filter'}
                                        outlined={!soloConSaldo}
                                        onClick={() => setSoloConSaldo((previo) => !previo)}
                                        className="w-full"
                                    />
                                </div>
                            </div>

                            <DataTable
                                value={compras?.compras ?? []}
                                loading={cargandoCompras}
                                dataKey="id"
                                emptyMessage={desde || hasta || soloConSaldo ? MENSAJE_SIN_COMPRAS_FILTRADAS : MENSAJE_SIN_COMPRAS}
                                /* Paginación **del servidor**: `Compras` es de las tablas que más crecen. */
                                lazy
                                paginator
                                first={primeraCompra}
                                rows={TAMANIO_COMPRAS}
                                totalRecords={compras?.total ?? 0}
                                onPage={(evento: DataTablePageEvent) => {
                                    setPrimeraCompra(evento.first);
                                    void cargarCompras(evento.first);
                                }}
                                responsiveLayout="scroll"
                            >
                                <Column field="codigo" header="Número" style={{ minWidth: '9rem' }} />
                                <Column field="numeroFacturaProveedor" header="Factura" body={(fila: CompraDelProveedor) => fila.numeroFacturaProveedor ?? '—'} style={{ minWidth: '9rem' }} />
                                <Column header="Fecha" body={(fila: CompraDelProveedor) => enFecha(fila.fecha)} style={{ minWidth: '9rem' }} />
                                <Column header="Total" body={(fila: CompraDelProveedor) => enMoneda(fila.total)} style={{ minWidth: '9rem' }} />
                                <Column
                                    header="Saldo"
                                    style={{ minWidth: '9rem' }}
                                    body={(fila: CompraDelProveedor) =>
                                        fila.saldoPendiente > 0 ? <strong className="text-orange-600">{enMoneda(fila.saldoPendiente)}</strong> : enMoneda(0)
                                    }
                                />
                                {/* `LEFT JOIN` en el procedimiento: sin estado sale un guion, no desaparece la fila. */}
                                <Column field="estado" header="Estado" body={(fila: CompraDelProveedor) => fila.estado ?? '—'} style={{ minWidth: '9rem' }} />
                                <Column
                                    header="Antigüedad"
                                    style={{ minWidth: '9rem' }}
                                    /* Días, **sin decir «vencida»**: no hay con qué saberlo (§2.a). */
                                    body={(fila: CompraDelProveedor) => (
                                        <Tag
                                            severity={fila.saldoPendiente > 0 && fila.diasDesdeLaCompra >= DIAS_PARA_DESTACAR ? 'warning' : 'info'}
                                            value={`${fila.diasDesdeLaCompra} d`}
                                        />
                                    )}
                                />
                            </DataTable>

                            <Message severity="info" className="w-full mt-3 justify-content-start" text={AVISO_SIN_VENCIMIENTO} />
                        </TabPanel>

                        <TabPanel header={TITULO_SALDOS}>
                            {falloCompras && (
                                <div className="flex align-items-center gap-3 mb-3">
                                    <Message severity="error" text={MENSAJE_INFO_PROVEEDOR_FALLIDA} />
                                    <Button label="Reintentar" icon="pi pi-refresh" outlined onClick={() => void cargarCompras(primeraCompra)} loading={cargandoCompras} />
                                </div>
                            )}

                            <div className="flex flex-wrap gap-4 align-items-center mb-3">
                                <div>
                                    <span className="block text-500 text-sm">{ETIQUETA_TOTAL_ADEUDADO}</span>
                                    {/* **Lo suma la base.** Un `reduce` acá sumaría la página, no la deuda. */}
                                    <span className="text-2xl font-bold">{enMoneda(saldos?.totalAdeudado ?? 0)}</span>
                                </div>
                                <div>
                                    <span className="block text-500 text-sm">Compras con saldo</span>
                                    <span className="text-2xl font-bold">{saldos?.comprasConSaldo ?? 0}</span>
                                </div>
                                <div>
                                    <span className="block text-500 text-sm">Condiciones de pago</span>
                                    {/* Texto libre tal cual: lo lee la persona, no el sistema. */}
                                    <span className="text-xl">{saldos?.condicionesPago ?? '—'}</span>
                                </div>
                            </div>

                            <DataTable value={saldos?.detalle ?? []} loading={cargandoCompras} dataKey="id" emptyMessage={MENSAJE_SIN_SALDO} responsiveLayout="scroll">
                                <Column field="codigo" header="Número" style={{ minWidth: '9rem' }} />
                                <Column header="Fecha" body={(fila: CompraDelProveedor) => enFecha(fila.fecha)} style={{ minWidth: '9rem' }} />
                                <Column header="Total" body={(fila: CompraDelProveedor) => enMoneda(fila.total)} style={{ minWidth: '9rem' }} />
                                <Column header="Saldo" body={(fila: CompraDelProveedor) => <strong className="text-orange-600">{enMoneda(fila.saldoPendiente)}</strong>} style={{ minWidth: '9rem' }} />
                                <Column field="estado" header="Estado" body={(fila: CompraDelProveedor) => fila.estado ?? '—'} style={{ minWidth: '9rem' }} />
                                <Column
                                    header="Antigüedad"
                                    style={{ minWidth: '9rem' }}
                                    body={(fila: CompraDelProveedor) => (
                                        <Tag severity={fila.diasDesdeLaCompra >= DIAS_PARA_DESTACAR ? 'warning' : 'info'} value={`${fila.diasDesdeLaCompra} d`} />
                                    )}
                                />
                            </DataTable>

                            <Message severity="info" className="w-full mt-3 justify-content-start" text={AVISO_SIN_VENCIMIENTO} />
                        </TabPanel>
                    </TabView>
                </div>
            </div>

            <Dialog
                header={contactoEditando ? 'Editar contacto' : 'Nuevo contacto'}
                visible={contactoVisible}
                style={{ width: '34rem' }}
                modal
                onHide={() => setContactoVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setContactoVisible(false)} disabled={guardandoContacto} />
                        <Button label="Guardar" icon="pi pi-check" onClick={() => void guardarContacto()} loading={guardandoContacto} />
                    </>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12">
                        <label htmlFor="contactoNombre">
                            Nombre <span className="text-red-500">*</span>
                        </label>
                        <InputText
                            id="contactoNombre"
                            value={formularioContacto.nombre}
                            onChange={(evento) => {
                                setFormularioContacto((previo) => ({ ...previo, nombre: evento.target.value }));
                                setErrorContacto(null);
                            }}
                            maxLength={LARGO_CONTACTO_NOMBRE}
                            className={`w-full ${errorContacto ? 'p-invalid' : ''}`}
                        />
                        {errorContacto && <small className="p-error">{errorContacto}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="contactoCargo">Cargo</label>
                        <InputText
                            id="contactoCargo"
                            value={formularioContacto.cargo}
                            onChange={(evento) => setFormularioContacto((previo) => ({ ...previo, cargo: evento.target.value }))}
                            maxLength={LARGO_CONTACTO_CARGO}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="contactoTelefono">Teléfono</label>
                        <InputText
                            id="contactoTelefono"
                            value={formularioContacto.telefono}
                            onChange={(evento) => setFormularioContacto((previo) => ({ ...previo, telefono: evento.target.value }))}
                            maxLength={LARGO_TELEFONO}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="contactoCorreo">Correo</label>
                        <InputText
                            id="contactoCorreo"
                            value={formularioContacto.correo}
                            onChange={(evento) => setFormularioContacto((previo) => ({ ...previo, correo: evento.target.value }))}
                            maxLength={LARGO_CORREO}
                            className="w-full"
                        />
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default DetalleProveedorPage;
