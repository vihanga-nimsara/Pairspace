import { app, ipcMain, safeStorage } from "electron";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type {
  PaddockInput,
  PaddockPost,
  PaddockResult,
  PaddockRole,
  PaddockStatus,
  PaddockTeamMember,
  PaddockUploadInput,
  PaddockWebPost,
} from "@pairspace/shared";

/**
 * F1 Paddock blog publisher.
 *
 * The website reads posts from its own Supabase project (`public.blogs`), so
 * this module talks to that project directly and never touches PairSpace's
 * database. The admin JWT lives in the main process only and is encrypted with
 * the OS keychain, matching how the PairSpace session is stored.
 */

const SUPABASE_URL = (process.env.PADDOCK_SUPABASE_URL ?? "").replace(/\/+$/, "");
const SUPABASE_ANON_KEY = process.env.PADDOCK_SUPABASE_ANON_KEY ?? "";
const SITE_URL = (process.env.PADDOCK_SITE_URL || "https://www.f1paddocksl.com").replace(/\/+$/, "");
const BUCKET = "blog-images";
const SESSION_FILE = "paddock-session.bin";

const CONFIGURED =
  Boolean(SUPABASE_URL && SUPABASE_ANON_KEY) &&
  !SUPABASE_URL.includes("placeholder") &&
  !SUPABASE_ANON_KEY.includes("placeholder");

type Session = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  email: string;
  userId: string;
  role: PaddockRole;
};

let session: Session | null = null;
let loaded = false;
let loading: Promise<void> | null = null;
let writingPlaintextWarned = false;

/* -------------------------------------------------------------------------- */
/* Encrypted session                                                          */
/* -------------------------------------------------------------------------- */

function sessionPath() {
  return join(app.getPath("userData"), SESSION_FILE);
}

async function encryptionAvailable() {
  try {
    return await safeStorage.isAsyncEncryptionAvailable();
  } catch {
    return false;
  }
}

async function loadSession() {
  if (loaded) return;
  loaded = true;
  try {
    if (!(await encryptionAvailable()) || !existsSync(sessionPath())) return;
    const decrypted = await safeStorage.decryptStringAsync(readFileSync(sessionPath()));
    const parsed = JSON.parse(decrypted.result) as Partial<Session>;
    if (parsed?.accessToken && parsed?.refreshToken) {
      const claims = decodeClaims(parsed.accessToken);
      session = {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        expiresAt: parsed.expiresAt || claims.exp,
        email: parsed.email ?? "",
        userId: parsed.userId || claims.sub,
        role:
          parsed.role === "admin" || parsed.role === "editor"
            ? parsed.role
            : (claims.role ?? "editor"),
      };
    }
    if (decrypted.shouldReEncrypt) await persist();
  } catch (error) {
    console.warn("[paddock] could not read the saved session", error);
  }
}

async function ensureLoaded() {
  if (loaded) return;
  if (!loading) loading = loadSession();
  await loading;
}

async function persist() {
  if (!(await encryptionAvailable())) {
    if (!writingPlaintextWarned) {
      writingPlaintextWarned = true;
      console.warn("[paddock] OS encryption unavailable; session kept in memory only");
    }
    return;
  }
  try {
    if (!session) {
      if (existsSync(sessionPath())) rmSync(sessionPath());
      return;
    }
    const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(session));
    writeFileSync(sessionPath(), encrypted);
  } catch (error) {
    console.error("[paddock] could not persist the session", error);
  }
}

async function status(): Promise<PaddockStatus> {
  await ensureLoaded();
  return {
    configured: CONFIGURED,
    signedIn: Boolean(session && CONFIGURED),
    email: session?.email ?? null,
    role: session?.role ?? null,
    siteUrl: SITE_URL,
  };
}

function fail(error: unknown): { ok: false; error: string } {
  if (error instanceof PaddockError) return { ok: false, error: error.message };
  console.error("[paddock]", error);
  return { ok: false, error: "Something went wrong. Try again." };
}

class PaddockError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "PaddockError";
    this.status = status;
  }
}

