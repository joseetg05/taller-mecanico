/**
 * Fechas de la base a ISO 8601, con la zona explícita.
 *
 * Hay dos formas en que una fecha llega desde SQL Server y **no se comportan igual**:
 *
 * - En un recordset normal el driver la entrega como `Date`, ya resuelta.
 * - Dentro de un `FOR JSON PATH` viaja como **texto sin zona**
 *   (`'2026-08-21T06:07:37.9729626'`), porque `datetime2` no guarda desplazamiento.
 *
 * `new Date('2026-08-21T06:07:37')` —sin `Z`— lo interpreta como **hora local del proceso**, así
 * que en un servidor en UTC-6 esa fecha se convertía en `12:07:37Z`: seis horas más tarde de lo que
 * pasó. El efecto era visible: la misma orden mostraba `06:07` como fecha de apertura y `12:07` en
 * su historial, con los dos valores idénticos en la base.
 *
 * El contenedor de la base corre en UTC y `SYSDATETIME()` devuelve UTC, así que una fecha sin zona
 * **es UTC** y hay que decírselo a `Date` antes de convertir. Eso es todo lo que hace esto.
 */
const TIENE_ZONA = /(?:Z|[+-]\d{2}:?\d{2})$/;

export const enIsoUtc = (valor: Date | string | null | undefined): string | null => {
    if (valor === null || valor === undefined || valor === '') {
        return null;
    }

    if (valor instanceof Date) {
        return valor.toISOString();
    }

    const texto = String(valor).trim();

    return new Date(TIENE_ZONA.test(texto) ? texto : `${texto}Z`).toISOString();
};
