-- =============================================================================
-- Testes de isolamento multiempresa e permissões (RLS)
-- Rodar com: psql -v ON_ERROR_STOP=1 -f 10_rls_tests.sql
-- Cada bloco "expect_fail" precisa falhar; cada "assert" precisa ser verdadeiro.
-- =============================================================================
\set QUIET on

create or replace function pg_temp.as_user(p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub',
    (select id::text from auth.users where email = p_email), false);
  execute 'set role authenticated';
end $$;

create or replace function pg_temp.reset_user() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', false);
end $$;

create or replace function pg_temp.assert(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FALHOU: %', p_msg; end if;
  raise notice 'ok  %', p_msg;
end $$;

create or replace function pg_temp.expect_fail(p_sql text, p_msg text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok  % (bloqueado: %)', p_msg, sqlerrm;
    return;
  end;
  raise exception 'FALHOU (deveria ter sido bloqueado): %', p_msg;
end $$;

grant execute on function pg_temp.assert(boolean, text), pg_temp.expect_fail(text, text),
  pg_temp.as_user(text), pg_temp.reset_user() to authenticated, anon;

-- Usuários de teste
insert into auth.users (id, email, raw_user_meta_data)
  select gen_random_uuid(), e, m::jsonb from (values
  ('alice@a.test',   '{"full_name":"Alice"}'),
  ('bob@b.test',     '{"full_name":"Bob"}'),
  ('carol@a.test',   '{"full_name":"Carol"}'),
  ('dave@a.test',    '{"full_name":"Dave"}'),
  ('eve@rich.test',  '{"full_name":"Eve"}'),
  ('mallory@x.test', '{"full_name":"Mallory"}')) as t(e, m);
insert into public.platform_admins (user_id)
  select id from auth.users where email = 'eve@rich.test';

create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;
insert into ids select email, id from auth.users;

select pg_temp.assert((select count(*) = 6 from public.profiles), 'perfis criados automaticamente no cadastro');

-- Criação de empresas
select pg_temp.as_user('alice@a.test');
insert into ids select 'A', (public.create_company('Empresa A', '12.345.678/0001-90')).id;
select pg_temp.reset_user();

select pg_temp.as_user('bob@b.test');
insert into ids select 'B', (public.create_company('Empresa B')).id;
select pg_temp.assert((select count(*) = 1 from public.companies), 'Bob vê apenas 1 empresa');
select pg_temp.assert(not exists (select 1 from public.companies where id = (select v from ids where k='A')),
  'Bob NÃO vê a Empresa A');
select pg_temp.assert(not exists (select 1 from public.company_members where company_id = (select v from ids where k='A')),
  'Bob NÃO vê membros da Empresa A');
select pg_temp.assert(not exists (select 1 from public.subscriptions where company_id = (select v from ids where k='A')),
  'Bob NÃO vê assinatura da Empresa A');
select pg_temp.assert(not exists (select 1 from public.audit_logs where company_id = (select v from ids where k='A')),
  'Bob NÃO vê auditoria da Empresa A');
select pg_temp.assert(not exists (select 1 from public.profiles where full_name = 'Alice'),
  'Bob NÃO vê perfil da Alice');
select pg_temp.expect_fail($$ select public.list_company_members((select v from ids where k='A')) $$,
  'Bob não lista equipe da Empresa A via RPC');
select pg_temp.expect_fail($$ select public.create_invitation((select v from ids where k='A'), 'x@x.test', 'sales') $$,
  'Bob não convida para a Empresa A');
update public.companies set name = 'hack' where id = (select v from ids where k='A');
select pg_temp.assert((select count(*) = 0 from public.companies where name = 'hack'), 'nome da Empresa A intacto');
select pg_temp.reset_user();

-- Convites
select pg_temp.as_user('alice@a.test');
select pg_temp.assert((select document = '12345678000190' from public.companies), 'CNPJ normalizado para dígitos');
select pg_temp.assert((select 'members.manage' = any(public.my_permissions((select v from ids where k='A'))) ),
  'Proprietária tem members.manage');
create temp table if not exists toks (k text primary key, t text);
grant all on toks to authenticated;
insert into toks values ('carol', public.create_invitation((select v from ids where k='A'), 'Carol@A.test', 'finance'));
insert into toks values ('dave',  public.create_invitation((select v from ids where k='A'), 'dave@a.test', 'admin'));
select pg_temp.expect_fail($$ select public.create_invitation((select v from ids where k='A'), 'z@z.test', 'owner') $$,
  'não é possível convidar como proprietário');
select pg_temp.assert((select count(*) = 2 from public.company_invitations), 'Alice vê os 2 convites');
select pg_temp.assert((select bool_and(length(token_hash) = 64) from public.company_invitations), 'apenas hash do token é salvo');
select pg_temp.expect_fail($$ update public.companies set plan_id = 'business' $$,
  'cliente não troca o próprio plano');
select pg_temp.expect_fail($$ update public.companies set status = 'active' $$,
  'cliente não altera status da empresa');
select pg_temp.expect_fail($$ insert into public.company_members (company_id, user_id, role)
  values ((select v from ids where k='A'), (select v from ids where k='mallory@x.test'), 'owner') $$,
  'inserção direta em company_members bloqueada');
select pg_temp.expect_fail($$ insert into public.audit_logs (company_id, action, entity) values ((select v from ids where k='A'), 'x', 'x') $$,
  'inserção direta em audit_logs bloqueada');
select pg_temp.reset_user();

select pg_temp.as_user('mallory@x.test');
select pg_temp.expect_fail($$ select public.accept_invitation((select t from toks where k='carol')) $$,
  'Mallory não aceita convite enviado para outro e-mail');
select pg_temp.assert((select count(*) = 0 from public.companies), 'Mallory sem empresa não vê nada');
select pg_temp.reset_user();

select pg_temp.as_user('carol@a.test');
select pg_temp.assert(public.accept_invitation((select t from toks where k='carol')) = (select v from ids where k='A'),
  'Carol aceita o convite');
select pg_temp.expect_fail($$ select public.accept_invitation((select t from toks where k='carol')) $$,
  'convite não pode ser reutilizado');
select pg_temp.assert((select public.company_role((select v from ids where k='A')) = 'finance'), 'Carol é Financeiro');
select pg_temp.assert(public.has_permission((select v from ids where k='A'), 'finance.manage'), 'Financeiro tem finance.manage');
select pg_temp.assert(not public.has_permission((select v from ids where k='A'), 'crm.view'), 'Financeiro NÃO tem crm.view');
select pg_temp.assert(not exists (select 1 from public.subscriptions), 'Financeiro NÃO vê assinatura (billing.view)');
select pg_temp.assert((select count(*) = 1 from public.company_members), 'Financeiro vê só a própria linha de membro');
select pg_temp.expect_fail($$ select public.create_invitation((select v from ids where k='A'), 'q@q.test', 'sales') $$,
  'Financeiro não convida');
select pg_temp.expect_fail($$ select public.list_company_members((select v from ids where k='A')) $$,
  'Financeiro não lista a equipe');
update public.companies set name = 'tentativa';
select pg_temp.assert((select name = 'Empresa A' from public.companies), 'Financeiro não edita a empresa (RLS filtra)');
select pg_temp.assert(exists (select 1 from public.profiles where full_name = 'Alice'), 'Carol vê perfil da colega Alice');
select pg_temp.expect_fail($$ update public.profiles set last_company_id = (select v from ids where k='B') $$,
  'Carol não aponta last_company para empresa alheia');
select pg_temp.reset_user();

select pg_temp.as_user('dave@a.test');
select public.accept_invitation((select t from toks where k='dave'));
select pg_temp.assert((select public.company_role((select v from ids where k='A')) = 'admin'), 'Dave é Administrador');
select pg_temp.assert((select count(*) = 3 from public.list_company_members((select v from ids where k='A'))), 'Admin lista 3 membros');
select pg_temp.expect_fail($$ select public.update_member((select v from ids where k='A'),
  (select v from ids where k='alice@a.test'), 'agent') $$,
  'Admin não rebaixa a proprietária');
select pg_temp.expect_fail($$ select public.remove_member((select v from ids where k='A'),
  (select v from ids where k='alice@a.test')) $$,
  'Admin não remove a proprietária');
select public.update_member((select v from ids where k='A'), (select v from ids where k='carol@a.test'), 'sales');
select pg_temp.assert((select role = 'sales' from public.company_members where user_id = (select v from ids where k='carol@a.test')),
  'Admin altera papel de Carol para Comercial');
select pg_temp.expect_fail($$ select public.update_member((select v from ids where k='A'),
  (select v from ids where k='carol@a.test'), 'admin') $$,
  'Admin não promove ninguém a administrador');
select pg_temp.reset_user();

select pg_temp.as_user('alice@a.test');
select pg_temp.expect_fail($$ select public.remove_member((select v from ids where k='A'),
  (select v from ids where k='alice@a.test')) $$,
  'último proprietário não pode sair');
select pg_temp.expect_fail($$ select public.update_member((select v from ids where k='A'),
  (select v from ids where k='alice@a.test'), 'admin') $$,
  'proprietária não altera o próprio papel');
select pg_temp.assert((select count(*) >= 1 from public.notifications where kind = 'member.joined'),
  'Alice recebeu notificação de novo membro');
select pg_temp.assert((select count(*) >= 4 from public.audit_logs), 'Alice vê o registro de atividades');
-- transferir propriedade: promove Dave a proprietário, depois Alice pode sair
select public.update_member((select v from ids where k='A'), (select v from ids where k='dave@a.test'), 'owner');
select public.remove_member((select v from ids where k='A'), (select v from ids where k='alice@a.test'));
select pg_temp.assert((select count(*) = 0 from public.companies), 'Alice saiu e não vê mais a Empresa A');
select pg_temp.reset_user();

select pg_temp.as_user('bob@b.test');
select pg_temp.assert(not exists (select 1 from public.notifications), 'Bob não vê notificações de outros');
select pg_temp.reset_user();

-- Admin da plataforma: metadados sim, dados internos não
select pg_temp.as_user('eve@rich.test');
select pg_temp.assert((select count(*) = 2 from public.companies), 'Admin RICH vê as 2 empresas');
select pg_temp.assert((select count(*) = 2 from public.subscriptions), 'Admin RICH vê as 2 assinaturas');
select pg_temp.assert(not exists (select 1 from public.company_members), 'Admin RICH NÃO vê membros das empresas');
select pg_temp.assert(not exists (select 1 from public.audit_logs), 'Admin RICH NÃO vê auditoria interna');
update public.companies set name = 'alterado pela plataforma';
select pg_temp.assert((select count(*) = 0 from public.companies where name = 'alterado pela plataforma'),
  'Admin RICH não altera empresas pelo cliente');
select pg_temp.reset_user();

-- Anônimo: nada
set role anon;
select pg_temp.expect_fail($$ select * from public.companies $$, 'anon não lê empresas');
select pg_temp.expect_fail($$ select * from public.profiles $$, 'anon não lê perfis');
select pg_temp.expect_fail($$ select public.create_company('x') $$, 'anon não cria empresa');
reset role;

\echo 'TODOS OS TESTES DE RLS PASSARAM'
