import { app, BrowserWindow, ipcMain, Notification } from "electron";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { autoUpdater } from "electron-updater";
import type { UpdateState } from "@pairspace/shared";

/** `app.getVersion()` reports Electron's version in development. */
function appVersion() {
  if (app.isPackaged) return app.getVersion();
  try {
    const pkg = JSON.parse(readFileSync(join(app.getAppPath(), "package.json"), "utf8")) as {
      version?: string;
    };
    return pkg.version || app.getVersion();
  } catch {
    return app.getVersion();
  }
}

/* -----------------------------------------------------------------------------
   Auto updates (GitHub releases)
   Disabled in development; packaged builds check on launch and every 6 hours.
----------------------------------------------------------------------------- */

let target: BrowserWindow | null = null;
let state: UpdateState = { status: "idle", current: appVersion() };
let activeUpdateNotice: Notification | null = null;

function notifyUpdate(title: string, body: string) {
  if (!Notification.isSupported()) return;
  activeUpdateNotice = new Notification({ title, body, silent: false });
  activeUpdateNotice.on("close", () => {
    activeUpdateNotice = null;
  });
  activeUpdateNotice.on("click", () => {
    if (!target || target.isDestroyed()) return;
    if (target.isMinimized()) target.restore();
    target.show();
    target.focus();
  });
  activeUpdateNotice.show();
}

function emit(next: Partial<UpdateState>) {
  state = { ...state, ...next };
  if (target && !target.isDestroyed()) {
    target.webContents.send("updates:state", state);
  }
}

/** Release notes arrive as a string or as one entry per platform. */
function notesToText(input: unknown): string | undefined {
  const raw = Array.isArray(input)
    ? input
        .map((item) => (item && typeof item === "object" && "note" in item ? String((item as any).note ?? "") : ""))
        .filter(Boolean)
        .join("\n\n")
    : typeof input === "string"
      ? input
      : "";
  const text = raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || undefined;
}

export function bindUpdateWindow(win: BrowserWindow) {
  target = win;
}

export function registerUpdater() {
  ipcMain.handle("updates:state", () => state);
  ipcMain.handle("updates:check", async () => {
    if (!app.isPackaged) {
      emit({ status: "idle", error: "Updates are checked in packaged builds." });
      return;
    }
    try {
      await autoUpdater.checkForUpdates();
    } catch (error) {
      emit({ status: "error", error: (error as Error).message });
    }
  });
  ipcMain.handle("updates:install", () => {
    if (app.isPackaged && state.status === "downloaded") {
      autoUpdater.quitAndInstall();
    }
  });

  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = console;

  autoUpdater.on("checking-for-update", () => emit({ status: "checking", error: undefined }));
  autoUpdater.on("update-available", (info) => {
    emit({
      status: "available",
      version: info.version,
      notes: notesToText(info.releaseNotes),
      error: undefined,
    });
    notifyUpdate(
      "PairSpace update available",
      `Version ${info.version} is downloading in the background.`,
    );
  });
  autoUpdater.on("update-not-available", () =>
    emit({ status: "none", version: undefined, notes: undefined, error: undefined }),
  );
  autoUpdater.on("download-progress", () => {
    if (state.status !== "downloading") emit({ status: "downloading" });
  });
  autoUpdater.on("update-downloaded", (info) => {
    emit({
      status: "downloaded",
      version: info.version,
      notes: notesToText(info.releaseNotes) ?? state.notes,
    });
    notifyUpdate(
      "PairSpace is ready to update",
      `Restart PairSpace to install ${info.version}.`,
    );
  });
  autoUpdater.on("error", (error) => emit({ status: "error", error: error.message }));

  const check = () => {
    autoUpdater.checkForUpdates().catch((error) => {
      emit({ status: "error", error: (error as Error).message });
    });
  };
  setTimeout(check, 15_000);
  setInterval(check, 6 * 60 * 60 * 1000);
}
