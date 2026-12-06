import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { ReactNode } from "react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  Frame,
  FrameDescription,
  FrameHeader,
  FramePanel,
  FrameTitle,
  Icon,
  Input,
  Slider,
  Switch,
} from "@pairspace/ui";
import type { AuthUser, GmailRefreshStatus } from "@pairspace/shared";
import type { Workspace } from "../lib/hub";
import { formatLongDate } from "../lib/hub";
import type { Preferences } from "../lib/use-preferences";
import { getSupabaseClient, isSupabaseConfigured } from "../lib/supabase";
import { updateLabel, useUpdates } from "../lib/use-updates";

type SettingsScreenProps = {
  user: AuthUser;
  prefs: Preferences;
  setPref: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
  workspace: Workspace;
  initialPage?: Page;
  onClose: () => void;
};

type Page = "profile" | "general" | "notifications" | "account" | "about";

const PAGES: { id: Page; label: string; icon: "settings" | "bell" | "at" | "home" | "users"; description: string }[] = [
  {
    id: "profile",
    label: "Profile",
    icon: "users",
    description: "Your public name, ID and avatar.",
  },
  {
    id: "general",
    label: "General",
    icon: "settings",
    description: "How PairSpace behaves on this device.",
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: "bell",
    description: "Choose what shows up in your notifications.",
  },
  {
    id: "account",
    label: "Account",
    icon: "at",
    description: "Your account and this project’s membership.",
  },
  {
    id: "about",
    label: "About",
    icon: "home",
    description: "Version, design source and shortcuts.",
  },
];

const SHORTCUTS = [
  { label: "Toggle sidebar", keys: ["Ctrl", "B"] },
  { label: "Open settings", keys: ["Ctrl", ","] },
  { label: "New project", keys: ["Ctrl", "N"] },
  { label: "Search projects", keys: ["Ctrl", "F"] },
  { label: "Send message", keys: ["Enter"] },
  { label: "New line", keys: ["Shift", "Enter"] },
  { label: "Zoom in", keys: ["Ctrl", "+"] },
  { label: "Zoom out", keys: ["Ctrl", "−"] },
  { label: "Reset zoom", keys: ["Ctrl", "0"] },
];

function Setting({
  label,
  description,
  control,
}: {
  label: string;
  description: string;
  control: ReactNode;
}) {
  return (
    <div className="setting">
      <div className="setting__text">
        <div className="setting__label">{label}</div>
        <div className="setting__desc">{description}</div>
      </div>
      <div className="setting__control">{control}</div>
    </div>
  );
}

const DEV_USER_ID = "00000000-0000-4000-8000-000000000000";

function slugHandle(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 18) || "user"
  );
}

type ProfileState = {
  name: string;
  handle: string;
  bio: string;
  avatar: string;
};

