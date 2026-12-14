-- =====================================================================
-- Sistema do Vendedor Terceirizado (MEI) - schema do Supabase
-- Rode este arquivo no SQL Editor do projeto Supabase CORRETO.
-- Cada usuario enxerga somente os proprios dados (RLS por user_id).
-- =====================================================================

-- Perfil do MEI (uma linha por usuario)
create table public.perfil_mei (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text,
  razao_social text,
  cnpj text,
  cnae text,
  data_abertura date,
  limite_anual numeric(12,2) not null default 81000,
  created_at timestamptz not null default now(),
  unique (user_id)
);

-- Checklist de abertura e regularizacao do MEI
create table public.checklist_mei (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo text not null,
  detalhe text,
  concluido boolean not null default false,
  concluido_em date,
  ordem int not null default 0,
  created_at timestamptz not null default now()
);

-- Obrigacoes: DAS mensal, DASN-SIMEI anual, etc.
create table public.obrigacoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('DAS', 'DASN', 'OUTRA')),
  descricao text,
  competencia text,
  vencimento date not null,
  valor numeric(12,2),
  pago boolean not null default false,
  pago_em date,
  created_at timestamptz not null default now()
);

-- Fornecedores (quem fabrica/fornece os equipamentos e paga a comissao)
create table public.fornecedores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,
  cnpj text,
  contato text,
  telefone text,
  email text,
  comissao_padrao numeric(5,2) not null default 0,
  comissao_base text not null default 'venda' check (comissao_base in ('venda', 'lucro')), -- % sobre a venda ou sobre o lucro
  prazo_pagamento_dias int not null default 30,
  observacoes text,
  created_at timestamptz not null default now()
);

-- Produtos / equipamentos de classificacao
create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fornecedor_id uuid references public.fornecedores(id) on delete set null,
  nome text not null,
  sku text,
  categoria text,
  unidade text not null default 'un',
  preco numeric(12,2) not null default 0,
  custo numeric(12,2),
  imposto_pct numeric(5,2),
  descricao text,
  imagem text,                 -- endereço da foto (Storage "produtos" ou link externo)
  ativo boolean not null default true,
  observacoes text,
  created_at timestamptz not null default now()
);

-- Clientes (produtores, cooperativas, armazens, comerciantes...)
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,
  tipo text not null default 'PJ' check (tipo in ('PF', 'PJ')),
  documento text,
  contato text,
  telefone text,
  email text,
  cidade text,
  uf text,
  segmento text,
  ordem text,             -- ordem de abordagem do CRM: 1 compras … 5 encaminhamento, P revisar antes
  status_comercial text,
  nao_contatar boolean not null default false,
  canais jsonb,           -- canais de contato do CRM (ID, tipo, contato, setor, situação)
  observacoes text,
  created_at timestamptz not null default now()
);

-- Pedidos / oportunidades (funil de vendas ate o pos-venda)
create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cliente_id uuid references public.clientes(id) on delete set null,
  fornecedor_id uuid references public.fornecedores(id) on delete set null,
  etapa text not null default 'lead' check (etapa in
    ('lead','contato','proposta','negociacao','ganho','faturado','entregue','pos_venda','perdido')),
  data date not null default current_date,
  total numeric(12,2) not null default 0,
  comissao_pct numeric(5,2) not null default 0,
  custo_produtos numeric(12,2) not null default 0,
  impostos numeric(12,2) not null default 0,
  frete numeric(12,2) not null default 0,
  outros_custos numeric(12,2) not null default 0,
  proxima_acao_data date,
  proxima_acao_texto text,
  motivo_perda text,
  observacoes text,
  created_at timestamptz not null default now()
);

create table public.pedido_itens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  produto_id uuid references public.produtos(id) on delete set null,
  descricao text not null,
  quantidade numeric(12,2) not null default 1,
  preco_unit numeric(12,2) not null default 0
);

-- Comissoes geradas pelos pedidos fechados
create table public.comissoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pedido_id uuid references public.pedidos(id) on delete cascade,
  fornecedor_id uuid references public.fornecedores(id) on delete set null,
  valor numeric(12,2) not null default 0,
  vencimento date,
  status text not null default 'prevista' check (status in ('prevista','a_receber','recebida')),
  recebido_em date,
  created_at timestamptz not null default now()
);

-- Livro financeiro (receitas e despesas). Receitas contam para o limite do MEI.
create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('receita','despesa')),
  categoria text,
  descricao text not null,
  valor numeric(12,2) not null,
  data date not null default current_date,
  comissao_id uuid references public.comissoes(id) on delete cascade,
  obrigacao_id uuid references public.obrigacoes(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Registro das notas fiscais emitidas (a emissao em si e feita no portal da prefeitura / NFS-e nacional)
create table public.notas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  comissao_id uuid references public.comissoes(id) on delete set null,
  numero text,
  tomador text,
  valor numeric(12,2) not null default 0,
  data_emissao date not null default current_date,
  status text not null default 'emitida' check (status in ('emitida','cancelada')),
  link text,
  observacoes text,
  created_at timestamptz not null default now()
);

-- Mensagens enviadas aos clientes (pelo sistema ou registradas como feitas a mao)
create table public.mensagens (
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

-- Texto da mensagem inicial (uma linha por usuario)
create table public.modelos_mensagem (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  assunto text,
  texto_whatsapp text,
  texto_email text,
  created_at timestamptz not null default now(),
  unique (user_id)
);

-- ---------------------------------------------------------------------
-- Seguranca: RLS em todas as tabelas + indices
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'perfil_mei','checklist_mei','obrigacoes','fornecedores','produtos','clientes',
    'pedidos','pedido_itens','comissoes','lancamentos','notas','mensagens','modelos_mensagem'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "dono acessa %1$s" on public.%1$I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create index on public.%I (user_id)', t);
  end loop;
end $$;

-- Indices das chaves estrangeiras mais usadas
create index on public.produtos (fornecedor_id);
create index on public.pedidos (cliente_id);
create index on public.pedidos (fornecedor_id);
create index on public.pedido_itens (pedido_id);
create index on public.pedido_itens (produto_id);
create index on public.comissoes (pedido_id);
create index on public.comissoes (fornecedor_id);
create index on public.lancamentos (comissao_id);
create index on public.lancamentos (obrigacao_id);
create index on public.lancamentos (data);
create index on public.notas (comissao_id);
create index on public.mensagens (cliente_id);

-- Imagem dos produtos: pasta "produtos" no Storage (mesmo conteúdo de 2026-12-14-imagens-produtos.sql)
-- Pasta "produtos" no Storage: leitura pública (a foto aparece pelo link), até 5 MB, só imagens
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produtos', 'produtos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Cada usuário envia, troca e apaga só os arquivos da própria subpasta (<id do usuário>/arquivo.jpg)
drop policy if exists "produtos_imagem_envia" on storage.objects;
create policy "produtos_imagem_envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'produtos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "produtos_imagem_altera" on storage.objects;
create policy "produtos_imagem_altera" on storage.objects for update to authenticated
  using (bucket_id = 'produtos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "produtos_imagem_apaga" on storage.objects;
create policy "produtos_imagem_apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'produtos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Apagar e trocar arquivo pela API também exige leitura do próprio arquivo
drop policy if exists "produtos_imagem_le" on storage.objects;
create policy "produtos_imagem_le" on storage.objects for select to authenticated
  using (bucket_id = 'produtos' and (storage.foldername(name))[1] = (select auth.uid())::text);
