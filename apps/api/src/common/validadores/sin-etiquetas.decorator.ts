import { registerDecorator, ValidationOptions } from 'class-validator';

/**
 * Detecta una etiqueta de marcado: `<` , un `/` opcional, una letra, y el `>` que la
 * cierra. Es lo que hay que rechazar para el criterio 2 de la #39 (RNF-005).
 *
 * Busca **etiquetas y no caracteres**, y eso es deliberado (trampa 5 del tiquete): un
 * `<` suelto en una descripción no es un ataque. `"presupuestos < 50000"` y `"a<b"`
 * pasan; `<script>`, `</div>`, `<img src=x onerror=1>` y `<SCRIPT>` no.
 *
 * El `[a-zA-Z]` después del `<` es lo que hace la diferencia: sin él, cualquier signo de
 * menor que quedaría prohibido y el validador estorbaría en vez de proteger.
 */
const ETIQUETA = /<\/?[a-zA-Z][^>]*>/;

/** También se rechazan los comentarios y las declaraciones (`<!-- … -->`, `<!DOCTYPE …>`). */
const DECLARACION = /<![^>]*>/;

export const MENSAJE_SIN_ETIQUETAS = 'El texto no puede contener etiquetas HTML.';

/** Si el valor trae marcado. Exportada para poder probarla y reusarla sin el decorador. */
export function contieneEtiquetas(valor: unknown): boolean {
    if (typeof valor !== 'string') {
        return false;
    }

    return ETIQUETA.test(valor) || DECLARACION.test(valor);
}

/**
 * Rechaza el contenido con etiquetas ejecutables en un campo de texto (criterio 2 de la
 * #39, RNF-005).
 *
 * **Rechaza y no sanea**, que es lo que pide el criterio y también lo correcto: quitar
 * las etiquetas en silencio guardaría algo distinto de lo que el usuario escribió, sin
 * avisarle, y el usuario se enteraría recién al volver a abrir el registro.
 *
 * Es la segunda mitad de la defensa contra XSS, no la única. La primera ya estaba: React
 * escapa todo lo que interpola y no hay un solo `dangerouslySetInnerHTML` en el front,
 * así que un texto con etiquetas que ya estuviera guardado se muestra como texto y no se
 * ejecuta. Esto evita que entre; aquello evita que dañe si entró.
 *
 * Se aplica a los campos de **texto libre**, no a todos: `correo` ya lo cubre `@IsEmail`
 * y los identificadores son enteros.
 */
export function SinEtiquetas(opciones?: ValidationOptions) {
    return function (objetivo: object, propiedad: string): void {
        registerDecorator({
            name: 'sinEtiquetas',
            target: objetivo.constructor,
            propertyName: propiedad,
            options: { message: MENSAJE_SIN_ETIQUETAS, ...opciones },
            validator: {
                validate: (valor: unknown): boolean => !contieneEtiquetas(valor),
                defaultMessage: (): string => MENSAJE_SIN_ETIQUETAS
            }
        });
    };
}
