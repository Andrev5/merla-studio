/* =========================================================
   MERLA Studio — cálculos puros (sin React)
   Unidades base: g (masa), ml (volumen), u (unidades).
   Todas las funciones son puras y están probadas en tests/calc.test.js
   ========================================================= */

export const UNIDADES = {
  g: { dim: 'masa', f: 1, label: 'g' },
  kg: { dim: 'masa', f: 1000, label: 'kg' },
  oz: { dim: 'masa', f: 28.349523125, label: 'oz' },
  lb: { dim: 'masa', f: 453.59237, label: 'lb' },
  ml: { dim: 'vol', f: 1, label: 'ml' },
  l: { dim: 'vol', f: 1000, label: 'l' },
  'fl oz': { dim: 'vol', f: 29.5735295625, label: 'fl oz' },
  taza: { dim: 'vol', f: 236.5882365, label: 'taza' },
  u: { dim: 'cont', f: 1, label: 'u' },
  docena: { dim: 'cont', f: 12, label: 'docena' },
};
export const BASE_DE = { masa: 'g', vol: 'ml', cont: 'u' };
export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const r4 = (n) => Math.round((Number(n) + Number.EPSILON) * 1e4) / 1e4;
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? 0 : Number(v));

/** Unidades compatibles con un ingrediente (misma dimensión; masa↔volumen solo con densidad). */
export function unidadesPara(ing) {
  if (!ing) return Object.keys(UNIDADES);
  const dim = UNIDADES[ing.unidad]?.dim;
  return Object.keys(UNIDADES).filter((u) => {
    const d = UNIDADES[u].dim;
    return d === dim || (ing.densidad > 0 && ((d === 'masa' && dim === 'vol') || (d === 'vol' && dim === 'masa')));
  });
}

/** Convierte una cantidad a la unidad base del ingrediente. Lanza error si no es posible. */
export function aBase(cantidad, unidad, ing) {
  const de = UNIDADES[unidad];
  const a = UNIDADES[ing.unidad];
  if (!de || !a) throw new Error(`Unidad desconocida: ${unidad}`);
  const q = num(cantidad);
  if (de.dim === a.dim) return (q * de.f) / a.f;
  if (ing.densidad > 0 && de.dim !== 'cont' && a.dim !== 'cont') {
    const gramos = de.dim === 'masa' ? q * de.f : q * de.f * ing.densidad;
    return a.dim === 'masa' ? gramos / a.f : gramos / ing.densidad / a.f;
  }
  throw new Error(`No se puede convertir ${unidad} a ${ing.unidad} para «${ing.nombre}»${de.dim !== 'cont' && a.dim !== 'cont' ? ' sin densidad' : ''}.`);
}

export function convertirSeguro(cantidad, unidad, ing) {
  try { return { valor: aBase(cantidad, unidad, ing), error: null }; } catch (e) { return { valor: 0, error: e.message }; }
}

/* ---------------- Inventario ---------------- */
export function estadoStock(ing, hoyISO, diasAviso = 7) {
  const bajo = num(ing.minimo) > 0 && num(ing.stock) <= num(ing.minimo);
  let vence = null;
  if (ing.vence) {
    const dias = diasEntre(hoyISO, ing.vence);
    if (dias < 0) vence = 'vencido';
    else if (dias <= diasAviso) vence = 'pronto';
  }
  return { bajo, vence, dias: ing.vence ? diasEntre(hoyISO, ing.vence) : null };
}

