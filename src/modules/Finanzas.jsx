import { useMemo, useState } from 'react';
import { Plus, Trash2, TrendingUp, Coins, Wallet, Target, Factory, Scale, Info, PiggyBank, CalendarCheck } from 'lucide-react';
import { ComposedChart, Line, Area, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine, Legend } from 'recharts';
import { useStore } from '../data/store.jsx';
import { sellosDe } from '../data/seed.js';
import { useNav } from '../App.jsx';
import { Encabezado, Tarjeta, TituloTarjeta, KPI, Boton, BotonIcono, Insignia, Campo, Entrada, Selector, NumeroEntrada, Segmentado, Pestanas, MenuFila, Vacio, Modal, useUI, cx } from '../components/ui.jsx';
import { ventasMensuales, proyectar, simularInversion, compararOpciones, costearReceta, totalCompra, UNIDADES, fmtUSD, fmtFecha, fmtPct, fmtNum, deISO, hoyISO, r2, mon } from '../lib/calc.js';

const ESC = [['Conservador', '#8a7a6c'], ['Esperado', '#440512'], ['Optimista', '#6B7A62']];

export default function Finanzas() {
  const { state } = useStore();
  const [tab, setTab] = useState('proyecciones');
  return (
    <>
      <Encabezado sello={sellosDe(state.ajustes).finanzas} titulo="Finanzas y proyecciones" subtitulo="Planifica el futuro de Maison Merla con supuestos editables." />
      <Pestanas valor={tab} onCambio={setTab} opciones={[{ valor: 'proyecciones', texto: 'Proyecciones' }, { valor: 'gastos', texto: 'Gastos y compras' }, { valor: 'inversion', texto: 'Simulador de inversión' }, { valor: 'fvc', texto: 'Fabricar vs. comprar' }]} />
      {tab === 'proyecciones' && <Proyecciones />}
      {tab === 'gastos' && <Gastos />}
      {tab === 'inversion' && <Simulador />}
      {tab === 'fvc' && <FabricarComprar />}
    </>
  );
}

/* ---------- Bases calculadas a partir de los datos reales ---------- */
function useBases() {
  const { state } = useStore();
  return useMemo(() => {
    const hist = ventasMensuales(state, 6);
    const completos = hist.filter((m) => m.completo).slice(-3);
    const ventasProm = completos.length ? r2(completos.reduce((a, m) => a + m.ventas, 0) / completos.length) : 0;
    const v = hist.reduce((a, m) => a + m.ventas, 0); const c = hist.reduce((a, m) => a + m.costo, 0);
    const margenHist = v > 0 ? r2(((v - c) / v) * 100) : null;
    const activos = state.recetas.filter((r) => r.activo && Number(r.precio) > 0).map((r) => costearReceta(r, state.ingredientes, state.ajustes)).filter((x) => x.ganancia != null);
    const gananciaUnidad = activos.length ? r2(activos.reduce((a, x) => a + x.ganancia, 0) / activos.length) : null;
    const precioMedio = activos.length ? r2(activos.reduce((a, x) => a + x.precio, 0) / activos.length) : null;
    return { hist, ventasProm, margenHist, gananciaUnidad, precioMedio, nMeses: completos.length };
  }, [state]);
}

