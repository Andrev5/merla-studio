/* Reglas de usuarios compartidas (sin dependencias, para no cargar Supabase en modo local).
   Deben coincidir con supabase/esquema.sql y supabase/functions/merla-usuarios. */
export const USUARIO_VALIDO = /^[A-Za-z0-9._-]{3,30}$/;
export const DOMINIO_USUARIOS = import.meta.env?.VITE_DOMINIO_USUARIOS || 'usuarios.merla-studio.app';
/** Supabase Auth necesita un correo: cada usuario tiene uno interno que nunca recibe mensajes. */
export const correoDeUsuario = (usuario) => `${String(usuario).trim().toLowerCase()}@${DOMINIO_USUARIOS}`;
