/* =========================================================
   Lectura de facturas/recibos
   1) ocrImagen(): reconoce el texto de la foto EN EL DISPOSITIVO
      (Tesseract, español + inglés, archivos alojados en /ocr).
   2) interpretarRecibo(): convierte ese texto en un borrador de
      compra (proveedor, fecha, número, líneas, total) y asocia
      cada línea con tu inventario por nombre o alias aprendido.
   El resultado SIEMPRE es un borrador revisable.
   ========================================================= */

export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const IGNORAR = /\b(sub ?total|total|ivu|iva|tax|impuesto|cambio|efectivo|tarjeta|visa|master|amex|ath|debito|credito|gracias|cajero|cajera|caja|hora|telefono|tel|direccion|ahorro|descuento|balance|pago|vuelto|items?|articulos|art)\b/;
const UNIDAD = { kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', g: 'g', gr: 'g', grs: 'g', gramos: 'g', lb: 'lb', lbs: 'lb', libra: 'lb', libras: 'lb', oz: 'oz', onz: 'oz', ml: 'ml', l: 'l', lt: 'l', lts: 'l', litro: 'l', litros: 'l', u: 'u', un: 'u', und: 'u', uds: 'u', unid: 'u', pza: 'u', pz: 'u', pk: 'u', ct: 'u', doz: 'docena', docena: 'docena', 'fl oz': 'fl oz', floz: 'fl oz' };

/** Convierte "1,234.50", "1.234,50", "12,90" o "$12.90" en número. */
export function numero(t) {
  let s = String(t).replace(/[^\d.,-]/g, '');
  if (!s) return null;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c > p) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
  const n = Number(s); return Number.isFinite(n) ? n : null;
}
const PRECIO_FINAL = /(-?\$?\s?\d{1,5}(?:[.,]\d{3})*[.,]\d{2})\s*[a-zA-Z*]{0,2}\s*$/;

