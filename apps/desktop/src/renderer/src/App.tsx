import { Component, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { toast } from "sonner";
import type { GithubRepoDetail, GithubRepoSummary } from "@pairspace/shared";
import {
  AppShell,
  Avatar,
  Badge,
  Button,
  ColorPicker,
  ConfirmDialog,
  Dialog,
  DialogClose,
  DialogContent,
  Icon,
  IconButton,
  InlineCode,
  Input,
  Main,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  Sidebar,
  Tooltip,
  TooltipProvider,
  type IconName,
} from "@pairspace/ui";
import { AuthScreen } from "./screens/AuthScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { TitleBar } from "./components/TitleBar";
import { UpdateBanner } from "./components/UpdateBanner";
import { Toaster } from "./components/Toaster";
import { StayPicker } from "./components/StayPicker";
import ElectricBorder from "./components/ElectricBorder";
import { MemberProfileCard } from "./components/MemberProfileCard";
import { showChatToast } from "./components/ChatToast";
import { useAuth } from "./lib/use-auth";
import { usePreferences } from "./lib/use-preferences";
import { useDemoHub, useSupabaseHub } from "./lib/use-supabase-hub";
import { useGithubActivity } from "./lib/use-github-activity";
import { useGmail } from "./lib/use-gmail";
import { useDirectChat } from "./lib/use-direct-chat";
import { projectHue, projectHues, setProjectHue } from "./lib/project-avatar";
import { isSupabaseConfigured } from "./lib/supabase";
import {
  MEMBER_BY_ID,
  daysUntil,
  dueLabel,
  formatDeadline,
  inviteUrl,
  mentionName,
  timeAgo,
  type Member,
  type Workspace,
} from "./lib/hub";
import { BoardPanel } from "./panels/BoardPanel";
import { FilesPanel } from "./panels/FilesPanel";
import { ChatPanel } from "./panels/ChatPanel";
import { ContributionsPanel } from "./panels/ContributionsPanel";
import { MeetingsPanel } from "./panels/MeetingsPanel";
import { TimelinePanel } from "./panels/TimelinePanel";
import { MailPanel } from "./panels/MailPanel";
import { OverviewPanel } from "./panels/OverviewPanel";
import { BlogPanel } from "./panels/BlogPanel";

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error(error);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="empty" style={{ minHeight: "100vh", background: "var(--bg)" }}>
          <span className="empty__title">Something went wrong</span>
          <span className="empty__text">{this.state.error.message}</span>
        </div>
      );
    }
    return this.props.children;
  }
}

type TabId = "board" | "files" | "chat" | "mail" | "contributions" | "meetings" | "timeline";

const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: "board", label: "Board", icon: "grid" },
  { id: "files", label: "Files", icon: "folder" },
  { id: "chat", label: "Chat", icon: "message" },
  { id: "mail", label: "Mail", icon: "inbox" },
  { id: "contributions", label: "Contributions", icon: "chart" },
  { id: "meetings", label: "Meetings", icon: "calendar" },
  { id: "timeline", label: "Timeline", icon: "target" },
];

function Splash() {
  return (
    <div style={{ flex: 1, display: "grid", placeItems: "center", background: "var(--bg)" }}>
      <span className="t-caption">Loading PairSpace…</span>
    </div>
  );
}

/** An abstract cover tile for a project, generated from its chosen hue. */
function ProjectCover({
  name,
  size = 24,
  color,
  src,
  className,
}: {
  name: string;
  size?: number;
  color?: string;
  src?: string | null;
  className?: string;
}) {
  const hue = color ?? projectHue(name);
  const image = src?.trim() || "";
  return (
    <span
      className={`project-cover${image ? " project-cover--image" : ""}${className ? ` ${className}` : ""}`}
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        flexBasis: size,
        background: image
          ? "var(--surface-strong)"
          : `linear-gradient(135deg, ${hue}, color-mix(in srgb, ${hue} 48%, #000))`,
      }}
    >
      {image ? <img src={image} alt="" loading="lazy" /> : null}
    </span>
  );
}

function useFilePreview(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function ProjectIconField({
  name,
  hue,
  url,
  file,
  onChange,
}: {
  name: string;
  hue: string;
  url: string;
  file: File | null;
  onChange: (next: { url: string; file: File | null }) => void;
}) {
  const preview = useFilePreview(file);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="project-icon-field">
      <ProjectCover
        name={name || "New project"}
        color={hue}
        src={preview ?? (url.trim() || null)}
        size={48}
      />
      <div className="project-icon-field__body">
        <Input
          placeholder="https://example.com/icon.png"
          aria-label="Project icon URL"
          value={url}
          onChange={(event) => onChange({ url: event.target.value, file: null })}
        />
        <div className="project-icon-field__actions">
          <Button
            size="sm"
            variant="secondary"
            leading={<Icon name="upload" size={13} />}
            onClick={() => inputRef.current?.click()}
          >
            Upload image
          </Button>
          {file || url.trim() ? (
            <Button size="sm" variant="quiet" onClick={() => onChange({ url: "", file: null })}>
              Remove
            </Button>
          ) : null}
          <span className="t-caption">PNG, JPG, WebP or SVG · up to 3 MB</span>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            hidden
            onChange={(event) => {
              const picked = event.target.files?.[0];
              event.target.value = "";
              if (!picked) return;
              if (picked.size > 3 * 1024 * 1024) {
                toast.error("Choose an image under 3 MB");
                return;
              }
              onChange({ url: "", file: picked });
            }}
          />
        </div>
      </div>
    </div>
  );
}

