import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import type { ReactNode } from "react";
import { cn } from "../utils";

export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;

export type MenuContentProps = {
  children: ReactNode;
  align?: "start" | "center" | "end";
  side?: "top" | "right" | "bottom" | "left";
  sideOffset?: number;
};

export function MenuContent({ children, align = "end", side, sideOffset = 6 }: MenuContentProps) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content className="menu" align={align} side={side} sideOffset={sideOffset}>
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

export type MenuItemProps = DropdownMenu.DropdownMenuItemProps & {
  danger?: boolean;
};

export function MenuItem({ danger = false, className, ...rest }: MenuItemProps) {
  return (
    <DropdownMenu.Item
      className={cn("menu__item", danger && "menu__item--danger", className)}
      {...rest}
    />
  );
}

export function MenuSeparator() {
  return <DropdownMenu.Separator className="menu__separator" />;
}
