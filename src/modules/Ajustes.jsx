import { useEffect, useState } from 'react';
import { Plus, Trash2, Database, Cloud, HardDrive, Smartphone, Eye, EyeOff, KeyRound, ScanLine, Sparkles, ShieldCheck, Copy, ImagePlus, RotateCcw, Store, SlidersHorizontal } from 'lucide-react';
import { useStore, nuevoId } from '../data/store.jsx';
import { useNav } from '../App.jsx';
import { Encabezado, Tarjeta, TituloTarjeta, Boton, BotonIcono, Campo, Entrada, Selector, Texto, NumeroEntrada, Interruptor, Insignia, Emblema, leerImagenReducida, useUI } from '../components/ui.jsx';
import { NombreNegocio, ExportarRespaldo } from './Facturas.jsx';
import { leerConfigIA, guardarConfigIA, iaActiva, PROVEEDORES } from '../lib/ia.js';
import { copiar } from '../lib/exportar.js';
import { mon } from '../lib/calc.js';
import { sellosDe } from '../data/seed.js';

const MONEDAS = [['USD', 'Dólar estadounidense (USD)'], ['EUR', 'Euro (EUR)'], ['MXN', 'Peso mexicano (MXN)'], ['GTQ', 'Quetzal (GTQ)'], ['DOP', 'Peso dominicano (DOP)'], ['COP', 'Peso colombiano (COP)'], ['CAD', 'Dólar canadiense (CAD)']];
const emailValido = (e) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export default function Ajustes() {
  const { state, setDoc, borrarEjemplos, cargarEjemplos, empezarDeCero, adaptador } = useStore();
  const { confirmar, avisar } = useUI();
  const nav = useNav();
  const a = state.ajustes;
  const set = (k) => (v) => setDoc('ajustes', { [k]: v?.target ? v.target.value : v });
  const setUsuario = (i, k, v) => setDoc('ajustes', { usuarios: a.usuarios.map((u, j) => (j === i ? { ...u, [k]: v } : u)) });
  const nDemo = ['ingredientes', 'recetas', 'pedidos', 'facturas', 'compras', 'clientes', 'lab', 'producciones', 'colecciones', 'cajas', 'tareas', 'equipos', 'insumos'].reduce((n, k) => n + state[k].filter((x) => x.demo).length, 0);
  useEffect(() => { if (nav.params.seccion) document.getElementById(`ajustes-${nav.params.seccion}`)?.scrollIntoView({ block: 'start' }); }, [nav.params.seccion]);

  const subirLogo = async (file) => {
    if (!file) return;
    try {
      const datos = file.type === 'image/svg+xml'
        ? await new Promise((res, rej) => { if (file.size > 300 * 1024) return rej(new Error('El SVG supera 300 KB.')); const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('No se pudo leer el archivo.')); r.readAsDataURL(file); })
        : await leerImagenReducida(file, 512, 0.9);
      setDoc('ajustes', { logo: datos }); avisar('Logo actualizado en la app y en las facturas.');
    } catch (e) { avisar(e.message, 'error'); }
  };

  return (
    <>
      <Encabezado titulo="Ajustes" subtitulo="Negocio, tarifas, escaneo de facturas, acceso privado y respaldos — sin tocar código." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 items-start">
        {/* ---------- Negocio ---------- */}
        <Tarjeta className="p-4 sm:p-5" id="ajustes-negocio">
          <TituloTarjeta><span className="inline-flex items-center gap-2"><Store size={16} />Datos del negocio</span></TituloTarjeta>
          <div className="flex items-center gap-4 mb-3 rounded-2xl bg-crema/60 border border-lino/60 p-3 text-burdeos">
            <Emblema className="w-14 h-14" titulo="Logo actual" />
            <NombreNegocio ajustes={a} />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <label className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-burdeos/40 text-burdeos text-sm font-semibold cursor-pointer hover:bg-burdeos-50">
              <ImagePlus size={17} />{a.logo ? 'Cambiar logo' : 'Subir logo propio'}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; subirLogo(f); }} />
            </label>
            {a.logo && <Boton variante="fantasma" icono={RotateCcw} onClick={() => setDoc('ajustes', { logo: '' })}>Volver al emblema floral</Boton>}
            <p className="text-xs text-topo w-full">PNG o SVG con fondo transparente. Se usa en el menú y en las facturas (el ícono instalado en el teléfono se cambia en la carpeta public/).</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Nombre del negocio" className="col-span-2" ayuda="La primera palabra va en caligrafía en las facturas."><Entrada value={a.negocio} onChange={set('negocio')} /></Campo>
            <Campo etiqueta="Subtítulo"><Entrada value={a.subtitulo || ''} onChange={set('subtitulo')} placeholder="Pâtisserie artisanale" /></Campo>
            <Campo etiqueta="Lema"><Entrada value={a.lema || ''} onChange={set('lema')} placeholder="Cinco letras, un sueño" /></Campo>
            <Campo etiqueta="Moneda"><Selector value={a.moneda || 'USD'} onChange={set('moneda')}>{MONEDAS.map(([c, t]) => <option key={c} value={c}>{t}</option>)}</Selector></Campo>
            <Campo etiqueta="Prefijo de factura"><Entrada value={a.prefijoFactura} onChange={set('prefijoFactura')} maxLength={6} /></Campo>
            <Campo etiqueta="Nombre del impuesto" ayuda="IVU, IVA…"><Entrada value={a.impuestoNombre ?? 'IVU'} onChange={set('impuestoNombre')} maxLength={12} /></Campo>
            <Campo etiqueta={`${a.impuestoNombre || 'Impuesto'} por defecto (%)`} ayuda="0 si no lo cobras."><NumeroEntrada valor={a.impuesto} onCambio={set('impuesto')} paso="0.5" /></Campo>
            <Campo etiqueta="Teléfono / WhatsApp"><Entrada type="tel" value={a.telefono} onChange={set('telefono')} /></Campo>
            <Campo etiqueta="Correo"><Entrada type="email" value={a.email} onChange={set('email')} /></Campo>
            <Campo etiqueta="Instagram"><Entrada value={a.instagram} onChange={set('instagram')} placeholder="usuario" /></Campo>
            <Campo etiqueta="Dirección o zona"><Entrada value={a.direccion} onChange={set('direccion')} /></Campo>
            <Campo etiqueta="Notas de pago (facturas)" className="col-span-2"><Texto value={a.notasPago} onChange={set('notasPago')} /></Campo>
          </div>
        </Tarjeta>

        <div className="grid gap-4 min-w-0">
          {/* ---------- Tarifas ---------- */}
          <Tarjeta className="p-4 sm:p-5" id="ajustes-tarifas">
            <TituloTarjeta><span className="inline-flex items-center gap-2"><SlidersHorizontal size={16} />Tarifas y parámetros</span></TituloTarjeta>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <Campo etiqueta={`Mano de obra (${mon()}/hora)`} ayuda="Para recetas sin tarifa propia."><NumeroEntrada valor={a.tarifaHora} onCambio={set('tarifaHora')} paso="0.5" /></Campo>
              <Campo etiqueta="Margen objetivo (%)" ayuda="Precio sugerido en recetas." error={Number(a.margenObjetivo) >= 100 ? 'Debe ser menor que 100.' : ''}><NumeroEntrada valor={a.margenObjetivo ?? 60} onCambio={set('margenObjetivo')} paso={1} /></Campo>
              <Campo etiqueta="Aviso de vencimiento (días)" ayuda="Antes de que venza."><NumeroEntrada valor={a.diasAvisoVence} onCambio={set('diasAvisoVence')} paso={1} /></Campo>
            </div>
          </Tarjeta>
          <Tarjeta className="p-4 sm:p-5" id="ajustes-textos">
            <TituloTarjeta>Textos de las secciones</TituloTarjeta>
            <p className="text-xs text-topo mb-3">Es la línea en caligrafía que aparece sobre el título. Escríbela en mayúsculas y minúsculas: en caligrafía, TODO EN MAYÚSCULAS no se lee bien.</p>
            <div className="grid gap-3">
              {[['recetas', 'Recetas y Lab'], ['colecciones', 'Colecciones'], ['finanzas', 'Finanzas']].map(([k, t]) => (
                <div key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
                  <Campo etiqueta={t}><Entrada value={sellosDe(a)[k]} onChange={(e) => setDoc('ajustes', { sellos: { ...sellosDe(a), [k]: e.target.value } })} /></Campo>
                  <p className="font-script text-2xl text-oro-oscuro pb-1.5 min-w-[7rem] text-right truncate" aria-hidden="true">{sellosDe(a)[k]}</p>
                </div>
              ))}
            </div>
          </Tarjeta>
          <ConfigEscaneo />
        </div>

        {/* ---------- Acceso privado ---------- */}
        <Tarjeta className="p-4 sm:p-5" id="ajustes-acceso">
          <TituloTarjeta><span className="inline-flex items-center gap-2"><ShieldCheck size={16} />Acceso privado (2 personas)</span></TituloTarjeta>
          <div className="flex flex-col gap-2">
            {a.usuarios.map((u, i) => (
              <div key={u.id} className="grid grid-cols-12 gap-2 items-end rounded-xl bg-white border border-lino/60 p-2.5">
                <Campo etiqueta="Nombre" className="col-span-6 sm:col-span-3"><Entrada value={u.nombre} onChange={(e) => setUsuario(i, 'nombre', e.target.value)} /></Campo>
                <Campo etiqueta="Saludo" className="col-span-6 sm:col-span-3"><Selector value={u.saludo} onChange={(e) => setUsuario(i, 'saludo', e.target.value)}><option>Bienvenida</option><option>Bienvenido</option><option>Hola</option></Selector></Campo>
                <Campo etiqueta="Correo autorizado" className="col-span-10 sm:col-span-5" error={emailValido(u.email) ? '' : 'Correo no válido'}><Entrada type="email" value={u.email} onChange={(e) => setUsuario(i, 'email', e.target.value.trim())} placeholder="nombre@correo.com" /></Campo>
                <div className="col-span-2 sm:col-span-1 flex justify-end"><BotonIcono icono={Trash2} etiqueta={`Eliminar usuario ${u.nombre}`} disabled={a.usuarios.length <= 1} onClick={() => setDoc('ajustes', { usuarios: a.usuarios.filter((_, j) => j !== i) })} /></div>
              </div>
            ))}
            {a.usuarios.length < 2 && <Boton variante="suave" icono={Plus} onClick={() => setDoc('ajustes', { usuarios: [...a.usuarios, { id: nuevoId('u'), nombre: 'Nuevo', saludo: 'Hola', email: '' }] })}>Añadir persona</Boton>}
            <SqlAcceso correos={a.usuarios.map((u) => u.email).filter((e) => e && emailValido(e))} />
          </div>
        </Tarjeta>

        {/* ---------- Almacenamiento ---------- */}
        <Tarjeta className="p-4 sm:p-5">
          <TituloTarjeta>Almacenamiento</TituloTarjeta>
          <p className="flex items-center gap-2 font-semibold">{adaptador.tipo === 'supabase' ? <Cloud size={18} /> : <HardDrive size={18} />}{adaptador.etiqueta}</p>
          <p className="text-sm text-topo mt-1">{adaptador.tipo === 'supabase' ? 'Los cambios se sincronizan entre los teléfonos de las dos personas.' : 'Los datos viven solo en este navegador. Para compartirlos entre dos teléfonos, conecta Supabase (ver la guía) o usa respaldos.'}</p>
          <p className="flex items-start gap-2 text-sm text-topo mt-3"><Smartphone size={18} className="shrink-0 text-burdeos" />Para instalarla: en iPhone abre la dirección en Safari → Compartir → «Añadir a pantalla de inicio». En Android, Chrome → menú → «Instalar app».</p>
        </Tarjeta>

        {/* ---------- Datos de ejemplo ---------- */}
        <Tarjeta className="p-4 sm:p-5 lg:col-span-2" id="ajustes-datos">
          <TituloTarjeta>Datos de ejemplo</TituloTarjeta>
          <p className="text-sm text-topo">Hay <strong className="text-cacao">{nDemo}</strong> registros de ejemplo (precios y ventas ilustrativos). Al limpiarlos se conservan los que tú creaste y tus ajustes: la app queda lista para empezar en real.</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <Boton variante="peligro" icono={Trash2} disabled={!nDemo} onClick={async () => { if (await confirmar({ titulo: 'Borrar datos de ejemplo', texto: 'Se eliminarán ingredientes, recetas, pedidos, facturas y demás registros de ejemplo. Tus registros propios y tus ajustes se conservan.', boton: 'Borrar ejemplos', peligro: true })) avisar(`${borrarEjemplos()} registros de ejemplo eliminados.`); }}>Borrar ejemplos</Boton>
            <Boton variante="secundario" icono={Database} disabled={nDemo > 0} onClick={() => { cargarEjemplos(); avisar('Datos de ejemplo cargados.'); }}>Cargar ejemplos</Boton>
            <Boton variante="fantasma" onClick={async () => { if (await confirmar({ titulo: 'Empezar de cero', texto: 'Se borrará TODO (también tus datos). Descarga antes un respaldo si lo necesitas.', boton: 'Borrar todo', peligro: true })) { empezarDeCero(); avisar('Listo: app vacía.'); } }}>Empezar de cero…</Boton>
          </div>
        </Tarjeta>
      </div>
      <h2 className="font-serif text-2xl font-semibold text-burdeos mt-8 mb-1" id="ajustes-respaldo">Respaldos y exportación</h2>
      <p className="text-sm text-topo mb-3">Respaldo completo (JSON) y tablas en CSV para guardar en Google Drive, e importación de un respaldo. El respaldo no incluye tu clave de IA.</p>
      <ExportarRespaldo />
    </>
  );
}

