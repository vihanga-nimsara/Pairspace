import { cn } from "../utils";

export type PresenceState = "online" | "away" | "offline";

export function Presence({ state = "offline", className }: { state?: PresenceState; className?: string }) {
  return (
    <span
      className={cn("presence", state !== "offline" && `presence--${state}`, className)}
      aria-label={state}
      role="img"
    />
  );
}

export type AvatarProps = {
  name: string;
  src?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

export function Avatar({ name, src, size = "md", className }: AvatarProps) {
  return (
    <span className={cn("avatar", size !== "md" && `avatar--${size}`, className)} title={name}>
      {src ? <img src={src} alt={name} /> : initials(name)}
    </span>
  );
}