export function interpretarRecibo(texto, ingredientes = []) {
  const lineasTxt = String(texto || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out = { proveedor: '', fecha: '', numero: '', total: null, lineas: [], texto };
  // Proveedor: primera línea con letras que no sea dato fiscal
  out.proveedor = (lineasTxt.find((l) => /[a-záéíóúñ]{3,}/i.test(l) && !PRECIO_FINAL.test(l) && !IGNORAR.test(normalizar(l))) || '').replace(/[^\p{L}\d &.'-]/gu, '').trim().slice(0, 60);
  for (const l of lineasTxt) {
    const n = normalizar(l);
    if (!out.fecha) {
      const m = l.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
      if (m) {
        let [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])]; if (y < 100) y += 2000;
        let mes = a, dia = b; if (a > 12) { dia = a; mes = b; } // PR/EE. UU.: mm/dd salvo que el primero sea > 12
        if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) out.fecha = `${y}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
      }
    }
    if (!out.numero) for (const m of l.matchAll(/\b(?:factura|fact|invoice|ticket|recibo|trans(?:accion)?|no|n[°º])\b\.?\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{2,})/gi)) if (/\d/.test(m[1])) { out.numero = m[1]; break; }
    if (/\btotal\b/.test(n) && !/sub ?total/.test(n)) { const m = l.match(PRECIO_FINAL); if (m) out.total = numero(m[1]); continue; }
    if (IGNORAR.test(n)) continue;
    const mp = l.match(PRECIO_FINAL); if (!mp) continue;
    const total = numero(mp[1]); if (total == null || total <= 0) continue;
    let desc = l.slice(0, mp.index).trim();
    let mult = 1; const mx = desc.match(/^(\d{1,3})\s*[x×@*]\s*/i); if (mx) { mult = Number(mx[1]); desc = desc.slice(mx[0].length); }
    let cantidad = '', unidad = '';
    const mu = desc.match(/(\d+(?:[.,]\d+)?)\s*(fl ?oz|kgs?|kilos?|grs?|gramos|g|lbs?|libras?|oz|onz|ml|lts?|litros?|l|und|uds|unid|un|pza|pz|pk|ct|doz|docena|u)\b\.?/i);
    if (mu) { cantidad = numero(mu[1]) * mult; unidad = UNIDAD[mu[2].toLowerCase().replace(' ', '')] || UNIDAD[mu[2].toLowerCase()] || ''; desc = (desc.slice(0, mu.index) + desc.slice(mu.index + mu[0].length)).trim(); }
    else if (mult > 1) { cantidad = mult; unidad = 'u'; }
    desc = desc.replace(/^[\d\s.-]{4,}/, '').replace(/[|_*]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (desc.replace(/[^a-záéíóúñ]/gi, '').length < 2) continue;
    const m = emparejar(desc, ingredientes);
    out.lineas.push({ descripcion: desc, cantidad, unidad, total, ingredienteId: m?.id || '', confianza: m?.score || 0 });
  }
  return out;
}

/** Busca el ingrediente más parecido por nombre y alias aprendidos. */
export function emparejar(descripcion, ingredientes) {
  const d = normalizar(descripcion); if (!d) return null;
  const tok = (s) => new Set(normalizar(s).split(' ').filter((w) => w.length > 2).map((w) => w.replace(/(es|s)$/, '')));
  const td = tok(d); let mejor = null;
  for (const ing of ingredientes) {
    const nombres = [ing.nombre, ...(ing.alias || [])];
    for (const nombre of nombres) {
      const nn = normalizar(nombre); if (!nn) continue;
      let score;
      if (nn === d || (ing.alias || []).some((a) => normalizar(a) === d)) score = 1;
      else if (d.includes(nn) || nn.includes(d)) score = 0.85;
      else { const ti = tok(nn); const inter = [...td].filter((w) => ti.has(w)).length; score = inter ? inter / Math.max(ti.size, Math.min(td.size, 3)) : 0; }
      if (!mejor || score > mejor.score) mejor = { id: ing.id, nombre: ing.nombre, score };
    }
  }
  return mejor && mejor.score >= 0.34 ? mejor : null;
}

/* ---------- OCR en el dispositivo ---------- */
let trabajador = null;
export async function ocrImagen(fuente, onProgreso) {
  const { createWorker } = await import('tesseract.js');
  const base = new URL('./', document.baseURI).href;
  if (!trabajador) {
    trabajador = await createWorker(['spa', 'eng'], 1, {
      workerPath: base + 'ocr/worker.min.js', corePath: base + 'ocr/', langPath: base + 'ocr/lang', gzip: true, workerBlobURL: false,
      logger: (m) => { if (onProgreso && m.status) onProgreso(m.status, m.progress || 0); },
    });
  }
  const { data } = await trabajador.recognize(fuente);
  return data.text || '';
}

/** Mejora la foto (escala de grises + contraste) antes de leerla. */
export function prepararImagen(file, max = 1800) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height); const p = d.data;
      for (let i = 0; i < p.length; i += 4) { const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; const v = Math.max(0, Math.min(255, (g - 128) * 1.35 + 140)); p[i] = p[i + 1] = p[i + 2] = v; }
      x.putImageData(d, 0, 0); URL.revokeObjectURL(url); res(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo abrir la imagen.')); };
    img.src = url;
  });
}

/** Convierte las primeras páginas de un PDF en lienzos (para el lector gratuito y la miniatura). */
export async function pdfALienzos(file, maxPaginas = 3, escala = 2) {
  const [pdfjs, { default: workerSrc }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const lienzos = [];
  for (let n = 1; n <= Math.min(doc.numPages, maxPaginas); n++) {
    const pag = await doc.getPage(n); const vp = pag.getViewport({ scale: escala });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await pag.render({ canvasContext: ctx, canvas: c, viewport: vp }).promise;
    lienzos.push(c);
  }
  return lienzos;
}
/** Texto de un PDF digital (si lo tiene); vacío si es un PDF escaneado. */
export async function textoDePDF(file, maxPaginas = 3) {
  const [pdfjs, { default: workerSrc }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let texto = '';
  for (let n = 1; n <= Math.min(doc.numPages, maxPaginas); n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    // Reagrupa por renglón (coordenada y)
    const filas = new Map();
    for (const it of tc.items) { const y = Math.round(it.transform[5]); const f = filas.get(y) || []; f.push([it.transform[4], it.str]); filas.set(y, f); }
    texto += [...filas.entries()].sort((a, b) => b[0] - a[0]).map(([, f]) => f.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(' ')).join('\n') + '\n';
  }
  return texto.trim();
}
/** Binariza ligeramente un lienzo para el OCR. */
export function contrastarLienzo(c) {
  const x = c.getContext('2d'); const d = x.getImageData(0, 0, c.width, c.height); const p = d.data;
  for (let i = 0; i < p.length; i += 4) { const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; const v = Math.max(0, Math.min(255, (g - 128) * 1.35 + 140)); p[i] = p[i + 1] = p[i + 2] = v; }
  x.putImageData(d, 0, 0); return c;
}
