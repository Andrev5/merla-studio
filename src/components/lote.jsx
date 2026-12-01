/* =========================================================
   Escalador de lotes (compartido por Recetas y Producción)
   - Multiplicador libre (×0.5 … ×N, decimales permitidos)
   - Cantidad objetivo (unidades) → calcula el multiplicador
   - Resumen de costo del lote y verificación de stock
   ========================================================= */
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Campo, NumeroEntrada, Insignia, cx } from './ui.jsx';
import { costearLote, lineasReceta, fmtCant, fmtNum, fmtUSD, r2 } from '../lib/calc.js';

const redondearMult = (m) => Math.round(m * 1000) / 1000;

export function Escalador({ receta, unidades, onCambio, compacto = false }) {
  const base = Math.max(1, Number(receta?.rendimiento) || 1);
  const mult = Number(unidades) / base;
  // Texto local para poder escribir libremente («1.», «0.7») sin que se reescriba al teclear
  const [txtMult, setTxtMult] = useState(String(redondearMult(mult)));
  const [txtUn, setTxtUn] = useState(String(unidades));
  useEffect(() => {
    if (Math.abs(Number(txtMult) - mult) > 0.0005) setTxtMult(String(redondearMult(mult)));
    if (Number(txtUn) !== Number(unidades)) setTxtUn(String(unidades));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unidades, base]);
  const porMult = (m) => { const n = Number(m); if (n > 0) onCambio(r2(base * n)); };
  const porUnidades = (u) => { const n = Number(u); if (n > 0) onCambio(r2(n)); };
  return (
    <div className="grid gap-3">
      <p className="text-sm text-topo">La receta base rinde <strong className="text-cacao">{fmtNum(base, 2)} unidades</strong>{compacto ? '' : ' (edítalo en la ficha de la receta)'}. Escala por multiplicador o por las unidades que necesitas.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-lino/60 bg-white p-3">
          <Campo etiqueta="Multiplicar receta ×">
            <NumeroEntrada valor={txtMult} min={0.01} paso="any" className="text-center font-semibold text-lg"
              onCambio={(v) => { setTxtMult(v === '' ? '' : String(v)); if (v !== '' && v > 0) porMult(v); }} />
          </Campo>
          <div className="flex flex-wrap gap-1.5 mt-2" role="group" aria-label="Multiplicadores rápidos">
            {[0.5, 1, 2, 3, 5].map((m) => { const activo = Math.abs(mult - m) < 0.0005; return (
              <button key={m} type="button" onClick={() => { setTxtMult(String(m)); porMult(m); }} aria-pressed={activo}
                className={cx('min-h-[40px] min-w-[46px] px-2.5 rounded-xl text-sm font-semibold border', activo ? 'bg-burdeos text-crema border-burdeos' : 'bg-white border-lino text-cacao hover:border-burdeos')}>×{m === 0.5 ? '½' : m}</button>
            ); })}
          </div>
        </div>
        <div className="rounded-xl border border-lino/60 bg-white p-3">
          <Campo etiqueta="Quiero producir (unidades)" ayuda={`= receta ×${fmtNum(mult, 3)}`}>
            <NumeroEntrada aria-label="Unidades del lote" valor={txtUn} min={0.01} paso="any" className="text-center font-semibold text-lg"
              onCambio={(v) => { setTxtUn(v === '' ? '' : String(v)); if (v !== '' && v > 0) porUnidades(v); }} />
          </Campo>
          <div className="flex flex-wrap gap-1.5 mt-2" role="group" aria-label="Cantidades rápidas">
            {[12, 24, 36, 50].map((u) => (
              <button key={u} type="button" onClick={() => { setTxtUn(String(u)); porUnidades(u); }} aria-pressed={Number(unidades) === u}
                className={cx('min-h-[40px] min-w-[46px] px-2.5 rounded-xl text-sm font-semibold border', Number(unidades) === u ? 'bg-burdeos text-crema border-burdeos' : 'bg-white border-lino text-cacao hover:border-burdeos')}>{u} u</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ResumenLote({ receta, unidades, ingredientes, ajustes }) {
  const c = costearLote(receta, unidades, ingredientes, ajustes);
  const filas = [['Ingredientes', c.costoIngredientes], ['Empaque', c.costoEmpaque], [`Mano de obra (${fmtNum(c.horas, 2)} h)`, c.costoManoObra]];
  return (
    <div className="rounded-2xl bg-burdeos-50/70 border border-burdeos/15 p-3">
      <dl className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
        {filas.map(([t, v]) => <div key={t} className="rounded-xl bg-white/80 py-2 px-1"><dt className="text-[0.62rem] uppercase tracking-wider text-topo">{t}</dt><dd className="font-semibold tabular-nums text-sm">{fmtUSD(v)}</dd></div>)}
        <div className="rounded-xl bg-burdeos text-crema py-2 px-1"><dt className="text-[0.62rem] uppercase tracking-wider opacity-80">Costo del lote</dt><dd className="font-semibold tabular-nums">{fmtUSD(c.costoTotal)}</dd></div>
        <div className="rounded-xl bg-oro-claro py-2 px-1 col-span-2 sm:col-span-1"><dt className="text-[0.62rem] uppercase tracking-wider text-topo">Costo por unidad</dt><dd className="font-semibold tabular-nums">{fmtUSD(c.costoUnidad)}</dd></div>
      </dl>
    </div>
  );
}

export function Verificacion({ v, receta, unidades, ingredientes }) {
  const escaladas = {};
  if (receta) for (const l of lineasReceta(receta, ingredientes, unidades)) if (l.ing) (escaladas[l.ing.id] ||= []).push(`${fmtNum(l.cantidadEscalada, 2)} ${l.unidad}`);
  return (
    <>
      <div className="scroll-x">
        <table className="tabla">
          <thead><tr><th>Ingrediente</th>{receta && <th className="n">Receta ×{fmtNum(unidades / Math.max(1, receta.rendimiento), 3)}</th>}<th className="n">Necesario</th><th className="n">Disponible</th><th>Estado</th></tr></thead>
          <tbody>
            {v.filas.map((f) => (
              <tr key={f.ingredienteId} className={cx(!f.ok && 'bg-burdeos-50')}>
                <td className="font-semibold">{f.nombre}</td>
                {receta && <td className="n">{(escaladas[f.ingredienteId] || []).join(' + ')}</td>}
                <td className="n">{fmtCant(f.necesario, f.unidad)}</td>
                <td className="n">{fmtCant(f.disponible, f.unidad)}</td>
                <td>{f.error ? <span className="text-xs text-burdeos">{f.error}</span> : f.ok ? <Insignia tono="ok"><CheckCircle2 size={12} />OK</Insignia> : <Insignia tono="alerta">Faltan {fmtCant(f.falta, f.unidad)}</Insignia>}</td>
              </tr>
            ))}
            {!v.filas.length && <tr><td colSpan={5} className="text-center text-topo py-4">La receta no tiene ingredientes.</td></tr>}
          </tbody>
        </table>
      </div>
      {!v.ok && (
        <div className="mt-3 rounded-2xl border border-burdeos/40 bg-burdeos-50 p-4 flex gap-3" role="alert">
          <AlertTriangle className="text-burdeos shrink-0" size={22} />
          <div>
            <p className="font-semibold text-burdeos">Stock insuficiente</p>
            <ul className="text-sm text-cacao mt-0.5">{v.faltantes.map((f) => <li key={f.ingredienteId}>{f.error || `Faltan ${fmtCant(f.falta, f.unidad)} de ${f.nombre.toLowerCase()}`}</li>)}</ul>
          </div>
        </div>
      )}
    </>
  );
}
