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
import { AlertaDeInventario, Bodega, ExistenciaDeProducto, MovimientoDeInventario, TipoDeMovimiento } from '@/types';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_ERROR_INESPERADO } from '../../../../data/errores';
import {
    AVISO_AJUSTE_AUDITADO,
    AVISO_ALERTA_POR_TOTAL,
    AVISO_FUENTES_PENDIENTES,
    MENSAJE_ALERTA_LEIDA,
    MENSAJE_SIN_ALERTAS,
    TITULO_ALERTAS,
    CONFIRMAR_TRASLADO,
    DETALLE_TRASLADO,
    MENSAJE_MISMA_BODEGA,
    MENSAJE_TRASLADO_FALLIDO,
    MENSAJE_TRASLADO_REGISTRADO,
    esMovimientoDeTraslado,
    AVISO_AUTORIZACION_NEGATIVO,
    AVISO_AUTORIZACION_QUEDA_REGISTRADA,
    CLAVE_AUTORIZAR_NEGATIVO,
    LARGO_MOTIVO_AUTORIZACION,
    MENSAJE_AUTORIZACION_DISPONIBLE,
    MENSAJE_AUTORIZACION_FALLIDA,
    MENSAJE_AUTORIZACION_REGISTRADA,
    MENSAJE_MOTIVO_AUTORIZACION_REQUERIDO,
    MENSAJE_REQUIERE_AUTORIZACION,
    TITULO_AUTORIZAR_NEGATIVO,
    esBloqueoPorExistencia,
    esFaltaDeMotivoAutorizacion,
    CONFIRMAR_AJUSTE,
    CONFIRMAR_DANIO,
    LARGO_MOTIVO_AJUSTE,
    MENSAJE_AJUSTE_CERO,
    MENSAJE_AJUSTE_FALLIDO,
    MENSAJE_AJUSTE_REGISTRADO,
    MENSAJE_DANIO_REGISTRADO,
    MENSAJE_MOTIVO_REQUERIDO,
    MENSAJE_ORIGEN_SIN_EXISTENCIA,
    esMovimientoDeRevision,
    AVISO_CANTIDAD_POSITIVA,
    MENSAJE_CANTIDAD_INVALIDA,
    MENSAJE_CARGA_MOVIMIENTOS_FALLIDA,
    MENSAJE_MOVIMIENTO_FALLIDO,
    MENSAJE_MOVIMIENTO_REGISTRADO,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_MOVIMIENTOS,
    MENSAJE_SIN_MOVIMIENTOS_FILTRADOS,
    etiquetaDeSigno,
    severidadDeSigno
} from '../../../../data/inventario';
import { ErrorDeNegocio, ErrorHttp, bodegasService, movimientosService } from '../../../../services';
import { usePermisos } from '../../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');
const soloFecha = (valor: Date | null | undefined): string | undefined => {
    if (!valor) {
        return undefined;
    }

    const mes = String(valor.getMonth() + 1).padStart(2, '0');
    const dia = String(valor.getDate()).padStart(2, '0');

    return `${valor.getFullYear()}-${mes}-${dia}`;
};

/**
 * Movimientos de inventario (#87).
 *
 * La pantalla del **corazón del módulo**: todo lo que mueve existencias termina en el mismo
 * procedimiento, y esta es la única puerta manual.
 *
 * Tres cosas que hace por decisiones que ya están tomadas:
 *
 * - **muestra la existencia actual antes de confirmar y la nueva después** (criterio 5), porque un
 *   movimiento a ciegas es un movimiento que hay que corregir;
 * - **no ofrece el traslado**: toca dos bodegas y son dos movimientos (#89);
 * - **la cantidad es siempre positiva**; el signo lo pone el tipo.
 */
