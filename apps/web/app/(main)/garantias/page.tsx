'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { MultiSelect } from 'primereact/multiselect';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { CatalogosDeGarantias, CoberturaDeGarantia, Garantia, OrdenDeTrabajo, Venta } from '@/types';
import {
    AVISO_COBERTURA_POR_TIPO,
    AVISO_DOCUMENTO_OBLIGATORIO,
    CLAVE_REGISTRAR_GARANTIA,
    MENSAJE_CATALOGOS_FALLIDOS,
    MENSAJE_FALTA_DOCUMENTO,
    MENSAJE_FALTA_INICIO,
    MENSAJE_GARANTIA_FALLIDA,
    MENSAJE_GARANTIA_REGISTRADA,
    MENSAJE_SIN_COBERTURAS,
    MENSAJE_VENCIMIENTO_ANTERIOR,
    TITULO_GARANTIAS,
    TITULO_NUEVA_GARANTIA,
    avisoDePlazo
} from '../../../data/garantias';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import { ErrorDeNegocio, ErrorHttp, garantiasService, ordenesService, ventasService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import { useSearchParams } from 'next/navigation';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

/** `Date` -> día suelto. **Sin `toISOString()`**: en UTC−6 devolvería el día anterior. */
const enDia = (fecha: Date): string =>
    `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;

/** Día suelto -> `Date` local, sin pasar por UTC por la misma razón. */
const deDia = (dia: string | null): Date | null => {
    if (!dia) {
        return null;
    }

    const [anio, mes, fecha] = dia.slice(0, 10).split('-').map(Number);

    return new Date(anio, mes - 1, fecha);
};

const enFecha = (dia: string | null): string => (dia ? (deDia(dia)?.toLocaleDateString('es-CR') ?? '—') : '—');

/**
 * Registro de garantías (#114).
 *
 * Dos cosas que el esquema decide por la pantalla:
 *
 * - **no hay «producto o servicio cubierto»**: la garantía es del documento —orden o venta— con uno o
 *   varios **tipos de cobertura**. El criterio 1 se cumple salvo por ese dato, y la pantalla lo dice;
 * - **las fechas son `date`**: se manejan como días sueltos, nunca como instantes. Convertirlas a UTC
 *   las corre un día, que es el defecto que ya apareció en el #97.
 *
 * El listado completo con sus filtros es el **#115**; acá se muestra lo registrado en la sesión.
 */
const GarantiasPage = () => {
    const toast = useRef<Toast>(null);
    const parametros = useSearchParams();
    const permisos = usePermisos('garantias');
    const puedeRegistrar = permisos.tiene(CLAVE_REGISTRAR_GARANTIA);

    const [catalogos, setCatalogos] = useState<CatalogosDeGarantias | null>(null);
    const [ordenes, setOrdenes] = useState<OrdenDeTrabajo[]>([]);
    const [ventas, setVentas] = useState<Venta[]>([]);
    const [registradas, setRegistradas] = useState<Garantia[]>([]);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [documento, setDocumento] = useState<'orden' | 'venta'>('orden');
    const [ordenTrabajoId, setOrdenTrabajoId] = useState<number | null>(null);
    const [ventaId, setVentaId] = useState<number | null>(null);
    const [fechaInicio, setFechaInicio] = useState<Date | null>(new Date());
    const [fechaVencimiento, setFechaVencimiento] = useState<Date | null>(null);
    const [coberturas, setCoberturas] = useState<number[]>([]);
    const [condiciones, setCondiciones] = useState('');
    const [observaciones, setObservaciones] = useState('');
    const [errores, setErrores] = useState<Record<string, string>>({});
    const [guardando, setGuardando] = useState(false);

    useEffect(() => {
        void (async () => {
            try {
                /* Los ids de cobertura y estado, **del servidor** (§11.5). */
                setCatalogos(await garantiasService.listarCatalogos());
            } catch {
                toast.current?.show({ severity: 'error', summary: MENSAJE_CATALOGOS_FALLIDOS, life: 5000 });
            }

            try {
                const [listaOrdenes, ventasPagina] = await Promise.all([ordenesService.listar(), ventasService.listar()]);

                setOrdenes(listaOrdenes);
                setVentas(ventasPagina.ventas);
            } catch {
                /* Los desplegables son una ayuda: sin ellos el formulario igual no se puede enviar. */
            }
        })();
    }, []);

    /* §2.d del #114: la entrega del #76 puede mandar acá con la orden ya elegida. */
    useEffect(() => {
        const desdeLaEntrega = parametros.get('ordenTrabajoId');

        if (desdeLaEntrega && puedeRegistrar) {
            setDocumento('orden');
            setOrdenTrabajoId(Number(desdeLaEntrega));
            setDialogoVisible(true);
        }
    }, [parametros, puedeRegistrar]);

    const opcionesDeCobertura = useMemo(() => catalogos?.coberturas ?? [], [catalogos]);

    const limpiar = () => {
        setDocumento('orden');
        setOrdenTrabajoId(null);
        setVentaId(null);
        setFechaInicio(new Date());
        setFechaVencimiento(null);
        setCoberturas([]);
        setCondiciones('');
        setObservaciones('');
        setErrores({});
    };

    const guardar = async () => {
        const nuevos: Record<string, string> = {};

        if (!fechaInicio) {
            nuevos.fechaInicio = MENSAJE_FALTA_INICIO;
        }

        if (documento === 'orden' ? !ordenTrabajoId : !ventaId) {
            nuevos.documento = MENSAJE_FALTA_DOCUMENTO;
        }

        if (coberturas.length === 0) {
            nuevos.coberturas = MENSAJE_SIN_COBERTURAS;
        }

        /* Criterio 3 anticipado. La validación de verdad está en el procedimiento, con el mismo literal. */
        if (fechaInicio && fechaVencimiento && fechaVencimiento < fechaInicio) {
            nuevos.fechaVencimiento = MENSAJE_VENCIMIENTO_ANTERIOR;
        }

        if (Object.keys(nuevos).length > 0) {
            setErrores(nuevos);
            return;
        }

        setGuardando(true);

        try {
            const garantia = await garantiasService.crear({
                /* Días sueltos: la columna es `date`. */
                fechaInicio: enDia(fechaInicio as Date),
                fechaVencimiento: fechaVencimiento ? enDia(fechaVencimiento) : undefined,
                ordenTrabajoId: documento === 'orden' ? (ordenTrabajoId as number) : undefined,
                ventaId: documento === 'venta' ? (ventaId as number) : undefined,
                condiciones: condiciones.trim() || undefined,
                observaciones: observaciones.trim() || undefined,
                coberturas
            });

            /* Criterio 5, literal exacto. */
            toast.current?.show({ severity: 'success', summary: MENSAJE_GARANTIA_REGISTRADA, life: 6000 });
            setRegistradas((previas) => [garantia, ...previas]);
            setDialogoVisible(false);
            limpiar();
        } catch (excepcion) {
            /* Criterio 5, el otro literal. El detalle del servidor va abajo, sin reemplazarlo. */
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_GARANTIA_FALLIDA,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 9000
            });
        } finally {
            setGuardando(false);
        }
    };

    const cabecera = (
        <div className="flex flex-wrap align-items-center justify-content-between gap-2">
            <h5 className="m-0">{TITULO_GARANTIAS}</h5>
            {puedeRegistrar && (
                <Button
                    label="Nueva garantía"
                    icon="pi pi-plus"
                    onClick={() => {
                        limpiar();
                        setDialogoVisible(true);
                    }}
                />
            )}
        </div>
    );

    return (
        <div className="grid">
            <Toast ref={toast} />

            <div className="col-12">
                <div className="card">
                    <DataTable
                        value={registradas}
                        dataKey="id"
                        header={cabecera}
                        emptyMessage="Todavía no registraste garantías en esta sesión."
                        responsiveLayout="scroll"
                    >
                        <Column field="id" header="#" style={{ width: '5rem' }} />
                        <Column header="Documento" body={(fila: Garantia) => fila.ordenTrabajo ?? fila.venta ?? '—'} />
                        {/* El cliente sale por la orden o por la venta: `Garantias` no tiene `ClienteID`. */}
                        <Column header="Cliente" body={(fila: Garantia) => fila.cliente ?? '—'} />
                        <Column header="Inicio" body={(fila: Garantia) => enFecha(fila.fechaInicio)} />
                        <Column header="Vencimiento" body={(fila: Garantia) => enFecha(fila.fechaVencimiento)} />
                        <Column
                            header="Coberturas"
                            body={(fila: Garantia) => (
                                <div className="flex flex-wrap gap-1">
                                    {fila.coberturas.map((cobertura: CoberturaDeGarantia) => (
                                        <Tag key={cobertura.id} severity="info" value={cobertura.nombre} />
                                    ))}
                                </div>
                            )}
                        />
                        <Column header="Estado" body={(fila: Garantia) => <Tag severity="success" value={fila.estado ?? '—'} />} />
                    </DataTable>

                    <Message severity="info" className="w-full mt-3 justify-content-start" text={AVISO_COBERTURA_POR_TIPO} />
                </div>
            </div>

            <Dialogo
                visible={dialogoVisible}
                onHide={() => setDialogoVisible(false)}
                guardando={guardando}
                onGuardar={() => void guardar()}
            >
                <div className="formgrid grid">
                    <div className="col-12">
                        <Message severity="info" className="w-full justify-content-start" text={AVISO_DOCUMENTO_OBLIGATORIO} />
                    </div>

                    <div className="field col-12 md:col-3">
                        <label htmlFor="tipoDocumentoGarantia">Cubre</label>
                        <Dropdown
                            inputId="tipoDocumentoGarantia"
                            value={documento}
                            options={[
                                { label: 'Orden de trabajo', value: 'orden' },
                                { label: 'Venta', value: 'venta' }
                            ]}
                            onChange={(evento) => {
                                setDocumento(evento.value);
                                setOrdenTrabajoId(null);
                                setVentaId(null);
                                setErrores({});
                            }}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-9">
                        <label htmlFor="documentoGarantia">
                            {documento === 'orden' ? 'Orden de trabajo' : 'Venta'} <span className="text-red-500">*</span>
                        </label>
                        {documento === 'orden' ? (
                            <Dropdown
                                inputId="documentoGarantia"
                                value={ordenTrabajoId}
                                options={ordenes}
                                optionLabel="codigo"
                                optionValue="id"
                                filter
                                placeholder="Elegí la orden"
                                onChange={(evento) => setOrdenTrabajoId(evento.value ?? null)}
                                className={`w-full ${errores.documento ? 'p-invalid' : ''}`}
                            />
                        ) : (
                            <Dropdown
                                inputId="documentoGarantia"
                                value={ventaId}
                                options={ventas}
                                optionLabel="codigo"
                                optionValue="id"
                                filter
                                placeholder="Elegí la venta"
                                onChange={(evento) => setVentaId(evento.value ?? null)}
                                className={`w-full ${errores.documento ? 'p-invalid' : ''}`}
                            />
                        )}
                        {errores.documento && <small className="p-error">{errores.documento}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="inicioGarantia">
                            Fecha de inicio <span className="text-red-500">*</span>
                        </label>
                        <Calendar
                            inputId="inicioGarantia"
                            value={fechaInicio}
                            onChange={(evento) => setFechaInicio((evento.value as Date) ?? null)}
                            dateFormat="dd/mm/yy"
                            className={`w-full ${errores.fechaInicio ? 'p-invalid' : ''}`}
                        />
                        {errores.fechaInicio && <small className="p-error">{errores.fechaInicio}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="vencimientoGarantia">Fecha de vencimiento</label>
                        <Calendar
                            inputId="vencimientoGarantia"
                            value={fechaVencimiento}
                            onChange={(evento) => setFechaVencimiento((evento.value as Date) ?? null)}
                            dateFormat="dd/mm/yy"
                            showButtonBar
                            className={`w-full ${errores.fechaVencimiento ? 'p-invalid' : ''}`}
                        />
                        {errores.fechaVencimiento && <small className="p-error">{errores.fechaVencimiento}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="coberturasGarantia">
                            Tipos de cobertura <span className="text-red-500">*</span>
                        </label>
                        {/* Criterio 2 — varios a la vez. Los ids vienen del servidor. */}
                        <MultiSelect
                            inputId="coberturasGarantia"
                            value={coberturas}
                            options={opcionesDeCobertura}
                            optionLabel="nombre"
                            optionValue="id"
                            display="chip"
                            placeholder="Elegí las coberturas"
                            onChange={(evento) => setCoberturas(evento.value ?? [])}
                            className={`w-full ${errores.coberturas ? 'p-invalid' : ''}`}
                        />
                        {errores.coberturas && <small className="p-error">{errores.coberturas}</small>}
                    </div>

                    <div className="col-12">
                        {/* Criterio 4 — lo que va a pasar si el vencimiento queda vacío. */}
                        <Message severity="info" className="w-full justify-content-start" text={avisoDePlazo(catalogos?.plazoGarantiasDefault ?? null)} />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="condicionesGarantia">Condiciones</label>
                        <InputTextarea
                            id="condicionesGarantia"
                            value={condiciones}
                            onChange={(evento) => setCondiciones(evento.target.value)}
                            rows={2}
                            maxLength={500}
                            className="w-full"
                            autoResize
                        />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="observacionesGarantia">Observaciones</label>
                        <InputTextarea
                            id="observacionesGarantia"
                            value={observaciones}
                            onChange={(evento) => setObservaciones(evento.target.value)}
                            rows={2}
                            maxLength={500}
                            className="w-full"
                            autoResize
                        />
                        <small className="text-500">{AVISO_COBERTURA_POR_TIPO}</small>
                    </div>
                </div>
            </Dialogo>
        </div>
    );
};

/** El diálogo, aparte para no repetir el pie tres veces cuando lleguen el #116 y el #117. */
const Dialogo = ({
    visible,
    onHide,
    guardando,
    onGuardar,
    children
}: {
    visible: boolean;
    onHide: () => void;
    guardando: boolean;
    onGuardar: () => void;
    children: React.ReactNode;
}) => {
    return (
        <Dialog
            header={TITULO_NUEVA_GARANTIA}
            visible={visible}
            style={{ width: '52rem' }}
            modal
            onHide={onHide}
            footer={
                <>
                    <Button label="Cancelar" icon="pi pi-times" text onClick={onHide} disabled={guardando} />
                    <Button label="Registrar" icon="pi pi-check" onClick={onGuardar} loading={guardando} />
                </>
            }
        >
            {children}
        </Dialog>
    );
};

export default GarantiasPage;
