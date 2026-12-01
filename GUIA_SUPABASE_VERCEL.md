# Guía: conectar MERLA Studio a Supabase (usuarios con contraseña) y publicarla

Tiempo estimado: 30–45 minutos. No necesitas programar: solo copiar, pegar y hacer clic.

> **Antes de empezar — costos (consultados en noviembre de 2026)**
> - **Supabase Free**: 0 USD. Base de datos de 500 MB y 1 GB de archivos, de sobra para dos personas. **El proyecto se pausa si pasa una semana sin uso**; se reactiva a mano desde el panel. No incluye copias automáticas: descarga un respaldo JSON de vez en cuando (Ajustes → Exportar y respaldo). Plan Pro: 25 USD/mes, sin pausas.
> - **Vercel Hobby (gratis)** es solo para uso **personal y no comercial**. Una herramienta interna de un negocio cuenta como uso comercial, así que en Vercel corresponde el plan **Pro (20 USD/mes)**.
> - **Alternativa gratuita que sí permite uso comercial: Cloudflare Pages.** Los pasos están en el punto 4B. Es la opción que te recomiendo para empezar sin costo.

---

## 1. Crear el proyecto en Supabase
1. Entra en **supabase.com** → *Start your project* → crea una cuenta (con tu correo o GitHub).
2. *New project*: nombre `merla-studio`, una contraseña fuerte para la base de datos (guárdala), región **East US (North Virginia)**, plan **Free**.
3. Espera 1–2 minutos a que el proyecto esté listo.

## 2. Crear la base de datos privada
1. Menú izquierdo → **SQL Editor** → *New query*.
2. Abre el archivo `supabase/esquema.sql`, copia todo el contenido, pégalo y pulsa **Run**. Debe decir *Success*.
3. *New query* otra vez: pega todo `supabase/tablas.sql` y pulsa **Run**.

Qué hace:
- `esquema.sql`: la tabla de usuarios (`merla_usuarios`) y la regla de acceso: **solo los usuarios activos pueden leer o escribir**. Cualquier otra persona, aunque tenga la dirección de la app, no ve nada.
- `tablas.sql`: una tabla por cada tipo de dato, visibles en **Table Editor**:

| Módulo | Tablas |
|---|---|
| Inventario | `ingredientes`, `compras` → `compra_lineas`, `insumos` → `insumo_opciones`, `equipos` |
| Recetas | `recetas` → `receta_ingredientes`, `receta_empaques`, `receta_pasos`; `lab_pruebas`; `producciones` → `produccion_consumo` |
| Colecciones | `colecciones`, `cajas` |
| Pedidos | `clientes`, `pedidos` → `pedido_items` → `pedido_item_contenido` |
| Facturas | `facturas` → `factura_lineas` |
| Otros | `tareas`, `merla_documentos` (ajustes, proyección, simulador) |

La app guarda a través de la función `merla_guardar`, que escribe cada registro con todas sus líneas en una sola operación (o todo o nada). Las tablas se pueden **consultar** libremente (Table Editor o SQL), pero los cambios hazlos desde la app. Si vienes de una versión anterior, `tablas.sql` pasa tus datos a las tablas nuevas y conserva la tabla antigua como `merla_registros_antiguo`.

## 3. Crear los dos primeros usuarios y cerrar el registro
En MERLA Studio cada persona entra con un **usuario** y una **contraseña**. Supabase necesita un correo por cuenta, así que se usa uno interno con la forma `usuario@usuarios.merla-studio.app` (en minúsculas). No es un buzón real y nunca recibe correos.

1. **Authentication → Users → Add user → Create new user**, y marca **Auto Confirm User**:
   - Correo `lcoronado@usuarios.merla-studio.app` → contraseña de LCoronado.
   - Correo `agiron@usuarios.merla-studio.app` → contraseña de AGiron.

   Las contraseñas se escriben **solo ahí**: nunca en archivos del proyecto ni en GitHub.
2. **SQL Editor → New query**: pega el contenido de `supabase/primeros-usuarios.sql` y pulsa **Run**. Al final debe mostrar las dos filas (LCoronado y AGiron, rol *admin*).
3. **Authentication → Sign In / Providers**: desactiva **Allow new users to sign up**. Así nadie puede crearse una cuenta por su cuenta; los usuarios nuevos los crea un administrador desde la app.
4. **Project Settings → API**: copia la **Project URL** y la clave **anon public**. (No copies ni compartas la `service_role`).

