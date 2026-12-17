-- =============================================================================
-- RICH ONE · Fase 1 · Fundação
-- Migration 002 — Funções de acesso, Row Level Security, RPCs e auditoria
-- =============================================================================
-- Princípios:
--   * RLS ligado em TODAS as tabelas do schema public.
--   * O cliente (chave pública/anon + JWT do usuário) só lê o que a política
--     permite. Escritas sensíveis (membros, convites, empresas) passam por
--     funções RPC security definer que validam permissões explicitamente.
--   * Funções security definer usam search_path vazio e nomes qualificados.
--   * Toda tabela de negócio futura deve seguir o padrão:
--       using (public.has_permission(company_id, '<modulo>.view'))
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Funções auxiliares de acesso (usadas pelas políticas)
-- -----------------------------------------------------------------------------
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins pa
    where pa.user_id = (select auth.uid())
  );
$$;

-- Papel do usuário atual na empresa (null se não for membro ativo de empresa não cancelada)
create or replace function public.company_role(p_company_id uuid)
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.company_members m
  join public.companies c on c.id = m.company_id
  where m.company_id = p_company_id
    and m.user_id = (select auth.uid())
    and m.status = 'active'
    and c.status <> 'canceled';
$$;

create or replace function public.is_company_member(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.company_role(p_company_id) is not null;
$$;

create or replace function public.has_permission(p_company_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.role_permissions rp
    where rp.role = public.company_role(p_company_id)
      and rp.permission = p_permission
  );
$$;

-- Lista de permissões do usuário atual numa empresa (para a UI esconder o que não pode usar)
create or replace function public.my_permissions(p_company_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(rp.permission order by rp.permission), '{}')
  from public.role_permissions rp
  where rp.role = public.company_role(p_company_id);
$$;

-- O usuário atual e p_user_id são membros ativos de uma mesma empresa?
create or replace function public.shares_company_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members mine
    join public.company_members theirs on theirs.company_id = mine.company_id
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and theirs.user_id = p_user_id
  );
$$;

-- -----------------------------------------------------------------------------
-- Ligar RLS em tudo
-- -----------------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.plans               enable row level security;
alter table public.companies           enable row level security;
alter table public.company_members     enable row level security;
alter table public.permissions         enable row level security;
alter table public.role_permissions    enable row level security;
alter table public.company_invitations enable row level security;
alter table public.subscriptions       enable row level security;
alter table public.platform_admins     enable row level security;
alter table public.notifications       enable row level security;
alter table public.audit_logs          enable row level security;

-- -----------------------------------------------------------------------------
-- Políticas
-- -----------------------------------------------------------------------------

-- profiles: o próprio perfil + perfis de colegas de empresa
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or public.shares_company_with(id)
  );

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and (last_company_id is null or public.is_company_member(last_company_id))
  );

-- plans: catálogo público para usuários logados
create policy plans_select on public.plans
  for select to authenticated
  using (is_public or public.is_platform_admin());

-- permissions / role_permissions: leitura para usuários logados
create policy permissions_select on public.permissions
  for select to authenticated using (true);
create policy role_permissions_select on public.role_permissions
  for select to authenticated using (true);

-- companies: membros veem sua empresa; admins da plataforma veem metadados
create policy companies_select on public.companies
  for select to authenticated
  using (public.is_company_member(id) or public.is_platform_admin());

create policy companies_update on public.companies
  for update to authenticated
  using (public.has_permission(id, 'company.update'))
  with check (public.has_permission(id, 'company.update'));
-- insert: somente via public.create_company(); delete: não permitido pelo cliente.

-- Impede que o cliente altere colunas controladas pela plataforma
create or replace function public.guard_company_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- service_role (backend) e superusuário podem tudo
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;
  if new.plan_id is distinct from old.plan_id
     or new.status is distinct from old.status
     or new.created_by is distinct from old.created_by
     or new.id is distinct from old.id then
    raise exception 'Campos de plano/status só podem ser alterados pela plataforma'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger companies_guard_columns before update on public.companies
  for each row execute function public.guard_company_columns();

-- company_members: membros veem a equipe da empresa (incluindo a própria linha)
create policy company_members_select on public.company_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_permission(company_id, 'members.view')
  );
-- escrita: somente via RPCs abaixo.

-- company_invitations: quem gerencia membros vê os convites
create policy company_invitations_select on public.company_invitations
  for select to authenticated
  using (public.has_permission(company_id, 'members.manage'));

