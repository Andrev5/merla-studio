# Guía: conectar MERLA Studio a Supabase (2 usuarios privados) y publicarla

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
2. Abre el archivo `supabase/esquema.sql`, **cambia los dos correos** de ejemplo por los vuestros (en minúsculas) y pega todo el contenido.
3. Pulsa **Run**. Debe decir *Success*.

Qué hace: crea una tabla para los datos de la app, una lista con vuestros 2 correos y reglas de seguridad: **solo esos dos correos pueden leer o escribir**. Cualquier otra persona, aunque tenga la dirección de la app, no ve nada.

## 3. Crear los dos usuarios y cerrar el registro
1. **Authentication → Users → Add user → Create new user**: tu correo y una contraseña. Marca *Auto Confirm User*. Repite para tu esposo.
2. **Authentication → Sign In / Providers**: desactiva **Allow new users to sign up**. Así nadie más puede crear cuenta.
3. **Authentication → URL Configuration**: en *Site URL* pon la dirección donde publicarás la app (paso 4; puedes volver luego). Necesario para el «enlace de acceso» por correo.
4. **Project Settings → API**: copia la **Project URL** y la clave **anon public**. (No copies ni compartas la `service_role`).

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

## 5. Instalar la app en los teléfonos
- **iPhone**: abre la dirección en **Safari** → botón Compartir → **Añadir a pantalla de inicio**.
- **Android**: abre en **Chrome** → menú ⋮ → **Instalar app**.
- Entra con tu correo y contraseña. La sesión queda guardada en el teléfono.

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
| «Correo o contraseña incorrectos» | Revisa el usuario en Authentication → Users. |
| Entra pero no ve datos / error al guardar | El correo no está en `merla_autorizados` o está con mayúsculas. Ejecuta: `insert into public.merla_autorizados values ('tu@correo.com');` |
| La app no carga tras una semana sin uso | El proyecto Free se pausó: Supabase → *Restore project*. |
| Cambios que no aparecen en el otro teléfono | Recarga la app. Comprueba que el paso 2 terminó sin errores (incluye el tiempo real). |
