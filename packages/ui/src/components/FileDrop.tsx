import { useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { cn } from "../utils";
import { Icon } from "../icons";
import { IconTile } from "./IconTile";

export type FileDropProps = {
  onFiles: (files: File[]) => void;
  label?: string;
  hint?: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  className?: string;
};

/**
 * ReUI file-upload dropzone: drag files anywhere on the strip, or press it to
 * browse. Owns its input so the caller only receives the `File[]`.
 */
export function FileDrop({
  onFiles,
  label = "Drop files to upload",
  hint = "or browse from this device",
  accept,
  multiple = true,
  disabled = false,
  className,
}: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const take = (files: FileList | null) => {
    const picked = Array.from(files ?? []);
    if (picked.length) onFiles(picked);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    if (disabled) return;
    take(event.dataTransfer.files);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!disabled) inputRef.current?.click();
    }
  };

  return (
    <div
      className={cn("file-drop", className)}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      data-over={over ? "true" : undefined}
      onClick={() => {
        if (!disabled) inputRef.current?.click();
      }}
      onKeyDown={onKeyDown}
      onDragEnter={(event) => {
        event.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={onDrop}
    >
      <IconTile variant={over ? "soft" : "elevated"} size="sm">
        <Icon name="upload" size={15} />
      </IconTile>
      <span className="file-drop__text">
        <span className="file-drop__title">{over ? "Release to upload" : label}</span>
        <span className="file-drop__hint">{hint}</span>
      </span>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          take(event.target.files);
          event.target.value = "";
        }}
      />
    </div>
  );
}
