import { useEffect, useMemo, useState } from 'react';
import { Plus, ChevronLeft, ChevronRight, ShoppingBag, MessageCircle, FileText, Search, Users, Trash2, UserPlus, Gift } from 'lucide-react';
import { useStore, nuevoId } from '../data/store.jsx';
import { usePermisos } from '../data/sesion.jsx';
import { useNav } from '../App.jsx';
import { Encabezado, Tarjeta, Boton, BotonIcono, Insignia, Campo, Entrada, Selector, Texto, NumeroEntrada, Segmentado, Modal, MenuFila, Vacio, Interruptor, useUI, cx } from '../components/ui.jsx';
import { totalPedido, fmtUSD, fmtFecha, hoyISO, sumarDias, iso, deISO, r2, mon } from '../lib/calc.js';
import { enlaceWhatsApp, textoPedido } from '../lib/exportar.js';
import { siguientePedido, FormCliente } from './Colecciones.jsx';
import { crearFacturaDesdePedido } from './Facturas.jsx';

export const ESTADOS = ['Pendiente', 'Preparando', 'Listo', 'Entregado', 'Cancelado'];
export const tonoEstado = { Pendiente: 'ambar', Preparando: 'oro', Listo: 'ok', Entregado: 'salvia', Cancelado: 'neutro' };

/** Cambia estado y descuenta/devuelve el empaque de las cajas al entregar (una sola vez). */
export function useCambiarEstado() {
  const { state, transaccion } = useStore();
  const { avisar } = useUI();
  return (pedido, estado) => {
    try {
      transaccion((s) => {
        const p = s.pedidos.find((x) => x.id === pedido.id); if (!p || p.estado === estado) return;
        const mover = (signo) => { for (const it of p.items || []) { const caja = s.cajas.find((c) => c.id === it.cajaId); const ing = caja && s.ingredientes.find((i) => i.id === caja.empaqueId); if (ing) ing.stock = r2(Number(ing.stock) + signo * Number(it.cantidad || 1)); } };
        if (estado === 'Entregado' && !p.empaqueDescontado) { mover(-1); p.empaqueDescontado = true; }
        if (estado !== 'Entregado' && p.empaqueDescontado) { mover(+1); p.empaqueDescontado = false; }
        p.estado = estado;
      });
      avisar(`Pedido ${pedido.numero}: ${estado}.`);
    } catch (e) { avisar(e.message, 'error'); }
  };
}

export default function Pedidos() {
  const { state } = useStore();
  const nav = useNav();
  const { puedeEditar } = usePermisos();
  const [vista, setVista] = useState(nav.params.vista || 'lista');
  const [edit, setEdit] = useState(null);
  useEffect(() => { if (nav.params.pedidoId) { const p = state.pedidos.find((x) => x.id === nav.params.pedidoId); if (p) setEdit(p); } }, [nav.params.pedidoId]); // eslint-disable-line
  const nuevo = () => setEdit({ numero: siguientePedido(state.pedidos), clienteId: '', fecha: sumarDias(hoyISO(), 1), hora: '15:00', estado: 'Pendiente', descuento: 0, notas: '', pagado: false, items: [] });
  return (
    <>
      <Encabezado titulo="Pedidos" subtitulo="Lista, calendario de entregas, historial y clientes." acciones={puedeEditar && <><Boton variante="secundario" icono={Gift} onClick={() => nav.ir('colecciones')}>Arma tu caja</Boton><Boton icono={Plus} onClick={nuevo}>Nuevo pedido</Boton></>} />
      <Segmentado etiqueta="Vista" className="mb-4 max-w-full overflow-x-auto" opciones={[{ valor: 'lista', texto: 'Lista' }, { valor: 'calendario', texto: 'Calendario' }, { valor: 'historial', texto: 'Historial' }, { valor: 'clientes', texto: 'Clientes' }]} valor={vista} onCambio={setVista} />
      {vista === 'lista' && <Lista onEditar={setEdit} />}
      {vista === 'calendario' && <Calendario onEditar={setEdit} />}
      {vista === 'historial' && <Historial onEditar={setEdit} />}
      {vista === 'clientes' && <Clientes />}
      {edit && (puedeEditar ? <FormPedido inicial={edit} onCerrar={() => setEdit(null)} /> : <DetallePedido p={edit} onCerrar={() => setEdit(null)} />)}
    </>
  );
}