function ProfileSettings({ user }: { user: AuthUser }) {
  const remote = isSupabaseConfigured() && user.id !== DEV_USER_ID;
  const fallbackHandle = `${slugHandle(user.name)}-${user.id.replace(/-/g, "").slice(0, 4)}`;
  const [form, setForm] = useState<ProfileState>({
    name: user.name,
    handle: fallbackHandle,
    bio: "",
    avatar: user.avatarUrl ?? "",
  });
  const [loading, setLoading] = useState(remote);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSaved(false);
    setError(null);
    setForm((current) => ({
      ...current,
      name: user.name,
      avatar: user.avatarUrl ?? "",
      handle: current.handle || fallbackHandle,
    }));

    if (!remote) {
      try {
        const raw = localStorage.getItem(`pairspace.profile.${user.id}`);
        if (raw) {
          const savedProfile = JSON.parse(raw) as Partial<ProfileState>;
          if (!cancelled) {
            setForm({
              name: savedProfile.name || user.name,
              handle: savedProfile.handle || fallbackHandle,
              bio: savedProfile.bio ?? "",
              avatar: savedProfile.avatar ?? user.avatarUrl ?? "",
            });
          }
        }
      } catch {
        // keep fallback
      }
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    (async () => {
      const client = await getSupabaseClient();
      if (!client || cancelled) {
        setLoading(false);
        return;
      }
      const { data, error: fetchError } = await client
        .from("profiles")
        .select("display_name, handle, bio, avatar_url")
        .eq("id", user.id)
        .single();
      if (!cancelled) {
        if (fetchError) {
          setError(fetchError.message);
        } else if (data) {
          setForm({
            name: data.display_name ?? user.name,
            handle: data.handle ?? fallbackHandle,
            bio: data.bio ?? "",
            avatar: data.avatar_url ?? user.avatarUrl ?? "",
          });
        }
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [remote, user.id, user.name, user.avatarUrl, fallbackHandle]);

  function update<K extends keyof ProfileState>(key: K, value: ProfileState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setSaved(false);
    setError(null);
  }

  async function save() {
    const handle = form.handle.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{2,23}$/.test(handle)) {
      setError("The ID must be 3–24 characters: lowercase letters, numbers or dashes.");
      return;
    }
    if (!form.name.trim()) {
      setError("Add a display name.");
      return;
    }
    setSaving(true);
    setError(null);

    if (!remote) {
      try {
        localStorage.setItem(
          `pairspace.profile.${user.id}`,
          JSON.stringify({ ...form, handle, name: form.name.trim() }),
        );
      } catch {
        // ignore storage failures
      }
      setSaving(false);
      setSaved(true);
      toast.success("Profile updated");
      return;
    }

    const client = await getSupabaseClient();
    if (!client) {
      setSaving(false);
      setError("Supabase is not configured.");
      return;
    }
    const { error: saveError } = await client
      .from("profiles")
      .update({
        display_name: form.name.trim(),
        handle,
        bio: form.bio.trim(),
        avatar_url: form.avatar.trim() || null,
      })
      .eq("id", user.id);
    setSaving(false);
    if (saveError) {
      setError(
        /duplicate|unique/i.test(saveError.message)
          ? "That ID is already taken. Try another one."
          : saveError.message,
      );
      return;
    }
    setForm((current) => ({ ...current, handle, name: form.name.trim() }));
    setSaved(true);
    toast.success("Profile updated");
  }

  return (
    <div className="settings-profile">
      <section>
        <div className="settings__section-title">Public profile</div>
        <div className="profile-card">
          <Avatar name={form.name} src={form.avatar || null} size="lg" />
          <div style={{ minWidth: 0 }}>
            <div className="profile-card__name">{form.name || "Your name"}</div>
            <div className="profile-card__handle">@{form.handle || "your-id"}</div>
            <div className="t-caption">
              {form.bio || "Add a short bio so teammates know what you work on."}
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="settings__section-title">Details</div>
        <div className="settings-list" style={{ padding: 12 }}>
          <div className="profile-fields">
            <label className="field">
              <span className="field__label">Display name</span>
              <Input
                value={form.name}
                placeholder="Your name"
                onChange={(event) => update("name", event.target.value)}
              />
            </label>
            <label className="field">
              <span className="field__label">Your ID (used to connect)</span>
              <Input
                value={form.handle}
                placeholder="zagan-1234"
                onChange={(event) => update("handle", event.target.value.toLowerCase())}
              />
            </label>
            <label className="field">
              <span className="field__label">Avatar URL</span>
              <Input
                value={form.avatar}
                placeholder="https://…"
                onChange={(event) => update("avatar", event.target.value)}
              />
            </label>
            <label className="field">
              <span className="field__label">Bio</span>
              <textarea
                className="textarea"
                rows={3}
                placeholder="What are you working on?"
                value={form.bio}
                onChange={(event) => update("bio", event.target.value)}
              />
            </label>
          </div>
        </div>
      </section>

      <section>
        <div className="settings__section-title">Share your ID</div>
        <div className="profile-id">
          <code>@{form.handle || "your-id"}</code>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void navigator.clipboard.writeText(`@${form.handle}`);
              setCopied(true);
              toast.success("PairSpace ID copied", { description: `@${form.handle}` });
            }}
          >
            {copied ? "Copied" : "Copy ID"}
          </Button>
        </div>
        <p className="t-caption" style={{ margin: "8px 0 0" }}>
          Others add this ID from Chat → Direct → Connect by ID to start a private conversation.
        </p>
      </section>

      <div className="profile-actions">
        <Button size="sm" loading={saving} disabled={loading} onClick={() => void save()}>
          Save profile
        </Button>
        {saved ? <span className="t-caption">Profile saved.</span> : null}
        {error ? (
          <span className="t-caption" style={{ color: "var(--error)" }}>{error}</span>
        ) : null}
      </div>
    </div>
  );
}