-- subscriptions: quem tem billing.view, ou admin da plataforma
create policy subscriptions_select on public.subscriptions
  for select to authenticated
  using (public.has_permission(company_id, 'billing.view') or public.is_platform_admin());

-- platform_admins: cada um vê apenas a própria linha (para a UI saber se é admin)
create policy platform_admins_select_own on public.platform_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

-- notifications: somente as próprias; pode marcar como lida
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- audit_logs: leitura para quem tem audit.view; escrita só por triggers
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (company_id is not null and public.has_permission(company_id, 'audit.view'));

-- -----------------------------------------------------------------------------
-- Privilégios de tabela (defesa em profundidade além do RLS)
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;

grant select on public.profiles, public.plans, public.companies, public.company_members,
  public.permissions, public.role_permissions, public.company_invitations,
  public.subscriptions, public.platform_admins, public.notifications, public.audit_logs
  to authenticated;

grant update (full_name, avatar_path, phone, last_company_id) on public.profiles to authenticated;
grant update (name, legal_name, document, email, phone, logo_path, timezone)
  on public.companies to authenticated;
grant update (read_at) on public.notifications to authenticated;


-- -----------------------------------------------------------------------------
-- Auditoria
-- -----------------------------------------------------------------------------
create or replace function public.write_audit(
  p_company_id uuid, p_action text, p_entity text, p_entity_id text, p_metadata jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (company_id, actor_id, action, entity, entity_id, metadata)
  values (p_company_id, (select auth.uid()), p_action, p_entity, p_entity_id,
          coalesce(p_metadata, '{}'::jsonb));
$$;

create or replace function public.audit_companies()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    perform public.write_audit(new.id, 'company.updated', 'companies', new.id::text,
      jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new)));
  end if;
  return new;
end;
$$;

create trigger companies_audit after update on public.companies
  for each row execute function public.audit_companies();

-- -----------------------------------------------------------------------------
-- Proteção: a empresa nunca fica sem proprietário ativo
-- -----------------------------------------------------------------------------
create or replace function public.ensure_owner_remains()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid := coalesce(old.company_id, new.company_id);
begin
  -- Exclusão em cascata da própria empresa: liberar
  if not exists (select 1 from public.companies where id = v_company) then
    return null;
  end if;
  if not exists (
    select 1 from public.company_members
    where company_id = v_company and role = 'owner' and status = 'active'
  ) then
    raise exception 'A empresa precisa ter pelo menos um proprietário ativo'
      using errcode = 'P0001';
  end if;
  return null;
end;
$$;

create trigger company_members_owner_guard
  after update or delete on public.company_members
  for each row execute function public.ensure_owner_remains();

-- -----------------------------------------------------------------------------
-- RPC: criar empresa (o usuário vira proprietário)
-- -----------------------------------------------------------------------------
create or replace function public.create_company(
  p_name text,
  p_document text default null,
  p_legal_name text default null
)
returns public.companies
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_company public.companies;
  v_doc text := nullif(regexp_replace(coalesce(p_document, ''), '\D', '', 'g'), '');
begin
  if v_uid is null then
    raise exception 'Não autenticado' using errcode = '42501';
  end if;

  -- Limite simples anti-abuso: até 5 empresas criadas por usuário
  if (select count(*) from public.companies where created_by = v_uid) >= 5 then
    raise exception 'Limite de empresas criadas atingido' using errcode = 'P0001';
  end if;

  insert into public.companies (name, legal_name, document, created_by)
  values (trim(p_name), nullif(trim(p_legal_name), ''), v_doc, v_uid)
  returning * into v_company;

  insert into public.company_members (company_id, user_id, role)
  values (v_company.id, v_uid, 'owner');

  insert into public.subscriptions (company_id, plan_id, status)
  values (v_company.id, v_company.plan_id, 'pending');

  update public.profiles set last_company_id = v_company.id where id = v_uid;

  perform public.write_audit(v_company.id, 'company.created', 'companies',
    v_company.id::text, jsonb_build_object('name', v_company.name));

  return v_company;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: convidar membro (retorna o token UMA vez; só o hash é salvo)
