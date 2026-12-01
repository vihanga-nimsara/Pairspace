# PairSpace — Group Project Hub

> Desktop-only group project workspace. One place for the board, files, project feed,
> contribution evidence, meetings and the deadline. Built to look and feel exactly like the
> installed OpenCode desktop app, for a group assignment rather than a coding session.

---

## 1. Product

PairSpace is where a student group runs one assignment from start to submission.

| Area | What it does |
|---|---|
| **Projects** | One workspace per group project: name, subject, final deadline, invite link and short join code. |
| **Task board** | Kanban columns To do / In progress / Review / Done. Assignees, due dates, priority, size (S/M/L), checklists, drag and drop. |
| **Files** | Folders, uploads, version history, comments on files. Google Drive and GitHub links stay where the files live. |
| **Contributions** | The main feature. Completed tasks weighted by size, files uploaded/edited, comments, meeting attendance, an activity timeline and a one-click Contribution Report PDF. |
| **Project feed** | A normal project chat. `@mentions` create notifications. No assistant, no AI threads. |
| **Meetings** | Schedule, keep notes, log action items and promote any action item to a board task. |
| **Deadline view** | Gantt-lite milestones with progress, a today marker, and an explicit "what's at risk" list. |
| **Settings** | General, notifications, account and about, using the same structure and metrics as the desktop app's settings screen. |

The contribution report is the artefact a lecturer sees: one printable page with tasks, weighted
points, files, comments, meetings and each member's share of the total.

---

## 2. Design source of truth

The reference is the **installed OpenCode desktop app** (2.3.x), not the CLI theme and not the old
web build. Values were taken from its bundled CSS (`packages/ui/src/styles/tokens/colors.css`, the
v2 semantic layer, `shell-*.css`, `settings-*.css`, `tabs-*.css`) and checked against a live window.

Measured system:

| Group | Values |
|---|---|
| Window | Pure-black shell (`#000`), 8px insets, main panel radius 10 with a white-alpha hairline. |
| Raised surfaces | `#161616` rows/cards/composer border; `#242424`, `#2e2e2e`, `#3a3a3a` for layers 1–3. |
| Text | `#fafafa` base, `#aeaeae` muted, `#808080` faint, `#5c5c5c` disabled. |
| Accent | `#3b5cf6` solid, `#a2bcff` accent text, `#7698fd` focus. |
| Borders | `rgba(255,255,255,.10)` / `.08` / `.06`, strong `.20`. |
| Type | Inter 13/20 base, 11/12/13/16/20 scale, weights 440/530/670, tracking −0.04px. |
| Controls | Buttons 28px / radius 6 / padding 0 11 / gap 6; small 24, large 32. Focus 2px offset 2.5px. |
| Sidebar | 256px, insets start 11 / end 3 / top 8 / bottom 8; rows 28px, tall rows 46px, radius 6. |
| Tabs | 32px strip, 6px gap, 8px inline padding, 1px bottom hairline, trigger 13px/440. |
| Settings | 1048px centered layout, 328px nav column (240px list), 720px content, 48px header padding, 28px items with radius 4, selected `#3a3a3a`. |
| Elevation | v2 raised / floating / overlay shadows with a 0.5px white-alpha outline. |
| Motion | 120/180/240ms, `cubic-bezier(.2,.8,.2,1)`; reduce-motion switch kills everything. |

Files:

- `design/tokens.css` — tokens, base, shell, controls, hub panels, settings, print styles.
- `design/tailwind-theme.css` — Tailwind 4 `@theme` mirror for utility use and the composer.
- `packages/ui/src` — icons, primitives, shell, and the supplied `InputBar` retuned to the metrics.

---

## 3. Stack

| Layer | Choice |
|---|---|
| Shell | Electron 45 + `electron-vite`; context isolation, sandboxed renderer, no node integration. |
| Renderer | React 19 + TypeScript + Vite 8. |
| Styling | Plain CSS tokens + Tailwind 4; Radix only for menus/dialogs. |
| Window chrome | Frameless BrowserWindow + custom titlebar; window controls and interface zoom over IPC. |
| State | React hooks (`use-hub`, `use-preferences`, `use-auth`); demo data in the renderer until Supabase is linked. |
| Backend | Supabase Postgres, Auth, Realtime and Storage. |
| Schema | SQL migration in `supabase/migrations/0001_init.sql`, RLS on every table, policy test in `supabase/tests/rls.sql`. |
| Auth | GitHub / Google OAuth with PKCE + loopback on `127.0.0.1:53682`; email six-digit OTP. Tokens only in main, encrypted with `safeStorage`. |
| Packaging | `electron-builder` NSIS / DMG + ZIP / AppImage; GitHub Releases + `electron-updater`. |

