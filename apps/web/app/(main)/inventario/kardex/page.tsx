'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { DataTable, DataTablePageEvent } from 'primereact/datatable';
import { Dropdown } from 'primereact/dropdown';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Bodega, CuadreDeKardex, KardexDeProducto, MovimientoDeInventario, Producto, TipoDeMovimiento } from '@/types';
import {
    BOM_UTF8,
    ETIQUETA_EXPORTAR,
    MENSAJE_CUADRE_CORRECTO,
    MENSAJE_ELEGIR_PRODUCTO,
    MENSAJE_EXPORTACION_FALLIDA,
    MENSAJE_EXPORTACION_VACIA,
    MENSAJE_KARDEX_FALLIDO,
    MENSAJE_SIN_MOVIMIENTOS_KARDEX,
    MENSAJE_SIN_MOVIMIENTOS_KARDEX_FILTRADOS,
    SEPARADOR_CSV,
    TITULO_DESCUADRE,
    TITULO_KARDEX,
    etiquetaDeSigno,
    severidadDeSigno
} from '../../../../data/inventario';
import { bodegasService, movimientosService, productosService } from '../../../../services';

const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

const soloFecha = (valor: Date | null | undefined): string | undefined => {
    if (!valor) {
        return undefined;
    }

    const mes = String(valor.getMonth() + 1).padStart(2, '0');
    const dia = String(valor.getDate()).padStart(2, '0');

    /* El día del taller tal cual lo eligió la pantalla: el borde a UTC lo traduce el procedimiento. */
    return `${valor.getFullYear()}-${mes}-${dia}`;
};

const TAMANIO_PAGINA = 25;

/**
 * El kardex de un producto (#92).
 *
 * **Es la pantalla que justifica el módulo**: el #87 guarda `ExistenciaAnterior` y
 * `ExistenciaPosterior` en cada movimiento precisamente para que esto exista, y el criterio 3 es la
 * única vista del sistema capaz de delatar una existencia escrita por fuera del procedimiento.
 *
 * Tres cosas la separan del listado del #87:
 *
 * 1. **El producto es obligatorio.** Sin él la pantalla lo pide, no lista todo.
 * 2. **Orden cronológico ascendente**, paginado en el servidor, y la primera página es la más antigua:
 *    un saldo leído de atrás para adelante no se puede leer.
 * 3. **El aviso de descuadre**, que informa sin bloquear la consulta.
 */
