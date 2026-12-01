import { useMemo, useState } from 'react';
import { Plus, Gift, Settings2, ShoppingBag, Trash2, UserPlus } from 'lucide-react';
import { sellosDe } from '../data/seed.js';
import { useStore } from '../data/store.jsx';
import { usePermisos } from '../data/sesion.jsx';
import { useNav } from '../App.jsx';
import { Encabezado, Tarjeta, TituloTarjeta, Boton, BotonIcono, Insignia, Campo, Entrada, Selector, Texto, NumeroEntrada, Contador, Segmentado, Modal, MenuFila, Vacio, Foto, SubirFoto, useUI, cx } from '../components/ui.jsx';
import { CajaArriba, FotoArriba } from '../components/caja.jsx';
import { precioCaja, fmtUSD, hoyISO, sumarDias, r2, mon } from '../lib/calc.js';

export const siguientePedido = (pedidos) => `#${pedidos.reduce((m, p) => Math.max(m, parseInt(String(p.numero).replace(/\D/g, ''), 10) || 0), 1000) + 1}`;

export default function Colecciones() {
  const { state } = useStore();
  const { puedeEditar } = usePermisos();
  return (
    <>
      <Encabezado sello={sellosDe(state.ajustes).colecciones} titulo="Colecciones" subtitulo={puedeEditar ? 'Tu catálogo de postres artesanales y el constructor «Arma tu caja».' : 'Tu catálogo de postres artesanales.'} />
      <Catalogo />
      {puedeEditar && <ArmaTuCaja />}
    </>
  );
}

function Catalogo() {
  const { state, add, update, remove, duplicate } = useStore();
  const { confirmar, avisar } = useUI();
  const nav = useNav();
  const { puedeEditar, veFinanzas } = usePermisos();
  const [edit, setEdit] = useState(null);
  return (
    <section className="mb-8">
      {puedeEditar && <div className="flex justify-end mb-3"><Boton variante="secundario" icono={Plus} onClick={() => setEdit({ nombre: '', descripcion: '', foto: '', estado: 'Disponible' })}>Nueva colección</Boton></div>}
      {!state.colecciones.length ? <Vacio icono={Gift} titulo="Sin colecciones" /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {state.colecciones.filter((c) => c.estado !== 'Oculta' || true).map((c) => {
            const sabores = state.recetas.filter((r) => r.coleccion === c.nombre && r.activo);
            return (
              <Tarjeta key={c.id} className={cx('overflow-hidden flex flex-col', c.estado === 'Oculta' && 'opacity-60')}>
                <div className="relative">
                  <Foto src={c.foto} alt={c.nombre} className="w-full h-44" />
                  <span className="absolute left-1/2 -translate-x-1/2 -bottom-4 bg-superficie border border-burdeos/50 rounded-full px-5 py-1 font-serif text-lg tracking-[0.2em] text-burdeos uppercase shadow-suave">{c.nombre}</span>
                  {c.estado !== 'Disponible' && <span className="absolute top-3 left-3"><Insignia tono={c.estado === 'Oculta' ? 'neutro' : 'oro'}>{c.estado}</Insignia></span>}
                  <div className="absolute top-2 right-2 bg-superficie/90 rounded-xl"><MenuFila etiqueta={c.nombre} onEditar={() => setEdit(c)} onDuplicar={() => duplicate('colecciones', c.id)} onEliminar={async () => { if (await confirmar({ titulo: `Eliminar «${c.nombre}»`, texto: 'Las recetas no se borran; solo la ficha de colección.', boton: 'Eliminar', peligro: true })) remove('colecciones', c.id); }} /></div>
                </div>
                <div className="p-4 pt-7 flex-1 flex flex-col">
                  <p className="text-sm text-topo text-center">{c.descripcion}</p>
                  <ul className="mt-3 flex flex-wrap justify-center gap-1.5">{sabores.length ? sabores.map((r) => <li key={r.id}><button onClick={() => nav.ir('recetas', { recetaId: r.id })} className="text-xs rounded-full bg-crema border border-lino/70 px-2.5 py-1 hover:border-burdeos">{r.nombre}{veFinanzas && ` · ${fmtUSD(r.precio)}`}</button></li>) : <li className="text-xs text-topo">{c.estado === 'Próximamente' ? `En desarrollo en ${sellosDe(state.ajustes).recetas}` : 'Sin sabores activos'}</li>}</ul>
                </div>
              </Tarjeta>
            );
          })}
        </div>
      )}
      {edit && (
        <Modal abierto titulo={edit.id ? 'Editar colección' : 'Nueva colección'} onCerrar={() => setEdit(null)} pie={<><Boton variante="secundario" onClick={() => setEdit(null)}>Cancelar</Boton><Boton onClick={() => { if (!edit.nombre.trim()) return avisar('Escribe un nombre.', 'error'); if (edit.id) update('colecciones', edit.id, edit); else add('colecciones', edit); setEdit(null); avisar('Colección guardada.'); }}>Guardar</Boton></>}>
          <div className="grid gap-3">
            <Campo etiqueta="Nombre" ayuda="Los sabores se vinculan por este nombre (campo «Colección» de cada receta)."><Entrada value={edit.nombre} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} /></Campo>
            <Campo etiqueta="Descripción"><Texto value={edit.descripcion} onChange={(e) => setEdit({ ...edit, descripcion: e.target.value })} /></Campo>
            <Campo etiqueta="Estado"><Selector value={edit.estado} onChange={(e) => setEdit({ ...edit, estado: e.target.value })}><option>Disponible</option><option>Próximamente</option><option>Oculta</option></Selector></Campo>
            <SubirFoto valor={edit.foto} onCambio={(v) => setEdit({ ...edit, foto: v })} />
          </div>
        </Modal>
      )}
    </section>
  );
}