## 3B. Publicar la función de usuarios (para crear usuarios desde la app)
Crear usuarios, restablecer contraseñas y desactivar cuentas necesita permisos de administrador de Supabase, que no pueden estar dentro de la app. Por eso lo hace una pequeña función en el servidor.

1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nombre: **`merla-usuarios`** (exactamente así).
3. Borra el código de ejemplo, pega el contenido de `supabase/functions/merla-usuarios/index.ts` y pulsa **Deploy function**.
4. No hace falta configurar claves: Supabase le da sola `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`.

Si cambias el código de la función (por ejemplo, al añadir un rol), repite estos pasos sobre la función existente: ábrela en **Edge Functions → Code**, pega el archivo nuevo y pulsa **Deploy**.

Desde ese momento, un administrador tiene el módulo **Usuarios** en el menú y puede:
- **Nuevo usuario**: usuario, nombre, rol y contraseña inicial.
- **Restablecer contraseña** de otra persona (por ejemplo, si la olvidó).
- **Dar de baja / Reactivar**: la persona ya no puede entrar, pero sus registros se conservan. Las cuentas dadas de baja se ven en el filtro «De baja».
- Cambiar nombre, saludo o rol. Siempre debe quedar al menos un administrador activo.

Roles:
| Rol | Qué puede hacer |
|---|---|
| Administrador | Todo, y además gestionar usuarios |
| Miembro | Registrar y editar todo |
| Visor | Solo ver inventario (sin costos), recetas, producción, colecciones y pedidos. Sin Facturas, Finanzas, Ajustes, compras, precios ni costos; en Inicio no ve inversión, ventas ni ganancia |

Las demás personas ven **Mi cuenta**, donde pueden cambiar su contraseña.

## 4A. Publicar en Vercel
1. Sube la carpeta del proyecto a un repositorio **privado** de GitHub (en github.com → *New repository* → *uploading an existing file*, o con GitHub Desktop).
2. En **vercel.com** → *Add New → Project* → importa el repositorio. Vercel detecta Vite solo.
3. En *Environment Variables* añade:
   - `VITE_SUPABASE_URL` = la Project URL
   - `VITE_SUPABASE_ANON_KEY` = la clave anon
4. *Deploy*. Obtendrás una dirección `https://merla-studio-xxxx.vercel.app`.
5. Recuerda: para un negocio, Vercel exige el plan Pro.

## 4B. Publicar gratis en Cloudflare Pages (recomendado para empezar)
1. Sube el proyecto a un repositorio privado de GitHub (igual que arriba).
2. **dash.cloudflare.com** → *Workers & Pages* → *Create* → *Pages* → *Connect to Git* → elige el repositorio.
3. *Framework preset*: **Vite** · *Build command*: `npm run build` · *Build output directory*: `dist`.
4. *Environment variables*: las mismas dos (`VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`).
5. *Save and Deploy*. Dirección: `https://merla-studio.pages.dev`.

Cada vez que cambies algo en GitHub, la app se vuelve a publicar sola.

## 4C. Publicar en GitHub Pages (la opción elegida)
El archivo `.github/workflows/publicar.yml` ya está en el proyecto: en cada cambio a `main` ejecuta las pruebas, compila la app conectada a Supabase y la publica.
1. GitHub Pages gratis exige que el repositorio sea **público**: GitHub → repositorio → **Settings → General → Danger Zone → Change visibility → Public**. El código no contiene contraseñas ni claves secretas; los datos siguen protegidos en Supabase.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. **Actions → Publicar en GitHub Pages → Run workflow** (o sube cualquier cambio).
4. Dirección: `https://andrev5.github.io/merla-studio/`.

Las condiciones de GitHub Pages no están pensadas para herramientas comerciales; si el negocio crece, pásate a Cloudflare Pages (4B).

## 5. Instalar la app en los teléfonos
- **iPhone**: abre la dirección en **Safari** → botón Compartir → **Añadir a pantalla de inicio**.
- **Android**: abre en **Chrome** → menú ⋮ → **Instalar app**.
- Entra con tu **usuario** (por ejemplo `LCoronado`; no distingue mayúsculas) y tu contraseña. La sesión queda guardada en el teléfono.

