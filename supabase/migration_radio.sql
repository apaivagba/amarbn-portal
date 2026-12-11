-- ============================================================================
-- Portal do Associado AMARBN — Migração: Módulo Rádio Nordeste FM
-- Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I
--
-- Como aplicar: no painel do Supabase, abra o SQL Editor, cole este arquivo
-- inteiro e execute. É idempotente: pode ser rodado mais de uma vez.
--
-- O que esta migração faz:
-- 1. Libera CPF e data de nascimento no cadastro de associado (passam a ser
--    opcionais — o cadastro pode ser completado depois).
-- 2. Cria as tabelas do caixa separado da Rádio Nordeste FM: programas,
--    colaboradores, mensalidades (carnê), pagamentos e financeiro
--    (entradas e saídas).
-- 3. Permite login de colaborador da rádio (novo papel 'colaborador_radio'
--    na tabela usuarios, vinculado ao colaborador).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Associado: CPF e nascimento deixam de ser obrigatórios
-- ---------------------------------------------------------------------------

alter table public.associados alter column cpf drop not null;
alter table public.associados alter column nascimento drop not null;

-- ---------------------------------------------------------------------------
-- 2. Tabelas da Rádio Nordeste FM
-- ---------------------------------------------------------------------------

create table if not exists public.radio_programas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  descricao text,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.radio_colaboradores (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  nome text not null,
  cpf text,
  telefone text,
  whatsapp text,
  email text,
  programa_id uuid references public.radio_programas (id) on delete set null,
  valor_mensalidade numeric(10, 2) not null default 0,
  dia_vencimento integer not null default 10,
  situacao text not null default 'ativo' check (situacao in ('ativo', 'inativo', 'suspenso')),
  data_inicio date default current_date,
  observacoes text,
  created_at timestamptz not null default now()
);

create table if not exists public.radio_mensalidades (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references public.radio_colaboradores (id) on delete cascade,
  competencia text not null,
  vencimento date not null,
  valor numeric(10, 2) not null,
  situacao text not null default 'pendente' check (situacao in ('pendente', 'pago', 'atrasado')),
  created_at timestamptz not null default now(),
  unique (colaborador_id, competencia)
);

create table if not exists public.radio_pagamentos (
  id uuid primary key default gen_random_uuid(),
  mensalidade_id uuid references public.radio_mensalidades (id) on delete set null,
  colaborador_id uuid not null references public.radio_colaboradores (id) on delete cascade,
  valor numeric(10, 2) not null,
  forma text not null check (forma in ('dinheiro', 'pix', 'transferencia')),
  data_pagamento timestamptz not null default now(),
  registrado_por text,
  created_at timestamptz not null default now()
);

create table if not exists public.radio_financeiro (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('entrada', 'saida')),
  descricao text not null,
  categoria text,
  valor numeric(10, 2) not null,
  data date not null default current_date,
  referencia text,
  registrado_por text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------------------

create index if not exists idx_radio_colaboradores_programa on public.radio_colaboradores (programa_id);
create index if not exists idx_radio_mensalidades_colaborador on public.radio_mensalidades (colaborador_id);
create index if not exists idx_radio_mensalidades_competencia on public.radio_mensalidades (competencia);
create index if not exists idx_radio_pagamentos_colaborador on public.radio_pagamentos (colaborador_id);
create index if not exists idx_radio_financeiro_data on public.radio_financeiro (data);
create index if not exists idx_radio_financeiro_tipo on public.radio_financeiro (tipo);

-- ---------------------------------------------------------------------------
-- 3. Login do colaborador da rádio
-- A tabela radio_colaboradores precisa existir antes deste alter.
-- ---------------------------------------------------------------------------

alter table public.usuarios add column if not exists colaborador_id uuid references public.radio_colaboradores (id) on delete set null;

alter table public.usuarios drop constraint if exists usuarios_papel_check;
alter table public.usuarios add constraint usuarios_papel_check check (papel in ('admin', 'associado', 'colaborador_radio'));

create index if not exists idx_usuarios_colaborador on public.usuarios (colaborador_id);

-- ---------------------------------------------------------------------------
-- Row Level Security (mesmo padrão do schema: política aberta para anon e
-- separação feita pelo código do aplicativo)
-- ---------------------------------------------------------------------------

alter table public.radio_programas enable row level security;
alter table public.radio_colaboradores enable row level security;
alter table public.radio_mensalidades enable row level security;
alter table public.radio_pagamentos enable row level security;
alter table public.radio_financeiro enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'radio_programas', 'radio_colaboradores', 'radio_mensalidades',
    'radio_pagamentos', 'radio_financeiro'
  ] loop
    execute format(
      'drop policy if exists "acesso_app" on public.%I; create policy "acesso_app" on public.%I for all to anon using (true) with check (true);',
      t, t
    );
  end loop;
end $$;
