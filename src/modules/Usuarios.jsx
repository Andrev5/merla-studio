/* =========================================================
   Usuarios y acceso (con Supabase)
   ---------------------------------------------------------
   Todos ven el equipo y pueden cambiar su propia contraseña.
   Los administradores crean usuarios, restablecen contraseñas,
   cambian roles y desactivan cuentas. Esas acciones las hace la
   función del servidor «merla-usuarios», que vuelve a comprobar
   que quien las pide es administrador.
   ========================================================= */
import { useCallback, useEffect, useState } from 'react';
import { Plus, KeyRound, UserX, UserCheck, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useStore } from '../data/store.jsx';
import { useSesion } from '../App.jsx';
import { USUARIO_VALIDO } from '../lib/usuarios.js';
import { Tarjeta, TituloTarjeta, Boton, Campo, Entrada, Selector, Insignia, Modal, MenuFila, useUI } from '../components/ui.jsx';

const SALUDOS = ['Hola', 'Bienvenida', 'Bienvenido'];
const ROLES = { admin: 'Administrador', miembro: 'Miembro' };
const errorClave = (c, c2) => (c.length < 8 ? 'Mínimo 8 caracteres.' : c.length > 72 ? 'Máximo 72 caracteres.' : c !== c2 ? 'Las contraseñas no coinciden.' : '');

