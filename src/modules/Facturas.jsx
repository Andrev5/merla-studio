import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, FileText, MessageCircle, Printer, Share2, Copy, Trash2, Download, Upload, BarChart3 } from 'lucide-react';
import { useStore, nuevoId } from '../data/store.jsx';
import { useNav } from '../App.jsx';
import { Encabezado, Tarjeta, TituloTarjeta, Boton, BotonIcono, Insignia, Campo, Entrada, Selector, Texto, NumeroEntrada, Segmentado, Modal, MenuFila, Vacio, Pestanas, Emblema, useUI, cx } from '../components/ui.jsx';
import { totalesFactura, siguienteNumero, totalPedido, costoPedido, ventasEn, totalCompra, enRango, fmtUSD, fmtFecha, fmtCant, hoyISO, rango as calcRango, r2, mon } from '../lib/calc.js';
import { enlaceWhatsApp, textoFactura, textoReporte, compartirNativo, copiar, csv, descargar } from '../lib/exportar.js';

export function crearFacturaDesdePedido(p, state) {
  const cli = state.clientes.find((c) => c.id === p.clienteId);
  const items = p.items.map((it) => ({ id: nuevoId('fi'), descripcion: it.contenido?.length ? `${it.nombre}: ${it.contenido.map((c) => `${c.cantidad} ${c.nombre}`).join(', ')}` : it.nombre, cantidad: it.cantidad, precio: it.precio }));
  return { numero: siguienteNumero(state.ajustes.prefijoFactura, state.facturas), fecha: hoyISO(), clienteId: p.clienteId || '', clienteNombre: cli?.nombre || '', clienteContacto: cli?.telefono || cli?.email || '', pedidoId: p.id, estado: p.pagado ? 'Pagada' : 'Pendiente',
    items, descuento: Number(p.descuento) || 0, descuentoTipo: '$', impuesto: Number(state.ajustes.impuesto) || 0, impuestoNombre: state.ajustes.impuestoNombre || 'IVU', notas: state.ajustes.notasPago || '' };
}

/** Imprime un documento en una vista limpia (Guardar como PDF desde el diálogo del navegador). */
export function useImprimir() {
  const [doc, setDoc] = useState(null);
  const { avisar } = useUI();
  useEffect(() => {
    if (!doc) return;
    const fin = () => setDoc(null);
    window.addEventListener('afterprint', fin);
    const t = setTimeout(() => { try { window.print(); } catch { avisar('Este navegador no permite imprimir aquí. Abre la app instalada para guardar el PDF.', 'error'); } setTimeout(fin, 1500); }, 120);
    return () => { clearTimeout(t); window.removeEventListener('afterprint', fin); };
  }, [doc]); // eslint-disable-line
  const portal = doc ? createPortal(doc, document.getElementById('print-root')) : null;
  return [setDoc, portal];
}

export default function Facturas() {
  const { state } = useStore();
  const nav = useNav();
  const [tab, setTab] = useState('facturas');
  return (
    <>
      <Encabezado titulo="Facturas y reportes" subtitulo="Recibos con el diseño de Maison Merla, para WhatsApp, PDF y respaldo." />
      <Pestanas valor={tab} onCambio={setTab} opciones={[{ valor: 'facturas', texto: 'Facturas', n: state.facturas.length }, { valor: 'reportes', texto: 'Reporte de ventas' }, { valor: 'exportar', texto: 'Exportar y respaldo' }]} />
      {tab === 'facturas' && <ListaFacturas abrirId={nav.params.facturaId} />}
      {tab === 'reportes' && <Reporte />}
      {tab === 'exportar' && <ExportarRespaldo />}
    </>
  );
}

