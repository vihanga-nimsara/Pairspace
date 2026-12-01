-- 0001_init.sql — PairSpace Group Project Hub
--
-- Schema, row level security, contribution tracking and realtime for the
-- desktop app. Run it with:
--
--   supabase link --project-ref <ref>
--   supabase db push
--
-- Nothing here is destructive on a fresh project. Do not re-run this file on a
-- database that already has these objects.

create extension if not exists pgcrypto;

-- =============================================================================
-- 1. People and projects
-- =============================================================================

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  avatar_url   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.workspaces (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(trim(name)) between 1 and 80),
  subject      text not null default '',
  code         text not null unique check (code ~ '^[a-z0-9-]{4,24}$'),
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  deadline     date not null,
  archived     boolean not null default false,
  -- Contribution weights. Defaults mirror the desktop report.
  weight_s     numeric not null default 1 check (weight_s > 0),
  weight_m     numeric not null default 2 check (weight_m > 0),
  weight_l     numeric not null default 3 check (weight_l > 0),
  weight_file  numeric not null default 3 check (weight_file > 0),
  weight_comment numeric not null default 1 check (weight_comment > 0),
  weight_meeting numeric not null default 4 check (weight_meeting > 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at    timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

-- One evidence repository per project. Commit data itself is fetched by a
-- trusted job and shown alongside the contribution report.
create table public.github_repos (
  workspace_id  uuid primary key references public.workspaces (id) on delete cascade,
  owner         text not null check (length(trim(owner)) > 0),
  name          text not null check (length(trim(name)) > 0),
  branch        text not null default 'main',
  html_url      text,
  last_synced_at timestamptz,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);

-- =============================================================================
-- 2. Board
-- =============================================================================

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title        text not null check (length(trim(title)) between 1 and 160),
  description  text not null default '',
  status       text not null default 'todo' check (status in ('todo', 'progress', 'review', 'done')),
  assignee_id  uuid references public.profiles (id) on delete set null,
  due_date     date,
  priority     text not null default 'med' check (priority in ('low', 'med', 'high')),
  size         text not null default 'M' check (size in ('S', 'M', 'L')),
  position     integer not null default 0,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  completed_at timestamptz
);

create table public.task_checklist_items (
  id       uuid primary key default gen_random_uuid(),
  task_id  uuid not null references public.tasks (id) on delete cascade,
  text     text not null check (length(trim(text)) > 0),
  done     boolean not null default false,
  position integer not null default 0
);

-- =============================================================================
-- 3. Files, versions and comments
-- =============================================================================

create table public.file_folders (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name         text not null check (length(trim(name)) between 1 and 60),
  created_at   timestamptz not null default now(),
  unique (workspace_id, name)
);

create table public.files (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  folder_id    uuid references public.file_folders (id) on delete set null,
  name         text not null check (length(trim(name)) > 0),
  kind         text not null default 'doc'
               check (kind in ('doc', 'sheet', 'pdf', 'design', 'code', 'drive', 'github')),
  owner_id     uuid references public.profiles (id) on delete set null,
  storage_path text,
  external_url text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint files_location check (storage_path is not null or external_url is not null)
);

create table public.file_versions (
  id           uuid primary key default gen_random_uuid(),
  file_id      uuid not null references public.files (id) on delete cascade,
  version      integer not null check (version > 0),
  author_id    uuid references public.profiles (id) on delete set null,
  note         text not null default '',
  storage_path text,
  created_at   timestamptz not null default now(),
  unique (file_id, version)
);