const MovimientosPage = () => {
    const [movimientos, setMovimientos] = useState<MovimientoDeInventario[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    /* Los filtros del tiquete: producto, bodega, tipo y rango. */
    const [productoFiltrado, setProductoFiltrado] = useState<number | null>(null);
    const [bodegaFiltrada, setBodegaFiltrada] = useState<number | null>(null);
    const [tipoFiltrado, setTipoFiltrado] = useState<number | null>(null);
    const [rango, setRango] = useState<(Date | null)[] | null>(null);

    /*
     * **Los productos salen de las existencias.** El catálogo de productos es del #82/#83; acá lo que
     * hace falta es «qué productos puedo mover», y eso es exactamente lo que devuelve
     * `listarExistencias`: incluye los pares (producto, bodega) **sin fila**, que son justo los que hay
     * que poder elegir para una entrada (§2.b).
     */
    const [productos, setProductos] = useState<ExistenciaDeProducto[]>([]);
    const [bodegas, setBodegas] = useState<Bodega[]>([]);
    const [tipos, setTipos] = useState<TipoDeMovimiento[]>([]);

    /* El alta. */
    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [productoId, setProductoId] = useState<number | null>(null);
    const [bodegaId, setBodegaId] = useState<number | null>(null);
    const [tipoMovimientoId, setTipoMovimientoId] = useState<number | null>(null);
    const [cantidad, setCantidad] = useState<number | null>(null);
    const [documentoReferencia, setDocumentoReferencia] = useState('');
    const [observaciones, setObservaciones] = useState('');
    const [existenciaActual, setExistenciaActual] = useState<ExistenciaDeProducto | null>(null);

    /*
     * #93 — el diálogo de autorización. **Un `Dialog` y no `confirmDialog`**: el motivo es un campo
     * obligatorio y `confirmDialog` no puede hospedar uno (§11.4 de la guía).
     */
    const [autorizacionVisible, setAutorizacionVisible] = useState(false);
    const [motivoAutorizacion, setMotivoAutorizacion] = useState('');
    const [errorMotivo, setErrorMotivo] = useState<string | null>(null);
    const [autorizando, setAutorizando] = useState(false);
    const [errores, setErrores] = useState<{ productoId?: string; bodegaId?: string; tipoMovimientoId?: string; cantidad?: string }>({});
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('inventario');
    /* #88, criterio 2: **la misma clave** para el movimiento general, el ajuste y la baja. */
    const puedeRegistrar = permisos.tiene('inventario/ajustar');
    /*
     * #93, criterio 2. Decide **cuál de los dos caminos** se le ofrece a quien acaba de chocar con el
     * bloqueo: el diálogo de autorización, o el literal que le dice que busque un supervisor.
     *
     * Esconder el botón es comodidad, no seguridad —la API valida el permiso igual (§6.4)—, pero
     * ofrecer una autorización que va a dar 403 es peor que no ofrecerla.
     */
    const puedeAutorizarNegativo = permisos.tiene(CLAVE_AUTORIZAR_NEGATIVO);

    /* #88: el diálogo de ajuste y de baja. Uno solo, con dos modos: el motivo y las reglas son iguales. */
    const [ajusteVisible, setAjusteVisible] = useState(false);
    const [modoDanio, setModoDanio] = useState(false);
    const [motivo, setMotivo] = useState('');
    const [erroresAjuste, setErroresAjuste] = useState<{ productoId?: string; bodegaId?: string; cantidad?: string; motivo?: string }>({});

    /* #89: el traslado. Diálogo propio porque tiene **dos** bodegas, no una. */
    const [trasladoVisible, setTrasladoVisible] = useState(false);
    const [bodegaDestinoId, setBodegaDestinoId] = useState<number | null>(null);
    const [erroresTraslado, setErroresTraslado] = useState<{ productoId?: string; bodegaOrigenId?: string; bodegaDestinoId?: string; cantidad?: string }>({});

    /* #90, criterio 5: las alertas de existencia mínima. */
    const [alertas, setAlertas] = useState<AlertaDeInventario[]>([]);

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            setMovimientos(
                await movimientosService.listar({
                    productoId: productoFiltrado ?? undefined,
                    bodegaId: bodegaFiltrada ?? undefined,
                    tipoMovimientoId: tipoFiltrado ?? undefined,
                    /* Días del taller, no instantes: la API traduce el borde a UTC. */
                    desde: soloFecha(rango?.[0]),
                    hasta: soloFecha(rango?.[1])
                })
            );
            setErrorDeCarga(null);
        } catch (excepcion) {
            setMovimientos([]);
            setErrorDeCarga(detalleDelFallo(excepcion, MENSAJE_CARGA_MOVIMIENTOS_FALLIDA));
        } finally {
            setCargando(false);
        }
    }, [productoFiltrado, bodegaFiltrada, tipoFiltrado, rango]);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    /**
     * Criterio 5 del #90: **las alertas se recargan con la lista.**
     *
     * Un movimiento puede haber generado una, así que pedirlas una sola vez al montar dejaría la señal
     * fuera de la pantalla justo cuando acaba de ocurrir.
     */
    const cargarAlertas = useCallback(async () => {
        try {
            setAlertas(await movimientosService.listarAlertas());
        } catch {
            /* Las alertas son un aviso: si fallan, la lista de movimientos sigue sirviendo. */
            setAlertas([]);
        }
    }, []);

    useEffect(() => {
        void cargarAlertas();
    }, [cargarAlertas, movimientos]);

    const marcarLeida = async (alerta: AlertaDeInventario) => {
        try {
            setAlertas(await movimientosService.marcarAlertaLeida(alerta.id));
            toast.current?.show({ severity: 'success', summary: MENSAJE_ALERTA_LEIDA, life: 3000 });
        } catch (excepcion) {
            toast.current?.show({ severity: 'error', summary: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 6000 });
        }
    };

    /** Los tres catálogos, una sola vez. Los ids **vienen del servidor** (§11.5). */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            const [listaExistencias, listaBodegas, listaTipos] = await Promise.all([
                movimientosService.listarExistencias().catch(() => [] as ExistenciaDeProducto[]),
                bodegasService.listar().catch(() => [] as Bodega[]),
                movimientosService.listarTipos().catch(() => [] as TipoDeMovimiento[])
            ]);

            if (vivo) {
                /* Un producto puede venir repetido —una fila por bodega—, así que se deduplica. */
                const unicos = new Map<number, ExistenciaDeProducto>();
                listaExistencias.forEach((item) => {
                    if (!unicos.has(item.productoId)) {
                        unicos.set(item.productoId, item);
                    }
                });

                setProductos(Array.from(unicos.values()));
                setBodegas(listaBodegas.filter((bodega: Bodega) => bodega.activo));
                setTipos(listaTipos);
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, []);

    /**
     * Criterio 5: **la existencia actual antes de confirmar.**
     *
     * Se pide cada vez que cambian producto y bodega, porque es exactamente el dato que decide si el
     * movimiento va a dejar la existencia en negativo.
     */
    useEffect(() => {
        if (!dialogoVisible || !productoId || !bodegaId) {
            setExistenciaActual(null);
            return;
        }

        let vivo = true;

        const traer = async () => {
            try {
                const lista = await movimientosService.listarExistencias(productoId, bodegaId);

                if (vivo) {
                    setExistenciaActual(lista[0] ?? null);
                }
            } catch {
                if (vivo) {
                    setExistenciaActual(null);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, [dialogoVisible, productoId, bodegaId]);

    /*
     * §11.1 de la guía: la búsqueda va con `filters` + entrada `global` en `useMemo`. Con `globalFilter`
     * a secas la grilla se vacía y revienta con `TypeError`.
     */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const hayFiltroActivo = Boolean(filtro.trim() || productoFiltrado || bodegaFiltrada || tipoFiltrado || rango?.[0]);
    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : hayFiltroActivo ? MENSAJE_SIN_MOVIMIENTOS_FILTRADOS : MENSAJE_SIN_MOVIMIENTOS;

    /** §2.d: el traslado **no se ofrece** en el alta general. */
    const tiposDisponibles = useMemo(() => tipos.filter((tipo) => tipo.disponibleEnAltaGeneral), [tipos]);

    const tipoElegido = useMemo(() => tipos.find((tipo) => tipo.tipoMovimientoId === tipoMovimientoId) ?? null, [tipos, tipoMovimientoId]);

    /** Criterio 5: la existencia que quedaría, calculada con el signo del tipo. */
    const existenciaResultante = useMemo(() => {
        if (!existenciaActual || !tipoElegido || !cantidad) {
            return null;
        }

        return existenciaActual.existenciaActual + tipoElegido.signo * cantidad;
    }, [existenciaActual, tipoElegido, cantidad]);

    const cerrar = () => {
        setDialogoVisible(false);
        setProductoId(null);
        setBodegaId(bodegas.length === 1 ? bodegas[0].id : null);
        setTipoMovimientoId(null);
        setCantidad(null);
        setDocumentoReferencia('');
        setObservaciones('');
        setErrores({});
    };

    const guardar = async () => {
        const nuevos: typeof errores = {};

        if (!productoId) {
            nuevos.productoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!bodegaId) {
            nuevos.bodegaId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!tipoMovimientoId) {
            nuevos.tipoMovimientoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* §2.e: siempre positiva. El signo lo pone el tipo. */
        if (!cantidad || cantidad <= 0) {
            nuevos.cantidad = MENSAJE_CANTIDAD_INVALIDA;
        }

        setErrores(nuevos);

        if (Object.keys(nuevos).length > 0 || !productoId || !bodegaId || !tipoMovimientoId || !cantidad) {
            return;
        }

        setGuardando(true);

        try {
            const registrado = await movimientosService.registrar({
                productoId,
                bodegaId,
                tipoMovimientoId,
                cantidad,
                documentoReferencia: documentoReferencia.trim() || undefined,
                observaciones: observaciones.trim() || undefined
            });

            /* Criterio 5: la nueva existencia sale de la respuesta, sin una segunda llamada. */
            toast.current?.show({
                severity: 'success',
                summary: MENSAJE_MOVIMIENTO_REGISTRADO,
                detail: `${registrado.producto}: ${registrado.existenciaAnterior} → ${registrado.existenciaPosterior}`,
                life: 6000
            });

            cerrar();
            await cargar();
        } catch (excepcion) {
            /*
             * El 409 del criterio 4 llega con su literal. El diálogo **no se cierra**: el usuario puede
             * corregir la cantidad sin volver a llenar todo.
             */
            const detalle = detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO);

            /*
             * #93, criterio 2. **Los dos mensajes son verdad y hay que mostrar los dos**: el bloqueo
             * dice qué pasó, y la salida dice qué hacer. Hasta el #93 sólo se veía el primero y el
             * operador no se enteraba de que la autorización existía.
             *
             * Con el permiso, la salida es el diálogo; sin él, el literal del criterio 2.
             */
            if (esBloqueoPorExistencia(detalle) || esFaltaDeMotivoAutorizacion(detalle)) {
                if (puedeAutorizarNegativo) {
                    toast.current?.show({ severity: 'warn', summary: detalle, detail: MENSAJE_AUTORIZACION_DISPONIBLE, life: 8000 });
                    setMotivoAutorizacion('');
                    setErrorMotivo(null);
                    setAutorizacionVisible(true);
                } else {
                    toast.current?.show({ severity: 'error', summary: detalle, detail: MENSAJE_REQUIERE_AUTORIZACION, life: 10000 });
                }
            } else {
                toast.current?.show({ severity: 'error', summary: MENSAJE_MOVIMIENTO_FALLIDO, detail: detalle, life: 8000 });
            }
        } finally {
            setGuardando(false);
        }
    };

    /**
     * #93, criterios 3, 4 y 5 — confirma la autorización con su motivo.
     *
     * Reusa lo que ya está cargado en el formulario del movimiento: el usuario no vuelve a elegir
     * producto, bodega, tipo ni cantidad, que es justo lo que tiene que **ver** antes de firmar.
     */
    const confirmarAutorizacion = async () => {
        const motivo = motivoAutorizacion.trim();

        if (!motivo) {
            setErrorMotivo(MENSAJE_MOTIVO_AUTORIZACION_REQUERIDO);
            return;
        }

        if (!productoId || !bodegaId || !tipoMovimientoId || !cantidad) {
            return;
        }

        setAutorizando(true);

        try {
            const registrado = await movimientosService.autorizarNegativo({
                productoId,
                bodegaId,
                tipoMovimientoId,
                cantidad,
                motivo,
                documentoReferencia: documentoReferencia.trim() || undefined
            });

            toast.current?.show({
                severity: 'success',
                summary: MENSAJE_AUTORIZACION_REGISTRADA,
                detail: `${registrado.producto}: ${registrado.existenciaAnterior} -> ${registrado.existenciaPosterior}`,
                life: 6000
            });

            setAutorizacionVisible(false);
            cerrar();
            await cargar();
        } catch (excepcion) {
            toast.current?.show({ severity: 'error', summary: MENSAJE_AUTORIZACION_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        } finally {
            setAutorizando(false);
        }
    };

    const abrirAjuste = (danio: boolean) => {
        setModoDanio(danio);
        setProductoId(null);
        setBodegaId(bodegas.length === 1 ? bodegas[0].id : null);
        setCantidad(null);
        setMotivo('');
        setErroresAjuste({});
        setAjusteVisible(true);
    };

    /**
     * Criterios 1, 3 y 5 del #88.
     *
     * **Un diálogo con dos modos** y no dos diálogos: el motivo, la cantidad y la existencia visible son
     * los mismos; lo que cambia es el signo —la baja siempre resta— y el endpoint.
     */
    const guardarAjuste = () => {
        const nuevos: typeof erroresAjuste = {};

        if (!productoId) {
            nuevos.productoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!bodegaId) {
            nuevos.bodegaId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* En la baja la cantidad es positiva; en el ajuste, cualquiera salvo cero. */
        if (!cantidad || (modoDanio && cantidad <= 0)) {
            nuevos.cantidad = modoDanio ? MENSAJE_CANTIDAD_INVALIDA : MENSAJE_AJUSTE_CERO;
        }

        /* Criterio 1: el motivo **siempre**. */
        if (!motivo.trim()) {
            nuevos.motivo = MENSAJE_MOTIVO_REQUERIDO;
        }

        setErroresAjuste(nuevos);

        if (Object.keys(nuevos).length > 0 || !productoId || !bodegaId || !cantidad) {
            return;
        }

        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{modoDanio ? CONFIRMAR_DANIO : CONFIRMAR_AJUSTE}</span>
                    {/* §2.c: se dice **dónde queda** el registro, porque es la razón de que sea obligatorio. */}
                    <small className="text-500">{AVISO_AJUSTE_AUDITADO}</small>
                </div>
            ),
            header: modoDanio ? 'Baja por producto dañado' : 'Ajuste de inventario',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: modoDanio ? 'Registrar baja' : 'Aplicar ajuste',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho propio. */
            style: { maxWidth: '32rem' },
            accept: async () => {
                setGuardando(true);

                try {
                    const registrado = modoDanio
                        ? await movimientosService.registrarDanio({ productoId, bodegaId, cantidad, motivo: motivo.trim() })
                        : await movimientosService.registrarAjuste({ productoId, bodegaId, cantidad, motivo: motivo.trim() });

                    toast.current?.show({
                        severity: 'success',
                        summary: modoDanio ? MENSAJE_DANIO_REGISTRADO : MENSAJE_AJUSTE_REGISTRADO,
                        detail: `${registrado.producto}: ${registrado.existenciaAnterior} → ${registrado.existenciaPosterior}`,
                        life: 6000
                    });

                    setAjusteVisible(false);
                    await cargar();
                } catch (excepcion) {
                    /* El 409 del criterio 5 llega con **su** literal, distinto del del movimiento general. */
                    const detalle = detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO);

                    /* #93, criterio 2: también acá el bloqueo viene con su salida. */
                    if ((esBloqueoPorExistencia(detalle) || esFaltaDeMotivoAutorizacion(detalle)) && !puedeAutorizarNegativo) {
                        toast.current?.show({ severity: 'error', summary: detalle, detail: MENSAJE_REQUIERE_AUTORIZACION, life: 10000 });
                    } else {
                        toast.current?.show({ severity: 'error', summary: MENSAJE_AJUSTE_FALLIDO, detail: detalle, life: 8000 });
                    }
                } finally {
                    setGuardando(false);
                }
            }
        });
    };

    const abrirTraslado = () => {
        setProductoId(null);
        setBodegaId(null);
        setBodegaDestinoId(null);
        setCantidad(null);
        setMotivo('');
        setErroresTraslado({});
        setTrasladoVisible(true);
    };

    /**
     * §2.e del #89: **el destino no ofrece la bodega de origen**, y sólo ofrece bodegas activas.
     *
     * El literal del criterio 2 queda como red de seguridad —la API lo valida igual— pero el error se
     * evita antes de que ocurra, que es mejor que explicarlo después.
     */
    const bodegasDestino = useMemo(() => bodegas.filter((bodega) => bodega.id !== bodegaId), [bodegas, bodegaId]);

    /** Criterios 1 a 5 del #89. */
    const guardarTraslado = () => {
        const nuevos: typeof erroresTraslado = {};

        if (!productoId) {
            nuevos.productoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!bodegaId) {
            nuevos.bodegaOrigenId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!bodegaDestinoId) {
            nuevos.bodegaDestinoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* Criterio 2: red de seguridad. El desplegable ya lo evita, pero un estado viejo podría colarse. */
        if (bodegaId && bodegaDestinoId && bodegaId === bodegaDestinoId) {
            nuevos.bodegaDestinoId = MENSAJE_MISMA_BODEGA;
        }

        if (!cantidad || cantidad <= 0) {
            nuevos.cantidad = MENSAJE_CANTIDAD_INVALIDA;
        }

        /* Criterio 3, con el dato que ya tenemos: se avisa antes del 409. */
        if (cantidad && existenciaActual && cantidad > existenciaActual.existenciaActual) {
            nuevos.cantidad = MENSAJE_ORIGEN_SIN_EXISTENCIA;
        }

        setErroresTraslado(nuevos);

        if (Object.keys(nuevos).length > 0 || !productoId || !bodegaId || !bodegaDestinoId || !cantidad) {
            return;
        }

        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_TRASLADO}</span>
                    {/* Criterio 4, dicho antes: es la diferencia entre un traslado y un ajuste. */}
                    <small className="text-500">{DETALLE_TRASLADO}</small>
                </div>
            ),
            header: 'Traslado entre bodegas',
            icon: 'pi pi-arrow-right-arrow-left',
            acceptLabel: 'Trasladar',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho propio. */
            style: { maxWidth: '32rem' },
            accept: async () => {
                setGuardando(true);

                try {
                    const par = await movimientosService.registrarTraslado({
                        productoId,
                        bodegaOrigenId: bodegaId,
                        bodegaDestinoId,
                        cantidad,
                        observaciones: motivo.trim() || undefined
                    });

                    /* La respuesta trae **las dos filas**: se muestran las dos, o parecería que faltó una. */
                    toast.current?.show({
                        severity: 'success',
                        summary: MENSAJE_TRASLADO_REGISTRADO,
                        detail: par.map((movimiento) => `${movimiento.bodega}: ${movimiento.existenciaAnterior} → ${movimiento.existenciaPosterior}`).join(' · '),
                        life: 8000
                    });

                    setTrasladoVisible(false);
                    await cargar();
                } catch (excepcion) {
                    toast.current?.show({ severity: 'error', summary: MENSAJE_TRASLADO_FALLIDO, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
                } finally {
                    setGuardando(false);
                }
            }
        });
    };

    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <h5 className="m-0">Movimientos de inventario</h5>
                <div className="flex flex-wrap gap-2">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={filtro} onChange={(evento) => setFiltro(evento.target.value)} placeholder="Buscar" />
                    </span>
                    <Dropdown
                        value={productoFiltrado}
                        options={productos}
                        optionLabel="producto"
                        optionValue="productoId"
                        onChange={(evento) => setProductoFiltrado(evento.value ?? null)}
                        placeholder="Todo producto"
                        showClear
                        filter
                    />
                    <Dropdown
                        value={bodegaFiltrada}
                        options={bodegas}
                        optionLabel="nombre"
                        optionValue="id"
                        onChange={(evento) => setBodegaFiltrada(evento.value ?? null)}
                        placeholder="Toda bodega"
                        showClear
                    />
                    <Dropdown
                        value={tipoFiltrado}
                        options={tipos}
                        optionLabel="nombre"
                        optionValue="tipoMovimientoId"
                        onChange={(evento) => setTipoFiltrado(evento.value ?? null)}
                        placeholder="Todo tipo"
                        showClear
                    />
                    {/* El calendario manda **días**: la API traduce el borde del día del taller a UTC. */}
                    <Calendar
                        value={rango as Date[] | null}
                        onChange={(evento) => setRango((evento.value as (Date | null)[]) ?? null)}
                        selectionMode="range"
                        readOnlyInput
                        showIcon
                        dateFormat="dd/mm/yy"
                        placeholder="Rango de fechas"
                    />
                    {puedeRegistrar && (
                        <>
                            <Button label="Nuevo movimiento" icon="pi pi-plus" onClick={() => setDialogoVisible(true)} />
                            {/* #88, criterio 2: las dos acciones **con la misma clave**, ocultas sin ella. */}
                            <Button label="Ajuste" icon="pi pi-sliders-h" outlined onClick={() => abrirAjuste(false)} />
                            <Button label="Producto dañado" icon="pi pi-exclamation-triangle" outlined severity="warning" onClick={() => abrirAjuste(true)} />
                            {/*
                              * #89. Acción propia y no un tipo del alta general: el traslado toca **dos**
                              * bodegas, y el movimiento general lo rechaza justamente por eso.
                              */}
                            <Button label="Traslado" icon="pi pi-arrow-right-arrow-left" outlined onClick={abrirTraslado} disabled={bodegas.length < 2} />
                        </>
                    )}
                </div>
            </div>
            <div className="flex flex-column gap-1">
                <span className="text-500 text-sm">
                    {movimientos.length} {movimientos.length === 1 ? 'movimiento' : 'movimientos'}
                </span>
                {/*
                  * §2.a del #90: **dos de las tres fuentes automáticas no existen todavía.** Se dice, para
                  * que nadie busque un movimiento de compra que no puede existir.
                  */}
                <span className="text-500 text-sm">{AVISO_FUENTES_PENDIENTES}</span>
            </div>
        </div>
    );

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />

                    {/*
                      * Criterio 5 del #90: **la alerta se muestra donde se mira el inventario.**
                      *
                      * La señal la genera el procedimiento en la misma operación —best-effort, para que una
                      * alerta caída no tumbe un consumo de repuestos— y acá se lee. Sin esto viviría en una
                      * tabla que ninguna pantalla abre.
                      */}
                    {alertas.filter((alerta) => !alerta.leida).length > 0 && (
                        <Message
                            severity="warn"
                            className="w-full mb-3"
                            content={
                                <div className="flex flex-column gap-2 w-full">
                                    <strong>{TITULO_ALERTAS}</strong>
                                    {alertas
                                        .filter((alerta) => !alerta.leida)
                                        .map((alerta) => (
                                            <div key={alerta.id} className="flex flex-wrap align-items-center justify-content-between gap-2 w-full">
                                                <span>{alerta.mensaje}</span>
                                                <Button label="Marcar leída" icon="pi pi-check" size="small" text onClick={() => marcarLeida(alerta)} />
                                            </div>
                                        ))}
                                    {/* §2.d: por qué el mínimo se compara contra el total y no por bodega. */}
                                    <small>{AVISO_ALERTA_POR_TOTAL}</small>
                                </div>
                            }
                        />
                    )}

                    {alertas.length > 0 && alertas.every((alerta) => alerta.leida) && <span className="text-500 text-sm block mb-3">{MENSAJE_SIN_ALERTAS}</span>}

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
                        value={movimientos}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['producto', 'codigoProducto', 'bodega', 'tipoMovimiento', 'documentoReferencia', 'usuario']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                    >
                        <Column field="fechaHora" header="Fecha y hora" body={(fila: MovimientoDeInventario) => enFechaHora(fila.fechaHora)} sortable />
                        <Column field="producto" header="Producto" sortable />
                        <Column field="bodega" header="Bodega" sortable />
                        <Column
                            field="tipoMovimiento"
                            header="Tipo"
                            body={(fila: MovimientoDeInventario) => (
                                <div className="flex flex-column gap-1">
                                    <span>{fila.tipoMovimiento}</span>
                                    <div className="flex flex-wrap gap-1">
                                        <Tag value={etiquetaDeSigno(fila.signo)} severity={severidadDeSigno(fila.signo)} />
                                        {/*
                                          * §4 del #88: **los ajustes y las bajas se distinguen a la
                                          * vista.** Es lo que alguien va a buscar cuando el inventario no
                                          * cuadre, y filtrar por tipo obliga a saber ya qué se busca.
                                          */}
                                        {esMovimientoDeRevision(fila.tipoMovimiento) && <Tag value="Revisar" severity="warning" icon="pi pi-flag" />}
                                        {/*
                                          * §2.c del #89: las **dos filas del par** se reconocen por su
                                          * documento. Sin esto son dos filas idénticas salvo la bodega.
                                          */}
                                        {esMovimientoDeTraslado(fila.documentoReferencia) && <Tag value={fila.documentoReferencia ?? ''} icon="pi pi-link" />}
                                    </div>
                                </div>
                            )}
                            sortable
                        />
                        <Column field="cantidad" header="Cantidad" />
                        {/* Criterio 1: anterior y posterior, que es la trazabilidad por la que existe la tabla. */}
                        <Column
                            header="Existencia"
                            body={(fila: MovimientoDeInventario) => (
                                <span>
                                    {fila.existenciaAnterior} → <strong>{fila.existenciaPosterior}</strong>
                                </span>
                            )}
                        />
                        <Column field="documentoReferencia" header="Documento" body={(fila: MovimientoDeInventario) => fila.documentoReferencia ?? '—'} />
                        <Column field="usuario" header="Usuario" body={(fila: MovimientoDeInventario) => fila.usuario ?? '—'} />
                        <Column field="observaciones" header="Observaciones" body={(fila: MovimientoDeInventario) => fila.observaciones ?? '—'} />
                    </DataTable>
                </div>
            </div>

            {/* --- El alta (criterios 1 a 5) --- */}
            <Dialog
                header="Nuevo movimiento"
                visible={dialogoVisible}
                style={{ width: '40rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={cerrar}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={cerrar} disabled={guardando} />
                        <Button label="Registrar" icon="pi pi-check" onClick={guardar} loading={guardando} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-6">
                        <label htmlFor="producto">Producto *</label>
                        <Dropdown
                            inputId="producto"
                            value={productoId}
                            options={productos}
                            optionLabel="producto"
                            optionValue="productoId"
                            onChange={(evento) => setProductoId(evento.value ?? null)}
                            placeholder="Producto"
                            className="w-full"
                            filter
                        />
                        {errores.productoId && <small className="p-error block mt-1">{errores.productoId}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="bodega">Bodega *</label>
                        <Dropdown
                            inputId="bodega"
                            value={bodegaId}
                            options={bodegas}
                            optionLabel="nombre"
                            optionValue="id"
                            onChange={(evento) => setBodegaId(evento.value ?? null)}
                            placeholder="Bodega"
                            className="w-full"
                        />
                        {errores.bodegaId && <small className="p-error block mt-1">{errores.bodegaId}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="tipo">Tipo de movimiento *</label>
                        {/* §2.d: el traslado no está en la lista. Toca dos bodegas y es el #89. */}
                        <Dropdown
                            inputId="tipo"
                            value={tipoMovimientoId}
                            options={tiposDisponibles}
                            optionLabel="nombre"
                            optionValue="tipoMovimientoId"
                            itemTemplate={(item: TipoDeMovimiento) => (
                                <div className="flex align-items-center gap-2">
                                    <span>{item.nombre}</span>
                                    <Tag value={etiquetaDeSigno(item.signo)} severity={severidadDeSigno(item.signo)} />
                                </div>
                            )}
                            onChange={(evento) => setTipoMovimientoId(evento.value ?? null)}
                            placeholder="Tipo"
                            className="w-full"
                        />
                        {errores.tipoMovimientoId && <small className="p-error block mt-1">{errores.tipoMovimientoId}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="cantidad">Cantidad *</label>
                        {/*
                          * §11.1 de la guía: `InputNumber` **confirma al perder el foco**. Con
                          * `onValueChange` el estado sigue al valor, así que registrar con el campo
                          * enfocado manda lo que el usuario ve.
                          */}
                        <InputNumber inputId="cantidad" value={cantidad} onValueChange={(evento) => setCantidad(evento.value ?? null)} min={0.01} maxFractionDigits={2} className="w-full" />
                        <small className="text-500 block mt-1">{AVISO_CANTIDAD_POSITIVA}</small>
                        {errores.cantidad && <small className="p-error block mt-1">{errores.cantidad}</small>}
                    </div>

                    {/*
                      * Criterio 5: **la existencia actual antes de confirmar y la que quedaría.** Un
                      * movimiento a ciegas es un movimiento que hay que corregir después.
                      */}
                    {existenciaActual && (
                        <div className="col-12">
                            <Message
                                severity={existenciaResultante !== null && existenciaResultante < 0 ? 'warn' : 'info'}
                                className="w-full"
                                content={
                                    <div className="flex flex-column gap-1">
                                        <span>
                                            Existencia actual en {existenciaActual.bodega}: <strong>{existenciaActual.existenciaActual}</strong>
                                            {existenciaResultante !== null && (
                                                <>
                                                    {' → quedaría en '}
                                                    <strong>{existenciaResultante}</strong>
                                                </>
                                            )}
                                        </span>
                                        {/* Criterio 4: se avisa **antes** del rechazo, no después. */}
                                        {existenciaResultante !== null && existenciaResultante < 0 && <small>{AVISO_AUTORIZACION_NEGATIVO}</small>}
                                    </div>
                                }
                            />
                        </div>
                    )}

                    <div className="field col-12 md:col-6">
                        <label htmlFor="documento">Documento de referencia</label>
                        <InputText id="documento" value={documentoReferencia} onChange={(evento) => setDocumentoReferencia(evento.target.value)} maxLength={50} className="w-full" />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="observaciones">Observaciones</label>
                        <InputTextarea
                            id="observaciones"
                            value={observaciones}
                            onChange={(evento) => setObservaciones(evento.target.value)}
                            rows={2}
                            maxLength={300}
                            className="w-full"
                            autoResize
                        />
                    </div>
                </div>
            </Dialog>

            {/* --- Ajuste y baja por daño (#88, criterios 1, 3 y 5) --- */}
            <Dialog
                header={modoDanio ? 'Baja por producto dañado' : 'Ajuste de inventario'}
                visible={ajusteVisible}
                style={{ width: '36rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={() => setAjusteVisible(false)}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setAjusteVisible(false)} disabled={guardando} />
                        <Button label="Continuar" icon="pi pi-check" onClick={guardarAjuste} loading={guardando} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-6">
                        <label htmlFor="productoAjuste">Producto *</label>
                        <Dropdown
                            inputId="productoAjuste"
                            value={productoId}
                            options={productos}
                            optionLabel="producto"
                            optionValue="productoId"
                            onChange={(evento) => setProductoId(evento.value ?? null)}
                            placeholder="Producto"
                            className="w-full"
                            filter
                        />
                        {erroresAjuste.productoId && <small className="p-error block mt-1">{erroresAjuste.productoId}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="bodegaAjuste">Bodega *</label>
                        <Dropdown
                            inputId="bodegaAjuste"
                            value={bodegaId}
                            options={bodegas}
                            optionLabel="nombre"
                            optionValue="id"
                            onChange={(evento) => setBodegaId(evento.value ?? null)}
                            placeholder="Bodega"
                            className="w-full"
                        />
                        {erroresAjuste.bodegaId && <small className="p-error block mt-1">{erroresAjuste.bodegaId}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="cantidadAjuste">{modoDanio ? 'Cantidad dañada *' : 'Ajuste *'}</label>
                        {/*
                          * En el ajuste la cantidad va **con signo** —positiva suma, negativa resta— y el
                          * tipo lo elige el servidor. En la baja siempre resta, así que el mínimo es
                          * positivo. §11.1: `onValueChange`, porque `InputNumber` confirma en el blur.
                          */}
                        <InputNumber
                            inputId="cantidadAjuste"
                            value={cantidad}
                            onValueChange={(evento) => setCantidad(evento.value ?? null)}
                            min={modoDanio ? 0.01 : undefined}
                            maxFractionDigits={2}
                            className="w-full"
                        />
                        <small className="text-500 block mt-1">
                            {modoDanio ? 'La baja siempre descuenta.' : 'Positivo suma, negativo resta: el sistema elige el tipo de ajuste.'}
                        </small>
                        {erroresAjuste.cantidad && <small className="p-error block mt-1">{erroresAjuste.cantidad}</small>}
                    </div>

                    {/* Criterio 5: la existencia actual **antes** de confirmar, igual que en el alta general. */}
                    {existenciaActual && (
                        <div className="field col-12 md:col-6">
                            <label>Existencia actual</label>
                            <div className="pt-2">
                                <strong>{existenciaActual.existenciaActual}</strong> en {existenciaActual.bodega}
                            </div>
                        </div>
                    )}

                    <div className="field col-12">
                        <label htmlFor="motivo">Motivo *</label>
                        {/* §2.e: obligatorio **siempre**, y con el largo real de la columna. */}
                        <InputTextarea
                            id="motivo"
                            value={motivo}
                            onChange={(evento) => setMotivo(evento.target.value)}
                            rows={2}
                            maxLength={LARGO_MOTIVO_AJUSTE}
                            className="w-full"
                            autoResize
                        />
                        {erroresAjuste.motivo && <small className="p-error block mt-1">{erroresAjuste.motivo}</small>}
                    </div>

                    <div className="col-12">
                        <Message severity="info" className="w-full" text={AVISO_AJUSTE_AUDITADO} />
                    </div>
                </div>
            </Dialog>

            {/* --- Traslado entre bodegas (#89, criterios 1 a 5) --- */}
            <Dialog
                header="Traslado entre bodegas"
                visible={trasladoVisible}
                style={{ width: '36rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={() => setTrasladoVisible(false)}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setTrasladoVisible(false)} disabled={guardando} />
                        <Button label="Continuar" icon="pi pi-check" onClick={guardarTraslado} loading={guardando} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12">
                        <label htmlFor="productoTraslado">Producto *</label>
                        <Dropdown
                            inputId="productoTraslado"
                            value={productoId}
                            options={productos}
                            optionLabel="producto"
                            optionValue="productoId"
                            onChange={(evento) => setProductoId(evento.value ?? null)}
                            placeholder="Producto"
                            className="w-full"
                            filter
                        />
                        {erroresTraslado.productoId && <small className="p-error block mt-1">{erroresTraslado.productoId}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="origen">Bodega de origen *</label>
                        <Dropdown
                            inputId="origen"
                            value={bodegaId}
                            options={bodegas}
                            optionLabel="nombre"
                            optionValue="id"
                            onChange={(evento) => {
                                setBodegaId(evento.value ?? null);

                                /* Al cambiar el origen se limpia el destino: si no, puede quedar igual. */
                                if (evento.value === bodegaDestinoId) {
                                    setBodegaDestinoId(null);
                                }
                            }}
                            placeholder="Origen"
                            className="w-full"
                        />
                        {erroresTraslado.bodegaOrigenId && <small className="p-error block mt-1">{erroresTraslado.bodegaOrigenId}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="destino">Bodega de destino *</label>
                        {/* §2.e: **el destino no ofrece el origen.** El literal del criterio 2 es la red. */}
                        <Dropdown
                            inputId="destino"
                            value={bodegaDestinoId}
                            options={bodegasDestino}
                            optionLabel="nombre"
                            optionValue="id"
                            onChange={(evento) => setBodegaDestinoId(evento.value ?? null)}
                            placeholder={bodegaId ? 'Destino' : 'Elija el origen primero'}
                            disabled={!bodegaId}
                            className="w-full"
                        />
                        {erroresTraslado.bodegaDestinoId && <small className="p-error block mt-1">{erroresTraslado.bodegaDestinoId}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="cantidadTraslado">Cantidad *</label>
                        {/* §11.1: `onValueChange`, porque `InputNumber` confirma al perder el foco. */}
                        <InputNumber
                            inputId="cantidadTraslado"
                            value={cantidad}
                            onValueChange={(evento) => setCantidad(evento.value ?? null)}
                            min={0.01}
                            max={existenciaActual?.existenciaActual}
                            maxFractionDigits={2}
                            className="w-full"
                        />
                        {erroresTraslado.cantidad && <small className="p-error block mt-1">{erroresTraslado.cantidad}</small>}
                    </div>

                    {/*
                      * Criterio 3: **la existencia del origen a la vista**. Es lo que evita el error antes
                      * de que ocurra, y acá no hay permiso que lo levante.
                      */}
                    {existenciaActual && (
                        <div className="field col-12 md:col-6">
                            <label>Existencia en el origen</label>
                            <div className="pt-2">
                                <strong>{existenciaActual.existenciaActual}</strong> en {existenciaActual.bodega}
                            </div>
                        </div>
                    )}

                    <div className="field col-12">
                        <label htmlFor="obsTraslado">Observaciones</label>
                        {/* El procedimiento le agrega adelante «Traslado a …» / «Traslado desde …». */}
                        <InputTextarea id="obsTraslado" value={motivo} onChange={(evento) => setMotivo(evento.target.value)} rows={2} maxLength={200} className="w-full" autoResize />
                    </div>

                    <div className="col-12">
                        <Message severity="info" className="w-full" text={DETALLE_TRASLADO} />
                    </div>
                </div>
            </Dialog>

            {/*
              * #93 — el diálogo de autorización de existencia negativa.
              *
              * **Un `Dialog` y no `confirmDialog`**: el motivo es un campo obligatorio y `confirmDialog`
              * no puede hospedar uno (§11.4). Y se le muestra a quien firma **qué** está firmando
              * —producto, existencia actual y cantidad pedida—, como en el #77.
              */}
            <Dialog
                header={TITULO_AUTORIZAR_NEGATIVO}
                visible={autorizacionVisible}
                style={{ width: '32rem' }}
                modal
                onHide={() => setAutorizacionVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setAutorizacionVisible(false)} disabled={autorizando} />
                        <Button label="Autorizar" icon="pi pi-check" severity="warning" onClick={() => void confirmarAutorizacion()} loading={autorizando} />
                    </>
                }
            >
                <div className="grid formgrid">
                    <div className="col-12">
                        <ul className="list-none p-0 m-0 mb-3">
                            <li className="mb-1">
                                Producto: <strong>{existenciaActual?.producto ?? '—'}</strong>
                            </li>
                            <li className="mb-1">
                                Existencia actual: <strong>{existenciaActual?.existenciaActual ?? '—'}</strong>
                            </li>
                            <li className="mb-1">
                                Cantidad pedida: <strong>{cantidad ?? '—'}</strong>
                            </li>
                            <li>
                                Quedaría en: <strong className="text-red-500">{existenciaResultante ?? '—'}</strong>
                            </li>
                        </ul>
                    </div>

                    <div className="field col-12">
                        <label htmlFor="motivoAutorizacion">
                            Motivo <span className="text-red-500">*</span>
                        </label>
                        <InputTextarea
                            id="motivoAutorizacion"
                            value={motivoAutorizacion}
                            onChange={(evento) => {
                                setMotivoAutorizacion(evento.target.value);
                                setErrorMotivo(null);
                            }}
                            rows={3}
                            maxLength={LARGO_MOTIVO_AUTORIZACION}
                            className={`w-full ${errorMotivo ? 'p-invalid' : ''}`}
                            autoResize
                        />
                        {errorMotivo && <small className="p-error">{errorMotivo}</small>}
                    </div>

                    <div className="col-12">
                        <Message severity="warn" className="w-full" text={AVISO_AUTORIZACION_QUEDA_REGISTRADA} />
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default MovimientosPage;
