/// <reference types="astro/client" />
declare namespace App {
  interface Locals {
    supabase: import('@supabase/supabase-js').SupabaseClient | null;
    usuario: { id: string; email?: string } | null;
  }
}
