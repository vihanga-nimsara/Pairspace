import { useCallback, useEffect, useState } from "react";

export type Preferences = {
  enterToSend: boolean;
  compactSidebar: boolean;
  reduceMotion: boolean;
  notifyMentions: boolean;
  notifyDue: boolean;
  notifyDigest: boolean;
  uiScale: number;
  theme: "opencode" | "apple-dark";
  font: "inter" | "native";
};

const STORAGE_KEY = "pairspace.prefs.v2";

const DEFAULTS: Preferences = {
  enterToSend: true,
  compactSidebar: false,
  reduceMotion: false,
  notifyMentions: true,
  notifyDue: true,
  notifyDigest: false,
  uiScale: 1,
  theme: "opencode",
  font: "inter",
};

function read(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Preferences>) };
    if (typeof parsed.uiScale !== "number" || parsed.uiScale < 0.75 || parsed.uiScale > 1.5) {
      parsed.uiScale = DEFAULTS.uiScale;
    }
    if (parsed.font !== "inter" && parsed.font !== "native") {
      parsed.font = DEFAULTS.font;
    }
    return parsed;
  } catch {
    return DEFAULTS;
  }
}

export function usePreferences() {
  const [prefs, setPrefs] = useState<Preferences>(read);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // storage can be unavailable; preferences stay in memory
    }
  }, [prefs]);

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = prefs.reduceMotion ? "true" : "false";
  }, [prefs.reduceMotion]);

  useEffect(() => {
    document.documentElement.dataset.font = prefs.font;
  }, [prefs.font]);

  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
    try {
      window.pairspace?.window?.setZoom(prefs.uiScale);
    } catch {
      // no bridge (browser preview); the preference still applies next launch
    }
  }, [prefs.uiScale, prefs.theme]);

  const setPref = useCallback(
    <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
      setPrefs((current) => ({ ...current, [key]: value }));
    },
    [],
  );

  return { prefs, setPref };
}
