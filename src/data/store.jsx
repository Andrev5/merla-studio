/* =========================================================
   Capa de datos de MERLA Studio
   ---------------------------------------------------------
   La interfaz solo habla con este store. El store guarda a
   través de un ADAPTADOR intercambiable:
     • adapters/local.js     → localStorage (por defecto)
     • adapters/supabase.js  → Supabase (si hay VITE_SUPABASE_URL)
   Ambos reciben el estado completo y deciden cómo persistirlo
   (local: todo junto; Supabase: solo los registros que cambiaron).
   ========================================================= */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { estadoVacio, datosEjemplo, COLECCIONES_LISTA } from './seed.js';
import { adaptadorLocal } from './adapters/local.js';
import { usePermisos } from './sesion.jsx';

const Ctx = createContext(null);
export const nuevoId = (p = 'id') => `${p}_${(globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 16)}`;
const clonar = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

function normalizar(s) {
  const base = estadoVacio();
  const out = { ...base, ...s };
  for (const k of COLECCIONES_LISTA) if (!Array.isArray(out[k])) out[k] = [];
  out.ajustes = { ...base.ajustes, ...(s?.ajustes || {}) };
  out.proyeccion = { ...base.proyeccion, ...(s?.proyeccion || {}), escenarios: { ...base.proyeccion.escenarios, ...(s?.proyeccion?.escenarios || {}) } };
  out.simulador = { ...base.simulador, ...(s?.simulador || {}) };
  return out;
}

export function StoreProvider({ adaptador = adaptadorLocal, children }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [guardado, setGuardado] = useState('ok'); // ok | guardando | error
  // Rol «visor»: la interfaz no ofrece cambios y, por si acaso, aquí tampoco se aplican ni se guardan
  const soloLectura = !usePermisos().puedeEditar;
  const lectura = useRef(soloLectura); lectura.current = soloLectura;
  const previo = useRef(null);
  // Última versión del estado: todas las operaciones parten de aquí (ver commit)
  const ref = useRef(null);

  useEffect(() => {
    let vivo = true;
    adaptador.cargar().then((s) => {
      if (!vivo) return;
      const inicial = s ? normalizar(s) : { ...estadoVacio(), ...datosEjemplo(), meta: { demo: true, creado: new Date().toISOString() } };
      previo.current = s ? inicial : null;
      setState(inicial);
    }).catch((e) => setError(e.message));
    // Cambio llegado de otro dispositivo: pasa a ser la versión más reciente.
    // Sin esto, la siguiente operación local partiría del estado anterior y,
    // al guardar, borraría o pisaría lo que hizo la otra persona.
    const off = adaptador.suscribir?.((remoto) => { const r = normalizar(remoto); ref.current = r; previo.current = r; setState(r); });
    return () => { vivo = false; off?.(); };
  }, [adaptador]);

  // Persistencia con antirrebote: el adaptador recibe el estado anterior y el nuevo
  useEffect(() => {
    if (!state || lectura.current) return;
    setGuardado('guardando');
    const t = setTimeout(() => {
      adaptador.guardar(state, previo.current).then(() => { previo.current = state; setGuardado('ok'); }).catch((e) => { console.error(e); setGuardado('error'); });
    }, 250);
    return () => clearTimeout(t);
  }, [state, adaptador]);

  // Todas las mutaciones calculan el siguiente estado de forma síncrona sobre la última versión
  if (state && (!ref.current || (state._t || 0) >= (ref.current._t || 0))) ref.current = state;
  const commit = useCallback((next) => { if (lectura.current) return ref.current; next._t = Date.now(); ref.current = next; setState(next); return next; }, []);
  const actual = () => ref.current;
  const add = useCallback((col, item) => { const nuevo = { ...item, id: item.id || nuevoId(col.slice(0, 3)), creado: new Date().toISOString() }; const s = actual(); commit({ ...s, [col]: [...s[col], nuevo] }); return nuevo; }, [commit]);
  const update = useCallback((col, id, patch) => { const s = actual(); commit({ ...s, [col]: s[col].map((x) => (x.id === id ? { ...x, ...(typeof patch === 'function' ? patch(x) : patch), actualizado: new Date().toISOString() } : x)) }); }, [commit]);
  const remove = useCallback((col, id) => { const s = actual(); commit({ ...s, [col]: s[col].filter((x) => x.id !== id) }); }, [commit]);
  const duplicate = useCallback((col, id, cambios = {}) => {
    const s = actual(); const o = s[col].find((x) => x.id === id); if (!o) return null;
    const copia = { ...clonar(o), id: nuevoId(col.slice(0, 3)), demo: false, creado: new Date().toISOString(), ...cambios };
    if (copia.nombre && !cambios.nombre) copia.nombre = `${copia.nombre} (copia)`;
    for (const k of ['ingredientes', 'pasos', 'lineas', 'items', 'opciones', 'empaques']) if (Array.isArray(copia[k])) copia[k] = copia[k].map((x) => (x && typeof x === 'object' && x.id ? { ...x, id: nuevoId('sub') } : x));
    const i = s[col].findIndex((x) => x.id === id); const arr = [...s[col]]; arr.splice(i + 1, 0, copia);
    commit({ ...s, [col]: arr }); return copia;
  }, [commit]);
  const setDoc = useCallback((clave, valor) => { const s = actual(); commit({ ...s, [clave]: typeof valor === 'function' ? valor(s[clave]) : { ...s[clave], ...valor } }); }, [commit]);
  /** Operación atómica: fn recibe una copia; si lanza un error, no cambia nada y el error llega a quien llamó. */
  const transaccion = useCallback((fn) => { const borrador = clonar(actual()); const r = fn(borrador); commit(borrador); return r; }, [commit]);
  const reemplazarTodo = useCallback((nuevo) => commit(normalizar(nuevo)), [commit]);
  const borrarEjemplos = useCallback(() => {
    const s = actual(); const out = { ...s }; let n = 0;
    for (const k of COLECCIONES_LISTA) { const antes = out[k].length; out[k] = out[k].filter((x) => !x.demo); n += antes - out[k].length; }
    out.meta = { ...(s.meta || {}), demo: false }; commit(out); return n;
  }, [commit]);
  const cargarEjemplos = useCallback(() => { const s = actual(); const d = datosEjemplo(); const out = { ...s }; for (const k of COLECCIONES_LISTA) out[k] = [...s[k].filter((x) => !x.demo), ...d[k]]; out.meta = { ...(s.meta || {}), demo: true }; commit(out); }, [commit]);
  const empezarDeCero = useCallback(() => commit({ ...estadoVacio(), meta: { demo: false, creado: new Date().toISOString() } }), [commit]);

  const api = useMemo(() => ({ state, add, update, remove, duplicate, setDoc, transaccion, reemplazarTodo, borrarEjemplos, cargarEjemplos, empezarDeCero, guardado, adaptador, soloLectura }), [state, add, update, remove, duplicate, setDoc, transaccion, reemplazarTodo, borrarEjemplos, cargarEjemplos, empezarDeCero, guardado, adaptador, soloLectura]);
  if (error) return <div className="p-8 text-burdeos">No se pudieron cargar los datos: {error}</div>;
  if (!state) return <div className="min-h-screen grid place-items-center text-topo font-sans">Cargando MERLA Studio…</div>;
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
