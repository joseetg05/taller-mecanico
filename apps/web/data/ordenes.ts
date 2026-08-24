/**
 * Reglas y literales del módulo de órdenes de trabajo (#65 y #63).
 *
 * Las mismas reglas que `sql/procedimientos/ordenes.sql`: si el mock fuera más permisivo, la pantalla
 * parecería andar sin API y fallaría con ella.
 */

/** Criterio 5 del #65, literal exacto. */
export const MENSAJE_ALTA_EXITOSA = 'Orden de trabajo creada correctamente.';

/** Criterio 5 del #65, literal exacto. **Conservando los datos** del formulario. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo crear la orden, intente nuevamente.';

/** Criterio 3 del #65: vehículo y fecha estimada. */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

export const MENSAJE_ORDEN_INEXISTENTE = 'La orden de trabajo no existe.';
export const MENSAJE_VEHICULO_INVALIDO = 'El vehículo seleccionado no existe o está inactivo.';

/**
 * §2.a del #65 — **el hallazgo del tiquete, escrito donde la pantalla lo puede mostrar.**
 *
 * `OrdenesTrabajo.CotizacionID` es `NOT NULL`, así que el «Nueva orden» del requerimiento no es
 * representable hoy. El campo es opcional en todo el camino y la API lo exige **sólo porque la
 * columna lo exige**. Ver `docs/DUDAS-41-65.md`.
 */
export const MENSAJE_COTIZACION_REQUERIDA_POR_ESQUEMA =
    'Hoy toda orden de trabajo debe partir de una cotización: la columna OrdenesTrabajo.CotizacionID no admite nulos. Genere la cotización primero.';

/** El aviso que la pantalla muestra **antes** de que el usuario intente guardar sin cotización. */
export const AVISO_COTIZACION_OBLIGATORIA =
    'Toda orden debe partir de una cotización aprobada: así está definida la base de datos hoy. Elegí la cotización y sus líneas autorizadas se precargan.';

/** §2.f: los tres valores exactos del CHECK, con mayúscula inicial y sin acentos. */
export const PRIORIDADES = [
    { etiqueta: 'Baja', valor: 'Baja' },
    { etiqueta: 'Media', valor: 'Media' },
    { etiqueta: 'Alta', valor: 'Alta' }
];

export const MENSAJE_PRIORIDAD_INVALIDA = 'La prioridad debe ser Baja, Media o Alta.';

export const PRIORIDAD_POR_OMISION = 'Media';

/** El estado inicial del criterio 4. */
export const ESTADO_INICIAL = 'Registrada';


/* --- Aprobación (#66) --- */

/** Criterio 2 del #66, literal exacto. */
export const CONFIRMAR_APROBACION = '¿Desea aprobar esta orden de trabajo?';

/** Lo que la confirmación explica: aprobar habilita el trabajo y no se deshace desde la pantalla. */
export const DETALLE_APROBACION = 'La orden queda en estado Aprobada y el cambio se anota en su historial.';

export const MENSAJE_APROBADA = 'Orden de trabajo aprobada.';

/** Criterio 5 del #66, literal exacto. */
export const MENSAJE_APROBACION_FALLIDA = 'No se pudo aprobar la orden, intente nuevamente.';

/** Criterio 3 del #66, literal exacto. El mock lo usa; la API lo devuelve en un 409. */
export const MENSAJE_ESTADO_NO_APROBABLE = 'Solo se puede aprobar una orden pendiente de aprobación.';

/** §2.a del #66: `'Registrada'` está en la lista porque es donde el #65 deja las órdenes. */
export const ESTADOS_APROBABLES = ['Registrada', 'Pendiente de aprobación'];

export const ESTADO_APROBADA = 'Aprobada';

/** El botón se muestra sólo cuando el estado admite la aprobación (criterio 1, la mitad de pantalla). */
export const sePuedeAprobar = (estado: string | null): boolean =>
    ESTADOS_APROBABLES.some((nombre) => nombre.toLowerCase() === (estado ?? '').toLowerCase());

