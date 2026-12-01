/* Componentes de interfaz con la identidad de Maison Merla */
import { cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { useStore } from '../data/store.jsx';
import { usePermisos } from '../data/sesion.jsx';
import { X, MoreVertical, Pencil, Copy, Trash2, Check, AlertTriangle, Info } from 'lucide-react';
import emblemaSvg from '../assets/emblema.svg?raw';

const cx = (...a) => a.filter(Boolean).join(' ');
export { cx };

/* ---------- Marca ---------- */
export function Emblema({ className = 'w-8 h-8', titulo }) {
  const logo = useStore()?.state?.ajustes?.logo;
  if (logo) return <img src={logo} alt={titulo || ''} aria-hidden={titulo ? undefined : true} className={cx('inline-block shrink-0 object-contain', className)} />;
  return <span className={cx('inline-block shrink-0 [&>svg]:w-full [&>svg]:h-full', className)} role={titulo ? 'img' : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true} dangerouslySetInnerHTML={{ __html: emblemaSvg }} />;
}
export function LogoMaison({ className = '', claro = false }) {
  return (
    <div className={cx('flex flex-col items-center leading-none', claro ? 'text-crema' : 'text-burdeos', className)}>
      <span className="font-script text-[1.7em] -mb-[0.18em]">Maison</span>
      <span className="font-serif font-medium tracking-[0.08em] text-[2em]">MERLA</span>
    </div>
  );
}

/* ---------- Botones ---------- */
export function Boton({ variante = 'primario', tam = 'md', icono: Icono, className = '', children, ...p }) {
  const v = {
    primario: 'bg-burdeos text-crema hover:bg-burdeos-600 border border-burdeos',
    secundario: 'bg-superficie text-burdeos border border-burdeos/70 hover:bg-burdeos hover:text-crema',
    suave: 'bg-burdeos-50 text-burdeos border border-transparent hover:bg-burdeos-100',
    fantasma: 'bg-transparent text-burdeos border border-transparent hover:bg-burdeos-50',
    peligro: 'bg-superficie text-burdeos border border-burdeos hover:bg-burdeos hover:text-crema',
    oro: 'bg-oro text-cacao border border-oro hover:brightness-95',
  }[variante];
  const t = { sm: 'min-h-[36px] px-3 text-xs gap-1.5', md: 'min-h-[44px] px-4 text-sm gap-2', lg: 'min-h-[52px] px-5 text-base gap-2' }[tam];
  return (
    <button type="button" className={cx('inline-flex items-center justify-center rounded-xl font-sans font-semibold tracking-wide transition-colors disabled:opacity-45 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burdeos', v, t, className)} {...p}>
      {Icono && <Icono size={tam === 'sm' ? 15 : 18} strokeWidth={1.8} aria-hidden />}{children}
    </button>
  );
}
export function BotonIcono({ icono: Icono, etiqueta, className = '', ...p }) {
  return (
    <button type="button" aria-label={etiqueta} title={etiqueta} className={cx('inline-grid place-items-center w-10 h-10 rounded-xl text-burdeos hover:bg-burdeos-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-burdeos', className)} {...p}>
      <Icono size={19} strokeWidth={1.8} aria-hidden />
    </button>
  );
}

/* ---------- Superficies ---------- */
export function Tarjeta({ className = '', children, ...p }) {
  return <section className={cx('relative bg-superficie border border-lino/60 rounded-tarjeta shadow-suave min-w-0', className)} {...p}>{children}</section>;
}
export function TituloTarjeta({ children, accion, className = '' }) {
  return <div className={cx('flex items-center justify-between gap-3 mb-3', className)}><h2 className="font-sans text-[0.72rem] font-semibold tracking-[0.16em] uppercase text-cacao">{children}</h2>{accion}</div>;
}
export function Encabezado({ titulo, subtitulo, sello, acciones }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div className="min-w-0">
        {sello && <p className="font-script text-2xl text-oro-oscuro leading-none mb-1">{sello}</p>}
        <h1 className="font-serif text-[2rem] sm:text-[2.5rem] leading-[1.05] font-semibold text-burdeos">{titulo}</h1>
        {subtitulo && <p className="mt-1 text-sm text-topo">{subtitulo}</p>}
      </div>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </header>
  );
}

