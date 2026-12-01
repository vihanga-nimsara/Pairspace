import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export function AppShell({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("app", className)}>{children}</div>;
}

export function Sidebar({ className, children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <aside className={cn("sidebar", className)} {...rest}>
      {children}
    </aside>
  );
}

export function Main({ className, children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <main className={cn("main", className)} {...rest}>
      {children}
    </main>
  );
}

export function TopBar({ className, children, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <header className={cn("topbar", className)} {...rest}>
      {children}
    </header>
  );
}

export function ScrollArea({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("scroll-y", className)} {...rest}>
      {children}
    </div>
  );
}
