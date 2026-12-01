"""Prueba de punta a punta del inicio de sesión y la gestión de usuarios (Playwright),
contra el Supabase simulado de tests/supabase_simulado.py. Contraseñas SOLO de prueba.
Uso:
  1) python tests/supabase_simulado.py 8799
  2) Compilar apuntando al simulado y servir:
       VITE_SUPABASE_URL=http://127.0.0.1:8799 VITE_SUPABASE_ANON_KEY=prueba npx vite build --outDir dist-sb
       (cd dist-sb && python -m http.server 8771)
  3) python tests/e2e_acceso.py
Reinicia el simulado antes de cada ejecución (la prueba cambia contraseñas y crea usuarios)."""
import asyncio
from playwright.async_api import async_playwright
URL = 'http://127.0.0.1:8771/'
CLAVE_LC, CLAVE_AG = 'Prueba-LC-2026', 'Prueba-AG-2026'  # iguales a CLAVES_PRUEBA del simulado
res, errs = [], []
def ok(m, c, x=''): res.append(('OK    ' if c else 'FALLO ') + m + (f' · {x}' if x != '' else ''))

async def entrar(pg, u, c):
    await pg.fill('input[name=username]', u); await pg.fill('input[name=password]', c); await pg.click('button[type=submit]'); await pg.wait_for_timeout(900)
async def salir(pg):
    await pg.goto(URL + '#ajustes'); await pg.wait_for_timeout(600)
    await pg.click('aside >> text=Cerrar sesión'); await pg.click('[role=dialog] button:has-text("Salir")'); await pg.wait_for_timeout(800)
async def alerta(pg):
    l = pg.locator('[role=alert]'); return (await l.all_inner_texts()) if await l.count() else []
async def tarea(pg, x):
    await pg.goto(URL + '#inicio'); await pg.wait_for_timeout(800)
    return x in await pg.locator('input[aria-label="Texto de la tarea"]').evaluate_all('els => els.map(e => e.value)')
