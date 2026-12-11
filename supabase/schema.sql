-- ============================================================================
-- Portal do Associado AMARBN — schema do Supabase (PostgreSQL)
-- Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I
-- CNPJ 08.582.678/0001-31 — Guarabira/PB
--
-- Como aplicar: no painel do Supabase, abra o SQL Editor, cole este arquivo
-- inteiro e execute. Depois crie o bucket "fotos" (público) em Storage,
-- caso a instrução de bucket abaixo não tenha permissão para rodar via SQL.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table if not exists public.associados (
  id uuid primary key default gen_random_uuid(),
  matricula text not null unique,
  nome text not null,
  cpf text not null,
  rg text,
  nascimento date not null,
  foto_url text,
  telefone text,
  whatsapp text,
  email text,
  endereco text,
  bairro text,
  cidade text default 'Guarabira',
  estado text default 'PB',
  cep text,
  data_filiacao date not null default current_date,
  categoria text default 'associado',
  valor_mensalidade numeric(10, 2) not null default 5.00,
  dia_vencimento integer not null default 10,
  situacao text not null default 'ativo' check (situacao in ('ativo', 'inativo', 'suspenso')),
  agricultor boolean not null default false,
  tipo_producao text,
  comunidade text,
  area_atuacao text,
  programas text,
  observacoes text,
  created_at timestamptz not null default now()
);

