# MERLA Studio · Maison Merla

Aplicación web progresiva (PWA) **privada** para la gestión interna de Maison Merla: inventario, compras con lector de facturas, recetas y costos, MERLA Lab, producción, colecciones y «Arma tu caja», pedidos, facturas, finanzas y proyecciones. Diseñada primero para el teléfono y adaptada a computadora.

## Probar en tu computadora
```bash
npm install
npm run dev        # abre http://localhost:5173
npm test           # pruebas de cálculos (9)
npm run build      # versión para publicar → carpeta dist/
```
Sin configuración, los datos se guardan en el navegador (con datos de ejemplo marcados). Para que los dos teléfonos compartan datos, sigue **GUIA_SUPABASE_VERCEL.md**.

## Arquitectura
```
src/
├── App.jsx                 estructura: barra lateral burdeos (escritorio), menú inferior (móvil), acceso
├── main.jsx                arranque y elección del almacenamiento
├── components/ui.jsx       sistema visual Maison Merla (botones, tarjetas, modales, menús, emblema)
├── lib/
│   ├── calc.js             TODOS los cálculos (puros y probados): unidades, costos, márgenes,
│   │                       compras, producción, cajas, facturas, KPIs, proyecciones, inversión
│   ├── recibo.js           lector de facturas en el dispositivo + interpretación de líneas
│   └── exportar.js         CSV, descargas, textos para WhatsApp
├── data/
│   ├── store.jsx           estado + operaciones (crear, editar, duplicar, eliminar, transacciones)
│   ├── seed.js             datos de ejemplo (marcados demo: true)
│   └── adapters/           local.js (este dispositivo) · supabase.js (sincronizado, 2 correos)
└── modules/                Dashboard · Inventario · Recetas (+Lab) · Producción · Colecciones (+Arma tu caja)
                            · Pedidos (+Clientes, Calendario) · Facturas (+Reportes, Exportar) · Finanzas · Ajustes
public/  icons/ (emblema)  img/ (fotos)  ocr/ (lector de facturas)
supabase/esquema.sql        base de datos privada con seguridad por filas
```

### Modelo de datos
Colecciones (todas con crear/editar/duplicar/eliminar): `ingredientes`, `compras`, `recetas`, `lab`, `producciones`, `colecciones`, `cajas`, `clientes`, `pedidos`, `facturas`, `tareas`, `equipos`, `insumos`. Documentos: `ajustes`, `proyeccion`, `simulador`.

- **Ingrediente**: nombre, categoría, unidad base (g/ml/u), cantidad, mínimo, costo por unidad base (promedio ponderado de compras), vencimiento, proveedor, densidad opcional, alias aprendidos.
- **Compra**: fecha, proveedor, número, foto, líneas (texto de factura, ingrediente, cantidad, unidad, total), estado borrador/confirmada. Confirmar suma al inventario una sola vez; «Corregir» revierte y reabre.
- **Receta**: foto, versión (Prueba 01…), rendimiento, ingredientes (cantidad + unidad), empaques, horas, tarifa, precio, pasos, activo en catálogo.
- **Producción**: receta, multiplicador, unidades planificadas, unidades obtenidas, pasos hechos, consumo descontado, costo.
- **Pedido**: número, cliente, fecha/hora, estado (Pendiente, Preparando, Listo, Entregado, Cancelado), productos o cajas con su contenido, descuento, pagado.
- **Factura**: número automático, cliente, líneas, descuento ($/%), impuesto %, notas, estado.

Ventas = pedidos **Entregados**. Ganancia = ventas − costo de producción según recetas. Inversión = compras confirmadas.

## Identidad
Burdeos `#440512`, crema `#F7EDDD` / `#FCF8F2`, oro envejecido `#C5A059`, salvia `#6B7A62`, lino `#C4B5A3`, cacao `#2E1D19`. Tipografías Cormorant Garamond, Pinyon Script y Montserrat (incluidas en la app, funcionan sin internet). El emblema floral está vectorizado en `src/assets/emblema.svg` y se usa en la barra lateral, las facturas y el ícono de la app.
Para texto secundario se usa `#6f5f52` (el lino puro no tiene contraste suficiente para leer; se reserva para bordes).

## Licencias
Tesseract.js (Apache 2.0), fuentes SIL OFL, Lucide (ISC), Recharts (MIT), Supabase JS (MIT).
