import type {
  GmailAccount,
  GmailInbox,
  GmailMessage,
  GmailMessageSummary,
  GmailResult,
} from "@pairspace/shared";
import { createHash } from "node:crypto";
import { clearProviderToken, getGoogleToken } from "./auth";

/* -----------------------------------------------------------------------------
   Gmail
   The Google provider token stays in main. The renderer only sees message
   summaries and the body of a message it explicitly opens.
----------------------------------------------------------------------------- */

const API = "https://gmail.googleapis.com/gmail/v1";
const USERINFO = "https://www.googleapis.com/oauth2/v2/userinfo";
const CACHE_MS = 60_000;

type GmailPart = {
  mimeType?: string;
  body?: { data?: string; attachmentId?: string; size?: number };
  parts?: GmailPart[];
  headers?: { name: string; value: string }[];
};

type GmailApiMessage = {
  id: string;
  threadId: string;
  snippet?: string;
  internalDate?: string;
  labelIds?: string[];
  payload?: GmailPart;
};

let cache: { token: string; at: number; value: GmailInbox } | null = null;
let inflight: Promise<GmailResult<GmailInbox>> | null = null;
let account: { token: string; value: GmailAccount } | null = null;

function header(headers: { name: string; value: string }[] | undefined, name: string) {
  return (
    headers?.find((item) => item.name.toLowerCase() === name.toLowerCase())?.value ?? ""
  );
}

function parseAddress(raw: string) {
  const match = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1].trim(), email: match[2].trim() };
  return { name: raw.split("@")[0] ?? raw, email: raw.trim() };
}

function decodeData(data: string | undefined) {
  if (!data) return "";
  try {
    return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  } catch {
    return "";
  }
}

function findBody(part: GmailPart | undefined, wanted: "text/plain" | "text/html"): string {
  if (!part) return "";
  if (part.mimeType === wanted && part.body?.data) return decodeData(part.body.data);
  for (const child of part.parts ?? []) {
    const found = findBody(child, wanted);
    if (found) return found;
  }
  return "";
}

function collectParts(part: GmailPart | undefined, out: GmailPart[] = []) {
  if (!part) return out;
  out.push(part);
  for (const child of part.parts ?? []) collectParts(child, out);
  return out;
}

const avatarCache = new Map<string, { at: number; value: string | null }>();
const AVATAR_TTL = 24 * 60 * 60 * 1000;

function isPublicImageUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host === "::1" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return null;
  }
  return url.toString();
}

async function fetchImage(
  url: string,
  headers: Record<string, string> = {},
): Promise<{ dataUrl: string; type: string } | null> {
  const publicUrl = isPublicImageUrl(url);
  if (!publicUrl) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(publicUrl, {
      signal: controller.signal,
      headers: { "User-Agent": "PairSpace-Mail/1.0", ...headers },
    });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "image/png").split(";")[0];
    if (!type.startsWith("image/")) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (!buffer.length || buffer.length < 120 || buffer.length > 1_500_000) return null;
    return { dataUrl: `data:${type};base64,${buffer.toString("base64")}`, type };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Gravatar first, then the sender's domain favicon, both cached as data URLs. */
