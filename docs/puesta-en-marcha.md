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
