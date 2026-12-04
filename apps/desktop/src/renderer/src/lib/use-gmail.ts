import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthState, GmailInbox, GmailMessage } from "@pairspace/shared";

export type GmailState = {
  status: "idle" | "loading" | "ready" | "error";
  data: GmailInbox | null;
  error: string | null;
  enabled: boolean;
  refresh: (force?: boolean) => Promise<void>;
  open: (id: string) => Promise<GmailMessage | null>;
  send: (input: { to: string; subject: string; body: string }) => Promise<{ ok: boolean; error?: string }>;
  connect: () => Promise<void>;
};

const POLL_MS = 120_000;

export function useGmail(auth: AuthState): GmailState {
  const enabled =
    auth.status === "signed-in" &&
    auth.user.id !== "00000000-0000-4000-8000-000000000000" &&
    Boolean(window.pairspace?.gmail);

  const [status, setStatus] = useState<GmailState["status"]>("idle");
  const [data, setData] = useState<GmailInbox | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(
    async (force: boolean) => {
      if (!enabled) return;
      setError(null);
      setStatus((current) => (current === "ready" ? current : "loading"));
      try {
        const result = await window.pairspace.gmail.inbox(force);
        if (result.ok) {
          setData(result.data);
          setStatus("ready");
        } else {
          setStatus("error");
          setError(result.error);
        }
      } catch {
        setStatus("error");
        setError("Could not read Gmail.");
      }
    },
    [enabled],
  );

  useEffect(() => {
    if (!enabled) {
      setStatus("idle");
      setData(null);
      setError(null);
      return;
    }
    void load(false);
    timer.current = setInterval(() => void load(false), POLL_MS);
    return () => {
      if (timer.current) clearInterval(timer.current);
      timer.current = null;
    };
  }, [enabled, load]);

  const refresh = useCallback(
    async (force = true) => {
      await load(force);
    },
    [load],
  );

  const open = useCallback(async (id: string) => {
    try {
      const result = await window.pairspace.gmail.message(id);
      return result.ok ? result.data : null;
    } catch {
      return null;
    }
  }, []);

  const send = useCallback(
    async (input: { to: string; subject: string; body: string }) => {
      try {
        const result = await window.pairspace.gmail.send(input);
        if (result.ok) {
          await load(true);
          return { ok: true };
        }
        return { ok: false, error: result.error };
      } catch {
        return { ok: false, error: "Could not send the message." };
      }
    },
    [load],
  );

  const connect = useCallback(async () => {
    setError(null);
    try {
      const result = await window.pairspace.auth.connectGoogle();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Same account, but the provider token is new: pull the inbox right away.
      await load(true);
    } catch {
      setError("Could not open Google sign-in.");
    }
  }, [load]);

  return { status, data, error, enabled, refresh, open, send, connect };
}
