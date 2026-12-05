const STORAGE_KEY = "pairspace.projectAvatars";

const HUES = [
  "#3b5cf6",
  "#8b5cf6",
  "#ec4899",
  "#f97316",
  "#10b981",
  "#0ea5e9",
  "#eab308",
  "#ef4444",
];

function read(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

function write(map: Record<string, string>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // storage can be unavailable in preview mode
  }
}

export function projectHues() {
  return HUES;
}

export function projectInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "P";
}

/** Stable project colour: the user's pick, else a hash of the name. */
export function projectHue(name: string) {
  const saved = read()[name.trim()];
  if (saved) return saved;
  let hash = 0;
  for (const char of name.trim().toLowerCase()) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 360;
  }
  return HUES[hash % HUES.length];
}

export function setProjectHue(name: string, hue: string) {
  const key = name.trim();
  if (!key) return;
  const map = read();
  map[key] = hue;
  write(map);
}
