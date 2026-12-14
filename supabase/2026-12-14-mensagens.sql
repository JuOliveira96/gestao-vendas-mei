-- =====================================================================
-- Mensagem inicial aos clientes (WhatsApp e e-mail)
-- Rode no SQL Editor do projeto Supabase do sistema (uma vez só).
-- =====================================================================

-- Cada mensagem enviada a um cliente: pelo sistema ou registrada como feita a mão.
create table if not exists public.mensagens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  canal text not null check (canal in ('whatsapp', 'email')),
  tipo text not null default 'inicial',
  origem text not null default 'sistema' check (origem in ('sistema', 'manual')),
  enviado_em date not null default current_date,
  texto text,
  created_at timestamptz not null default now()
);

-- Texto da mensagem inicial (uma linha por usuário).
create table if not exists public.modelos_mensagem (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  assunto text,
  texto_whatsapp text,
  texto_email text,
  created_at timestamptz not null default now(),
  unique (user_id)
);

alter table public.mensagens enable row level security;
alter table public.modelos_mensagem enable row level security;

drop policy if exists "dono acessa mensagens" on public.mensagens;
create policy "dono acessa mensagens" on public.mensagens for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "dono acessa modelos_mensagem" on public.modelos_mensagem;
create policy "dono acessa modelos_mensagem" on public.modelos_mensagem for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create index if not exists mensagens_user_id_idx on public.mensagens (user_id);
create index if not exists mensagens_cliente_id_idx on public.mensagens (cliente_id);
