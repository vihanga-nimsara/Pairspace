import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export type FrameProps = HTMLAttributes<HTMLDivElement> & {
  variant?: "default" | "ghost";
  spacing?: "sm" | "default" | "lg";
  stacked?: boolean;
  dense?: boolean;
  children: ReactNode;
};

/**
 * ReUI Frame: the shell for a data or tool surface. Panels are the cards inside
 * it; `stacked` joins them with shared borders and `dense` removes the inset.
 */
export function Frame({
  variant = "default",
  spacing = "default",
  stacked = false,
  dense = false,
  className,
  children,
  ...rest
}: FrameProps) {
  return (
    <div
      className={cn(
        "frame",
        `frame--${variant}`,
        `frame--${spacing}`,
        stacked && "frame--stacked",
        dense && "frame--dense",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function FramePanel({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("frame__panel", className)} {...rest}>
      {children}
    </div>
  );
}

export function FrameHeader({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("frame__header", className)} {...rest}>
      {children}
    </div>
  );
}

export function FrameTitle({ className, children, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn("frame__title", className)} {...rest}>
      {children}
    </h3>
  );
}

export function FrameDescription({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("frame__desc", className)} {...rest}>
      {children}
    </p>
  );
}

export function FrameFooter({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("frame__footer", className)} {...rest}>
      {children}
    </div>
  );
}