function decodeClaims(token: string): {
  exp: number;
  sub: string;
  role: PaddockRole | null;
} {
  try {
    const payload = token.split(".")[1];
    if (!payload) return { exp: 0, sub: "", role: null };
    const json = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      exp?: number;
      sub?: string;
      app_metadata?: { role?: string };
    };
    const role = json.app_metadata?.role;
    return {
      exp: typeof json.exp === "number" ? json.exp : 0,
      sub: typeof json.sub === "string" ? json.sub : "",
      role: role === "admin" || role === "editor" ? role : null,
    };
  } catch {
    return { exp: 0, sub: "", role: null };
  }
}

/* -------------------------------------------------------------------------- */
/* Auth                                                                       */
/* -------------------------------------------------------------------------- */

async function signIn(email: string, password: string): Promise<PaddockResult<PaddockStatus>> {
  if (!CONFIGURED) {
    return {
      ok: false,
      error: "Add PADDOCK_SUPABASE_URL and PADDOCK_SUPABASE_ANON_KEY to .env, then restart PairSpace.",
    };
  }

  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const data = (await response.json().catch(() => null)) as
    | {
        access_token?: string;
        refresh_token?: string;
        user?: {
          id?: string;
          email?: string;
          app_metadata?: { role?: string };
        };
        error_description?: string;
        msg?: string;
      }
    | null;

  if (!response.ok || !data?.access_token || !data.refresh_token) {
    return {
      ok: false,
      error: data?.error_description || data?.msg || "Invalid email or password.",
    };
  }

  const claims = decodeClaims(data.access_token);
  const role = data.user?.app_metadata?.role;
  if (role !== "admin" && role !== "editor") {
    return {
      ok: false,
      error: "That account is not a blog editor or admin of the F1 project.",
    };
  }

  session = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: claims.exp,
    email: data.user?.email ?? email,
    userId: data.user?.id ?? claims.sub,
    role,
  };
  await persist();
  return { ok: true, data: await status() };
}

async function signOut() {
  await ensureLoaded();
  session = null;
  await persist();
}

async function token(): Promise<string> {
  await ensureLoaded();
  if (!session) throw new PaddockError("Sign in to publish.", 401);

  const now = Math.floor(Date.now() / 1000);
  if (session.expiresAt > now + 30) return session.accessToken;

  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  });

  const data = (await response.json().catch(() => null)) as
    | { access_token?: string; refresh_token?: string }
    | null;

  if (!response.ok || !data?.access_token || !data.refresh_token) {
    session = null;
    await persist();
    throw new PaddockError("Your blog session expired. Sign in again.", 401);
  }

  const claims = decodeClaims(data.access_token);
  if (!claims.role) {
    session = null;
    await persist();
    throw new PaddockError("Your blog access was removed. Sign in again.", 401);
  }

  session = {
    ...session,
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: claims.exp,
    userId: claims.sub || session.userId,
    role: claims.role,
  };
  await persist();
  return session.accessToken;
}

/* -------------------------------------------------------------------------- */
/* Supabase REST                                                              */
/* -------------------------------------------------------------------------- */

async function throwSupabaseError(response: Response): Promise<never> {
  const body = (await response.json().catch(() => null)) as
    | { code?: string; message?: string; error_description?: string }
    | null;

  if (body?.code === "PGRST205" || /could not find the table/i.test(body?.message ?? "")) {
    throw new PaddockError(
      "The F1 Supabase project has no `blogs` table yet. Run admin-app/supabase-setup.sql in its SQL editor, then reload.",
      503,
    );
  }
  if (response.status === 401 || response.status === 403) {
    throw new PaddockError("Your blog session expired or lacks permission. Sign in again.", 401);
  }
  if (body?.code === "23505") {
    throw new PaddockError("That URL slug is already used by another post.", 409);
  }
  throw new PaddockError(
    body?.message || body?.error_description || `Supabase answered ${response.status}.`,
    response.status || 500,
  );
}

