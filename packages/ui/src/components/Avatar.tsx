import { useEffect, useState } from "react";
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
  const [failed, setFailed] = useState(false);

  // A changed URL deserves a fresh attempt (e.g. after refreshing an
  // expiring provider avatar link).
  useEffect(() => setFailed(false), [src]);

  return (
    <span className={cn("avatar", size !== "md" && `avatar--${size}`, className)} title={name}>
      {src && !failed ? (
        <img src={src} alt={name} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        initials(name)
      )}
    </span>
  );
}
