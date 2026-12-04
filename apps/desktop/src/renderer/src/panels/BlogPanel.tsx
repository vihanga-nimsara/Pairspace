import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PaddockInput, PaddockPost } from "@pairspace/shared";
import { Badge, Button, Icon, IconButton, Input, Switch } from "@pairspace/ui";
import { usePaddock } from "../lib/use-paddock";

type Draft = {
  id: string | null;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  image: string;
  author: string;
  published: boolean;
  created_at: string | null;
  updated_at: string | null;
};

type Filter = "all" | "published" | "draft";

function blankDraft(): Draft {
  return {
    id: null,
    title: "",
    slug: "",
    excerpt: "",
    content: "",
    image: "",
    author: "F1 Paddock SL",
    published: false,
    created_at: null,
    updated_at: null,
  };
}

function toDraft(post: PaddockPost): Draft {
  return {
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt ?? "",
    content: post.content,
    image: post.image ?? "",
    author: post.author ?? "F1 Paddock SL",
    published: post.published,
    created_at: post.created_at,
    updated_at: post.updated_at,
  };
}

function signature(draft: Draft | null): string {
  if (!draft) return "";
  return JSON.stringify([
    draft.title,
    draft.slug,
    draft.excerpt,
    draft.content,
    draft.image,
    draft.author,
    draft.published,
  ]);
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function readMinutes(text: string): number {
  return Math.max(1, Math.round(words(text) / 200));
}

function paragraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/* -------------------------------------------------------------------------- */

export function BlogPanel() {
  const paddock = usePaddock();
  const { status } = paddock;

  if (!status) {
    return (
      <div className="empty" style={{ flex: 1 }}>
        <span className="empty__text">Loading the blog studio…</span>
      </div>
    );
  }

  if (!status.configured) {
    return (
      <div className="blog-connect">
        <div className="blog-connect__card">
          <span className="blog-connect__mark"><Icon name="file" size={22} /></span>
          <h2 className="panel-head__title">Blog studio is not configured</h2>
          <p className="t-caption" style={{ margin: 0 }}>
            Add the F1 Supabase project to the desktop app environment, then restart PairSpace:
          </p>
          <pre className="blog-connect__code">{`PADDOCK_SUPABASE_URL=https://<project>.supabase.co
PADDOCK_SUPABASE_ANON_KEY=<anon key>
PADDOCK_SITE_URL=https://www.f1paddocksl.com`}</pre>
          <p className="t-caption" style={{ margin: 0 }}>
            Use the public anon key only — never the service role key.
          </p>
        </div>
      </div>
    );
  }

  if (!status.signedIn) {
    return <PaddockLogin
      siteUrl={status.siteUrl}
      error={paddock.error}
      onSignIn={paddock.signIn}
    />;
  }

  return (
    <Studio
      paddock={paddock}
      siteUrl={status.siteUrl}
      email={status.email ?? ""}
    />
  );
}

/* -------------------------------------------------------------------------- */

function PaddockLogin({
  siteUrl,
  error,
  onSignIn,
}: {
  siteUrl: string;
  error: string | null;
  onSignIn: (email: string, password: string) => Promise<boolean>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    await onSignIn(email.trim(), password);
    setBusy(false);
  }

  return (
    <div className="blog-connect">
      <form className="blog-connect__card" onSubmit={submit}>
        <div className="blog-connect__brand">
          <span className="blog-connect__mark blog-connect__mark--f1">F1</span>
          <div>
            <div className="panel-head__title">Paddock Studio</div>
            <div className="t-caption">Publish posts to {siteUrl.replace(/^https?:\/\//, "")}</div>
          </div>
        </div>

        <p className="t-caption" style={{ margin: 0 }}>
          Sign in with the admin account from the F1 Supabase project.
        </p>

        <label className="field">
          <span className="field__label">Email</span>
          <Input
            type="email"
            autoComplete="username"
            placeholder="admin@f1paddocksl.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">Password</span>
          <Input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>

        {error ? <p className="blog-connect__error">{error}</p> : null}

        <Button type="submit" loading={busy} disabled={!email.trim() || !password}>
          Sign in
        </Button>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

type PaddockState = ReturnType<typeof usePaddock>;

function Studio({
  paddock,
  siteUrl,
  email,
}: {
  paddock: PaddockState;
  siteUrl: string;
  email: string;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"preview" | "details">("preview");
  const [view, setView] = useState<"overview" | "posts">("overview");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const dirty = Boolean(draft) && signature(draft) !== saved;

  const patch = useCallback((changes: Partial<Draft>) => {
    setDraft((current) => (current ? { ...current, ...changes } : current));
  }, []);

  const confirmDiscard = useCallback(() => {
    if (!dirty) return true;
    return window.confirm("Discard the unsaved changes to this post?");
  }, [dirty]);

  const selectPost = useCallback(
    (post: PaddockPost) => {
      if (draft?.id === post.id && !dirty) return;
      if (!confirmDiscard()) return;
      const next = toDraft(post);
      setDraft(next);
      setSaved(signature(next));
      setView("posts");
    },
    [confirmDiscard, dirty, draft?.id],
  );

  const newPost = useCallback(() => {
    if (!confirmDiscard()) return;
    const next = blankDraft();
    setDraft(next);
    setSaved(signature(next));
    setView("posts");
    setTab("preview");
    setTimeout(() => document.getElementById("paddock-title")?.focus(), 30);
  }, [confirmDiscard]);

  const save = useCallback(async () => {
    if (!draft || saving) return;
    const title = draft.title.trim();
    const content = draft.content.trim();
    if (!title) {
      document.getElementById("paddock-title")?.focus();
      return;
    }
    if (!content) {
      document.getElementById("paddock-body")?.focus();
      return;
    }

    const input: PaddockInput = {
      id: draft.id,
      title,
      slug: draft.slug.trim() || slugify(title),
      excerpt: draft.excerpt.trim(),
      content: draft.content,
      image: draft.image.trim(),
      author: draft.author.trim() || "F1 Paddock SL",
      published: draft.published,
    };

    setSaving(true);
    const result = await paddock.save(input);
    setSaving(false);
    if (!result) return;

    const next = toDraft(result);
    setDraft(next);
    setSaved(signature(next));
  }, [draft, paddock, saving]);

  const remove = useCallback(async () => {
    if (!draft?.id || deleting) return;
    if (!window.confirm(`Delete “${draft.title || "Untitled"}”? This cannot be undone.`)) return;
    setDeleting(true);
    const ok = await paddock.remove(draft.id);
    setDeleting(false);
    if (!ok) return;
    setDraft(null);
    setSaved("");
  }, [deleting, draft?.id, draft?.title, paddock]);

  const onUpload = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setUploading(true);
      const url = await paddock.upload(file);
      setUploading(false);
      if (url) patch({ image: url });
      if (fileRef.current) fileRef.current.value = "";
    },
    [paddock, patch],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  const counts = useMemo(
    () => ({
      all: paddock.posts.length,
      published: paddock.posts.filter((post) => post.published).length,
      draft: paddock.posts.filter((post) => !post.published).length,
    }),
    [paddock.posts],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return paddock.posts.filter((post) => {
      if (filter === "published" && !post.published) return false;
      if (filter === "draft" && post.published) return false;
      if (!needle) return true;
      return (
        post.title.toLowerCase().includes(needle) ||
        post.slug.toLowerCase().includes(needle) ||
        (post.excerpt ?? "").toLowerCase().includes(needle)
      );
    });
  }, [filter, paddock.posts, query]);

  const slug = draft ? draft.slug.trim() || slugify(draft.title) : "";
  const wordTotal = draft ? words(draft.content) : 0;
  const host = siteUrl.replace(/^https?:\/\//, "");

  const siteStats = useMemo(() => {
    const published = paddock.posts.filter((post) => post.published).length;
    return {
      total: paddock.posts.length,
      published,
      drafts: paddock.posts.length - published,
      words: paddock.posts.reduce((sum, post) => sum + words(post.content), 0),
      lastUpdated: paddock.posts.reduce(
        (latest, post) => (post.updated_at > latest ? post.updated_at : latest),
        "",
      ),
    };
  }, [paddock.posts]);

  return (
    <div className="blog-project">
      <header className="topbar">
        <div className="topbar__title">
          <span className="t-truncate">F1 Paddock Blog</span>
          <span className="topbar__sep">/</span>
          <span className="topbar__meta t-truncate">{host}</span>
        </div>

        <Badge tone={siteStats.drafts ? "warning" : "neutral"} className="badge--dot">
          {siteStats.published} live · {siteStats.drafts} drafts
        </Badge>

        <div className="topbar__actions">
          <IconButton label="Reload posts" size="sm" onClick={() => void paddock.refresh()}>
            <Icon name="refresh" size={15} />
          </IconButton>
          <Button
            variant="secondary"
            size="sm"
            leading={<Icon name="external" size={14} />}
            onClick={() => window.open(`${siteUrl}/stories`, "_blank")}
          >
            Open site
          </Button>
          <Button size="sm" leading={<Icon name="plus" size={14} />} onClick={newPost}>
            New post
          </Button>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Blog views">
        <button
          type="button"
          role="tab"
          className="tab"
          aria-selected={view === "overview"}
          onClick={() => setView("overview")}
        >
          <Icon name="chart" size={13} />
          Overview
        </button>
        <button
          type="button"
          role="tab"
          className="tab"
          aria-selected={view === "posts"}
          onClick={() => setView("posts")}
        >
          <Icon name="file" size={13} />
          Posts
        </button>
      </div>

      <div className="blog" data-view={view}>
      <aside className="blog__rail">
        <div className="blog__rail-head">
          <span className="blog__rail-title">Posts</span>
          <span className="blog__rail-count">{counts.all}</span>
          <div className="blog__rail-actions">
            <IconButton label="Reload posts" size="sm" onClick={() => void paddock.refresh()}>
              <Icon name="refresh" size={13} />
            </IconButton>
            <IconButton label="New post" size="sm" onClick={newPost}>
              <Icon name="plus" size={13} />
            </IconButton>
          </div>
        </div>

        <div className="blog__search">
          <Input
            aria-label="Search posts"
            placeholder="Search posts…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <div className="blog__filters" role="tablist" aria-label="Filter posts">
          {([
            ["all", "All", counts.all],
            ["published", "Live", counts.published],
            ["draft", "Drafts", counts.draft],
          ] as const).map(([value, label, count]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              className="blog__filter"
              onClick={() => setFilter(value)}
            >
              {label}
              <span className="blog__filter-count">{count}</span>
            </button>
          ))}
        </div>

        <div className="blog__list">
          {paddock.loading ? (
            <div className="blog__hint">Loading posts…</div>
          ) : paddock.error ? (
            <div className="blog__error">
              <span>{paddock.error}</span>
              <button type="button" onClick={() => void paddock.refresh()}>Try again</button>
            </div>
          ) : !filtered.length ? (
            <div className="blog__hint">
              {paddock.posts.length ? "No posts match that search." : "No posts yet. Start with New post."}
            </div>
          ) : (
            filtered.map((post) => {
              const active = draft?.id === post.id;
              return (
                <button
                  key={post.id}
                  type="button"
                  className="blog__item"
                  aria-current={active ? "page" : undefined}
                  onClick={() => selectPost(post)}
                >
                  <span className="blog__item-mark">{(post.title.trim()[0] || "?").toUpperCase()}</span>
                  <span className="blog__item-text">
                    <span className="blog__item-title">{post.title || "Untitled"}</span>
                    <span className="blog__item-meta">
                      <span className={`blog__dot${post.published ? " blog__dot--live" : ""}`} />
                      {post.published ? "Published" : "Draft"} · {formatDate(post.created_at)}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="blog__rail-foot">
          <span className="t-caption t-truncate">{email}</span>
          <button type="button" className="blog__signout" onClick={() => void paddock.signOut()}>
            Sign out
          </button>
        </div>
      </aside>

      <section className="blog__main">
        {view === "posts" && draft ? (
        <header className="blog__bar">
          <div className="blog__bar-text">
            <span className="blog__bar-title">{draft ? draft.title || "Untitled" : "Blog"}</span>
            <span className="blog__bar-sub">
              {draft
                ? `${wordTotal ? `${wordTotal} words · ${readMinutes(draft.content)} min read` : "Empty body"}`
                : "Select a post or write a new one"}
            </span>
          </div>
          {dirty ? <Badge tone="warning">Unsaved</Badge> : null}
          {paddock.notice ? <span className="blog__notice">{paddock.notice}</span> : null}
          <div className="blog__bar-actions">
            {draft?.id ? (
              <IconButton
                label="Delete post"
                size="sm"
                disabled={deleting}
                onClick={() => void remove()}
              >
                <Icon name="trash" size={14} />
              </IconButton>
            ) : null}
            <Button
              size="sm"
              loading={saving}
              disabled={!draft || (!dirty && Boolean(draft?.id))}
              leading={<Icon name="check" size={13} />}
              onClick={() => void save()}
            >
              {draft?.id ? "Save changes" : "Save post"}
            </Button>
          </div>
        </header>
        ) : null}

        <div className="blog__scroll">
          {view === "posts" && draft ? (
            <div className="blog__form">
              <label className="field">
                <span className="field__label">Title</span>
                <Input
                  id="paddock-title"
                  placeholder="Race weekend recap…"
                  value={draft.title}
                  onChange={(event) => patch({ title: event.target.value })}
                />
              </label>

              <div className="blog__row">
                <label className="field">
                  <span className="field__label">Slug (URL)</span>
                  <div className="blog__inline">
                    <Input
                      className="blog__mono"
                      placeholder={slugify(draft.title) || "race-weekend-recap"}
                      value={draft.slug}
                      onChange={(event) => patch({ slug: slugify(event.target.value) })}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => patch({ slug: slugify(draft.title) })}
                    >
                      Auto
                    </Button>
                  </div>
                  <span className="blog__url t-truncate">
                    {siteUrl}/stories/{slug || "…"}
                  </span>
                </label>

                <label className="field">
                  <span className="field__label">Author</span>
                  <Input
                    value={draft.author}
                    onChange={(event) => patch({ author: event.target.value })}
                  />
                </label>
              </div>

              <label className="field">
                <span className="field__label">Excerpt</span>
                <textarea
                  className="textarea"
                  rows={2}
                  placeholder="One or two lines shown on cards and search results."
                  value={draft.excerpt}
                  onChange={(event) => patch({ excerpt: event.target.value })}
                />
                <span className="blog__url" style={{ textAlign: "right" }}>
                  {draft.excerpt.trim().length} / 200
                </span>
              </label>

              <div className="field">
                <span className="field__label">Cover image</span>
                <div className="blog__inline">
                  <Input
                    placeholder="https://…"
                    value={draft.image}
                    onChange={(event) => patch({ image: event.target.value })}
                  />
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    hidden
                    onChange={(event) => void onUpload(event.target.files?.[0])}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={uploading}
                    leading={<Icon name="upload" size={13} />}
                    onClick={() => fileRef.current?.click()}
                  >
                    Upload
                  </Button>
                </div>
                {draft.image ? (
                  <img className="blog__cover" src={draft.image} alt="Cover preview" />
                ) : null}
              </div>

              <label className="field" style={{ flex: 1 }}>
                <span className="field__label">Body</span>
                <textarea
                  id="paddock-body"
                  className="textarea blog__body"
                  placeholder="Write the post here. Separate paragraphs with a blank line."
                  value={draft.content}
                  onChange={(event) => patch({ content: event.target.value })}
                />
                <span className="blog__url">
                  {wordTotal ? `${wordTotal} words · ${readMinutes(draft.content)} min read` : "Empty body"}
                </span>
              </label>

              <div className="blog__publish">
                <Switch
                  checked={draft.published}
                  onChange={(next) => patch({ published: next })}
                  label="Published"
                />
                <span className="t-sm">Published (visible on the website)</span>
                <Badge tone={draft.published ? "live" : "neutral"} className="blog__publish-badge">
                  {draft.published ? "Live" : "Draft"}
                </Badge>
              </div>
            </div>
          ) : view === "overview" ? (
            <div className="blog-home">
              <div className="blog-home__hero">
                <div>
                  <h1 className="blog-home__title">Website posts</h1>
                  <p className="blog-home__sub">
                    Everything published here goes live on {host} right away.
                  </p>
                </div>
                <Button size="sm" leading={<Icon name="plus" size={13} />} onClick={newPost}>
                  Write a post
                </Button>
              </div>

              <div className="blog-stats">
                {[
                  ["Posts", siteStats.total, "All posts"],
                  ["Published", siteStats.published, "Live on the site"],
                  ["Drafts", siteStats.drafts, "Not public yet"],
                  ["Words", siteStats.words, "Across every post"],
                ].map(([label, value, hint]) => (
                  <div className="blog-stat" key={String(label)}>
                    <span className="blog-stat__value">{value}</span>
                    <span className="blog-stat__label">{label}</span>
                    <span className="blog-stat__hint">{hint}</span>
                  </div>
                ))}
              </div>

              <div className="blog-home__grid">
                <div className="blog-home__card">
                  <div className="blog-home__card-title">Website</div>
                  <dl className="blog-home__facts">
                    <div>
                      <dt>Site</dt>
                      <dd>{host}</dd>
                    </div>
                    <div>
                      <dt>Stories</dt>
                      <dd className="t-truncate">{`${siteUrl}/stories`}</dd>
                    </div>
                    <div>
                      <dt>Last update</dt>
                      <dd>{formatDate(siteStats.lastUpdated || null)}</dd>
                    </div>
                    <div>
                      <dt>Covers</dt>
                      <dd>blog-images bucket</dd>
                    </div>
                  </dl>
                  <div className="blog-home__actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      leading={<Icon name="external" size={13} />}
                      onClick={() => window.open(`${siteUrl}/stories`, "_blank")}
                    >
                      Stories page
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      leading={<Icon name="external" size={13} />}
                      onClick={() => window.open(siteUrl, "_blank")}
                    >
                      Homepage
                    </Button>
                  </div>
                </div>

                <div className="blog-home__card">
                  <div className="blog-home__card-title">Recent posts</div>
                  {paddock.posts.length ? (
                    <div className="blog-home__recent">
                      {paddock.posts.slice(0, 5).map((post) => (
                        <button
                          key={post.id}
                          type="button"
                          className="blog-home__recent-item"
                          onClick={() => selectPost(post)}
                        >
                          <span className="blog-home__recent-title t-truncate">
                            {post.title || "Untitled"}
                          </span>
                          <span className={`blog__dot${post.published ? " blog__dot--live" : ""}`} />
                          <span className="blog-home__recent-meta">
                            {formatDate(post.updated_at)}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="t-caption" style={{ margin: 0 }}>
                      No posts yet — write the first one.
                    </p>
                  )}
                </div>
              </div>

              <p className="t-caption" style={{ margin: 0 }}>
                Drafts stay private. Publishing flips a post live on the website immediately, with no
                redeploy.
              </p>
            </div>
          ) : (
            <div className="empty" style={{ minHeight: "100%" }}>
              <span className="empty__icon"><Icon name="file" size={20} /></span>
              <span className="empty__title">Nothing selected</span>
              <span className="empty__text">Pick a post on the left, or write a new one.</span>
              <Button size="sm" leading={<Icon name="plus" size={13} />} onClick={newPost}>
                Write a post
              </Button>
            </div>
          )}
        </div>
      </section>

      <aside className="blog__preview">
        <div className="blog__preview-head">
          {(["preview", "details"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className="blog__tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
            >
              {value}
            </button>
          ))}
        </div>

        <div className="blog__preview-body">
          {tab === "preview" ? (
            <article>
              <p className="blog__url t-truncate">{siteUrl}/stories/{slug || "…"}</p>
              <h1 className="blog__preview-title">{draft?.title || "Untitled post"}</h1>
              {draft?.excerpt ? <p className="blog__preview-excerpt">{draft.excerpt}</p> : null}
              {draft?.image ? <img className="blog__cover" src={draft.image} alt="Cover" /> : null}
              <div className="blog__preview-text">
                {draft && paragraphs(draft.content).length ? (
                  paragraphs(draft.content).map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))
                ) : (
                  <p className="blog__preview-placeholder">The body preview appears here.</p>
                )}
              </div>
              <p className="blog__url" style={{ marginTop: 16 }}>
                {draft?.author || "F1 Paddock SL"} · {wordTotal} words ·{" "}
                {readMinutes(draft?.content ?? "")} min read
              </p>
            </article>
          ) : (
            <dl className="blog__details">
              {([
                ["Status", draft?.published ? "Published" : "Draft"],
                ["Slug", slug || "—"],
                ["Author", draft?.author || "—"],
                ["Created", formatDate(draft?.created_at ?? null)],
                ["Updated", formatDate(draft?.updated_at ?? null)],
                ["Words", String(wordTotal)],
                ["Read time", `${readMinutes(draft?.content ?? "")} min`],
                ["Cover", draft?.image ? "Set" : "None"],
              ] as const).map(([label, value]) => (
                <div key={label} className="blog__detail-row">
                  <dt>{label}</dt>
                  <dd className="t-truncate">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </aside>
      </div>
    </div>
  );
}
