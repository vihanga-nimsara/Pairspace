export type Member = {
  id: string;
  name: string;
  initials: string;
  hue: string;
  role: string;
  online?: boolean;
  avatarUrl?: string | null;
  /** Public PairSpace ID used to start a direct chat. */
  handle?: string | null;
  /** Short profile note shown on the member card. */
  bio?: string | null;
};

/** Public invite landing page, hosted on Vercel. */
export const INVITE_HOST = "pairspace-gamma.vercel.app";

export function inviteUrl(code: string) {
  return `https://${INVITE_HOST}/join/${encodeURIComponent(code.trim())}`;
}

export type Workspace = {
  id: string;
  name: string;
  subject: string;
  code: string;
  deadline: string; // ISO date
  members: Member[];
  invite: string;
  repo: GithubRepo | null;
  /** Public image for the project icon; null uses the generated colour cover. */
  iconUrl: string | null;
};

export type GithubRepo = {
  owner: string;
  name: string;
  url: string;
  branch: string;
  commits: number;
  lastSync: string;
};

export type GithubCommit = {
  id: string;
  workspaceId: string;
  sha: string;
  message: string;
  author: string;
  when: string;
};

export type ColumnId = "todo" | "progress" | "review" | "done";

export type ChecklistItem = { id: string; text: string; done: boolean };

export type Task = {
  id: string;
  workspaceId: string;
  title: string;
  description?: string;
  column: ColumnId;
  assignee: string;
  due: string;
  priority: "high" | "med" | "low";
  size: "S" | "M" | "L";
  checklist: ChecklistItem[];
};

export type FileVersion = {
  id: string;
  label: string;
  author: string;
  when: string;
  note: string;
};

export type FileComment = {
  id: string;
  fileId: string;
  author: string;
  when: string;
  text: string;
};

export type FileItem = {
  id: string;
  workspaceId: string;
  name: string;
  kind: "doc" | "sheet" | "pdf" | "design" | "code" | "drive" | "github";
  folder: string;
  owner: string;
  updated: string;
  size: string;
  comments: number;
  versions: FileVersion[];
  /** External link (Drive, GitHub or any URL) for link entries. */
  externalUrl?: string | null;
  /** Raw bytes for the live upload path; never persisted or rendered. */
  upload?: File;
};

export type Message = {
  id: string;
  workspaceId: string;
  authorId: string;
  at: string;
  text: string;
  system?: boolean;
};

export type ActionItem = {
  id: string;
  text: string;
  done: boolean;
  taskId?: string;
};

export type Meeting = {
  id: string;
  workspaceId: string;
  title: string;
  when: string;
  duration: number;
  attendees: string[];
  notes: string;
  actionItems: ActionItem[];
};

export const MEMBERS: Member[] = [
  { id: "vihanga", name: "Vihanga Nimsara", initials: "VN", hue: "#3b5cf6", role: "Lead", online: true, handle: "vihanga", bio: "Computer science student. Runs the board, the build and the late-night demo fixes." },
  { id: "maya", name: "Maya Chen", initials: "MC", hue: "#198b43", role: "Design", online: true, handle: "maya", bio: "Product designer. Turns research notes into screens the group can actually ship." },
  { id: "kai", name: "Kai Ito", initials: "KI", hue: "#954c27", role: "Frontend", online: false, handle: "kai", bio: "Frontend. Happiest in the drag interaction and the empty states." },
  { id: "noor", name: "Noor Haddad", initials: "NH", hue: "#623be2", role: "Research", online: false, handle: "noor", bio: "Research and copy. Keeps the test plan honest and the consent flow readable." },
];

export const MEMBER_BY_ID = Object.fromEntries(MEMBERS.map((member) => [member.id, member])) as Record<string, Member>;

/** Live workspaces use auth UUIDs; demo data uses slugs. Check both. */
export function resolveMember(members: Member[] | undefined, id: string): Member | undefined {
  if (!id) return undefined;
  return members?.find((member) => member.id === id) ?? MEMBER_BY_ID[id];
}

