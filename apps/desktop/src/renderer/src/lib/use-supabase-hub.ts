import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { projectHue } from "./project-avatar";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import {
  FILES,
  FILE_COMMENTS,
  INVITE_HOST,
  MEETINGS,
  MESSAGES,
  MILESTONES,
  REPO_COMMITS,
  TASKS,
  WORKSPACES,
  calculateContributions,
  timeNow,
  type ColumnId,
  type FileComment,
  type FileItem,
  type Meeting,
  type Message,
  type Task,
  type Workspace,
} from "./hub";
import { isSupabaseConfigured, getSupabaseClient, getSupabaseAccessToken } from "./supabase";
import { useDemoHub } from "./use-hub";
import type { AuthState } from "@pairspace/shared";
import type { Hub } from "./use-hub";

// Re-export so App can import either.
export { useDemoHub } from "./use-hub";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** UUIDs for every row we insert; Postgres rejects `t1730...` style ids. */
function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const value = (Math.random() * 16) | 0;
    return (char === "x" ? value : (value & 0x3) | 0x8).toString(16);
  });
}

function uuidOrNull(value: string | null | undefined) {
  return value && UUID_RE.test(value) ? value : null;
}

function storageSafeName(name: string) {
  return name.replace(/[^\w.\-() ]+/g, "_").slice(0, 120) || "file";
}

