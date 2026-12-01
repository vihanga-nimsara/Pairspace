# PairSpace desktop

A desktop group-project hub: task board, files, project feed, contribution tracker, meetings and a
deadline view. Electron 45 + Vite 8 + React 19 + TypeScript + Tailwind 4.

Part of the root npm workspace. Install and run from the repo root.

```bash
npm install                 # once, at the repo root
npm run desktop:dev         # electron-vite dev (HMR)
npm run desktop:build       # main + preload + renderer into apps/desktop/out
npm run desktop:typecheck   # tsc for the node and web configs
npm run desktop:smoke       # headless gate + screenshots in out/
```

## Layout

```
electron.vite.config.ts     main / preload / renderer, sandboxed
src/main/index.ts           window, external-link guard, menu removed
src/main/auth.ts            loopback PKCE, safeStorage session, dev admin
src/main/github.ts          GitHub evidence: repos, commits, contribution calendar
src/preload/index.ts        window.pairspace — the only bridge surface
src/renderer/index.html     CSP
src/renderer/src/App.tsx    sidebar + panel + tabs + dialogs
src/renderer/src/components/TitleBar.tsx  frameless window chrome, zoom, window controls
src/renderer/src/panels/    Board, Files, Chat, Contributions, Meetings, Timeline
src/renderer/src/screens/   Auth, Settings
src/renderer/src/lib/       hub types + demo data, use-hub, use-preferences, use-auth
src/renderer/src/styles/globals.css
scripts/smoke.cjs           headless gate (asserts + screenshots)
```

## Screens

- **Home** — the project wall: a staggered grid of frosted cards over a soft bloom, summarising the
  next task, latest GitHub commit, repository count, next meeting and current progress. Cards cycle
  every few seconds and can be clicked to bring one forward.
- **Board** — To do / In progress / Review / Done; drag and drop, descriptions, assignees, due
  dates, priority, size, checklists, filters. Cards stay dark; priority and size pills are coloured.
- **Files** — folders, upload, version history, comments, Drive and GitHub links.
- **Chat** — project feed with `@mentions` plus private **Direct** chats. Every profile has a unique
  ID that others use to connect; messages are private to the two participants.
- **Mail** — Gmail inbox, message reader and compose/send through the connected Google account.
- **Contributions** — weighted task points, files, comments, attendance, activity chart, connected
  GitHub evidence and a report dialog that prints to PDF. GitHub sign-in imports the contribution
  calendar, repositories and recent commits; **Add as todos** copies open issues or commits into the
  board's To do column. The token stays in main and the payload is cached for five minutes.
- **Meetings** — schedule, notes, action items, one-click promotion to the board and a Cal.com
  booking link for each project.
- **Timeline** — Gantt-lite milestones, today marker, deadline and at-risk list.
- **Settings** — Profile / General / Notifications / Account / About. Profile edits your display name,
  public ID, avatar URL and bio in Supabase.

The renderer uses the live Supabase project when real credentials are present and a non-dev user is
signed in; the dev admin and signed-out preview keep deterministic demo data from `lib/hub.ts`. The
data shapes mirror the SQL schema, and every list writes through Supabase with RLS.

## Window chrome

The native Electron menu bar and title bar are removed. `BrowserWindow` is frameless on
Windows/Linux and uses `hiddenInset` on macOS so the traffic lights stay. The renderer draws a 36px
titlebar (`components/TitleBar.tsx`) with:

- an application-menu hamburger (Home, New project, Search, Notifications, Settings, Sign out);
- a sidebar icon that collapses/expands the project rail. The rail keeps only the account avatar in
  the footer; a GitHub icon expands it when repositories are available;
- the PairSpace wordmark and current project (no app icon);
- zoom − / percentage / + (0.75–1.5, persisted as `uiScale`);
- Windows/Linux minimize, maximize/restore and close buttons.

The collapsed rail shows icons only and reveals each action's label in a mini tooltip popup on hover.
Settings live in the application menu and the account menu, so nothing is duplicated in the rail.

Window actions and zoom go through `window.pairspace.window`, implemented in main with IPC. The
titlebar is the drag region; every control opts out with `-webkit-app-region: no-drag`.

`Ctrl+B`, `Ctrl+,` and `Ctrl+` / `Ctrl−` / `Ctrl0` work in the renderer. Settings → General also has
an interface scale control.

## Styles

The renderer imports the shared design system directly:

```
@import "tailwindcss";
@import "../../../../../../design/tailwind-theme.css";
@import "../../../../../../design/tokens.css";
```

