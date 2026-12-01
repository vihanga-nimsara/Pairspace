# Security

## Supabase keys

`SUPABASE_URL` and `SUPABASE_ANON_KEY` are **public client values**. They are baked into the desktop
bundle on purpose so an installed build can reach the project without a local `.env`. Row Level
Security on every table is what protects data; the anon key alone cannot read or write rows outside
the signed-in user's policies.

The `service_role` key, GitHub provider tokens, Google/Gmail tokens and Cal.com API keys never ship in
the renderer or the bundle. They stay in the Electron main process.

A "Generic High Entropy Secret" report that points at the Supabase anon/publishable key in an installer
or bundle is a false positive. If you use GitGuardian, mark that incident as a false positive (or
ignore installer/release artifacts), do not rotate the anon key just for the scanner. Rotating the
legacy JWT secret invalidates every existing session and requires rebuilding the app.

## Reporting

If a real privilege-bearing secret (service role key, OAuth client secret, provider token) is exposed,
rotate it first, then remove it from history and release assets.
