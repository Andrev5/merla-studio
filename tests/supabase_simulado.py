"""Servidor que imita Supabase (Auth, PostgREST con seguridad por filas y la función
merla-usuarios) para probar el inicio de sesión sin un proyecto real. Lo usa tests/e2e_acceso.py.
Las contraseñas de aquí son SOLO de prueba: las reales nunca van en el repositorio.
Uso: python tests/supabase_simulado.py 8799"""
import base64, json, re, sys, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

DOM = 'usuarios.merla-studio.app'
# Contraseñas ficticias, solo para la prueba
CLAVES_PRUEBA = {'LCoronado': 'Prueba-LC-2026', 'AGiron': 'Prueba-AG-2026'}
AUTH = {}      # email -> {id, password, banned}
PERFILES = []  # filas de merla_usuarios
REG = {}       # coleccion -> {id: datos} (en orden de creación), como devuelve merla_cargar()
DOCS = {}      # ajustes, proyeccion, simulador, meta
CAMBIOS = []   # avisos de merla_cambios
COLECCIONES = ['ingredientes', 'clientes', 'colecciones', 'insumos', 'equipos', 'recetas', 'cajas', 'compras', 'lab', 'producciones', 'pedidos', 'facturas', 'tareas']
TOKENS = {}    # token -> id

def nuevo_auth(email, pw):
    uid = str(uuid.uuid4()); AUTH[email] = {'id': uid, 'password': pw, 'banned': False}; return uid
for u, n, s in [('LCoronado', 'Linda', 'Bienvenida'), ('AGiron', 'André', 'Bienvenido')]:
    uid = nuevo_auth(f'{u.lower()}@{DOM}', CLAVES_PRUEBA[u])
    PERFILES.append({'id': uid, 'usuario': u, 'nombre': n, 'saludo': s, 'rol': 'admin', 'activo': True, 'creado': time.strftime('%Y-%m-%dT%H:%M:%S') + f'.{len(PERFILES)}Z'})

