import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { AuthState } from "@pairspace/shared";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";

export type DirectProfile = {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
  bio: string;
};

export type DirectThread = {
  id: string;
  other: DirectProfile;
  lastMessageAt: string;
};

export type DirectMessage = {
  id: string;
  threadId: string;
  authorId: string;
  body: string;
  createdAt: string;
};

export type DirectChatState = {
  enabled: boolean;
  loading: boolean;
  me: DirectProfile | null;
  threads: DirectThread[];
  activeId: string | null;
  active: DirectThread | null;
  messages: DirectMessage[];
  error: string | null;
  setActiveId: (id: string) => void;
  connect: (handle: string) => Promise<{ ok: boolean; error?: string }>;
  send: (body: string) => Promise<{ ok: boolean; error?: string }>;
  refresh: () => Promise<void>;
};

const DEV_USER_ID = "00000000-0000-4000-8000-000000000000";
const PROFILE_COLUMNS = "id, display_name, avatar_url, handle, bio";

function toProfile(row: any): DirectProfile {
  return {
    id: row.id,
    name: row.display_name ?? "Member",
    handle: row.handle ?? row.id.slice(0, 8),
    avatarUrl: row.avatar_url ?? null,
    bio: row.bio ?? "",
  };
}

function toMessage(row: any): DirectMessage {
  return {
    id: row.id,
    threadId: row.thread_id,
    authorId: row.author_id,
    body: row.body,
    createdAt: row.created_at,
  };
}

