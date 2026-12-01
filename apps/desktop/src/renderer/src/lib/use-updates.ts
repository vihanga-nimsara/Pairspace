import { useCallback, useEffect, useState } from "react";
import type { UpdateState } from "@pairspace/shared";

export type UpdatesState = UpdateState & {
  check: () => Promise<void>;
  install: () => Promise<void>;
};

const INITIAL: UpdateState = { status: "idle", current: "0.1.0" };

export function useUpdates(): UpdatesState {
  const [state, setState] = useState<UpdateState>(INITIAL);

  useEffect(() => {
    if (!window.pairspace?.updates) return;
    void window.pairspace.updates.state().then(setState).catch(() => {});
    const off = window.pairspace.updates.onState(setState);
    return off;
  }, []);

  const check = useCallback(async () => {
    await window.pairspace?.updates?.check();
  }, []);

  const install = useCallback(async () => {
    await window.pairspace?.updates?.install();
  }, []);

  return { ...state, check, install };
}

export function updateLabel(state: UpdateState) {
  switch (state.status) {
    case "checking":
      return "Checking for updates…";
    case "available":
      return `Update ${state.version ?? ""} available — downloading…`;
    case "downloading":
      return "Downloading update…";
    case "downloaded":
      return `Update ${state.version ?? ""} ready to install.`;
    case "none":
      return "You're on the latest version.";
    case "error":
      return state.error ?? "Could not check for updates.";
    default:
      return "Updates are checked automatically in packaged builds.";
  }
}