/* --- Mecánicos de la orden (#67) --- */

/** Criterio 5 del #67, literal exacto. */
export const MENSAJE_MECANICOS_ASIGNADOS = 'Mecánicos asignados correctamente.';

export const MENSAJE_ASIGNACION_FALLIDA = 'No se pudieron asignar los mecánicos, intente nuevamente.';

/** Criterio 2 del #67, literal exacto. §2.b: `EstadoLaboral` es `bit`, así que «suspendido» cae acá. */
export const MENSAJE_EMPLEADO_INACTIVO = 'No se puede asignar un empleado inactivo.';

/** Criterio 3 del #67, literal exacto —los signos de interrogación son parte del texto—. */
export const CONFIRMAR_RETIRO_CON_ACTIVIDAD = 'Este mecánico ya registró actividad. ¿Desea quitarlo de todos modos?';

/** Lo que la confirmación explica: la fila no se borra, se marca (§2.c). */
export const DETALLE_RETIRO_CON_ACTIVIDAD = 'Las horas trabajadas y su costo se conservan: la asignación queda marcada como retirada.';

export const CONFIRMAR_RETIRO = '¿Desea quitar este mecánico de la orden?';

export const MENSAJE_MECANICO_NO_ASIGNADO = 'El mecánico no está asignado a esta orden.';

export const MENSAJE_MECANICO_RETIRADO = 'Mecánico retirado de la orden.';
export const MENSAJE_RETIRO_FALLIDO = 'No se pudo quitar el mecánico, intente nuevamente.';

/** Criterio 4 del #67: los cuatro estados finales, **por nombre y no por id** (§2.d). */
export const ESTADOS_SIN_CAMBIO_DE_ASIGNACION = ['Finalizada', 'Facturada', 'Entregada', 'Cancelada'];

export const MENSAJE_ORDEN_NO_ASIGNABLE = 'No se pueden cambiar las asignaciones de una orden finalizada, facturada, entregada o cancelada.';

/**
 * §2.c: la marca de la asignación retirada. No es una asignación vigente, pero su costo es de la orden.
 *
 * `'Cancelada'`, no `'Retirado'`: desde la alineación con el esquema oficial del hosting (fase 2), el
 * estado de la actividad es una FK contra `EstadosActividadesOrdenesTrabajo`, y ese catálogo no tiene
 * un valor `'Retirado'` — se reusa `Cancelada`, que sí trae.
 */
export const ESTADO_ACTIVIDAD_RETIRADO = 'Cancelada';


export const sePuedenCambiarAsignaciones = (estado: string | null): boolean =>
    !ESTADOS_SIN_CAMBIO_DE_ASIGNACION.some((nombre) => nombre.toLowerCase() === (estado ?? '').toLowerCase());

/** Una asignación vigente: las retiradas se muestran aparte, no se ofrecen para quitar otra vez. */
export const esAsignacionVigente = (estadoActividad: string | null): boolean => (estadoActividad ?? '') !== ESTADO_ACTIVIDAD_RETIRADO;

/**
 * «Ya registró actividad» es más que horas: una actividad descrita o una fecha de inicio también son
 * trabajo hecho. La misma condición que `sp_EmpleadosXOrdenTrabajo_Quitar`, para que la pantalla
 * pregunte exactamente cuando la API va a exigir la confirmación.
 */
export const tieneActividad = (mecanico: { horasTrabajadas: number | null; fechaInicio: string | null; actividad: string | null }): boolean =>
    Number(mecanico.horasTrabajadas ?? 0) > 0 || Boolean(mecanico.fechaInicio) || Boolean(mecanico.actividad);

/* --- Líneas de la orden (#68) --- */

/** Criterio 5 del #68, literal exacto. */
export const MENSAJE_ORDEN_ACTUALIZADA = 'Orden actualizada correctamente.';