async def dialogo(pg): return pg.locator('[role=dialog]').last

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        pg = await ctx.new_page()
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(1200)

        ok('pantalla de acceso pide usuario y contraseña', await pg.is_visible('input[name=username]') and await pg.is_visible('input[name=password]'))
        ok('sin enlace por correo', not await pg.is_visible('text=Enviarme un enlace'))
        await entrar(pg, 'LCoronado', 'mala-clave')
        ok('contraseña incorrecta rechazada', 'Usuario o contraseña incorrectos.' in await alerta(pg), await alerta(pg))
        await entrar(pg, 'Linda Coronado', 'x12345678')
        ok('usuario con espacios rechazado sin llamar al servidor', any('sin espacios' in t for t in await alerta(pg)), await alerta(pg))
        await entrar(pg, 'lcoronado', CLAVE_LC)
        ok('LCoronado entra (sin distinguir mayúsculas)', await pg.is_visible('h1:has-text("Bienvenida, Linda")'))

        # datos guardados en la base de datos
        await pg.fill('input[aria-label="Nueva tarea"]', 'Pedir moldes'); await pg.press('input[aria-label="Nueva tarea"]', 'Enter'); await pg.wait_for_timeout(1200)
        await pg.reload(); await pg.wait_for_timeout(1500)
        ok('sesión se mantiene al recargar', await pg.is_visible('h1:has-text("Bienvenida, Linda")'))
        ok('dato guardado en la base de datos y recuperado', await tarea(pg, 'Pedir moldes'))

        # panel de usuarios
        await pg.goto(URL + '#ajustes'); await pg.wait_for_timeout(1200)
        tarjeta = pg.locator('#ajustes-acceso')
        txt = await tarjeta.inner_text()
        ok('panel lista LCoronado y AGiron', 'LCoronado' in txt and 'AGiron' in txt, txt.replace('\n', ' | ')[:160])
        ok('se marca como Administrador y «(tú)»', 'Administrador' in txt and '(tú)' in txt)

        # crear usuario: validaciones
        await tarjeta.locator('button:has-text("Nuevo usuario")').click(); d = await dialogo(pg)
        await d.locator('input').nth(0).fill('M Perez'); await d.locator('input').nth(1).fill('María'); await d.locator('input[type=password]').nth(0).fill('corta'); await d.locator('input[type=password]').nth(1).fill('corta')
        await pg.click('[role=dialog] >> button:has-text("Crear usuario")'); await pg.wait_for_timeout(300)
        t = await d.inner_text()
        ok('valida usuario y contraseña corta', 'Sin espacios ni acentos' in t and 'Mínimo 8 caracteres.' in t)
        await d.locator('input').nth(0).fill('MPerez'); await d.locator('input[type=password]').nth(0).fill('Temporal2026'); await d.locator('input[type=password]').nth(1).fill('Distinta2026')
        await pg.click('[role=dialog] >> button:has-text("Crear usuario")'); await pg.wait_for_timeout(300)
        ok('valida que las contraseñas coincidan', 'Las contraseñas no coinciden.' in await d.inner_text())
        await d.locator('input[type=password]').nth(1).fill('Temporal2026')
        await pg.click('[role=dialog] >> button:has-text("Crear usuario")'); await pg.wait_for_timeout(1200)
        ok('usuario MPerez creado y en la lista', not await pg.is_visible('[role=dialog]') and 'MPerez' in await tarjeta.inner_text())

        # duplicado
        await tarjeta.locator('button:has-text("Nuevo usuario")').click(); d = await dialogo(pg)
        await d.locator('input').nth(0).fill('mperez'); await d.locator('input').nth(1).fill('Otra'); await d.locator('input[type=password]').nth(0).fill('Temporal2026'); await d.locator('input[type=password]').nth(1).fill('Temporal2026')
        await pg.click('[role=dialog] >> button:has-text("Crear usuario")'); await pg.wait_for_timeout(1000)
        ok('usuario duplicado: muestra el error del servidor', 'ya existe' in await d.inner_text(), (await d.inner_text())[-80:].replace('\n', ' '))
        await pg.click('[role=dialog] >> button:has-text("Cancelar")'); await pg.wait_for_timeout(300)

        # restablecer contraseña de MPerez
        await pg.click('button[aria-label="Acciones de MPerez"]'); await pg.click('[role=menuitem]:has-text("Restablecer contraseña")'); d = await dialogo(pg)
        await d.locator('input[type=password]').nth(0).fill('Nueva2026x'); await d.locator('input[type=password]').nth(1).fill('Nueva2026x')
        await pg.click('[role=dialog] >> button:has-text("Cambiar contraseña")'); await pg.wait_for_timeout(1000)
        ok('contraseña de MPerez restablecida', not await pg.is_visible('[role=dialog]'))

        # en su propia fila solo puede editar
        await pg.click('button[aria-label="Acciones de LCoronado"]')
        items = await pg.locator('[role=menuitem]').all_inner_texts()
        ok('en tu propia fila no aparece Desactivar ni Restablecer', items == ['Editar'], items)
        await pg.keyboard.press('Escape')

        # editar a sí misma: rol bloqueado
        await pg.click('button[aria-label="Acciones de LCoronado"]'); await pg.click('[role=menuitem]:has-text("Editar")'); d = await dialogo(pg)
        ok('no puede cambiar su propio rol', await d.locator('select').nth(1).is_disabled())
        await d.locator('input').nth(0).fill('Linda C.'); await pg.click('[role=dialog] >> button:has-text("Guardar")'); await pg.wait_for_timeout(1200)
        ok('nombre propio cambiado y visible en el menú', await pg.is_visible('aside >> text=Linda C.'))

        # desactivar a MPerez
        await pg.click('button[aria-label="Acciones de MPerez"]'); await pg.click('[role=menuitem]:has-text("Desactivar")')
        await pg.click('[role=dialog] button:has-text("Desactivar")'); await pg.wait_for_timeout(1200)
        ok('MPerez desactivado', 'Desactivado' in await tarjeta.inner_text())

        # cambiar mi contraseña
        await tarjeta.locator('button:has-text("Cambiar mi contraseña")').click(); d = await dialogo(pg)
        await d.locator('input[type=password]').nth(0).fill('equivocada'); await d.locator('input[type=password]').nth(1).fill('OtraClave2026'); await d.locator('input[type=password]').nth(2).fill('OtraClave2026')
        await pg.click('[role=dialog] >> button:has-text("Cambiar contraseña")'); await pg.wait_for_timeout(1000)
        ok('cambiar mi contraseña: rechaza la actual incorrecta', 'La contraseña actual no es correcta.' in await d.inner_text())
        await d.locator('input[type=password]').nth(0).fill(CLAVE_LC)
        await pg.click('[role=dialog] >> button:has-text("Cambiar contraseña")'); await pg.wait_for_timeout(1200)
        ok('cambiar mi contraseña: aceptada', not await pg.is_visible('[role=dialog]'))
        ok('sigue dentro tras cambiarla', await pg.is_visible('#ajustes-acceso'))

        # cerrar sesión y entrar con los demás
        await salir(pg)
        ok('cerrar sesión vuelve al acceso y recuerda el usuario', await pg.input_value('input[name=username]') == 'lcoronado')
        await entrar(pg, 'LCoronado', CLAVE_LC)
        ok('la contraseña antigua ya no sirve', 'Usuario o contraseña incorrectos.' in await alerta(pg))
        await entrar(pg, 'LCoronado', 'OtraClave2026')
        await pg.goto(URL + '#inicio'); await pg.wait_for_timeout(600)
        ok('entra con la contraseña nueva', await pg.is_visible('h1:has-text("Linda C.")'))
        await salir(pg)
        await entrar(pg, 'AGiron', CLAVE_AG)
        await pg.goto(URL + '#inicio'); await pg.wait_for_timeout(600)
        ok('AGiron entra y ve el dato compartido', await pg.is_visible('h1:has-text("Bienvenido, André")') and await tarea(pg, 'Pedir moldes'))
        await salir(pg)
        await entrar(pg, 'MPerez', 'Nueva2026x')
        ok('usuario desactivado no puede entrar', any('desactivada' in t for t in await alerta(pg)), await alerta(pg))

        # móvil: pantalla de acceso
        await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(300)
        ok('acceso sin desborde en móvil', await pg.evaluate('document.documentElement.scrollWidth') <= 390)
        await b.close()
    print('\n'.join(res))
    # Respuestas de error esperadas (contraseña incorrecta, sin tiempo real en el simulado…)
    ruido = [e for e in errs if not any(s in e for s in ('realtime', 'WebSocket', 'websocket', '404', '400 (Bad Request)', '401', '406', '422'))]
    print('ERRORES DE CONSOLA:', ruido or 'ninguno')
    print(f"TOTAL: {sum(r.startswith('OK') for r in res)}/{len(res)} OK")
asyncio.run(main())