There is no AI provider, no edge function proxy and no GitHub App integration in this product.

---

## 4. Repo layout

```
pairspace/
├─ apps/desktop/
│  ├─ electron.vite.config.ts
│  ├─ src/main/                 window, auth, IPC, safeStorage
│  ├─ src/preload/              window.pairspace bridge
│  ├─ src/renderer/src/
│  │  ├─ App.tsx                sidebar + panel + tabs + dialogs
│  │  ├─ panels/                Board, Files, Chat, Contributions, Meetings, Timeline
│  │  ├─ screens/               Auth, Settings
│  │  ├─ lib/                   hub types/demo data, use-hub, use-preferences, use-auth
│  │  └─ styles/globals.css
│  └─ scripts/smoke.cjs         headless gate + screenshots
├─ packages/ui/                 icons, Button, Dialog, Menu, InputBar, shell…
├─ packages/shared/             shared auth/user types and IPC contract
├─ design/                      tokens.css, tailwind-theme.css
├─ supabase/                    migration, RLS test, README
└─ docs/PLAN.md
```

---

## 5. Screens and behaviour

### Shell

- A custom 36px titlebar replaces the native Electron bar: draggable, no app icon, an application-menu
  hamburger, a sidebar toggle icon, wordmark, current project, zoom −/100%/+ and Windows window
  controls. macOS keeps its traffic lights (`hiddenInset`) and hides the custom controls.
- Left sidebar: **Home**, **New project**, **Search**, **Notifications**, the project list (title,
  subject, days left), the GitHub repository list (all repos, name / owner / language / last push)
  and an account footer. Settings live in the application menu, the account menu and `Ctrl+,`.
  Project search filters the project list in place.
- Collapsing the sidebar leaves a 56px icon rail; hovering an icon shows its label in a mini popup.
  The footer keeps only the avatar and the repository list becomes one icon that expands the rail.
- Main panel: 40px top bar (workspace name, subject, deadline badge, notifications, member stack,
  Invite, project menu), 32px tab strip, then the active panel. **Home** opens the project wall: a
  staggered grid of frosted cards summarising the next task, GitHub commit, repositories, meeting,
  project progress and feed.
- Tabs: Board · Files · Chat · Contributions · Meetings · Timeline.
- `Ctrl+B` collapses the sidebar; `Ctrl+,` opens settings; `Ctrl+N` starts a project; `Ctrl+F`
  searches projects; `Ctrl+` / `Ctrl−` / `Ctrl 0` zoom the whole interface; `Esc` closes overlays.
  UI font and interface scale are persisted and also available in Settings.

### Board

Four columns, equal height, horizontal scroll below ~960px. Cards stay dark in every column; the
column header dot and the priority/size pills carry the colour. Cards show a two-line description,
priority (High red · Medium amber · Low green), size (S green · M blue · L purple), checklist
progress, assignee and due date (red when overdue, yellow within five days, neutral when done).
Drag a card to move it. Filters: All / Mine / At risk. "New task" dialog sets title, description,
assignee, due date, column, priority and size.

### Files

Folder chips derived from the project's files. Rows show kind icon, folder, owner, updated time and
size, plus comment and version counts. Upload adds real local files (metadata only in the demo).
Link Drive / Link GitHub stores a URL instead of a copy. Opening a file shows version history and
comments; comments are attributed and counted toward contributions.

### Chat

Two modes in the Chat tab.

**Project feed** — messages show avatar, author, time, `@mention` highlighting and a "you" marker.
The composer is the supplied `InputBar`, 720px, radius 10, `#0a0a0a`, 24px buttons. Mentions create
notification rows on the server; the demo derives notifications from the seeded messages.

**Direct** — every profile has a unique public handle (`zagan-d974`). Open Chat → Direct to see your
own ID, copy it, and connect with someone else's ID. `connect_by_handle` creates one ordered thread
per pair; messages are private to the two participants through RLS, and new messages arrive over
realtime. The conversation list sits in a left rail, with the thread and composer on the right.

### Profiles

Settings → Profile edits the public display name, ID/handle, avatar URL and bio. Handles are unique
(case-insensitive), 3–24 characters. The page previews the card and shows a **Copy ID** control used
to connect in direct chat. Profiles are public to signed-in users; only the owner can update their own
row.

### Repositories

The sidebar lists every GitHub repository for the signed-in account. Clicking one opens a dialog with
its metadata (visibility, language, stars, default branch, last push) and its 20 most recent commits,
fetched on demand in main. "Open on GitHub" leaves the app for the browser.

### Contributions

Summary: tasks completed, weighted points, files shared, meetings held. Weekly activity chart.
Per-member card: share of total with breakdown bars for task points, files, comments and meetings.