function ListaFacturas({ abrirId }) {
  const { state, add, update, remove, duplicate } = useStore();
  const { confirmar, avisar } = useUI();
  const [edit, setEdit] = useState(() => state.facturas.find((f) => f.id === abrirId) || null);
  const [desdePedido, setDesdePedido] = useState(false);
  const [imprimir, portal] = useImprimir();
  const lista = [...state.facturas].sort((a, b) => (b.numero || '').localeCompare(a.numero || ''));
  const nueva = () => setEdit({ numero: siguienteNumero(state.ajustes.prefijoFactura, state.facturas), fecha: hoyISO(), clienteId: '', clienteNombre: '', clienteContacto: '', pedidoId: '', estado: 'Pendiente', items: [{ id: nuevoId('fi'), descripcion: '', cantidad: 1, precio: 0 }], descuento: 0, descuentoTipo: '$', impuesto: Number(state.ajustes.impuesto) || 0, impuestoNombre: state.ajustes.impuestoNombre || 'IVU', notas: state.ajustes.notasPago || '' });
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-4"><Boton icono={Plus} onClick={nueva}>Nueva factura</Boton><Boton variante="secundario" icono={FileText} onClick={() => setDesdePedido(true)}>Desde un pedido</Boton></div>
      {!lista.length ? <Vacio icono={FileText} titulo="Sin facturas" texto="Genera una factura desde un pedido o desde cero." /> : (
        <div className="grid gap-2 md:grid-cols-2">
          {lista.map((f) => { const t = totalesFactura(f); return (
            <Tarjeta key={f.id} className="p-3.5 flex items-center gap-3">
              <span className="w-11 h-11 rounded-xl bg-burdeos text-crema grid place-items-center shrink-0"><Emblema className="w-6 h-6" /></span>
              <button className="flex-1 min-w-0 text-left" onClick={() => setEdit(f)}><span className="block font-semibold">{f.numero} · {f.clienteNombre || 'Sin cliente'}</span><span className="block text-xs text-topo">{fmtFecha(f.fecha, { day: 'numeric', month: 'short', year: 'numeric' })} · {fmtUSD(t.total)}</span></button>
              <Insignia tono={f.estado === 'Pagada' ? 'salvia' : f.estado === 'Anulada' ? 'neutro' : 'ambar'}>{f.estado}</Insignia>
              <MenuFila etiqueta={`factura ${f.numero}`} onEditar={() => setEdit(f)}
                extra={[{ texto: 'WhatsApp', icono: MessageCircle, fn: () => window.open(enlaceWhatsApp(textoFactura(f, state.ajustes), f.clienteContacto), '_blank', 'noopener') }, { texto: 'PDF / Imprimir', icono: Printer, fn: () => imprimir(<DocFactura f={f} ajustes={state.ajustes} />) }]}
                onDuplicar={() => { duplicate('facturas', f.id, { numero: siguienteNumero(state.ajustes.prefijoFactura, state.facturas), fecha: hoyISO(), estado: 'Pendiente', pedidoId: '' }); avisar('Factura duplicada.'); }}
                onEliminar={async () => { if (await confirmar({ titulo: `Eliminar ${f.numero}`, texto: 'Si ya la enviaste al cliente, considera marcarla como «Anulada» en lugar de borrarla.', boton: 'Eliminar', peligro: true })) remove('facturas', f.id); }} />
            </Tarjeta>
          ); })}
        </div>
      )}
      {edit && <EditorFactura inicial={edit} onCerrar={() => setEdit(null)} onImprimir={(f) => imprimir(<DocFactura f={f} ajustes={state.ajustes} />)} onGuardar={(f) => { if (f.id) update('facturas', f.id, f); else { const n = add('facturas', f); setEdit(n); } avisar('Factura guardada.'); }} />}
      {desdePedido && (
        <Modal abierto titulo="Factura desde un pedido" onCerrar={() => setDesdePedido(false)}>
          <ul className="flex flex-col gap-2">
            {state.pedidos.filter((p) => p.estado !== 'Cancelado' && !state.facturas.some((f) => f.pedidoId === p.id)).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 40).map((p) => (
              <li key={p.id}><button className="w-full text-left rounded-xl border border-lino bg-white px-3 py-2.5 hover:border-burdeos" onClick={() => { const n = add('facturas', crearFacturaDesdePedido(p, state)); setDesdePedido(false); setEdit(n); avisar(`Factura ${n.numero} creada.`); }}>
                <span className="font-semibold">{p.numero}</span> · {state.clientes.find((c) => c.id === p.clienteId)?.nombre || 'Sin cliente'} · {fmtFecha(p.fecha)} · <span className="tabular-nums">{fmtUSD(totalPedido(p))}</span>
              </button></li>
            ))}
          </ul>
        </Modal>
      )}
      {portal}
    </>
  );
}

