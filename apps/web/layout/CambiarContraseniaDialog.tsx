'use client';

import React, { useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { Password } from 'primereact/password';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { LARGO_MINIMO_CONTRASENIA, MENSAJE_CAMBIO_EXITOSO, MENSAJE_CAMBIO_FALLIDO, MENSAJE_CONTRASENIAS_DISTINTAS, MENSAJE_LARGO_MINIMO_CONTRASENIA } from '../data/contrasenia';
import { ErrorDeNegocio, ErrorHttp, usuariosService } from '../services';
import { useSesion } from './context/sesioncontext';

interface Props {
    visible: boolean;
    onHide: () => void;
    /**
     * Modo del criterio 3 de la #29: el usuario entró con una contraseña temporal y
     * tiene que definir la nueva antes de llegar a cualquier pantalla.
     *
     * Sin 'Cancelar' y sin cerrar con la X ni con Escape — no hay a dónde ir hasta
     * cambiarla—, pero **siempre** con 'Cerrar sesión': dejar a alguien encerrado en un
     * diálogo es peor que el problema que esto resuelve (trampa 5).
     */
    obligatorio?: boolean;
}

/**
 * Qué mostrar cuando el cambio falla.
 *
 * Sólo los mensajes que la API redacta para el usuario se muestran tal cual: la
 * contraseña actual incorrecta (400) y el largo mínimo del DTO. Cualquier otra cosa
 * —un 5xx, una caída de red— es el mensaje del criterio 5, no el texto interno del
 * servidor: `'Internal server error'` en un toast no le dice nada a nadie.
 *
 * El modo mock lanza `ErrorDeNegocio` sin código HTTP y sus mensajes son los mismos que
 * los de la API, así que se muestran igual.
 */
function detalleDelFallo(excepcion: unknown): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : MENSAJE_CAMBIO_FALLIDO;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : MENSAJE_CAMBIO_FALLIDO;
}

type Campo = 'contraseniaActual' | 'contraseniaNueva' | 'confirmacion';

const VACIO: Record<Campo, string> = { contraseniaActual: '', contraseniaNueva: '', confirmacion: '' };

/**
 * Cambio de la contraseña propia (issue #28, SEG-03, RF-003). Se abre desde el menú
 * del usuario en la barra superior.
 *
 * Criterio 3: la confirmación y el largo mínimo se resuelven acá, sin llamar a la API.
 * La contraseña actual la valida el servidor con bcrypt (criterio 2) — el front no
 * tiene con qué compararla.
 *
 * Criterio 5: cuando falla, el diálogo **no se cierra**; sólo se limpian los tres
 * campos de contraseña, que es lo único que hay para conservar.
 */
