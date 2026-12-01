# Supabase — Group Project Hub schema

The database, RLS and contribution view for PairSpace. The migration is written but has **not**
run against a live project yet; the desktop app is still using demo data.

## One-time setup

```bash
# from the repo root
npm install
supabase login                      # if the CLI is not authenticated
supabase init                       # creates supabase/config.toml (keep our migrations)
supabase link --project-ref <ref>   # project ref from the dashboard URL
supabase db push                    # applies supabase/migrations
```

Then run the policy tests:

```bash
# Dashboard -> SQL editor: paste supabase/tests/rls.sql
# or:
psql "$DATABASE_URL" -f supabase/tests/rls.sql
```

The script runs in a transaction and rolls back. Any `RAISE EXCEPTION` means a policy is wrong.

## Tables

`profiles`, `workspaces`, `workspace_members`, `github_repos`, `tasks`, `task_checklist_items`,
`file_folders`, `files`, `file_versions`, `file_comments`, `messages`, `message_mentions`,
`notifications`, `meetings`, `meeting_attendees`, `meeting_actions`, `activity_events`, plus the
`workspace_contribution_summary` view.

Highlights:

- **Invite codes** — `workspaces.code` is the secret. `join_workspace(code)` is a definer function, so
  a stranger never needs a select policy on projects to redeem an invite.
- **Contribution weights** — stored per workspace (`weight_s/m/l`, `weight_file`, `weight_comment`,
  `weight_meeting`) so the report formula is auditable. The view aggregates tasks, points, files,
  comments and attendance per member with `security_invoker = true`.
- **Activity timeline** — append-only `activity_events`; triggers write rows when a task reaches
  Done, a file version is added, a comment is posted, or attendance is recorded.
- **GitHub evidence** — `github_repos` stores one repository per project (owner/name/branch/url).
  Members can read it; only admins/owners connect or change it.
- **Mentions** — inserting `message_mentions` fires `notify_mention()` which writes a notification for
  the mentioned user (never yourself).
- **Storage** — bucket `workspace-files`, path `<workspace_id>/<file_id>/<version>/<filename>`, with
  membership-checked read/write/delete policies.
- **Realtime** — messages, tasks, checklist items, files, versions, comments, meetings, meeting
  actions and notifications are added to the `supabase_realtime` publication.

## Auth providers

Configure these in the dashboard before signing in:

1. **URL Configuration**
   - Site URL: `http://127.0.0.1:53682`
   - Redirect URLs: `http://127.0.0.1:53682/auth/callback`
2. **GitHub** — OAuth app, callback `https://<project-ref>.supabase.co/auth/v1/callback`.
3. **Google** — OAuth client, same Supabase callback. For the Mail tab, add these scopes to the OAuth
   consent screen in Google Cloud Console before connecting:
   - `https://www.googleapis.com/auth/gmail.readonly`
   - `https://www.googleapis.com/auth/gmail.send`

   Gmail scopes are restricted; while the OAuth app is in testing, only added test users can consent.
   Supabase's **manual linking** option makes "Connect Gmail" keep the current PairSpace account; when
   it is disabled the app falls back to a Google sign-in (use the same Google email).
4. **Email** — enable Email OTP (six digits). Passwordless only.

The desktop app uses the loopback flow (`127.0.0.1:53682`), not a custom scheme. If the port is busy,
sign-in fails with a clear message instead of hanging.

## Environment

The renderer never receives tokens. The main process reads two values at build time:

```bash
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<anon key>
```

Put them in the repo-root `.env`. The anon key is public by design; the **service role key must never
appear in the app or the repo** — only in trusted server contexts.

## What is enforced

- Every table has RLS enabled; `anon` sees nothing.
- A project is visible only to its members. Invite redemption happens through a definer function.
- Members can move/edit tasks, upload files, comment and post as themselves. Only the owner can rename
  the project, change roles or delete it; the owner cannot leave.
- Authors cannot be spoofed, and file deletion is limited to the file owner or a workspace admin.
- Notifications are readable and writable only by their recipient.
- The contribution view is `security_invoker`, so it never bypasses RLS.
- Service-role access belongs to server jobs (due-date reminders, exports), never the desktop app.

## Still to verify

- Run the migration and `supabase/tests/rls.sql` against the linked project.
- Generate types with `supabase gen types typescript --linked` and replace the renderer's demo data
  with queries in phase 4.
- Add a scheduled job for due-date notifications; mention notifications are already trigger-driven.