-- -----------------------------------------------------------------------------
create or replace function public.create_invitation(
  p_company_id uuid,
  p_email text,
  p_role public.app_role
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text;
  v_email text := lower(trim(p_email));
  v_inv_id uuid;
begin
  if not public.has_permission(p_company_id, 'members.manage') then
    raise exception 'Sem permissão para convidar membros' using errcode = '42501';
  end if;
  if p_role = 'owner' then
    raise exception 'Proprietários não podem ser convidados; transfira a propriedade após o ingresso'
      using errcode = 'P0001';
  end if;
  if p_role = 'admin' and public.company_role(p_company_id) <> 'owner' then
    raise exception 'Somente o proprietário pode convidar administradores' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.company_members m
    join auth.users u on u.id = m.user_id
    where m.company_id = p_company_id and lower(u.email) = v_email
  ) then
    raise exception 'Este e-mail já é membro da empresa' using errcode = 'P0001';
  end if;

  -- Revoga convite aberto anterior para o mesmo e-mail
  update public.company_invitations
     set revoked_at = now()
   where company_id = p_company_id and lower(email) = v_email
     and accepted_at is null and revoked_at is null;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.company_invitations (company_id, email, role, token_hash, invited_by)
  values (p_company_id, v_email, p_role,
          encode(extensions.digest(v_token, 'sha256'), 'hex'), (select auth.uid()))
  returning id into v_inv_id;

  perform public.write_audit(p_company_id, 'invitation.created', 'company_invitations',
    v_inv_id::text, jsonb_build_object('email', v_email, 'role', p_role));

  return v_token;
end;
$$;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid;
begin
  select company_id into v_company from public.company_invitations where id = p_invitation_id;
  if v_company is null or not public.has_permission(v_company, 'members.manage') then
    raise exception 'Convite não encontrado ou sem permissão' using errcode = '42501';
  end if;
  update public.company_invitations set revoked_at = now()
   where id = p_invitation_id and accepted_at is null and revoked_at is null;
  perform public.write_audit(v_company, 'invitation.revoked', 'company_invitations',
    p_invitation_id::text, '{}'::jsonb);
end;
$$;

-- Aceitar convite: o e-mail da conta precisa ser o mesmo do convite
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_inv public.company_invitations;
begin
  if v_uid is null then
    raise exception 'Não autenticado' using errcode = '42501';
  end if;

  select lower(email) into v_email from auth.users where id = v_uid;

  select * into v_inv
  from public.company_invitations
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  for update;

  if v_inv.id is null or v_inv.revoked_at is not null or v_inv.accepted_at is not null
     or v_inv.expires_at < now() then
    raise exception 'Convite inválido ou expirado' using errcode = 'P0001';
  end if;
  if v_inv.email <> v_email then
    raise exception 'Este convite foi enviado para outro e-mail' using errcode = '42501';
  end if;

  insert into public.company_members (company_id, user_id, role, invited_by)
  values (v_inv.company_id, v_uid, v_inv.role, v_inv.invited_by)
  on conflict (company_id, user_id) do nothing;

  update public.company_invitations
     set accepted_at = now(), accepted_by = v_uid
   where id = v_inv.id;

  update public.profiles set last_company_id = v_inv.company_id where id = v_uid;

  if v_inv.invited_by is not null then
    insert into public.notifications (user_id, company_id, kind, title, body, link)
    values (v_inv.invited_by, v_inv.company_id, 'member.joined',
            'Novo membro na equipe', v_email || ' aceitou o convite.', '/configuracoes/equipe');
  end if;

  perform public.write_audit(v_inv.company_id, 'member.joined', 'company_members',
    v_uid::text, jsonb_build_object('role', v_inv.role, 'invitation_id', v_inv.id));

  return v_inv.company_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC: alterar papel / status de um membro
