import { contextBridge, ipcRenderer } from "electron";
import type {
  AuthProvider,
  CalAccount,
  CalBooking,
  CalEventType,
  CalResult,
  CalState,
  AuthState,
  GithubActivityResult,
  GithubRepoDetailResult,
  GmailInbox,
  GmailMessage,
  GmailRefreshStatus,
  GmailResult,
  NativeNotification,
  PairSpaceBridge,
  PaddockInput,
  PaddockPost,
  PaddockResult,
  PaddockRole,
  PaddockStatus,
  PaddockTeamMember,
  PaddockUploadInput,
  PaddockWebPost,
  UpdateState,
  SignInResult,
} from "@pairspace/shared";

// Deep links can arrive before React subscribes; buffer them in the preload.
const joinListeners = new Set<(code: string) => void>();
const pendingJoinCodes: string[] = [];

ipcRenderer.on("join:code", (_event, code: unknown) => {
  if (typeof code !== "string" || !code) return;
  if (joinListeners.size === 0) {
    pendingJoinCodes.push(code);
    return;
  }
  for (const listener of joinListeners) listener(code);
});

const bridge: PairSpaceBridge = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  supabase: {
    url: process.env.SUPABASE_URL ?? "",
    anonKey: process.env.SUPABASE_ANON_KEY ?? "",
  },
  window: {
    minimize: () => ipcRenderer.send("window:minimize"),
    toggleMaximize: () => ipcRenderer.send("window:toggle-maximize"),
    close: () => ipcRenderer.send("window:close"),
    isMaximized: () => ipcRenderer.invoke("window:is-maximized") as Promise<boolean>,
    setZoom: (factor: number) => ipcRenderer.send("window:set-zoom", factor),
    onMaximizedChange: (listener: (maximized: boolean) => void) => {
      const handler = (_event: unknown, maximized: boolean) => listener(maximized);
      ipcRenderer.on("window:maximized", handler);
      return () => {
        ipcRenderer.off("window:maximized", handler);
      };
    },
  },
  auth: {
    getState: () => ipcRenderer.invoke("auth:state") as Promise<AuthState>,
    getAccessToken: () => ipcRenderer.invoke("auth:access-token") as Promise<string | null>,
    onTokenChange: (listener: (token: string | null) => void) => {
      const handler = (_event: unknown, token: string | null) => listener(token);
      ipcRenderer.on("auth:token-changed", handler);
      return () => {
        ipcRenderer.off("auth:token-changed", handler);
      };
    },
    signIn: (provider: AuthProvider) =>
      ipcRenderer.invoke("auth:sign-in", provider) as Promise<SignInResult>,
    connectGoogle: () =>
      ipcRenderer.invoke("auth:connect-google") as Promise<SignInResult>,
    connectGithub: () =>
      ipcRenderer.invoke("auth:connect-github") as Promise<SignInResult>,
    gmailRefreshStatus: () =>
      ipcRenderer.invoke("auth:gmail-refresh-status") as Promise<GmailRefreshStatus>,
    setGmailClientSecret: (secret: string) =>
      ipcRenderer.invoke("auth:set-gmail-secret", secret) as Promise<SignInResult>,
    clearGmailClientSecret: () =>
      ipcRenderer.invoke("auth:clear-gmail-secret") as Promise<void>,
    signInWithEmail: (email: string) =>
      ipcRenderer.invoke("auth:email", email) as Promise<SignInResult>,
    verifyEmailCode: (email: string, token: string) =>
      ipcRenderer.invoke("auth:verify", email, token) as Promise<SignInResult>,
    signInAsDev: () => ipcRenderer.invoke("auth:dev-sign-in") as Promise<SignInResult>,
    signOut: () => ipcRenderer.invoke("auth:sign-out") as Promise<void>,
    onChange: (listener: (state: AuthState) => void) => {
      const handler = (_event: unknown, state: AuthState) => listener(state);
      ipcRenderer.on("auth:changed", handler);
      return () => {
        ipcRenderer.off("auth:changed", handler);
      };
    },
  },
  github: {
    activity: (force?: boolean) =>
      ipcRenderer.invoke("github:activity", force === true) as Promise<GithubActivityResult>,
    repo: (owner: string, name: string) =>
      ipcRenderer.invoke("github:repo", owner, name) as Promise<GithubRepoDetailResult>,
  },
  notify: {
    show: (input: NativeNotification) =>
      ipcRenderer.invoke("notify:show", input) as Promise<boolean>,
    onOpen: (listener: (input: NativeNotification) => void) => {
      const handler = (_event: unknown, input: NativeNotification) => listener(input);
      ipcRenderer.on("notify:open", handler);
      return () => {
        ipcRenderer.off("notify:open", handler);
      };
    },
  },
  join: {
    onCode: (listener: (code: string) => void) => {
      joinListeners.add(listener);
      // Deliver a link that arrived while the page was still booting.
      if (pendingJoinCodes.length) {
        const queued = pendingJoinCodes.splice(0);
        for (const code of queued) listener(code);
      }
      return () => {
        joinListeners.delete(listener);
      };
    },
  },
  updates: {
    state: () => ipcRenderer.invoke("updates:state") as Promise<UpdateState>,
    check: () => ipcRenderer.invoke("updates:check") as Promise<void>,
    install: () => ipcRenderer.invoke("updates:install") as Promise<void>,
    onState: (listener: (state: UpdateState) => void) => {
      const handler = (_event: unknown, state: UpdateState) => listener(state);
      ipcRenderer.on("updates:state", handler);
      return () => {
        ipcRenderer.off("updates:state", handler);
      };
    },
  },
  cal: {
    state: () => ipcRenderer.invoke("cal:state") as Promise<CalState>,
    connect: (apiKey: string) =>
      ipcRenderer.invoke("cal:connect", apiKey) as Promise<CalResult<CalAccount>>,
    disconnect: () => ipcRenderer.invoke("cal:disconnect") as Promise<void>,
    eventTypes: () =>
      ipcRenderer.invoke("cal:event-types") as Promise<CalResult<CalEventType[]>>,
    bookings: () => ipcRenderer.invoke("cal:bookings") as Promise<CalResult<CalBooking[]>>,
  },
  gmail: {
    inbox: (force?: boolean) =>
      ipcRenderer.invoke("gmail:inbox", force === true) as Promise<GmailResult<GmailInbox>>,
    message: (id: string) =>
      ipcRenderer.invoke("gmail:message", id) as Promise<GmailResult<GmailMessage>>,
    send: (input: { to: string; subject: string; body: string }) =>
      ipcRenderer.invoke("gmail:send", input) as Promise<GmailResult<{ id: string }>>,
  },
  paddock: {
    status: () => ipcRenderer.invoke("paddock:status") as Promise<PaddockStatus>,
    signIn: (email: string, password: string) =>
      ipcRenderer.invoke("paddock:sign-in", email, password) as Promise<
        PaddockResult<PaddockStatus>
      >,
    signOut: () => ipcRenderer.invoke("paddock:sign-out") as Promise<void>,
    list: () => ipcRenderer.invoke("paddock:list") as Promise<PaddockResult<PaddockPost[]>>,
    save: (input: PaddockInput) =>
      ipcRenderer.invoke("paddock:save", input) as Promise<PaddockResult<PaddockPost>>,
    remove: (id: string) =>
      ipcRenderer.invoke("paddock:remove", id) as Promise<PaddockResult<null>>,
    upload: (input: PaddockUploadInput) =>
      ipcRenderer.invoke("paddock:upload", input) as Promise<PaddockResult<{ url: string }>>,
    webPosts: () =>
      ipcRenderer.invoke("paddock:web-posts") as Promise<PaddockResult<PaddockWebPost[]>>,
    team: () =>
      ipcRenderer.invoke("paddock:team") as Promise<PaddockResult<PaddockTeamMember[]>>,
    setRole: (email: string, role: PaddockRole | "none") =>
      ipcRenderer.invoke("paddock:set-role", email, role) as Promise<
        PaddockResult<PaddockTeamMember>
      >,
  },
};

contextBridge.exposeInMainWorld("pairspace", bridge);
