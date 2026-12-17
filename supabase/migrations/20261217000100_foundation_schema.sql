-- =============================================================================
-- RICH ONE · Fase 1 · Fundação
-- Migration 001 — Schema base multiempresa (tenants, membros, papéis, planos)
-- RICH Technologies
-- =============================================================================
-- Modelo:
--   * Cada empresa (tenant) é uma linha em public.companies.
--   * Usuários (auth.users) pertencem a empresas via public.company_members,
--     com um papel (app_role) por empresa.
--   * Permissões são derivadas do papel via public.role_permissions.
--   * Toda tabela de negócio futura terá company_id + RLS usando as funções
--     auxiliares definidas na migration 002.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.app_role as enum (
  'owner',      -- Proprietário
  'admin',      -- Administrador
  'manager',    -- Gerente
  'finance',    -- Financeiro
  'sales',      -- Comercial
  'marketing',  -- Marketing
  'agent'       -- Atendente
);

create type public.company_status as enum ('active', 'suspended', 'canceled');

create type public.member_status as enum ('active', 'disabled');

create type public.subscription_status as enum (
  'pending',    -- empresa criada, cobrança ainda não configurada (gateway na Fase 6)
  'trialing',
  'active',
  'past_due',   -- inadimplente
  'canceled',
  'suspended'
);

