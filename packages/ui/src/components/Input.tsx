import type { InputHTMLAttributes } from "react";
import { Icon } from "../icons";
import { cn } from "../utils";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean;
};

export function Input({ invalid = false, className, ...rest }: InputProps) {
  return <input className={cn("input", invalid && "input--error", className)} {...rest} />;
}

export type SearchFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  /** Accessible name; the visible placeholder is not one. */
  label: string;
};

export function SearchField({ label, className, ...rest }: SearchFieldProps) {
  return (
    <label className={cn("search", className)}>
      <Icon name="search" size={16} />
      <input aria-label={label} type="search" {...rest} />
    </label>
  );
}