async function senderAvatar(email: string): Promise<string | null> {
  const address = email.trim().toLowerCase();
  if (!address.includes("@")) return null;
  const cached = avatarCache.get(address);
  if (cached && Date.now() - cached.at < AVATAR_TTL) return cached.value;

  const hash = createHash("md5").update(address).digest("hex");
  const gravatar = await fetchImage(`https://www.gravatar.com/avatar/${hash}?d=404&s=64`);
  if (gravatar) {
    avatarCache.set(address, { at: Date.now(), value: gravatar.dataUrl });
    return gravatar.dataUrl;
  }

  const domain = address.split("@")[1] ?? "";
  if (domain) {
    const favicon = await fetchImage(
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`,
    );
    if (favicon) {
      avatarCache.set(address, { at: Date.now(), value: favicon.dataUrl });
      return favicon.dataUrl;
    }
  }

  avatarCache.set(address, { at: Date.now(), value: null });
  return null;
}

/**
 * Gmail strips nothing from HTML bodies, but remote images are blocked by the
 * renderer CSP and tracking pixels should not load in the DOM. Fetch them in
 * main and hand the renderer data URLs instead.
 */
async function inlineImages(html: string, token: string, message: GmailApiMessage): Promise<string> {
  if (!html) return html;
  let out = html;

  // Inline cid: images from message attachments.
  const inlines = new Map<string, string>();
  const attachmentParts = collectParts(message.payload).filter(
    (part) => part.body?.attachmentId && header(part.headers, "Content-ID"),
  );
  await Promise.allSettled(
    attachmentParts.slice(0, 12).map(async (part) => {
      const cid = header(part.headers, "Content-ID").replace(/[<>]/g, "").trim();
      if (!cid || !part.body?.attachmentId) return;
      try {
        const res = await gmail(
          `/users/me/messages/${encodeURIComponent(message.id)}/attachments/${encodeURIComponent(part.body.attachmentId)}`,
          token,
        );
        if (!res.ok) return;
        const payload = (await res.json()) as { data?: string };
        if (!payload.data) return;
        const type = part.mimeType ?? "image/png";
        if (!type.startsWith("image/")) return;
        const base64 = payload.data.replace(/-/g, "+").replace(/_/g, "/");
        inlines.set(cid, `data:${type};base64,${base64}`);
      } catch {
        // skip broken inline parts
      }
    }),
  );
  if (inlines.size) {
    out = out.replace(/cid:([^"'\s>)]+)/gi, (match, cid) => inlines.get(cid) ?? match);
  }

  // Fetch remote <img> sources (protocol-relative included), capped.
  const sources = new Set<string>();
  for (const match of out.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
    sources.add(match[1]);
    if (sources.size >= 10) break;
  }
  const dataUrls = new Map<string, string>();
  await Promise.allSettled(
    Array.from(sources).map(async (src) => {
      if (src.startsWith("data:") || src.startsWith("cid:")) return;
      const fetched = await fetchImage(src);
      if (fetched) dataUrls.set(src, fetched.dataUrl);
    }),
  );
  if (dataUrls.size) {
    out = out.replace(/<img\b[^>]*>/gi, (tag) =>
      tag.replace(
        /(\bsrc\s*=\s*)(["'])([^"']+)\2/gi,
        (match, prefix, quote, value) =>
          dataUrls.has(value) ? `${prefix}${quote}${dataUrls.get(value)}${quote}` : match,
      ),
    );
  }

  return out;
}

function toSummary(row: GmailApiMessage): GmailMessageSummary {
  const headers = row.payload?.headers;
  const from = header(headers, "From");
  const parsed = parseAddress(from);
  const date = header(headers, "Date");
  return {
    id: row.id,
    threadId: row.threadId,
    from: parsed.email,
    fromName: parsed.name || parsed.email,
    subject: header(headers, "Subject") || "(no subject)",
    snippet: row.snippet ?? "",
    date: Number.isFinite(Date.parse(date))
      ? new Date(date).toISOString()
      : row.internalDate
        ? new Date(Number(row.internalDate)).toISOString()
        : new Date(0).toISOString(),
    unread: row.labelIds?.includes("UNREAD") ?? false,
    avatarUrl: null,
  };
}

async function gmail(path: string, token: string, init: RequestInit = {}) {
  return fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(init.headers ?? {}),
    },
  });
}

async function describeError(status: number): Promise<string> {
  if (status === 401) return "Gmail access expired. Connect Gmail again.";
  if (status === 403)
    return "Gmail access was not granted. Reconnect Google and allow the Gmail permissions.";
  if (status === 429) return "Gmail rate limit reached. Try again in a minute.";
  return `Gmail returned ${status}. Try again in a moment.`;
}

async function loadAccount(token: string): Promise<GmailAccount | null> {
  if (account?.token === token) return account.value;
  try {
    const res = await fetch(USERINFO, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      email?: string;
      name?: string;
      picture?: string;
    };
    const value = {
      email: data.email ?? "",
      name: data.name ?? null,
      avatarUrl: data.picture ?? null,
    };
    account = { token, value };
    return value;
  } catch {
    return null;
  }
}

async function fetchInbox(token: string): Promise<GmailResult<GmailInbox>> {
  let listRes: Response;
  try {
    listRes = await gmail(
      "/users/me/messages?labelIds=INBOX&maxResults=20&includeSpamTrash=false",
      token,
    );
  } catch {
    return { ok: false, error: "Could not reach Gmail. Check the connection and try again." };
  }
  if (!listRes.ok) {
    if (listRes.status === 401) await clearProviderToken("google");
    return { ok: false, error: await describeError(listRes.status) };
  }

  const list = (await listRes.json()) as { messages?: { id: string }[] };
  const ids = (list.messages ?? []).slice(0, 20).map((item) => item.id);

  const rows = await Promise.allSettled(
    ids.map(async (id) => {
      const res = await gmail(
        `/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`,
        token,
      );
      if (!res.ok) return null;
      return toSummary((await res.json()) as GmailApiMessage);
    }),
  );

  const summaries = rows
    .flatMap((row) => (row.status === "fulfilled" && row.value ? [row.value] : []))
    .sort((a, b) => b.date.localeCompare(a.date));
  const messages = await Promise.all(
    summaries.map(async (message) => ({
      ...message,
      avatarUrl: await senderAvatar(message.from),
    })),
  );

  const profile = await loadAccount(token);
  const inbox: GmailInbox = {
    account: profile ?? { email: "", name: null, avatarUrl: null },
    messages,
  };
  cache = { token, at: Date.now(), value: inbox };
  return { ok: true, data: inbox };
}

export async function loadGmailInbox(force = false): Promise<GmailResult<GmailInbox>> {
  const token = await getGoogleToken();
  if (!token) {
    return {
      ok: false,
      error: "Connect a Google account with Gmail access to read and send mail from PairSpace.",
    };
  }
  if (!force && cache && cache.token === token && Date.now() - cache.at < CACHE_MS) {
    return { ok: true, data: cache.value };
  }
  if (inflight) return inflight;
  inflight = fetchInbox(token).finally(() => {
    inflight = null;
  });
  return inflight;
}

export async function loadGmailMessage(id: string): Promise<GmailResult<GmailMessage>> {
  const token = await getGoogleToken();
  if (!token) return { ok: false, error: "Connect Gmail first." };

  let res: Response;
  try {
    res = await gmail(`/users/me/messages/${encodeURIComponent(id)}?format=full`, token);
  } catch {
    return { ok: false, error: "Could not reach Gmail. Check the connection and try again." };
  }
  if (!res.ok) {
    if (res.status === 401) await clearProviderToken("google");
    return { ok: false, error: await describeError(res.status) };
  }

  const row = (await res.json()) as GmailApiMessage;
  const summary = toSummary(row);
  const text = findBody(row.payload, "text/plain");
  const html = findBody(row.payload, "text/html");
  const headers = row.payload?.headers;
  const avatarUrl = await senderAvatar(summary.from);
  const body = html ? await inlineImages(html, token, row) : text;

  return {
    ok: true,
    data: {
      ...summary,
      avatarUrl,
      to: header(headers, "To"),
      body,
      bodyType: html ? "html" : "text",
    },
  };
}

function encodeSubject(value: string) {
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7F]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

export async function sendGmail(input: {
  to: string;
  subject: string;
  body: string;
}): Promise<GmailResult<{ id: string }>> {
  const token = await getGoogleToken();
  if (!token) return { ok: false, error: "Connect Gmail first." };

  const to = input.to.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { ok: false, error: "Enter a valid recipient email address." };
  }
  const subject = input.subject.trim().slice(0, 200) || "(no subject)";
  if (!input.body.trim()) return { ok: false, error: "Write a message first." };

  const raw = [
    `To: ${to}`,
    `Subject: ${encodeSubject(subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: 8bit",
    "",
    input.body,
  ].join("\r\n");

  let res: Response;
  try {
    res = await gmail("/users/me/messages/send", token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw: Buffer.from(raw, "utf8").toString("base64url") }),
    });
  } catch {
    return { ok: false, error: "Could not reach Gmail. Check the connection and try again." };
  }
  if (!res.ok) {
    if (res.status === 401) await clearProviderToken("google");
    return { ok: false, error: await describeError(res.status) };
  }

  const data = (await res.json()) as { id?: string };
  cache = null;
  return { ok: true, data: { id: data.id ?? "" } };
}
