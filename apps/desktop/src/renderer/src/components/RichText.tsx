import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@pairspace/ui";

/**
 * A small, predictable rich-text layer for the blog studio.
 *
 * Posts are stored as a restricted HTML subset (paragraphs, emphasis, lists,
 * quotes and links). Everything else is stripped before it is saved, so the
 * website can render the body safely without trusting the clipboard.
 */

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "ul",
  "ol",
  "li",
  "blockquote",
  "h2",
  "h3",
  "a",
]);

const BLOCK_TAGS = new Set(["p", "li", "blockquote", "h2", "h3", "div", "ul", "ol"]);

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanChildren(parent: Node, doc: Document) {
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) continue;

    if (child.nodeType === Node.COMMENT_NODE) {
      parent.removeChild(child);
      continue;
    }

    if (child.nodeType !== Node.ELEMENT_NODE) {
      parent.removeChild(child);
      continue;
    }

    const element = child as HTMLElement;
    const tag = element.tagName.toLowerCase();

    if (!ALLOWED_TAGS.has(tag)) {
      // Keep the words, drop the wrapper (Word/Google Docs paste a lot of these).
      cleanChildren(element, doc);
      while (element.firstChild) parent.insertBefore(element.firstChild, element);
      parent.removeChild(element);
      continue;
    }

    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      if (tag === "a" && name === "href") {
        if (!/^(https?:|mailto:)/i.test(attribute.value.trim())) {
          element.removeAttribute(attribute.name);
        }
        continue;
      }
      if (tag === "a" && (name === "target" || name === "rel")) continue;
      element.removeAttribute(attribute.name);
    }

    if (tag === "a" && element.getAttribute("href")) {
      element.setAttribute("target", "_blank");
      element.setAttribute("rel", "noopener noreferrer");
    }

    cleanChildren(element, doc);
  }
}

export function sanitizeRichText(input: string): string {
  if (!input) return "";
  const doc = new DOMParser().parseFromString(`<body>${input}</body>`, "text/html");
  cleanChildren(doc.body, doc);
  const html = doc.body.innerHTML.trim();
  return isRichTextEmpty(html) ? "" : html;
}

export function looksLikeRichText(value: string): boolean {
  return /<(p|h[23]|ul|ol|blockquote|div|br|strong|em|u)\b/i.test(value);
}

