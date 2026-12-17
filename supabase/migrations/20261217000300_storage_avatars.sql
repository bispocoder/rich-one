-- =============================================================================
-- RICH ONE · Fase 1 · Migration 003 — Fotos de perfil e logos (Supabase Storage)
-- =============================================================================
-- avatars:        avatars/<user_id>/<arquivo>    — só o próprio usuário escreve
-- company-logos:  company-logos/<company_id>/<arquivo> — quem tem company.update
-- Ambos são públicos para leitura (imagens exibidas na interface; caminhos usam UUID).
-- Limite: 2 MB, apenas imagens.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png','image/jpeg','image/webp']),
  ('company-logos', 'company-logos', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy "avatars: dono insere" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: dono atualiza" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: dono remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "logos: gestor insere" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'company-logos'
    and public.has_permission(((storage.foldername(name))[1])::uuid, 'company.update'));

create policy "logos: gestor atualiza" on storage.objects
  for update to authenticated
  using (bucket_id = 'company-logos'
    and public.has_permission(((storage.foldername(name))[1])::uuid, 'company.update'))
  with check (bucket_id = 'company-logos'
    and public.has_permission(((storage.foldername(name))[1])::uuid, 'company.update'));

create policy "logos: gestor remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'company-logos'
    and public.has_permission(((storage.foldername(name))[1])::uuid, 'company.update'));

-- my_companies passa a devolver o logo (já devolvia logo_path); perfis de colegas
-- já são visíveis via RLS, então o avatar aparece na lista da equipe.
-- list_company_members ganha avatar_path:
drop function if exists public.list_company_members(uuid);
create function public.list_company_members(p_company_id uuid)
returns table (
  user_id uuid, email text, full_name text, avatar_path text, role public.app_role,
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
    select m.user_id, u.email::text, p.full_name, p.avatar_path, m.role, m.status, m.created_at
    from public.company_members m
    join auth.users u on u.id = m.user_id
    left join public.profiles p on p.id = m.user_id
    where m.company_id = p_company_id
    order by m.created_at;
end;
$$;
revoke execute on function public.list_company_members(uuid) from public, anon;
grant execute on function public.list_company_members(uuid) to authenticated;