## 6. Pasar tus datos actuales (si ya usaste la versión local)
1. En la versión local: **Ajustes → Exportar y respaldo → Descargar respaldo**.
2. En la app ya conectada: **Ajustes → Importar respaldo** → elige el archivo. Se sube a Supabase y lo verán los dos.
3. Si empezáis de cero: **Ajustes → Borrar ejemplos** (o «Cargar ejemplos» para probar).

## 7. Cómo funciona la sincronización
- Cada cambio se guarda en Supabase al momento (verás «Sincronizado con Supabase» en el menú).
- Si los dos tenéis la app abierta, los cambios del otro aparecen en pocos segundos.
- Si dos personas editan **el mismo registro a la vez**, gana el último guardado; registros distintos no se pisan.
- Sin conexión, la app abre (es una PWA), pero los cambios necesitan internet para guardarse en Supabase.

## 8. Lector de facturas (Ajustes → Escaneo de facturas)
Hay dos modos y se eligen en Ajustes, sin tocar código:

**Lector gratuito (por defecto).** Funciona dentro del teléfono (Tesseract, español e inglés), sin claves ni costo. La primera vez descarga unos 15 MB y luego queda guardado. Lee fotos y PDF (si el PDF es digital, toma el texto directamente; si es escaneado, lee hasta 3 páginas).

**Lectura con IA (opcional, más precisa).**
1. Crea una clave: Gemini en aistudio.google.com → *Get API key*; Claude en console.anthropic.com → *API Keys*.
2. En el panel del proveedor, pon un **límite de gasto mensual** bajo.
3. En MERLA Studio → Ajustes → Escaneo de facturas: elige el proveedor y pega la clave (queda enmascarada).
4. La clave se guarda **solo en ese teléfono**: no se sube a Supabase ni va en los respaldos. Cada persona la pega en su propio teléfono.
5. Si la IA falla (sin internet, clave vencida), la app usa el lector gratuito si está encendido.

Nota de seguridad: con IA, la foto de la factura viaja directo del teléfono al proveedor elegido. Como la app es privada y la clave vive solo en vuestros dispositivos, el riesgo es bajo; si algún día la app tuviera más usuarios, conviene mover la llamada a una Supabase Edge Function para que la clave quede en el servidor.

En ambos modos se abre una **pantalla de revisión**: cada fila se puede renombrar, vincular a un ingrediente (buscador con autocompletado) o crear uno nuevo en el momento, corregir cantidad, unidad, precio y vencimiento, o eliminar (artículos personales). «Agregar ítem manual» añade lo que la foto no leyó. Al confirmar: suma al inventario, recalcula el costo promedio, actualiza el vencimiento y registra el gasto en Finanzas → Gastos y compras. Además, la app aprende cómo aparece cada producto en la factura (alias).

## Problemas frecuentes
| Síntoma | Solución |
|---|---|
| «Usuario o contraseña incorrectos» | Revisa en Authentication → Users que exista `usuario@usuarios.merla-studio.app` (en minúsculas). Un administrador puede restablecer la contraseña desde Ajustes. |
| «Tu cuenta no tiene acceso a MERLA Studio» | La cuenta existe en Authentication pero no tiene perfil. Ejecuta `supabase/primeros-usuarios.sql`, o crea los usuarios nuevos desde la app (Ajustes → Usuarios y acceso). |
| «Esta cuenta está desactivada» | Un administrador debe reactivarla en Usuarios → filtro «De baja» → Reactivar. |
| Un usuario creado como Visor aparece como Miembro | La función del servidor es la versión anterior: vuelve a publicarla (paso 3B). |
| «new row … violates check constraint merla_usuarios_rol_check» | Falta actualizar la base de datos: ejecuta de nuevo `esquema.sql` y después `tablas.sql`. |
| «No se pudo contactar con la función merla-usuarios» | La función no está publicada o tiene otro nombre: repite el paso 3B. |
| La app no carga tras una semana sin uso | El proyecto Free se pausó: Supabase → *Restore project*. |
| Cambios que no aparecen en el otro teléfono | Recarga la app. Comprueba que el paso 2 terminó sin errores (incluye el tiempo real). |
