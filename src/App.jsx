import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Home, Package, BookOpen, ChefHat, Gift, ShoppingBag, FileText, TrendingUp, Settings, MoreHorizontal, LogOut, Cloud, HardDrive } from 'lucide-react';
import { useStore } from './data/store.jsx';
import { Emblema, Boton, Modal, Campo, Entrada, useUI, cx } from './components/ui.jsx';
import { setMoneda } from './lib/calc.js';
import Dashboard from './modules/Dashboard.jsx';
import Inventario from './modules/Inventario.jsx';
import Recetas from './modules/Recetas.jsx';
import Produccion from './modules/Produccion.jsx';
import Colecciones from './modules/Colecciones.jsx';
import Pedidos from './modules/Pedidos.jsx';
import Facturas from './modules/Facturas.jsx';
import Finanzas from './modules/Finanzas.jsx';
import Ajustes from './modules/Ajustes.jsx';

export const RUTAS = [
  { id: 'inicio', texto: 'Inicio', icono: Home, C: Dashboard },
  { id: 'inventario', texto: 'Inventario', icono: Package, C: Inventario },
  { id: 'recetas', texto: 'Recetas y Lab', corto: 'Recetas', icono: BookOpen, C: Recetas },
  { id: 'produccion', texto: 'Producción', icono: ChefHat, C: Produccion },
  { id: 'colecciones', texto: 'Colecciones', icono: Gift, C: Colecciones },
  { id: 'pedidos', texto: 'Pedidos', icono: ShoppingBag, C: Pedidos },
  { id: 'facturas', texto: 'Facturas', icono: FileText, C: Facturas },
  { id: 'finanzas', texto: 'Finanzas', icono: TrendingUp, C: Finanzas },
  { id: 'ajustes', texto: 'Ajustes', icono: Settings, C: Ajustes },
];
const MOVIL = ['inicio', 'inventario', 'produccion', 'pedidos'];

const NavCtx = createContext(null);
export const useNav = () => useContext(NavCtx);

const rutaHash = () => { const h = (window.location.hash || '').slice(1); return RUTAS.some((r) => r.id === h) ? h : 'inicio'; };

export default function App({ adaptador, StoreProvider }) {
  if (adaptador.tipo === 'supabase') return <Acceso adaptador={adaptador}><StoreProvider adaptador={adaptador}><Shell /></StoreProvider></Acceso>;
  return <StoreProvider adaptador={adaptador}><Shell /></StoreProvider>;
}

/* ---------- Acceso privado (solo con Supabase) ---------- */
function Acceso({ adaptador, children }) {
  const [sesion, setSesion] = useState(undefined);
  const [correo, setCorreo] = useState(''); const [clave, setClave] = useState(''); const [msg, setMsg] = useState(''); const [cargando, setCargando] = useState(false);
  useEffect(() => { adaptador.sesion().then(setSesion); return adaptador.alCambiarSesion(setSesion); }, [adaptador]);
  if (sesion === undefined) return <div className="min-h-screen grid place-items-center text-topo">Cargando…</div>;
  if (sesion) return children;
  const entrar = async (e) => { e.preventDefault(); setCargando(true); setMsg(''); try { await adaptador.entrar(correo.trim(), clave); } catch (err) { setMsg(err.message); } setCargando(false); };
  const enlace = async () => { if (!correo.includes('@')) return setMsg('Escribe tu correo primero.'); setCargando(true); try { await adaptador.enlace(correo.trim()); setMsg('Te enviamos un enlace de acceso. Revisa tu correo.'); } catch (err) { setMsg(err.message); } setCargando(false); };
  return (
    <main className="min-h-screen grid place-items-center bg-burdeos px-4">
      <form onSubmit={entrar} className="w-full max-w-sm bg-superficie rounded-3xl p-7 shadow-2xl flex flex-col gap-4">
        <div className="flex flex-col items-center text-burdeos"><Emblema className="w-14 h-14" /><p className="font-serif text-3xl tracking-[0.18em] mt-2">MERLA</p><p className="font-script text-2xl -mt-1 text-oro-oscuro">Studio</p></div>
        <p className="text-sm text-topo text-center">Acceso privado para el equipo de Maison Merla.</p>
        <Campo etiqueta="Correo"><Entrada type="email" autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} required /></Campo>
        <Campo etiqueta="Contraseña"><Entrada type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} /></Campo>
        {msg && <p className="text-sm text-burdeos" role="alert">{msg}</p>}
        <Boton type="submit" disabled={cargando || !clave}>Entrar</Boton>
        <Boton variante="fantasma" onClick={enlace} disabled={cargando}>Enviarme un enlace de acceso</Boton>
      </form>
    </main>
  );
}

