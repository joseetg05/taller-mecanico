import { Rol, Usuario } from '@/types';
import { pedir } from './cliente';

/**
 * La API valida las credenciales contra el hash bcrypt: la comparación no puede
 * hacerse del lado del cliente como en el mock.
 */
export const authApi = {
    login: (usuario: string, contrasenia: string) => pedir<{ usuario: Usuario; rol: Rol }>('/auth/login', { method: 'POST', body: JSON.stringify({ usuario, contrasenia }) })
};
