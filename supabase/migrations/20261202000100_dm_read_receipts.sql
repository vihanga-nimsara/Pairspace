-- =============================================================================
-- Read receipts for direct messages
-- =============================================================================

alter table public.direct_messages add column if not exists read_at timestamptz;

create index if not exists direct_messages_unread_idx
  on public.direct_messages (thread_id, created_at)
  where read_at is null;

-- Recipient-only read marking. Returns the number of messages marked.
create or replace function public.mark_thread_read(p_thread_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  if not exists (
    select 1 from public.direct_threads t
    where t.id = p_thread_id and (t.user_a = v_uid or t.user_b = v_uid)
  ) then
    raise exception 'not a participant';
  end if;

  update public.direct_messages
  set read_at = now()
  where thread_id = p_thread_id
    and author_id <> v_uid
    and read_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on function public.mark_thread_read(uuid) to authenticated;
