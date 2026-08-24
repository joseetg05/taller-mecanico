/**
 * Reglas y literales de la entrega del vehículo (#76 y #77).
 *
 * Las mismas reglas que `sql/procedimientos/entregas.sql`: si el mock fuera más permisivo, la pantalla
 * parecería andar sin API y fallaría con ella.
 */

/** Criterio 4 del #76, literal exacto. */
export const MENSAJE_ENTREGA_REGISTRADA = 'Entrega registrada correctamente.';

/** Criterio 5 del #76, literal exacto. **Conservando los datos** del formulario. */
export const MENSAJE_ENTREGA_FALLIDA = 'No se pudo registrar la entrega, intente nuevamente.';

/**
 * Criterio 2 del #76, literal exacto.
 *
 * **Acá rechaza, no advierte.** Es la diferencia con la recepción (#53), donde un kilometraje menor
 * permite continuar porque el odómetro puede haberse reiniciado: el vehículo estuvo en el taller y no
 * puede salir con menos kilómetros de los que entró.
 */
export const MENSAJE_KILOMETRAJE_MENOR = 'El kilometraje de salida no puede ser menor al de ingreso.';

/** Criterio 3 del #76, literal exacto. Los dos en el mismo mensaje, como el criterio los nombra. */
export const MENSAJE_FALTAN_CONFIRMACIONES = 'Debe confirmar los trabajos realizados y la aceptación del cliente.';

export const MENSAJE_ORDEN_INEXISTENTE = 'La orden de trabajo no existe.';

/** §2.e del #76: **no hay índice único** sobre `OrdenTrabajoID`; lo sostiene el procedimiento. */
export const MENSAJE_ENTREGA_DUPLICADA = 'La orden ya tiene una entrega registrada.';

/**
 * §2.d del #76 — **la garantía se muestra y no se registra.**
 *
 * `Garantias` existe, pero su alta es el **#114**. Crearla acá dejaría dos caminos al mismo registro el
 * día que ese tiquete llegue, así que el formulario informa el plazo por omisión y nada más. **El
 * criterio 1 pide «garantía de los trabajos» y este tiquete no la registra.**
 */
export const avisoDeGarantia = (dias: number | null): string =>
    dias
        ? `Los trabajos quedan con ${dias} días de garantía por configuración. El registro formal de la garantía se hace en su propio módulo.`
        : 'El registro formal de la garantía se hace en su propio módulo.';

/**
 * §2.d del #114 — **la decisión que quedó pendiente del #76**.
 *
 * El alta de garantías ya existe, así que la entrega ofrece el enlace con la orden ya elegida. Sigue sin
 * crear la garantía: un solo camino al registro, el del módulo de garantías.
 */
export const ETIQUETA_REGISTRAR_GARANTIA = 'Registrar la garantía';
export const rutaDeGarantiaDeLaOrden = (ordenTrabajoId: number): string => `/garantias?ordenTrabajoId=${ordenTrabajoId}`;

/** El plazo del mock: el mismo valor que `ConfiguracionesGenerales.PlazoGarantiasDefault` en la base. */
export const PLAZO_GARANTIA_POR_OMISION = 90;

/**
 * Los estados de pago que el #76 siembra. **Los nombres hay que coordinarlos con el módulo de pagos
 * (#111–#113)**, que usa la misma tabla: si allá se siembra `'Pagada'` y acá `'Pagado'`, quedan dos
 * filas para lo mismo.
 *
 * Los ids son los del mock; cuando hay API, el catálogo viene en el contexto.
 */
export const ESTADOS_DE_PAGO = [
    { estadoPagoId: 1, nombre: 'Pendiente' },
    { estadoPagoId: 2, nombre: 'Pagado parcial' },
    { estadoPagoId: 3, nombre: 'Pagado' }
];

export const ETIQUETA_TRABAJOS_CONFIRMADOS = 'Confirmo que los trabajos fueron realizados';
export const ETIQUETA_ACEPTACION_CLIENTE = 'El cliente acepta el trabajo entregado';

/**
 * §2.a del #76: la confirmación de trabajos **no tiene columna**. Se dice en la pantalla, porque el
 * usuario está marcando una casilla que no queda registrada más que en la bitácora.
 */
export const AVISO_CONFIRMACION_SIN_REGISTRO = 'La confirmación de trabajos queda en la bitácora: la base no tiene una columna propia para guardarla.';

export const CONFIRMAR_ENTREGA = '¿Desea registrar la entrega del vehículo?';
export const DETALLE_ENTREGA = 'La orden queda en estado Entregada y el cambio se anota en su historial.';

export const SIN_ENTREGA = 'La orden todavía no tiene entrega registrada.';

/* --- Autorización con pendientes (#77) --- */

/** Criterio 1 del #77, literal exacto. */
export const MENSAJE_TIENE_PENDIENTES = 'No se puede entregar el vehículo: la orden tiene requisitos pendientes.';

/** Criterio 2 del #77: la etiqueta de la acción, literal exacto. */
export const ACCION_AUTORIZAR = 'Autorizar entrega con pendientes';

/** Criterio 5 del #77, literal exacto. */
export const MENSAJE_ENTREGA_AUTORIZADA = 'Entrega autorizada con pendientes.';

/** Criterio 3 del #77: el motivo es obligatorio. */
export const MENSAJE_MOTIVO_REQUERIDO = 'Debe indicar el motivo de la autorización.';

export const MENSAJE_AUTORIZACION_FALLIDA = 'No se pudo autorizar la entrega, intente nuevamente.';

/**
 * §2.c del #77 — **la excepción se guarda sólo en la bitácora.**
 *
 * `EntregasVehiculos` no tiene columna de motivo ni marca de autorización, así que el motivo queda en
 * `Bitacoras` —dentro de la transacción: sin registro no hay autorización— y en el historial de la
 * orden, que es lo único que se ve desde una pantalla.
 *
 * Se dice en el diálogo porque quien firma tiene derecho a saber dónde queda su firma.
 */
export const AVISO_AUTORIZACION_EN_BITACORA = 'La autorización queda registrada en la bitácora y en el historial de la orden, con su usuario y su fecha.';

/** Los dos estados en los que una orden se considera terminada para la entrega (#77, §2.a). */
export const ESTADOS_TERMINADOS_DE_ORDEN = ['Finalizada', 'Facturada'];

/** Criterio 4 del #77: la advertencia de factura. Hoy la lista nunca la trae (la facturación es el #105). */
export const esPendienteDeFactura = (pendiente: { clave: string }): boolean => pendiente.clave === 'factura';
