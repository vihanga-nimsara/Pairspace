# PairSpace

A desktop **Group Project Hub**: one workspace per group assignment with a task board, file sharing,
a project feed, a contribution tracker, meeting notes and a deadline view.

The point of the app is the contribution report: who completed which tasks (weighted S/M/L), who
shared files, who commented, who showed up, and what each member's share of the work actually was —
ready to hand to a lecturer as a PDF.

## Run it

Requires Node 22+ on Windows/macOS/Linux.

```bash
npm install
npm run desktop:dev
```

Other gates:

```bash
npm run desktop:typecheck
npm run desktop:build
npm run desktop:smoke     # headless Electron checks + screenshots in apps/desktop/out
```

## What is in the app

| Area | Behaviour |
|---|---|
| Task board | To do / In progress / Review / Done, drag and drop, assignees, due dates, priority, size, checklists, filters. |
| Files | Folder chips, upload, version history, comments, Google Drive and GitHub links. |
| Chat | A normal project feed. `@mentions` and notifications. No AI. |
| Contributions | Weighted task points, files, comments, meeting attendance, weekly activity chart, member share and connected GitHub evidence. GitHub sign-in also imports the contribution calendar, repositories and recent commits; open issues and recent commits can be added to the board as todos. |
| Report | One-click report preview; "Save as PDF" uses the print dialog with app chrome hidden. |
| Meetings | Schedule, notes, action items, promote an action to the board. |
| Deadline | Gantt-lite milestones, today marker, submission marker, at-risk list. |
| Settings | General / Notifications / Account / About in the desktop app's settings layout. |

The UI follows the installed OpenCode desktop app's measured token and layout system — pure-black
shell, 8px insets, 10px panels, white-alpha hairlines, `#161616` raised surfaces, `#3b5cf6` accent,
Inter 13/20, 256px sidebar, 32px tabs, 328px settings navigation. Details and the measured table are
in [`docs/PLAN.md`](docs/PLAN.md).

## Structure

```
apps/desktop/        Electron main, preload, React renderer, smoke gate
packages/ui/         design-system primitives, icons, InputBar, shell
packages/shared/     shared auth/user types and IPC contract
design/              tokens.css + Tailwind theme
supabase/            migration, RLS tests, setup notes
docs/PLAN.md         product, design and build plan
```

## Backend

Supabase Postgres/Auth/Realtime/Storage. The schema, RLS, contribution view and policy tests are
written; they still need a linked project:

```bash
cd supabase
supabase init
supabase link --project-ref <ref>
supabase db push
```

Then run `supabase/tests/rls.sql`. See [`supabase/README.md`](supabase/README.md). The renderer
currently runs on deterministic demo data so the UI can be reviewed before credentials exist.

With placeholder credentials, an unpackaged build offers **Continue as dev admin** for local UI
testing. No tokens, no database, no production access.

## Credits

Layout, token values and the settings/shell structure are derived from
[OpenCode](https://github.com/anomalyco/opencode), which is MIT licensed. PairSpace is not affiliated
with OpenCode.