/* =========================================================
   Arma tu caja
   ========================================================= */
function ArmaTuCaja() {
  const { state, add, update } = useStore();
  const { avisar } = useUI();
  const nav = useNav();
  const disponibles = state.colecciones.filter((c) => c.estado === 'Disponible').map((c) => c.nombre);
  const sabores = state.recetas.filter((r) => r.activo && Number(r.precio) > 0 && (!r.coleccion || disponibles.includes(r.coleccion)));
  const [cajaId, setCajaId] = useState(state.cajas[1]?.id || state.cajas[0]?.id || '');
  const caja = state.cajas.find((c) => c.id === cajaId);
  const [sel, setSel] = useState({});
  const [carrito, setCarrito] = useState([]);
  const [gestionar, setGestionar] = useState(false);
  const [datos, setDatos] = useState({ clienteId: '', fecha: sumarDias(hoyISO(), 2), hora: '15:00', notas: '' });
  const [nuevoCliente, setNuevoCliente] = useState(null);
  const p = useMemo(() => precioCaja(caja, sel, state.recetas), [caja, sel, state.recetas]);
  const slots = []; p.sabores.forEach((s) => { for (let i = 0; i < s.cantidad; i++) slots.push(state.recetas.find((r) => r.id === s.recetaId)); });
  const totalCarrito = r2(carrito.reduce((a, it) => a + it.precio * it.cantidad, 0));

  const agregarCaja = () => {
    if (!caja) return avisar('Elige un tamaño de caja.', 'error');
    if (!p.piezas) return avisar('Añade al menos un sabor.', 'error');
    if (p.sobran) return avisar(`La caja admite ${p.capacidad} porciones: quita ${p.sobran}.`, 'error');
    setCarrito((c) => [...c, { id: Math.random().toString(36).slice(2), tipo: 'caja', cajaId: caja.id, nombre: caja.nombre, cantidad: 1, precio: p.total, contenido: p.sabores.map((s) => ({ recetaId: s.recetaId, nombre: s.nombre, cantidad: s.cantidad })) }]);
    setSel({}); avisar(p.completa ? 'Caja añadida.' : `Caja añadida con ${p.faltan} espacio(s) libre(s).`);
  };
  const crearPedido = () => {
    if (!carrito.length) return avisar('Añade al menos una caja.', 'error');
    if (!datos.clienteId) return avisar('Elige el cliente.', 'error');
    if (!datos.fecha) return avisar('Indica la fecha de entrega.', 'error');
    const ped = add('pedidos', { numero: siguientePedido(state.pedidos), clienteId: datos.clienteId, fecha: datos.fecha, hora: datos.hora, estado: 'Pendiente', descuento: 0, notas: datos.notas, pagado: false, items: carrito });
    setCarrito([]); avisar(`Pedido ${ped.numero} creado.`); nav.ir('pedidos', { pedidoId: ped.id });
  };

  return (
    <section>
      <div className="flex items-end justify-between gap-3 mb-3">
        <div><h2 className="font-serif text-3xl font-semibold text-burdeos leading-none">Arma tu caja</h2><p className="text-[0.7rem] tracking-[0.2em] uppercase text-topo mt-1">Crea una selección personalizada</p></div>
        <Boton variante="fantasma" tam="sm" icono={Settings2} onClick={() => setGestionar(true)}>Tamaños de caja</Boton>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start">
        <Tarjeta className="p-4 sm:p-5">
          <p className="text-xs font-semibold mb-2">Tamaño de caja</p>
          {state.cajas.length ? <Segmentado etiqueta="Tamaño de caja" opciones={state.cajas.map((c) => ({ valor: c.id, texto: `${c.porciones} porciones` }))} valor={cajaId} onCambio={setCajaId} className="flex-wrap" /> : <p className="text-sm text-topo">Crea un tamaño de caja.</p>}
          <p className="text-xs font-semibold mt-5 mb-2">Selecciona tus porciones</p>
          {!sabores.length ? <p className="text-sm text-topo">No hay sabores activos con precio. Actívalos en Recetas («Disponible en el catálogo»).</p> : (
            <ul className="flex flex-col divide-y divide-lino/60">
              {sabores.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <FotoArriba compacto receta={r} onCambio={(patch) => update('recetas', r.id, patch)} />
                  <span className="flex-1 min-w-0"><span className="block text-sm font-semibold truncate">{r.nombre}</span><span className="block text-xs text-topo">{fmtUSD(r.precio)} c/u</span></span>
                  <Contador etiqueta={`Porciones de ${r.nombre}`} valor={sel[r.id] || 0} onCambio={(v) => setSel((s) => ({ ...s, [r.id]: v }))} min={0} max={caja?.porciones || 99} />
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        <div className="flex flex-col gap-4 lg:sticky lg:top-5">
          <Tarjeta className="p-4 sm:p-5">
            <TituloTarjeta>Tu caja {caja ? `(${caja.porciones} porciones)` : ''}</TituloTarjeta>
            <CajaArriba porciones={caja?.porciones || 0} piezas={slots} />
            <p className={cx('text-sm mt-2', p.sobran ? 'text-burdeos font-semibold' : 'text-topo')}>{p.sobran ? `Sobran ${p.sobran} porciones para esta caja.` : p.faltan && p.piezas ? `Quedan ${p.faltan} espacios libres.` : p.completa ? 'Caja completa.' : 'Elige los sabores.'}</p>
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-lino/60"><span className="font-semibold">Total</span><span className="text-2xl font-semibold tabular-nums">{fmtUSD(p.total)}</span></div>
            {Number(caja?.precioExtra) > 0 && <p className="text-xs text-topo text-right">Incluye {fmtUSD(caja.precioExtra)} de presentación</p>}
            <Boton className="w-full mt-3" icono={Plus} onClick={agregarCaja} disabled={!p.piezas || p.sobran > 0}>Agregar al pedido</Boton>
          </Tarjeta>

          <Tarjeta className="p-4 sm:p-5">
            <TituloTarjeta>Pedido en preparación</TituloTarjeta>
            {!carrito.length ? <p className="text-sm text-topo">Las cajas que agregues aparecerán aquí.</p> : (
              <ul className="flex flex-col gap-2 mb-3">
                {carrito.map((it) => (
                  <li key={it.id} className="flex items-start gap-2 rounded-xl bg-white border border-lino/60 p-2.5">
                    <span className="flex-1 min-w-0"><span className="block text-sm font-semibold">{it.nombre}</span><span className="block text-xs text-topo">{it.contenido.map((c) => `${c.cantidad} ${c.nombre}`).join(', ')}</span></span>
                    <span className="text-sm font-semibold tabular-nums">{fmtUSD(it.precio)}</span>
                    <BotonIcono icono={Trash2} etiqueta="Quitar caja" onClick={() => setCarrito((c) => c.filter((x) => x.id !== it.id))} />
                  </li>
                ))}
              </ul>
            )}
            {carrito.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                <Campo etiqueta="Cliente" className="col-span-2">
                  <div className="flex gap-2"><Selector value={datos.clienteId} onChange={(e) => setDatos({ ...datos, clienteId: e.target.value })}><option value="">— Elegir —</option>{state.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</Selector><BotonIcono icono={UserPlus} etiqueta="Nuevo cliente" className="border border-lino shrink-0 w-11 h-11" onClick={() => setNuevoCliente({ nombre: '', telefono: '', email: '', notas: '' })} /></div>
                </Campo>
                <Campo etiqueta="Entrega"><Entrada type="date" value={datos.fecha} onChange={(e) => setDatos({ ...datos, fecha: e.target.value })} /></Campo>
                <Campo etiqueta="Hora"><Entrada type="time" value={datos.hora} onChange={(e) => setDatos({ ...datos, hora: e.target.value })} /></Campo>
                <Campo etiqueta="Notas" className="col-span-2"><Entrada value={datos.notas} onChange={(e) => setDatos({ ...datos, notas: e.target.value })} placeholder="Dedicatoria, alergias…" /></Campo>
                <div className="col-span-2 flex items-center justify-between pt-2 border-t border-lino/60"><span className="font-semibold">Total del pedido</span><span className="text-xl font-semibold tabular-nums">{fmtUSD(totalCarrito)}</span></div>
                <Boton className="col-span-2" icono={ShoppingBag} onClick={crearPedido}>Crear pedido</Boton>
              </div>
            )}
          </Tarjeta>
        </div>
      </div>
      {gestionar && <GestionCajas onCerrar={() => setGestionar(false)} />}
      {nuevoCliente && <FormCliente inicial={nuevoCliente} onCerrar={() => setNuevoCliente(null)} onGuardar={(c) => { const n = add('clientes', c); setDatos((d) => ({ ...d, clienteId: n.id })); setNuevoCliente(null); }} />}
    </section>
  );
}

function GestionCajas({ onCerrar }) {
  const { state, add, update, remove } = useStore();
  const empaques = state.ingredientes.filter((i) => i.categoria === 'Empaque');
  return (
    <Modal abierto titulo="Tamaños de caja" onCerrar={onCerrar} pie={<Boton onClick={onCerrar}>Listo</Boton>}>
      <div className="flex flex-col gap-3">
        {state.cajas.map((c) => (
          <div key={c.id} className="grid grid-cols-12 gap-2 items-end rounded-xl bg-white border border-lino/60 p-3">
            <Campo etiqueta="Nombre" className="col-span-6 sm:col-span-4"><Entrada value={c.nombre} onChange={(e) => update('cajas', c.id, { nombre: e.target.value })} /></Campo>
            <Campo etiqueta="Porciones" className="col-span-3 sm:col-span-2"><NumeroEntrada valor={c.porciones} onCambio={(v) => update('cajas', c.id, { porciones: Math.max(1, Number(v) || 1) })} paso={1} /></Campo>
            <Campo etiqueta={`Extra ${mon()}`} className="col-span-3 sm:col-span-2"><NumeroEntrada valor={c.precioExtra} onCambio={(v) => update('cajas', c.id, { precioExtra: v })} paso="0.5" /></Campo>
            <Campo etiqueta="Empaque" className="col-span-10 sm:col-span-3"><Selector value={c.empaqueId || ''} onChange={(e) => update('cajas', c.id, { empaqueId: e.target.value })}><option value="">—</option>{empaques.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}</Selector></Campo>
            <div className="col-span-2 sm:col-span-1 flex justify-end"><BotonIcono icono={Trash2} etiqueta={`Eliminar ${c.nombre}`} onClick={() => remove('cajas', c.id)} /></div>
          </div>
        ))}
        <Boton variante="suave" icono={Plus} onClick={() => add('cajas', { nombre: 'Caja nueva', porciones: 8, precioExtra: 0, empaqueId: '' })}>Añadir tamaño</Boton>
        <p className="text-xs text-topo">«Extra» se suma al precio de los sabores (presentación, cinta, tarjeta). El empaque vinculado se descuenta al entregar el pedido.</p>
      </div>
    </Modal>
  );
}

export function FormCliente({ inicial, onCerrar, onGuardar }) {
  const [d, setD] = useState({ ...inicial }); const [err, setErr] = useState('');
  return (
    <Modal abierto titulo={d.id ? 'Editar cliente' : 'Nuevo cliente'} onCerrar={onCerrar} pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton onClick={() => { if (!d.nombre.trim()) return setErr('Escribe el nombre.'); onGuardar({ ...d, nombre: d.nombre.trim() }); }}>Guardar</Boton></>}>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Nombre" error={err} className="col-span-2"><Entrada value={d.nombre} onChange={(e) => setD({ ...d, nombre: e.target.value })} autoComplete="off" /></Campo>
        <Campo etiqueta="Teléfono (WhatsApp)" ayuda="Ej.: 787 555 0123"><Entrada type="tel" value={d.telefono} onChange={(e) => setD({ ...d, telefono: e.target.value })} /></Campo>
        <Campo etiqueta="Correo"><Entrada type="email" value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} /></Campo>
        <Campo etiqueta="Notas (alergias, preferencias)" className="col-span-2"><Texto value={d.notas} onChange={(e) => setD({ ...d, notas: e.target.value })} /></Campo>
        <p className="col-span-2 text-xs text-topo">Guarda datos de clientes solo con su permiso.</p>
      </div>
    </Modal>
  );
}