def b64(o): return base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
def email_de(uid): return next(e for e, a in AUTH.items() if a['id'] == uid)
def user_obj(uid): return {'id': uid, 'aud': 'authenticated', 'role': 'authenticated', 'email': email_de(uid), 'email_confirmed_at': '2026-01-01T00:00:00Z', 'app_metadata': {'provider': 'email'}, 'user_metadata': {}, 'created_at': '2026-01-01T00:00:00Z'}
def sesion(uid):
    exp = int(time.time()) + 3600
    tok = b64({'alg': 'HS256', 'typ': 'JWT'}) + '.' + b64({'sub': uid, 'email': email_de(uid), 'exp': exp, 'role': 'authenticated', 'aud': 'authenticated'}) + '.firma'
    TOKENS[tok] = uid
    return {'access_token': tok, 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': exp, 'refresh_token': 'r-' + uid, 'user': user_obj(uid)}
def perfil(uid): return next((p for p in PERFILES if p['id'] == uid), None)
def autorizado(uid): p = perfil(uid); return bool(p and p['activo'])
ROLES = ('admin', 'miembro', 'visor')
def sin(lista, claves): return [{k: v for k, v in x.items() if k not in claves} for x in lista]
def vista_visor(d):
    """Igual que merla_vista_visor() en supabase/tablas.sql: sin información financiera."""
    d = {k: v for k, v in d.items() if k not in ('proyeccion', 'simulador')}
    d.update({'compras': [], 'facturas': [], 'equipos': [], 'insumos': []})
    d['ingredientes'] = sin(d['ingredientes'], {'costo'})
    d['recetas'] = sin(d['recetas'], {'precio', 'tarifaHora', 'empaqueExtra'})
    d['producciones'] = sin(d['producciones'], {'costo', 'costoIngredientes', 'costoEmpaque', 'costoManoObra'})
    d['cajas'] = sin(d['cajas'], {'precioExtra'})
    d['pedidos'] = [{**{k: v for k, v in p.items() if k not in ('descuento', 'pagado')}, 'items': sin(p.get('items') or [], {'precio'})} for p in d['pedidos']]
    if 'ajustes' in d: d['ajustes'] = {k: v for k, v in d['ajustes'].items() if k in ('negocio', 'subtitulo', 'lema', 'logo', 'moneda', 'diasAvisoVence', 'sellos')}
    return d
USUARIO = re.compile(r'^[A-Za-z0-9._-]{3,30}$')

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
        self.send_header('Access-Control-Expose-Headers', '*')
    def out(self, code, body=None):
        self.send_response(code); self.cors()
        if body is not None:
            d = json.dumps(body).encode(); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(d))); self.end_headers(); self.wfile.write(d)
        else:
            self.send_header('Content-Length', '0'); self.end_headers()
    def body(self):
        n = int(self.headers.get('Content-Length') or 0); return json.loads(self.rfile.read(n) or b'null') if n else None
    def uid(self):
        t = (self.headers.get('Authorization') or '').replace('Bearer ', ''); return TOKENS.get(t)
    def do_OPTIONS(self): self.out(200, {})
    def do_GET(self): self.ruta('GET')
    def do_POST(self): self.ruta('POST')
    def do_PUT(self): self.ruta('PUT')
    def do_PATCH(self): self.ruta('PATCH')
    def do_DELETE(self): self.ruta('DELETE')

    def ruta(self, m):
        u = urlparse(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}; p = u.path
        # ---------- Auth ----------
        if p == '/auth/v1/token' and q.get('grant_type') == 'password':
            b = self.body(); a = AUTH.get(b['email'])
            if not a or a['password'] != b['password']: return self.out(400, {'code': 400, 'error_code': 'invalid_credentials', 'msg': 'Invalid login credentials'})
            if a['banned']: return self.out(400, {'code': 400, 'error_code': 'user_banned', 'msg': 'User is banned'})
            return self.out(200, sesion(a['id']))
        if p == '/auth/v1/token' and q.get('grant_type') == 'refresh_token':
            return self.out(200, sesion(self.body()['refresh_token'][2:]))
        if p == '/auth/v1/user':
            uid = self.uid()
            if not uid: return self.out(401, {'msg': 'invalid JWT'})
            if m == 'PUT':
                b = self.body(); a = AUTH[email_de(uid)]
                if b.get('password') == a['password']: return self.out(422, {'error_code': 'same_password', 'msg': 'New password should be different from the old password.'})
                a['password'] = b['password']
            return self.out(200, user_obj(uid))
        if p == '/auth/v1/logout': return self.out(204)
        # ---------- PostgREST (con seguridad por filas) ----------
        if p == '/rest/v1/merla_usuarios' and m == 'GET':
            uid = self.uid(); filas = [x for x in PERFILES if uid and (x['id'] == uid or autorizado(uid))]
            if 'id' in q: filas = [x for x in filas if x['id'] == q['id'][3:]]
            filas = sorted(filas, key=lambda x: x['creado'])
            if 'vnd.pgrst.object' in (self.headers.get('Accept') or ''):
                return self.out(200, filas[0]) if len(filas) == 1 else self.out(406, {'code': 'PGRST116', 'message': 'no rows'})
            return self.out(200, filas)
        # ---------- Funciones de datos (misma interfaz que supabase/tablas.sql) ----------
        if p in ('/rest/v1/rpc/merla_cargar', '/rest/v1/rpc/merla_guardar') and m == 'POST':
            uid = self.uid()
            if not (uid and autorizado(uid)): return self.out(403, {'code': '42501', 'message': 'Tu usuario no tiene acceso a MERLA Studio.'})
            if p.endswith('merla_cargar'):
                d = {**{c: list(REG.get(c, {}).values()) for c in COLECCIONES}, **DOCS}
                return self.out(200, vista_visor(d) if perfil(uid)['rol'] == 'visor' else d)
            if perfil(uid)['rol'] not in ('admin', 'miembro'): return self.out(403, {'code': '42501', 'message': 'Tu usuario es de solo lectura: no puede guardar cambios.'})
            b = self.body() or {}; cambios = b.get('cambios') or {}
            for u in cambios.get('upserts', []):
                if u['coleccion'] not in COLECCIONES: return self.out(400, {'message': f"Colección desconocida: {u['coleccion']}"})
                REG.setdefault(u['coleccion'], {})[u['datos']['id']] = u['datos']
            for d in cambios.get('borrar', []): REG.get(d['coleccion'], {}).pop(d['id'], None)
            for d in cambios.get('docs', []): DOCS[d['clave']] = d['datos']
            CAMBIOS.append({'origen': b.get('origen'), 'por': uid})
            return self.out(204)
        # ---------- Función merla-usuarios (misma lógica que supabase/functions/merla-usuarios/index.ts) ----------
        if p == '/functions/v1/merla-usuarios' and m == 'POST':
            uid = self.uid()
            if not uid: return self.out(401, {'error': 'Tu sesión no es válida. Vuelve a entrar.'})
            yo = perfil(uid)
            if not yo or not yo['activo'] or yo['rol'] != 'admin': return self.out(403, {'error': 'Solo un administrador puede gestionar usuarios.'})
            b = self.body() or {}; acc = b.get('accion')
            def clave_ok(c): return isinstance(c, str) and 8 <= len(c) <= 72
            if acc == 'crear':
                usuario = str(b.get('usuario', '')).strip()
                if not USUARIO.match(usuario): return self.out(400, {'error': 'El usuario debe tener de 3 a 30 caracteres.'})
                if not clave_ok(b.get('clave')): return self.out(400, {'error': 'La contraseña debe tener al menos 8 caracteres.'})
                email = f'{usuario.lower()}@{DOM}'
                if email in AUTH: return self.out(400, {'error': f'El usuario «{usuario}» ya existe.'})
                nid = nuevo_auth(email, b['clave'])
                PERFILES.append({'id': nid, 'usuario': usuario, 'nombre': (b.get('nombre') or usuario).strip(), 'saludo': b.get('saludo') or 'Hola', 'rol': b.get('rol') if b.get('rol') in ROLES else 'miembro', 'activo': True, 'creado': time.strftime('%Y-%m-%dT%H:%M:%S') + f'.{len(PERFILES)}Z'})
                return self.out(200, {'ok': True, 'id': nid})
            if acc == 'clave':
                if not clave_ok(b.get('clave')): return self.out(400, {'error': 'La contraseña debe tener al menos 8 caracteres.'})
                AUTH[email_de(b['id'])]['password'] = b['clave']; return self.out(200, {'ok': True})
            if acc == 'editar':
                x = perfil(b.get('id'))
                if not x: return self.out(400, {'error': 'Ese usuario no existe.'})
                cambios = {k: b[k] for k in ('nombre', 'saludo', 'rol', 'activo') if k in b}
                if 'rol' in cambios and cambios['rol'] not in ROLES: del cambios['rol']
                if x['rol'] == 'admin' and x['activo'] and (cambios.get('rol', 'admin') != 'admin' or cambios.get('activo') is False):
                    if x['id'] == yo['id']: return self.out(400, {'error': 'No puedes quitarte a ti mismo el rol de administrador ni desactivar tu propia cuenta.'})
                    if sum(1 for y in PERFILES if y['rol'] == 'admin' and y['activo']) <= 1: return self.out(400, {'error': 'Debe quedar al menos un administrador activo.'})
                x.update(cambios)
                if 'activo' in cambios: AUTH[email_de(x['id'])]['banned'] = not cambios['activo']
                return self.out(200, {'ok': True})
            return self.out(400, {'error': 'Acción no reconocida.'})
        self.out(404, {'message': f'no simulado: {m} {p}'})

if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8799), H).serve_forever()
