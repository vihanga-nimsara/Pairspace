import type { ButtonHTMLAttributes, HTMLAttributes } from "react";
import { cn } from "../utils";

export type RowProps = HTMLAttributes<HTMLDivElement> & {
  active?: boolean;
  size?: "md" | "sm";
};

export function Row({ active = false, size = "md", className, children, ...rest }: RowProps) {
  return (
    <div
      className={cn("row", size === "sm" && "row--sm", active && "row--active", className)}
      aria-selected={active || undefined}
      {...rest}
    >
      {children}
    </div>
  );
}

export type RowButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  size?: "md" | "sm";
};

export function RowButton({ active = false, size = "md", className, children, type = "button", ...rest }: RowButtonProps) {
  return (
    <button
      type={type}
      className={cn("row", size === "sm" && "row--sm", active && "row--active", className)}
      aria-current={active || undefined}
      {...rest}
    >
      {children}
    </button>
  );
}

export function RowTitle({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("row__title", className)} {...rest}>
      {children}
    </div>
  );
}

export function RowSub({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("row__sub", className)} {...rest}>
      {children}
    </div>
  );
}
