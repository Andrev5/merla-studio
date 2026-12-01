import { useEffect, useMemo, useState } from 'react';
import { Plus, ArrowLeft, Trash2, ChevronUp, ChevronDown, FlaskConical, BookOpen, Copy, Info, Play } from 'lucide-react';
import { useStore, nuevoId } from '../data/store.jsx';
import { usePermisos } from '../data/sesion.jsx';
import { sellosDe } from '../data/seed.js';
import { useNav } from '../App.jsx';
import { Encabezado, Tarjeta, TituloTarjeta, Boton, BotonIcono, Insignia, Campo, Entrada, Selector, Texto, NumeroEntrada, Contador, Interruptor, Modal, MenuFila, Pestanas, Vacio, Foto, SubirFoto, Segmentado, useUI, cx } from '../components/ui.jsx';
import { costearReceta, verificarStock, unidadesPara, precioParaMargen, fmtUSD, fmtPct, fmtNum, fmtFecha, hoyISO, r2, mon } from '../lib/calc.js';
import { Escalador, ResumenLote, Verificacion } from '../components/lote.jsx';
import { PiezaArriba, FotoArriba, FORMAS, DECORACIONES, vistaDe, vistaPorDefecto } from '../components/caja.jsx';

export default function Recetas() {
  const { state } = useStore();
  const nav = useNav();
  const [tab, setTab] = useState(nav.params.tab || 'recetas');
  const [sel, setSel] = useState(nav.params.recetaId || null);
  const { puedeEditar, veFinanzas } = usePermisos();
  const receta = state.recetas.find((r) => r.id === sel);
  if (receta) return puedeEditar ? <DetalleReceta receta={receta} onVolver={() => setSel(null)} onAbrir={setSel} /> : <FichaReceta receta={receta} onVolver={() => setSel(null)} onAbrir={setSel} />;
  return (
    <>
      <Encabezado sello={sellosDe(state.ajustes).recetas} titulo={veFinanzas ? 'Recetas y costos' : 'Recetas'} subtitulo={veFinanzas ? 'Fichas editables, calculadora de precio y cuaderno de desarrollos.' : 'Fichas de receta y cuaderno de desarrollos.'} />
      <Pestanas valor={tab} onCambio={setTab} opciones={[{ valor: 'recetas', texto: veFinanzas ? 'Recetas y costos' : 'Recetas', n: state.recetas.length }, { valor: 'lab', texto: `${sellosDe(state.ajustes).recetas} · desarrollos`, n: state.lab.length }]} />
      {tab === 'recetas' ? <ListaRecetas onAbrir={setSel} /> : <Lab onAbrirReceta={setSel} />}
    </>
  );
}

function plantillaReceta(ajustes) {
  return { nombre: 'Nueva receta', coleccion: '', foto: '', version: 'Prueba 01', rendimiento: 12, precio: 0, horas: 0, tarifaHora: '', empaqueExtra: 0, empaques: [], ingredientes: [], pasos: [{ id: nuevoId('paso'), texto: 'Pesar ingredientes' }], activo: false, notas: '' };
}

