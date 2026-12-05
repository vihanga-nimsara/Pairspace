import { useCallback, useEffect, useState } from "react";

export type Preferences = {
  enterToSend: boolean;
  compactSidebar: boolean;
  reduceMotion: boolean;
  notifyMentions: boolean;
  notifyDue: boolean;
  notifyDigest: boolean;
  uiScale: number;
  theme: "dark" | "light" | "system";
  font: "inter" | "native" | "geist";
  /** Remote URL or data URL for the custom blurred app background. */
  backgroundImage: string;
  /** Blur radius in px. */
  backgroundBlur: number;
  /** Dark overlay strength, 0–80 (percent). */
  backgroundDim: number;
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
  theme: "dark",
  font: "inter",
  backgroundImage: "",
  backgroundBlur: 28,
  backgroundDim: 58,
};

function read(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Preferences>) };
    if (typeof parsed.uiScale !== "number" || parsed.uiScale < 0.8 || parsed.uiScale > 1.5) {
      parsed.uiScale = DEFAULTS.uiScale;
    }
    if (parsed.font !== "inter" && parsed.font !== "native" && parsed.font !== "geist") {
      parsed.font = DEFAULTS.font;
    }
    const legacyTheme = parsed.theme as string;
    if (legacyTheme === "opencode" || legacyTheme === "apple-dark") {
      parsed.theme = "dark";
    }
    if (parsed.theme !== "dark" && parsed.theme !== "light" && parsed.theme !== "system") {
      parsed.theme = DEFAULTS.theme;
    }
    if (typeof parsed.backgroundImage !== "string") {
      parsed.backgroundImage = DEFAULTS.backgroundImage;
    }
    if (typeof parsed.backgroundBlur !== "number" || !Number.isFinite(parsed.backgroundBlur)) {
      parsed.backgroundBlur = DEFAULTS.backgroundBlur;
    }
    parsed.backgroundBlur = Math.min(40, Math.max(0, parsed.backgroundBlur));
    if (typeof parsed.backgroundDim !== "number" || !Number.isFinite(parsed.backgroundDim)) {
      parsed.backgroundDim = DEFAULTS.backgroundDim;
    }
    parsed.backgroundDim = Math.min(80, Math.max(0, parsed.backgroundDim));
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
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      const theme =
        prefs.theme === "system" ? (media.matches ? "light" : "dark") : prefs.theme;
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
    };
    apply();
    if (prefs.theme !== "system") return;
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [prefs.theme]);

  useEffect(() => {
    try {
      window.pairspace?.window?.setZoom(Math.max(0.8, prefs.uiScale));
    } catch {
      // no bridge (browser preview); the preference still applies next launch
    }
  }, [prefs.uiScale]);

  // Custom background: a fixed, blurred image behind every surface.
  useEffect(() => {
    const root = document.documentElement;
    const image = prefs.backgroundImage.trim();
    root.dataset.customBg = image ? "true" : "false";
    if (image) {
      root.style.setProperty("--custom-bg-image", `url(${JSON.stringify(image)})`);
      root.style.setProperty("--custom-bg-blur", `${prefs.backgroundBlur}px`);
      root.style.setProperty("--custom-bg-dim", `${prefs.backgroundDim / 100}`);
    } else {
      root.style.removeProperty("--custom-bg-image");
      root.style.removeProperty("--custom-bg-blur");
      root.style.removeProperty("--custom-bg-dim");
    }
  }, [prefs.backgroundImage, prefs.backgroundBlur, prefs.backgroundDim]);

  const setPref = useCallback(
    <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
      setPrefs((current) => ({ ...current, [key]: value }));
    },
    [],
  );

  return { prefs, setPref };
}
