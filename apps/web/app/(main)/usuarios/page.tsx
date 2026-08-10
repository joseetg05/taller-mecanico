'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Rol, Usuario } from '@/types';
import { ErrorDeNegocio, rolesService, usuariosService } from '../../../services';

const UsuariosPage = () => {
    const [usuarios, setUsuarios] = useState<Usuario[]>([]);
    const [roles, setRoles] = useState<Rol[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const toast = useRef<Toast>(null);
    const router = useRouter();

    const cargar = async () => {
        setCargando(true);

        try {
            const [listaUsuarios, listaRoles] = await Promise.all([usuariosService.listar(), rolesService.listar()]);
            setUsuarios(listaUsuarios);
            setRoles(listaRoles);
        } catch (error) {
            mostrarError(error);
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const mostrarError = (error: unknown) => {
        const detalle = error instanceof ErrorDeNegocio ? error.message : 'Ocurrió un error inesperado.';
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalle, life: 4000 });
    };

    const nombreDelRol = (rolId: number) => roles.find((rol) => rol.id === rolId)?.nombre ?? 'Sin rol';

    const cambiarEstado = async (usuario: Usuario) => {
        try {
            const actualizado = await usuariosService.cambiarEstado(usuario.id, !usuario.activo);
            setUsuarios((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));
            toast.current?.show({
                severity: 'success',
                summary: actualizado.activo ? 'Usuario activado' : 'Usuario desactivado',
                detail: actualizado.usuario,
                life: 3000
            });
        } catch (error) {
            mostrarError(error);
        }
    };

    const confirmarEliminar = (usuario: Usuario) => {
        confirmDialog({
            message: `¿Eliminar al usuario "${usuario.usuario}"? Esta acción no se puede deshacer.`,
            header: 'Confirmar eliminación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await usuariosService.eliminar(usuario.id);
                    setUsuarios((previos) => previos.filter((item) => item.id !== usuario.id));
                    toast.current?.show({ severity: 'success', summary: 'Usuario eliminado', detail: usuario.usuario, life: 3000 });
                } catch (error) {
                    mostrarError(error);
                }
            }
        });
    };

    const columnaEstado = (usuario: Usuario) => <Tag value={usuario.activo ? 'Activo' : 'Inactivo'} severity={usuario.activo ? 'success' : 'danger'} />;

    const columnaAcciones = (usuario: Usuario) => (
        <div className="flex gap-2 justify-content-end">
            <Button icon="pi pi-pencil" rounded text tooltip="Editar" tooltipOptions={{ position: 'top' }} onClick={() => router.push(`/usuarios/registrar?id=${usuario.id}`)} />
            <Button
                icon={usuario.activo ? 'pi pi-ban' : 'pi pi-check'}
                rounded
                text
                severity={usuario.activo ? 'warning' : 'success'}
                tooltip={usuario.activo ? 'Desactivar' : 'Activar'}
                tooltipOptions={{ position: 'top' }}
                onClick={() => cambiarEstado(usuario)}
            />
            <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" tooltipOptions={{ position: 'top' }} onClick={() => confirmarEliminar(usuario)} />
        </div>
    );

    const encabezado = (
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
            <h5 className="m-0">Usuarios</h5>
            <div className="flex gap-2">
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." />
                </span>
                <Button label="Nuevo" icon="pi pi-plus" onClick={() => router.push('/usuarios/registrar')} />
            </div>
        </div>
    );

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />

                    <DataTable
                        value={usuarios}
                        loading={cargando}
                        dataKey="id"
                        header={encabezado}
                        globalFilter={filtro}
                        globalFilterFields={['usuario', 'nombre', 'correo']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage="No hay usuarios cargados."
                        responsiveLayout="scroll"
                    >
                        <Column field="usuario" header="Usuario" sortable />
                        <Column field="nombre" header="Nombre" sortable />
                        <Column field="correo" header="Correo" sortable />
                        <Column header="Rol" sortable sortField="rolId" body={(usuario: Usuario) => nombreDelRol(usuario.rolId)} />
                        <Column header="Estado" sortable sortField="activo" body={columnaEstado} style={{ width: '8rem' }} />
                        <Column body={columnaAcciones} style={{ width: '10rem' }} />
                    </DataTable>
                </div>
            </div>
        </div>
    );
};

export default UsuariosPage;