const KardexPage = () => {
    const toast = useRef<Toast>(null);

    const [productos, setProductos] = useState<Producto[]>([]);
    const [bodegas, setBodegas] = useState<Bodega[]>([]);
    const [tipos, setTipos] = useState<TipoDeMovimiento[]>([]);

    const [productoId, setProductoId] = useState<number | null>(null);
    const [bodegaId, setBodegaId] = useState<number | null>(null);
    const [tipoId, setTipoId] = useState<number | null>(null);
    const [desde, setDesde] = useState<Date | null>(null);
    const [hasta, setHasta] = useState<Date | null>(null);

    const [kardex, setKardex] = useState<KardexDeProducto | null>(null);
    const [primeraFila, setPrimeraFila] = useState(0);
    const [cargando, setCargando] = useState(false);
    const [exportando, setExportando] = useState(false);
    /* Se guarda para poder ofrecer **Reintentar** (criterio 5), no sólo para pintar el mensaje. */
    const [fallo, setFallo] = useState(false);

    useEffect(() => {
        void (async () => {
            try {
                const [listaProductos, listaBodegas, listaTipos] = await Promise.all([
                    productosService.listar(),
                    bodegasService.listar(),
                    movimientosService.listarTipos()
                ]);

                setProductos(listaProductos);
                setBodegas(listaBodegas);
                /* Los ids del catálogo **vienen del servidor** (§11.5): son los de la base, no los del front. */
                setTipos(listaTipos);
            } catch {
                toast.current?.show({ severity: 'error', summary: MENSAJE_KARDEX_FALLIDO, life: 5000 });
            }
        })();
    }, []);

    const filtros = useMemo(
        () => ({
            bodegaId: bodegaId ?? undefined,
            tipoMovimientoId: tipoId ?? undefined,
            desde: soloFecha(desde),
            hasta: soloFecha(hasta)
        }),
        [bodegaId, tipoId, desde, hasta]
    );

    const cargar = useCallback(
        async (primera: number) => {
            if (!productoId) {
                setKardex(null);
                return;
            }

            setCargando(true);
            setFallo(false);

            try {
                setKardex(
                    await movimientosService.consultarKardex({
                        productoId,
                        ...filtros,
                        pagina: Math.floor(primera / TAMANIO_PAGINA) + 1,
                        tamanioPagina: TAMANIO_PAGINA
                    })
                );
            } catch {
                setKardex(null);
                setFallo(true);
            } finally {
                setCargando(false);
            }
        },
        [productoId, filtros]
    );

    /* Al cambiar producto o filtros se vuelve a la primera página: la página 3 de otro filtro no existe. */
    useEffect(() => {
        setPrimeraFila(0);
        void cargar(0);
    }, [cargar]);

    const alPaginar = (evento: DataTablePageEvent) => {
        setPrimeraFila(evento.first);
        void cargar(evento.first);
    };

    /**
     * §2.c — la exportación pide **lo filtrado sin paginar**, no lo que está en pantalla.
     *
     * Exportar 25 filas cuando la consulta tiene 800 es una trampa silenciosa, así que se hace una
     * llamada con `sinPaginar` en vez de armar el archivo con la página que ya se trajo.
     */
    const exportar = async () => {
        if (!productoId) {
            return;
        }

        setExportando(true);

        try {
            const completo = await movimientosService.consultarKardex({ productoId, ...filtros, sinPaginar: true });

            if (completo.movimientos.length === 0) {
                toast.current?.show({ severity: 'warn', summary: MENSAJE_EXPORTACION_VACIA, life: 4000 });
                return;
            }

            const columnas = ['Fecha', 'Tipo', 'Bodega', 'Documento', 'Usuario', 'Cantidad', 'Existencia anterior', 'Existencia posterior', 'Observaciones'];

            /*
             * Todo entrecomillado y las comillas dobles duplicadas: un `;` dentro de las observaciones
             * partiría la fila en dos columnas.
             */
            const escapar = (valor: unknown): string => `"${String(valor ?? '').replace(/"/g, '""')}"`;

            const filas = completo.movimientos.map((movimiento) =>
                [
                    enFechaHora(movimiento.fechaHora),
                    movimiento.tipoMovimiento,
                    movimiento.bodega,
                    movimiento.documentoReferencia ?? '',
                    movimiento.usuario ?? '',
                    movimiento.cantidad ?? '',
                    movimiento.existenciaAnterior ?? '',
                    movimiento.existenciaPosterior ?? '',
                    movimiento.observaciones ?? ''
                ]
                    .map(escapar)
                    .join(SEPARADOR_CSV)
            );

            const contenido = BOM_UTF8 + [columnas.map(escapar).join(SEPARADOR_CSV), ...filas].join('\r\n');
            const enlace = document.createElement('a');
            const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8;' }));
            const producto = productos.find((candidato) => candidato.id === productoId);

            enlace.href = url;
            enlace.download = `kardex-${producto?.codigoInterno ?? productoId}.csv`;
            enlace.click();
            URL.revokeObjectURL(url);
        } catch {
            toast.current?.show({ severity: 'error', summary: MENSAJE_EXPORTACION_FALLIDA, life: 5000 });
        } finally {
            setExportando(false);
        }
    };

    const descuadres: CuadreDeKardex[] = (kardex?.cuadre ?? []).filter((entrada) => !entrada.cuadra);
    const hayFiltros = Boolean(bodegaId || tipoId || desde || hasta);

    return (
        <div className="grid">
            <Toast ref={toast} />
            <div className="col-12">
                <div className="card">
                    <h5>{TITULO_KARDEX}</h5>

                    <div className="formgrid grid">
                        <div className="field col-12 md:col-4">
                            <label htmlFor="producto">Producto</label>
                            <Dropdown
                                inputId="producto"
                                value={productoId}
                                options={productos}
                                optionLabel="nombre"
                                optionValue="id"
                                filter
                                showClear
                                placeholder="Elegí un producto"
                                onChange={(evento) => setProductoId(evento.value ?? null)}
                                className="w-full"
                            />
                        </div>
                        <div className="field col-12 md:col-2">
                            <label htmlFor="bodega">Bodega</label>
                            <Dropdown
                                inputId="bodega"
                                value={bodegaId}
                                options={bodegas}
                                optionLabel="nombre"
                                optionValue="id"
                                showClear
                                placeholder="Todas"
                                onChange={(evento) => setBodegaId(evento.value ?? null)}
                                className="w-full"
                            />
                        </div>
                        <div className="field col-12 md:col-2">
                            <label htmlFor="tipo">Tipo</label>
                            <Dropdown
                                inputId="tipo"
                                value={tipoId}
                                options={tipos}
                                optionLabel="nombre"
                                optionValue="tipoMovimientoId"
                                showClear
                                placeholder="Todos"
                                onChange={(evento) => setTipoId(evento.value ?? null)}
                                className="w-full"
                            />
                        </div>
                        <div className="field col-12 md:col-2">
                            <label htmlFor="desde">Desde</label>
                            <Calendar inputId="desde" value={desde} onChange={(evento) => setDesde((evento.value as Date) ?? null)} dateFormat="yy-mm-dd" showIcon showButtonBar className="w-full" />
                        </div>
                        <div className="field col-12 md:col-2">
                            <label htmlFor="hasta">Hasta</label>
                            <Calendar inputId="hasta" value={hasta} onChange={(evento) => setHasta((evento.value as Date) ?? null)} dateFormat="yy-mm-dd" showIcon showButtonBar className="w-full" />
                        </div>
                    </div>

                    {/*
                     * Criterio 5: el literal exacto **y** el botón de reintentar. Un mensaje sin salida
                     * deja al usuario recargando la página a mano.
                     */}
                    {fallo && (
                        <div className="flex align-items-center gap-3 mb-3">
                            <Message severity="error" text={MENSAJE_KARDEX_FALLIDO} />
                            <Button label="Reintentar" icon="pi pi-refresh" outlined onClick={() => void cargar(primeraFila)} loading={cargando} />
                        </div>
                    )}

                    {/*
                     * Criterio 3. **Advierte y no bloquea**: la tabla se muestra igual debajo. Un
                     * descuadre es información para quien investiga, no un error de la consulta.
                     */}
                    {!fallo && descuadres.length > 0 && (
                        <Message
                            severity="warn"
                            className="mb-3 w-full justify-content-start"
                            content={
                                <div>
                                    <div className="font-bold mb-2">{TITULO_DESCUADRE}</div>
                                    <ul className="m-0 pl-3">
                                        {descuadres.map((entrada) => (
                                            <li key={entrada.bodegaId}>
                                                {entrada.bodega}: el historial termina en {entrada.existenciaSegunKardex} y la existencia registrada es {entrada.existenciaActual} (diferencia {entrada.diferencia}).
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            }
                        />
                    )}

                    {!fallo && productoId !== null && kardex !== null && descuadres.length === 0 && kardex.cuadre.length > 0 && (
                        <Message severity="success" className="mb-3" text={MENSAJE_CUADRE_CORRECTO} />
                    )}

                    {productoId === null ? (
                        <Message severity="info" text={MENSAJE_ELEGIR_PRODUCTO} />
                    ) : (
                        <>
                            <DataTable
                                value={kardex?.movimientos ?? []}
                                loading={cargando}
                                dataKey="id"
                                emptyMessage={hayFiltros ? MENSAJE_SIN_MOVIMIENTOS_KARDEX_FILTRADOS : MENSAJE_SIN_MOVIMIENTOS_KARDEX}
                                /* Paginación **del servidor**: `lazy`, con el total que devuelve el SP. */
                                lazy
                                paginator
                                first={primeraFila}
                                rows={TAMANIO_PAGINA}
                                totalRecords={kardex?.total ?? 0}
                                onPage={alPaginar}
                                responsiveLayout="scroll"
                            >
                                <Column header="Fecha" body={(fila: MovimientoDeInventario) => enFechaHora(fila.fechaHora)} style={{ minWidth: '12rem' }} />
                                <Column field="tipoMovimiento" header="Tipo" style={{ minWidth: '11rem' }} />
                                <Column field="bodega" header="Bodega" style={{ minWidth: '10rem' }} />
                                <Column
                                    header="Cantidad"
                                    style={{ minWidth: '9rem' }}
                                    /*
                                     * En el kardex la cantidad se lee **con signo** —`+5`, `-2`— y no
                                     * como la etiqueta suelta del #87: acá la columna se lee en
                                     * cadena contra las dos de existencia, y «Entrada» al lado de un
                                     * saldo que baja obliga a traducir mentalmente cada fila.
                                     */
                                    body={(fila: MovimientoDeInventario) => (
                                        <Tag
                                            severity={severidadDeSigno(fila.signo)}
                                            value={`${fila.signo > 0 ? '+' : fila.signo < 0 ? '-' : ''}${fila.cantidad ?? 0}`}
                                            title={etiquetaDeSigno(fila.signo)}
                                        />
                                    )}
                                />
                                <Column field="existenciaAnterior" header="Exist. anterior" style={{ minWidth: '9rem' }} />
                                <Column field="existenciaPosterior" header="Exist. posterior" style={{ minWidth: '9rem' }} />
                                <Column field="documentoReferencia" header="Documento" body={(fila: MovimientoDeInventario) => fila.documentoReferencia ?? '—'} style={{ minWidth: '10rem' }} />
                                <Column field="usuario" header="Usuario" body={(fila: MovimientoDeInventario) => fila.usuario ?? '—'} style={{ minWidth: '10rem' }} />
                            </DataTable>

                            <div className="flex justify-content-end gap-2 mt-3">
                                <Button label={ETIQUETA_EXPORTAR} icon="pi pi-download" outlined onClick={() => void exportar()} loading={exportando} disabled={(kardex?.total ?? 0) === 0} />
                                <Button label="Actualizar" icon="pi pi-refresh" outlined onClick={() => void cargar(primeraFila)} loading={cargando} />
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default KardexPage;