function ListaRecetas({ onAbrir }) {
  const { state, add, remove, duplicate } = useStore();
  const { confirmar, avisar } = useUI();
  const { puedeEditar, veFinanzas } = usePermisos();
  const [col, setCol] = useState('Todas');
  const colecciones = ['Todas', ...new Set(state.recetas.map((r) => r.coleccion).filter(Boolean))];
  const lista = state.recetas.filter((r) => col === 'Todas' || r.coleccion === col);
  return (
    <>
      <div className="flex flex-wrap gap-2 items-center justify-between mb-4">
        <Segmentado etiqueta="Colección" opciones={colecciones} valor={col} onCambio={setCol} className="overflow-x-auto max-w-full" />
        {puedeEditar && <Boton icono={Plus} onClick={() => { const r = add('recetas', plantillaReceta(state.ajustes)); onAbrir(r.id); }}>Nueva receta</Boton>}
      </div>
      {!lista.length ? <Vacio icono={BookOpen} titulo="Sin recetas" texto="Crea tu primera ficha de receta." /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((r) => { const c = costearReceta(r, state.ingredientes, state.ajustes); return (
            <Tarjeta key={r.id} className="overflow-hidden flex flex-col">
              <button onClick={() => onAbrir(r.id)} className="text-left"><Foto src={r.foto} alt={r.nombre} className="w-full h-40" /></button>
              <div className="p-4 flex-1 flex flex-col gap-2">
                <div className="flex items-start gap-2">
                  <button onClick={() => onAbrir(r.id)} className="flex-1 min-w-0 text-left"><h3 className="font-serif text-2xl font-semibold text-burdeos leading-tight">{r.nombre}</h3><p className="text-xs text-topo">{r.coleccion || 'Sin colección'} · {r.version} · {r.rendimiento} u</p></button>
                  <MenuFila etiqueta={r.nombre} onEditar={() => onAbrir(r.id)} onDuplicar={() => { duplicate('recetas', r.id); avisar('Receta duplicada.'); }} onEliminar={async () => { if (await confirmar({ titulo: `Eliminar «${r.nombre}»`, texto: 'Se eliminará la ficha. Los pedidos antiguos conservan su texto.', boton: 'Eliminar', peligro: true })) remove('recetas', r.id); }} />
                </div>
                {!veFinanzas ? <p className="text-xs text-topo mt-auto">{r.ingredientes?.length || 0} ingredientes · {r.pasos?.length || 0} pasos{r.activo ? ' · en catálogo' : ''}</p> : <div className="grid grid-cols-3 gap-2 text-center mt-auto">
                  <div className="rounded-xl bg-crema py-2"><p className="text-[0.62rem] uppercase tracking-wider text-topo">Costo/u</p><p className="font-semibold tabular-nums text-sm">{fmtUSD(c.costoUnidad)}</p></div>
                  <div className="rounded-xl bg-crema py-2"><p className="text-[0.62rem] uppercase tracking-wider text-topo">Precio</p><p className="font-semibold tabular-nums text-sm">{r.precio ? fmtUSD(r.precio) : '—'}</p></div>
                  <div className={cx('rounded-xl py-2', c.margen == null ? 'bg-crema' : c.margen < 0.3 ? 'bg-burdeos-50' : 'bg-salvia-claro')}><p className="text-[0.62rem] uppercase tracking-wider text-topo">Margen</p><p className="font-semibold tabular-nums text-sm">{fmtPct(c.margen, 0)}</p></div>
                </div>}
              </div>
            </Tarjeta>
          ); })}
        </div>
      )}
    </>
  );
}

/* =========================================================
   Ficha de receta + calculadora en tiempo real
   ========================================================= */
