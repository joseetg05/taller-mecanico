'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { confirmDialog } from 'primereact/confirmdialog';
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
import {
    Bodega,
    CambiosDeProducto,
    CatalogosDeVehiculos,
    CategoriaProducto,
    CompatibilidadDeProducto,
    Impuesto,
    MarcaProducto,
    Producto,
    ProductoNuevo,
    TipoProducto,
    UnidadMedida,
    Vehiculo
} from '@/types';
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
    MENSAJE_PRODUCTO_ACTUALIZADO,
    MENSAJE_PRODUCTO_CREADO,
    MENSAJE_PRODUCTO_ELIMINADO,
    MENSAJE_PRODUCTO_ELIMINAR_FALLIDO,
    MENSAJE_PRODUCTO_ESTADO_CAMBIADO,
    MENSAJE_PRODUCTO_ESTADO_FALLIDO,
    MENSAJE_PRODUCTO_GUARDADO_FALLIDO,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_PRODUCTOS,
    SIN_COMPATIBILIDADES,
    TITULO_EDITAR_PRODUCTO,
    TITULO_NUEVO_PRODUCTO,
    anioMaximoCompatibilidad,
    confirmarActivarProducto,
    confirmarDesactivarProducto,
    confirmarEliminarProducto,
    productoBajoMinimo,
    rangoDeAnios
} from '../../../data/productos';
import {
    ErrorDeNegocio,
    ErrorHttp,
    bodegasService,
    categoriasProductosService,
    impuestosService,
    marcasProductosService,
    productosService,
    tiposProductosService,
    unidadesMedidaService,
    vehiculosService
} from '../../../services';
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

    /* #85, criterio 4: filtros dedicados además del buscador de texto libre. */
    const [categoriaFiltro, setCategoriaFiltro] = useState<number | null>(null);
    const [marcaFiltro, setMarcaFiltro] = useState<number | null>(null);
    const [bodegaFiltro, setBodegaFiltro] = useState<number | null>(null);
    const [tipoFiltro, setTipoFiltro] = useState<number | null>(null);

    /* Los catálogos de sólo lectura del formulario de alta/edición (#82) y de los filtros (#85). */
    const [categoriasProductos, setCategoriasProductos] = useState<CategoriaProducto[]>([]);
    const [marcasProductos, setMarcasProductos] = useState<MarcaProducto[]>([]);
    const [tiposProductos, setTiposProductos] = useState<TipoProducto[]>([]);
    const [unidadesMedida, setUnidadesMedida] = useState<UnidadMedida[]>([]);
    const [impuestos, setImpuestos] = useState<Impuesto[]>([]);
    const [bodegas, setBodegas] = useState<Bodega[]>([]);

    /* El diálogo de alta/edición del producto (#82). */
    const [dialogoProducto, setDialogoProducto] = useState(false);
    const [productoEditado, setProductoEditado] = useState<Producto | null>(null);
    const [formulario, setFormulario] = useState<CambiosDeProducto>({
        codigoInterno: '',
        codigoBarras: '',
        nombre: '',
        descripcion: '',
        marcaProductoId: 0,
        categoriaProductoId: 0,
        tipoProductoId: 0,
        unidadMedidaId: 0,
        precioVenta: 0,
        impuestoId: 0,
        existenciaMinima: 0,
        existenciaMaxima: undefined,
        bodegaId: 0,
        ubicacionBodega: '',
        estado: true
    });
    const [erroresProducto, setErroresProducto] = useState<Record<string, string>>({});
    const [guardandoProducto, setGuardandoProducto] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('productos');
    const puedeModificar = permisos.tiene('productos/modificar');
    const puedeRegistrar = permisos.tiene('productos/registrar');
    const puedeDesactivar = permisos.tiene('productos/desactivar');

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
            const [listaVehiculos, listaCatalogos, listaCategorias, listaMarcas, listaTipos, listaUnidades, listaImpuestos, listaBodegas] =
                await Promise.all([
                    vehiculosService.listar().catch(() => [] as Vehiculo[]),
                    /*
                     * Los cinco desplegables del vehículo vienen juntos de `/vehiculos/catalogos`, no del
                     * módulo de administración de catálogos: acá hacen falta **marcas y modelos con su
                     * marca**, que es exactamente lo que esa lectura devuelve (§11.5: los ids del servidor).
                     */
                    vehiculosService.listarCatalogos().catch(() => null),
                    /* Los catálogos del formulario de alta/edición (#82) y de los filtros dedicados (#85). */
                    categoriasProductosService.listar().catch(() => [] as CategoriaProducto[]),
                    marcasProductosService.listar().catch(() => [] as MarcaProducto[]),
                    tiposProductosService.listar().catch(() => [] as TipoProducto[]),
                    unidadesMedidaService.listar().catch(() => [] as UnidadMedida[]),
                    impuestosService.listar().catch(() => [] as Impuesto[]),
                    bodegasService.listar().catch(() => [] as Bodega[])
                ]);

            if (vivo) {
                setVehiculos(listaVehiculos);
                setCatalogos(listaCatalogos);
                setCategoriasProductos(listaCategorias);
                setMarcasProductos(listaMarcas);
                setTiposProductos(listaTipos);
                setUnidadesMedida(listaUnidades);
                setImpuestos(listaImpuestos);
                setBodegas(listaBodegas);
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

    /*
     * #85, criterio 4: filtros dedicados por categoría, marca, bodega y tipo, todos client-side, igual
     * que el resto de los filtros de esta pantalla hoy.
     *
     * Categoría y marca comparan por **nombre** —lo único que `Producto` trae siempre resuelto—;
     * bodega y tipo comparan por id, porque `bodegaId` sí viaja siempre y `tipoProductoId` es el campo
     * "crudo" del #82 que hoy sólo completa el mock (ver el comentario de `Producto` en `types/dominio`).
     */
    const productosFiltrados = useMemo(() => {
        const nombreCategoria = categoriaFiltro ? categoriasProductos.find((item) => item.id === categoriaFiltro)?.nombre : null;
        const nombreMarca = marcaFiltro ? marcasProductos.find((item) => item.id === marcaFiltro)?.nombre : null;

        return productos.filter((producto) => {
            if (nombreCategoria && producto.categoria !== nombreCategoria) {
                return false;
            }

            if (nombreMarca && producto.marca !== nombreMarca) {
                return false;
            }

            if (bodegaFiltro && producto.bodegaId !== bodegaFiltro) {
                return false;
            }

            if (tipoFiltro && producto.tipoProductoId !== tipoFiltro) {
                return false;
            }

            return true;
        });
    }, [productos, categoriaFiltro, marcaFiltro, bodegaFiltro, tipoFiltro, categoriasProductos, marcasProductos]);

    const hayFiltrosDedicados = Boolean(categoriaFiltro || marcaFiltro || bodegaFiltro || tipoFiltro);

    const mensajeDeGrillaVacia =
        errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() || soloCompatibles || hayFiltrosDedicados ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_PRODUCTOS;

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

    /* ============================================================
       #82 — Alta, edición, estado y eliminación del producto.
       ============================================================ */

    const formularioVacio: CambiosDeProducto = {
        codigoInterno: '',
        codigoBarras: '',
        nombre: '',
        descripcion: '',
        marcaProductoId: 0,
        categoriaProductoId: 0,
        tipoProductoId: 0,
        unidadMedidaId: 0,
        precioVenta: 0,
        impuestoId: 0,
        existenciaMinima: 0,
        existenciaMaxima: undefined,
        bodegaId: 0,
        ubicacionBodega: '',
        estado: true
    };

    const abrirNuevoProducto = () => {
        setProductoEditado(null);
        setFormulario(formularioVacio);
        setErroresProducto({});
        setDialogoProducto(true);
    };

    /** Precarga con `obtener(id)`, como pide la tarea: es la única lectura con los campos crudos. */
    const abrirEdicionProducto = async (producto: Producto) => {
        try {
            const completo = (await productosService.obtener(producto.id)) ?? producto;

            setProductoEditado(completo);
            setFormulario({
                codigoInterno: completo.codigoInterno,
                codigoBarras: completo.codigoBarras ?? '',
                nombre: completo.nombre,
                descripcion: completo.descripcion ?? '',
                marcaProductoId: completo.marcaProductoId ?? 0,
                categoriaProductoId: completo.categoriaProductoId ?? 0,
                tipoProductoId: completo.tipoProductoId ?? 0,
                unidadMedidaId: completo.unidadMedidaId ?? 0,
                precioVenta: completo.precioVenta ?? 0,
                impuestoId: completo.impuestoId ?? 0,
                existenciaMinima: completo.existenciaMinima ?? 0,
                existenciaMaxima: completo.existenciaMaxima ?? undefined,
                bodegaId: completo.bodegaId ?? 0,
                ubicacionBodega: completo.ubicacionBodega ?? '',
                estado: completo.activo,
                proveedorId: completo.proveedorId ?? undefined,
                precioCompra: completo.precioCompra ?? undefined
            });
            setErroresProducto({});
            setDialogoProducto(true);
        } catch (excepcion) {
            toast.current?.show({ severity: 'error', summary: MENSAJE_PRODUCTO_GUARDADO_FALLIDO, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        }
    };

    const cerrarDialogoProducto = () => {
        setDialogoProducto(false);
        setProductoEditado(null);
        setFormulario(formularioVacio);
        setErroresProducto({});
    };

    const validarFormularioProducto = (): boolean => {
        const nuevos: Record<string, string> = {};

        if (!formulario.codigoInterno.trim()) nuevos.codigoInterno = MENSAJE_CAMPOS_OBLIGATORIOS;
        if (!formulario.codigoBarras.trim()) nuevos.codigoBarras = MENSAJE_CAMPOS_OBLIGATORIOS;
        if (!formulario.nombre.trim()) nuevos.nombre = MENSAJE_CAMPOS_OBLIGATORIOS;
        if (!formulario.marcaProductoId) nuevos.marcaProductoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        if (!formulario.categoriaProductoId) nuevos.categoriaProductoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        if (!formulario.tipoProductoId) nuevos.tipoProductoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        if (!formulario.unidadMedidaId) nuevos.unidadMedidaId = MENSAJE_CAMPOS_OBLIGATORIOS;
        if (!formulario.impuestoId) nuevos.impuestoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        if (!formulario.bodegaId) nuevos.bodegaId = MENSAJE_CAMPOS_OBLIGATORIOS;
        if (!formulario.ubicacionBodega.trim()) nuevos.ubicacionBodega = MENSAJE_CAMPOS_OBLIGATORIOS;
        if (!formulario.precioVenta || formulario.precioVenta <= 0) nuevos.precioVenta = MENSAJE_CAMPOS_OBLIGATORIOS;

        setErroresProducto(nuevos);
        return Object.keys(nuevos).length === 0;
    };

    const guardarProducto = async () => {
        if (!validarFormularioProducto()) {
            return;
        }

        setGuardandoProducto(true);

        try {
            if (productoEditado) {
                await productosService.actualizar(productoEditado.id, formulario);
                toast.current?.show({ severity: 'success', summary: MENSAJE_PRODUCTO_ACTUALIZADO, life: 4000 });
            } else {
                const datos: ProductoNuevo = { ...formulario };
                await productosService.crear(datos);
                toast.current?.show({ severity: 'success', summary: MENSAJE_PRODUCTO_CREADO, life: 4000 });
            }

            cerrarDialogoProducto();
            await cargar();
        } catch (excepcion) {
            toast.current?.show({ severity: 'error', summary: MENSAJE_PRODUCTO_GUARDADO_FALLIDO, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        } finally {
            setGuardandoProducto(false);
        }
    };

    const confirmarCambiarEstadoProducto = (producto: Producto) => {
        confirmDialog({
            message: producto.activo ? confirmarDesactivarProducto(producto.nombre) : confirmarActivarProducto(producto.nombre),
            header: 'Cambiar estado',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: producto.activo ? 'Desactivar' : 'Activar',
            rejectLabel: 'Cancelar',
            accept: async () => {
                try {
                    await productosService.cambiarEstado(producto.id, !producto.activo);
                    toast.current?.show({ severity: 'success', summary: MENSAJE_PRODUCTO_ESTADO_CAMBIADO, life: 4000 });
                    await cargar();
                } catch (excepcion) {
                    toast.current?.show({ severity: 'error', summary: MENSAJE_PRODUCTO_ESTADO_FALLIDO, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
                }
            }
        });
    };

    const confirmarEliminarProductoDialogo = (producto: Producto) => {
        confirmDialog({
            message: confirmarEliminarProducto(producto.nombre),
            header: 'Eliminar producto',
            icon: 'pi pi-trash',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            accept: async () => {
                try {
                    await productosService.eliminar(producto.id);
                    toast.current?.show({ severity: 'success', summary: MENSAJE_PRODUCTO_ELIMINADO, life: 4000 });
                    await cargar();
                } catch (excepcion) {
                    toast.current?.show({ severity: 'error', summary: MENSAJE_PRODUCTO_ELIMINAR_FALLIDO, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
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
                    {puedeRegistrar && <Button label="Nuevo" icon="pi pi-plus" onClick={abrirNuevoProducto} />}
                </div>
            </div>

            {/* #85, criterio 4: filtros dedicados por categoría, marca, bodega y tipo. */}
            <div className="flex flex-wrap align-items-center gap-2">
                <Dropdown
                    value={categoriaFiltro}
                    options={categoriasProductos.filter((item) => item.activo)}
                    optionLabel="nombre"
                    optionValue="id"
                    onChange={(evento) => setCategoriaFiltro(evento.value ?? null)}
                    placeholder="Categoría"
                    showClear
                    filter
                />
                <Dropdown
                    value={marcaFiltro}
                    options={marcasProductos.filter((item) => item.activo)}
                    optionLabel="nombre"
                    optionValue="id"
                    onChange={(evento) => setMarcaFiltro(evento.value ?? null)}
                    placeholder="Marca"
                    showClear
                    filter
                />
                <Dropdown
                    value={bodegaFiltro}
                    options={bodegas.filter((item) => item.activo)}
                    optionLabel="nombre"
                    optionValue="id"
                    onChange={(evento) => setBodegaFiltro(evento.value ?? null)}
                    placeholder="Bodega"
                    showClear
                    filter
                />
                <Dropdown
                    value={tipoFiltro}
                    options={tiposProductos.filter((item) => item.activo)}
                    optionLabel="nombre"
                    optionValue="id"
                    onChange={(evento) => setTipoFiltro(evento.value ?? null)}
                    placeholder="Tipo de producto"
                    showClear
                    filter
                />
            </div>

            <span className="text-500 text-sm">{AVISO_FILTRO_APAGADO}</span>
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
                        value={productosFiltrados}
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
                        /* #85, criterio 3: mismo criterio visual que "Bajo mínimo" (inventario/bajo-minimo): fila en alerta. */
                        rowClassName={(fila: Producto) => (productoBajoMinimo(fila) ? 'surface-100' : '')}
                    >
                        <Column field="codigoInterno" header="Código" sortable />
                        <Column field="nombre" header="Producto" sortable />
                        <Column field="marca" header="Marca" body={(fila: Producto) => fila.marca ?? '—'} />
                        <Column field="precioVenta" header="Precio" body={(fila: Producto) => enColones(fila.precioVenta)} sortable />
                        <Column
                            field="existencia"
                            header="Existencia"
                            sortable
                            body={(fila: Producto) => (
                                <div className="flex align-items-center gap-2">
                                    <span>{fila.existencia ?? '—'}</span>
                                    {productoBajoMinimo(fila) && <Tag severity="danger" value={`mín. ${fila.existenciaMinima ?? 0}`} icon="pi pi-exclamation-triangle" />}
                                </div>
                            )}
                        />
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
                        <Column field="activo" header="Estado" body={(fila: Producto) => <Tag value={fila.activo ? 'Activo' : 'Inactivo'} severity={fila.activo ? 'success' : 'danger'} />} />
                        <Column
                            header="Acciones"
                            headerStyle={{ width: '10rem' }}
                            body={(fila: Producto) => (
                                <div className="flex gap-1" onClick={(evento) => evento.stopPropagation()}>
                                    {puedeModificar && (
                                        <Button icon="pi pi-pencil" text rounded tooltip="Editar" onClick={() => void abrirEdicionProducto(fila)} />
                                    )}
                                    {puedeDesactivar && (
                                        <Button
                                            icon={fila.activo ? 'pi pi-ban' : 'pi pi-check'}
                                            text
                                            rounded
                                            severity="warning"
                                            tooltip={fila.activo ? 'Desactivar' : 'Activar'}
                                            onClick={() => confirmarCambiarEstadoProducto(fila)}
                                        />
                                    )}
                                    {puedeDesactivar && (
                                        <Button icon="pi pi-trash" text rounded severity="danger" tooltip="Eliminar" onClick={() => confirmarEliminarProductoDialogo(fila)} />
                                    )}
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

            {/* --- Alta y edición del producto (#82) --- */}
            <Dialog
                header={productoEditado ? TITULO_EDITAR_PRODUCTO : TITULO_NUEVO_PRODUCTO}
                visible={dialogoProducto}
                style={{ width: '55rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={cerrarDialogoProducto}
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-4">
                        <label htmlFor="codigoInterno">Código interno *</label>
                        <InputText
                            id="codigoInterno"
                            value={formulario.codigoInterno}
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, codigoInterno: evento.target.value }))}
                            className="w-full"
                        />
                        {erroresProducto.codigoInterno && <small className="p-error block mt-1">{erroresProducto.codigoInterno}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="codigoBarras">Código de barras *</label>
                        <InputText
                            id="codigoBarras"
                            value={formulario.codigoBarras}
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, codigoBarras: evento.target.value }))}
                            className="w-full"
                        />
                        {erroresProducto.codigoBarras && <small className="p-error block mt-1">{erroresProducto.codigoBarras}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="nombreProducto">Nombre *</label>
                        <InputText
                            id="nombreProducto"
                            value={formulario.nombre}
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, nombre: evento.target.value }))}
                            className="w-full"
                        />
                        {erroresProducto.nombre && <small className="p-error block mt-1">{erroresProducto.nombre}</small>}
                    </div>

                    <div className="field col-12">
                        <label htmlFor="descripcionProducto">Descripción</label>
                        <InputText
                            id="descripcionProducto"
                            value={formulario.descripcion ?? ''}
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, descripcion: evento.target.value }))}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="categoriaProducto">Categoría *</label>
                        <Dropdown
                            inputId="categoriaProducto"
                            value={formulario.categoriaProductoId || null}
                            options={categoriasProductos.filter((item) => item.activo)}
                            optionLabel="nombre"
                            optionValue="id"
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, categoriaProductoId: evento.value ?? 0 }))}
                            placeholder="Categoría"
                            className="w-full"
                            filter
                        />
                        {erroresProducto.categoriaProductoId && <small className="p-error block mt-1">{erroresProducto.categoriaProductoId}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="marcaProducto">Marca *</label>
                        <Dropdown
                            inputId="marcaProducto"
                            value={formulario.marcaProductoId || null}
                            options={marcasProductos.filter((item) => item.activo)}
                            optionLabel="nombre"
                            optionValue="id"
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, marcaProductoId: evento.value ?? 0 }))}
                            placeholder="Marca"
                            className="w-full"
                            filter
                        />
                        {erroresProducto.marcaProductoId && <small className="p-error block mt-1">{erroresProducto.marcaProductoId}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="tipoProducto">Tipo de producto *</label>
                        <Dropdown
                            inputId="tipoProducto"
                            value={formulario.tipoProductoId || null}
                            options={tiposProductos.filter((item) => item.activo)}
                            optionLabel="nombre"
                            optionValue="id"
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, tipoProductoId: evento.value ?? 0 }))}
                            placeholder="Tipo de producto"
                            className="w-full"
                            filter
                        />
                        {erroresProducto.tipoProductoId && <small className="p-error block mt-1">{erroresProducto.tipoProductoId}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="unidadMedida">Unidad de medida *</label>
                        <Dropdown
                            inputId="unidadMedida"
                            value={formulario.unidadMedidaId || null}
                            options={unidadesMedida.filter((item) => item.activo)}
                            optionLabel="nombre"
                            optionValue="id"
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, unidadMedidaId: evento.value ?? 0 }))}
                            placeholder="Unidad de medida"
                            className="w-full"
                            filter
                        />
                        {erroresProducto.unidadMedidaId && <small className="p-error block mt-1">{erroresProducto.unidadMedidaId}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="impuestoProducto">Impuesto *</label>
                        <Dropdown
                            inputId="impuestoProducto"
                            value={formulario.impuestoId || null}
                            options={impuestos.filter((item) => item.activo)}
                            optionLabel="nombre"
                            optionValue="id"
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, impuestoId: evento.value ?? 0 }))}
                            placeholder="Impuesto"
                            className="w-full"
                            filter
                        />
                        {erroresProducto.impuestoId && <small className="p-error block mt-1">{erroresProducto.impuestoId}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="bodegaProducto">Bodega *</label>
                        <Dropdown
                            inputId="bodegaProducto"
                            value={formulario.bodegaId || null}
                            options={bodegas.filter((item) => item.activo)}
                            optionLabel="nombre"
                            optionValue="id"
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, bodegaId: evento.value ?? 0 }))}
                            placeholder="Bodega"
                            className="w-full"
                            filter
                        />
                        {erroresProducto.bodegaId && <small className="p-error block mt-1">{erroresProducto.bodegaId}</small>}
                    </div>

                    <div className="field col-12 md:col-8">
                        <label htmlFor="ubicacionBodega">Ubicación en la bodega *</label>
                        <InputText
                            id="ubicacionBodega"
                            value={formulario.ubicacionBodega}
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, ubicacionBodega: evento.target.value }))}
                            className="w-full"
                        />
                        {erroresProducto.ubicacionBodega && <small className="p-error block mt-1">{erroresProducto.ubicacionBodega}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="precioVentaProducto">Precio de venta *</label>
                        <InputNumber
                            inputId="precioVentaProducto"
                            value={formulario.precioVenta}
                            onValueChange={(evento) => setFormulario((previo) => ({ ...previo, precioVenta: evento.value ?? 0 }))}
                            mode="currency"
                            currency="CRC"
                            locale="es-CR"
                            className="w-full"
                        />
                        {erroresProducto.precioVenta && <small className="p-error block mt-1">{erroresProducto.precioVenta}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="existenciaMinima">Existencia mínima</label>
                        <InputNumber
                            inputId="existenciaMinima"
                            value={formulario.existenciaMinima ?? 0}
                            onValueChange={(evento) => setFormulario((previo) => ({ ...previo, existenciaMinima: evento.value ?? 0 }))}
                            min={0}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="existenciaMaxima">Existencia máxima</label>
                        <InputNumber
                            inputId="existenciaMaxima"
                            value={formulario.existenciaMaxima ?? null}
                            onValueChange={(evento) => setFormulario((previo) => ({ ...previo, existenciaMaxima: evento.value ?? undefined }))}
                            min={0}
                            className="w-full"
                        />
                    </div>

                    {productoEditado && (
                        <div className="field col-12 flex align-items-center gap-2">
                            <InputSwitch
                                checked={formulario.estado}
                                onChange={(evento) => setFormulario((previo) => ({ ...previo, estado: Boolean(evento.value) }))}
                            />
                            <span className="text-sm">Activo</span>
                        </div>
                    )}

                    <div className="col-12 flex justify-content-end">
                        <Button
                            label={productoEditado ? 'Guardar cambios' : 'Registrar producto'}
                            icon="pi pi-check"
                            onClick={() => void guardarProducto()}
                            loading={guardandoProducto}
                        />
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default ProductosPage;
