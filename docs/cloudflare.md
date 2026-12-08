# Mudanza a Cloudflare: Panelize y digitizepanama.com

Por qué: Vercel Hobby solo permite uso personal o no comercial. En Cloudflare,
los dos empiezan en el plan gratis de Workers. Panelize pasa a Workers Paid
($5 al mes) solo si choca con el límite gratis de CPU (ver abajo). El código ya está listo: los dos repositorios
construyen para Cloudflare cuando los compila Workers Builds y siguen
funcionando en Vercel mientras dure el cambio.

Nada de esto pide claves a Claude: cada valor secreto lo pegas tú en Cloudflare.

## 1. Cuenta (una vez)

1. Entra a dash.cloudflare.com con tu cuenta (la personal sirve; el plan gratis no se limita a uso personal).
2. Quédate en el plan **Free**. Límites que importan (documentación de Cloudflare):
   100 000 peticiones al día y 10 ms de CPU por petición; esperar a Supabase no
   cuenta como CPU. Si el panel muestra *Error 1102 · Worker exceeded resource
   limits* o Metrics → Errors marca *Exceeded CPU Time Limits*, sube a
   Workers & Pages → Plans → **Workers Paid** ($5 al mes). No hay que cambiar código.

## 2. Panelize

1. Workers & Pages → Create application → **Import a repository** → conecta GitHub y elige `panelize`.
2. Configuración:
   - Production branch: `main`
   - Build command: `pnpm build`
   - Deploy command: `pnpm exec wrangler deploy`
3. Settings → **Variables and Secrets** (las usa el panel al ejecutar):

   | Nombre | Tipo | De dónde sale |
   | --- | --- | --- |
   | `SUPABASE_URL` | Text | Supabase → Project Settings → Data API → Project URL |
   | `SUPABASE_PUBLISHABLE_KEY` | Text | Supabase → Project Settings → API Keys → Publishable key |
   | `SUPABASE_SECRET_KEY` | Secret | Supabase → Project Settings → API Keys → Secret key (crea una nueva para Cloudflare) |
   | `PZ_ADMINS` | Secret | Tu correo de Digitize (el mismo con el que entras al panel) |

4. Settings → Builds → **Build variables and secrets** (las usa el build para las migraciones):

   | Nombre | Tipo | De dónde sale |
   | --- | --- | --- |
   | `POSTGRES_URL_NON_POOLING` | Secret | Supabase → Connect → **Session pooler** (URI, con la contraseña de la base) |

5. Deploy. El panel queda en `https://panelize.<tu-subdominio>.workers.dev`. Entra con tu código como siempre.

## 3. digitizepanama.com

1. Create application → Import a repository → `digitize-panama`.
   - Production branch: `master`
   - Build command: `pnpm build`
   - Deploy command: `pnpm exec wrangler deploy`
2. Variables and Secrets:

   | Nombre | Tipo | Valor |
   | --- | --- | --- |
   | `RESEND_API_KEY` | Secret | Una clave nueva de Resend (Full access) para Cloudflare |
   | `CONTACT_TEMPLATE` | Text | `website-contact-form` |

3. Settings → Builds → **Deploy Hooks** → crea `panelize` para la rama `master` y copia la URL.
4. En Panelize → Clientes → Digitize Panamá → **Cambiar enlace de reconstrucción**: pega esa URL y guarda.
5. Prueba `https://digitize-panama.<tu-subdominio>.workers.dev`: navega y envía el formulario de contacto.

Con esto, publicar en el panel ya reconstruye el sitio en Cloudflare.

## 4. Cambiar el dominio (cuando las dos pruebas salgan bien)

Cloudflare solo conecta dominios que administra, así que el DNS pasa de Hostinger a Cloudflare:

1. Cloudflare → **Add a domain** → `digitizepanama.com` → plan Free. Cloudflare copia los registros actuales.
2. Revisa que estén los registros de correo de Resend (MX, TXT/SPF y DKIM `resend._domainkey`) y cualquier otro de correo. Si falta alguno, cópialo desde Hostinger.
3. Borra en Cloudflare los registros que apuntan a Vercel: `A`/`CNAME` de `digitizepanama.com`, `www` y `panel`.
4. En Hostinger cambia los **nameservers** por los dos que te da Cloudflare. Puede tardar de minutos a unas horas.
5. Cuando la zona diga *Active*:
   - Worker `digitize-panama` → Settings → Domains & Routes → Custom Domain: `digitizepanama.com` y `www.digitizepanama.com`.
   - Worker `panelize` → Custom Domain: `panel.digitizepanama.com`.
6. Prueba los tres dominios. Después quita los dominios de los proyectos de Vercel; los proyectos se pueden borrar más adelante.
