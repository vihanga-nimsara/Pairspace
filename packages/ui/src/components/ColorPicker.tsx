import { useEffect, useRef, useState } from "react";
import { cn } from "../utils";
import { Icon } from "../icons";

export type ColorPickerProps = {
  value: string;
  onChange: (value: string) => void;
  colors?: string[];
  label?: string;
  className?: string;
};

function normalize(input: string) {
  const raw = input.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    return `#${raw
      .split("")
      .map((part) => part + part)
      .join("")}`.toLowerCase();
  }
  if (/^[0-9a-f]{6}$/i.test(raw)) return `#${raw}`.toLowerCase();
  return null;
}

/**
 * A compact ReUI-style colour picker: a trigger swatch, a curated palette and a
 * hex field. The value is always a lowercase `#rrggbb` string.
 */
export function ColorPicker({
  value,
  onChange,
  colors = [],
  label = "Colour",
  className,
}: ColorPickerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value.replace("#", ""));
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(value.replace("#", ""));
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const commit = (next: string) => {
    const hex = normalize(next);
    if (hex) onChange(hex);
    else setDraft(value.replace("#", ""));
  };

  return (
    <div className={cn("color-picker", className)} ref={rootRef}>
      <button
        type="button"
        className="color-picker__trigger"
        aria-label={`${label}: ${value}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="color-picker__swatch" style={{ background: value }} aria-hidden="true" />
        <span className="color-picker__value">{value.toUpperCase()}</span>
        <Icon name="chevron-down" size={12} />
      </button>

      {open ? (
        <div className="color-picker__panel" role="dialog" aria-label={label}>
          {colors.length ? (
            <div className="color-picker__grid" role="group" aria-label={`${label} palette`}>
              {colors.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="color-picker__dot"
                  style={{ background: color }}
                  aria-label={color}
                  aria-pressed={value.toLowerCase() === color.toLowerCase()}
                  onClick={() => onChange(color)}
                />
              ))}
            </div>
          ) : null}
          <label className="color-picker__hex">
            <span>#</span>
            <input
              value={draft}
              maxLength={6}
              spellCheck={false}
              aria-label={`${label} hex value`}
              onChange={(event) => setDraft(event.target.value.replace(/[^0-9a-f]/gi, ""))}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  commit(draft);
                  setOpen(false);
                }
              }}
              onBlur={() => commit(draft)}
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}
