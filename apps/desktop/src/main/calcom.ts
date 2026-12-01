import { app, safeStorage } from "electron";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type {
  CalAccount,
  CalBooking,
  CalEventType,
  CalResult,
  CalState,
} from "@pairspace/shared";

/* -----------------------------------------------------------------------------
   Cal.com API v2
   The API key lives in main, encrypted with safeStorage. The renderer only sees
   the account, event types and upcoming bookings.
----------------------------------------------------------------------------- */

const BASE = "https://api.cal.com/v2";
const KEY_FILE = "calcom.key";
const CACHE_MS = 2 * 60 * 1000;

let cachedKey: string | null = null;
let accountCache: CalAccount | null = null;
let eventCache: { at: number; value: CalEventType[] } | null = null;
let bookingCache: { at: number; value: CalBooking[] } | null = null;

function keyPath() {
  return join(app.getPath("userData"), KEY_FILE);
}

function readKey(): string | null {
  if (cachedKey) return cachedKey;
  try {
    const file = keyPath();
    if (!existsSync(file)) return null;
    const payload = readFileSync(file);
    const text = safeStorage.isEncryptionAvailable()
      ? safeStorage.decryptString(payload)
      : payload.toString("utf8");
    cachedKey = text.trim() || null;
    return cachedKey;
  } catch {
    return null;
  }
}

function writeKey(key: string) {
  const payload = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(key)
    : Buffer.from(key, "utf8");
  writeFileSync(keyPath(), payload);
  cachedKey = key;
  accountCache = null;
  eventCache = null;
  bookingCache = null;
}

function clearKey() {
  try {
    rmSync(keyPath(), { force: true });
  } catch {
    // nothing to remove
  }
  cachedKey = null;
  accountCache = null;
  eventCache = null;
  bookingCache = null;
}

async function calRequest(
  path: string,
  version: string | null,
  init: RequestInit = {},
): Promise<Response> {
  const key = readKey();
  if (!key) throw new Error("not connected");
  const perform = (apiVersion: string | null) =>
    fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(apiVersion ? { "cal-api-version": apiVersion } : {}),
        ...(init.headers ?? {}),
      },
    });

  let res = await perform(version);
  // Version headers move between Cal.com releases; retry without one on a 400.
  if (res.status === 400 && version) res = await perform(null);
  return res;
}

function authError(status: number) {
  if (status === 401) return "Cal.com API key is invalid or revoked.";
  if (status === 403) return "That Cal.com API key does not have permission.";
  if (status === 404) return "Cal.com did not find that resource.";
  if (status === 429) return "Cal.com rate limit reached. Try again in a minute.";
  return `Cal.com returned ${status}.`;
}

function normalizeAccount(raw: any): CalAccount {
  return {
    username: raw?.username ?? "",
    name: raw?.name ?? null,
    email: raw?.email ?? null,
    avatarUrl: raw?.avatarUrl ?? raw?.avatar ?? null,
    timeZone: raw?.timeZone ?? raw?.timezone ?? null,
  };
}

function normalizeEventTypes(raw: any, username: string): CalEventType[] {
  const data = raw?.data;
  const rows: any[] = Array.isArray(data)
    ? data
    : Array.isArray(data?.eventTypeGroups)
      ? data.eventTypeGroups.flatMap((group: any) => group.eventTypes ?? [])
      : Array.isArray(data?.eventTypes)
        ? data.eventTypes
        : [];
  return rows
    .map((row) => {
      const slug = String(row.slug ?? row.slug ?? row.id ?? "");
      const owner =
        row.users?.[0]?.username ??
        row.team?.slug ??
        username ??
        "";
      return {
        id: Number(row.id),
        title: String(row.title ?? "Event"),
        slug,
        length: Number(row.length ?? row.lengthInMinutes ?? 30),
        description: row.description ? String(row.description) : null,
        url:
          row.bookingUrl ??
          row.link ??
          (owner && slug ? `https://cal.com/${owner}/${slug}` : "https://cal.com"),
      };
    })
    .filter((row) => Number.isFinite(row.id) && row.title);
}

