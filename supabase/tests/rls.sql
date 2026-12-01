-- RLS smoke tests for the Group Project Hub schema. Runs in a transaction and
-- rolls back.
--
-- Run after `supabase db push`:
--   psql "$DATABASE_URL" -f supabase/tests/rls.sql
-- or paste it into the Supabase SQL editor.
--
-- Any RAISE EXCEPTION means a policy is wrong.

begin;

-- -----------------------------------------------------------------------------
-- Seed (as the database owner; RLS is bypassed here)
-- -----------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com', '{"full_name":"Alice"}'::jsonb),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com',   '{"full_name":"Bob"}'::jsonb),
  ('33333333-3333-3333-3333-333333333333', 'cara@example.com',  '{"full_name":"Cara"}'::jsonb);

insert into public.workspaces (id, name, subject, code, owner_id, deadline)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Test Hub', 'CS 101', 'test-hub',
        '11111111-1111-1111-1111-111111111111', '2026-12-12');

insert into public.workspace_members (workspace_id, user_id, role)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'owner'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'member');

insert into public.file_folders (id, workspace_id, name)
values ('f0f0f0f0-f0f0-f0f0-f0f0-f0f0f0f0f0f0', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Research');

insert into public.tasks (id, workspace_id, title, status, assignee_id, due_date, priority, size, created_by)
values
  ('b0b0b0b0-b0b0-b0b0-b0b0-b0b0b0b0b0b1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Alice finished the report', 'done',
   '11111111-1111-1111-1111-111111111111', '2026-11-15', 'high', 'L',
   '11111111-1111-1111-1111-111111111111'),
  ('b0b0b0b0-b0b0-b0b0-b0b0-b0b0b0b0b0b2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'Bob is writing the tests', 'todo',
   '22222222-2222-2222-2222-222222222222', '2026-11-24', 'med', 'M',
   '11111111-1111-1111-1111-111111111111');

insert into public.task_checklist_items (task_id, text, done)
values ('b0b0b0b0-b0b0-b0b0-b0b0-b0b0b0b0b0b2', 'Write the first case', true);

insert into public.files (id, workspace_id, folder_id, name, kind, owner_id, storage_path, external_url)
values
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'f0f0f0f0-f0f0-f0f0-f0f0-f0f0f0f0f0f0', 'Test plan.docx', 'doc',
   '22222222-2222-2222-2222-222222222222', 'aaaaaaaa/b0b0/1/test-plan.docx', null),
  ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'f0f0f0f0-f0f0-f0f0-f0f0-f0f0f0f0f0f0', 'Shared drive', 'drive',
   '11111111-1111-1111-1111-111111111111', null,
   'https://drive.google.com/drive/folders/test');

insert into public.file_versions (file_id, version, author_id, note, storage_path)
values ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c1', 1,
        '22222222-2222-2222-2222-222222222222', 'First draft',
        'aaaaaaaa/b0b0/1/test-plan.docx');

insert into public.file_comments (file_id, author_id, body)
values ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c1', '22222222-2222-2222-2222-222222222222',
        'Looks good to me.');

