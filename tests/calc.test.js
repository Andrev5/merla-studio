// Pruebas de cálculos de MERLA Studio:  node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/lib/calc.js';
import { interpretarRecibo, emparejar, numero } from '../src/lib/recibo.js';

const ings = () => [
  { id: 'b', nombre: 'Biscoff triturada', unidad: 'g', stock: 800, minimo: 1000, costo: 0.006 },
  { id: 'p', nombre: 'Crema de pistacho', unidad: 'g', stock: 500, minimo: 0, costo: 0.018 },
  { id: 'c', nombre: 'Chocolate blanco', unidad: 'g', stock: 1000, minimo: 0, costo: 0.014 },
  { id: 'm', nombre: 'Mantequilla sin sal', unidad: 'g', stock: 600, minimo: 0, costo: 0.009 },
  { id: 'k', nombre: 'Cacao en polvo', unidad: 'g', stock: 10, minimo: 150, costo: 0.03 },
  { id: 'cr', nombre: 'Crema para batir', unidad: 'ml', stock: 1000, minimo: 0, costo: 0.004, densidad: 1.0 },
  { id: 'caja', nombre: 'Caja 4', categoria: 'Empaque', unidad: 'u', stock: 10, minimo: 0, costo: 1.2 },
];
const pistache = { id: 'r1', nombre: 'Carré Pistache', rendimiento: 24, precio: 2.5, horas: 0.5, tarifaHora: '', empaqueExtra: 4.8, empaques: [],
  ingredientes: [{ ingredienteId: 'b', cantidad: 360, unidad: 'g' }, { ingredienteId: 'p', cantidad: 480, unidad: 'g' }, { ingredienteId: 'c', cantidad: 360, unidad: 'g' }, { ingredienteId: 'm', cantidad: 180, unidad: 'g' }] };

test('conversiones explícitas', () => {
  assert.equal(C.aBase(2, 'lb', { unidad: 'g', nombre: 'x' }), 907.18474);
  assert.equal(C.aBase(1, 'docena', { unidad: 'u', nombre: 'x' }), 12);
  assert.throws(() => C.aBase(1, 'ml', { unidad: 'g', nombre: 'Azúcar' }), /sin densidad/);
  assert.equal(C.aBase(100, 'ml', { unidad: 'g', nombre: 'Crema', densidad: 1.03 }), 103);
});

test('costeo de receta igual al de la referencia (Carré Pistache)', () => {
  const c = C.costearReceta(pistache, ings(), { tarifaHora: 12 });
  assert.equal(c.costoIngredientes, 17.46);
  assert.equal(c.costoEmpaque, 4.8);
  assert.equal(c.costoManoObra, 6);
  assert.equal(c.costoTotal, 28.26);
  assert.equal(C.r2(c.costoUnidad), 1.18);
  assert.equal(C.r2(c.margen * 100), 52.9); // (2.50 − 1.1775) / 2.50
  assert.equal(C.r2(c.ganancia), 1.32);
  assert.equal(C.precioParaMargen(1, 0.6), 2.5);
});

test('compra: suma stock, costo promedio ponderado y aprende alias; revertir la deshace', () => {
  const compra = { estado: 'borrador', lineas: [{ ingredienteId: 'b', descripcion: 'GALLETAS BISCOFF 250G', cantidad: 1, unidad: 'kg', total: 8 }] };
  const n = C.aplicarCompra(compra, ings()).find((i) => i.id === 'b');
  assert.equal(n.stock, 1800);
  assert.equal(n.costo, C.r4((800 * 0.006 + 8) / 1800));
  assert.deepEqual(n.alias, ['galletas biscoff 250g']);
  assert.throws(() => C.aplicarCompra({ ...compra, estado: 'confirmada' }, ings()), /ya fue confirmada/);
  const vuelta = C.revertirCompra({ ...compra, estado: 'confirmada' }, [n]).find((i) => i.id === 'b');
  assert.equal(vuelta.stock, 800); assert.equal(C.r4(vuelta.costo), 0.006);
});