/** Pedido en solo lectura (rol «visor»): qué, para quién y cuándo; sin precios ni pagos. */
function DetallePedido({ p, onCerrar }) {
  const { state } = useStore();
  const cliente = state.clientes.find((c) => c.id === p.clienteId);
  return (
    <Modal abierto ancho="max-w-xl" titulo={`Pedido ${p.numero}`} onCerrar={onCerrar} pie={<Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-topo">Cliente</dt><dd className="font-semibold">{cliente?.nombre || 'Sin cliente'}</dd>
        <dt className="text-topo">Entrega</dt><dd>{fmtFecha(p.fecha, { weekday: 'long', day: 'numeric', month: 'long' })}{p.hora ? ` · ${p.hora}` : ''}</dd>
        <dt className="text-topo">Estado</dt><dd><Insignia tono={tonoEstado[p.estado]}>{p.estado}</Insignia></dd>
      </dl>
      <h3 className="text-xs font-semibold tracking-[0.14em] uppercase mt-5 mb-2">Productos</h3>
      <ul className="flex flex-col gap-2">
        {p.items.map((it, i) => (
          <li key={it.id || i} className="rounded-xl bg-white border border-lino/60 p-2.5 text-sm">
            <span className="font-semibold">{Number(it.cantidad) > 1 ? `${it.cantidad} × ` : ''}{it.nombre || 'Producto'}</span>
            {it.contenido?.length > 0 && <span className="block text-xs text-topo">{it.contenido.map((c) => `${c.cantidad} ${c.nombre}`).join(', ')}</span>}
          </li>
        ))}
        {!p.items.length && <li className="text-sm text-topo">Sin productos.</li>}
      </ul>
      {p.notas && <p className="text-sm mt-4 rounded-xl bg-crema/70 border border-lino/60 p-3 whitespace-pre-line">{p.notas}</p>}
    </Modal>
  );
}

function TarjetaPedido({ p, onEditar }) {
  const { state, remove, duplicate, add } = useStore();
  const { confirmar, avisar } = useUI();
  const nav = useNav();
  const cambiar = useCambiarEstado();
  const { puedeEditar, veFinanzas } = usePermisos();
  const cliente = state.clientes.find((c) => c.id === p.clienteId);
  const factura = state.facturas.find((f) => f.pedidoId === p.id);
  return (
    <Tarjeta className="p-3.5">
      <div className="flex items-start gap-3">
        <span className="text-center w-12 shrink-0 rounded-xl bg-crema border border-lino/60 py-1.5"><span className="block text-[0.6rem] uppercase text-topo">{fmtFecha(p.fecha, { month: 'short' })}</span><span className="block font-serif text-2xl font-semibold text-burdeos leading-none">{Number(p.fecha?.slice(8))}</span><span className="block text-[0.6rem] text-topo">{p.hora}</span></span>
        <button className="flex-1 min-w-0 text-left" onClick={() => onEditar(p)}>
          <span className="block font-semibold">{p.numero} · {cliente?.nombre || 'Sin cliente'}</span>
          <span className="block text-xs text-topo truncate">{p.items.map((it) => `${it.cantidad > 1 ? it.cantidad + ' × ' : ''}${it.nombre}`).join(', ') || 'Sin productos'}</span>
          {veFinanzas && <span className="block text-sm font-semibold tabular-nums mt-0.5">{fmtUSD(totalPedido(p))} {p.pagado && <Insignia tono="ok" className="ml-1">Pagado</Insignia>} {factura && <Insignia tono="neutro" className="ml-1">{factura.numero}</Insignia>}</span>}
        </button>
        <MenuFila etiqueta={`pedido ${p.numero}`} onEditar={() => onEditar(p)}
          extra={[
            { texto: 'Enviar por WhatsApp', icono: MessageCircle, fn: () => window.open(enlaceWhatsApp(textoPedido(p, cliente, state.ajustes), cliente?.telefono), '_blank', 'noopener') },
            { texto: factura ? 'Ver factura' : 'Generar factura', icono: FileText, fn: () => { if (!factura) { const f = add('facturas', crearFacturaDesdePedido(p, state)); avisar(`Factura ${f.numero} creada.`); nav.ir('facturas', { facturaId: f.id }); } else nav.ir('facturas', { facturaId: factura.id }); } },
          ]}
          onDuplicar={() => { duplicate('pedidos', p.id, { numero: siguientePedido(state.pedidos), estado: 'Pendiente', pagado: false, empaqueDescontado: false, fecha: sumarDias(hoyISO(), 1) }); avisar('Pedido duplicado.'); }}
          onEliminar={async () => { if (await confirmar({ titulo: `Eliminar pedido ${p.numero}`, texto: p.empaqueDescontado ? 'El empaque descontado al entregarlo no se devolverá al inventario. Para devolverlo, cambia antes el estado.' : 'Se eliminará el pedido.', boton: 'Eliminar', peligro: true })) remove('pedidos', p.id); }} />
      </div>
      <div className="flex items-center gap-2 mt-2.5">
        {puedeEditar && <Selector aria-label={`Estado del pedido ${p.numero}`} value={p.estado} onChange={(e) => cambiar(p, e.target.value)} className="!min-h-[38px] !w-auto text-xs font-semibold">{ESTADOS.map((s) => <option key={s}>{s}</option>)}</Selector>}
        <Insignia tono={tonoEstado[p.estado]}>{p.estado}</Insignia>
      </div>
    </Tarjeta>
  );
}

function Lista({ onEditar }) {
  const { state } = useStore();
  const activos = state.pedidos.filter((p) => !['Entregado', 'Cancelado'].includes(p.estado)).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const grupos = ESTADOS.slice(0, 3).map((e) => [e, activos.filter((p) => p.estado === e)]);
  if (!activos.length) return <Vacio icono={ShoppingBag} titulo="Sin pedidos activos" texto="Crea un pedido o arma una caja." />;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {grupos.map(([e, ps]) => (
        <section key={e} className="min-w-0">
          <h2 className="flex items-center gap-2 font-sans text-[0.72rem] font-semibold tracking-[0.16em] uppercase mb-2"><Insignia tono={tonoEstado[e]}>{ps.length}</Insignia>{e}</h2>
          <div className="flex flex-col gap-2">{ps.length ? ps.map((p) => <TarjetaPedido key={p.id} p={p} onEditar={onEditar} />) : <p className="text-sm text-topo border border-dashed border-lino rounded-xl p-4 text-center">Ninguno</p>}</div>
        </section>
      ))}
    </div>
  );
}