/* ---------- Insignias ---------- */
export function Insignia({ tono = 'neutro', children, className = '' }) {
  const t = {
    neutro: 'bg-lino-claro/70 text-cacao', burdeos: 'bg-burdeos text-crema', alerta: 'bg-burdeos-100 text-burdeos', ambar: 'bg-ambar-claro text-[#7a4706]',
    ok: 'bg-salvia-claro text-salvia-oscuro', salvia: 'bg-salvia text-white', oro: 'bg-oro-claro text-oro-oscuro',
  }[tono];
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.7rem] font-semibold whitespace-nowrap', t, className)}>{children}</span>;
}

/* ---------- Formularios ---------- */
export function Campo({ etiqueta, ayuda, error, children, className = '' }) {
  const id = useId();
  const hijo = typeof children === 'function' ? children(id) : isValidElement(children) ? cloneElement(children, { id: children.props.id || id, 'aria-invalid': error ? true : children.props['aria-invalid'] }) : children;
  return (
    <div className={cx('flex flex-col gap-1.5 min-w-0', className)}>
      {etiqueta && <label htmlFor={id} className="text-[0.74rem] font-semibold text-cacao">{etiqueta}</label>}
      {hijo}
      {ayuda && !error && <p className="text-[0.72rem] text-topo">{ayuda}</p>}
      {error && <p className="text-[0.74rem] font-semibold text-burdeos" role="alert">{error}</p>}
    </div>
  );
}
const baseInput = 'w-full min-h-[44px] rounded-xl border border-lino bg-white px-3 text-[0.95rem] text-cacao placeholder:text-topo/60 focus:outline-none focus:border-burdeos focus:ring-1 focus:ring-burdeos disabled:bg-crema aria-[invalid=true]:border-burdeos aria-[invalid=true]:bg-burdeos-50';
export const Entrada = ({ className = '', ...p }) => <input className={cx(baseInput, className)} {...p} />;
export const Selector = ({ className = '', children, ...p }) => <select className={cx(baseInput, 'pr-8', className)} {...p}>{children}</select>;
export const Texto = ({ className = '', ...p }) => <textarea className={cx(baseInput, 'py-2 min-h-[88px]', className)} {...p} />;
export function NumeroEntrada({ valor, onCambio, min = 0, paso = 'any', className = '', ...p }) {
  return <input type="number" inputMode="decimal" step={paso} min={min} value={valor ?? ''} onChange={(e) => onCambio(e.target.value === '' ? '' : Number(e.target.value))} className={cx(baseInput, 'tabular-nums', className)} {...p} />;
}
export function Contador({ valor, onCambio, min = 0, max = 9999, etiqueta }) {
  return (
    <div className="inline-flex items-center rounded-xl border border-lino bg-white overflow-hidden" role="group" aria-label={etiqueta}>
      <button type="button" className="w-11 h-11 text-xl text-burdeos hover:bg-burdeos-50 disabled:opacity-30" onClick={() => onCambio(Math.max(min, Number(valor || 0) - 1))} disabled={Number(valor) <= min} aria-label="Restar">−</button>
      <input type="number" inputMode="numeric" className="w-16 h-11 text-center tabular-nums border-x border-lino focus:outline-none" value={valor} min={min} max={max} onChange={(e) => onCambio(Math.min(max, Math.max(min, Number(e.target.value) || 0)))} aria-label={etiqueta} />
      <button type="button" className="w-11 h-11 text-xl text-burdeos hover:bg-burdeos-50 disabled:opacity-30" onClick={() => onCambio(Math.min(max, Number(valor || 0) + 1))} disabled={Number(valor) >= max} aria-label="Sumar">+</button>
    </div>
  );
}
export function Interruptor({ marcado, onCambio, etiqueta }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer select-none min-h-[44px]">
      <input type="checkbox" className="sr-only peer" checked={!!marcado} onChange={(e) => onCambio(e.target.checked)} />
      <span className="w-11 h-6 rounded-full bg-lino peer-checked:bg-salvia relative transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-burdeos" />
      <span className="text-sm">{etiqueta}</span>
    </label>
  );
}
export function Segmentado({ opciones, valor, onCambio, etiqueta, className = '' }) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className={cx('inline-flex rounded-xl border border-lino bg-white p-1 gap-1', className)}>
      {opciones.map((o) => { const v = o.valor ?? o; const t = o.texto ?? o; const act = v === valor; return (
        <button key={v} type="button" role="radio" aria-checked={act} onClick={() => onCambio(v)} className={cx('min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors', act ? 'bg-burdeos text-crema' : 'text-cacao hover:bg-burdeos-50')}>{t}</button>
      ); })}
    </div>
  );
}
export function Pestanas({ opciones, valor, onCambio }) {
  return (
    <div className="flex gap-1 border-b border-lino mb-4 overflow-x-auto" role="tablist">
      {opciones.map((o) => (
        <button key={o.valor} role="tab" aria-selected={valor === o.valor} onClick={() => onCambio(o.valor)} className={cx('px-4 min-h-[44px] text-sm font-semibold whitespace-nowrap border-b-2 -mb-px', valor === o.valor ? 'border-burdeos text-burdeos' : 'border-transparent text-topo hover:text-cacao')}>
          {o.texto}{o.n != null && <span className="ml-1.5 text-[0.7rem] text-topo">({o.n})</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Modal (hoja inferior en móvil) ---------- */
const pilaModales = [];
export function Modal({ abierto, titulo, onCerrar, children, pie, ancho = 'max-w-xl' }) {
  const ref = useRef(null);
  const cerrarRef = useRef(onCerrar); cerrarRef.current = onCerrar;
  useEffect(() => {
    if (!abierto) return;
    const prev = document.activeElement;
    const token = {}; pilaModales.push(token);
    const f = (e) => { if (e.key === 'Escape' && pilaModales[pilaModales.length - 1] === token) cerrarRef.current(); };
    document.addEventListener('keydown', f);
    document.body.style.overflow = 'hidden';
    setTimeout(() => ref.current?.querySelector('input,select,textarea,button:not([data-cerrar])')?.focus(), 30);
    return () => { document.removeEventListener('keydown', f); pilaModales.splice(pilaModales.indexOf(token), 1); if (!pilaModales.length) document.body.style.overflow = ''; prev?.focus?.(); };
  }, [abierto]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-cacao/40" onClick={onCerrar} aria-hidden />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={titulo} className={cx('relative w-full bg-superficie rounded-t-3xl sm:rounded-tarjeta shadow-2xl max-h-[92vh] flex flex-col', ancho)}>
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
          <h2 className="font-serif text-2xl font-semibold text-burdeos">{titulo}</h2>
          <BotonIcono icono={X} etiqueta="Cerrar" onClick={onCerrar} data-cerrar />
        </div>
        <div className="px-5 pb-4 overflow-y-auto">{children}</div>
        {pie && <div className="flex flex-wrap justify-end gap-2 px-5 py-3 border-t border-lino/70 bg-crema/60 rounded-b-3xl sm:rounded-b-tarjeta pb-[max(0.75rem,env(safe-area-inset-bottom))]">{pie}</div>}
      </div>
    </div>
  );
}

/* ---------- Avisos y confirmaciones globales ---------- */
const UICtx = createContext(null);
export function UIProvider({ children }) {
  const [avisos, setAvisos] = useState([]);
  const [conf, setConf] = useState(null);
  const avisar = useCallback((texto, tono = 'ok') => { const id = Math.random(); setAvisos((a) => [...a, { id, texto, tono }]); setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tono === 'error' ? 6000 : 3200); }, []);
  const confirmar = useCallback((opts) => new Promise((res) => setConf({ ...opts, res })), []);
  const cerrar = (v) => { conf?.res(v); setConf(null); };
  return (
    <UICtx.Provider value={{ avisar, confirmar }}>
      {children}
      <div className="fixed z-[70] left-1/2 -translate-x-1/2 bottom-[calc(84px+env(safe-area-inset-bottom))] lg:bottom-6 flex flex-col gap-2 w-[min(440px,calc(100vw-2rem))]" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} role={a.tono === 'error' ? 'alert' : 'status'} className={cx('flex items-start gap-2 rounded-xl px-4 py-3 text-sm shadow-lg', a.tono === 'error' ? 'bg-burdeos text-crema' : 'bg-cacao text-crema')}>
            {a.tono === 'error' ? <AlertTriangle size={18} className="shrink-0 mt-0.5" /> : <Check size={18} className="shrink-0 mt-0.5" />}<span>{a.texto}</span>
          </div>
        ))}
      </div>
      <Modal abierto={!!conf} titulo={conf?.titulo || '¿Confirmar?'} onCerrar={() => cerrar(false)} ancho="max-w-md"
        pie={<><Boton variante="secundario" onClick={() => cerrar(false)}>Cancelar</Boton><Boton variante={conf?.peligro ? 'peligro' : 'primario'} onClick={() => cerrar(true)}>{conf?.boton || 'Confirmar'}</Boton></>}>
        <p className="text-[0.95rem] text-cacao">{conf?.texto}</p>
      </Modal>
    </UICtx.Provider>
  );
}
export const useUI = () => useContext(UICtx);

/* ---------- Menú de acciones por registro ---------- */
/** Con el rol «visor» solo quedan las acciones marcadas { lectura: true }; sin ninguna, no se muestra. */
export function MenuFila({ onEditar, onDuplicar, onEliminar, etiqueta = 'registro', extra = [] }) {
  const { puedeEditar } = usePermisos();
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return;
    const f = (e) => { if (!ref.current?.contains(e.target)) setAbierto(false); };
    const k = (e) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('pointerdown', f); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('pointerdown', f); document.removeEventListener('keydown', k); };
  }, [abierto]);
  const items = (puedeEditar ? [
    ...extra,
    onEditar && { texto: 'Editar', icono: Pencil, fn: onEditar },
    onDuplicar && { texto: 'Duplicar', icono: Copy, fn: onDuplicar },
    onEliminar && { texto: 'Eliminar', icono: Trash2, fn: onEliminar, peligro: true },
  ] : extra.filter((it) => it && it.lectura)).filter(Boolean);
  if (!items.length) return null;
  return (
    <div className="relative" ref={ref} onClick={(e) => e.stopPropagation()}>
      <BotonIcono icono={MoreVertical} etiqueta={`Acciones de ${etiqueta}`} aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto((a) => !a)} />
      {abierto && (
        <div role="menu" className="absolute right-0 top-11 z-30 min-w-[170px] rounded-xl border border-lino bg-superficie shadow-xl py-1">
          {items.map((it) => (
            <button key={it.texto} role="menuitem" type="button" onClick={() => { setAbierto(false); it.fn(); }} className={cx('w-full flex items-center gap-2.5 px-3.5 min-h-[42px] text-sm text-left hover:bg-burdeos-50', it.peligro ? 'text-burdeos' : 'text-cacao')}>
              {it.icono && <it.icono size={16} strokeWidth={1.8} />}{it.texto}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Varios ---------- */
export function KPI({ icono: Icono, etiqueta, valor, detalle, tono = 'normal', onClick }) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp onClick={onClick} className={cx('text-left bg-superficie border rounded-tarjeta shadow-suave p-4 flex gap-3 items-start min-w-0', tono === 'alerta' ? 'border-burdeos/40 bg-burdeos-50' : 'border-lino/60', onClick && 'hover:border-burdeos transition-colors')}>
      {Icono && <span className={cx('grid place-items-center w-10 h-10 rounded-xl shrink-0', tono === 'alerta' ? 'bg-burdeos text-crema' : 'bg-crema text-burdeos border border-lino/60')}><Icono size={19} strokeWidth={1.6} /></span>}
      <span className="min-w-0">
        <span className="block text-[0.66rem] font-semibold tracking-[0.14em] uppercase text-topo">{etiqueta}</span>
        <span className={cx('block font-sans font-semibold text-xl sm:text-2xl tabular-nums mt-0.5 truncate', tono === 'alerta' ? 'text-burdeos' : 'text-cacao')}>{valor}</span>
        {detalle && <span className="block text-[0.72rem] text-topo mt-0.5">{detalle}</span>}
      </span>
    </Comp>
  );
}
export function Vacio({ icono: Icono = Info, titulo, texto, accion }) {
  return (
    <div className="text-center py-10 px-4 border border-dashed border-lino rounded-tarjeta bg-superficie/60">
      <Icono className="mx-auto text-lino" size={34} strokeWidth={1.4} />
      <p className="font-serif text-xl text-burdeos mt-2">{titulo}</p>
      {texto && <p className="text-sm text-topo mt-1 max-w-sm mx-auto">{texto}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  );
}
export function Foto({ src, alt = '', className = '' }) {
  const [err, setErr] = useState(false);
  if (!src || err) return <div className={cx('grid place-items-center bg-crema text-lino', className)} aria-hidden><Emblema className="w-1/3 h-1/3 text-lino" /></div>;
  return <img src={src} alt={alt} loading="lazy" onError={() => setErr(true)} className={cx('object-cover', className)} />;
}

/** Lee una imagen del usuario y la reduce para guardarla sin llenar el almacenamiento. */
/** Foto «vista desde arriba»: recorte cuadrado centrado; conserva la transparencia de PNG/WebP. */
export function leerFotoCuadrada(file, lado = 640) {
  return new Promise((res, rej) => {
    if (!file || !file.type.startsWith('image/')) return rej(new Error('Elige una imagen (JPG, PNG o WebP).'));
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      const m = Math.min(img.width, img.height); const k = Math.min(1, lado / m);
      const c = document.createElement('canvas'); c.width = c.height = Math.round(m * k);
      c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      const alfa = /png|webp|svg/.test(file.type);
      res(alfa ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la imagen.')); };
    img.src = url;
  });
}
export function leerImagenReducida(file, max = 900, calidad = 0.72) {
  return new Promise((res, rej) => {
    if (!file || !file.type.startsWith('image/')) return rej(new Error('Elige una imagen (JPG, PNG o WebP).'));
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', calidad));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la imagen.')); };
    img.src = url;
  });
}
export function SubirFoto({ valor, onCambio, etiqueta = 'Foto', soloBoton = false }) {
  const { avisar } = useUI();
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      {!soloBoton && <Foto src={valor} className="w-20 h-20 rounded-xl border border-lino" />}
      <div className={cx('flex gap-1.5', soloBoton ? 'flex-row items-center gap-3' : 'flex-col')}>
        <label htmlFor={id} className="inline-flex items-center justify-center min-h-[40px] px-3 rounded-xl border border-burdeos/70 text-burdeos text-xs font-semibold cursor-pointer hover:bg-burdeos-50">{valor ? 'Cambiar foto' : `Subir ${etiqueta.toLowerCase()}`}</label>
        <input id={id} type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { onCambio(await leerImagenReducida(f)); } catch (err) { avisar(err.message, 'error'); } }} />
        {valor && <button type="button" className="text-xs text-topo underline text-left" onClick={() => onCambio('')}>Quitar foto</button>}
      </div>
    </div>
  );
}
