import { useMemo, useState } from 'react';
import { ChefHat, AlertTriangle, CheckCircle2, Play, Flag, Undo2, ShoppingCart, Package } from 'lucide-react';
import { useStore } from '../data/store.jsx';
import { usePermisos } from '../data/sesion.jsx';
import { useNav } from '../App.jsx';
import { Encabezado, Tarjeta, TituloTarjeta, Boton, Insignia, Campo, Entrada, Selector, Texto, Contador, NumeroEntrada, Modal, MenuFila, Vacio, Foto, useUI, cx } from '../components/ui.jsx';
import { verificarStock, aplicarProduccion, costearLote, fmtCant, fmtUSD, fmtFecha, fmtNum, hoyISO, r2 } from '../lib/calc.js';
import { Escalador, ResumenLote, Verificacion } from '../components/lote.jsx';

export default function Produccion() {
  const { state } = useStore();
  const { puedeEditar } = usePermisos();
  const enCurso = state.producciones.filter((p) => p.estado === 'En curso');
  return (
    <>
      <Encabezado titulo="Producción" subtitulo={puedeEditar ? 'Verifica el stock antes de empezar, sigue los pasos y descuenta el inventario al finalizar.' : 'Lotes en curso con sus pasos e ingredientes, e historial de producción.'} />
      <div className={cx('grid grid-cols-1 gap-5 items-start', puedeEditar && 'xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]')}>
        {puedeEditar && <NuevoLote />}
        <div className="flex flex-col gap-4 min-w-0">
          <h2 className="font-serif text-2xl font-semibold text-burdeos">Lotes en curso</h2>
          {enCurso.length ? enCurso.map((p) => <LoteEnCurso key={p.id} lote={p} />) : <Vacio icono={ChefHat} titulo="Ningún lote en curso" texto="Elige una receta y un tamaño de lote para empezar." />}
        </div>
      </div>
      <Historial />
    </>
  );
}

function siguienteLote(producciones) {
  const n = producciones.reduce((m, p) => Math.max(m, parseInt(String(p.lote || '').replace(/\D/g, ''), 10) || 0), 0);
  return `LP-${String(n + 1).padStart(3, '0')}`;
}

