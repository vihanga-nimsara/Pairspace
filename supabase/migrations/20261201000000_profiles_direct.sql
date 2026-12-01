-- =============================================================================
-- Profiles, public handles and direct messages
-- =============================================================================

alter table public.profiles add column if not exists handle text;
alter table public.profiles add column if not exists bio text not null default '';

-- Backfill a readable handle for existing accounts: name slug + short suffix.
update public.profiles p
set handle = (
  select
    substr(base, 1, 18) || '-' || substr(md5(p.id::text), 1, 4)
  from (
    select
      coalesce(
        nullif(
          trim(both '-' from lower(regexp_replace(coalesce(nullif(trim(p.display_name), ''), 'user'), '[^a-zA-Z0-9]+', '-', 'g'))),
          ''
        ),
        'user'
      ) as base
  ) s
)
where p.handle is null;

create unique index if not exists profiles_handle_key on public.profiles (lower(handle));

-- New auth users get a handle from their display name.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_handle text;
begin
  v_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    new.raw_user_meta_data ->> 'user_name',
    split_part(coalesce(new.email, 'you@example.com'), '@', 1)
  );

  v_handle := trim(both '-' from lower(regexp_replace(v_name, '[^a-zA-Z0-9]+', '-', 'g')));
  if length(v_handle) < 3 then
    v_handle := 'user';
  end if;
  v_handle := substr(v_handle, 1, 18) || '-' || substr(md5(random()::text), 1, 4);

  insert into public.profiles (id, display_name, avatar_url, handle)
  values (
    new.id,
    v_name,
    new.raw_user_meta_data ->> 'avatar_url',
    v_handle
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- =============================================================================
-- Direct threads + messages
-- =============================================================================

create table if not exists public.direct_threads (
  id              uuid primary key default gen_random_uuid(),
  user_a          uuid not null references public.profiles (id) on delete cascade,
  user_b          uuid not null references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  constraint direct_threads_pair check (user_a <> user_b),
  constraint direct_threads_order check (user_a < user_b),
  unique (user_a, user_b)
);

create table if not exists public.direct_messages (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.direct_threads (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists direct_messages_thread_idx
  on public.direct_messages (thread_id, created_at);
create index if not exists direct_threads_recent_idx
  on public.direct_threads (last_message_at desc);

alter table public.direct_threads enable row level security;
alter table public.direct_messages enable row level security;

drop policy if exists direct_threads_select on public.direct_threads;
create policy direct_threads_select on public.direct_threads
  for select to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists direct_threads_insert on public.direct_threads;
create policy direct_threads_insert on public.direct_threads
  for insert to authenticated
  with check ((auth.uid() = user_a or auth.uid() = user_b) and user_a < user_b);

drop policy if exists direct_messages_select on public.direct_messages;
create policy direct_messages_select on public.direct_messages
  for select to authenticated
  using (exists (
    select 1 from public.direct_threads t
    where t.id = thread_id and (t.user_a = auth.uid() or t.user_b = auth.uid())
  ));

drop policy if exists direct_messages_insert on public.direct_messages;
create policy direct_messages_insert on public.direct_messages
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.direct_threads t
      where t.id = thread_id and (t.user_a = auth.uid() or t.user_b = auth.uid())
    )
  );

create or replace function public.touch_direct_thread()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.direct_threads
  set last_message_at = new.created_at
  where id = new.thread_id;
  return new;
end;
$$;

drop trigger if exists direct_messages_touch_thread on public.direct_messages;
create trigger direct_messages_touch_thread
  after insert on public.direct_messages
  for each row execute function public.touch_direct_thread();

-- Realtime for direct messages (ignore if already published).
do $$
begin
  alter publication supabase_realtime add table public.direct_messages;
exception
  when undefined_object then null;
  when duplicate_object then null;
end;
$$;

-- Connect to another user by their public handle and return the thread id.
create or replace function public.connect_by_handle(p_handle text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_other uuid;
  v_a uuid;
  v_b uuid;
  v_id uuid;
begin
  if v_me is null then
    raise exception 'not authenticated';
  end if;

  select id into v_other
  from public.profiles
  where lower(handle) = lower(trim(both '@' from coalesce(p_handle, '')));

  if v_other is null then
    raise exception 'No user with that ID';
  end if;
  if v_other = v_me then
    raise exception 'That is your own ID';
  end if;

  v_a := least(v_me, v_other);
  v_b := greatest(v_me, v_other);

  select id into v_id from public.direct_threads where user_a = v_a and user_b = v_b;
  if v_id is null then
    insert into public.direct_threads (user_a, user_b)
    values (v_a, v_b)
    returning id into v_id;
  end if;

  return v_id;
end;
$$;
