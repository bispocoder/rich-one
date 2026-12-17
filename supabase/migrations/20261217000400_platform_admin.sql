-- =============================================================================
-- RICH ONE · Migration 004 — Painel administrativo da RICH Technologies
-- =============================================================================
-- Administradores da plataforma (public.platform_admins) veem METADADOS das
-- empresas clientes (nome, plano, status, quantidade de membros, contato do
-- proprietário) e podem suspender/reativar e trocar o plano. Não veem dados de
-- negócio (financeiro, CRM, conversas). Toda ação fica registrada em audit_logs.
-- =============================================================================

create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito à RICH Technologies' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'companies_total',     (select count(*) from public.companies),
    'companies_active',    (select count(*) from public.companies where status = 'active'),
    'companies_suspended', (select count(*) from public.companies where status = 'suspended'),
    'companies_canceled',  (select count(*) from public.companies where status = 'canceled'),
    'companies_last_30d',  (select count(*) from public.companies where created_at > now() - interval '30 days'),
    'users_total',         (select count(*) from auth.users),
    'users_last_30d',      (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'subscriptions_paying',(select count(*) from public.subscriptions where status = 'active'),
    'mrr_cents',           (select coalesce(sum(p.price_cents), 0)
                              from public.subscriptions s join public.plans p on p.id = s.plan_id
                             where s.status = 'active'),
    'by_plan',             (select coalesce(jsonb_object_agg(plan_id, n), '{}'::jsonb)
                              from (select plan_id, count(*) n from public.companies group by plan_id) t),
    'by_subscription_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                              from (select status, count(*) n from public.subscriptions group by status) t)
  );
end;
$$;

create or replace function public.admin_list_companies()
returns table (
  id uuid, name text, document text, plan_id text, status public.company_status,
  subscription_status public.subscription_status, members bigint,
  owner_name text, owner_email text, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito à RICH Technologies' using errcode = '42501';
  end if;
  return query
    select c.id, c.name, c.document, c.plan_id, c.status, s.status,
           (select count(*) from public.company_members m where m.company_id = c.id and m.status = 'active'),
           op.full_name, ou.email::text, c.created_at
    from public.companies c
    left join public.subscriptions s on s.company_id = c.id
    left join lateral (
      select m.user_id from public.company_members m
      where m.company_id = c.id and m.role = 'owner'
      order by m.created_at limit 1
    ) o on true
    left join auth.users ou on ou.id = o.user_id
    left join public.profiles op on op.id = o.user_id
    order by c.created_at desc;
end;
$$;

create or replace function public.admin_set_company_status(
  p_company_id uuid, p_status public.company_status, p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.company_status;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito à RICH Technologies' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Informe o motivo' using errcode = 'P0001';
  end if;
  select status into v_old from public.companies where id = p_company_id for update;
  if v_old is null then
    raise exception 'Empresa não encontrada' using errcode = 'P0001';
  end if;

  update public.companies set status = p_status where id = p_company_id;
  update public.subscriptions
     set status = case when p_status = 'suspended' then 'suspended'::public.subscription_status
                       when p_status = 'canceled' then 'canceled'::public.subscription_status
                       when status in ('suspended','canceled') then 'pending'::public.subscription_status
                       else status end
   where company_id = p_company_id;

  insert into public.notifications (user_id, company_id, kind, title, body)
  select m.user_id, p_company_id, 'company.status',
         case p_status when 'active' then 'Empresa reativada'
                       when 'suspended' then 'Empresa suspensa'
                       else 'Empresa cancelada' end,
         'Alteração feita pela RICH Technologies.'
  from public.company_members m
  where m.company_id = p_company_id and m.role in ('owner', 'admin');

  perform public.write_audit(p_company_id, 'platform.company_status', 'companies', p_company_id::text,
    jsonb_build_object('from', v_old, 'to', p_status, 'reason', trim(p_reason)));
end;
$$;

create or replace function public.admin_set_company_plan(p_company_id uuid, p_plan_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito à RICH Technologies' using errcode = '42501';
  end if;
  if not exists (select 1 from public.plans where id = p_plan_id) then
    raise exception 'Plano inexistente' using errcode = 'P0001';
  end if;
  select plan_id into v_old from public.companies where id = p_company_id for update;
  if v_old is null then
    raise exception 'Empresa não encontrada' using errcode = 'P0001';
  end if;

  update public.companies set plan_id = p_plan_id where id = p_company_id;
  update public.subscriptions set plan_id = p_plan_id where company_id = p_company_id;

  perform public.write_audit(p_company_id, 'platform.company_plan', 'companies', p_company_id::text,
    jsonb_build_object('from', v_old, 'to', p_plan_id));
end;
$$;

-- Histórico das ações da plataforma (o que a própria RICH fez)
create or replace function public.admin_platform_log(p_limit int default 50)
returns table (created_at timestamptz, action text, company_name text, actor_email text, metadata jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito à RICH Technologies' using errcode = '42501';
  end if;
  return query
    select l.created_at, l.action, c.name, u.email::text, l.metadata
    from public.audit_logs l
    left join public.companies c on c.id = l.company_id
    left join auth.users u on u.id = l.actor_id
    where l.action like 'platform.%'
    order by l.created_at desc
    limit least(greatest(p_limit, 1), 200);
end;
$$;

revoke execute on function public.admin_overview(), public.admin_list_companies(),
  public.admin_set_company_status(uuid, public.company_status, text),
  public.admin_set_company_plan(uuid, text), public.admin_platform_log(int)
  from public, anon;
grant execute on function public.admin_overview(), public.admin_list_companies(),
  public.admin_set_company_status(uuid, public.company_status, text),
  public.admin_set_company_plan(uuid, text), public.admin_platform_log(int)
  to authenticated;
