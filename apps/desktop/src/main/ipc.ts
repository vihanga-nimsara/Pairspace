import { BrowserWindow, Notification, ipcMain, nativeImage } from "electron";
import { join } from "node:path";
import { authProviderSchema } from "@pairspace/shared";
import {
  getAuthState,
  getAccessToken,
  connectGoogle,
  connectGithub,
  clearGmailClientSecret,
  getGmailRefreshStatus,
  onAuthState,
  onTokenChange,
  setGmailClientSecret,
  signIn,
  signInAsDev,
  signInWithEmail,
  signOut,
  verifyEmailCode,
  whenAuthReady,
} from "./auth";
import { loadGithubActivity, loadRepoCommits } from "./github";
import { loadGmailInbox, loadGmailMessage, sendGmail } from "./gmail";
import { connectCal, disconnectCal, getCalState, loadCalBookings, loadCalEventTypes } from "./calcom";

let windowRegistered = false;
let authRegistered = false;
const activeNotifications = new Set<Notification>();

export function registerWindowIpc() {
  if (windowRegistered) return;
  windowRegistered = true;

  ipcMain.on("window:minimize", (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize();
  });

  ipcMain.on("window:toggle-maximize", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });

  ipcMain.on("window:close", (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close();
  });

  ipcMain.handle("window:is-maximized", (event) => {
    return BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false;
  });

  ipcMain.on("window:set-zoom", (event, factor: unknown) => {
    if (typeof factor !== "number" || !Number.isFinite(factor)) return;
    event.sender.setZoomFactor(Math.min(1.5, Math.max(0.75, factor)));
  });
}

export function registerAuthIpc() {
  if (authRegistered) return;
  authRegistered = true;

  ipcMain.handle("auth:access-token", async () => {
    await whenAuthReady();
    return getAccessToken();
  });

  onTokenChange((token) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send("auth:token-changed", token);
    }
  });

  ipcMain.handle("auth:state", async () => {
    await whenAuthReady();
    return getAuthState();
  });

  ipcMain.handle("auth:sign-in", async (_event, provider: unknown) => {
    const parsed = authProviderSchema.safeParse(provider);
    if (!parsed.success) return { ok: false, error: "Unsupported sign-in provider." };
    return signIn(parsed.data);
  });

  ipcMain.handle("auth:email", async (_event, email: unknown) => {
    if (typeof email !== "string") return { ok: false, error: "Enter a valid email address." };
    return signInWithEmail(email);
  });

  ipcMain.handle("auth:verify", async (_event, email: unknown, token: unknown) => {
    if (typeof email !== "string" || typeof token !== "string") {
      return { ok: false, error: "Enter a valid email and code." };
    }
    return verifyEmailCode(email, token);
  });

  ipcMain.handle("auth:sign-out", () => signOut());

  ipcMain.handle("auth:dev-sign-in", () => signInAsDev());

  ipcMain.handle("auth:connect-google", async () => {
    await whenAuthReady();
    return connectGoogle();
  });

  ipcMain.handle("auth:connect-github", async () => {
    await whenAuthReady();
    return connectGithub();
  });

  ipcMain.handle("auth:gmail-refresh-status", async () => {
    await whenAuthReady();
    return getGmailRefreshStatus();
  });

  ipcMain.handle("auth:set-gmail-secret", async (_event, secret: unknown) => {
    await whenAuthReady();
    if (typeof secret !== "string") {
      return { ok: false, error: "Paste the Google OAuth client secret." };
    }
    return setGmailClientSecret(secret);
  });

  ipcMain.handle("auth:clear-gmail-secret", async () => {
    await whenAuthReady();
    await clearGmailClientSecret();
  });

  ipcMain.handle("github:activity", async (_event, force: unknown) => {
    await whenAuthReady();
    return loadGithubActivity(force === true);
  });

  ipcMain.handle("github:repo", async (_event, owner: unknown, name: unknown) => {
    await whenAuthReady();
    if (typeof owner !== "string" || typeof name !== "string") {
      return { ok: false, error: "Invalid repository." };
    }
    return loadRepoCommits(owner, name);
  });

  ipcMain.handle("notify:show", (event, input: unknown) => {
    const value = input as
      | { title?: unknown; body?: unknown; kind?: unknown; threadId?: unknown; force?: unknown }
      | null;
    if (!value || typeof value.title !== "string" || typeof value.body !== "string") return false;

    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) {
      console.warn("[notify] no window for notification");
      return false;
    }
    if (!Notification.isSupported()) {
      console.warn("[notify] native notifications are not supported on this system");
      return false;
    }

    const icon = nativeImage.createFromPath(join(__dirname, "../../build/icon.png"));
    const notification = new Notification({
      title: value.title.slice(0, 120),
      body: value.body.slice(0, 300),
      silent: false,
      ...(icon.isEmpty() ? {} : { icon }),
      ...(process.platform === "win32" ? { timeoutType: "default" as const } : {}),
    });
    notification.on("click", () => {
      activeNotifications.delete(notification);
      if (win.isDestroyed()) return;
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      win.webContents.send("notify:open", {
        title: value.title,
        body: value.body,
        kind: typeof value.kind === "string" ? value.kind : "chat",
        threadId: typeof value.threadId === "string" ? value.threadId : undefined,
      });
    });
    notification.on("close", () => activeNotifications.delete(notification));
    notification.on("failed", (_event, error) => {
      activeNotifications.delete(notification);
      console.warn("[notify] native notification failed", error);
    });
    // Keep a reference: a Notification that is garbage-collected before Windows
    // paints the toast never appears at all.
    activeNotifications.add(notification);
    notification.show();
    if (!win.isFocused()) {
      win.flashFrame(true);
      win.once("focus", () => win.flashFrame(false));
    }
    return true;
  });

  ipcMain.handle("cal:state", async () => {
    await whenAuthReady();
    return getCalState();
  });

  ipcMain.handle("cal:connect", async (_event, apiKey: unknown) => {
    await whenAuthReady();
    if (typeof apiKey !== "string") return { ok: false, error: "Paste a Cal.com API key." };
    return connectCal(apiKey);
  });

  ipcMain.handle("cal:disconnect", async () => {
    await disconnectCal();
  });

  ipcMain.handle("cal:event-types", async () => {
    await whenAuthReady();
    return loadCalEventTypes();
  });

  ipcMain.handle("cal:bookings", async () => {
    await whenAuthReady();
    return loadCalBookings();
  });

  ipcMain.handle("gmail:inbox", async (_event, force: unknown) => {
    await whenAuthReady();
    return loadGmailInbox(force === true);
  });

  ipcMain.handle("gmail:message", async (_event, id: unknown) => {
    await whenAuthReady();
    if (typeof id !== "string" || !id.trim()) {
      return { ok: false, error: "Missing message id." };
    }
    return loadGmailMessage(id);
  });

  ipcMain.handle("gmail:send", async (_event, input: unknown) => {
    await whenAuthReady();
    const value = input as { to?: unknown; subject?: unknown; body?: unknown } | null;
    if (
      !value ||
      typeof value.to !== "string" ||
      typeof value.subject !== "string" ||
      typeof value.body !== "string"
    ) {
      return { ok: false, error: "Invalid message." };
    }
    return sendGmail({ to: value.to, subject: value.subject, body: value.body });
  });

  onAuthState((state) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send("auth:changed", state);
    }
  });
}
