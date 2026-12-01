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
  GmailResult,
  NativeNotification,
  PairSpaceBridge,
  UpdateState,
  SignInResult,
} from "@pairspace/shared";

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
      const handler = (_event: unknown, code: string) => listener(code);
      ipcRenderer.on("join:code", handler);
      return () => {
        ipcRenderer.off("join:code", handler);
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
};

contextBridge.exposeInMainWorld("pairspace", bridge);
