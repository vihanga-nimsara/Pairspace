import { app, BrowserWindow, ipcMain } from "electron";
import { autoUpdater } from "electron-updater";
import type { UpdateState } from "@pairspace/shared";

/* -----------------------------------------------------------------------------
   Auto updates (GitHub releases)
   Disabled in development; packaged builds check on launch and every 6 hours.
----------------------------------------------------------------------------- */

let target: BrowserWindow | null = null;
let state: UpdateState = { status: "idle", current: app.getVersion() };

function emit(next: Partial<UpdateState>) {
  state = { ...state, ...next };
  if (target && !target.isDestroyed()) {
    target.webContents.send("updates:state", state);
  }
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
  autoUpdater.on("update-available", (info) =>
    emit({ status: "available", version: info.version, error: undefined }),
  );
  autoUpdater.on("update-not-available", () => emit({ status: "none", error: undefined }));
  autoUpdater.on("download-progress", () => {
    if (state.status !== "downloading") emit({ status: "downloading" });
  });
  autoUpdater.on("update-downloaded", (info) =>
    emit({ status: "downloaded", version: info.version }),
  );
  autoUpdater.on("error", (error) => emit({ status: "error", error: error.message }));

  const check = () => {
    autoUpdater.checkForUpdates().catch((error) => {
      emit({ status: "error", error: (error as Error).message });
    });
  };
  setTimeout(check, 15_000);
  setInterval(check, 6 * 60 * 60 * 1000);
}