insert into public.messages (id, workspace_id, author_id, body)
values
  ('e0e0e0e0-e0e0-e0e0-e0e0-e0e0e0e0e0e1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '11111111-1111-1111-1111-111111111111', 'Morning @bob, status?'),
  ('e0e0e0e0-e0e0-e0e0-e0e0-e0e0e0e0e0e2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   '22222222-2222-2222-2222-222222222222', 'Nearly done @alice');

insert into public.message_mentions (message_id, mentioned_user_id)
values
  ('e0e0e0e0-e0e0-e0e0-e0e0-e0e0e0e0e0e1', '22222222-2222-2222-2222-222222222222'),
  ('e0e0e0e0-e0e0-e0e0-e0e0-e0e0e0e0e0e2', '11111111-1111-1111-1111-111111111111');

insert into public.meetings (id, workspace_id, title, starts_at, duration_minutes, notes, created_by)
values ('d0d0d0d0-d0d0-d0d0-d0d0-d0d0d0d0d0d1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        'Weekly check-in', '2026-11-21T14:00:00Z', 60, 'Agenda', 
        '11111111-1111-1111-1111-111111111111');

insert into public.meeting_attendees (meeting_id, user_id, attended)
values
  ('d0d0d0d0-d0d0-d0d0-d0d0-d0d0d0d0d0d1', '11111111-1111-1111-1111-111111111111', true),
  ('d0d0d0d0-d0d0-d0d0-d0d0-d0d0d0d0d0d1', '22222222-2222-2222-2222-222222222222', false);

insert into public.meeting_actions (meeting_id, text)
values ('d0d0d0d0-d0d0-d0d0-d0d0-d0d0d0d0d0d1', 'Book the room');

insert into public.github_repos (workspace_id, owner, name, branch, html_url, created_by)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pairspace', 'test-hub', 'main',
        'https://github.com/pairspace/test-hub',
        '11111111-1111-1111-1111-111111111111');

-- -----------------------------------------------------------------------------
-- Stranger: sees nothing, cannot write, can join with the code.
-- -----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';

do $$
declare n int;
begin
  select count(*) into n from public.workspaces;
  if n <> 0 then raise exception 'stranger saw % workspace(s)', n; end if;

  select count(*) into n from public.tasks;
  if n <> 0 then raise exception 'stranger saw % task(s)', n; end if;

  select count(*) into n from public.files;
  if n <> 0 then raise exception 'stranger saw % file(s)', n; end if;

  select count(*) into n from public.messages;
  if n <> 0 then raise exception 'stranger saw % message(s)', n; end if;

  select count(*) into n from public.notifications;
  if n <> 0 then raise exception 'stranger saw % notification(s)', n; end if;

  select count(*) into n from public.github_repos;
  if n <> 0 then raise exception 'stranger saw % GitHub repo(s)', n; end if;

  select count(*) into n from public.workspace_contribution_summary;
  if n <> 0 then raise exception 'stranger saw % contribution row(s)', n; end if;
end $$;

do $$
begin
  begin
    insert into public.tasks (workspace_id, title, created_by)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'should not land',
            '33333333-3333-3333-3333-333333333333');
    raise exception 'stranger inserted a task into a project they cannot see';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- The invite code is the secret: joining makes the project visible.
select public.join_workspace('test-hub');

do $$
declare n int;
begin
  select count(*) into n from public.workspaces;
  if n <> 1 then raise exception 'joined stranger saw % workspace(s), expected 1', n; end if;

  select count(*) into n from public.tasks;
  if n <> 2 then raise exception 'joined stranger saw % task(s), expected 2', n; end if;

  select count(*) into n from public.activity_events;
  if n < 4 then raise exception 'joined stranger saw % activity events, expected 4', n; end if;

  select count(*) into n from public.github_repos;
  if n <> 1 then raise exception 'joined stranger saw % GitHub repo(s), expected 1', n; end if;
end $$;

-- -----------------------------------------------------------------------------
-- Member (Bob): sees the project, edits tasks, cannot change the project or
-- spoof Alice, cannot delete Alice's file.
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

do $$
declare n int;
begin
  select count(*) into n from public.workspaces;
  if n <> 1 then raise exception 'member saw % workspace(s), expected 1', n; end if;

  select count(*) into n from public.tasks;
  if n <> 2 then raise exception 'member saw % task(s), expected 2', n; end if;

  select count(*) into n from public.files;
  if n <> 2 then raise exception 'member saw % file(s), expected 2', n; end if;

  select count(*) into n from public.message_mentions;
  if n <> 2 then raise exception 'member saw % mention(s), expected 2', n; end if;

  select count(*) into n from public.notifications;
  if n <> 1 then raise exception 'member saw % notification(s), expected 1', n; end if;
end $$;

-- A member can move a card and complete it.
update public.tasks set status = 'done'
where id = 'b0b0b0b0-b0b0-b0b0-b0b0-b0b0b0b0b0b2';

do $$
declare
  s text;
  p numeric;
