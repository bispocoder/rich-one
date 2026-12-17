-- =============================================================================
-- RICH ONE · Fase 2 · Migration 005 — Gestão empresarial
-- Financeiro (contas, lançamentos, custos fixos, anexos), CRM (clientes, funil,
-- interações), Tarefas (departamentos, tarefas, comentários) e relatórios.
-- Padrão: toda tabela tem company_id; leitura por <modulo>.view e escrita por
-- <modulo>.manage, e escrita só com a empresa ativa (suspensa = somente leitura).
-- =============================================================================

-- Empresa ativa + permissão: usado em todas as políticas de escrita
create or replace function public.can_write(p_company_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_permission(p_company_id, p_permission)
     and exists (select 1 from public.companies c where c.id = p_company_id and c.status = 'active');
$$;

-- Garante que um usuário referenciado (responsável) é membro ativo da empresa
create or replace function public.is_active_member(p_company_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.company_members m
                 where m.company_id = p_company_id and m.user_id = p_user_id and m.status = 'active');
$$;

create type public.entry_kind    as enum ('income', 'expense');
create type public.entry_status  as enum ('pending', 'paid', 'canceled');
create type public.cost_type     as enum ('fixed', 'variable');
create type public.deal_stage    as enum ('new', 'contacted', 'negotiation', 'proposal', 'waiting', 'won', 'lost');
create type public.task_status   as enum ('todo', 'doing', 'review', 'done');
create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');

-- -----------------------------------------------------------------------------
-- CRM
-- -----------------------------------------------------------------------------
create table public.contacts (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies (id) on delete cascade,
  name          text not null check (char_length(trim(name)) between 1 and 160),
  phone         text check (char_length(phone) <= 40),
  email         text check (char_length(email) <= 160),
  company_name  text check (char_length(company_name) <= 160),
  document      text check (document ~ '^[0-9]{11}$|^[0-9]{14}$'),
  address       text check (char_length(address) <= 300),
  notes         text check (char_length(notes) <= 5000),
  tags          text[] not null default '{}' check (cardinality(tags) <= 20),
  source        text check (char_length(source) <= 60),
  owner_id      uuid references auth.users (id) on delete set null,
  created_by    uuid references auth.users (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index contacts_company_idx on public.contacts (company_id, created_at desc);
create trigger contacts_updated_at before update on public.contacts
  for each row execute function public.set_updated_at();

create table public.deals (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete cascade,
  contact_id      uuid not null references public.contacts (id) on delete cascade,
  title           text not null check (char_length(trim(title)) between 1 and 160),
  value_cents     bigint not null default 0 check (value_cents >= 0),
  stage           public.deal_stage not null default 'new',
  position        double precision not null default extract(epoch from now()),
  owner_id        uuid references auth.users (id) on delete set null,
  expected_close  date,
  lost_reason     text check (char_length(lost_reason) <= 300),
  closed_at       timestamptz,
  last_activity_at timestamptz not null default now(),
  created_by      uuid references auth.users (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index deals_company_stage_idx on public.deals (company_id, stage, position);
create index deals_contact_idx on public.deals (contact_id);
create trigger deals_updated_at before update on public.deals
  for each row execute function public.set_updated_at();

create table public.contact_interactions (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  contact_id  uuid not null references public.contacts (id) on delete cascade,
  deal_id     uuid references public.deals (id) on delete set null,
  kind        text not null check (kind in ('note', 'call', 'email', 'meeting', 'whatsapp', 'stage')),
  body        text not null check (char_length(trim(body)) between 1 and 5000),
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index interactions_contact_idx on public.contact_interactions (contact_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Financeiro
-- -----------------------------------------------------------------------------
create table public.finance_accounts (
  id                    uuid primary key default gen_random_uuid(),
  company_id            uuid not null references public.companies (id) on delete cascade,
  name                  text not null check (char_length(trim(name)) between 1 and 80),
  opening_balance_cents bigint not null default 0,
  archived              boolean not null default false,
  created_at            timestamptz not null default now()
);
create index finance_accounts_company_idx on public.finance_accounts (company_id);

create table public.finance_recurring (
  id                   uuid primary key default gen_random_uuid(),
  company_id           uuid not null references public.companies (id) on delete cascade,
  kind                 public.entry_kind not null default 'expense',
  description          text not null check (char_length(trim(description)) between 1 and 160),
  amount_cents         bigint not null check (amount_cents > 0),
  category             text check (char_length(category) <= 60),
  supplier             text check (char_length(supplier) <= 160),
  payment_method       text check (char_length(payment_method) <= 40),
  account_id           uuid references public.finance_accounts (id) on delete set null,
  day_of_month         int not null check (day_of_month between 1 and 31),
  start_month          date not null default date_trunc('month', current_date)::date,
  end_month            date,
  active               boolean not null default true,
  last_generated_month date,
  created_at           timestamptz not null default now()
);
create index finance_recurring_company_idx on public.finance_recurring (company_id);

create table public.finance_entries (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete cascade,
  kind            public.entry_kind not null,
  description     text not null check (char_length(trim(description)) between 1 and 160),
  amount_cents    bigint not null check (amount_cents > 0),
  due_date        date not null,
  paid_date       date,
  status          public.entry_status not null default 'pending',
  category        text check (char_length(category) <= 60),
  cost_type       public.cost_type not null default 'variable',
  payment_method  text check (char_length(payment_method) <= 40),
  contact_id      uuid references public.contacts (id) on delete set null,
  supplier        text check (char_length(supplier) <= 160),
  account_id      uuid references public.finance_accounts (id) on delete set null,
  recurring_id    uuid references public.finance_recurring (id) on delete set null,
  deal_id         uuid unique references public.deals (id) on delete set null,
  attachment_path text,
  notes           text check (char_length(notes) <= 2000),
  created_by      uuid references auth.users (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint paid_has_date check (status <> 'paid' or paid_date is not null),
  constraint one_per_recurring_month unique (recurring_id, due_date)
);
create index finance_entries_company_due_idx on public.finance_entries (company_id, due_date);
create index finance_entries_contact_idx on public.finance_entries (contact_id);
create trigger finance_entries_updated_at before update on public.finance_entries
  for each row execute function public.set_updated_at();

-- Referências de outra empresa são recusadas (defesa contra ids forjados)
create or replace function public.check_same_company()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  j jsonb := to_jsonb(new);
begin
  if j ? 'contact_id' and j->>'contact_id' is not null and not exists
     (select 1 from public.contacts where id = (j->>'contact_id')::uuid and company_id = new.company_id) then
    raise exception 'Cliente de outra empresa' using errcode = '42501';
  end if;
  if j ? 'deal_id' and j->>'deal_id' is not null and not exists
     (select 1 from public.deals where id = (j->>'deal_id')::uuid and company_id = new.company_id) then
    raise exception 'Oportunidade de outra empresa' using errcode = '42501';
  end if;
  if j ? 'account_id' and j->>'account_id' is not null and not exists
     (select 1 from public.finance_accounts where id = (j->>'account_id')::uuid and company_id = new.company_id) then
    raise exception 'Conta de outra empresa' using errcode = '42501';
  end if;
  if j ? 'department_id' and j->>'department_id' is not null and not exists
     (select 1 from public.departments where id = (j->>'department_id')::uuid and company_id = new.company_id) then
    raise exception 'Departamento de outra empresa' using errcode = '42501';
  end if;
  if j ? 'task_id' and j->>'task_id' is not null and not exists
     (select 1 from public.tasks where id = (j->>'task_id')::uuid and company_id = new.company_id) then
    raise exception 'Tarefa de outra empresa' using errcode = '42501';
  end if;
  if j ? 'owner_id' and j->>'owner_id' is not null
     and not public.is_active_member(new.company_id, (j->>'owner_id')::uuid) then
    raise exception 'Responsável não é membro da empresa' using errcode = '42501';
  end if;
  if j ? 'assignee_id' and j->>'assignee_id' is not null
     and not public.is_active_member(new.company_id, (j->>'assignee_id')::uuid) then
    raise exception 'Responsável não é membro da empresa' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.company_id <> old.company_id then
    raise exception 'Não é possível mudar a empresa de um registro' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Tarefas
-- -----------------------------------------------------------------------------
create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  name        text not null check (char_length(trim(name)) between 1 and 60),
  created_at  timestamptz not null default now(),
  unique (company_id, name)
);

create table public.tasks (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies (id) on delete cascade,
  title         text not null check (char_length(trim(title)) between 1 and 200),
  description   text check (char_length(description) <= 5000),
  status        public.task_status not null default 'todo',
  priority      public.task_priority not null default 'medium',
  due_date      date,
  assignee_id   uuid references auth.users (id) on delete set null,
  department_id uuid references public.departments (id) on delete set null,
  contact_id    uuid references public.contacts (id) on delete set null,
  deal_id       uuid references public.deals (id) on delete set null,
  position      double precision not null default extract(epoch from now()),
  completed_at  timestamptz,
  created_by    uuid references auth.users (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index tasks_company_status_idx on public.tasks (company_id, status, position);
create index tasks_assignee_idx on public.tasks (assignee_id);
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

create table public.task_comments (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  task_id     uuid not null references public.tasks (id) on delete cascade,
  author_id   uuid references auth.users (id) on delete set null default auth.uid(),
  body        text not null check (char_length(trim(body)) between 1 and 3000),
  created_at  timestamptz not null default now()
);
create index task_comments_task_idx on public.task_comments (task_id, created_at);

-- Checagem de mesma empresa em todas as tabelas com referências
create trigger contacts_same_company before insert or update on public.contacts
  for each row execute function public.check_same_company();
create trigger deals_same_company before insert or update on public.deals
  for each row execute function public.check_same_company();
create trigger interactions_same_company before insert or update on public.contact_interactions
  for each row execute function public.check_same_company();
create trigger recurring_same_company before insert or update on public.finance_recurring
  for each row execute function public.check_same_company();
create trigger entries_same_company before insert or update on public.finance_entries
  for each row execute function public.check_same_company();
create trigger tasks_same_company before insert or update on public.tasks
  for each row execute function public.check_same_company();
create trigger comments_same_company before insert or update on public.task_comments
  for each row execute function public.check_same_company();

-- -----------------------------------------------------------------------------
-- Regras automáticas
-- -----------------------------------------------------------------------------

-- Oportunidade: data de fechamento + histórico de etapas no cliente
create or replace function public.deals_stage_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  labels jsonb := '{"new":"Novo lead","contacted":"Primeiro contato","negotiation":"Em negociação",
    "proposal":"Proposta enviada","waiting":"Aguardando resposta","won":"Venda concluída","lost":"Venda perdida"}';
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    new.closed_at := case when new.stage in ('won', 'lost') then coalesce(new.closed_at, now()) else null end;
    if new.stage <> 'lost' then new.lost_reason := null; end if;
    new.last_activity_at := now();
  end if;
  if tg_op = 'UPDATE' and new.stage is distinct from old.stage then
    insert into public.contact_interactions (company_id, contact_id, deal_id, kind, body, created_by)
    values (new.company_id, new.contact_id, new.id, 'stage',
            new.title || ': ' || (labels->>old.stage::text) || ' → ' || (labels->>new.stage::text),
            auth.uid());
  end if;
  return new;
end;
$$;
create trigger deals_stage before insert or update on public.deals
  for each row execute function public.deals_stage_change();

-- Interação registrada atualiza a "última atividade" das oportunidades do cliente
create or replace function public.interactions_touch_deal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind <> 'stage' then
    update public.deals set last_activity_at = now()
     where (id = new.deal_id or (new.deal_id is null and contact_id = new.contact_id))
       and stage not in ('won', 'lost');
  end if;
  return new;
end;
$$;
create trigger interactions_touch after insert on public.contact_interactions
  for each row execute function public.interactions_touch_deal();

-- Tarefas: quem só tem tasks.view pode mudar apenas o status das próprias tarefas
create or replace function public.tasks_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;

  if tg_op = 'UPDATE' and auth.uid() is not null
     and not public.has_permission(new.company_id, 'tasks.manage') then
    if old.assignee_id is distinct from auth.uid()
       or (to_jsonb(new) - array['status','position','completed_at','updated_at'])
          <> (to_jsonb(old) - array['status','position','completed_at','updated_at']) then
      raise exception 'Você só pode mudar o status das suas tarefas' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger tasks_guard before insert or update on public.tasks
  for each row execute function public.tasks_guard();

-- Notifica o responsável quando recebe uma tarefa
create or replace function public.tasks_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assignee_id is not null and new.assignee_id is distinct from auth.uid()
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    insert into public.notifications (user_id, company_id, kind, title, body, link)
    values (new.assignee_id, new.company_id, 'task.assigned', 'Nova tarefa para você', new.title,
            '/tarefas?t=' || new.id);
  end if;
  return new;
end;
$$;
create trigger tasks_notify after insert or update of assignee_id on public.tasks
  for each row execute function public.tasks_notify();

-- Notifica responsável e criador quando alguém comenta
create or replace function public.task_comments_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
begin
  select id, title, assignee_id, created_by into t from public.tasks where id = new.task_id;
  insert into public.notifications (user_id, company_id, kind, title, body, link)
  select distinct u, new.company_id, 'task.comment', 'Novo comentário em uma tarefa', t.title, '/tarefas?t=' || t.id
  from unnest(array[t.assignee_id, t.created_by]) as u
  where u is not null and u is distinct from new.author_id
    and public.is_active_member(new.company_id, u);
  return new;
end;
$$;
create trigger task_comments_notify after insert on public.task_comments
  for each row execute function public.task_comments_notify();

-- Exclusões ficam registradas na auditoria da empresa
create or replace function public.audit_business_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.write_audit(old.company_id, tg_table_name || '.deleted', tg_table_name, old.id::text,
    jsonb_build_object('before', to_jsonb(old)));
  return old;
end;
$$;
create trigger finance_entries_audit_delete after delete on public.finance_entries
  for each row execute function public.audit_business_delete();
create trigger contacts_audit_delete after delete on public.contacts
  for each row execute function public.audit_business_delete();
create trigger deals_audit_delete after delete on public.deals
  for each row execute function public.audit_business_delete();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.contacts             enable row level security;
alter table public.deals                enable row level security;
alter table public.contact_interactions enable row level security;
alter table public.finance_accounts     enable row level security;
alter table public.finance_recurring    enable row level security;
alter table public.finance_entries      enable row level security;
alter table public.departments          enable row level security;
alter table public.tasks                enable row level security;
alter table public.task_comments        enable row level security;

-- contacts: CRM vê; o financeiro também (para vincular receitas a clientes)
create policy contacts_select on public.contacts for select to authenticated
  using (public.has_permission(company_id, 'crm.view') or public.has_permission(company_id, 'finance.view'));
create policy contacts_insert on public.contacts for insert to authenticated
  with check (public.can_write(company_id, 'crm.manage'));
create policy contacts_update on public.contacts for update to authenticated
  using (public.can_write(company_id, 'crm.manage')) with check (public.can_write(company_id, 'crm.manage'));
create policy contacts_delete on public.contacts for delete to authenticated
  using (public.can_write(company_id, 'crm.manage'));

create policy deals_select on public.deals for select to authenticated
  using (public.has_permission(company_id, 'crm.view') or public.has_permission(company_id, 'finance.view'));
create policy deals_insert on public.deals for insert to authenticated
  with check (public.can_write(company_id, 'crm.manage'));
create policy deals_update on public.deals for update to authenticated
  using (public.can_write(company_id, 'crm.manage')) with check (public.can_write(company_id, 'crm.manage'));
create policy deals_delete on public.deals for delete to authenticated
  using (public.can_write(company_id, 'crm.manage'));

-- interações: quem vê o CRM pode registrar (ex.: atendentes); apaga a própria ou gestor
create policy interactions_select on public.contact_interactions for select to authenticated
  using (public.has_permission(company_id, 'crm.view'));
create policy interactions_insert on public.contact_interactions for insert to authenticated
  with check (public.can_write(company_id, 'crm.view') and created_by = (select auth.uid()) and kind <> 'stage');
create policy interactions_delete on public.contact_interactions for delete to authenticated
  using (kind <> 'stage' and (created_by = (select auth.uid()) or public.can_write(company_id, 'crm.manage')));

create policy finance_accounts_select on public.finance_accounts for select to authenticated
  using (public.has_permission(company_id, 'finance.view'));
create policy finance_accounts_write on public.finance_accounts for all to authenticated
  using (public.can_write(company_id, 'finance.manage')) with check (public.can_write(company_id, 'finance.manage'));

create policy finance_recurring_select on public.finance_recurring for select to authenticated
  using (public.has_permission(company_id, 'finance.view'));
create policy finance_recurring_write on public.finance_recurring for all to authenticated
  using (public.can_write(company_id, 'finance.manage')) with check (public.can_write(company_id, 'finance.manage'));

create policy finance_entries_select on public.finance_entries for select to authenticated
  using (public.has_permission(company_id, 'finance.view'));
create policy finance_entries_write on public.finance_entries for all to authenticated
  using (public.can_write(company_id, 'finance.manage')) with check (public.can_write(company_id, 'finance.manage'));

create policy departments_select on public.departments for select to authenticated
  using (public.has_permission(company_id, 'tasks.view'));
create policy departments_write on public.departments for all to authenticated
  using (public.can_write(company_id, 'tasks.manage')) with check (public.can_write(company_id, 'tasks.manage'));

create policy tasks_select on public.tasks for select to authenticated
  using (public.has_permission(company_id, 'tasks.view'));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (public.can_write(company_id, 'tasks.manage'));
create policy tasks_update on public.tasks for update to authenticated
  using (public.can_write(company_id, 'tasks.manage')
         or (assignee_id = (select auth.uid()) and public.can_write(company_id, 'tasks.view')))
  with check (public.can_write(company_id, 'tasks.view'));
create policy tasks_delete on public.tasks for delete to authenticated
  using (public.can_write(company_id, 'tasks.manage'));

create policy task_comments_select on public.task_comments for select to authenticated
  using (public.has_permission(company_id, 'tasks.view'));
create policy task_comments_insert on public.task_comments for insert to authenticated
  with check (public.can_write(company_id, 'tasks.view') and author_id = (select auth.uid()));
create policy task_comments_delete on public.task_comments for delete to authenticated
  using (author_id = (select auth.uid()) or public.can_write(company_id, 'tasks.manage'));

revoke all on public.contacts, public.deals, public.contact_interactions, public.finance_accounts,
  public.finance_recurring, public.finance_entries, public.departments, public.tasks,
  public.task_comments from anon, authenticated;
grant select, insert, update, delete on public.contacts, public.deals, public.contact_interactions,
  public.finance_accounts, public.finance_recurring, public.finance_entries, public.departments,
  public.tasks, public.task_comments to authenticated;

-- -----------------------------------------------------------------------------
-- Anexos do financeiro (privado): finance-files/<company_id>/<arquivo>
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finance-files', 'finance-files', false, 5242880,
        array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy "finance-files: financeiro lê" on storage.objects for select to authenticated
  using (bucket_id = 'finance-files'
    and public.has_permission(((storage.foldername(name))[1])::uuid, 'finance.view'));
create policy "finance-files: financeiro envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'finance-files'
    and public.can_write(((storage.foldername(name))[1])::uuid, 'finance.manage'));
create policy "finance-files: financeiro remove" on storage.objects for delete to authenticated
  using (bucket_id = 'finance-files'
    and public.can_write(((storage.foldername(name))[1])::uuid, 'finance.manage'));

-- -----------------------------------------------------------------------------
-- Custos fixos: gera os lançamentos até o mês seguinte (idempotente).
-- Lançamento apagado não volta: cada mês é gerado uma única vez.
-- Roda com as permissões de quem chama (RLS exige finance.manage).
-- -----------------------------------------------------------------------------
create or replace function public.generate_recurring_entries(p_company_id uuid)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
  m date;
  target date := (date_trunc('month', current_date) + interval '1 month')::date;
  n int := 0;
  inserted int;
begin
  if not public.can_write(p_company_id, 'finance.manage') then
    return 0;
  end if;
  for r in
    select * from public.finance_recurring
    where company_id = p_company_id and active
      and coalesce(last_generated_month, '-infinity'::date) < target
    for update
  loop
    m := greatest(date_trunc('month', r.start_month)::date,
                  coalesce((r.last_generated_month + interval '1 month')::date, '-infinity'::date),
                  (date_trunc('month', current_date) - interval '2 months')::date);
    while m <= target and (r.end_month is null or m <= r.end_month) loop
      insert into public.finance_entries (company_id, kind, description, amount_cents, due_date, status,
        category, cost_type, supplier, payment_method, account_id, recurring_id)
      values (r.company_id, r.kind, r.description, r.amount_cents,
        least(make_date(extract(year from m)::int, extract(month from m)::int, 1) + (r.day_of_month - 1),
              (m + interval '1 month' - interval '1 day')::date),
        'pending', r.category, case when r.kind = 'expense' then 'fixed'::public.cost_type else 'variable'::public.cost_type end,
        r.supplier, r.payment_method, r.account_id, r.id)
      on conflict (recurring_id, due_date) do nothing;
      get diagnostics inserted = row_count;
      n := n + inserted;
      m := (m + interval '1 month')::date;
    end loop;
    update public.finance_recurring set last_generated_month = target where id = r.id;
  end loop;
  return n;
end;
$$;

-- -----------------------------------------------------------------------------
-- Venda concluída → receita no financeiro (uma única vez por oportunidade)
-- -----------------------------------------------------------------------------
create or replace function public.deal_register_income(
  p_deal_id uuid, p_due_date date, p_paid boolean, p_account_id uuid default null, p_payment_method text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  d record;
  v_id uuid;
begin
  select * into d from public.deals where id = p_deal_id;
  if d.id is null then raise exception 'Oportunidade não encontrada' using errcode = 'P0001'; end if;
  if d.stage <> 'won' then raise exception 'A venda ainda não foi concluída' using errcode = 'P0001'; end if;
  if d.value_cents <= 0 then raise exception 'Informe o valor da venda' using errcode = 'P0001'; end if;
  select id into v_id from public.finance_entries where deal_id = p_deal_id;
  if v_id is not null then return v_id; end if;

  insert into public.finance_entries (company_id, kind, description, amount_cents, due_date, paid_date, status,
    category, contact_id, deal_id, account_id, payment_method)
  values (d.company_id, 'income', d.title, d.value_cents, p_due_date,
    case when p_paid then p_due_date end, case when p_paid then 'paid'::public.entry_status else 'pending'::public.entry_status end,
    'Vendas', d.contact_id, d.id, p_account_id, nullif(trim(p_payment_method), ''))
  on conflict (deal_id) do nothing
  returning id into v_id;
  return coalesce(v_id, (select id from public.finance_entries where deal_id = p_deal_id));
end;
$$;

-- -----------------------------------------------------------------------------
-- Indicadores do dashboard (RLS de quem chama: cada bloco só traz o que a pessoa pode ver)
-- -----------------------------------------------------------------------------
create or replace function public.dashboard_summary(p_company_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  m0 date := date_trunc('month', current_date)::date;
  m1 date := (date_trunc('month', current_date) + interval '1 month')::date;
  p0 date := (date_trunc('month', current_date) - interval '1 month')::date;
  result jsonb := '{}'::jsonb;
begin
  if public.has_permission(p_company_id, 'finance.view') then
    result := result || jsonb_build_object('finance', (
      select jsonb_build_object(
        'income_month',   coalesce(sum(amount_cents) filter (where kind = 'income'  and status <> 'canceled' and due_date >= m0 and due_date < m1), 0),
        'expense_month',  coalesce(sum(amount_cents) filter (where kind = 'expense' and status <> 'canceled' and due_date >= m0 and due_date < m1), 0),
        'income_prev',    coalesce(sum(amount_cents) filter (where kind = 'income'  and status <> 'canceled' and due_date >= p0 and due_date < m0), 0),
        'expense_prev',   coalesce(sum(amount_cents) filter (where kind = 'expense' and status <> 'canceled' and due_date >= p0 and due_date < m0), 0),
        'received_month', coalesce(sum(amount_cents) filter (where kind = 'income'  and status = 'paid' and paid_date >= m0 and paid_date < m1), 0),
        'paid_month',     coalesce(sum(amount_cents) filter (where kind = 'expense' and status = 'paid' and paid_date >= m0 and paid_date < m1), 0),
        'payable',        coalesce(sum(amount_cents) filter (where kind = 'expense' and status = 'pending'), 0),
        'receivable',     coalesce(sum(amount_cents) filter (where kind = 'income'  and status = 'pending'), 0),
        'overdue_count',  count(*) filter (where status = 'pending' and due_date < current_date),
        'due_soon_count', count(*) filter (where kind = 'expense' and status = 'pending' and due_date between current_date and current_date + 7),
        'balance', (select coalesce(sum(opening_balance_cents), 0) from public.finance_accounts a where a.company_id = p_company_id)
                 + coalesce(sum(amount_cents) filter (where kind = 'income' and status = 'paid'), 0)
                 - coalesce(sum(amount_cents) filter (where kind = 'expense' and status = 'paid'), 0),
        'entries_total',  count(*),
        'series', (
          select coalesce(jsonb_agg(jsonb_build_object('month', to_char(mm, 'YYYY-MM'), 'income', i, 'expense', e) order by mm), '[]'::jsonb)
          from (
            select gs::date as mm,
              coalesce((select sum(amount_cents) from public.finance_entries x where x.company_id = p_company_id and x.kind = 'income'
                         and x.status <> 'canceled' and x.due_date >= gs and x.due_date < gs + interval '1 month'), 0) as i,
              coalesce((select sum(amount_cents) from public.finance_entries x where x.company_id = p_company_id and x.kind = 'expense'
                         and x.status <> 'canceled' and x.due_date >= gs and x.due_date < gs + interval '1 month'), 0) as e
            from generate_series(m0 - interval '5 months', m0, interval '1 month') gs
          ) s
        )
      )
      from public.finance_entries where company_id = p_company_id
    ));
  end if;

  if public.has_permission(p_company_id, 'crm.view') then
    result := result || jsonb_build_object('crm', jsonb_build_object(
      'contacts_total', (select count(*) from public.contacts where company_id = p_company_id),
      'contacts_month', (select count(*) from public.contacts where company_id = p_company_id and created_at >= m0),
      'leads_open',     (select count(*) from public.deals where company_id = p_company_id and stage not in ('won','lost')),
      'leads_month',    (select count(*) from public.deals where company_id = p_company_id and created_at >= m0),
      'won_month',      (select count(*) from public.deals where company_id = p_company_id and stage = 'won' and closed_at >= m0),
      'won_value_month',(select coalesce(sum(value_cents), 0) from public.deals where company_id = p_company_id and stage = 'won' and closed_at >= m0),
      'won_90d',        (select count(*) from public.deals where company_id = p_company_id and stage = 'won' and closed_at >= now() - interval '90 days'),
      'lost_90d',       (select count(*) from public.deals where company_id = p_company_id and stage = 'lost' and closed_at >= now() - interval '90 days'),
      'stale',          (select count(*) from public.deals where company_id = p_company_id and stage not in ('won','lost')
                           and last_activity_at < now() - interval '7 days'),
      'pipeline_value', (select coalesce(sum(value_cents), 0) from public.deals where company_id = p_company_id and stage not in ('won','lost')),
      'by_source', (select coalesce(jsonb_agg(jsonb_build_object('source', s, 'n', n) order by n desc), '[]'::jsonb)
                    from (select coalesce(nullif(source, ''), 'Não informada') s, count(*) n
                          from public.contacts where company_id = p_company_id group by 1) t)
    ));
  end if;

  if public.has_permission(p_company_id, 'tasks.view') then
    result := result || jsonb_build_object('tasks', jsonb_build_object(
      'open',    (select count(*) from public.tasks where company_id = p_company_id and status <> 'done'),
      'overdue', (select count(*) from public.tasks where company_id = p_company_id and status <> 'done' and due_date < current_date),
      'mine',    (select count(*) from public.tasks where company_id = p_company_id and status <> 'done' and assignee_id = auth.uid()),
      'done_month', (select count(*) from public.tasks where company_id = p_company_id and status = 'done' and completed_at >= m0)
    ));
  end if;

  return result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Relatórios por período (RLS de quem chama)
-- -----------------------------------------------------------------------------
create or replace function public.report_summary(p_company_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  result jsonb := '{}'::jsonb;
begin
  if p_to < p_from or p_to - p_from > 1100 then
    raise exception 'Período inválido (máximo de 3 anos)' using errcode = 'P0001';
  end if;

  if public.has_permission(p_company_id, 'finance.view') then
    result := result || jsonb_build_object('finance', jsonb_build_object(
      'monthly', (
        select coalesce(jsonb_agg(jsonb_build_object('month', to_char(gs, 'YYYY-MM'), 'income', income, 'expense', expense,
                 'fixed', fixed, 'cash_in', cash_in, 'cash_out', cash_out) order by gs), '[]'::jsonb)
        from (
          select gs,
            coalesce(sum(e.amount_cents) filter (where e.kind = 'income'), 0) income,
            coalesce(sum(e.amount_cents) filter (where e.kind = 'expense'), 0) expense,
            coalesce(sum(e.amount_cents) filter (where e.kind = 'expense' and e.cost_type = 'fixed'), 0) fixed,
            (select coalesce(sum(amount_cents), 0) from public.finance_entries x where x.company_id = p_company_id
               and x.kind = 'income' and x.status = 'paid' and x.paid_date >= gs and x.paid_date < gs + interval '1 month') cash_in,
            (select coalesce(sum(amount_cents), 0) from public.finance_entries x where x.company_id = p_company_id
               and x.kind = 'expense' and x.status = 'paid' and x.paid_date >= gs and x.paid_date < gs + interval '1 month') cash_out
          from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') gs
          left join public.finance_entries e on e.company_id = p_company_id and e.status <> 'canceled'
            and e.due_date >= gs and e.due_date < gs + interval '1 month'
            and e.due_date between p_from and p_to
          group by gs
        ) m
      ),
      'by_category', (
        select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'category', category, 'total', total) order by total desc), '[]'::jsonb)
        from (select kind, coalesce(nullif(category, ''), 'Sem categoria') category, sum(amount_cents) total
              from public.finance_entries where company_id = p_company_id and status <> 'canceled'
                and due_date between p_from and p_to group by 1, 2) t
      ),
      'overdue', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(amount_cents), 0))
                  from public.finance_entries where company_id = p_company_id and status = 'pending'
                    and kind = 'expense' and due_date < current_date),
      'overdue_receivable', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(amount_cents), 0))
                  from public.finance_entries where company_id = p_company_id and status = 'pending'
                    and kind = 'income' and due_date < current_date),
      'upcoming', (select jsonb_build_object('count', count(*), 'total', coalesce(sum(amount_cents), 0))
                  from public.finance_entries where company_id = p_company_id and status = 'pending'
                    and kind = 'expense' and due_date >= current_date)
    ));
  end if;

  if public.has_permission(p_company_id, 'crm.view') then
    result := result || jsonb_build_object('crm', jsonb_build_object(
      'by_stage', (select coalesce(jsonb_object_agg(stage, jsonb_build_object('n', n, 'value', v)), '{}'::jsonb)
                   from (select stage, count(*) n, sum(value_cents) v from public.deals
                         where company_id = p_company_id and created_at::date between p_from and p_to group by stage) t),
      'won',  (select jsonb_build_object('n', count(*), 'value', coalesce(sum(value_cents), 0)) from public.deals
               where company_id = p_company_id and stage = 'won' and closed_at::date between p_from and p_to),
      'lost', (select jsonb_build_object('n', count(*), 'value', coalesce(sum(value_cents), 0)) from public.deals
               where company_id = p_company_id and stage = 'lost' and closed_at::date between p_from and p_to),
      'new_contacts', (select count(*) from public.contacts where company_id = p_company_id and created_at::date between p_from and p_to),
      'by_source', (select coalesce(jsonb_agg(jsonb_build_object('source', s, 'contacts', n, 'won', w) order by n desc), '[]'::jsonb)
                    from (select coalesce(nullif(c.source, ''), 'Não informada') s, count(distinct c.id) n,
                                 count(d.id) filter (where d.stage = 'won') w
                          from public.contacts c left join public.deals d on d.contact_id = c.id
                          where c.company_id = p_company_id and c.created_at::date between p_from and p_to group by 1) t),
      'lost_reasons', (select coalesce(jsonb_agg(jsonb_build_object('reason', r, 'n', n) order by n desc), '[]'::jsonb)
                       from (select coalesce(nullif(lost_reason, ''), 'Sem motivo') r, count(*) n from public.deals
                             where company_id = p_company_id and stage = 'lost' and closed_at::date between p_from and p_to group by 1) t),
      'stale', (select count(*) from public.deals where company_id = p_company_id and stage not in ('won','lost')
                 and last_activity_at < now() - interval '7 days')
    ));
  end if;

  if public.has_permission(p_company_id, 'tasks.view') then
    result := result || jsonb_build_object('tasks', jsonb_build_object(
      'by_assignee', (select coalesce(jsonb_agg(jsonb_build_object('user_id', a, 'name', p.full_name, 'done', done, 'open', open, 'overdue', overdue)
                                                order by done desc), '[]'::jsonb)
                      from (select assignee_id a,
                              count(*) filter (where status = 'done' and completed_at::date between p_from and p_to) done,
                              count(*) filter (where status <> 'done') open,
                              count(*) filter (where status <> 'done' and due_date < current_date) overdue
                            from public.tasks where company_id = p_company_id group by assignee_id) t
                      left join public.profiles p on p.id = t.a
                      where t.done + t.open > 0),
      'created', (select count(*) from public.tasks where company_id = p_company_id and created_at::date between p_from and p_to),
      'done',    (select count(*) from public.tasks where company_id = p_company_id and status = 'done' and completed_at::date between p_from and p_to)
    ));
  end if;

  return result;
end;
$$;

-- Pessoas da empresa (para escolher responsáveis): qualquer membro ativo vê nome e foto
create or replace function public.company_people(p_company_id uuid)
returns table (user_id uuid, full_name text, avatar_path text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, p.full_name, p.avatar_path
  from public.company_members m
  left join public.profiles p on p.id = m.user_id
  where m.company_id = p_company_id and m.status = 'active'
    and public.is_company_member(p_company_id)
  order by p.full_name;
$$;

grant execute on function
  public.company_people(uuid),
  public.can_write(uuid, text),
  public.is_active_member(uuid, uuid),
  public.generate_recurring_entries(uuid),
  public.deal_register_income(uuid, date, boolean, uuid, text),
  public.dashboard_summary(uuid),
  public.report_summary(uuid, date, date)
to authenticated;

-- Nada desta migration é executável por anon/public
revoke execute on function public.company_people(uuid), public.can_write(uuid, text), public.is_active_member(uuid, uuid),
  public.generate_recurring_entries(uuid), public.deal_register_income(uuid, date, boolean, uuid, text),
  public.dashboard_summary(uuid), public.report_summary(uuid, date, date), public.check_same_company(),
  public.deals_stage_change(), public.interactions_touch_deal(), public.tasks_guard(), public.tasks_notify(),
  public.task_comments_notify(), public.audit_business_delete()
from public, anon;
