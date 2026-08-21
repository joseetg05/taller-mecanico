'use client';

import React, { useMemo } from 'react';
import { Card } from 'primereact/card';
import { Tag } from 'primereact/tag';
import { Cita } from '@/types';
import { MENSAJE_SIN_CITAS_EN_RANGO, claveDelDia, esCitaInactiva, etiquetaDelDia, horaDeFin, severidadDeEstado, soloHora } from '../../../data/citas';

/**
 * La vista de «calendario» de la agenda (#52, criterio 1).
 *
 * **Es una agrupación por día, no un calendario de cuadrícula**, y es una decisión con motivo:
 * PrimeReact **no trae** un componente de calendario de eventos —su `Calendar` es un selector de
 * fechas—, así que §2.a del documento daba tres caminos y recomendaba éste.
 *
 * El que no se tomó y por qué: sumar FullCalendar o similar sería **la primera dependencia de UI
 * del proyecto** desde su arranque, y eso merece una decisión explícita del dueño del repo, no un
 * `npm install` al pasar. Una vista de cuadrícula completa —con arrastrar para reprogramar— es un
 * tiquete propio.
 *
 * Lo que esta vista sí cumple: ver **la ocupación de un vistazo**, agrupada por día, con las horas
 * de inicio y fin de cada bloque y los seis datos del criterio 1.
 */

export interface AgendaDeCitasProps {
    citas: Cita[];
    /** Criterio 4: el clic abre el detalle. Lo maneja la página. */
    onSeleccionar: (cita: Cita) => void;
    /**
     * Qué decir cuando no hay nada que dibujar. Lo decide la página, que es la que sabe **por
     * qué** está vacío: la lista distingue desde el #42 entre «no hay», «no hay coincidencias» y
     * «no se pudo leer», y el calendario tiene que decir lo mismo. Antes traía el texto fijo del
     * rango, así que con la consulta caída mostraba «No hay citas en el rango seleccionado.»
     * —una afirmación falsa— al lado del banner que decía que la carga había fallado.
     */
    mensajeVacio?: string;
}

const AgendaDeCitas = ({ citas, onSeleccionar, mensajeVacio = MENSAJE_SIN_CITAS_EN_RANGO }: AgendaDeCitasProps) => {
    /**
     * Las citas agrupadas por día, en orden.
     *
     * La agrupación es por día **local** y no por el ISO en UTC: una cita de las 23:00 en Costa
     * Rica es del día 1, y el ISO diría 2 del día siguiente. Es el mismo cuidado que costó el #31.
     */
    const dias = useMemo(() => {
        const grupos = new Map<string, { etiqueta: string; citas: Cita[] }>();

        for (const cita of [...citas].sort((a, b) => (a.fechaHora ?? '').localeCompare(b.fechaHora ?? ''))) {
            const clave = claveDelDia(cita.fechaHora);
            const grupo = grupos.get(clave) ?? { etiqueta: etiquetaDelDia(cita.fechaHora), citas: [] };

            grupo.citas.push(cita);
            grupos.set(clave, grupo);
        }

        /*
         * `Array.from` y no el spread del iterador: el `target` de este proyecto no habilita
         * `downlevelIteration`, así que `[...map.entries()]` no compila.
         */
        return Array.from(grupos.entries()).map(([clave, grupo]) => ({ clave, ...grupo }));
    }, [citas]);

    if (dias.length === 0) {
        return <p className="text-500 m-0 p-4 text-center">{mensajeVacio}</p>;
    }

    return (
        <div className="flex flex-column gap-4">
            {dias.map((dia) => (
                <div key={dia.clave}>
                    {/* El día, en mayúscula inicial: `toLocaleDateString` lo devuelve en minúscula. */}
                    <h6 className="mb-2" style={{ textTransform: 'capitalize' }}>
                        {dia.etiqueta}
                        <span className="text-500 font-normal ml-2">
                            ({dia.citas.length} {dia.citas.length === 1 ? 'cita' : 'citas'})
                        </span>
                    </h6>

                    <div className="grid">
                        {dia.citas.map((cita: Cita) => {
                            /*
                             * Criterio 3: canceladas y cliente ausente **se diferencian**. No sólo
                             * por el color del tag —que ya las distingue— sino por la tarjeta
                             * entera: atenuada y con el código tachado. En una agenda de veinte
                             * bloques, un tag rojo entre otros se pierde; una tarjeta gris no.
                             */
                            const inactiva = esCitaInactiva(cita.estado);

                            return (
                                <div key={cita.id} className="col-12 md:col-6 xl:col-4">
                                    <Card
                                        className={`cursor-pointer h-full ${inactiva ? 'surface-100' : ''}`}
                                        style={inactiva ? { opacity: 0.65 } : undefined}
                                        onClick={() => onSeleccionar(cita)}
                                    >
                                        <div className="flex flex-column gap-2">
                                            <div className="flex align-items-center justify-content-between gap-2 flex-wrap">
                                                <span className="font-bold text-lg">
                                                    {soloHora(cita.fechaHora)} – {horaDeFin(cita.fechaHora, cita.duracionEstimadaMin)}
                                                </span>
                                                <Tag value={cita.estado ?? '—'} severity={severidadDeEstado(cita.estado)} />
                                            </div>

                                            <span className={`font-medium ${inactiva ? 'line-through' : ''}`}>{cita.codigo}</span>

                                            {/* Los seis datos del criterio 1: hora y estado arriba, los cuatro restantes acá. */}
                                            <div className="flex flex-column gap-1 text-sm">
                                                <span>
                                                    <i className="pi pi-user text-500 mr-2" />
                                                    {cita.clienteNombre}
                                                </span>
                                                <span>
                                                    <i className="pi pi-car text-500 mr-2" />
                                                    {cita.placa}
                                                    {cita.marca && <span className="text-500"> — {cita.marca} {cita.modelo}</span>}
                                                </span>
                                                <span>
                                                    <i className="pi pi-wrench text-500 mr-2" />
                                                    {cita.servicio ?? '—'}
                                                </span>
                                                <span>
                                                    <i className="pi pi-id-card text-500 mr-2" />
                                                    {cita.empleadoNombre ?? '—'}
                                                    {cita.especialidad && <span className="text-500"> — {cita.especialidad}</span>}
                                                </span>
                                            </div>
                                        </div>
                                    </Card>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ))}
        </div>
    );
};

export default AgendaDeCitas;
