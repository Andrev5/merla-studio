import { useMemo, useState } from 'react';
import { Plus, Search, AlertTriangle, Clock, Receipt, ScanLine, Package, Undo2, CheckCircle2, Trash2, Camera, Loader2, Wrench, Upload, Sparkles } from 'lucide-react';
import { interpretarRecibo, ocrImagen, prepararImagen, pdfALienzos, textoDePDF, contrastarLienzo, emparejar, normalizar } from '../lib/recibo.js';
import { leerConfigIA, iaActiva, leerReciboIA, PROVEEDORES } from '../lib/ia.js';
import { useStore, nuevoId } from '../data/store.jsx';
import { usePermisos } from '../data/sesion.jsx';
import { useNav } from '../App.jsx';
import { Encabezado, Tarjeta, Boton, BotonIcono, Insignia, Campo, Entrada, Selector, Texto, NumeroEntrada, Modal, MenuFila, Pestanas, Vacio, SubirFoto, leerImagenReducida, useUI, cx } from '../components/ui.jsx';
import { estadoStock, aplicarCompra, revertirCompra, totalCompra, unidadesPara, convertirSeguro, etiquetaUnidad, fmtCant, fmtUSD, fmtFecha, hoyISO, r2, mon } from '../lib/calc.js';

const CATEGORIAS = ['Ingrediente', 'Empaque', 'Decoración', 'Otro'];

export default function Inventario() {
  const { state } = useStore();
  const nav = useNav();
  const { veFinanzas } = usePermisos();
  const [tab, setTab] = useState(nav.params.tab || 'ingredientes');
  if (!veFinanzas) return ( // Visor: solo ingredientes y empaques, sin costos ni compras
    <>
      <Encabezado titulo="Inventario" subtitulo="Ingredientes, empaques y alertas de stock." />
      <Ingredientes filtroInicial={nav.params.filtro} />
    </>
  );
  return (
    <>
      <Encabezado titulo="Inventario" subtitulo="Ingredientes, empaques, compras y alertas de stock." />
      <Pestanas valor={tab} onCambio={setTab} opciones={[{ valor: 'ingredientes', texto: 'Ingredientes y empaques', n: state.ingredientes.length }, { valor: 'compras', texto: 'Compras y facturas', n: state.compras.length }]} />
      {tab === 'ingredientes' ? <Ingredientes filtroInicial={nav.params.filtro} /> : <Compras />}
    </>
  );
}

/* =========================================================
   Ingredientes
   ========================================================= */
