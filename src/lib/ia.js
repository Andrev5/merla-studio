/* =========================================================
   Lectura de facturas con IA (visión) — opcional
   ---------------------------------------------------------
   La clave se guarda SOLO en este dispositivo (localStorage
   'merla-ia'): no viaja en los respaldos ni se sube a Supabase.
   La llamada va directa del teléfono al proveedor elegido.
   ========================================================= */
import { emparejar } from './recibo.js';

const CLAVE = 'merla-ia';
export const PROVEEDORES = {
  ninguno: { nombre: 'Sin IA (solo lector gratuito)', modelo: '' },
  gemini: { nombre: 'Google Gemini', modelo: 'gemini-3.6-flash', ayuda: 'Crea la clave en aistudio.google.com → Get API key.' },
  claude: { nombre: 'Anthropic Claude', modelo: 'claude-haiku-5-5', ayuda: 'Crea la clave en console.anthropic.com → API Keys.' },
};
export function leerConfigIA() {
  try { return { proveedor: 'ninguno', apiKey: '', modelo: '', ocrLocal: true, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }; } catch { return { proveedor: 'ninguno', apiKey: '', modelo: '', ocrLocal: true }; }
}
export function guardarConfigIA(c) { try { localStorage.setItem(CLAVE, JSON.stringify(c)); } catch { /* sin almacenamiento */ } }
export const iaActiva = (c = leerConfigIA()) => c.proveedor !== 'ninguno' && !!c.apiKey;

const UNID = ['g', 'kg', 'ml', 'l', 'oz', 'lb', 'fl oz', 'u', 'docena'];
function prompt(ingredientes) {
  return `Eres un asistente que lee facturas y recibos de compra de una pastelería en Puerto Rico.
Devuelve SOLO un JSON válido, sin texto adicional, con esta forma:
{"comercio":"", "fecha":"AAAA-MM-DD", "numero":"", "total":0, "lineas":[{"descripcion":"", "ingrediente":"", "cantidad":0, "unidad":"", "precio":0}]}
Reglas:
- "lineas": cada producto comprado. Excluye subtotales, impuestos, descuentos, propinas, métodos de pago y cambio.
- "precio": importe total pagado por esa línea (número, sin símbolo).
- "cantidad" y "unidad": cantidad total comprada (peso, volumen o unidades). Si el producto indica el tamaño (p. ej. "8.8 OZ", "500G", "1 LB") multiplícalo por el número de paquetes. Unidades permitidas: ${UNID.join(', ')}. Si no se puede saber, usa cantidad 1 y unidad "u".
- "ingrediente": si el producto corresponde a uno de estos ingredientes del inventario, escribe su nombre EXACTO; si no, deja "".
Inventario: ${ingredientes.map((i) => i.nombre).join(' | ') || '(vacío)'}
- "fecha": formato AAAA-MM-DD; si no aparece, "".`;
}
const aBase64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(new Error('No se pudo leer el archivo.')); r.readAsDataURL(blob); });

/** Reduce una foto a JPEG (máx. 1600 px) para abaratar y acelerar la lectura. */
export function comprimirFoto(file, max = 1600) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo preparar la foto.'))), 'image/jpeg', 0.85); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo abrir la imagen.')); };
    img.src = url;
  });
}

function extraerJSON(texto) {
  const i = texto.indexOf('{'); const j = texto.lastIndexOf('}');
  if (i < 0 || j < i) throw new Error('La IA no devolvió datos legibles.');
  return JSON.parse(texto.slice(i, j + 1));
}

export async function leerReciboIA(file, ingredientes, config = leerConfigIA()) {
  if (!iaActiva(config)) throw new Error('Configura la lectura con IA en Ajustes.');
  const esPDF = file.type === 'application/pdf';
  if (esPDF && file.size > 10 * 1024 * 1024) throw new Error('El PDF supera 10 MB.');
  const blob = esPDF ? file : await comprimirFoto(file);
  const mime = esPDF ? 'application/pdf' : 'image/jpeg';
  const data = await aBase64(blob);
  const modelo = config.modelo || PROVEEDORES[config.proveedor].modelo;
  let texto;
  if (config.proveedor === 'claude') {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': config.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: modelo, max_tokens: 3000, messages: [{ role: 'user', content: [{ type: esPDF ? 'document' : 'image', source: { type: 'base64', media_type: mime, data } }, { type: 'text', text: prompt(ingredientes) }] }] }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Claude: ${j?.error?.message || r.status}`);
    texto = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  } else if (config.proveedor === 'gemini') {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': config.apiKey },
      body: JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: mime, data } }, { text: prompt(ingredientes) }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Gemini: ${j?.error?.message || r.status}`);
    texto = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  } else throw new Error('Proveedor no reconocido.');
  return normalizarRespuestaIA(extraerJSON(texto), ingredientes, texto);
}

/** Convierte la respuesta de la IA al mismo formato que el lector gratuito. */
export function normalizarRespuestaIA(d, ingredientes, crudo = '') {
  const num = (v) => { const t = String(v ?? '').replace(/[^\d.-]/g, ''); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : null; };
  const noProducto = /^(sub ?total|total|ivu|iva|tax|impuesto|cambio|efectivo|tarjeta|descuento)\b/i;
  const unidad = (u) => { const x = String(u || '').toLowerCase().replace('.', '').trim(); const mapa = { lt: 'l', litro: 'l', litros: 'l', lts: 'l', kgs: 'kg', gr: 'g', grs: 'g', lbs: 'lb', unidades: 'u', unidad: 'u', un: 'u', und: 'u', floz: 'fl oz' }; return UNID.includes(x) ? x : mapa[x] || ''; };
  const lineas = (Array.isArray(d.lineas) ? d.lineas : []).map((l) => {
    const exacto = ingredientes.find((i) => i.nombre.toLowerCase() === String(l.ingrediente || '').toLowerCase());
    const m = exacto ? { id: exacto.id, score: 1 } : emparejar(l.descripcion || l.ingrediente || '', ingredientes);
    return { descripcion: String(l.descripcion || l.ingrediente || '').slice(0, 80), cantidad: num(l.cantidad) ?? '', unidad: unidad(l.unidad), total: num(l.precio) ?? '', ingredienteId: m?.id || '', confianza: m?.score || 0 };
  }).filter((l) => l.descripcion && !noProducto.test(l.descripcion.trim()) && l.total !== '' && l.total >= 0);
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(d.fecha || '') ? d.fecha : '';
  return { proveedor: String(d.comercio || '').slice(0, 60), fecha, numero: String(d.numero || '').slice(0, 30), total: num(d.total), lineas, texto: crudo };
}
