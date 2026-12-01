import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  children: ReactNode;
};

export function Chip({ active = false, className, children, type = "button", ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn("chip", active && "chip--active", className)}
      {...rest}
    >
      {children}
    </button>
  );
}
