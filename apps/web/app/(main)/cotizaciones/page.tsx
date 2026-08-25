'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { Divider } from 'primereact/divider';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Calendar } from 'primereact/calendar';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { SelectButton } from 'primereact/selectbutton';
import { Checkbox } from 'primereact/checkbox';
import { Toast } from 'primereact/toast';
import { Cliente, Cotizaciones, Diagnostico, PrecargaDeCotizacion, RepuestoDeCotizacionNuevo, ServicioDeCotizacionNuevo, TipoDeResolucion } from '@/types';
import { enColones } from '../../../data/clientes';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_PRECIOS_SE_CONGELAN,
    CONFIRMAR_ENVIO,
    DETALLE_ENVIO,
    LEYENDA_VENCIDAS,
    ETIQUETA_CONVERTIR,
    MENSAJE_CONVERSION_FALLIDA,
    MENSAJE_ORDEN_GENERADA,
    esConvertible,
    MENSAJE_ACTUALIZACION_EXITOSA,
    MENSAJE_ACTUALIZACION_FALLIDA,
    MENSAJE_APROBADA,
    MENSAJE_MOTIVO_REQUERIDO,
    MENSAJE_RECHAZADA,
    MENSAJE_RESOLUCION_FALLIDA,
    MENSAJE_SIN_LINEAS_APROBADAS,
    MENSAJE_VENCIDA,
    claseDeFila,
    esResolvible,
    soloFecha,
    estaResuelta,
    estaVencida,
    etiquetaDeLinea,
    MENSAJE_ENVIADA,
    MENSAJE_ENVIO_FALLIDO,
    esEditable,
    CLAVE_APLICAR_DESCUENTO,
    ESTADOS_DE_COTIZACION,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_PRECARGA_FALLIDA,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_COTIZACIONES,
    MENSAJE_SIN_DIAGNOSTICOS_APROBADOS,
    MENSAJE_SIN_LINEAS,
    SIN_REPUESTOS,
    SIN_SERVICIOS,
    avisoDeLimite,
    calcularTotales,
    lineasCalculables,
    porcentajeDeDescuento,
    severidadDeEstado
} from '../../../data/cotizaciones';
import { ErrorDeNegocio, ErrorHttp, clientesService, cotizacionesService, diagnosticosService } from '../../../services';
import { PRIORIDADES, PRIORIDAD_POR_OMISION } from '../../../data/ordenes';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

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
const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

/**
 * Cotizaciones (#60).
 *
 * La pantalla se abre **desde un diagnóstico aprobado**: el diálogo empieza pidiendo cuál, trae la
 * precarga del criterio 1 y desde ahí todo es editable. Los totales se recalculan en vivo con el
 * mismo cálculo que el procedimiento —impuesto por línea, descuento después de los impuestos— pero
 * **no se mandan**: el número que vale es el que devuelve el servidor.
 */