function Proyecciones() {
  const { state, setDoc } = useStore();
  const P = state.proyeccion;
  const b = useBases();
  const set = (patch) => setDoc('proyeccion', patch);
  const [ver, setVer] = useState('Esperado');
  const ventasBase = P.ventasBaseModo === 'historial' ? b.ventasProm : Number(P.ventasBaseManual) || 0;
  const margen = P.margenModo === 'recetas' && b.margenHist != null ? b.margenHist : Number(P.margenManual) || 0;
  const H = Number(P.horizonte) || 6;
  const proy = useMemo(() => Object.fromEntries(ESC.map(([n]) => [n, proyectar({ ventasBase, margenBruto: margen, gastosFijos: P.gastosFijos, efectivoInicial: P.efectivoInicial, crecimiento: P.escenarios[n] }, H)])), [ventasBase, margen, P, H]);
  const sel = proy[ver];
  const realPrevio = b.hist.slice(-Math.min(H, b.hist.length)).reduce((a, m) => a + m.ventas, 0);
  const variacion = realPrevio > 0 ? (sel.ventasTotal - realPrevio) / realPrevio : null;

  // Serie para la gráfica: historial real + proyección por escenario
  const hoy = deISO(hoyISO());
  const datos = b.hist.map((m) => ({ mes: m.mes, Real: m.ventas }));
  const ultimo = datos[datos.length - 1];
  if (ultimo) ESC.forEach(([n]) => { ultimo[n] = ultimo.Real; });
  for (let i = 1; i <= H; i++) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() + i, 1);
    const fila = { mes: d.toLocaleDateString('es-PR', { month: 'short' }).replace('.', '') };
    ESC.forEach(([n]) => { fila[n] = proy[n].filas[i - 1].ventas; });
    datos.push(fila);
  }

  // Demanda por producto: participación de cada sabor en los últimos 90 días
  const demanda = useMemo(() => {
    const desde = new Date(hoy); desde.setDate(desde.getDate() - 90);
    const cuenta = {}; let total = 0;
    for (const p of state.pedidos) if (p.estado === 'Entregado' && deISO(p.fecha) >= desde) for (const it of p.items) for (const c of it.contenido || [{ nombre: it.nombre, cantidad: 1 }]) { const q = c.cantidad * it.cantidad; cuenta[c.nombre] = (cuenta[c.nombre] || 0) + q; total += q; }
    const unidadesMes = b.precioMedio ? (sel.filas[0]?.ventas || 0) / b.precioMedio : 0;
    return Object.entries(cuenta).map(([nombre, q]) => ({ nombre, parte: q / total, unidades: Math.round((q / total) * unidadesMes) })).sort((a, c) => c.parte - a.parte);
  }, [state.pedidos, sel, b.precioMedio]); // eslint-disable-line

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <Segmentado etiqueta="Horizonte" opciones={[{ valor: 3, texto: '3 meses' }, { valor: 6, texto: '6 meses' }, { valor: 12, texto: '12 meses' }]} valor={H} onCambio={(v) => set({ horizonte: v })} />
        <Segmentado etiqueta="Escenario de los indicadores" opciones={ESC.map(([n]) => n)} valor={ver} onCambio={setVer} />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <KPI icono={Coins} etiqueta="Ventas proyectadas" valor={fmtUSD(sel.ventasTotal, 0)} detalle={variacion == null ? `${H} meses · ${ver.toLowerCase()}` : <span className={variacion >= 0 ? 'text-salvia-oscuro font-semibold' : 'text-burdeos font-semibold'}>{variacion >= 0 ? '+' : ''}{fmtPct(variacion, 0)} vs. últimos {Math.min(H, b.hist.length)} meses</span>} />
        <KPI icono={TrendingUp} etiqueta="Ganancia proyectada" valor={fmtUSD(sel.gananciaTotal, 0)} detalle="Después de gastos fijos" tono={sel.gananciaTotal < 0 ? 'alerta' : 'normal'} />
        <KPI icono={Wallet} etiqueta="Flujo de efectivo" valor={fmtUSD(sel.efectivoFinal, 0)} detalle="Saldo estimado al final" tono={sel.efectivoFinal < 0 ? 'alerta' : 'normal'} />
        <KPI icono={Target} etiqueta="Punto de equilibrio" valor={sel.equilibrio == null ? '—' : fmtUSD(sel.equilibrio, 0)} detalle={sel.equilibrio == null ? 'Margen debe ser > 0' : `Ventas/mes${b.precioMedio ? ` ≈ ${fmtNum(sel.equilibrio / b.precioMedio, 0)} unidades` : ''}`} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] items-start">
        <Tarjeta className="p-4">
          <TituloTarjeta accion={<span className="flex gap-1.5"><Insignia tono="neutro">Historial (real)</Insignia><Insignia tono="ok">Proyección</Insignia></span>}>Ventas: historial y proyección</TituloTarjeta>
          <div className="h-72" role="img" aria-label={`Ventas mensuales reales de los últimos ${b.hist.length} meses y proyección a ${H} meses en tres escenarios.`}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={datos} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e6dccf" />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: '#6f5f52' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#6f5f52' }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${fmtNum(v, 0)}`} />
                <Tooltip formatter={(v, n) => [fmtUSD(v, 0), n]} contentStyle={{ borderRadius: 12, border: '1px solid #C4B5A3', fontFamily: 'Montserrat', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12, fontFamily: 'Montserrat' }} />
                {ultimo && <ReferenceLine x={ultimo.mes} stroke="#440512" strokeDasharray="4 4" />}
                <Area type="monotone" dataKey="Real" stroke="#440512" strokeWidth={2.5} fill="#f1e1dd" dot={{ r: 3 }} />
                {ESC.map(([n, c]) => <Line key={n} type="monotone" dataKey={n} stroke={c} strokeWidth={n === ver ? 2.5 : 1.6} strokeDasharray="6 4" dot={{ r: 2.5 }} connectNulls />)}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {b.nMeses < 3 && <p className="text-xs text-[#7a4706] bg-ambar-claro rounded-lg px-3 py-2 mt-2">Hay {b.nMeses} meses completos de historial. Con pocos datos, usa ventas base manuales.</p>}
        </Tarjeta>

        <Tarjeta className="p-4">
          <TituloTarjeta>Supuestos (editables)</TituloTarjeta>
          <div className="grid gap-3">
            <Campo etiqueta="Ventas base mensuales" ayuda={P.ventasBaseModo === 'historial' ? `Promedio de los últimos ${b.nMeses} meses completos: ${fmtUSD(b.ventasProm)}` : 'Valor manual'}>
              <div className="flex gap-2"><Selector value={P.ventasBaseModo} onChange={(e) => set({ ventasBaseModo: e.target.value })} className="!w-40"><option value="historial">Del historial</option><option value="manual">Manual</option></Selector>
                {P.ventasBaseModo === 'manual' ? <NumeroEntrada aria-label="Ventas base manual" valor={P.ventasBaseManual} onCambio={(v) => set({ ventasBaseManual: v })} paso={50} /> : <Entrada aria-label="Ventas base del historial" value={fmtUSD(b.ventasProm)} readOnly />}</div>
            </Campo>
            <Campo etiqueta="Margen bruto %" ayuda={P.margenModo === 'recetas' ? (b.margenHist == null ? 'Sin ventas aún: usa manual.' : `Real de tus ventas: ${fmtNum(b.margenHist, 1)} %`) : 'Valor manual'}>
              <div className="flex gap-2"><Selector value={P.margenModo} onChange={(e) => set({ margenModo: e.target.value })} className="!w-40"><option value="recetas">De tus ventas</option><option value="manual">Manual</option></Selector>
                {P.margenModo === 'manual' ? <NumeroEntrada aria-label="Margen manual" valor={P.margenManual} onCambio={(v) => set({ margenManual: v })} paso={1} /> : <Entrada aria-label="Margen calculado" value={b.margenHist == null ? '—' : `${fmtNum(b.margenHist, 1)} %`} readOnly />}</div>
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta={`Gastos fijos / mes (${mon()})`} ayuda="Luz, gas, permisos, apps…"><NumeroEntrada valor={P.gastosFijos} onCambio={(v) => set({ gastosFijos: v })} paso={10} /></Campo>
              <Campo etiqueta={`Efectivo inicial (${mon()})`}><NumeroEntrada valor={P.efectivoInicial} onCambio={(v) => set({ efectivoInicial: v })} paso={50} min={-1e9} /></Campo>
            </div>
            <p className="text-xs font-semibold">Crecimiento mensual por escenario</p>
            <div className="grid grid-cols-3 gap-2">{ESC.map(([n, c]) => <Campo key={n} etiqueta={<span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: c }} />{n} %</span>}><NumeroEntrada valor={P.escenarios[n]} onCambio={(v) => set({ escenarios: { ...P.escenarios, [n]: v } })} paso={0.5} min={-100} /></Campo>)}</div>
          </div>
        </Tarjeta>

        <Tarjeta className="p-4 xl:col-span-2">
          <TituloTarjeta>Mes a mes · {ver}</TituloTarjeta>
          <div className="scroll-x"><table className="tabla">
            <thead><tr><th>Mes</th><th className="n">Ventas</th><th className="n">Ganancia bruta</th><th className="n">Gastos fijos</th><th className="n">Ganancia neta</th><th className="n">Efectivo</th></tr></thead>
            <tbody>{sel.filas.map((f, i) => <tr key={f.m}><td>{datos[b.hist.length + i]?.mes}</td><td className="n">{fmtUSD(f.ventas, 0)}</td><td className="n">{fmtUSD(f.bruta, 0)}</td><td className="n">{fmtUSD(P.gastosFijos, 0)}</td><td className={cx('n font-semibold', f.neta < 0 && 'text-burdeos')}>{fmtUSD(f.neta, 0)}</td><td className={cx('n', f.efectivo < 0 && 'text-burdeos')}>{fmtUSD(f.efectivo, 0)}</td></tr>)}</tbody>
          </table></div>
        </Tarjeta>

        {demanda.length > 0 && (
          <Tarjeta className="p-4 xl:col-span-2">
            <TituloTarjeta>Demanda esperada por producto (primer mes · {ver.toLowerCase()})</TituloTarjeta>
            <ul className="grid gap-2 sm:grid-cols-2">{demanda.map((d) => <li key={d.nombre} className="flex items-center gap-3"><span className="w-36 text-sm truncate">{d.nombre}</span><span className="flex-1 h-3 rounded-full bg-crema overflow-hidden"><span className="block h-full bg-salvia rounded-full" style={{ width: `${Math.round(d.parte * 100)}%` }} /></span><span className="w-20 text-right text-sm tabular-nums">≈ {d.unidades} u</span></li>)}</ul>
            <p className="text-xs text-topo mt-2">Según la mezcla de sabores vendidos en los últimos 90 días y el precio medio del catálogo ({fmtUSD(b.precioMedio)}).</p>
          </Tarjeta>
        )}
      </div>
      <p className="text-xs text-topo mt-4 flex gap-1.5"><Info size={14} className="shrink-0" />Son escenarios por supuestos, no predicciones: muestran qué pasaría si se cumple cada ritmo de crecimiento. El historial real se toma de los pedidos entregados.</p>
    </>
  );
}

