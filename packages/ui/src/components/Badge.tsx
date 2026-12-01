import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export type BadgeTone = "neutral" | "accent" | "live" | "warning" | "error";

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
  children: ReactNode;
};

export function Badge({ tone = "neutral", className, children, ...rest }: BadgeProps) {
  return (
    <span className={cn("badge", tone !== "neutral" && `badge--${tone}`, className)} {...rest}>
      {children}
    </span>
  );
}