create table public.file_comments (
  id         uuid primary key default gen_random_uuid(),
  file_id    uuid not null references public.files (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);

-- =============================================================================
-- 4. Project feed, mentions and notifications
-- =============================================================================

create table public.messages (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  author_id    uuid references public.profiles (id) on delete set null,
  body         text not null check (length(trim(body)) > 0),
  system       boolean not null default false,
  created_at   timestamptz not null default now(),
  edited_at    timestamptz,
  deleted_at   timestamptz
);

create table public.message_mentions (
  message_id        uuid not null references public.messages (id) on delete cascade,
  mentioned_user_id uuid not null references public.profiles (id) on delete cascade,
  read_at           timestamptz,
  primary key (message_id, mentioned_user_id)
);

create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  workspace_id uuid references public.workspaces (id) on delete cascade,
  kind         text not null default 'system' check (kind in ('mention', 'due', 'meeting', 'system')),
  title        text not null,
  body         text not null default '',
  link         jsonb,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);

-- =============================================================================
-- 5. Meetings
-- =============================================================================

create table public.meetings (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces (id) on delete cascade,
  title            text not null check (length(trim(title)) between 1 and 160),
  starts_at        timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes between 5 and 480),
  notes            text not null default '',
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.meeting_attendees (
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  attended   boolean not null default false,
  primary key (meeting_id, user_id)
);

create table public.meeting_actions (
  id         uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  text       text not null check (length(trim(text)) > 0),
  done       boolean not null default false,
  task_id    uuid references public.tasks (id) on delete set null,
  position   integer not null default 0,
  created_at timestamptz not null default now()
);

-- =============================================================================
-- 6. Activity timeline (immutable log used by the contribution view)
-- =============================================================================

create table public.activity_events (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  actor_id     uuid references public.profiles (id) on delete set null,
  kind         text not null check (
                 kind in ('task_completed', 'file_uploaded', 'file_version', 'comment', 'meeting_attended')
               ),
  subject_id   uuid,
  weight       numeric not null default 0,
  created_at   timestamptz not null default now()
);

-- =============================================================================
-- 7. Indexes
-- =============================================================================

create index workspaces_owner_idx        on public.workspaces (owner_id);
create index workspace_members_user_idx  on public.workspace_members (user_id);
create index tasks_workspace_idx         on public.tasks (workspace_id, status, position);
create index tasks_assignee_idx          on public.tasks (assignee_id);
create index tasks_due_idx               on public.tasks (workspace_id, due_date) where status <> 'done';
create index checklist_task_idx          on public.task_checklist_items (task_id, position);
create index file_folders_workspace_idx  on public.file_folders (workspace_id);
create index files_workspace_idx         on public.files (workspace_id, folder_id);
create index file_versions_file_idx      on public.file_versions (file_id, version desc);
create index file_comments_file_idx      on public.file_comments (file_id, created_at);
create index messages_workspace_idx      on public.messages (workspace_id, created_at);
create index messages_search_idx         on public.messages
  using gin (to_tsvector('english', body));
create index mentions_user_idx           on public.message_mentions (mentioned_user_id);
create index notifications_user_idx      on public.notifications (user_id, created_at desc);
create index meetings_workspace_idx      on public.meetings (workspace_id, starts_at);
create index meeting_actions_meeting_idx on public.meeting_actions (meeting_id, position);
create index activity_workspace_idx      on public.activity_events (workspace_id, created_at desc);
create index activity_actor_idx          on public.activity_events (actor_id, created_at desc);

-- =============================================================================
-- 8. updated_at triggers
-- =============================================================================

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger workspaces_touch before update on public.workspaces
  for each row execute function public.touch_updated_at();
create trigger tasks_touch before update on public.tasks
  for each row execute function public.touch_updated_at();
create trigger files_touch before update on public.files
  for each row execute function public.touch_updated_at();
create trigger meetings_touch before update on public.meetings
  for each row execute function public.touch_updated_at();

