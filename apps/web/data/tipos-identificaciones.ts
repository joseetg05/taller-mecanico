import { TipoIdentificacion } from '@/types';

export const TIPOS_IDENTIFICACIONES_SEMILLA: TipoIdentificacion[] = [
    { id: 1, codigo: 'FIS', nombre: 'Física', activo: true },
    { id: 2, codigo: 'JUR', nombre: 'Jurídica', activo: true },
    { id: 3, codigo: 'DIMEX', nombre: 'DIMEX', activo: true },
    { id: 4, codigo: 'NITE', nombre: 'NITE', activo: true },
    { id: 5, codigo: 'PAS', nombre: 'Pasaporte', activo: true }
];

export const MENSAJE_NOMBRE_TIPO_REQUERIDO = 'Debe ingresar el nombre.';
export const MENSAJE_NOMBRE_TIPO_REPETIDO = 'Ya existe un registro con ese nombre.';
export const MENSAJE_TIPO_EN_USO = 'No se puede eliminar: el registro está asociado a información histórica.';
