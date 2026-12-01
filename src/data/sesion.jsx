/* Sesión de la persona conectada (solo con Supabase) y sus permisos. */
import { createContext, useContext } from 'react';
import { permisosDe } from '../lib/permisos.js';

export const SesionCtx = createContext(null);
/** { perfil, recargarPerfil } con Supabase; null en modo local. */
export const useSesion = () => useContext(SesionCtx);
/** { rol, esAdmin, puedeEditar, veFinanzas } — en modo local, acceso completo. */
export const usePermisos = () => permisosDe(useSesion()?.perfil?.rol);