-- Keep completed_at honest even when clients forget it.
create or replace function public.touch_task_completed_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'done' and (old.status is distinct from 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger tasks_completed_at before update of status on public.tasks
  for each row execute function public.touch_task_completed_at();

create or replace function public.set_task_completed_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'done' then
    new.completed_at := coalesce(new.completed_at, now());
  end if;
  return new;
end;
$$;

create trigger tasks_completed_at_insert before insert on public.tasks
  for each row execute function public.set_task_completed_at();

-- =============================================================================
-- 9. New auth user -> profile
-- =============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      new.raw_user_meta_data ->> 'user_name',
      split_part(coalesce(new.email, 'you@example.com'), '@', 1)
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for accounts that existed before this schema was applied.
-- New sign-ups are handled by the trigger above.
insert into public.profiles (id, display_name, avatar_url)
select
  u.id,
  coalesce(
    u.raw_user_meta_data ->> 'full_name',
    u.raw_user_meta_data ->> 'name',
    u.raw_user_meta_data ->> 'user_name',
    split_part(coalesce(u.email, 'you@example.com'), '@', 1)
  ),
  u.raw_user_meta_data ->> 'avatar_url'
from auth.users u
on conflict (id) do nothing;

-- =============================================================================
-- 10. Membership helpers
--     security definer so policies on workspace_members cannot recurse.
-- =============================================================================

create or replace function public.is_workspace_member(p_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_workspace_admin(p_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace
      and m.user_id = auth.uid()
      and m.role in ('owner', 'admin')
  );
$$;

create or replace function public.is_workspace_owner(p_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace
      and m.user_id = auth.uid()
      and m.role = 'owner'
  );
$$;

-- Anyone with the invite code can join. The code is the secret; membership is
-- written by this definer function so a non-member never needs a select policy
-- on workspaces just to look it up.
create or replace function public.join_workspace(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  select id into v_id
  from public.workspaces
  where code = lower(trim(p_code)) and not archived;

  if v_id is null then
    raise exception 'invalid invite code';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_id, auth.uid(), 'member')
  on conflict (workspace_id, user_id) do nothing;

  return v_id;
end;
$$;

create or replace function public.leave_workspace(p_workspace uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.workspace_members
    where workspace_id = p_workspace and user_id = auth.uid() and role = 'owner'
  ) then
    raise exception 'the owner cannot leave a project; transfer ownership first';
  end if;

  delete from public.workspace_members
  where workspace_id = p_workspace and user_id = auth.uid();
end;
$$;

create or replace function public.create_workspace(p_name text, p_subject text, p_deadline date)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id   uuid;
  v_code text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  v_code := lower(regexp_replace(trim(p_name), '[^a-zA-Z0-9]+', '-', 'g'));
  v_code := trim(both '-' from v_code);
  if length(v_code) < 4 then
    v_code := 'group';
  end if;
  v_code := substr(v_code, 1, 12) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);

  insert into public.workspaces (name, subject, code, owner_id, deadline)
  values (trim(p_name), coalesce(trim(p_subject), ''), v_code, auth.uid(), p_deadline)
  returning id into v_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_id, auth.uid(), 'owner');

  insert into public.file_folders (workspace_id, name)
  values (v_id, 'Research'), (v_id, 'Design'), (v_id, 'Links'), (v_id, 'Report')
  on conflict do nothing;

  return v_id;
end;
$$;

-- =============================================================================
-- 11. Activity logging (contribution timeline)
-- =============================================================================

create or replace function public.log_task_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_weight numeric;
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    v_weight := case new.size when 'S' then 1 when 'M' then 2 else 3 end * 10;
    insert into public.activity_events (workspace_id, actor_id, kind, subject_id, weight)
    values (new.workspace_id, coalesce(new.assignee_id, new.created_by), 'task_completed', new.id, v_weight);
  end if;
  return new;
end;
$$;

create trigger tasks_activity_insert
  after insert on public.tasks
  for each row execute function public.log_task_activity();

create trigger tasks_activity_update
  after update of status on public.tasks
  for each row execute function public.log_task_activity();

create or replace function public.log_file_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
begin
  select workspace_id into v_workspace from public.files where id = new.file_id;
  insert into public.activity_events (workspace_id, actor_id, kind, subject_id, weight)
  values (v_workspace, new.author_id, 'file_version', new.id, 3);
  return new;
