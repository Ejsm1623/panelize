# Puesta en marcha del panel (piloto: digitizepanama.com)

Pasos únicos. Las claves nunca van al repositorio ni al chat: solo a Supabase y a Vercel.

## 1. Base de datos (Supabase → SQL Editor)

1. Abre **SQL Editor → New query**, pega `supabase/migrations/0001_inicio.sql` y pulsa **Run**. Repite con `0002_permisos.sql` y `0003_dominio_unico.sql`.
2. En **Authentication → Users → Add user**, crea tu usuario con tu correo.
3. Abre `supabase/alta-digitize.sql`, cambia `TU_CORREO@ejemplo.com` por tu correo y córrelo.

## 2. Correo con código de 6 dígitos (Supabase → Authentication)

1. **Emails → Templates → "Magic link or OTP"**: reemplaza el cuerpo por algo como
   ```html
   <h2>Tu código para entrar a Panelize</h2>
   <p>Escribe este código en el panel: <strong>{{ .Token }}</strong></p>
   <p>Vence en una hora. Si no lo pediste, ignora este correo.</p>
   ```
   Asunto sugerido: `Tu código de Panelize`.
2. **Emails → SMTP Settings** (enviar con Resend, recomendado: el correo de prueba de Supabase solo manda 2 por hora):
   - Host `smtp.resend.com`, puerto `465`, usuario `resend`
   - Contraseña: una API key de Resend (crea una nueva solo para esto, con permiso *Sending access*)
   - Remitente: `panel@digitizepanama.com`, nombre `Panelize`
3. **URL Configuration → Site URL**: `https://panel.digitizepanama.com`.

## 3. Proyecto en Vercel

1. **Add New → Project → Import** el repo `panelize` (framework Astro, se detecta solo).
2. **Environment Variables**: si conectaste la integración de Supabase en Vercel, ya crea `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` y el panel las usa. Si no, agrega (Production y Preview), desde Supabase → Project Settings → API Keys / Data API:
   - `PUBLIC_SUPABASE_URL` = la URL del proyecto (`https://<ref>.supabase.co`)
   - `PUBLIC_SUPABASE_PUBLISHABLE_KEY` = la clave *publishable* (`sb_publishable_...`)

   La clave publishable puede ser pública: lo que protege los datos son las reglas de la base. **Nunca** uses aquí la clave *secret*.
3. **Domains**: agrega `panel.digitizepanama.com`. Vercel te dará un registro CNAME para `panel`; agrégalo en el DNS de Hostinger (no toques MX ni TXT).

## 4. Probar

Abre `https://panel.digitizepanama.com`, escribe tu correo, copia el código y entra. Deberías ver tus 5 vistas y, dentro de cada una, sus textos e imágenes.

## 5. Publicar (editar, publicar y deshacer)

1. **Supabase → SQL Editor**: corre `supabase/migrations/0004_publicar.sql`. Crea la lectura de lo publicado, el bucket `medios` para fotos y la regla que deja subir fotos solo a quien edita el sitio.
2. **Id del sitio**: en Supabase → Table Editor → `sitios`, copia el `id` del sitio.
3. **Vercel → proyecto del sitio (digitize-panama) → Settings → Git → Deploy Hooks**: crea uno llamado `panelize` para la rama `master` y copia la URL.
4. **Vercel → proyecto del sitio → Environment Variables**: `PANELIZE_SITIO` = el id del paso 2 (Production). No es secreta.
5. **Vercel → proyecto `panelize` → Environment Variables**: `PZ_DEPLOY_HOOKS` = `{"<id del sitio>":"<URL del deploy hook>"}` (Production, **Sensitive**). Quien tenga esa URL puede reconstruir el sitio; no la compartas.
6. Redeploy de ambos proyectos.

Prueba: cambia un texto en el panel, pulsa **Publicar** y en 1 a 2 minutos se ve en el sitio. En **Versiones** puedes volver a una publicación anterior.

## 6. Automático desde la versión 0005

- **Migraciones**: el build de producción en Vercel corre `scripts/migrar.mjs` con `POSTGRES_URL_NON_POOLING` (lo pone la integración de Supabase). Aplica en orden los `.sql` pendientes de `supabase/migrations/` y los anota en `public._migraciones`. Si una falla, el build falla y queda la versión anterior. Ya no hay que pegar SQL a mano.
- **Cuentas**: después de las migraciones, el build corre `scripts/cuentas.mjs` con la clave secreta. Marca `app_metadata.pz_admin` en las cuentas cuyo correo (confirmado) está en `PZ_ADMINS` y lo quita al resto, y marca `app_metadata.pz_panel` en las cuentas que tienen un sitio. La persona no puede escribir `app_metadata` desde su sesión.
- **Escritura (desde 0007)**: el cliente solo lee la base con su sesión. Guardar, listas, publicar, versiones y fotos los escribe el servidor del panel con la clave secreta, después de validar y de comprobar `puede_editar` con la sesión del cliente. La base pone la fecha de cada guardado y publicación, limita el tamaño y cuenta los límites de a uno por sitio.
- **Entrada**: el panel cuenta los códigos pedidos y los fallidos por correo (en hash) y por IP del visitante en `public.intentos` (sin acceso por la API): 5 por correo cada 15 minutos.
- **Clientes (solo Digitize)**: entra a `/admin` con una cuenta marcada como administradora, es decir, con un correo listado en `PZ_ADMINS` (variable sensible del proyecto panelize, correos separados por coma). Si agregas un correo, vuelve a desplegar y entra de nuevo para que la sesión traiga la marca. El alta solo reutiliza cuentas que creó el panel: si el correo ya tenía una cuenta sin confirmar hecha por fuera, la borra y crea una nueva; si estaba confirmada, se detiene y avisa. Ahí:
  - *Nuevo*: nombre, dirección (https), correo del cliente, meses de panel y el deploy hook (Vercel o Cloudflare). El panel crea el usuario, detecta las páginas con `data-pz-seccion`, crea el sitio y guarda el hook en `sitios_privado` (sin acceso por la API).
  - *Plan y límites* por sitio: publicaciones por día, cambios guardados por día, fotos totales y por día, peso por foto, espacio en MB y fecha de fin del panel. La base los hace cumplir con triggers; el cupo y el peso de las fotos los revisa el servidor antes de subirlas.
  - *Reconstruir sitio* llama al hook.
- **Sitio del cliente**: la integración `integrations/panelize` puede buscar lo publicado por dominio, así que el proyecto del cliente no necesita variables.
- Las pantallas del cliente (entrar, sitios, editor) funcionan en celular: el editor alterna entre Editar y Ver página. Clientes (/admin) es solo para escritorio (≥ 1024 px) y en pantallas chicas muestra un aviso.