function EditorFactura({ inicial, onCerrar, onGuardar, onImprimir }) {
  const { state } = useStore();
  const { avisar } = useUI();
  const [f, setF] = useState(() => JSON.parse(JSON.stringify(inicial)));
  useEffect(() => { if (inicial.id && !f.id) setF((x) => ({ ...x, id: inicial.id })); }, [inicial.id]); // eslint-disable-line
  const t = totalesFactura(f);
  const setIt = (i, k, v) => setF((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)) }));
  const valido = () => { if (!f.numero.trim()) return 'Falta el número.'; if (!f.items.length) return 'Añade al menos una línea.'; if (f.items.some((it) => !it.descripcion.trim() || !(Number(it.cantidad) > 0) || Number(it.precio) < 0)) return 'Revisa descripción, cantidad y precio de cada línea.'; if (state.facturas.some((x) => x.numero === f.numero && x.id !== f.id)) return `Ya existe la factura ${f.numero}.`; return ''; };
  const guardar = () => { const e = valido(); if (e) return avisar(e, 'error'); onGuardar(f); };
  const texto = textoFactura(f, state.ajustes);
  return (
    <Modal abierto ancho="max-w-5xl" titulo={`Factura ${f.numero}`} onCerrar={onCerrar}
      pie={<>
        <Boton variante="secundario" icono={MessageCircle} onClick={() => window.open(enlaceWhatsApp(texto, f.clienteContacto), '_blank', 'noopener')}>WhatsApp</Boton>
        {typeof navigator !== 'undefined' && navigator.share && <Boton variante="secundario" icono={Share2} onClick={async () => { if (!(await compartirNativo(`Factura ${f.numero}`, texto))) avisar('No se pudo compartir.', 'error'); }}>Compartir</Boton>}
        <Boton variante="secundario" icono={Copy} onClick={async () => { const ok = await copiar(texto); avisar(ok ? 'Texto copiado.' : 'No se pudo copiar.', ok ? 'ok' : 'error'); }}>Copiar</Boton>
        <Boton variante="secundario" icono={Printer} onClick={() => onImprimir(f)}>PDF</Boton>
        <Boton onClick={guardar}>Guardar</Boton>
      </>}>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid gap-3 content-start">
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Número"><Entrada value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} /></Campo>
            <Campo etiqueta="Fecha"><Entrada type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Campo>
            <Campo etiqueta="Cliente"><Selector value={f.clienteId} onChange={(e) => { const c = state.clientes.find((x) => x.id === e.target.value); setF({ ...f, clienteId: e.target.value, clienteNombre: c?.nombre || f.clienteNombre, clienteContacto: c?.telefono || c?.email || '' }); }}><option value="">— Escribir a mano —</option>{state.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</Selector></Campo>
            <Campo etiqueta="Nombre en la factura"><Entrada value={f.clienteNombre} onChange={(e) => setF({ ...f, clienteNombre: e.target.value })} /></Campo>
            <Campo etiqueta="Teléfono / correo" ayuda="El WhatsApp usa este teléfono."><Entrada value={f.clienteContacto || ''} onChange={(e) => setF({ ...f, clienteContacto: e.target.value })} /></Campo>
            <Campo etiqueta="Estado"><Selector value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value })}><option>Pendiente</option><option>Pagada</option><option>Anulada</option></Selector></Campo>
          </div>
          <h3 className="text-xs font-semibold tracking-[0.14em] uppercase mt-2">Desglose</h3>
          {f.items.map((it, i) => (
            <div key={it.id || i} className="grid grid-cols-12 gap-2 items-end rounded-xl bg-white border border-lino/60 p-2.5">
              <Campo etiqueta="Descripción" className="col-span-12"><Entrada value={it.descripcion} onChange={(e) => setIt(i, 'descripcion', e.target.value)} /></Campo>
              <Campo etiqueta="Cant." className="col-span-4"><NumeroEntrada valor={it.cantidad} onCambio={(v) => setIt(i, 'cantidad', v)} paso={1} /></Campo>
              <Campo etiqueta="Precio c/u" className="col-span-5"><NumeroEntrada valor={it.precio} onCambio={(v) => setIt(i, 'precio', v)} paso="0.05" /></Campo>
              <div className="col-span-3 flex justify-end"><BotonIcono icono={Trash2} etiqueta="Quitar línea" onClick={() => setF({ ...f, items: f.items.filter((_, j) => j !== i) })} /></div>
            </div>
          ))}
          <Boton variante="suave" icono={Plus} onClick={() => setF({ ...f, items: [...f.items, { id: nuevoId('fi'), descripcion: '', cantidad: 1, precio: 0 }] })}>Añadir línea</Boton>
          <div className="grid grid-cols-3 gap-3">
            <Campo etiqueta="Descuento"><NumeroEntrada valor={f.descuento} onCambio={(v) => setF({ ...f, descuento: v })} paso="0.5" /></Campo>
            <Campo etiqueta="Tipo"><Segmentado etiqueta="Tipo de descuento" opciones={['$', '%']} valor={f.descuentoTipo} onCambio={(v) => setF({ ...f, descuentoTipo: v })} /></Campo>
            <Campo etiqueta={`${f.impuestoNombre || state.ajustes.impuestoNombre || 'Impuesto'} %`} ayuda="Opcional. 0 si no aplica."><NumeroEntrada valor={f.impuesto} onCambio={(v) => setF({ ...f, impuesto: v })} paso="0.5" /></Campo>
          </div>
          <Campo etiqueta="Notas de pago"><Texto value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} /></Campo>
        </div>
        <div className="bg-white border border-lino rounded-2xl p-2 overflow-hidden"><p className="text-xs text-topo px-2 pt-1">Vista previa</p><div className="origin-top scale-[0.92]"><DocFactura f={f} ajustes={state.ajustes} t={t} /></div></div>
      </div>
    </Modal>
  );
}