function DetalleReceta({ receta: r, onVolver, onAbrir }) {
  const { state, update, add, duplicate } = useStore();
  const { avisar } = useUI();
  const [escalar, setEscalar] = useState(true);
  const [margenObj, setMargenObj] = useState(() => Number(state.ajustes.margenObjetivo) || 60);
  const c = useMemo(() => costearReceta(r, state.ingredientes, state.ajustes), [r, state.ingredientes, state.ajustes]);
  const set = (patch) => update('recetas', r.id, patch);
  const setLinea = (i, k, v) => set({ ingredientes: r.ingredientes.map((l, j) => { if (j !== i) return l; const n = { ...l, [k]: v }; if (k === 'ingredienteId') { const ing = state.ingredientes.find((g) => g.id === v); if (ing && !unidadesPara(ing).includes(n.unidad)) n.unidad = ing.unidad; } return n; }) });
  const cambiarRendimiento = (nuevo) => {
    const n = Math.max(1, Number(nuevo) || 1); const f = n / Math.max(1, Number(r.rendimiento) || 1);
    set(escalar ? { rendimiento: n, ingredientes: r.ingredientes.map((l) => ({ ...l, cantidad: r2(Number(l.cantidad) * f) })), empaques: (r.empaques || []).map((e) => ({ ...e, cantidad: r2(Number(e.cantidad) * f) })) } : { rendimiento: n });
  };
  const nuevaPrueba = () => {
    const m = /(\d+)\s*$/.exec(r.version || ''); const sig = `Prueba ${String((m ? Number(m[1]) : 0) + 1).padStart(2, '0')}`;
    const copia = duplicate('recetas', r.id, { nombre: r.nombre, version: sig, activo: false });
    onAbrir(copia.id);
    add('lab', { recetaId: copia.id, nombre: r.nombre, prueba: (m ? Number(m[1]) : 0) + 1, fecha: hoyISO(), textura: '', sabor: '', presentacion: '', notas: `Nueva prueba a partir de ${r.version}.`, estado: 'En desarrollo', foto: r.foto });
    avisar(`${sig} creada y registrada en ${sellosDe(state.ajustes).recetas}.`);
  };
  const versiones = state.recetas.filter((x) => x.nombre === r.nombre);
  const empaquesInv = state.ingredientes.filter((i) => i.categoria === 'Empaque' || i.categoria === 'Decoración');
  const colecciones = [...new Set([...state.colecciones.map((x) => x.nombre), ...state.recetas.map((x) => x.coleccion)].filter(Boolean))];

  return (
    <>
      <button onClick={onVolver} className="inline-flex items-center gap-1.5 text-sm text-topo hover:text-burdeos mb-3 min-h-[40px]"><ArrowLeft size={16} />Recetas</button>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
        <div className="flex flex-col gap-5 min-w-0">
          <Tarjeta className="p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="sm:w-56 shrink-0"><Foto src={r.foto} alt={r.nombre} className="w-full h-44 rounded-2xl" /><div className="mt-2"><SubirFoto soloBoton valor={r.foto} onCambio={(v) => set({ foto: v })} /></div></div>
              <div className="flex-1 min-w-0 grid gap-3">
                <Campo etiqueta="Nombre del postre"><Entrada value={r.nombre} onChange={(e) => set({ nombre: e.target.value })} className="font-serif text-2xl font-semibold text-burdeos" /></Campo>
                <div className="grid grid-cols-2 gap-3">
                  <Campo etiqueta="Colección"><Entrada list="lista-colecciones" value={r.coleccion || ''} onChange={(e) => set({ coleccion: e.target.value })} /></Campo>
                  <datalist id="lista-colecciones">{colecciones.map((x) => <option key={x} value={x} />)}</datalist>
                  <Campo etiqueta="Versión">
                    <Selector value={r.id} onChange={(e) => { const v = state.recetas.find((x) => x.id === e.target.value); if (v) onAbrir(v.id); }}>
                      {versiones.map((v) => <option key={v.id} value={v.id}>{v.version}</option>)}
                    </Selector>
                  </Campo>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <Campo etiqueta="Rendimiento (unidades)"><Contador valor={r.rendimiento} onCambio={cambiarRendimiento} min={1} etiqueta="Rendimiento en unidades" /></Campo>
                  <Interruptor marcado={escalar} onCambio={setEscalar} etiqueta="Escalar cantidades" />
                </div>
                <div className="flex flex-wrap gap-2 items-center">
                  <Interruptor marcado={r.activo} onCambio={(v) => set({ activo: v })} etiqueta="Disponible en el catálogo" />
                  <Boton variante="suave" tam="sm" icono={FlaskConical} onClick={nuevaPrueba}>Nueva prueba</Boton>
                  <Campo etiqueta="Nombre de la versión" className="w-36"><Entrada value={r.version} onChange={(e) => set({ version: e.target.value })} /></Campo>
                </div>
              </div>
            </div>
          </Tarjeta>

          <Tarjeta className="p-4 sm:p-5">
            <TituloTarjeta accion={<Boton tam="sm" variante="suave" icono={Plus} onClick={() => set({ ingredientes: [...r.ingredientes, { id: nuevoId('rl'), ingredienteId: '', cantidad: 0, unidad: 'g' }] })}>Ingrediente</Boton>}>Ingredientes del lote</TituloTarjeta>
            <div className="scroll-x">
              <table className="tabla min-w-[620px]">
                <thead><tr><th>Ingrediente</th><th>Cantidad</th><th>Unidad</th><th className="n">Costo unitario</th><th className="n">Costo total</th><th><span className="sr-only">Quitar</span></th></tr></thead>
                <tbody>
                  {r.ingredientes.map((l, i) => { const x = c.lineas[i]; return (
                    <tr key={l.id}>
                      <td><Selector aria-label={`Ingrediente ${i + 1}`} value={l.ingredienteId} onChange={(e) => setLinea(i, 'ingredienteId', e.target.value)} className="min-w-[180px]" aria-invalid={!l.ingredienteId}><option value="">— Elegir —</option>{state.ingredientes.filter((g) => g.categoria !== 'Empaque').map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}</Selector></td>
                      <td><NumeroEntrada aria-label="Cantidad" valor={l.cantidad} onCambio={(v) => setLinea(i, 'cantidad', v)} className="min-w-[6rem] w-24" /></td>
                      <td><Selector aria-label="Unidad" value={l.unidad} onChange={(e) => setLinea(i, 'unidad', e.target.value)} className="min-w-[5.75rem] !pr-7">{unidadesPara(x?.ing).map((u) => <option key={u}>{u}</option>)}</Selector></td>
                      <td className="n text-topo">{x?.ing ? `${fmtUSD(x.costoUnit, 4)} / ${x.ing.unidad}` : '—'}</td>
                      <td className="n font-semibold">{x?.error ? <span className="text-burdeos text-xs">{x.error}</span> : fmtUSD(x?.costo)}</td>
                      <td><BotonIcono icono={Trash2} etiqueta="Quitar ingrediente" onClick={() => set({ ingredientes: r.ingredientes.filter((_, j) => j !== i) })} /></td>
                    </tr>
                  ); })}
                  {!r.ingredientes.length && <tr><td colSpan={6} className="text-center text-topo py-6">Añade ingredientes del inventario.</td></tr>}
                </tbody>
                <tfoot><tr><td colSpan={4} className="text-right font-semibold pt-3">Ingredientes</td><td className="n font-semibold pt-3">{fmtUSD(c.costoIngredientes)}</td><td /></tr></tfoot>
              </table>
            </div>
            <p className="text-xs text-topo mt-2 flex gap-1.5"><Info size={14} className="shrink-0" />El costo unitario viene del inventario (costo promedio de tus compras). Si cambia el precio de un ingrediente, la receta se actualiza sola.</p>
          </Tarjeta>

          <Tarjeta className="p-4 sm:p-5">
            <TituloTarjeta accion={<Boton tam="sm" variante="suave" icono={Plus} onClick={() => set({ empaques: [...(r.empaques || []), { id: nuevoId('emp'), ingredienteId: '', cantidad: r.rendimiento }] })}>Empaque</Boton>}>Empaque y mano de obra</TituloTarjeta>
            <div className="flex flex-col gap-2">
              {(r.empaques || []).map((e, i) => { const x = c.empaques[i]; return (
                <div key={e.id || i} className="grid grid-cols-12 gap-2 items-end">
                  <Campo etiqueta="Material" className="col-span-7 sm:col-span-6"><Selector value={e.ingredienteId} onChange={(ev) => set({ empaques: r.empaques.map((y, j) => (j === i ? { ...y, ingredienteId: ev.target.value } : y)) })}><option value="">— Elegir —</option>{empaquesInv.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}</Selector></Campo>
                  <Campo etiqueta="Cantidad por lote" className="col-span-3"><NumeroEntrada valor={e.cantidad} onCambio={(v) => set({ empaques: r.empaques.map((y, j) => (j === i ? { ...y, cantidad: v } : y)) })} /></Campo>
                  <p className="col-span-1 sm:col-span-2 text-right text-sm tabular-nums pb-3">{fmtUSD(x?.costo)}</p>
                  <div className="col-span-1 flex justify-end"><BotonIcono icono={Trash2} etiqueta="Quitar empaque" onClick={() => set({ empaques: r.empaques.filter((_, j) => j !== i) })} /></div>
                </div>
              ); })}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-1">
                <Campo etiqueta={`Otro empaque o decoración (${mon()}/lote)`}><NumeroEntrada valor={r.empaqueExtra} onCambio={(v) => set({ empaqueExtra: v })} paso="0.01" /></Campo>
                <Campo etiqueta="Horas de trabajo por lote"><NumeroEntrada valor={r.horas} onCambio={(v) => set({ horas: v })} paso="0.25" /></Campo>
                <Campo etiqueta={`Tarifa por hora (${mon()})`} ayuda={r.tarifaHora === '' ? `Usa la de Ajustes: ${fmtUSD(state.ajustes.tarifaHora)}` : 'Propia de esta receta'}><NumeroEntrada valor={r.tarifaHora} onCambio={(v) => set({ tarifaHora: v })} paso="0.5" placeholder={String(state.ajustes.tarifaHora)} /></Campo>
              </div>
            </div>
          </Tarjeta>

          <VistaCaja receta={r} set={set} />
          <SimuladorLote receta={r} />
          <Pasos receta={r} set={set} />
          <Tarjeta className="p-4 sm:p-5"><Campo etiqueta="Notas de la receta"><Texto value={r.notas || ''} onChange={(e) => set({ notas: e.target.value })} /></Campo></Tarjeta>
        </div>

        {/* Calculadora */}
        <aside className="lg:sticky lg:top-5">
          <Tarjeta className="p-5 border-burdeos/30">
            <h2 className="font-serif text-2xl font-semibold text-burdeos text-center border border-burdeos/40 rounded-full py-1 mb-4">Calculadora de precio</h2>
            <dl className="text-sm divide-y divide-lino/60">
              {[['Ingredientes', c.costoIngredientes], ['Empaque', c.costoEmpaque], ['Mano de obra', c.costoManoObra]].map(([t, v]) => <div key={t} className="flex justify-between py-2"><dt>{t}</dt><dd className="tabular-nums">{fmtUSD(v)}</dd></div>)}
              <div className="flex justify-between py-2.5 font-semibold text-base"><dt>Costo total del lote</dt><dd className="tabular-nums">{fmtUSD(c.costoTotal)}</dd></div>
              <div className="flex justify-between py-2"><dt>Costo por unidad <span className="text-topo">({r.rendimiento} u)</span></dt><dd className="tabular-nums font-semibold">{fmtUSD(c.costoUnidad)}</dd></div>
            </dl>
            <div className="rounded-2xl bg-burdeos-50 p-3 mt-3">
              <Campo etiqueta={`Precio de venta por unidad (${mon()})`}><NumeroEntrada valor={r.precio} onCambio={(v) => set({ precio: v })} paso="0.05" className="text-lg font-semibold text-center" /></Campo>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <div className={cx('rounded-xl p-3 text-center', c.margen == null ? 'bg-crema' : c.margen < 0 ? 'bg-burdeos text-crema' : c.margen < 0.3 ? 'bg-ambar-claro' : 'bg-oro-claro')}><p className="text-[0.66rem] uppercase tracking-wider opacity-80">Margen</p><p className="text-xl font-semibold tabular-nums">{fmtPct(c.margen)}</p></div>
              <div className={cx('rounded-xl p-3 text-center', c.ganancia == null ? 'bg-crema' : c.ganancia < 0 ? 'bg-burdeos text-crema' : 'bg-salvia-claro text-salvia-oscuro')}><p className="text-[0.66rem] uppercase tracking-wider opacity-80">Ganancia/u</p><p className="text-xl font-semibold tabular-nums">{fmtUSD(c.ganancia)}</p></div>
            </div>
            {c.ganancia != null && <p className="text-xs text-topo mt-2 text-center">Ganancia del lote completo: <strong className="text-cacao">{fmtUSD(c.ganancia * r.rendimiento)}</strong> · markup {fmtPct(c.markup, 0)}</p>}
            <div className="mt-4 pt-4 border-t border-lino/60">
              <p className="text-xs font-semibold mb-2">Precio sugerido para un margen de</p>
              <div className="flex items-center gap-2">
                <NumeroEntrada aria-label="Margen objetivo en porcentaje" valor={margenObj} onCambio={setMargenObj} className="w-20" /> <span className="text-sm">%</span>
                <span className="ml-auto font-semibold tabular-nums">{fmtUSD(precioParaMargen(c.costoUnidad, Number(margenObj) / 100))}</span>
                <Boton tam="sm" variante="secundario" disabled={precioParaMargen(c.costoUnidad, Number(margenObj) / 100) == null} onClick={() => set({ precio: precioParaMargen(c.costoUnidad, Number(margenObj) / 100) })}>Usar</Boton>
              </div>
              <p className="text-[0.7rem] text-topo mt-2">Margen = ganancia ÷ precio. Es utilidad bruta: no incluye gastos fijos ni impuestos.</p>
            </div>
            {c.errores.length > 0 && <p className="text-xs text-burdeos mt-3" role="alert">{c.errores[0]}</p>}
          </Tarjeta>
        </aside>
      </div>
    </>
  );
}

