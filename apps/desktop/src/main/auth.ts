import { app, safeStorage, shell } from "electron";
import { createServer, type Server } from "node:http";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import {
  authProviderSchema,
  emailSchema,
  otpSchema,
  type AuthProvider,
  type AuthState,
  type AuthUser,
  type GmailRefreshStatus,
  type SignInResult,
} from "@pairspace/shared";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

const CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
// Placeholder values keep the UI runnable before a project is linked. They must
// never be treated as real: sign-in would open a dead authorize URL.
const PLACEHOLDER_CONFIG =
  !CONFIGURED ||
  (SUPABASE_URL ?? "").includes("placeholder") ||
  (SUPABASE_ANON_KEY ?? "").includes("placeholder");
const NOT_LINKED =
  "Placeholder Supabase project — add real credentials to .env and restart.";

// Local-only admin session for UI work. Never touches Supabase and never exists
// in a packaged build. Real sign-in stays available next to it.
const DEV_AUTH = !app.isPackaged;
const DEV_USER: AuthUser = {
  id: "00000000-0000-4000-8000-000000000000",
  email: "dev@pairspace.local",
  name: "Dev Admin",
  avatarUrl: null,
};

const CALLBACK_PORT = 53682;
const REDIRECT_URI = `http://127.0.0.1:${CALLBACK_PORT}/auth/callback`;
const SIGN_IN_TIMEOUT_MS = 5 * 60 * 1000;
const SESSION_FILE = "session.bin";
const PROVIDER_FILE = "providers.bin";
const GITHUB_TOKEN_KEY = "pairspace.github.provider_token";
const GOOGLE_TOKEN_KEY = "pairspace.google.provider_token";
const GOOGLE_REFRESH_KEY = "pairspace.google.refresh_token";
const GOOGLE_EXPIRES_KEY = "pairspace.google.expires_at";
const GOOGLE_SECRET_KEY = "pairspace.google.client_secret";
/**
 * Public OAuth client ID from the Supabase Google provider. The client secret is
 * the only piece Supabase does not expose, so the user stores it once here.
 */
const GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID ??
  "1031279500651-ioqc524vulcmcfkb9u2i3g8liupm1g0f.apps.googleusercontent.com";
const PROVIDER_KEYS = [
  GITHUB_TOKEN_KEY,
  GOOGLE_TOKEN_KEY,
  GOOGLE_REFRESH_KEY,
  GOOGLE_EXPIRES_KEY,
  GOOGLE_SECRET_KEY,
];
const GMAIL_SCOPES =
  "openid email profile https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send";
let oauthProvider: AuthProvider | null = null;

/* -----------------------------------------------------------------------------
   Session storage
   Refresh tokens live in the main process only. On disk they are encrypted with
   the OS keychain via safeStorage; if that is unavailable we keep the session in
   memory for the current run and never write plaintext.
----------------------------------------------------------------------------- */

const memory = new Map<string, string>();
let warnedAboutPlaintext = false;

function sessionPath() {
  return join(app.getPath("userData"), SESSION_FILE);
}

function providerPath() {
  return join(app.getPath("userData"), PROVIDER_FILE);
}

async function encryptionAvailable(): Promise<boolean> {
  try {
    return await safeStorage.isAsyncEncryptionAvailable();
  } catch {
    return false;
  }
}

async function loadSession() {
  try {
    if (!(await encryptionAvailable()) || !existsSync(sessionPath())) return;
    const decrypted = await safeStorage.decryptStringAsync(readFileSync(sessionPath()));
    const parsed = JSON.parse(decrypted.result) as Record<string, string>;
    for (const [key, value] of Object.entries(parsed)) memory.set(key, value);
    if (decrypted.shouldReEncrypt) await persistSession();
  } catch (error) {
    console.warn("[auth] could not read the saved session, starting signed out", error);
  }
}

async function persistSession() {
  if (!(await encryptionAvailable())) {
    if (!warnedAboutPlaintext) {
      warnedAboutPlaintext = true;
      console.warn("[auth] OS encryption unavailable; session kept in memory only");
    }
    return;
  }
  try {
    const encrypted = await safeStorage.encryptStringAsync(
      JSON.stringify(Object.fromEntries(memory)),
    );
    writeFileSync(sessionPath(), encrypted);
  } catch (error) {
    console.error("[auth] could not persist the session", error);
  }
}