async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const accessToken = await token();
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) await throwSupabaseError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/* -------------------------------------------------------------------------- */
/* Posts                                                                      */
/* -------------------------------------------------------------------------- */

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function normalise(input: PaddockInput, role: PaddockRole) {
  const title = String(input?.title ?? "").trim();
  const content = String(input?.content ?? "").trim();
  if (!title) throw new PaddockError("A title is required.");
  if (!content) throw new PaddockError("The body cannot be empty.");

  const slug = slugify(String(input?.slug ?? "").trim() || title);
  if (!slug) throw new PaddockError("Could not build a URL slug from that title.");

  const excerpt = String(input?.excerpt ?? "").trim();
  if (excerpt.length > 200) {
    throw new PaddockError("Keep the excerpt to 200 characters or fewer.");
  }

  const isAdmin = role === "admin";
  const row: Record<string, unknown> = {
    title,
    slug,
    excerpt: excerpt || null,
    content,
    image: String(input?.image ?? "").trim() || null,
    author: String(input?.author ?? "").trim() || "F1 Paddock SL",
    // Editors always write drafts; the database rejects anything else.
    published: isAdmin ? Boolean(input?.published) : false,
  };

  if (isAdmin) {
    if (input?.sendBack) {
      row.submitted_at = null;
      row.review_note = String(input?.reviewNote ?? "").trim() || null;
    } else if (row.published) {
      row.submitted_at = null;
      row.review_note = null;
    }
  } else if (input?.submitForReview) {
    row.submitted_at = new Date().toISOString();
    row.review_note = null;
  }

  return row;
}

async function list(): Promise<PaddockResult<PaddockPost[]>> {
  try {
    await ensureLoaded();
    const ownOnly =
      session?.role === "editor" && session.userId
        ? `&author_id=eq.${encodeURIComponent(session.userId)}`
        : "";
    const posts = await rest<PaddockPost[]>(
      `blogs?select=*${ownOnly}&order=created_at.desc&limit=500`,
    );
    return { ok: true, data: posts };
  } catch (error) {
    return fail(error);
  }
}

async function save(input: PaddockInput): Promise<PaddockResult<PaddockPost>> {
  try {
    await ensureLoaded();
    const role = session?.role ?? "editor";
    const row = normalise(input, role);
    if (input?.id) {
      const rows = await rest<PaddockPost[]>(`blogs?id=eq.${encodeURIComponent(input.id)}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(row),
      });
      if (!rows.length) throw new PaddockError("That post no longer exists.", 404);
      return { ok: true, data: rows[0] };
    }

    const rows = await rest<PaddockPost[]>("blogs", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(row),
    });
    return { ok: true, data: rows[0] };
  } catch (error) {
    return fail(error);
  }
}

async function team(): Promise<PaddockResult<PaddockTeamMember[]>> {
  try {
    const rows = await rest<PaddockTeamMember[]>("rpc/list_blog_team", {
      method: "POST",
      body: JSON.stringify({}),
    });
    return { ok: true, data: rows };
  } catch (error) {
    return fail(error);
  }
}

async function setRole(
  email: string,
  role: PaddockRole | "none",
): Promise<PaddockResult<PaddockTeamMember>> {
  try {
    const rows = await rest<PaddockTeamMember[]>("rpc/set_blog_role", {
      method: "POST",
      body: JSON.stringify({ p_email: email, p_role: role }),
    });
    const member = rows[0];
    if (!member) throw new PaddockError("The role was not changed.", 400);
    return { ok: true, data: member };
  } catch (error) {
    return fail(error);
  }
}

async function remove(id: string): Promise<PaddockResult<null>> {
  try {
    await rest<null>(`blogs?id=eq.${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Prefer: "return=minimal" },
    });
    return { ok: true, data: null };
  } catch (error) {
    return fail(error);
  }
}

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"]);

async function upload(input: PaddockUploadInput): Promise<PaddockResult<{ url: string }>> {
  try {
    if (!IMAGE_TYPES.has(input?.type)) {
      throw new PaddockError("Use a PNG, JPEG, WebP, GIF or AVIF image.");
    }
    if (input.bytes.byteLength > 8 * 1024 * 1024) {
      throw new PaddockError("Cover images must be 8 MB or smaller.");
    }

    const accessToken = await token();
    const ext = (input.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const safe = slugify(input.name.replace(/\.[^.]+$/, "")) || "cover";
    const path = `${Date.now()}-${safe}.${ext || "jpg"}`;

    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": input.type,
        "x-upsert": "true",
        "cache-control": "31536000",
      },
      body: new Uint8Array(input.bytes),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as
        | { message?: string; error?: string }
        | null;
      throw new PaddockError(
        body?.message || body?.error || "The cover image could not be uploaded.",
        response.status,
      );
    }

    return {
      ok: true,
      data: { url: `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}` },
    };
  } catch (error) {
    return fail(error);
  }
}