/** Read, downscale and compress a picked image so it fits in localStorage. */
function readBackgroundImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.onload = () => {
      const source = String(reader.result ?? "");
      const image = new Image();
      image.onerror = () => reject(new Error("That file is not a readable image."));
      image.onload = () => {
        const max = 1920;
        const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          resolve(source);
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.84));
      };
      image.src = source;
    };
    reader.readAsDataURL(file);
  });
}

function BackgroundSettings({
  prefs,
  setPref,
}: {
  prefs: Preferences;
  setPref: SettingsScreenProps["setPref"];
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(
    prefs.backgroundImage.startsWith("data:") ? "" : prefs.backgroundImage,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function applyLink() {
    const value = url.trim();
    if (!value) return;
    if (!/^https?:\/\//i.test(value)) {
      setError("Paste a full image link starting with https://");
      return;
    }
    setBusy(true);
    setError(null);
    const loaded = await new Promise<boolean>((resolve) => {
      const image = new Image();
      image.onload = () => resolve(true);
      image.onerror = () => resolve(false);
      image.src = value;
    });
    setBusy(false);
    if (!loaded) {
      setError("That link could not be loaded. Use the direct image address (for Pinterest: i.pinimg.com/…).");
      return;
    }
    setPref("backgroundImage", value);
  }

  async function pickFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const data = await readBackgroundImage(file);
      setPref("backgroundImage", data);
      setUrl("");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-settings">
      <div className="bg-settings__row">
        <Input
          placeholder="https://i.pinimg.com/…"
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") void applyLink();
          }}
        />
        <Button size="sm" loading={busy} disabled={!url.trim()} onClick={() => void applyLink()}>
          Use link
        </Button>
      </div>
      <div className="bg-settings__row">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => fileInput.current?.click()}
        >
          Upload image
        </Button>
        {prefs.backgroundImage ? (
          <Button
            size="sm"
            variant="quiet"
            onClick={() => {
              setPref("backgroundImage", "");
              setUrl("");
              setError(null);
            }}
          >
            Remove background
          </Button>
        ) : null}
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            void pickFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
      <p className="t-caption" style={{ margin: 0 }}>
        Paste a direct image link from Pinterest, Unsplash or any image host, or upload a photo.
        It is blurred behind the app and stays on this device.
      </p>
      {prefs.backgroundImage ? (
        <div
          className="bg-settings__preview"
          style={{
            backgroundImage: `url(${JSON.stringify(prefs.backgroundImage)})`,
          }}
        />
      ) : null}
      <div className="bg-settings__slider">
        <span className="bg-settings__slider-label">Blur</span>
        <Slider
          label="Background blur"
          value={prefs.backgroundBlur}
          min={0}
          max={40}
          onChange={(value) => setPref("backgroundBlur", value)}
        />
        <span className="bg-settings__slider-value">{prefs.backgroundBlur}px</span>
      </div>
      <div className="bg-settings__slider">
        <span className="bg-settings__slider-label">Dim</span>
        <Slider
          label="Background dim"
          value={prefs.backgroundDim}
          min={0}
          max={80}
          onChange={(value) => setPref("backgroundDim", value)}
        />
        <span className="bg-settings__slider-value">{prefs.backgroundDim}%</span>
      </div>
      {error ? <p className="bg-settings__error">{error}</p> : null}
    </div>
  );
}

