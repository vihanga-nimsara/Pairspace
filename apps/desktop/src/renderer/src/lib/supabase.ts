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

    // Read the token before constructing the client: Realtime authenticates on
    // its first connect, and an empty token makes RLS filter every row.
    try {
      token = await window.pairspace.auth.getAccessToken();
    } catch {
      token = null;
    }

    client = createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      // Used by REST, Storage and Realtime. Realtime calls it on connect and
      // on every heartbeat, so a refreshed token keeps the socket authorized.
      accessToken: async () => token,
    });

    if (token) {
      void client.realtime.setAuth(token);
    }

    try {
      window.pairspace.auth.onTokenChange((next) => {
        token = next;
        // Apply a refreshed/removed token immediately instead of waiting for
        // the next Realtime heartbeat.
        if (client) void client.realtime.setAuth(next);
      });
    } catch {
      // no bridge (browser preview); token stays null
    }
    return client;
  })();
  return initPromise;
}

export function getSupabaseAccessToken() {
  return token;
}