export const WORKSPACES: Workspace[] = [
  {
    id: "mobile-sprint",
    name: "Mobile App Sprint",
    subject: "CS 3402 · Human Computer Interaction",
    code: "mob-3402",
    deadline: "2026-12-12",
    members: MEMBERS,
    invite: `${INVITE_HOST}/join/mob-3402`,
    iconUrl: null,
    repo: {
      owner: "pairspace",
      name: "mobile-app",
      url: "https://github.com/pairspace/mobile-app",
      branch: "main",
      commits: 34,
      lastSync: "35 minutes ago",
    },
  },
  {
    id: "data-viz",
    name: "Campus Data Viz",
    subject: "DS 2100 · Data Visualisation",
    code: "ds-2100",
    deadline: "2026-11-28",
    members: MEMBERS.slice(0, 3),
    invite: `${INVITE_HOST}/join/ds-2100`,
    iconUrl: null,
    repo: {
      owner: "vihanga",
      name: "campus-data-viz",
      url: "https://github.com/vihanga/campus-data-viz",
      branch: "main",
      commits: 18,
      lastSync: "Yesterday",
    },
  },
  {
    id: "ethics-essay",
    name: "AI Ethics Essay",
    subject: "PH 1180 · Philosophy of Tech",
    code: "ph-1180",
    deadline: "2026-12-02",
    members: [MEMBERS[0], MEMBERS[3]],
    invite: `${INVITE_HOST}/join/ph-1180`,
    iconUrl: null,
    repo: null,
  },
];

export const REPO_COMMITS: GithubCommit[] = [
  {
    id: "gc1",
    workspaceId: "mobile-sprint",
    sha: "a4f19c2",
    message: "Add drop animation to review column",
    author: "kai",
    when: "35 minutes ago",
  },
  {
    id: "gc2",
    workspaceId: "mobile-sprint",
    sha: "d81b7e0",
    message: "Wire consent copy into the test plan",
    author: "noor",
    when: "2 hours ago",
  },
  {
    id: "gc3",
    workspaceId: "mobile-sprint",
    sha: "3c9e51a",
    message: "Split board card into its own component",
    author: "kai",
    when: "Today",
  },
  {
    id: "gc4",
    workspaceId: "mobile-sprint",
    sha: "f0e2b84",
    message: "Token pass on onboarding screens",
    author: "maya",
    when: "Yesterday",
  },
  {
    id: "gc5",
    workspaceId: "data-viz",
    sha: "9b2d4f1",
    message: "Drop duplicate enrolment rows",
    author: "maya",
    when: "3 hours ago",
  },
  {
    id: "gc6",
    workspaceId: "data-viz",
    sha: "c71a5e9",
    message: "Sketch chart encodings",
    author: "vihanga",
    when: "Yesterday",
  },
];

const checklist = (items: [string, boolean][]) =>
  items.map(([text, done], index) => ({ id: `c${index}`, text, done }));