const CotizacionesPage = () => {
    const [cotizaciones, setCotizaciones] = useState<Cotizaciones[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [estadoFiltrado, setEstadoFiltrado] = useState<number | null>(null);
    /* #64, criterio 2: los otros dos filtros del criterio, que también van al servidor. */
    const [clienteFiltrado, setClienteFiltrado] = useState<number | null>(null);
    const [desde, setDesde] = useState<Date | null>(null);
    const [hasta, setHasta] = useState<Date | null>(null);
    const [clientes, setClientes] = useState<Cliente[]>([]);
    /**
     * Los estados **con los ids de la base**, no los de la constante del front.
     *
     * La constante los numera 1..5 y la base los tiene en 4..8 más el sexto que agregó el #62, así
     * que el filtro del criterio 2 consultaba un id inexistente y la lista salía vacía sin error.
     */
    const [estados, setEstados] = useState<{ id: number; nombre: string; activo: boolean }[]>([]);
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    /** Los diagnósticos aprobados: los únicos que se pueden cotizar (criterio 5). */
    const [aprobados, setAprobados] = useState<Diagnostico[]>([]);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [diagnosticoId, setDiagnosticoId] = useState<number | null>(null);
    const [precarga, setPrecarga] = useState<PrecargaDeCotizacion | null>(null);
    const [precargando, setPrecargando] = useState(false);
    const [errorDePrecarga, setErrorDePrecarga] = useState<string | null>(null);

    const [servicios, setServicios] = useState<ServicioDeCotizacionNuevo[]>([]);
    const [repuestos, setRepuestos] = useState<RepuestoDeCotizacionNuevo[]>([]);
    const [descuentos, setDescuentos] = useState<number | null>(null);
    const [condiciones, setCondiciones] = useState('');
    const [fechaVencimiento, setFechaVencimiento] = useState<Date | null>(null);
    const [errorDeLineas, setErrorDeLineas] = useState<string | null>(null);
    const [guardando, setGuardando] = useState(false);

    /** #61: el id que se está editando. `null` = alta. */
    const [editandoId, setEditandoId] = useState<number | null>(null);
    const [enviandoId, setEnviandoId] = useState<number | null>(null);

    /* --- #62: la resolución --- */
    const [resolviendo, setResolviendo] = useState<Cotizaciones | null>(null);
    const [tipoDeResolucion, setTipoDeResolucion] = useState<TipoDeResolucion>('total');
    const [serviciosAprobados, setServiciosAprobados] = useState<number[]>([]);
    const [repuestosAprobados, setRepuestosAprobados] = useState<number[]>([]);
    const [motivo, setMotivo] = useState('');
    const [errorDeResolucion, setErrorDeResolucion] = useState<string | null>(null);
    const [registrandoResolucion, setRegistrandoResolucion] = useState(false);

    /* --- #63: la conversión en orden de trabajo --- */
    const [convirtiendo, setConvirtiendo] = useState<Cotizaciones | null>(null);
    const [prioridad, setPrioridad] = useState<string>(PRIORIDAD_POR_OMISION);
    const [entrega, setEntrega] = useState<Date | null>(null);
    const [observacionesDeOrden, setObservacionesDeOrden] = useState('');
    const [errorDeConversion, setErrorDeConversion] = useState<string | null>(null);
    const [generandoOrden, setGenerandoOrden] = useState(false);

    const [detalleDe, setDetalleDe] = useState<Cotizaciones | null>(null);

    const toast = useRef<Toast>(null);
    const router = useRouter();
    const permisos = usePermisos('cotizaciones');
    const soloLectura = !permisos.tiene('cotizaciones/registrar');
    /**
     * Criterio 3. **Esto no autoriza nada**: sólo cambia el aviso que la pantalla muestra. El rechazo
     * lo hace el procedimiento con el permiso que la API lee de la sesión.
     */
    const puedeAutorizarDescuento = permisos.tiene(CLAVE_APLICAR_DESCUENTO);
    /**
     * #63. El permiso es **`ordenes/registrar`** y no una clave de cotizaciones: lo que se crea es una
     * orden, así que quien puede convertir es quien puede abrir trabajo en el taller.
     */
    const puedeConvertir = permisos.tiene('ordenes/registrar');

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            const lista = await cotizacionesService.listar({
                estadoCotizacionId: estadoFiltrado ?? undefined,
                clienteId: clienteFiltrado ?? undefined,
                desde: desde ? soloFecha(desde) : undefined,
                /* El día `hasta` es **inclusivo**: lo cierra el procedimiento (§2.b del #64). */
                hasta: hasta ? soloFecha(hasta) : undefined
            });
            setCotizaciones(lista);
            setErrorDeCarga(null);
        } catch (excepcion) {
            setCotizaciones([]);
            setErrorDeCarga(detalleDelFallo(excepcion, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    }, [estadoFiltrado, clienteFiltrado, desde, hasta]);

    useEffect(() => {
        void cargar();

        cotizacionesService
            .listarEstadosDeCotizacion()
            .then(setEstados)
            .catch(() => setEstados([]));
    }, [cargar]);

    /**
     * Los diagnósticos aprobados para el selector. Si esta lista falla, el diálogo igual sirve: el
     * usuario no puede elegir, pero la grilla se ve. Por eso el fallo no bloquea la pantalla.
     */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            try {
                const lista = await diagnosticosService.listar();

                if (vivo) {
                    setAprobados(lista.filter((item) => (item.estado ?? '').toLowerCase() === 'aprobado'));
                }
            } catch {
                if (vivo) {
                    setAprobados([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, [dialogoVisible]);

    /**
     * Los clientes para el filtro del criterio 2. Si falla, la pantalla sigue sirviendo: se pierde un
     * filtro, no la lista. Por eso el fallo no toca `errorDeCarga`.
     */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            try {
                const lista = await clientesService.listar();

                if (vivo) {
                    setClientes(lista);
                }
            } catch {
                if (vivo) {
                    setClientes([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, []);

    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_COTIZACIONES;

    /** Los totales en vivo del criterio 2, con el mismo cálculo que `sp_Cotizaciones_Recalcular`. */
    const totales = useMemo(() => calcularTotales(lineasCalculables(precarga, servicios, repuestos), descuentos ?? 0), [precarga, servicios, repuestos, descuentos]);

    const base = totales.subtotal + totales.impuestos;
    const limite = precarga?.limiteDescuentos ?? 0;
    const porcentaje = porcentajeDeDescuento(descuentos ?? 0, base);
    const superaElLimite = (descuentos ?? 0) > 0 && base > 0 && porcentaje > limite;

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setEditandoId(null);
        setDiagnosticoId(null);
        setPrecarga(null);
        setServicios([]);
        setRepuestos([]);
        setDescuentos(null);
        setCondiciones('');
        setFechaVencimiento(null);
        setErrorDePrecarga(null);
        setErrorDeLineas(null);
    };

    /**
     * Criterio 1. Cargar la precarga es también **la primera vez que se aplica el criterio 5**: si el
     * diagnóstico no está aprobado, el error llega acá y no después de que el usuario escribió las
     * condiciones.
     */
    const elegirDiagnostico = async (id: number | null) => {
        setDiagnosticoId(id);
        setPrecarga(null);
        setServicios([]);
        setRepuestos([]);
        setErrorDePrecarga(null);
        setErrorDeLineas(null);

        if (!id) {
            return;
        }

        setPrecargando(true);

        try {
            const datos = await cotizacionesService.precargar(id);
            setPrecarga(datos);
            setServicios(
                datos.servicios.map((servicio) => ({
                    servicioId: servicio.servicioId,
                    horasManoObra: servicio.horasSugeridas ?? 0,
                    /* El costo arranca en el precio del catálogo; el usuario lo puede corregir. */
                    costoManoObra: servicio.precioCatalogo ?? 0
                }))
            );
            setRepuestos(
                datos.repuestos.map((repuesto) => ({
                    productoId: repuesto.productoId,
                    cantidad: repuesto.cantidad ?? 1,
                    precioUnitario: repuesto.precioCatalogo ?? 0
                }))
            );
        } catch (excepcion) {
            setErrorDePrecarga(detalleDelFallo(excepcion, MENSAJE_PRECARGA_FALLIDA));
        } finally {
            setPrecargando(false);
        }
    };

    /**
     * #61, criterio 1. La edición **reusa la precarga** para conocer los porcentajes de impuesto —el
     * detalle guardado no los trae, porque la base no los guarda por línea— pero **las líneas se
     * cargan de la cotización, no del catálogo**: son los precios congelados, y refrescarlos acá
     * rompería la trazabilidad que el #47 verifica.
     */
    const abrirEdicion = async (cotizacion: Cotizaciones) => {
        setEditandoId(cotizacion.id);
        setDialogoVisible(true);
        setDiagnosticoId(cotizacion.diagnosticoId);
        setDescuentos(cotizacion.descuentos ?? null);
        setCondiciones(cotizacion.condiciones ?? '');
        setFechaVencimiento(cotizacion.fechaVencimiento ? new Date(cotizacion.fechaVencimiento) : null);
        setErrorDePrecarga(null);
        setErrorDeLineas(null);
        setPrecargando(true);

        try {
            const datos = await cotizacionesService.precargar(cotizacion.diagnosticoId);
            setPrecarga(datos);
        } catch (excepcion) {
            setErrorDePrecarga(detalleDelFallo(excepcion, MENSAJE_PRECARGA_FALLIDA));
        } finally {
            setPrecargando(false);
        }

        setServicios(cotizacion.servicios.map((linea) => ({ servicioId: linea.servicioId, horasManoObra: linea.horasManoObra ?? 0, costoManoObra: linea.costoManoObra ?? 0 })));
        setRepuestos(cotizacion.repuestos.map((linea) => ({ productoId: linea.productoId, cantidad: linea.cantidad ?? 0, precioUnitario: linea.precioUnitario ?? 0 })));
    };

    /**
     * #61, criterios 3 y 5. La confirmación **dice que el sistema no manda correos**: el criterio
     * pide registrar la fecha y cambiar el estado, y hacer creer lo contrario sería peor que no
     * tener el botón.
     */
    const enviar = (cotizacion: Cotizaciones) => {
        confirmDialog({
            message: DETALLE_ENVIO,
            header: CONFIRMAR_ENVIO,
            icon: 'pi pi-send',
            acceptLabel: 'Enviar',
            rejectLabel: 'Cancelar',
            accept: async () => {
                setEnviandoId(cotizacion.id);

                try {
                    const enviada = await cotizacionesService.registrarEnvio(cotizacion.id);
                    toast.current?.show({ severity: 'success', summary: MENSAJE_ENVIADA, detail: enviada.codigo, life: 4000 });
                    await cargar();
                } catch (excepcion) {
                    /* Criterio 5: el literal, y **el estado anterior intacto** — lo garantiza el ROLLBACK. */
                    toast.current?.show({ severity: 'error', summary: MENSAJE_ENVIO_FALLIDO, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
                } finally {
                    setEnviandoId(null);
                }
            }
        });
    };

    const guardar = async () => {
        if (!diagnosticoId || !precarga) {
            setErrorDePrecarga(MENSAJE_CAMPOS_OBLIGATORIOS);
            return;
        }

        const conLineas = servicios.filter((linea) => linea.costoManoObra >= 0).length + repuestos.filter((linea) => linea.cantidad > 0).length;

        if (conLineas === 0) {
            setErrorDeLineas(MENSAJE_SIN_LINEAS);
            return;
        }

        setErrorDeLineas(null);
        setGuardando(true);

        try {
            /*
             * **Sin totales en el cuerpo**: los calcula el procedimiento (criterio 2 del #60 y del
             * #61) y la API rechaza la petición con un 400 si vienen. Los de arriba son para que el
             * usuario vea lo que va a guardar.
             */
            if (editandoId) {
                const actualizada = await cotizacionesService.actualizar(editandoId, {
                    fechaVencimiento: fechaVencimiento ? fechaVencimiento.toISOString() : undefined,
                    condiciones,
                    descuentos: descuentos ?? 0,
                    servicios,
                    repuestos
                });

                toast.current?.show({ severity: 'success', summary: MENSAJE_ACTUALIZACION_EXITOSA, detail: actualizada.codigo, life: 4000 });
                cerrarDialogo();
                await cargar();

                return;
            }

            const creada = await cotizacionesService.crear({
                diagnosticoId,
                fechaVencimiento: fechaVencimiento ? fechaVencimiento.toISOString() : undefined,
                condiciones: condiciones.trim() || undefined,
                descuentos: descuentos ?? undefined,
                servicios,
                repuestos
            });

            toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: creada.codigo, life: 4000 });
            cerrarDialogo();
            await cargar();
        } catch (excepcion) {
            toast.current?.show({
                severity: 'error',
                summary: editandoId ? MENSAJE_ACTUALIZACION_FALLIDA : MENSAJE_ALTA_FALLIDA,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 8000
            });
        } finally {
            setGuardando(false);
        }
    };

    const abrirResolucion = (cotizacion: Cotizaciones) => {
        setResolviendo(cotizacion);
        setTipoDeResolucion('total');
        /* La parcial arranca con **todo marcado**: desmarcar lo que el cliente no quiso es menos trabajo. */
        setServiciosAprobados(cotizacion.servicios.map((linea) => linea.id));
        setRepuestosAprobados(cotizacion.repuestos.map((linea) => linea.id));
        setMotivo('');
        setErrorDeResolucion(null);
    };

    const cerrarResolucion = () => {
        setResolviendo(null);
        setErrorDeResolucion(null);
    };

    /**
     * #62, criterios 1 a 5.
     *
     * `confirmaVencida` se manda **cuando el usuario ya aceptó la advertencia**, no siempre: la
     * pantalla pregunta primero (criterio 4) y la API vuelve a exigirlo por su cuenta, porque el
     * criterio se cumpliría sólo de un lado si alguien llamara a la API directo.
     */
    const registrarResolucion = async (cotizacion: Cotizaciones, confirmaVencida: boolean) => {
        if (tipoDeResolucion === 'rechazo' && !motivo.trim()) {
            setErrorDeResolucion(MENSAJE_MOTIVO_REQUERIDO);
            return;
        }

        if (tipoDeResolucion === 'parcial' && serviciosAprobados.length + repuestosAprobados.length === 0) {
            setErrorDeResolucion(MENSAJE_SIN_LINEAS_APROBADAS);
            return;
        }

        setErrorDeResolucion(null);
        setRegistrandoResolucion(true);

        try {
            const resuelta = await cotizacionesService.resolver(cotizacion.id, {
                tipo: tipoDeResolucion,
                servicios: tipoDeResolucion === 'parcial' ? serviciosAprobados : undefined,
                repuestos: tipoDeResolucion === 'parcial' ? repuestosAprobados : undefined,
                motivo: tipoDeResolucion === 'rechazo' ? motivo.trim() : undefined,
                confirmaVencida: confirmaVencida || undefined
            });

            toast.current?.show({
                severity: 'success',
                summary: tipoDeResolucion === 'rechazo' ? MENSAJE_RECHAZADA : MENSAJE_APROBADA,
                detail: `${resuelta.codigo} · ${resuelta.estado}`,
                life: 4000
            });
            cerrarResolucion();
            await cargar();
        } catch (excepcion) {
            toast.current?.show({ severity: 'error', summary: MENSAJE_RESOLUCION_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        } finally {
            setRegistrandoResolucion(false);
        }
    };

    /**
     * Criterio 4: **advertir y permitir continuar**. Si la cotización está vencida se pregunta y, si
     * el usuario acepta, se llama con la confirmación explícita.
     */
    const resolver = (cotizacion: Cotizaciones) => {
        if (!estaVencida(cotizacion.fechaVencimiento, cotizacion.estado) && !cotizacion.estaVencida) {
            void registrarResolucion(cotizacion, false);
            return;
        }

        confirmDialog({
            message: MENSAJE_VENCIDA,
            header: 'Cotización vencida',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Registrar de todos modos',
            rejectLabel: 'Cancelar',
            accept: () => void registrarResolucion(cotizacion, true)
        });
    };

    const abrirConversion = (cotizacion: Cotizaciones) => {
        setConvirtiendo(cotizacion);
        setPrioridad(PRIORIDAD_POR_OMISION);
        setEntrega(null);
        setObservacionesDeOrden('');
        setErrorDeConversion(null);
    };

    /**
     * #63, criterios 2, 4 y 5.
     *
     * **Sólo se manda lo que la cotización no tiene** —prioridad, fecha de entrega y observaciones—:
     * las líneas las arma el procedimiento con las aprobadas, y el cliente y el vehículo también.
     *
     * Al terminar **redirige al detalle de la orden** (criterio 5). El literal del criterio 4 llega
     * del servidor **con el código de la orden existente**, así que el toast ya alcanza para que la
     * persona sepa cuál abrir.
     */
    const convertir = async (cotizacion: Cotizaciones) => {
        if (!entrega) {
            setErrorDeConversion(MENSAJE_CAMPOS_OBLIGATORIOS);
            return;
        }

        setErrorDeConversion(null);
        setGenerandoOrden(true);

        try {
            const orden = await cotizacionesService.convertirEnOrden(cotizacion.id, {
                fechaEstimadaEntrega: entrega.toISOString(),
                prioridad,
                observaciones: observacionesDeOrden.trim() || undefined
            });

            toast.current?.show({ severity: 'success', summary: MENSAJE_ORDEN_GENERADA, detail: orden.codigo, life: 4000 });
            setConvirtiendo(null);

            /*
             * Criterio 5: **al detalle** de la orden creada, no a la lista. El detalle es un diálogo
             * dentro de `/ordenes`, así que se pide por la URL y esa pantalla lo abre. Sin el
             * identificador, el usuario aterrizaba en una lista y tenía que buscar a mano la orden
             * que acababa de generar.
             */
            router.push(`/ordenes?orden=${orden.id}`);
        } catch (excepcion) {
            const detalle = detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO);

            /*
             * Criterio 4: el mensaje trae el código de la orden que ya existe —lo pone el
             * procedimiento— y el criterio pide **ofrecer abrirla**. Se ofrece de verdad, con un
             * diálogo que lleva a su detalle; decir el código y dejar al usuario buscándolo es la
             * mitad del criterio.
             */
            const codigoExistente = detalle.match(/ORD-\d{4}-\d{4}/)?.[0];

            if (codigoExistente) {
                setConvirtiendo(null);
                confirmDialog({
                    message: `${detalle} ¿Desea abrirla?`,
                    header: 'La cotización ya tiene orden',
                    icon: 'pi pi-info-circle',
                    style: { maxWidth: '32rem' },
                    acceptLabel: 'Abrir la orden',
                    rejectLabel: 'Cerrar',
                    accept: () => router.push(`/ordenes?codigo=${codigoExistente}`)
                });

                return;
            }

            toast.current?.show({ severity: 'error', summary: MENSAJE_CONVERSION_FALLIDA, detail: detalle, life: 8000 });
        } finally {
            setGenerandoOrden(false);
        }
    };

    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <h5 className="m-0">Cotizaciones</h5>
                <div className="flex flex-wrap gap-2">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={filtro} onChange={(evento) => setFiltro(evento.target.value)} placeholder="Buscar" />
                    </span>
                    <Dropdown
                        value={estadoFiltrado}
                        options={estados}
                        optionLabel="nombre"
                        optionValue="id"
                        onChange={(evento) => setEstadoFiltrado(evento.value ?? null)}
                        placeholder="Todos los estados"
                        showClear
                    />
                    {!soloLectura && <Button label="Generar cotización" icon="pi pi-plus" onClick={() => setDialogoVisible(true)} />}
                </div>
            </div>
            {/* #64, criterio 2: cliente y rango de fechas. Van al servidor, como en el #52 y el #59. */}
            <div className="flex flex-wrap gap-2 align-items-center">
                <Dropdown
                    value={clienteFiltrado}
                    options={clientes}
                    optionLabel="nombre"
                    optionValue="id"
                    onChange={(evento) => setClienteFiltrado(evento.value ?? null)}
                    placeholder="Todos los clientes"
                    showClear
                    filter
                    className="w-full sm:w-14rem"
                />
                <Calendar value={desde} onChange={(evento) => setDesde((evento.value as Date) ?? null)} dateFormat="dd/mm/yy" showIcon placeholder="Emitidas desde" className="w-full sm:w-12rem" />
                <Calendar value={hasta} onChange={(evento) => setHasta((evento.value as Date) ?? null)} dateFormat="dd/mm/yy" showIcon placeholder="hasta" className="w-full sm:w-12rem" />
                {(clienteFiltrado || desde || hasta || estadoFiltrado) && (
                    <Button
                        label="Limpiar"
                        icon="pi pi-filter-slash"
                        text
                        size="small"
                        onClick={() => {
                            setClienteFiltrado(null);
                            setDesde(null);
                            setHasta(null);
                            setEstadoFiltrado(null);
                        }}
                    />
                )}
            </div>
            <div className="flex flex-wrap gap-3 align-items-center">
                <span className="text-500 text-sm">
                    {cotizaciones.length} {cotizaciones.length === 1 ? 'cotización' : 'cotizaciones'}
                </span>
                {/* Criterio 3: la leyenda del resaltado, para que el color signifique algo. */}
                {cotizaciones.some((item) => item.estaVencida) && <span className="text-500 text-sm">{LEYENDA_VENCIDAS}</span>}
            </div>
        </div>
    );

    const pieDelDialogo = (
        <div className="flex justify-content-end gap-2">
            <Button label="Cancelar" icon="pi pi-times" text onClick={cerrarDialogo} disabled={guardando} />
            <Button label={editandoId ? 'Guardar' : 'Generar'} icon="pi pi-check" onClick={guardar} loading={guardando} disabled={!precarga || precargando} />
        </div>
    );

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />

                    {errorDeCarga && (
                        <Message
                            severity="error"
                            className="w-full mb-3"
                            content={
                                <div className="flex flex-wrap align-items-center justify-content-between gap-3 w-full">
                                    <span>{errorDeCarga}</span>
                                    <Button label="Reintentar" icon="pi pi-refresh" size="small" onClick={cargar} loading={cargando} />
                                </div>
                            }
                        />
                    )}

                    <DataTable
                        value={cotizaciones}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['codigo', 'clienteNombre', 'placa', 'codigoRecepcion', 'estado']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                        selectionMode="single"
                        onSelectionChange={(evento) => setDetalleDe(evento.value as Cotizaciones)}
                        /* Criterio 3: la clase la decide la bandera que calcula el servidor. */
                        rowClassName={claseDeFila}
                        sortField="fechaEmision"
                        sortOrder={-1}
                    >
                        <Column field="codigo" header="Código" sortable />
                        <Column field="clienteNombre" header="Cliente" sortable />
                        <Column field="placa" header="Vehículo" body={(fila: Cotizaciones) => `${fila.placa}${fila.marca ? ` · ${fila.marca}` : ''}`} />
                        <Column field="fechaEmision" header="Emisión" body={(fila: Cotizaciones) => enFecha(fila.fechaEmision)} sortable />
                        <Column field="fechaVencimiento" header="Vence" body={(fila: Cotizaciones) => enFecha(fila.fechaVencimiento)} sortable />
                        <Column field="total" header="Total" body={(fila: Cotizaciones) => enColones(fila.total)} sortable />
                        <Column
                            field="estado"
                            header="Estado"
                            body={(fila: Cotizaciones) => (
                                <div className="flex align-items-center gap-2">
                                    <Tag value={fila.estado ?? '—'} severity={severidadDeEstado(fila.estado)} />
                                    {/* Vencida **de hecho** aunque su estado no lo diga: lo calcula el servidor. */}
                                    {fila.estaVencida && <Tag value="Vencida" severity="danger" icon="pi pi-clock" />}
                                </div>
                            )}
                            sortable
                        />
                        {!soloLectura && (
                            <Column
                                header="Acciones"
                                body={(fila: Cotizaciones) => (
                                    <div className="flex gap-1">
                                        {/* #61: los botones sólo cuando el estado lo permite. La regla real está en el procedimiento. */}
                                        <Button
                                            icon="pi pi-pencil"
                                            text
                                            rounded
                                            aria-label="Modificar la cotización"
                                            tooltip="Modificar"
                                            disabled={!esEditable(fila.estado, fila.usuarioResuelveId)}
                                            onClick={(evento) => {
                                                evento.stopPropagation();
                                                void abrirEdicion(fila);
                                            }}
                                        />
                                        {/* #63, criterio 1: sólo con la cotización aprobada total o parcialmente. */}
                                        {puedeConvertir && esConvertible(fila.estado) && (
                                            <Button
                                                icon="pi pi-wrench"
                                                text
                                                rounded
                                                aria-label={ETIQUETA_CONVERTIR}
                                                tooltip={ETIQUETA_CONVERTIR}
                                                onClick={(evento) => {
                                                    evento.stopPropagation();
                                                    abrirConversion(fila);
                                                }}
                                            />
                                        )}
                                        <Button
                                            icon="pi pi-check-square"
                                            text
                                            rounded
                                            aria-label="Resolver la cotización"
                                            tooltip="Aprobar o rechazar"
                                            disabled={!esResolvible(fila.estado, fila.usuarioResuelveId)}
                                            onClick={(evento) => {
                                                evento.stopPropagation();
                                                abrirResolucion(fila);
                                            }}
                                        />
                                        <Button
                                            icon="pi pi-send"
                                            text
                                            rounded
                                            aria-label="Enviar la cotización al cliente"
                                            tooltip="Enviar al cliente"
                                            loading={enviandoId === fila.id}
                                            disabled={!esEditable(fila.estado, fila.usuarioResuelveId)}
                                            onClick={(evento) => {
                                                evento.stopPropagation();
                                                enviar(fila);
                                            }}
                                        />
                                    </div>
                                )}
                                style={{ width: '11rem' }}
                            />
                        )}
                    </DataTable>
                </div>
            </div>

            {/* --- El alta (criterios 1 a 4) --- */}
            <Dialog header={editandoId ? 'Modificar cotización' : 'Generar cotización'} visible={dialogoVisible} style={{ width: '55rem' }} breakpoints={{ '960px': '95vw' }} modal onHide={cerrarDialogo} footer={pieDelDialogo}>
                <div className="formgrid grid">
                    <div className="field col-12">
                        <label htmlFor="diagnostico">Diagnóstico aprobado *</label>
                        <Dropdown
                            id="diagnostico"
                            value={diagnosticoId}
                            options={aprobados}
                            optionValue="id"
                            optionLabel="codigoRecepcion"
                            itemTemplate={(item: Diagnostico) => (
                                <div className="flex flex-column">
                                    <span>{item.codigoRecepcion}</span>
                                    <small className="text-500">
                                        {item.clienteNombre} · {item.placa}
                                    </small>
                                </div>
                            )}
                            onChange={(evento) => void elegirDiagnostico(evento.value ?? null)}
                            placeholder={aprobados.length > 0 ? 'Seleccione el diagnóstico' : MENSAJE_SIN_DIAGNOSTICOS_APROBADOS}
                            /* En edición el diagnóstico no se cambia: eso sería otra cotización. */
                            disabled={Boolean(editandoId) || aprobados.length === 0 || precargando}
                            className="w-full"
                            filter
                        />
                        {errorDePrecarga && <small className="p-error block mt-1">{errorDePrecarga}</small>}
                    </div>

                    {precargando && (
                        <div className="col-12 flex align-items-center gap-2 text-500">
                            <i className="pi pi-spin pi-spinner" /> Precargando el diagnóstico…
                        </div>
                    )}

                    {precarga && (
                        <>
                            {/* Criterio 1: cliente y vehículo, no editables — salen del diagnóstico. */}
                            <div className="col-12">
                                <Message severity="info" className="w-full" text={AVISO_PRECIOS_SE_CONGELAN} />
                            </div>
                            <div className="field col-12 md:col-6">
                                <label>Cliente</label>
                                <InputText value={precarga.clienteNombre} readOnly className="w-full" />
                            </div>
                            <div className="field col-12 md:col-6">
                                <label>Vehículo</label>
                                <InputText value={`${precarga.placa}${precarga.marca ? ` · ${precarga.marca}` : ''}${precarga.modelo ? ` ${precarga.modelo}` : ''}`} readOnly className="w-full" />
                            </div>
                            <div className="field col-12">
                                <label>Problemas encontrados</label>
                                <InputTextarea value={precarga.problemasEncontrados ?? ''} rows={2} readOnly className="w-full" autoResize />
                            </div>

                            <Divider />

                            <div className="col-12">
                                <h6>Mano de obra</h6>
                                {servicios.length === 0 && <span className="text-500">{SIN_SERVICIOS}</span>}
                                {servicios.map((linea, indice) => {
                                    const catalogo = precarga.servicios.find((item) => item.servicioId === linea.servicioId);

                                    return (
                                        <div key={linea.servicioId} className="formgrid grid align-items-end mb-2">
                                            <div className="field col-12 md:col-6 mb-0">
                                                <label className="text-500 text-sm">{catalogo?.nombre ?? `Servicio ${linea.servicioId}`}</label>
                                                <small className="block text-500">{catalogo?.codigoInterno}</small>
                                            </div>
                                            <div className="field col-6 md:col-2 mb-0">
                                                <label htmlFor={`horas-${indice}`} className="text-sm">
                                                    Horas
                                                </label>
                                                <InputNumber
                                                    inputId={`horas-${indice}`}
                                                    value={linea.horasManoObra}
                                                    onValueChange={(evento) =>
                                                        setServicios(servicios.map((item, i) => (i === indice ? { ...item, horasManoObra: evento.value ?? 0 } : item)))
                                                    }
                                                    minFractionDigits={0}
                                                    maxFractionDigits={2}
                                                    min={0}
                                                    className="w-full"
                                                />
                                            </div>
                                            <div className="field col-6 md:col-3 mb-0">
                                                <label htmlFor={`costo-${indice}`} className="text-sm">
                                                    Costo
                                                </label>
                                                <InputNumber
                                                    inputId={`costo-${indice}`}
                                                    value={linea.costoManoObra}
                                                    onValueChange={(evento) =>
                                                        setServicios(servicios.map((item, i) => (i === indice ? { ...item, costoManoObra: evento.value ?? 0 } : item)))
                                                    }
                                                    mode="currency"
                                                    currency="CRC"
                                                    locale="es-CR"
                                                    min={0}
                                                    className="w-full"
                                                />
                                            </div>
                                            <div className="field col-12 md:col-1 mb-0">
                                                <Button
                                                    icon="pi pi-trash"
                                                    text
                                                    severity="danger"
                                                    aria-label="Quitar el servicio"
                                                    onClick={() => setServicios(servicios.filter((_, i) => i !== indice))}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="col-12">
                                <h6>Repuestos</h6>
                                {repuestos.length === 0 && <span className="text-500">{SIN_REPUESTOS}</span>}
                                {repuestos.map((linea, indice) => {
                                    const catalogo = precarga.repuestos.find((item) => item.productoId === linea.productoId);
                                    const insuficiente = (catalogo?.existenciaDisponible ?? 0) < linea.cantidad;

                                    return (
                                        <div key={linea.productoId} className="formgrid grid align-items-end mb-2">
                                            <div className="field col-12 md:col-6 mb-0">
                                                <label className="text-500 text-sm">{catalogo?.nombre ?? `Producto ${linea.productoId}`}</label>
                                                <small className="block text-500">
                                                    {catalogo?.codigoInterno}
                                                    {/* Aviso, **no** bloqueo: cotizar algo que hay que pedir es normal. */}
                                                    {insuficiente && ` · existencia ${catalogo?.existenciaDisponible ?? 0}`}
                                                </small>
                                            </div>
                                            <div className="field col-6 md:col-2 mb-0">
                                                <label htmlFor={`cantidad-${indice}`} className="text-sm">
                                                    Cantidad
                                                </label>
                                                <InputNumber
                                                    inputId={`cantidad-${indice}`}
                                                    value={linea.cantidad}
                                                    onValueChange={(evento) => setRepuestos(repuestos.map((item, i) => (i === indice ? { ...item, cantidad: evento.value ?? 0 } : item)))}
                                                    minFractionDigits={0}
                                                    maxFractionDigits={2}
                                                    min={0}
                                                    className={insuficiente ? 'w-full p-invalid' : 'w-full'}
                                                />
                                            </div>
                                            <div className="field col-6 md:col-3 mb-0">
                                                <label htmlFor={`precio-${indice}`} className="text-sm">
                                                    Precio
                                                </label>
                                                <InputNumber
                                                    inputId={`precio-${indice}`}
                                                    value={linea.precioUnitario}
                                                    onValueChange={(evento) =>
                                                        setRepuestos(repuestos.map((item, i) => (i === indice ? { ...item, precioUnitario: evento.value ?? 0 } : item)))
                                                    }
                                                    mode="currency"
                                                    currency="CRC"
                                                    locale="es-CR"
                                                    min={0}
                                                    className="w-full"
                                                />
                                            </div>
                                            <div className="field col-12 md:col-1 mb-0">
                                                <Button
                                                    icon="pi pi-trash"
                                                    text
                                                    severity="danger"
                                                    aria-label="Quitar el repuesto"
                                                    onClick={() => setRepuestos(repuestos.filter((_, i) => i !== indice))}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                                {errorDeLineas && <small className="p-error block mt-1">{errorDeLineas}</small>}
                            </div>

                            <Divider />

                            {/* Criterio 2: los siete datos del documento. */}
                            <div className="field col-12 md:col-4">
                                <label htmlFor="vencimiento">Vence el</label>
                                <Calendar
                                    inputId="vencimiento"
                                    value={fechaVencimiento}
                                    onChange={(evento) => setFechaVencimiento((evento.value as Date) ?? null)}
                                    dateFormat="dd/mm/yy"
                                    showIcon
                                    className="w-full"
                                    placeholder="15 días"
                                />
                            </div>
                            <div className="field col-12 md:col-4">
                                <label htmlFor="descuentos">Descuento</label>
                                <InputNumber
                                    inputId="descuentos"
                                    value={descuentos}
                                    onValueChange={(evento) => setDescuentos(evento.value ?? null)}
                                    mode="currency"
                                    currency="CRC"
                                    locale="es-CR"
                                    min={0}
                                    className="w-full"
                                />
                            </div>
                            <div className="field col-12 md:col-4">
                                <label>Total estimado</label>
                                <InputText value={enColones(totales.total)} readOnly className="w-full font-bold" />
                            </div>

                            {/* Criterio 3: el aviso antes de guardar. El rechazo real es del servidor. */}
                            {superaElLimite && (
                                <div className="col-12">
                                    <Message severity={puedeAutorizarDescuento ? 'warn' : 'error'} className="w-full" text={avisoDeLimite(porcentaje, limite, puedeAutorizarDescuento)} />
                                </div>
                            )}

                            <div className="field col-12">
                                <label htmlFor="condiciones">Condiciones u observaciones</label>
                                <InputTextarea id="condiciones" value={condiciones} onChange={(evento) => setCondiciones(evento.target.value)} rows={2} maxLength={500} className="w-full" autoResize />
                            </div>

                            <div className="col-12">
                                <div className="flex flex-column gap-1 text-right">
                                    <span>Subtotal: {enColones(totales.subtotal)}</span>
                                    <span>Impuestos: {enColones(totales.impuestos)}</span>
                                    <span>Descuentos: {enColones(totales.descuentos)}</span>
                                    <span className="font-bold text-lg">Total: {enColones(totales.total)}</span>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </Dialog>

            {/* --- La conversión en orden de trabajo (#63) --- */}
            <Dialog
                header={ETIQUETA_CONVERTIR}
                visible={Boolean(convirtiendo)}
                style={{ width: '40rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={() => setConvirtiendo(null)}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setConvirtiendo(null)} disabled={generandoOrden} />
                        <Button label="Generar orden" icon="pi pi-check" loading={generandoOrden} onClick={() => convirtiendo && convertir(convirtiendo)} />
                    </div>
                }
            >
                {convirtiendo && (
                    <div className="formgrid grid">
                        <div className="col-12">
                            <Message
                                severity="info"
                                className="w-full"
                                text={`Se copian a la orden únicamente las líneas aprobadas: ${convirtiendo.servicios.filter((linea) => linea.aprobado).length} de mano de obra y ${convirtiendo.repuestos.filter((linea) => linea.aprobado).length} de repuestos.`}
                            />
                        </div>

                        {/*
                         * §2.e: la cotización **no tiene** prioridad ni fecha de entrega, así que la
                         * conversión las pide. La fecha es obligatoria por el criterio 3 del #65: es la
                         * misma tabla por las dos puertas, y gana la regla más estricta.
                         */}
                        <div className="field col-12 md:col-6">
                            <label htmlFor="entrega-orden">Entrega estimada *</label>
                            <Calendar inputId="entrega-orden" value={entrega} onChange={(evento) => setEntrega((evento.value as Date) ?? null)} dateFormat="dd/mm/yy" showIcon className="w-full" />
                            {errorDeConversion && <small className="p-error block mt-1">{errorDeConversion}</small>}
                        </div>

                        <div className="field col-12 md:col-6">
                            <label htmlFor="prioridad-orden">Prioridad</label>
                            <Dropdown
                                inputId="prioridad-orden"
                                value={prioridad}
                                options={PRIORIDADES}
                                optionLabel="etiqueta"
                                optionValue="valor"
                                onChange={(evento) => setPrioridad(evento.value)}
                                className="w-full"
                            />
                        </div>

                        <div className="field col-12">
                            <label htmlFor="observaciones-orden">Observaciones de la orden</label>
                            <InputTextarea
                                id="observaciones-orden"
                                value={observacionesDeOrden}
                                onChange={(evento) => setObservacionesDeOrden(evento.target.value)}
                                rows={2}
                                maxLength={300}
                                className="w-full"
                                autoResize
                            />
                        </div>
                    </div>
                )}
            </Dialog>

            {/* --- La resolución (#62, criterios 1 a 5) --- */}
            <Dialog
                header={`Resolver ${resolviendo?.codigo ?? ''}`}
                visible={Boolean(resolviendo)}
                style={{ width: '45rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={cerrarResolucion}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={cerrarResolucion} disabled={registrandoResolucion} />
                        <Button
                            label={tipoDeResolucion === 'rechazo' ? 'Rechazar' : 'Aprobar'}
                            icon={tipoDeResolucion === 'rechazo' ? 'pi pi-times-circle' : 'pi pi-check'}
                            severity={tipoDeResolucion === 'rechazo' ? 'danger' : undefined}
                            loading={registrandoResolucion}
                            onClick={() => resolviendo && resolver(resolviendo)}
                        />
                    </div>
                }
            >
                {resolviendo && (
                    <div className="flex flex-column gap-3">
                        {(resolviendo.estaVencida || estaVencida(resolviendo.fechaVencimiento, resolviendo.estado)) && <Message severity="warn" className="w-full" text={MENSAJE_VENCIDA} />}

                        <SelectButton
                            value={tipoDeResolucion}
                            options={[
                                { label: 'Aprobar todo', value: 'total' },
                                { label: 'Aprobar parte', value: 'parcial' },
                                { label: 'Rechazar', value: 'rechazo' }
                            ]}
                            onChange={(evento) => evento.value && setTipoDeResolucion(evento.value as TipoDeResolucion)}
                            allowEmpty={false}
                        />

                        {/* Criterio 1: qué líneas quedan autorizadas. Sólo en la parcial. */}
                        {tipoDeResolucion === 'parcial' && (
                            <div className="flex flex-column gap-2">
                                {resolviendo.servicios.length > 0 && <h6 className="m-0">Mano de obra</h6>}
                                {resolviendo.servicios.map((linea) => (
                                    <div key={`s-${linea.id}`} className="flex align-items-center gap-2">
                                        <Checkbox
                                            inputId={`s-${linea.id}`}
                                            checked={serviciosAprobados.includes(linea.id)}
                                            onChange={(evento) =>
                                                setServiciosAprobados(evento.checked ? [...serviciosAprobados, linea.id] : serviciosAprobados.filter((id) => id !== linea.id))
                                            }
                                        />
                                        <label htmlFor={`s-${linea.id}`} className="flex-1">
                                            {linea.nombre ?? `Servicio ${linea.servicioId}`}
                                        </label>
                                        <span className="text-500">{enColones(linea.costoManoObra)}</span>
                                    </div>
                                ))}

                                {resolviendo.repuestos.length > 0 && <h6 className="m-0">Repuestos</h6>}
                                {resolviendo.repuestos.map((linea) => (
                                    <div key={`r-${linea.id}`} className="flex align-items-center gap-2">
                                        <Checkbox
                                            inputId={`r-${linea.id}`}
                                            checked={repuestosAprobados.includes(linea.id)}
                                            onChange={(evento) =>
                                                setRepuestosAprobados(evento.checked ? [...repuestosAprobados, linea.id] : repuestosAprobados.filter((id) => id !== linea.id))
                                            }
                                        />
                                        <label htmlFor={`r-${linea.id}`} className="flex-1">
                                            {linea.nombre ?? `Repuesto ${linea.productoId}`} × {linea.cantidad}
                                        </label>
                                        <span className="text-500">{enColones((linea.cantidad ?? 0) * (linea.precioUnitario ?? 0))}</span>
                                    </div>
                                ))}

                                {/* Lo no aprobado **queda en el documento** marcado como tal (§2.e), no se borra. */}
                                <small className="text-500">Las líneas que queden sin marcar se conservan en la cotización como no aprobadas.</small>
                            </div>
                        )}

                        {/* Criterio 3: el motivo, obligatorio al rechazar. */}
                        {tipoDeResolucion === 'rechazo' && (
                            <div className="field">
                                <label htmlFor="motivo">Motivo del rechazo *</label>
                                <InputTextarea id="motivo" value={motivo} onChange={(evento) => setMotivo(evento.target.value)} rows={3} maxLength={500} className="w-full" autoResize />
                            </div>
                        )}

                        {errorDeResolucion && <small className="p-error">{errorDeResolucion}</small>}
                    </div>
                )}
            </Dialog>

            {/* --- El detalle --- */}
            <Dialog header={detalleDe?.codigo ?? 'Cotización'} visible={Boolean(detalleDe)} style={{ width: '50rem' }} breakpoints={{ '960px': '95vw' }} modal onHide={() => setDetalleDe(null)}>
                {detalleDe && (
                    <div className="flex flex-column gap-3">
                        <div className="flex flex-wrap gap-3">
                            <Tag value={detalleDe.estado ?? '—'} severity={severidadDeEstado(detalleDe.estado)} />
                            {detalleDe.estaVencida && <Tag value="Vencida" severity="danger" icon="pi pi-clock" />}
                        </div>
                        <div className="grid">
                            <div className="col-12 md:col-6">
                                <small className="text-500 block">Cliente</small>
                                {detalleDe.clienteNombre}
                            </div>
                            <div className="col-12 md:col-6">
                                <small className="text-500 block">Vehículo</small>
                                {detalleDe.placa}
                                {detalleDe.marca ? ` · ${detalleDe.marca}` : ''}
                                {detalleDe.modelo ? ` ${detalleDe.modelo}` : ''}
                            </div>
                            <div className="col-12 md:col-6">
                                <small className="text-500 block">Emitida</small>
                                {enFechaHora(detalleDe.fechaEmision)}
                            </div>
                            <div className="col-12 md:col-6">
                                <small className="text-500 block">Vence</small>
                                {enFecha(detalleDe.fechaVencimiento)}
                            </div>
                            <div className="col-12">
                                <small className="text-500 block">Diagnóstico</small>
                                {detalleDe.codigoRecepcion}
                            </div>
                        </div>

                        <Divider />

                        <h6 className="m-0">Mano de obra</h6>
                        {detalleDe.servicios.length === 0 ? (
                            <span className="text-500">{SIN_SERVICIOS}</span>
                        ) : (
                            <DataTable value={detalleDe.servicios} dataKey="id" responsiveLayout="scroll">
                                <Column field="nombre" header="Servicio" />
                                <Column field="horasManoObra" header="Horas" />
                                <Column header="Costo" body={(fila) => enColones(fila.costoManoObra)} />
                                {/* #62, §2.a: un `false` significa «sin resolver» o «no aprobada» según la cabecera. */}
                                <Column
                                    header="Estado"
                                    body={(fila) => {
                                        const etiqueta = etiquetaDeLinea(fila.aprobado, estaResuelta(detalleDe.estado, detalleDe.usuarioResuelveId));

                                        return <Tag value={etiqueta.texto} severity={etiqueta.severidad} />;
                                    }}
                                />
                            </DataTable>
                        )}

                        <h6 className="m-0">Repuestos</h6>
                        {detalleDe.repuestos.length === 0 ? (
                            <span className="text-500">{SIN_REPUESTOS}</span>
                        ) : (
                            <DataTable value={detalleDe.repuestos} dataKey="id" responsiveLayout="scroll">
                                <Column field="nombre" header="Repuesto" />
                                <Column field="cantidad" header="Cantidad" />
                                <Column header="Precio" body={(fila) => enColones(fila.precioUnitario)} />
                                <Column header="Importe" body={(fila) => enColones((fila.cantidad ?? 0) * (fila.precioUnitario ?? 0))} />
                                <Column
                                    header="Estado"
                                    body={(fila) => {
                                        const etiqueta = etiquetaDeLinea(fila.aprobado, estaResuelta(detalleDe.estado, detalleDe.usuarioResuelveId));

                                        return <Tag value={etiqueta.texto} severity={etiqueta.severidad} />;
                                    }}
                                />
                            </DataTable>
                        )}

                        <Divider />

                        <div className="flex flex-column gap-1 text-right">
                            <span>Subtotal: {enColones(detalleDe.subtotal)}</span>
                            <span>Impuestos: {enColones(detalleDe.impuestos)}</span>
                            <span>Descuentos: {enColones(detalleDe.descuentos)}</span>
                            <span className="font-bold text-lg">Total: {enColones(detalleDe.total)}</span>
                        </div>

                        {detalleDe.condiciones && (
                            <div>
                                <small className="text-500 block">Condiciones</small>
                                {detalleDe.condiciones}
                            </div>
                        )}
                    </div>
                )}
            </Dialog>
        </div>
    );
};

export default CotizacionesPage;