export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar la orden, intente nuevamente.';

/** Criterio 4 del #68, literal exacto. Es un aviso con autorización, no un rechazo definitivo. */
export const MENSAJE_EXISTENCIA_INSUFICIENTE = 'La cantidad supera la existencia disponible.';

/**
 * Lo que la pantalla dice cuando el aviso del criterio 4 se convierte en un 409: **el usuario no
 * puede «aceptar» por su cuenta**, hace falta el permiso `inventario/autorizar-negativo`. Decirlo
 * evita que reintente diez veces la misma cantidad.
 */
export const DETALLE_AUTORIZACION_REQUERIDA = 'Se necesita la autorización de un supervisor para trabajar por encima de la existencia.';

export const MENSAJE_ORDEN_NO_EDITABLE = 'No se pueden cambiar las líneas de una orden finalizada, facturada, entregada o cancelada.';

export const MENSAJE_CANTIDAD_INVALIDA = 'La cantidad debe ser mayor que cero.';

export const CONFIRMAR_QUITAR_LINEA = '¿Desea quitar esta línea de la orden?';

/**
 * §2.a del #68 — **el descuento del criterio 1 no se implementa por línea.**
 *
 * `ServiciosXOrdenesTrabajo` tiene exactamente `Cantidad` y `PrecioUnitario`: **no hay columna de
 * descuento**. Meterlo en el precio unitario haría que el historial del vehículo (#47) mintiera sobre
 * lo que costó el trabajo, así que el descuento se queda donde el esquema lo puso: en la cotización,
 * a nivel documento. La pantalla lo dice en vez de callarlo.
 */
export const AVISO_SIN_DESCUENTO_POR_LINEA =
    'El descuento se aplica en la cotización, a nivel del documento: la orden no guarda descuento por línea.';

/** §2.d del #68: agregar la línea **no descuenta**. El consumo es el #70. */
export const AVISO_NO_DESCUENTA_INVENTARIO = 'Agregar un repuesto reserva el trabajo, no descuenta la existencia: eso ocurre al consumirlo.';

/** Los cuatro estados terminales: en ellos las líneas no se tocan (#68). */
export const ESTADOS_SIN_EDICION_DE_LINEAS = ['Finalizada', 'Facturada', 'Entregada', 'Cancelada'];

export const sePuedeEditarLineas = (estado: string | null): boolean =>
    !ESTADOS_SIN_EDICION_DE_LINEAS.some((nombre) => nombre.toLowerCase() === (estado ?? '').toLowerCase());


export const MENSAJE_LINEA_INVALIDA = 'La línea indicada no pertenece a esta orden.';

/* --- Actividad y horas del empleado (#69) --- */

/** Criterio 4 del #69, literal exacto. */
export const MENSAJE_ACTIVIDAD_REGISTRADA = 'Actividad registrada correctamente.';

export const MENSAJE_ACTIVIDAD_FALLIDA = 'No se pudo registrar la actividad, intente nuevamente.';

/** Criterio 2 del #69, literal exacto. */
export const MENSAJE_FECHAS_INVERTIDAS = 'La fecha de finalización no puede ser anterior a la de inicio.';

/** Criterio 3 del #69, literal exacto. */
export const MENSAJE_HORAS_INVALIDAS = 'Las horas trabajadas deben ser mayores a cero.';

/** Espejo del literal del procedimiento: `'Finalizada'` sin fecha de fin bloquearía la entrega (#77). */
export const MENSAJE_FECHA_FIN_REQUERIDA = 'Para marcar la actividad como finalizada debe indicar la fecha de finalización.';

/** Criterio 5 del #69, literal exacto. **La regla la impone la API**; acá está para poder mostrarla. */
export const MENSAJE_NO_ASIGNADO = 'No está asignado a esta orden de trabajo.';