function Ingredientes({ filtroInicial }) {
  const { state, add, update, remove, duplicate } = useStore();
  const { confirmar, avisar } = useUI();
  const { puedeEditar, veFinanzas } = usePermisos();
  // Visor: el nombre no abre el formulario de edición
  const nombre = (i, className, children) => (puedeEditar ? <button className={className} onClick={() => setEditando(i)}>{children}</button> : <span className={className}>{children}</span>);
  const [filtro, setFiltro] = useState(filtroInicial || 'todos');
  const [q, setQ] = useState('');
  const [editando, setEditando] = useState(null);
  const hoy = hoyISO();
  const dias = state.ajustes.diasAvisoVence || 7;
  const lista = useMemo(() => state.ingredientes.map((i) => ({ ...i, est: estadoStock(i, hoy, dias) })), [state.ingredientes, hoy, dias]);
  const nBajo = lista.filter((i) => i.est.bajo).length; const nVence = lista.filter((i) => i.est.vence).length;
  const vis = lista.filter((i) => (filtro === 'bajo' ? i.est.bajo : filtro === 'vence' ? i.est.vence : filtro === 'empaques' ? i.categoria === 'Empaque' : true))
    .filter((i) => !q || i.nombre.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.est.bajo || b.est.vence ? 1 : 0) - (a.est.bajo || a.est.vence ? 1 : 0) || a.nombre.localeCompare(b.nombre));

  const eliminar = async (i) => {
    const usos = state.recetas.filter((r) => (r.ingredientes || []).some((l) => l.ingredienteId === i.id) || (r.empaques || []).some((e) => e.ingredienteId === i.id));
    if (await confirmar({ titulo: `Eliminar «${i.nombre}»`, texto: usos.length ? `Se usa en ${usos.length} receta(s): ${usos.map((r) => r.nombre).join(', ')}. Esas líneas quedarán sin costo hasta que elijas otro ingrediente.` : 'Esta acción no se puede deshacer.', boton: 'Eliminar', peligro: true })) { remove('ingredientes', i.id); avisar('Ingrediente eliminado.'); }
  };
  const chips = [['todos', `Todos (${lista.length})`], ['bajo', `Stock bajo (${nBajo})`], ['vence', `Por vencer (${nVence})`], ['empaques', 'Empaques']];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <label className="relative flex-1 min-w-[200px]"><span className="sr-only">Buscar ingrediente</span><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-topo" aria-hidden /><Entrada value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar ingrediente" className="pl-9" /></label>
        {puedeEditar && <Boton icono={Plus} onClick={() => setEditando({ nombre: '', categoria: 'Ingrediente', unidad: 'g', stock: 0, minimo: 0, costo: 0, vence: '', proveedor: '', densidad: '', notas: '' })}>Nuevo</Boton>}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 mb-4" role="group" aria-label="Filtros">
        {chips.map(([v, t]) => <button key={v} onClick={() => setFiltro(v)} aria-pressed={filtro === v} className={cx('min-h-[38px] px-4 rounded-full text-xs font-semibold whitespace-nowrap border', filtro === v ? 'bg-burdeos text-crema border-burdeos' : 'bg-white text-cacao border-lino')}>{t}</button>)}
      </div>

      {!vis.length ? <Vacio icono={Package} titulo="Nada por aquí" texto={q ? 'Ningún ingrediente coincide con la búsqueda.' : 'No hay ingredientes en este filtro.'} /> : (
        <>
          {/* Escritorio */}
          <Tarjeta className="hidden md:block p-3">
            <div className="scroll-x">
              <table className="tabla">
                <thead><tr><th>Ingrediente</th><th>Categoría</th><th className="n">Cantidad</th><th className="n">Mínimo</th>{veFinanzas && <th className="n">Costo por unidad</th>}<th>Vencimiento</th><th>Estado</th>{puedeEditar && <th className="w-12"><span className="sr-only">Acciones</span></th>}</tr></thead>
                <tbody>
                  {vis.map((i) => (
                    <tr key={i.id} className={cx(i.est.bajo && 'bg-burdeos-50', !i.est.bajo && i.est.vence && 'bg-ambar-claro/60')}>
                      <td>{nombre(i, cx('font-semibold text-left', puedeEditar && 'hover:underline'), i.nombre)}{i.proveedor && <span className="block text-xs text-topo">{i.proveedor}</span>}</td>
                      <td className="text-topo">{i.categoria}</td>
                      <td className="n font-semibold">{fmtCant(i.stock, i.unidad)}</td>
                      <td className="n text-topo">{i.minimo ? fmtCant(i.minimo, i.unidad) : '—'}</td>
                      {veFinanzas && <td className="n">{fmtUSD(i.costo, 4)} / {i.unidad}</td>}
                      <td>{i.vence ? fmtFecha(i.vence) : '—'}</td>
                      <td><EstadoIng est={i.est} /></td>
                      {puedeEditar && <td><MenuFila etiqueta={i.nombre} onEditar={() => setEditando(i)} onDuplicar={() => { duplicate('ingredientes', i.id, { stock: 0 }); avisar('Duplicado con stock 0.'); }} onEliminar={() => eliminar(i)} /></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Tarjeta>
          {/* Móvil */}
          <ul className="md:hidden flex flex-col gap-2">
            {vis.map((i) => (
              <li key={i.id} className={cx('flex items-center gap-2 rounded-2xl border px-3 py-2.5', i.est.bajo ? 'bg-burdeos-50 border-burdeos/30' : i.est.vence ? 'bg-ambar-claro/70 border-ambar/30' : 'bg-superficie border-lino/60')}>
                {nombre(i, 'flex-1 min-w-0 text-left', <>
                  <span className="block font-semibold truncate">{i.nombre}</span>
                  <span className="block text-xs text-topo">{i.vence ? `Vence ${fmtFecha(i.vence)}` : i.categoria}{veFinanzas && ` · ${fmtUSD(i.costo, 4)}/${i.unidad}`}</span>
                </>)}
                <span className="text-right"><span className="block font-semibold tabular-nums">{fmtCant(i.stock, i.unidad)}</span><EstadoIng est={i.est} compacto /></span>
                <MenuFila etiqueta={i.nombre} onEditar={() => setEditando(i)} onDuplicar={() => duplicate('ingredientes', i.id, { stock: 0 })} onEliminar={() => eliminar(i)} />
              </li>
            ))}
          </ul>
        </>
      )}
      {editando && <FormIngrediente inicial={editando} onCerrar={() => setEditando(null)} onGuardar={(d) => { if (d.id) update('ingredientes', d.id, d); else add('ingredientes', d); avisar(d.id ? 'Ingrediente actualizado.' : 'Ingrediente creado.'); setEditando(null); }} />}
    </>
  );
}

function EstadoIng({ est, compacto }) {
  if (est.bajo) return <Insignia tono="alerta"><AlertTriangle size={12} />{compacto ? 'Bajo' : 'Stock bajo'}</Insignia>;
  if (est.vence === 'vencido') return <Insignia tono="alerta"><Clock size={12} />Vencido</Insignia>;
  if (est.vence) return <Insignia tono="ambar"><Clock size={12} />{compacto ? `${est.dias} d` : `Vence en ${est.dias} d`}</Insignia>;
  return <Insignia tono="ok">OK</Insignia>;
}

export function FormIngrediente({ inicial, onCerrar, onGuardar }) {
  const [d, setD] = useState({ ...inicial });
  const [err, setErr] = useState({});
  const set = (k) => (v) => setD((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const guardar = () => {
    const e = {};
    if (!d.nombre?.trim()) e.nombre = 'Escribe un nombre.';
    for (const k of ['stock', 'minimo', 'costo']) if (d[k] === '' || Number(d[k]) < 0) e[k] = 'Debe ser 0 o más.';
    if (d.densidad !== '' && d.densidad != null && !(Number(d.densidad) > 0)) e.densidad = 'Mayor que 0 o vacío.';
    setErr(e); if (Object.keys(e).length) return;
    onGuardar({ ...d, nombre: d.nombre.trim(), stock: Number(d.stock), minimo: Number(d.minimo), costo: Number(d.costo), densidad: d.densidad === '' ? '' : Number(d.densidad) });
  };
  const porKg = d.unidad === 'g' ? `${fmtUSD(Number(d.costo) * 1000)} por kg` : d.unidad === 'ml' ? `${fmtUSD(Number(d.costo) * 1000)} por litro` : null;
  return (
    <Modal abierto titulo={d.id ? 'Editar ingrediente' : 'Nuevo ingrediente'} onCerrar={onCerrar} pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton onClick={guardar}>Guardar</Boton></>}>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Nombre" error={err.nombre} className="col-span-2"><Entrada value={d.nombre} onChange={set('nombre')} /></Campo>
        <Campo etiqueta="Categoría"><Selector value={d.categoria} onChange={set('categoria')}>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</Selector></Campo>
        <Campo etiqueta="Unidad de inventario" ayuda="Todo se guarda en esta unidad."><Selector value={d.unidad} onChange={set('unidad')}><option value="g">gramos (g)</option><option value="ml">mililitros (ml)</option><option value="u">unidades (u)</option></Selector></Campo>
        <Campo etiqueta={`Cantidad actual (${d.unidad})`} error={err.stock}><NumeroEntrada valor={d.stock} onCambio={set('stock')} /></Campo>
        <Campo etiqueta={`Stock mínimo (${d.unidad})`} error={err.minimo} ayuda="Avisa al bajar de aquí."><NumeroEntrada valor={d.minimo} onCambio={set('minimo')} /></Campo>
        <Campo etiqueta={`Costo por ${d.unidad} (${mon()})`} error={err.costo} ayuda={porKg}><NumeroEntrada valor={d.costo} onCambio={set('costo')} paso="0.0001" /></Campo>
        <Campo etiqueta="Vencimiento"><Entrada type="date" value={d.vence || ''} onChange={set('vence')} /></Campo>
        <Campo etiqueta="Proveedor"><Entrada value={d.proveedor || ''} onChange={set('proveedor')} /></Campo>
        <Campo etiqueta="Densidad g/ml (opcional)" error={err.densidad} ayuda="Solo para convertir peso↔volumen."><NumeroEntrada valor={d.densidad} onCambio={set('densidad')} /></Campo>
        <Campo etiqueta="Notas" className="col-span-2"><Texto value={d.notas || ''} onChange={set('notas')} /></Campo>
      </div>
    </Modal>
  );
}

/* =========================================================
   Compras y facturas de proveedor
   ========================================================= */
function Compras() {
  const { state, add, update, remove, duplicate, transaccion } = useStore();
  const { confirmar, avisar } = useUI();
  const [editando, setEditando] = useState(null);
  const lista = [...state.compras].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));

  const confirmarCompra = (compra) => {
    try {
      transaccion((s) => {
        s.ingredientes = aplicarCompra(compra, s.ingredientes);
        const c = { ...compra, estado: 'confirmada', confirmada: new Date().toISOString() };
        const i = s.compras.findIndex((x) => x.id === c.id);
        if (i >= 0) s.compras[i] = c; else s.compras.push({ ...c, id: c.id || nuevoId('com') });
      });
      avisar(`Compra confirmada: ${fmtUSD(totalCompra(compra))} sumados al inventario y registrados en Finanzas.`);
      return true;
    } catch (e) { avisar(e.message, 'error'); return false; }
  };
  const revertir = async (c) => {
    if (!(await confirmar({ titulo: 'Revertir compra', texto: 'Se restarán del inventario las cantidades de esta compra y se recalculará el costo promedio. La compra volverá a borrador.', boton: 'Revertir' }))) return;
    try { transaccion((s) => { s.ingredientes = revertirCompra(c, s.ingredientes); s.compras = s.compras.map((x) => (x.id === c.id ? { ...x, estado: 'borrador' } : x)); }); avisar('Compra revertida.'); } catch (e) { avisar(e.message, 'error'); }
  };

  const corregir = async (c) => {
    if (!(await confirmar({ titulo: 'Corregir compra', texto: 'Para corregirla se revierte primero su efecto en el inventario; luego podrás editar las líneas y volver a confirmarla.', boton: 'Revertir y editar' }))) return;
    try { transaccion((s) => { s.ingredientes = revertirCompra(c, s.ingredientes); s.compras = s.compras.map((x) => (x.id === c.id ? { ...x, estado: 'borrador' } : x)); }); setEditando({ ...c, estado: 'borrador' }); } catch (e) { avisar(e.message, 'error'); }
  };
  const vacia = () => ({ fecha: hoyISO(), proveedor: '', numero: '', estado: 'borrador', foto: '', notas: '', lineas: [lineaVacia()] });
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-4">
        <Boton icono={Camera} onClick={() => setEditando({ ...vacia(), _escanear: true })}>Escanear factura</Boton>
        <Boton variante="secundario" icono={Receipt} onClick={() => setEditando(vacia())}>Registrar a mano</Boton>
      </div>
      {!lista.length ? <Vacio icono={Receipt} titulo="Sin compras registradas" texto="Registra tus compras para que el inventario y el costo promedio se actualicen solos." /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {lista.map((c) => (
            <Tarjeta key={c.id} className="p-4">
              <div className="flex items-start gap-3">
                {c.foto ? <img src={c.foto} alt="Recibo" className="w-14 h-14 rounded-xl object-cover border border-lino" /> : <span className="w-14 h-14 rounded-xl bg-crema grid place-items-center text-burdeos border border-lino/60"><Receipt size={22} strokeWidth={1.5} /></span>}
                <button className="flex-1 min-w-0 text-left" onClick={() => setEditando(c)}>
                  <span className="block font-semibold truncate">{c.proveedor || 'Sin proveedor'}</span>
                  <span className="block text-xs text-topo">{fmtFecha(c.fecha, { day: 'numeric', month: 'short', year: 'numeric' })}{c.numero ? ` · ${c.numero}` : ''} · {c.lineas.length} líneas</span>
                  <span className="mt-1 flex items-center gap-2"><span className="font-semibold tabular-nums">{fmtUSD(totalCompra(c))}</span>{c.estado === 'confirmada' ? <Insignia tono="ok"><CheckCircle2 size={12} />Confirmada</Insignia> : <Insignia tono="ambar">Borrador</Insignia>}</span>
                </button>
                <MenuFila etiqueta={`compra ${c.numero || ''}`}
                  extra={c.estado === 'confirmada' ? [{ texto: 'Corregir', icono: Wrench, fn: () => corregir(c) }, { texto: 'Revertir', icono: Undo2, fn: () => revertir(c) }] : [{ texto: 'Confirmar', icono: CheckCircle2, fn: () => confirmarCompra(c) }]}
                  onEditar={() => setEditando(c)}
                  onDuplicar={() => { duplicate('compras', c.id, { estado: 'borrador', fecha: hoyISO(), numero: '', nombre: undefined }); avisar('Compra duplicada como borrador.'); }}
                  onEliminar={async () => { if (c.estado === 'confirmada') return avisar('Revierte la compra antes de eliminarla, para no descuadrar el inventario.', 'error'); if (await confirmar({ titulo: 'Eliminar compra', texto: 'Se eliminará este borrador.', boton: 'Eliminar', peligro: true })) remove('compras', c.id); }} />
              </div>
            </Tarjeta>
          ))}
        </div>
      )}
      {editando && <FormCompra inicial={editando} onCerrar={() => setEditando(null)}
        onGuardar={(c, confirmarAhora) => {
          if (confirmarAhora) { if (confirmarCompra({ ...c, id: c.id || nuevoId('com') })) setEditando(null); return; }
          if (c.id) update('compras', c.id, c); else add('compras', c);
          avisar('Borrador guardado. Aún no suma al inventario.'); setEditando(null);
        }} />}
    </>
  );
}