/** Confirmar compra: suma stock y recalcula costo promedio ponderado. Devuelve los ingredientes actualizados. */
export function aplicarCompra(compra, ingredientes) {
  if (compra.estado === 'confirmada') throw new Error('Esta compra ya fue confirmada.');
  const porId = new Map(ingredientes.map((i) => [i.id, { ...i }]));
  const lineas = compra.lineas || [];
  if (!lineas.length) throw new Error('La compra no tiene líneas.');
  for (const l of lineas) {
    const ing = porId.get(l.ingredienteId);
    if (!ing) throw new Error('Hay una línea sin ingrediente asociado.');
    if (!(num(l.cantidad) > 0)) throw new Error(`Cantidad inválida para «${ing.nombre}».`);
    if (!(num(l.total) >= 0)) throw new Error(`Total inválido para «${ing.nombre}».`);
    const base = aBase(l.cantidad, l.unidad, ing);
    const stockPrevio = Math.max(0, num(ing.stock));
    const valorPrevio = stockPrevio * num(ing.costo);
    const nuevoStock = stockPrevio + base;
    ing.costo = nuevoStock > 0 ? r4((valorPrevio + num(l.total)) / nuevoStock) : num(ing.costo);
    ing.stock = r2(num(ing.stock) + base);
    if (l.vence) ing.vence = !ing.vence || l.vence < ing.vence ? l.vence : ing.vence;
    if (compra.proveedor && !ing.proveedor) ing.proveedor = compra.proveedor;
    // Aprende el texto de la factura como alias para futuros escaneos
    const alias = String(l.descripcion || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (alias && alias !== ing.nombre.toLowerCase() && !(ing.alias || []).includes(alias)) ing.alias = [...(ing.alias || []), alias].slice(-12);
    porId.set(ing.id, ing);
  }
  return [...porId.values()];
}
/** Revertir una compra confirmada: resta lo que entró y deshace su efecto en el costo promedio. */
export function revertirCompra(compra, ingredientes) {
  if (compra.estado !== 'confirmada') throw new Error('Solo se revierten compras confirmadas.');
  const porId = new Map(ingredientes.map((i) => [i.id, { ...i }]));
  for (const l of compra.lineas || []) {
    const ing = porId.get(l.ingredienteId); if (!ing) continue;
    const base = aBase(l.cantidad, l.unidad, ing);
    const stock = num(ing.stock); const restante = stock - base;
    if (restante < -1e-6) throw new Error(`No se puede revertir: ya se usó parte de «${ing.nombre}» (quedaría en ${fmtCant(restante, ing.unidad)}).`);
    ing.costo = restante > 1e-6 ? Math.max(0, r4((stock * num(ing.costo) - num(l.total)) / restante)) : num(ing.costo);
    ing.stock = r2(Math.max(0, restante));
    porId.set(ing.id, ing);
  }
  return [...porId.values()];
}
export const totalCompra = (c) => r2((c.lineas || []).reduce((a, l) => a + num(l.total), 0));

/* ---------------- Recetas y costos ---------------- */
export function lineasReceta(receta, ingredientes, unidadesObjetivo) {
  const factor = unidadesObjetivo ? num(unidadesObjetivo) / Math.max(1, num(receta.rendimiento)) : 1;
  return (receta.ingredientes || []).map((l) => {
    const ing = ingredientes.find((i) => i.id === l.ingredienteId);
    if (!ing) return { ...l, ing: null, base: 0, costoUnit: 0, costo: 0, error: 'Ingrediente no encontrado' };
    const { valor, error } = convertirSeguro(num(l.cantidad) * factor, l.unidad, ing);
    return { ...l, cantidadEscalada: r2(num(l.cantidad) * factor), ing, base: valor, costoUnit: num(ing.costo), costo: valor * num(ing.costo), error };
  });
}

export function costearReceta(receta, ingredientes, ajustes = {}) {
  const lineas = lineasReceta(receta, ingredientes);
  const costoIngredientes = r2(lineas.reduce((a, l) => a + l.costo, 0));
  const empaques = (receta.empaques || []).map((e) => {
    const ing = ingredientes.find((i) => i.id === e.ingredienteId);
    return { ...e, ing, costo: ing ? num(e.cantidad) * num(ing.costo) : 0 };
  });
  const costoEmpaque = r2(empaques.reduce((a, e) => a + e.costo, 0) + num(receta.empaqueExtra));
  const tarifa = receta.tarifaHora === '' || receta.tarifaHora == null ? num(ajustes.tarifaHora) : num(receta.tarifaHora);
  const costoManoObra = r2(num(receta.horas) * tarifa);
  const costoTotal = r2(costoIngredientes + costoEmpaque + costoManoObra);
  const rendimiento = num(receta.rendimiento);
  const costoUnidad = rendimiento > 0 ? costoTotal / rendimiento : null;
  const precio = num(receta.precio);
  const ganancia = costoUnidad != null && precio > 0 ? precio - costoUnidad : null;
  const margen = ganancia != null ? ganancia / precio : null;
  const markup = ganancia != null && costoUnidad > 0 ? ganancia / costoUnidad : null;
  return { lineas, empaques, costoIngredientes, costoEmpaque, costoManoObra, tarifa, costoTotal, costoUnidad, precio, ganancia, margen, markup, errores: lineas.filter((l) => l.error).map((l) => l.error) };
}

/** Costo de un lote escalado: ingredientes, empaque y mano de obra × (unidades / rendimiento). */
export function costearLote(receta, unidades, ingredientes, ajustes = {}) {
  const base = costearReceta(receta, ingredientes, ajustes);
  const factor = num(unidades) / Math.max(1, num(receta.rendimiento));
  const costoIngredientes = r2(base.costoIngredientes * factor);
  const costoEmpaque = r2(base.costoEmpaque * factor);
  const costoManoObra = r2(base.costoManoObra * factor);
  const costoTotal = r2(costoIngredientes + costoEmpaque + costoManoObra);
  return { factor, costoIngredientes, costoEmpaque, costoManoObra, costoTotal, costoUnidad: num(unidades) > 0 ? costoTotal / num(unidades) : null, horas: r2(num(receta.horas) * factor), errores: base.errores };
}

/** Precio sugerido para un margen objetivo (0–0.99). */
export const precioParaMargen = (costoUnidad, margen) => (margen >= 0 && margen < 1 && costoUnidad != null ? r2(costoUnidad / (1 - margen)) : null);

/* ---------------- Producción ---------------- */
export function verificarStock(receta, unidades, ingredientes) {
  const porIng = new Map();
  for (const l of lineasReceta(receta, ingredientes, unidades)) {
    if (!l.ing) continue;
    const prev = porIng.get(l.ing.id) || { ing: l.ing, necesario: 0, error: null };
    prev.necesario += l.base; if (l.error) prev.error = l.error;
    porIng.set(l.ing.id, prev);
  }
  for (const e of receta.empaquesProduccion ? receta.empaques || [] : []) {
    const ing = ingredientes.find((i) => i.id === e.ingredienteId); if (!ing) continue;
    const prev = porIng.get(ing.id) || { ing, necesario: 0 };
    prev.necesario += num(e.cantidad) * (num(unidades) / Math.max(1, num(receta.rendimiento)));
    porIng.set(ing.id, prev);
  }
  const filas = [...porIng.values()].map((x) => {
    const disponible = num(x.ing.stock);
    const falta = Math.max(0, x.necesario - disponible);
    return { ingredienteId: x.ing.id, nombre: x.ing.nombre, unidad: x.ing.unidad, necesario: r2(x.necesario), disponible: r2(disponible), falta: r2(falta), ok: falta <= 1e-9 && !x.error, error: x.error };
  });
  return { filas, ok: filas.every((f) => f.ok), faltantes: filas.filter((f) => !f.ok) };
}

/** Descuenta inventario de un lote. Devuelve ingredientes nuevos + consumo registrado. */
export function aplicarProduccion(receta, unidades, ingredientes) {
  const v = verificarStock(receta, unidades, ingredientes);
  if (!v.ok) throw new Error('Stock insuficiente: ' + v.faltantes.map((f) => `faltan ${fmtCant(f.falta, f.unidad)} de ${f.nombre.toLowerCase()}`).join('; '));
  const consumo = v.filas.map((f) => ({ ingredienteId: f.ingredienteId, nombre: f.nombre, cantidad: f.necesario, unidad: f.unidad }));
  const nuevos = ingredientes.map((i) => {
    const c = consumo.find((x) => x.ingredienteId === i.id);
    return c ? { ...i, stock: r2(num(i.stock) - c.cantidad) } : i;
  });
  const costo = r2(consumo.reduce((a, c) => a + c.cantidad * num(ingredientes.find((i) => i.id === c.ingredienteId)?.costo), 0));
  return { ingredientes: nuevos, consumo, costo };
}

/* ---------------- Cajas y pedidos ---------------- */
export function precioCaja(caja, seleccion, recetas) {
  const piezas = Object.values(seleccion || {}).reduce((a, n) => a + num(n), 0);
  const sabores = Object.entries(seleccion || {}).filter(([, n]) => num(n) > 0).map(([id, n]) => {
    const r = recetas.find((x) => x.id === id);
    return { recetaId: id, nombre: r?.nombre || '—', cantidad: num(n), precio: num(r?.precio), subtotal: num(n) * num(r?.precio) };
  });
  const total = r2(sabores.reduce((a, s) => a + s.subtotal, 0) + (piezas > 0 ? num(caja?.precioExtra) : 0));
  const capacidad = num(caja?.porciones);
  return { piezas, capacidad, faltan: Math.max(0, capacidad - piezas), sobran: Math.max(0, piezas - capacidad), completa: capacidad > 0 && piezas === capacidad, sabores, total };
}
export const totalPedido = (p) => r2((p.items || []).reduce((a, it) => a + num(it.cantidad) * num(it.precio), 0) - num(p.descuento));

export function costoPedido(p, recetas, ingredientes, ajustes) {
  let costo = 0;
  for (const it of p.items || []) {
    for (const s of it.contenido || [{ recetaId: it.recetaId, cantidad: 1 }]) {
      const r = recetas.find((x) => x.id === s.recetaId); if (!r) continue;
      const c = costearReceta(r, ingredientes, ajustes).costoUnidad || 0;
      costo += c * num(s.cantidad) * num(it.cantidad);
    }
  }
  return r2(costo);
}

/* ---------------- Facturas ---------------- */
export function totalesFactura(f) {
  const subtotal = r2((f.items || []).reduce((a, it) => a + num(it.cantidad) * num(it.precio), 0));
  const descuento = f.descuentoTipo === '%' ? r2(subtotal * num(f.descuento) / 100) : r2(num(f.descuento));
  const base = Math.max(0, subtotal - descuento);
  const impuesto = r2(base * num(f.impuesto) / 100);
  return { subtotal, descuento, base: r2(base), impuesto, total: r2(base + impuesto) };
}
export function siguienteNumero(prefijo, facturas) {
  const max = facturas.reduce((m, f) => {
    const n = parseInt(String(f.numero || '').replace(/\D/g, '').slice(-4), 10);
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `${prefijo || 'MM'}-${String(max + 1).padStart(4, '0')}`;
}

/* ---------------- Fechas ---------------- */
export const hoyISO = () => { const d = new Date(); return iso(d); };
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const deISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const sumarDias = (s, n) => { const d = deISO(s); d.setDate(d.getDate() + n); return iso(d); };
export const diasEntre = (a, b) => Math.round((deISO(b) - deISO(a)) / 86400000);

export function rango(tipo, hoy = hoyISO()) {
  if (tipo === '7d') return { desde: sumarDias(hoy, -6), hasta: hoy, dias: 7 };
  if (tipo === 'mes') { const d = deISO(hoy); const desde = iso(new Date(d.getFullYear(), d.getMonth(), 1)); return { desde, hasta: hoy, dias: diasEntre(desde, hoy) + 1 }; }
  return { desde: sumarDias(hoy, -29), hasta: hoy, dias: 30 };
}
export const rangoAnterior = (r) => ({ desde: sumarDias(r.desde, -r.dias), hasta: sumarDias(r.desde, -1), dias: r.dias });
export const enRango = (fecha, r) => !!fecha && fecha >= r.desde && fecha <= r.hasta;

/* ---------------- Ventas y KPIs ---------------- */
/** Una venta = pedido entregado (fecha de entrega). Evita contar dos veces pedidos y facturas. */
export function ventasEn(pedidos, r) { return pedidos.filter((p) => p.estado === 'Entregado' && enRango(p.fecha, r)); }

export function kpis(state, tipoRango, hoy = hoyISO()) {
  const r = rango(tipoRango, hoy); const ra = rangoAnterior(r);
  const vend = ventasEn(state.pedidos, r); const vendAnt = ventasEn(state.pedidos, ra);
  const ventas = r2(vend.reduce((a, p) => a + totalPedido(p), 0));
  const ventasAnt = r2(vendAnt.reduce((a, p) => a + totalPedido(p), 0));
  const costo = r2(vend.reduce((a, p) => a + costoPedido(p, state.recetas, state.ingredientes, state.ajustes), 0));
  const inversion = r2(state.compras.filter((c) => c.estado === 'confirmada' && enRango(c.fecha, r)).reduce((a, c) => a + totalCompra(c), 0));
  const ganancia = r2(ventas - costo);
  const stockBajo = state.ingredientes.filter((i) => estadoStock(i, hoy).bajo);
  const porVencer = state.ingredientes.filter((i) => estadoStock(i, hoy).vence);
  const proximos = state.pedidos.filter((p) => p.estado !== 'Entregado' && p.estado !== 'Cancelado' && p.fecha >= hoy && p.fecha <= sumarDias(hoy, 7));
  const serie = [];
  for (let i = 0; i < r.dias; i++) {
    const d = sumarDias(r.desde, i);
    serie.push({ fecha: d, ventas: r2(vend.filter((p) => p.fecha === d).reduce((a, p) => a + totalPedido(p), 0)) });
  }
  return { r, ventas, ventasAnt, variacion: ventasAnt > 0 ? (ventas - ventasAnt) / ventasAnt : null, costo, ganancia, margen: ventas > 0 ? ganancia / ventas : null, inversion, stockBajo, porVencer, proximos, serie };
}

/* ---------------- Finanzas: historial mensual ---------------- */
export function ventasMensuales(state, meses = 6, hoy = hoyISO()) {
  const d = deISO(hoy); const out = [];
  for (let i = meses - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    const desde = iso(m); const hasta = iso(new Date(m.getFullYear(), m.getMonth() + 1, 0));
    const r = { desde, hasta };
    const v = ventasEn(state.pedidos, r);
    const ventas = r2(v.reduce((a, p) => a + totalPedido(p), 0));
    const costo = r2(v.reduce((a, p) => a + costoPedido(p, state.recetas, state.ingredientes, state.ajustes), 0));
    const compras = r2((state.compras || []).filter((c) => c.estado === 'confirmada' && enRango(c.fecha, r)).reduce((a, c) => a + totalCompra(c), 0));
    out.push({ clave: desde.slice(0, 7), mes: m.toLocaleDateString('es-PR', { month: 'short' }).replace('.', ''), ventas, costo, compras, flujo: r2(ventas - compras), completo: hasta < hoy });
  }
  return out;
}

/* ---------------- Proyecciones (escenarios por supuestos) ---------------- */
export function proyectar(p, horizonte) {
  const filas = []; let ventas = num(p.ventasBase); let efectivo = num(p.efectivoInicial); let gananciaAcum = 0; let ventasAcum = 0;
  const margen = num(p.margenBruto) / 100; const fijos = num(p.gastosFijos);
  for (let m = 1; m <= horizonte; m++) {
    ventas = m === 1 ? ventas : ventas * (1 + num(p.crecimiento) / 100);
    const bruta = ventas * margen; const neta = bruta - fijos;
    gananciaAcum += neta; ventasAcum += ventas; efectivo += neta;
    filas.push({ m, ventas: r2(ventas), bruta: r2(bruta), neta: r2(neta), efectivo: r2(efectivo) });
  }
  const equilibrio = margen > 0 ? r2(fijos / margen) : null; // ventas mensuales necesarias
  return { filas, ventasTotal: r2(ventasAcum), gananciaTotal: r2(gananciaAcum), efectivoFinal: r2(efectivo), equilibrio };
}

/* ---------------- Simulador de inversión ---------------- */
export function simularInversion(s) {
  const inversion = r2((s.equipos || []).reduce((a, e) => a + num(e.costo), 0));
  const unidadesExtra = num(s.capacidadActual) * num(s.aumento) / 100 * num(s.ocupacion ?? 100) / 100;
  const gananciaMensual = r2(unidadesExtra * num(s.margenUnidad));
  const meses = gananciaMensual > 0 ? inversion / gananciaMensual : null;
  return { inversion, capacidadFutura: Math.round(num(s.capacidadActual) * (1 + num(s.aumento) / 100)), unidadesExtra: Math.round(unidadesExtra), gananciaMensual, meses: meses == null ? null : r2(meses), dias: meses == null ? null : Math.ceil(meses * 30) };
}

/* ---------------- Fabricar vs. comprar ---------------- */
export function compararOpciones(insumo) {
  const ops = (insumo.opciones || []).map((o) => {
    const gramos = (() => { try { return aBase(o.cantidad, o.unidad, { nombre: insumo.nombre, unidad: 'g', densidad: num(insumo.densidad) || 0 }); } catch { return 0; } })();
    const costo = num(o.precio);
    const porG = gramos > 0 ? costo / gramos : null;
    return { ...o, gramos, porG, porOz: porG != null ? porG * UNIDADES.oz.f : null };
  });
  const validas = ops.filter((o) => o.porG != null);
  const mejor = validas.reduce((a, o) => (!a || o.porG < a.porG ? o : a), null);
  const peor = validas.reduce((a, o) => (!a || o.porG > a.porG ? o : a), null);
  const usoG = (() => { try { return aBase(insumo.usoMensual, insumo.usoUnidad || 'oz', { nombre: insumo.nombre, unidad: 'g', densidad: num(insumo.densidad) }); } catch { return 0; } })();
  const ahorroMensual = mejor && peor ? r2((peor.porG - mejor.porG) * usoG) : 0;
  return { opciones: ops, mejor, peor, usoG, ahorroMensual, ahorroAnual: r2(ahorroMensual * 12) };
}

/* ---------------- Formato ---------------- */
export function fmtCant(n, unidad) {
  const v = num(n);
  if (unidad === 'g' && Math.abs(v) >= 1000) return `${fmtNum(v / 1000, 2)} kg`;
  if (unidad === 'ml' && Math.abs(v) >= 1000) return `${fmtNum(v / 1000, 2)} l`;
  return `${fmtNum(v, unidad === 'u' ? 0 : 1)} ${unidad === 'u' ? 'u' : unidad}`;
}
export const fmtNum = (n, d = 2) => new Intl.NumberFormat('es-PR', { maximumFractionDigits: d }).format(num(n));
let MONEDA = 'USD';
/** Moneda de la app (se fija desde Ajustes). */
export function setMoneda(m) { try { new Intl.NumberFormat('en-US', { style: 'currency', currency: m }); MONEDA = m || 'USD'; } catch { MONEDA = 'USD'; } }
export const mon = () => MONEDA;
export const fmtUSD = (n, d = 2) => (n == null || Number.isNaN(Number(n)) ? '—' : new Intl.NumberFormat(MONEDA === 'USD' ? 'en-US' : 'es', { style: 'currency', currency: MONEDA, currencyDisplay: MONEDA === 'USD' ? 'symbol' : 'narrowSymbol', minimumFractionDigits: d, maximumFractionDigits: d }).format(Number(n)));
export const etiquetaUnidad = (u) => ({ l: 'L', u: 'unidades' }[u] || u);
export const fmtPct = (n, d = 1) => (n == null || !Number.isFinite(n) ? '—' : `${fmtNum(n * 100, d)} %`);
export const fmtFecha = (s, opts = { day: 'numeric', month: 'short' }) => (s ? deISO(s).toLocaleDateString('es-PR', opts) : '—');
