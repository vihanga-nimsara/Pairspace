import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export type TimelineProps = HTMLAttributes<HTMLOListElement> & {
  orientation?: "vertical" | "horizontal";
  children: ReactNode;
};

/** ReUI Timeline: a static, ordered rail of events. */
export function Timeline({
  orientation = "vertical",
  className,
  children,
  ...rest
}: TimelineProps) {
  return (
    <ol className={cn("timeline", `timeline--${orientation}`, className)} {...rest}>
      {children}
    </ol>
  );
}

export function TimelineItem({
  step,
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLLIElement> & { step: number }) {
  return (
    <li className={cn("timeline__item", className)} data-step={step} {...rest}>
      {children}
    </li>
  );
}

export function TimelineHeader({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("timeline__header", className)} {...rest}>
      {children}
    </div>
  );
}

export function TimelineDate({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn("timeline__date", className)} {...rest}>
      {children}
    </span>
  );
}

export function TimelineTitle({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("timeline__title", className)} {...rest}>
      {children}
    </div>
  );
}

export function TimelineIndicator({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("timeline__indicator", className)} aria-hidden="true" {...rest} />;
}

export function TimelineSeparator({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("timeline__separator", className)} aria-hidden="true" {...rest} />;
}

export function TimelineContent({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("timeline__content", className)} {...rest}>
      {children}
    </div>
  );
}