function lineaVacia() { return { id: nuevoId('cl'), descripcion: '', ingredienteId: '', cantidad: '', unidad: 'g', total: '', vence: '' }; }
const BASE_POR_UNIDAD = { g: 'g', kg: 'g', oz: 'g', lb: 'g', ml: 'ml', l: 'ml', 'fl oz': 'ml', taza: 'ml', u: 'u', docena: 'u' };
const capital = (t) => String(t || '').toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase()).trim();

function FormCompra({ inicial, onCerrar, onGuardar }) {
  const { state, add } = useStore();
  const [c, setC] = useState(() => ({ ...JSON.parse(JSON.stringify(inicial)), lineas: (inicial.lineas || []).map((l) => ({ vence: '', ...l })) }));
  const [nuevoIng, setNuevoIng] = useState(null); // { i, nombre }
  const [err, setErr] = useState('');
  const soloLectura = c.estado === 'confirmada';
  const proveedores = [...new Set([...state.compras.map((x) => x.proveedor), ...state.ingredientes.map((i) => i.proveedor)].filter(Boolean))];
  const setL = (i, k, v) => setC((x) => { const l = [...x.lineas]; l[i] = { ...l[i], [k]: v }; if (k === 'ingredienteId') { const ing = state.ingredientes.find((g) => g.id === v); if (ing && !unidadesPara(ing).includes(l[i].unidad)) l[i].unidad = ing.unidad; } return { ...x, lineas: l }; });
  const quitar = (i) => setC((x) => ({ ...x, lineas: x.lineas.filter((_, k) => k !== i) }));
  const sinAsociar = c.lineas.filter((l) => !l.ingredienteId).length;
  const validar = () => {
    if (!c.lineas.length) return 'Añade al menos un ítem.';
    for (const [n, l] of c.lineas.entries()) {
      const ing = state.ingredientes.find((g) => g.id === l.ingredienteId);
      const nom = l.descripcion ? `«${l.descripcion}»` : `Ítem ${n + 1}`;
      if (!ing) return `${nom}: vincúlalo a un ingrediente, crea uno nuevo o elimina la fila si es un artículo personal.`;
      if (!(Number(l.cantidad) > 0)) return `${nom}: la cantidad debe ser mayor que 0.`;
      if (l.total === '' || Number(l.total) < 0) return `${nom}: indica el precio pagado.`;
      const conv = convertirSeguro(l.cantidad, l.unidad, ing); if (conv.error) return `${nom}: ${conv.error}`;
    }
    return '';
  };
  const guardar = (confirmarAhora) => { const e = confirmarAhora ? validar() : ''; setErr(e); if (!e) { const { _escanear, ...limpio } = c; onGuardar({ ...limpio, lineas: c.lineas.map((l) => ({ ...l, cantidad: Number(l.cantidad) || 0, total: Number(l.total) || 0 })) }, confirmarAhora); } };
  const alLeer = (r, foto) => setC((x) => {
    const vacias = x.lineas.every((l) => !l.ingredienteId && !l.cantidad && !l.total && !l.descripcion);
    const nuevas = r.lineas.map((l) => { const ing = state.ingredientes.find((g) => g.id === l.ingredienteId); return { ...lineaVacia(), descripcion: l.descripcion, ingredienteId: l.ingredienteId, cantidad: l.cantidad, unidad: l.unidad && (!ing || unidadesPara(ing).includes(l.unidad)) ? l.unidad : ing?.unidad || l.unidad || 'u', total: l.total, ocr: true }; });
    return { ...x, foto: foto || x.foto, proveedor: x.proveedor || r.proveedor, numero: x.numero || r.numero, fecha: r.fecha || x.fecha, totalLeido: r.total, textoOcr: r.texto, lineas: vacias ? nuevas : [...x.lineas, ...nuevas] };
  });

  return (
    <Modal abierto ancho="max-w-4xl" titulo={soloLectura ? 'Compra confirmada' : c.id ? 'Editar compra' : c._escanear ? 'Escanear factura' : 'Registrar compra'} onCerrar={onCerrar}
      pie={soloLectura ? <Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton> : <><Boton variante="secundario" onClick={() => guardar(false)}>Guardar borrador</Boton><Boton icono={CheckCircle2} onClick={() => guardar(true)}>Confirmar compra · {fmtUSD(totalCompra(c))}</Boton></>}>
      {soloLectura && <p className="text-sm bg-salvia-claro text-salvia-oscuro rounded-xl px-3 py-2 mb-3">Ya sumó al inventario y está registrada en Finanzas → Gastos. Para corregirla, usa «Corregir» en el menú de la compra.</p>}
      <fieldset disabled={soloLectura} className="grid gap-3 min-w-0">
        {!soloLectura && <Escaner compra={c} onResultado={alLeer} />}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Campo etiqueta="Fecha de compra"><Entrada type="date" value={c.fecha} onChange={(e) => setC({ ...c, fecha: e.target.value })} /></Campo>
          <Campo etiqueta="Comercio o proveedor" className="col-span-1 sm:col-span-2"><Entrada list="proveedores" value={c.proveedor} onChange={(e) => setC({ ...c, proveedor: e.target.value })} /></Campo>
          <datalist id="proveedores">{proveedores.map((p) => <option key={p} value={p} />)}</datalist>
          <Campo etiqueta="Nº de factura"><Entrada value={c.numero} onChange={(e) => setC({ ...c, numero: e.target.value })} /></Campo>
        </div>
        {(soloLectura || c.foto) && <div className="flex items-center gap-3"><SubirFoto valor={c.foto} onCambio={(v) => setC({ ...c, foto: v })} etiqueta="foto del recibo" /></div>}
        {c.totalLeido != null && Math.abs(c.totalLeido - totalCompra(c)) > 0.01 && <p className="text-xs rounded-xl bg-ambar-claro text-[#7a4706] px-3 py-2">El total de la factura es {fmtUSD(c.totalLeido)} y la suma de los ítems es {fmtUSD(totalCompra(c))}. Revisa si falta o sobra algo (impuestos, descuentos o artículos personales que quitaste explican la diferencia).</p>}

        <div className="flex items-center justify-between gap-2 mt-1">
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-topo">Ingredientes detectados · {c.lineas.length}</p>
          {sinAsociar > 0 && !soloLectura && <Insignia tono="ambar">{sinAsociar} sin vincular</Insignia>}
        </div>
        <div className="flex flex-col gap-2">
          {c.lineas.map((l, i) => {
            const ing = state.ingredientes.find((g) => g.id === l.ingredienteId);
            const conv = ing ? convertirSeguro(l.cantidad, l.unidad, ing) : { valor: 0 };
            const cu = ing && conv.valor > 0 && l.total !== '' ? Number(l.total) / conv.valor : null;
            return (
              <div key={l.id} className={cx('grid grid-cols-12 gap-2 items-end rounded-xl border p-2.5', !l.ingredienteId ? 'bg-ambar-claro/60 border-ambar/40' : 'bg-white border-lino/60')}>
                <Campo etiqueta={`Producto ${i + 1} (como aparece en la factura)`} className="col-span-10 sm:col-span-6"><Entrada value={l.descripcion || ''} onChange={(e) => setL(i, 'descripcion', e.target.value)} placeholder="Ej.: HARINA TODO USO 5LB" /></Campo>
                <div className="col-span-2 sm:hidden flex justify-end"><BotonIcono icono={Trash2} etiqueta={`Eliminar ítem ${i + 1}`} onClick={() => quitar(i)} /></div>
                <Campo etiqueta="Ingrediente del inventario" className="col-span-12 sm:col-span-6">
                  <BuscadorIngrediente valor={l.ingredienteId} texto={l.descripcion} ingredientes={state.ingredientes} invalido={!l.ingredienteId && !!err}
                    onElegir={(id) => setL(i, 'ingredienteId', id)} onCrear={(nombre) => setNuevoIng({ i, nombre })} />
                </Campo>
                <Campo etiqueta="Cantidad" className="col-span-4 sm:col-span-2"><NumeroEntrada valor={l.cantidad} onCambio={(v) => setL(i, 'cantidad', v)} /></Campo>
                <Campo etiqueta="Unidad" className="col-span-4 sm:col-span-2"><Selector value={l.unidad} onChange={(e) => setL(i, 'unidad', e.target.value)} className="min-w-[5.75rem] !pr-7">{unidadesPara(ing).map((u) => <option key={u} value={u}>{etiquetaUnidad(u)}</option>)}</Selector></Campo>
                <Campo etiqueta={`Precio pagado (${mon()})`} className="col-span-4 sm:col-span-3"><NumeroEntrada valor={l.total} onCambio={(v) => setL(i, 'total', v)} paso="0.01" /></Campo>
                <Campo etiqueta="Vence (opcional)" className="col-span-10 sm:col-span-4"><Entrada type="date" value={l.vence || ''} onChange={(e) => setL(i, 'vence', e.target.value)} /></Campo>
                <div className="hidden sm:flex sm:col-span-1 justify-end"><BotonIcono icono={Trash2} etiqueta={`Eliminar ítem ${i + 1}`} onClick={() => quitar(i)} /></div>
                <p className="col-span-12 text-[0.72rem] text-topo -mt-1">{conv.error ? <span className="text-burdeos">{conv.error}</span> : ing && conv.valor ? `Entran ${fmtCant(conv.valor, ing.unidad)} a «${ing.nombre}»${cu != null ? ` · ${fmtUSD(cu, 4)} por ${ing.unidad}` : ''}` : 'Vincula el producto o elimínalo si no es para el negocio.'}</p>
              </div>
            );
          })}
          {!soloLectura && <Boton variante="suave" icono={Plus} onClick={() => setC({ ...c, lineas: [...c.lineas, lineaVacia()] })}>Agregar ítem manual</Boton>}
        </div>
        <Campo etiqueta="Notas"><Texto value={c.notas || ''} onChange={(e) => setC({ ...c, notas: e.target.value })} /></Campo>
        {err && <p className="text-sm font-semibold text-burdeos" role="alert">{err}</p>}
        {!soloLectura && <p className="text-xs text-topo">Al confirmar: se suma cada cantidad al inventario, se recalcula el costo promedio de cada ingrediente, se actualiza el vencimiento y el gasto queda en Finanzas → Gastos.</p>}
      </fieldset>
      {nuevoIng != null && (() => { const l = c.lineas[nuevoIng.i] || {}; return (
        <FormIngrediente inicial={{ nombre: capital(nuevoIng.nombre), categoria: 'Ingrediente', unidad: BASE_POR_UNIDAD[l.unidad] || 'g', stock: 0, minimo: 0, costo: 0, vence: '', proveedor: c.proveedor, densidad: '', notas: '' }} onCerrar={() => setNuevoIng(null)}
          onGuardar={(d) => { const n = add('ingredientes', d); setL(nuevoIng.i, 'ingredienteId', n.id); setNuevoIng(null); }} />
      ); })()}
    </Modal>
  );
}

