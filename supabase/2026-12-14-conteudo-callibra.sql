-- =====================================================================
-- Conteúdo da Callibra: carteira do CRM, custos dos produtos e comissão sobre o lucro
-- Rode no SQL Editor do projeto Supabase do sistema (uma vez só; pode repetir sem problema).
-- =====================================================================

-- Produtos: custo, imposto e descrição técnica (catálogo)
alter table public.produtos
  add column if not exists custo numeric(12,2),
  add column if not exists imposto_pct numeric(5,2),
  add column if not exists descricao text;

-- Fornecedores: a comissão pode ser sobre o valor vendido ou sobre o lucro da venda
alter table public.fornecedores
  add column if not exists comissao_base text not null default 'venda';
alter table public.fornecedores drop constraint if exists fornecedores_comissao_base_check;
alter table public.fornecedores add constraint fornecedores_comissao_base_check check (comissao_base in ('venda', 'lucro'));

-- Pedidos: custos da venda, para apurar o lucro
alter table public.pedidos
  add column if not exists custo_produtos numeric(12,2) not null default 0,
  add column if not exists impostos numeric(12,2) not null default 0,
  add column if not exists frete numeric(12,2) not null default 0,
  add column if not exists outros_custos numeric(12,2) not null default 0;

-- Clientes: dados da carteira do CRM
alter table public.clientes
  add column if not exists ordem text,             -- ordem de abordagem: 1 compras … 5 encaminhamento, P revisar antes
  add column if not exists status_comercial text,  -- Não abordado, Contato iniciado, Qualificado …
  add column if not exists nao_contatar boolean not null default false,
  add column if not exists canais jsonb;           -- todos os canais (ID CA-xxxx, tipo, contato, setor, situação)
