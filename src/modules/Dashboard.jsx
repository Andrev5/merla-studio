import { useMemo, useState } from 'react';
import { Wallet, Coins, TrendingUp, AlertTriangle, CalendarClock, Plus, Trash2, ArrowRight, ShoppingCart, ChefHat, Gift, Package, BookOpen, CheckCircle2, Circle } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useStore } from '../data/store.jsx';
import { usePermisos } from '../data/sesion.jsx';
import { useNav } from '../App.jsx';
import { Tarjeta, TituloTarjeta, KPI, Boton, BotonIcono, Insignia, Segmentado, Entrada, Foto, cx } from '../components/ui.jsx';
import { kpis, fmtUSD, fmtPct, fmtCant, fmtFecha, hoyISO, totalPedido, estadoStock } from '../lib/calc.js';

export default function Dashboard() {
  const { state, add, update, remove } = useStore();
  const nav = useNav();
  // Visor: sin inversión, ventas, ganancia, historial de ventas ni precios; sin registrar datos
  const { puedeEditar, veFinanzas } = usePermisos();
  const [rango, setRango] = useState('30d');
  const k = useMemo(() => kpis(state, rango), [state, rango]);
  const hoy = hoyISO();
  const nombreCliente = (id) => state.clientes.find((c) => c.id === id)?.nombre || 'Cliente';
  const [tarea, setTarea] = useState('');
  const destacados = state.recetas.filter((r) => r.activo).slice(0, 4);
  const etiquetaRango = { '7d': 'Últimos 7 días', '30d': 'Últimos 30 días', mes: 'Mes actual' }[rango];

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <p className="font-script text-2xl text-oro-oscuro leading-none">{state.ajustes.negocio || 'Maison Merla'}</p>
          <h1 className="font-serif text-[2.2rem] sm:text-[2.7rem] leading-[1.05] font-semibold text-burdeos">{nav.usuario?.saludo || 'Hola'}, {nav.usuario?.nombre}</h1>
          <p className="text-sm text-topo first-letter:uppercase">{new Date().toLocaleDateString('es-PR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        {veFinanzas && <Segmentado etiqueta="Rango de fechas" opciones={[{ valor: '7d', texto: '7 días' }, { valor: '30d', texto: '30 días' }, { valor: 'mes', texto: 'Mes actual' }]} valor={rango} onCambio={setRango} />}
      </header>

      <div className={cx('grid gap-3 mb-5', veFinanzas ? 'grid-cols-2 lg:grid-cols-5' : 'grid-cols-2')}>
        {veFinanzas && <>
          <KPI icono={Wallet} etiqueta="Inversión" valor={fmtUSD(k.inversion)} detalle="Compras confirmadas" onClick={() => nav.ir('inventario', { tab: 'compras' })} />
          <KPI icono={Coins} etiqueta="Ventas" valor={fmtUSD(k.ventas)} detalle={k.variacion == null ? 'Pedidos entregados' : <span className={k.variacion >= 0 ? 'text-salvia-oscuro font-semibold' : 'text-burdeos font-semibold'}>{k.variacion >= 0 ? '▲' : '▼'} {fmtPct(Math.abs(k.variacion))} vs. periodo anterior</span>} onClick={() => nav.ir('pedidos', { vista: 'historial' })} />
          <KPI icono={TrendingUp} etiqueta="Ganancia" valor={fmtUSD(k.ganancia)} detalle={`Margen ${fmtPct(k.margen)} · bruta`} onClick={() => nav.ir('finanzas')} />
        </>}
        <KPI icono={AlertTriangle} etiqueta="Stock bajo" valor={k.stockBajo.length} detalle={`${k.porVencer.length} por vencer`} tono={k.stockBajo.length ? 'alerta' : 'normal'} onClick={() => nav.ir('inventario', { filtro: 'bajo' })} />
        <KPI icono={CalendarClock} etiqueta="Próximos pedidos" valor={k.proximos.length} detalle="En los próximos 7 días" onClick={() => nav.ir('pedidos', { vista: 'calendario' })} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {veFinanzas && <Tarjeta className="p-4 lg:col-span-2">
          <TituloTarjeta accion={<Insignia tono="oro">{fmtUSD(k.ventas)} · {etiquetaRango}</Insignia>}>Historial de ventas</TituloTarjeta>
          <div className="h-56" role="img" aria-label={`Ventas por día, ${etiquetaRango}: total ${fmtUSD(k.ventas)}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={k.serie} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e6dccf" />
                <XAxis dataKey="fecha" tickFormatter={(d) => fmtFecha(d, { day: 'numeric', month: 'short' })} tick={{ fontSize: 11, fill: '#6f5f52' }} interval={rango === '7d' ? 0 : 'preserveStartEnd'} minTickGap={18} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#6f5f52' }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                <Tooltip cursor={{ fill: '#f8eeeb' }} formatter={(v) => [fmtUSD(v), 'Ventas']} labelFormatter={(d) => fmtFecha(d, { weekday: 'short', day: 'numeric', month: 'short' })} contentStyle={{ borderRadius: 12, border: '1px solid #C4B5A3', fontFamily: 'Montserrat', fontSize: 12 }} />
                <Bar dataKey="ventas" fill="#440512" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Tarjeta>}

        <Tarjeta className="p-4">
          <TituloTarjeta accion={<button className="text-xs font-semibold text-burdeos inline-flex items-center gap-1 min-h-[36px]" onClick={() => nav.ir('inventario', { filtro: 'bajo' })}>Ver inventario<ArrowRight size={14} /></button>}>Stock bajo</TituloTarjeta>
          {k.stockBajo.length ? (
            <ul className="flex flex-col divide-y divide-lino/60">
              {k.stockBajo.slice(0, 6).map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 py-2"><span className="text-sm truncate">{i.nombre}</span><span className="flex items-center gap-2"><span className="text-sm tabular-nums font-semibold">{fmtCant(i.stock, i.unidad)}</span><Insignia tono="alerta">Bajo</Insignia></span></li>
              ))}
            </ul>
          ) : <p className="text-sm text-topo py-4">Todo el stock está por encima del mínimo.</p>}
          {k.porVencer.length > 0 && <p className="text-xs text-[#7a4706] bg-ambar-claro rounded-lg px-3 py-2 mt-3">{k.porVencer.map((i) => `${i.nombre} (${fmtFecha(i.vence)})`).join(' · ')} {k.porVencer.length === 1 ? 'vence' : 'vencen'} pronto.</p>}
        </Tarjeta>

        <Tarjeta className="p-4">
          <TituloTarjeta accion={<button className="text-xs font-semibold text-burdeos inline-flex items-center gap-1 min-h-[36px]" onClick={() => nav.ir('pedidos')}>Ver todos<ArrowRight size={14} /></button>}>Próximos pedidos</TituloTarjeta>
          {k.proximos.length ? (
            <ul className="flex flex-col gap-2">
              {k.proximos.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora)).slice(0, 5).map((p) => (
                <li key={p.id}><button onClick={() => nav.ir('pedidos', { pedidoId: p.id })} className="w-full flex items-center gap-3 rounded-xl border border-lino/60 bg-white px-3 py-2 text-left hover:border-burdeos">
                  <span className="text-center w-11 shrink-0"><span className="block text-[0.62rem] uppercase text-topo">{fmtFecha(p.fecha, { weekday: 'short' })}</span><span className="block font-serif text-xl font-semibold text-burdeos leading-none">{Number(p.fecha.slice(8))}</span></span>
                  <span className="flex-1 min-w-0"><span className="block text-sm font-semibold truncate">{p.numero} · {nombreCliente(p.clienteId)}</span><span className="block text-xs text-topo truncate">{p.items.map((it) => it.nombre).join(', ')}{veFinanzas && ` · ${fmtUSD(totalPedido(p))}`}</span></span>
                  <Insignia tono={p.estado === 'Listo' ? 'ok' : p.estado === 'Preparando' ? 'oro' : 'ambar'}>{p.estado}</Insignia>
                </button></li>
              ))}
            </ul>
          ) : <p className="text-sm text-topo py-4">No hay entregas en los próximos 7 días.</p>}
        </Tarjeta>

        <Tarjeta className="p-4">
          <TituloTarjeta>Tareas</TituloTarjeta>
          {!puedeEditar ? (
            state.tareas.length ? (
              <ul className="flex flex-col">
                {state.tareas.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 border-b border-lino/50 min-h-[46px] text-sm">
                    {t.hecho ? <CheckCircle2 size={18} className="text-salvia shrink-0" aria-label="Hecha" /> : <Circle size={18} className="text-lino shrink-0" aria-label="Pendiente" />}
                    <span className={cx(t.hecho && 'line-through text-topo')}>{t.texto}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-topo py-4">No hay tareas.</p>
          ) : <>
          <ul className="flex flex-col">
            {state.tareas.map((t) => (
              <li key={t.id} className="flex items-center gap-2 border-b border-lino/50 min-h-[46px]">
                <input type="checkbox" className="w-5 h-5 accent-burdeos shrink-0" checked={t.hecho} onChange={(e) => update('tareas', t.id, { hecho: e.target.checked })} aria-label={`Marcar «${t.texto}»`} />
                <input className={cx('flex-1 min-w-0 bg-transparent text-sm py-2 focus:outline-none focus:bg-white rounded px-1', t.hecho && 'line-through text-topo')} value={t.texto} onChange={(e) => update('tareas', t.id, { texto: e.target.value })} aria-label="Texto de la tarea" />
                <BotonIcono icono={Trash2} etiqueta="Eliminar tarea" onClick={() => remove('tareas', t.id)} />
              </li>
            ))}
          </ul>
          <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); if (tarea.trim()) { add('tareas', { texto: tarea.trim(), hecho: false }); setTarea(''); } }}>
            <Entrada value={tarea} onChange={(e) => setTarea(e.target.value)} placeholder="Nueva tarea" aria-label="Nueva tarea" />
            <Boton type="submit" icono={Plus} aria-label="Añadir tarea" className="shrink-0" />
          </form>
          {state.tareas.some((t) => t.hecho) && <button className="text-xs text-topo underline mt-2 min-h-[32px]" onClick={() => state.tareas.filter((t) => t.hecho).forEach((t) => remove('tareas', t.id))}>Quitar completadas</button>}
          </>}
        </Tarjeta>

        <Tarjeta className="p-4">
          <TituloTarjeta>Accesos rápidos</TituloTarjeta>
          <div className="grid grid-cols-2 gap-2">
            {(puedeEditar
              ? [[ShoppingCart, 'Registrar compra', () => nav.ir('inventario', { tab: 'compras' })], [ChefHat, 'Nuevo lote', () => nav.ir('produccion')], [Gift, 'Arma tu caja', () => nav.ir('colecciones')], [CalendarClock, 'Calendario', () => nav.ir('pedidos', { vista: 'calendario' })]]
              : [[Package, 'Inventario', () => nav.ir('inventario')], [BookOpen, 'Recetas', () => nav.ir('recetas')], [ChefHat, 'Producción', () => nav.ir('produccion')], [CalendarClock, 'Calendario', () => nav.ir('pedidos', { vista: 'calendario' })]]
            ).map(([I, t, fn]) => (
              <button key={t} onClick={fn} className="flex flex-col items-start gap-2 rounded-xl border border-lino/60 bg-white p-3 text-left text-sm font-semibold hover:border-burdeos min-h-[76px]"><I size={20} strokeWidth={1.6} className="text-burdeos" />{t}</button>
            ))}
          </div>
        </Tarjeta>
      </div>

      {destacados.length > 0 && (
        <section className="mt-6">
          <h2 className="font-sans text-[0.72rem] font-semibold tracking-[0.16em] uppercase mb-3">Productos destacados</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {destacados.map((r) => (
              <button key={r.id} onClick={() => nav.ir('recetas', { recetaId: r.id })} className="bg-superficie border border-lino/60 rounded-tarjeta overflow-hidden text-left hover:border-burdeos">
                <Foto src={r.foto} alt={r.nombre} className="w-full h-28 sm:h-36" />
                <span className="block px-3 py-2"><span className="block text-xs font-semibold tracking-[0.1em] uppercase">{r.nombre}</span>{veFinanzas ? <span className="block text-sm text-topo">{fmtUSD(r.precio)}</span> : <span className="block text-sm text-topo">{r.coleccion}</span>}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {veFinanzas && <p className="text-[0.7rem] text-topo mt-6">Ventas = pedidos entregados en el periodo. Ganancia = ventas − costo de producción de lo vendido (según recetas). Inversión = compras confirmadas.</p>}
    </>
  );
}