/* =========================================================
   Ficha de solo lectura (rol «visor»): ingredientes, empaque,
   pasos y cálculo de un lote con su stock. Sin costos ni precios.
   ========================================================= */
function FichaReceta({ receta: r, onVolver, onAbrir }) {
  const { state } = useStore();
  const [unidades, setUnidades] = useState(Number(r.rendimiento) || 1);
  useEffect(() => { setUnidades(Number(r.rendimiento) || 1); }, [r.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = useMemo(() => verificarStock(r, unidades, state.ingredientes), [r, unidades, state.ingredientes]);
  const ing = (id) => state.ingredientes.find((g) => g.id === id);
  const versiones = state.recetas.filter((x) => x.nombre === r.nombre);
  return (
    <>
      <button onClick={onVolver} className="inline-flex items-center gap-1.5 text-sm text-topo hover:text-burdeos mb-3 min-h-[40px]"><ArrowLeft size={16} />Recetas</button>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start">
        <div className="flex flex-col gap-5 min-w-0">
          <Tarjeta className="p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row gap-4">
              <Foto src={r.foto} alt={r.nombre} className="w-full sm:w-48 h-44 rounded-2xl shrink-0" />
              <div className="min-w-0 flex flex-col gap-2">
                <h1 className="font-serif text-3xl font-semibold text-burdeos leading-tight">{r.nombre}</h1>
                <p className="text-sm text-topo">{r.coleccion || 'Sin colección'} · rinde {fmtNum(r.rendimiento, 2)} unidades{r.horas ? ` · ${fmtNum(r.horas, 2)} h de trabajo` : ''}</p>
                <div className="flex flex-wrap items-center gap-2">{r.activo ? <Insignia tono="ok">En catálogo</Insignia> : <Insignia>Fuera del catálogo</Insignia>}</div>
                {versiones.length > 1
                  ? <Campo etiqueta="Versión" className="w-48"><Selector value={r.id} onChange={(e) => onAbrir(e.target.value)}>{versiones.map((x) => <option key={x.id} value={x.id}>{x.version}</option>)}</Selector></Campo>
                  : <p className="text-sm">Versión: <strong>{r.version}</strong></p>}
              </div>
            </div>
            {r.notas && <p className="text-sm mt-4 rounded-xl bg-crema/70 border border-lino/60 p-3 whitespace-pre-line">{r.notas}</p>}
          </Tarjeta>
          <Tarjeta className="p-4 sm:p-5">
            <TituloTarjeta>Ingredientes del lote base</TituloTarjeta>
            {r.ingredientes?.length ? (
              <ul className="flex flex-col divide-y divide-lino/60">
                {r.ingredientes.map((l) => <li key={l.id} className="flex justify-between gap-3 py-2 text-sm"><span>{ing(l.ingredienteId)?.nombre || <span className="text-topo">Ingrediente sin elegir</span>}</span><span className="tabular-nums font-semibold">{fmtNum(l.cantidad, 2)} {l.unidad}</span></li>)}
              </ul>
            ) : <p className="text-sm text-topo">Esta receta aún no tiene ingredientes.</p>}
            {(r.empaques || []).length > 0 && <>
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-topo mt-4 mb-1">Empaque</p>
              <ul className="flex flex-col divide-y divide-lino/60">{r.empaques.map((e, i) => <li key={e.id || i} className="flex justify-between gap-3 py-2 text-sm"><span>{ing(e.ingredienteId)?.nombre || '—'}</span><span className="tabular-nums">{fmtNum(e.cantidad, 2)} u</span></li>)}</ul>
            </>}
          </Tarjeta>
          <Tarjeta className="p-4 sm:p-5">
            <TituloTarjeta>Pasos de producción</TituloTarjeta>
            {(r.pasos || []).length ? (
              <ol className="flex flex-col gap-2">{r.pasos.map((p, i) => <li key={p.id} className="flex items-start gap-2 text-sm"><span className="w-7 h-7 shrink-0 rounded-full bg-burdeos text-crema text-xs grid place-items-center font-semibold">{i + 1}</span><span className="pt-1">{p.texto}</span></li>)}</ol>
            ) : <p className="text-sm text-topo">Sin pasos.</p>}
          </Tarjeta>
        </div>
        <Tarjeta className="p-4 sm:p-5 lg:sticky lg:top-5">
          <TituloTarjeta>Calcular un lote</TituloTarjeta>
          <div className="grid gap-4">
            <Escalador receta={r} unidades={unidades} onCambio={setUnidades} compacto />
            <Verificacion v={v} receta={r} unidades={unidades} ingredientes={state.ingredientes} />
            <p className="text-xs text-topo flex gap-1.5"><Info size={14} className="shrink-0" />Solo calcula: no cambia la receta ni el inventario.</p>
          </div>
        </Tarjeta>
      </div>
    </>
  );
}

function Pasos({ receta: r, set }) {
  const pasos = r.pasos || [];
  const mover = (i, d) => { const p = [...pasos]; const j = i + d; if (j < 0 || j >= p.length) return; [p[i], p[j]] = [p[j], p[i]]; set({ pasos: p }); };
  return (
    <Tarjeta className="p-4 sm:p-5">
      <TituloTarjeta accion={<Boton tam="sm" variante="suave" icono={Plus} onClick={() => set({ pasos: [...pasos, { id: nuevoId('paso'), texto: '' }] })}>Paso</Boton>}>Pasos de producción</TituloTarjeta>
      <ol className="flex flex-col gap-2">
        {pasos.map((p, i) => (
          <li key={p.id} className="flex items-center gap-2">
            <span className="w-7 h-7 shrink-0 rounded-full bg-burdeos text-crema text-xs grid place-items-center font-semibold">{i + 1}</span>
            <Entrada aria-label={`Paso ${i + 1}`} value={p.texto} onChange={(e) => set({ pasos: pasos.map((x) => (x.id === p.id ? { ...x, texto: e.target.value } : x)) })} />
            <BotonIcono icono={ChevronUp} etiqueta="Subir paso" onClick={() => mover(i, -1)} disabled={i === 0} className="disabled:opacity-30" />
            <BotonIcono icono={ChevronDown} etiqueta="Bajar paso" onClick={() => mover(i, 1)} disabled={i === pasos.length - 1} className="disabled:opacity-30" />
            <BotonIcono icono={Trash2} etiqueta="Quitar paso" onClick={() => set({ pasos: pasos.filter((x) => x.id !== p.id) })} />
          </li>
        ))}
      </ol>
      {!pasos.length && <p className="text-sm text-topo">Sin pasos. Se usarán como checklist en Producción.</p>}
    </Tarjeta>
  );
}

/* =========================================================
   Merla Lab — cuaderno de desarrollos
   ========================================================= */
const ESTADOS_LAB = ['En desarrollo', 'En ajuste', 'Aprobada'];
const tonoLab = { 'En desarrollo': 'oro', 'En ajuste': 'ambar', Aprobada: 'salvia' };

function Lab({ onAbrirReceta }) {
  const { state, add, update, remove, duplicate } = useStore();
  const { confirmar, avisar } = useUI();
  const { puedeEditar } = usePermisos();
  const [filtro, setFiltro] = useState('Todos');
  const [edit, setEdit] = useState(null);
  const lista = [...state.lab].filter((x) => filtro === 'Todos' || x.estado === filtro).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  return (
    <>
      <div className="flex flex-wrap gap-2 items-center justify-between mb-4">
        <Segmentado etiqueta="Estado" opciones={['Todos', ...ESTADOS_LAB]} valor={filtro} onCambio={setFiltro} />
        {puedeEditar && <Boton icono={Plus} onClick={() => setEdit({ recetaId: '', nombre: '', prueba: 1, fecha: hoyISO(), textura: '', sabor: '', presentacion: '', notas: '', estado: 'En desarrollo', foto: '' })}>Registrar prueba</Boton>}
      </div>
      {!lista.length ? <Vacio icono={FlaskConical} titulo="Cuaderno vacío" texto="Registra cada prueba con sus notas de textura, sabor y presentación." /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((x) => (
            <Tarjeta key={x.id} className="p-4 flex gap-3">
              <Foto src={x.foto} alt={x.nombre} className="w-24 h-24 rounded-xl shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-start gap-1">
                  <button className="flex-1 min-w-0 text-left" onClick={() => (puedeEditar ? setEdit(x) : x.recetaId && state.recetas.some((r) => r.id === x.recetaId) && onAbrirReceta(x.recetaId))}><h3 className="font-serif text-xl font-semibold text-burdeos leading-tight">{x.nombre}</h3><p className="text-xs text-topo">Prueba {String(x.prueba).padStart(2, '0')} · {fmtFecha(x.fecha)}</p></button>
                  <MenuFila etiqueta={x.nombre} onEditar={() => setEdit(x)}
                    extra={[{ texto: 'Siguiente prueba', icono: Copy, fn: () => { duplicate('lab', x.id, { nombre: x.nombre, prueba: Number(x.prueba) + 1, fecha: hoyISO(), estado: 'En desarrollo', notas: '' }); avisar('Siguiente prueba creada.'); } }, ...(x.recetaId && state.recetas.some((r) => r.id === x.recetaId) ? [{ texto: 'Abrir receta', icono: BookOpen, fn: () => onAbrirReceta(x.recetaId), lectura: true }] : [])]}
                    onDuplicar={() => duplicate('lab', x.id, { nombre: x.nombre })}
                    onEliminar={async () => { if (await confirmar({ titulo: 'Eliminar prueba', texto: `Se eliminará la prueba ${x.prueba} de ${x.nombre}.`, boton: 'Eliminar', peligro: true })) remove('lab', x.id); }} />
                </div>
                <dl className="text-xs grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 mt-1.5">
                  <dt className="text-topo">Textura</dt><dd>{x.textura || '—'}</dd><dt className="text-topo">Sabor</dt><dd>{x.sabor || '—'}</dd><dt className="text-topo">Presentación</dt><dd>{x.presentacion || '—'}</dd>
                </dl>
                <div className="mt-2 flex items-center gap-2">
                  {puedeEditar && <Selector aria-label={`Estado de ${x.nombre}`} value={x.estado} onChange={(e) => update('lab', x.id, { estado: e.target.value })} className="!min-h-[34px] !w-auto text-xs font-semibold">{ESTADOS_LAB.map((s) => <option key={s}>{s}</option>)}</Selector>}
                  <Insignia tono={tonoLab[x.estado]}>{x.estado}</Insignia>
                </div>
                {x.notas && <p className={cx('text-xs text-topo mt-2', puedeEditar && 'line-clamp-2')}>{x.notas}</p>}
              </div>
            </Tarjeta>
          ))}
        </div>
      )}
      {edit && <FormLab inicial={edit} onCerrar={() => setEdit(null)} onGuardar={(d) => { if (d.id) update('lab', d.id, d); else add('lab', d); avisar('Prueba guardada.'); setEdit(null); }} />}
    </>
  );
}

