import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { AuthState } from "@pairspace/shared";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";
import { showChatToast } from "../components/ChatToast";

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
  unreadCount: number;
};

export type DirectMessage = {
  id: string;
  threadId: string;
  authorId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  /** Local delivery state for our own messages. */
  status?: "sending" | "sent" | "failed";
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
  unread: number;
  online: Set<string>;
  typingId: string | null;
  connected: boolean;
  setActiveId: (id: string) => void;
  connect: (handle: string) => Promise<{ ok: boolean; error?: string }>;
  send: (body: string) => Promise<{ ok: boolean; error?: string }>;
  retry: (messageId: string) => Promise<{ ok: boolean; error?: string }>;
  refresh: () => Promise<void>;
  markRead: () => Promise<void>;
  setTyping: (typing: boolean) => void;
};

const DEV_USER_ID = "00000000-0000-4000-8000-000000000000";
const PROFILE_COLUMNS = "id, display_name, avatar_url, handle, bio";

/** Client-generated id so an optimistic bubble and the realtime echo share one key. */
function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const value = (Math.random() * 16) | 0;
    return (char === "x" ? value : (value & 0x3) | 0x8).toString(16);
  });
}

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
    readAt: row.read_at ?? null,
    status: "sent",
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
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [typingId, setTypingId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const currentUserId = auth.status === "signed-in" ? auth.user.id : null;

  const notifyRef = useRef({ threads, me, activeId });
  notifyRef.current = { threads, me, activeId };
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingAt = useRef(0);
  const activeChannelRef = useRef<RealtimeChannel | null>(null);

  const loadThreads = useCallback(
    async (preferredId?: string) => {
      const client = await getSupabaseClient();
      if (!client || auth.status !== "signed-in") return;
      const uid = auth.user.id;

      const { data: profileRow } = await client
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("id", uid)
        .single();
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

      // Unread counts per thread.
      let counts = new Map<string, number>();
      if (otherIds.length) {
        const { data: unread } = await client
          .from("direct_messages")
          .select("thread_id, author_id")
          .in("thread_id", (rows ?? []).map((row: any) => row.id))
          .is("read_at", null);
        for (const row of unread ?? []) {
          if (row.author_id !== uid) {
            counts.set(row.thread_id, (counts.get(row.thread_id) ?? 0) + 1);
          }
        }
      }

      const mapped = (rows ?? [])
        .map((row: any) => {
          const otherId = row.user_a === uid ? row.user_b : row.user_a;
          const other = profiles.get(otherId);
          return other
            ? {
                id: row.id,
                other,
                lastMessageAt: row.last_message_at,
                unreadCount: counts.get(row.id) ?? 0,
              }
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
      setMe(null);
      setThreads([]);
      setMessages([]);
      setOnline(new Set());
      setTypingId(null);
      setConnected(false);
      return;
    }
    void loadThreads();
  }, [enabled, loadThreads]);

  // Presence channel (online dots) + global message subscription (notify + append).
  useEffect(() => {
    if (!enabled || auth.status !== "signed-in") return;
    let cancelled = false;
    let clientRef: SupabaseClient | null = null;
    let globalChannel: RealtimeChannel | null = null;
    let presenceChannel: RealtimeChannel | null = null;

    (async () => {
      const client = await getSupabaseClient();
      if (!client || cancelled) return;
      clientRef = client;
      const uid = auth.user.id;

      // Presence
      presenceChannel = client.channel("dm-presence", { config: { presence: { key: uid } } });
      presenceChannel
        .on("presence", { event: "sync" }, () => {
          const state = presenceChannel?.presenceState() ?? {};
          setOnline(new Set(Object.keys(state)));
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            presenceChannel?.track({ user_id: uid });
          }
        });

      // Global message subscription
      globalChannel = client.channel(`dm-global:${uid}:${crypto.randomUUID()}`);
      globalChannel
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "direct_messages" },
          (payload: any) => {
            // Deletes are not supported for direct messages.
            if (payload.eventType === "DELETE") return;
            const row = payload.new;
            if (!row) return;

            const message = toMessage(row);
            const meta = notifyRef.current;
            const thread = meta.threads.find((item) => item.id === message.threadId);

            // First message in a conversation we have not loaded yet: refresh
            // the rail so the new thread (and its unread count) shows up.
            if (!thread) {
              void loadThreads();
              return;
            }

            // Updates to a direct message are read receipts.
            if (payload.eventType === "UPDATE") {
              if (message.authorId !== uid) return;
              const readAt = message.readAt ?? new Date().toISOString();
              setMessages((current) =>
                current.map((item) =>
                  item.authorId === uid && !item.readAt ? { ...item, readAt } : item,
                ),
              );
              return;
            }

            if (payload.eventType !== "INSERT") return;

            const focused = !document.hidden && document.hasFocus();

            // Our own message: keep the optimistic bubble, mark it delivered.
            if (message.authorId === uid) {
              setMessages((current) =>
                current.map((item) => (item.id === message.id ? message : item)),
              );
              return;
            }

            setThreads((current) =>
              current
                .map((item) =>
                  item.id === message.threadId
                    ? {
                        ...item,
                        lastMessageAt: message.createdAt,
                        unreadCount: item.unreadCount + 1,
                      }
                    : item,
                )
                .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
            );

            if (message.threadId === meta.activeId) {
              setMessages((current) =>
                current.some((item) => item.id === message.id) ? current : [...current, message],
              );

              // Reading the conversation right now: clear the badge and tell
              // the sender their message was seen.
              if (focused) {
                void clientRef?.rpc("mark_thread_read", { p_thread_id: message.threadId });
                setThreads((current) =>
                  current.map((item) =>
                    item.id === message.threadId ? { ...item, unreadCount: 0 } : item,
                  ),
                );
                setMessages((current) =>
                  current.map((item) =>
                    item.authorId !== uid && !item.readAt
                      ? { ...item, readAt: new Date().toISOString() }
                      : item,
                  ),
                );
              }
            }

            const viewingThread =
              focused &&
              meta.activeId === message.threadId &&
              document.documentElement.dataset.chatView === "direct";
            if (!viewingThread) {
              void window.pairspace?.notify?.show({
                title: thread.other.name,
                body: message.body.slice(0, 200),
                kind: "dm",
                threadId: thread.id,
              });
              showChatToast({
                name: thread.other.name,
                text: message.body,
                avatarUrl: thread.other.avatarUrl,
                onOpen: () =>
                  window.dispatchEvent(
                    new CustomEvent("pairspace:open-dm", {
                      detail: { threadId: thread.id },
                    }),
                  ),
              });
            }
          },
        )
        .subscribe((status) => {
          setConnected(status === "SUBSCRIBED");
        });
    })();

    return () => {
      cancelled = true;
      if (globalChannel && clientRef) void clientRef.removeChannel(globalChannel);
      if (presenceChannel && clientRef) void clientRef.removeChannel(presenceChannel);
      setConnected(false);
    };
  }, [enabled, auth, loadThreads]);

  // Load the selected conversation history.
  useEffect(() => {
    if (!enabled || !activeId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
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
      else {
        const uid = auth.status === "signed-in" ? auth.user.id : null;
        setMessages((data ?? []).map(toMessage));
        if (uid) {
          void client.rpc("mark_thread_read", { p_thread_id: activeId });
          setMessages((current) =>
            current.map((message) =>
              message.authorId !== uid && !message.readAt
                ? { ...message, readAt: new Date().toISOString() }
                : message,
            ),
          );
          setThreads((current) =>
            current.map((thread) =>
              thread.id === activeId ? { ...thread, unreadCount: 0 } : thread,
            ),
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, activeId, refreshKey]);

  // Typing channel for the active thread.
  useEffect(() => {
    if (!enabled || !activeId) return;
    let cancelled = false;
    let channel: RealtimeChannel | null = null;
    (async () => {
      const client = await getSupabaseClient();
      if (!client || cancelled) return;
      channel = client.channel(`typing:${activeId}`);
      channel
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          const sender = payload?.user_id;
          if (sender && sender !== auth.user.id) {
            setTypingId(sender);
            if (typingTimer.current) clearTimeout(typingTimer.current);
            typingTimer.current = setTimeout(() => setTypingId(null), 3000);
          }
        })
        .subscribe();
      activeChannelRef.current = channel;
    })();
    return () => {
      cancelled = true;
      if (activeChannelRef.current) {
        void activeChannelRef.current.unsubscribe();
        activeChannelRef.current = null;
      }
      if (typingTimer.current) {
        clearTimeout(typingTimer.current);
        typingTimer.current = null;
      }
      setTypingId(null);
    };
  }, [enabled, activeId, currentUserId]);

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

  /** Insert one message and keep the optimistic bubble in sync with its state. */
  const deliver = useCallback(
    async (id: string, text: string) => {
      if (!activeId || auth.status !== "signed-in") {
        return { ok: false, error: "Pick a conversation first." };
      }
      const client = await getSupabaseClient();
      if (!client) return { ok: false, error: "Supabase is not configured." };

      const now = new Date().toISOString();
      setMessages((current) =>
        current.some((item) => item.id === id)
          ? current.map((item) => (item.id === id ? { ...item, status: "sending" } : item))
          : [
              ...current,
              {
                id,
                threadId: activeId,
                authorId: auth.user.id,
                body: text,
                createdAt: now,
                readAt: null,
                status: "sending",
              },
            ],
      );
      setThreads((current) =>
        current
          .map((thread) =>
            thread.id === activeId ? { ...thread, lastMessageAt: now } : thread,
          )
          .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
      );

      const { data, error: sendError } = await client
        .from("direct_messages")
        .insert({ id, thread_id: activeId, author_id: auth.user.id, body: text })
        .select()
        .single();

      if (sendError) {
        // Retrying a message that did land: the id already exists, so treat
        // the duplicate as a successful delivery.
        if (/duplicate key/i.test(sendError.message)) {
          setMessages((current) =>
            current.map((item) => (item.id === id ? { ...item, status: "sent" } : item)),
          );
          return { ok: true };
        }
        setMessages((current) =>
          current.map((item) => (item.id === id ? { ...item, status: "failed" } : item)),
        );
        return { ok: false, error: sendError.message };
      }

      const message = toMessage(data);
      setMessages((current) =>
        current.some((item) => item.id === message.id)
          ? current.map((item) => (item.id === message.id ? message : item))
          : [...current, message],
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

  const send = useCallback(
    async (body: string) => {
      if (!activeId || auth.status !== "signed-in") {
        return { ok: false, error: "Pick a conversation first." };
      }
      const text = body.trim();
      if (!text) return { ok: false, error: "Write a message first." };
      return deliver(newId(), text);
    },
    [activeId, auth, deliver],
  );

  const retry = useCallback(
    async (messageId: string) => {
      const message = messages.find((item) => item.id === messageId);
      if (!message || message.status !== "failed") {
        return { ok: false, error: "Nothing to retry." };
      }
      return deliver(message.id, message.body);
    },
    [messages, deliver],
  );

  const markRead = useCallback(async () => {
    if (!activeId || !enabled) return;
    const client = await getSupabaseClient();
    if (!client) return;
    await client.rpc("mark_thread_read", { p_thread_id: activeId });
    setMessages((current) =>
      current.map((message) =>
        message.authorId !== (auth.status === "signed-in" ? auth.user.id : null) &&
        !message.readAt
          ? { ...message, readAt: new Date().toISOString() }
          : message,
      ),
    );
    setThreads((current) =>
      current.map((thread) =>
        thread.id === activeId ? { ...thread, unreadCount: 0 } : thread,
      ),
    );
  }, [activeId, enabled, auth]);

  // Coming back to the app counts as reading the open conversation and is a
  // good moment to resync in case the realtime socket was reconnecting.
  useEffect(() => {
    if (!enabled || !activeId) return;
    const onFocus = () => {
      if (document.hidden || !document.hasFocus()) return;
      void markRead();
      void loadThreads(activeId);
      setRefreshKey((key) => key + 1);
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [enabled, activeId, markRead, loadThreads]);

  const setTyping = useCallback(
    (typing: boolean) => {
      if (!activeChannelRef.current || !enabled || auth.status !== "signed-in") return;
      if (typing) {
        // At most one typing ping every 1.5s while the person keeps typing.
        const now = Date.now();
        if (now - lastTypingAt.current < 1500) return;
        lastTypingAt.current = now;
        void activeChannelRef.current.send({
          type: "broadcast",
          event: "typing",
          payload: { user_id: auth.user.id },
        });
      }
    },
    [enabled, auth],
  );

  const active = threads.find((thread) => thread.id === activeId) ?? null;
  const unread = threads.reduce((sum, thread) => sum + thread.unreadCount, 0);

  return {
    enabled,
    loading,
    me,
    threads,
    activeId,
    active,
    messages,
    error,
    unread,
    online,
    typingId,
    connected,
    setActiveId: setActiveIdState,
    connect,
    send,
    retry,
    refresh: async () => {
      await loadThreads(activeId ?? undefined);
      await markRead();
    },
    markRead,
    setTyping,
  };
}
