import { useCallback, useEffect, useRef, useState } from "react";
import type {
  PaddockInput,
  PaddockPost,
  PaddockResult,
  PaddockRole,
  PaddockStatus,
  PaddockTeamMember,
  PaddockWebPost,
} from "@pairspace/shared";

type Paddock = NonNullable<Window["pairspace"]>["paddock"];

function bridge(): Paddock | null {
  return window.pairspace?.paddock ?? null;
}

/** State for the F1 Paddock blog studio, kept in the main process. */
export function usePaddock() {
  const [status, setStatus] = useState<PaddockStatus | null>(null);
  const [posts, setPosts] = useState<PaddockPost[]>([]);
  const [webPosts, setWebPosts] = useState<PaddockWebPost[]>([]);
  const [webLoading, setWebLoading] = useState(false);
  const [team, setTeam] = useState<PaddockTeamMember[]>([]);
  const [teamLoading, setTeamLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const api = bridge();
    if (!api) return;
    void api.status().then(setStatus);
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, []);

  const flash = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4200);
  }, []);

  const handleFailure = useCallback((result: PaddockResult<unknown>) => {
    if (result.ok) return false;
    setError(result.error);
    if (/expired|sign in/i.test(result.error)) {
      setStatus((current) => (current ? { ...current, signedIn: false } : current));
    }
    return true;
  }, []);

  const refresh = useCallback(async () => {
    const api = bridge();
    if (!api) return;
    setLoading(true);
    setError(null);
    const result = await api.list();
    setLoading(false);
    if (handleFailure(result)) return;
    if (result.ok) setPosts(result.data);
  }, [handleFailure]);

  useEffect(() => {
    if (status?.signedIn) void refresh();
  }, [status?.signedIn, refresh]);

  const loadWeb = useCallback(async () => {
    const api = bridge();
    if (!api) return;
    setWebLoading(true);
    try {
      const result = await api.webPosts();
      if (result.ok) setWebPosts(result.data);
    } finally {
      setWebLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWeb();
  }, [loadWeb]);

  const signIn = useCallback(async (email: string, password: string) => {
    const api = bridge();
    if (!api) return false;
    setError(null);
    const result = await api.signIn(email, password);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setStatus(result.data);
    return true;
  }, []);

  const signOut = useCallback(async () => {
    const api = bridge();
    if (!api) return;
    await api.signOut();
    setPosts([]);
    setStatus((current) => (current ? { ...current, signedIn: false } : current));
  }, []);

  const save = useCallback(
    async (input: PaddockInput) => {
      const api = bridge();
      if (!api) return null;
      setError(null);
      const result = await api.save(input);
      if (handleFailure(result)) return null;
      if (!result.ok) return null;

      const saved = result.data;
      setPosts((current) => {
        const rest = current.filter((post) => post.id !== saved.id);
        return [saved, ...rest].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
      });
      flash(saved.published ? "Published to the site." : saved.submitted_at ? "Submitted for review." : "Draft saved.");
      return saved;
    },
    [flash, handleFailure],
  );

  const remove = useCallback(
    async (id: string) => {
      const api = bridge();
      if (!api) return false;
      setError(null);
      const result = await api.remove(id);
      if (handleFailure(result)) return false;
      setPosts((current) => current.filter((post) => post.id !== id));
      flash("Post deleted.");
      return true;
    },
    [flash, handleFailure],
  );

  const upload = useCallback(
    async (file: File) => {
      const api = bridge();
      if (!api) return null;
      setError(null);
      const result = await api.upload({
        name: file.name,
        type: file.type,
        bytes: await file.arrayBuffer(),
      });
      if (handleFailure(result)) return null;
      if (!result.ok) return null;
      flash("Cover uploaded.");
      return result.data.url;
    },
    [flash, handleFailure],
  );

  const loadTeam = useCallback(async () => {
    const api = bridge();
    if (!api) return;
    setTeamLoading(true);
    const result = await api.team();
    setTeamLoading(false);
    if (handleFailure(result)) return;
    if (result.ok) setTeam(result.data);
  }, [handleFailure]);

  const setRole = useCallback(
    async (email: string, role: PaddockRole | "none") => {
      const api = bridge();
      if (!api) return false;
      setError(null);
      const result = await api.setRole(email, role);
      if (handleFailure(result)) return false;
      if (!result.ok) return false;
      const member = result.data;
      setTeam((current) => {
        const rest = current.filter((item) => item.id !== member.id);
        return member.role === "none" ? rest : [...rest, member];
      });
      flash(
        role === "none"
          ? "Blog access removed."
          : role === "admin"
            ? "Admin access granted."
            : "Editor access granted.",
      );
      return true;
    },
    [flash, handleFailure],
  );

  return {
    status,
    posts,
    webPosts,
    webLoading,
    loadWeb,
    loading,
    error,
    notice,
    refresh,
    signIn,
    signOut,
    save,
    remove,
    upload,
    team,
    teamLoading,
    loadTeam,
    setRole,
  };
}