end;
$$;

create trigger file_versions_activity
  after insert on public.file_versions
  for each row execute function public.log_file_activity();

create or replace function public.log_comment_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
begin
  select workspace_id into v_workspace from public.files where id = new.file_id;
  insert into public.activity_events (workspace_id, actor_id, kind, subject_id, weight)
  values (v_workspace, new.author_id, 'comment', new.id, 1);
  return new;
end;
$$;

create trigger file_comments_activity
  after insert on public.file_comments
  for each row execute function public.log_comment_activity();

create or replace function public.log_attendance_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace uuid;
begin
  if new.attended and (tg_op = 'INSERT' or old.attended is distinct from true) then
    select workspace_id into v_workspace from public.meetings where id = new.meeting_id;
    insert into public.activity_events (workspace_id, actor_id, kind, subject_id, weight)
    values (v_workspace, new.user_id, 'meeting_attended', new.meeting_id, 4);
  end if;
  return new;
end;
$$;

create trigger meeting_attendance_activity
  after insert or update of attended on public.meeting_attendees
  for each row execute function public.log_attendance_activity();

-- =============================================================================
-- 12. Mention -> notification
-- =============================================================================

create or replace function public.notify_mention()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author    uuid;
  v_workspace uuid;
  v_body      text;
  v_name      text;
begin
  select author_id, workspace_id, body
  into v_author, v_workspace, v_body
  from public.messages
  where id = new.message_id;

  if v_author is null or new.mentioned_user_id = v_author then
    return new;
  end if;

  select display_name into v_name from public.profiles where id = v_author;

  insert into public.notifications (user_id, workspace_id, kind, title, body, link)
  values (
    new.mentioned_user_id,
    v_workspace,
    'mention',
    coalesce(v_name, 'A teammate') || ' mentioned you',
    left(v_body, 280),
    jsonb_build_object('message_id', new.message_id, 'workspace_id', v_workspace)
  );

  return new;
end;
$$;

create trigger message_mentions_notify
  after insert on public.message_mentions
  for each row execute function public.notify_mention();

-- =============================================================================
-- 13. Row level security
-- =============================================================================

alter table public.profiles              enable row level security;
alter table public.workspaces            enable row level security;
alter table public.workspace_members     enable row level security;
alter table public.github_repos          enable row level security;
alter table public.tasks                 enable row level security;
alter table public.task_checklist_items  enable row level security;
alter table public.file_folders          enable row level security;
alter table public.files                 enable row level security;
alter table public.file_versions         enable row level security;
alter table public.file_comments         enable row level security;
alter table public.messages              enable row level security;
alter table public.message_mentions      enable row level security;
alter table public.notifications         enable row level security;
alter table public.meetings              enable row level security;
alter table public.meeting_attendees     enable row level security;
alter table public.meeting_actions       enable row level security;
alter table public.activity_events       enable row level security;

-- profiles -------------------------------------------------------------------
create policy profiles_select on public.profiles
  for select to authenticated using (true);

create policy profiles_insert_self on public.profiles
  for insert to authenticated with check (id = auth.uid());

create policy profiles_update_self on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- workspaces -----------------------------------------------------------------
create policy workspaces_select_member on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));

create policy workspaces_update_owner on public.workspaces
  for update to authenticated
  using (public.is_workspace_owner(id)) with check (public.is_workspace_owner(id));

create policy workspaces_delete_owner on public.workspaces
  for delete to authenticated using (public.is_workspace_owner(id));

-- workspace_members ----------------------------------------------------------
create policy workspace_members_select_member on public.workspace_members
  for select to authenticated using (public.is_workspace_member(workspace_id));

create policy workspace_members_insert_owner on public.workspace_members
  for insert to authenticated
  with check (public.is_workspace_owner(workspace_id));

create policy workspace_members_update_owner on public.workspace_members
  for update to authenticated
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));

