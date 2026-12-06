import { z } from "zod";

/* -----------------------------------------------------------------------------
   Auth contract
   The renderer only ever sees the mapped user, never a token. Tokens live in the
   main process (encrypted at rest) and are refreshed there.
----------------------------------------------------------------------------- */

export const authProviderSchema = z.enum(["github", "google"]);
export type AuthProvider = z.infer<typeof authProviderSchema>;

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
export const otpSchema = z.string().trim().regex(/^\d{6}$/);

export type AuthUser = {
  id: string;
  email: string | null;
  name: string;
  avatarUrl: string | null;
  /** GitHub login when the account was created with GitHub. */
  login?: string | null;
  /** Supabase auth provider: "github", "google" or "email". */
  provider?: string | null;
};

/* -----------------------------------------------------------------------------
   GitHub evidence (fetched in main so the provider token never reaches the DOM)
----------------------------------------------------------------------------- */

export type GithubRepoSummary = {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  htmlUrl: string;
  description: string | null;
  language: string | null;
  pushedAt: string | null;
  updatedAt: string | null;
  stars: number;
  defaultBranch: string;
};

export type GithubRepoDetail = GithubRepoSummary & {
  commits: GithubCommitSummary[];
};

export type GithubRepoDetailResult =
  | { ok: true; data: GithubRepoDetail }
  | { ok: false; error: string };

export type GithubCommitSummary = {
  sha: string;
  shortSha: string;
  message: string;
  repo: string;
  url: string;
  authorLogin: string | null;
  authorAvatarUrl: string | null;
  date: string;
};

export type GithubIssueSummary = {
  id: number;
  number: number;
  title: string;
  repo: string;
  url: string;
  labels: string[];
  authorLogin: string | null;
  updatedAt: string;
};

export type GithubDay = { date: string; count: number };

export type GithubActivity = {
  login: string;
  name: string | null;
  avatarUrl: string | null;
  profileUrl: string;
  publicRepos: number;
  followers: number;
  repos: GithubRepoSummary[];
  commits: GithubCommitSummary[];
  /** Open issues assigned to the account, most recently updated first. */
  issues: GithubIssueSummary[];
  /** Contribution counts for the last 371 days, oldest first. */
  days: GithubDay[];
  totalContributions: number;
  lastCommitAt: string | null;
  /** Whether private repositories were visible to the token. */
  includesPrivate: boolean;
};

export type GithubActivityResult =
  | { ok: true; data: GithubActivity }
  | { ok: false; error: string };

/* -----------------------------------------------------------------------------
   Gmail (fetched in main so the Google provider token never reaches the DOM)
----------------------------------------------------------------------------- */

export type GmailAccount = {
  email: string;
  name: string | null;
  avatarUrl: string | null;
};

export type GmailMessageSummary = {
  id: string;
  threadId: string;
  from: string;
  fromName: string;
  subject: string;
  snippet: string;
  date: string;
  unread: boolean;
  /** Sender photo (Gravatar) or their domain's favicon, as a data URL. */
  avatarUrl: string | null;
};

export type GmailInbox = {
  account: GmailAccount;
  messages: GmailMessageSummary[];
};

export type GmailMessage = GmailMessageSummary & {
  to: string;
  body: string;
  bodyType: "text" | "html";
};

export type GmailResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/* -----------------------------------------------------------------------------
   Cal.com
----------------------------------------------------------------------------- */

export type CalAccount = {
  username: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  timeZone: string | null;
};

export type CalEventType = {
  id: number;
  title: string;
  slug: string;
  length: number;
  description: string | null;
  url: string;
};

export type CalBookingAttendee = { name: string; email: string };

export type CalBooking = {
  uid: string;
  title: string;
  start: string;
  end: string;
  status: string;
  attendees: CalBookingAttendee[];
  meetingUrl: string | null;
};

export type CalResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type CalState = {
  connected: boolean;
  account: CalAccount | null;
};

/* -----------------------------------------------------------------------------
   Native notifications + auto updates
----------------------------------------------------------------------------- */

export type NativeNotification = {
  title: string;
  body: string;
  kind?: "chat" | "dm" | "mail" | "github";
  threadId?: string;
  /** Show even when the app window is focused (used by the Settings test). */
  force?: boolean;
};

export type UpdateState = {
  status: "idle" | "checking" | "available" | "downloading" | "downloaded" | "none" | "error";
  current: string;
  version?: string;
  /** Release notes from the published GitHub release, plain text. */
  notes?: string;
  error?: string;
};

export type AuthState =
  | { status: "loading" }
  | { status: "unconfigured" }
  | { status: "signed-out"; reason?: "placeholder"; devAuth?: boolean }
  | { status: "signed-in"; user: AuthUser };

export type SignInResult = { ok: true } | { ok: false; error: string };

/** Local Gmail refresh configuration: Google OAuth client + stored refresh token. */
export type GmailRefreshStatus = {
  /** A Google OAuth client secret is stored on this device. */
  configured: boolean;
  /** A provider refresh token was captured at sign-in. */
  hasRefreshToken: boolean;
  /** Both are present, so Gmail can refresh without a reconnect. */
  ready: boolean;
  clientId: string;
};

/* -----------------------------------------------------------------------------
   Window chrome contract (frameless window, custom titlebar)
----------------------------------------------------------------------------- */