function ProjectIconDialog({
  hub,
  workspace,
  onClose,
}: {
  hub: { setWorkspaceIcon: (id: string, input: { file?: File; url?: string }) => Promise<boolean> };
  workspace: Workspace;
  onClose: () => void;
}) {
  const [url, setUrl] = useState(workspace.iconUrl ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(next?: { url: string; file?: File }) {
    if (busy) return;
    setBusy(true);
    const ok = await hub.setWorkspaceIcon(
      workspace.id,
      next ?? { url: url.trim(), file: file ?? undefined },
    );
    setBusy(false);
    if (!ok) {
      toast.error("Could not save the project icon.");
      return;
    }
    toast.success(next ? "Project icon removed" : "Project icon updated");
    onClose();
  }

  return (
    <Dialog open onOpenChange={(value) => (value ? undefined : onClose())}>
      <DialogContent
        title="Project icon"
        description="Paste an image URL or upload a file. The colour cover is used when there is no image."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Cancel</Button>
            </DialogClose>
            {workspace.iconUrl ? (
              <Button variant="quiet" size="sm" disabled={busy} onClick={() => void save({ url: "" })}>
                Remove
              </Button>
            ) : null}
            <Button size="sm" loading={busy} onClick={() => void save()}>
              Save icon
            </Button>
          </>
        }
      >
        <ProjectIconField
          name={workspace.name}
          hue={projectHue(workspace.name)}
          url={url}
          file={file}
          onChange={(next) => {
            setUrl(next.url);
            setFile(next.file);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function SidebarTip({
  compact,
  label,
  children,
}: {
  compact: boolean;
  label: string;
  children: ReactElement;
}) {
  if (!compact) return children;
  return (
    <Tooltip label={label} side="right" sideOffset={8}>
      {children}
    </Tooltip>
  );
}

type SettingsPage = "profile" | "general" | "notifications" | "account" | "about";

export default function App() {
  const auth = useAuth();
  const { prefs, setPref } = usePreferences();
  const demo = useDemoHub();
  const remote = useSupabaseHub(auth);
  const isRemote = isSupabaseConfigured() && auth.status === "signed-in";
  const hub = isRemote ? remote : demo;
  const github = useGithubActivity(auth);
  const gmail = useGmail(auth);
  const direct = useDirectChat(auth);

  const [tab, setTab] = useState<TabId>("board");
  const [overview, setOverview] = useState(true);
  const [blogOpen, setBlogOpen] = useState(false);
  const [chatMode, setChatMode] = useState<"project" | "direct">("project");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsPage, setSettingsPage] = useState<SettingsPage>("general");
  const [memberCard, setMemberCard] = useState<Member | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [newWorkspaceOpen, setNewWorkspaceOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [iconProject, setIconProject] = useState<Workspace | null>(null);
  const [removeProject, setRemoveProject] = useState<Workspace | null>(null);
  const [removingProject, setRemovingProject] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinBusy, setJoinBusy] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [repoOpen, setRepoOpen] = useState<{ owner: string; name: string } | null>(null);
  const [repoDetail, setRepoDetail] = useState<GithubRepoDetail | null>(null);
  const [repoLoading, setRepoLoading] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);

  function applyScale(delta: number) {
    if (delta === 0) {
      setPref("uiScale", 1);
      return;
    }
    const next = Math.min(1.5, Math.max(0.8, Math.round((prefs.uiScale + delta) * 100) / 100));
    setPref("uiScale", next);
  }

  function openSettings(page: SettingsPage = "general") {
    setSettingsPage(page);
    setBlogOpen(false);
    setSettingsOpen(true);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() === "b") {
        event.preventDefault();
        setPref("compactSidebar", !prefs.compactSidebar);
      }
      if (event.key === ",") {
        event.preventDefault();
        openSettings();
      }
      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        setNewWorkspaceOpen(true);
      }
      if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        setSearchOpen((value) => !value);
      }
      if (event.key === "=" || event.key === "+") {
        event.preventDefault();
        applyScale(0.1);
      }
      if (event.key === "-") {
        event.preventDefault();
        applyScale(-0.1);
      }
      if (event.key === "0") {
        event.preventDefault();
        applyScale(0);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prefs.compactSidebar, prefs.uiScale, setPref]);

  const notifications = useMemo(() => {
    const mentions = hub.messages
      .filter((message) => mentionName(message.text) === "vihanga")
      .map((message) => ({
        id: `mention-${message.id}`,
        kind: "mention" as const,
        title: `${MEMBER_BY_ID[message.authorId]?.name ?? "A teammate"} mentioned you`,
        text: message.text,
        meta: message.at,
      }));

    const due = hub.tasks
      .filter((task) => task.column !== "done" && daysUntil(task.due) <= 5)
      .map((task) => ({
        id: `due-${task.id}`,
        kind: "due" as const,
        title: daysUntil(task.due) < 0 ? "Task is overdue" : "Task due soon",
        text: task.title,
        meta: dueLabel(task.due),
      }));

    const meetings = hub.meetings
      .filter((meeting) => new Date(meeting.when).getTime() >= Date.now())
      .map((meeting) => ({
        id: `meeting-${meeting.id}`,
        kind: "meeting" as const,
        title: "Meeting coming up",
        text: meeting.title,
        meta: new Date(meeting.when).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
      }));

    const commits = (github.data?.commits ?? []).slice(0, 3).map((commit) => ({
      id: `commit-${commit.sha}`,
      kind: "commit" as const,
      title: "New GitHub commit",
      text: `${commit.message} · ${commit.repo}`,
      meta: timeAgo(commit.date),
    }));

    const issues = (github.data?.issues ?? []).slice(0, 3).map((issue) => ({
      id: `issue-${issue.id}`,
      kind: "issue" as const,
      title: "GitHub issue assigned to you",
      text: `#${issue.number} ${issue.title} · ${issue.repo}`,
      meta: timeAgo(issue.updatedAt),
    }));

    const mail = (gmail.data?.messages ?? [])
      .filter((message) => message.unread)
      .slice(0, 5)
      .map((message) => ({
        id: `mail-${message.id}`,
        kind: "mail" as const,
        title: `New mail from ${message.fromName}`,
        text: message.subject,
        meta: timeAgo(message.date),
      }));

    return [...mail, ...commits, ...issues, ...mentions, ...due, ...meetings].filter(
      (item) => !dismissed.includes(item.id),
    );
  }, [hub.messages, hub.tasks, hub.meetings, dismissed, github.data, gmail.data]);

  const lastMessageRef = useRef<string | null>(null);
  const lastWorkspaceRef = useRef<string | null>(null);

  useEffect(() => {
    const last = hub.messages[hub.messages.length - 1];
    if (!last) return;
    if (lastWorkspaceRef.current !== hub.workspace.id) {
      lastWorkspaceRef.current = hub.workspace.id;
      lastMessageRef.current = last.id;
      return;
    }
    if (lastMessageRef.current === last.id) return;
    lastMessageRef.current = last.id;
    if (auth.status !== "signed-in") return;
    const me = auth.user.id;
    if (last.authorId === me) return;
    if (me === "00000000-0000-4000-8000-000000000000" && last.authorId === "vihanga") return;
    // Only stay quiet when the project feed is the thing on screen.
    const viewingFeed =
      document.documentElement.dataset.chatView === "project" &&
      !document.hidden &&
      document.hasFocus();
    if (viewingFeed) return;
    const author = hub.workspace.members.find((member) => member.id === last.authorId);
    const authorName = author?.name ?? "Teammate";
    void window.pairspace?.notify?.show({
      title: hub.workspace.name,
      body: `${authorName}: ${last.text}`,
      kind: "chat",
    });
    showChatToast({
      name: authorName,
      text: last.text,
      avatarUrl: author?.avatarUrl,
      onOpen: () => {
        setBlogOpen(false);
        setOverview(false);
        setSettingsOpen(false);
        setTab("chat");
        setChatMode("project");
      },
    });
  }, [hub.messages, hub.workspace, auth]);

  useEffect(() => {
    const off = window.pairspace?.notify?.onOpen((input) => {
      setBlogOpen(false);
      setOverview(false);
      setSettingsOpen(false);
      setTab("chat");
      if (input.kind === "dm") {
        setChatMode("direct");
        if (input.threadId) direct.setActiveId(input.threadId);
      } else {
        setChatMode("project");
      }
    });
    return off;
  }, [direct.setActiveId]);

  useEffect(() => {
    const onOpenDm = (event: Event) => {
      const threadId = (event as CustomEvent<{ threadId?: string }>).detail?.threadId;
      setBlogOpen(false);
      setOverview(false);
      setSettingsOpen(false);
      setTab("chat");
      setChatMode("direct");
      if (threadId) direct.setActiveId(threadId);
    };
    window.addEventListener("pairspace:open-dm", onOpenDm);
    return () => window.removeEventListener("pairspace:open-dm", onOpenDm);
  }, [direct.setActiveId]);

  // Reading the project feed clears its badge, including messages that land
  // while the tab is open.
  useEffect(() => {
    if (tab === "chat" && chatMode === "project" && !settingsOpen && !overview) {
      hub.setUnread(0);
    }
  }, [tab, chatMode, settingsOpen, overview, hub.messages.length, hub.setUnread]);

  // Let notification code know which conversation is actually on screen.
  useEffect(() => {
    document.documentElement.dataset.chatView =
      tab === "chat" && !settingsOpen && !overview ? chatMode : "";
  }, [tab, chatMode, settingsOpen, overview]);

  // pairspace://join/<code> from the invite page opens the join dialog.
  useEffect(() => {
    const off = window.pairspace?.join?.onCode((code) => {
      const clean = code.trim();
      if (!clean) return;
      setJoinCode(clean);
      setJoinError(null);
      setJoinOpen(true);
      setOverview(false);
      setSettingsOpen(false);
    });
    return off;
  }, []);

  if (auth.status === "loading") {
    return (
      <div className="window">
        <TitleBar platform={window.pairspace?.platform ?? "win32"} title="Loading" />
        <Splash />
      </div>
    );
  }
  if (auth.status === "unconfigured") {
    return (
      <div className="window">
        <TitleBar platform={window.pairspace?.platform ?? "win32"} title="Setup" />
        <AuthScreen status="unconfigured" />
      </div>
    );
  }
  if (auth.status === "signed-out") {
    return (
      <div className="window">
        <TitleBar platform={window.pairspace?.platform ?? "win32"} title="Sign in" />
        <AuthScreen
          status="signed-out"
          placeholder={auth.reason === "placeholder"}
          devAuth={auth.devAuth === true}
        />
      </div>
    );
  }

  const user = auth.user;
  const daysLeft = daysUntil(hub.workspace.deadline);
  const risky = hub.tasks.filter((task) => task.column !== "done" && daysUntil(task.due) <= 5).length;
  const visibleWorkspaces = query.trim()
    ? hub.workspaces.filter((workspace) =>
        `${workspace.name} ${workspace.subject}`.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : hub.workspaces;
  const repos = github.data?.repos ?? [];

  function openTab(next: TabId) {
    setBlogOpen(false);
    setTab(next);
    setOverview(false);
    setSettingsOpen(false);
    if (next === "chat") hub.setUnread(0);
  }

  function openProject(id: string) {
    hub.openWorkspace(id);
    setBlogOpen(false);
    setSettingsOpen(false);
    setOverview(false);
    setTab("board");
  }

  async function messageMember(member: Member) {
    if (!member.handle) {
      toast.error("This member has not set a PairSpace ID yet.");
      return;
    }
    const result = await direct.connect(member.handle);
    if (!result.ok) {
      toast.error(result.error ?? "Could not open the direct chat.");
      return;
    }
    setMemberCard(null);
    setBlogOpen(false);
    setOverview(false);
    setSettingsOpen(false);
    setTab("chat");
    setChatMode("direct");
  }

  function extractInviteCode(value: string) {
    const match = value.trim().match(/join\/([^/?#]+)/i);
    return match ? match[1] : value.trim();
  }

  async function joinProject() {
    const code = extractInviteCode(joinCode);
    if (!code) return;
    setJoinBusy(true);
    setJoinError(null);
    const result = await hub.joinWorkspace(code);
    setJoinBusy(false);
    if (!result.ok) {
      setJoinError(result.error ?? "Could not join the project.");
      return;
    }
    setJoinOpen(false);
    setJoinCode("");
    setBlogOpen(false);
    setOverview(false);
    setTab("board");
  }

  async function openRepo(repo: GithubRepoSummary) {
    setRepoOpen({ owner: repo.owner, name: repo.name });
    setRepoDetail(null);
    setRepoError(null);
    setRepoLoading(true);
    try {
      const result = await window.pairspace.github.repo(repo.owner, repo.name);
      if (result.ok) {
        setRepoDetail(result.data);
      } else {
        setRepoError(result.error);
        const localCommits =
          github.data?.commits.filter(
            (commit) => commit.repo.toLowerCase() === repo.fullName.toLowerCase(),
          ) ?? [];
        setRepoDetail({ ...repo, commits: localCommits });
      }
    } catch {
      setRepoError("Could not load repository commits.");
      setRepoDetail({ ...repo, commits: [] });
    } finally {
      setRepoLoading(false);
    }
  }

  return (
    <TooltipProvider delayDuration={200}>
      <ErrorBoundary>
        <div className="window">
        <TitleBar
          platform={window.pairspace?.platform ?? "win32"}
          title={blogOpen ? "F1 Paddock Blog" : hub.workspace.name}
          scale={prefs.uiScale}
          sidebar={{
            collapsed: prefs.compactSidebar,
            onToggle: () => setPref("compactSidebar", !prefs.compactSidebar),
          }}
          actions={{
            onHome: () => {
              setBlogOpen(false);
              setOverview(true);
              setSettingsOpen(false);
            },
            onNewProject: () => setNewWorkspaceOpen(true),
            onSearch: () => {
              if (prefs.compactSidebar) setPref("compactSidebar", false);
              setSearchOpen(true);
            },
            onNotifications: () => setNotificationsOpen(true),
            onSettings: () => openSettings(),
            onSignOut: () => setSignOutOpen(true),
            unread: notifications.length,
          }}
        />
        <AppShell>
      <Sidebar className={prefs.compactSidebar ? "sidebar--collapsed" : undefined}>
        <div className="sidebar__head">
          <Menu>
            <MenuTrigger asChild>
              <button
                type="button"
                className="sidebar__workspace"
                data-smoke="project-switcher"
                aria-label={`Switch project from ${hub.workspace.name}`}
              >
                <ProjectCover name={hub.workspace.name} src={hub.workspace.iconUrl} size={30} />
                <span className="sidebar__workspace-text">
                  <span className="sidebar__workspace-name t-truncate">{hub.workspace.name}</span>
                  <span className="sidebar__workspace-sub t-truncate">{hub.workspace.subject}</span>
                </span>
                <Icon name="chevron-down" size={13} className="sidebar__workspace-chevron" />
              </button>
            </MenuTrigger>
            <MenuContent align="start" side="bottom" sideOffset={6}>
              <div className="sidebar__menu-label">Projects</div>
              {hub.workspaces.map((workspace) => (
                <MenuItem
                  key={workspace.id}
                  onSelect={() => openProject(workspace.id)}
                >
                  <ProjectCover name={workspace.name} src={workspace.iconUrl} size={18} />
                  <span className="t-truncate" style={{ flex: 1 }}>{workspace.name}</span>
                  {workspace.id === hub.workspace.id ? <Icon name="check" size={12} /> : null}
                </MenuItem>
              ))}
              <MenuSeparator />
              <MenuItem onSelect={() => setNewWorkspaceOpen(true)}>
                <Icon name="plus" size={14} /> New project
              </MenuItem>
              <MenuItem
                onSelect={() => {
                  setJoinOpen(true);
                  setJoinError(null);
                }}
              >
                <Icon name="link" size={14} /> Join project
              </MenuItem>
            </MenuContent>
          </Menu>
        </div>

        <div className="sidebar__group">
          <div className="sidebar__group-label"><span>Workspace</span></div>
          <div className="sidebar__nav">
            <SidebarTip compact={prefs.compactSidebar} label="Search projects">
              <button
                type="button"
                className="row row--search"
                data-smoke="search-projects"
                onClick={() => {
                  if (prefs.compactSidebar) setPref("compactSidebar", false);
                  setSearchOpen((value) => !value);
                }}
              >
                <span className="row__icon"><Icon name="search" size={14} /></span>
                <span className="row__text"><span className="row__title">Search</span></span>
                <span className="row__kbd">Ctrl F</span>
              </button>
            </SidebarTip>
            <SidebarTip compact={prefs.compactSidebar} label="Home">
              <button
                type="button"
                className="row"
                aria-current={overview && !settingsOpen && !blogOpen ? "page" : undefined}
                data-smoke="home"
                data-label="Home"
                onClick={() => {
                  setBlogOpen(false);
                  setOverview(true);
                  setSettingsOpen(false);
                }}
              >
                <span className="row__icon"><Icon name="home" size={14} /></span>
                <span className="row__text"><span className="row__title">Home</span></span>
              </button>
            </SidebarTip>
            <SidebarTip compact={prefs.compactSidebar} label="Join project">
              <button
                type="button"
                className="row"
                data-smoke="join-project"
                onClick={() => {
                  setJoinOpen(true);
                  setJoinError(null);
                }}
              >
                <span className="row__icon"><Icon name="link" size={14} /></span>
                <span className="row__text"><span className="row__title">Join project</span></span>
              </button>
            </SidebarTip>
            <SidebarTip compact={prefs.compactSidebar} label="Notifications">
              <button
                type="button"
                className="row"
                data-smoke="notifications"
                onClick={() => setNotificationsOpen(true)}
              >
                <span className="row__icon"><Icon name="bell" size={14} /></span>
                <span className="row__text"><span className="row__title">Notifications</span></span>
                {notifications.length ? <span className="sidebar__badge">{notifications.length}</span> : null}
              </button>
            </SidebarTip>
            {TABS.map((item) => (
              <SidebarTip key={item.id} compact={prefs.compactSidebar} label={item.label}>
                <button
                  type="button"
                  className="row"
                  aria-current={
                    !blogOpen && !overview && !settingsOpen && tab === item.id
                      ? "page"
                      : undefined
                  }
                  data-smoke={`view-${item.id}`}
                  onClick={() => openTab(item.id)}
                >
                  <span className="row__icon">
                    <Icon name={item.icon} size={14} />
                  </span>
                  <span className="row__text">
                    <span className="row__title">{item.label}</span>
                  </span>
                  {item.id === "chat" && hub.unread + direct.unread ? (
                    <span className="sidebar__badge">{hub.unread + direct.unread}</span>
                  ) : null}
                </button>
              </SidebarTip>
            ))}
          </div>
        </div>

        {searchOpen ? (
          <div className="sidebar__search">
            <Input
              autoFocus
              aria-label="Search projects"
              placeholder="Search projects…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setQuery("");
                  setSearchOpen(false);
                }
              }}
            />
          </div>
        ) : null}

        <div className="sidebar__group sidebar__group--projects">
          <div className="sidebar__group-label sidebar__group-label--action">
            <span>Projects</span>
            <span className="sidebar__group-count">{visibleWorkspaces.length}</span>
            <button
              type="button"
              className="sidebar__group-action"
              data-smoke="new-workspace"
              aria-label="New project"
              title="New project"
              onClick={() => setNewWorkspaceOpen(true)}
            >
              <Icon name="plus" size={13} />
            </button>
          </div>

          <div className="sidebar__list">
            {visibleWorkspaces.map((workspace) => {
              const active = workspace.id === hub.workspace.id;
              const days = daysUntil(workspace.deadline);
              return (
                <div
                  key={workspace.id}
                  className={`sidebar-project${active ? " is-active" : ""}`}
                  data-smoke={`workspace-${workspace.id}`}
                >
                  <button
                    type="button"
                    className="sidebar-project__main"
                    aria-current={active && !blogOpen ? "page" : undefined}
                    title={`${workspace.name} · ${workspace.subject}`}
                    data-label={workspace.name}
                    onClick={() => openProject(workspace.id)}
                  >
                    <ProjectCover name={workspace.name} src={workspace.iconUrl} size={20} />
                    <span className="sidebar-project__text">
                      <span className="sidebar-project__name t-truncate">{workspace.name}</span>
                      <span className="sidebar-project__sub t-truncate">
                        {workspace.subject.split(" · ")[0]} ·{" "}
                        {days < 0 ? `${Math.abs(days)}d late` : `${days}d`}
                      </span>
                    </span>
                  </button>
                  <span
                    className="sidebar-project__members"
                    aria-label={`${workspace.members.length} members`}
                    title={workspace.members.map((member) => member.name).join(", ")}
                  >
                    {workspace.members.slice(0, 3).map((member) => (
                      <span
                        key={member.id}
                        className="sidebar-project__member"
                        style={{
                          background: member.hue ?? "var(--surface-strong)",
                          backgroundImage: member.avatarUrl ? `url(${member.avatarUrl})` : undefined,
                        }}
                      >
                        {member.avatarUrl ? "" : member.initials.slice(0, 1)}
                      </span>
                    ))}
                    {workspace.members.length > 3 ? (
                      <span className="sidebar-project__member sidebar-project__member--more">
                        +{workspace.members.length - 3}
                      </span>
                    ) : null}
                  </span>
                  <Menu>
                    <MenuTrigger asChild>
                      <IconButton
                        label={`Actions for ${workspace.name}`}
                        size="sm"
                        className="sidebar-project__more"
                      >
                        <Icon name="more" size={13} />
                      </IconButton>
                    </MenuTrigger>
                    <MenuContent align="end" side="right" sideOffset={6}>
                      <MenuItem onSelect={() => openProject(workspace.id)}>
                        <Icon name="folder" size={14} /> Open project
                      </MenuItem>
                      <MenuItem onSelect={() => setIconProject(workspace)}>
                        <Icon name="upload" size={14} /> Change icon
                      </MenuItem>
                      <MenuItem
                        onSelect={() => {
                          void navigator.clipboard.writeText(inviteUrl(workspace.code));
                          toast.success("Invite link copied");
                        }}
                      >
                        <Icon name="link" size={14} /> Copy invite link
                      </MenuItem>
                      <MenuItem
                        onSelect={() => {
                          void navigator.clipboard.writeText(workspace.code);
                          toast.success("Join code copied");
                        }}
                      >
                        <Icon name="file" size={14} /> Copy join code
                      </MenuItem>
                      <MenuItem danger onSelect={() => setRemoveProject(workspace)}>
                        <Icon name="trash" size={14} /> Remove project
                      </MenuItem>
                    </MenuContent>
                  </Menu>
                </div>
              );
            })}
            {!visibleWorkspaces.length ? (
              <div className="sidebar__empty">No matching projects</div>
            ) : null}

            <hr className="sidebar__rule" aria-hidden="true" />
            <SidebarTip compact={prefs.compactSidebar} label="F1 Paddock Blog · f1paddocksl.com">
              <button
                type="button"
                className="row row--tall"
                aria-current={blogOpen ? "page" : undefined}
                title="F1 Paddock Blog · f1paddocksl.com"
                data-label="F1 Paddock Blog"
                data-smoke="paddock-blog"
                onClick={() => {
                  setBlogOpen(true);
                  setOverview(false);
                  setSettingsOpen(false);
                }}
              >
                <span className="row__avatar row__avatar--f1">F1</span>
                <span className="row__text">
                  <span className="row__title t-truncate">F1 Paddock Blog</span>
                  <span className="row__sub t-truncate">f1paddocksl.com</span>
                </span>
                <span className="row__trailing">Studio</span>
              </button>
            </SidebarTip>
          </div>
        </div>

        {repos.length && !prefs.compactSidebar ? (
          <div className="sidebar__repos">
            <div className="sidebar__head sidebar__head--sub">
              <span className="sidebar__title">Repositories</span>
              <span className="sidebar__count">{repos.length}</span>
            </div>
            <div className="sidebar__repo-list">
              {repos.slice(0, 3).map((repo) => (
                <button
                  key={repo.id}
                  type="button"
                  className="row row--repo"
                  title={`${repo.fullName} · ${repo.private ? "private" : "public"}`}
                  data-smoke={`repo-${repo.id}`}
                  onClick={() => void openRepo(repo)}
                >
                  <span className="row__icon"><Icon name="github" size={14} /></span>
                  <span className="row__text">
                    <span className="row__title t-truncate">{repo.name}</span>
                    <span className="row__sub t-truncate">
                      {repo.owner}
                      {repo.language ? ` · ${repo.language}` : ""}
                    </span>
                  </span>
                  <span className="row__trailing">
                    {repo.private ? "Private" : timeAgo(repo.pushedAt)}
                  </span>
                </button>
              ))}
              {repos.length > 3 ? (
                <button
                  type="button"
                  className="row row--repo"
                  data-smoke="repos-all"
                  onClick={() => openTab("contributions")}
                >
                  <span className="row__icon"><Icon name="github" size={14} /></span>
                  <span className="row__text">
                    <span className="row__title">All repositories</span>
                  </span>
                  <span className="row__trailing">{repos.length}</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {repos.length && prefs.compactSidebar ? (
          <SidebarTip compact label={`${repos.length} GitHub repositories`}>
            <button
              type="button"
              className="row"
              onClick={() => setPref("compactSidebar", false)}
              data-smoke="repos-expand"
            >
              <span className="row__icon"><Icon name="github" size={14} /></span>
              <span className="row__text"><span className="row__title">Repositories</span></span>
            </button>
          </SidebarTip>
        ) : null}

        <div className="sidebar__footer">
          <ElectricBorder
            color="#3b5cf6"
            glowColor="#a2bcff"
            speed={0.7}
            chaos={0.35}
            spread={0.5}
            thickness={1.1}
            borderRadius={10}
            offset={0}
            active={!prefs.compactSidebar}
            className="sidebar__sign-card"
            style={{}}
          >
            <Menu>
            <MenuTrigger asChild>
              <button type="button" className="row" data-smoke="account-menu" aria-label="Account menu">
                <Avatar name={user.name} src={user.avatarUrl} size="sm" />
                <span className="row__text account__text">
                  <span className="row__title t-truncate">{user.name}</span>
                  <span className="row__sub t-truncate">{user.email ?? "Signed in"}</span>
                </span>
                <span className="account__more"><Icon name="more" size={14} /></span>
              </button>
            </MenuTrigger>
            <MenuContent align="start" side="top" sideOffset={6}>
              <div style={{ padding: "6px 6px 4px" }}>
                <div className="t-sm" style={{ color: "var(--text)" }}>{user.name}</div>
                <div className="t-caption t-truncate" style={{ maxWidth: 180 }}>{user.email ?? "Signed in"}</div>
              </div>
              <MenuSeparator />
              <MenuItem onSelect={() => setPref("theme", "light")}>
                <Icon name="sun" size={14} /> Light
                {prefs.theme === "light" ? <Icon name="check" size={12} style={{ marginLeft: "auto" }} /> : null}
              </MenuItem>
              <MenuItem onSelect={() => setPref("theme", "dark")}>
                <Icon name="moon" size={14} /> Dark
                {prefs.theme === "dark" ? <Icon name="check" size={12} style={{ marginLeft: "auto" }} /> : null}
              </MenuItem>
              <MenuItem onSelect={() => setPref("theme", "system")}>
                <Icon name="monitor" size={14} /> System
                {prefs.theme === "system" ? <Icon name="check" size={12} style={{ marginLeft: "auto" }} /> : null}
              </MenuItem>
              <MenuSeparator />
              <MenuItem data-smoke="settings-item" onSelect={() => openSettings()}>
                <Icon name="settings" size={14} /> Settings
              </MenuItem>
              <MenuItem onSelect={() => setSignOutOpen(true)}>
                <Icon name="leave" size={14} /> Sign out
              </MenuItem>
            </MenuContent>
          </Menu>
          </ElectricBorder>
        </div>
      </Sidebar>

      <Main>
        <div className="main-wrap">
          <section className="panel" style={blogOpen ? { display: "none" } : undefined}>
            <header className="topbar">
              <div className="topbar__title">
                <span className="t-truncate">{hub.workspace.name}</span>
                <span className="topbar__sep">/</span>
                <span className="topbar__meta t-truncate">{hub.workspace.subject}</span>
              </div>

              <Badge tone={risky ? "warning" : "neutral"} className="badge--dot">
                {daysLeft >= 0 ? `${daysLeft} days left` : `${Math.abs(daysLeft)} days over`}
              </Badge>

              <div className="topbar__actions">
                <IconButton
                  label="Notifications"
                  size="sm"
                  data-smoke="notifications-topbar"
                  onClick={() => setNotificationsOpen(true)}
                >
                  <Icon name="bell" size={15} />
                  {notifications.length ? <span className="icon-btn__dot" aria-hidden="true" /> : null}
                </IconButton>

                <div className="avatar-stack" aria-label="Project members">
                  {hub.workspace.members.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      className="avatar-stack__member"
                      aria-label={`Open ${member.name}'s profile`}
                      onClick={() => setMemberCard(member)}
                    >
                      <Avatar
                        name={member.name}
                        src={member.avatarUrl}
                        size="sm"
                      />
                    </button>
                  ))}
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  data-smoke="dialog-trigger"
                  leading={<Icon name="users" size={14} />}
                  onClick={() => setInviteOpen(true)}
                >
                  Invite
                </Button>

                <Menu>
                  <MenuTrigger asChild>
                    <IconButton label="Project menu" size="sm" data-smoke="menu-trigger">
                      <Icon name="more" size={14} />
                    </IconButton>
                  </MenuTrigger>
                  <MenuContent align="end" sideOffset={6}>
                    <MenuItem onSelect={() => setInviteOpen(true)}>Invite by link</MenuItem>
                    <MenuItem onSelect={() => setNewWorkspaceOpen(true)}>
                      <Icon name="plus" size={14} /> New project
                    </MenuItem>
                    <MenuItem onSelect={() => openSettings()}>
                      <Icon name="settings" size={14} /> Settings
                    </MenuItem>
                    <MenuSeparator />
                    <MenuItem danger onSelect={() => setSignOutOpen(true)}>
                      Sign out
                    </MenuItem>
                  </MenuContent>
                </Menu>
              </div>
            </header>

            {overview && !settingsOpen ? (
              <OverviewPanel hub={hub} github={github} />
            ) : (
              <>
                {tab === "board" ? <BoardPanel hub={hub} /> : null}
                {tab === "files" ? <FilesPanel hub={hub} /> : null}
                {tab === "chat" ? (
                  <ChatPanel
                    hub={hub}
                    auth={auth}
                    enterToSend={prefs.enterToSend}
                    mode={chatMode}
                    onModeChange={setChatMode}
                    direct={direct}
                    onMemberClick={setMemberCard}
                  />
                ) : null}
                {tab === "mail" ? <MailPanel gmail={gmail} /> : null}
                {tab === "contributions" ? <ContributionsPanel hub={hub} auth={auth} github={github} /> : null}
                {tab === "meetings" ? <MeetingsPanel hub={hub} /> : null}
                {tab === "timeline" ? <TimelinePanel hub={hub} /> : null}
              </>
            )}

            {settingsOpen ? (
              <SettingsScreen
                user={user}
                prefs={prefs}
                setPref={setPref}
                workspace={hub.workspace}
                initialPage={settingsPage}
                onClose={() => setSettingsOpen(false)}
              />
            ) : null}
          </section>

          {blogOpen ? (
            <section className="panel">
              <BlogPanel />
            </section>
          ) : null}
        </div>
      </Main>

      <Dialog open={repoOpen !== null} onOpenChange={(open) => (open ? undefined : setRepoOpen(null))}>
        <DialogContent
          size="lg"
          title={repoOpen ? `${repoOpen.owner}/${repoOpen.name}` : "Repository"}
          description={
            repoDetail?.description ??
            (repoLoading ? "Loading repository details and commits…" : "Recent commits from this repository.")
          }
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary" size="sm">Close</Button>
              </DialogClose>
              {repoDetail ? (
                <Button
                  size="sm"
                  leading={<Icon name="external" size={13} />}
                  onClick={() => window.open(repoDetail.htmlUrl, "_blank")}
                >
                  Open on GitHub
                </Button>
              ) : null}
            </>
          }
        >
          <div className="repo-detail">
            {repoDetail ? (
              <div className="repo-meta">
                <Badge>{repoDetail.private ? "Private" : "Public"}</Badge>
                <span className="t-caption">
                  {repoDetail.language ?? "No language"} · {repoDetail.stars} star
                  {repoDetail.stars === 1 ? "" : "s"}
                </span>
                <span className="t-caption">branch {repoDetail.defaultBranch}</span>
                {repoDetail.pushedAt ? (
                  <span className="t-caption">pushed {timeAgo(repoDetail.pushedAt)}</span>
                ) : null}
              </div>
            ) : null}

            {repoLoading ? <div className="repo-empty">Loading commits…</div> : null}
            {!repoLoading && repoError ? (
              <div className="repo-empty" style={{ color: "var(--warning)" }}>{repoError}</div>
            ) : null}

            {!repoLoading && repoDetail ? (
              repoDetail.commits.length ? (
                <div className="commit-list">
                  {repoDetail.commits.map((commit) => (
                    <a
                      key={commit.sha}
                      className="commit"
                      href={commit.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Avatar name={commit.authorLogin ?? "GitHub"} size="sm" />
                      <span className="commit__message t-truncate">{commit.message}</span>
                      <span className="commit__sha">{commit.shortSha}</span>
                      <span className="t-caption">{timeAgo(commit.date)}</span>
                    </a>
                  ))}
                </div>
              ) : (
                <div className="repo-empty">No commits were returned for this repository.</div>
              )
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={joinOpen} onOpenChange={(open) => (open ? undefined : setJoinOpen(false))}>
        <DialogContent
          title="Join a project"
          description="Paste an invite link or code to join a project."
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary" size="sm">Cancel</Button>
              </DialogClose>
              <Button size="sm" loading={joinBusy} disabled={!joinCode.trim()} onClick={() => void joinProject()}>
                Join
              </Button>
            </>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label className="field">
              <span className="field__label">Invite link or code</span>
              <Input
                autoFocus
                placeholder="https://pairspace-gamma.vercel.app/join/my-first-pro-41fb or my-first-pro-41fb"
                value={joinCode}
                onChange={(event) => {
                  setJoinCode(event.target.value);
                  setJoinError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void joinProject();
                }}
              />
            </label>
            {joinError ? (
              <p className="t-caption" style={{ margin: 0, color: "var(--error)" }}>{joinError}</p>
            ) : null}
            <p className="t-caption" style={{ margin: 0 }}>
              Ask the project owner for the join code, or paste an invite link — the code is the
              last part of it.
            </p>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent
          title={`Invite to ${hub.workspace.name}`}
          description="Send this link. It opens the PairSpace invite page with the code and a button back into the app."
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary" size="sm">Close</Button>
              </DialogClose>
              <Button
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(inviteUrl(hub.workspace.code));
                  toast.success("Invite link copied");
                }}
              >
                Copy link
              </Button>
            </>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="field">
              <span className="field__label">Invite link</span>
              <div className="copy-row">
                <InlineCode>{inviteUrl(hub.workspace.code)}</InlineCode>
                <IconButton
                  label="Copy invite link"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(inviteUrl(hub.workspace.code));
                    toast.success("Invite link copied");
                  }}
                >
                  <Icon name="link" size={14} />
                </IconButton>
              </div>
            </div>
            <div className="field">
              <span className="field__label">Join code</span>
              <div className="copy-row">
                <InlineCode>{hub.workspace.code}</InlineCode>
                <IconButton
                  label="Copy join code"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(hub.workspace.code);
                    toast.success("Join code copied");
                  }}
                >
                  <Icon name="check" size={14} />
                </IconButton>
              </div>
            </div>
            <div className="t-caption">
              {hub.workspace.members.length} members · deadline {formatDeadline(hub.workspace.deadline)} ·{" "}
              {hub.workspace.subject}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <NewWorkspaceDialog
        open={newWorkspaceOpen}
        onClose={() => setNewWorkspaceOpen(false)}
        onCreate={(input) => {
          void hub.createWorkspace(input);
          setNewWorkspaceOpen(false);
          setSettingsOpen(false);
          setTab("board");
        }}
      />

      {iconProject ? (
        <ProjectIconDialog
          hub={hub}
          workspace={iconProject}
          onClose={() => setIconProject(null)}
        />
      ) : null}

      {memberCard ? (
        <MemberProfileCard
          member={{
            ...memberCard,
            online: memberCard.online || direct.online.has(memberCard.id),
          }}
          isSelf={
            auth.status === "signed-in" &&
            (auth.user.id === memberCard.id ||
              (auth.user.id === "00000000-0000-4000-8000-000000000000" &&
                memberCard.id === "vihanga"))
          }
          onClose={() => setMemberCard(null)}
          onMessage={() => void messageMember(memberCard)}
          onEdit={() => {
            setMemberCard(null);
            openSettings("profile");
          }}
        />
      ) : null}

      <Dialog open={notificationsOpen} onOpenChange={setNotificationsOpen}>
        <DialogContent
          size="lg"
          title="Notifications"
          description="Mentions, due dates and meetings from this project."
          footer={
            <>
              <Button
                variant="quiet"
                size="sm"
                disabled={!notifications.length}
                onClick={() => setDismissed((current) => [...current, ...notifications.map((item) => item.id)])}
              >
                Clear all
              </Button>
              <DialogClose asChild>
                <Button variant="secondary" size="sm">Close</Button>
              </DialogClose>
            </>
          }
        >
          <div className="notification-list">
            {notifications.map((item) => (
              <div key={item.id} className="notification">
                <span className="notification__icon" data-kind={item.kind}>
                  <Icon
                    name={
                      item.kind === "mention"
                        ? "at"
                        : item.kind === "due"
                          ? "clock"
                          : item.kind === "mail"
                            ? "inbox"
                            : item.kind === "commit"
                              ? "branch"
                              : item.kind === "issue"
                                ? "alert"
                                : "calendar"
                    }
                    size={14}
                  />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="notification__title">{item.title}</div>
                  <div className="notification__text t-truncate">{item.text}</div>
                </div>
                <span className="t-caption" style={{ flex: "0 0 auto" }}>{item.meta}</span>
              </div>
            ))}
            {!notifications.length ? (
              <div className="empty" style={{ minHeight: 160 }}>
                <span className="empty__icon"><Icon name="inbox" size={18} /></span>
                <span className="empty__title">You’re all caught up</span>
                <span className="empty__text">Mentions, deadlines, GitHub and Gmail will show up here.</span>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
      <UpdateBanner />
      <Toaster theme={prefs.theme} />
      <ConfirmDialog
        open={signOutOpen}
        onOpenChange={setSignOutOpen}
        title="Sign out of PairSpace?"
        description="You can sign back in with GitHub, Google or email. Project files stay on this device."
        confirmLabel="Sign out"
        tone="danger"
        icon={<Icon name="leave" size={17} />}
        onConfirm={() => {
          setSignOutOpen(false);
          void window.pairspace.auth.signOut();
        }}
      />
      <ConfirmDialog
        open={Boolean(removeProject)}
        busy={removingProject}
        onOpenChange={(open) => {
          if (!open && !removingProject) setRemoveProject(null);
        }}
        title={`Remove “${removeProject?.name ?? "this project"}”?`}
        description="This deletes the board, files, chat, meetings and contribution history for everyone. This cannot be undone."
        confirmLabel="Remove project"
        tone="danger"
        icon={<Icon name="trash" size={17} />}
        onConfirm={async () => {
          if (!removeProject || removingProject) return;
          setRemovingProject(true);
          const result = await hub.removeWorkspace(removeProject.id);
          setRemovingProject(false);
          if (!result.ok) {
            toast.error(result.error);
            setRemoveProject(null);
            return;
          }
          toast.success("Project removed");
          setRemoveProject(null);
        }}
      />
    </AppShell>
      </div>
      </ErrorBoundary>
    </TooltipProvider>
  );
}

