/* =========================================================
   Vista cenital de la caja (estilo caja de bombones)
   Cada pieza se dibuja vista desde arriba dentro de su
   capacillo de papel. El aspecto de cada receta es editable
   (forma, cobertura, decoración, sello) o se puede subir una
   foto propia tomada desde arriba.
   ========================================================= */
import { useId } from 'react';
import { Camera } from 'lucide-react';
import { Emblema, Interruptor, leerFotoCuadrada, useUI, cx } from './ui.jsx';

export const FORMAS = [['cuadrado', 'Cuadrado'], ['redondo', 'Redondo'], ['concha', 'Concha']];
export const DECORACIONES = [['ninguna', 'Lisa'], ['pistacho', 'Pistacho'], ['caramelo', 'Caramelo'], ['frambuesa', 'Frambuesa'], ['cacao', 'Cacao'], ['oro', 'Hoja de oro'], ['nueces', 'Nueces']];

/** Aspecto por defecto según el nombre (las recetas nuevas empiezan con esto y se puede cambiar). */
export function vistaPorDefecto(nombre = '') {
  const n = nombre.toLowerCase();
  if (n.includes('perle') || n.includes('tiramis')) return { forma: 'redondo', cubierta: '#7a4b31', decoracion: 'cacao', acento: '#4a2a1a', sello: false };
  if (n.includes('coquille')) return { forma: 'concha', cubierta: '#d8b57a', decoracion: n.includes('pistach') ? 'pistacho' : 'ninguna', acento: '#9aa84f', sello: false };
  if (n.includes('pistach')) return { forma: 'cuadrado', cubierta: '#c3c27c', decoracion: 'pistacho', acento: '#7f9a3a', sello: false };
  if (n.includes('caramel')) return { forma: 'cuadrado', cubierta: '#f1e4c2', decoracion: 'caramelo', acento: '#b06b2a', sello: false };
  if (n.includes('framb') || n.includes('fresa') || n.includes('rasp')) return { forma: 'cuadrado', cubierta: '#f3e8cf', decoracion: 'frambuesa', acento: '#b3243f', sello: false };
  if (n.includes('choco') || n.includes('cacao')) return { forma: 'cuadrado', cubierta: '#5a3423', decoracion: 'oro', acento: '#C5A059', sello: true };
  return { forma: 'cuadrado', cubierta: '#efe2c4', decoracion: 'ninguna', acento: '#C5A059', sello: true };
}
export const vistaDe = (receta) => ({ ...vistaPorDefecto(receta?.nombre), ...(receta?.vista || {}) });

