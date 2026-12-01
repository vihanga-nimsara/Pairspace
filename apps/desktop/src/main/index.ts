import { app, BrowserWindow, clipboard, Menu, shell } from "electron";
import { join } from "node:path";
import { initAuth } from "./auth";
import { registerAuthIpc, registerWindowIpc } from "./ipc";
import { bindUpdateWindow, registerUpdater } from "./updater";

const isMac = process.platform === "darwin";
const isDev = !app.isPackaged;

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: "#000000",
    ...(isMac
      ? { titleBarStyle: "hiddenInset" as const, trafficLightPosition: { x: 14, y: 12 } }
      : { frame: false }),
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.once("ready-to-show", () => mainWindow?.show());

  mainWindow.on("maximize", () => mainWindow?.webContents.send("window:maximized", true));
  mainWindow.on("unmaximize", () => mainWindow?.webContents.send("window:maximized", false));

  // Never navigate the app frame. Links open in the user's browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("context-menu", (_event, params) => {
    if (!mainWindow) return;
    const template: Electron.MenuItemConstructorOptions[] = [];
    if (params.linkURL) {
      template.push({
        label: "Open link",
        click: () => void shell.openExternal(params.linkURL),
      });
      template.push({
        label: "Copy link address",
        click: () => clipboard.writeText(params.linkURL),
      });
      template.push({ type: "separator" });
    }
    if (params.selectionText) {
      template.push({
        label: "Copy",
        click: () => clipboard.writeText(params.selectionText),
      });
    }
    if (params.isEditable) {
      template.push({ label: "Cut", click: () => mainWindow?.webContents.cut() });
      template.push({ label: "Copy", click: () => mainWindow?.webContents.copy() });
      template.push({ label: "Paste", click: () => mainWindow?.webContents.paste() });
      template.push({ label: "Select all", click: () => mainWindow?.webContents.selectAll() });
    }
    if (template.length) {
      Menu.buildFromTemplate(template).popup({ window: mainWindow });
    }
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const devUrl = process.env.ELECTRON_RENDERER_URL;
    if (devUrl && url.startsWith(devUrl)) return;
    if (!devUrl && url.startsWith("file://")) return;
    event.preventDefault();
    void shell.openExternal(url);
  });

  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }

  bindUpdateWindow(mainWindow);
}

app.setAppUserModelId("ai.pairspace.desktop");

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  registerWindowIpc();
  registerAuthIpc();
  void initAuth();
  registerUpdater();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (!isMac) app.quit();
});
