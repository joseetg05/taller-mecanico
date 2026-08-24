'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputNumber } from 'primereact/inputnumber';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { CatalogosDeVehiculos, Cliente, Vehiculo, VehiculoNuevo } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    CONFIRMAR_CAMBIO_DE_ESTADO,
    DETALLE_CAMBIO_DE_ESTADO,
    MENSAJE_ACTUALIZACION_FALLIDA,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_BORRADO_FALLIDO,
    MENSAJE_CATALOGOS_FALLIDOS,
    MENSAJE_ESTADO_FALLIDO,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_VEHICULOS
} from '../../../data/vehiculos';
import { CambiosDeVehiculo, ErrorDeNegocio, ErrorHttp, clientesService, vehiculosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import HistorialDelVehiculo from './HistorialDelVehiculo';

type Errores = Partial<
    Record<
        'clienteId' | 'placa' | 'marcaId' | 'modeloId' | 'tipoVehiculoId' | 'tipoCombustibleId' | 'categoriaVehiculoId' | 'vin' | 'anio' | 'color' | 'cilindraje' | 'kilometrajeActual',
        string
    >
>;

/** El mismo `detalleDelFallo` de las otras pantallas (#32 a #43). */
function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const CATALOGOS_VACIOS: CatalogosDeVehiculos = { marcas: [], modelos: [], tipos: [], combustibles: [], categorias: [] };

const VehiculosPage = () => {
    const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    /**
     * Criterio 4 del #46: el filtro por cliente, que **no es el buscador**. Escribir en el
     * buscador filtra por texto en cinco campos; esto restringe la lista a un cliente.
     *
     * `null` es «todos». Va al servidor —`GET /vehiculos?clienteId=`— y no filtrando la lista
     * ya cargada: el procedimiento tiene el parámetro desde el #44 y así el endpoint queda
     * listo para el #47 y las pantallas de citas, que van a querer «los vehículos de este
     * cliente» sin traerlos todos.
     */
    const [clienteFiltrado, setClienteFiltrado] = useState<number | null>(null);
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    const [catalogos, setCatalogos] = useState<CatalogosDeVehiculos>(CATALOGOS_VACIOS);
    const [clientes, setClientes] = useState<Cliente[]>([]);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    /** El vehículo en edición, o `null` cuando el diálogo es un alta. */
    const [editando, setEditando] = useState<Vehiculo | null>(null);
    const [clienteId, setClienteId] = useState<number | null>(null);
    const [placa, setPlaca] = useState('');
    const [vin, setVin] = useState('');
    const [marcaId, setMarcaId] = useState<number | null>(null);
    const [modeloId, setModeloId] = useState<number | null>(null);
    const [anio, setAnio] = useState<number | null>(null);
    const [tipoVehiculoId, setTipoVehiculoId] = useState<number | null>(null);
    const [tipoCombustibleId, setTipoCombustibleId] = useState<number | null>(null);
    const [categoriaVehiculoId, setCategoriaVehiculoId] = useState<number | null>(null);
    const [color, setColor] = useState('');
    const [cilindraje, setCilindraje] = useState('');
    const [kilometrajeActual, setKilometrajeActual] = useState<number | null>(null);
    const [observaciones, setObservaciones] = useState('');
    const [activo, setActivo] = useState(true);
    const [errores, setErrores] = useState<Errores>({});
    const [guardando, setGuardando] = useState(false);
    /** El vehículo cuyo historial está abierto (#47), o `null`. */
    const [historialDe, setHistorialDe] = useState<Vehiculo | null>(null);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('vehiculos');
    const soloLectura = !permisos.tiene('vehiculos/registrar');
    /**
     * Tres capacidades, tres permisos. `vehiculos/desactivar` **no existía en el catálogo**: la
     * agregó el #44 (§2.d), y está asignada a los roles que ya tenían `clientes/desactivar`.
     */
    const puedeModificar = permisos.tiene('vehiculos/modificar');
    const puedeDesactivar = permisos.tiene('vehiculos/desactivar');

    const mostrarError = (error: unknown, respaldo = MENSAJE_ERROR_INESPERADO) => {
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, respaldo), life: 4000 });
    };

    const cargar = async () => {
        setCargando(true);
        setErrorDeCarga(null);

        try {
            setVehiculos(await vehiculosService.listar(clienteFiltrado ?? undefined));
        } catch (error) {
            setVehiculos([]);
            setErrorDeCarga(detalleDelFallo(error, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    };

    /**
     * Los catálogos del diálogo y los clientes, **en llamadas separadas** y no en un mismo
     * `Promise.all`: los clientes piden `clientes/consultar` y los catálogos
     * `vehiculos/consultar`, así que un 403 en uno no puede tumbar el otro. Es la lección
     * del #34, donde un `Promise.all` de catálogos dejaba la grilla vacía a quien le faltaba
     * un permiso.
     *
     * Sólo si el usuario puede registrar: en modo lectura el diálogo no se abre nunca y
     * pedirlos sería trabajo y dos 403 posibles al aire.
     */
    const cargarCatalogos = async () => {
        /*
         * Los catálogos son sólo para el diálogo, así que en modo lectura no se piden. Los
         * **clientes sí**, siempre: desde el #46 alimentan también el filtro del criterio 4,
         * que un usuario de sólo lectura tiene todo el derecho de usar.
         */
        if (!soloLectura) {
            try {
                setCatalogos(await vehiculosService.listarCatalogos());
            } catch (error) {
                mostrarError(error, MENSAJE_CATALOGOS_FALLIDOS);
            }
        }

        try {
            setClientes(await clientesService.listar());
        } catch {
            // Sin `clientes/consultar` los dos desplegables quedan vacíos y lo dicen.
            setClientes([]);
        }
    };

    /*
     * Recarga al cambiar el filtro por cliente: el filtrado es del servidor, así que un
     * cliente distinto es una consulta distinta. El buscador de texto **no** está acá — ése es
     * del cliente y no dispara nada.
     */
    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clienteFiltrado]);

    useEffect(() => {
        if (!permisos.cargando) {
            cargarCatalogos();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [permisos.cargando, soloLectura]);

    /**
     * Criterio 2: **sólo los modelos de la marca elegida**. Sin marca, ninguno — mostrar los
     * 26 y dejar que el usuario elija uno de otra marca es lo que el criterio viene a
     * evitar, y el procedimiento además lo rechaza (`50405`).
     */
    const modelosDeLaMarca = useMemo(() => (marcaId ? catalogos.modelos.filter((modelo) => modelo.marcaId === marcaId) : []), [catalogos.modelos, marcaId]);

    /**
     * Sólo clientes **activos** (regla del #41, escrita en `CONTEXTO-DESARROLLO.md` §4). El
     * `∪ { el ya asignado }` es del #45: en el alta no hay asignado que preservar.
     */
    const clientesDisponibles = useMemo(() => clientes.filter((cliente) => cliente.activo), [clientes]);

    const abrirNuevo = () => {
        setEditando(null);
        setClienteId(null);
        setPlaca('');
        setVin('');
        setMarcaId(null);
        setModeloId(null);
        setAnio(null);
        setTipoVehiculoId(null);
        setTipoCombustibleId(null);
        setCategoriaVehiculoId(null);
        setColor('');
        setCilindraje('');
        setKilometrajeActual(null);
        setObservaciones('');
        setActivo(true);
        setErrores({});
        setDialogoVisible(true);
    };

    /**
     * Criterio 1: precarga **todos** los datos. Salen de la fila que ya se tiene —`listar()`
     * devuelve el vehículo completo con los ids de sus catálogos—, así que no hace falta un
     * `obtener()` extra.
     *
     * Los opcionales en `null` se precargan como cadena vacía: es lo que el input necesita, y
     * al guardar vuelven a viajar como `''`, que el procedimiento interpreta como «bórralo».
     * Los numéricos se precargan como `null`, que es lo que `InputNumber` espera.
     */
    const abrirEdicion = (vehiculo: Vehiculo) => {
        setEditando(vehiculo);
        setClienteId(vehiculo.clienteId);
        setPlaca(vehiculo.placa);
        setVin(vehiculo.vin ?? '');
        setMarcaId(vehiculo.marcaId);
        setModeloId(vehiculo.modeloId);
        setAnio(vehiculo.anio);
        setTipoVehiculoId(vehiculo.tipoVehiculoId);
        setTipoCombustibleId(vehiculo.tipoCombustibleId);
        setCategoriaVehiculoId(vehiculo.categoriaVehiculoId);
        setColor(vehiculo.color ?? '');
        setCilindraje(vehiculo.cilindraje ?? '');
        setKilometrajeActual(vehiculo.kilometrajeActual);
        setObservaciones(vehiculo.observaciones ?? '');
        setActivo(vehiculo.activo);
        setErrores({});
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setEditando(null);
        setErrores({});
    };

    /**
     * Cambiar de marca **limpia el modelo elegido**. Si no, queda seleccionado un modelo de
     * la marca anterior: el desplegable ya no lo muestra pero el estado lo sigue teniendo, y
     * guardar mandaría un par marca/modelo inconsistente que el procedimiento rechaza con
     * un mensaje que el usuario no puede explicar.
     */
    const elegirMarca = (id: number | null) => {
        setMarcaId(id);
        setModeloId(null);
    };

    /** Criterio 3: el literal único, en cada campo que falta. */
    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!clienteId) {
            nuevos.clienteId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!placa.trim()) {
            nuevos.placa = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!marcaId) {
            nuevos.marcaId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!modeloId) {
            nuevos.modeloId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /*
         * Tipo, combustible y categoría no los nombra el criterio 3, pero son NOT NULL en la
         * tabla: sin ellos el alta falla igual, y avisarlo acá es mejor que un 400 del
         * servidor sobre un campo que el formulario dejó pasar.
         */
        if (!tipoVehiculoId) {
            nuevos.tipoVehiculoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!tipoCombustibleId) {
            nuevos.tipoCombustibleId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!categoriaVehiculoId) {
            nuevos.categoriaVehiculoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /*
         * VIN, año, color, cilindraje y kilometraje: NOT NULL en la tabla (corregido en la
         * revisión general en vivo — antes el formulario los trataba como opcionales y el
         * alta rompía con un 500 crudo en cuanto se probaba sin ellos).
         */
        if (!vin.trim()) {
            nuevos.vin = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (anio === null) {
            nuevos.anio = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!color.trim()) {
            nuevos.color = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!cilindraje.trim()) {
            nuevos.cilindraje = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (kilometrajeActual === null) {
            nuevos.kilometrajeActual = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        setErrores(nuevos);

        return Object.keys(nuevos).length === 0;
    };

    /** Criterio 5. Si falla, el diálogo **sigue abierto con los datos**. */
    const guardar = async () => {
        if (
            !validar() ||
            !clienteId ||
            !marcaId ||
            !modeloId ||
            !tipoVehiculoId ||
            !tipoCombustibleId ||
            !categoriaVehiculoId ||
            !vin.trim() ||
            anio === null ||
            !color.trim() ||
            !cilindraje.trim() ||
            kilometrajeActual === null
        ) {
            return;
        }

        setGuardando(true);

        try {
            /*
             * El payload se arma campo por campo y no con un spread: esparcir la entidad
             * arrastra el `id` y los nombres de los catálogos, y el `whitelist` del
             * ValidationPipe responde 400. `fechaIngresoRegistro` tampoco viaja: la pone la
             * base con su DEFAULT.
             */
            const datos: VehiculoNuevo = {
                clienteId,
                placa: placa.trim(),
                vin: vin.trim(),
                marcaId,
                modeloId,
                anio,
                tipoVehiculoId,
                tipoCombustibleId,
                categoriaVehiculoId,
                color: color.trim(),
                cilindraje: cilindraje.trim(),
                kilometrajeActual,
                observaciones: observaciones.trim() || null,
                activo
            };

            if (editando) {
                /*
                 * Sin `activo`: el estado va por `PATCH /vehiculos/:id/estado` y el PATCH
                 * general responde 400 si le llega.
                 *
                 * VIN, color, cilindraje, año y kilometraje son NOT NULL en la tabla: no se
                 * pueden vaciar, sólo corregir — por eso viajan siempre con su valor actual del
                 * formulario, ya validado como no vacío por `validar()`.
                 */
                const { activo: _sinEstado, ...resto } = datos;
                const cambios: CambiosDeVehiculo = {
                    ...resto,
                    vin: vin.trim(),
                    color: color.trim(),
                    cilindraje: cilindraje.trim(),
                    observaciones: observaciones.trim(),
                    anio,
                    kilometrajeActual
                };

                const actualizado = await vehiculosService.actualizar(editando.id, cambios);
                setVehiculos((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));

                toast.current?.show({ severity: 'success', summary: 'Vehículo actualizado', detail: actualizado.placa, life: 3000 });
            } else {
                const creado = await vehiculosService.crear(datos);
                setVehiculos((previos) => [...previos, creado]);

                toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: creado.placa, life: 3000 });
            }

            cerrarDialogo();
        } catch (error) {
            // Criterio 5 del #45 contra el del #44: **son dos literales**, elegidos según si
            // se está editando. Los mensajes de negocio se muestran tal cual en los dos casos.
            mostrarError(error, editando ? MENSAJE_ACTUALIZACION_FALLIDA : MENSAJE_ALTA_FALLIDA);
        } finally {
            setGuardando(false);
        }
    };

    /* --- estado y borrado (criterios 2 y 4 del #45) --- */

    const cambiarEstado = async (vehiculo: Vehiculo) => {
        try {
            const actualizado = await vehiculosService.cambiarEstado(vehiculo.id, !vehiculo.activo);
            setVehiculos((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));

            toast.current?.show({
                severity: 'success',
                summary: actualizado.activo ? 'Vehículo activado' : 'Vehículo desactivado',
                detail: actualizado.placa,
                life: 3000
            });
        } catch (error) {
            mostrarError(error, MENSAJE_ESTADO_FALLIDO);
        }
    };

    /**
     * Criterio 2: confirmación con el **literal exacto**, y en los dos sentidos —el criterio
     * dice «cuando cambia el estado», no «cuando lo desactiva»—. Todo el trabajo va dentro de
     * `accept`: cancelar no dispara nada.
     */
    const confirmarCambioDeEstado = (vehiculo: Vehiculo) => {
        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_CAMBIO_DE_ESTADO}</span>
                    {vehiculo.activo && <small className="text-500">{DETALLE_CAMBIO_DE_ESTADO}</small>}
                </div>
            ),
            header: vehiculo.activo ? 'Desactivar vehículo' : 'Activar vehículo',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: vehiculo.activo ? 'Desactivar' : 'Activar',
            rejectLabel: 'Cancelar',
            acceptClassName: vehiculo.activo ? 'p-button-danger' : undefined,
            accept: () => cambiarEstado(vehiculo)
        });
    };

    const confirmarEliminar = (vehiculo: Vehiculo) => {
        confirmDialog({
            message: `¿Eliminar el vehículo con placa "${vehiculo.placa}"? Esta acción no se puede deshacer.`,
            header: 'Confirmar eliminación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await vehiculosService.eliminar(vehiculo.id);
                    setVehiculos((previos) => previos.filter((item) => item.id !== vehiculo.id));
                    toast.current?.show({ severity: 'success', summary: 'Vehículo eliminado', detail: vehiculo.placa, life: 3000 });
                } catch (error) {
                    /*
                     * Criterio 4: el rechazo trae el literal **y** qué hay asociado —lo cuenta
                     * `sp_Vehiculos_Eliminar` sobre las cuatro tablas—, y la alternativa se
                     * ofrece en el mismo diálogo donde se da la noticia.
                     *
                     * Sólo si el vehículo está activo: ofrecer desactivar uno que ya está
                     * inactivo no lleva a ninguna parte.
                     */
                    const detalle = detalleDelFallo(error, MENSAJE_BORRADO_FALLIDO);

                    if (vehiculo.activo && puedeDesactivar) {
                        confirmDialog({
                            message: `${detalle} ¿Desea desactivarlo? Su historial se conserva y deja de ofrecerse para operaciones nuevas.`,
                            header: 'No se puede eliminar',
                            icon: 'pi pi-info-circle',
                            /*
                             * Sin tope de ancho PrimeReact estira el diálogo a casi toda la
                             * ventana, porque el mensaje es largo: trae el conteo de las
                             * cuatro tablas. Mismo arreglo que en la pantalla de clientes.
                             */
                            style: { maxWidth: '32rem' },
                            acceptLabel: 'Desactivar',
                            rejectLabel: 'Cerrar',
                            accept: () => cambiarEstado(vehiculo)
                        });
                        return;
                    }

                    mostrarError(error, MENSAJE_BORRADO_FALLIDO);
                }
            }
        });
    };

    /* --- render --- */

    const columnaOpcional = (valor: string | number | null) => (valor === null || valor === undefined || valor === '' ? <span className="text-500">—</span> : <span>{valor}</span>);

    const columnaEstado = (vehiculo: Vehiculo) => <Tag value={vehiculo.activo ? 'Activo' : 'Inactivo'} severity={vehiculo.activo ? 'success' : 'danger'} />;

    /**
     * Editar, activar/desactivar y eliminar. Acá **no** hay excepción de «no sobre uno mismo»:
     * un vehículo no tiene sesión.
     *
     * El botón de editar aparece igual sin `vehiculos/modificar`, pero como lupa: ver los datos
     * completos es parte de `vehiculos/consultar`, y el diálogo queda de sólo lectura.
     */
    const columnaAcciones = (vehiculo: Vehiculo) => (
        <div className="flex gap-2 justify-content-end">
            {/*
              * Historial (#47). Sin condición de permiso acá: el diálogo pide
              * `ordenes/consultar` a la API y si falta lo dice. Esconder el botón obligaría a
              * consultar un permiso de otro módulo desde esta pantalla.
              */}
            <Button icon="pi pi-history" rounded text severity="secondary" tooltip="Historial" tooltipOptions={{ position: 'top' }} onClick={() => setHistorialDe(vehiculo)} />
            <Button
                icon={puedeModificar ? 'pi pi-pencil' : 'pi pi-eye'}
                rounded
                text
                tooltip={puedeModificar ? 'Editar' : 'Ver'}
                tooltipOptions={{ position: 'top' }}
                onClick={() => abrirEdicion(vehiculo)}
            />
            {puedeDesactivar && (
                <Button
                    icon={vehiculo.activo ? 'pi pi-ban' : 'pi pi-check-circle'}
                    rounded
                    text
                    severity={vehiculo.activo ? 'warning' : 'success'}
                    tooltip={vehiculo.activo ? 'Desactivar' : 'Activar'}
                    tooltipOptions={{ position: 'top' }}
                    onClick={() => confirmarCambioDeEstado(vehiculo)}
                />
            )}
            {puedeDesactivar && (
                <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" tooltipOptions={{ position: 'top' }} onClick={() => confirmarEliminar(vehiculo)} />
            )}
        </div>
    );

    /** El buscador por la entrada `global` de `filters` + `useMemo`, desde el primer día. */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    /** Los tres estados vacíos, con el criterio que estrenó el #42. */
    /**
     * Los tres estados vacíos del #42, con un matiz propio del criterio 4: **un filtro por
     * cliente activo también cuenta como búsqueda**. Con el cliente filtrado y sin resultados,
     * 'No hay vehículos cargados.' sería mentira —hay, pero no de ése—, así que el mensaje es
     * el de «sin coincidencias».
     */
    const buscando = filtro.trim() !== '' || clienteFiltrado !== null;

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : buscando ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_VEHICULOS;

    const encabezado = (
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
            <div className="flex align-items-center gap-2">
                <h5 className="m-0">Vehículos</h5>
                {soloLectura && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
            </div>
            <div className="flex flex-wrap gap-2">
                {/*
                  * Criterio 4 del #46: el filtro por cliente. `showClear` es la única forma de
                  * volver a «todos» — sin él, elegir un cliente por error deja la lista
                  * restringida y no hay manera de salir salvo recargar la página.
                  */}
                <Dropdown
                    value={clienteFiltrado}
                    options={clientes}
                    optionLabel="nombre"
                    optionValue="id"
                    filter
                    showClear
                    placeholder="Todos los clientes"
                    onChange={(e) => setClienteFiltrado((e.value as number) ?? null)}
                    className="w-full sm:w-16rem"
                />
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." />
                </span>
                {!soloLectura && <Button label="Nuevo" icon="pi pi-plus" onClick={abrirNuevo} />}
            </div>
        </div>
    );

    /** En edición sin `vehiculos/modificar` el diálogo es una vista: no hay botón de guardar. */
    const soloVer = Boolean(editando) && !puedeModificar;

    const pieDelDialogo = (
        <div className="flex justify-content-end gap-2">
            <Button label={soloVer ? 'Cerrar' : 'Cancelar'} severity="secondary" outlined onClick={cerrarDialogo} disabled={guardando} />
            {!soloVer && <Button label={editando ? 'Actualizar' : 'Guardar'} icon="pi pi-check" onClick={guardar} loading={guardando} />}
        </div>
    );

    const error = (campo: keyof Errores) => errores[campo] && <small className="p-error block mt-1">{errores[campo]}</small>;

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />
                    <HistorialDelVehiculo vehiculo={historialDe} onHide={() => setHistorialDe(null)} />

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
                        value={vehiculos}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['placa', 'vin', 'clienteNombre', 'marca', 'modelo']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                    >
                        <Column field="placa" header="Placa" sortable style={{ width: '9rem' }} />
                        <Column field="clienteNombre" header="Cliente" sortable />
                        <Column field="marca" header="Marca" sortable style={{ width: '9rem' }} />
                        <Column field="modelo" header="Modelo" sortable style={{ width: '9rem' }} />
                        <Column field="anio" header="Año" sortable style={{ width: '6rem' }} body={(v: Vehiculo) => columnaOpcional(v.anio)} />
                        {/*
                          * Criterio 1 del #46: kilometraje. Con separador de miles, porque
                          * '84500' se lee peor que '84.500', y un guion cuando no se cargó — un
                          * `0` diría «cero kilómetros», que es otra cosa.
                          */}
                        <Column
                            field="kilometrajeActual"
                            header="Kilometraje"
                            sortable
                            align="right"
                            style={{ width: '9rem' }}
                            body={(v: Vehiculo) => (v.kilometrajeActual === null ? <span className="text-500">—</span> : <span>{v.kilometrajeActual.toLocaleString('es-CR')}</span>)}
                        />
                        <Column header="Estado" sortable sortField="activo" body={columnaEstado} style={{ width: '8rem' }} />
                        <Column body={columnaAcciones} style={{ width: '13rem' }} />
                    </DataTable>

                    <Dialog visible={dialogoVisible} onHide={cerrarDialogo} header={editando ? 'Editar vehículo' : 'Nuevo vehículo'} footer={pieDelDialogo} modal style={{ width: '52rem' }} breakpoints={{ '960px': '95vw' }} draggable={false}>
                        <div className="formgrid grid pt-2">
                            {/*
                              * Sólo clientes **activos** (regla del #41). Si el desplegable
                              * está vacío, es que falta `clientes/consultar`: se dice, en
                              * vez de dejar un campo que no se puede llenar sin explicación.
                              */}
                            <div className="field col-12 md:col-7">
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

                            <div className="field col-12 md:col-5">
                                <label htmlFor="placa">Placa *</label>
                                <InputText id="placa" value={placa} maxLength={20} onChange={(e) => setPlaca(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.placa })} autoFocus />
                                {error('placa')}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="marcaId">Marca *</label>
                                <Dropdown
                                    inputId="marcaId"
                                    value={marcaId}
                                    options={catalogos.marcas}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    placeholder="Seleccione"
                                    onChange={(e) => elegirMarca(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.marcaId })}
                                />
                                {error('marcaId')}
                            </div>

                            {/*
                              * Criterio 2: los modelos se filtran por la marca elegida, y sin
                              * marca el desplegable está deshabilitado — ofrecer los 26 y
                              * dejar elegir uno de otra marca es lo que el criterio evita.
                              */}
                            <div className="field col-12 md:col-6">
                                <label htmlFor="modeloId">Modelo *</label>
                                <Dropdown
                                    inputId="modeloId"
                                    value={modeloId}
                                    options={modelosDeLaMarca}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    disabled={!marcaId}
                                    placeholder={marcaId ? 'Seleccione' : 'Elija una marca primero'}
                                    onChange={(e) => setModeloId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.modeloId })}
                                />
                                {error('modeloId')}
                            </div>

                            <div className="field col-12 md:col-8">
                                <label htmlFor="vin">VIN *</label>
                                <InputText id="vin" value={vin} maxLength={30} onChange={(e) => setVin(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.vin })} />
                                {error('vin')}
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="anio">Año *</label>
                                <InputNumber
                                    inputId="anio"
                                    value={anio}
                                    onValueChange={(e) => setAnio(e.value ?? null)}
                                    useGrouping={false}
                                    min={1900}
                                    max={new Date().getFullYear() + 1}
                                    className={classNames('w-full', { 'p-invalid': errores.anio })}
                                />
                                {error('anio')}
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="tipoVehiculoId">Tipo de vehículo *</label>
                                <Dropdown
                                    inputId="tipoVehiculoId"
                                    value={tipoVehiculoId}
                                    options={catalogos.tipos}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    placeholder="Seleccione"
                                    onChange={(e) => setTipoVehiculoId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.tipoVehiculoId })}
                                />
                                {error('tipoVehiculoId')}
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="tipoCombustibleId">Combustible *</label>
                                <Dropdown
                                    inputId="tipoCombustibleId"
                                    value={tipoCombustibleId}
                                    options={catalogos.combustibles}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    placeholder="Seleccione"
                                    onChange={(e) => setTipoCombustibleId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.tipoCombustibleId })}
                                />
                                {error('tipoCombustibleId')}
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="categoriaVehiculoId">Categoría *</label>
                                <Dropdown
                                    inputId="categoriaVehiculoId"
                                    value={categoriaVehiculoId}
                                    options={catalogos.categorias}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    placeholder="Seleccione"
                                    onChange={(e) => setCategoriaVehiculoId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.categoriaVehiculoId })}
                                />
                                {error('categoriaVehiculoId')}
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="color">Color *</label>
                                <InputText id="color" value={color} maxLength={30} onChange={(e) => setColor(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.color })} />
                                {error('color')}
                            </div>

                            {/* Texto y no número: en la tabla es `varchar` ('1.8L', '2000cc'). */}
                            <div className="field col-12 md:col-4">
                                <label htmlFor="cilindraje">Cilindraje *</label>
                                <InputText id="cilindraje" value={cilindraje} maxLength={15} onChange={(e) => setCilindraje(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.cilindraje })} placeholder="1.8L" />
                                {error('cilindraje')}
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="kilometrajeActual">Kilometraje *</label>
                                <InputNumber
                                    inputId="kilometrajeActual"
                                    value={kilometrajeActual}
                                    onValueChange={(e) => setKilometrajeActual(e.value ?? null)}
                                    min={0}
                                    className={classNames('w-full', { 'p-invalid': errores.kilometrajeActual })}
                                />
                                {error('kilometrajeActual')}
                            </div>

                            <div className="field col-12">
                                <label htmlFor="observaciones">Observaciones</label>
                                <InputTextarea id="observaciones" value={observaciones} maxLength={500} rows={3} onChange={(e) => setObservaciones(e.target.value)} className="w-full" autoResize />
                            </div>

                            <div className="field col-12">
                                <label className="block">Estado</label>
                                <div className="flex align-items-center gap-2">
                                    {/*
                                      * En el alta el estado se elige acá (#44). En **edición**
                                      * se muestra pero no se cambia: desde el #45 va por
                                      * `PATCH /vehiculos/:id/estado`, y el de la grilla es el
                                      * que pide la confirmación del criterio 2.
                                      */}
                                    <InputSwitch checked={activo} disabled={Boolean(editando)} onChange={(e) => setActivo(e.value as boolean)} />
                                    <span>{activo ? 'Activo' : 'Inactivo'}</span>
                                    {editando && <small className="text-500">Se cambia desde el botón de la fila.</small>}
                                </div>
                            </div>
                        </div>
                    </Dialog>
                </div>
            </div>
        </div>
    );
};

export default VehiculosPage;