/* ---------- Nombre del negocio (de Ajustes): primera palabra en caligrafía, el resto en versales ---------- */
export function NombreNegocio({ ajustes, chico = false }) {
  const p = String(ajustes.negocio || 'Maison Merla').trim().split(/\s+/);
  const [a, b] = p.length > 1 ? [p[0], p.slice(1).join(' ')] : ['', p[0]];
  return (
    <div className="leading-none">
      {a && <p className={cx('font-script', chico ? 'text-2xl' : 'text-3xl')}>{a}</p>}
      <p className={cx('font-serif tracking-[0.12em] uppercase', chico ? 'text-3xl' : 'text-4xl', a && '-mt-1')}>{b}</p>
      {!chico && ajustes.subtitulo && <p className="text-[0.6rem] tracking-[0.3em] mt-1 uppercase">{ajustes.subtitulo}</p>}
    </div>
  );
}

/* ---------- Documento con el diseño oficial ---------- */
export function DocFactura({ f, ajustes, t = totalesFactura(f) }) {
  const contacto = [ajustes.telefono, ajustes.email, ajustes.instagram && `@${ajustes.instagram.replace('@', '')}`].filter(Boolean).join(' · ');
  return (
    <article className="bg-white text-cacao font-sans p-6 sm:p-8 max-w-[760px] mx-auto">
      <header className="flex items-start justify-between gap-4 pb-5 border-b-2 border-burdeos">
        <div className="flex items-center gap-3 text-burdeos">
          <Emblema className="w-14 h-14" titulo={`Emblema de ${ajustes.negocio || "Maison Merla"}`} />
          <NombreNegocio ajustes={ajustes} />
        </div>
        <div className="text-right">
          <p className="font-serif text-3xl text-burdeos">Factura</p>
          <p className="text-sm font-semibold">{f.numero}</p>
          <p className="text-xs text-topo">{fmtFecha(f.fecha, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          {f.estado !== 'Pendiente' && <p className={cx('inline-block mt-1 text-[0.65rem] font-semibold tracking-widest uppercase px-2 py-0.5 rounded', f.estado === 'Pagada' ? 'bg-salvia text-white' : 'bg-lino-claro')}>{f.estado}</p>}
        </div>
      </header>
      <section className="grid grid-cols-2 gap-4 py-4 text-sm">
        <div><p className="text-[0.62rem] tracking-[0.2em] uppercase text-topo">Cliente</p><p className="font-semibold">{f.clienteNombre || '—'}</p>{f.clienteContacto && <p className="text-xs text-topo">{f.clienteContacto}</p>}</div>
        <div className="text-right"><p className="text-[0.62rem] tracking-[0.2em] uppercase text-topo">De</p><p className="font-semibold">{ajustes.negocio || 'Maison Merla'}</p>{contacto && <p className="text-xs text-topo">{contacto}</p>}{ajustes.direccion && <p className="text-xs text-topo">{ajustes.direccion}</p>}</div>
      </section>
      <table className="w-full text-sm">
        <thead><tr className="bg-burdeos text-crema text-[0.68rem] tracking-wide"><th className="text-left px-3 py-2 rounded-l-lg">Descripción</th><th className="px-3 py-2 text-right">Cant.</th><th className="px-3 py-2 text-right">Precio</th><th className="px-3 py-2 text-right rounded-r-lg">Importe</th></tr></thead>
        <tbody>{f.items.map((it, i) => <tr key={it.id || i} className="border-b border-lino/60"><td className="px-3 py-2.5">{it.descripcion || '—'}</td><td className="px-3 py-2.5 text-right tabular-nums">{it.cantidad}</td><td className="px-3 py-2.5 text-right tabular-nums">{fmtUSD(it.precio)}</td><td className="px-3 py-2.5 text-right tabular-nums">{fmtUSD(Number(it.cantidad) * Number(it.precio))}</td></tr>)}</tbody>
      </table>
      <div className="flex justify-end mt-4">
        <dl className="w-64 text-sm">
          <div className="flex justify-between py-1"><dt>Subtotal</dt><dd className="tabular-nums">{fmtUSD(t.subtotal)}</dd></div>
          {t.descuento > 0 && <div className="flex justify-between py-1"><dt>Descuento{f.descuentoTipo === '%' ? ` (${f.descuento} %)` : ''}</dt><dd className="tabular-nums">−{fmtUSD(t.descuento)}</dd></div>}
          {t.impuesto > 0 && <div className="flex justify-between py-1"><dt>{f.impuestoNombre || ajustes.impuestoNombre || 'Impuesto'} ({f.impuesto} %)</dt><dd className="tabular-nums">{fmtUSD(t.impuesto)}</dd></div>}
          <div className="flex justify-between py-2 mt-1 border-t-2 border-burdeos font-semibold text-base text-burdeos"><dt>Total</dt><dd className="tabular-nums">{fmtUSD(t.total)}</dd></div>
        </dl>
      </div>
      {f.notas && <p className="mt-5 text-xs text-topo border-l-2 border-oro pl-3 whitespace-pre-line">{f.notas}</p>}
      <footer className="mt-8 pt-4 border-t border-lino text-center">{ajustes.lema && <p className="font-script text-2xl text-burdeos">{ajustes.lema}</p>}<p className="text-[0.6rem] tracking-[0.3em] text-topo mt-1 uppercase">{[ajustes.negocio || 'Maison Merla', ajustes.subtitulo].filter(Boolean).join(' · ')}</p></footer>
    </article>
  );
}

/* ---------- Reporte de ventas ---------- */
function calcularReporte(state, desde, hasta) {
  const r = { desde, hasta };
  const ps = ventasEn(state.pedidos, r);
  const ventas = r2(ps.reduce((a, p) => a + totalPedido(p), 0));
  const costo = r2(ps.reduce((a, p) => a + costoPedido(p, state.recetas, state.ingredientes, state.ajustes), 0));
  const top = {};
  for (const p of ps) for (const it of p.items) for (const c of it.contenido || [{ nombre: it.nombre, cantidad: 1 }]) top[c.nombre] = (top[c.nombre] || 0) + c.cantidad * it.cantidad;
  const compras = r2(state.compras.filter((c) => c.estado === 'confirmada' && enRango(c.fecha, r)).reduce((a, c) => a + totalCompra(c), 0));
  return { desde, hasta, pedidos: ps.length, ventas, costo, ganancia: r2(ventas - costo), compras, top: Object.entries(top).map(([nombre, cantidad]) => ({ nombre, cantidad })).sort((a, b) => b.cantidad - a.cantidad), lista: ps };
}
function Reporte() {
  const { state } = useStore();
  const { avisar } = useUI();
  const [imprimir, portal] = useImprimir();
  const r0 = calcRango('mes');
  const [desde, setDesde] = useState(r0.desde); const [hasta, setHasta] = useState(r0.hasta);
  const rep = useMemo(() => calcularReporte(state, desde, hasta), [state, desde, hasta]);
  const texto = textoReporte(rep, state.ajustes);
  const nombre = (id) => state.clientes.find((c) => c.id === id)?.nombre || '';
  const doc = (
    <article className="bg-white text-cacao font-sans p-8 max-w-[760px] mx-auto">
      <header className="flex items-center gap-3 text-burdeos pb-4 border-b-2 border-burdeos"><Emblema className="w-12 h-12" /><NombreNegocio ajustes={state.ajustes} chico /><div className="ml-auto text-right"><p className="font-serif text-2xl">Reporte de ventas</p><p className="text-xs text-topo">{fmtFecha(desde, { day: 'numeric', month: 'short', year: 'numeric' })} – {fmtFecha(hasta, { day: 'numeric', month: 'short', year: 'numeric' })}</p></div></header>
      <div className="grid grid-cols-4 gap-3 my-5 text-center">{[['Ventas', fmtUSD(rep.ventas)], ['Pedidos', rep.pedidos], ['Ganancia bruta', fmtUSD(rep.ganancia)], ['Compras', fmtUSD(rep.compras)]].map(([a, b]) => <div key={a} className="border border-lino rounded-lg p-3"><p className="text-[0.6rem] uppercase tracking-widest text-topo">{a}</p><p className="font-semibold text-lg">{b}</p></div>)}</div>
      <h3 className="font-serif text-xl text-burdeos mb-2">Más vendidos</h3>
      <ul className="text-sm mb-5">{rep.top.map((t) => <li key={t.nombre} className="flex justify-between border-b border-lino/60 py-1"><span>{t.nombre}</span><span>{t.cantidad} u</span></li>)}</ul>
      <h3 className="font-serif text-xl text-burdeos mb-2">Pedidos</h3>
      <table className="w-full text-xs"><tbody>{rep.lista.map((p) => <tr key={p.id} className="border-b border-lino/60"><td className="py-1">{p.numero}</td><td>{fmtFecha(p.fecha)}</td><td>{nombre(p.clienteId)}</td><td className="text-right">{fmtUSD(totalPedido(p))}</td></tr>)}</tbody></table>
    </article>
  );
  return (
    <>
      <Tarjeta className="p-4 mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <Campo etiqueta="Desde"><Entrada type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Campo>
          <Campo etiqueta="Hasta"><Entrada type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Campo>
          <Segmentado etiqueta="Rango rápido" opciones={[{ valor: '7d', texto: '7 días' }, { valor: '30d', texto: '30 días' }, { valor: 'mes', texto: 'Mes actual' }]} valor="" onCambio={(v) => { const r = calcRango(v); setDesde(r.desde); setHasta(r.hasta); }} />
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <Boton variante="secundario" icono={MessageCircle} onClick={() => window.open(enlaceWhatsApp(texto), '_blank', 'noopener')}>WhatsApp</Boton>
          <Boton variante="secundario" icono={Printer} onClick={() => imprimir(doc)}>PDF</Boton>
          <Boton variante="secundario" icono={Download} onClick={() => { const ok = descargar(`ventas-${desde}-a-${hasta}.csv`, csv(rep.lista, [['Pedido', 'numero'], ['Fecha', 'fecha'], ['Cliente', (p) => nombre(p.clienteId)], ['Productos', (p) => p.items.map((i) => i.nombre).join(' | ')], [`Total ${mon()}`, (p) => totalPedido(p)], [`Costo ${mon()}`, (p) => costoPedido(p, state.recetas, state.ingredientes, state.ajustes)]]), 'text/csv;charset=utf-8'); if (!ok) avisar('Descarga bloqueada en esta vista.', 'error'); }}>CSV</Boton>
        </div>
      </Tarjeta>
      <div className="bg-white rounded-tarjeta border border-lino overflow-hidden">{doc}</div>
      {portal}
    </>
  );
}

/* ---------- Exportar y respaldo ---------- */
export function ExportarRespaldo() {
  const { state, reemplazarTodo } = useStore();
  const { avisar, confirmar } = useUI();
  const bajar = (nombre, contenido, tipo) => { if (!descargar(nombre, contenido, tipo)) avisar('El navegador bloqueó la descarga.', 'error'); else avisar(`Descargado: ${nombre}`); };
  const fecha = hoyISO();
  const clientes = (id) => state.clientes.find((c) => c.id === id)?.nombre || '';
  const opciones = [
    ['Inventario', () => bajar(`inventario-${fecha}.csv`, csv(state.ingredientes, [['Ingrediente', 'nombre'], ['Categoría', 'categoria'], ['Unidad', 'unidad'], ['Cantidad', 'stock'], ['Mínimo', 'minimo'], [`Costo por unidad ${mon()}`, 'costo'], [`Valor ${mon()}`, (i) => r2(i.stock * i.costo)], ['Vence', 'vence'], ['Proveedor', 'proveedor']]), 'text/csv;charset=utf-8')],
    ['Ventas (pedidos)', () => bajar(`pedidos-${fecha}.csv`, csv(state.pedidos, [['Pedido', 'numero'], ['Fecha', 'fecha'], ['Hora', 'hora'], ['Cliente', (p) => clientes(p.clienteId)], ['Estado', 'estado'], ['Productos', (p) => p.items.map((i) => `${i.cantidad}× ${i.nombre}`).join(' | ')], ['Descuento', 'descuento'], [`Total ${mon()}`, (p) => totalPedido(p)], ['Pagado', (p) => (p.pagado ? 'sí' : 'no')]]), 'text/csv;charset=utf-8')],
    ['Facturas', () => bajar(`facturas-${fecha}.csv`, csv(state.facturas, [['Número', 'numero'], ['Fecha', 'fecha'], ['Cliente', 'clienteNombre'], ['Estado', 'estado'], ['Subtotal', (f) => totalesFactura(f).subtotal], ['Descuento', (f) => totalesFactura(f).descuento], ['Impuesto', (f) => totalesFactura(f).impuesto], ['Total', (f) => totalesFactura(f).total]]), 'text/csv;charset=utf-8')],
    ['Compras', () => bajar(`compras-${fecha}.csv`, csv(state.compras.flatMap((c) => c.lineas.map((l) => ({ c, l }))), [['Fecha', (x) => x.c.fecha], ['Proveedor', (x) => x.c.proveedor], ['Factura', (x) => x.c.numero], ['Estado', (x) => x.c.estado], ['Ingrediente', (x) => state.ingredientes.find((i) => i.id === x.l.ingredienteId)?.nombre || ''], ['Cantidad', (x) => x.l.cantidad], ['Unidad', (x) => x.l.unidad], [`Total ${mon()}`, (x) => x.l.total]]), 'text/csv;charset=utf-8')],
    ['Recetas y costos', () => bajar(`recetas-${fecha}.csv`, csv(state.recetas, [['Receta', 'nombre'], ['Versión', 'version'], ['Colección', 'coleccion'], ['Rendimiento', 'rendimiento'], [`Precio ${mon()}`, 'precio']]), 'text/csv;charset=utf-8')],
  ];
  const importar = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    let datos; try { datos = JSON.parse(await f.text()); } catch { return avisar('El archivo no es un JSON válido.', 'error'); }
    if (!datos || !Array.isArray(datos.ingredientes) || !datos.ajustes) return avisar('Ese archivo no es un respaldo de MERLA Studio.', 'error');
    if (await confirmar({ titulo: 'Importar respaldo', texto: `Se reemplazarán TODOS los datos actuales por los del respaldo (${datos.ingredientes.length} ingredientes, ${datos.recetas?.length || 0} recetas, ${datos.pedidos?.length || 0} pedidos). Te recomendamos descargar antes un respaldo de lo actual.`, boton: 'Reemplazar datos', peligro: true })) { reemplazarTodo(datos); avisar('Respaldo importado.'); }
  };
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Tarjeta className="p-4 sm:p-5">
        <TituloTarjeta>Exportar a CSV (Excel / Google Sheets)</TituloTarjeta>
        <div className="grid grid-cols-2 gap-2">{opciones.map(([t, fn]) => <Boton key={t} variante="secundario" icono={Download} onClick={fn}>{t}</Boton>)}</div>
        <p className="text-xs text-topo mt-3">Archivos en UTF-8 con separador de comas. Súbelos a Google Drive y ábrelos con Google Sheets.</p>
      </Tarjeta>
      <Tarjeta className="p-4 sm:p-5">
        <TituloTarjeta>Respaldo completo (JSON)</TituloTarjeta>
        <p className="text-sm text-topo mb-3">Guarda todo: inventario, recetas, pedidos, facturas, ajustes y proyecciones. Súbelo a una carpeta de Google Drive.</p>
        <div className="flex flex-wrap gap-2">
          <Boton icono={Download} onClick={() => bajar(`merla-studio-respaldo-${fecha}.json`, JSON.stringify(state, null, 1), 'application/json')}>Descargar respaldo</Boton>
          <label className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-burdeos/70 text-burdeos text-sm font-semibold cursor-pointer hover:bg-burdeos-50"><Upload size={18} />Importar respaldo<input type="file" accept="application/json,.json" className="sr-only" onChange={importar} /></label>
        </div>
      </Tarjeta>
    </div>
  );
}