export const TASKS: Task[] = [
  {
    id: "t1",
    workspaceId: "mobile-sprint",
    title: "Wireframe onboarding flow",
    description: "Three-step welcome with a skip path and a clean handoff into research.",
    column: "done",
    assignee: "maya",
    due: "2026-11-14",
    priority: "high",
    size: "L",
    checklist: checklist([
      ["Three-step welcome", true],
      ["Skip path", true],
      ["Handoff to research", true],
    ]),
  },
  {
    id: "t2",
    workspaceId: "mobile-sprint",
    title: "Usability test script",
    description: "Screener, five task prompts and consent copy for the moderated sessions.",
    column: "review",
    assignee: "noor",
    due: "2026-11-21",
    priority: "high",
    size: "M",
    checklist: checklist([
      ["Screener questions", true],
      ["Five task prompts", true],
      ["Consent copy", false],
    ]),
  },
  {
    id: "t3",
    workspaceId: "mobile-sprint",
    title: "Build the project board screen",
    description: "Kanban columns, drag and drop, task dialog and the contribution summary.",
    column: "progress",
    assignee: "kai",
    due: "2026-11-24",
    priority: "high",
    size: "L",
    checklist: checklist([
      ["Column layout", true],
      ["Drag and drop", false],
      ["Empty states", false],
    ]),
  },
  {
    id: "t4",
    workspaceId: "mobile-sprint",
    title: "Recruit 6 test participants",
    description: "Mixed experience levels; two participants per device class.",
    column: "progress",
    assignee: "noor",
    due: "2026-11-25",
    priority: "med",
    size: "M",
    checklist: checklist([
      ["Post in cohort channel", true],
      ["Book room 4.12", false],
    ]),
  },
  {
    id: "t5",
    workspaceId: "mobile-sprint",
    title: "Set up analytics events",
    description: "Page views, onboarding completion and drop-off points.",
    column: "todo",
    assignee: "vihanga",
    due: "2026-11-29",
    priority: "med",
    size: "S",
    checklist: checklist([["Event schema", false]]),
  },
  {
    id: "t6",
    workspaceId: "mobile-sprint",
    title: "Write the evaluation chapter",
    description: "Method, findings and recommendations for the final report.",
    column: "todo",
    assignee: "maya",
    due: "2026-12-06",
    priority: "high",
    size: "L",
    checklist: checklist([
      ["Method", false],
      ["Findings", false],
      ["Limitations", false],
    ]),
  },
  {
    id: "t7",
    workspaceId: "mobile-sprint",
    title: "Export Figma prototype",
    description: "Interactive prototype for the moderated usability sessions.",
    column: "todo",
    assignee: "kai",
    due: "2026-11-20",
    priority: "low",
    size: "S",
    checklist: checklist([["Link in appendix", false]]),
  },
  {
    id: "t8",
    workspaceId: "mobile-sprint",
    title: "Slide deck outline",
    description: "Ten-slide structure with the demo script and screenshots.",
    column: "review",
    assignee: "vihanga",
    due: "2026-12-09",
    priority: "med",
    size: "M",
    checklist: checklist([
      ["Problem", true],
      ["Demo", true],
      ["Takeaways", false],
    ]),
  },
  {
    id: "t12",
    workspaceId: "mobile-sprint",
    title: "Set up repo, CI and the Figma library",
    description: "Branch protection, typecheck/build CI and shared design tokens.",
    column: "done",
    assignee: "vihanga",
    due: "2026-11-09",
    priority: "med",
    size: "M",
    checklist: checklist([
      ["Repo + branch rules", true],
      ["Figma shared library", true],
    ]),
  },
  {
    id: "t13",
    workspaceId: "mobile-sprint",
    title: "Write the research plan",
    description: "Goals, questions, method and ethics notes for the study.",
    column: "done",
    assignee: "noor",
    due: "2026-11-10",
    priority: "high",
    size: "M",
    checklist: checklist([
      ["Research questions", true],
      ["Method + sample", true],
    ]),
  },
  {
    id: "t14",
    workspaceId: "mobile-sprint",
    title: "Scaffold the app shell",
    description: "Sidebar, tabs, titlebar and the settings shell.",
    column: "done",
    assignee: "kai",
    due: "2026-11-11",
    priority: "high",
    size: "L",
    checklist: checklist([
      ["Routing", true],
      ["Theme tokens", true],
      ["Icons", true],
    ]),
  },
  {
    id: "t15",
    workspaceId: "mobile-sprint",
    title: "Recruit pilot participants",
    description: "Two early testers to catch script and prototype issues.",
    column: "done",
    assignee: "noor",
    due: "2026-11-13",
    priority: "med",
    size: "S",
    checklist: checklist([["Two pilot sessions", true]]),
  },
  {
    id: "t16",
    workspaceId: "mobile-sprint",
    title: "Map the onboarding journey",
    description: "Current-state journey with pain points and opportunities.",
    column: "done",
    assignee: "maya",
    due: "2026-11-12",
    priority: "med",
    size: "S",
    checklist: checklist([["Journey map v1", true]]),
  },
  {
    id: "t9",
    workspaceId: "data-viz",
    title: "Clean enrolment dataset",
    column: "progress",
    assignee: "maya",
    due: "2026-11-22",
    priority: "high",
    size: "M",
    checklist: checklist([["Drop duplicates", true], ["Normalise dates", false]]),
  },
  {
    id: "t10",
    workspaceId: "data-viz",
    title: "Choose chart encodings",
    column: "todo",
    assignee: "vihanga",
    due: "2026-11-24",
    priority: "med",
    size: "S",
    checklist: checklist([["Sketch three options", false]]),
  },
  {
    id: "t11",
    workspaceId: "ethics-essay",
    title: "Annotated bibliography",
    column: "done",
    assignee: "noor",
    due: "2026-11-16",
    priority: "high",
    size: "M",
    checklist: checklist([["Eight sources", true]]),
  },
];

