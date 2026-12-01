/* =========================================================
   Adaptador Supabase (2 usuarios privados)
   ---------------------------------------------------------
   Tabla única `merla_registros` (coleccion, id, datos jsonb).
   Solo los correos de `merla_autorizados` pueden leer/escribir
   (Row Level Security). Ver supabase/esquema.sql y la guía.
   Guarda únicamente los registros que cambiaron (diff).
   ========================================================= */
import { createClient } from '@supabase/supabase-js';

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const DOCS = ['ajustes', 'proyeccion', 'simulador', 'meta'];
const COLS = ['ingredientes', 'compras', 'recetas', 'lab', 'producciones', 'colecciones', 'cajas', 'clientes', 'pedidos', 'facturas', 'tareas', 'equipos', 'insumos'];

export const supabaseConfigurado = () => Boolean(URL && KEY);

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
    async entrar(correo, clave) { const { error } = await sb.auth.signInWithPassword({ email: correo, password: clave }); if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos.' : error.message); },
    async enlace(correo) { const { error } = await sb.auth.signInWithOtp({ email: correo, options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + window.location.pathname } }); if (error) throw new Error(error.message); },
    async salir() { await sb.auth.signOut(); },
    alCambiarSesion(cb) { const { data } = sb.auth.onAuthStateChange((_e, s) => cb(s)); return () => data.subscription.unsubscribe(); },
  };
}