function NuevoLote() {
  const { state, add } = useStore();
  const { avisar } = useUI();
  const nav = useNav();
  const recetas = state.recetas.filter((r) => r.ingredientes?.length);
  const [recetaId, setRecetaId] = useState(nav.params.recetaId || recetas.find((r) => r.activo)?.id || recetas[0]?.id || '');
  const receta = state.recetas.find((r) => r.id === recetaId);
  const [unidades, setUnidades] = useState(Number(nav.params.unidades) > 0 ? Number(nav.params.unidades) : receta?.rendimiento || 12);
  const [fecha, setFecha] = useState(hoyISO());
  const v = useMemo(() => (receta ? verificarStock(receta, unidades, state.ingredientes) : null), [receta, unidades, state.ingredientes]);
  if (!recetas.length) return <Vacio icono={ChefHat} titulo="Sin recetas con ingredientes" texto="Crea una receta con ingredientes para producir." accion={<Boton onClick={() => nav.ir('recetas')}>Ir a recetas</Boton>} />;
  const iniciar = () => {
    const lote = add('producciones', { recetaId: receta.id, nombre: receta.nombre, version: receta.version, unidades, multiplicador: Math.round((unidades / Math.max(1, receta.rendimiento)) * 1000) / 1000, obtenidas: null, fecha, lote: siguienteLote(state.producciones), estado: 'En curso', pasosHechos: [], consumo: [], costo: 0, notas: '' });
    avisar(`Lote ${lote.lote} iniciado.`);
  };
  return (
    <Tarjeta className="p-4 sm:p-5">
      <TituloTarjeta>Nuevo lote</TituloTarjeta>
      <div className="flex gap-4 items-start">
        <Foto src={receta?.foto} alt={receta?.nombre} className="w-24 h-24 rounded-2xl shrink-0 hidden sm:block" />
        <div className="grid gap-3 flex-1 min-w-0">
          <Campo etiqueta="Receta"><Selector value={recetaId} onChange={(e) => { setRecetaId(e.target.value); const r = state.recetas.find((x) => x.id === e.target.value); if (r) setUnidades(r.rendimiento); }}>{recetas.map((r) => <option key={r.id} value={r.id}>{r.nombre} · {r.version}</option>)}</Selector></Campo>
          {receta && <Escalador receta={receta} unidades={unidades} onCambio={setUnidades} />}
          <Campo etiqueta="Fecha"><Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-44" /></Campo>
        </div>
      </div>
      {receta && <div className="mt-4"><p className="text-xs font-semibold tracking-[0.14em] uppercase text-topo mb-2">Costo de este lote</p><ResumenLote receta={receta} unidades={unidades} ingredientes={state.ingredientes} ajustes={state.ajustes} /></div>}
      {v && <div className="mt-4"><p className="text-xs font-semibold tracking-[0.14em] uppercase text-topo mb-2">Ingredientes y verificación de stock</p><Verificacion v={v} receta={receta} unidades={unidades} ingredientes={state.ingredientes} /></div>}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
        <p className="text-sm text-topo">{fmtNum(unidades, 2)} unidades · receta ×{fmtNum(unidades / Math.max(1, receta?.rendimiento || 1), 3)}</p>
        <div className="flex gap-2">
          {!v?.ok && <Boton variante="secundario" icono={ShoppingCart} onClick={() => nav.ir('inventario', { tab: 'compras' })}>Registrar compra</Boton>}
          <Boton icono={Play} onClick={iniciar}>Iniciar producción</Boton>
        </div>
      </div>
      {!v?.ok && <p className="text-xs text-topo mt-2">Puedes iniciar el lote y comprar lo que falta; solo se podrá finalizar cuando haya stock suficiente.</p>}
    </Tarjeta>
  );
}

