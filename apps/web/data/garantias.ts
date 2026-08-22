/* ------------------------------------------------------------------
   Garantías (#114 al #117)
   ------------------------------------------------------------------ */

export const CLAVE_CONSULTAR_GARANTIAS = 'garantias/consultar';
export const CLAVE_REGISTRAR_GARANTIA = 'garantias/registrar';
export const CLAVE_RESOLVER_RECLAMO = 'garantias/resolver';

export const TITULO_GARANTIAS = 'Garantías';
export const TITULO_NUEVA_GARANTIA = 'Registrar garantía';

/** Criterio 5 del #114, literales exactos. */
export const MENSAJE_GARANTIA_REGISTRADA = 'Garantía registrada correctamente.';
export const MENSAJE_GARANTIA_FALLIDA = 'No se pudo registrar la garantía, intente nuevamente.';

/** Criterio 3, literal exacto. La validación de verdad está en el procedimiento. */
export const MENSAJE_VENCIMIENTO_ANTERIOR = 'La fecha de vencimiento no puede ser anterior a la de inicio.';

export const MENSAJE_FALTA_DOCUMENTO = 'Elegí la orden de trabajo o la venta que cubre la garantía.';
export const MENSAJE_FALTA_INICIO = 'Indicá la fecha de inicio.';
export const MENSAJE_SIN_COBERTURAS = 'Elegí al menos un tipo de cobertura.';
export const MENSAJE_CATALOGOS_FALLIDOS = 'No se pudieron cargar los catálogos de garantías.';

/**
 * §2.a del #114 — **«producto o servicio cubierto» no tiene dónde ir.**
 *
 * `Garantias` guarda el **documento** —orden o venta— y la cobertura **por tipo**. No hay `ProductoID`
 * ni `ServicioID`, así que la garantía es del documento con uno o varios tipos de cobertura, que es lo
 * que un taller entrega en papel. El detalle fino va en las observaciones.
 */
export const AVISO_COBERTURA_POR_TIPO =
    'La garantía cubre el documento completo con los tipos que elijas: el esquema no guarda un producto o servicio puntual. Usá las observaciones para precisarlo.';

/** §2.a — sin orden ni venta la garantía quedaría sin cliente, porque `Garantias` no tiene `ClienteID`. */
export const AVISO_DOCUMENTO_OBLIGATORIO =
    'Toda garantía cuelga de una orden de trabajo o de una venta: de ahí sale el cliente.';

/** Criterio 4 — el plazo configurado, en **días**. La columna no aclara la unidad. */
export const avisoDePlazo = (dias: number | null): string =>
    dias
        ? `Si no indicás vencimiento, se calcula sumando ${dias} días a la fecha de inicio.`
        : 'No hay un plazo de garantía configurado: la fecha de vencimiento es obligatoria.';
