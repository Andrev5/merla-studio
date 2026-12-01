# MERLA Studio · Maison Merla

Aplicación web progresiva (PWA) **privada** para la gestión interna de Maison Merla: inventario, compras con lector de facturas, recetas y costos, MERLA Lab, producción, colecciones y «Arma tu caja», pedidos, facturas, finanzas y proyecciones. Diseñada primero para el teléfono y adaptada a computadora.

## Probar en tu computadora
```bash
npm install
npm run dev        # abre http://localhost:5173
npm test           # pruebas de cálculos (11)
npm run test:db    # pruebas de la base de datos en un PostgreSQL local (PGlite)
npm run build      # versión para publicar → carpeta dist/
```
Sin configuración, los datos se guardan en el navegador (con datos de ejemplo marcados) y no se piden contraseñas. Para tener la base de datos compartida e **inicio de sesión con usuario y contraseña**, sigue **GUIA_SUPABASE_VERCEL.md**.

## Usuarios e inicio de sesión (con Supabase)
- Cada persona entra con **usuario + contraseña**. Supabase Auth guarda las contraseñas cifradas; internamente cada usuario usa el correo `usuario@usuarios.merla-studio.app` (no es un buzón real).
- Perfiles y roles en la tabla `merla_usuarios` (`activo` + `rol`). Solo los usuarios activos ven datos (seguridad por filas):
  - **Administrador** (`admin`): todo, y además el módulo **Usuarios**: crear usuarios, asignar roles, restablecer contraseñas, dar de baja y reactivar cuentas.
  - **Miembro** (`miembro`): registra y edita todo.
  - **Visor** (`visor`): solo ve Inicio (stock y próximos pedidos), Inventario, Recetas, Producción, Colecciones y Pedidos. No ve Facturas, Finanzas ni Ajustes, ni compras, costos, precios, ventas o ganancias. La base de datos lo aplica también: `merla_guardar` lo rechaza y `merla_cargar` le entrega los datos sin la información financiera (`merla_vista_visor`); tampoco puede leer las tablas directamente.
- La gestión de usuarios la ejecuta la función del servidor `supabase/functions/merla-usuarios`, porque necesita la clave de servicio, que nunca va en la app. Las demás personas ven **Mi cuenta** para cambiar su contraseña.
- Los dos primeros administradores se crean una sola vez: guía, paso 3.
- **Las contraseñas nunca se guardan en el repositorio.**
- Prueba del acceso sin un Supabase real: `tests/supabase_simulado.py` + `tests/e2e_acceso.py` (instrucciones dentro del archivo; usa contraseñas ficticias).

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
│   └── adapters/           local.js (este dispositivo) · supabase.js (sincronizado, usuarios con contraseña)
└── modules/                Dashboard · Inventario · Recetas (+Lab) · Producción · Colecciones (+Arma tu caja)
                            · Pedidos (+Clientes, Calendario) · Facturas (+Reportes, Exportar) · Finanzas
                            · Ajustes · Usuarios (roles; permisos en lib/permisos.js)
public/  icons/ (emblema)  img/ (fotos)  ocr/ (lector de facturas)
supabase/
├── esquema.sql             usuarios y regla de acceso (seguridad por filas)
├── tablas.sql              tablas del negocio + merla_guardar / merla_cargar + migración
├── primeros-usuarios.sql   perfiles de los dos primeros administradores
└── functions/merla-usuarios/  función del servidor: crear usuarios, contraseñas, activar/desactivar
```

### Modelo de datos
Colecciones (todas con crear/editar/duplicar/eliminar): `ingredientes`, `compras`, `recetas`, `lab`, `producciones`, `colecciones`, `cajas`, `clientes`, `pedidos`, `facturas`, `tareas`, `equipos`, `insumos`. Documentos: `ajustes`, `proyeccion`, `simulador`.

En Supabase cada colección es una tabla con columnas tipadas y relaciones (las listas internas —líneas de compra, ingredientes y pasos de receta, productos de pedido, líneas de factura— van en tablas hijas). La app usa `merla_cargar()` y `merla_guardar(cambios)` (ver `supabase/tablas.sql`); la columna `extra` de cada tabla conserva cualquier campo sin columna propia. `npm run test:db` comprueba que todos los datos de ejemplo vuelven idénticos.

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
