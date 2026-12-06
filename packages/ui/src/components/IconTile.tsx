import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export type IconTileProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: "outline" | "elevated" | "soft" | "solid" | "frame";
  size?: "xs" | "sm" | "default" | "lg" | "xl";
  radius?: "default" | "full";
  children: ReactNode;
};

/**
 * The square container an icon sits in, so list rows, feature cards and empty
 * states share one affordance instead of each inventing a mark.
 */
export function IconTile({
  variant = "outline",
  size = "default",
  radius = "default",
  className,
  children,
  ...rest
}: IconTileProps) {
  return (
    <span
      className={cn(
        "icon-tile",
        `icon-tile--${variant}`,
        `icon-tile--${size}`,
        radius === "full" && "icon-tile--full",
        className,
      )}
      aria-hidden="true"
      {...rest}
    >
      {children}
    </span>
  );
}