export const FILES: FileItem[] = [
  {
    id: "f1",
    workspaceId: "mobile-sprint",
    name: "Usability test plan.docx",
    kind: "doc",
    folder: "Research",
    owner: "noor",
    updated: "2 hours ago",
    size: "84 KB",
    comments: 6,
    versions: [
      { id: "v3", label: "v3", author: "noor", when: "2 hours ago", note: "Added consent copy and the screener." },
      { id: "v2", label: "v2", author: "maya", when: "Yesterday", note: "Tightened the task prompts." },
      { id: "v1", label: "v1", author: "noor", when: "3 days ago", note: "First draft." },
    ],
  },
  {
    id: "f2",
    workspaceId: "mobile-sprint",
    name: "Onboarding flow.fig",
    kind: "design",
    folder: "Design",
    owner: "maya",
    updated: "Yesterday",
    size: "12.4 MB",
    comments: 11,
    versions: [
      { id: "v5", label: "v5", author: "maya", when: "Yesterday", note: "Skip path and empty states." },
      { id: "v4", label: "v4", author: "kai", when: "2 days ago", note: "Handoff annotations." },
    ],
  },
  {
    id: "f3",
    workspaceId: "mobile-sprint",
    name: "screen-board.tsx",
    kind: "code",
    folder: "Code",
    owner: "kai",
    updated: "35 minutes ago",
    size: "18 KB",
    comments: 3,
    versions: [
      { id: "v9", label: "v9", author: "kai", when: "35 minutes ago", note: "Column drag handlers." },
      { id: "v8", label: "v8", author: "kai", when: "Today", note: "Card component split out." },
    ],
  },
  {
    id: "f4",
    workspaceId: "mobile-sprint",
    name: "Study notes",
    kind: "drive",
    folder: "Links",
    owner: "vihanga",
    updated: "3 days ago",
    size: "Google Drive",
    comments: 0,
    versions: [{ id: "v1", label: "link", author: "vihanga", when: "3 days ago", note: "Linked folder." }],
  },
  {
    id: "f5",
    workspaceId: "mobile-sprint",
    name: "pairspace/mobile-app",
    kind: "github",
    folder: "Links",
    owner: "kai",
    updated: "35 minutes ago",
    size: "GitHub",
    comments: 2,
    versions: [{ id: "v1", label: "link", author: "kai", when: "1 week ago", note: "Linked repository." }],
  },
  {
    id: "f6",
    workspaceId: "mobile-sprint",
    name: "Participant tracker.xlsx",
    kind: "sheet",
    folder: "Research",
    owner: "noor",
    updated: "5 hours ago",
    size: "42 KB",
    comments: 1,
    versions: [
      { id: "v4", label: "v4", author: "noor", when: "5 hours ago", note: "Four sessions booked." },
      { id: "v3", label: "v3", author: "noor", when: "Yesterday", note: "Added availability." },
    ],
  },
  {
    id: "f7",
    workspaceId: "mobile-sprint",
    name: "Final report.pdf",
    kind: "pdf",
    folder: "Report",
    owner: "vihanga",
    updated: "1 week ago",
    size: "2.1 MB",
    comments: 0,
    versions: [{ id: "v1", label: "v1", author: "vihanga", when: "1 week ago", note: "Outline only." }],
  },
];

export const FILE_COMMENTS: FileComment[] = [
  {
    id: "fc1",
    fileId: "f1",
    author: "maya",
    when: "1 hour ago",
    text: "Section 3 reads well. Can we add a line about recording consent before the warm-up task?",
  },
  {
    id: "fc2",
    fileId: "f1",
    author: "vihanga",
    when: "42 minutes ago",
    text: "Good catch. Noor, add it to the consent copy and I'll re-read before Thursday.",
  },
  {
    id: "fc3",
    fileId: "f2",
    author: "kai",
    when: "Yesterday",
    text: "The skip path needs a back affordance on step 2. Otherwise the handoff is clean.",
  },
  {
    id: "fc4",
    fileId: "f3",
    author: "maya",
    when: "20 minutes ago",
    text: "Drag works on trackpad now. Empty state colour should use the muted token, not pure grey.",
  },
  {
    id: "fc5",
    fileId: "f6",
    author: "vihanga",
    when: "4 hours ago",
    text: "Four sessions booked. Two more slots on Friday if we still need them.",
  },
];

export const MESSAGES: Message[] = [
  { id: "m1", workspaceId: "mobile-sprint", authorId: "vihanga", at: "09:12", text: "Morning. Deadline is the 12th, so the evaluation chapter needs to be drafted before the demo." },
  { id: "m2", workspaceId: "mobile-sprint", authorId: "maya", at: "09:14", text: "@kai the board screen is the demo centrepiece — how is the drag interaction going?" },
  { id: "m3", workspaceId: "mobile-sprint", authorId: "kai", at: "09:31", text: "Column moves work. I still need the drop animation and the empty state for Review." },
  { id: "m4", workspaceId: "mobile-sprint", authorId: "noor", at: "09:40", text: "Consent copy is in the test plan, v3. @vihanga can you check the screener before I send it out?" },
  { id: "m5", workspaceId: "mobile-sprint", authorId: "vihanga", at: "09:47", text: "Looks good. I moved \"Recruit 6 participants\" to In progress and booked room 4.12 for Thursday." },
  { id: "m6", workspaceId: "mobile-sprint", authorId: "maya", at: "10:02", text: "I'll take the findings section once the sessions are done. Adding it to the board now." },
];

