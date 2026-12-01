/* Exportación, textos para WhatsApp e impresión */
import { totalesFactura, totalPedido, fmtUSD, fmtFecha, fmtCant, r2 } from './calc.js';

export function csv(filas, columnas) {
  const q = (v) => { if (v == null) return ''; const s = String(v); return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '﻿' + [columnas.map((c) => q(c[0])).join(','), ...filas.map((f) => columnas.map((c) => q(typeof c[1] === 'function' ? c[1](f) : f[c[1]])).join(','))].join('\r\n');
}

/** Descarga un archivo. Devuelve false si el navegador lo bloquea (p. ej. dentro de una vista previa). */
export function descargar(nombre, contenido, tipo = 'text/plain;charset=utf-8') {
  try {
    const blob = contenido instanceof Blob ? contenido : new Blob([contenido], { type: tipo });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    return true;
  } catch { return false; }
}

export const soloDigitos = (t) => String(t || '').replace(/\D/g, '');
/** Enlace de WhatsApp. Si el teléfono tiene 10 dígitos (PR/EE. UU.), se antepone el 1. */
export function enlaceWhatsApp(texto, telefono) {
  let d = soloDigitos(telefono); if (d.length === 10) d = '1' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}
export async function compartirNativo(titulo, texto) {
  if (!navigator.share) return false;
  try { await navigator.share({ title: titulo, text: texto }); return true; } catch (e) { return e?.name === 'AbortError'; }
}
export async function copiar(texto) { try { await navigator.clipboard.writeText(texto); return true; } catch { return false; } }

export function textoFactura(f, ajustes) {
  const t = totalesFactura(f);
  const lineas = (f.items || []).map((it) => `• ${it.cantidad} × ${it.descripcion} — ${fmtUSD(Number(it.cantidad) * Number(it.precio))}`);
  return [
    `*${ajustes.negocio || 'Maison Merla'}* · Factura ${f.numero}`,
    `Fecha: ${fmtFecha(f.fecha, { day: 'numeric', month: 'long', year: 'numeric' })}`,
    f.clienteNombre ? `Cliente: ${f.clienteNombre}` : null,
    '', ...lineas, '',
    `Subtotal: ${fmtUSD(t.subtotal)}`,
    t.descuento ? `Descuento: −${fmtUSD(t.descuento)}` : null,
    t.impuesto ? `${f.impuestoNombre || ajustes.impuestoNombre || 'Impuesto'} (${f.impuesto} %): ${fmtUSD(t.impuesto)}` : null,
    `*Total: ${fmtUSD(t.total)}*`,
    f.estado === 'Pagada' ? 'Estado: pagada ✓' : null,
    f.notas ? `\n${f.notas}` : null,
    [ajustes.telefono, ajustes.instagram && `@${String(ajustes.instagram).replace('@', '')}`].filter(Boolean).join(' · ') || null,
    `\nGracias por elegir ${ajustes.negocio || 'Maison Merla'}${ajustes.lema ? ` · ${ajustes.lema}` : ''}.`,
  ].filter((x) => x != null).join('\n');
}

export function textoPedido(p, cliente, ajustes) {
  const lineas = (p.items || []).map((it) => `• ${it.cantidad} × ${it.nombre}${it.contenido?.length ? ` (${it.contenido.map((c) => `${c.cantidad} ${c.nombre}`).join(', ')})` : ''} — ${fmtUSD(Number(it.cantidad) * Number(it.precio))}`);
  return [
    `*${ajustes.negocio || 'Maison Merla'}* · Pedido ${p.numero}`,
    cliente ? `Hola, ${cliente.nombre.split(' ')[0]}:` : null,
    `Entrega: ${fmtFecha(p.fecha, { weekday: 'long', day: 'numeric', month: 'long' })}${p.hora ? ` · ${p.hora}` : ''}`,
    '', ...lineas,
    Number(p.descuento) ? `Descuento: −${fmtUSD(p.descuento)}` : null,
    `*Total: ${fmtUSD(totalPedido(p))}*`,
    `Estado: ${p.estado}`,
    p.notas ? `Notas: ${p.notas}` : null,
  ].filter((x) => x != null).join('\n');
}

export function textoReporte(rep, ajustes) {
  return [
    `*${ajustes.negocio || 'Maison Merla'}* · Reporte de ventas`,
    `${fmtFecha(rep.desde, { day: 'numeric', month: 'short' })} – ${fmtFecha(rep.hasta, { day: 'numeric', month: 'short', year: 'numeric' })}`,
    '',
    `Ventas: ${fmtUSD(rep.ventas)} (${rep.pedidos} pedidos)`,
    `Costo de producción: ${fmtUSD(rep.costo)}`,
    `Ganancia bruta: ${fmtUSD(rep.ganancia)}`,
    `Compras de insumos: ${fmtUSD(rep.compras)}`,
    '', '*Más vendidos*',
    ...rep.top.slice(0, 5).map((t) => `• ${t.nombre}: ${t.cantidad} u`),
  ].join('\n');
}
export { r2, fmtCant };