/**
 * Provider tokens live in their own encrypted file. Supabase only returns
 * `provider_token` during the OAuth exchange, so keeping a dedicated copy makes
 * GitHub/Gmail connections survive an app restart even when the auth session
 * refreshes without that field.
 */
async function loadProviderTokens() {
  try {
    if (!(await encryptionAvailable()) || !existsSync(providerPath())) return;
    const decrypted = await safeStorage.decryptStringAsync(readFileSync(providerPath()));
    const parsed = JSON.parse(decrypted.result) as Record<string, string>;
    for (const key of PROVIDER_KEYS) {
      if (typeof parsed[key] === "string" && parsed[key]) memory.set(key, parsed[key]);
    }
  } catch (error) {
    console.warn("[auth] could not read the saved provider tokens", error);
  }
}

async function persistProviderTokens() {
  if (!(await encryptionAvailable())) return;
  try {
    const payload: Record<string, string> = {};
    for (const key of PROVIDER_KEYS) {
      const value = memory.get(key);
      if (value) payload[key] = value;
    }
    if (Object.keys(payload).length === 0) {
      rmSync(providerPath(), { force: true });
      return;
    }
    const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(payload));
    writeFileSync(providerPath(), encrypted);
  } catch (error) {
    console.error("[auth] could not persist the provider tokens", error);
  }
}

/**
 * Remember the OAuth access token the moment the code is exchanged.
 *
 * `provider_token` is only present on the exchange response; a later
 * `getSession()` (or the first refresh after a restart) no longer carries it, so
 * relying on the auth-state listener alone can lose the GitHub/Gmail connection.
 */
async function captureProviderToken(session: Session | null | undefined) {
  const token = session?.provider_token;
  if (!token) return;
  const provider = oauthProvider ?? session.user.app_metadata?.provider;
  if (provider === "google") {
    memory.set(GOOGLE_TOKEN_KEY, token);
    // Google access tokens live for about an hour. Remember that deadline so
    // getGoogleToken() can refresh before Gmail answers 401.
    memory.set(GOOGLE_EXPIRES_KEY, String(Date.now() + 55 * 60 * 1000));
    if (session.provider_refresh_token) {
      memory.set(GOOGLE_REFRESH_KEY, session.provider_refresh_token);
    }
  } else {
    memory.set(GITHUB_TOKEN_KEY, token);
  }
  await persistSession();
  await persistProviderTokens();
}

const storage = {
  async getItem(key: string) {
    return memory.get(key) ?? null;
  },
  async setItem(key: string, value: string) {
    memory.set(key, value);
    await persistSession();
  },
  async removeItem(key: string) {
    memory.delete(key);
    await persistSession();
  },
};

/* -----------------------------------------------------------------------------
   State
----------------------------------------------------------------------------- */

let client: SupabaseClient | null = null;
let state: AuthState = { status: "loading" };
let initPromise: Promise<void> | null = null;
let devUser: AuthUser | null = null;
const listeners = new Set<(state: AuthState) => void>();
const tokenListeners = new Set<(token: string | null) => void>();

export function getAuthState(): AuthState {
  return state;
}

export function onTokenChange(listener: (token: string | null) => void) {
  tokenListeners.add(listener);
  void getAccessToken().then((token) => listener(token));
  return () => tokenListeners.delete(listener);
}

