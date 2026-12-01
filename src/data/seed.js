/* =========================================================
   Datos de ejemplo de Maison Merla (todos marcados demo: true).
   Se pueden borrar desde Ajustes → «Borrar datos de ejemplo».
   Precios y cantidades son ilustrativos: edítalos con tus datos reales.
   ========================================================= */
import { hoyISO, sumarDias } from '../lib/calc.js';

export const COLECCIONES_LISTA = ['ingredientes', 'compras', 'recetas', 'lab', 'producciones', 'colecciones', 'cajas', 'clientes', 'pedidos', 'facturas', 'tareas', 'equipos', 'insumos'];

/** Textos en caligrafía sobre los títulos de cada sección (editables en Ajustes). */
export const SELLOS = { recetas: 'Merla Lab', colecciones: 'Merla Collections', finanzas: 'Merla Intelligence' };
export const sellosDe = (ajustes) => ({ ...SELLOS, ...(ajustes?.sellos || {}) });

export function estadoVacio() {
  const s = Object.fromEntries(COLECCIONES_LISTA.map((k) => [k, []]));
  s.ajustes = {
    negocio: 'Maison Merla', subtitulo: 'Pâtisserie artisanale', lema: 'Cinco letras, un sueño', logo: '', telefono: '', email: '', direccion: '', instagram: '',
    tarifaHora: 12, margenObjetivo: 60, impuesto: 0, impuestoNombre: 'IVU', prefijoFactura: 'MM', notasPago: 'Pago en efectivo, ATH Móvil o transferencia. Gracias por elegir Maison Merla.',
    diasAvisoVence: 7, moneda: 'USD', sellos: { ...SELLOS },
    usuarios: [{ id: 'u1', nombre: 'Linda', saludo: 'Bienvenida', email: '' }, { id: 'u2', nombre: 'André', saludo: 'Bienvenido', email: '' }],
  };
  s.proyeccion = {
    ventasBaseModo: 'historial', ventasBaseManual: 1500, margenModo: 'recetas', margenManual: 60, gastosFijos: 250, efectivoInicial: 1000, horizonte: 6,
    escenarios: { Conservador: 2, Esperado: 5, Optimista: 9 },
  };
  s.simulador = { capacidadActual: 300, aumento: 30, ocupacion: 80, margenModo: 'recetas', margenManual: 3.25 };
  return s;
}

let n = 0;
const id = (p) => `${p}_demo_${(++n).toString(36)}`;

