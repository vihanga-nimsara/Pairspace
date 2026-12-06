-- Project icon images: a public URL on the workspace plus a public Storage
-- bucket for uploads. Any workspace member can change the icon through the
-- security-definer RPC; the workspaces table itself stays owner-write.

alter table public.workspaces
  add column if not exists icon_url text;

create or replace function public.set_workspace_icon(p_workspace uuid, p_icon text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_workspace_member(p_workspace) then
    raise exception 'not a workspace member';
  end if;
  update public.workspaces
    set icon_url = nullif(trim(p_icon), '')
    where id = p_workspace;
end;
$$;

revoke all on function public.set_workspace_icon(uuid, text) from public;
grant execute on function public.set_workspace_icon(uuid, text) to authenticated;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public)
    values ('workspace-icons', 'workspace-icons', true)
    on conflict (id) do update set public = true;

    drop policy if exists "workspace icons read" on storage.objects;
    create policy "workspace icons read" on storage.objects
      for select using (bucket_id = 'workspace-icons');

    drop policy if exists "workspace icons write" on storage.objects;
    create policy "workspace icons write" on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'workspace-icons'
        and public.is_workspace_member(((storage.foldername(name))[1])::uuid)
      );

    drop policy if exists "workspace icons update" on storage.objects;
    create policy "workspace icons update" on storage.objects
      for update to authenticated
      using (
        bucket_id = 'workspace-icons'
        and public.is_workspace_member(((storage.foldername(name))[1])::uuid)
      )
      with check (
        bucket_id = 'workspace-icons'
        and public.is_workspace_member(((storage.foldername(name))[1])::uuid)
      );

    drop policy if exists "workspace icons delete" on storage.objects;
    create policy "workspace icons delete" on storage.objects
      for delete to authenticated
      using (
        bucket_id = 'workspace-icons'
        and public.is_workspace_member(((storage.foldername(name))[1])::uuid)
      );
  end if;
end;
$$;