export const MEETINGS: Meeting[] = [
  {
    id: "mt1",
    workspaceId: "mobile-sprint",
    title: "Usability test dry run",
    when: "2026-11-21T14:00:00",
    duration: 60,
    attendees: ["vihanga", "maya", "noor"],
    notes:
      "Walk through the script once with a lab member.\nTime each prompt and check the consent wording out loud.",
    actionItems: [
      { id: "a1", text: "Print consent forms", done: true },
      { id: "a2", text: "Charge the recording kit", done: false },
      { id: "a3", text: "Add empty state to Review column", done: false, taskId: "t3" },
    ],
  },
  {
    id: "mt2",
    workspaceId: "mobile-sprint",
    title: "Sprint review with tutor",
    when: "2026-11-26T11:30:00",
    duration: 30,
    attendees: MEMBERS.map((member) => member.id),
    notes: "Show the board, the onboarding prototype and the first analytics events.",
    actionItems: [{ id: "a4", text: "Send agenda to tutor", done: false }],
  },
  {
    id: "mt3",
    workspaceId: "data-viz",
    title: "Dataset check-in",
    when: "2026-11-22T10:00:00",
    duration: 45,
    attendees: ["vihanga", "maya"],
    notes: "Decide how to handle the missing 2024 rows.",
    actionItems: [{ id: "a5", text: "Document the cleaning rules", done: false, taskId: "t9" }],
  },
];

export const COLUMNS: { id: ColumnId; label: string }[] = [
  { id: "todo", label: "To do" },
  { id: "progress", label: "In progress" },
  { id: "review", label: "Review" },
  { id: "done", label: "Done" },
];

export type Milestone = {
  id: string;
  workspaceId: string;
  title: string;
  owner: string;
  start: string;
  end: string;
  progress: number;
};

export const MILESTONES: Milestone[] = [
  {
    id: "ms1",
    workspaceId: "mobile-sprint",
    title: "Research & usability testing",
    owner: "noor",
    start: "2026-11-03",
    end: "2026-11-25",
    progress: 68,
  },
  {
    id: "ms2",
    workspaceId: "mobile-sprint",
    title: "Prototype build",
    owner: "kai",
    start: "2026-11-09",
    end: "2026-12-01",
    progress: 42,
  },
  {
    id: "ms3",
    workspaceId: "mobile-sprint",
    title: "Evaluation chapter",
    owner: "maya",
    start: "2026-11-20",
    end: "2026-12-08",
    progress: 8,
  },
  {
    id: "ms4",
    workspaceId: "mobile-sprint",
    title: "Final report & demo",
    owner: "vihanga",
    start: "2026-12-05",
    end: "2026-12-12",
    progress: 0,
  },
  {
    id: "ms5",
    workspaceId: "data-viz",
    title: "Dataset cleaned",
    owner: "maya",
    start: "2026-11-10",
    end: "2026-11-22",
    progress: 55,
  },
  {
    id: "ms6",
    workspaceId: "data-viz",
    title: "Charts & write-up",
    owner: "vihanga",
    start: "2026-11-20",
    end: "2026-11-28",
    progress: 10,
  },
  {
    id: "ms7",
    workspaceId: "ethics-essay",
    title: "Literature review",
    owner: "noor",
    start: "2026-11-06",
    end: "2026-11-18",
    progress: 100,
  },
  {
    id: "ms8",
    workspaceId: "ethics-essay",
    title: "Final draft",
    owner: "vihanga",
    start: "2026-11-18",
    end: "2026-12-02",
    progress: 22,
  },
];

export const FILE_KINDS: Record<FileItem["kind"], { label: string; icon: "file" | "sheet" | "pdf" | "design" | "code" | "cloud" | "github" }> = {
  doc: { label: "Document", icon: "file" },
  sheet: { label: "Spreadsheet", icon: "sheet" },
  pdf: { label: "PDF", icon: "pdf" },
  design: { label: "Design", icon: "design" },
  code: { label: "Code", icon: "code" },
  drive: { label: "Google Drive", icon: "cloud" },
  github: { label: "GitHub", icon: "github" },
};