/**
 * §2.d del #69: `EstadoActividad` es `varchar(20)` sin CHECK ni catálogo, así que la lista la sostiene
 * el código. **La misma que en `mensajes.ts` de la API**, o el desplegable ofrecería un valor que el
 * procedimiento rechaza.
 */
export const ESTADOS_DE_ACTIVIDAD = [
    { etiqueta: 'Pendiente', valor: 'Pendiente' },
    { etiqueta: 'En proceso', valor: 'En proceso' },
    { etiqueta: 'Finalizada', valor: 'Finalizada' }
];

export const MENSAJE_ESTADO_ACTIVIDAD_INVALIDO = 'El estado de la actividad debe ser Pendiente, En proceso o Finalizada.';

/**
 * §2.a del #69, dicho donde el usuario lo pueda leer: **una actividad por mecánico y por orden**.
 *
 * La asignación y la actividad son la misma fila del esquema, así que volver a registrar **corrige** lo
 * anterior en vez de agregar una jornada nueva. Sin este aviso, alguien registraría dos veces
 * esperando que se sumen.
 */
/**
 * Lo que la pantalla explica del registro de horas.
 *
 * Desde el cambio del #69 las horas **se acumulan**: un mecánico tiene una fila por orden, así que
 * reemplazarlas borraba la jornada anterior en silencio. El detalle por día necesita la tabla que el
 * documento de dudas pide como petición de esquema 5.
 */
export const AVISO_UNA_ACTIVIDAD_POR_MECANICO = 'Cada mecánico tiene una actividad por orden: las horas que registre se suman a las que ya tiene.';

/** El aviso del campo de horas, con lo que la asignación ya lleva acumulado. */
export const avisoDeHorasAcumuladas = (horas: number | null): string =>
    Number(horas ?? 0) > 0 ? `Se suman a las ${horas} horas ya registradas.` : 'Es la primera jornada registrada de este mecánico.';

/**
 * **No hay costo de hora de referencia en `Empleados`** —medido: la tabla no tiene esa columna—, así
 * que el costo se escribe a mano cada vez. Si el negocio lo quiere precargado, es una columna nueva.
 */
export const AVISO_COSTO_HORA_MANUAL = 'El costo de la hora se escribe a mano: el catálogo de empleados no guarda una tarifa de referencia.';

export const SIN_ACTIVIDAD = 'Sin actividad registrada.';
export const SIN_MECANICOS = 'Sin mecánicos asignados.';

/** El costo de mano de obra de una asignación, con la misma cuenta que la base. */
export const costoDeManoObra = (mecanico: { horasTrabajadas: number | null; costoHora: number | null }): number =>
    Number(mecanico.horasTrabajadas ?? 0) * Number(mecanico.costoHora ?? 0);

/**
 * El total del criterio 4 del #69, con **la misma fórmula que la API, el #43 y el #47**: servicios +
 * repuestos + mano de obra, y `null` cuando no hay nada que sumar.
 *
 * Si el mock sumara distinto, la misma orden mostraría dos números según haya API o no.
 */
export function totalDeOrden(
    servicios: { cantidad: number | null; precioUnitario: number | null }[],
    repuestos: { cantidad: number | null; precioUnitario: number | null }[],
    mecanicos: { horasTrabajadas: number | null; costoHora: number | null }[]
): number | null {
    const conManoObra = mecanicos.filter((item) => costoDeManoObra(item) > 0);

    if (servicios.length === 0 && repuestos.length === 0 && conManoObra.length === 0) {
        return null;
    }

    const sumarLineas = (lineas: { cantidad: number | null; precioUnitario: number | null }[]) =>
        lineas.reduce((total, linea) => total + Number(linea.cantidad ?? 0) * Number(linea.precioUnitario ?? 0), 0);

    return sumarLineas(servicios) + sumarLineas(repuestos) + mecanicos.reduce((total, item) => total + costoDeManoObra(item), 0);
}