export function datosEjemplo() {
  n = 0;
  const hoy = hoyISO();
  const D = { demo: true };
  const ing = (nombre, categoria, unidad, stock, minimo, costo, extra = {}) => ({ id: id('ing'), nombre, categoria, unidad, stock, minimo, costo, vence: '', proveedor: '', densidad: '', notas: '', ...extra, ...D });
  const I = {
    biscoff: ing('Biscoff triturada', 'Ingrediente', 'g', 800, 1000, 0.006, { vence: sumarDias(hoy, 54), proveedor: 'Supermercado El Roble' }),
    pistacho: ing('Crema de pistacho', 'Ingrediente', 'g', 500, 600, 0.018, { vence: sumarDias(hoy, 16) }),
    choco: ing('Chocolate blanco', 'Ingrediente', 'g', 1000, 1500, 0.014, { vence: sumarDias(hoy, 120) }),
    mantequilla: ing('Mantequilla sin sal', 'Ingrediente', 'g', 600, 250, 0.009, { vence: sumarDias(hoy, 25) }),
    caramelo: ing('Dulce de leche', 'Ingrediente', 'g', 800, 400, 0.008, { vence: sumarDias(hoy, 60) }),
    frambuesa: ing('Frambuesa (congelada)', 'Ingrediente', 'g', 1800, 500, 0.009, { vence: sumarDias(hoy, 75) }),
    mascarpone: ing('Mascarpone', 'Ingrediente', 'g', 1200, 1500, 0.0129, { vence: sumarDias(hoy, 4), proveedor: 'Supermercado El Roble' }),
    crema: ing('Crema para batir', 'Ingrediente', 'ml', 2500, 1000, 0.004, { vence: sumarDias(hoy, 9), densidad: 1.0 }),
    azucar: ing('Azúcar', 'Ingrediente', 'g', 2000, 500, 0.002),
    cafe: ing('Café espresso', 'Ingrediente', 'ml', 500, 200, 0.01),
    soletilla: ing('Bizcochos de soletilla', 'Ingrediente', 'u', 24, 12, 0.15, { vence: sumarDias(hoy, 40) }),
    cacao: ing('Cacao en polvo', 'Ingrediente', 'g', 10, 150, 0.03, { vence: sumarDias(hoy, 110) }),
    caja4: ing('Caja 4 porciones', 'Empaque', 'u', 20, 10, 1.2),
    caja6: ing('Caja 6 porciones', 'Empaque', 'u', 15, 10, 1.5),
    caja12: ing('Caja 12 porciones', 'Empaque', 'u', 8, 5, 2.2),
    cinta: ing('Cinta satinada burdeos (m)', 'Empaque', 'u', 30, 10, 0.35),
    capacillo: ing('Base de papel para carré', 'Empaque', 'u', 200, 50, 0.05),
  };
  const ingredientes = Object.values(I);

  const pasosCarre = ['Pesar ingredientes', 'Preparar base Biscoff', 'Elaborar el relleno', 'Fundir chocolate blanco', 'Ensamblar y nivelar', 'Refrigerar (mín. 4 h)', 'Cortar y empacar'];
  const receta = (nombre, coleccion, foto, version, rendimiento, precio, lineas, extra = {}) => ({
    id: id('rec'), nombre, coleccion, foto, version, rendimiento, precio, horas: 0.5, tarifaHora: '', empaqueExtra: 0,
    empaques: [{ ingredienteId: I.capacillo.id, cantidad: rendimiento }],
    ingredientes: lineas.map(([i, cantidad, unidad]) => ({ id: id('rl'), ingredienteId: i.id, cantidad, unidad })),
    pasos: pasosCarre.map((t) => ({ id: id('paso'), texto: t })), activo: true, notas: '', ...extra, ...D,
  });
  const R = {
    pistache: receta('Carré Pistache', 'Carrés', 'img/carre-pistache.webp', 'Prueba 01', 24, 6.5, [[I.biscoff, 360, 'g'], [I.pistacho, 480, 'g'], [I.choco, 360, 'g'], [I.mantequilla, 180, 'g']]),
    caramel: receta('Carré Caramel', 'Carrés', 'img/carre-caramel.webp', 'Prueba 02', 24, 6.5, [[I.biscoff, 360, 'g'], [I.caramelo, 480, 'g'], [I.choco, 360, 'g'], [I.mantequilla, 180, 'g']]),
    framboise: receta('Carré Framboise', 'Carrés', 'img/carre-framboise.webp', 'Prueba 03', 24, 6.5, [[I.biscoff, 360, 'g'], [I.frambuesa, 300, 'g'], [I.choco, 420, 'g'], [I.crema, 100, 'ml'], [I.mantequilla, 180, 'g']]),
    perle: receta('Perle Tiramisù', 'Perles', 'img/perle-tiramisu.webp', 'Prueba 02', 12, 7.5, [[I.mascarpone, 500, 'g'], [I.crema, 200, 'ml'], [I.azucar, 80, 'g'], [I.cafe, 150, 'ml'], [I.soletilla, 12, 'u'], [I.cacao, 30, 'g']], {
      empaques: [], pasos: ['Pesar ingredientes', 'Preparar café y remojar soletillas', 'Batir mascarpone con crema y azúcar', 'Formar las esferas', 'Refrigerar (mín. 6 h)', 'Espolvorear cacao', 'Empacar'].map((t) => ({ id: id('paso'), texto: t })),
    }),
    coquille: receta('Coquille Pistache', 'Coquilles', 'img/coquilles.webp', 'Prueba 01', 18, 0, [[I.biscoff, 200, 'g'], [I.pistacho, 250, 'g'], [I.choco, 400, 'g']], { activo: false, notas: 'Concepto: falta definir moldes y precio.' }),
  };
  const recetas = Object.values(R);

  const lab = [
    { id: id('lab'), recetaId: R.framboise.id, nombre: 'Carré Framboise', prueba: 3, fecha: sumarDias(hoy, -3), textura: 'Cremosa', sabor: 'Equilibrado', presentacion: 'Definida', notas: 'Reducir 10 % el azúcar del puré; el remolino quedó bien marcado.', estado: 'En desarrollo', foto: 'img/carre-framboise.webp', ...D },
    { id: id('lab'), recetaId: R.perle.id, nombre: 'Perle Tiramisù', prueba: 2, fecha: sumarDias(hoy, -6), textura: 'Aireada', sabor: 'Clásico', presentacion: 'En ajuste', notas: 'La esfera se aplana tras 2 h: probar más gelatina o molde de silicona.', estado: 'En ajuste', foto: 'img/perle-tiramisu.webp', ...D },
    { id: id('lab'), recetaId: R.pistache.id, nombre: 'Carré Pistache', prueba: 1, fecha: sumarDias(hoy, -12), textura: 'Firme', sabor: 'Intenso', presentacion: 'Definida', notas: 'Aprobada para la primera colección.', estado: 'Aprobada', foto: 'img/carre-pistache.webp', ...D },
    { id: id('lab'), recetaId: R.coquille.id, nombre: 'Coquille Pistache', prueba: 1, fecha: sumarDias(hoy, -1), textura: '—', sabor: '—', presentacion: 'Sin molde', notas: 'Esperando moldes tipo madeleine.', estado: 'En desarrollo', foto: 'img/coquilles.webp', ...D },
  ];

  const colecciones = [
    { id: id('col'), nombre: 'Carrés', descripcion: 'Cuadritos cremosos sin hornear con base de Biscoff®.', foto: 'img/carres.webp', estado: 'Disponible', ...D },
    { id: id('col'), nombre: 'Perles', descripcion: 'Esferas de mascarpone al tiramisù, suaves y elegantes.', foto: 'img/perles.webp', estado: 'Disponible', ...D },
    { id: id('col'), nombre: 'Coquilles', descripcion: 'Madeleines bañadas en chocolate blanco, pistache y chocolate.', foto: 'img/coquilles.webp', estado: 'Próximamente', ...D },
  ];
  const cajas = [
    { id: id('caja'), nombre: 'Caja de 4', porciones: 4, precioExtra: 0, empaqueId: I.caja4.id, ...D },
    { id: id('caja'), nombre: 'Caja de 6', porciones: 6, precioExtra: 0, empaqueId: I.caja6.id, ...D },
    { id: id('caja'), nombre: 'Caja de 12', porciones: 12, precioExtra: 0, empaqueId: I.caja12.id, ...D },
  ];
  const clientes = ['Sofía R.', 'Daniel M.', 'Elena V.', 'Camila O.', 'Gabriel T.', 'Valeria P.'].map((nombre) => ({ id: id('cli'), nombre, telefono: '', email: '', notas: '', ...D }));

  // Pedidos: historial entregado de 90 días (determinista) + próximos
  const pedidos = []; let num = 1000;
  const sabores = [R.pistache, R.caramel, R.framboise, R.perle];
  const cajaItem = (caja, contenido) => {
    const precio = contenido.reduce((a, c) => a + c.cantidad * sabores.find((s) => s.id === c.recetaId).precio, 0) + caja.precioExtra;
    return { id: id('it'), tipo: 'caja', cajaId: caja.id, nombre: caja.nombre, cantidad: 1, precio, contenido };
  };
  const mixes = [
    [cajas[0], [[R.pistache, 2], [R.framboise, 2]]], [cajas[1], [[R.pistache, 2], [R.caramel, 2], [R.perle, 2]]],
    [cajas[0], [[R.perle, 4]]], [cajas[2], [[R.pistache, 3], [R.caramel, 3], [R.framboise, 3], [R.perle, 3]]], [cajas[1], [[R.caramel, 3], [R.framboise, 3]]],
  ];
  for (let d = 88; d >= 1; d -= 1) {
    const k = (d * 7) % 10; if (k > 3) continue; // ~4 de cada 10 días
    const veces = 1 + ((d * 3) % (d < 30 ? 3 : 2));
    for (let v = 0; v < veces; v++) {
      const [caja, mix] = mixes[(d + v) % mixes.length];
      pedidos.push({ id: id('ped'), numero: `#${++num}`, clienteId: clientes[(d + v) % clientes.length].id, fecha: sumarDias(hoy, -d), hora: '15:00', estado: 'Entregado', descuento: 0, notas: '', pagado: true,
        items: [cajaItem(caja, mix.map(([r, c]) => ({ recetaId: r.id, nombre: r.nombre, cantidad: c })))], ...D });
    }
  }
  const prox = [
    ['Sofía R.', 2, 'Pendiente', cajas[1], [[R.pistache, 2], [R.caramel, 1], [R.framboise, 1], [R.perle, 2]]],
    ['Daniel M.', 2, 'Preparando', cajas[0], [[R.pistache, 2], [R.perle, 2]]],
    ['Elena V.', 3, 'Pendiente', cajas[1], [[R.framboise, 3], [R.caramel, 3]]],
    ['Camila O.', 5, 'Listo', cajas[2], [[R.pistache, 4], [R.caramel, 4], [R.perle, 4]]],
    ['Gabriel T.', 9, 'Pendiente', cajas[0], [[R.caramel, 4]]],
  ];
  prox.forEach(([cli, dd, estado, caja, mix]) => pedidos.push({ id: id('ped'), numero: `#${++num}`, clienteId: clientes.find((c) => c.nombre === cli).id, fecha: sumarDias(hoy, dd), hora: '14:00', estado, descuento: 0, notas: '', pagado: false,
    items: [cajaItem(caja, mix.map(([r, c]) => ({ recetaId: r.id, nombre: r.nombre, cantidad: c })))], ...D }));

  const ultimo = pedidos.filter((p) => p.estado === 'Entregado').pop();
  const facturas = [{ id: id('fac'), numero: 'MM-0001', fecha: ultimo.fecha, clienteId: ultimo.clienteId, clienteNombre: clientes.find((c) => c.id === ultimo.clienteId).nombre, pedidoId: ultimo.id, estado: 'Pagada',
    items: ultimo.items.map((it) => ({ id: id('fi'), descripcion: `${it.nombre}: ${it.contenido.map((c) => `${c.cantidad} ${c.nombre}`).join(', ')}`, cantidad: it.cantidad, precio: it.precio })),
    descuento: 0, descuentoTipo: '$', impuesto: 0, notas: 'Pagado con ATH Móvil.', ...D }];

  const compras = [
    { id: id('com'), fecha: sumarDias(hoy, -2), proveedor: 'Supermercado El Roble', numero: 'ER-4471', estado: 'confirmada', foto: '', notas: '', ...D,
      lineas: [[I.mascarpone, 1, 'kg', 12.9], [I.choco, 0.5, 'kg', 8.5], [I.pistacho, 0.5, 'kg', 14.9], [I.biscoff, 0.5, 'kg', 5.8]].map(([i, cantidad, unidad, total]) => ({ id: id('cl'), ingredienteId: i.id, cantidad, unidad, total })) },
    { id: id('com'), fecha: sumarDias(hoy, -18), proveedor: 'Distribuidora de empaques', numero: 'DE-102', estado: 'confirmada', foto: '', notas: '', ...D,
      lineas: [[I.caja4, 20, 'u', 24], [I.caja6, 15, 'u', 22.5], [I.cinta, 30, 'u', 10.5]].map(([i, cantidad, unidad, total]) => ({ id: id('cl'), ingredienteId: i.id, cantidad, unidad, total })) },
  ];
  const producciones = [
    { id: id('prod'), recetaId: R.pistache.id, nombre: 'Carré Pistache', unidades: 24, fecha: sumarDias(hoy, -4), lote: 'LP-023', multiplicador: 1, obtenidas: 23, notas: '1 pieza con borde irregular (merma).', estado: 'Finalizada', pasosHechos: R.pistache.pasos.map((p) => p.id), consumo: [], costo: 17.46, ...D },
  ];
  const tareas = [
    { id: id('t'), texto: 'Planificar producción semanal', hecho: true, ...D },
    { id: id('t'), texto: 'Realizar compra de ingredientes', hecho: false, ...D },
    { id: id('t'), texto: 'Actualizar stock de empaques', hecho: false, ...D },
    { id: id('t'), texto: 'Preparar próximos pedidos', hecho: false, ...D },
  ];
  const equipos = [
    { id: id('eq'), nombre: 'Derretidora de chocolate', costo: 450, ...D },
    { id: id('eq'), nombre: 'Moldes de silicona', costo: 180, ...D },
    { id: id('eq'), nombre: 'Refrigeración adicional', costo: 1200, ...D },
  ];
  const insumos = [
    { id: id('fvc'), nombre: 'Mascarpone', usoMensual: 80, usoUnidad: 'oz', densidad: '', ...D, opciones: [
      { id: id('op'), nombre: 'Compra 8 oz', tipo: 'compra', cantidad: 8, unidad: 'oz', precio: 7.52 },
      { id: id('op'), nombre: 'Compra 5 lb', tipo: 'compra', cantidad: 5, unidad: 'lb', precio: 50.4 },
      { id: id('op'), nombre: 'Fabricación propia', tipo: 'fabricar', cantidad: 80, unidad: 'oz', precio: 32.8, detalle: 'Crema + ácido cítrico + tiempo' }] },
    { id: id('fvc'), nombre: 'Crema de pistacho', usoMensual: 2, usoUnidad: 'kg', densidad: '', ...D, opciones: [
      { id: id('op'), nombre: 'Frasco 200 g', tipo: 'compra', cantidad: 200, unidad: 'g', precio: 6.9 },
      { id: id('op'), nombre: 'Cubeta 1 kg', tipo: 'compra', cantidad: 1, unidad: 'kg', precio: 18 },
      { id: id('op'), nombre: 'Fabricación propia', tipo: 'fabricar', cantidad: 1, unidad: 'kg', precio: 14.5, detalle: 'Pistacho pelado + chocolate blanco' }] },
  ];
  return { ingredientes, compras, recetas, lab, producciones, colecciones, cajas, clientes, pedidos, facturas, tareas, equipos, insumos };
}