A GitHub account card sits above the breakdown when the user signed in with GitHub. It reads the
OAuth token in the main process and shows the contribution calendar (371 days, current and longest
streak), public and private repositories, and the latest commits with the time each repo was last
worked on. The card can be refreshed; the payload is cached for five minutes per token and the token
never reaches the renderer. Open issues assigned to the account are listed too, with **Add as todos**
on the issues and commit panels: it copies the titles into the To do column, assigned to the signed-in
member, due in one week. Duplicates already on the board are skipped. A pinned evidence repository can
still be connected for the report, and GitHub metadata never changes the weighted share.

Weighting is explicit and stored on the workspace so a lecturer can see it:

```
task points = S 1 · M 2 · L 3, multiplied by 10
file uploaded/edited = 3
comment = 1
meeting attendance = 4
share = member weight / group weight
```

**Contribution report**: a white A4-style preview inside a dialog. "Save as PDF" opens the system
print dialog with app chrome removed by `@media print`; choose *Save as PDF*. The report includes the
project, subject, deadline, generated date, summary, per-member table, weighting note and a sign-off
line.

### Meetings

Date block, title, time, duration, attendee avatars, notes and action items. Action checkboxes are
editable; "Add to board" promotes an item to a To do task; inline input adds a new action. Scheduling
captures title, time, duration, notes and one action per line.

**Cal.com** connects with a personal API key (stored encrypted in main). The Meetings dialog shows the
account, event types and upcoming bookings; **Add to meetings** copies a booking into the project as a
local meeting with its duration, attendees and meeting URL in the notes. Cal.com keeps the calendar,
confirmations and its own reminder workflows. A plain booking link/username remains available as a
fallback and opens in the system browser.

### Mail

A Mail tab reads the connected Gmail account through the Google provider token in main: the 20 newest
inbox messages, unread markers, message bodies, and a compose dialog that sends through the Gmail API.
Open HTML bodies render in a script-blocked sandboxed frame. One Gmail account is linked per PairSpace
account; the **Connect Gmail** button links Google with `gmail.readonly` + `gmail.send` (or falls back
to a Google sign-in when manual linking is disabled). Tokens never reach the renderer.

Unread Gmail messages, recent GitHub commits and GitHub issues assigned to the user are merged into
the notifications dialog alongside mentions, deadlines and meetings.

### Timeline

Deadline card with days left, task completion meter and a behind/on-track badge. Gantt rows show
milestones with elapsed progress fill, owner, percent badge and a today marker; the submission marker
is the final deadline. The risk card lists tasks due within five days or overdue, plus milestones
whose progress lags elapsed time.

### Settings

Full-panel raised card inset 8px on `#161616`: 1048px centered, 328px nav column (240px list,
28px group headers, 28px items with radius 4, selected `#3a3a3a`), 720px content with 24/40px body
padding and `#242424` list cards. Pages: General (send with Enter, compact sidebar, interface scale,
reduce motion), Notifications (mentions, due dates, weekly digest), Account (user, sign out, project
invite code), About (version, data, shortcuts, design credit).

---

## 6. Data model

All tables have RLS enabled. Membership helpers are `security definer` to avoid policy recursion.

| Table | Purpose |
|---|---|
| `profiles` | display name, unique handle, bio, avatar; one row per auth user. |
| `workspaces` | project, subject, invite `code`, owner, deadline, contribution weights. |
| `workspace_members` | `(workspace_id, user_id)` with role owner/admin/member. |
| `direct_threads` | one private thread per user pair (`user_a < user_b`), last message time. |
| `direct_messages` | private message body, thread, author; RLS limits to the two participants. |
| `github_repos` | one evidence repository per project: owner/name/branch/url, last sync, connected by. |
| `tasks` | board card: status, assignee, due date, priority, size, position, completed_at. |
| `task_checklist_items` | ordered checklist rows. |
| `file_folders` | per-workspace folders; `create_workspace` seeds Research/Design/Links/Report. |
| `files` | uploaded file (`storage_path`) or external link (`external_url`), kind and owner. |
| `file_versions` | immutable version history with author and note. |
| `file_comments` | attributed comments on files. |
| `messages` | project feed body, author, system flag, soft delete. |
| `message_mentions` | mention rows; a trigger creates a notification. |
| `notifications` | per-user mention/due/meeting rows; read state. |
| `meetings` | title, starts_at, duration, notes. |
| `meeting_attendees` | attendance flag per member. |
| `meeting_actions` | action items with an optional promoted `task_id`. |
| `activity_events` | append-only timeline with actor, kind, subject and weight. |
| `workspace_contribution_summary` | `security_invoker` view: tasks, points, files, comments, attendance per member. |

