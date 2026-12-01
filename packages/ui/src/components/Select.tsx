import type { ReactNode } from "react";
import { Icon } from "../icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "./Menu";
import { cn } from "../utils";

export type SelectOption = { value: string; label: string };

export type SelectProps = {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
  leading?: ReactNode;
};

export function Select({ value, options, onChange, ariaLabel, className, leading }: SelectProps) {
  const current = options.find((option) => option.value === value) ?? options[0];
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          className={cn("select-trigger", className)}
          aria-label={ariaLabel}
          aria-haspopup="listbox"
        >
          {leading}
          <span className="select-trigger__value">{current?.label}</span>
          <Icon name="chevron-down" size={12} />
        </button>
      </MenuTrigger>
      <MenuContent align="start" sideOffset={4}>
        {options.map((option) => (
          <MenuItem
            key={option.value}
            onSelect={() => onChange(option.value)}
            data-selected={option.value === value || undefined}
          >
            {option.label}
            {option.value === value ? <Icon name="check" size={12} className="menu__check" /> : null}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