function NewWorkspaceDialog({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (input: {
    name: string;
    subject: string;
    deadline: string;
    icon?: { file?: File; url?: string };
  }) => void;
}) {
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [deadline, setDeadline] = useState(new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10));
  const [hue, setHue] = useState(projectHues()[0]);
  const [iconUrl, setIconUrl] = useState("");
  const [iconFile, setIconFile] = useState<File | null>(null);
  const iconPreview = useFilePreview(iconFile);

  function submit() {
    if (!name.trim()) return;
    setProjectHue(name.trim(), hue);
    const icon = iconFile
      ? { file: iconFile }
      : iconUrl.trim()
        ? { url: iconUrl.trim() }
        : undefined;
    onCreate({
      name: name.trim(),
      subject: subject.trim() || "No subject yet",
      deadline,
      ...(icon ? { icon } : {}),
    });
    setName("");
    setSubject("");
    setIconUrl("");
    setIconFile(null);
  }

  return (
    <Dialog open={open} onOpenChange={(value) => (value ? undefined : onClose())}>
      <DialogContent
        title="New project"
        description="One space per group assignment. You can invite the rest of the group afterwards."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Cancel</Button>
            </DialogClose>
            <Button size="sm" disabled={!name.trim()} onClick={submit}>Create project</Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="project-avatar-picker">
            <ProjectCover
              name={name || "New project"}
              color={hue}
              src={iconPreview ?? (iconUrl.trim() || null)}
              size={44}
              className="project-avatar-preview"
            />
            <span className="project-avatar-text">
              <span className="field__label">Project avatar</span>
              <span className="t-caption">Pick a colour or add an image.</span>
              <ColorPicker
                value={hue}
                onChange={setHue}
                colors={projectHues()}
                label="Project avatar colour"
              />
            </span>
          </div>
          <div className="field">
            <span className="field__label">Icon image</span>
            <ProjectIconField
              name={name}
              hue={hue}
              url={iconUrl}
              file={iconFile}
              onChange={(next) => {
                setIconUrl(next.url);
                setIconFile(next.file);
              }}
            />
          </div>
          <label className="field">
            <span className="field__label">Project name</span>
            <Input
              autoFocus
              placeholder="Mobile App Sprint"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">Subject</span>
            <Input
              placeholder="CS 3402 · Human Computer Interaction"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
            />
          </label>
          <div className="field">
            <span className="field__label">Deadline</span>
            <StayPicker value={deadline} onChange={setDeadline} label="Deadline" />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