export function CambiarContraseniaDialog({ visible, onHide, obligatorio = false }: Props) {
    const { usuario, refrescar, salir } = useSesion();
    const [formulario, setFormulario] = useState(VACIO);
    const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
    const [guardando, setGuardando] = useState(false);
    const toast = useRef<Toast>(null);

    const cambiar = (campo: Campo, valor: string) => {
        setFormulario((anterior) => ({ ...anterior, [campo]: valor }));
        setErrores((anteriores) => ({ ...anteriores, [campo]: undefined }));
    };

    const limpiarContrasenias = () => setFormulario(VACIO);

    const cerrar = () => {
        // En modo obligatorio no hay salida por acá: la única forma de cerrar el
        // diálogo es cambiar la contraseña, o cerrar sesión.
        if (obligatorio) {
            return;
        }

        limpiarContrasenias();
        setErrores({});
        onHide();
    };

    /** Criterio 3, del lado del formulario. La API vuelve a validar el largo. */
    const validar = (): boolean => {
        const nuevos: Partial<Record<Campo, string>> = {};

        if (!formulario.contraseniaActual) {
            nuevos.contraseniaActual = 'Ingresá tu contraseña actual.';
        }

        if (formulario.contraseniaNueva.length < LARGO_MINIMO_CONTRASENIA) {
            nuevos.contraseniaNueva = MENSAJE_LARGO_MINIMO_CONTRASENIA;
        } else if (formulario.contraseniaNueva !== formulario.confirmacion) {
            nuevos.confirmacion = MENSAJE_CONTRASENIAS_DISTINTAS;
        }

        setErrores(nuevos);

        return Object.keys(nuevos).length === 0;
    };

    const guardar = async () => {
        if (!usuario || !validar()) {
            return;
        }

        setGuardando(true);

        try {
            await usuariosService.cambiarContraseniaPropia(usuario.id, formulario.contraseniaActual, formulario.contraseniaNueva);

            toast.current?.show({ severity: 'success', summary: 'Contraseña actualizada', detail: MENSAJE_CAMBIO_EXITOSO, life: 3000 });

            if (obligatorio) {
                // Relee la sesión: recién cuando el servidor deja de pedir el cambio se
                // muestra la pantalla que corresponde (#29, criterio 3).
                limpiarContrasenias();
                setErrores({});
                await refrescar();

                return;
            }

            cerrar();
        } catch (excepcion) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(excepcion), life: 4000 });
            limpiarContrasenias();
        } finally {
            setGuardando(false);
        }
    };

    const claseCampo = (campo: Campo) => classNames('w-full', { 'p-invalid': errores[campo] });
    const mensaje = (campo: Campo) => errores[campo] && <small className="p-error">{errores[campo]}</small>;

    const pie = obligatorio ? (
        <>
            <Button label="Cerrar sesión" icon="pi pi-sign-out" severity="secondary" outlined onClick={() => void salir()} disabled={guardando} />
            <Button label="Guardar" icon="pi pi-check" onClick={() => void guardar()} loading={guardando} />
        </>
    ) : (
        <>
            <Button label="Cancelar" severity="secondary" outlined onClick={cerrar} disabled={guardando} />
            <Button label="Guardar" icon="pi pi-check" onClick={() => void guardar()} loading={guardando} />
        </>
    );

    return (
        <>
            <Toast ref={toast} />
            <Dialog
                visible={visible}
                onHide={cerrar}
                header={obligatorio ? 'Definí tu contraseña nueva' : 'Cambiar contraseña'}
                footer={pie}
                modal
                style={{ width: '28rem' }}
                breakpoints={{ '640px': '95vw' }}
                draggable={false}
                closable={!obligatorio}
                closeOnEscape={!obligatorio}
            >
                <div className="p-fluid formgrid grid">
                    {obligatorio && (
                        <div className="col-12">
                            <p className="mt-0 text-600">Un administrador restableció tu contraseña. Definí una nueva para poder seguir usando el sistema; la actual es la contraseña temporal que te entregaron.</p>
                        </div>
                    )}
                    <div className="field col-12">
                        <label htmlFor="contraseniaActual">Contraseña actual *</label>
                        <Password
                            inputId="contraseniaActual"
                            value={formulario.contraseniaActual}
                            onChange={(e) => cambiar('contraseniaActual', e.target.value)}
                            toggleMask
                            feedback={false}
                            className={claseCampo('contraseniaActual')}
                            inputClassName="w-full"
                        />
                        {mensaje('contraseniaActual')}
                    </div>

                    <div className="field col-12">
                        <label htmlFor="contraseniaNueva">Contraseña nueva *</label>
                        <Password
                            inputId="contraseniaNueva"
                            value={formulario.contraseniaNueva}
                            onChange={(e) => cambiar('contraseniaNueva', e.target.value)}
                            toggleMask
                            feedback={false}
                            className={claseCampo('contraseniaNueva')}
                            inputClassName="w-full"
                            placeholder={`Al menos ${LARGO_MINIMO_CONTRASENIA} caracteres`}
                        />
                        {mensaje('contraseniaNueva')}
                    </div>

                    <div className="field col-12">
                        <label htmlFor="confirmacion">Confirmar contraseña nueva *</label>
                        <Password
                            inputId="confirmacion"
                            value={formulario.confirmacion}
                            onChange={(e) => cambiar('confirmacion', e.target.value)}
                            toggleMask
                            feedback={false}
                            className={claseCampo('confirmacion')}
                            inputClassName="w-full"
                        />
                        {mensaje('confirmacion')}
                    </div>
                </div>
            </Dialog>
        </>
    );
}

export default CambiarContraseniaDialog;
