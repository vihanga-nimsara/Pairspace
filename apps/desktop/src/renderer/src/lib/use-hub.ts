import { useCallback, useMemo, useState } from "react";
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
  type GithubRepo,
  type Meeting,
  type Message,
  type Task,
  type Workspace,
} from "./hub";

function iconFileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the image."));
    reader.readAsDataURL(file);
  });
}

export function useHub() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>(WORKSPACES);
  const [tasks, setTasks] = useState<Task[]>(TASKS);
  const [files, setFiles] = useState<FileItem[]>(FILES);
  const [messages, setMessages] = useState<Message[]>(MESSAGES);
  const [meetings, setMeetings] = useState<Meeting[]>(MEETINGS);
  const [fileComments, setFileComments] = useState<FileComment[]>(FILE_COMMENTS);
  const [activeId, setActiveId] = useState(WORKSPACES[0].id);
  const [unread, setUnread] = useState(2);

  const workspace = useMemo(
    () => workspaces.find((item) => item.id === activeId) ?? workspaces[0],
    [activeId, workspaces],
  );

  const workspaceTasks = useMemo(() => tasks.filter((task) => task.workspaceId === workspace.id), [tasks, workspace.id]);
  const workspaceFiles = useMemo(() => files.filter((file) => file.workspaceId === workspace.id), [files, workspace.id]);
  const workspaceMessages = useMemo(
    () => messages.filter((message) => message.workspaceId === workspace.id),
    [messages, workspace.id],
  );
  const workspaceMeetings = useMemo(
    () => meetings.filter((meeting) => meeting.workspaceId === workspace.id),
    [meetings, workspace.id],
  );
  const workspaceMilestones = useMemo(
    () => MILESTONES.filter((milestone) => milestone.workspaceId === workspace.id),
    [workspace.id],
  );
  const workspaceCommits = useMemo(
    () => REPO_COMMITS.filter((commit) => commit.workspaceId === workspace.id),
    [workspace.id],
  );

  const contributions = useMemo(() => {
    const comments: Record<string, number> = {};
    const fileIds = new Set(workspaceFiles.map((file) => file.id));
    for (const comment of fileComments) {
      if (!fileIds.has(comment.fileId)) continue;
      comments[comment.author] = (comments[comment.author] ?? 0) + 1;
    }
    for (const message of workspaceMessages) {
      comments[message.authorId] = (comments[message.authorId] ?? 0) + 1;
    }
    return calculateContributions(workspace.members, workspaceTasks, workspaceFiles, workspaceMeetings, comments);
  }, [workspace.members, workspaceTasks, workspaceFiles, workspaceMeetings, workspaceMessages, fileComments]);

  const moveTask = useCallback((taskId: string, column: ColumnId) => {
    setTasks((current) => current.map((task) => (task.id === taskId ? { ...task, column } : task)));
  }, []);

  const addTask = useCallback(
    (input: {
      title: string;
      description?: string;
      column: ColumnId;
      assignee: string;
      due: string;
      priority: Task["priority"];
      size: Task["size"];
    }) => {
      setTasks((current) => [
        ...current,
        {
          id: `t${Date.now()}`,
          workspaceId: workspace.id,
          title: input.title,
          description: input.description ?? "",
          column: input.column,
          assignee: input.assignee,
          due: input.due,
          priority: input.priority,
          size: input.size,
          checklist: [],
        },
      ]);
    },
    [workspace.id],
  );

  const toggleChecklist = useCallback((taskId: string, itemId: string) => {
    setTasks((current) =>
      current.map((task) =>
        task.id === taskId
          ? {
              ...task,
              checklist: task.checklist.map((item) => (item.id === itemId ? { ...item, done: !item.done } : item)),
            }
          : task,
      ),
    );
  }, []);

  const sendMessage = useCallback(
    async (text: string): Promise<{ ok: boolean; error?: string }> => {
      setMessages((current) => [
        ...current,
        { id: `m${Date.now()}`, workspaceId: workspace.id, authorId: "vihanga", at: timeNow(), text },
      ]);
      return { ok: true };
    },
    [workspace.id],
  );

  const toggleAction = useCallback((meetingId: string, itemId: string) => {
    setMeetings((current) =>
      current.map((meeting) =>
        meeting.id === meetingId
          ? {
              ...meeting,
              actionItems: meeting.actionItems.map((item) =>
                item.id === itemId ? { ...item, done: !item.done } : item,
              ),
            }
          : meeting,
      ),
    );
  }, []);

  const addAction = useCallback((meetingId: string, text: string) => {
    setMeetings((current) =>
      current.map((meeting) =>
        meeting.id === meetingId
          ? {
              ...meeting,
              actionItems: [...meeting.actionItems, { id: `a${Date.now()}`, text, done: false }],
            }
          : meeting,
      ),
    );
  }, []);

  const promoteAction = useCallback(
    (meetingId: string, itemId: string) => {
      const meeting = meetings.find((item) => item.id === meetingId);
      const action = meeting?.actionItems.find((item) => item.id === itemId);
      if (!action || action.taskId) return;
      const taskId = `t${Date.now()}`;
      setTasks((current) => [
        ...current,
        {
          id: taskId,
          workspaceId: workspace.id,
          title: action.text,
          column: "todo",
          assignee: "vihanga",
          due: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
          priority: "med",
          size: "S",
          checklist: [],
        },
      ]);
      setMeetings((current) =>
        current.map((item) =>
          item.id === meetingId
            ? { ...item, actionItems: item.actionItems.map((entry) => (entry.id === itemId ? { ...entry, taskId } : entry)) }
            : item,
        ),
      );
    },
    [meetings, workspace.id],
  );

  const addMeeting = useCallback(
    (input: {
      title: string;
      when: string;
      duration: number;
      notes: string;
      actions: string[];
      attendees?: string[];
    }) => {
      setMeetings((current) => [
        ...current,
        {
          id: `mt${Date.now()}`,
          workspaceId: workspace.id,
          title: input.title,
          when: input.when,
          duration: input.duration,
          attendees: input.attendees ?? workspace.members.map((member) => member.id),
          notes: input.notes,
          actionItems: input.actions.map((text, index) => ({ id: `a${Date.now()}-${index}`, text, done: false })),
        },
      ]);
    },
    [workspace.id, workspace.members],
  );

  const addFiles = useCallback(
    (items: FileItem[]) => {
      setFiles((current) => [...items, ...current]);
    },
    [],
  );

  const addFileComment = useCallback((fileId: string, text: string) => {
    setFileComments((current) => [
      ...current,
      { id: `fc${Date.now()}`, fileId, author: "vihanga", when: "Just now", text },
    ]);
    setFiles((current) =>
      current.map((file) => (file.id === fileId ? { ...file, comments: file.comments + 1 } : file)),
    );
  }, []);

  const addLinkFile = useCallback(
    (input: { name: string; provider: "drive" | "github"; url: string }) => {
      setFiles((current) => [
        {
          id: `f${Date.now()}`,
          workspaceId: workspace.id,
          name: input.name,
          kind: input.provider,
          folder: "Links",
          owner: "vihanga",
          updated: "Just now",
          size: input.provider === "drive" ? "Google Drive" : "GitHub",
          comments: 0,
          externalUrl: input.url,
          versions: [
            {
              id: `v${Date.now()}`,
              label: "link",
              author: "vihanga",
              when: "Just now",
              note: input.url,
            },
          ],
        },
        ...current,
      ]);
    },
    [workspace.id],
  );

  const connectGithub = useCallback(
    (input: { owner: string; name: string; branch: string }) => {
      const repo: GithubRepo = {
        owner: input.owner,
        name: input.name,
        branch: input.branch || "main",
        url: `https://github.com/${input.owner}/${input.name}`,
        commits: 0,
        lastSync: "Not synced yet",
      };
      setWorkspaces((current) =>
        current.map((item) => (item.id === workspace.id ? { ...item, repo } : item)),
      );
    },
    [workspace.id],
  );

  const disconnectGithub = useCallback(() => {
    setWorkspaces((current) =>
      current.map((item) => (item.id === workspace.id ? { ...item, repo: null } : item)),
    );
  }, [workspace.id]);

  const createWorkspace = useCallback(async (input: {
    name: string;
    subject: string;
    deadline: string;
    icon?: { file?: File; url?: string };
  }): Promise<string | null> => {
    const id = `ws${Date.now()}`;
    const code = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 12);
    const iconUrl = input.icon?.file
      ? await iconFileToDataUrl(input.icon.file)
      : input.icon?.url?.trim() || null;
    const workspace: Workspace = {
      id,
      name: input.name,
      subject: input.subject,
      code: code || "new-group",
      deadline: input.deadline,
      members: WORKSPACES[0].members.slice(0, 1),
      invite: `${INVITE_HOST}/join/${code || "new-group"}`,
      repo: null,
      iconUrl,
    };
    setWorkspaces((current) => [...current, workspace]);
    setActiveId(id);
    return id;
  }, []);

  const setWorkspaceIcon = useCallback(async (id: string, input: { file?: File; url?: string }) => {
    const iconUrl = input.file
      ? await iconFileToDataUrl(input.file)
      : input.url?.trim() || null;
    setWorkspaces((current) =>
      current.map((item) => (item.id === id ? { ...item, iconUrl } : item)),
    );
    return true;
  }, []);

  const removeWorkspace = useCallback(async (id: string) => {
    const remaining = workspaces.filter((item) => item.id !== id);
    if (!remaining.length) return { ok: false, error: "Keep at least one project." };
    setWorkspaces(remaining);
    if (activeId === id) setActiveId(remaining[0].id);
    return { ok: true };
  }, [activeId, workspaces]);

  const openWorkspace = useCallback((id: string) => {
    setActiveId(id);
    setUnread(0);
  }, []);

  const joinWorkspace = useCallback(async (code: string) => {
    const workspace = WORKSPACES.find((item) => item.code === code.trim());
    if (!workspace) return { ok: false, error: "No project with that invite code." };
    setActiveId(workspace.id);
    setUnread(0);
    return { ok: true, id: workspace.id };
  }, []);

  return {
    workspaces,
    workspace,
    tasks: workspaceTasks,
    files: workspaceFiles,
    messages: workspaceMessages,
    meetings: workspaceMeetings,
    milestones: workspaceMilestones,
    commits: workspaceCommits,
    contributions,
    fileComments,
    unread,
    openWorkspace,
    joinWorkspace,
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
    setUnread,
  };
}

export type Hub = ReturnType<typeof useHub>;
export { useHub as useDemoHub };