/* ---------- Simulador de inversión ---------- */
function Simulador() {
  const { state, setDoc, add, update, remove, duplicate } = useStore();
  const { confirmar } = useUI();
  const S = state.simulador; const b = useBases();
  const set = (p) => setDoc('simulador', p);
  const margen = S.margenModo === 'recetas' && b.gananciaUnidad != null ? b.gananciaUnidad : Number(S.margenManual) || 0;
  const r = simularInversion({ equipos: state.equipos, capacidadActual: S.capacidadActual, aumento: S.aumento, ocupacion: S.ocupacion, margenUnidad: margen });
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 items-start">
      <Tarjeta className="p-4 sm:p-5">
        <TituloTarjeta accion={<Boton tam="sm" variante="suave" icono={Plus} onClick={() => add('equipos', { nombre: 'Nuevo equipo', costo: 0 })}>Equipo</Boton>}>Equipos a comprar</TituloTarjeta>
        {!state.equipos.length ? <Vacio icono={Factory} titulo="Sin equipos" texto="Añade horno, derretidora, refrigeración, moldes…" /> : (
          <div className="flex flex-col gap-2">
            {state.equipos.map((e) => (
              <div key={e.id} className="grid grid-cols-12 gap-2 items-end rounded-xl bg-white border border-lino/60 p-2.5">
                <Campo etiqueta="Equipo" className="col-span-7"><Entrada value={e.nombre} onChange={(ev) => update('equipos', e.id, { nombre: ev.target.value })} /></Campo>
                <Campo etiqueta={`Costo ${mon()}`} className="col-span-4"><NumeroEntrada valor={e.costo} onCambio={(v) => update('equipos', e.id, { costo: v })} paso={10} /></Campo>
                <div className="col-span-1 flex justify-end"><MenuFila etiqueta={e.nombre} onDuplicar={() => duplicate('equipos', e.id)} onEliminar={async () => { if (await confirmar({ titulo: `Quitar ${e.nombre}`, texto: 'Se quitará de la simulación.', boton: 'Quitar', peligro: true })) remove('equipos', e.id); }} /></div>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 mt-4">
          <Campo etiqueta="Capacidad actual (unidades/mes)"><NumeroEntrada valor={S.capacidadActual} onCambio={(v) => set({ capacidadActual: v })} paso={10} /></Campo>
          <Campo etiqueta="Aumento de capacidad %"><NumeroEntrada valor={S.aumento} onCambio={(v) => set({ aumento: v })} paso={5} /></Campo>
          <Campo etiqueta="Parte de la capacidad extra que venderás %" ayuda="Sé prudente: 60–80 %."><NumeroEntrada valor={S.ocupacion} onCambio={(v) => set({ ocupacion: Math.min(100, Number(v) || 0) })} paso={5} /></Campo>
          <Campo etiqueta={`Ganancia por unidad (${mon()})`} ayuda={S.margenModo === 'recetas' ? `Promedio de tus recetas activas: ${fmtUSD(b.gananciaUnidad)}` : 'Valor manual'}>
            <div className="flex gap-2"><Selector value={S.margenModo} onChange={(e) => set({ margenModo: e.target.value })} className="!w-32"><option value="recetas">Recetas</option><option value="manual">Manual</option></Selector>{S.margenModo === 'manual' && <NumeroEntrada aria-label="Ganancia por unidad manual" valor={S.margenManual} onCambio={(v) => set({ margenManual: v })} paso="0.05" />}</div>
          </Campo>
        </div>
      </Tarjeta>
      <Tarjeta className="p-4 sm:p-5">
        <TituloTarjeta>Resultado</TituloTarjeta>
        <dl className="text-sm divide-y divide-lino/60">
          <div className="flex justify-between py-2"><dt>Inversión total</dt><dd className="font-semibold tabular-nums">{fmtUSD(r.inversion)}</dd></div>
          <div className="flex justify-between py-2"><dt>Capacidad futura</dt><dd className="tabular-nums">{fmtNum(r.capacidadFutura, 0)} unidades/mes</dd></div>
          <div className="flex justify-between py-2"><dt>Unidades extra vendidas</dt><dd className="tabular-nums">{fmtNum(r.unidadesExtra, 0)} /mes</dd></div>
          <div className="flex justify-between py-2"><dt>Ganancia adicional mensual</dt><dd className="font-semibold tabular-nums">{fmtUSD(r.gananciaMensual)}</dd></div>
        </dl>
        <div className="mt-3"><p className="text-xs text-topo mb-1">Capacidad</p><div className="h-3 rounded-full bg-crema overflow-hidden flex"><span className="bg-burdeos" style={{ width: `${(Number(S.capacidadActual) / Math.max(1, r.capacidadFutura)) * 100}%` }} /><span className="bg-salvia" style={{ width: `${(1 - Number(S.capacidadActual) / Math.max(1, r.capacidadFutura)) * 100}%` }} /></div><p className="text-xs text-topo mt-1">+{fmtNum(S.aumento, 0)} % de capacidad</p></div>
        <div className={cx('rounded-2xl p-4 mt-4 flex items-center gap-3', r.meses == null ? 'bg-burdeos-50' : 'bg-salvia-claro')}>
          <CalendarCheck size={26} className={r.meses == null ? 'text-burdeos' : 'text-salvia-oscuro'} />
          <div><p className="text-xs uppercase tracking-wider">Recuperación estimada</p>
            <p className="text-2xl font-semibold tabular-nums">{r.meses == null ? 'No se recupera' : `≈ ${fmtNum(r.meses, 1)} meses`}</p>
            <p className="text-sm">{r.meses == null ? 'La ganancia adicional es 0: revisa capacidad, ventas o margen.' : `(≈ ${r.dias} días)`}</p></div>
        </div>
        <p className="text-xs text-topo mt-3">Recuperación = inversión ÷ ganancia adicional mensual. No incluye financiamiento, mantenimiento ni energía extra.</p>
      </Tarjeta>
    </div>
  );
}

/* ---------- Fabricar vs. comprar ---------- */
function FabricarComprar() {
  const { state, add, update, remove, duplicate } = useStore();
  const { confirmar } = useUI();
  const nuevo = () => add('insumos', { nombre: 'Nuevo insumo', usoMensual: 1, usoUnidad: 'kg', densidad: '', opciones: [{ id: Math.random().toString(36).slice(2), nombre: 'Compra pequeña', tipo: 'compra', cantidad: 1, unidad: 'lb', precio: 0 }, { id: Math.random().toString(36).slice(2), nombre: 'Al por mayor', tipo: 'compra', cantidad: 5, unidad: 'lb', precio: 0 }, { id: Math.random().toString(36).slice(2), nombre: 'Fabricación propia', tipo: 'fabricar', cantidad: 1, unidad: 'kg', precio: 0, detalle: '' }] });
  return (
    <>
      <div className="flex justify-between items-center mb-4"><p className="text-sm text-topo max-w-xl">Compara el costo por onza y por gramo de comprar un insumo en presentación pequeña, al por mayor o hacerlo en casa (incluye en «precio» ingredientes, energía y tu tiempo).</p><Boton icono={Plus} onClick={nuevo}>Insumo</Boton></div>
      {!state.insumos.length ? <Vacio icono={Scale} titulo="Sin comparaciones" /> : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {state.insumos.map((ins) => {
            const c = compararOpciones(ins);
            const setOp = (id, k, v) => update('insumos', ins.id, { opciones: ins.opciones.map((o) => (o.id === id ? { ...o, [k]: v } : o)) });
            return (
              <Tarjeta key={ins.id} className="p-4 sm:p-5">
                <div className="flex items-start gap-2 mb-3">
                  <Campo etiqueta="Insumo" className="flex-1"><Entrada value={ins.nombre} onChange={(e) => update('insumos', ins.id, { nombre: e.target.value })} className="font-serif text-xl font-semibold text-burdeos" /></Campo>
                  {ins.demo && <Insignia tono="alerta" className="mt-7">Ejemplo</Insignia>}
                  <div className="mt-6"><MenuFila etiqueta={ins.nombre} onDuplicar={() => duplicate('insumos', ins.id)} onEliminar={async () => { if (await confirmar({ titulo: `Eliminar ${ins.nombre}`, texto: 'Se eliminará la comparación.', boton: 'Eliminar', peligro: true })) remove('insumos', ins.id); }} /></div>
                </div>
                <div className="scroll-x"><table className="tabla min-w-[560px]">
                  <thead><tr><th>Opción</th><th>Cantidad</th><th>Unidad</th><th>Precio {mon()}</th><th className="n">Costo/oz</th><th className="n">Costo/g</th><th /></tr></thead>
                  <tbody>{c.opciones.map((o) => (
                    <tr key={o.id} className={cx(c.mejor?.id === o.id && 'bg-salvia-claro')}>
                      <td><Entrada aria-label="Nombre de la opción" value={o.nombre} onChange={(e) => setOp(o.id, 'nombre', e.target.value)} className="min-w-[130px]" /></td>
                      <td><NumeroEntrada aria-label="Cantidad" valor={o.cantidad} onCambio={(v) => setOp(o.id, 'cantidad', v)} className="w-20" /></td>
                      <td><Selector aria-label="Unidad" value={o.unidad} onChange={(e) => setOp(o.id, 'unidad', e.target.value)} className="min-w-[5rem] !pr-7">{Object.keys(UNIDADES).filter((u) => UNIDADES[u].dim !== 'cont').map((u) => <option key={u}>{u}</option>)}</Selector></td>
                      <td><NumeroEntrada aria-label="Precio" valor={o.precio} onCambio={(v) => setOp(o.id, 'precio', v)} paso="0.01" className="w-24" /></td>
                      <td className="n font-semibold">{fmtUSD(o.porOz)}</td><td className="n text-topo">{o.porG == null ? '—' : `$${fmtNum(o.porG, 4)}`}</td>
                      <td><BotonIcono icono={Trash2} etiqueta="Quitar opción" onClick={() => update('insumos', ins.id, { opciones: ins.opciones.filter((x) => x.id !== o.id) })} /></td>
                    </tr>
                  ))}</tbody>
                </table></div>
                <Boton tam="sm" variante="suave" icono={Plus} className="mt-2" onClick={() => update('insumos', ins.id, { opciones: [...ins.opciones, { id: Math.random().toString(36).slice(2), nombre: 'Otra opción', tipo: 'compra', cantidad: 1, unidad: 'lb', precio: 0 }] })}>Opción</Boton>
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <Campo etiqueta="Uso mensual"><NumeroEntrada valor={ins.usoMensual} onCambio={(v) => update('insumos', ins.id, { usoMensual: v })} /></Campo>
                  <Campo etiqueta="Unidad"><Selector value={ins.usoUnidad} onChange={(e) => update('insumos', ins.id, { usoUnidad: e.target.value })}>{Object.keys(UNIDADES).filter((u) => UNIDADES[u].dim === 'masa').map((u) => <option key={u}>{u}</option>)}</Selector></Campo>
                </div>
                {c.mejor && (
                  <div className="rounded-2xl bg-salvia-claro text-salvia-oscuro p-4 mt-3 flex items-center gap-3">
                    <PiggyBank size={26} />
                    <div><p className="text-xs uppercase tracking-wider">Mejor opción: {c.mejor.nombre}</p><p className="text-2xl font-semibold tabular-nums">{fmtUSD(c.ahorroMensual)} <span className="text-sm font-normal">ahorro al mes</span></p><p className="text-sm">vs. {c.peor?.nombre} · {fmtUSD(c.ahorroAnual)} al año</p></div>
                  </div>
                )}
              </Tarjeta>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ---------- Gastos: compras confirmadas (se registran solas al confirmar una compra) ---------- */
function Gastos() {
  const { state } = useStore();
  const nav = useNav();
  const meses = useMemo(() => ventasMensuales(state, 6), [state]);
  const actual = meses[meses.length - 1];
  const prom = r2(meses.reduce((a, m) => a + m.compras, 0) / meses.length);
  const compras = state.compras.filter((c) => c.estado === 'confirmada').sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  const porCategoria = useMemo(() => {
    const t = {};
    for (const c of compras.filter((x) => (x.fecha || '').slice(0, 7) === actual.clave)) for (const l of c.lineas) { const cat = state.ingredientes.find((i) => i.id === l.ingredienteId)?.categoria || 'Otro'; t[cat] = r2((t[cat] || 0) + Number(l.total || 0)); }
    return Object.entries(t).sort((a, b) => b[1] - a[1]);
  }, [compras, actual.clave, state.ingredientes]);
  const totalCat = porCategoria.reduce((a, [, v]) => a + v, 0);
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KPI icono={Wallet} etiqueta="Compras este mes" valor={fmtUSD(actual.compras)} detalle={`${compras.filter((c) => (c.fecha || '').slice(0, 7) === actual.clave).length} facturas`} />
        <KPI icono={Coins} etiqueta="Promedio mensual" valor={fmtUSD(prom)} detalle="Últimos 6 meses" />
        <KPI icono={TrendingUp} etiqueta="Ventas este mes" valor={fmtUSD(actual.ventas)} detalle="Pedidos entregados" />
        <KPI icono={PiggyBank} etiqueta="Ventas − compras" valor={fmtUSD(actual.flujo)} detalle="Flujo del mes" tono={actual.flujo < 0 ? 'alerta' : 'normal'} />
      </div>
      <Tarjeta className="p-4 sm:p-5">
        <TituloTarjeta>Ventas y compras por mes</TituloTarjeta>
        <div className="h-64 -ml-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={meses} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="#C4B5A3" strokeOpacity={0.35} vertical={false} />
              <XAxis dataKey="mes" tick={{ fontSize: 12, fill: '#6f5f52' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#6f5f52' }} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => fmtUSD(v, 0)} />
              <Tooltip formatter={(v, n) => [fmtUSD(v), n]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="ventas" name="Ventas" fill="#440512" radius={[6, 6, 0, 0]} maxBarSize={28} />
              <Bar dataKey="compras" name="Compras" fill="#C5A059" radius={[6, 6, 0, 0]} maxBarSize={28} />
              <Line dataKey="flujo" name="Ventas − compras" stroke="#6B7A62" strokeWidth={2} dot={{ r: 3 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Tarjeta>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
        <Tarjeta className="p-3 sm:p-4">
          <TituloTarjeta accion={<Boton tam="sm" variante="suave" onClick={() => nav.ir('inventario', { tab: 'compras' })}>Registrar compra</Boton>}>Compras confirmadas</TituloTarjeta>
          {!compras.length ? <Vacio icono={Wallet} titulo="Sin gastos registrados" texto="Al confirmar una compra en Inventario, aparece aquí automáticamente." /> : (
            <div className="scroll-x"><table className="tabla">
              <thead><tr><th>Fecha</th><th>Comercio</th><th>Factura</th><th className="n">Ítems</th><th className="n">Total</th></tr></thead>
              <tbody>{compras.map((c) => <tr key={c.id} className="cursor-pointer hover:bg-crema/60" onClick={() => nav.ir('inventario', { tab: 'compras' })}><td>{fmtFecha(c.fecha)}</td><td className="font-semibold">{c.proveedor || '—'}</td><td>{c.numero || '—'}</td><td className="n">{c.lineas.length}</td><td className="n font-semibold">{fmtUSD(totalCompra(c))}</td></tr>)}</tbody>
            </table></div>
          )}
        </Tarjeta>
        <Tarjeta className="p-4">
          <TituloTarjeta>Este mes por categoría</TituloTarjeta>
          {!porCategoria.length ? <p className="text-sm text-topo">Sin compras este mes.</p> : (
            <ul className="grid gap-2">{porCategoria.map(([cat, v]) => (
              <li key={cat}><div className="flex justify-between text-sm"><span>{cat}</span><span className="tabular-nums font-semibold">{fmtUSD(v)}</span></div><div className="h-2 rounded-full bg-crema mt-1 overflow-hidden"><div className="h-full bg-burdeos" style={{ width: `${(v / totalCat) * 100}%` }} /></div></li>
            ))}</ul>
          )}
          <p className="text-[0.7rem] text-topo mt-3">Los gastos fijos (luz, gas, permisos) se editan en Proyecciones.</p>
        </Tarjeta>
      </div>
    </div>
  );
}