-- Members leave through leave_workspace(); owners may remove anybody else.
create policy workspace_members_delete on public.workspace_members
  for delete to authenticated
  using (
    (user_id = auth.uid() and role <> 'owner')
    or (public.is_workspace_owner(workspace_id) and user_id <> auth.uid())
  );

-- github_repos ---------------------------------------------------------------
create policy github_repos_select_member on public.github_repos
  for select to authenticated using (public.is_workspace_member(workspace_id));

create policy github_repos_insert_admin on public.github_repos
  for insert to authenticated
  with check (public.is_workspace_admin(workspace_id) and created_by = auth.uid());

create policy github_repos_update_admin on public.github_repos
  for update to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

create policy github_repos_delete_admin on public.github_repos
  for delete to authenticated using (public.is_workspace_admin(workspace_id));

-- tasks ----------------------------------------------------------------------
create policy tasks_select_member on public.tasks
  for select to authenticated using (public.is_workspace_member(workspace_id));

create policy tasks_insert_member on public.tasks
  for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and created_by = auth.uid());

create policy tasks_update_member on public.tasks
  for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy tasks_delete_member on public.tasks
  for delete to authenticated using (public.is_workspace_member(workspace_id));

-- task_checklist_items -------------------------------------------------------
create policy checklist_select_member on public.task_checklist_items
  for select to authenticated
  using (exists (
    select 1 from public.tasks t
    where t.id = task_id and public.is_workspace_member(t.workspace_id)
  ));

create policy checklist_insert_member on public.task_checklist_items
  for insert to authenticated
  with check (exists (
    select 1 from public.tasks t
    where t.id = task_id and public.is_workspace_member(t.workspace_id)
  ));

create policy checklist_update_member on public.task_checklist_items
  for update to authenticated
  using (exists (
    select 1 from public.tasks t
    where t.id = task_id and public.is_workspace_member(t.workspace_id)
  ))
  with check (exists (
    select 1 from public.tasks t
    where t.id = task_id and public.is_workspace_member(t.workspace_id)
  ));

create policy checklist_delete_member on public.task_checklist_items
  for delete to authenticated
  using (exists (
    select 1 from public.tasks t
    where t.id = task_id and public.is_workspace_member(t.workspace_id)
  ));

-- file_folders ---------------------------------------------------------------
create policy folders_select_member on public.file_folders
  for select to authenticated using (public.is_workspace_member(workspace_id));

create policy folders_insert_member on public.file_folders
  for insert to authenticated with check (public.is_workspace_member(workspace_id));

create policy folders_update_member on public.file_folders
  for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy folders_delete_member on public.file_folders
  for delete to authenticated using (public.is_workspace_member(workspace_id));

-- files ----------------------------------------------------------------------
create policy files_select_member on public.files
  for select to authenticated using (public.is_workspace_member(workspace_id));

create policy files_insert_member on public.files
  for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and owner_id = auth.uid());

create policy files_update_member on public.files
  for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy files_delete_owner_or_admin on public.files
  for delete to authenticated
  using (owner_id = auth.uid() or public.is_workspace_admin(workspace_id));

-- file_versions --------------------------------------------------------------
create policy versions_select_member on public.file_versions
  for select to authenticated
  using (exists (
    select 1 from public.files f
    where f.id = file_id and public.is_workspace_member(f.workspace_id)
  ));

create policy versions_insert_member on public.file_versions
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.files f
      where f.id = file_id and public.is_workspace_member(f.workspace_id)
    )
  );

-- file_comments --------------------------------------------------------------
create policy comments_select_member on public.file_comments
  for select to authenticated
  using (exists (
    select 1 from public.files f
    where f.id = file_id and public.is_workspace_member(f.workspace_id)
  ));

create policy comments_insert_self on public.file_comments
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.files f
      where f.id = file_id and public.is_workspace_member(f.workspace_id)
    )
  );

create policy comments_update_own on public.file_comments
  for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

create policy comments_delete_own on public.file_comments
  for delete to authenticated using (author_id = auth.uid());