function Calendario({ onEditar }) {
  const { state } = useStore();
  const hoy = hoyISO();
  const [mes, setMes] = useState(() => { const d = deISO(hoy); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [dia, setDia] = useState(hoy);
  const inicio = new Date(mes); const offset = (inicio.getDay() + 6) % 7; inicio.setDate(1 - offset);
  const dias = Array.from({ length: 42 }, (_, i) => { const d = new Date(inicio); d.setDate(inicio.getDate() + i); return iso(d); });
  const porDia = useMemo(() => { const m = {}; for (const p of state.pedidos) if (p.estado !== 'Cancelado') (m[p.fecha] ||= []).push(p); return m; }, [state.pedidos]);
  const delDia = (porDia[dia] || []).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start">
      <Tarjeta className="p-4">
        <div className="flex items-center justify-between mb-3">
          <BotonIcono icono={ChevronLeft} etiqueta="Mes anterior" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} />
          <h2 className="font-serif text-2xl font-semibold text-burdeos first-letter:uppercase">{mes.toLocaleDateString('es-PR', { month: 'long', year: 'numeric' })}</h2>
          <BotonIcono icono={ChevronRight} etiqueta="Mes siguiente" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} />
        </div>
        <div className="grid grid-cols-7 text-center text-[0.68rem] font-semibold text-topo mb-1">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i}>{d}</span>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {dias.map((d) => { const ps = porDia[d] || []; const fuera = deISO(d).getMonth() !== mes.getMonth(); return (
            <button key={d} onClick={() => setDia(d)} aria-pressed={dia === d} aria-label={`${fmtFecha(d, { day: 'numeric', month: 'long' })}: ${ps.length} pedidos`}
              className={cx('aspect-square sm:aspect-[1.2] rounded-xl flex flex-col items-center justify-center gap-0.5 text-sm', dia === d ? 'bg-burdeos text-crema' : d === hoy ? 'border border-burdeos text-burdeos' : 'hover:bg-burdeos-50', fuera && dia !== d && 'text-lino')}>
              <span className="tabular-nums">{Number(d.slice(8))}</span>
              {ps.length > 0 && <span className={cx('text-[0.6rem] font-semibold rounded-full px-1.5', dia === d ? 'bg-crema text-burdeos' : ps.some((p) => p.estado !== 'Entregado') ? 'bg-oro text-cacao' : 'bg-salvia-claro text-salvia-oscuro')}>{ps.length}</span>}
            </button>
          ); })}
        </div>
        <Boton variante="fantasma" tam="sm" className="mt-2" onClick={() => { const d = deISO(hoy); setMes(new Date(d.getFullYear(), d.getMonth(), 1)); setDia(hoy); }}>Hoy</Boton>
      </Tarjeta>
      <section className="min-w-0">
        <h2 className="font-serif text-2xl font-semibold text-burdeos mb-2 first-letter:uppercase">Pedidos del {fmtFecha(dia, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        <div className="flex flex-col gap-2">{delDia.length ? delDia.map((p) => <TarjetaPedido key={p.id} p={p} onEditar={onEditar} />) : <p className="text-sm text-topo">No hay entregas este día.</p>}</div>
      </section>
    </div>
  );
}