export async function getAccessToken(): Promise<string | null> {
  if (devUser) return null;
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

function emitToken(token: string | null) {
  for (const listener of tokenListeners) listener(token);
}

/** Resolves once the first session read has completed. */
export function whenAuthReady(): Promise<void> {
  return initPromise ?? Promise.resolve();
}

/**
 * The GitHub provider token captured during OAuth. Never leaves the main
 * process: the renderer only receives the summarized evidence payload.
 *
 * Tokens are keyed by the provider that produced them (see resolveState), not
 * by the account's primary provider, so linking Gmail to a GitHub account (or
 * the reverse) cannot hand the wrong token to the GitHub or Gmail client.
 */
export async function getGithubToken(): Promise<string | null> {
  if (devUser) return null;
  if (!memory.get(GITHUB_TOKEN_KEY)) await loadProviderTokens();
  return memory.get(GITHUB_TOKEN_KEY) ?? null;
}

/** Google provider token used for Gmail. Never sent to the renderer. */
export async function getGoogleToken(): Promise<string | null> {
  if (devUser) return null;
  if (!memory.get(GOOGLE_TOKEN_KEY)) await loadProviderTokens();
  const token = memory.get(GOOGLE_TOKEN_KEY) ?? null;
  const expires = Number(memory.get(GOOGLE_EXPIRES_KEY) ?? 0);
  // Refresh a minute before Google's one-hour deadline. Older installs have no
  // timestamp; if a refresh token + secret exist, try a refresh once anyway.
  if (token && expires && Date.now() < expires - 60_000) return token;
  const refreshed = await refreshGoogleToken();
  return refreshed ?? token;
}

async function refreshGoogleToken(): Promise<string | null> {
  const refreshToken = memory.get(GOOGLE_REFRESH_KEY);
  const secret = memory.get(GOOGLE_SECRET_KEY);
  if (!refreshToken || !secret) return null;
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: GOOGLE_CLIENT_ID,
        client_secret: secret,
        refresh_token: refreshToken,
      }),
    });
    if (!res.ok) {
      if (res.status === 400) {
        // invalid_grant: the user revoked access or the refresh token rotated.
        memory.delete(GOOGLE_REFRESH_KEY);
        memory.delete(GOOGLE_EXPIRES_KEY);
        await persistProviderTokens();
      }
      return null;
    }
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    memory.set(GOOGLE_TOKEN_KEY, data.access_token);
    memory.set(
      GOOGLE_EXPIRES_KEY,
      String(Date.now() + Math.max(300, data.expires_in ?? 3600) * 1000),
    );
    await persistSession();
    await persistProviderTokens();
    return data.access_token;
  } catch (error) {
    console.warn("[auth] could not refresh the Google provider token", error);
    return null;
  }
}

export async function getGmailRefreshStatus(): Promise<GmailRefreshStatus> {
  if (!memory.get(GOOGLE_SECRET_KEY)) await loadProviderTokens();
  const configured = Boolean(memory.get(GOOGLE_SECRET_KEY));
  const hasRefreshToken = Boolean(memory.get(GOOGLE_REFRESH_KEY));
  return {
    configured,
    hasRefreshToken,
    ready: configured && hasRefreshToken,
    clientId: GOOGLE_CLIENT_ID,
  };
}

/** Store the Google OAuth client secret once, encrypted on this device. */
export async function setGmailClientSecret(secret: string): Promise<SignInResult> {
  const value = secret.trim();
  if (value.length < 20) {
    return { ok: false, error: "Paste the full Google OAuth client secret." };
  }
  memory.set(GOOGLE_SECRET_KEY, value);
  await persistProviderTokens();
  // If a refresh token exists, prove the pair works now.
  if (memory.get(GOOGLE_REFRESH_KEY)) {
    const token = await refreshGoogleToken();
    if (!token) {
      return {
        ok: false,
        error: "Saved, but Google rejected the secret. Check it, then reconnect Gmail once.",
      };
    }
  }
  return { ok: true };
}

export async function clearGmailClientSecret(): Promise<void> {
  memory.delete(GOOGLE_SECRET_KEY);
  await persistProviderTokens();
}

/**
 * Drop a provider token that the provider has rejected, so the UI can offer a
 * clean reconnect instead of retrying a dead credential on every poll.
 */
export async function clearProviderToken(provider: "github" | "google") {
  if (provider === "google") {
    memory.delete(GOOGLE_TOKEN_KEY);
    memory.delete(GOOGLE_REFRESH_KEY);
    memory.delete(GOOGLE_EXPIRES_KEY);
  } else {
    memory.delete(GITHUB_TOKEN_KEY);
  }
  await persistSession();
  await persistProviderTokens();
}

export function onAuthState(listener: (state: AuthState) => void) {
  listeners.add(listener);
  listener(state);
  return () => listeners.delete(listener);
}

function emit(next: AuthState) {
  state = next;
  for (const listener of listeners) listener(next);
}

