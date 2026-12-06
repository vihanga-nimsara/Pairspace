// Test-only entry: lets the headless smoke script drive the real auth wiring
// without booting the production BrowserWindow.
export { getAuthState, initAuth, getGmailRefreshStatus, setGmailClientSecret, clearGmailClientSecret } from "./auth";
export { registerAuthIpc, registerWindowIpc } from "./ipc";
export { registerPaddockIpc } from "./paddock";
export { registerUpdater } from "./updater";