function relativeTime(iso: string) {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diff = Math.max(0, now - then);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function toMember(row: any): any {
  const name = row.profiles?.display_name ?? "Member";
  return {
    id: row.user_id,
    name,
    initials: name
      .split(/\s+/)
      .slice(0, 2)
      .map((p: string) => p[0]?.toUpperCase() ?? "")
      .join(""),
    hue: projectHue(name),
    role: row.role === "owner" ? "Lead" : row.role === "admin" ? "Admin" : "Member",
    online: false,
    avatarUrl: row.profiles?.avatar_url ?? null,
    handle: row.profiles?.handle ?? null,
    bio: row.profiles?.bio ?? null,
  };
}

export function useSupabaseHub(auth: AuthState): Hub {
  const demo = useDemoHub();
  const isRemote =
    isSupabaseConfigured() &&
    auth.status === "signed-in" &&
    auth.user?.id !== "00000000-0000-4000-8000-000000000000";

  // Remote state
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [fileComments, setFileComments] = useState<FileComment[]>([]);
  const [ready, setReady] = useState(false);
  const [unread, setUnread] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef<string | null>(null);
  activeRef.current = activeId;

  const scheduleReload = useCallback(() => {
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(() => {
      reloadTimer.current = null;
      setReloadKey((key) => key + 1);
    }, 350);
  }, []);

  useEffect(
    () => () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
    },
    [],
  );

  const workspace = useMemo(
    () => workspaces.find((w) => w.id === activeId) ?? workspaces[0] ?? demo.workspace,
    [workspaces, activeId, demo.workspace],
  );

  // Load workspaces
  useEffect(() => {
    if (!isRemote) return;
    let cancelled = false;
    (async () => {
      const client = await getSupabaseClient();
      if (!client || cancelled) return;
      const { data, error } = await client
        .from("workspaces")
        .select("*, workspace_members(user_id, role, profiles(display_name, avatar_url, handle, bio)), github_repos(owner, name, branch, html_url, last_synced_at)")
        .eq("archived", false)
        .order("created_at", { ascending: true });
      if (cancelled) return;
      if (error) {
        console.warn("[hub] workspace load failed", error.message);
        setReady(true);
        return;
      }
      if (!data || data.length === 0) {
        // Create a first project via RPC
        const { data: newId, error: rpcError } = await client.rpc("create_workspace", {
          p_name: "My first project",
          p_subject: "No subject yet",
          p_deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        });
        if (rpcError) console.warn("[hub] create_workspace failed", rpcError.message);
        if (newId) {
          const { data: again } = await client
            .from("workspaces")
            .select("*, workspace_members(user_id, role, profiles(display_name, avatar_url, handle, bio)), github_repos(owner, name, branch, html_url, last_synced_at)")
            .eq("archived", false)
            .order("created_at", { ascending: true });
          if (again && !cancelled) {
            setWorkspaces(again.map(mapWorkspace));
            setActiveId(again[0].id);
          }
        }
        setReady(true);
        return;
      }
      const mapped = data.map(mapWorkspace);
      setWorkspaces(mapped);
      setActiveId(mapped[0]?.id ?? null);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [isRemote]);

  // Keep the public profile photo in sync with the provider avatar so every
  // member card, chat bubble and comment shows the real picture.
  useEffect(() => {
    if (!isRemote || auth.status !== "signed-in" || !auth.user.avatarUrl) return;
    const providerAvatar = auth.user.avatarUrl;
    const uid = auth.user.id;
    let cancelled = false;
    (async () => {
      const client = await getSupabaseClient();
      if (!client || cancelled) return;
      const { data } = await client
        .from("profiles")
        .select("avatar_url")
        .eq("id", uid)
        .single();
      if (!data || data.avatar_url || cancelled) return;
      await client.from("profiles").update({ avatar_url: providerAvatar }).eq("id", uid);
      if (cancelled) return;
      setWorkspaces((current) =>
        current.map((workspace) => ({
          ...workspace,
          members: workspace.members.map((member) =>
            member.id === uid && !member.avatarUrl
              ? { ...member, avatarUrl: providerAvatar }
              : member,
          ),
        })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [isRemote, auth]);

  // Load tasks/files/messages/meetings for active workspace
  useEffect(() => {
    if (!isRemote || !activeId) return;
    let cancelled = false;
    (async () => {
      const client = await getSupabaseClient();
      if (!client || cancelled) return;

      const [tasksRes, filesRes, msgsRes, meetingsRes] = await Promise.all([
        client.from("tasks").select("*, task_checklist_items(*)").eq("workspace_id", activeId),
        client.from("files").select("*, file_versions(*), file_comments(*)").eq("workspace_id", activeId),
        client.from("messages").select("*").eq("workspace_id", activeId).order("created_at", { ascending: true }),
        client.from("meetings").select("*, meeting_attendees(*), meeting_actions(*)").eq("workspace_id", activeId),
      ]);
      if (cancelled) return;

      // Tasks
      const taskRows = (tasksRes.data ?? []).map((t: any) => ({
        id: t.id,
        workspaceId: t.workspace_id,
        title: t.title,
        description: t.description ?? "",
        column: t.status,
        assignee: t.assignee_id ?? "",
        due: t.due_date ?? "",
        priority: t.priority,
        size: t.size,
        checklist: (t.task_checklist_items ?? [])
          .sort((a: any, b: any) => a.position - b.position)
          .map((c: any) => ({ id: c.id, text: c.text, done: c.done })),
      }));
      setTasks(taskRows);

      // Files
      const fileRows = (filesRes.data ?? []).map((f: any) => ({
        id: f.id,
        workspaceId: f.workspace_id,
        name: f.name,
        kind: f.kind,
        folder: "Research",
        owner: f.owner_id ?? "",
        updated: relativeTime(f.updated_at ?? f.created_at),
        size: f.storage_path ? "File" : "Link",
        comments: (f.file_comments ?? []).length,
        externalUrl: f.external_url ?? null,
        versions: (f.file_versions ?? [])
          .sort((a: any, b: any) => b.version - a.version)
          .map((v: any) => ({
            id: v.id,
            label: `v${v.version}`,
            author: v.author_id ?? "",
            when: relativeTime(v.created_at),
            note: v.note ?? "",
          })),
      }));
      setFiles(fileRows);
      setFileComments(
        (filesRes.data ?? []).flatMap((f: any) =>
          (f.file_comments ?? []).map((c: any) => ({
            id: c.id,
            fileId: f.id,
            author: c.author_id ?? "",
            when: relativeTime(c.created_at),
            text: c.body,
          })),
        ),
      );

      // Messages
      const msgRows = (msgsRes.data ?? []).map((m: any) => ({
        id: m.id,
        workspaceId: m.workspace_id,
        authorId: m.author_id ?? "",
        at: new Date(m.created_at).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" }),
        text: m.body,
        system: m.system,
      }));
      setMessages(msgRows);

      // Meetings
      const meetingRows = (meetingsRes.data ?? []).map((m: any) => ({
        id: m.id,
        workspaceId: m.workspace_id,
        title: m.title,
        when: m.starts_at,
        duration: m.duration_minutes,
        attendees: (m.meeting_attendees ?? []).map((a: any) => a.user_id),
        notes: m.notes ?? "",
        actionItems: (m.meeting_actions ?? [])
          .sort((a: any, b: any) => a.position - b.position)
          .map((a: any) => ({ id: a.id, text: a.text, done: a.done, taskId: a.task_id })),
      }));
      setMeetings(meetingRows);
    })();
    return () => {
      cancelled = true;
    };
  }, [isRemote, activeId, reloadKey]);

  // Safety net: refresh once when the window regains focus in case the realtime
  // socket was asleep or reconnecting.
  useEffect(() => {
    if (!isRemote) return;
    const onFocus = () => {
      if (!document.hidden) scheduleReload();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [isRemote, scheduleReload]);

  // Realtime subscriptions
  useEffect(() => {
    if (!isRemote || !activeId) return;
    let cancelled = false;
    let clientRef: SupabaseClient | null = null;
    let channel: RealtimeChannel | null = null;
    (async () => {
      const client = await getSupabaseClient();
      if (!client || cancelled) return;
      clientRef = client;
      // A unique topic per run: reusing a subscribed channel makes realtime throw.
      channel = client
        .channel(`workspace:${activeId}:${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `workspace_id=eq.${activeId}` }, (payload: any) => {
          const row = payload?.new;
          if (payload?.eventType === "INSERT" && row) {
            const mapped = {
              id: row.id,
              workspaceId: row.workspace_id,
              authorId: row.author_id ?? "",
              at: new Date(row.created_at).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" }),
              text: row.body,
              system: row.system,
            };
            setMessages((current) =>
              current.some((message) => message.id === mapped.id) ? current : [...current, mapped],
            );
            const me = auth.status === "signed-in" ? auth.user.id : "";
            if (mapped.authorId && mapped.authorId !== me) {
              setUnread((count) => count + 1);
            }
            return;
          }
          // edits/deletes: refetch to stay correct
          client.from("messages").select("*").eq("workspace_id", activeId).order("created_at", { ascending: true }).then(({ data }) => {
            if (data && !cancelled) {
              setMessages(data.map((m: any) => ({
                id: m.id, workspaceId: m.workspace_id, authorId: m.author_id ?? "",
                at: new Date(m.created_at).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" }),
                text: m.body, system: m.system,
              })));
            }
          });
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `workspace_id=eq.${activeId}` }, () => {
          client.from("tasks").select("*, task_checklist_items(*)").eq("workspace_id", activeId).then(({ data }) => {
            if (data && !cancelled) {
              setTasks(data.map((t: any) => ({
                id: t.id, workspaceId: t.workspace_id, title: t.title, description: t.description ?? "", column: t.status,
                assignee: t.assignee_id ?? "", due: t.due_date ?? "", priority: t.priority, size: t.size,
                checklist: (t.task_checklist_items ?? []).sort((a: any, b: any) => a.position - b.position).map((c: any) => ({ id: c.id, text: c.text, done: c.done })),
              })));
            }
          });
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "files", filter: `workspace_id=eq.${activeId}` }, scheduleReload)
        .on("postgres_changes", { event: "*", schema: "public", table: "file_versions" }, scheduleReload)
        .on("postgres_changes", { event: "*", schema: "public", table: "file_comments" }, scheduleReload)
        .on("postgres_changes", { event: "*", schema: "public", table: "meetings", filter: `workspace_id=eq.${activeId}` }, scheduleReload)
        .on("postgres_changes", { event: "*", schema: "public", table: "meeting_actions" }, scheduleReload)
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (clientRef && channel) clientRef.removeChannel(channel);
    };
  }, [isRemote, activeId, scheduleReload, auth]);

  // Mutations
  const openWorkspace = useCallback((id: string) => {
    setActiveId(id);
  }, []);

  const moveTask = useCallback(async (taskId: string, column: ColumnId) => {
    setTasks((cur) => cur.map((t) => (t.id === taskId ? { ...t, column } : t)));
    const client = await getSupabaseClient();
    if (!client) return;
    await client.from("tasks").update({ status: column }).eq("id", taskId);
  }, []);

  const addTask = useCallback(async (input: { title: string; description?: string; column: ColumnId; assignee: string; due: string; priority: Task["priority"]; size: Task["size"] }) => {
    const id = newId();
    const me = auth.status === "signed-in" ? auth.user.id : null;
    const assignee = uuidOrNull(input.assignee);
    const description = input.description?.trim() ?? "";
    const newTask: Task = {
      id, workspaceId: activeId ?? "", title: input.title, description, column: input.column,
      assignee: assignee ?? "", due: input.due, priority: input.priority, size: input.size, checklist: [],
    };
    setTasks((cur) => [...cur, newTask]);
    const client = await getSupabaseClient();
    if (!client || !activeId) return;
    const { error } = await client.from("tasks").insert({
      id, workspace_id: activeId, title: input.title, description, status: input.column,
      assignee_id: assignee, due_date: input.due || null,
      priority: input.priority, size: input.size, created_by: me,
    });
    if (error) console.warn("[hub] addTask failed", error.message);
  }, [activeId, auth]);

  const toggleChecklist = useCallback(async (taskId: string, itemId: string) => {
    setTasks((cur) => cur.map((t) => t.id === taskId ? { ...t, checklist: t.checklist.map((c) => c.id === itemId ? { ...c, done: !c.done } : c) } : t));
    const client = await getSupabaseClient();
    if (!client) return;
    const task = tasks.find((t) => t.id === taskId);
    const item = task?.checklist.find((c) => c.id === itemId);
    if (item) await client.from("task_checklist_items").update({ done: !item.done }).eq("id", itemId);
  }, [tasks]);

  const sendMessage = useCallback(async (text: string) => {
    const id = newId();
    const me = auth.status === "signed-in" ? auth.user.id : null;
    const msg: Message = { id, workspaceId: activeId ?? "", authorId: me ?? "", at: timeNow(), text };
    setMessages((cur) => [...cur, msg]);
    const client = await getSupabaseClient();
    if (!client || !activeId) {
      setMessages((cur) => cur.filter((message) => message.id !== id));
      return { ok: false, error: "Supabase is not configured." };
    }
    const { error } = await client.from("messages").insert({ id, workspace_id: activeId, author_id: me, body: text, system: false });
    if (error) {
      // Retry after an ambiguous failure: the row already landed.
      if (/duplicate key/i.test(error.message)) return { ok: true };
      console.warn("[hub] sendMessage failed", error.message);
      setMessages((cur) => cur.filter((message) => message.id !== id));
      return { ok: false, error: error.message };
    }
    return { ok: true };
  }, [activeId, auth]);

  const toggleAction = useCallback(async (meetingId: string, itemId: string) => {
    setMeetings((cur) => cur.map((m) => m.id === meetingId ? { ...m, actionItems: m.actionItems.map((a) => a.id === itemId ? { ...a, done: !a.done } : a) } : m));
    const client = await getSupabaseClient();
    if (!client) return;
    const meeting = meetings.find((m) => m.id === meetingId);
    const action = meeting?.actionItems.find((a) => a.id === itemId);
    if (action) await client.from("meeting_actions").update({ done: !action.done }).eq("id", itemId);
  }, [meetings]);

  const addAction = useCallback(async (meetingId: string, text: string) => {
    const id = newId();
    setMeetings((cur) => cur.map((m) => m.id === meetingId ? { ...m, actionItems: [...m.actionItems, { id, text, done: false }] } : m));
    const client = await getSupabaseClient();
    if (!client) return;
    const { error } = await client.from("meeting_actions").insert({ id, meeting_id: meetingId, text, done: false, position: 0 });
    if (error) console.warn("[hub] addAction failed", error.message);
  }, []);

  const promoteAction = useCallback(async (meetingId: string, itemId: string) => {
    const meeting = meetings.find((m) => m.id === meetingId);
    const action = meeting?.actionItems.find((a) => a.id === itemId);
    if (!action || action.taskId) return;
    const taskId = newId();
    const me = auth.status === "signed-in" ? auth.user.id : null;
    setTasks((cur) => [...cur, { id: taskId, workspaceId: activeId ?? "", title: action.text, column: "todo", assignee: me ?? "", due: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), priority: "med", size: "S", checklist: [] }]);
    const client = await getSupabaseClient();
    if (!client || !activeId) return;
    const { error } = await client.from("tasks").insert({ id: taskId, workspace_id: activeId, title: action.text, status: "todo", assignee_id: me, due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), priority: "med", size: "S", created_by: me });
    if (error) console.warn("[hub] promoteAction failed", error.message);
    await client.from("meeting_actions").update({ task_id: taskId }).eq("id", itemId);
  }, [meetings, activeId, auth]);

  const addMeeting = useCallback(async (input: { title: string; when: string; duration: number; notes: string; actions: string[]; attendees?: string[] }) => {
    const id = newId();
    const me = auth.status === "signed-in" ? auth.user.id : null;
    const actions = input.actions.map((text) => ({ id: newId(), text }));
    const attendeeIds = input.attendees ?? workspace?.members.map((m) => m.id) ?? [];
    const newMeeting: Meeting = {
      id, workspaceId: activeId ?? "", title: input.title, when: input.when, duration: input.duration,
      attendees: attendeeIds, notes: input.notes,
      actionItems: actions.map((action) => ({ id: action.id, text: action.text, done: false })),
    };
    setMeetings((cur) => [...cur, newMeeting]);
    const client = await getSupabaseClient();
    if (!client || !activeId) return;
    const { error } = await client.from("meetings").insert({ id, workspace_id: activeId, title: input.title, starts_at: input.when, duration_minutes: input.duration, notes: input.notes, created_by: me });
    if (error) console.warn("[hub] addMeeting failed", error.message);
    if (actions.length) {
      await client.from("meeting_actions").insert(actions.map((action, i) => ({ id: action.id, meeting_id: id, text: action.text, done: false, position: i })));
    }
    const memberIds = attendeeIds.map(uuidOrNull).filter((value): value is string => Boolean(value));
    if (memberIds.length) {
      await client.from("meeting_attendees").insert(memberIds.map((uid) => ({ meeting_id: id, user_id: uid, attended: false })));
    }
  }, [activeId, workspace, auth]);

  const addFiles = useCallback(async (items: FileItem[]) => {
    const me = auth.status === "signed-in" ? auth.user.id : null;
    const normalized = items.map((item) => ({ ...item, owner: uuidOrNull(item.owner) ?? me ?? item.owner }));
    setFiles((cur) => [...normalized, ...cur]);
    const client = await getSupabaseClient();
    if (!client || !activeId) return;
    for (const f of normalized) {
      if (!f.upload) {
        console.warn("[hub] addFiles skipped a file without bytes", f.name);
        continue;
      }
      const path = `${activeId}/${f.id}/v1/${storageSafeName(f.name)}`;
      const uploaded = await client.storage.from("workspace-files").upload(path, f.upload, {
        contentType: f.upload.type || undefined,
      });
      if (uploaded.error) {
        console.warn("[hub] upload failed", f.name, uploaded.error.message);
      }
      const owner = uuidOrNull(f.owner) ?? me;
      const { error } = await client.from("files").insert({
        id: f.id,
        workspace_id: activeId,
        name: f.name,
        kind: f.kind,
        owner_id: owner,
        storage_path: path,
        external_url: null,
      });
      if (error) {
        console.warn("[hub] addFiles insert failed", error.message);
        continue;
      }
      const version = f.versions[0];
      await client.from("file_versions").insert({
        id: version?.id && UUID_RE.test(version.id) ? version.id : newId(),
        file_id: f.id,
        version: 1,
        author_id: owner,
        note: version?.note ?? "Uploaded from this device.",
        storage_path: path,
      });
    }
  }, [activeId, auth]);

  const addFileComment = useCallback(async (fileId: string, text: string) => {
    const id = newId();
    const me = auth.status === "signed-in" ? auth.user.id : null;
    setFileComments((cur) => [...cur, { id, fileId, author: me ?? "", when: "Just now", text }]);
    setFiles((cur) => cur.map((f) => (f.id === fileId ? { ...f, comments: f.comments + 1 } : f)));
    const client = await getSupabaseClient();
    if (!client) return;
    const { error } = await client.from("file_comments").insert({ id, file_id: fileId, author_id: me, body: text });
    if (error) console.warn("[hub] addFileComment failed", error.message);
  }, [auth]);

  const addLinkFile = useCallback(async (input: { name: string; provider: "drive" | "github"; url: string }) => {
    const id = newId();
    const me = auth.status === "signed-in" ? auth.user.id : null;
    const item: FileItem = { id, workspaceId: activeId ?? "", name: input.name, kind: input.provider, folder: "Links", owner: me ?? "", updated: "Just now", size: input.provider === "drive" ? "Google Drive" : "GitHub", comments: 0, externalUrl: input.url, versions: [{ id: newId(), label: "link", author: me ?? "", when: "Just now", note: input.url }] };
    setFiles((cur) => [item, ...cur]);
    const client = await getSupabaseClient();
    if (!client || !activeId) return;
    const { error } = await client.from("files").insert({ id, workspace_id: activeId, name: input.name, kind: input.provider, owner_id: me, storage_path: null, external_url: input.url });
    if (error) console.warn("[hub] addLinkFile failed", error.message);
  }, [activeId, auth]);

  const connectGithub = useCallback(async (input: { owner: string; name: string; branch: string }) => {
    const client = await getSupabaseClient();
    if (!client || !activeId) return;
    await client.from("github_repos").upsert({ workspace_id: activeId, owner: input.owner, name: input.name, branch: input.branch || "main", html_url: `https://github.com/${input.owner}/${input.name}`, created_by: (auth.status === "signed-in" ? auth.user.id : null) });
    // Update local workspace repo
    setWorkspaces((cur) => cur.map((w) => (w.id === activeId ? { ...w, repo: { owner: input.owner, name: input.name, branch: input.branch || "main", url: `https://github.com/${input.owner}/${input.name}`, commits: 0, lastSync: "Not synced yet" } } : w)));
  }, [activeId]);

  const disconnectGithub = useCallback(async () => {
    const client = await getSupabaseClient();
    if (!client || !activeId) return;
    await client.from("github_repos").delete().eq("workspace_id", activeId);
    setWorkspaces((cur) => cur.map((w) => (w.id === activeId ? { ...w, repo: null } : w)));
  }, [activeId]);

  const joinWorkspace = useCallback(async (code: string) => {
    const client = await getSupabaseClient();
    if (!client) return { ok: false, error: "Supabase is not configured." };
    const { data, error } = await client.rpc("join_workspace", { p_code: code.trim() });
    if (error) return { ok: false, error: error.message };
    const { data: again, error: loadError } = await client
      .from("workspaces")
      .select("*, workspace_members(user_id, role, profiles(display_name, avatar_url, handle, bio)), github_repos(owner, name, branch, html_url, last_synced_at)")
      .eq("archived", false)
      .order("created_at", { ascending: true });
    if (loadError) return { ok: false, error: loadError.message };
    if (again) {
      setWorkspaces(again.map(mapWorkspace));
      setActiveId(data as string);
    }
    return { ok: true, id: data as string };
  }, []);

  const setWorkspaceIcon = useCallback(async (id: string, input: { file?: File; url?: string }) => {
    const client = await getSupabaseClient();
    if (!client) return false;
    let iconUrl = input.url?.trim() || null;
    if (input.file) {
      const ext = (input.file.name.split(".").pop() || "png")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "") || "png";
      const path = `${id}/icon-${Date.now()}.${ext}`;
      const uploaded = await client.storage
        .from("workspace-icons")
        .upload(path, input.file, {
          contentType: input.file.type || "image/png",
          upsert: true,
        });
      if (uploaded.error) {
        console.warn("[hub] workspace icon upload failed", uploaded.error.message);
        return false;
      }
      iconUrl = client.storage.from("workspace-icons").getPublicUrl(path).data.publicUrl;
    }
    const { error } = await client.rpc("set_workspace_icon", {
      p_workspace: id,
      p_icon: iconUrl,
    });
    if (error) {
      console.warn("[hub] could not save the workspace icon", error.message);
      return false;
    }
    setWorkspaces((cur) => cur.map((w) => (w.id === id ? { ...w, iconUrl } : w)));
    return true;
  }, []);

  const removeWorkspace = useCallback(async (id: string) => {
    const remaining = workspaces.filter((item) => item.id !== id);
    if (!remaining.length) return { ok: false, error: "Keep at least one project." };
    const client = await getSupabaseClient();
    if (!client) return { ok: false, error: "Supabase is not configured." };
    const { error } = await client.from("workspaces").delete().eq("id", id);
    if (error) {
      return {
        ok: false,
        error: /policy|permission|row-level/i.test(error.message)
          ? "Only the project owner can remove this project."
          : error.message,
      };
    }
    setWorkspaces(remaining);
    if (activeId === id) setActiveId(remaining[0]?.id ?? null);
    return { ok: true };
  }, [activeId, workspaces]);

  const createWorkspace = useCallback(async (input: {
    name: string;
    subject: string;
    deadline: string;
    icon?: { file?: File; url?: string };
  }) => {
    const client = await getSupabaseClient();
    if (!client) return null;
    const { data: newId } = await client.rpc("create_workspace", { p_name: input.name, p_subject: input.subject, p_deadline: input.deadline });
    if (newId) {
      const { data } = await client.from("workspaces").select("*, workspace_members(user_id, role, profiles(display_name, avatar_url, handle, bio)), github_repos(owner, name, branch, html_url, last_synced_at)").eq("id", newId).single();
      if (data) {
        const mapped = mapWorkspace(data);
        setWorkspaces((cur) => [...cur, mapped]);
        setActiveId(mapped.id);
      }
      if (input.icon) await setWorkspaceIcon(newId as string, input.icon);
    }
    return (newId as string | null) ?? null;
  }, [setWorkspaceIcon]);

  const milestones = useMemo(() => MILESTONES.filter((m) => m.workspaceId === activeId), [activeId]);
  const commits = useMemo(() => REPO_COMMITS.filter((c) => c.workspaceId === activeId), [activeId]);

  const contributions = useMemo(() => {
    const comments: Record<string, number> = {};
    const fileIds = new Set(files.map((f) => f.id));
    for (const c of fileComments) {
      if (!fileIds.has(c.fileId)) continue;
      comments[c.author] = (comments[c.author] ?? 0) + 1;
    }
    for (const m of messages) {
      comments[m.authorId] = (comments[m.authorId] ?? 0) + 1;
    }
    return calculateContributions(workspace?.members ?? [], tasks, files, meetings, comments);
  }, [workspace?.members, tasks, files, meetings, messages, fileComments]);

  // If not remote, delegate to demo
  if (!isRemote) return demo;

  // Loading state: if not ready, show demo
  if (!ready) return demo;

  return {
    workspaces,
    workspace,
    tasks,
    files,
    messages,
    meetings,
    milestones,
    contributions,
    fileComments,
    commits,
    unread,
    openWorkspace: (id: string) => {
      setActiveId(id);
      setUnread(0);
    },
    moveTask,
    addTask,
    toggleChecklist,
    sendMessage,
    toggleAction,
    addAction,
    promoteAction,
    addMeeting,
    addFiles,
    addFileComment,
    addLinkFile,
    connectGithub,
    disconnectGithub,
    createWorkspace,
    setWorkspaceIcon,
    removeWorkspace,
    joinWorkspace,
    setUnread,
  };
}

function mapWorkspace(row: any): Workspace {
  const members = (row.workspace_members ?? []).map(toMember);
  const repoRow = Array.isArray(row.github_repos) ? row.github_repos[0] : row.github_repos;
  return {
    id: row.id,
    name: row.name,
    subject: row.subject ?? "",
    code: row.code,
    deadline: row.deadline,
    members: members.length ? members : [{ id: "vihanga", name: "Vihanga Nimsara", initials: "VN", hue: "#3b5cf6", role: "Lead", online: true }],
    invite: `${INVITE_HOST}/join/${row.code}`,
    iconUrl: row.icon_url ?? null,
    repo: repoRow
      ? {
          owner: repoRow.owner,
          name: repoRow.name,
          url: repoRow.html_url ?? `https://github.com/${repoRow.owner}/${repoRow.name}`,
          branch: repoRow.branch ?? "main",
          commits: 0,
          lastSync: repoRow.last_synced_at ? relativeTime(repoRow.last_synced_at) : "Not synced yet",
        }
      : null,
  };
}