-- Regras: só proprietário mexe em proprietários e administradores;
-- administrador gerencia os demais papéis; ninguém altera o próprio papel.
-- -----------------------------------------------------------------------------
create or replace function public.update_member(
  p_company_id uuid,
  p_user_id uuid,
  p_role public.app_role,
  p_status public.member_status default 'active'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_my_role public.app_role := public.company_role(p_company_id);
  v_target public.company_members;
begin
  if not public.has_permission(p_company_id, 'members.manage') then
    raise exception 'Sem permissão para gerenciar membros' using errcode = '42501';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'Você não pode alterar o seu próprio acesso' using errcode = 'P0001';
  end if;

  select * into v_target from public.company_members
   where company_id = p_company_id and user_id = p_user_id;
  if v_target.user_id is null then
    raise exception 'Membro não encontrado' using errcode = 'P0001';
  end if;

  if v_my_role <> 'owner'
     and (v_target.role in ('owner', 'admin') or p_role in ('owner', 'admin')) then
    raise exception 'Somente o proprietário pode gerenciar proprietários e administradores'
      using errcode = '42501';
  end if;

  update public.company_members
     set role = p_role, status = p_status
   where company_id = p_company_id and user_id = p_user_id;

  insert into public.notifications (user_id, company_id, kind, title, body)
  values (p_user_id, p_company_id, 'member.updated', 'Seu acesso foi atualizado',
          'Seu papel ou status na empresa foi alterado.');

  perform public.write_audit(p_company_id, 'member.updated', 'company_members',
    p_user_id::text,
    jsonb_build_object('from_role', v_target.role, 'to_role', p_role,
                       'from_status', v_target.status, 'to_status', p_status));
end;
$$;

-- Remover membro (ou sair da empresa, se p_user_id = usuário atual)
create or replace function public.remove_member(p_company_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_my_role public.app_role := public.company_role(p_company_id);
  v_target_role public.app_role;
begin
  select role into v_target_role from public.company_members
   where company_id = p_company_id and user_id = p_user_id;
  if v_target_role is null then
    raise exception 'Membro não encontrado' using errcode = 'P0001';
  end if;

  if p_user_id <> v_uid then
    if not public.has_permission(p_company_id, 'members.manage') then
      raise exception 'Sem permissão para remover membros' using errcode = '42501';
    end if;
    if v_my_role <> 'owner' and v_target_role in ('owner', 'admin') then
      raise exception 'Somente o proprietário pode remover proprietários e administradores'
        using errcode = '42501';
    end if;
  elsif v_my_role is null then
    raise exception 'Você não é membro desta empresa' using errcode = '42501';
  end if;

  delete from public.company_members where company_id = p_company_id and user_id = p_user_id;

  update public.profiles set last_company_id = null
   where id = p_user_id and last_company_id = p_company_id;

  perform public.write_audit(p_company_id,
    case when p_user_id = v_uid then 'member.left' else 'member.removed' end,
    'company_members', p_user_id::text, jsonb_build_object('role', v_target_role));
end;
$$;

-- Lista de membros com e-mail (auth.users não é exposto diretamente ao cliente)
create or replace function public.list_company_members(p_company_id uuid)
returns table (
  user_id uuid, email text, full_name text, role public.app_role,
  status public.member_status, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission(p_company_id, 'members.view') then
    raise exception 'Sem permissão para ver a equipe' using errcode = '42501';
  end if;
  return query
    select m.user_id, u.email::text, p.full_name, m.role, m.status, m.created_at
    from public.company_members m
    join auth.users u on u.id = m.user_id
    left join public.profiles p on p.id = m.user_id
    where m.company_id = p_company_id
    order by m.created_at;
end;
$$;

-- Empresas do usuário atual com o papel em cada uma (para o seletor de empresa)
create or replace function public.my_companies()
returns table (
  id uuid, name text, logo_path text, plan_id text,
  status public.company_status, role public.app_role
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.logo_path, c.plan_id, c.status, m.role
  from public.company_members m
  join public.companies c on c.id = m.company_id
  where m.user_id = (select auth.uid())
    and m.status = 'active'
    and c.status <> 'canceled'
  order by c.name;
$$;

-- -----------------------------------------------------------------------------
-- Execução das funções pelo cliente logado
-- -----------------------------------------------------------------------------
-- Funções: nada para anon/public; só o necessário para authenticated
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.is_platform_admin(),
  public.company_role(uuid),
  public.is_company_member(uuid),
  public.has_permission(uuid, text),
  public.my_permissions(uuid),
  public.shares_company_with(uuid),
  public.create_company(text, text, text),
  public.create_invitation(uuid, text, public.app_role),
  public.revoke_invitation(uuid),
  public.accept_invitation(text),
  public.update_member(uuid, uuid, public.app_role, public.member_status),
  public.remove_member(uuid, uuid),
  public.list_company_members(uuid),
  public.my_companies()
to authenticated;

-- Funções criadas em migrations futuras não ficam executáveis por anon/public
-- automaticamente: cada uma precisa de grant explícito.
alter default privileges in schema public revoke execute on functions from public, anon;