-- messages -------------------------------------------------------------------
create policy messages_select_member on public.messages
  for select to authenticated
  using (deleted_at is null and public.is_workspace_member(workspace_id));

create policy messages_insert_self on public.messages
  for insert to authenticated
  with check (author_id = auth.uid() and public.is_workspace_member(workspace_id));

create policy messages_update_own on public.messages
  for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

create policy messages_delete_own on public.messages
  for delete to authenticated using (author_id = auth.uid());

-- message_mentions -----------------------------------------------------------
create policy mentions_select_member on public.message_mentions
  for select to authenticated
  using (exists (
    select 1 from public.messages m
    where m.id = message_id and public.is_workspace_member(m.workspace_id)
  ));

create policy mentions_insert_author on public.message_mentions
  for insert to authenticated
  with check (exists (
    select 1 from public.messages m
    where m.id = message_id
      and m.author_id = auth.uid()
      and public.is_workspace_member(m.workspace_id)
  ));

create policy mentions_update_self on public.message_mentions
  for update to authenticated
  using (mentioned_user_id = auth.uid())
  with check (mentioned_user_id = auth.uid());

-- notifications --------------------------------------------------------------
-- Rows are written by the mention trigger or the service role (due reminders).
create policy notifications_select_own on public.notifications
  for select to authenticated using (user_id = auth.uid());

create policy notifications_update_own on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy notifications_delete_own on public.notifications
  for delete to authenticated using (user_id = auth.uid());

-- meetings -------------------------------------------------------------------
create policy meetings_select_member on public.meetings
  for select to authenticated using (public.is_workspace_member(workspace_id));

create policy meetings_insert_member on public.meetings
  for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and created_by = auth.uid());

create policy meetings_update_member on public.meetings
  for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy meetings_delete_creator_or_admin on public.meetings
  for delete to authenticated
  using (created_by = auth.uid() or public.is_workspace_admin(workspace_id));

-- meeting_attendees ----------------------------------------------------------
create policy attendees_select_member on public.meeting_attendees
  for select to authenticated
  using (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and public.is_workspace_member(m.workspace_id)
  ));

create policy attendees_insert_self_or_host on public.meeting_attendees
  for insert to authenticated
  with check (
    exists (
      select 1 from public.meetings m
      where m.id = meeting_id
        and public.is_workspace_member(m.workspace_id)
        and (user_id = auth.uid() or m.created_by = auth.uid())
    )
  );

create policy attendees_update_self_or_host on public.meeting_attendees
  for update to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.meetings m where m.id = meeting_id and m.created_by = auth.uid())
  )
  with check (
    user_id = auth.uid()
    or exists (select 1 from public.meetings m where m.id = meeting_id and m.created_by = auth.uid())
  );

-- meeting_actions ------------------------------------------------------------
create policy actions_select_member on public.meeting_actions
  for select to authenticated
  using (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and public.is_workspace_member(m.workspace_id)
  ));

create policy actions_insert_member on public.meeting_actions
  for insert to authenticated
  with check (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and public.is_workspace_member(m.workspace_id)
  ));

create policy actions_update_member on public.meeting_actions
  for update to authenticated
  using (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and public.is_workspace_member(m.workspace_id)
  ))
  with check (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and public.is_workspace_member(m.workspace_id)
  ));

create policy actions_delete_member on public.meeting_actions
  for delete to authenticated
  using (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and public.is_workspace_member(m.workspace_id)
  ));

-- activity_events ------------------------------------------------------------
-- Append-only: clients insert their own actions, nobody edits history.
create policy activity_select_member on public.activity_events
  for select to authenticated using (public.is_workspace_member(workspace_id));

create policy activity_insert_self on public.activity_events
  for insert to authenticated
  with check (actor_id = auth.uid() and public.is_workspace_member(workspace_id));

-- =============================================================================
-- 14. Contribution view
--     security_invoker keeps RLS on the underlying tables for the caller.
-- =============================================================================

