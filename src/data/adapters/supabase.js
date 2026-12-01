/* =========================================================
   Adaptador Supabase (usuarios privados con contraseña)
   ---------------------------------------------------------
   Tabla única `merla_registros` (coleccion, id, datos jsonb).
   Solo los usuarios activos de `merla_usuarios` pueden leer/escribir
   (Row Level Security). Ver supabase/esquema.sql y la guía.
   Guarda únicamente los registros que cambiaron (diff).
   Cada persona entra con USUARIO + contraseña; Supabase Auth
   necesita un correo, así que se usa uno interno:
   <usuario>@usuarios.merla-studio.app (no recibe correos).
   ========================================================= */
import { createClient } from '@supabase/supabase-js';
import { USUARIO_VALIDO, correoDeUsuario } from '../../lib/usuarios.js';

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const DOCS = ['ajustes', 'proyeccion', 'simulador', 'meta'];
const COLS = ['ingredientes', 'compras', 'recetas', 'lab', 'producciones', 'colecciones', 'cajas', 'clientes', 'pedidos', 'facturas', 'tareas', 'equipos', 'insumos'];
const PERFIL = 'id,usuario,nombre,saludo,rol,activo,creado';
// Dirección (slug) de la función de usuarios en Supabase → Edge Functions
const FUNCION = import.meta.env.VITE_FUNCION_USUARIOS || 'merla-usuarios';

export const supabaseConfigurado = () => Boolean(URL && KEY);

function mensajeAuth(error) {
  const m = error?.message || '';
  if (/invalid login credentials/i.test(m)) return 'Usuario o contraseña incorrectos.';
  if (/banned/i.test(m)) return 'Esta cuenta está desactivada. Habla con un administrador.';
  if (/fetch|network/i.test(m)) return 'Sin conexión con el servidor. Revisa tu internet.';
  return m || 'No se pudo completar la operación.';
}

export function crearAdaptadorSupabase() {
  const sb = createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  let email = null;

  async function cargar() {
    const { data: ses } = await sb.auth.getSession();
    email = ses.session?.user?.email || null;
    const filas = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await sb.from('merla_registros').select('coleccion,id,datos').range(desde, desde + 999);
      if (error) throw new Error(error.message);
      filas.push(...data); if (data.length < 1000) break;
    }
    const s = Object.fromEntries(COLS.map((c) => [c, []]));
    for (const f of filas) {
      if (f.coleccion === '_doc') s[f.id] = f.datos;
      else if (s[f.coleccion]) s[f.coleccion].push(f.datos);
    }
    return s; // vacío la primera vez (no se cargan ejemplos automáticamente)
  }

  async function guardar(state, previo) {
    const upserts = []; const borrar = [];
    for (const c of COLS) {
      const antes = new Map((previo?.[c] || []).map((x) => [x.id, JSON.stringify(x)]));
      const ahora = new Set();
      for (const x of state[c] || []) { ahora.add(x.id); if (antes.get(x.id) !== JSON.stringify(x)) upserts.push({ coleccion: c, id: x.id, datos: x, actualizado_por: email }); }
      for (const id of antes.keys()) if (!ahora.has(id)) borrar.push({ c, id });
    }
    for (const d of DOCS) if (state[d] && JSON.stringify(state[d]) !== JSON.stringify(previo?.[d])) upserts.push({ coleccion: '_doc', id: d, datos: state[d], actualizado_por: email });
    for (let i = 0; i < upserts.length; i += 500) {
      const { error } = await sb.from('merla_registros').upsert(upserts.slice(i, i + 500), { onConflict: 'coleccion,id' });
      if (error) throw new Error(error.message);
    }
    for (const b of borrar) {
      const { error } = await sb.from('merla_registros').delete().match({ coleccion: b.c, id: b.id });
      if (error) throw new Error(error.message);
    }
  }

  function suscribir(cb) {
    let t;
    const canal = sb.channel('merla-cambios').on('postgres_changes', { event: '*', schema: 'public', table: 'merla_registros' }, (p) => {
      if (p.new?.actualizado_por && p.new.actualizado_por === email) return; // cambio propio
      clearTimeout(t); t = setTimeout(async () => { try { cb(await cargar()); } catch (e) { console.error(e); } }, 400);
    }).subscribe();
    return () => { clearTimeout(t); sb.removeChannel(canal); };
  }

  return {
    tipo: 'supabase', etiqueta: 'Sincronizado con Supabase', cliente: sb,
    cargar, guardar, suscribir,
    async sesion() { const { data } = await sb.auth.getSession(); return data.session; },
    async entrar(usuario, clave) {
      if (!USUARIO_VALIDO.test(String(usuario).trim())) throw new Error('Escribe tu usuario (sin espacios ni acentos).');
      const { error } = await sb.auth.signInWithPassword({ email: correoDeUsuario(usuario), password: clave });
      if (error) throw new Error(mensajeAuth(error));
    },
    async salir() { await sb.auth.signOut(); },
    alCambiarSesion(cb) { const { data } = sb.auth.onAuthStateChange((_e, s) => cb(s)); return () => data.subscription.unsubscribe(); },

    /* ---------- Usuarios ---------- */
    /** Perfil de quien tiene la sesión abierta (null si no tiene perfil en merla_usuarios). */
    async perfil() {
      const { data: ses } = await sb.auth.getSession();
      const id = ses.session?.user?.id; if (!id) return null;
      const { data, error } = await sb.from('merla_usuarios').select(PERFIL).eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
    async usuarios() {
      const { data, error } = await sb.from('merla_usuarios').select(PERFIL).order('creado');
      if (error) throw new Error(error.message);
      return data;
    },
    /** crear · clave · editar — lo ejecuta la función del servidor «merla-usuarios» (solo administradores). */
    async gestionarUsuario(accion, datos) {
      const { data, error } = await sb.functions.invoke(FUNCION, { body: { accion, ...datos } });
      if (error) {
        let msg = '';
        try { msg = (await error.context?.json?.())?.error || ''; } catch { /* sin cuerpo JSON */ }
        if (!msg) msg = /fetch|send|relay|not found/i.test(error.message || '') || error.context?.status === 404 ? `No se pudo contactar con la función «${FUNCION}». Comprueba que esté publicada en Supabase (ver la guía).` : error.message;
        throw new Error(msg);
      }
      return data;
    },
    async cambiarMiClave(actual, nueva) {
      const { data: ses } = await sb.auth.getSession();
      const correo = ses.session?.user?.email; if (!correo) throw new Error('Tu sesión terminó. Vuelve a entrar.');
      const { error: e1 } = await sb.auth.signInWithPassword({ email: correo, password: actual });
      if (e1) throw new Error(/invalid login/i.test(e1.message) ? 'La contraseña actual no es correcta.' : mensajeAuth(e1));
      const { error } = await sb.auth.updateUser({ password: nueva });
      if (error) throw new Error(/different|same/i.test(error.message) ? 'La nueva contraseña debe ser distinta de la actual.' : mensajeAuth(error));
    },
  };
}