/* --- Consumo de repuestos (#70) --- */

/** Criterio 4 del #70, literal exacto. */
export const MENSAJE_CONSUMO_REGISTRADO = 'Repuestos consumidos correctamente.';

export const MENSAJE_CONSUMO_FALLIDO = 'No se pudo registrar el consumo, intente nuevamente.';


/** Lo que la pantalla explica cuando el criterio 2 rechaza: la autorización **es un permiso**. */
export const DETALLE_AUTORIZACION_INVENTARIO = 'Se necesita autorización expresa para consumir por encima de la existencia disponible.';

export const CONFIRMAR_CONSUMO = '¿Desea consumir los repuestos de esta orden y descontarlos del inventario?';

/** Se dice **antes** de confirmar, porque el descuento no se deshace desde la pantalla. */
export const DETALLE_CONSUMO = 'El descuento queda registrado como movimiento de inventario y no se revierte desde esta pantalla.';

export const MENSAJE_SIN_PENDIENTES_DE_CONSUMO = 'No hay repuestos pendientes de consumir en esta orden.';

/**
 * §2.d del #70 — **la alerta del criterio 5 se muestra pero no se persiste.**
 *
 * No hay tabla de alertas: `Notificaciones` está vacía y es del #118/#119, y la alerta de existencia
 * mínima es el #91. La señal viaja en la respuesta de la API y la pantalla la muestra acá; el día que
 * el #91 exista, el dato que necesita ya está saliendo.
 */
export const AVISO_BAJO_MINIMO = 'quedó en o por debajo de su existencia mínima';

export const MENSAJE_BAJO_MINIMO = 'Hay productos en o por debajo de su existencia mínima.';

export const ETIQUETA_CONSUMIDO = 'Consumido';

/** El desplegable de bodega del consumo (#70, decisión de la ronda de dudas). */
export const ETIQUETA_BODEGA_DE_SALIDA = 'Bodega de la que sale el material';

export const AVISO_BODEGA_DE_SALIDA = 'Sin elegir, cada repuesto sale de su bodega por omisión.';

/** Las líneas que todavía no se descontaron: es lo que el botón va a consumir. */
export const pendientesDeConsumo = <T extends { consumido: boolean }>(repuestos: T[]): T[] => repuestos.filter((linea) => !linea.consumido);

/**
 * Los diez estados del criterio 1 del #71, **por nombre**.
 *
 * Sin ids a propósito: la base los tiene en 1002 en adelante y los da
 * `GET /ordenes/catalogos/estados`. La lista numerada 1..10 que había acá es el defecto §11.5 de la
 * guía —el filtro consultaba estados que no existen y devolvía la lista vacía sin error—, y el #71 la
 * reemplazó por esta.
 */
export const ESTADOS_DE_ORDEN = [
    'Registrada',
    'Pendiente de aprobación',
    'Aprobada',
    'En proceso',
    'En espera de repuestos',
    'Suspendida',
    'Finalizada',
    'Facturada',
    'Entregada',
    'Cancelada'
];

/**
 * La máquina de transiciones del #71, **espejo de `sp_OrdenesTrabajo_ValidarTransicion`**.
 *
 * Sirve para decidir **qué botones se muestran**; la regla la impone el procedimiento. Si esta tabla se
 * desincroniza, la pantalla ofrece un botón que la API rechaza —o esconde uno que sí se puede—, y las
 * dos cosas son confusas. Cuando cambie una, cambian las dos.
 *
 * `'Cancelada'` sale de todo lo que no es terminal, así que se agrega aparte.
 * `'Aprobada'` y `'Entregada'` **no están en ningún destino**: tienen su propia acción (#66 y #76).
 */