/* -------------------------------------------------------------------------- */
/* Website stories (read-only)                                                */
/* -------------------------------------------------------------------------- */

const STORIES_URL = `${SITE_URL}/stories`;
let webCache: { at: number; posts: PaddockWebPost[] } | null = null;
let webFailedAt = 0;

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function plainText(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Pulls the story cards out of the public /stories page. */
function parseStories(html: string): PaddockWebPost[] {
  const posts: PaddockWebPost[] = [];
  const seen = new Set<string>();
  const anchors = /<a\b[^>]*href="\/stories\/([a-z0-9][a-z0-9-]*)"[^>]*>/gi;

  let match: RegExpExecArray | null;
  while ((match = anchors.exec(html))) {
    const slug = match[1];
    if (seen.has(slug)) continue;

    // The card (or the featured article) follows the anchor.
    const block = html.slice(match.index, match.index + 6000);
    const title = block.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i);
    if (!title) continue;

    const excerpt = block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const image = block.match(/<img[^>]*\bsrc="([^"]+)"/i);
    const read = block.match(/(\d+)\s*min read/i);
    const date = block.match(/>([A-Z][a-z]{2}\s+\d{1,2})</);

    seen.add(slug);
    posts.push({
      slug,
      title: plainText(title[1]),
      excerpt: excerpt ? plainText(excerpt[1]) : "",
      image: image ? new URL(decodeEntities(image[1]), SITE_URL).toString() : null,
      date: date ? date[1] : null,
      readTime: read ? `${read[1]} min read` : null,
      url: `${SITE_URL}/stories/${slug}`,
    });
  }

  return posts;
}

async function webPosts(): Promise<PaddockResult<PaddockWebPost[]>> {
  try {
    if (webCache && Date.now() - webCache.at < 5 * 60_000) {
      return { ok: true, data: webCache.posts };
    }

    // A DNS or offline blip should not be retried on every mount.
    if (webFailedAt && Date.now() - webFailedAt < 60_000) {
      return {
        ok: false,
        error: "Cannot reach f1paddocksl.com. Check the connection and try again.",
      };
    }

    const response = await fetch(STORIES_URL, {
      headers: { "user-agent": "PairSpace desktop" },
      cache: "no-store",
    });
    if (!response.ok) {
      throw new PaddockError(`The website answered ${response.status}.`, 502);
    }

    const posts = parseStories(await response.text());
    webCache = { at: Date.now(), posts };
    webFailedAt = 0;
    return { ok: true, data: posts };
  } catch (error) {
    if (error instanceof PaddockError) return fail(error);

    webFailedAt = Date.now();
    const code =
      (error as { cause?: { code?: string } })?.cause?.code ??
      (error as { code?: string })?.code ??
      "network";
    console.warn("[paddock] website stories unavailable:", code);
    return {
      ok: false,
      error: "Cannot reach f1paddocksl.com. Check the connection and try again.",
    };
  }
}

/* -------------------------------------------------------------------------- */
/* IPC                                                                        */
/* -------------------------------------------------------------------------- */

let registered = false;

export function registerPaddockIpc() {
  if (registered) return;
  registered = true;

  ipcMain.handle("paddock:status", () => status());
  ipcMain.handle("paddock:sign-in", (_event, email: unknown, password: unknown) =>
    signIn(String(email ?? "").trim(), String(password ?? "")),
  );
  ipcMain.handle("paddock:sign-out", () => signOut());
  ipcMain.handle("paddock:list", () => list());
  ipcMain.handle("paddock:save", (_event, input: PaddockInput) => save(input));
  ipcMain.handle("paddock:remove", (_event, id: unknown) => remove(String(id ?? "")));
  ipcMain.handle("paddock:upload", (_event, input: PaddockUploadInput) => upload(input));
  ipcMain.handle("paddock:web-posts", () => webPosts());
  ipcMain.handle("paddock:team", () => team());
  ipcMain.handle("paddock:set-role", (_event, email: unknown, role: unknown) => {
    const value = role === "admin" || role === "editor" ? role : "none";
    return setRole(String(email ?? "").trim(), value);
  });
}