function Historial({ onEditar }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('Entregado');
  const { veFinanzas } = usePermisos();
  const nombre = (id) => state.clientes.find((c) => c.id === id)?.nombre || '';
  const lista = state.pedidos.filter((p) => (estado === 'Todos' ? true : p.estado === estado)).filter((p) => !q || `${p.numero} ${nombre(p.clienteId)}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.fecha.localeCompare(a.fecha));
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-3">
        <label className="relative flex-1 min-w-[200px]"><span className="sr-only">Buscar</span><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-topo" /><Entrada className="pl-9" placeholder="Buscar por número o cliente" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <Segmentado etiqueta="Estado" opciones={['Entregado', 'Cancelado', 'Todos']} valor={estado} onCambio={setEstado} />
      </div>
      <p className="text-sm text-topo mb-2">{lista.length} pedidos{veFinanzas && ` · ${fmtUSD(lista.reduce((a, p) => a + totalPedido(p), 0))}`}</p>
      <Tarjeta className="p-3"><div className="scroll-x"><table className="tabla">
        <thead><tr><th>Pedido</th><th>Fecha</th><th>Cliente</th><th>Productos</th>{veFinanzas && <th className="n">Total</th>}<th>Estado</th></tr></thead>
        <tbody>{lista.slice(0, 200).map((p) => (
          <tr key={p.id} className="cursor-pointer" onClick={() => onEditar(p)}><td className="font-semibold"><button className="hover:underline">{p.numero}</button></td><td>{fmtFecha(p.fecha, { day: 'numeric', month: 'short', year: '2-digit' })}</td><td>{nombre(p.clienteId)}</td><td className="text-xs text-topo max-w-[260px] truncate">{p.items.map((i) => i.nombre).join(', ')}</td>{veFinanzas && <td className="n font-semibold">{fmtUSD(totalPedido(p))}</td>}<td><Insignia tono={tonoEstado[p.estado]}>{p.estado}</Insignia></td></tr>
        ))}</tbody>
      </table></div></Tarjeta>
    </>
  );
}

function Clientes() {
  const { state, add, update, remove, duplicate } = useStore();
  const { confirmar, avisar } = useUI();
  const [edit, setEdit] = useState(null);
  const { puedeEditar, veFinanzas } = usePermisos();
  return (
    <>
      {puedeEditar && <div className="flex justify-end mb-3"><Boton icono={UserPlus} onClick={() => setEdit({ nombre: '', telefono: '', email: '', notas: '' })}>Nuevo cliente</Boton></div>}
      {!state.clientes.length ? <Vacio icono={Users} titulo="Sin clientes" /> : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {state.clientes.map((c) => { const ps = state.pedidos.filter((p) => p.clienteId === c.id && p.estado === 'Entregado'); return (
            <Tarjeta key={c.id} className="p-3.5 flex items-center gap-3">
              <span className="w-11 h-11 rounded-full bg-burdeos text-crema grid place-items-center font-serif text-xl shrink-0">{c.nombre[0]}</span>
              <button className="flex-1 min-w-0 text-left" onClick={() => puedeEditar && setEdit(c)}><span className="block font-semibold truncate">{c.nombre}</span><span className="block text-xs text-topo">{ps.length} pedidos{veFinanzas && ` · ${fmtUSD(ps.reduce((a, p) => a + totalPedido(p), 0))}`}{c.telefono ? ` · ${c.telefono}` : ''}</span>{!puedeEditar && c.notas && <span className="block text-xs text-topo mt-0.5">{c.notas}</span>}</button>
              <MenuFila etiqueta={c.nombre} onEditar={() => setEdit(c)} onDuplicar={() => duplicate('clientes', c.id)} onEliminar={async () => { const n = state.pedidos.filter((p) => p.clienteId === c.id).length; if (await confirmar({ titulo: `Eliminar a ${c.nombre}`, texto: n ? `Tiene ${n} pedidos; quedarán como «Sin cliente».` : 'Se eliminará el cliente.', boton: 'Eliminar', peligro: true })) remove('clientes', c.id); }} />
            </Tarjeta>
          ); })}
        </div>
      )}
      {edit && <FormCliente inicial={edit} onCerrar={() => setEdit(null)} onGuardar={(d) => { if (d.id) update('clientes', d.id, d); else add('clientes', d); avisar('Cliente guardado.'); setEdit(null); }} />}
    </>
  );
}

/* ---------- Formulario de pedido ---------- */
function FormPedido({ inicial, onCerrar }) {
  const { state, add, update } = useStore();
  const { avisar } = useUI();
  const cambiar = useCambiarEstado();
  const [p, setP] = useState(() => JSON.parse(JSON.stringify(inicial)));
  const [nuevoCliente, setNuevoCliente] = useState(false);
  const [err, setErr] = useState('');
  const sabores = state.recetas.filter((r) => Number(r.precio) > 0);
  const setItem = (i, k, v) => setP((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, [k]: v, ...(k === 'recetaId' ? (() => { const r = state.recetas.find((q) => q.id === v); return { nombre: r?.nombre || '', precio: r?.precio || 0 }; })() : {}) } : it)) }));
  const guardar = () => {
    if (!p.fecha) return setErr('Indica la fecha de entrega.');
    if (!p.items.length) return setErr('Añade al menos un producto.');
    if (p.items.some((it) => !(Number(it.cantidad) > 0) || Number(it.precio) < 0)) return setErr('Revisa cantidades (mayores que 0) y precios.');
    const datos = { ...p, items: p.items.map((it) => ({ ...it, cantidad: Number(it.cantidad), precio: Number(it.precio) })), descuento: Number(p.descuento) || 0 };
    if (p.id) {
      const estadoNuevo = datos.estado; const original = state.pedidos.find((x) => x.id === p.id);
      update('pedidos', p.id, { ...datos, estado: original.estado });
      if (estadoNuevo !== original.estado) cambiar({ ...original }, estadoNuevo);
    } else add('pedidos', datos);
    avisar('Pedido guardado.'); onCerrar();
  };
  return (
    <Modal abierto ancho="max-w-2xl" titulo={p.id ? `Pedido ${p.numero}` : 'Nuevo pedido'} onCerrar={onCerrar} pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton onClick={guardar}>Guardar · {fmtUSD(totalPedido(p))}</Boton></>}>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Campo etiqueta="Número"><Entrada value={p.numero} onChange={(e) => setP({ ...p, numero: e.target.value })} /></Campo>
        <Campo etiqueta="Cliente" className="sm:col-span-3"><div className="flex gap-2"><Selector value={p.clienteId} onChange={(e) => setP({ ...p, clienteId: e.target.value })}><option value="">— Sin cliente —</option>{state.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</Selector><BotonIcono icono={UserPlus} etiqueta="Nuevo cliente" className="border border-lino shrink-0 w-11 h-11" onClick={() => setNuevoCliente(true)} /></div></Campo>
        <Campo etiqueta="Entrega"><Entrada type="date" value={p.fecha} onChange={(e) => setP({ ...p, fecha: e.target.value })} /></Campo>
        <Campo etiqueta="Hora"><Entrada type="time" value={p.hora || ''} onChange={(e) => setP({ ...p, hora: e.target.value })} /></Campo>
        <Campo etiqueta="Estado" className="col-span-2"><Selector value={p.estado} onChange={(e) => setP({ ...p, estado: e.target.value })}>{ESTADOS.map((s) => <option key={s}>{s}</option>)}</Selector></Campo>
      </div>
      <h3 className="text-xs font-semibold tracking-[0.14em] uppercase mt-5 mb-2">Productos</h3>
      <div className="flex flex-col gap-2">
        {p.items.map((it, i) => (
          <div key={it.id || i} className="grid grid-cols-12 gap-2 items-end rounded-xl bg-white border border-lino/60 p-2.5">
            {it.tipo === 'caja' ? (
              <div className="col-span-12 sm:col-span-6"><p className="text-sm font-semibold">{it.nombre}</p><p className="text-xs text-topo">{it.contenido?.map((c) => `${c.cantidad} ${c.nombre}`).join(', ')}</p></div>
            ) : (
              <Campo etiqueta="Producto" className="col-span-12 sm:col-span-6"><Selector value={it.recetaId || ''} onChange={(e) => setItem(i, 'recetaId', e.target.value)}><option value="">— Elegir —</option>{sabores.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}</Selector></Campo>
            )}
            <Campo etiqueta="Cant." className="col-span-4 sm:col-span-2"><NumeroEntrada valor={it.cantidad} onCambio={(v) => setItem(i, 'cantidad', v)} paso={1} min={1} /></Campo>
            <Campo etiqueta="Precio c/u" className="col-span-5 sm:col-span-3"><NumeroEntrada valor={it.precio} onCambio={(v) => setItem(i, 'precio', v)} paso="0.05" /></Campo>
            <div className="col-span-3 sm:col-span-1 flex justify-end"><BotonIcono icono={Trash2} etiqueta="Quitar producto" onClick={() => setP({ ...p, items: p.items.filter((_, j) => j !== i) })} /></div>
          </div>
        ))}
        <Boton variante="suave" icono={Plus} onClick={() => setP({ ...p, items: [...p.items, { id: nuevoId('it'), tipo: 'suelto', recetaId: '', nombre: '', cantidad: 1, precio: 0 }] })}>Añadir producto suelto</Boton>
        <p className="text-xs text-topo">Para cajas personalizadas usa «Arma tu caja» en Colecciones.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 mt-4">
        <Campo etiqueta={`Descuento (${mon()})`}><NumeroEntrada valor={p.descuento} onCambio={(v) => setP({ ...p, descuento: v })} paso="0.5" /></Campo>
        <div className="flex items-end"><Interruptor marcado={p.pagado} onCambio={(v) => setP({ ...p, pagado: v })} etiqueta="Pagado" /></div>
        <Campo etiqueta="Notas" className="col-span-2"><Texto value={p.notas || ''} onChange={(e) => setP({ ...p, notas: e.target.value })} /></Campo>
      </div>
      {err && <p className="text-sm font-semibold text-burdeos mt-3" role="alert">{err}</p>}
      {nuevoCliente && <FormCliente inicial={{ nombre: '', telefono: '', email: '', notas: '' }} onCerrar={() => setNuevoCliente(false)} onGuardar={(c) => { const n = add('clientes', c); setP((x) => ({ ...x, clienteId: n.id })); setNuevoCliente(false); }} />}
    </Modal>
  );
}