export const TRANSICIONES_DE_ORDEN: Record<string, string[]> = {
    Registrada: ['Pendiente de aprobación'],
    'Pendiente de aprobación': ['En proceso'],
    Aprobada: ['En proceso', 'Suspendida'],
    'En proceso': ['En espera de repuestos', 'Suspendida', 'Finalizada'],
    'En espera de repuestos': ['En proceso', 'Suspendida'],
    Suspendida: ['En proceso'],
    Finalizada: ['Facturada'],
    Facturada: ['Finalizada'],
    Entregada: [],
    Cancelada: []
};

/**
 * Los estados **para el mock**, con id.
 *
 * Los identificadores son **sintéticos y sólo del mock**: nunca viajan a la API, porque cuando hay API
 * el catálogo se pide con `listarEstados()`. Se marcan con un rango alto para que, si alguno se
 * escapara a una petición, el fallo sea evidente en vez de silencioso — que es exactamente lo que pasó
 * con la lista numerada 1..6 (§11.5 de la guía).
 */
export const ESTADOS_DE_ORDEN_MOCK = ESTADOS_DE_ORDEN.map((nombre, indice) => ({
    estadoOrdenId: 9000 + indice,
    nombre,
    activo: true
}));

/** Los dos estados terminales: de ahí no se sale, ni con «Cancelar». */
export const ESTADOS_TERMINALES_DE_ORDEN = ['Entregada', 'Cancelada'];

/** Los destinos posibles desde un estado, ya con `'Cancelada'` donde corresponde. */
export function destinosDesde(estado: string | null): string[] {
    const actual = ESTADOS_DE_ORDEN.find((nombre) => nombre.toLowerCase() === (estado ?? '').toLowerCase());

    if (!actual || ESTADOS_TERMINALES_DE_ORDEN.includes(actual)) {
        return [];
    }

    return [...(TRANSICIONES_DE_ORDEN[actual] ?? []), 'Cancelada'];
}

/* --- Cambio de estado e historial (#71) --- */

/** Criterio 5 del #71, literal exacto. */
export const MENSAJE_CAMBIO_ESTADO_FALLIDO = 'No se pudo cambiar el estado de la orden, intente nuevamente.';

export const MENSAJE_ESTADO_CAMBIADO = 'Estado de la orden actualizado.';

/** Criterio 2 del #71: obligatoria por criterio, no por columna. El tope real es **300**. */
export const MENSAJE_OBSERVACION_REQUERIDA = 'Debe indicar una observación para el cambio de estado.';
export const LARGO_OBSERVACION_ESTADO = 300;

export const MENSAJE_ESTADO_INEXISTENTE = 'El estado indicado no existe o está inactivo.';
export const MENSAJE_TRANSICION_INVALIDA = 'La orden no puede pasar a ese estado desde el actual.';

export const CONFIRMAR_CAMBIO_DE_ESTADO = '¿Desea cambiar el estado de esta orden?';

/**
 * §2.e del #71, dicho en la pantalla: los dos destinos que **no** salen por acá.
 *
 * Si el desplegable los ofreciera, el usuario recibiría un 409 sin entender por qué existe el botón.
 */
export const AVISO_ESTADOS_CON_ACCION_PROPIA = 'Aprobar y registrar la entrega tienen su propia acción: no se cambian desde acá.';

export const SIN_CAMBIOS_DE_ESTADO = 'Sin cambios de estado registrados.';
export const MENSAJE_HISTORIAL_FALLIDO = 'No se pudo cargar el historial de la orden.';

/* --- Lista, filtros y marca de atrasada (#72) --- */

/** Criterio 5 del #72, literal exacto. */
export const MENSAJE_CARGA_ORDENES_FALLIDA = 'No se pudieron cargar las órdenes, intente nuevamente.';

/**
 * Criterio 3 del #72. **La bandera la calcula la API** —`estaAtrasada`—; acá está el texto.
 *
 * Se muestra con **tag además de color**: el color solo no es accesible, que es lo que el #64 arregló
 * en su lista.
 */
export const ETIQUETA_ATRASADA = 'Atrasada';
export const LEYENDA_ATRASADA = 'Atrasada: pasó su fecha estimada de entrega y el trabajo no está cerrado.';

