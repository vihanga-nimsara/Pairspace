import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
let token: string | null = null;
let initPromise: Promise<SupabaseClient | null> | null = null;

export function isSupabaseConfigured() {
  const cfg = window.pairspace?.supabase;
  if (!cfg?.url || !cfg?.anonKey) return false;
  if (cfg.url.includes("placeholder") || cfg.anonKey.includes("placeholder")) return false;
  return true;
}

export async function getSupabaseClient() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const cfg = window.pairspace?.supabase;
    if (!cfg?.url || !cfg?.anonKey) return null;
    client = createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: authFetch },
    });
    try {
      token = await window.pairspace.auth.getAccessToken();
    } catch {
      token = null;
    }
    try {
      window.pairspace.auth.onTokenChange((next) => {
        token = next;
      });
    } catch {
      // no bridge (browser preview); token stays null
    }
    return client;
  })();
  return initPromise;
}

async function authFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...init, headers });
}

export function getSupabaseAccessToken() {
  return token;
}