export function kindForName(name: string): FileItem["kind"] {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["xls", "xlsx", "csv", "numbers"].includes(ext)) return "sheet";
  if (ext === "pdf") return "pdf";
  if (["fig", "sketch", "xd", "psd"].includes(ext)) return "design";
  if (["ts", "tsx", "js", "jsx", "py", "json", "md", "html", "css", "sql", "sh"].includes(ext)) return "code";
  return "doc";
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const ACTIVITY_WEEKS = [
  { label: "W1", tasks: 1, files: 2, comments: 4, meetings: 1 },
  { label: "W2", tasks: 2, files: 1, comments: 6, meetings: 0 },
  { label: "W3", tasks: 3, files: 3, comments: 9, meetings: 1 },
  { label: "W4", tasks: 2, files: 2, comments: 7, meetings: 1 },
  { label: "W5", tasks: 4, files: 4, comments: 12, meetings: 2 },
  { label: "W6", tasks: 3, files: 2, comments: 8, meetings: 1 },
];

export const SIZE_WEIGHT: Record<Task["size"], number> = { S: 1, M: 2, L: 3 };

export type Contribution = {
  member: Member;
  done: number;
  taskPoints: number;
  files: number;
  comments: number;
  attendance: number;
  weight: number;
  share: number;
};

/**
 * Contribution weight = completed task points (S/M/L) + files + comments + meetings.
 * The share is the member's percentage of the whole group's weight, so the bars add up.
 */
export function calculateContributions(
  members: Member[],
  tasks: Task[],
  files: FileItem[],
  meetings: Meeting[],
  commentsByMember: Record<string, number> = {},
): Contribution[] {
  const done = tasks.filter((task) => task.column === "done");

  const rows = members.map((member) => {
    const memberTasks = done.filter((task) => task.assignee === member.id);
    const taskPoints = memberTasks.reduce((sum, task) => sum + SIZE_WEIGHT[task.size], 0);
    const memberFiles = files.filter(
      (file) => file.owner === member.id && file.kind !== "drive" && file.kind !== "github",
    ).length;
    const comments = commentsByMember[member.id] ?? 0;
    const attendance = meetings.filter((meeting) => meeting.attendees.includes(member.id)).length;
    const weight = taskPoints * 10 + memberFiles * 3 + comments + attendance * 4;
    return {
      member,
      done: memberTasks.length,
      taskPoints,
      files: memberFiles,
      comments,
      attendance,
      weight,
      share: 0,
    };
  });

  const total = rows.reduce((sum, row) => sum + row.weight, 0) || 1;
  return rows
    .map((row) => ({ ...row, share: Math.round((row.weight / total) * 100) }))
    .sort((a, b) => b.weight - a.weight);
}

export function now() {
  const date = new Date();
  date.setHours(9, 0, 0, 0);
  return date;
}

/** "Just now", "3h ago", "5d ago" · used by GitHub evidence. */
export function timeAgo(iso: string | null) {
  if (!iso) return "Never";
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "Never";
  const diff = Math.max(0, Date.now() - then);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function daysUntil(iso: string) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const target = new Date(`${iso}T00:00:00`);
  return Math.round((target.getTime() - start.getTime()) / 86_400_000);
}

export function dueLabel(iso: string) {
  const days = daysUntil(iso);
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `${formatDeadline(iso)} · ${days}d`;
}

export function formatDeadline(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatLongDate(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatMeeting(when: string) {
  const date = new Date(when);
  return {
    day: date.getDate().toString().padStart(2, "0"),
    month: date.toLocaleDateString("en-US", { month: "short" }),
    time: date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
    weekday: date.toLocaleDateString("en-US", { weekday: "short" }),
    full: date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }),
  };
}

export function timeNow() {
  return new Date().toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" });
}

export function mentionParts(text: string) {
  const parts: { text: string; mention: boolean }[] = [];
  const regex = /@([a-z]+)/gi;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text))) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), mention: false });
    parts.push({ text: match[0], mention: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), mention: false });
  return parts;
}

export function mentionName(text: string) {
  const names = MEMBERS.map((member) => member.name.split(" ")[0].toLowerCase());
  const match = text.match(/@([a-z]+)/i);
  if (!match) return null;
  return names.includes(match[1].toLowerCase()) ? match[1].toLowerCase() : null;
}
