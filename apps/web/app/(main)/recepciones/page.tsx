'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTablePageEvent, DataTableSortEvent } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Divider } from 'primereact/divider';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { Cliente, FotoDeRecepcion, OpcionDeCita, Recepcion, RecepcionNueva, Vehiculo } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    CONFIRMAR_BORRADO_DE_FOTO,
    CONFIRMAR_KILOMETRAJE_MENOR,
    MENSAJE_ARCHIVO_INVALIDO,
    MENSAJE_BORRADO_DE_FOTO_FALLIDO,
    MENSAJE_SUBIDA_FALLIDA,
    SIN_FOTOS,
    TAMANIO_MAXIMO,
    TIPOS_DE_IMAGEN,
    urlDeFoto,
    MAXIMO_RENGLONES,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_RECEPCIONES,
    NIVELES_DE_COMBUSTIBLE,
    SIN_ACCESORIOS,
    SIN_DANIOS,
    SIN_VEHICULOS_DEL_CLIENTE,
    ZONAS_DEL_VEHICULO
} from '../../../data/recepciones';
import { ErrorDeNegocio, ErrorHttp, citasService, clientesService, recepcionesService, vehiculosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

type Errores = Partial<
    Record<'clienteId' | 'vehiculoId' | 'empleadoRecibeId' | 'kilometrajeActual' | 'nivelCombustible' | 'motivoVisita' | 'descripcionProblema' | 'fechaEstimadaEntrega', string>
>;

/** Un renglón del sub-formulario de accesorios o de daños, antes de guardarse. */
interface Renglon {
    /** Sólo para la `key` de React: los renglones se pueden borrar de en medio. */
    clave: number;
    descripcion: string;
    zona?: string;
}

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');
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

const TAMANIO_INICIAL = 10;

/** El SP entiende `campo` y `campo_desc`; la grilla manda 1 o -1. */
const CAMPOS_ORDENABLES: Record<string, string> = { fechaHoraIngreso: 'fecha', clienteNombre: 'cliente' };

const ordenParaLaApi = (campo: string | undefined, direccion: number | undefined | null): string | undefined => {
    const base = campo ? CAMPOS_ORDENABLES[campo] : undefined;

    if (!base) {
        return undefined;
    }

    return direccion === -1 ? `${base}_desc` : base;
};

const RecepcionesPage = () => {
    const [recepciones, setRecepciones] = useState<Recepcion[]>([]);
    const [total, setTotal] = useState(0);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    /*
     * #292 (RF-078/TRV-03): la grilla es lazy — búsqueda, orden y paginación los resuelve
     * `sp_Recepciones_Listar` en la base, no un `paginator` en memoria sobre la lista completa.
     */
    const [primeraFila, setPrimeraFila] = useState(0);
    const [tamanioPagina, setTamanioPagina] = useState(TAMANIO_INICIAL);
    const [campoOrden, setCampoOrden] = useState<string | undefined>('fechaHoraIngreso');
    const [direccionOrden, setDireccionOrden] = useState<1 | -1>(-1);
    const [busqueda, setBusqueda] = useState('');

    const [clientes, setClientes] = useState<Cliente[]>([]);
    /** «Persona que recibe»: los empleados activos, que sirve `sp_Citas_ListarCatalogos`. */
    const [empleados, setEmpleados] = useState<OpcionDeCita[]>([]);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [clienteId, setClienteId] = useState<number | null>(null);
    const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
    const [cargandoVehiculos, setCargandoVehiculos] = useState(false);
    const [vehiculoId, setVehiculoId] = useState<number | null>(null);
    const [empleadoRecibeId, setEmpleadoRecibeId] = useState<number | null>(null);
    const [fechaHoraIngreso, setFechaHoraIngreso] = useState<Date | null>(new Date());
    const [kilometrajeActual, setKilometrajeActual] = useState<number | null>(null);
    const [nivelCombustible, setNivelCombustible] = useState<string | null>(null);
    const [motivoVisita, setMotivoVisita] = useState('');
    const [descripcionProblema, setDescripcionProblema] = useState('');
    const [fechaEstimadaEntrega, setFechaEstimadaEntrega] = useState<Date | null>(null);
    const [observaciones, setObservaciones] = useState('');
    const [accesorios, setAccesorios] = useState<Renglon[]>([]);
    const [danios, setDanios] = useState<Renglon[]>([]);
    const [errores, setErrores] = useState<Errores>({});
    const [guardando, setGuardando] = useState(false);

    /**
     * Criterio 4. El último kilometraje conocido del vehículo, para poder **advertir antes de
     * guardar**. `null` cuando no hay con qué comparar.
     */
    const [ultimoKilometraje, setUltimoKilometraje] = useState<number | null>(null);

    /**
     * El detalle de una recepción ya registrada. **Se relee al abrirlo** (`obtener`), porque la
     * lista no trae fotos —`sp_Recepciones_Listar` no las devuelve— y el criterio 3 pide mostrarlas.
     */
    const [detalleDe, setDetalleDe] = useState<Recepcion | null>(null);
    const [cargandoDetalle, setCargandoDetalle] = useState(false);
    /** Cuántas fotos se están subiendo, para el estado del botón. */
    const [subiendo, setSubiendo] = useState(0);
    const entradaDeArchivos = useRef<HTMLInputElement>(null);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('recepciones');
    const soloLectura = !permisos.tiene('recepciones/registrar');

    const mostrarError = (error: unknown, respaldo = MENSAJE_ERROR_INESPERADO) => {
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, respaldo), life: 5000 });
    };

    const cargar = async () => {
        setCargando(true);
        setErrorDeCarga(null);

        try {
            const pagina = await recepcionesService.listarPaginado({
                busqueda: busqueda || undefined,
                pagina: Math.floor(primeraFila / tamanioPagina) + 1,
                tamanioPagina,
                orden: ordenParaLaApi(campoOrden, direccionOrden) as never
            });
            setRecepciones(pagina.items);
            setTotal(pagina.total);
        } catch (error) {
            setRecepciones([]);
            setTotal(0);
            setErrorDeCarga(detalleDelFallo(error, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [primeraFila, tamanioPagina, campoOrden, direccionOrden, busqueda]);

    // La búsqueda espera a que la persona deje de escribir antes de pegarle a la API.
    useEffect(() => {
        const temporizador = setTimeout(() => {
            setBusqueda(filtro.trim());
            setPrimeraFila(0);
        }, 350);

        return () => clearTimeout(temporizador);
    }, [filtro]);

    /**
     * Clientes y empleados, **en peticiones separadas**: piden permisos de módulos distintos, así
     * que un 403 en uno no puede tumbar el otro. Es la lección del #34.
     *
     * Los empleados salen de `citasService.listarCatalogos()` en vez de un endpoint propio: es la
     * misma lista de empleados activos, y duplicarla sería tener dos que se desincronizan.
     */
    useEffect(() => {
        if (permisos.cargando || soloLectura) {
            return;
        }

        clientesService
            .listar()
            .then(setClientes)
            .catch(() => setClientes([]));

        citasService
            .listarCatalogos()
            .then((catalogos) => setEmpleados(catalogos.mecanicos))
            .catch(() => setEmpleados([]));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [permisos.cargando, soloLectura]);

    /**
     * Los vehículos del cliente elegido, **sólo activos**. Cambiar de cliente limpia el vehículo y
     * el último kilometraje: si no, quedaría comparando contra el kilometraje del auto anterior.
     */
    useEffect(() => {
        setVehiculoId(null);
        setVehiculos([]);
        setUltimoKilometraje(null);

        if (!clienteId) {
            return;
        }

        setCargandoVehiculos(true);

        vehiculosService
            .listar(clienteId)
            .then((leidos) => setVehiculos(leidos.filter((vehiculo) => vehiculo.activo)))
            .catch(() => setVehiculos([]))
            .finally(() => setCargandoVehiculos(false));
    }, [clienteId]);

    /**
     * Criterio 4: al elegir el vehículo se consulta su último kilometraje y **se propone como
     * punto de partida**. Proponerlo evita el caso más común del aviso —que alguien escriba un
     * número menor por tipear de cero— sin impedir corregirlo.
     */
    useEffect(() => {
        if (!vehiculoId) {
            setUltimoKilometraje(null);
            return;
        }

        let vigente = true;

        recepcionesService
            .ultimoKilometraje(vehiculoId)
            .then(({ ultimoKilometraje: leido }) => {
                if (!vigente) {
                    return;
                }

                setUltimoKilometraje(leido);

                // Sólo se propone si el campo está vacío: no se pisa lo que el usuario escribió.
                setKilometrajeActual((previo) => previo ?? leido);
            })
            .catch(() => vigente && setUltimoKilometraje(null));

        return () => {
            vigente = false;
        };
    }, [vehiculoId]);

    const clientesDisponibles = useMemo(() => clientes.filter((cliente) => cliente.activo), [clientes]);

    /* --- los dos sub-formularios --- */

    const agregarRenglon = (lista: Renglon[], setLista: (valor: Renglon[]) => void) => {
        if (lista.length >= MAXIMO_RENGLONES) {
            return;
        }

        setLista([...lista, { clave: Date.now() + Math.random(), descripcion: '', zona: undefined }]);
    };

    const cambiarRenglon = (lista: Renglon[], setLista: (valor: Renglon[]) => void, clave: number, cambios: Partial<Renglon>) => {
        setLista(lista.map((renglon) => (renglon.clave === clave ? { ...renglon, ...cambios } : renglon)));
    };

    const quitarRenglon = (lista: Renglon[], setLista: (valor: Renglon[]) => void, clave: number) => {
        setLista(lista.filter((renglon) => renglon.clave !== clave));
    };

    /* --- diálogo --- */

    const abrirNuevo = () => {
        setClienteId(null);
        setVehiculoId(null);
        setEmpleadoRecibeId(null);
        // La fecha de ingreso se propone «ahora»: el vehículo está entrando.
        setFechaHoraIngreso(new Date());
        setKilometrajeActual(null);
        setNivelCombustible(null);
        setMotivoVisita('');
        setDescripcionProblema('');
        setFechaEstimadaEntrega(null);
        setObservaciones('');
        setAccesorios([]);
        setDanios([]);
        setUltimoKilometraje(null);
        setErrores({});
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setErrores({});
    };

    /** Criterio 3: cliente, vehículo, kilometraje y persona que recibe. */
    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!clienteId) {
            nuevos.clienteId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!vehiculoId) {
            nuevos.vehiculoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!empleadoRecibeId) {
            nuevos.empleadoRecibeId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        // `0` es válido —un vehículo nuevo— así que se compara contra null, no por falsy.
        if (kilometrajeActual === null || kilometrajeActual === undefined) {
            nuevos.kilometrajeActual = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /*
         * NivelCombustible, MotivoVisita, DescripcionProblema y FechaEstimadaEntrega son
         * NOT NULL en la tabla (corregido en la revisión general en vivo — antes se
         * trataban como opcionales y el alta rompía con un 500 crudo).
         */
        if (!nivelCombustible) {
            nuevos.nivelCombustible = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!motivoVisita.trim()) {
            nuevos.motivoVisita = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!descripcionProblema.trim()) {
            nuevos.descripcionProblema = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!fechaEstimadaEntrega) {
            nuevos.fechaEstimadaEntrega = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        setErrores(nuevos);

        return Object.keys(nuevos).length === 0;
    };

    /** El payload, armado campo por campo. `confirmado` es la marca del criterio 4. */
    const armarDatos = (confirmado: boolean): RecepcionNueva | null => {
        if (
            !clienteId ||
            !vehiculoId ||
            !empleadoRecibeId ||
            kilometrajeActual === null ||
            !nivelCombustible ||
            !motivoVisita.trim() ||
            !descripcionProblema.trim() ||
            !fechaEstimadaEntrega
        ) {
            return null;
        }

        const conTexto = (lista: Renglon[]) => lista.filter((renglon) => renglon.descripcion.trim() !== '');

        return {
            clienteId,
            vehiculoId,
            empleadoRecibeId,
            kilometrajeActual,
            fechaHoraIngreso: fechaHoraIngreso?.toISOString(),
            nivelCombustible,
            motivoVisita: motivoVisita.trim(),
            descripcionProblema: descripcionProblema.trim(),
            fechaEstimadaEntrega: fechaEstimadaEntrega.toISOString(),
            observaciones: observaciones.trim() || null,
            accesorios: conTexto(accesorios).map((renglon) => ({ descripcion: renglon.descripcion.trim() })),
            danios: conTexto(danios).map((renglon) => ({ descripcion: renglon.descripcion.trim(), zona: renglon.zona?.trim() || undefined })),
            kilometrajeConfirmado: confirmado
        };
    };

    const enviar = async (confirmado: boolean) => {
        const datos = armarDatos(confirmado);

        if (!datos) {
            return;
        }

        setGuardando(true);

        try {
            const creada = await recepcionesService.crear(datos);
            // La grilla es lazy: se recarga desde el servidor en vez de insertar en memoria.
            await cargar();

            /*
             * Criterio 2: «mostrarlo en pantalla». El código va en el toast **y** el detalle se
             * abre solo: es el número que el cliente se lleva anotado, así que dejarlo sólo en un
             * toast que se va en tres segundos sería perderlo.
             */
            toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: creada.codigo, life: 4000 });
            cerrarDialogo();
            abrirDetalle(creada);
        } catch (error) {
            mostrarError(error, MENSAJE_ALTA_FALLIDA);
        } finally {
            setGuardando(false);
        }
    };

    /**
     * Criterio 4: **advertencia con confirmación**, no rechazo.
     *
     * La comparación se hace acá para poder preguntar antes de viajar, pero **la regla la impone el
     * servidor**: si alguien llama a la API sin la marca, el alta se rechaza con 409. Por eso el
     * `confirmado` que viaja no es una cortesía — es lo que dice que el aviso se mostró y el
     * usuario aceptó.
     */
    const guardar = () => {
        if (!validar()) {
            return;
        }

        const esMenor = ultimoKilometraje !== null && kilometrajeActual !== null && kilometrajeActual < ultimoKilometraje;

        if (esMenor) {
            confirmDialog({
                message: (
                    <div className="flex flex-column gap-2">
                        <span>{CONFIRMAR_KILOMETRAJE_MENOR}</span>
                        <small className="text-500">
                            Último registrado: {ultimoKilometraje?.toLocaleString('es-CR')} km. Ingresado: {kilometrajeActual?.toLocaleString('es-CR')} km.
                        </small>
                    </div>
                ),
                header: 'Kilometraje menor al último',
                icon: 'pi pi-exclamation-triangle',
                acceptLabel: 'Continuar',
                rejectLabel: 'Corregir',
                accept: () => enviar(true)
            });
            return;
        }

        enviar(false);
    };

    /* --- #54: fotografías --- */

    /**
     * Abre el detalle **releyéndolo** de la API: la lista no trae fotos y el criterio 3 pide
     * mostrarlas. Si la relectura falla se muestra lo que ya se tenía —es mejor que un diálogo
     * vacío— y el toast lo dice.
     */
    const abrirDetalle = async (recepcion: Recepcion) => {
        setDetalleDe(recepcion);
        setCargandoDetalle(true);

        try {
            const completa = await recepcionesService.obtener(recepcion.id);

            if (completa) {
                setDetalleDe(completa);
            }
        } catch (error) {
            mostrarError(error);
        } finally {
            setCargandoDetalle(false);
        }
    };

    /**
     * Criterios 1, 2 y 5. Sube las fotos **de a una y en serie**, y **actualiza el estado después
     * de cada una**: eso es lo que hace que el criterio 5 —«sin perder las ya cargadas»— se cumpla
     * de verdad. Si la tercera falla, las dos primeras ya están en la lista y en la base.
     *
     * En serie y no en paralelo a propósito: con `Promise.all`, un fallo dejaría en duda cuáles
     * llegaron, y el orden en que aparecen sería el del azar de la red.
     *
     * La validación local es **para no viajar al vacío**; la que manda es la de la API, que verifica
     * los primeros bytes del archivo y no el `type` que declara el navegador.
     */
    const subirFotos = async (archivos: FileList | null) => {
        if (!archivos || archivos.length === 0 || !detalleDe) {
            return;
        }

        const recepcionId = detalleDe.id;
        const lista = Array.from(archivos);

        setSubiendo(lista.length);

        for (const archivo of lista) {
            /* El mismo literal que la API, para no mandar lo que va a rechazar. */
            if (archivo.size > TAMANIO_MAXIMO || !TIPOS_DE_IMAGEN.includes(archivo.type)) {
                toast.current?.show({ severity: 'warn', summary: MENSAJE_ARCHIVO_INVALIDO, detail: archivo.name, life: 5000 });
                setSubiendo((previo) => previo - 1);
                continue;
            }

            try {
                const foto = await recepcionesService.subirFoto(recepcionId, archivo);

                // Se agrega **ya**: si la siguiente falla, ésta no se pierde.
                setDetalleDe((previo) => (previo && previo.id === recepcionId ? { ...previo, fotos: [...(previo.fotos ?? []), foto] } : previo));
            } catch (error) {
                mostrarError(error, MENSAJE_SUBIDA_FALLIDA);
            } finally {
                setSubiendo((previo) => previo - 1);
            }
        }

        // El input se limpia o elegir el mismo archivo dos veces no dispara el evento.
        if (entradaDeArchivos.current) {
            entradaDeArchivos.current.value = '';
        }
    };

    /** Criterio 4: confirmación con el literal, y todo el trabajo dentro de `accept`. */
    const confirmarBorrarFoto = (foto: FotoDeRecepcion) => {
        confirmDialog({
            message: CONFIRMAR_BORRADO_DE_FOTO,
            header: 'Eliminar fotografía',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await recepcionesService.eliminarFoto(foto.id);
                    setDetalleDe((previo) => (previo ? { ...previo, fotos: (previo.fotos ?? []).filter((item) => item.id !== foto.id) } : previo));
                    toast.current?.show({ severity: 'success', summary: 'Fotografía eliminada', life: 3000 });
                } catch (error) {
                    mostrarError(error, MENSAJE_BORRADO_DE_FOTO_FALLIDO);
                }
            }
        });
    };

    /* --- render --- */

    const alPaginar = (evento: DataTablePageEvent) => {
        setPrimeraFila(evento.first);
        setTamanioPagina(evento.rows);
    };

    const alOrdenar = (evento: DataTableSortEvent) => {
        setCampoOrden(evento.sortField || undefined);
        setDireccionOrden(evento.sortOrder === -1 ? -1 : 1);
        setPrimeraFila(0);
    };

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_RECEPCIONES;

    const marcadorDeVehiculos = !clienteId ? 'Elija un cliente primero' : cargandoVehiculos ? 'Cargando...' : vehiculos.length === 0 ? 'Sin vehículos activos' : 'Seleccione';

    /** Un sub-formulario de renglones. El mismo para accesorios y para daños. */
    const subFormulario = (titulo: string, lista: Renglon[], setLista: (valor: Renglon[]) => void, conZona: boolean, vacio: string) => (
        <div className="field col-12">
            <div className="flex align-items-center justify-content-between mb-2">
                <label className="m-0">{titulo}</label>
                <Button
                    label="Agregar"
                    icon="pi pi-plus"
                    size="small"
                    text
                    onClick={() => agregarRenglon(lista, setLista)}
                    disabled={lista.length >= MAXIMO_RENGLONES}
                />
            </div>

            {lista.length === 0 && <small className="text-500">{vacio}</small>}

            <div className="flex flex-column gap-2">
                {lista.map((renglon) => (
                    <div key={renglon.clave} className="flex gap-2 align-items-center">
                        <InputText
                            value={renglon.descripcion}
                            maxLength={200}
                            placeholder="Descripción"
                            onChange={(e) => cambiarRenglon(lista, setLista, renglon.clave, { descripcion: e.target.value })}
                            className="flex-1"
                        />
                        {/*
                          * `editable` a propósito: `ZonaVehiculo` es texto libre en la tabla, así
                          * que la lista de zonas es una ayuda de la UI y no un catálogo. Encerrar
                          * a quien recibe en dieciséis opciones sería peor que dejarlo escribir.
                          */}
                        {conZona && (
                            <Dropdown
                                value={renglon.zona ?? null}
                                options={ZONAS_DEL_VEHICULO}
                                editable
                                placeholder="Zona"
                                onChange={(e) => cambiarRenglon(lista, setLista, renglon.clave, { zona: (e.value as string) ?? undefined })}
                                className="w-14rem"
                            />
                        )}
                        <Button icon="pi pi-times" rounded text severity="danger" onClick={() => quitarRenglon(lista, setLista, renglon.clave)} />
                    </div>
                ))}
            </div>
        </div>
    );

    const error = (campo: keyof Errores) => errores[campo] && <small className="p-error block mt-1">{errores[campo]}</small>;

    const encabezado = (
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
            <div className="flex align-items-center gap-2">
                <h5 className="m-0">Recepciones</h5>
                {soloLectura && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
            </div>
            <div className="flex gap-2">
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." />
                </span>
                {!soloLectura && <Button label="Recibir vehículo" icon="pi pi-plus" onClick={abrirNuevo} />}
            </div>
        </div>
    );

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />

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
                        value={recepciones}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        /*
                         * #292 (RF-078/TRV-03): lazy de verdad — búsqueda, orden y paginación los
                         * resuelve `sp_Recepciones_Listar` en la base, no un `paginator` sobre la
                         * lista completa ya traída (RNF-020).
                         */
                        lazy
                        paginator
                        first={primeraFila}
                        rows={tamanioPagina}
                        totalRecords={total}
                        onPage={alPaginar}
                        onSort={alOrdenar}
                        sortField={campoOrden}
                        sortOrder={direccionOrden}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                        selectionMode="single"
                        onSelectionChange={(e) => abrirDetalle(e.value as Recepcion)}
                    >
                        <Column field="codigo" header="Código" style={{ width: '11rem' }} />
                        <Column field="fechaHoraIngreso" header="Ingreso" sortable style={{ width: '13rem' }} body={(r: Recepcion) => enFechaHora(r.fechaHoraIngreso)} />
                        <Column field="clienteNombre" header="Cliente" sortable />
                        <Column header="Vehículo" body={(r: Recepcion) => `${r.placa}${r.marca ? ` — ${r.marca} ${r.modelo ?? ''}`.trimEnd() : ''}`} />
                        <Column
                            field="kilometrajeActual"
                            header="Kilometraje"
                            align="right"
                            style={{ width: '9rem' }}
                            body={(r: Recepcion) => (r.kilometrajeActual === null ? <span className="text-500">—</span> : r.kilometrajeActual.toLocaleString('es-CR'))}
                        />
                        <Column field="motivoVisita" header="Motivo" body={(r: Recepcion) => r.motivoVisita ?? <span className="text-500">—</span>} />
                        <Column field="empleadoRecibeNombre" header="Recibió" style={{ width: '11rem' }} body={(r: Recepcion) => r.empleadoRecibeNombre ?? <span className="text-500">—</span>} />
                    </DataTable>

                    {/* --- el diálogo de alta: los doce campos del criterio 1 --- */}
                    <Dialog
                        visible={dialogoVisible}
                        onHide={cerrarDialogo}
                        header="Recepción de vehículo"
                        footer={
                            <div className="flex justify-content-end gap-2">
                                <Button label="Cancelar" severity="secondary" outlined onClick={cerrarDialogo} disabled={guardando} />
                                <Button label="Registrar" icon="pi pi-check" onClick={guardar} loading={guardando} />
                            </div>
                        }
                        modal
                        style={{ width: '56rem' }}
                        breakpoints={{ '960px': '95vw' }}
                        draggable={false}
                    >
                        <div className="formgrid grid pt-2">
                            <div className="field col-12 md:col-6">
                                <label htmlFor="clienteId">Cliente *</label>
                                <Dropdown
                                    inputId="clienteId"
                                    value={clienteId}
                                    options={clientesDisponibles}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    placeholder={clientesDisponibles.length === 0 ? 'Sin clientes disponibles' : 'Seleccione'}
                                    onChange={(e) => setClienteId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.clienteId })}
                                />
                                {error('clienteId')}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="vehiculoId">Vehículo *</label>
                                <Dropdown
                                    inputId="vehiculoId"
                                    value={vehiculoId}
                                    options={vehiculos}
                                    optionLabel="placa"
                                    optionValue="id"
                                    filter
                                    disabled={!clienteId || cargandoVehiculos}
                                    placeholder={marcadorDeVehiculos}
                                    onChange={(e) => setVehiculoId(e.value as number)}
                                    itemTemplate={(vehiculo: Vehiculo) => (
                                        <span>
                                            {vehiculo.placa}
                                            <span className="text-500"> — {vehiculo.marca} {vehiculo.modelo}</span>
                                        </span>
                                    )}
                                    className={classNames('w-full', { 'p-invalid': errores.vehiculoId })}
                                />
                                {error('vehiculoId')}
                                {clienteId && !cargandoVehiculos && vehiculos.length === 0 && <small className="text-orange-500 block mt-1">{SIN_VEHICULOS_DEL_CLIENTE}</small>}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="fechaHoraIngreso">Fecha y hora de ingreso</label>
                                <Calendar
                                    inputId="fechaHoraIngreso"
                                    value={fechaHoraIngreso}
                                    onChange={(e) => setFechaHoraIngreso((e.value as Date) ?? null)}
                                    showTime
                                    hourFormat="24"
                                    dateFormat="dd/mm/yy"
                                    showIcon
                                    className="w-full"
                                />
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="empleadoRecibeId">Persona que recibe *</label>
                                <Dropdown
                                    inputId="empleadoRecibeId"
                                    value={empleadoRecibeId}
                                    options={empleados}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    placeholder={empleados.length === 0 ? 'Sin empleados disponibles' : 'Seleccione'}
                                    onChange={(e) => setEmpleadoRecibeId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.empleadoRecibeId })}
                                />
                                {error('empleadoRecibeId')}
                            </div>

                            {/*
                              * Criterio 4: se propone el último kilometraje conocido y se avisa
                              * **en el campo** si el valor escrito es menor. El diálogo de
                              * confirmación aparece al guardar; esto es el aviso temprano.
                              */}
                            <div className="field col-12 md:col-6">
                                <label htmlFor="kilometrajeActual">Kilometraje actual *</label>
                                <InputNumber
                                    inputId="kilometrajeActual"
                                    value={kilometrajeActual}
                                    onValueChange={(e) => setKilometrajeActual(e.value ?? null)}
                                    min={0}
                                    className={classNames('w-full', { 'p-invalid': errores.kilometrajeActual })}
                                />
                                {error('kilometrajeActual')}
                                {ultimoKilometraje !== null && (
                                    <small className={kilometrajeActual !== null && kilometrajeActual < ultimoKilometraje ? 'text-orange-500 block mt-1' : 'text-500 block mt-1'}>
                                        Último registrado: {ultimoKilometraje.toLocaleString('es-CR')} km
                                        {kilometrajeActual !== null && kilometrajeActual < ultimoKilometraje && ' — el valor ingresado es menor.'}
                                    </small>
                                )}
                            </div>

                            {/*
                              * «Nivel aproximado» (criterio 1): un desplegable y no texto libre, para
                              * que la lista del #54 sea comparable. `NivelCombustible` es
                              * `varchar(20)` y no hay catálogo, así que estas opciones son de la UI.
                              */}
                            <div className="field col-12 md:col-6">
                                <label htmlFor="nivelCombustible">Nivel de combustible *</label>
                                <Dropdown
                                    inputId="nivelCombustible"
                                    value={nivelCombustible}
                                    options={NIVELES_DE_COMBUSTIBLE}
                                    placeholder="Seleccione"
                                    onChange={(e) => setNivelCombustible((e.value as string) ?? null)}
                                    className={classNames('w-full', { 'p-invalid': errores.nivelCombustible })}
                                />
                                {error('nivelCombustible')}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="motivoVisita">Motivo de la visita *</label>
                                <InputText
                                    id="motivoVisita"
                                    value={motivoVisita}
                                    maxLength={200}
                                    onChange={(e) => setMotivoVisita(e.target.value)}
                                    className={classNames('w-full', { 'p-invalid': errores.motivoVisita })}
                                />
                                {error('motivoVisita')}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="fechaEstimadaEntrega">Fecha estimada de entrega *</label>
                                <Calendar
                                    inputId="fechaEstimadaEntrega"
                                    value={fechaEstimadaEntrega}
                                    onChange={(e) => setFechaEstimadaEntrega((e.value as Date) ?? null)}
                                    dateFormat="dd/mm/yy"
                                    showIcon
                                    showButtonBar
                                    className={classNames('w-full', { 'p-invalid': errores.fechaEstimadaEntrega })}
                                />
                                {error('fechaEstimadaEntrega')}
                            </div>

                            <div className="field col-12">
                                <label htmlFor="descripcionProblema">Problema indicado por el cliente *</label>
                                <InputTextarea
                                    id="descripcionProblema"
                                    value={descripcionProblema}
                                    maxLength={500}
                                    rows={2}
                                    onChange={(e) => setDescripcionProblema(e.target.value)}
                                    className={classNames('w-full', { 'p-invalid': errores.descripcionProblema })}
                                    autoResize
                                />
                                {error('descripcionProblema')}
                            </div>

                            <Divider />

                            {/*
                              * Accesorios y daños: dos listas de **texto libre**, no catálogos. Es
                              * un patrón nuevo en el proyecto —hasta acá los diálogos eran de campos
                              * fijos— y por eso el sub-formulario es un componente compartido.
                              */}
                            {subFormulario('Accesorios entregados', accesorios, setAccesorios, false, 'Sin accesorios. Use Agregar para anotarlos.')}
                            {subFormulario('Daños visibles', danios, setDanios, true, 'Sin daños anotados. Use Agregar para registrarlos.')}

                            <Divider />

                            <div className="field col-12">
                                <label htmlFor="observaciones">Observaciones</label>
                                <InputTextarea id="observaciones" value={observaciones} maxLength={500} rows={2} onChange={(e) => setObservaciones(e.target.value)} className="w-full" autoResize />
                            </div>
                        </div>
                    </Dialog>

                    {/* --- el detalle: se abre al registrar y al hacer clic en una fila --- */}
                    <Dialog
                        visible={detalleDe !== null}
                        onHide={() => setDetalleDe(null)}
                        header={detalleDe ? `Recepción ${detalleDe.codigo}` : 'Detalle'}
                        modal
                        style={{ width: '40rem' }}
                        breakpoints={{ '640px': '95vw' }}
                        draggable={false}
                    >
                        {detalleDe && (
                            <div className="flex flex-column gap-3 pt-2">
                                {/*
                                  * Criterio 2: «mostrarlo en pantalla». El consecutivo es el número
                                  * que el cliente se lleva anotado, así que va grande y arriba.
                                  */}
                                <div className="p-3 border-round surface-100 text-center">
                                    <span className="text-500 text-sm block">Número de recepción</span>
                                    <span className="text-2xl font-bold">{detalleDe.codigo}</span>
                                </div>

                                <div className="grid">
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Ingreso</span>
                                        <span>{enFechaHora(detalleDe.fechaHoraIngreso)}</span>
                                    </div>
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Entrega estimada</span>
                                        <span>{enFecha(detalleDe.fechaEstimadaEntrega)}</span>
                                    </div>
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Cliente</span>
                                        <span>{detalleDe.clienteNombre}</span>
                                    </div>
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Vehículo</span>
                                        <span>
                                            {detalleDe.placa}
                                            {detalleDe.marca && <span className="text-500"> — {detalleDe.marca} {detalleDe.modelo}</span>}
                                        </span>
                                    </div>
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Kilometraje</span>
                                        <span>{detalleDe.kilometrajeActual?.toLocaleString('es-CR') ?? '—'} km</span>
                                    </div>
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Combustible</span>
                                        <span>{detalleDe.nivelCombustible ?? '—'}</span>
                                    </div>
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Recibió</span>
                                        <span>{detalleDe.empleadoRecibeNombre ?? '—'}</span>
                                    </div>
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Motivo</span>
                                        <span>{detalleDe.motivoVisita ?? '—'}</span>
                                    </div>
                                </div>

                                {detalleDe.descripcionProblema && (
                                    <div>
                                        <span className="text-500 text-sm block">Problema indicado por el cliente</span>
                                        <span>{detalleDe.descripcionProblema}</span>
                                    </div>
                                )}

                                <Divider className="my-1" />

                                <div>
                                    <span className="text-500 text-sm block mb-1">Accesorios entregados</span>
                                    {detalleDe.accesorios.length === 0 ? (
                                        <small className="text-500">{SIN_ACCESORIOS}</small>
                                    ) : (
                                        <ul className="m-0 pl-4">
                                            {detalleDe.accesorios.map((accesorio) => (
                                                <li key={accesorio.id}>{accesorio.descripcion}</li>
                                            ))}
                                        </ul>
                                    )}
                                </div>

                                <div>
                                    <span className="text-500 text-sm block mb-1">Daños visibles</span>
                                    {detalleDe.danios.length === 0 ? (
                                        <small className="text-500">{SIN_DANIOS}</small>
                                    ) : (
                                        <ul className="m-0 pl-4">
                                            {detalleDe.danios.map((danio) => (
                                                <li key={danio.id}>
                                                    {danio.descripcion}
                                                    {danio.zona && <span className="text-500"> — {danio.zona}</span>}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>

                                {detalleDe.observaciones && (
                                    <div>
                                        <span className="text-500 text-sm block">Observaciones</span>
                                        <span>{detalleDe.observaciones}</span>
                                    </div>
                                )}

                                <Divider className="my-1" />

                                {/* --- #54: las fotografías (criterios 1 a 5) --- */}
                                <div>
                                    <div className="flex align-items-center justify-content-between mb-2">
                                        <span className="text-500 text-sm">Fotografías</span>
                                        {!soloLectura && (
                                            <Button
                                                label="Agregar fotos"
                                                icon="pi pi-camera"
                                                size="small"
                                                text
                                                loading={subiendo > 0}
                                                onClick={() => entradaDeArchivos.current?.click()}
                                            />
                                        )}
                                    </div>

                                    {/*
                                      * Un `input` nativo y no el `FileUpload` de PrimeReact: ese
                                      * componente arma su propia petición y no deja poner
                                      * `credentials: 'include'` fácilmente, que es lo que manda la
                                      * cookie de sesión. Con el input, la subida la hace el servicio
                                      * como cualquier otra llamada.
                                      *
                                      * `multiple` sí, pero **se suben de a una**: el criterio 5 pide
                                      * no perder las ya cargadas.
                                      */}
                                    <input
                                        ref={entradaDeArchivos}
                                        type="file"
                                        accept={TIPOS_DE_IMAGEN.join(',')}
                                        multiple
                                        hidden
                                        onChange={(e) => subirFotos(e.target.files)}
                                    />

                                    {cargandoDetalle && <small className="text-500">Cargando fotografías...</small>}

                                    {!cargandoDetalle && (detalleDe.fotos ?? []).length === 0 && <small className="text-500">{SIN_FOTOS}</small>}

                                    <div className="grid">
                                        {(detalleDe.fotos ?? []).map((foto) => (
                                            <div key={foto.id} className="col-6 md:col-4">
                                                <div className="relative border-round overflow-hidden surface-100">
                                                    {/*
                                                      * `<img>` y no `next/image`: las rutas salen de
                                                      * la base y apuntan al estático de la API, que
                                                      * no está en la lista de dominios de Next — y
                                                      * agregarlo ataría el front a la URL del back.
                                                      */}
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={urlDeFoto(foto.ruta)} alt={`Fotografía ${foto.id} de la recepción ${detalleDe.codigo}`} style={{ width: '100%', height: '8rem', objectFit: 'cover', display: 'block' }} />

                                                    {!soloLectura && (
                                                        <Button
                                                            icon="pi pi-trash"
                                                            rounded
                                                            severity="danger"
                                                            size="small"
                                                            className="absolute"
                                                            style={{ top: '.25rem', right: '.25rem' }}
                                                            tooltip="Eliminar"
                                                            tooltipOptions={{ position: 'left' }}
                                                            onClick={() => confirmarBorrarFoto(foto)}
                                                        />
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    <small className="text-500 block mt-1">{MENSAJE_ARCHIVO_INVALIDO}</small>
                                </div>
                            </div>
                        )}
                    </Dialog>
                </div>
            </div>
        </div>
    );
};

export default RecepcionesPage;
