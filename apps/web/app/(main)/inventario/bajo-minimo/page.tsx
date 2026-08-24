'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { FilterMatchMode } from 'primereact/api';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { ProductoBajoMinimo } from '@/types';
import {
    ETIQUETA_PROVEEDOR_SUGERIDO,
    MENSAJE_CARGA_BAJO_MINIMO_FALLIDA,
    MENSAJE_SIN_BAJO_MINIMO,
    MENSAJE_SIN_BAJO_MINIMO_FILTRADOS,
    MENSAJE_SIN_PROVEEDOR,
    TITULO_BAJO_MINIMO
} from '../../../../data/inventario';
import { movimientosService } from '../../../../services';

const enMoneda = (valor: number | null): string =>
    valor === null ? '—' : valor.toLocaleString('es-CR', { style: 'currency', currency: 'CRC', minimumFractionDigits: 2 });

/**
 * El detalle del indicador del panel (#91, criterios 2 y 5).
 *
 * **La lista llega ordenada por diferencia descendente desde el procedimiento** —lo más grave
 * primero, que es lo que se compra antes— y la diferencia viene calculada de allá. Recalcularla acá
 * sería tener la misma regla en dos lados.
 */
const BajoMinimoPage = () => {
    const toast = useRef<Toast>(null);
    const [productos, setProductos] = useState<ProductoBajoMinimo[]>([]);
    const [cargando, setCargando] = useState(true);
    const [busqueda, setBusqueda] = useState('');

    /*
     * §11.1: la caja de búsqueda va por `filters` con una entrada `global`, envuelta en `useMemo`.
     * Con `globalFilter` a secas la grilla se vacía y revienta con `TypeError`.
     */
    const filtros = useMemo<DataTableFilterMeta>(
        () => ({ global: { value: busqueda, matchMode: FilterMatchMode.CONTAINS } }),
        [busqueda]
    );

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            setProductos(await movimientosService.listarBajoMinimo());
        } catch {
            toast.current?.show({ severity: 'error', summary: MENSAJE_CARGA_BAJO_MINIMO_FALLIDA, life: 5000 });
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    const cabecera = (
        <div className="flex flex-wrap align-items-center justify-content-between gap-2">
            <h5 className="m-0">{TITULO_BAJO_MINIMO}</h5>
            <span className="p-input-icon-left">
                <i className="pi pi-search" />
                <InputText value={busqueda} onChange={(evento) => setBusqueda(evento.target.value)} placeholder="Buscar producto" />
            </span>
        </div>
    );

    return (
        <div className="grid">
            <Toast ref={toast} />
            <div className="col-12">
                <div className="card">
                    <DataTable
                        value={productos}
                        loading={cargando}
                        dataKey="productoId"
                        header={cabecera}
                        filters={filtros}
                        globalFilterFields={['nombre', 'codigoInterno', 'proveedorSugerido']}
                        emptyMessage={busqueda ? MENSAJE_SIN_BAJO_MINIMO_FILTRADOS : MENSAJE_SIN_BAJO_MINIMO}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        responsiveLayout="scroll"
                    >
                        <Column field="codigoInterno" header="Código" sortable style={{ minWidth: '8rem' }} />
                        <Column field="nombre" header="Producto" sortable style={{ minWidth: '14rem' }} />
                        <Column field="existenciaActual" header="Existencia" sortable dataType="numeric" style={{ minWidth: '8rem' }} />
                        <Column field="existenciaMinima" header="Mínimo" sortable dataType="numeric" style={{ minWidth: '8rem' }} />
                        <Column
                            field="diferencia"
                            header="Diferencia"
                            sortable
                            dataType="numeric"
                            style={{ minWidth: '9rem' }}
                            body={(fila: ProductoBajoMinimo) => (
                                <Tag severity={fila.diferencia > 0 ? 'danger' : 'warning'} value={String(fila.diferencia)} />
                            )}
                        />
                        <Column
                            field="proveedorSugerido"
                            header={ETIQUETA_PROVEEDOR_SUGERIDO}
                            sortable
                            style={{ minWidth: '14rem' }}
                            /*
                             * §2.c: mientras no haya proveedores cargados (hasta el #94/#95) esto sale
                             * nulo. **El espacio no se deja en blanco**: se dice por qué.
                             */
                            body={(fila: ProductoBajoMinimo) =>
                                fila.proveedorSugerido ? (
                                    <span>
                                        {fila.proveedorSugerido}
                                        <span className="block text-500 text-sm">{enMoneda(fila.proveedorSugeridoPrecio)}</span>
                                    </span>
                                ) : (
                                    <span className="text-500">{MENSAJE_SIN_PROVEEDOR}</span>
                                )
                            }
                        />
                    </DataTable>

                    <div className="flex justify-content-end mt-3">
                        <Button label="Actualizar" icon="pi pi-refresh" outlined onClick={() => void cargar()} loading={cargando} />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BajoMinimoPage;
