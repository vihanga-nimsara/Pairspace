import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "../utils";

export type OTPInputProps = {
  /** Current code, digits only. */
  value: string;
  onChange: (value: string) => void;
  /** Number of slots. Defaults to 6. */
  maxLength?: number;
  label?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  /** Called once every slot is filled. */
  onComplete?: (value: string) => void;
};

/**
 * ReUI input-otp pattern: one box per digit, paste anywhere, Backspace walks
 * back, arrows move the caret and only digits are accepted.
 */
export function OTPInput({
  value,
  onChange,
  maxLength = 6,
  label = "Verification code",
  disabled = false,
  autoFocus = false,
  className,
  onComplete,
}: OTPInputProps) {
  const slots = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: maxLength }, (_, index) => value[index] ?? "");

  const focusSlot = (index: number) => {
    const target = slots.current[Math.max(0, Math.min(maxLength - 1, index))];
    target?.focus();
    target?.select();
  };

  useEffect(() => {
    if (autoFocus) focusSlot(value.length >= maxLength ? maxLength - 1 : value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  const commit = (next: string, focusIndex?: number) => {
    const clean = next.replace(/\D/g, "").slice(0, maxLength);
    onChange(clean);
    if (clean.length === maxLength) onComplete?.(clean);
    if (focusIndex !== undefined) focusSlot(focusIndex);
    else focusSlot(Math.min(clean.length, maxLength - 1));
  };

  const onSlotChange = (index: number, text: string) => {
    const typed = text.replace(/\D/g, "");
    if (!typed) return;
    if (typed.length > 1) {
      // A paste or autofill landed in one slot.
      commit(value.slice(0, index) + typed, index + typed.length);
      return;
    }
    const next = value.split("");
    next[index] = typed;
    commit(next.join("").slice(0, maxLength), index + 1);
  };

  const onKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      const next = value.split("");
      next[index] = "";
      commit(next.join(""), index > 0 ? index - 1 : 0);
      return;
    }
    if (event.key === "Delete") {
      event.preventDefault();
      const next = value.split("");
      next[index] = "";
      commit(next.join(""), index);
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusSlot(index - 1);
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      focusSlot(index + 1);
    }
  };

  const onPaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    event.preventDefault();
    commit(value.slice(0, index) + pasted, index + pasted.length);
  };

  return (
    <div
      className={cn("otp", className)}
      role="group"
      aria-label={label}
      data-smoke="otp-input"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(node) => {
            slots.current[index] = node;
          }}
          className="otp__slot"
          value={digit}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={1}
          aria-label={`${label}, digit ${index + 1} of ${maxLength}`}
          data-filled={digit ? "true" : undefined}
          onChange={(event) => onSlotChange(index, event.target.value)}
          onKeyDown={(event) => onKeyDown(index, event)}
          onPaste={(event) => onPaste(index, event)}
          onFocus={(event) => event.currentTarget.select()}
        />
      ))}
    </div>
  );
}
