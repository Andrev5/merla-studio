/* Elige dónde se guardan los datos.
   Sin variables de entorno → localStorage (este dispositivo).
   Con VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY → Supabase (ver GUIA_SUPABASE_VERCEL.md).
   El cliente de Supabase solo se descarga si está configurado. */
import { adaptadorLocal } from './local.js';

export async function elegirAdaptador() {
  if (import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY) {
    const { crearAdaptadorSupabase } = await import('./supabase.js');
    return crearAdaptadorSupabase();
  }
  return adaptadorLocal;
}
