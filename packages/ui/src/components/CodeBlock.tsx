import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export function CodeBlock({ className, children, ...rest }: HTMLAttributes<HTMLPreElement>) {
  return (
    <pre className={cn("code", className)} {...rest}>
      {children}
    </pre>
  );
}

export function InlineCode({ children }: { children: ReactNode }) {
  return <code className="code-inline">{children}</code>;
}
