-- Blog editor roles
--
-- Editors may create and update their own drafts, and submit them for review.
-- Only admins can publish to the website, edit published posts, or change roles.
-- Roles live in auth.users.raw_app_meta_data.role ("admin" or "editor"), which
-- is exposed to Supabase as auth.jwt() -> 'app_metadata' -> 'role'.

alter table public.blogs
  add column if not exists author_id uuid default auth.uid()
    references auth.users (id) on delete set null,
  add column if not exists submitted_at timestamptz,
  add column if not exists review_note text;

-- Existing posts belong to the current admin.
update public.blogs b
set author_id = u.id
from auth.users u
where b.author_id is null
  and u.email = 'admin@f1paddocksl.com';

create index if not exists blogs_author_id_idx on public.blogs (author_id);
create index if not exists blogs_submitted_at_idx
  on public.blogs (submitted_at)
  where submitted_at is not null;

create or replace function public.blog_role()
returns text
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '');
$$;

create or replace function public.is_blog_editor()
returns boolean
language sql
stable
as $$
  select public.blog_role() in ('admin', 'editor');
$$;

-- Replace the old admin-only policy with author and review policies.
drop policy if exists "Admins manage blogs" on public.blogs;
drop policy if exists "Published blogs are public" on public.blogs;
drop policy if exists "Blog authors read own" on public.blogs;
drop policy if exists "Blog admins read all" on public.blogs;
drop policy if exists "Blog editors insert own drafts" on public.blogs;
drop policy if exists "Blog editors update own drafts" on public.blogs;
drop policy if exists "Blog editors delete own drafts" on public.blogs;
drop policy if exists "Blog admins manage all" on public.blogs;

create policy "Published blogs are public"
  on public.blogs
  for select
  using (published = true);

create policy "Blog authors read own"
  on public.blogs
  for select
  to authenticated
  using (author_id = auth.uid());

create policy "Blog admins read all"
  on public.blogs
  for select
  to authenticated
  using (public.is_admin());

create policy "Blog editors insert own drafts"
  on public.blogs
  for insert
  to authenticated
  with check (author_id = auth.uid() and published = false);

create policy "Blog editors update own drafts"
  on public.blogs
  for update
  to authenticated
  using (author_id = auth.uid() and published = false)
  with check (author_id = auth.uid() and published = false);

create policy "Blog editors delete own drafts"
  on public.blogs
  for delete
  to authenticated
  using (author_id = auth.uid() and published = false);

create policy "Blog admins manage all"
  on public.blogs
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Editors may upload cover images; only admins can replace or delete them.
drop policy if exists "Admins upload blog images" on storage.objects;
drop policy if exists "Blog editors upload images" on storage.objects;

create policy "Blog editors upload images"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'blog-images' and public.is_blog_editor());

-- Admin-only role management. Updates the auth user's app_metadata role; the
-- editor must sign in again (or refresh their session) to receive the new JWT.
drop function if exists public.set_blog_role(text, text);

create or replace function public.set_blog_role(p_email text, p_role text)
returns table (id uuid, email text, role text)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_id uuid;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_role text := lower(trim(coalesce(p_role, '')));
  v_me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change blog roles';
  end if;
  if v_role not in ('admin', 'editor', 'none') then
    raise exception 'Role must be admin, editor or none';
  end if;
  if v_email = '' then
    raise exception 'An email is required';
  end if;
  if v_email = v_me then
    raise exception 'You cannot change your own role';
  end if;

  select u.id into v_id from auth.users u where lower(u.email) = v_email;
  if v_id is null then
    raise exception 'No account with that email';
  end if;

  if v_role = 'none' then
    update auth.users u
    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'role'
    where u.id = v_id;
  else
    update auth.users u
    set raw_app_meta_data =
      jsonb_set(coalesce(raw_app_meta_data, '{}'::jsonb), '{role}', to_jsonb(v_role), true)
    where u.id = v_id;
  end if;

  return query
    select u.id, u.email::text, coalesce(u.raw_app_meta_data ->> 'role', 'none')
    from auth.users u
    where u.id = v_id;
end;
$$;

create or replace function public.list_blog_team()
returns table (id uuid, email text, role text)
language sql
security definer
set search_path = public, auth
as $$
  select u.id, u.email::text, coalesce(u.raw_app_meta_data ->> 'role', 'none')
  from auth.users u
  where public.is_admin()
    and coalesce(u.raw_app_meta_data ->> 'role', 'none') in ('admin', 'editor')
  order by u.created_at;
$$;

revoke all on function public.set_blog_role(text, text) from public;
grant execute on function public.set_blog_role(text, text) to authenticated;

revoke all on function public.list_blog_team() from public;
grant execute on function public.list_blog_team() to authenticated;
