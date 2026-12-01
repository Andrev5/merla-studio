"""Prueba de punta a punta de MERLA Studio en Chrome (Playwright).
Uso: npm run build && (cd dist && python3 -m http.server 8770) y luego  python3 tests/e2e.py [ruta_chrome]"""
import sys, asyncio, json
from playwright.async_api import async_playwright
URL = 'http://localhost:8770/'
CHROME = sys.argv[1] if len(sys.argv) > 1 else None
res, errs = [], []
def ok(m, c, x=''):
    res.append(('OK    ' if c else 'FALLO ') + m + (f' · {x}' if x != '' else ''))
async def stock(pg, nombre):
    await pg.wait_for_timeout(400)
    return await pg.evaluate("n => JSON.parse(localStorage.getItem('merla-studio-v1')).ingredientes.find(i => i.nombre === n)?.stock", nombre)
async def st(pg, expr):
    await pg.wait_for_timeout(400)
    return await pg.evaluate(f"(() => {{ const s = JSON.parse(localStorage.getItem('merla-studio-v1')); return {expr}; }})()")
async def ir(pg, r): await pg.evaluate(f"location.hash='{r}'"); await pg.wait_for_timeout(350)

async def main():
    async with async_playwright() as p:
        b = await (p.chromium.launch(executable_path=CHROME, args=['--no-sandbox']) if CHROME else p.chromium.launch())
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        pg = await ctx.new_page()
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("window.__abiertos=[]; window.open=(u)=>{window.__abiertos.push(u); return null}; window.__impresiones=0; window.print=()=>{window.__impresiones++}")
        await pg.goto(URL); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(500)
        await pg.click('text=Linda'); await pg.wait_for_selector('h1:has-text("Bienvenida, Linda")'); ok('acceso y saludo', True)
        ok('5 KPIs en inicio', await pg.locator('main .grid >> nth=0').locator(':scope > *').count() == 5)
        await pg.click('text=7 días'); ok('selector de rango', await pg.is_visible('text=Últimos 7 días'))
        # tareas CRUD
        await pg.fill('input[aria-label="Nueva tarea"]', 'Comprar cintas'); await pg.press('input[aria-label="Nueva tarea"]', 'Enter'); await pg.wait_for_timeout(250)
        ok('tarea creada', await st(pg, "s.tareas.some(t => t.texto === 'Comprar cintas')"))

        # ---------- Inventario: CRUD ----------
        await ir(pg, 'inventario')
        await pg.click('button:has-text("Nuevo")'); await pg.fill('[role=dialog] input >> nth=0', 'Vainilla'); await pg.select_option('[role=dialog] select >> nth=1', 'ml')
        await pg.fill('[role=dialog] input[type=number] >> nth=0', '100'); await pg.fill('[role=dialog] input[type=number] >> nth=1', '50'); await pg.fill('[role=dialog] input[type=number] >> nth=2', '0.12')
        await pg.click('[role=dialog] >> text=Guardar'); await pg.wait_for_timeout(250)
        ok('ingrediente creado', await stock(pg, 'Vainilla') == 100)
        await pg.click('text=Vainilla'); await pg.fill('[role=dialog] input[type=number] >> nth=0', '40'); await pg.click('[role=dialog] >> text=Guardar'); await pg.wait_for_timeout(250)
        ok('ingrediente editado (queda bajo mínimo)', await stock(pg, 'Vainilla') == 40)
        await pg.click('button[aria-pressed]:has-text("Stock bajo")'); ok('filtro stock bajo', await pg.is_visible('td >> text=Vainilla'))
        await pg.locator('button[aria-label="Acciones de Vainilla"]:visible').first.click(); await pg.click('[role=menuitem]:has-text("Duplicar")'); await pg.wait_for_timeout(200)
        ok('ingrediente duplicado', await st(pg, "s.ingredientes.some(i => i.nombre === 'Vainilla (copia)')"))
        await pg.click('button:has-text("Todos")')
        await pg.locator('button[aria-label="Acciones de Vainilla (copia)"]:visible').first.click(); await pg.click('[role=menuitem]:has-text("Eliminar")'); await pg.click('[role=dialog] button:has-text("Eliminar")'); await pg.wait_for_timeout(200)
        ok('ingrediente eliminado', not await st(pg, "s.ingredientes.some(i => i.nombre === 'Vainilla (copia)')"))

        # ---------- Compra manual + corregir ----------
        await pg.click('text=Compras y facturas'); await pg.click('text=Registrar a mano')
        await pg.fill('[role=dialog] input[list=proveedores]', 'Costco')
        await pg.fill('[role=dialog] input[role=combobox] >> nth=0', 'cacao'); await pg.click('[role=option]:has-text("Cacao en polvo")')
        await pg.fill('[role=dialog] input[type=number] >> nth=0', '1'); await pg.select_option('[role=dialog] select >> nth=0', 'lb'); await pg.fill('[role=dialog] input[type=number] >> nth=1', '9.07')
        antes = await stock(pg, 'Cacao en polvo')
        await pg.click('[role=dialog] button:has-text("Confirmar")'); await pg.wait_for_timeout(300)
        despues = await stock(pg, 'Cacao en polvo'); ok('compra suma 1 lb = 453.59 g', abs(despues - antes - 453.59) < 0.01, f'{antes}→{despues}')
        costo = await st(pg, "s.ingredientes.find(i => i.nombre === 'Cacao en polvo').costo"); ok('costo promedio ponderado', abs(costo - round((10*0.03 + 9.07)/463.59, 4)) < 1e-4, costo)
        await pg.click('button[aria-label="Acciones de compra "] >> nth=0'); await pg.click('[role=menuitem]:has-text("Corregir")'); await pg.click('[role=dialog] button:has-text("Revertir y editar")'); await pg.wait_for_timeout(300)
        ok('corregir revierte el stock', await stock(pg, 'Cacao en polvo') == antes)
        await pg.fill('[role=dialog] input[type=number] >> nth=0', '2'); await pg.click('[role=dialog] button:has-text("Confirmar")'); await pg.wait_for_timeout(300)
        ok('compra corregida a 2 lb', abs(await stock(pg, 'Cacao en polvo') - antes - 907.18) < 0.01)

        # ---------- Compra: autocompletar, crear ingrediente en el momento, vencimiento, quitar ítem ----------
        await pg.click('text=Registrar a mano')
        await pg.fill('[role=dialog] input[list=proveedores]', 'Econo')
        await pg.fill('[role=dialog] input[placeholder^="Ej.: HARINA"] >> nth=0', 'FRESAS LIOFILIZADAS 100G')
        await pg.fill('[role=dialog] input[role=combobox] >> nth=0', 'fresas liofilizadas'); await pg.click('[role=option]:has-text("Crear ingrediente")')
        ok('crear ingrediente desde la compra (nombre precargado)', await pg.input_value('[role=dialog] >> nth=-1 >> input >> nth=0') == 'Fresas Liofilizadas')
        await pg.locator('[role=dialog]').last.locator('button:has-text("Guardar")').click(); await pg.wait_for_timeout(250)
        ok('ingrediente nuevo vinculado a la fila', await pg.input_value('[role=dialog] input[role=combobox] >> nth=0') == 'Fresas Liofilizadas')
        await pg.fill('[role=dialog] input[type=number] >> nth=0', '100'); await pg.fill('[role=dialog] input[type=number] >> nth=1', '8.50')
        await pg.fill('[role=dialog] input[type=date] >> nth=1', '2027-03-15')
        await pg.click('[role=dialog] button:has-text("Agregar ítem manual")')
        await pg.fill('[role=dialog] input[placeholder^="Ej.: HARINA"] >> nth=1', 'CHICLE (personal)')
        ok('ítem manual agregado', await pg.locator('[role=dialog] input[role=combobox]').count() == 2)
        await pg.click('[role=dialog] button[aria-label="Eliminar ítem 2"]:visible')
        ok('ítem personal eliminado', await pg.locator('[role=dialog] input[role=combobox]').count() == 1)
        await pg.click('[role=dialog] button:has-text("Confirmar compra")'); await pg.wait_for_timeout(300)
        f = await st(pg, "s.ingredientes.find(i => i.nombre === 'Fresas Liofilizadas')")
        ok('compra confirmada: stock, costo/g y vencimiento', f and f['stock'] == 100 and abs(f['costo'] - 0.085) < 1e-4 and f['vence'] == '2027-03-15', f and (f['stock'], f['costo'], f['vence']))
        ok('alias aprendido del texto de la factura', 'fresas liofilizadas 100g' in (f or {}).get('alias', []))

        # ---------- Escanear con IA (Gemini simulado) ----------
        respuesta = {'comercio': 'Supermercado Econo', 'fecha': '2026-11-20', 'numero': 'F-88231', 'total': 22.92, 'lineas': [
            {'descripcion': 'MANTEQUILLA SIN SAL 1 LB', 'ingrediente': 'Mantequilla sin sal', 'cantidad': 1, 'unidad': 'lb', 'precio': 5.49},
            {'descripcion': 'AZUCAR BLANCA 4 LB', 'ingrediente': 'Azúcar', 'cantidad': 4, 'unidad': 'lb', 'precio': 3.79},
            {'descripcion': 'GOMA DE MASCAR', 'ingrediente': '', 'cantidad': 1, 'unidad': 'u', 'precio': 1.25}]}
        llamada = {}
        async def gemini(route):
            llamada['url'] = route.request.url; llamada['headers'] = route.request.headers; llamada['body'] = route.request.post_data_json
            await route.fulfill(status=200, content_type='application/json', body=json.dumps({'candidates': [{'content': {'parts': [{'text': json.dumps(respuesta)}]}}]}))
        await pg.route('https://generativelanguage.googleapis.com/**', gemini)
        await pg.evaluate("localStorage.setItem('merla-ia', JSON.stringify({proveedor:'gemini', apiKey:'clave-de-prueba', modelo:'', ocrLocal:true}))")
        await pg.click('button:has-text("Escanear factura")')
        ok('escáner indica IA activa', await pg.is_visible('[role=dialog] >> text=IA · Google Gemini'))
        await pg.set_input_files('[role=dialog] label:has-text("Subir foto o PDF") input', 'tests/fixtures/foto.png'); await pg.wait_for_timeout(1200)
        ok('IA: clave en cabecera, imagen enviada', llamada.get('headers', {}).get('x-goog-api-key') == 'clave-de-prueba' and 'inline_data' in json.dumps(llamada.get('body', {})), llamada.get('url', '')[:90])
        ok('IA: 3 productos leídos', await pg.locator('[role=dialog] input[role=combobox]').count() == 3)
        ok('IA: comercio y fecha precargados', await pg.input_value('[role=dialog] input[list=proveedores]') == 'Supermercado Econo' and await pg.input_value('[role=dialog] input[type=date] >> nth=0') == '2026-11-20')
        ok('IA: vinculación automática', await pg.input_value('[role=dialog] input[role=combobox] >> nth=0') == 'Mantequilla sin sal' and await pg.input_value('[role=dialog] input[role=combobox] >> nth=1') == 'Azúcar')
        await pg.click('[role=dialog] button[aria-label="Eliminar ítem 3"]:visible')
        mant0 = await stock(pg, 'Mantequilla sin sal')
        await pg.click('[role=dialog] button:has-text("Confirmar compra")'); await pg.wait_for_timeout(300)
        ok('IA: compra confirmada suma 1 lb de mantequilla', abs(await stock(pg, 'Mantequilla sin sal') - mant0 - 453.59) < 0.01)
        await pg.unroute('https://generativelanguage.googleapis.com/**')

        # ---------- PDF digital con el lector gratuito ----------
        await pg.evaluate("localStorage.setItem('merla-ia', JSON.stringify({proveedor:'ninguno', apiKey:'', modelo:'', ocrLocal:true}))")
        await pg.click('button:has-text("Escanear factura")')
        await pg.set_input_files('[role=dialog] label:has-text("Subir foto o PDF") input', 'tests/fixtures/recibo-digital.pdf'); await pg.wait_for_timeout(2500)
        n_pdf = await pg.locator('[role=dialog] input[role=combobox]').count()
        ok('PDF: 4 productos leídos sin IA', n_pdf == 4, n_pdf)
        ok('PDF: total y número detectados', await pg.input_value('[role=dialog] input[list=proveedores]') == 'SUPERMERCADO ECONO' and await pg.get_by_label('Nº de factura').input_value() == '88231')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)

        # ---------- Recetas y calculadora ----------
        await ir(pg, 'recetas'); await pg.click('h3:has-text("Carré Pistache")')
        await pg.fill('input[aria-label="Margen objetivo en porcentaje"]', '70')
        await pg.fill('aside input[type=number] >> nth=0', '2.50'); await pg.wait_for_timeout(200)
        margen = await pg.inner_text('aside .grid.grid-cols-2 >> nth=0'); ok('margen en tiempo real con precio 2.50', '58' in margen.replace(',', '.'), margen.replace('\n', ' '))
        await pg.click('button[aria-label="Sumar"] >> nth=0'); await pg.wait_for_timeout(200)
        ok('rendimiento 25 escala ingredientes', await st(pg, "s.recetas.find(r => r.nombre==='Carré Pistache' && r.version==='Prueba 01').ingredientes[0].cantidad") == 375)
        await pg.click('button[aria-label="Restar"] >> nth=0'); await pg.wait_for_timeout(150)
        # simulador de lote dentro de la receta
        await pg.fill('main input[aria-label="Unidades del lote"]', '36'); await pg.wait_for_timeout(200)
        ok('simulador: 36 u → ×1.5', await pg.locator('section:has-text("Simulador de lote") input[type=number]').first.input_value() == '1.5')
        ok('simulador: costo del lote visible', await pg.is_visible('text=Costo del lote'))
        ok('simulador no cambia la receta', await st(pg, "s.recetas.find(r => r.nombre==='Carré Pistache' && r.version==='Prueba 01').rendimiento") == 24)
        await pg.click('text=Nueva prueba'); await pg.wait_for_timeout(300)
        ok('nueva prueba = versión 02 + entrada en Lab', await st(pg, "s.recetas.some(r => r.nombre==='Carré Pistache' && r.version==='Prueba 02') && s.lab.some(l => l.nombre==='Carré Pistache' && l.prueba===2)"))
        await ir(pg, 'inicio'); await ir(pg, 'recetas'); await pg.click('[role=tab]:has-text("Merla Lab")')
        ok('cuaderno Lab visible', await pg.is_visible('text=Perle Tiramisù'))

        # ---------- Producción con multiplicador ----------
        await ir(pg, 'produccion'); await pg.select_option('main select >> nth=0', label='Carré Pistache · Prueba 01')
        await pg.click('button:has-text("×2")'); await pg.wait_for_timeout(200)
        ok('×2 → 48 unidades', await pg.input_value('input[aria-label="Unidades del lote"]') == '48')
        ok('stock insuficiente al duplicar', await pg.is_visible('text=Stock insuficiente'))
        await pg.click('button:has-text("×½")'); await pg.wait_for_timeout(200)
        ok('×½ → 12 unidades, sin faltantes', await pg.input_value('input[aria-label="Unidades del lote"]') == '12' and not await pg.is_visible('main >> text=Stock insuficiente'))
        await pg.fill('input[aria-label="Unidades del lote"]', '50'); await pg.wait_for_timeout(200)
        mult50 = await pg.locator('main input[type=number] >> nth=0').input_value()
        ok('objetivo 50 u → multiplicador automático ×2.083', mult50 == '2.083', mult50)
        ok('stock insuficiente indica cantidad exacta', await pg.is_visible('li:has-text("Faltan") >> nth=0'))
        await pg.fill('main input[type=number] >> nth=0', '1.5'); await pg.wait_for_timeout(200)
        ok('multiplicador libre 1.5 → 36 u', await pg.input_value('input[aria-label="Unidades del lote"]') == '36')
        await pg.click('button:has-text("×½")'); await pg.wait_for_timeout(200)
        ok('cantidades de receta escaladas', await pg.is_visible('td:has-text("180 g")'))
        b0 = await stock(pg, 'Biscoff triturada')
        await pg.click('text=Iniciar producción'); await pg.wait_for_timeout(300)
        for cb in await pg.query_selector_all('main input[type=checkbox]'): await cb.check()
        await pg.click('button:has-text("Finalizar producción")'); await pg.fill('[role=dialog] input[aria-label="Unidades obtenidas"]', '11'); await pg.click('[role=dialog] button:has-text("Finalizar y descontar")'); await pg.wait_for_timeout(300)
        ok('finalizar descuenta receta ×½ (180 g Biscoff)', abs(b0 - await stock(pg, 'Biscoff triturada') - 180) < 0.01)
        ok('unidades obtenidas registradas', await st(pg, "s.producciones.some(p => p.obtenidas === 11 && p.unidades === 12)"))
        lote = await st(pg, "s.producciones.find(p => p.obtenidas === 11 && p.unidades === 12)")
        ok('costo real del lote = ingredientes + empaque + mano de obra', lote['costoManoObra'] > 0 and abs(lote['costo'] - (lote['costoIngredientes'] + lote['costoEmpaque'] + lote['costoManoObra'])) < 0.011, (lote['costoIngredientes'], lote['costoEmpaque'], lote['costoManoObra'], lote['costo']))
        await pg.select_option('main select >> nth=0', label='Perle Tiramisù · Prueba 02'); await pg.wait_for_timeout(200)
        ok('Perle ya no tiene faltantes tras la compra de cacao', not await pg.is_visible('main >> text=Stock insuficiente'))

        # ---------- Arma tu caja → pedido ----------
        await ir(pg, 'colecciones'); await pg.click('button[role=radio]:has-text("6 porciones")')
        for nombre, n in [('Carré Pistache', 2), ('Carré Caramel', 2), ('Perle Tiramisù', 2)]:
            for _ in range(n): await pg.click(f'[aria-label="Porciones de {nombre}"] button[aria-label="Sumar"]')
        precios = await st(pg, "Object.fromEntries(s.recetas.filter(r=>r.activo).map(r=>[r.nombre, r.precio]))")
        esperado = 2*precios['Carré Pistache'] + 2*precios['Carré Caramel'] + 2*precios['Perle Tiramisù']
        ok('caja completa y precio automático', await pg.is_visible('text=Caja completa.') and await pg.is_visible(f'text=${esperado:.2f}'), esperado)
        await pg.click('button:has-text("Agregar al pedido")'); await pg.select_option('section select >> nth=0', label='Sofía R.')
        await pg.click('button:has-text("Crear pedido")'); await pg.wait_for_timeout(400)
        nuevo = await st(pg, "s.pedidos[s.pedidos.length-1]"); ok('pedido creado desde la caja', nuevo['items'][0]['precio'] == esperado and nuevo['estado'] == 'Pendiente', nuevo['numero'])
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)

        # ---------- Pedidos: estados, calendario, factura ----------
        caja6 = await stock(pg, 'Caja 6 porciones')
        sel = f'select[aria-label="Estado del pedido {nuevo["numero"]}"]'
        await pg.select_option(sel, 'Entregado'); await pg.wait_for_timeout(300)
        ok('entregado descuenta 1 caja de 6', await stock(pg, 'Caja 6 porciones') == caja6 - 1)
        await pg.click('button[role=radio]:has-text("Historial")'); await pg.wait_for_timeout(200)
        await pg.click('button[role=radio]:has-text("Calendario")'); ok('vista calendario', await pg.is_visible('text=Pedidos del'))
        await pg.click('button[role=radio]:has-text("Lista")')

        await ir(pg, 'facturas'); await pg.click('button:has-text("Desde un pedido")'); await pg.click(f'[role=dialog] button:has-text("{nuevo["numero"]}")'); await pg.wait_for_timeout(300)
        await pg.click('[role=dialog] button[role=radio]:has-text("%")'); await pg.fill('[role=dialog] input[type=number] >> nth=-2', '10'); await pg.wait_for_timeout(150)
        ok('factura con descuento 10 %', await pg.is_visible(f'[role=dialog] dd:has-text("${esperado*0.9:.2f}")'), f'{esperado*0.9:.2f}')
        await pg.click('[role=dialog] button:has-text("Guardar")'); await pg.click('[role=dialog] button:has-text("WhatsApp")')
        wa = await pg.evaluate('window.__abiertos.at(-1)'); ok('WhatsApp con resumen de factura', wa.startswith('https://wa.me/') and 'Total' in __import__('urllib.parse').parse.unquote(wa))
        await pg.click('[role=dialog] button:has-text("PDF")'); await pg.wait_for_timeout(400)
        ok('PDF: vista de impresión con diseño Maison Merla', await pg.evaluate('window.__impresiones') >= 1)
        await pg.keyboard.press('Escape')
        ok('numeración automática', await st(pg, "s.facturas.map(f=>f.numero).includes('MM-0002')"))
        await pg.click('[role=tab]:has-text("Exportar y respaldo")')
        async with pg.expect_download() as d: await pg.click('button:has-text("Descargar respaldo")')
        ok('respaldo JSON descargado', (await d.value).suggested_filename.endswith('.json'))
        async with pg.expect_download() as d: await pg.click('button:has-text("Inventario")')
        ok('CSV de inventario', (await d.value).suggested_filename.startswith('inventario'))

        # ---------- Finanzas ----------
        await ir(pg, 'finanzas'); await pg.click('button[role=radio]:has-text("12 meses")'); await pg.wait_for_timeout(200)
        ok('proyección 12 meses (tabla)', await pg.locator('table >> nth=0').locator('tbody tr').count() == 12)
        ok('gráfica historial + 3 escenarios', await pg.locator('.recharts-line').count() == 3)
        await pg.click('[role=tab]:has-text("Gastos")'); await pg.wait_for_timeout(200)
        ok('Finanzas → Gastos muestra compras confirmadas', await pg.is_visible('td:has-text("Supermercado Econo")') and await pg.is_visible('td:has-text("Econo") >> nth=0'))
        await pg.click('[role=tab]:has-text("Simulador")'); ok('simulador recuperación', await pg.is_visible('text=Recuperación estimada'))
        await pg.click('[role=tab]:has-text("Fabricar")'); ok('fabricar vs comprar', await pg.is_visible('text=ahorro al mes'))

        # ---------- Foto vista desde arriba ----------
        await ir(pg, 'colecciones')
        await pg.set_input_files('label[aria-label="Subir foto desde arriba de Carré Caramel"] input', 'tests/fixtures/vista-arriba.png'); await pg.wait_for_timeout(500)
        fa = await st(pg, "(s.recetas.find(r => r.nombre === 'Carré Caramel' && r.activo) || {}).fotoArriba || ''")
        ok('foto desde arriba desde «Arma tu caja» (PNG con transparencia, recorte cuadrado)', fa.startswith('data:image/png'))
        await ir(pg, 'recetas'); await pg.click('button:has-text("Nueva receta")'); await pg.wait_for_timeout(300)
        await pg.set_input_files('section:has-text("Vista en la caja") label:has-text("Subir foto desde arriba") input', 'tests/fixtures/vista-arriba.png'); await pg.wait_for_timeout(500)
        ok('receta nueva con su foto desde arriba', await st(pg, "s.recetas.some(r => r.nombre === 'Nueva receta' && (r.fotoArriba || '').startsWith('data:image'))"))
        await pg.click('section:has-text("Vista en la caja") button:has-text("Quitar foto")'); await pg.wait_for_timeout(200)
        ok('quitar foto vuelve al dibujo', await st(pg, "s.recetas.some(r => r.nombre === 'Nueva receta' && !r.fotoArriba)"))

        # ---------- Ajustes editables ----------
        await ir(pg, 'ajustes')
        await pg.fill('#ajustes-tarifas input >> nth=1', '65'); await pg.wait_for_timeout(200)
        await pg.fill('#ajustes-negocio input[maxlength="12"]', 'IVA'); await pg.wait_for_timeout(150)
        ok('modo local avisa de que no hay contraseñas', await pg.is_visible('#ajustes-acceso >> text=En modo local no hay contraseñas'))
        await pg.fill('#ajustes-acceso input >> nth=0', 'Linda C.'); await pg.wait_for_timeout(200)
        ok('nombre de la persona editable en modo local', await st(pg, "s.ajustes.usuarios[0].nombre === 'Linda C.'"))
        await pg.fill('#ajustes-acceso input >> nth=0', 'Linda'); await pg.wait_for_timeout(200)
        await pg.select_option('#ajustes-escaneo select', 'claude')
        ok('clave API enmascarada', await pg.get_attribute('#ajustes-escaneo input[placeholder="Pega tu clave aquí"]', 'type') == 'password')
        await pg.fill('#ajustes-escaneo input[placeholder="Pega tu clave aquí"]', 'sk-prueba'); await pg.click('button[aria-label="Mostrar clave"]')
        ok('clave visible al pulsar el ojo y guardada solo en el dispositivo', await pg.get_attribute('#ajustes-escaneo input[placeholder="Pega tu clave aquí"]', 'type') == 'text' and 'sk-prueba' in await pg.evaluate("localStorage.getItem('merla-ia')") and 'sk-prueba' not in await pg.evaluate("localStorage.getItem('merla-studio-v1')"))
        await pg.set_input_files('#ajustes-negocio input[type=file]', 'tests/fixtures/foto.png'); await pg.wait_for_timeout(400)
        ok('logo propio en el menú', await pg.locator('aside img').count() >= 1)
        await pg.select_option('#ajustes-negocio select', 'EUR'); await pg.wait_for_timeout(200)
        await ir(pg, 'recetas'); await pg.click('h3:has-text("Carré Caramel")')
        ok('margen objetivo por defecto desde Ajustes (65 %)', await pg.input_value('input[aria-label="Margen objetivo en porcentaje"]') == '65')
        ok('moneda EUR aplicada', '€' in await pg.inner_text('main aside'))
        await ir(pg, 'ajustes'); await pg.fill('#ajustes-textos input >> nth=0', 'Merla Laboratorio'); await pg.wait_for_timeout(200)
        await ir(pg, 'recetas'); ok('texto de sección editable (Merla Laboratorio)', await pg.is_visible('main p.font-script:has-text("Merla Laboratorio")') and await pg.is_visible('[role=tab]:has-text("Merla Laboratorio · desarrollos")'))
        await ir(pg, 'ajustes'); await pg.fill('#ajustes-textos input >> nth=0', 'Merla Lab')
        await ir(pg, 'ajustes'); await pg.select_option('#ajustes-negocio select', 'USD'); await pg.click('button:has-text("Volver al emblema floral")'); await pg.wait_for_timeout(200)

        # ---------- Ajustes: borrar ejemplos conserva lo propio ----------
        await ir(pg, 'ajustes'); await pg.click('button:has-text("Borrar ejemplos")'); await pg.click('[role=dialog] button:has-text("Borrar ejemplos")'); await pg.wait_for_timeout(300)
        ok('ejemplos borrados, lo propio conservado', await st(pg, "s.ingredientes.map(i => i.nombre).sort().join('|') === 'Fresas Liofilizadas|Vainilla' && s.ajustes.impuestoNombre === 'IVA'"))

        # ---------- Móvil 390: sin desbordes ----------
        m = await b.new_context(viewport={'width': 390, 'height': 844}); mp = await m.new_page()
        mp.on('pageerror', lambda e: errs.append(str(e)))
        await mp.goto(URL); await mp.evaluate("localStorage.clear(); localStorage.setItem('merla-usuario','u1')"); await mp.reload(); await mp.wait_for_timeout(500)
        for r in ['inicio', 'inventario', 'recetas', 'produccion', 'colecciones', 'pedidos', 'facturas', 'finanzas', 'ajustes']:
            await ir(mp, r); await mp.screenshot(path=f'/tmp/ms/m-{r}.png', full_page=True)
            w = await mp.evaluate('document.documentElement.scrollWidth'); ok(f'móvil sin desborde: {r}', w <= 390, w)
        await mp.click('nav button:has-text("Más")'); ok('menú Más', await mp.is_visible('[role=dialog] >> text=Finanzas'))
        await b.close()
    print('\n'.join(res)); print('ERRORES DE CONSOLA:', errs or 'ninguno')
async def seguro():
    try: await main()
    except Exception as e:
        print('\n'.join(res)); print('EXCEPCIÓN:', str(e).split('\n')[0]); print('ERRORES:', errs); sys.exit(1)
asyncio.run(seguro())
