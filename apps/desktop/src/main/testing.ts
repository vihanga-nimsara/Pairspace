// Test-only entry: lets the headless smoke script drive the real auth wiring
// without booting the production BrowserWindow.
export { getAuthState, initAuth } from "./auth";
export { registerAuthIpc, registerWindowIpc } from "./ipc";
export { registerUpdater } from "./updater";