function normalizeBookings(raw: any): CalBooking[] {
  const data = raw?.data;
  const rows: any[] = Array.isArray(data)
    ? data
    : Array.isArray(data?.bookings)
      ? data.bookings
      : Array.isArray(raw?.bookings)
        ? raw.bookings
        : [];
  return rows
    .map((row) => ({
      uid: String(row.uid ?? row.id ?? ""),
      title: String(row.title ?? row.eventType?.title ?? "Cal.com booking"),
      start: String(row.start ?? row.startTime ?? ""),
      end: String(row.end ?? row.endTime ?? ""),
      status: String(row.status ?? "accepted"),
      attendees: (row.attendees ?? []).map((person: any) => ({
        name: String(person.name ?? person.email ?? "Guest"),
        email: String(person.email ?? ""),
      })),
      meetingUrl:
        row.meetingUrl ??
        row.location?.joinUrl ??
        row.location?.url ??
        row.metadata?.videoCallUrl ??
        null,
    }))
    .filter((row) => row.uid && row.start);
}

export async function getCalState(): Promise<CalState> {
  const key = readKey();
  if (!key) return { connected: false, account: null };
  if (accountCache) return { connected: true, account: accountCache };
  try {
    const res = await calRequest("/me", "2024-08-13");
    if (!res.ok) return { connected: false, account: null };
    const payload = (await res.json()) as any;
    accountCache = normalizeAccount(payload?.data ?? payload);
    return { connected: true, account: accountCache };
  } catch {
    return { connected: false, account: null };
  }
}

export async function connectCal(apiKey: string): Promise<CalResult<CalAccount>> {
  const key = apiKey.trim();
  if (!key) return { ok: false, error: "Paste your Cal.com API key." };
  const previous = readKey();
  cachedKey = key;
  try {
    const res = await calRequest("/me", "2024-08-13");
    if (!res.ok) {
      cachedKey = previous;
      return { ok: false, error: authError(res.status) };
    }
    const payload = (await res.json()) as any;
    const account = normalizeAccount(payload?.data ?? payload);
    writeKey(key);
    accountCache = account;
    return { ok: true, data: account };
  } catch {
    cachedKey = previous;
    return { ok: false, error: "Could not reach Cal.com. Check the connection and try again." };
  }
}

export async function disconnectCal(): Promise<void> {
  clearKey();
}

export async function loadCalEventTypes(): Promise<CalResult<CalEventType[]>> {
  const key = readKey();
  if (!key) return { ok: false, error: "Connect Cal.com first." };
  if (eventCache && Date.now() - eventCache.at < CACHE_MS) {
    return { ok: true, data: eventCache.value };
  }
  const me = accountCache ?? (await getCalState()).account;
  try {
    const res = await calRequest("/event-types", "2024-06-14");
    if (!res.ok) return { ok: false, error: authError(res.status) };
    const payload = (await res.json()) as any;
    const value = normalizeEventTypes(payload, me?.username ?? "");
    eventCache = { at: Date.now(), value };
    return { ok: true, data: value };
  } catch {
    return { ok: false, error: "Could not reach Cal.com." };
  }
}

export async function loadCalBookings(): Promise<CalResult<CalBooking[]>> {
  const key = readKey();
  if (!key) return { ok: false, error: "Connect Cal.com first." };
  if (bookingCache && Date.now() - bookingCache.at < CACHE_MS) {
    return { ok: true, data: bookingCache.value };
  }
  try {
    const res = await calRequest("/bookings?status=upcoming&take=20", "2024-08-13");
    if (!res.ok) return { ok: false, error: authError(res.status) };
    const payload = (await res.json()) as any;
    const value = normalizeBookings(payload).sort((a, b) => a.start.localeCompare(b.start));
    bookingCache = { at: Date.now(), value };
    return { ok: true, data: value };
  } catch {
    return { ok: false, error: "Could not reach Cal.com." };
  }
}
