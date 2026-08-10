'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from 'primereact/button';
import { Dropdown } from 'primereact/dropdown';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { Password } from 'primereact/password';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { Rol, UsuarioNuevo } from '@/types';
import { ErrorDeNegocio, rolesService, usuariosService } from '../../../../services';

type Formulario = UsuarioNuevo;
type Errores = Partial<Record<keyof Formulario, string>>;

const FORMULARIO_VACIO: Formulario = {
    usuario: '',
    nombre: '',
    correo: '',
    contrasenia: '',
    rolId: 0,
    activo: true
};

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const RegistrarUsuario = () => {
    const router = useRouter();
    const parametros = useSearchParams();
    const idCrudo = parametros.get('id');
    const id = idCrudo ? Number(idCrudo) : null;
    const esEdicion = id !== null && !Number.isNaN(id);

    const [formulario, setFormulario] = useState<Formulario>(FORMULARIO_VACIO);
    const [errores, setErrores] = useState<Errores>({});
    const [roles, setRoles] = useState<Rol[]>([]);
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const toast = useRef<Toast>(null);

    useEffect(() => {
        const cargar = async () => {
            try {
                const listaRoles = await rolesService.listar();
                setRoles(listaRoles);

                if (!esEdicion) {
                    // En alta se preselecciona el primer rol activo para no dejar el campo en cero.
                    setFormulario({ ...FORMULARIO_VACIO, rolId: listaRoles.find((rol) => rol.activo)?.id ?? 0 });
                    return;
                }

                const usuario = await usuariosService.obtener(id as number);

                if (!usuario) {
                    toast.current?.show({ severity: 'warn', summary: 'No encontrado', detail: 'El usuario no existe.', life: 3000 });
                    router.replace('/usuarios');
                    return;
                }

                // La contraseña nunca se precarga: vacía significa "no cambiar".
                setFormulario({ ...usuario, contrasenia: '' });
            } catch (error) {
                mostrarError(error);
            } finally {
                setCargando(false);
            }
        };

        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [idCrudo]);

    const mostrarError = (error: unknown) => {
        const detalle = error instanceof ErrorDeNegocio ? error.message : 'Ocurrió un error inesperado.';
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalle, life: 4000 });
    };

    const cambiar = <C extends keyof Formulario>(campo: C, valor: Formulario[C]) => {
        setFormulario((previo) => ({ ...previo, [campo]: valor }));
        setErrores((previos) => ({ ...previos, [campo]: undefined }));
    };

    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!formulario.usuario.trim()) {
            nuevos.usuario = 'El usuario es obligatorio.';
        }

        if (!formulario.nombre.trim()) {
            nuevos.nombre = 'El nombre es obligatorio.';
        }

        if (!formulario.correo.trim()) {
            nuevos.correo = 'El correo es obligatorio.';
        } else if (!FORMATO_CORREO.test(formulario.correo.trim())) {
            nuevos.correo = 'El correo no tiene un formato válido.';
        }

        // En edición se permite dejarla vacía para conservar la actual.
        if (!esEdicion && !formulario.contrasenia) {
            nuevos.contrasenia = 'La contraseña es obligatoria.';
        } else if (formulario.contrasenia && formulario.contrasenia.length < 6) {
            nuevos.contrasenia = 'La contraseña debe tener al menos 6 caracteres.';
        }

        if (!formulario.rolId) {
            nuevos.rolId = 'Seleccioná un rol.';
        }

        setErrores(nuevos);

        return Object.keys(nuevos).length === 0;
    };

    const guardar = async () => {
        if (!validar()) {
            return;
        }

        setGuardando(true);

        try {
            const datos: Formulario = {
                ...formulario,
                usuario: formulario.usuario.trim(),
                nombre: formulario.nombre.trim(),
                correo: formulario.correo.trim()
            };

            if (esEdicion) {
                const cambios: Partial<Formulario> = { ...datos };

                if (!cambios.contrasenia) {
                    delete cambios.contrasenia;
                }

                await usuariosService.actualizar(id as number, cambios);
            } else {
                await usuariosService.crear(datos);
            }

            // El toast vive en esta pantalla, así que se avisa antes de navegar.
            toast.current?.show({
                severity: 'success',
                summary: esEdicion ? 'Usuario actualizado' : 'Usuario creado',
                detail: datos.usuario,
                life: 2000
            });

            setTimeout(() => router.push('/usuarios'), 700);
        } catch (error) {
            mostrarError(error);
        } finally {
            setGuardando(false);
        }
    };

    const claseCampo = (campo: keyof Formulario) => classNames('w-full', { 'p-invalid': errores[campo] });
    const mensaje = (campo: keyof Formulario) => errores[campo] && <small className="p-error block mt-1">{errores[campo]}</small>;

    if (cargando) {
        return (
            <div className="card flex justify-content-center py-8">
                <ProgressSpinner style={{ width: '3rem', height: '3rem' }} />
            </div>
        );
    }

    return (
        <div className="grid">
            <div className="col-12 lg:col-8 xl:col-6">
                <div className="card">
                    <Toast ref={toast} />

                    <h5>{esEdicion ? 'Editar usuario' : 'Nuevo usuario'}</h5>

                    <div className="formgrid grid">
                        <div className="field col-12 md:col-6">
                            <label htmlFor="usuario">Usuario *</label>
                            <InputText id="usuario" value={formulario.usuario} onChange={(e) => cambiar('usuario', e.target.value)} className={claseCampo('usuario')} autoFocus />
                            {mensaje('usuario')}
                        </div>

                        <div className="field col-12 md:col-6">
                            <label htmlFor="nombre">Nombre *</label>
                            <InputText id="nombre" value={formulario.nombre} onChange={(e) => cambiar('nombre', e.target.value)} className={claseCampo('nombre')} />
                            {mensaje('nombre')}
                        </div>

                        <div className="field col-12">
                            <label htmlFor="correo">Correo *</label>
                            <InputText id="correo" value={formulario.correo} onChange={(e) => cambiar('correo', e.target.value)} className={claseCampo('correo')} />
                            {mensaje('correo')}
                        </div>

                        <div className="field col-12 md:col-6">
                            <label htmlFor="contrasenia">Contraseña {esEdicion ? '' : '*'}</label>
                            <Password
                                inputId="contrasenia"
                                value={formulario.contrasenia}
                                onChange={(e) => cambiar('contrasenia', e.target.value)}
                                toggleMask
                                feedback={false}
                                className={claseCampo('contrasenia')}
                                inputClassName="w-full"
                                placeholder={esEdicion ? 'Dejar vacío para no cambiarla' : ''}
                            />
                            {mensaje('contrasenia')}
                        </div>

                        <div className="field col-12 md:col-6">
                            <label htmlFor="rol">Rol *</label>
                            <Dropdown
                                inputId="rol"
                                value={formulario.rolId}
                                options={roles}
                                optionLabel="nombre"
                                optionValue="id"
                                onChange={(e) => cambiar('rolId', e.value)}
                                placeholder="Seleccioná un rol"
                                className={claseCampo('rolId')}
                            />
                            {mensaje('rolId')}
                        </div>

                        <div className="field col-12">
                            <label htmlFor="activo" className="block">
                                Estado
                            </label>
                            <div className="flex align-items-center gap-2">
                                <InputSwitch inputId="activo" checked={formulario.activo} onChange={(e) => cambiar('activo', e.value as boolean)} />
                                <span>{formulario.activo ? 'Activo' : 'Inactivo'}</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-content-end gap-2 mt-3">
                        <Button label="Cancelar" severity="secondary" outlined onClick={() => router.push('/usuarios')} disabled={guardando} />
                        <Button label="Guardar" icon="pi pi-check" onClick={guardar} loading={guardando} />
                    </div>
                </div>
            </div>
        </div>
    );
};

/** `useSearchParams` obliga a un límite de Suspense para que el build no falle. */
const RegistrarUsuarioPage = () => (
    <Suspense fallback={null}>
        <RegistrarUsuario />
    </Suspense>
);

export default RegistrarUsuarioPage;
