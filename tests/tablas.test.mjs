// Prueba del esquema de Supabase (supabase/esquema.sql + tablas.sql) en un PostgreSQL local (PGlite).
// Guarda todos los datos de ejemplo de la app, los vuelve a cargar y compara campo por campo;
// prueba también la seguridad, la migración desde la versión anterior y las transacciones.
// Uso: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const { datosEjemplo, estadoVacio, COLECCIONES_LISTA } = await import(pathToFileURL(`${RAIZ}/src/data/seed.js`).href);
const leer = (f) => readFileSync(`${RAIZ}/supabase/${f}`, 'utf8');
const res = []; const ok = (m, c, x = '') => res.push(`${c ? 'OK   ' : 'FALLO'} ${m}${x !== '' ? ` · ${x}` : ''}`);

const STUBS = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;
do $$ begin create publication supabase_realtime; exception when others then null; end $$;`;

const db = new PGlite();
await db.exec(STUBS);
const ADMIN = '11111111-1111-1111-1111-111111111111', INTRUSO = '22222222-2222-2222-2222-222222222222';

// Base de datos "antigua": esquema.sql de la versión anterior con datos en merla_registros (para probar la migración)
await db.exec(leer('esquema.sql'));
await db.exec(`insert into auth.users values ('${ADMIN}', 'lcoronado@x'), ('${INTRUSO}', 'nadie@x');
  insert into merla_usuarios (id, usuario, nombre, rol) values ('${ADMIN}', 'LCoronado', 'Linda', 'admin');`);
const demo = datosEjemplo();
await db.exec(`create table merla_registros (coleccion text, id text, datos jsonb, actualizado timestamptz default now(), actualizado_por text, primary key (coleccion, id));`);
const viejos = [...demo.tareas.slice(0, 2).map((t) => ['tareas', t]), ...demo.ingredientes.slice(0, 3).map((t) => ['ingredientes', t])];
for (const [c, d] of viejos) await db.query('insert into merla_registros (coleccion, id, datos) values ($1, $2, $3::jsonb)', [c, d.id, JSON.stringify(d)]);
await db.query(`insert into merla_registros (coleccion, id, datos) values ('_doc', 'ajustes', $1::jsonb)`, [JSON.stringify({ ...estadoVacio().ajustes, negocio: 'Migrado SA' })]);

// 1) Crear las tablas (incluye la migración) y volver a ejecutar: debe ser repetible
try { await db.exec(leer('tablas.sql')); ok('tablas.sql se ejecuta', true); } catch (e) { ok('tablas.sql se ejecuta', false, e.message); console.log(res.join('\n')); process.exit(1); }
try { await db.exec(leer('esquema.sql')); await db.exec(leer('tablas.sql')); ok('esquema.sql + tablas.sql se pueden volver a ejecutar', true); } catch (e) { ok('se pueden volver a ejecutar', false, e.message); }

const como = (uid) => db.exec(`select set_config('request.jwt.claim.sub', '${uid}', false)`);
const cargar = async () => (await db.query('select merla_cargar() as d')).rows[0].d;
const guardar = (cambios, origen = 'prueba') => db.query('select merla_guardar($1::jsonb, $2)', [JSON.stringify(cambios), origen]);

await como(ADMIN);
let s = await cargar();
ok('migración: 3 ingredientes y 2 tareas de la tabla antigua', s.ingredientes.length === 3 && s.tareas.length === 2, `${s.ingredientes.length}/${s.tareas.length}`);
ok('migración: ajustes migrados', s.ajustes?.negocio === 'Migrado SA');
const antigua = (await db.query(`select to_regclass('public.merla_registros') as a, to_regclass('public.merla_registros_antiguo') as b`)).rows[0];
ok('migración: tabla antigua conservada como merla_registros_antiguo', !antigua.a && !!antigua.b);

// 2) Seguridad
await como(INTRUSO);
try { await cargar(); ok('usuario sin perfil no puede leer', false); } catch (e) { ok('usuario sin perfil no puede leer', /no tiene acceso/.test(e.message)); }
try { await guardar({ upserts: [{ coleccion: 'tareas', datos: { id: 'x', texto: 'hack' } }] }); ok('usuario sin perfil no puede guardar', false); } catch (e) { ok('usuario sin perfil no puede guardar', /no tiene acceso/.test(e.message)); }
await como(ADMIN);

// 3) Guardar TODOS los datos de ejemplo (en orden inverso a propósito: la función ordena por dependencias)
const upserts = COLECCIONES_LISTA.slice().reverse().flatMap((c) => demo[c].map((d) => ({ coleccion: c, datos: d })));
const vacio = estadoVacio();
const t0 = Date.now();
await guardar({ upserts, docs: ['ajustes', 'proyeccion', 'simulador'].map((k) => ({ clave: k, datos: vacio[k] })) });
ok(`guardar ${upserts.length} registros de ejemplo en una llamada`, true, `${Date.now() - t0} ms`);
s = await cargar();

// Comparación campo por campo: '' ≡ null, números como números
const igual = (a, b) => {
  if ((a === '' || a == null) && (b === '' || b == null)) return true;
  if (typeof a === 'number' || typeof b === 'number') return Number(a) === Number(b);
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => igual(x, b[i]));
  if (a && typeof a === 'object') return b && typeof b === 'object' && Object.keys(a).every((k) => igual(a[k], b[k]));
  return a === b;
};
const diferencias = [];
for (const c of COLECCIONES_LISTA) {
  const porId = new Map(s[c].map((x) => [x.id, x]));
  for (const orig of demo[c]) {
    const vuelto = porId.get(orig.id);
    if (!vuelto) { diferencias.push(`${c}/${orig.id}: no volvió`); continue; }
    for (const k of Object.keys(orig)) if (!igual(orig[k], vuelto[k])) diferencias.push(`${c}/${orig.id}.${k}: ${JSON.stringify(orig[k]).slice(0, 80)} ≠ ${JSON.stringify(vuelto[k]).slice(0, 80)}`);
  }
  ok(`${c}: ${demo[c].length} registros vuelven completos`, demo[c].every((o) => porId.has(o.id)) && !diferencias.some((d) => d.startsWith(`${c}/`)));
}
if (diferencias.length) console.log('DIFERENCIAS:\n' + diferencias.slice(0, 25).join('\n'));
ok('documentos (ajustes, proyección, simulador)', igual(vacio.proyeccion, s.proyeccion) && igual(vacio.simulador, s.simulador) && s.ajustes.negocio === 'Maison Merla');

// Reglas de la app que dependen del formato
const caja = s.pedidos.flatMap((p) => p.items).find((it) => it.tipo === 'caja');
ok('ítem de caja conserva su contenido', Array.isArray(caja.contenido) && caja.contenido.length > 0);
ok('recetas: tarifaHora vacía vuelve como "" (usa la de Ajustes)', s.recetas.every((r) => r.tarifaHora === ''));
ok('orden original de los registros conservado', s.ingredientes.map((i) => i.id).join() === demo.ingredientes.map((i) => i.id).filter((id) => s.ingredientes.some((x) => x.id === id)).join());
ok('orden de los pasos de receta conservado', s.recetas[0].pasos.map((p) => p.texto).join('|') === demo.recetas[0].pasos.map((p) => p.texto).join('|'));
const filas = (await db.query(`select (select count(*) from receta_ingredientes) ri, (select count(*) from pedido_items) pi, (select count(*) from pedido_item_contenido) pc, (select count(*) from factura_lineas) fl, (select count(*) from compra_lineas) cl`)).rows[0];
ok('líneas en tablas hijas', filas.ri > 0 && filas.pi > 0 && filas.pc > 0 && filas.fl > 0 && filas.cl > 0, JSON.stringify(filas));

// 4) Editar: cambiar líneas de una receta y un pedido suelto; volver a guardar
const r0 = structuredClone(s.recetas[0]);
r0.ingredientes = r0.ingredientes.slice(1); r0.precio = 9.75; r0.tarifaHora = 15; r0.campoNuevo = { a: 1 };
const pedSuelto = { id: 'ped_suelto', numero: '#2000', clienteId: s.clientes[0].id, fecha: '2026-12-24', hora: '09:30', estado: 'Pendiente', descuento: 0, notas: '', pagado: false,
  items: [{ id: 'it1', tipo: 'suelto', recetaId: r0.id, nombre: r0.nombre, cantidad: 3, precio: 6.5 }] };
await guardar({ upserts: [{ coleccion: 'recetas', datos: r0 }, { coleccion: 'pedidos', datos: pedSuelto }] });
s = await cargar();
const r1 = s.recetas.find((r) => r.id === r0.id);
ok('editar receta: líneas reemplazadas, precio y tarifa', r1.ingredientes.length === r0.ingredientes.length && r1.precio === 9.75 && r1.tarifaHora === 15);
ok('campo nuevo sin columna se conserva (extra)', r1.campoNuevo?.a === 1);
const p1 = s.pedidos.find((p) => p.id === 'ped_suelto');
ok('pedido suelto: sin «contenido» (la app usa la receta)', p1 && !('contenido' in p1.items[0]) && p1.hora === '09:30' && p1.fecha === '2026-12-24');

// 5) Borrar un ingrediente usado en recetas: las referencias quedan vacías, sin error
const ingUsado = r0.ingredientes[0].ingredienteId;
await guardar({ borrar: [{ coleccion: 'ingredientes', id: ingUsado }] });
s = await cargar();
ok('borrar ingrediente usado: desaparece y la receta queda con la línea vacía', !s.ingredientes.some((i) => i.id === ingUsado) && s.recetas.find((r) => r.id === r0.id).ingredientes.some((l) => l.ingredienteId === ''));
// Referencia a algo que no existe → se guarda vacía
await guardar({ upserts: [{ coleccion: 'cajas', datos: { id: 'caja_x', nombre: 'Caja X', porciones: 2, precioExtra: 0, empaqueId: 'no_existe' } }] });
s = await cargar();
ok('referencia inexistente se guarda vacía', s.cajas.find((c) => c.id === 'caja_x').empaqueId === '');

// 6) Borrar pedido: se van sus ítems y contenido
const pedBorrar = demo.pedidos[0].id;
await guardar({ borrar: [{ coleccion: 'pedidos', id: pedBorrar }] });
const huerfanos = (await db.query(`select count(*) n from pedido_items where pedido_id = $1`, [pedBorrar])).rows[0].n;
ok('borrar pedido borra sus ítems', Number(huerfanos) === 0);

// 7) Datos inválidos: todo o nada
const antes = (await cargar()).tareas.length;
try { await guardar({ upserts: [{ coleccion: 'tareas', datos: { id: 't_ok', texto: 'válida' } }, { coleccion: 'pedidos', datos: { ...pedSuelto, id: 'ped_mal', estado: 'Inventado' } }] }); ok('estado inválido rechazado', false); }
catch (e) { ok('estado inválido rechazado', /check|viola/i.test(e.message)); }
ok('…y no se guardó nada de ese lote (transacción)', (await cargar()).tareas.length === antes);

// 8) Aviso en tiempo real
const cambios = (await db.query(`select origen from merla_cambios order by id desc limit 1`)).rows[0];
ok('cada guardado deja aviso en merla_cambios con su origen', cambios?.origen === 'prueba');

// 9) Rol «visor»: solo ve, y sin información financiera
const VISOR = '33333333-3333-3333-3333-333333333333';
await db.exec(`insert into auth.users values ('${VISOR}', 'chef@x');
  insert into merla_usuarios (id, usuario, nombre, rol) values ('${VISOR}', 'ChefPrueba', 'Chef', 'visor');`);
ok('rol visor admitido', true);
try { await db.exec(`insert into merla_usuarios (id, usuario, nombre, rol) values ('${INTRUSO}', 'Otro', 'Otro', 'jefe')`); ok('rol desconocido rechazado', false); }
catch (e) { ok('rol desconocido rechazado', /check|viola/i.test(e.message)); }
await como(VISOR);
const v = await cargar();
ok('visor: sin compras, facturas, equipos ni comparativas de insumos', ['compras', 'facturas', 'equipos', 'insumos'].every((k) => Array.isArray(v[k]) && v[k].length === 0));
ok('visor: ve ingredientes, recetas, producción, colecciones y pedidos', ['ingredientes', 'recetas', 'lab', 'producciones', 'colecciones', 'cajas', 'pedidos', 'clientes', 'tareas'].every((k) => v[k].length > 0));
ok('visor: sin costos, precios, descuentos ni pagos',
  v.ingredientes.every((i) => !('costo' in i)) && v.recetas.every((r) => !('precio' in r) && !('tarifaHora' in r) && !('empaqueExtra' in r))
  && v.producciones.every((p) => !('costo' in p) && !('costoIngredientes' in p)) && v.cajas.every((c) => !('precioExtra' in c))
  && v.pedidos.every((p) => !('descuento' in p) && !('pagado' in p) && p.items.every((it) => !('precio' in it))));
ok('visor: conserva cantidades, pasos y contenido de las cajas', v.ingredientes.every((i) => 'stock' in i) && v.recetas.every((r) => Array.isArray(r.pasos) && Array.isArray(r.ingredientes))
  && v.recetas.some((r) => r.ingredientes.some((l) => l.cantidad > 0)) && v.pedidos.some((p) => p.items.some((it) => it.contenido?.length)));
ok('visor: sin proyección ni simulador; ajustes sin tarifas ni impuestos', !('proyeccion' in v) && !('simulador' in v) && v.ajustes.negocio === 'Maison Merla'
  && !['tarifaHora', 'margenObjetivo', 'impuesto', 'notasPago'].some((k) => k in v.ajustes));
const antesVisor = (await cargar()).tareas.length;
try { await guardar({ upserts: [{ coleccion: 'tareas', datos: { id: 't_visor', texto: 'no' } }] }); ok('visor no puede guardar', false); }
catch (e) { ok('visor no puede guardar', /solo lectura/.test(e.message), e.message); }
ok('…y no se guardó nada', (await cargar()).tareas.length === antesVisor);
// Lectura directa de las tablas, como haría la API REST con la clave pública
const directo = async (sql) => { await db.exec('set role authenticated'); try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); } };
ok('visor: no lee las tablas completas directamente', (await directo('select id from ingredientes')).length === 0 && (await directo('select id from facturas')).length === 0 && (await directo('select id from compras')).length === 0);
ok('visor: recibe los avisos de cambios (merla_cambios)', (await directo('select id from merla_cambios')).length > 0);
await como(ADMIN);
ok('admin: sí lee las tablas directamente', (await directo('select id from ingredientes')).length > 0 && (await directo('select id from facturas')).length > 0);
const adminCompleto = await cargar();
ok('admin: sigue recibiendo todo (costos y facturas)', adminCompleto.facturas.length > 0 && adminCompleto.ingredientes.every((i) => 'costo' in i));

console.log(res.join('\n'));
const fallos = res.filter((r) => !r.startsWith('OK')).length;
console.log(`TOTAL: ${res.length - fallos}/${res.length} OK`);
process.exit(fallos ? 1 : 0);
