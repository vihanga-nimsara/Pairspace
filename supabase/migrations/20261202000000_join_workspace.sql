create or replace function public.join_workspace(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_workspace uuid;
begin
  if v_user is null then
    raise exception 'not authenticated';
  end if;

  select id into v_workspace
  from public.workspaces
  where code = trim(coalesce(p_code, ''));

  if v_workspace is null then
    raise exception 'No project with that invite code';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace, v_user, 'member')
  on conflict (workspace_id, user_id) do nothing;

  return v_workspace;
end;
$$;

grant execute on function public.join_workspace(text) to authenticated;
