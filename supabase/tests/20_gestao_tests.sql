-- =============================================================================
-- Testes da Fase 2 (Financeiro, CRM, Tarefas). Rodar na MESMA sessão logo
-- depois de 10_rls_tests.sql:  psql -f 10_rls_tests.sql -f 20_gestao_tests.sql
-- =============================================================================
\set QUIET on
select pg_temp.reset_user();
-- Papéis conhecidos na Empresa A: dave = proprietário, carol = comercial, mallory = financeiro
update public.company_members set role = 'sales', status = 'active'
  where company_id = (select v from ids where k='A') and user_id = (select v from ids where k='carol@a.test');
insert into public.company_members (company_id, user_id, role)
  values ((select v from ids where k='A'), (select v from ids where k='mallory@x.test'), 'finance')
  on conflict do nothing;
update public.company_members set role = 'finance', status = 'active'
  where company_id = (select v from ids where k='A') and user_id = (select v from ids where k='mallory@x.test');

-- CRM ------------------------------------------------------------------------
select pg_temp.as_user('carol@a.test');
with t as (insert into public.contacts (company_id, name, source)
  values ((select v from ids where k='A'), 'Cliente Um', 'Indicação') returning id)
  insert into ids select 'contact', id from t;
with t as (insert into public.deals (company_id, contact_id, title, value_cents)
  values ((select v from ids where k='A'), (select v from ids where k='contact'), 'Projeto site', 150000) returning id)
  insert into ids select 'deal', id from t;
update public.deals set stage = 'negotiation' where id = (select v from ids where k='deal');
select pg_temp.assert((select count(*) = 1 from public.contact_interactions where kind = 'stage'),
  'mudança de etapa fica no histórico do cliente');
select pg_temp.expect_fail($$ insert into public.contact_interactions (company_id, contact_id, kind, body)
  values ((select v from ids where k='A'), (select v from ids where k='contact'), 'stage', 'falso') $$,
  'ninguém forja histórico de etapa');
insert into public.contact_interactions (company_id, contact_id, kind, body)
  values ((select v from ids where k='A'), (select v from ids where k='contact'), 'call', 'Ligou pedindo orçamento');
select pg_temp.assert(not exists (select 1 from public.finance_entries), 'Comercial NÃO vê o financeiro');
select pg_temp.expect_fail($$ insert into public.finance_entries (company_id, kind, description, amount_cents, due_date)
  values ((select v from ids where k='A'), 'expense', 'x', 100, current_date) $$, 'Comercial não lança no financeiro');
select pg_temp.reset_user();

select pg_temp.as_user('bob@b.test');
select pg_temp.assert(not exists (select 1 from public.contacts), 'Bob NÃO vê clientes da Empresa A');
select pg_temp.assert(not exists (select 1 from public.deals), 'Bob NÃO vê oportunidades da Empresa A');
select pg_temp.expect_fail($$ insert into public.contacts (company_id, name)
  values ((select v from ids where k='A'), 'invasor') $$, 'Bob não cria cliente na Empresa A');
select pg_temp.expect_fail($$ insert into public.deals (company_id, contact_id, title)
  values ((select v from ids where k='B'), (select v from ids where k='contact'), 'roubo') $$,
  'Bob não liga oportunidade da empresa dele a cliente da Empresa A');
update public.deals set title = 'x';
select pg_temp.reset_user();
select pg_temp.assert((select title = 'Projeto site' from public.deals where id = (select v from ids where k='deal')), 'Bob não altera oportunidades da A');
select pg_temp.reset_user();

-- Financeiro ------------------------------------------------------------------
select pg_temp.as_user('mallory@x.test');
with t as (insert into public.finance_accounts (company_id, name, opening_balance_cents)
  values ((select v from ids where k='A'), 'Banco', 100000) returning id)
  insert into ids select 'acc', id from t;
insert into public.finance_entries (company_id, kind, description, amount_cents, due_date, status, paid_date, account_id)
  values ((select v from ids where k='A'), 'expense', 'Material', 20000, current_date, 'paid', current_date, (select v from ids where k='acc'));
insert into public.finance_recurring (company_id, description, amount_cents, day_of_month, category)
  values ((select v from ids where k='A'), 'Aluguel', 300000, 31, 'Aluguel');
select pg_temp.assert(public.generate_recurring_entries((select v from ids where k='A')) = 2, 'custo fixo gera mês atual e o próximo');
select pg_temp.assert(public.generate_recurring_entries((select v from ids where k='A')) = 0, 'gerar de novo não duplica');
delete from public.finance_entries where recurring_id is not null and due_date > current_date + 31;
select pg_temp.assert(public.generate_recurring_entries((select v from ids where k='A')) = 0, 'lançamento apagado não volta');
select pg_temp.assert((select bool_and(cost_type = 'fixed') from public.finance_entries where recurring_id is not null), 'gerados contam como custo fixo');
select pg_temp.assert((select count(*) >= 1 from public.contacts), 'Financeiro vê clientes (para vincular receitas)');
select pg_temp.expect_fail($$ insert into public.contacts (company_id, name) values ((select v from ids where k='A'), 'x') $$,
  'Financeiro não edita o CRM');
select pg_temp.expect_fail($$ select public.deal_register_income((select v from ids where k='deal'), current_date, true) $$,
  'receita só para venda concluída');
select pg_temp.reset_user();

select pg_temp.as_user('carol@a.test');
update public.deals set stage = 'won' where id = (select v from ids where k='deal');
select pg_temp.expect_fail($$ select public.deal_register_income((select v from ids where k='deal'), current_date, true) $$,
  'Comercial não registra receita');