/* ---------- Estructura principal ---------- */
function Shell() {
  const { state, adaptador, guardado } = useStore();
  setMoneda(state?.ajustes?.moneda || 'USD');
  const [ruta, setRuta] = useState(rutaHash);
  const [params, setParams] = useState({});
  const [mas, setMas] = useState(false);
  const [usuarioId, setUsuarioId] = useState(() => { try { return localStorage.getItem('merla-usuario') || ''; } catch { return ''; } });
  const [correoSesion, setCorreoSesion] = useState(null);

  useEffect(() => { const f = () => { setRuta(rutaHash()); window.scrollTo(0, 0); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  useEffect(() => { if (adaptador.tipo === 'supabase') adaptador.sesion().then((s) => setCorreoSesion(s?.user?.email || null)); }, [adaptador]);

  const usuarios = state.ajustes.usuarios || [];
  const usuario = useMemo(() => {
    if (correoSesion) return usuarios.find((u) => u.email && u.email.toLowerCase() === correoSesion.toLowerCase()) || { nombre: correoSesion.split('@')[0], saludo: 'Hola' };
    return usuarios.find((u) => u.id === usuarioId) || null;
  }, [usuarios, usuarioId, correoSesion]);

  const nav = useMemo(() => ({ ruta, params, usuario, ir: (r, p = {}) => { setParams(p); if (window.location.hash.slice(1) === r) { setRuta(r); window.scrollTo(0, 0); } else window.location.hash = r; setMas(false); } }), [ruta, params, usuario]);
  const R = RUTAS.find((r) => r.id === ruta) || RUTAS[0];
  const Vista = R.C;

  useEffect(() => { document.title = `${R.texto} · MERLA Studio`; }, [R]);

  if (!usuario) return <ElegirUsuario usuarios={usuarios} onElegir={(id) => { setUsuarioId(id); try { localStorage.setItem('merla-usuario', id); } catch { /* */ } }} />;

  return (
    <NavCtx.Provider value={nav}>
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:bg-burdeos focus:text-crema focus:px-4 focus:py-2 focus:rounded-lg">Saltar al contenido</a>
      <div className="lg:grid lg:grid-cols-[248px_1fr] min-h-screen">
        {/* Barra lateral (escritorio) */}
        <aside className="hidden lg:flex flex-col bg-burdeos text-crema sticky top-0 h-screen px-4 py-6" aria-label="Navegación principal">
          <a href="#inicio" className="flex flex-col items-center text-crema mb-6" aria-label="MERLA Studio, inicio">
            <Emblema className="w-11 h-11 text-crema" />
            <span className="font-serif text-[1.9rem] tracking-[0.22em] pl-[0.22em] mt-2 leading-none">MERLA</span>
            <span className="font-script text-[1.6rem] text-oro leading-none -mt-0.5">Studio</span>
          </a>
          <div className="h-px bg-crema/15 mb-4" />
          <nav className="flex flex-col gap-1">
            {RUTAS.map((r) => (
              <a key={r.id} href={`#${r.id}`} onClick={(e) => { e.preventDefault(); nav.ir(r.id); }} aria-current={ruta === r.id ? 'page' : undefined}
                className={cx('flex items-center gap-3 rounded-xl px-3.5 min-h-[44px] text-sm transition-colors', ruta === r.id ? 'bg-crema text-burdeos font-semibold' : 'text-crema/85 hover:bg-crema/10')}>
                <r.icono size={19} strokeWidth={1.6} aria-hidden />{r.texto}
              </a>
            ))}
          </nav>
          <div className="mt-auto pt-4 border-t border-crema/15 text-xs text-crema/75 flex flex-col gap-2">
            <div className="flex items-center gap-2"><span className="w-8 h-8 rounded-full bg-oro text-cacao grid place-items-center font-semibold">{usuario.nombre[0]}</span><span className="font-semibold text-crema">{usuario.nombre}</span></div>
            <EstadoGuardado adaptador={adaptador} guardado={guardado} claro />
            <BotonSalir adaptador={adaptador} onLocal={() => { setUsuarioId(''); try { localStorage.removeItem('merla-usuario'); } catch { /* */ } }} />
          </div>
        </aside>

        <div className="min-w-0 flex flex-col">
          {/* Barra superior (móvil) */}
          <header className="lg:hidden sticky top-0 z-30 bg-crema/95 backdrop-blur border-b border-lino/60 pt-[env(safe-area-inset-top)]">
            <div className="flex items-center justify-between px-4 h-14">
              <a href="#inicio" className="flex items-center gap-2 text-burdeos" aria-label="MERLA Studio, inicio"><Emblema className="w-7 h-7" /><span className="font-serif text-xl tracking-[0.2em]">MERLA</span><span className="font-script text-lg text-oro-oscuro -ml-1">Studio</span></a>
              <span className="w-9 h-9 rounded-full bg-burdeos text-crema grid place-items-center text-sm font-semibold" aria-label={`Usuario: ${usuario.nombre}`}>{usuario.nombre[0]}</span>
            </div>
          </header>
          {state.meta?.demo && state.ingredientes.some((i) => i.demo) && (
            <div className="bg-oro-claro text-oro-oscuro text-xs px-4 py-2 text-center">Estás viendo <strong>datos de ejemplo</strong>. Bórralos en <button className="underline font-semibold" onClick={() => nav.ir('ajustes')}>Ajustes</button> cuando empieces con tus datos reales.</div>
          )}
          <main id="contenido" tabIndex={-1} className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-28 lg:pb-10 focus:outline-none">
            <Vista />
          </main>
        </div>
      </div>

      {/* Menú inferior (móvil) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-superficie border-t border-lino/70 pb-[env(safe-area-inset-bottom)]" aria-label="Navegación principal">
        <div className="grid grid-cols-5">
          {MOVIL.map((id) => { const r = RUTAS.find((x) => x.id === id); const act = ruta === id; return (
            <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); nav.ir(id); }} aria-current={act ? 'page' : undefined} className={cx('flex flex-col items-center justify-center gap-0.5 h-16 text-[0.66rem] font-semibold', act ? 'text-burdeos' : 'text-topo')}>
              <span className={cx('grid place-items-center w-11 h-7 rounded-full', act && 'bg-burdeos text-crema')}><r.icono size={19} strokeWidth={1.7} aria-hidden /></span>{r.corto || r.texto}
            </a>
          ); })}
          <button onClick={() => setMas(true)} aria-haspopup="dialog" className={cx('flex flex-col items-center justify-center gap-0.5 h-16 text-[0.66rem] font-semibold', !MOVIL.includes(ruta) ? 'text-burdeos' : 'text-topo')}>
            <span className={cx('grid place-items-center w-11 h-7 rounded-full', !MOVIL.includes(ruta) && 'bg-burdeos text-crema')}><MoreHorizontal size={19} aria-hidden /></span>Más
          </button>
        </div>
      </nav>
      <Modal abierto={mas} titulo="Más módulos" onCerrar={() => setMas(false)}>
        <div className="grid grid-cols-2 gap-2 pb-2">
          {RUTAS.filter((r) => !MOVIL.includes(r.id)).map((r) => (
            <button key={r.id} onClick={() => nav.ir(r.id)} className={cx('flex items-center gap-3 rounded-xl border px-3 min-h-[56px] text-sm font-semibold text-left', ruta === r.id ? 'bg-burdeos text-crema border-burdeos' : 'bg-white border-lino text-cacao')}>
              <r.icono size={20} strokeWidth={1.6} aria-hidden />{r.texto}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between mt-3 text-xs text-topo"><EstadoGuardado adaptador={adaptador} guardado={guardado} /><BotonSalir adaptador={adaptador} onLocal={() => { setMas(false); setUsuarioId(''); try { localStorage.removeItem('merla-usuario'); } catch { /* */ } }} /></div>
      </Modal>
    </NavCtx.Provider>
  );
}

function EstadoGuardado({ adaptador, guardado, claro }) {
  const Icono = adaptador.tipo === 'supabase' ? Cloud : HardDrive;
  return <span className={cx('flex items-center gap-1.5', guardado === 'error' && (claro ? 'text-oro' : 'text-burdeos'))}><Icono size={14} aria-hidden />{guardado === 'guardando' ? 'Guardando…' : guardado === 'error' ? 'Error al guardar' : adaptador.etiqueta}</span>;
}
function BotonSalir({ adaptador, onLocal }) {
  const { confirmar } = useUI();
  return <button type="button" className="flex items-center gap-1.5 underline-offset-2 hover:underline" onClick={async () => { if (adaptador.tipo === 'supabase') { if (await confirmar({ titulo: 'Cerrar sesión', texto: '¿Quieres salir de MERLA Studio en este dispositivo?', boton: 'Salir' })) adaptador.salir(); } else onLocal(); }}><LogOut size={14} aria-hidden />{adaptador.tipo === 'supabase' ? 'Cerrar sesión' : 'Cambiar de usuario'}</button>;
}

function ElegirUsuario({ usuarios, onElegir }) {
  return (
    <main className="min-h-screen grid place-items-center bg-burdeos px-4">
      <div className="w-full max-w-sm bg-superficie rounded-3xl p-7 shadow-2xl text-center">
        <div className="flex flex-col items-center text-burdeos"><Emblema className="w-14 h-14" /><p className="font-serif text-3xl tracking-[0.18em] mt-2">MERLA</p><p className="font-script text-2xl -mt-1 text-oro-oscuro">Studio</p></div>
        <h1 className="font-serif text-2xl text-cacao mt-4">¿Quién trabaja hoy?</h1>
        <div className="grid grid-cols-2 gap-3 mt-4">
          {usuarios.map((u) => <button key={u.id} onClick={() => onElegir(u.id)} className="flex flex-col items-center gap-2 rounded-2xl border border-lino bg-white p-4 hover:border-burdeos focus-visible:outline focus-visible:outline-2 focus-visible:outline-burdeos"><span className="w-12 h-12 rounded-full bg-burdeos text-crema grid place-items-center font-serif text-2xl">{u.nombre[0]}</span><span className="font-semibold">{u.nombre}</span></button>)}
        </div>
        <p className="text-xs text-topo mt-5">Modo local: los datos se guardan en este dispositivo. Al conectar Supabase, cada uno entrará con su correo y contraseña.</p>
      </div>
    </main>
  );
}
