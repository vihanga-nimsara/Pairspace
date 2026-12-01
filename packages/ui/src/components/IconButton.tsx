import type { ButtonHTMLAttributes } from "react";
import { cn } from "../utils";

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Required: the button has no visible text. */
  label: string;
  size?: "sm" | "md" | "lg";
};

export function IconButton({ label, size = "md", className, children, type = "button", ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn("icon-btn", size !== "md" && `icon-btn--${size}`, className)}
      {...rest}
    >
      {children}
    </button>
  );
}