select pg_temp.reset_user();

select pg_temp.as_user('mallory@x.test');
select public.deal_register_income((select v from ids where k='deal'), current_date, true);
select public.deal_register_income((select v from ids where k='deal'), current_date, true);
select pg_temp.assert((select count(*) = 1 from public.finance_entries where deal_id = (select v from ids where k='deal')),
  'venda concluída vira UMA receita (sem duplicar)');
select pg_temp.assert(((public.dashboard_summary((select v from ids where k='A')))->'finance'->>'balance')::bigint = 100000 - 20000 + 150000,
  'saldo = saldo inicial + recebido - pago');
select pg_temp.assert((public.dashboard_summary((select v from ids where k='A'))) ? 'crm' = false, 'Financeiro não recebe indicadores do CRM');
select pg_temp.reset_user();

select pg_temp.as_user('bob@b.test');
select pg_temp.assert(not exists (select 1 from public.finance_entries), 'Bob NÃO vê o financeiro da A');
select pg_temp.assert(not exists (select 1 from public.finance_accounts), 'Bob NÃO vê contas da A');
select pg_temp.assert(public.generate_recurring_entries((select v from ids where k='A')) = 0, 'Bob não gera lançamentos na A');
select pg_temp.assert((public.dashboard_summary((select v from ids where k='A'))) = '{}'::jsonb, 'Bob não recebe indicadores da A');
select pg_temp.reset_user();

-- Tarefas ---------------------------------------------------------------------
select pg_temp.as_user('dave@a.test');
with t as (insert into public.departments (company_id, name)
  values ((select v from ids where k='A'), 'Comercial') returning id)
  insert into ids select 'dep', id from t;
with t as (insert into public.tasks (company_id, title, assignee_id, department_id)
  values ((select v from ids where k='A'), 'Ligar para cliente', (select v from ids where k='carol@a.test'), (select v from ids where k='dep')) returning id)
  insert into ids select 'task', id from t;
select pg_temp.expect_fail($$ insert into public.tasks (company_id, title, assignee_id)
  values ((select v from ids where k='A'), 'x', (select v from ids where k='bob@b.test')) $$,
  'não atribui tarefa a quem não é da empresa');
select pg_temp.reset_user();

select pg_temp.assert((select count(*) = 1 from public.notifications where kind = 'task.assigned'
  and user_id = (select v from ids where k='carol@a.test')), 'responsável é notificado');

select pg_temp.as_user('carol@a.test');
update public.tasks set status = 'done' where id = (select v from ids where k='task');
select pg_temp.assert((select completed_at is not null from public.tasks where id = (select v from ids where k='task')),
  'responsável conclui a própria tarefa');
select pg_temp.expect_fail($$ update public.tasks set title = 'mudei' where id = (select v from ids where k='task') $$,
  'sem tasks.manage não edita o conteúdo da tarefa');
insert into public.task_comments (company_id, task_id, body)
  values ((select v from ids where k='A'), (select v from ids where k='task'), 'Feito!');
select pg_temp.expect_fail($$ insert into public.tasks (company_id, title) values ((select v from ids where k='A'), 'x') $$,
  'sem tasks.manage não cria tarefa');
select pg_temp.reset_user();
select pg_temp.assert((select count(*) = 1 from public.notifications where kind = 'task.comment'
  and user_id = (select v from ids where k='dave@a.test')), 'criador é notificado do comentário');

select pg_temp.as_user('bob@b.test');
select pg_temp.assert(not exists (select 1 from public.tasks), 'Bob NÃO vê tarefas da A');
select pg_temp.assert(not exists (select 1 from public.task_comments), 'Bob NÃO vê comentários da A');
select pg_temp.expect_fail($$ insert into public.task_comments (company_id, task_id, body)
  values ((select v from ids where k='B'), (select v from ids where k='task'), 'x') $$,
  'Bob não comenta em tarefa da A');
select pg_temp.reset_user();

-- Empresa suspensa fica somente leitura
update public.companies set status = 'suspended' where id = (select v from ids where k='A');
select pg_temp.as_user('dave@a.test');
select pg_temp.assert((select count(*) >= 1 from public.contacts), 'empresa suspensa ainda lê os dados');
select pg_temp.expect_fail($$ insert into public.contacts (company_id, name) values ((select v from ids where k='A'), 'x') $$,
  'empresa suspensa não grava');
select pg_temp.reset_user();
update public.companies set status = 'active' where id = (select v from ids where k='A');

select pg_temp.as_user('dave@a.test');
delete from public.finance_entries where description = 'Material';
select pg_temp.reset_user();
select pg_temp.assert(exists (select 1 from public.audit_logs where action = 'finance_entries.deleted'), 'exclusão no financeiro é auditada');

set role anon;
select pg_temp.expect_fail($$ select * from public.finance_entries $$, 'anon não lê financeiro');
select pg_temp.expect_fail($$ select * from public.contacts $$, 'anon não lê clientes');
reset role;

-- Admin da plataforma não vê dados de negócio
select pg_temp.as_user('eve@rich.test');
select pg_temp.assert(not exists (select 1 from public.contacts) and not exists (select 1 from public.finance_entries)
  and not exists (select 1 from public.tasks), 'Admin RICH NÃO vê dados de negócio das empresas');
select pg_temp.reset_user();
\echo 'TODOS OS TESTES DA FASE 2 PASSARAM'
