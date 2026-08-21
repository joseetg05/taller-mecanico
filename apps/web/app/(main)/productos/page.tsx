'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { CatalogosDeVehiculos, CompatibilidadDeProducto, Producto, Vehiculo } from '@/types';
import { enColones } from '../../../data/clientes';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    ANIO_MINIMO_COMPATIBILIDAD,
    AVISO_FILTRO_APAGADO,
    AVISO_SIN_DATOS_DE_COMPATIBILIDAD,
    CONFIRMAR_ELIMINAR_COMPATIBILIDAD,
    MENSAJE_ANIOS_INVERTIDOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_COMPATIBILIDAD_AGREGADA,
    MENSAJE_COMPATIBILIDAD_ELIMINADA,
    MENSAJE_COMPATIBILIDAD_FALLIDA,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_PRODUCTOS,
    SIN_COMPATIBILIDADES,
    anioMaximoCompatibilidad,
    rangoDeAnios
} from '../../../data/productos';
import { ErrorDeNegocio, ErrorHttp, productosService, vehiculosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

/**
 * Productos y su compatibilidad con vehículos (#83).
 *
 * Dos cosas que esta pantalla hace distinto de un catálogo normal, y las dos vienen del esquema:
 *
 * - **un producto tiene un solo rango de años por modelo**, porque los años no están en la llave
 *   primaria. El segundo rango del mismo modelo se rechaza con un mensaje que dice qué hacer;
 * - **el filtro de compatibilidad viene apagado**. Hoy la tabla está casi vacía: encenderlo de una
 *   dejaría la lista sin resultados y parecería que el catálogo está roto.
 *
 * El alta y la edición del producto son el **#82**.
 */
const ProductosPage = () => {
    const [productos, setProductos] = useState<Producto[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    /* Criterio 4: el vehículo contra el que se compara, y si además se filtra. */
    const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
    const [vehiculoElegido, setVehiculoElegido] = useState<number | null>(null);
    const [soloCompatibles, setSoloCompatibles] = useState(false);

    /* La pestaña de compatibilidad del producto abierto. */
    const [detalleDe, setDetalleDe] = useState<Producto | null>(null);
    const [compatibilidades, setCompatibilidades] = useState<CompatibilidadDeProducto[]>([]);
    const [catalogos, setCatalogos] = useState<CatalogosDeVehiculos | null>(null);
    const [marcaId, setMarcaId] = useState<number | null>(null);
    const [modeloId, setModeloId] = useState<number | null>(null);
    const [anioDesde, setAnioDesde] = useState<number | null>(null);
    const [anioHasta, setAnioHasta] = useState<number | null>(null);
    const [errores, setErrores] = useState<{ marcaId?: string; modeloId?: string; anios?: string }>({});
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('productos');
    const puedeModificar = permisos.tiene('productos/modificar');

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            setProductos(await productosService.listar(vehiculoElegido ?? undefined, soloCompatibles));
            setErrorDeCarga(null);
        } catch (excepcion) {
            setProductos([]);
            setErrorDeCarga(detalleDelFallo(excepcion, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    }, [vehiculoElegido, soloCompatibles]);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    /** Los vehículos para el criterio 4 y los catálogos para el alta. Catálogos: una sola vez. */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            const [listaVehiculos, listaCatalogos] = await Promise.all([
                vehiculosService.listar().catch(() => [] as Vehiculo[]),
                /*
                 * Los cinco desplegables del vehículo vienen juntos de `/vehiculos/catalogos`, no del
                 * módulo de administración de catálogos: acá hacen falta **marcas y modelos con su
                 * marca**, que es exactamente lo que esa lectura devuelve (§11.5: los ids del servidor).
                 */
                vehiculosService.listarCatalogos().catch(() => null)
            ]);

            if (vivo) {
                setVehiculos(listaVehiculos);
                setCatalogos(listaCatalogos);
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, []);

    /** Las compatibilidades del producto abierto. */
    useEffect(() => {
        if (!detalleDe) {
            setCompatibilidades([]);
            return;
        }

        let vivo = true;

        const traer = async () => {
            try {
                const lista = await productosService.listarCompatibilidades(detalleDe.id);

                if (vivo) {
                    setCompatibilidades(lista);
                }
            } catch {
                if (vivo) {
                    setCompatibilidades([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, [detalleDe]);

    /*
     * §11.1 de la guía: la búsqueda va con `filters` + entrada `global` en `useMemo`. Con `globalFilter`
     * a secas la grilla se vacía y revienta con `TypeError`.
     */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() || soloCompatibles ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_PRODUCTOS;

    /**
     * Criterio 2: **los modelos se limitan a la marca elegida.**
     *
     * Y al cambiar la marca **se limpia el modelo**, que es la mitad que se olvida: sin eso queda
     * seleccionado el modelo de la marca anterior y la API lo rechaza con toda la razón (§2.b).
     */
    const modelosDeLaMarca = useMemo(() => (catalogos?.modelos ?? []).filter((modelo) => modelo.marcaId === marcaId && modelo.activo), [catalogos, marcaId]);

    const elegirMarca = (valor: number | null) => {
        setMarcaId(valor);
        setModeloId(null);
    };

    const limpiarFormulario = () => {
        setMarcaId(null);
        setModeloId(null);
        setAnioDesde(null);
        setAnioHasta(null);
        setErrores({});
    };

    /** Criterios 1, 2 y 3. */
    const agregar = async () => {
        if (!detalleDe) {
            return;
        }

        const nuevos: typeof errores = {};

        if (!marcaId) {
            nuevos.marcaId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!modeloId) {
            nuevos.modeloId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* Criterio 3: **sólo cuando vienen los dos**. Un rango abierto es válido (§2.c). */
        if (anioDesde !== null && anioHasta !== null && anioDesde > anioHasta) {
            nuevos.anios = MENSAJE_ANIOS_INVERTIDOS;
        }

        setErrores(nuevos);

        if (Object.keys(nuevos).length > 0 || !marcaId || !modeloId) {
            return;
        }

        setGuardando(true);

        try {
            setCompatibilidades(
                await productosService.agregarCompatibilidad(detalleDe.id, {
                    marcaVehiculoId: marcaId,
                    modeloVehiculoId: modeloId,
                    anioDesde: anioDesde ?? undefined,
                    anioHasta: anioHasta ?? undefined
                })
            );

            toast.current?.show({ severity: 'success', summary: MENSAJE_COMPATIBILIDAD_AGREGADA, life: 4000 });
            limpiarFormulario();
            await cargar();
        } catch (excepcion) {
            /* El 409 del duplicado (§2.a) llega con su literal, que ya dice qué hacer. */
            toast.current?.show({ severity: 'error', summary: MENSAJE_COMPATIBILIDAD_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        } finally {
            setGuardando(false);
        }
    };

    /** Criterio 5: la confirmación con el literal exacto. */
    const confirmarEliminar = (compatibilidad: CompatibilidadDeProducto) => {
        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_ELIMINAR_COMPATIBILIDAD}</span>
                    <small className="text-500">
                        {compatibilidad.marca} {compatibilidad.modelo} · {rangoDeAnios(compatibilidad.anioDesde, compatibilidad.anioHasta)}
                    </small>
                </div>
            ),
            header: 'Eliminar compatibilidad',
            icon: 'pi pi-trash',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho propio. */
            style: { maxWidth: '32rem' },
            accept: async () => {
                setGuardando(true);

                try {
                    /* Las tres claves: la tabla no tiene id propio (§2.a). */
                    setCompatibilidades(await productosService.eliminarCompatibilidad(compatibilidad.productoId, compatibilidad.marcaVehiculoId, compatibilidad.modeloVehiculoId));
                    toast.current?.show({ severity: 'success', summary: MENSAJE_COMPATIBILIDAD_ELIMINADA, life: 4000 });
                    await cargar();
                } catch (excepcion) {
                    toast.current?.show({ severity: 'error', summary: MENSAJE_COMPATIBILIDAD_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
                } finally {
                    setGuardando(false);
                }
            }
        });
    };

    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <h5 className="m-0">Productos</h5>
                <div className="flex flex-wrap align-items-center gap-2">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={filtro} onChange={(evento) => setFiltro(evento.target.value)} placeholder="Buscar" />
                    </span>
                    {/* Criterio 4: el vehículo contra el que se compara la compatibilidad. */}
                    <Dropdown
                        value={vehiculoElegido}
                        options={vehiculos}
                        optionLabel="placa"
                        optionValue="id"
                        itemTemplate={(item: Vehiculo) => (
                            <div className="flex flex-column">
                                <span>{item.placa}</span>
                                <small className="text-500">
                                    {item.marca} {item.modelo} {item.anio ?? ''}
                                </small>
                            </div>
                        )}
                        onChange={(evento) => setVehiculoElegido(evento.value ?? null)}
                        placeholder="Comparar con un vehículo"
                        showClear
                        filter
                    />
                    <div className="flex align-items-center gap-2">
                        {/*
                          * §2.d: **apagado por omisión**. Encenderlo de una, con la tabla casi vacía,
                          * dejaría la lista sin resultados y parecería que el catálogo está roto.
                          */}
                        <InputSwitch checked={soloCompatibles} onChange={(evento) => setSoloCompatibles(Boolean(evento.value))} disabled={!vehiculoElegido} />
                        <span className="text-sm">Sólo compatibles</span>
                    </div>
                </div>
            </div>
            <span className="text-500 text-sm">{AVISO_FILTRO_APAGADO}</span>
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
                        value={productos}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['codigoInterno', 'nombre', 'marca', 'categoria']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                        selectionMode="single"
                        onSelectionChange={(evento) => setDetalleDe(evento.value as Producto)}
                        sortField="nombre"
                        sortOrder={1}
                    >
                        <Column field="codigoInterno" header="Código" sortable />
                        <Column field="nombre" header="Producto" sortable />
                        <Column field="marca" header="Marca" body={(fila: Producto) => fila.marca ?? '—'} />
                        <Column field="precioVenta" header="Precio" body={(fila: Producto) => enColones(fila.precioVenta)} sortable />
                        <Column field="existencia" header="Existencia" body={(fila: Producto) => fila.existencia ?? '—'} sortable />
                        <Column
                            header="Compatibilidad"
                            body={(fila: Producto) => (
                                <div className="flex flex-wrap align-items-center gap-1">
                                    <Tag value={`${fila.compatibilidades}`} severity={fila.compatibilidades > 0 ? 'info' : undefined} />
                                    {/*
                                      * §2.d: un producto sin datos **no es incompatible**. Sólo se marca
                                      * cuando hay con qué comparar y hay compatibilidades cargadas.
                                      */}
                                    {vehiculoElegido && fila.esCompatible === true && <Tag value="Compatible" severity="success" />}
                                    {vehiculoElegido && fila.esCompatible === false && fila.compatibilidades > 0 && <Tag value="No compatible" severity="warning" />}
                                    {vehiculoElegido && fila.esCompatible === false && fila.compatibilidades === 0 && <Tag value="Sin datos" />}
                                </div>
                            )}
                        />
                    </DataTable>
                </div>
            </div>

            {/* --- La compatibilidad del producto (criterios 1, 2, 3 y 5) --- */}
            <Dialog
                header={detalleDe ? `Compatibilidad · ${detalleDe.nombre}` : 'Compatibilidad'}
                visible={Boolean(detalleDe)}
                style={{ width: '45rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={() => {
                    setDetalleDe(null);
                    limpiarFormulario();
                }}
            >
                <div className="flex flex-column gap-3">
                    {compatibilidades.length === 0 ? (
                        <Message severity="info" className="w-full" text={`${SIN_COMPATIBILIDADES} ${AVISO_SIN_DATOS_DE_COMPATIBILIDAD}`} />
                    ) : (
                        <DataTable value={compatibilidades} dataKey="modeloVehiculoId" responsiveLayout="scroll">
                            <Column field="marca" header="Marca" />
                            <Column field="modelo" header="Modelo" />
                            {/* §2.c: el rango con nulos se lee como «cualquier año» o «desde X». */}
                            <Column header="Años" body={(fila: CompatibilidadDeProducto) => rangoDeAnios(fila.anioDesde, fila.anioHasta)} />
                            <Column
                                header=""
                                headerStyle={{ width: '6rem' }}
                                body={(fila: CompatibilidadDeProducto) =>
                                    puedeModificar ? <Button icon="pi pi-trash" text severity="danger" size="small" loading={guardando} onClick={() => confirmarEliminar(fila)} /> : null
                                }
                            />
                        </DataTable>
                    )}

                    {puedeModificar && (
                        <div className="formgrid grid">
                            <div className="field col-12 md:col-6">
                                <label htmlFor="marca">Marca *</label>
                                <Dropdown
                                    inputId="marca"
                                    value={marcaId}
                                    options={(catalogos?.marcas ?? []).filter((marca) => marca.activo)}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    onChange={(evento) => elegirMarca(evento.value ?? null)}
                                    placeholder="Marca"
                                    className="w-full"
                                    filter
                                />
                                {errores.marcaId && <small className="p-error block mt-1">{errores.marcaId}</small>}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="modelo">Modelo *</label>
                                {/* Criterio 2: sólo los modelos de la marca elegida, y sólo los activos. */}
                                <Dropdown
                                    inputId="modelo"
                                    value={modeloId}
                                    options={modelosDeLaMarca}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    onChange={(evento) => setModeloId(evento.value ?? null)}
                                    placeholder={marcaId ? 'Modelo' : 'Elija la marca primero'}
                                    disabled={!marcaId}
                                    className="w-full"
                                    filter
                                />
                                {errores.modeloId && <small className="p-error block mt-1">{errores.modeloId}</small>}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="desde">Año desde</label>
                                {/* §11.1: `InputNumber` confirma en el blur; `onValueChange` sigue al valor. */}
                                <InputNumber
                                    inputId="desde"
                                    value={anioDesde}
                                    onValueChange={(evento) => setAnioDesde(evento.value ?? null)}
                                    min={ANIO_MINIMO_COMPATIBILIDAD}
                                    max={anioMaximoCompatibilidad()}
                                    useGrouping={false}
                                    className="w-full"
                                />
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="hasta">Año hasta</label>
                                <InputNumber
                                    inputId="hasta"
                                    value={anioHasta}
                                    onValueChange={(evento) => setAnioHasta(evento.value ?? null)}
                                    min={ANIO_MINIMO_COMPATIBILIDAD}
                                    max={anioMaximoCompatibilidad()}
                                    useGrouping={false}
                                    className="w-full"
                                />
                                {errores.anios && <small className="p-error block mt-1">{errores.anios}</small>}
                            </div>

                            <div className="col-12 flex justify-content-end">
                                {/* Los dos años vacíos son un rango válido: «sirve para cualquier año». */}
                                <Button label="Agregar compatibilidad" icon="pi pi-plus" onClick={agregar} loading={guardando} />
                            </div>
                        </div>
                    )}
                </div>
            </Dialog>
        </div>
    );
};

export default ProductosPage;