async function resolveState(session: Session): Promise<AuthState> {
  const base = toUser(session);
  if (session.provider_token) {
    // Provider tokens are kept in main so GitHub evidence and Gmail survive a
    // restart. Google and GitHub tokens are stored separately.
    await captureProviderToken(session);
    if (session.user.app_metadata?.provider !== "github") return base;
    try {
      const res = await fetch("https://api.github.com/user", {
        headers: {
          Authorization: `Bearer ${session.provider_token}`,
          Accept: "application/vnd.github+json",
        },
      });
      if (res.ok) {
        const gh = (await res.json()) as { name?: string; login?: string; avatar_url?: string };
        const baseUser = (base as { status: "signed-in"; user: AuthUser }).user;
        return {
          status: "signed-in",
          user: {
            ...baseUser,
            name: gh.name || gh.login || baseUser.name,
            avatarUrl: gh.avatar_url || baseUser.avatarUrl,
            login: gh.login || baseUser.login || null,
          },
        };
      }
    } catch {
      // fall back to Supabase metadata
    }
  }
  return base;
}
function toUser(session: Session): AuthState {
  const user = session.user;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const name =
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    (typeof meta.user_name === "string" && meta.user_name) ||
    user.email?.split("@")[0] ||
    "You";

  return {
    status: "signed-in",
    user: {
      id: user.id,
      email: user.email ?? null,
      name,
      avatarUrl: typeof meta.avatar_url === "string" ? meta.avatar_url : null,
      login:
        (typeof meta.user_name === "string" && meta.user_name) ||
        (typeof meta.preferred_username === "string" && meta.preferred_username) ||
        null,
      provider:
        typeof user.app_metadata?.provider === "string" ? user.app_metadata.provider : null,
    },
  };
}

function friendlyAuthError(message: string) {
  if (/fetch failed|network|enotfound|econnrefused|timeout|abort/i.test(message)) {
    return "Cannot reach Supabase. The project may be paused — restore it in the Supabase dashboard, then try again.";
  }
  return message;
}

async function authReachable() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: SUPABASE_ANON_KEY },
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

function toState(session: Session | null): AuthState {
  if (session) return toUser(session);
  return {
    status: "signed-out",
    ...(PLACEHOLDER_CONFIG ? { reason: "placeholder" as const } : {}),
    ...(DEV_AUTH ? { devAuth: true } : {}),
  };
}

async function refresh() {
  if (devUser) return;
  if (!client) return;
  const { data, error } = await client.auth.getSession();
  if (error) {
    console.warn("[auth] getSession failed", error.message);
    emit(toState(null));
    void getAccessToken().then(emitToken);
    return;
  }
  if (!data.session) {
    emit(toState(null));
    void getAccessToken().then(emitToken);
    return;
  }
  emit(await resolveState(data.session as Session));
  void getAccessToken().then(emitToken);
}

/* -----------------------------------------------------------------------------
   Init
----------------------------------------------------------------------------- */

export async function initAuth() {
  if (!initPromise) initPromise = doInit();
  return initPromise;
}

async function doInit() {
  await loadSession();
  await loadProviderTokens();

  // Heal installs where the token was saved inside session.bin but the dedicated
  // provider file was never written; GitHub/Gmail then lost the connection on
  // the next launch.
  if (memory.get(GITHUB_TOKEN_KEY) || memory.get(GOOGLE_TOKEN_KEY)) {
    await persistProviderTokens();
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    emit({ status: "unconfigured" });
    return;
  }

  client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true,
      storage,
    },
  });

  client.auth.onAuthStateChange(async (_event, session) => {
    if (devUser) return;
    if (!session) {
      emit({ status: "signed-out" });
      void getAccessToken().then(emitToken);
      return;
    }
    emit(await resolveState(session as Session));
    void getAccessToken().then(emitToken);
  });

  await refresh();
}

/* -----------------------------------------------------------------------------
   Dev admin (local UI session only)
----------------------------------------------------------------------------- */

export async function signInAsDev(): Promise<SignInResult> {
  if (!DEV_AUTH) {
    return { ok: false, error: "Dev sign-in is only available in an unpackaged build." };
  }
  devUser = DEV_USER;
  emit({ status: "signed-in", user: DEV_USER });
  emitToken(null);
  return { ok: true };
}

/* -----------------------------------------------------------------------------
   OAuth via loopback + PKCE
----------------------------------------------------------------------------- */

let callbackServer: Server | null = null;
let callbackTimer: NodeJS.Timeout | null = null;
let pendingResolve: ((result: SignInResult) => void) | null = null;

