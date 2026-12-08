// ===== CONFIG =====
// ⚠️ AVISO DE SEGURANÇA: As chaves abaixo estão expostas no frontend.
// A anon key do Supabase é segura para expor (a RLS controla o acesso),
// mas as chaves TMDB e RAWG são de uso público. Rotacione-as após o primeiro uso.
// Para produção, mova chamadas TMDB/RAWG para uma função serverless.

export const SB_URL   = 'https://kznvudrgnazsxwklcomv.supabase.co';
export const SB_KEY   = 'sb_publishable_GKBRJ-3IZQjR-mua6tjVMQ_dQ6q9e4K';
export const RAWG_KEY = '55526669e4a14c0ea7a5585afe00a176';
export const TMDB_KEY = '1302c9f04a9b47ac8115536155486550';
export const TMDB_IMG = 'https://image.tmdb.org/t/p/w500';

// SQL completo (criação + RLS + Realtime) — rodar uma vez no Supabase SQL Editor
export const CREATE_SQL = `-- 1. Criar tabela
create table if not exists library (
  id text primary key,
  catalog_id text,
  type text,
  title text,
  year int,
  genres text[],
  synopsis text,
  poster text,
  status_ahee text default 'none',
  status_mare text default 'none',
  review_ahee text,
  review_mare text,
  added_at timestamptz default now()
);

-- 2. Habilitar RLS (segurança por linha)
alter table library enable row level security;

-- 3. Permitir acesso à biblioteca compartilhada
create policy "allow_all" on library
  for all using (true) with check (true);

-- 3.1 Conceder permissões da Data API ao papel anon.
-- O Repo Geek não usa login: o navegador acessa o Supabase como anon.
grant usage on schema public to anon;
grant select, insert, update, delete on table public.library to anon;

-- 4. Habilitar Realtime (sincronização entre dispositivos)
alter table library replica identity full;

-- Depois, em Database → Publications → supabase_realtime, ative a tabela library.
-- Em Realtime → Settings, confirme que o serviço está Enabled.`;
