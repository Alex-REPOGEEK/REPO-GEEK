-- ============================================
-- Repo Geek — Setup do banco de dados (Supabase)
-- ============================================
-- Rode este script inteiro no SQL Editor do Supabase (supabase.com → seu projeto → SQL Editor → New query)

-- 1. Criar tabela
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

-- 2. Habilitar RLS (Row Level Security — segurança por linha)
alter table library enable row level security;

-- 3. Política de acesso: permite leitura e escrita para a tabela compartilhada
-- (apenas os dois usuários usam o app; a RLS está aberta por design do projeto)
create policy "allow_all" on library
  for all using (true) with check (true);

-- 3.1 Conceder permissões da Data API ao papel anon.
-- O Repo Geek não usa login: o navegador acessa o Supabase como anon.
grant usage on schema public to anon;
grant select, insert, update, delete on table public.library to anon;

-- 4. Habilitar Realtime (sincronização entre dispositivos ahee e mare)
alter table library replica identity full;

-- ============================================
-- Após rodar o SQL acima, faça no painel do Supabase:
-- ============================================
-- Passo A: Menu lateral → Database → Publications
--          Clique em supabase_realtime
--          Ative o toggle da tabela "library"
--
-- Passo B: Menu lateral → Realtime → Settings (ou Inspector)
--          Confirme que o serviço Realtime está Enabled
--
-- Depois disso, abra o Repo Geek nos dois dispositivos. O ponto verde no canto
-- do logo acende quando o Realtime conecta.
-- ============================================
