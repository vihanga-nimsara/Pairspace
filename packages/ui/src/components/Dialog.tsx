import * as RadixDialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";

export const Dialog = RadixDialog.Root;
export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;

export type DialogContentProps = {
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg" | "xl";
  printMode?: "report";
};

export function DialogContent({
  title,
  description,
  children,
  footer,
  size = "md",
  printMode,
}: DialogContentProps) {
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className="scrim" />
      <RadixDialog.Content
        className="dialog"
        data-size={size === "md" ? undefined : size}
        data-print={printMode}
        {...(description ? {} : { "aria-describedby": undefined })}
      >
        <RadixDialog.Title className="dialog__title">{title}</RadixDialog.Title>
        {description ? (
          <RadixDialog.Description className="dialog__desc">{description}</RadixDialog.Description>
        ) : null}
        {children ? <div className="dialog__body">{children}</div> : null}
        {footer ? <div className="dialog__footer">{footer}</div> : null}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}