/** Criterio 4 del #72: el atajo del Mecánico. */
export const ETIQUETA_MIS_ORDENES = 'Mis órdenes';

/**
 * §2.d del #72: el atajo **no se ofrece** cuando el usuario no tiene empleado vinculado, y eso **no es
 * un error**. `Usuarios.EmpleadoID` existe pero no es único, así que puede haber sesiones sin empleado.
 */
export const AVISO_SIN_EMPLEADO_VINCULADO = 'Su usuario no está vinculado a un empleado, así que no hay órdenes propias que filtrar.';

export const SIN_MECANICOS_ASIGNADOS = 'Sin asignar';

export const MENSAJE_SIN_ORDENES = 'Todavía no hay órdenes de trabajo registradas.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron órdenes con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar las órdenes, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer la lista de órdenes.';
export const MENSAJE_SIN_COTIZACIONES_APROBADAS = 'No hay cotizaciones aprobadas pendientes de convertir en orden.';

export const SIN_SERVICIOS = 'Sin mano de obra en la orden.';
export const SIN_REPUESTOS = 'Sin repuestos en la orden.';
export const SIN_HISTORIAL = 'Sin movimientos de estado.';

export const severidadDeEstado = (estado: string | null): 'success' | 'info' | 'warning' | 'danger' | null => {
    switch ((estado ?? '').toLowerCase()) {
        case 'entregada':
        case 'finalizada':
        case 'aprobada':
        case 'facturada':
            return 'success';
        case 'en proceso':
            return 'info';
        case 'registrada':
        case 'en espera de repuestos':
        case 'pendiente de aprobación':
        case 'suspendida':
            return 'warning';
        case 'cancelada':
            return 'danger';
        default:
            return null;
    }
};

export const severidadDePrioridad = (prioridad: string): 'success' | 'warning' | 'danger' | null => {
    switch ((prioridad ?? '').toLowerCase()) {
        case 'alta':
            return 'danger';
        case 'media':
            return 'warning';
        case 'baja':
            return 'success';
        default:
            return null;
    }
};

/** El consecutivo `ORD-<año>-<4 dígitos>`, con el mismo formato que el procedimiento. */
export function siguienteCodigo(codigos: string[], anio = new Date().getFullYear()): string {
    const prefijo = `ORD-${anio}-`;
    const maximo = codigos
        .filter((codigo) => codigo.startsWith(prefijo))
        .map((codigo) => Number(codigo.slice(prefijo.length)))
        .filter((numero) => Number.isFinite(numero))
        .reduce((mayor, numero) => Math.max(mayor, numero), 0);

    return `${prefijo}${String(maximo + 1).padStart(4, '0')}`;
}

/**
 * El mapeo de una línea de cotización a una línea de orden (decisión T3, y lo que el #63 usa).
 *
 * `ServiciosXCotizaciones` guarda `HorasManoObra` y `CostoManoObra` **total**;
 * `ServiciosXOrdenesTrabajo` guarda `Cantidad` y `PrecioUnitario`. No hay correspondencia 1 a 1, así
 * que: **cantidad ← horas**, y **precio unitario ← costo / horas**.
 *
 * Con horas nulas o en cero la división no existe: entonces la línea va con **cantidad 1 y el costo
 * completo como precio unitario**, que conserva el importe. Perder el importe sería peor que perder
 * el detalle de las horas.
 */
export function lineaDeServicioParaOrden(horasManoObra: number | null, costoManoObra: number | null): { cantidad: number; precioUnitario: number } {
    const horas = Number(horasManoObra) || 0;
    const costo = Number(costoManoObra) || 0;

    if (horas <= 0) {
        return { cantidad: 1, precioUnitario: costo };
    }

    return { cantidad: horas, precioUnitario: Math.round((costo / horas) * 100) / 100 };
}