test('producción: verificación, aviso exacto de faltante y descuento con multiplicador', () => {
  const perle = { id: 'r2', nombre: 'Perle', rendimiento: 12, ingredientes: [{ ingredienteId: 'k', cantidad: 30, unidad: 'g' }, { ingredienteId: 'cr', cantidad: 200, unidad: 'ml' }] };
  const v = C.verificarStock(perle, 12, ings());
  assert.equal(v.ok, false);
  assert.equal(v.faltantes[0].falta, 20); // "Faltan 20 g de cacao en polvo"
  assert.throws(() => C.aplicarProduccion(perle, 12, ings()), /faltan 20 g de cacao en polvo/);
  // receta ×0.25 (3 unidades) sí alcanza
  const r = C.aplicarProduccion(perle, 3, ings());
  assert.equal(r.ingredientes.find((i) => i.id === 'k').stock, 2.5);
  assert.equal(r.ingredientes.find((i) => i.id === 'cr').stock, 950);
  // ×2 (24 u): necesita el doble
  assert.equal(C.verificarStock(pistache, 48, ings()).filas.find((f) => f.ingredienteId === 'b').necesario, 720);
});

test('arma tu caja: precio y capacidad', () => {
  const recetas = [{ id: 'a', nombre: 'Pistache', precio: 6.5 }, { id: 'b', nombre: 'Perle', precio: 7.5 }];
  const p = C.precioCaja({ porciones: 6, precioExtra: 2 }, { a: 4, b: 2 }, recetas);
  assert.equal(p.total, 6.5 * 4 + 7.5 * 2 + 2); assert.equal(p.completa, true);
  assert.equal(C.precioCaja({ porciones: 4, precioExtra: 0 }, { a: 5 }, recetas).sobran, 1);
});

test('factura: descuento %, impuesto y numeración', () => {
  const t = C.totalesFactura({ items: [{ cantidad: 2, precio: 18 }], descuento: 10, descuentoTipo: '%', impuesto: 11.5 });
  assert.deepEqual(t, { subtotal: 36, descuento: 3.6, base: 32.4, impuesto: 3.73, total: 36.13 });
  assert.equal(C.siguienteNumero('MM', [{ numero: 'MM-0001' }, { numero: 'MM-0009' }]), 'MM-0010');
});

test('proyección, punto de equilibrio y simulador de inversión', () => {
  const p = C.proyectar({ ventasBase: 1000, margenBruto: 60, gastosFijos: 300, efectivoInicial: 500, crecimiento: 10 }, 3);
  assert.deepEqual(p.filas.map((f) => f.ventas), [1000, 1100, 1210]);
  assert.equal(p.equilibrio, 500); // 300 / 0.6
  assert.equal(p.efectivoFinal, C.r2(500 + (600 - 300) + (660 - 300) + (726 - 300)));
  assert.equal(C.proyectar({ ventasBase: 1000, margenBruto: 0, gastosFijos: 100 }, 1).equilibrio, null);
  const s = C.simularInversion({ equipos: [{ costo: 450 }, { costo: 180 }, { costo: 1200 }], capacidadActual: 900, aumento: 100, ocupacion: 100, margenUnidad: 3.25 });
  assert.equal(s.inversion, 1830); assert.equal(s.gananciaMensual, 2925); assert.equal(s.meses, 0.63); assert.equal(s.dias, 19);
});

test('fabricar vs comprar (mascarpone de la referencia)', () => {
  const r = C.compararOpciones({ nombre: 'Mascarpone', usoMensual: 80, usoUnidad: 'oz', opciones: [
    { id: '1', nombre: 'Compra 8 oz', cantidad: 8, unidad: 'oz', precio: 7.52 }, { id: '2', nombre: 'Compra 5 lb', cantidad: 5, unidad: 'lb', precio: 50.4 }, { id: '3', nombre: 'Fabricación propia', cantidad: 80, unidad: 'oz', precio: 32.8 }] });
  assert.deepEqual(r.opciones.map((o) => C.r2(o.porOz)), [0.94, 0.63, 0.41]);
  assert.equal(r.mejor.id, '3');
  assert.equal(r.ahorroMensual, C.r2(80 * (0.94 - 0.41)));
});