const CLOSE_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>PairSpace</title>
<style>
  body{margin:0;height:100vh;display:grid;place-items:center;background:#080808;color:#fafafa;
       font:16px/1.5 Inter,system-ui,sans-serif}
  .card{background:#161616;border:1px solid rgba(255,255,255,.1);border-radius:8px;padding:32px;text-align:center}
  .dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#6bd586;margin-right:8px}
  p{color:#aeaeae;margin:8px 0 0;font-size:14px}
</style></head>
<body><div class="card"><strong>Signed in to PairSpace</strong><p><span class="dot"></span>You can close this tab and return to the app.</p></div></body></html>`;

function finish(result: SignInResult) {
  if (callbackTimer) clearTimeout(callbackTimer);
  callbackTimer = null;

  if (callbackServer) {
    try {
      callbackServer.close();
    } catch {
      // already closed
    }
  }
  callbackServer = null;

  const resolve = pendingResolve;
  pendingResolve = null;
  resolve?.(result);

  if (result.ok) void refresh();
}

export async function signIn(provider: AuthProvider): Promise<SignInResult> {
  const parsed = authProviderSchema.safeParse(provider);
  if (!parsed.success) return { ok: false, error: "Unsupported sign-in provider." };
  if (PLACEHOLDER_CONFIG) return { ok: false, error: NOT_LINKED };
  if (!client) return { ok: false, error: "Supabase is not configured." };
  if (pendingResolve) return { ok: false, error: "A sign-in is already in progress." };

  if (!(await authReachable())) {
    return {
      ok: false,
      error:
        "Cannot reach Supabase. The project may be paused — restore it in the Supabase dashboard, then try again.",
    };
  }

  const { data, error } = await client.auth.signInWithOAuth({
    provider: parsed.data,
    options: {
      redirectTo: REDIRECT_URI,
      skipBrowserRedirect: true,
      ...(parsed.data === "github"
        ? { scopes: "user:email repo" }
        : parsed.data === "google"
          ? { scopes: GMAIL_SCOPES, queryParams: { access_type: "offline" } }
          : {}),
    },
  });

  if (error) return { ok: false, error: friendlyAuthError(error.message) };
  if (!data.url) return { ok: false, error: "Supabase did not return an authorization URL." };

  return openOAuth(data.url, parsed.data);
}

async function openOAuth(url: string, provider: AuthProvider): Promise<SignInResult> {
  oauthProvider = provider;
  const resultPromise = new Promise<SignInResult>((resolve) => {
    pendingResolve = resolve;
  });

  callbackServer = createServer(async (req, res) => {
    const callback = new URL(req.url ?? "/", REDIRECT_URI);

    if (callback.pathname !== "/auth/callback") {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
      return;
    }

    const errorDescription =
      callback.searchParams.get("error_description") ?? callback.searchParams.get("error");
    const code = callback.searchParams.get("code");

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(CLOSE_PAGE);

    if (errorDescription) {
      finish({ ok: false, error: errorDescription });
      return;
    }
    if (!code) {
      finish({ ok: false, error: "No authorization code returned." });
      return;
    }

    const { data: exchanged, error: exchangeError } =
      await client!.auth.exchangeCodeForSession(code);
    if (!exchangeError) {
      await captureProviderToken(exchanged.session as Session | null);
    }
    finish(exchangeError ? { ok: false, error: exchangeError.message } : { ok: true });
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const server = callbackServer!;
      const onError = (err: Error) => {
        server.off("listening", onListening);
        reject(err);
      };
      const onListening = () => {
        server.off("error", onError);
        resolve();
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(CALLBACK_PORT, "127.0.0.1");
    });
  } catch (err) {
    callbackServer = null;
    pendingResolve = null;
    const code = (err as NodeJS.ErrnoException).code;
    return {
      ok: false,
      error:
        code === "EADDRINUSE"
          ? `Port ${CALLBACK_PORT} is already in use. Close the other PairSpace window and try again.`
          : "Could not open the local sign-in callback.",
    };
  }

  callbackTimer = setTimeout(() => finish({ ok: false, error: "Sign-in timed out." }), SIGN_IN_TIMEOUT_MS);

  try {
    await shell.openExternal(url);
  } catch {
    finish({ ok: false, error: "Could not open your browser." });
  }

  return resultPromise;
}

/**
 * Link a provider identity to the signed-in account.
 *
 * Important: never falls back to a normal sign-in for an unlinked provider —
 * that would swap the whole session to the other account (and lose the
 * workspace, the GitHub token or the Gmail token, whichever the user came from).
 */
async function linkProvider(
  provider: "google" | "github",
  scopes: string,
): Promise<SignInResult> {
  if (PLACEHOLDER_CONFIG) return { ok: false, error: NOT_LINKED };
  if (!client) return { ok: false, error: "Supabase is not configured." };
  if (devUser) return { ok: false, error: "Sign in with a real account first." };
  if (pendingResolve) return { ok: false, error: "A sign-in is already in progress." };

  if (!(await authReachable())) {
    return { ok: false, error: "Cannot reach Supabase. Check the connection and try again." };
  }

  const linked = await linkedProviders();

  // Already linked: a fresh sign-in with that provider returns the same user
  // and a new provider token, so it is safe to refresh the access.
  if (linked.includes(provider)) return signIn(provider);

  try {
    const { data, error } = await client.auth.linkIdentity({
      provider,
      options: {
        redirectTo: REDIRECT_URI,
        skipBrowserRedirect: true,
        scopes,
        ...(provider === "google" ? { queryParams: { access_type: "offline" } } : {}),
      },
    });
    if (!error && data?.url) return openOAuth(data.url, provider);
    if (error) return { ok: false, error: linkingHelp(provider, error.message) };
  } catch (error) {
    return {
      ok: false,
      error: linkingHelp(provider, error instanceof Error ? error.message : ""),
    };
  }

  return { ok: false, error: linkingHelp(provider, "") };
}

async function linkedProviders(): Promise<string[]> {
  try {
    const { data } = await client!.auth.getUserIdentities();
    return data?.identities?.map((identity) => identity.provider) ?? [];
  } catch {
    return [];
  }
}

function linkingHelp(provider: "google" | "github", detail: string): string {
  const label = provider === "google" ? "Google" : "GitHub";
  const base = `Could not link ${label} to this account. In Supabase, open Authentication → Providers and enable "Manual linking", then try again.`;
  return detail ? `${base} (${detail})` : base;
}

/** Link Gmail to the signed-in account without swapping users. */
export async function connectGoogle(): Promise<SignInResult> {
  return linkProvider("google", GMAIL_SCOPES);
}

/** Link GitHub to the signed-in account without swapping users. */
export async function connectGithub(): Promise<SignInResult> {
  return linkProvider("github", "user:email repo");
}

/* -----------------------------------------------------------------------------
   Email OTP
----------------------------------------------------------------------------- */

export async function signInWithEmail(email: string): Promise<SignInResult> {
  if (PLACEHOLDER_CONFIG) return { ok: false, error: NOT_LINKED };
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, error: "Enter a valid email address." };

  const { error } = await client.auth.signInWithOtp({
    email: parsed.data,
    options: { shouldCreateUser: true },
  });

  return error ? { ok: false, error: friendlyAuthError(error.message) } : { ok: true };
}

export async function verifyEmailCode(email: string, token: string): Promise<SignInResult> {
  if (PLACEHOLDER_CONFIG) return { ok: false, error: NOT_LINKED };
  if (!client) return { ok: false, error: "Supabase is not configured." };

  const parsedEmail = emailSchema.safeParse(email);
  if (!parsedEmail.success) return { ok: false, error: "Enter a valid email address." };

  const parsedToken = otpSchema.safeParse(token);
  if (!parsedToken.success) return { ok: false, error: "Enter the 6-digit code." };

  const { error } = await client.auth.verifyOtp({
    email: parsedEmail.data,
    token: parsedToken.data,
    type: "email",
  });

  return error ? { ok: false, error: friendlyAuthError(error.message) } : { ok: true };
}

/* -----------------------------------------------------------------------------
   Sign out
----------------------------------------------------------------------------- */

export async function signOut(): Promise<void> {
  devUser = null;
  oauthProvider = null;
  try {
    await client?.auth.signOut();
  } catch (error) {
    console.warn("[auth] signOut failed", error);
  }

  const secret = memory.get(GOOGLE_SECRET_KEY);
  memory.clear();
  // Keep the device-level Google client secret; provider tokens are gone.
  if (secret) memory.set(GOOGLE_SECRET_KEY, secret);
  try {
    rmSync(sessionPath(), { force: true });
    await persistProviderTokens();
  } catch {
    // nothing to remove
  }
  emit({ status: "signed-out" });
}
