# PairSpace invite site

Static site served at `pairspace-gamma.vercel.app`:

- `/` — download landing page
- `/join/<code>` — invite page used by `inviteUrl()` in the desktop app

The invite page opens `pairspace://join/<code>` and falls back to the download
link when the protocol handler is not installed.

## Deploy

The Vercel project (`pairspace`) is linked to this repo, but the repo root is
the Electron app. Deploy this folder as the project root, either:

1. Set **Root Directory** to `apps/invite` in the Vercel project settings, then
   push to the production branch; or
2. Deploy a clean copy outside the git worktree:

   ```sh
   vercel link --project pairspace
   vercel deploy --prod
   ```

Running `vercel deploy` inside the repo worktree uploads the whole monorepo and
hits Vercel's 100 MB file limit.
