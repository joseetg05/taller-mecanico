'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Message } from 'primereact/message';
import { TabPanel, TabView } from 'primereact/tabview';
import { Tag } from 'primereact/tag';
import { Cliente, CompraDelCliente, FacturaDelCliente, PagoDeFactura, ReparacionDelCliente, VehiculoDelCliente } from '@/types';
import {
    ETIQUETA_TOTAL_TRABAJO,
    MENSAJE_HISTORIAL_FALLIDO,
    PESTANIA_SIN_PERMISO,
    SIN_COMPRAS,
    SIN_FACTURAS,
    SIN_REPARACIONES,
    SIN_VEHICULOS,
    enColones,
    enFechaHora
} from '../../../data/clientes';
import { ErrorHttp, clientesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

/**
 * Historial del cliente (#43): las cinco pestañas del criterio 1 —vehículos, reparaciones,
 * compras, facturas y pagos— en un diálogo sobre la grilla.
 *
 * Va en un diálogo y no en una ruta `/clientes/[id]` por la convención del proyecto: una
 * pantalla por módulo, y el detalle vive dentro de la lista.
 *
 * **Los pagos no son una pestaña aparte.** El criterio 1 los nombra junto a las facturas, y
 * en la base no existen sin una: `PagosFacturas` no tiene `ClienteID`, se llega por
 * `FacturaID`. Así que son la fila expandible de cada factura, que es donde alguien los
 * busca.
 */

/**
 * Estado de una pestaña. Las tres situaciones son distintas y se ven distintas:
 * `cargando`, `error` (que incluye el 403 con su propio texto) y los datos —que pueden ser
 * un arreglo vacío, y eso también es un estado con su mensaje—.
 */
interface EstadoDePestania<T> {
    cargando: boolean;
    error: string | null;
    datos: T;
}

const INICIAL = { cargando: false, error: null };

/**
 * Un 403 no es un fallo: es «esta pestaña no es para vos». Se distingue del resto porque el
 * texto que corresponde es otro — mostrar 'No se pudo cargar el historial' sobre un permiso
 * que falta manda a buscar un problema que no existe.
 */
function textoDelFallo(excepcion: unknown): string {
    if (excepcion instanceof ErrorHttp && excepcion.estado === 403) {
        return PESTANIA_SIN_PERMISO;
    }

    if (excepcion instanceof ErrorHttp && excepcion.estado < 500) {
        return excepcion.message;
    }

    return MENSAJE_HISTORIAL_FALLIDO;
}

/** El bloque de error de una pestaña, con el mismo aspecto en las cuatro. */
const AvisoDePestania = ({ texto }: { texto: string }) => <Message severity={texto === PESTANIA_SIN_PERMISO ? 'info' : 'error'} className="w-full" text={texto} />;

const columnaTexto = (valor: string | number | null) => (valor === null || valor === undefined || valor === '' ? <span className="text-500">—</span> : <span>{valor}</span>);

export interface HistorialDelClienteProps {
    /** El cliente cuyo historial se muestra, o `null` con el diálogo cerrado. */
    cliente: Cliente | null;
    onHide: () => void;
}

const HistorialDelCliente = ({ cliente, onHide }: HistorialDelClienteProps) => {
    const [vehiculos, setVehiculos] = useState<EstadoDePestania<VehiculoDelCliente[]>>({ ...INICIAL, datos: [] });
    const [reparaciones, setReparaciones] = useState<EstadoDePestania<ReparacionDelCliente[]>>({ ...INICIAL, datos: [] });
    const [compras, setCompras] = useState<EstadoDePestania<CompraDelCliente[]>>({ ...INICIAL, datos: [] });
    const [facturas, setFacturas] = useState<EstadoDePestania<FacturaDelCliente[]>>({ ...INICIAL, datos: [] });
    const [totalAdeudado, setTotalAdeudado] = useState(0);
    const [facturasExpandidas, setFacturasExpandidas] = useState<FacturaDelCliente[]>([]);

    /**
     * Criterio 5: sin permiso de facturación **la pestaña no se muestra**. Y lo mismo para
     * las otras tres con el permiso de su módulo — el criterio nombra sólo facturación,
     * pero esconder unas y no otras dejaría a un usuario viendo el historial de módulos que
     * no puede consultar.
     *
     * Esconder la pestaña es **cortesía, no seguridad**: la regla la impone el guard de la
     * API, que responde 403 en cada endpoint. Si el permiso cambia con el diálogo abierto,
     * el 403 llega igual y la pestaña lo dice.
     */
    const puedeVerVehiculos = usePermisos('vehiculos').tiene('vehiculos/consultar');
    const puedeVerReparaciones = usePermisos('ordenes').tiene('ordenes/consultar');
    const puedeVerCompras = usePermisos('ventas').tiene('ventas/consultar');
    const puedeVerFacturas = usePermisos('facturas').tiene('facturas/consultar');

    /**
     * Las cuatro se piden **por separado y no en un `Promise.all`**: con un `Promise.all`
     * un 403 en una pestaña tumbaría las otras tres y el usuario vería todo vacío. Es
     * exactamente lo que le pasó a la pantalla de usuarios en el #34 con los catálogos.
     */
    const cargar = useCallback(
        async <T,>(activo: boolean, pedir: () => Promise<T>, guardar: (estado: EstadoDePestania<T>) => void, vacio: T) => {
            if (!activo) {
                return;
            }

            guardar({ cargando: true, error: null, datos: vacio });

            try {
                guardar({ cargando: false, error: null, datos: await pedir() });
            } catch (error) {
                guardar({ cargando: false, error: textoDelFallo(error), datos: vacio });
            }
        },
        []
    );

    useEffect(() => {
        if (!cliente) {
            return;
        }

        const id = cliente.id;

        setFacturasExpandidas([]);
        setTotalAdeudado(0);

        cargar(puedeVerVehiculos, () => clientesService.listarVehiculos(id), setVehiculos, []);
        cargar(puedeVerReparaciones, () => clientesService.listarReparaciones(id), setReparaciones, []);
        cargar(puedeVerCompras, () => clientesService.listarCompras(id), setCompras, []);

        // La facturación trae dos cosas —las facturas y el total adeudado—, así que no
        // entra en el `cargar` genérico sin perder el segundo.
        if (puedeVerFacturas) {
            setFacturas({ cargando: true, error: null, datos: [] });

            clientesService
                .listarFacturacion(id)
                .then(({ facturas: lista, totalAdeudado: adeudado }) => {
                    setFacturas({ cargando: false, error: null, datos: lista });
                    setTotalAdeudado(adeudado);
                })
                .catch((error) => setFacturas({ cargando: false, error: textoDelFallo(error), datos: [] }));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cliente, puedeVerVehiculos, puedeVerReparaciones, puedeVerCompras, puedeVerFacturas]);

    /** Los pagos de una factura, en su fila expandida. Criterio 4. */
    const pagosDeLaFactura = (factura: FacturaDelCliente) => (
        <div className="p-3">
            <DataTable value={factura.pagos} dataKey="id" emptyMessage="Esta factura no tiene pagos registrados." responsiveLayout="scroll">
                <Column field="fecha" header="Fecha" body={(pago: PagoDeFactura) => enFechaHora(pago.fecha)} />
                <Column field="formaPago" header="Forma de pago" body={(pago: PagoDeFactura) => columnaTexto(pago.formaPago)} />
                <Column field="numeroReferencia" header="Referencia" body={(pago: PagoDeFactura) => columnaTexto(pago.numeroReferencia)} />
                <Column field="monto" header="Monto" body={(pago: PagoDeFactura) => enColones(pago.monto)} align="right" />
            </DataTable>
        </div>
    );

    /** Envoltorio común: el aviso de error o de permiso reemplaza a la grilla, no la tapa. */
    const contenido = <T,>(estado: EstadoDePestania<T>, grilla: React.ReactNode) => (estado.error ? <AvisoDePestania texto={estado.error} /> : grilla);

    return (
        <Dialog
            visible={cliente !== null}
            onHide={onHide}
            header={cliente ? `Historial de ${cliente.nombre}` : 'Historial'}
            modal
            style={{ width: '68rem' }}
            breakpoints={{ '1200px': '95vw' }}
            draggable={false}
        >
            {cliente && (
                <>
                    {/*
                      * El criterio 4 pide el total adeudado **visible**, así que va acá
                      * arriba y no dentro de la pestaña: se ve sin tener que abrirla.
                      * Sólo si el usuario puede ver facturación — si no, ni el número.
                      */}
                    {puedeVerFacturas && (
                        <div className="flex flex-wrap align-items-center justify-content-between gap-2 mb-3 p-3 border-round surface-100">
                            <span className="font-medium">Total adeudado</span>
                            <span className={`text-xl font-bold ${totalAdeudado > 0 ? 'text-red-500' : 'text-green-600'}`}>{enColones(totalAdeudado)}</span>
                        </div>
                    )}

                    <TabView>
                        {puedeVerVehiculos && (
                            <TabPanel header="Vehículos" leftIcon="pi pi-car mr-2">
                                {contenido(
                                    vehiculos,
                                    <DataTable value={vehiculos.datos} loading={vehiculos.cargando} dataKey="id" emptyMessage={SIN_VEHICULOS} responsiveLayout="scroll">
                                        <Column field="placa" header="Placa" sortable />
                                        <Column field="marca" header="Marca" sortable />
                                        <Column field="modelo" header="Modelo" sortable />
                                        {/* `Anio` admite NULL: guion, no un año inventado. */}
                                        <Column field="anio" header="Año" sortable body={(v: VehiculoDelCliente) => columnaTexto(v.anio)} />
                                        <Column
                                            header="Estado"
                                            sortable
                                            sortField="activo"
                                            body={(v: VehiculoDelCliente) => <Tag value={v.activo ? 'Activo' : 'Inactivo'} severity={v.activo ? 'success' : 'danger'} />}
                                        />
                                    </DataTable>
                                )}
                            </TabPanel>
                        )}

                        {puedeVerReparaciones && (
                            <TabPanel header="Reparaciones" leftIcon="pi pi-wrench mr-2">
                                {contenido(
                                    reparaciones,
                                    <DataTable value={reparaciones.datos} loading={reparaciones.cargando} dataKey="id" emptyMessage={SIN_REPARACIONES} responsiveLayout="scroll">
                                        <Column field="codigo" header="Orden" sortable />
                                        <Column field="fechaApertura" header="Fecha" sortable body={(r: ReparacionDelCliente) => enFechaHora(r.fechaApertura)} />
                                        <Column header="Vehículo" sortable sortField="placa" body={(r: ReparacionDelCliente) => `${r.placa} — ${r.marca} ${r.modelo}`} />
                                        <Column field="estado" header="Estado" sortable body={(r: ReparacionDelCliente) => <Tag value={r.estado} severity="info" />} />
                                        {/*
                                          * El rótulo dice **qué** total es: la suma del
                                          * detalle de la orden, no lo que se cobró —eso
                                          * está en la pestaña de facturas—. `null` es un
                                          * guion y nunca un 0.
                                          */}
                                        <Column field="total" header={ETIQUETA_TOTAL_TRABAJO} sortable align="right" body={(r: ReparacionDelCliente) => enColones(r.total)} />
                                    </DataTable>
                                )}
                            </TabPanel>
                        )}

                        {puedeVerCompras && (
                            /* «Compras» para el usuario; en la base son `Ventas`. */
                            <TabPanel header="Compras" leftIcon="pi pi-shopping-cart mr-2">
                                {contenido(
                                    compras,
                                    <DataTable value={compras.datos} loading={compras.cargando} dataKey="id" emptyMessage={SIN_COMPRAS} responsiveLayout="scroll">
                                        <Column field="codigo" header="Número" sortable />
                                        <Column field="fecha" header="Fecha" sortable body={(c: CompraDelCliente) => enFechaHora(c.fecha)} />
                                        <Column field="formaPago" header="Forma de pago" body={(c: CompraDelCliente) => columnaTexto(c.formaPago)} />
                                        <Column field="estado" header="Estado" sortable body={(c: CompraDelCliente) => <Tag value={c.estado} severity="info" />} />
                                        <Column field="total" header="Total" sortable align="right" body={(c: CompraDelCliente) => enColones(c.total)} />
                                    </DataTable>
                                )}
                            </TabPanel>
                        )}

                        {puedeVerFacturas && (
                            <TabPanel header="Facturas y pagos" leftIcon="pi pi-file mr-2">
                                {contenido(
                                    facturas,
                                    <DataTable
                                        value={facturas.datos}
                                        loading={facturas.cargando}
                                        dataKey="id"
                                        emptyMessage={SIN_FACTURAS}
                                        responsiveLayout="scroll"
                                        expandedRows={facturasExpandidas}
                                        onRowToggle={(e) => setFacturasExpandidas(e.data as FacturaDelCliente[])}
                                        rowExpansionTemplate={pagosDeLaFactura}
                                    >
                                        <Column expander style={{ width: '3rem' }} />
                                        <Column field="codigo" header="Número" sortable />
                                        <Column field="fecha" header="Fecha" sortable body={(f: FacturaDelCliente) => enFechaHora(f.fecha)} />
                                        <Column field="estado" header="Estado" sortable body={(f: FacturaDelCliente) => <Tag value={f.estado} severity="info" />} />
                                        <Column field="total" header="Total" sortable align="right" body={(f: FacturaDelCliente) => enColones(f.total)} />
                                        <Column
                                            field="saldoPendiente"
                                            header="Saldo"
                                            sortable
                                            align="right"
                                            body={(f: FacturaDelCliente) => <span className={f.saldoPendiente > 0 ? 'text-red-500 font-medium' : ''}>{enColones(f.saldoPendiente)}</span>}
                                        />
                                        <Column header="Pagos" align="center" body={(f: FacturaDelCliente) => <span className="text-500">{f.pagos.length}</span>} />
                                    </DataTable>
                                )}
                            </TabPanel>
                        )}
                    </TabView>

                    {/*
                      * Si no puede ver ninguna, el diálogo lo dice en vez de mostrar un
                      * `TabView` sin pestañas, que parece una pantalla rota.
                      */}
                    {!puedeVerVehiculos && !puedeVerReparaciones && !puedeVerCompras && !puedeVerFacturas && <AvisoDePestania texto={PESTANIA_SIN_PERMISO} />}
                </>
            )}
        </Dialog>
    );
};

export default HistorialDelCliente;