/* ---------- Lectura de facturas: IA opcional + lector gratuito ---------- */
function ConfigEscaneo() {
  const { avisar } = useUI();
  const [c, setC] = useState(leerConfigIA);
  const [ver, setVer] = useState(false);
  const cambiar = (patch) => { const n = { ...c, ...patch }; setC(n); guardarConfigIA(n); };
  const prov = PROVEEDORES[c.proveedor] || PROVEEDORES.ninguno;
  const activa = iaActiva(c);
  return (
    <Tarjeta className="p-4 sm:p-5" id="ajustes-escaneo">
      <TituloTarjeta accion={<Insignia tono={activa ? 'ok' : c.ocrLocal ? 'neutro' : 'ambar'}>{activa ? 'IA activa' : c.ocrLocal ? 'Lector gratuito' : 'Solo manual'}</Insignia>}><span className="inline-flex items-center gap-2"><ScanLine size={16} />Escaneo de facturas</span></TituloTarjeta>
      <div className="grid gap-3">
        <Campo etiqueta="Lectura con IA (opcional)"><Selector value={c.proveedor} onChange={(e) => cambiar({ proveedor: e.target.value, modelo: '' })}>{Object.entries(PROVEEDORES).map(([k, p]) => <option key={k} value={k}>{p.nombre}</option>)}</Selector></Campo>
        {c.proveedor !== 'ninguno' && (
          <>
            <Campo etiqueta="Clave API" ayuda={prov.ayuda}>
              {(id) => (
                <div className="relative">
                  <KeyRound size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-topo pointer-events-none" />
                  <Entrada id={id} type={ver ? 'text' : 'password'} autoComplete="off" spellCheck={false} className="pl-9 pr-12 font-mono text-sm" value={c.apiKey} onChange={(e) => cambiar({ apiKey: e.target.value.trim() })} placeholder="Pega tu clave aquí" />
                  <button type="button" onClick={() => setVer(!ver)} className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 grid place-items-center text-topo hover:text-burdeos" aria-label={ver ? 'Ocultar clave' : 'Mostrar clave'}>{ver ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                </div>
              )}
            </Campo>
            <Campo etiqueta="Modelo" ayuda="Déjalo vacío para usar el recomendado."><Entrada value={c.modelo || ''} placeholder={prov.modelo} onChange={(e) => cambiar({ modelo: e.target.value.trim() })} className="font-mono text-sm" /></Campo>
            {c.apiKey && <div><Boton variante="fantasma" tam="sm" icono={Trash2} onClick={() => { cambiar({ apiKey: '' }); avisar('Clave borrada de este dispositivo.'); }}>Borrar clave</Boton></div>}
            <p className="text-xs text-topo flex gap-1.5"><Sparkles size={14} className="shrink-0 text-oro-oscuro" />La clave se guarda solo en este teléfono: no se sincroniza ni va en los respaldos. Cada lectura cuesta unos centavos según el proveedor; ponle un límite de gasto en su consola.</p>
          </>
        )}
        <div className="rounded-xl border border-lino/60 bg-white p-3">
          <Interruptor marcado={c.ocrLocal} onCambio={(v) => cambiar({ ocrLocal: v })} etiqueta="Lector gratuito en el dispositivo (OCR)" />
          <p className="text-xs text-topo">{c.proveedor === 'ninguno' ? 'Lee la factura en el teléfono, sin costo. Menos preciso que la IA.' : 'Respaldo si la IA falla o no hay internet.'} Si está apagado y no hay IA, las compras se ingresan a mano.</p>
        </div>
      </div>
    </Tarjeta>
  );
}

