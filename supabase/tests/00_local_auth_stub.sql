-- SOMENTE PARA TESTE LOCAL EM POSTGRES PURO.
-- Simula o mínimo do Supabase (roles, schema auth, auth.uid()) para validar
-- as migrations e as políticas RLS sem criar projeto na nuvem.
-- NÃO aplicar no Supabase.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
grant usage on schema public, auth, extensions to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key,
  email text unique,
  raw_user_meta_data jsonb default '{}'::jsonb
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated;