function FormLab({ inicial, onCerrar, onGuardar }) {
  const { state } = useStore();
  const [d, setD] = useState({ ...inicial }); const [err, setErr] = useState('');
  const set = (k) => (v) => setD((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  return (
    <Modal abierto titulo={d.id ? 'Editar prueba' : 'Registrar prueba'} onCerrar={onCerrar} pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton onClick={() => { if (!d.nombre.trim()) return setErr('Escribe el nombre del postre.'); onGuardar(d); }}>Guardar</Boton></>}>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Receta vinculada (opcional)" className="col-span-2"><Selector value={d.recetaId} onChange={(e) => { const r = state.recetas.find((x) => x.id === e.target.value); setD((x) => ({ ...x, recetaId: e.target.value, nombre: x.nombre || r?.nombre || '', foto: x.foto || r?.foto || '' })); }}><option value="">— Ninguna —</option>{state.recetas.map((r) => <option key={r.id} value={r.id}>{r.nombre} · {r.version}</option>)}</Selector></Campo>
        <Campo etiqueta="Postre" error={err} className="col-span-2"><Entrada value={d.nombre} onChange={set('nombre')} /></Campo>
        <Campo etiqueta="Nº de prueba"><NumeroEntrada valor={d.prueba} onCambio={set('prueba')} min={1} paso={1} /></Campo>
        <Campo etiqueta="Fecha"><Entrada type="date" value={d.fecha} onChange={set('fecha')} /></Campo>
        <Campo etiqueta="Textura"><Entrada value={d.textura} onChange={set('textura')} placeholder="Cremosa, firme…" /></Campo>
        <Campo etiqueta="Sabor"><Entrada value={d.sabor} onChange={set('sabor')} placeholder="Equilibrado, intenso…" /></Campo>
        <Campo etiqueta="Presentación"><Entrada value={d.presentacion} onChange={set('presentacion')} /></Campo>
        <Campo etiqueta="Estado"><Selector value={d.estado} onChange={set('estado')}>{ESTADOS_LAB.map((s) => <option key={s}>{s}</option>)}</Selector></Campo>
        <Campo etiqueta="Notas" className="col-span-2"><Texto value={d.notas} onChange={set('notas')} /></Campo>
        <div className="col-span-2"><SubirFoto valor={d.foto?.startsWith('data:') ? d.foto : ''} onCambio={set('foto')} /></div>
      </div>
    </Modal>
  );
}

/* ---------- Simulador rápido de lote (no modifica la receta) ---------- */
function SimuladorLote({ receta }) {
  const { state } = useStore();
  const nav = useNav();
  const [unidades, setUnidades] = useState(Number(receta.rendimiento) || 1);
  useEffect(() => { setUnidades(Number(receta.rendimiento) || 1); }, [receta.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = useMemo(() => verificarStock(receta, unidades, state.ingredientes), [receta, unidades, state.ingredientes]);
  return (
    <Tarjeta className="p-4 sm:p-5">
      <TituloTarjeta accion={<Boton tam="sm" icono={Play} onClick={() => nav.ir('produccion', { recetaId: receta.id, unidades })}>Producir este lote</Boton>}>Simulador de lote</TituloTarjeta>
      <div className="grid gap-4">
        <Escalador receta={receta} unidades={unidades} onCambio={setUnidades} compacto />
        <ResumenLote receta={receta} unidades={unidades} ingredientes={state.ingredientes} ajustes={state.ajustes} />
        <Verificacion v={v} receta={receta} unidades={unidades} ingredientes={state.ingredientes} />
        <p className="text-xs text-topo flex gap-1.5"><Info size={14} className="shrink-0" />El simulador no cambia la receta: solo calcula. Para cambiar el rendimiento base, edita «Rendimiento (unidades)» arriba.</p>
      </div>
    </Tarjeta>
  );
}

/* ---------- Cómo se ve la pieza en «Arma tu caja» (vista desde arriba) ---------- */
function VistaCaja({ receta: r, set }) {
  const v = vistaDe(r);
  const setV = (patch) => set({ vista: { ...v, ...patch } });
  return (
    <Tarjeta className="p-4 sm:p-5">
      <TituloTarjeta accion={r.vista && <Boton tam="sm" variante="fantasma" onClick={() => set({ vista: vistaPorDefecto(r.nombre) })}>Restablecer</Boton>}>Vista en la caja (desde arriba)</TituloTarjeta>
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex sm:flex-col gap-2 shrink-0">
          {[1, 2].map((n) => <div key={n} className="w-28 rounded-lg p-1.5" style={{ background: 'linear-gradient(160deg,#e4d8c5,#d9cab3)' }}><PiezaArriba receta={r} semilla={n} /></div>)}
        </div>
        <div className="grid grid-cols-2 gap-3 flex-1 min-w-0">
          <Campo etiqueta="Forma"><Selector value={v.forma} onChange={(e) => setV({ forma: e.target.value })}>{FORMAS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Selector></Campo>
          <Campo etiqueta="Decoración"><Selector value={v.decoracion} onChange={(e) => setV({ decoracion: e.target.value })}>{DECORACIONES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Selector></Campo>
          <Campo etiqueta="Color de la cubierta">{(id) => <input id={id} type="color" value={v.cubierta} onChange={(e) => setV({ cubierta: e.target.value })} className="h-11 w-full rounded-xl border border-lino bg-white px-1 cursor-pointer" />}</Campo>
          <Campo etiqueta="Color de la decoración">{(id) => <input id={id} type="color" value={v.acento} onChange={(e) => setV({ acento: e.target.value })} className="h-11 w-full rounded-xl border border-lino bg-white px-1 cursor-pointer" />}</Campo>
          <div className="col-span-2"><Interruptor marcado={v.sello} onCambio={(x) => setV({ sello: x })} etiqueta="Sello con el emblema encima" /></div>
          <div className="col-span-2 rounded-xl bg-crema/60 border border-lino/60 p-3">
            <p className="text-xs font-semibold mb-2">Foto real vista desde arriba (opcional, reemplaza el dibujo)</p>
            <FotoArriba receta={r} onCambio={set} />
          </div>
        </div>
      </div>
    </Tarjeta>
  );
}
