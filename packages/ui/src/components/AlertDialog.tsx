import * as RadixAlertDialog from "@radix-ui/react-alert-dialog";
import type { ReactNode } from "react";
import { Button } from "./Button";

export type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** `danger` tints the icon and the confirm action red. */
  tone?: "default" | "danger";
  icon?: ReactNode;
  busy?: boolean;
  onConfirm: () => void;
};

/**
 * ReUI-style alert dialog: it interrupts with a short title, one sentence of
 * context and an explicit cancel/confirm pair. Used for destructive actions
 * instead of `window.confirm`.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  icon,
  busy = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <RadixAlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixAlertDialog.Portal>
        <RadixAlertDialog.Overlay className="scrim" />
        <RadixAlertDialog.Content
          className="alert-dialog"
          data-tone={tone === "danger" ? "danger" : undefined}
        >
          <div className="alert-dialog__head">
            {icon ? <span className="alert-dialog__icon">{icon}</span> : null}
            <RadixAlertDialog.Title className="alert-dialog__title">
              {title}
            </RadixAlertDialog.Title>
            {description ? (
              <RadixAlertDialog.Description className="alert-dialog__desc">
                {description}
              </RadixAlertDialog.Description>
            ) : null}
          </div>
          <div className="alert-dialog__actions">
            <RadixAlertDialog.Cancel asChild>
              <Button variant="secondary" size="sm" disabled={busy}>
                {cancelLabel}
              </Button>
            </RadixAlertDialog.Cancel>
            <RadixAlertDialog.Action asChild>
              <Button
                variant={tone === "danger" ? "danger" : "primary"}
                size="sm"
                loading={busy}
                onClick={onConfirm}
              >
                {confirmLabel}
              </Button>
            </RadixAlertDialog.Action>
          </div>
        </RadixAlertDialog.Content>
      </RadixAlertDialog.Portal>
    </RadixAlertDialog.Root>
  );
}