function LoteEnCurso({ lote }) {
  const { state, update, remove, transaccion } = useStore();
  const { avisar, confirmar } = useUI();
  const { puedeEditar, veFinanzas } = usePermisos();
  const receta = state.recetas.find((r) => r.id === lote.recetaId);
  const v = useMemo(() => (receta ? verificarStock(receta, lote.unidades, state.ingredientes) : null), [receta, lote.unidades, state.ingredientes]);
  const [cierre, setCierre] = useState(null);
  if (!receta) return <Tarjeta className="p-4"><p className="text-sm">La receta de {lote.nombre} ya no existe.</p>{puedeEditar && <Boton tam="sm" variante="peligro" onClick={() => remove('producciones', lote.id)}>Descartar lote</Boton>}</Tarjeta>;
  const pasos = receta.pasos || [];
  const hechos = new Set(lote.pasosHechos || []);
  const toggle = (id) => update('producciones', lote.id, { pasosHechos: hechos.has(id) ? [...hechos].filter((x) => x !== id) : [...hechos, id] });
  const finalizar = async () => {
    if (hechos.size < pasos.length && !(await confirmar({ titulo: 'Finalizar producción', texto: `Quedan ${pasos.length - hechos.size} pasos sin marcar. ¿Finalizar igualmente y descontar los ingredientes?`, boton: 'Continuar' }))) return;
    setCierre({ obtenidas: lote.unidades, notas: lote.notas || '' });
  };
  const confirmarCierre = () => {
    const ob = Number(cierre.obtenidas);
    if (!(ob >= 0)) return avisar('Indica cuántas unidades salieron (0 o más).', 'error');
    try {
      transaccion((s) => {
        const p = s.producciones.find((x) => x.id === lote.id);
        if (!p || p.estado === 'Finalizada') throw new Error('Este lote ya fue finalizado.');
        const cl = costearLote(receta, lote.unidades, s.ingredientes, s.ajustes);
        const r = aplicarProduccion(receta, lote.unidades, s.ingredientes);
        s.ingredientes = r.ingredientes;
        // costo real = ingredientes descontados (al costo promedio) + empaque + mano de obra del lote
        const costo = r2(r.costo + cl.costoEmpaque + cl.costoManoObra);
        Object.assign(p, { estado: 'Finalizada', consumo: r.consumo, costo, costoIngredientes: r.costo, costoEmpaque: cl.costoEmpaque, costoManoObra: cl.costoManoObra, obtenidas: ob, notas: cierre.notas, finalizada: new Date().toISOString() });
      });
      setCierre(null);
      avisar(`Lote ${lote.lote} finalizado: ${ob} unidades, inventario actualizado.`);
    } catch (e) { avisar(e.message, 'error'); }
  };
  const restantes = v?.filas || [];
  return (
    <Tarjeta className="p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="w-11 h-11 rounded-xl bg-crema border border-lino/60 grid place-items-center text-burdeos shrink-0"><Package size={20} strokeWidth={1.6} /></span>
        <div className="flex-1 min-w-0"><h3 className="font-serif text-2xl font-semibold text-burdeos leading-tight">{lote.nombre}</h3><p className="text-xs text-topo">Lote {lote.lote} · {fmtNum(lote.unidades, 2)} unidades (receta ×{fmtNum(lote.unidades / Math.max(1, receta.rendimiento), 3)}){veFinanzas && ` · ${fmtUSD(costearLote(receta, lote.unidades, state.ingredientes, state.ajustes).costoTotal)}`} · {fmtFecha(lote.fecha)} · {receta.version}</p></div>
        <MenuFila etiqueta={`lote ${lote.lote}`} onEliminar={async () => { if (await confirmar({ titulo: 'Cancelar lote', texto: 'El lote aún no descontó inventario. Se eliminará.', boton: 'Cancelar lote', peligro: true })) remove('producciones', lote.id); }} />
      </div>
      {puedeEditar && <details className="mt-3 rounded-xl border border-lino/60 bg-crema/40 px-3">
        <summary className="text-xs font-semibold cursor-pointer min-h-[42px] flex items-center">Cambiar tamaño del lote</summary>
        <div className="pb-3 grid gap-3"><Escalador receta={receta} unidades={lote.unidades} onCambio={(u) => update('producciones', lote.id, { unidades: u, multiplicador: Math.round((u / Math.max(1, receta.rendimiento)) * 1000) / 1000 })} /><ResumenLote receta={receta} unidades={lote.unidades} ingredientes={state.ingredientes} ajustes={state.ajustes} /></div>
      </details>}
      <details className="mt-2" open>
        <summary className="text-xs font-semibold tracking-[0.14em] uppercase text-topo cursor-pointer min-h-[40px] flex items-center">Ingredientes para este lote</summary>
        {v && <Verificacion v={v} receta={receta} unidades={lote.unidades} ingredientes={state.ingredientes} />}
      </details>
      <p className="text-xs font-semibold tracking-[0.14em] uppercase text-topo mt-4 mb-2">Lista de producción · {hechos.size}/{pasos.length}</p>
      <ul className="flex flex-col divide-y divide-lino/60 border-y border-lino/60">
        {pasos.map((p) => (
          <li key={p.id}><label className={cx('flex items-center gap-3 min-h-[46px]', puedeEditar && 'cursor-pointer')}><input type="checkbox" className="w-5 h-5 accent-burdeos" checked={hechos.has(p.id)} onChange={() => toggle(p.id)} disabled={!puedeEditar} /><span className={cx('text-sm', hechos.has(p.id) && 'line-through text-topo')}>{p.texto}</span>{hechos.has(p.id) && <CheckCircle2 size={16} className="ml-auto text-salvia" />}</label></li>
        ))}
        {!pasos.length && <li className="py-3 text-sm text-topo">Esta receta no tiene pasos. Añádelos en su ficha.</li>}
      </ul>
      {v?.ok && (
        <details className="mt-3"><summary className="text-xs font-semibold text-topo cursor-pointer min-h-[36px] flex items-center">Stock de ingredientes tras este lote</summary>
          <ul className="text-sm mt-1">{restantes.map((f) => <li key={f.ingredienteId} className="flex justify-between py-1 border-b border-lino/40"><span>{f.nombre}</span><span className="tabular-nums">{fmtCant(r2(f.disponible - f.necesario), f.unidad)}</span></li>)}</ul>
        </details>
      )}
      {puedeEditar && <div className="flex justify-end mt-4"><Boton icono={Flag} onClick={finalizar} disabled={!v?.ok}>Finalizar producción</Boton></div>}
      {cierre && (
        <Modal abierto titulo={`Finalizar lote ${lote.lote}`} onCerrar={() => setCierre(null)} pie={<><Boton variante="secundario" onClick={() => setCierre(null)}>Cancelar</Boton><Boton icono={Flag} onClick={confirmarCierre}>Finalizar y descontar</Boton></>}>
          <div className="grid gap-3">
            <p className="text-sm">Esperabas <strong>{fmtNum(lote.unidades, 2)} unidades</strong>. Se descontará del inventario exactamente lo de la receta ×{fmtNum(lote.unidades / Math.max(1, receta.rendimiento), 3)}.</p>
            <Campo etiqueta="¿Cuántas unidades te salieron?" ayuda="Si salieron menos (merma) o más, anótalo: el costo por unidad se calcula con las reales."><Contador valor={cierre.obtenidas} onCambio={(v) => setCierre({ ...cierre, obtenidas: v })} min={0} max={100000} etiqueta="Unidades obtenidas" /></Campo>
            {(() => { const cl = costearLote(receta, lote.unidades, state.ingredientes, state.ajustes); const ob = Number(cierre.obtenidas) || 0; const dif = ob - lote.unidades; return (
              <div className="rounded-xl bg-crema/70 border border-lino/60 p-3 text-sm grid grid-cols-2 gap-2">
                <p>Costo del lote<br /><strong className="tabular-nums">{fmtUSD(cl.costoTotal)}</strong></p>
                <p>Costo por unidad real<br /><strong className="tabular-nums">{fmtUSD(ob ? cl.costoTotal / ob : null)}</strong> <span className="text-xs text-topo">(previsto {fmtUSD(cl.costoUnidad)})</span></p>
                {dif !== 0 && <p className={cx('col-span-2 text-xs font-semibold', dif < 0 ? 'text-burdeos' : 'text-salvia-oscuro')}>{dif < 0 ? `Merma de ${fmtNum(-dif, 2)} unidades (${fmtNum((-dif / lote.unidades) * 100, 1)} %)` : `Salieron ${fmtNum(dif, 2)} unidades de más`}</p>}
              </div>
            ); })()}
            <Campo etiqueta="Notas del lote (opcional)"><Texto value={cierre.notas} onChange={(e) => setCierre({ ...cierre, notas: e.target.value })} placeholder="Merma, textura, ajustes para la próxima vez…" /></Campo>
          </div>
        </Modal>
      )}
    </Tarjeta>
  );
}

