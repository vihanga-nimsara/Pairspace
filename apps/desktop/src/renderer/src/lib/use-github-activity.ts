import { useCallback, useEffect, useState } from "react";
import type { AuthState, GithubActivity } from "@pairspace/shared";

export type GithubActivityState = {
  status: "idle" | "loading" | "ready" | "error";
  data: GithubActivity | null;
  error: string | null;
  enabled: boolean;
  refresh: () => Promise<void>;
};

export function useGithubActivity(auth: AuthState): GithubActivityState {
  // Ask main even for email sessions: a linked GitHub account may still hold a
  // persisted provider token from an earlier GitHub sign-in.
  const enabled =
    auth.status === "signed-in" &&
    auth.user.id !== "00000000-0000-4000-8000-000000000000" &&
    Boolean(window.pairspace?.github);
  const [status, setStatus] = useState<GithubActivityState["status"]>("idle");
  const [data, setData] = useState<GithubActivity | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (force: boolean) => {
      if (!enabled) return;
      setStatus((current) => (current === "ready" ? current : "loading"));
      setError(null);
      try {
        const result = await window.pairspace.github.activity(force);
        if (result.ok) {
          setData(result.data);
          setStatus("ready");
        } else {
          setStatus("error");
          setError(result.error);
        }
      } catch {
        setStatus("error");
        setError("Could not load GitHub activity.");
      }
    },
    [enabled],
  );

  useEffect(() => {
    if (enabled) {
      void load(false);
      const timer = setInterval(() => void load(false), 300_000);
      return () => clearInterval(timer);
    }
    setStatus("idle");
    setData(null);
    setError(null);
    return undefined;
  }, [enabled, load]);

  const refresh = useCallback(async () => {
    setStatus("loading");
    await load(true);
    setStatus((current) => (current === "loading" ? "ready" : current));
  }, [load]);

  return { status, data, error, enabled, refresh };
}