create or replace view public.workspace_contribution_summary
with (security_invoker = true) as
select
  wm.workspace_id,
  wm.user_id,
  p.display_name,
  wm.role,
  coalesce(t.done_tasks, 0)::int       as tasks_done,
  coalesce(t.points, 0)::numeric       as task_points,
  coalesce(f.files, 0)::int            as files_shared,
  coalesce(c.comments, 0)::int         as comments,
  coalesce(m.attended, 0)::int         as meetings_attended
from public.workspace_members wm
join public.profiles p on p.id = wm.user_id
join public.workspaces w on w.id = wm.workspace_id
left join lateral (
  select
    count(*) filter (where status = 'done') as done_tasks,
    coalesce(sum(
      case size when 'S' then w.weight_s
                when 'M' then w.weight_m
                else w.weight_l
      end
    ) filter (where status = 'done'), 0) as points
  from public.tasks
  where workspace_id = wm.workspace_id and assignee_id = wm.user_id
) t on true
left join lateral (
  select count(*) as files
  from public.files
  where workspace_id = wm.workspace_id
    and owner_id = wm.user_id
    and kind not in ('drive', 'github')
) f on true
left join lateral (
  select count(*) as comments
  from public.file_comments fc
  join public.files fi on fi.id = fc.file_id
  where fi.workspace_id = wm.workspace_id and fc.author_id = wm.user_id
) c on true
left join lateral (
  select count(*) as attended
  from public.meeting_attendees ma
  join public.meetings mt on mt.id = ma.meeting_id
  where mt.workspace_id = wm.workspace_id
    and ma.user_id = wm.user_id
    and ma.attended
) m on true;

-- =============================================================================
-- 15. Grants
-- =============================================================================

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.workspace_contribution_summary to authenticated;

revoke all on function public.create_workspace(text, text, date) from public;
revoke all on function public.join_workspace(text) from public;
revoke all on function public.leave_workspace(uuid) from public;
grant execute on function public.create_workspace(text, text, date) to authenticated;
grant execute on function public.join_workspace(text) to authenticated;
grant execute on function public.leave_workspace(uuid) to authenticated;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.is_workspace_admin(uuid) from public;
revoke all on function public.is_workspace_owner(uuid) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.is_workspace_admin(uuid) to authenticated;
grant execute on function public.is_workspace_owner(uuid) to authenticated;

-- =============================================================================
-- 16. Realtime
--     Postgres Changes honours RLS for authenticated subscribers.
-- =============================================================================

do $$
declare
  t text;
begin
  foreach t in array array[
    'messages', 'tasks', 'task_checklist_items', 'files', 'file_versions',
    'file_comments', 'meetings', 'meeting_actions', 'notifications'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when undefined_object then null;  -- plain Postgres / no publication
      when duplicate_object then null;  -- already in the publication
    end;
  end loop;
end;
$$;

-- =============================================================================
-- 17. Storage bucket for uploads
--     Path convention: <workspace_id>/<file_id>/<version>/<filename>
-- =============================================================================

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public)
    values ('workspace-files', 'workspace-files', false)
    on conflict (id) do nothing;

    execute $policy$
      create policy "workspace files read" on storage.objects
        for select to authenticated
        using (
          bucket_id = 'workspace-files'
          and public.is_workspace_member(((storage.foldername(name))[1])::uuid)
        )
    $policy$;

    execute $policy$
      create policy "workspace files write" on storage.objects
        for insert to authenticated
        with check (
          bucket_id = 'workspace-files'
          and public.is_workspace_member(((storage.foldername(name))[1])::uuid)
        )
    $policy$;

    execute $policy$
      create policy "workspace files delete" on storage.objects
        for delete to authenticated
        using (
          bucket_id = 'workspace-files'
          and public.is_workspace_member(((storage.foldername(name))[1])::uuid)
        )
    $policy$;
  end if;
exception
  when duplicate_object then null;
  when insufficient_privilege then null;
end;
$$;