Values come from the installed OpenCode desktop app (`design/tokens.css` has the measured table in
its header and in `docs/PLAN.md`). `@pairspace/ui` only emits class names from those files, so there
is no second styling system and no build step for the design package.

## Auth

- Tokens live in main (`src/main/auth.ts`), encrypted with `safeStorage`; the renderer gets only the
  mapped user and status over IPC.
- OAuth uses PKCE + a loopback listener on `127.0.0.1:53682/auth/callback`. Consent happens in the
  system browser; the app never embeds one.
- Email is a six-digit OTP. No passwords are stored.
- Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in the repo-root `.env` (or the build environment) and
  restart. The repo ships with **placeholder values**: the app runs, shows the sign-in screen with a
  "Placeholder" badge, and refuses to open a dead authorize URL until real values are in place.
  Clear the values to get the setup screen instead.
- Provider and redirect setup: `supabase/README.md`.
- **Gmail:** the Google provider must allow `https://www.googleapis.com/auth/gmail.readonly` and
  `https://www.googleapis.com/auth/gmail.send` on the Google Cloud OAuth consent screen. The Mail tab
  then links Google (or signs in with Google if manual linking is disabled) and keeps the token in
  main. Gmail restricted scopes need the app's test users or Google verification.
- **Cal.com:** create an API key at Cal.com → Settings → Developer → API keys, then paste it into
  Meetings → Cal.com. PairSpace reads event types and upcoming bookings; **Add to meetings** imports a
  booking. The key is encrypted with `safeStorage` and never reaches the renderer. A booking
  link/username can still be saved as a fallback.

**Dev admin:** in any unpackaged build, the sign-in screen offers "Continue as dev admin". It is a
local UI session only — no Supabase token, no database access — and it does not exist in a packaged
build. Signing out clears it. The Contributions tab shows a clearly marked sample GitHub card in
this mode; real accounts always read live GitHub data.

## Settings and shortcuts

Settings open from the titlebar application menu, the account menu (bottom-left) or `Ctrl+,`.

- **Send with Enter** — off makes Enter insert a newline; the send button still works.
- **Compact sidebar** — same as the titlebar sidebar icon or `Ctrl+B`.
- **UI font** - Inter (bundled) or the native system interface font, applied instantly.
- **Interface scale** - 80/90/100/110/125%, or titlebar zoom / `Ctrl+`, `Ctrl-`, `Ctrl0`.
- **Reduce motion** — forces all transitions and animations off.
- **Notifications** — mentions, due dates and weekly digest switches.
- Preferences persist in `localStorage` under `pairspace.prefs.v2`.

`Ctrl+B` toggles the sidebar, `Ctrl+,` opens settings, `Ctrl+N` starts a project, `Ctrl+F` searches
projects, and `Ctrl+` / `Ctrl−` / `Ctrl0` zoom. `Esc` closes overlays.

## Contribution weights

```
task points = S 1 · M 2 · L 3 (×10)
file uploaded/edited = 3
comment = 1
meeting attendance = 4
share = member weight / group weight
```

The report shows the formula, the generated date and a sign-off line. "Save as PDF" opens the print
dialog; print styles hide the app and keep the white report page.

## Troubleshooting

PowerShell may block `npm.ps1`; use `npm.cmd` or:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

If `electron-vite dev` reports a missing Electron binary, the postinstall download was skipped:

```bash
node node_modules/electron/install.js
```

## Credits

The design language, token values and shell/settings structure are derived from
[OpenCode](https://github.com/anomalyco/opencode), which is MIT licensed. PairSpace is not
affiliated with OpenCode. The Home project wall builds on the Assistant Wall component by Louis
Studios (21st.dev).

## Status

- Shell, design system and every hub screen are implemented and pass typecheck, build and the
  headless smoke gate.
- Supabase schema, RLS, contribution view and policy tests are live on the linked project; the
  renderer reads and writes tasks, messages, files, versions, comments, meetings and actions with
  realtime and storage uploads.
- GitHub sign-in imports the contribution calendar, repositories and recent commits; the provider
  token stays in main and the summary is cached for five minutes.
- Packaging uses `electron-builder`: NSIS on Windows, DMG/ZIP on macOS, AppImage on Linux. Pushing a
  `v*` tag triggers `.github/workflows/release.yml`, which publishes installers and update metadata.
  `electron-updater` checks GitHub releases on launch and every six hours; Settings ? About can check
  and restart. Native OS notifications cover new project messages and direct messages.
- Not built: a dedicated invite acceptance screen.

See `docs/PLAN.md` and `supabase/README.md` for the sequence and database steps.