Server functions: `create_workspace`, `join_workspace(code)`, `leave_workspace`, plus membership
helpers. Triggers write activity events when a task is completed, a file version is added, a comment
is posted or attendance is recorded. Storage bucket `workspace-files` uses
`<workspace_id>/<file_id>/<version>/<filename>` and membership-checked policies.

Security invariants tested in `supabase/tests/rls.sql`:

- a stranger sees no project data and cannot insert into a project;
- an invite code lets them join, after which they see the project;
- members can move/edit tasks and post as themselves, but cannot rename the project, change roles,
  spoof another author or delete someone else's file;
- only admins/owners connect or change the GitHub evidence repository;
- only the owner administers the project and cannot leave it;
- notifications are readable only by their recipient;
- the contribution view respects RLS.

---

## 7. Auth

1. Main starts a one-shot listener on `http://127.0.0.1:53682/auth/callback`.
2. It opens the system browser to Supabase's authorize URL with PKCE.
3. The code is exchanged in main and the session stored via `safeStorage` in `userData/session.bin`.
4. The renderer only receives the mapped user and status over IPC — never a token.
5. Email uses `signInWithOtp` and `verifyOtp({ type: "email" })`.

With placeholder credentials the app shows a **Placeholder** badge, and an unpackaged build offers
**Continue as dev admin** for local UI work. The dev session has no Supabase token and no database
access.

---

## 8. Verification

```bash
npm.cmd run desktop:typecheck   # tsc, node + web
npm.cmd run desktop:build       # main, preload, renderer -> apps/desktop/out
npm.cmd run desktop:smoke       # headless Electron gate
```

The smoke gate signs in as dev admin, then asserts:

- the preload bridge and auth API exist, Inter is loaded, the frame is `#000`, accent is `#3b5cf6`;
- the custom titlebar renders at 100% zoom, and the interface scale control exists in Settings;
- the shell renders 6 tabs, 4 board columns, projects, file rows, meetings, milestones, contribution
  cards and the connected GitHub evidence card;
- the new-task dialog, project menu, invite dialog, GitHub connect dialog, report dialog and settings
  screen open and close;
- a message can be typed and sent into the feed.

It writes `out/smoke.png`, `smoke-shell.png`, `smoke-files.png`, `smoke-chat.png`,
`smoke-contributions.png`, `smoke-report.png`, `smoke-meetings.png`, `smoke-timeline.png` and
`smoke-settings.png`.

Database verification needs a linked Supabase project:

```bash
supabase init
supabase link --project-ref <ref>
supabase db push
# Dashboard SQL editor (or psql): supabase/tests/rls.sql
```

---

## 9. Phases

| # | Phase | Status |
|---|---|---|
| 0 | Electron + Vite scaffold, preload bridge, auth shell | Done |
| 1 | Design system from the installed OpenCode app | Done |
| 2 | Hub renderer: board, files, chat, contributions, meetings, timeline, settings | Done |
| 3 | Supabase schema + RLS + report view | Live; RLS test passes on `shbkpqqpmllhognnaixv` |
| 4 | Wire renderer to Supabase (queries, realtime, storage uploads) | Live on `shbkpqqpmllhognnaixv`; remote write/storage smoke passes |
| 5 | PDF export polish, invite acceptance screen, notifications centre | Next |
| 6 | Packaging (NSIS), updater, CI release workflow | Done; `v0.1.0` workflow |

The renderer switches to the live Supabase project when credentials are present and a real user is
signed in; the dev admin and the signed-out preview keep deterministic demo data from `lib/hub.ts`.
GitHub evidence (calendar, repositories, commits) is fetched in main with the OAuth provider token.

---

## 10. Risks and guardrails

1. **LLM/AI creep** — this product has none. Do not add assistant threads, "explain" actions or model
   settings. Chat is a feed.
2. **RLS** — the app will look broken rather than say "permission denied". Run the policy test after
   every schema change and before building more screens on it.
3. **Contribution fairness** — weights are visible, editable per workspace in the database, and shown
   on the report. Never silently change the formula.
4. **Files** — Drive and GitHub are links, not copies. Uploaded files belong in Supabase Storage with
   membership-checked paths. Never ship the service-role key in the renderer.
5. **Auth redirects** — keep the loopback port fixed at 53682 and whitelist the exact URL.
6. **Windows shell** — `npm.ps1` may be blocked; use `npm.cmd`.
7. **Attribution** — the layout and tokens derive from OpenCode (MIT). PairSpace is not affiliated
   with OpenCode; keep the credit in the About page and READMEs.
8. **Demo data** — screenshots look complete while the database is empty. Label demo state clearly
   until phase 4 lands.