export function GestionUsuarios() {
  const { adaptador } = useStore();
  const { perfil, recargarPerfil } = useSesion();
  const { avisar, confirmar } = useUI();
  const [lista, setLista] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);       // crear o editar
  const [clave, setClave] = useState(null);     // restablecer la de otra persona
  const [miClave, setMiClave] = useState(false);
  const esAdmin = perfil.rol === 'admin';

  const recargar = useCallback(async () => {
    try { setLista(await adaptador.usuarios()); setError(''); } catch (e) { setError(e.message); }
  }, [adaptador]);
  useEffect(() => { recargar(); }, [recargar]);

  /** Ejecuta una acción en el servidor; si falla, el error llega al formulario que la pidió. */
  const ejecutar = async (accion, datos, ok) => {
    await adaptador.gestionarUsuario(accion, datos);
    avisar(ok); await recargar();
    if (datos.id === perfil.id) await recargarPerfil();
  };
  const cambiarActivo = async (u) => {
    const activar = !u.activo;
    if (!activar && !(await confirmar({ titulo: `Desactivar a ${u.nombre}`, texto: `«${u.usuario}» no podrá volver a entrar hasta que lo reactives. Sus datos y registros se conservan.`, boton: 'Desactivar', peligro: true }))) return;
    try { await ejecutar('editar', { id: u.id, activo: activar }, activar ? `${u.nombre} puede volver a entrar.` : `${u.nombre} ya no puede entrar.`); }
    catch (e) { avisar(e.message, 'error'); }
  };

  return (
    <Tarjeta className="p-4 sm:p-5" id="ajustes-acceso">
      <TituloTarjeta accion={<Insignia tono="ok">{ROLES[perfil.rol]}</Insignia>}><span className="inline-flex items-center gap-2"><ShieldCheck size={16} />Usuarios y acceso</span></TituloTarjeta>
      {error && <p className="text-sm text-burdeos font-semibold mb-2" role="alert">No se pudo cargar la lista: {error}</p>}
      {!lista && !error && <p className="text-sm text-topo">Cargando usuarios…</p>}
      {lista && (
        <ul className="flex flex-col gap-2">
          {lista.map((u) => {
            const yo = u.id === perfil.id;
            return (
              <li key={u.id} className="flex items-center gap-3 rounded-xl bg-white border border-lino/60 p-2.5">
                <span className={`w-10 h-10 shrink-0 rounded-full grid place-items-center font-serif text-xl ${u.activo ? 'bg-burdeos text-crema' : 'bg-lino-claro text-topo'}`} aria-hidden>{u.nombre[0]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold truncate">{u.nombre}{yo && <span className="font-normal text-topo"> (tú)</span>}</span>
                  <span className="block text-xs text-topo truncate">{u.usuario}</span>
                </span>
                <span className="flex flex-wrap justify-end gap-1">
                  {u.rol === 'admin' && <Insignia tono="oro">Administrador</Insignia>}
                  {!u.activo && <Insignia tono="alerta">Desactivado</Insignia>}
                </span>
                {esAdmin && (
                  <MenuFila etiqueta={u.usuario} onEditar={() => setForm({ ...u })}
                    extra={[
                      !yo && { texto: 'Restablecer contraseña', icono: KeyRound, fn: () => setClave(u) },
                      !yo && { texto: u.activo ? 'Desactivar' : 'Reactivar', icono: u.activo ? UserX : UserCheck, fn: () => cambiarActivo(u) },
                    ].filter(Boolean)} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2 mt-3">
        {esAdmin && <Boton variante="suave" icono={Plus} onClick={() => setForm({ usuario: '', nombre: '', saludo: 'Hola', rol: 'miembro', clave: '', clave2: '' })}>Nuevo usuario</Boton>}
        <Boton variante="fantasma" icono={KeyRound} onClick={() => setMiClave(true)}>Cambiar mi contraseña</Boton>
      </div>
      <p className="text-xs text-topo mt-3">{esAdmin ? 'Cada persona entra con su usuario y contraseña. Una cuenta desactivada no puede entrar, pero sus registros se conservan.' : 'Solo un administrador puede crear usuarios o restablecer contraseñas.'}</p>

      {form && <FormUsuario inicial={form} esYo={form.id === perfil.id} onCerrar={() => setForm(null)} onGuardar={async (d) => {
        if (d.id) await ejecutar('editar', { id: d.id, nombre: d.nombre, saludo: d.saludo, rol: d.rol }, 'Usuario actualizado.');
        else await ejecutar('crear', { usuario: d.usuario.trim(), nombre: d.nombre, saludo: d.saludo, rol: d.rol, clave: d.clave }, `Usuario «${d.usuario.trim()}» creado. Ya puede entrar con su contraseña.`);
        setForm(null);
      }} />}
      {clave && <ModalClave titulo={`Nueva contraseña para ${clave.nombre}`} texto={`Comunícasela a ${clave.nombre} en persona. Podrá cambiarla luego en Ajustes.`} onCerrar={() => setClave(null)}
        onGuardar={async (nueva) => { await ejecutar('clave', { id: clave.id, clave: nueva }, `Contraseña de ${clave.nombre} restablecida.`); setClave(null); }} />}
      {miClave && <ModalClave titulo="Cambiar mi contraseña" pedirActual onCerrar={() => setMiClave(false)}
        onGuardar={async (nueva, actual) => { await adaptador.cambiarMiClave(actual, nueva); avisar('Contraseña cambiada.'); setMiClave(false); }} />}
    </Tarjeta>
  );
}

function CampoClave({ etiqueta, valor, onCambio, autoComplete = 'new-password', error, ayuda }) {
  const [ver, setVer] = useState(false);
  return (
    <Campo etiqueta={etiqueta} error={error} ayuda={ayuda}>
      {(id) => (
        <div className="relative">
          <Entrada id={id} type={ver ? 'text' : 'password'} autoComplete={autoComplete} className="pr-12" value={valor} onChange={(e) => onCambio(e.target.value)} aria-invalid={error ? true : undefined} />
          <button type="button" onClick={() => setVer(!ver)} className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 grid place-items-center text-topo hover:text-burdeos" aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{ver ? <EyeOff size={17} /> : <Eye size={17} />}</button>
        </div>
      )}
    </Campo>
  );
}

/** Pie con Cancelar / Guardar que muestra el error del servidor y evita dobles envíos. */
function useEnvio(onGuardar) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const enviar = async (...args) => {
    setOcupado(true); setError('');
    try { await onGuardar(...args); } catch (e) { setError(e.message); setOcupado(false); }
  };
  return { ocupado, error, enviar };
}

function FormUsuario({ inicial, esYo, onCerrar, onGuardar }) {
  const [d, setD] = useState(inicial);
  const [intentado, setIntentado] = useState(false);
  const { ocupado, error, enviar } = useEnvio(onGuardar);
  const nuevo = !d.id;
  // Actualización funcional: dos campos rellenados a la vez (autocompletar) no se pisan
  const set = (k) => (e) => { const v = e.target.value; setD((x) => ({ ...x, [k]: v })); };
  const errUsuario = nuevo && !USUARIO_VALIDO.test(d.usuario.trim()) ? 'De 3 a 30 caracteres: letras, números, punto, guion o guion bajo. Sin espacios ni acentos.' : '';
  const errNombre = !d.nombre.trim() ? 'Escribe el nombre.' : '';
  const errClave = nuevo ? errorClave(d.clave, d.clave2) : '';
  const valido = !errUsuario && !errNombre && !errClave;
  const guardar = () => { setIntentado(true); if (valido) enviar(d); };
  return (
    <Modal abierto titulo={nuevo ? 'Nuevo usuario' : `Editar a ${inicial.nombre}`} onCerrar={onCerrar} ancho="max-w-md"
      pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton onClick={guardar} disabled={ocupado}>{ocupado ? 'Guardando…' : nuevo ? 'Crear usuario' : 'Guardar'}</Boton></>}>
      <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
        {nuevo
          ? <Campo etiqueta="Usuario (para entrar)" className="col-span-2" error={intentado ? errUsuario : ''} ayuda="Por ejemplo: MPerez. No distingue mayúsculas."><Entrada autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={d.usuario} onChange={set('usuario')} /></Campo>
          : <p className="col-span-2 text-sm text-topo">Usuario: <strong className="text-cacao">{d.usuario}</strong> (no se puede cambiar)</p>}
        <Campo etiqueta="Nombre" error={intentado ? errNombre : ''}><Entrada value={d.nombre} onChange={set('nombre')} maxLength={40} /></Campo>
        <Campo etiqueta="Saludo en el inicio"><Selector value={d.saludo} onChange={set('saludo')}>{SALUDOS.map((s) => <option key={s}>{s}</option>)}</Selector></Campo>
        <Campo etiqueta="Rol" className="col-span-2" ayuda={esYo ? 'No puedes cambiar tu propio rol.' : 'Un administrador puede crear usuarios y restablecer contraseñas.'}>
          <Selector value={d.rol} onChange={set('rol')} disabled={esYo}>{Object.entries(ROLES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Selector>
        </Campo>
        {nuevo && <>
          <div className="col-span-2"><CampoClave etiqueta="Contraseña" valor={d.clave} onCambio={(v) => setD((x) => ({ ...x, clave: v }))} ayuda="Mínimo 8 caracteres." error={intentado && d.clave.length < 8 ? 'Mínimo 8 caracteres.' : ''} /></div>
          <div className="col-span-2"><CampoClave etiqueta="Repite la contraseña" valor={d.clave2} onCambio={(v) => setD((x) => ({ ...x, clave2: v }))} error={intentado && d.clave.length >= 8 ? errClave : ''} /></div>
        </>}
        {error && <p className="col-span-2 text-sm text-burdeos font-semibold" role="alert">{error}</p>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}

function ModalClave({ titulo, texto, pedirActual = false, onCerrar, onGuardar }) {
  const [actual, setActual] = useState(''); const [c, setC] = useState(''); const [c2, setC2] = useState('');
  const [intentado, setIntentado] = useState(false);
  const { ocupado, error, enviar } = useEnvio(onGuardar);
  const err = errorClave(c, c2);
  const guardar = () => { setIntentado(true); if (!err && (!pedirActual || actual)) enviar(c, actual); };
  return (
    <Modal abierto titulo={titulo} onCerrar={onCerrar} ancho="max-w-md"
      pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton onClick={guardar} disabled={ocupado}>{ocupado ? 'Guardando…' : 'Cambiar contraseña'}</Boton></>}>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
        {texto && <p className="text-sm text-topo">{texto}</p>}
        {pedirActual && <CampoClave etiqueta="Contraseña actual" valor={actual} onCambio={setActual} autoComplete="current-password" error={intentado && !actual ? 'Escribe tu contraseña actual.' : ''} />}
        <CampoClave etiqueta="Nueva contraseña" valor={c} onCambio={setC} ayuda="Mínimo 8 caracteres." error={intentado && c.length < 8 ? 'Mínimo 8 caracteres.' : ''} />
        <CampoClave etiqueta="Repite la nueva contraseña" valor={c2} onCambio={setC2} error={intentado && c.length >= 8 ? err : ''} />
        {error && <p className="text-sm text-burdeos font-semibold" role="alert">{error}</p>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
