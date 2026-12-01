// =====================================================================
// MERLA Studio — gestión de usuarios (Supabase Edge Function)
// ---------------------------------------------------------------------
// Crear usuarios, restablecer contraseñas y activar/desactivar cuentas
// necesita la clave de servicio de Supabase, que NUNCA debe estar en la
// app. Por eso vive aquí, en el servidor. Solo responde a un usuario
// administrador y activo.
// Publicar: Supabase → Edge Functions → Deploy a new function → Via Editor,
// nombre «merla-usuarios», pegar este archivo → Deploy. (Ver la guía.)
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las pone Supabase sola.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const DOMINIO = Deno.env.get('MERLA_DOMINIO_USUARIOS') ?? 'usuarios.merla-studio.app';
const USUARIO = /^[A-Za-z0-9._-]{3,30}$/;
const SALUDOS = ['Hola', 'Bienvenida', 'Bienvenido'];
// admin: todo + usuarios · miembro: registra y edita · visor: solo ve, sin información financiera
const ROLES = ['admin', 'miembro', 'visor'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'content-type': 'application/json' } });

class Rechazo extends Error {}
function exigir(cond: unknown, msg: string): asserts cond { if (!cond) throw new Rechazo(msg); }
const validarClave = (c: unknown) => {
  exigir(typeof c === 'string' && c.length >= 8, 'La contraseña debe tener al menos 8 caracteres.');
  exigir((c as string).length <= 72, 'La contraseña es demasiado larga (máximo 72 caracteres).');
  return c as string;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return responder({ error: 'Método no permitido.' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // ¿Quién llama? Debe ser un administrador activo
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: sesion, error: eSesion } = await admin.auth.getUser(token);
  if (eSesion || !sesion?.user) return responder({ error: 'Tu sesión no es válida. Vuelve a entrar.' }, 401);
  const { data: yo } = await admin.from('merla_usuarios').select('id, rol, activo').eq('id', sesion.user.id).maybeSingle();
  if (!yo?.activo || yo.rol !== 'admin') return responder({ error: 'Solo un administrador puede gestionar usuarios.' }, 403);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return responder({ error: 'Solicitud no válida.' }, 400); }

  try {
    switch (b.accion) {
      case 'crear': {
        const usuario = String(b.usuario ?? '').trim();
        exigir(USUARIO.test(usuario), 'El usuario debe tener de 3 a 30 caracteres: letras, números, punto, guion o guion bajo (sin espacios ni acentos).');
        const clave = validarClave(b.clave);
        const nombre = String(b.nombre ?? '').trim().slice(0, 40) || usuario;
        const saludo = SALUDOS.includes(String(b.saludo)) ? String(b.saludo) : 'Hola';
        const rol = ROLES.includes(String(b.rol)) ? String(b.rol) : 'miembro';

        const { data: creado, error } = await admin.auth.admin.createUser({
          email: `${usuario.toLowerCase()}@${DOMINIO}`, password: clave, email_confirm: true,
          user_metadata: { usuario, nombre },
        });
        if (error) {
          exigir(!/already|registered|exists/i.test(error.message), `El usuario «${usuario}» ya existe.`);
          throw new Rechazo(`No se pudo crear el usuario: ${error.message}`);
        }
        const { error: ePerfil } = await admin.from('merla_usuarios').insert({ id: creado.user.id, usuario, nombre, saludo, rol });
        if (ePerfil) { await admin.auth.admin.deleteUser(creado.user.id); throw new Rechazo(`No se pudo guardar el perfil: ${ePerfil.message}`); }
        return responder({ ok: true, id: creado.user.id });
      }

      case 'clave': {
        const id = String(b.id ?? '');
        const clave = validarClave(b.clave);
        const { error } = await admin.auth.admin.updateUserById(id, { password: clave });
        if (error) throw new Rechazo(`No se pudo cambiar la contraseña: ${error.message}`);
        return responder({ ok: true });
      }

      case 'editar': {
        const id = String(b.id ?? '');
        const { data: actual } = await admin.from('merla_usuarios').select('id, rol, activo').eq('id', id).maybeSingle();
        exigir(actual, 'Ese usuario no existe.');
        const cambios: Record<string, unknown> = {};
        if (typeof b.nombre === 'string') { exigir(b.nombre.trim(), 'El nombre no puede quedar vacío.'); cambios.nombre = b.nombre.trim().slice(0, 40); }
        if (typeof b.saludo === 'string' && SALUDOS.includes(b.saludo)) cambios.saludo = b.saludo;
        if (ROLES.includes(String(b.rol))) cambios.rol = b.rol;
        if (typeof b.activo === 'boolean') cambios.activo = b.activo;

        // Nunca quedarse sin un administrador activo
        const pierdeAdmin = actual.rol === 'admin' && actual.activo && ((cambios.rol !== undefined && cambios.rol !== 'admin') || cambios.activo === false);
        if (pierdeAdmin) {
          exigir(id !== yo.id, 'No puedes quitarte a ti mismo el rol de administrador ni desactivar tu propia cuenta.');
          const { count } = await admin.from('merla_usuarios').select('id', { count: 'exact', head: true }).eq('rol', 'admin').eq('activo', true);
          exigir((count ?? 0) > 1, 'Debe quedar al menos un administrador activo.');
        }

        const { error } = await admin.from('merla_usuarios').update(cambios).eq('id', id);
        if (error) throw new Rechazo(`No se pudo guardar: ${error.message}`);
        // Una cuenta desactivada no puede volver a iniciar sesión
        if (typeof cambios.activo === 'boolean') {
          const { error: eBan } = await admin.auth.admin.updateUserById(id, { ban_duration: cambios.activo ? 'none' : '876000h' });
          if (eBan) throw new Rechazo(`Se guardó el cambio, pero no se pudo ${cambios.activo ? 'reactivar' : 'bloquear'} el inicio de sesión: ${eBan.message}`);
        }
        return responder({ ok: true });
      }

      default:
        return responder({ error: 'Acción no reconocida.' }, 400);
    }
  } catch (e) {
    if (e instanceof Rechazo) return responder({ error: e.message }, 400);
    console.error(e);
    return responder({ error: 'Error inesperado en el servidor.' }, 500);
  }
});
