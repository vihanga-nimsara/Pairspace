import { app, BrowserWindow, clipboard, ClipboardItem, Menu, shell } from "electron";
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
    const win = mainWindow;
    if (!win) return;
    const template: Electron.MenuItemConstructorOptions[] = [];

    if (params.linkURL) {
      template.push({
        label: "Open link in browser",
        click: () => void shell.openExternal(params.linkURL),
      });
      template.push({
        label: "Copy link address",
        click: () => clipboard.writeText(params.linkURL),
      });
      template.push({ type: "separator" });
    }

    if (params.mediaType === "image" && params.srcURL) {
      template.push({
        label: "Open image in browser",
        click: () => void shell.openExternal(params.srcURL),
      });
      template.push({
        label: "Copy image address",
        click: () => clipboard.writeText(params.srcURL),
      });
      const dataUrl = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(params.srcURL);
      if (dataUrl) {
        template.push({
          label: "Copy image",
          click: () => {
            const bytes = Buffer.from(dataUrl[2], "base64");
            const blob = new Blob([bytes], { type: dataUrl[1] });
            void clipboard.write([new ClipboardItem({ [dataUrl[1]]: blob })]);
          },
        });
      }
      template.push({ type: "separator" });
    }

    if (params.selectionText && !params.isEditable) {
      const preview =
        params.selectionText.length > 24
          ? `${params.selectionText.slice(0, 24).replace(/\s+/g, " ")}…`
          : params.selectionText.replace(/\s+/g, " ");
      template.push({
        label: `Copy “${preview}”`,
        click: () => clipboard.writeText(params.selectionText),
      });
      template.push({
        label: "Search the web for selection",
        click: () =>
          void shell.openExternal(
            `https://www.google.com/search?q=${encodeURIComponent(params.selectionText)}`,
          ),
      });
      template.push({ type: "separator" });
    }

    if (params.isEditable) {
      const flags = params.editFlags;
      template.push({
        label: "Undo",
        enabled: flags.canUndo,
        click: () => win.webContents.undo(),
      });
      template.push({
        label: "Redo",
        enabled: flags.canRedo,
        click: () => win.webContents.redo(),
      });
      template.push({ type: "separator" });
      template.push({
        label: "Cut",
        enabled: flags.canCut,
        click: () => win.webContents.cut(),
      });
      template.push({
        label: "Copy",
        enabled: flags.canCopy,
        click: () => win.webContents.copy(),
      });
      template.push({
        label: "Paste",
        enabled: flags.canPaste,
        click: () => win.webContents.paste(),
      });
      template.push({
        label: "Select all",
        enabled: flags.canSelectAll,
        click: () => win.webContents.selectAll(),
      });
    }

    if (isDev) {
      template.push({ type: "separator" });
      template.push({ label: "Reload", click: () => win.webContents.reload() });
      template.push({
        label: "Inspect element",
        click: () => win.webContents.inspectElement(params.x, params.y),
      });
    }

    // Collapse trailing separators so the menu never ends with a hairline.
    while (template.length && template[template.length - 1].type === "separator") {
      template.pop();
    }
    if (template.length) {
      Menu.buildFromTemplate(template).popup({ window: win });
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