begin
  select status into s from public.tasks
  where id = 'b0b0b0b0-b0b0-b0b0-b0b0-b0b0b0b0b0b2';
  if s is distinct from 'done' then raise exception 'member could not move a task'; end if;

  select task_points into p from public.workspace_contribution_summary
  where user_id = '22222222-2222-2222-2222-222222222222';
  if p is distinct from 2 then raise exception 'contribution task weight is %, expected 2', p; end if;
end $$;

-- Only the owner can rename the project or change roles.
do $$
declare n int;
begin
  update public.workspaces set name = 'hijacked'
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'member renamed the project'; end if;

  update public.workspace_members set role = 'owner'
  where workspace_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    and user_id = '22222222-2222-2222-2222-222222222222';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'member promoted themselves to owner'; end if;

  update public.github_repos set branch = 'member-branch'
  where workspace_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'member changed the connected repository'; end if;
end $$;

-- Members may post as themselves, not as somebody else.
insert into public.messages (id, workspace_id, author_id, body)
values ('e0e0e0e0-e0e0-e0e0-e0e0-e0e0e0e0e0e3',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        '22222222-2222-2222-2222-222222222222', 'Pushed a fix @alice');

insert into public.message_mentions (message_id, mentioned_user_id)
values ('e0e0e0e0-e0e0-e0e0-e0e0-e0e0e0e0e0e3',
        '11111111-1111-1111-1111-111111111111');

do $$
begin
  begin
    insert into public.messages (workspace_id, author_id, body)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
            '11111111-1111-1111-1111-111111111111', 'spoofed');
    raise exception 'member spoofed another author';
  exception
    when insufficient_privilege then null;
  end;
end $$;

-- File comments are attributed to the signed-in member.
insert into public.file_comments (file_id, author_id, body)
values ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c1',
        '22222222-2222-2222-2222-222222222222', 'Second pass done');

do $$
begin
  begin
    insert into public.file_comments (file_id, author_id, body)
    values ('c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c1',
            '11111111-1111-1111-1111-111111111111', 'not mine');
    raise exception 'member commented as another author';
  exception
    when insufficient_privilege then null;
  end;
end $$;

do $$
declare n int;
begin
  delete from public.files
  where id = 'c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c2';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'member deleted a file owned by somebody else'; end if;
end $$;

-- -----------------------------------------------------------------------------
-- Owner (Alice): administers the project, sees everything, cannot leave it.
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

update public.workspaces set name = 'Test Hub'
where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

update public.github_repos set branch = 'trunk'
where workspace_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

do $$
declare r text;
begin
  select branch into r from public.github_repos
  where workspace_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  if r is distinct from 'trunk' then raise exception 'owner could not update the linked repo'; end if;
end $$;

do $$
declare
  v_name text;
  n int;
  share numeric;
begin
  select name into v_name from public.workspaces
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  if v_name is distinct from 'Test Hub' then raise exception 'owner could not rename the project'; end if;

  select count(*) into n from public.notifications;
  if n <> 2 then raise exception 'owner saw % notifications, expected 2', n; end if;

  select task_points into share from public.workspace_contribution_summary
  where user_id = '11111111-1111-1111-1111-111111111111';
  if share is distinct from 3 then raise exception 'owner task points are %, expected 3', share; end if;
end $$;

update public.workspace_members set role = 'admin'
where workspace_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  and user_id = '22222222-2222-2222-2222-222222222222';

do $$
declare r text;
begin
  select role into r from public.workspace_members
  where workspace_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    and user_id = '22222222-2222-2222-2222-222222222222';
  if r is distinct from 'admin' then raise exception 'owner could not promote a member'; end if;
end $$;

do $$
begin
  begin
    perform public.leave_workspace('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
    raise exception 'the owner left their own project';
  exception
    when raise_exception then null;
  end;
end $$;

-- The owner can delete the project; cascades remove children.
delete from public.workspaces
where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

do $$
declare n int;
begin
  select count(*) into n from public.workspaces;
  if n <> 0 then raise exception 'owner delete left % workspace(s)', n; end if;
end $$;

rollback;
