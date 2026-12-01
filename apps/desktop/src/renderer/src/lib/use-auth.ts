import { useEffect, useState } from "react";
import type { AuthState } from "@pairspace/shared";

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    let active = true;

    // Ask for the current state first: the main process may have resolved the
    // session before this component mounted, so the event alone is not enough.
    void window.pairspace.auth.getState().then((next) => {
      if (active) setState(next);
    });

    const unsubscribe = window.pairspace.auth.onChange((next) => {
      if (active) setState(next);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return state;
}