/* ---------- SQL listo para pegar en Supabase con los correos autorizados ---------- */
function SqlAcceso({ correos }) {
  const { avisar } = useUI();
  const sql = correos.length
    ? `-- Correos autorizados de MERLA Studio\ndelete from public.merla_autorizados;\ninsert into public.merla_autorizados (email) values\n${correos.map((e) => `  ('${e.toLowerCase().replace(/'/g, "''")}')`).join(',\n')};`
    : '';
  return (
    <div className="rounded-xl bg-crema/60 border border-lino/60 p-3 mt-1 min-w-0">
      <p className="text-xs text-topo">Con Supabase, solo estos correos pueden entrar. Si los cambias, copia este SQL y ejecútalo en Supabase → SQL Editor.</p>
      {sql ? (
        <>
          <pre className="text-[0.7rem] bg-white border border-lino/60 rounded-lg p-2 mt-2 overflow-auto whitespace-pre">{sql}</pre>
          <Boton tam="sm" variante="secundario" icono={Copy} className="mt-2" onClick={async () => { const ok = await copiar(sql); avisar(ok ? 'SQL copiado.' : 'No se pudo copiar.', ok ? 'ok' : 'error'); }}>Copiar SQL</Boton>
        </>
      ) : <p className="text-xs font-semibold text-[#7a4706] mt-2">Escribe los correos de acceso para generar el SQL.</p>}
    </div>
  );
}