export type WindowBridge = {
  minimize(): void;
  toggleMaximize(): void;
  close(): void;
  isMaximized(): Promise<boolean>;
  /** Interface scale, 0.75 – 1.5. */
  setZoom(factor: number): void;
  /** Returns an unsubscribe function. */
  onMaximizedChange(listener: (maximized: boolean) => void): () => void;
};

/* -----------------------------------------------------------------------------
   IPC surface (window.pairspace)
----------------------------------------------------------------------------- */

export type PairSpaceBridge = {
  platform: string;
  versions: { electron: string; chrome: string; node: string };
  supabase: { url: string; anonKey: string };
  window: WindowBridge;
  auth: {
    getState(): Promise<AuthState>;
    getAccessToken(): Promise<string | null>;
    onTokenChange(listener: (token: string | null) => void): () => void;
    signIn(provider: AuthProvider): Promise<SignInResult>;
    /** Link a Google identity (Gmail scopes) to the signed-in account without switching users. */
    connectGoogle(): Promise<SignInResult>;
    /** Link a GitHub identity to the signed-in account without switching users. */
    connectGithub(): Promise<SignInResult>;
    /** Whether Gmail can refresh its access token without a reconnect. */
    gmailRefreshStatus(): Promise<GmailRefreshStatus>;
    /** Store the Google OAuth client secret on this device (encrypted). */
    setGmailClientSecret(secret: string): Promise<SignInResult>;
    clearGmailClientSecret(): Promise<void>;
    signInWithEmail(email: string): Promise<SignInResult>;
    verifyEmailCode(email: string, token: string): Promise<SignInResult>;
    /** Placeholder credentials + unpackaged build only. No Supabase session. */
    signInAsDev(): Promise<SignInResult>;
    signOut(): Promise<void>;
    /** Returns an unsubscribe function. The listener fires immediately with current state. */
    onChange(listener: (state: AuthState) => void): () => void;
  };
  github: {
    /** Repos, recent commits and the contribution calendar for the signed-in GitHub account. */
    activity(force?: boolean): Promise<GithubActivityResult>;
    /** Detail + recent commits for one repository, on demand. */
    repo(owner: string, name: string): Promise<GithubRepoDetailResult>;
  };
  gmail: {
    inbox(force?: boolean): Promise<GmailResult<GmailInbox>>;
    message(id: string): Promise<GmailResult<GmailMessage>>;
    send(input: { to: string; subject: string; body: string }): Promise<GmailResult<{ id: string }>>;
  };
  cal: {
    state(): Promise<CalState>;
    connect(apiKey: string): Promise<CalResult<CalAccount>>;
    disconnect(): Promise<void>;
    eventTypes(): Promise<CalResult<CalEventType[]>>;
    bookings(): Promise<CalResult<CalBooking[]>>;
  };
  notify: {
    show(input: NativeNotification): Promise<boolean>;
    onOpen(listener: (input: NativeNotification) => void): () => void;
  };
  /** Deep links such as pairspace://join/<code> from the invite page. */
  join: {
    onCode(listener: (code: string) => void): () => void;
  };
  updates: {
    state(): Promise<UpdateState>;
    check(): Promise<void>;
    install(): Promise<void>;
    onState(listener: (state: UpdateState) => void): () => void;
  };
  /** F1 Paddock blog publisher (separate Supabase project from PairSpace). */
  paddock: {
    status(): Promise<PaddockStatus>;
    signIn(email: string, password: string): Promise<PaddockResult<PaddockStatus>>;
    signOut(): Promise<void>;
    list(): Promise<PaddockResult<PaddockPost[]>>;
    save(input: PaddockInput): Promise<PaddockResult<PaddockPost>>;
    remove(id: string): Promise<PaddockResult<null>>;
    upload(input: PaddockUploadInput): Promise<PaddockResult<{ url: string }>>;
    webPosts(): Promise<PaddockResult<PaddockWebPost[]>>;
    team(): Promise<PaddockResult<PaddockTeamMember[]>>;
    setRole(email: string, role: PaddockRole | "none"): Promise<PaddockResult<PaddockTeamMember>>;
  };
};

/* -----------------------------------------------------------------------------
   F1 Paddock blog (public.blogs in the website's Supabase project)
----------------------------------------------------------------------------- */

/** Editors write drafts and submit them; admins review and publish. */
export type PaddockRole = "admin" | "editor";

export type PaddockStatus = {
  configured: boolean;
  signedIn: boolean;
  email: string | null;
  role: PaddockRole | null;
  siteUrl: string;
};

export type PaddockPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  image: string | null;
  author: string | null;
  published: boolean;
  author_id: string | null;
  submitted_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
};

export type PaddockInput = {
  id: string | null;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  image: string;
  author: string;
  published: boolean;
  /** Editor action: mark the draft as waiting for an admin review. */
  submitForReview?: boolean;
  /** Admin action: clear the review flag and leave a note for the editor. */
  sendBack?: boolean;
  reviewNote?: string;
};

export type PaddockTeamMember = {
  id: string;
  email: string;
  role: PaddockRole | "none";
};

export type PaddockUploadInput = {
  name: string;
  type: string;
  bytes: ArrayBuffer;
};

/** A story card scraped from the public website (read-only). */
export type PaddockWebPost = {
  slug: string;
  title: string;
  excerpt: string;
  image: string | null;
  date: string | null;
  readTime: string | null;
  url: string;
};

export type PaddockResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };
