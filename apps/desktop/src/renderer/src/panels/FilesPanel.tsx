import { useRef, useState, type ChangeEvent } from "react";
import {
  Avatar,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  FileDrop,
  Icon,
  IconButton,
  Input,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "@pairspace/ui";
import {
  FILE_KINDS,
  resolveMember,
  formatBytes,
  kindForName,
  type FileItem,
} from "../lib/hub";
import type { Hub } from "../lib/use-hub";

type LinkProvider = "drive" | "github";

type ParsedLink = {
  host: string;
  path: string;
  fileName: string;
};

function isHttpUrl(value: string | null | undefined): value is string {
  return Boolean(value && /^https?:\/\//i.test(value.trim()));
}

function parseLink(value: string | null | undefined): ParsedLink | null {
  if (!isHttpUrl(value)) return null;
  try {
    const url = new URL(value.trim());
    const segments = url.pathname.split("/").filter(Boolean);
    const last = segments[segments.length - 1] ?? "";
    let fileName = "";
    try {
      fileName = decodeURIComponent(last);
    } catch {
      fileName = last;
    }
    return {
      host: url.hostname.replace(/^www\./i, ""),
      path: decodeURIComponent(url.pathname),
      fileName,
    };
  } catch {
    return null;
  }
}

function linkFor(file: FileItem): string | null {
  if (isHttpUrl(file.externalUrl)) return file.externalUrl.trim();
  // Older rows stored the URL in the first version note.
  if (file.kind === "drive" || file.kind === "github") {
    const note = file.versions[0]?.note;
    return isHttpUrl(note) ? note.trim() : null;
  }
  return null;
}

function openExternal(url: string) {
  // The main process turns window.open into the system browser.
  window.open(url, "_blank");
}

function LinkDialog({
  provider,
  hub,
  onClose,
}: {
  provider: LinkProvider | null;
  hub: Hub;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const isDrive = provider === "drive";
  const preview = parseLink(url);
  const title = name.trim() || preview?.fileName || "";

  function submit() {
    if (!provider || !isHttpUrl(url)) return;
    hub.addLinkFile({
      name: title || "Untitled link",
      provider,
      url: url.trim(),
    });
    onClose();
  }

  return (
    <Dialog open={provider !== null} onOpenChange={(value) => (value ? undefined : onClose())}>
      <DialogContent
        title={isDrive ? "Link Google Drive" : "Link GitHub"}
        description={
          isDrive
            ? "Keep large files in Drive and link the folder here. Versions stay in Drive."
            : "Link the repository or an issue. Commits show up in the activity timeline."
        }
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Cancel</Button>
            </DialogClose>
            <Button size="sm" disabled={!isHttpUrl(url)} onClick={submit}>
              Add link
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="field">
            <span className="field__label">URL</span>
            <Input
              autoFocus
              placeholder={isDrive ? "https://drive.google.com/…" : "https://github.com/…"}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
            />
          </label>
          <label className="field">
            <span className="field__label">Name (optional)</span>
            <Input
              placeholder={preview?.fileName || (isDrive ? "Shared research folder" : "pairspace/mobile-app")}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          {preview ? (
            <div className="link-preview">
              <span className="link-preview__icon">
                <Icon name={isDrive ? "cloud" : "github"} size={18} />
              </span>
              <div className="link-preview__body">
                <div className="link-preview__title t-truncate">{title}</div>
                <div className="link-preview__url t-truncate">
                  {preview.host}
                  {preview.path}
                </div>
                <div className="link-preview__meta">
                  {isDrive ? "Google Drive link" : "GitHub link"} · opens in your browser
                </div>
              </div>
            </div>
          ) : url.trim() ? (
            <p className="t-caption" style={{ margin: 0, color: "var(--error)" }}>
              Paste a full link starting with https://
            </p>
          ) : null}
          <p className="t-caption" style={{ margin: 0 }}>
            Only the link is stored. PairSpace never uploads Drive or GitHub content.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function FileViewer({ file, hub, onClose }: { file: FileItem; hub: Hub; onClose: () => void }) {
  const [comment, setComment] = useState("");
  const comments = hub.fileComments.filter((entry) => entry.fileId === file.id);
  const kind = FILE_KINDS[file.kind as keyof typeof FILE_KINDS];
  const owner = resolveMember(hub.workspace.members, file.owner);
  const link = linkFor(file);
  const parsed = parseLink(link);
  const isLink = Boolean(link) || file.kind === "drive" || file.kind === "github";

  function send() {
    if (!comment.trim()) return;
    hub.addFileComment(file.id, comment.trim());
    setComment("");
  }

  return (
    <Dialog open onOpenChange={(value) => (value ? undefined : onClose())}>
      <DialogContent
        size="lg"
        title={file.name}
        description={`${kind.label} · ${file.folder} · ${file.size}`}
        footer={
          <>
            <span className="t-caption" style={{ marginRight: "auto" }}>
              Updated {file.updated} by {owner?.name ?? file.owner}
            </span>
            <DialogClose asChild>
              <Button variant="secondary" size="sm">Close</Button>
            </DialogClose>
          </>
        }
      >
        {link && parsed ? (
          <div className="link-preview">
            <span className="link-preview__icon">
              <Icon
                name={file.kind === "github" ? "github" : file.kind === "drive" ? "cloud" : "link"}
                size={18}
              />
            </span>
            <div className="link-preview__body">
              <div className="link-preview__title t-truncate">{file.name}</div>
              <div className="link-preview__url t-truncate">
                {parsed.host}
                {parsed.path}
              </div>
              <div className="link-preview__meta">
                {file.kind === "github"
                  ? "GitHub link"
                  : file.kind === "drive"
                    ? "Google Drive link"
                    : "External link"}{" "}
                · opens in your browser
              </div>
            </div>
            <Button
              size="sm"
              leading={<Icon name="external" size={13} />}
              onClick={() => openExternal(link)}
            >
              Open
            </Button>
          </div>
        ) : null}

        {!isLink ? (
        <div className="versions">
          {file.versions.map((version, index) => (
            <div key={version.id} className="version" data-current={index === 0}>
              <span className="version__dot" />
              <div className="version__text">
                <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                  <span className="t-body" style={{ color: "var(--text)" }}>{version.label}</span>
                  <span className="t-caption">
                    {resolveMember(hub.workspace.members, version.author)?.name.split(" ")[0] ?? version.author} · {version.when}
                  </span>
                  {index === 0 ? <span className="badge badge--live" style={{ marginLeft: "auto" }}>Current</span> : null}
                </div>
                <div className="t-sm t-faint" style={{ marginTop: 2 }}>{version.note}</div>
              </div>
            </div>
          ))}
        </div>
        ) : null}

        <div className="comments">
          <div className="t-label">Comments · {comments.length}</div>
          {comments.map((entry) => (
            <div key={entry.id} className="comment">
              <Avatar
                name={resolveMember(hub.workspace.members, entry.author)?.name ?? entry.author}
                src={resolveMember(hub.workspace.members, entry.author)?.avatarUrl}
                size="sm"
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="comment__meta">
                  <span className="comment__author">{resolveMember(hub.workspace.members, entry.author)?.name ?? entry.author}</span>
                  <span className="t-caption">{entry.when}</span>
                </div>
                <div className="comment__text">{entry.text}</div>
              </div>
            </div>
          ))}
          {!comments.length ? <div className="t-sm t-faint">No comments yet.</div> : null}

          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <Input
              aria-label="Comment on file"
              placeholder="Leave a comment…"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") send();
              }}
            />
            <Button size="sm" variant="secondary" disabled={!comment.trim()} onClick={send}>
              Comment
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function FilesPanel({ hub }: { hub: Hub }) {
  const [folder, setFolder] = useState("All");
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [linkProvider, setLinkProvider] = useState<LinkProvider | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const folders = ["All", ...Array.from(new Set(hub.files.map((file) => file.folder)))];
  const visible = folder === "All" ? hub.files : hub.files.filter((file) => file.folder === folder);
  const viewer = hub.files.find((file) => file.id === viewerId) ?? null;

  function uploadFiles(picked: File[]) {
    if (!picked.length) return;
    hub.addFiles(
      picked.map((item) => ({
        id: crypto.randomUUID(),
        workspaceId: hub.workspace.id,
        name: item.name,
        kind: kindForName(item.name),
        folder: folder === "All" ? "Uploads" : folder,
        owner: "vihanga",
        updated: "Just now",
        size: formatBytes(item.size),
        comments: 0,
        versions: [
          {
            id: crypto.randomUUID(),
            label: "v1",
            author: "vihanga",
            when: "Just now",
            note: "Uploaded from this device.",
          },
        ],
        upload: item,
      })),
    );
  }

  function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    uploadFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  }

  return (
    <div className="pane">
      <div className="toolbar toolbar--bordered">
        <div className="panel-head__text">
          <div className="panel-head__title">Files</div>
          <div className="panel-head__sub">
            {hub.files.length} items · {folders.length - 1} folders · linked Drive and GitHub stay where they are
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          leading={<Icon name="upload" size={14} />}
          onClick={() => fileInput.current?.click()}
        >
          Upload
        </Button>
        <Menu>
          <MenuTrigger asChild>
            <Button size="sm" leading={<Icon name="link" size={14} />} data-smoke="link-menu">
              Link
            </Button>
          </MenuTrigger>
          <MenuContent align="end" sideOffset={6}>
            <MenuItem onSelect={() => setLinkProvider("drive")}>
              <Icon name="cloud" size={14} /> Google Drive
            </MenuItem>
            <MenuItem onSelect={() => setLinkProvider("github")}>
              <Icon name="github" size={14} /> GitHub
            </MenuItem>
          </MenuContent>
        </Menu>
        <input ref={fileInput} type="file" multiple hidden onChange={handleUpload} />
      </div>

      <div className="pane__scroll">
        <div className="section section--wide">
          <div className="folder-bar">
            {folders.map((name) => {
              const count = name === "All" ? hub.files.length : hub.files.filter((item) => item.folder === name).length;
              return (
                <button
                  key={name}
                  type="button"
                  className="chip chip--button"
                  aria-pressed={folder === name}
                  data-active={folder === name}
                  onClick={() => setFolder(name)}
                >
                  <Icon name="folder" size={12} />
                  {name}
                  <span className="folder-bar__count">{count}</span>
                </button>
              );
            })}
          </div>

          <FileDrop
            onFiles={uploadFiles}
            label="Drop files to upload"
            hint={`Saves into ${folder === "All" ? "Uploads" : folder}`}
          />

          <div className="file-list">
            {visible.map((file) => {
              const kind = FILE_KINDS[file.kind as keyof typeof FILE_KINDS];
              const owner = resolveMember(hub.workspace.members, file.owner);
              const linkUrl = linkFor(file);
              return (
                <div
                  key={file.id}
                  role="button"
                  tabIndex={0}
                  className="file-row"
                  onClick={() => setViewerId(file.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setViewerId(file.id);
                    }
                  }}
                >
                  <span className="file-row__icon">
                    <Icon name={kind.icon} size={16} />
                  </span>
                  <span className="file-row__text">
                    <span className="file-row__name t-truncate">{file.name}</span>
                    <span className="file-row__meta">
                      {file.folder} · {owner?.name.split(" ")[0] ?? file.owner} · {file.updated} · {file.size}
                    </span>
                  </span>
                  <span className="file-row__trailing">
                    {file.comments > 0 ? (
                      <span className="file-stat" title={`${file.comments} comments`}>
                        <Icon name="message" size={12} /> {file.comments}
                      </span>
                    ) : null}
                    {linkUrl ? (
                      <span className="file-stat" title="External link">
                        <Icon name="link" size={12} /> Link
                      </span>
                    ) : (
                      <span className="file-stat" title={`${file.versions.length} versions`}>
                        <Icon name="branch" size={12} /> {file.versions.length}
                      </span>
                    )}
                    {linkUrl ? (
                      <button
                        type="button"
                        className="file-row__open"
                        aria-label={`Open ${file.name} in browser`}
                        onClick={(event) => {
                          event.stopPropagation();
                          openExternal(linkUrl);
                        }}
                      >
                        <Icon name="external" size={13} />
                      </button>
                    ) : (
                      <Icon name="chevron-right" size={14} />
                    )}
                  </span>
                </div>
              );
            })}

            {!visible.length ? (
              <div className="empty">
                <span className="empty__icon"><Icon name="folder" size={18} /></span>
                <span className="empty__title">This folder is empty</span>
                <span className="empty__text">Upload a file or link a Drive folder to get started.</span>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {viewer ? <FileViewer key={viewer.id} file={viewer} hub={hub} onClose={() => setViewerId(null)} /> : null}
      <LinkDialog key={linkProvider ?? "none"} provider={linkProvider} hub={hub} onClose={() => setLinkProvider(null)} />
    </div>
  );
}
