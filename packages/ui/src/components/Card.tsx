import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils";

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  interactive?: boolean;
  padded?: boolean;
};

export function Card({ interactive = false, padded = true, className, children, style, ...rest }: CardProps) {
  return (
    <div
      className={cn("card", interactive && "card--interactive", className)}
      style={{ ...(padded ? null : { padding: 0 }), ...style }}
      {...rest}
    >
      {children}
    </div>
  );
}

export type CardArtProps = {
  children: ReactNode;
  className?: string;
};

/** Wraps the cover so the floating action button sits on the artwork. */
export function CardArt({ children, className }: CardArtProps) {
  return <div className={cn("card__art", className)}>{children}</div>;
}

export type CoverProps = HTMLAttributes<HTMLDivElement>;

export function Cover({ className, children, ...rest }: CoverProps) {
  return (
    <div className={cn("cover", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardTitle({ className, children, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn("card__title", className)} {...rest}>
      {children}
    </h3>
  );
}

export function CardMeta({ className, children, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("card__meta", className)} {...rest}>
      {children}
    </p>
  );
}
