process.env.ELECTRON_SMOKE = "1";

// Headless smoke test: loads the built renderer, checks the preload bridge and
// the token layer, and exercises the Radix overlays when the shell is visible.
// Writes screenshots to out/. Fails on renderer errors or failed assertions.
const { app, BrowserWindow } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { initAuth, registerAuthIpc, registerWindowIpc, registerUpdater } = require("../out/main/testing.js");

const root = path.join(__dirname, "..");
const outDir = path.join(root, "out");
const errors = [];

app.disableHardwareAcceleration();

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

app.whenReady().then(async () => {
  // Drive the real auth IPC + state machine, not a stub.
  registerWindowIpc();
  registerAuthIpc();
  registerUpdater();
  await initAuth();

  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    show: false,
    webPreferences: {
      preload: path.join(outDir, "preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      offscreen: true,
    },
  });

  const exec = (code) => win.webContents.executeJavaScript(code);

  win.webContents.on("console-message", (_event, ...rest) => {
    const details =
      rest[0] && typeof rest[0] === "object" ? rest[0] : { level: rest[0], message: rest[1] };
    if (details.level === "error" || details.level === 3) {
      errors.push(String(details.message));
      console.error(`[renderer] ${details.message}`);
    }
  });

  const click = async (selector) => {
    const point = await exec(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    })()`);
    if (!point) return false;
    win.webContents.sendInputEvent({ type: "mouseMove", x: point.x, y: point.y });
    win.webContents.sendInputEvent({ type: "mouseDown", x: point.x, y: point.y, button: "left", clickCount: 1 });
    win.webContents.sendInputEvent({ type: "mouseUp", x: point.x, y: point.y, button: "left", clickCount: 1 });
    await wait(300);
    return true;
  };

  const hover = async (selector) => {
    const point = await exec(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    })()`);
    if (!point) return false;
    win.webContents.sendInputEvent({ type: "mouseMove", x: point.x, y: point.y });
    await wait(450);
    return true;
  };

  const escape = async () => {
    win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
    win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
    await wait(250);
  };

  await win.webContents.session.clearStorageData({ storages: ["localstorage"] });
  await win.loadFile(path.join(outDir, "renderer/index.html"));
  await wait(1000);

  // The launch scene overlays the shell; skip it so the rest of the checks hit
  // the app underneath.
  const intro = {
    shown: await exec(`!!document.querySelector('[data-smoke="intro"]')`),
    skipped: false,
  };
  if (intro.shown) {
    intro.skipped = await click('[data-smoke="intro-skip"]');
    await wait(700);
  }

  const info = await exec(`({
    bridge: !!window.pairspace,
    auth: !!window.pairspace && typeof window.pairspace.auth.getState === "function",
    electron: window.pairspace && window.pairspace.versions.electron,
    fonts: document.fonts.status,
    fontFamily: getComputedStyle(document.body).fontFamily,
    bodyBackground: getComputedStyle(document.body).backgroundColor,
    accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
    shell: !!document.querySelector(".app"),
    titlebar: !!document.querySelector(".titlebar"),
    text: document.body.innerText.replace(/\\s+/g, " ").slice(0, 200)
  })`);

  const auth = await exec(`window.pairspace.auth.getState().then((s) => ({ status: s.status, reason: s.reason ?? null, devAuth: s.devAuth === true }))`);
  const authStatus = auth.status;

  console.log(JSON.stringify({ ...info, auth, intro }, null, 2));

  fs.writeFileSync(path.join(outDir, "smoke.png"), (await win.webContents.capturePage()).toPNG());

  // With placeholder credentials the sign-in screen offers a local dev admin.
  // Use it so the shell and overlays are exercised too.
  let shell = info.shell;
  const dev = { available: auth.devAuth, clicked: false, signedIn: false };

  if (!shell && authStatus === "signed-out" && auth.devAuth) {
    dev.clicked = await click('[data-smoke="dev-sign-in"]');
    await wait(500);
    shell = await exec(`!!document.querySelector('.app')`);
    dev.signedIn = shell;
    if (shell) {
      fs.writeFileSync(path.join(outDir, "smoke-shell.png"), (await win.webContents.capturePage()).toPNG());
    }
  }

  let overlays = { skipped: true };
  let panels = { skipped: true };
  if (shell) {
    await click('[data-smoke="view-board"]');
    await wait(250);
    const hubUi = await exec(`({
      tabs: document.querySelectorAll("[data-smoke^='view-']").length,
      columns: document.querySelectorAll(".column").length,
      tasks: document.querySelectorAll(".task").length,
      workspaces: document.querySelectorAll("[data-smoke^='workspace-']").length,
      boardTitle: document.body.innerText.includes("Task board")
    })`);

    await click('[data-smoke="new-task"]');
    const taskDialog = await exec(`!!document.querySelector('[role="dialog"]')`);
    await escape();
    const taskDialogClosed = await exec(`!document.querySelector('[role="dialog"]')`);

    await click('[data-smoke="view-files"]');
    const fileRows = await exec(`document.querySelectorAll(".file-row").length`);
    const iconColors = await exec(`(() => {
      const chip = document.querySelector(".folder-bar .chip svg");
      const tab = document.querySelector("[data-smoke='view-files'] svg");
      return {
        chip: chip ? getComputedStyle(chip).color : null,
        tab: tab ? getComputedStyle(tab).color : null
      };
    })()`);
    fs.writeFileSync(path.join(outDir, "smoke-files.png"), (await win.webContents.capturePage()).toPNG());
    await click('[data-smoke="view-meetings"]');
    const meetingCards = await exec(`document.querySelectorAll(".meeting").length`);
    const calSettings = await exec(`!!document.querySelector('[data-smoke="cal-settings"]')`);
    await click('[data-smoke="cal-settings"]');
    const calDialog = await exec(`document.body.innerText.includes("Cal.com API key")`);
    await escape();
    fs.writeFileSync(path.join(outDir, "smoke-meetings.png"), (await win.webContents.capturePage()).toPNG());
    await click('[data-smoke="view-mail"]');
    const mailPanel = await exec(`!!document.querySelector(".mail-connect")`);
    fs.writeFileSync(path.join(outDir, "smoke-mail.png"), (await win.webContents.capturePage()).toPNG());
    await click('[data-smoke="view-timeline"]');
    const ganttRows = await exec(`document.querySelectorAll(".tl__row").length`);
    fs.writeFileSync(path.join(outDir, "smoke-timeline.png"), (await win.webContents.capturePage()).toPNG());
    await click('[data-smoke="view-contributions"]');
    const contribCards = await exec(`document.querySelectorAll(".contrib").length`);
    const githubCard = await exec(`!!document.querySelector(".github-card")`);
    const githubActivity = await exec(`!!document.querySelector('[data-smoke="github-activity"]')`);
    const heatmapCells = await exec(`document.querySelectorAll(".heatmap__cell").length`);
    const ghRepos = await exec(`document.querySelectorAll(".gh-repo").length`);
    const ghCommits = await exec(`document.querySelectorAll(".gh-commit").length`);
    const ghIssues = await exec(`document.querySelectorAll(".gh-issue").length`);
    const addIssueTodos = await exec(`!!document.querySelector('[data-smoke="github-add-issues"]')`);
    await click('[data-smoke="github-add-issues"]');
    const todoAdded = await exec(`document.body.innerText.includes("added to To do")`);
    await wait(700);
    fs.writeFileSync(path.join(outDir, "smoke-contributions.png"), (await win.webContents.capturePage()).toPNG());
    await click('[data-smoke="view-board"]');
    const importedTasks = await exec(`document.querySelectorAll(".task").length`);
    await click('[data-smoke="view-contributions"]');

    await click('[data-smoke="github-connect"]');
    const githubDialog = await exec(`document.body.innerText.includes("Connect a GitHub repository")`);
    await escape();

    await click('[data-smoke="report-trigger"]');
    const reportOpen = await exec(`!!document.querySelector(".report")`);
    const reportFont = await exec(`(() => {
      const el = document.querySelector(".report");
      return el ? getComputedStyle(el).fontFamily : null;
    })()`);
    fs.writeFileSync(path.join(outDir, "smoke-report.png"), (await win.webContents.capturePage()).toPNG());
    await escape();
    const reportClosed = await exec(`!document.querySelector(".report")`);

    await click('[data-smoke="view-board"]');
    panels = { ...hubUi, taskDialog, taskDialogClosed, fileRows, iconColors, meetingCards, calSettings, calDialog, mailPanel, ganttRows, contribCards, githubCard, githubActivity, heatmapCells, ghRepos, ghCommits, ghIssues, addIssueTodos, todoAdded, importedTasks, githubDialog, reportOpen, reportFont, reportClosed };

    const menuClicked = await click('[data-smoke="menu-trigger"]');
    const menuOpen = await exec(`!!document.querySelector('.menu')`);
    await escape();
    const menuClosed = await exec(`!document.querySelector('.menu')`);

    const appMenuClicked = await click('[data-smoke="app-menu"]');
    const appMenuOpen = await exec(`(() => {
      const el = document.querySelector('.menu');
      return !!el && el.innerText.includes('New project');
    })()`);
    fs.writeFileSync(path.join(outDir, "smoke-app-menu.png"), (await win.webContents.capturePage()).toPNG());
    await escape();
    const appMenuClosed = await exec(`!document.querySelector('.menu')`);

    const dialogClicked = await click('[data-smoke="dialog-trigger"]');
    const dialogOpen = await exec(`!!document.querySelector('[role="dialog"]')`);
    fs.writeFileSync(path.join(outDir, "smoke-overlays.png"), (await win.webContents.capturePage()).toPNG());
    await escape();
    const dialogClosed = await exec(`!document.querySelector('[role="dialog"]')`);

    overlays = { menuClicked, menuOpen, menuClosed, appMenuClicked, appMenuOpen, appMenuClosed, dialogClicked, dialogOpen, dialogClosed };
  }

  console.log(JSON.stringify({ dev, overlays }, null, 2));

  let composer = { skipped: true };
  let chrome = { skipped: true };

  if (shell) {
    // Composer lives on the Chat tab now.
    await click('[data-smoke="view-chat"]');
    await wait(300);

    // Composer: type through the native setter so React sees the change, then send.
    const typed = await exec(`(() => {
      const el = document.querySelector('[data-component="input-bar"] textarea');
      if (!el) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
      setter.call(el, "smoke test message");
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`);
    await wait(200);
    const sent = await click('[aria-label="Send"]');
    await wait(300);
    const messageVisible = await exec(`document.body.innerText.includes("smoke test message")`);
    const mentionColor = await exec(`(() => {
      const el = document.querySelector(".msg__text .mention");
      return el ? getComputedStyle(el).color : null;
    })()`);
    fs.writeFileSync(path.join(outDir, "smoke-chat.png"), (await win.webContents.capturePage()).toPNG());
    await click('[data-smoke="chat-mode-direct"]');
    await wait(250);
    const dmState = await exec(`({
      empty: !!document.querySelector('.dm--empty'),
      live: !!document.querySelector('[data-smoke="direct-chat"]')
    })`);
    await click('[data-smoke="chat-mode-project"]');
    await wait(150);
    composer = { typed, sent, messageVisible, mentionColor, dmEmpty: dmState.empty, dmLive: dmState.live };

    await click('[data-smoke="search-projects"]');
    await wait(150);

    const toggleClicked = await click('[data-smoke="titlebar-toggle"]');
    await wait(300);
    const collapsed = await exec(`!!document.querySelector(".sidebar--collapsed")`);
    const tooltipHovered = await hover('[data-smoke="home"]');
    const tooltipShown = await exec(`(() => {
      const el = document.querySelector('.tooltip');
      return !!el && el.innerText.includes('Home');
    })()`);
    fs.writeFileSync(path.join(outDir, "smoke-sidebar-collapsed.png"), (await win.webContents.capturePage()).toPNG());
    const searchHidden = await exec(`(() => {
      const el = document.querySelector(".sidebar__search");
      return !el || getComputedStyle(el).display === "none";
    })()`);

    const titlebarToggleClicked = await click('[data-smoke="titlebar-toggle"]');
    await wait(300);
    const expandedAgain = await exec(`!document.querySelector(".sidebar--collapsed")`);
    await click('[data-smoke="search-projects"]');
    await wait(150);

    const joinClicked = await click('[data-smoke="join-project"]');
    const joinOpen = await exec(`document.body.innerText.includes("Join a project")`);
    await escape();
    const accountClicked = await click('[data-smoke="account-menu"]');
    const settingsClicked = await click('[data-smoke="settings-item"]');
    await wait(250);
    const settingsOpen = await exec(`!!document.querySelector(".settings-screen")`);
    const scaleControl = await exec(`!!document.querySelector('[data-smoke="scale-control"]')`);
    const themeControl = await exec(`!!document.querySelector('[data-smoke="theme-control"]')`);
    await click('[data-smoke="theme-control"] .seg__item:nth-child(2)');
    const themeLight = await exec(`document.documentElement.dataset.theme === "light"`);
    await click('[data-smoke="theme-control"] .seg__item:nth-child(1)');
    const fontControl = await exec(`!!document.querySelector('[data-smoke="font-control"]')`);
    await click('[data-smoke="font-control"] .seg__item:nth-child(3)');
    const fontNative = await exec(`document.documentElement.dataset.font === "native"`);
    await click('[data-smoke="font-control"] .seg__item:nth-child(1)');
    const profileOpened = await click('[data-smoke="settings-profile"]');
    const profilePage = await exec(`!!document.querySelector(".settings-profile") && document.body.innerText.includes("Share your ID")`);
    fs.writeFileSync(path.join(outDir, "smoke-settings.png"), (await win.webContents.capturePage()).toPNG());
    const backClicked = await click('[data-smoke="settings-back"]');
    await wait(250);
    const settingsClosed = await exec(`!document.querySelector(".settings-screen")`);

    await click('[data-smoke="account-menu"]');
    await click('[data-smoke="settings-item"]');
    await wait(250);
    const homeClicked = await click('[data-smoke="home"]');
    await wait(700);
    const overviewOpen = await exec(`!!document.querySelector('[data-smoke="overview"]')`);
    const overviewCards = await exec(`document.querySelectorAll('[data-smoke="overview"] .kt-card').length`);
    const homeFromSettings = await exec(`!document.querySelector(".settings-screen") && !!document.querySelector('[data-smoke="overview"]')`);

    chrome = { toggleClicked, collapsed, tooltipHovered, tooltipShown, searchHidden, titlebarToggleClicked, expandedAgain, joinClicked, joinOpen, accountClicked, settingsClicked, settingsOpen, scaleControl, themeControl, themeLight, fontControl, fontNative, profileOpened, profilePage, backClicked, settingsClosed, homeClicked, overviewOpen, overviewCards, homeFromSettings };
  }

  console.log(JSON.stringify({ composer, chrome }, null, 2));
  console.log(JSON.stringify({ panels }, null, 2));
  console.log("wrote out/smoke.png");

  const failures = [];
  if (!info.bridge) failures.push("preload bridge missing");
  if (!info.auth) failures.push("auth API missing from the bridge");
  if (info.fonts !== "loaded") failures.push("fonts not loaded");
  if (info.accent !== "#3b5cf6") failures.push(`accent token is ${info.accent}`);
  if (info.bodyBackground !== "rgb(0, 0, 0)") failures.push(`frame is ${info.bodyBackground}`);
  if (!info.titlebar) failures.push("custom titlebar missing");

  if (authStatus === "signed-in" && !info.shell) failures.push("signed in but the shell did not render");
  if (authStatus === "signed-out" && !info.text.includes("Sign in to PairSpace")) {
    failures.push("signed out but the auth screen did not render");
  }
  if (authStatus === "signed-out" && auth.reason === "placeholder" && !info.text.toLowerCase().includes("placeholder")) {
    failures.push("placeholder project is not labelled in the UI");
  }
  if (dev.available && !dev.signedIn) {
    failures.push("dev admin sign-in did not reach the shell");
  }
  if (authStatus === "unconfigured" && !info.text.includes("Supabase is not configured")) {
    failures.push("unconfigured state did not render its setup screen");
  }
  if (authStatus === "loading" && !info.text.includes("Loading PairSpace")) {
    failures.push("loading state did not render");
  }

  if (!overlays.skipped) {
    if (!overlays.menuClicked || !overlays.menuOpen) failures.push("menu did not open");
    if (!overlays.menuClosed) failures.push("menu did not close on Escape");
    if (!overlays.appMenuClicked || !overlays.appMenuOpen) failures.push("application menu did not open");
    if (!overlays.appMenuClosed) failures.push("application menu did not close on Escape");
    if (!overlays.dialogClicked || !overlays.dialogOpen) failures.push("dialog did not open");
    if (!overlays.dialogClosed) failures.push("dialog did not close on Escape");
  }

  if (!panels.skipped) {
    if (panels.tabs < 7) failures.push(`expected 7 views, saw ${panels.tabs}`);
    if (panels.columns !== 4) failures.push(`expected 4 board columns, saw ${panels.columns}`);
    if (panels.tasks < 1) failures.push("board has no tasks");
    if (panels.workspaces < 1) failures.push("sidebar has no projects");
    if (!panels.boardTitle) failures.push("task board title missing");
    if (!panels.taskDialog || !panels.taskDialogClosed) failures.push("new task dialog did not open/close");
    if (panels.fileRows < 1) failures.push("files panel has no rows");
    if (panels.meetingCards < 1) failures.push("meetings panel has no meetings");
  if (!panels.calSettings || !panels.calDialog) failures.push("Cal.com scheduling is missing");
  if (!panels.mailPanel) failures.push("mail connect state is missing");
    if (panels.ganttRows < 2) failures.push("timeline has no milestone rows");
    if (panels.contribCards < 1) failures.push("contribution tracker has no member cards");
    if (!panels.githubCard) failures.push("GitHub repository card missing");
    if (!panels.githubDialog) failures.push("GitHub connect dialog did not open");
    if (!panels.reportOpen || !panels.reportClosed) failures.push("contribution report did not open/close");
    if (!panels.reportFont || !panels.reportFont.includes("Inter")) {
      failures.push("report is not using Inter");
    }
  }

  if (!composer.skipped) {
    if (!composer.typed) failures.push("composer textarea missing");
    if (!composer.sent) failures.push("send button missing");
    if (!composer.messageVisible) failures.push("sent message did not appear in the thread");
    if (!composer.dmEmpty && !composer.dmLive) failures.push("direct chat mode did not render");
  }

  if (!chrome.skipped) {
    if (!chrome.toggleClicked || !chrome.collapsed) failures.push("sidebar did not collapse");
    if (!chrome.searchHidden) failures.push("sidebar search is not hidden when collapsed");
    if (!chrome.tooltipHovered || !chrome.tooltipShown) {
      failures.push("collapsed sidebar icon tooltip did not appear");
    }
    if (!chrome.titlebarToggleClicked || !chrome.expandedAgain) {
      failures.push("titlebar hamburger did not expand the sidebar");
    }
    if (!chrome.settingsOpen) failures.push("settings screen did not open");
    if (!chrome.scaleControl) failures.push("interface scale control missing");
    if (!chrome.themeControl || !chrome.themeLight) failures.push("light theme switch is missing");
    if (!chrome.fontControl || !chrome.fontNative) failures.push("UI font switch is missing");
    if (!chrome.profileOpened || !chrome.profilePage) failures.push("profile settings page missing");
    if (!chrome.settingsClosed) failures.push("settings screen did not close");
    if (!chrome.joinClicked || !chrome.joinOpen) failures.push("join project dialog missing");
    if (!chrome.homeClicked || !chrome.homeFromSettings) {
      failures.push("Home did not open the overview");
    }
    if (!chrome.overviewOpen) failures.push("overview wall missing");
    if (!chrome.overviewCards) failures.push("overview wall has no cards");
  }

  if (errors.length) failures.push(`${errors.length} renderer error(s)`);

  if (failures.length) {
    console.error(`SMOKE FAILED: ${failures.join("; ")}`);
    app.exit(1);
    return;
  }

  console.log("smoke ok");
  app.quit();
}).catch((error) => {
  console.error("SMOKE CRASHED", error);
  app.exit(1);
});

app.on("window-all-closed", () => app.quit());
