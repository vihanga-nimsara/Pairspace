import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export type LibraryItemProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  title: string;
  subtitle?: string;
  cover?: ReactNode;
  active?: boolean;
};

export function LibraryItem({ title, subtitle, cover, active = false, className, type = "button", ...rest }: LibraryItemProps) {
  return (
    <button
      type={type}
      className={cn("lib-item", className)}
      aria-current={active || undefined}
      {...rest}
    >
      {cover ? <span className="lib-item__cover">{cover}</span> : null}
      <span style={{ minWidth: 0, display: "block" }}>
        <span className="lib-item__title t-truncate" style={{ display: "block" }}>
          {title}
        </span>
        {subtitle ? (
          <span className="lib-item__sub t-truncate" style={{ display: "block" }}>
            {subtitle}
          </span>
        ) : null}
      </span>
    </button>
  );
}