/* Pseudoaleatorio determinista: cada pieza varía un poco pero no "baila" al re-renderizar */
function rng(semilla) { let s = semilla * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
function mezclar(hex, k) { // k>0 aclara, k<0 oscurece
  const n = parseInt(hex.replace('#', ''), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const r = c.map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return `#${r.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function Decoracion({ tipo, acento, cubierta, aleatorio, forma }) {
  const R = aleatorio;
  const dentro = (x, y) => (forma === 'redondo' ? (x - 50) ** 2 + (y - 50) ** 2 < 29 ** 2 : x > 19 && x < 81 && y > 19 && y < 81);
  const puntos = (n, centro = false) => { const out = []; let g = 0; while (out.length < n && g++ < n * 10) { const k = centro ? 0.62 : 1; const x = 50 + (R() - 0.5) * 64 * k; const y = 50 + (R() - 0.5) * 64 * k; if (dentro(x, y)) out.push([x, y]); } return out; };
  switch (tipo) {
    case 'pistacho':
      return <g>{puntos(26, true).map(([x, y], i) => { const s = 1.3 + R() * 2.4; const a = R() * 180; const piel = R() > 0.78; const col = piel ? '#7a5a3a' : ['#86a33f', '#a3bd55', '#c2d27a', '#6f8c2e'][Math.floor(R() * 4)]; return <polygon key={i} points={`${x - s},${y} ${x - s * 0.2},${y - s * 0.85} ${x + s},${y - s * 0.1} ${x + s * 0.3},${y + s * 0.8}`} fill={col} stroke={piel ? 'none' : '#5f7a25'} strokeWidth="0.25" transform={`rotate(${a} ${x} ${y})`} />; })}</g>;
    case 'caramelo': {
      const o = R() * 8 - 4;
      return <g fill="none" stroke={acento} strokeLinecap="round" strokeLinejoin="round">
        {[0, 1, 2, 3, 4].map((i) => { const y0 = 22 + i * 13 + o; return <path key={i} d={`M16 ${y0 + 14} C 30 ${y0 + 6 + R() * 6}, 44 ${y0 + 2 + R() * 6}, 58 ${y0 - 4 + R() * 6} S 78 ${y0 - 10 + R() * 4}, 86 ${y0 - 14}`} strokeWidth={0.9 + R() * 0.8} opacity={0.75 + R() * 0.2} />; })}
        {puntos(7).map(([x, y], i) => <rect key={`s${i}`} x={x} y={y} width={0.9 + R()} height={0.9 + R()} fill="#fffaf0" stroke="none" opacity="0.95" transform={`rotate(${R() * 90} ${x} ${y})`} />)}
      </g>;
    }
    case 'frambuesa': {
      const o = R() * 10 - 5;
      const claro = mezclar(acento, 0.35);
      return <g fill="none" strokeLinecap="round">
        <path d={`M14 ${36 + o} C 30 ${22 + o}, 42 ${52 + o}, 56 ${36 + o} S 76 ${30 + o}, 88 ${42 + o}`} stroke={acento} strokeWidth="4" opacity="0.75" />
        <path d={`M14 ${60 - o} C 28 ${72 - o}, 46 ${48 - o}, 60 ${62 - o} S 80 ${72 - o}, 88 ${58 - o}`} stroke={claro} strokeWidth="3" opacity="0.7" />
        {[30, 44, 58, 72].map((x, i) => <path key={i} d={`M${x} 14 Q ${x + 4 + R() * 4} 50 ${x - 2} 88`} stroke={i % 2 ? acento : claro} strokeWidth="0.8" opacity="0.55" />)}
        {puntos(5).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={0.8 + R() * 1.1} fill={mezclar(acento, -0.15)} stroke="none" opacity="0.85" />)}
      </g>;
    }
    case 'cacao':
      return <g>{puntos(70).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={0.35 + R() * 0.7} fill={i % 3 ? acento : mezclar(cubierta, -0.35)} opacity={0.35 + R() * 0.4} />)}</g>;
    case 'oro': {
      const x = 40 + R() * 16; const y = 40 + R() * 16;
      return <polygon points={`${x},${y - 5} ${x + 6},${y - 2} ${x + 4},${y + 4} ${x - 3},${y + 5} ${x - 5},${y - 1}`} fill={acento} opacity="0.95" transform={`rotate(${R() * 90} ${x} ${y})`} />;
    }
    case 'nueces':
      return <g>{puntos(6).map(([x, y], i) => <path key={i} d={`M${x - 3} ${y} q 1.5 -3.5 3.5 -1.5 q 2.5 -2 3.5 1 q -1 3.5 -3.5 2.5 q -2.5 1.8 -3.5 -2z`} fill={['#b26b25', '#c98a3a', '#8e4f1b'][i % 3]} stroke="#6b3a12" strokeWidth="0.3" />)}</g>;
    default: return null;
  }
}

/** Una pieza dentro de su capacillo, vista desde arriba. */
export function PiezaArriba({ receta, semilla = 1, vacia = false, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const v = vistaDe(receta);
  const R = rng(semilla + (receta?.nombre?.length || 0) * 31);
  const redondo = v.forma === 'redondo';
  const pliegues = 28;
  return (
    <div className={cx('relative aspect-square', className)}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" aria-hidden="true">
        <defs>
          <radialGradient id={`cap${uid}`} cx="50%" cy="45%" r="60%"><stop offset="0" stopColor="#3a2318" /><stop offset="1" stopColor="#24140d" /></radialGradient>
          <linearGradient id={`cub${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={mezclar(v.cubierta, 0.22)} /><stop offset="0.55" stopColor={v.cubierta} /><stop offset="1" stopColor={mezclar(v.cubierta, -0.18)} /></linearGradient>
          <radialGradient id={`esf${uid}`} cx="38%" cy="34%" r="70%"><stop offset="0" stopColor={mezclar(v.cubierta, 0.35)} /><stop offset="0.6" stopColor={v.cubierta} /><stop offset="1" stopColor={mezclar(v.cubierta, -0.35)} /></radialGradient>
          <filter id={`som${uid}`} x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0.8" dy="1.6" stdDeviation="1.6" floodColor="#000" floodOpacity="0.45" /></filter>
          <clipPath id={`clip${uid}`}>{redondo ? <circle cx="50" cy="50" r="31" /> : v.forma === 'concha' ? <ellipse cx="50" cy="50" rx="33" ry="27" /> : <rect x="16" y="16" width="68" height="68" rx="6" />}</clipPath>
          <clipPath id={`cc${uid}`}>{redondo ? <circle cx="50" cy="50" r="44" /> : <rect x="6" y="6" width="88" height="88" rx="9" />}</clipPath>
          <linearGradient id={`bis${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.55" /><stop offset="0.5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.28" /></linearGradient>
        </defs>
        {!vacia && receta?.fotoArriba && receta?.fotoCompleta ? (
          <g><clipPath id={`fc${uid}`}><rect x="2" y="2" width="96" height="96" rx="8" /></clipPath><image href={receta.fotoArriba} x="2" y="2" width="96" height="96" preserveAspectRatio="xMidYMid slice" clipPath={`url(#fc${uid})`} /></g>
        ) : <>
        {/* Capacillo plisado */}
        {redondo
          ? <circle cx="50" cy="50" r="44" fill={`url(#cap${uid})`} />
          : <rect x="6" y="6" width="88" height="88" rx="9" fill={`url(#cap${uid})`} />}
        <g stroke="#6b4632" strokeWidth="0.7" opacity="0.6" clipPath={`url(#cc${uid})`}>
          {Array.from({ length: pliegues }).map((_, i) => { const a = (i / pliegues) * Math.PI * 2; const r1 = 33; const r2 = 70; return <line key={i} x1={50 + Math.cos(a) * r1} y1={50 + Math.sin(a) * r1} x2={50 + Math.cos(a) * r2} y2={50 + Math.sin(a) * r2} />; })}
        </g>
        {!vacia && receta && (
          <g>
            {receta.fotoArriba ? (
              <g filter={`url(#som${uid})`}><image href={receta.fotoArriba} x="15" y="15" width="70" height="70" preserveAspectRatio="xMidYMid slice" clipPath={`url(#clip${uid})`} /></g>
            ) : redondo ? (
              <g filter={`url(#som${uid})`}><circle cx="50" cy="50" r="31" fill={`url(#esf${uid})`} /></g>
            ) : v.forma === 'concha' ? (
              <g filter={`url(#som${uid})`}>
                <ellipse cx="50" cy="50" rx="33" ry="27" fill={`url(#cub${uid})`} />
                <g stroke={mezclar(v.cubierta, -0.25)} strokeWidth="0.9" fill="none" opacity="0.7">{[-24, -16, -8, 0, 8, 16, 24].map((dx) => <path key={dx} d={`M50 72 Q ${50 + dx * 0.6} 50 ${50 + dx} 28`} />)}</g>
              </g>
            ) : (
              <g><g filter={`url(#som${uid})`}><rect x="16" y="16" width="68" height="68" rx="6" fill={`url(#cub${uid})`} /></g>
              <rect x="16.6" y="16.6" width="66.8" height="66.8" rx="5.6" fill="none" stroke={`url(#bis${uid})`} strokeWidth="1.3" /></g>
            )}
            {!receta.fotoArriba && (
              <g clipPath={`url(#clip${uid})`}>
                <Decoracion tipo={v.decoracion} acento={v.acento} cubierta={v.cubierta} aleatorio={R} forma={v.forma} />
                {/* Brillo */}
                {redondo ? <ellipse cx="39" cy="36" rx="10" ry="5.5" fill="#fff" opacity="0.2" transform="rotate(-30 39 36)" />
                  : <path d="M18 28 Q 18 18 28 18 L 60 18 Q 40 25 18 44 Z" fill="#fff" opacity={v.decoracion === 'cacao' ? 0.06 : 0.18} />}
              </g>
            )}
          </g>
        )}
        </>}
      </svg>
      {!vacia && receta && v.sello && !receta.fotoArriba && (
        <span className="absolute inset-0 grid place-items-center pointer-events-none" style={{ color: mezclar(v.cubierta, -0.38) }}>
          <Emblema className={cx(redondo ? 'w-[34%] h-[34%]' : 'w-[40%] h-[40%]', 'opacity-80')} />
        </span>
      )}
    </div>
  );
}

const COLUMNAS = { 1: 1, 2: 2, 3: 3, 4: 2, 6: 3, 8: 4, 9: 3, 12: 4, 16: 4, 20: 5, 24: 6 };

/** Caja abierta vista desde arriba, con separadores y tapa. */
export function CajaArriba({ porciones = 6, piezas = [], extra = 0 }) {
  const total = Math.max(porciones, piezas.length);
  const cols = COLUMNAS[porciones] || Math.min(6, Math.ceil(Math.sqrt(porciones * 1.5)));
  return (
    <div className="relative rounded-[18px] p-[10px] shadow-[0_10px_28px_rgba(46,29,25,.22)]" style={{ background: 'linear-gradient(145deg,#f7f1e6 0%,#ece2d1 60%,#e2d5c0 100%)' }}>
      {/* borde interior de la caja */}
      <div className="rounded-[10px] p-[5px]" style={{ background: '#f3ece0', boxShadow: 'inset 0 2px 6px rgba(46,29,25,.18)' }}>
        <div className="grid gap-[5px]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
          {Array.from({ length: total }).map((_, i) => (
            <div key={i} className={cx('rounded-[5px] p-[3%]', i >= porciones && 'ring-2 ring-burdeos')} style={{ background: 'linear-gradient(160deg,#e4d8c5,#d9cab3)', boxShadow: 'inset 0 1px 3px rgba(46,29,25,.22)' }}>
              <PiezaArriba receta={piezas[i]} semilla={i + 1} vacia={!piezas[i]} />
            </div>
          ))}
        </div>
      </div>
      {extra > 0 && <p className="sr-only">{extra} piezas de más</p>}
    </div>
  );
}

/** Subir / cambiar / quitar la foto «vista desde arriba» de una receta. */
export function FotoArriba({ receta, onCambio, compacto = false }) {
  const { avisar } = useUI();
  const subir = async (f) => { if (!f) return; try { onCambio({ fotoArriba: await leerFotoCuadrada(f) }); avisar('Foto desde arriba actualizada.'); } catch (e) { avisar(e.message, 'error'); } };
  const entrada = <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; subir(f); }} />;
  if (compacto) return (
    <label className="relative block w-12 h-12 shrink-0 rounded-lg cursor-pointer group" title={receta.fotoArriba ? 'Cambiar foto desde arriba' : 'Subir foto desde arriba'} aria-label={`${receta.fotoArriba ? 'Cambiar' : 'Subir'} foto desde arriba de ${receta.nombre}`}>
      <span className="block rounded-lg p-0.5" style={{ background: 'linear-gradient(160deg,#e4d8c5,#d9cab3)' }}><PiezaArriba receta={receta} semilla={3} /></span>
      <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-burdeos text-crema grid place-items-center shadow group-hover:scale-110 transition-transform"><Camera size={11} /></span>
      {entrada}
    </label>
  );
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-burdeos/60 text-burdeos text-sm font-semibold cursor-pointer hover:bg-burdeos-50"><Camera size={16} />{receta.fotoArriba ? 'Cambiar foto' : 'Subir foto desde arriba'}{entrada}</label>
        {receta.fotoArriba && <button type="button" className="text-xs text-topo underline min-h-[40px]" onClick={() => onCambio({ fotoArriba: '', fotoCompleta: false })}>Quitar foto (volver al dibujo)</button>}
      </div>
      {receta.fotoArriba && <Interruptor marcado={!!receta.fotoCompleta} onCambio={(v) => onCambio({ fotoCompleta: v })} etiqueta="La foto ya incluye el capacillo (mostrarla completa)" />}
      <p className="text-[0.7rem] text-topo">Toma la foto justo desde arriba, centrada y con buena luz. Se recorta cuadrada. Un PNG sin fondo queda mejor. Apagado: la foto va dentro de un capacillo dibujado. Encendido: la foto ocupa todo el espacio.</p>
    </div>
  );
}