function Historial() {
  const { state, update, remove, transaccion } = useStore();
  const { avisar, confirmar } = useUI();
  const { veFinanzas } = usePermisos();
  const [edit, setEdit] = useState(null);
  const lista = state.producciones.filter((p) => p.estado === 'Finalizada').sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  const devolver = async (p) => {
    if (!(await confirmar({ titulo: `Anular lote ${p.lote}`, texto: p.consumo?.length ? 'Se devolverán al inventario los ingredientes que descontó este lote y se eliminará del historial.' : 'Este lote no tiene consumo registrado; solo se eliminará del historial.', boton: 'Anular lote', peligro: true }))) return;
    transaccion((s) => {
      for (const c of p.consumo || []) { const i = s.ingredientes.find((x) => x.id === c.ingredienteId); if (i) i.stock = r2(Number(i.stock) + Number(c.cantidad)); }
      s.producciones = s.producciones.filter((x) => x.id !== p.id);
    });
    avisar('Lote anulado e inventario restituido.');
  };
  return (
    <section className="mt-8">
      <h2 className="font-serif text-2xl font-semibold text-burdeos mb-3">Historial de producción</h2>
      {!lista.length ? <p className="text-sm text-topo">Aún no hay lotes finalizados.</p> : (
        <Tarjeta className="p-3"><div className="scroll-x"><table className="tabla">
          <thead><tr><th>Lote</th><th>Postre</th><th>Fecha</th><th className="n">Receta ×</th><th className="n">Planificadas</th><th className="n">Obtenidas</th>{veFinanzas && <><th className="n">Costo</th><th className="n">Costo/u real</th><th><span className="sr-only">Acciones</span></th></>}</tr></thead>
          <tbody>{lista.map((p) => { const ob = p.obtenidas ?? p.unidades; return (
            <tr key={p.id}><td className="font-semibold">{p.lote}</td><td>{p.nombre}{p.notas && <span className="block text-xs text-topo">{p.notas}</span>}</td><td>{fmtFecha(p.fecha)}</td><td className="n">{p.multiplicador ? `×${fmtNum(p.multiplicador, 3)}` : '—'}</td><td className="n">{fmtNum(p.unidades, 2)}</td><td className={cx('n font-semibold', ob < p.unidades && 'text-burdeos')}>{ob}</td>{veFinanzas && <><td className="n" title={p.costoIngredientes != null ? `Ingredientes ${fmtUSD(p.costoIngredientes)} · empaque ${fmtUSD(p.costoEmpaque)} · mano de obra ${fmtUSD(p.costoManoObra)}` : undefined}>{fmtUSD(p.costo)}</td><td className="n">{fmtUSD(ob ? p.costo / ob : null)}</td>
              <td><MenuFila etiqueta={`lote ${p.lote}`} onEditar={() => setEdit({ ...p, obtenidas: p.obtenidas ?? p.unidades })} extra={[{ texto: 'Anular y devolver stock', icono: Undo2, fn: () => devolver(p) }]} /></td></>}</tr>
          ); })}</tbody>
        </table></div></Tarjeta>
      )}
      {edit && (
        <Modal abierto titulo={`Lote ${edit.lote}`} onCerrar={() => setEdit(null)} pie={<><Boton variante="secundario" onClick={() => setEdit(null)}>Cancelar</Boton><Boton onClick={() => { update('producciones', edit.id, { fecha: edit.fecha, notas: edit.notas, lote: edit.lote, obtenidas: Math.max(0, Number(edit.obtenidas) || 0) }); setEdit(null); avisar('Lote actualizado.'); }}>Guardar</Boton></>}>
          <div className="grid gap-3">
            <Campo etiqueta="Código de lote"><Entrada value={edit.lote} onChange={(e) => setEdit({ ...edit, lote: e.target.value })} /></Campo>
            <Campo etiqueta="Fecha"><Entrada type="date" value={edit.fecha} onChange={(e) => setEdit({ ...edit, fecha: e.target.value })} /></Campo>
            <Campo etiqueta={`Unidades obtenidas (planificadas: ${edit.unidades})`}><Contador valor={edit.obtenidas} onCambio={(v) => setEdit({ ...edit, obtenidas: v })} min={0} max={100000} etiqueta="Unidades obtenidas" /></Campo>
            <Campo etiqueta="Notas (resultado, merma, observaciones)"><Texto value={edit.notas || ''} onChange={(e) => setEdit({ ...edit, notas: e.target.value })} /></Campo>
            {edit.consumo?.length > 0 && <div><p className="text-xs font-semibold mb-1">Ingredientes descontados</p><ul className="text-sm">{edit.consumo.map((c) => <li key={c.ingredienteId} className="flex justify-between border-b border-lino/40 py-1"><span>{c.nombre}</span><span className="tabular-nums">{fmtCant(c.cantidad, c.unidad)}</span></li>)}</ul><p className="text-xs text-topo mt-2">Las cantidades descontadas no se editan aquí; para corregirlas, anula el lote y vuelve a producirlo.</p></div>}
          </div>
        </Modal>
      )}
    </section>
  );
}