export function SettingsScreen({ user, prefs, setPref, workspace, initialPage, onClose }: SettingsScreenProps) {
  const updates = useUpdates();
  const [page, setPage] = useState<Page>(initialPage ?? "general");
  const [notifyStatus, setNotifyStatus] = useState<string | null>(null);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [gmailStatus, setGmailStatus] = useState<GmailRefreshStatus | null>(null);
  const [gmailSecret, setGmailSecret] = useState("");
  const [gmailBusy, setGmailBusy] = useState(false);

  useEffect(() => {
    if (initialPage) setPage(initialPage);
  }, [initialPage]);

  useEffect(() => {
    if (page !== "account") return;
    let active = true;
    void window.pairspace?.auth
      .gmailRefreshStatus()
      .then((status) => {
        if (active) setGmailStatus(status);
      })
      .catch(() => {
        if (active) setGmailStatus(null);
      });
    return () => {
      active = false;
    };
  }, [page]);

  async function saveGmailSecret() {
    if (!gmailSecret.trim() || gmailBusy) return;
    setGmailBusy(true);
    const result = await window.pairspace.auth.setGmailClientSecret(gmailSecret.trim());
    setGmailBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setGmailSecret("");
    setGmailStatus(await window.pairspace.auth.gmailRefreshStatus());
    toast.success("Gmail automatic refresh enabled");
  }

  async function clearGmailSecret() {
    setGmailBusy(true);
    await window.pairspace.auth.clearGmailClientSecret();
    setGmailBusy(false);
    setGmailStatus(await window.pairspace.auth.gmailRefreshStatus());
    toast.success("Saved Gmail secret removed");
  }
  const current = PAGES.find((item) => item.id === page) ?? PAGES[0];

  async function testNotification() {
    setNotifyStatus("Sending test notification…");
    try {
      const shown = await window.pairspace?.notify?.show({
        title: "PairSpace",
        body: "Desktop notifications are working.",
        kind: "chat",
        force: true,
      });
      setNotifyStatus(
        shown
          ? "Sent — check your notification centre."
          : "The system blocked it. Enable notifications for PairSpace in your OS settings.",
      );
    } catch {
      setNotifyStatus("Could not send the notification.");
    }
  }

  return (
    <div className="settings-screen" data-smoke="settings-screen">
      <div className="settings">
        <aside className="settings__sidebar">
          <button
            type="button"
            className="settings__back"
            data-smoke="settings-back"
            onClick={onClose}
          >
            <Icon name="chevron-left" size={14} />
            Back
          </button>

          <nav className="settings__nav" aria-label="Settings sections">
            <div className="settings__group">
              <div className="settings__group-title">PairSpace</div>
              {PAGES.filter((item) => item.id !== "about").map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="settings__nav-item"
                  aria-selected={page === item.id}
                  data-smoke={`settings-${item.id}`}
                  onClick={() => setPage(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="settings__group">
              <div className="settings__group-title">Support</div>
              {PAGES.filter((item) => item.id === "about").map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="settings__nav-item"
                  aria-selected={page === item.id}
                  data-smoke={`settings-${item.id}`}
                  onClick={() => setPage(item.id)}
                >
                  {item.label}
                </button>
              ))}
              <div className="settings__nav-note">PairSpace {updates.current}</div>
            </div>
          </nav>
        </aside>

        <div className="settings__content">
          <header className="settings__header">
            <h2 className="settings__title">{current.label}</h2>
            <p className="settings__desc">{current.description}</p>
          </header>

          <div className="settings__body">
            {page === "profile" ? <ProfileSettings user={user} /> : null}

            {page === "general" ? (
              <>
                <section>
                  <div className="settings__section-title">Composer</div>
                  <div className="settings-list">
                    <Setting
                      label="Send with Enter"
                      description="Enter sends the message. Turn this off to use Enter for a new line."
                      control={
                        <Switch
                          label="Send with Enter"
                          checked={prefs.enterToSend}
                          onChange={(value) => setPref("enterToSend", value)}
                        />
                      }
                    />
                  </div>
                </section>

                <section>
                  <div className="settings__section-title">Appearance</div>
                  <div className="settings-list">
                    <Setting
                      label="Compact sidebar"
                      description="Collapse the sidebar to icons only. Ctrl+B does the same."
                      control={
                        <Switch
                          label="Compact sidebar"
                          checked={prefs.compactSidebar}
                          onChange={(value) => setPref("compactSidebar", value)}
                        />
                      }
                    />
                    <Setting
                      label="Theme"
                      description="Light, dark, or follow the operating system."
                      control={
                        <div className="seg" data-smoke="theme-control" role="group" aria-label="Theme">
                          {[
                            { value: "dark", label: "Dark" },
                            { value: "light", label: "Light" },
                            { value: "system", label: "System" },
                          ].map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              className="seg__item"
                              aria-pressed={prefs.theme === option.value}
                              onClick={() => setPref("theme", option.value as Preferences["theme"])}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      }
                    />
                    <Setting
                      label="UI font"
                      description="Inter is bundled with the app. System uses your operating system's interface font."
                      control={
                        <div className="seg" data-smoke="font-control" role="group" aria-label="UI font">
                          {[
                            { value: "inter", label: "Inter" },
                            { value: "geist", label: "Geist" },
                            { value: "native", label: "System" },
                          ].map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              className="seg__item"
                              aria-pressed={prefs.font === option.value}
                              onClick={() => setPref("font", option.value as Preferences["font"])}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      }
                    />
                    <Setting
                      label="Interface scale"
                      description="Zoom the whole interface. Ctrl + / Ctrl − / Ctrl 0 also work."
                      control={
                        <div className="seg" data-smoke="scale-control" role="group" aria-label="Interface scale">
                          {[80, 90, 100, 110, 125].map((value) => (
                            <button
                              key={value}
                              type="button"
                              className="seg__item"
                              aria-pressed={Math.round(prefs.uiScale * 100) === value}
                              onClick={() => setPref("uiScale", value / 100)}
                            >
                              {value}%
                            </button>
                          ))}
                        </div>
                      }
                    />
                    <Setting
                      label="Reduce motion"
                      description="Turn off transitions and animations across the app."
                      control={
                        <Switch
                          label="Reduce motion"
                          checked={prefs.reduceMotion}
                          onChange={(value) => setPref("reduceMotion", value)}
                        />
                      }
                    />
                  </div>
                </section>

                <section>
                  <div className="settings__section-title">Background</div>
                  <BackgroundSettings prefs={prefs} setPref={setPref} />
                </section>
              </>
            ) : null}

            {page === "notifications" ? (
              <>
                <section>
                  <div className="settings__section-title">Activity</div>
                  <div className="settings-list">
                    <Setting
                      label="@mentions"
                      description="Notify me when someone mentions me in the project feed or on a file."
                      control={
                        <Switch
                          label="Mentions"
                          checked={prefs.notifyMentions}
                          onChange={(value) => setPref("notifyMentions", value)}
                        />
                      }
                    />
                    <Setting
                      label="Due dates"
                      description="Notify me when a task I own is due within five days or overdue."
                      control={
                        <Switch
                          label="Due dates"
                          checked={prefs.notifyDue}
                          onChange={(value) => setPref("notifyDue", value)}
                        />
                      }
                    />
                    <Setting
                      label="Desktop notifications"
                      description={
                        notifyStatus ??
                        "Native OS alerts for new messages and mentions while PairSpace is running."
                      }
                      control={
                        <Button size="sm" variant="secondary" onClick={() => void testNotification()}>
                          Send test
                        </Button>
                      }
                    />
                  </div>
                </section>

                <section>
                  <div className="settings__section-title">Digest</div>
                  <div className="settings-list">
                    <Setting
                      label="Weekly summary"
                      description="A Monday summary of the board, files and contributions."
                      control={
                        <Switch
                          label="Weekly summary"
                          checked={prefs.notifyDigest}
                          onChange={(value) => setPref("notifyDigest", value)}
                        />
                      }
                    />
                  </div>
                  <div className="phase-note">
                    Alerts appear while the app is running. If nothing shows, allow PairSpace in your
                    OS notification settings and use “Send test”.
                  </div>
                </section>
              </>
            ) : null}

            {page === "account" ? (
              <>
                <section>
                  <div className="settings__section-title">Signed in</div>
                  <div className="account-card">
                    <Avatar name={user.name} src={user.avatarUrl} size="lg" />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="account-card__name">{user.name}</div>
                      <div className="account-card__email t-truncate">{user.email ?? "Signed in"}</div>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => setSignOutOpen(true)}>
                      Sign out
                    </Button>
                  </div>
                </section>

                <Frame className="settings__frame">
                  <FramePanel>
                  <FrameHeader>
                    <FrameTitle>Gmail automatic refresh</FrameTitle>
                    <FrameDescription>
                      PairSpace renews the Google access token on this device before Gmail
                      asks you to reconnect.
                    </FrameDescription>
                  </FrameHeader>
                  <Alert
                    variant={gmailStatus?.ready ? "success" : "info"}
                    className="settings__alert"
                  >
                    <Icon name="inbox" size={15} />
                    <AlertTitle>
                      {gmailStatus?.ready
                        ? "Gmail stays connected"
                        : "Automatic refresh is off"}
                    </AlertTitle>
                    <AlertDescription>
                      {gmailStatus?.ready
                        ? "Client secret and refresh token are stored encrypted on this device."
                        : "Save the client secret once, then reconnect Gmail so a refresh token is captured."}
                    </AlertDescription>
                  </Alert>

                  <div className="settings-list">
                    <Setting
                      label="Automatic refresh"
                      description={
                        gmailStatus?.ready
                          ? "Client secret and refresh token are stored encrypted on this device."
                          : gmailStatus?.configured
                            ? "Secret saved. Reconnect Gmail once so a refresh token is captured."
                            : "Requires the Google OAuth client secret from Google Cloud Console."
                      }
                      control={
                        <Badge tone={gmailStatus?.ready ? "success-light" : "warning-light"}>
                          {gmailStatus?.ready ? "On" : "Off"}
                        </Badge>
                      }
                    />
                  </div>

                  {gmailStatus?.configured ? (
                    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={gmailBusy}
                        onClick={() => void clearGmailSecret()}
                      >
                        Remove saved secret
                      </Button>
                      <span className="t-caption" style={{ alignSelf: "center" }}>
                        Client ID: {gmailStatus.clientId}
                      </span>
                    </div>
                  ) : (
                    <div className="settings__inline-form">
                      <Input
                        type="password"
                        autoComplete="off"
                        placeholder="GOCSPX-…"
                        aria-label="Google OAuth client secret"
                        value={gmailSecret}
                        onChange={(event) => setGmailSecret(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") void saveGmailSecret();
                        }}
                      />
                      <Button
                        size="sm"
                        loading={gmailBusy}
                        disabled={!gmailSecret.trim()}
                        onClick={() => void saveGmailSecret()}
                      >
                        Save secret
                      </Button>
                    </div>
                  )}

                  <p className="t-caption" style={{ margin: "10px 0 0" }}>
                    Google Cloud Console → APIs &amp; Services → Credentials → OAuth 2.0 Client IDs →
                    client <code style={{ wordBreak: "break-all" }}>{gmailStatus ? gmailStatus.clientId : "…"}</code>.
                    The secret never leaves this device and is encrypted with the OS keychain.
                  </p>
                  </FramePanel>
                </Frame>

                <section>
                  <div className="settings__section-title">This project</div>
                  <div className="settings-list">
                    <Setting
                      label={workspace.name}
                      description={`${workspace.subject} · deadline ${formatLongDate(workspace.deadline)}`}
                      control={<span className="badge">{workspace.members.length} members</span>}
                    />
                    <Setting
                      label="Invite code"
                      description="Share this with classmates so they can join the project."
                      control={<span className="code-inline">{workspace.code}</span>}
                    />
                  </div>
                </section>
              </>
            ) : null}

            {page === "about" ? (
              <>
                <section>
                  <div className="settings__section-title">PairSpace</div>
                  <div className="settings-list">
                    <Setting
                      label={`Version ${updates.current}`}
                      description="Group Project Hub - task board, files, contribution tracker, meetings and deadlines."
                      control={<span className="badge">Desktop</span>}
                    />
                    <Setting
                      label="Updates"
                      description={updateLabel(updates)}
                      control={
                        updates.status === "downloaded" ? (
                          <Button size="sm" onClick={() => void updates.install()}>
                            Restart to update
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={updates.status === "checking" || updates.status === "downloading"}
                            onClick={() => void updates.check()}
                          >
                            Check
                          </Button>
                        )
                      }
                    />
                    <Setting
                      label="Data"
                      description="Projects, tasks, files and messages sync to your Supabase project."
                      control={<span className="badge">Cloud</span>}
                    />
                  </div>
                </section>

                {updates.notes ? (
                  <section>
                    <div className="settings__section-title">
                      What’s new in {updates.version ?? "this update"}
                    </div>
                    <pre className="settings-notes">{updates.notes}</pre>
                  </section>
                ) : null}

                <section>
                  <div className="settings__section-title">Shortcuts</div>
                  <div className="settings-list">
                    {SHORTCUTS.map((shortcut) => (
                      <div key={shortcut.label} className="setting">
                        <div className="setting__text">
                          <div className="setting__label">{shortcut.label}</div>
                        </div>
                        <div style={{ display: "flex", gap: 4 }}>
                          {shortcut.keys.map((key) => (
                            <span key={key} className="kbd">{key}</span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section>
                  <div className="settings__section-title">Design</div>
                  <p className="t-sm t-subdued" style={{ margin: 0, lineHeight: "17px" }}>
                    Interface layout and tokens follow OpenCode (MIT licensed). PairSpace is not affiliated with
                    OpenCode. Typeface: Inter.
                  </p>
                </section>
              </>
            ) : null}
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={signOutOpen}
        onOpenChange={setSignOutOpen}
        title="Sign out of PairSpace?"
        description="You can sign back in with GitHub, Google or email. Project files stay on this device."
        confirmLabel="Sign out"
        tone="danger"
        icon={<Icon name="leave" size={17} />}
        onConfirm={() => {
          setSignOutOpen(false);
          void window.pairspace.auth.signOut();
        }}
      />
    </div>
  );
}
