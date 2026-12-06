import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export type AlertVariant =
  | "default"
  | "destructive"
  | "info"
  | "success"
  | "warning"
  | "invert";

export type AlertProps = HTMLAttributes<HTMLDivElement> & {
  variant?: AlertVariant;
  children: ReactNode;
};

/** ReUI alert: one inline status surface with a title, description and action. */
export function Alert({ variant = "default", className, children, ...rest }: AlertProps) {
  return (
    <div
      role="alert"
      className={cn("alert", variant !== "default" && `alert--${variant}`, className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export function AlertTitle({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("alert__title", className)} {...rest}>
      {children}
    </div>
  );
}

export function AlertDescription({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("alert__desc", className)} {...rest}>
      {children}
    </div>
  );
}

export function AlertAction({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("alert__action", className)} {...rest}>
      {children}
    </div>
  );
}
