// @ts-check
import { defineConfig, envField } from 'astro/config';
import vercel from '@astrojs/vercel';
import icon from 'astro-icon';

// El panel corre en servidor (login, lectura y guardado). Los sitios de los
// clientes siguen siendo estáticos: nunca consultan esta app ni la base.
export default defineConfig({
  output: 'server',
  adapter: vercel(),
  integrations: [icon({ include: { lucide: ['*'] } })],
  site: 'https://panel.digitizepanama.com',
  env: {
    schema: {
      // Opcionales para que el build pase sin ellas; sin estas variables el
      // panel muestra un aviso de configuración en vez de fallar.
      PUBLIC_SUPABASE_URL: envField.string({ context: 'server', access: 'public', optional: true }),
      PUBLIC_SUPABASE_PUBLISHABLE_KEY: envField.string({ context: 'server', access: 'public', optional: true }),
      // Nombres que crea la integración de Supabase en Vercel.
      SUPABASE_URL: envField.string({ context: 'server', access: 'public', optional: true }),
      SUPABASE_PUBLISHABLE_KEY: envField.string({ context: 'server', access: 'public', optional: true }),
      // JSON { "<id del sitio>": "<URL del deploy hook de Vercel>" }. Secreto: quien
      // tenga la URL puede reconstruir el sitio. Sin él, publicar guarda pero no reconstruye.
      PZ_DEPLOY_HOOKS: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Clave secreta de Supabase (la crea la integración). Solo para el alta de
      // clientes y leer datos privados del sitio; nunca llega al navegador.
      SUPABASE_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      SUPABASE_SERVICE_ROLE_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      // Correos de Digitize que pueden dar de alta clientes, separados por coma.
      PZ_ADMINS: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
});