create table if not exists public.usuarios (
  id uuid primary key default gen_random_uuid(),
  associado_id uuid references public.associados (id) on delete set null,
  nome text not null,
  login text not null unique,
  senha_hash text not null,
  papel text not null check (papel in ('admin', 'associado')),
  nivel text,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.administradores (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references public.usuarios (id) on delete cascade,
  nome text not null,
  email text not null,
  nivel text not null default 'admin',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.mensalidades (
  id uuid primary key default gen_random_uuid(),
  associado_id uuid not null references public.associados (id) on delete cascade,
  competencia text not null,
  vencimento date not null,
  valor numeric(10, 2) not null,
  situacao text not null default 'pendente' check (situacao in ('pendente', 'pago', 'atrasado')),
  created_at timestamptz not null default now(),
  unique (associado_id, competencia)
);

create table if not exists public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  mensalidade_id uuid references public.mensalidades (id) on delete set null,
  associado_id uuid not null references public.associados (id) on delete cascade,
  valor numeric(10, 2) not null,
  forma text not null check (forma in ('dinheiro', 'pix', 'transferencia')),
  data_pagamento timestamptz not null default now(),
  txid text,
  registrado_por text,
  created_at timestamptz not null default now()
);

create table if not exists public.recibos (
  id uuid primary key default gen_random_uuid(),
  numero integer not null unique,
  pagamento_id uuid references public.pagamentos (id) on delete set null,
  associado_id uuid not null references public.associados (id) on delete cascade,
  valor numeric(10, 2) not null,
  valor_extenso text not null,
  referencia text not null,
  data_pagamento timestamptz not null,
  forma text not null,
  txid text,
  responsavel text,
  created_at timestamptz not null default now()
);

create table if not exists public.carteirinhas (
  id uuid primary key default gen_random_uuid(),
  associado_id uuid not null unique references public.associados (id) on delete cascade,
  codigo text not null unique,
  data_emissao date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.comunicados (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  corpo text not null,
  tipo text not null default 'Comunicado oficial',
  data_publicacao timestamptz not null default now(),
  autor text,
  ativo boolean not null default true
);

create table if not exists public.documentos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  tipo text not null,
  url text not null,
  descricao text,
  created_at timestamptz not null default now()
);

create table if not exists public.configuracoes (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  valor text not null default ''
);

create table if not exists public.notificacoes (
  id uuid primary key default gen_random_uuid(),
  associado_id uuid references public.associados (id) on delete cascade,
  titulo text not null,
  corpo text not null,
  lida boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.logs_administrativos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references public.usuarios (id) on delete set null,
  acao text not null,
  detalhes text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------------------

create index if not exists idx_mensalidades_associado on public.mensalidades (associado_id);
create index if not exists idx_mensalidades_competencia on public.mensalidades (competencia);
create index if not exists idx_pagamentos_associado on public.pagamentos (associado_id);
create index if not exists idx_pagamentos_data on public.pagamentos (data_pagamento);
create index if not exists idx_recibos_associado on public.recibos (associado_id);
create index if not exists idx_usuarios_login on public.usuarios (login);

-- ---------------------------------------------------------------------------
-- Configurações padrão da AMARBN
-- ---------------------------------------------------------------------------

insert into public.configuracoes (chave, valor) values
  ('nome_associacao', 'AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I'),
  ('cnpj', '08.582.678/0001-31'),
  ('endereco', 'Rua Celina Pinto, 637 — Bairro Nordeste I, Guarabira/PB — CEP 58203-490'),
  ('telefone', ''),
  ('email', ''),
  ('fundacao', '10/11/1987'),
  ('pix_chave', ''),
  ('pix_banco', ''),
  ('pix_beneficiario', 'AMARBN — Associação dos Moradores e Agricultores Rurais do Bairro do Nordeste I'),
  ('pix_cidade', 'Guarabira'),
  ('valor_mensalidade', '5.00'),
  ('dia_vencimento', '10'),
  ('responsavel', '')
on conflict (chave) do nothing;

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ---------------------------------------------------------------------------
-- MODO INICIAL: o portal usa autenticação própria no nível do aplicativo
-- (login por matrícula/e-mail + senha com hash) e acessa o banco com a chave
-- anônima do Supabase. Por isso as políticas abaixo liberam o papel "anon"
-- e a separação por usuário é aplicada pelo código do app: o associado só
-- consulta os próprios dados (todas as consultas filtram pelo associado
-- logado) e as telas administrativas só abrem para quem tem papel "admin".
--
-- PARA ENDURECER: migre o login para o Supabase Auth (auth.users), guarde o
-- auth_id em usuarios e troque as políticas por regras com auth.uid(), por
-- exemplo: associados só leem a própria linha
-- (auth.uid() = (select auth_id from usuarios where associado_id = associados.id)).
-- ---------------------------------------------------------------------------

alter table public.associados enable row level security;
alter table public.usuarios enable row level security;
alter table public.administradores enable row level security;
alter table public.mensalidades enable row level security;
alter table public.pagamentos enable row level security;
alter table public.recibos enable row level security;
alter table public.carteirinhas enable row level security;
alter table public.comunicados enable row level security;
alter table public.documentos enable row level security;
alter table public.configuracoes enable row level security;
alter table public.notificacoes enable row level security;
alter table public.logs_administrativos enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'associados', 'usuarios', 'administradores', 'mensalidades', 'pagamentos',
    'recibos', 'carteirinhas', 'comunicados', 'documentos', 'configuracoes',
    'notificacoes', 'logs_administrativos'
  ] loop
    execute format(
      'drop policy if exists "acesso_app" on public.%I; create policy "acesso_app" on public.%I for all to anon using (true) with check (true);',
      t, t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Storage: bucket público "fotos" para as fotografias dos associados
-- (se falhar por permissão, crie o bucket manualmente no painel do Supabase)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', true)
on conflict (id) do nothing;

drop policy if exists "fotos_leitura" on storage.objects;
create policy "fotos_leitura" on storage.objects
  for select to anon using (bucket_id = 'fotos');

drop policy if exists "fotos_escrita" on storage.objects;
create policy "fotos_escrita" on storage.objects
  for insert to anon with check (bucket_id = 'fotos');

drop policy if exists "fotos_atualizacao" on storage.objects;
create policy "fotos_atualizacao" on storage.objects
  for update to anon using (bucket_id = 'fotos');

-- ============================================================================
-- Módulo Rádio Nordeste FM (caixa separado da associação)
-- Espelho de supabase/migration_radio.sql — para instalações novas o schema
-- completo já inclui estas tabelas; instalações existentes aplicam a migração.
-- ============================================================================

-- Associado: CPF e nascimento são opcionais (o cadastro pode ser completado depois).
alter table public.associados alter column cpf drop not null;
alter table public.associados alter column nascimento drop not null;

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

create index if not exists idx_radio_colaboradores_programa on public.radio_colaboradores (programa_id);
create index if not exists idx_radio_mensalidades_colaborador on public.radio_mensalidades (colaborador_id);
create index if not exists idx_radio_mensalidades_competencia on public.radio_mensalidades (competencia);
create index if not exists idx_radio_pagamentos_colaborador on public.radio_pagamentos (colaborador_id);
create index if not exists idx_radio_financeiro_data on public.radio_financeiro (data);
create index if not exists idx_radio_financeiro_tipo on public.radio_financeiro (tipo);

-- Login do colaborador da rádio (a tabela radio_colaboradores já existe acima).
alter table public.usuarios add column if not exists colaborador_id uuid references public.radio_colaboradores (id) on delete set null;

alter table public.usuarios drop constraint if exists usuarios_papel_check;
alter table public.usuarios add constraint usuarios_papel_check check (papel in ('admin', 'associado', 'colaborador_radio'));

create index if not exists idx_usuarios_colaborador on public.usuarios (colaborador_id);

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