export function useDirectChat(auth: AuthState): DirectChatState {
  const enabled =
    isSupabaseConfigured() &&
    auth.status === "signed-in" &&
    auth.user.id !== DEV_USER_ID;

  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<DirectProfile | null>(null);
  const [threads, setThreads] = useState<DirectThread[]>([]);
  const [activeId, setActiveIdState] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const notifyRef = useRef({ threads, me, activeId });
  notifyRef.current = { threads, me, activeId };

  const loadThreads = useCallback(
    async (preferredId?: string) => {
      const client = await getSupabaseClient();
      if (!client || auth.status !== "signed-in") return;
      const uid = auth.user.id;

      const { data: profileRow, error: profileError } = await client
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("id", uid)
        .single();
      if (profileError) setError(profileError.message);
      if (profileRow) setMe(toProfile(profileRow));

      const { data: rows, error: threadError } = await client
        .from("direct_threads")
        .select("id, user_a, user_b, last_message_at")
        .or(`user_a.eq.${uid},user_b.eq.${uid}`)
        .order("last_message_at", { ascending: false });
      if (threadError) {
        setError(threadError.message);
        setLoading(false);
        return;
      }

      const otherIds = (rows ?? []).map((row: any) =>
        row.user_a === uid ? row.user_b : row.user_a,
      );
      let profiles = new Map<string, DirectProfile>();
      if (otherIds.length) {
        const { data: people } = await client
          .from("profiles")
          .select(PROFILE_COLUMNS)
          .in("id", otherIds);
        profiles = new Map((people ?? []).map((row: any) => [row.id, toProfile(row)]));
      }

      const mapped = (rows ?? [])
        .map((row: any) => {
          const otherId = row.user_a === uid ? row.user_b : row.user_a;
          const other = profiles.get(otherId);
          return other
            ? { id: row.id, other, lastMessageAt: row.last_message_at }
            : null;
        })
        .filter((item): item is DirectThread => Boolean(item));

      setThreads(mapped);
      setActiveIdState((current) => {
        if (preferredId) return preferredId;
        if (current && mapped.some((thread) => thread.id === current)) return current;
        return mapped[0]?.id ?? null;
      });
      setLoading(false);
    },
    [auth],
  );

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    void loadThreads();
  }, [enabled, loadThreads]);

  // Notification-only subscription across every thread. ChatPanel can be closed.
  useEffect(() => {
    if (!enabled || auth.status !== "signed-in") return;
    let cancelled = false;
    let clientRef: Awaited<ReturnType<typeof getSupabaseClient>> = null;
    let channel: RealtimeChannel | null = null;
    (async () => {
      const client = await getSupabaseClient();
      if (!client || cancelled) return;
      clientRef = client;
      channel = client
        .channel(`dm-notify:${auth.user.id}:${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "direct_messages" },
          (payload) => {
            const message = toMessage(payload.new);
            const meta = notifyRef.current;
            const thread = meta.threads.find((item) => item.id === message.threadId);
            if (!thread || message.authorId === meta.me?.id) return;
            if (document.hidden || !document.hasFocus()) {
              void window.pairspace?.notify?.show({
                title: thread.other.name,
                body: message.body.slice(0, 200),
                kind: "dm",
                threadId: thread.id,
              });
            }
          },
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (clientRef && channel) void clientRef.removeChannel(channel);
    };
  }, [enabled, auth]);

  // Load the selected conversation and subscribe to inserts.
  useEffect(() => {
    if (!enabled || !activeId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    let channel: RealtimeChannel | null = null;

    (async () => {
      const client = await getSupabaseClient();
      if (!client || cancelled) return;
      const { data, error: messageError } = await client
        .from("direct_messages")
        .select("*")
        .eq("thread_id", activeId)
        .order("created_at", { ascending: true });
      if (cancelled) return;
      if (messageError) setError(messageError.message);
      else setMessages((data ?? []).map(toMessage));

      channel = client
        .channel(`direct:${activeId}:${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "direct_messages",
            filter: `thread_id=eq.${activeId}`,
          },
          (payload) => {
            const message = toMessage(payload.new);
            setMessages((current) =>
              current.some((item) => item.id === message.id) ? current : [...current, message],
            );
            setThreads((current) =>
              current
                .map((thread) =>
                  thread.id === message.threadId
                    ? { ...thread, lastMessageAt: message.createdAt }
                    : thread,
                )
                .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
            );
          },
        )
        .subscribe();
      channelRef.current = channel;
    })();

    return () => {
      cancelled = true;
      if (channelRef.current) {
        void channelRef.current.unsubscribe();
        channelRef.current = null;
      }
    };
  }, [enabled, activeId]);

  const connect = useCallback(
    async (handle: string) => {
      const client = await getSupabaseClient();
      if (!client) return { ok: false, error: "Supabase is not configured." };
      const clean = handle.trim().replace(/^@+/, "").toLowerCase();
      if (!clean) return { ok: false, error: "Enter the ID someone shared with you." };
      const { data, error: rpcError } = await client.rpc("connect_by_handle", {
        p_handle: clean,
      });
      if (rpcError) {
        return {
          ok: false,
          error: /no user/i.test(rpcError.message)
            ? "No one has that ID. Check it and try again."
            : /own id/i.test(rpcError.message)
              ? "That is your own ID."
              : rpcError.message,
        };
      }
      await loadThreads(data as string);
      setActiveIdState(data as string);
      return { ok: true };
    },
    [loadThreads],
  );

  const send = useCallback(
    async (body: string) => {
      if (!activeId || auth.status !== "signed-in") {
        return { ok: false, error: "Pick a conversation first." };
      }
      const text = body.trim();
      if (!text) return { ok: false, error: "Write a message first." };
      const client = await getSupabaseClient();
      if (!client) return { ok: false, error: "Supabase is not configured." };
      const { data, error: sendError } = await client
        .from("direct_messages")
        .insert({ thread_id: activeId, author_id: auth.user.id, body: text })
        .select()
        .single();
      if (sendError) return { ok: false, error: sendError.message };
      const message = toMessage(data);
      setMessages((current) =>
        current.some((item) => item.id === message.id) ? current : [...current, message],
      );
      setThreads((current) =>
        current
          .map((thread) =>
            thread.id === message.threadId
              ? { ...thread, lastMessageAt: message.createdAt }
              : thread,
          )
          .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
      );
      return { ok: true };
    },
    [activeId, auth],
  );

  const active = threads.find((thread) => thread.id === activeId) ?? null;

  return {
    enabled,
    loading,
    me,
    threads,
    activeId,
    active,
    messages,
    error,
    setActiveId: setActiveIdState,
    connect,
    send,
    refresh: async () => {
      await loadThreads(activeId ?? undefined);
    },
  };
}
