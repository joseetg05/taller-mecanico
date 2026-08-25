import { FilaDeReporte } from '@/types';
import { ColumnaDeReporte, ConfigDeGrafico } from './config-reportes';

export const COLORES_GRAFICO = ['#3B82F6', '#F59E0B', '#10B981', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'];

/**
 * Arma los datos de `primereact/chart` a partir de las mismas filas que ya trajo la tabla — sin pedirle
 * nada nuevo al backend. Compartido entre la pantalla genérica (`[codigo]/page.tsx`) y las tarjetas del
 * dashboard de `/reportes`, para no repetir la misma traducción "filas + config → Chart.js" dos veces.
 */
export function construirDatosDeGrafico(grafico: ConfigDeGrafico, columnas: ColumnaDeReporte[], filas: FilaDeReporte[]) {
    const { etiqueta, etiquetaSecundaria, valor, tipo } = grafico;
    const esTorta = tipo === 'torta';

    return {
        type: esTorta ? ('pie' as const) : ('bar' as const),
        data: {
            labels: filas.map((fila) => {
                const principal = String(fila[etiqueta] ?? '—');

                return etiquetaSecundaria ? `${principal} ${String(fila[etiquetaSecundaria] ?? '')}`.trim() : principal;
            }),
            datasets: [
                {
                    label: columnas.find((c) => c.campo === valor)?.header ?? valor,
                    data: filas.map((fila) => Number(fila[valor] ?? 0)),
                    backgroundColor: esTorta ? COLORES_GRAFICO : COLORES_GRAFICO[0]
                }
            ]
        },
        /* Barras horizontales: las etiquetas son nombres (mecánico, producto, proveedor…), casi
         * siempre más largos que legibles en el eje X de una barra vertical. */
        options: esTorta ? {} : { indexAxis: 'y' as const, plugins: { legend: { display: false } } }
    };
}