export function richTextFromPlain(text: string): string {
  const normalised = text.replace(/\r\n/g, "\n").trim();
  if (!normalised) return "";
  return normalised
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** Accepts legacy plain-text bodies and returns editor-ready HTML. */
export function toEditorHtml(value: string): string {
  return looksLikeRichText(value) ? sanitizeRichText(value) : richTextFromPlain(value);
}

export function richTextToPlain(html: string): string {
  if (!html) return "";
  if (!looksLikeRichText(html)) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const element of Array.from(doc.body.querySelectorAll("*"))) {
    if (BLOCK_TAGS.has(element.tagName.toLowerCase())) element.append("\n");
  }
  return (doc.body.textContent ?? "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function isRichTextEmpty(html: string): boolean {
  return !richTextToPlain(html).trim();
}

/** Renders the sanitized body in the studio preview. */
export function RichTextView({ html, className }: { html: string; className?: string }) {
  return (
    <div
      className={cn("rich-text", className)}
      dangerouslySetInnerHTML={{ __html: sanitizeRichText(html) }}
    />
  );
}

type Tool = {
  key: string;
  label: string;
  title: string;
  command?: string;
  argument?: string;
  state?: string;
  className?: string;
};

const TOOLS: Tool[] = [
  { key: "bold", label: "B", title: "Bold (Ctrl+B)", command: "bold", state: "bold", className: "rich-tool--bold" },
  { key: "italic", label: "I", title: "Italic (Ctrl+I)", command: "italic", state: "italic", className: "rich-tool--italic" },
  { key: "underline", label: "U", title: "Underline (Ctrl+U)", command: "underline", state: "underline", className: "rich-tool--underline" },
  { key: "heading", label: "H2", title: "Heading", command: "formatBlock", argument: "h2", state: "h2" },
  { key: "bullets", label: "•", title: "Bulleted list", command: "insertUnorderedList", state: "insertUnorderedList" },
  { key: "numbers", label: "1.", title: "Numbered list", command: "insertOrderedList", state: "insertOrderedList" },
  { key: "quote", label: "❝", title: "Quote", command: "formatBlock", argument: "blockquote", state: "blockquote" },
  { key: "clear", label: "Tx", title: "Clear formatting" },
];

type RichTextEditorProps = {
  id?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
};

export function RichTextEditor({
  id,
  value,
  onChange,
  placeholder = "Write the post…",
  className,
  ariaLabel = "Post body",
}: RichTextEditorProps) {
  const surface = useRef<HTMLDivElement>(null);
  const lastValue = useRef<string>("");
  const [empty, setEmpty] = useState(() => isRichTextEmpty(value));
  const [active, setActive] = useState<string[]>([]);

  const refreshState = useCallback(() => {
    if (!surface.current || document.activeElement !== surface.current) return;
    const next: string[] = [];
    for (const tool of TOOLS) {
      if (!tool.state) continue;
      try {
        if (tool.command === "formatBlock") {
          const current = String(document.queryCommandValue("formatBlock") ?? "")
            .replace(/[<>]/g, "")
            .toLowerCase();
          if (current === tool.state) next.push(tool.key);
        } else if (tool.command && document.queryCommandState(tool.command)) {
          next.push(tool.key);
        }
      } catch {
        // queryCommandState can throw while the selection is outside the editor.
      }
    }
    setActive(next);
  }, []);

  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    if (value !== lastValue.current) {
      element.innerHTML = value;
      lastValue.current = value;
      setEmpty(isRichTextEmpty(value));
    }
  }, [value]);

  useEffect(() => {
    document.addEventListener("selectionchange", refreshState);
    return () => document.removeEventListener("selectionchange", refreshState);
  }, [refreshState]);

  const emit = useCallback(() => {
    const element = surface.current;
    if (!element) return;
    const html = sanitizeRichText(element.innerHTML);
    lastValue.current = html;
    setEmpty(isRichTextEmpty(html));
    onChange(html);
    refreshState();
  }, [onChange, refreshState]);

  const run = useCallback(
    (command: string, argument?: string) => {
      surface.current?.focus();
      document.execCommand(command, false, argument);
      emit();
    },
    [emit],
  );

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!(event.ctrlKey || event.metaKey) || !event.shiftKey) return;
    if (event.key === "7") {
      event.preventDefault();
      run("insertOrderedList");
    } else if (event.key === "8") {
      event.preventDefault();
      run("insertUnorderedList");
    }
  };

  const onPaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain");
    if (!text) return;
    document.execCommand("insertHTML", false, escapeHtml(text).replace(/\n/g, "<br>"));
    emit();
  };

  return (
    <div className={cn("rich", className)}>
      <div className="rich__toolbar" role="toolbar" aria-label="Text formatting">
        {TOOLS.map((tool) => (
          <button
            key={tool.key}
            type="button"
            className={cn("rich-tool", tool.className)}
            title={tool.title}
            aria-label={tool.title}
            aria-pressed={active.includes(tool.key)}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (tool.key === "clear") {
                run("removeFormat");
                run("formatBlock", "p");
                return;
              }
              if (tool.command) run(tool.command, tool.argument);
            }}
          >
            {tool.label}
          </button>
        ))}
        <span className="rich__toolbar-gap" />
        <button
          type="button"
          className="rich-tool"
          title="Undo"
          aria-label="Undo"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => run("undo")}
        >
          ↺
        </button>
        <button
          type="button"
          className="rich-tool"
          title="Redo"
          aria-label="Redo"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => run("redo")}
        >
          ↻
        </button>
      </div>

      <div
        id={id}
        ref={surface}
        className="rich__surface"
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        data-empty={empty ? "true" : "false"}
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={emit}
        onKeyUp={refreshState}
        onMouseUp={refreshState}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
      />
    </div>
  );
}
