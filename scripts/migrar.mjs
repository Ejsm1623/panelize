// Aplica las migraciones pendientes de supabase/migrations al desplegar en producción.
// Usa POSTGRES_URL_NON_POOLING: la crea la integración de Supabase en Vercel; en
// Cloudflare va como variable de build del Worker. Sin ella (local, previews) no hace nada.
// Cada archivo corre una sola vez, dentro de una transacción; queda anotado en
// public._migraciones. Si una falla, el despliegue se detiene.
import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const url = process.env.POSTGRES_URL_NON_POOLING;
const produccion = process.env.VERCEL_ENV === 'production' || (process.env.WORKERS_CI === '1' && process.env.WORKERS_CI_BRANCH === 'main');
if (!url || !produccion) {
  console.log('[migrar] Sin base de producción: no se aplican migraciones.');
  process.exit(0);
}
const conexion = new URL(url);
conexion.searchParams.delete('sslmode');
const db = new pg.Client({ connectionString: conexion.href, ssl: { rejectUnauthorized: false } });
await db.connect();
try {
  const { rows: [{ existe }] } = await db.query(`select to_regclass('public._migraciones') is not null as existe`);
  if (!existe) {
    await db.query(`create table public._migraciones (archivo text primary key, aplicada_en timestamptz not null default now());
      alter table public._migraciones enable row level security;
      revoke all on public._migraciones from anon, authenticated;`);
    // Base: lo que ya se corrió a mano en el SQL Editor antes de automatizar.
    const ya = [];
    const hay = async (sql) => (await db.query(sql)).rows[0].si;
    if (await hay(`select to_regclass('public.sitios') is not null as si`)) ya.push('0001_inicio.sql', '0002_permisos.sql');
    if (await hay(`select exists (select 1 from pg_constraint where conname = 'sitios_dominio_unico') as si`)) ya.push('0003_dominio_unico.sql');
    if (await hay(`select to_regprocedure('public.publicado(uuid)') is not null as si`)) ya.push('0004_publicar.sql');
    for (const a of ya) await db.query('insert into public._migraciones (archivo) values ($1)', [a]);
    console.log('[migrar] Base registrada:', ya.join(', ') || 'ninguna');
  }
  const hechas = new Set((await db.query('select archivo from public._migraciones')).rows.map((r) => r.archivo));
  const archivos = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter((a) => a.endsWith('.sql')).sort();
  for (const a of archivos.filter((x) => !hechas.has(x))) {
    const sql = await readFile(new URL(`../supabase/migrations/${a}`, import.meta.url), 'utf8');
    await db.query('begin');
    try {
      await db.query(sql);
      await db.query('insert into public._migraciones (archivo) values ($1)', [a]);
      await db.query('commit');
      console.log('[migrar] Aplicada', a);
    } catch (e) {
      await db.query('rollback');
      throw new Error(`[migrar] Falló ${a}: ${e.message}`);
    }
  }
  console.log('[migrar] Al día.');
} finally {
  await db.end();
}