-- -----------------------------------------------------------------------------
-- updated_at automático
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Perfis (1:1 com auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (char_length(full_name) <= 120),
  avatar_path text,
  phone       text check (char_length(phone) <= 30),
  last_company_id uuid,  -- última empresa selecionada (preferência de UI)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil automaticamente quando um usuário se cadastra
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Planos (catálogo da plataforma)
-- -----------------------------------------------------------------------------
create table public.plans (
  id           text primary key,              -- 'starter' | 'professional' | 'business'
  name         text not null,
  price_cents  integer not null check (price_cents >= 0),
  currency     text not null default 'BRL',
  features     text[] not null default '{}',  -- chaves de módulos liberados
  limits       jsonb not null default '{}'::jsonb, -- limites numéricos (a definir)
  is_public    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger plans_updated_at before update on public.plans
  for each row execute function public.set_updated_at();

-- Preços conforme especificação. Limites numéricos (usuários, IA, automações)
-- ainda não foram definidos pela RICH Technologies e ficam vazios de propósito.
insert into public.plans (id, name, price_cents, features, sort_order) values
  ('starter', 'Starter', 9900,
    array['dashboard','finance','crm','tasks','reports_basic','ai_basic'], 1),
  ('professional', 'Professional', 19900,
    array['dashboard','finance','crm','tasks','reports_basic','reports_advanced',
          'whatsapp','ai_agent','social','automations'], 2),
  ('business', 'Business', 29900,
    array['dashboard','finance','crm','tasks','reports_basic','reports_advanced',
          'whatsapp','ai_agent','social','automations'], 3);

-- -----------------------------------------------------------------------------
-- Empresas (tenants)
-- -----------------------------------------------------------------------------
create table public.companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(trim(name)) between 2 and 120),
  legal_name  text check (char_length(legal_name) <= 160),
  document    text check (document ~ '^[0-9]{11}$|^[0-9]{14}$'), -- CPF/CNPJ só dígitos
  email       text check (char_length(email) <= 160),
  phone       text check (char_length(phone) <= 30),
  logo_path   text,
  timezone    text not null default 'America/Sao_Paulo',
  currency    text not null default 'BRL',
  plan_id     text not null default 'starter' references public.plans (id),
  status      public.company_status not null default 'active',
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

alter table public.profiles
  add constraint profiles_last_company_fk
  foreign key (last_company_id) references public.companies (id) on delete set null;

-- -----------------------------------------------------------------------------
-- Membros da empresa (usuário × empresa × papel)
-- -----------------------------------------------------------------------------
create table public.company_members (
  company_id  uuid not null references public.companies (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        public.app_role not null,
  status      public.member_status not null default 'active',
  invited_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (company_id, user_id)
);

create index company_members_user_idx on public.company_members (user_id);

create trigger company_members_updated_at before update on public.company_members
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Permissões por papel
-- -----------------------------------------------------------------------------
create table public.permissions (
  key         text primary key,
  description text not null
);

create table public.role_permissions (
  role       public.app_role not null,
  permission text not null references public.permissions (key) on delete cascade,
  primary key (role, permission)
);

insert into public.permissions (key, description) values
  ('dashboard.view',     'Ver o dashboard'),
  ('company.view',       'Ver dados da empresa'),
  ('company.update',     'Editar dados da empresa'),
  ('members.view',       'Ver equipe'),
  ('members.manage',     'Convidar, alterar papel e remover membros'),
  ('billing.view',       'Ver plano e assinatura'),
  ('audit.view',         'Ver registro de atividades'),
  ('finance.view',       'Ver financeiro'),
  ('finance.manage',     'Lançar e editar financeiro'),
  ('crm.view',           'Ver CRM'),
  ('crm.manage',         'Editar CRM e funil'),
  ('whatsapp.view',      'Ver conversas de WhatsApp'),
  ('whatsapp.reply',     'Responder conversas de WhatsApp'),
  ('marketing.view',     'Ver redes sociais'),
  ('marketing.manage',   'Criar e aprovar publicações'),
  ('tasks.view',         'Ver tarefas'),
  ('tasks.manage',       'Criar e atribuir tarefas'),
  ('automations.manage', 'Gerenciar automações'),
  ('reports.view',       'Ver relatórios'),
  ('ai.configure',       'Configurar o agente de IA');

-- Proprietário e Administrador: tudo (a diferença entre eles — gerir
-- proprietários — é aplicada nas funções da migration 002).
insert into public.role_permissions (role, permission)
  select r.role, p.key
  from (values ('owner'::public.app_role), ('admin'::public.app_role)) as r(role)
  cross join public.permissions p;

insert into public.role_permissions (role, permission)
  select 'manager'::public.app_role, unnest(array[
    'dashboard.view','company.view','members.view','finance.view',
    'crm.view','crm.manage','whatsapp.view','whatsapp.reply',
    'marketing.view','marketing.manage','tasks.view','tasks.manage',
    'automations.manage','reports.view']);

insert into public.role_permissions (role, permission)
  select 'finance'::public.app_role, unnest(array[
    'dashboard.view','company.view','finance.view','finance.manage',
    'tasks.view','reports.view']);

insert into public.role_permissions (role, permission)
  select 'sales'::public.app_role, unnest(array[
    'dashboard.view','company.view','crm.view','crm.manage',
    'whatsapp.view','whatsapp.reply','tasks.view']);

insert into public.role_permissions (role, permission)
  select 'marketing'::public.app_role, unnest(array[
    'dashboard.view','company.view','marketing.view','marketing.manage',
    'tasks.view']);

insert into public.role_permissions (role, permission)
  select 'agent'::public.app_role, unnest(array[
    'dashboard.view','company.view','crm.view',
    'whatsapp.view','whatsapp.reply','tasks.view']);

-- -----------------------------------------------------------------------------
-- Convites
-- -----------------------------------------------------------------------------
create table public.company_invitations (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        public.app_role not null check (role <> 'owner'),
  token_hash  text not null unique,   -- sha256 do token; o token em si nunca é salvo
  invited_by  uuid references auth.users (id) on delete set null,
  expires_at  timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);

create index company_invitations_company_idx on public.company_invitations (company_id);
create unique index company_invitations_open_email_idx
  on public.company_invitations (company_id, lower(email))
  where accepted_at is null and revoked_at is null;

-- -----------------------------------------------------------------------------
-- Assinaturas (estrutura; cobrança real entra na Fase 6)
-- -----------------------------------------------------------------------------
create table public.subscriptions (
  id                   uuid primary key default gen_random_uuid(),
  company_id           uuid not null unique references public.companies (id) on delete cascade,
  plan_id              text not null references public.plans (id),
  status               public.subscription_status not null default 'pending',
  current_period_start timestamptz,
  current_period_end   timestamptz,
  cancel_at            timestamptz,
  canceled_at          timestamptz,
  gateway              text,       -- preenchido quando houver gateway
  gateway_customer_id  text,
  gateway_subscription_id text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Administradores da plataforma (equipe RICH Technologies)
-- Inseridos somente via service role / SQL. Não têm acesso aos dados de
-- negócio dos clientes; apenas a metadados de empresas e assinaturas.
-- -----------------------------------------------------------------------------
create table public.platform_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Notificações (por usuário, opcionalmente ligadas a uma empresa)
-- -----------------------------------------------------------------------------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  company_id  uuid references public.companies (id) on delete cascade,
  kind        text not null,
  title       text not null,
  body        text,
  link        text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Registro de atividades (auditoria)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  company_id  uuid references public.companies (id) on delete cascade,
  actor_id    uuid references auth.users (id) on delete set null,
  action      text not null,          -- ex.: 'member.role_changed'
  entity      text not null,          -- ex.: 'company_members'
  entity_id   text,
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index audit_logs_company_idx on public.audit_logs (company_id, created_at desc);
