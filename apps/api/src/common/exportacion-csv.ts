import { Response } from 'express';

/**
 * Exportación de reportes a CSV (#121, criterio de exportación). Es el formato que el proyecto
 * puede ofrecer sin sumar una librería de PDF/Excel nueva sólo para esto — RF-068 pide poder
 * exportar, no un formato específico, y CSV lo abre cualquier hoja de cálculo.
 *
 * Delimitador `;` y no `,`: los montos de este proyecto llevan coma decimal en ningún lado —son
 * `DECIMAL` con punto—, pero Excel en configuración regional de Costa Rica (que es donde corre
 * este taller) interpreta `,` como separador decimal y rompe las columnas si el delimitador
 * también es `,`. `;` es el separador de campo que ese Excel espera de un CSV "regional".
 *
 * Cada celda se envuelve en comillas y las comillas internas se duplican (regla RFC 4180): un
 * nombre de cliente con comas o comillas no puede correr el CSV a otra columna.
 */
export function celdaCsv(valor: unknown): string {
    if (valor === null || valor === undefined) {
        return '';
    }

    const texto = String(valor);

    return `"${texto.replace(/"/g, '""')}"`;
}

export function filaCsv(valores: unknown[]): string {
    return valores.map(celdaCsv).join(';');
}

/**
 * Escribe un CSV como descarga en la respuesta. `nombreArchivo` sin extensión: se agrega acá,
 * junto con el BOM UTF-8 que Excel necesita para no mostrar los acentos rotos.
 */
export function enviarCsv(respuesta: Response, nombreArchivo: string, encabezados: string[], filas: unknown[][]): void {
    const contenido = [filaCsv(encabezados), ...filas.map(filaCsv)].join('\r\n');

    respuesta.setHeader('Content-Type', 'text/csv; charset=utf-8');
    respuesta.setHeader('Content-Disposition', `attachment; filename="${nombreArchivo}.csv"`);
    respuesta.send(`﻿${contenido}`);
}