test('lectura de recibos: líneas, cantidades, total y asociación', () => {
  const texto = `SUPERMERCADO EL ROBLE\nFecha: 11/25/2026 10:24\nFactura No. ER-5521\nMascarpone 1 kg 12.90\nChocolate blanco 500 g 8,50\n2 x Cacao en polvo 100 g 7.00\nGalletas Biscoff 250g 5.80\nFresas frescas 4.25\nSUBTOTAL 38.45\nIVU 11.5% 0.00\nTOTAL $38.45\nATH MOVIL 38.45`;
  const r = interpretarRecibo(texto, ings());
  assert.equal(r.proveedor, 'SUPERMERCADO EL ROBLE');
  assert.equal(r.fecha, '2026-11-25'); assert.equal(r.numero, 'ER-5521'); assert.equal(r.total, 38.45);
  assert.equal(r.lineas.length, 5);
  assert.deepEqual(r.lineas.map((l) => [l.cantidad, l.unidad, l.total]), [[1, 'kg', 12.9], [500, 'g', 8.5], [200, 'g', 7], [250, 'g', 5.8], ['', '', 4.25]]);
  assert.deepEqual(r.lineas.map((l) => l.ingredienteId), ['', 'c', 'k', 'b', '']);
  assert.equal(numero('1.234,50'), 1234.5);
  assert.equal(emparejar('GALLETAS BISCOFF 250G', [{ id: 'b', nombre: 'Biscoff triturada', alias: ['galletas biscoff 250g'] }]).score, 1);
});

test('costearLote escala ingredientes, empaque y mano de obra', async () => {
  const { costearLote } = await import('../src/lib/calc.js');
  const ings = [{ id: 'a', nombre: 'Harina', unidad: 'g', stock: 1000, costo: 0.01 }, { id: 'c', nombre: 'Caja', unidad: 'u', stock: 10, costo: 1 }];
  const receta = { rendimiento: 12, ingredientes: [{ ingredienteId: 'a', cantidad: 300, unidad: 'g' }], empaques: [{ ingredienteId: 'c', cantidad: 2 }], horas: 1, tarifaHora: 10 };
  const l = costearLote(receta, 30, ings, {});
  assert.equal(l.factor, 2.5);
  assert.equal(l.costoIngredientes, 7.5);
  assert.equal(l.costoEmpaque, 5);
  assert.equal(l.costoManoObra, 25);
  assert.equal(l.costoTotal, 37.5);
  assert.equal(l.costoUnidad, 1.25);
});

test('normalizarRespuestaIA vincula por nombre exacto y por parecido', async () => {
  const { normalizarRespuestaIA } = await import('../src/lib/ia.js');
  const ings = [{ id: 'm', nombre: 'Mantequilla sin sal' }, { id: 'z', nombre: 'Azúcar', alias: ['azucar blanca'] }];
  const r = normalizarRespuestaIA({ comercio: 'Econo', fecha: '2026-11-20', total: '$9.28', lineas: [
    { descripcion: 'MANTEQUILLA 1LB', ingrediente: 'Mantequilla sin sal', cantidad: 1, unidad: 'LBS', precio: '5.49' },
    { descripcion: 'AZUCAR BLANCA 4LB', ingrediente: '', cantidad: '4', unidad: 'lb', precio: 3.79 },
    { descripcion: 'SUBTOTAL', precio: null }] }, ings);
  assert.equal(r.proveedor, 'Econo'); assert.equal(r.total, 9.28); assert.equal(r.lineas.length, 2);
  assert.deepEqual([r.lineas[0].ingredienteId, r.lineas[0].unidad, r.lineas[0].total], ['m', 'lb', 5.49]);
  assert.equal(r.lineas[1].ingredienteId, 'z');
});