/* ---------- Vincular a un ingrediente con autocompletado ---------- */
function BuscadorIngrediente({ id, valor, texto, ingredientes, onElegir, onCrear, invalido }) {
  const sel = ingredientes.find((g) => g.id === valor);
  const [q, setQ] = useState(null); // null = no se está escribiendo
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const idLista = useMemo(() => nuevoId('lb'), []);
  const consulta = q ?? '';
  const opciones = useMemo(() => {
    const n = normalizar(consulta);
    const lista = ingredientes.map((g) => {
      const nom = normalizar(g.nombre); const al = (g.alias || []).map(normalizar);
      let p = !n ? 0.5 : nom.startsWith(n) ? 3 : nom.includes(n) ? 2 : al.some((a) => a.includes(n)) ? 1.5 : 0;
      if (!n && texto) { const m = emparejar(texto, [g]); if (m) p = 1 + m.score; }
      return { g, p };
    }).filter((x) => x.p > 0).sort((a, b) => b.p - a.p || a.g.nombre.localeCompare(b.g.nombre)).slice(0, 8).map((x) => x.g);
    return lista;
  }, [consulta, ingredientes, texto]);
  const items = [...opciones.map((g) => ({ tipo: 'ing', g })), { tipo: 'nuevo', nombre: consulta || texto || '' }];
  const elegir = (it) => { if (!it) return; if (it.tipo === 'ing') onElegir(it.g.id); else onCrear(it.nombre); setQ(null); setAbierto(false); };
  return (
    <div className="relative">
      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-topo pointer-events-none" />
        <Entrada id={id} role="combobox" aria-expanded={abierto} aria-controls={idLista} aria-autocomplete="list" aria-invalid={invalido || undefined}
          className={cx('pl-9', !sel && 'border-ambar')} placeholder="Buscar o crear ingrediente…"
          value={q ?? sel?.nombre ?? ''}
          onFocus={() => { setAbierto(true); setActivo(0); }}
          onBlur={() => setTimeout(() => { setAbierto(false); setQ(null); }, 150)}
          onChange={(e) => { setQ(e.target.value); setAbierto(true); setActivo(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setActivo((a) => Math.min(items.length - 1, a + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(0, a - 1)); }
            else if (e.key === 'Enter' && abierto) { e.preventDefault(); elegir(items[activo]); }
            else if (e.key === 'Escape' && abierto) { e.stopPropagation(); setAbierto(false); setQ(null); }
          }} />
      </div>
      {abierto && (
        <ul id={idLista} role="listbox" className="absolute z-30 left-0 right-0 mt-1 max-h-64 overflow-auto rounded-xl border border-lino bg-white shadow-elevada py-1">
          {items.map((it, k) => (
            <li key={it.tipo === 'ing' ? it.g.id : 'nuevo'} role="option" aria-selected={k === activo}
              onMouseDown={(e) => { e.preventDefault(); elegir(it); }} onMouseEnter={() => setActivo(k)}
              className={cx('px-3 min-h-[42px] flex items-center gap-2 text-sm cursor-pointer', k === activo && 'bg-burdeos-50', it.tipo === 'nuevo' && 'border-t border-lino/60 text-burdeos font-semibold')}>
              {it.tipo === 'ing' ? <><span className="flex-1 truncate">{it.g.nombre}</span><span className="text-xs text-topo">{fmtCant(it.g.stock, it.g.unidad)}</span>{it.g.id === valor && <CheckCircle2 size={14} className="text-salvia" />}</> : <><Plus size={15} />Crear ingrediente{it.nombre ? ` «${capital(it.nombre).slice(0, 40)}»` : ''}</>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- Escáner de facturas: IA (opcional) o lector gratuito en el dispositivo ---------- */
function Escaner({ compra, onResultado }) {
  const { state } = useStore();
  const { avisar } = useUI();
  const nav = useNav();
  const cfg = leerConfigIA();
  const conIA = iaActiva(cfg);
  const [estado, setEstado] = useState(null); // {texto, progreso}
  const [resumen, setResumen] = useState(null);

  const leerLocal = async (file, esPDF) => {
    let texto = '';
    if (esPDF) {
      setEstado({ texto: 'Abriendo el PDF…', progreso: 0.05 });
      texto = await textoDePDF(file).catch(() => '');
      if (texto.replace(/\s/g, '').length < 30) { // PDF escaneado: pasar por OCR
        const lienzos = await pdfALienzos(file, 3, 2);
        const partes = [];
        for (const [n, cv] of lienzos.entries()) partes.push(await ocrImagen(contrastarLienzo(cv), (s, p) => setEstado({ texto: `Leyendo página ${n + 1} de ${lienzos.length}…`, progreso: (n + p) / lienzos.length })));
        texto = partes.join('\n');
      }
    } else {
      const lienzo = await prepararImagen(file);
      texto = await ocrImagen(lienzo, (s, p) => setEstado({ texto: s.includes('recognizing') ? 'Leyendo la factura…' : 'Cargando el lector (solo la primera vez)…', progreso: p }));
    }
    return { ...interpretarRecibo(texto, state.ingredientes), texto, metodo: 'Lector gratuito' };
  };

  const leer = async (file) => {
    if (!file) return;
    const esPDF = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!esPDF && !file.type.startsWith('image/')) return avisar('Usa una foto (JPG, PNG, HEIC) o un PDF.', 'error');
    if (!conIA && !cfg.ocrLocal) return avisar('La lectura automática está desactivada en Ajustes. Añade los ítems a mano.', 'error');
    try {
      setResumen(null); setEstado({ texto: 'Preparando…', progreso: 0.02 });
      const miniatura = esPDF ? await pdfALienzos(file, 1, 1).then(([cv]) => cv.toDataURL('image/jpeg', 0.7)).catch(() => '') : await leerImagenReducida(file, 1100, 0.7);
      let r;
      if (conIA) {
        setEstado({ texto: `Leyendo con ${PROVEEDORES[cfg.proveedor].nombre}…`, progreso: 0.4, indeterminado: true });
        try { r = { ...(await leerReciboIA(esPDF ? file : file, state.ingredientes, cfg)), metodo: PROVEEDORES[cfg.proveedor].nombre }; }
        catch (e) {
          if (!cfg.ocrLocal) throw e;
          avisar(`${e.message} · Uso el lector gratuito.`, 'error');
          r = await leerLocal(file, esPDF);
        }
      } else r = await leerLocal(file, esPDF);
      onResultado(r, miniatura);
      setResumen({ n: r.lineas.length, sinAsociar: r.lineas.filter((l) => !l.ingredienteId).length, texto: r.texto, metodo: r.metodo });
      avisar(r.lineas.length ? `Se leyeron ${r.lineas.length} productos. Revísalos antes de confirmar.` : 'No se encontraron productos con precio. Añádelos a mano.', r.lineas.length ? 'ok' : 'error');
    } catch (e) { console.error(e); avisar('No se pudo leer la factura: ' + e.message, 'error'); }
    setEstado(null);
  };
  const entrada = (props) => <input type="file" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; leer(f); }} {...props} />;
  const claseBtn = (prim) => cx('inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-xl font-semibold text-sm cursor-pointer', prim ? 'bg-burdeos text-crema hover:bg-burdeos-600' : 'bg-white border border-burdeos/40 text-burdeos hover:bg-burdeos-50', estado && 'opacity-60 pointer-events-none');
  return (
    <div className="rounded-2xl border border-dashed border-burdeos/40 bg-burdeos-50/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className={claseBtn(true)}>{estado ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}{compra.lineas.some((l) => l.ocr) ? 'Escanear otra' : 'Tomar foto'}{entrada({ accept: 'image/*', capture: 'environment' })}</label>
        <label className={claseBtn(false)}><Upload size={18} />Subir foto o PDF{entrada({ accept: 'image/*,application/pdf,.pdf' })}</label>
        <span className="ml-auto"><Insignia tono={conIA ? 'ok' : 'neutro'}>{conIA ? <><Sparkles size={12} />IA · {PROVEEDORES[cfg.proveedor].nombre}</> : cfg.ocrLocal ? <><ScanLine size={12} />Lector gratuito</> : 'Solo manual'}</Insignia></span>
      </div>
      <p className="text-xs text-topo mt-2">{conIA ? 'La imagen se envía a tu proveedor de IA para leer comercio, fecha, productos, cantidades y precios.' : 'La lectura se hace en tu teléfono, sin costo.'} Foto plana, con buena luz y toda la factura visible. Luego revisa cada fila. <button type="button" className="underline text-burdeos" onClick={() => nav.ir('ajustes', { seccion: 'escaneo' })}>Configurar lectura</button></p>
      {estado && <div className="mt-3" role="status"><p className="text-sm">{estado.texto}</p><div className="h-2 rounded-full bg-crema mt-1 overflow-hidden"><div className={cx('h-full bg-burdeos transition-all', estado.indeterminado && 'animate-pulse')} style={{ width: `${Math.round(estado.progreso * 100)}%` }} /></div></div>}
      {resumen && (
        <div className="mt-3 text-sm">
          <p><strong>{resumen.n}</strong> productos detectados con {resumen.metodo}{resumen.sinAsociar ? <> · <span className="text-[#7a4706] font-semibold">{resumen.sinAsociar} sin vincular</span>: búscalos, créalos o elimínalos.</> : '.'}</p>
          {resumen.texto && <details className="mt-1"><summary className="text-xs text-topo cursor-pointer min-h-[32px] flex items-center">Ver el texto leído</summary><pre className="text-[0.7rem] whitespace-pre-wrap bg-white border border-lino/60 rounded-lg p-2 max-h-48 overflow-auto">{resumen.texto}</pre></details>}
        </div>
      )}
    </div>
  );
}
