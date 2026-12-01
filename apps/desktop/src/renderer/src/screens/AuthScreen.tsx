import { useState } from "react";
import { Badge, Button, Icon, InlineCode, Input } from "@pairspace/ui";
import type { SignInResult } from "@pairspace/shared";
import logo from "../assets/logo.png";
import wordmark from "../assets/wordmark.png";

type AuthScreenProps = {
  status: "signed-out" | "unconfigured";
  placeholder?: boolean;
  devAuth?: boolean;
};

export function AuthScreen({ status, placeholder = false, devAuth = false }: AuthScreenProps) {
  const [mode, setMode] = useState<"choose" | "code">("choose");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<null | "github" | "google" | "email" | "verify" | "dev">(null);
  const [error, setError] = useState<string | null>(null);

  async function run(key: typeof busy, action: () => Promise<SignInResult>) {
    setBusy(key);
    setError(null);
    try {
      const result = await action();
      if (!result.ok) setError(result.error);
      return result;
    } catch {
      setError("Something went wrong. Try again.");
      return { ok: false } as SignInResult;
    } finally {
      setBusy(null);
    }
  }

  const oauth = (provider: "github" | "google") =>
    run(provider, () => window.pairspace.auth.signIn(provider));

  const sendCode = async () => {
    const result = await run("email", () => window.pairspace.auth.signInWithEmail(email));
    if (result.ok) setMode("code");
  };

  const verify = () =>
    run("verify", () => window.pairspace.auth.verifyEmailCode(email, code));

  return (
    <main
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: "auto",
        display: "grid",
        placeItems: "center",
        background: "var(--bg-frame)",
        padding: 24,
      }}
    >
      <div style={{ width: "min(420px, 100%)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
          <img className="auth-logo" src={logo} alt="" />
          <img className="auth-wordmark" src={wordmark} alt="PairSpace" />
          <span className="t-caption">Group Project Hub</span>
        </div>

        <div className="panel" style={{ padding: 20 }}>
          {status === "unconfigured" ? (
            <>
              <h1 className="t-h2" style={{ margin: 0 }}>Supabase is not configured</h1>
              <p className="t-sm t-subdued" style={{ margin: "8px 0 16px" }}>
                Add these to the repo-root <InlineCode>.env</InlineCode>, then restart the app:
              </p>
              <pre className="code" style={{ margin: 0 }}>
                {`SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<anon key>`}
              </pre>
              <p className="t-caption" style={{ margin: "16px 0 0" }}>
                Setup steps live in <InlineCode>supabase/README.md</InlineCode>. The anon key is
                public; the service role key must never be in the app.
              </p>
            </>
          ) : mode === "choose" ? (
            <>
              {placeholder ? (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <Badge tone="warning">Placeholder</Badge>
                  <span className="t-caption">Add real credentials to .env to sign in.</span>
                </div>
              ) : null}

              <h1 className="t-h2" style={{ margin: 0 }}>Sign in to PairSpace</h1>
              <p className="t-sm t-subdued" style={{ margin: "8px 0 20px" }}>
                Projects, tasks and contribution records follow your account.
              </p>

              <div style={{ display: "grid", gap: 8 }}>
                <Button
                  block
                  leading={<Icon name="github" size={18} />}
                  loading={busy === "github"}
                  disabled={busy !== null}
                  onClick={() => void oauth("github")}
                >
                  {busy === "github" ? "Waiting for browser…" : "Continue with GitHub"}
                </Button>
                <Button
                  block
                  variant="secondary"
                  loading={busy === "google"}
                  disabled={busy !== null}
                  onClick={() => void oauth("google")}
                >
                  {busy === "google" ? "Waiting for browser…" : "Continue with Google"}
                </Button>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  margin: "20px 0 12px",
                  color: "var(--text-muted)",
                  fontSize: 12,
                }}
              >
                <span style={{ height: 1, flex: 1, background: "var(--divider)" }} />
                or use email
                <span style={{ height: 1, flex: 1, background: "var(--divider)" }} />
              </div>

              <div style={{ display: "grid", gap: 8 }}>
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  aria-label="Email address"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && email.trim()) void sendCode();
                  }}
                />
                <Button
                  block
                  variant="quiet"
                  loading={busy === "email"}
                  disabled={busy !== null || !email.trim()}
                  onClick={() => void sendCode()}
                >
                  Email me a code
                </Button>
              </div>

              {devAuth ? (
                <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px dashed var(--border)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <Badge>DEV</Badge>
                    <span className="t-caption">Local admin · no database, no GitHub</span>
                  </div>
                  <Button
                    block
                    variant="secondary"
                    data-smoke="dev-sign-in"
                    loading={busy === "dev"}
                    disabled={busy !== null}
                    onClick={() => void run("dev", () => window.pairspace.auth.signInAsDev())}
                  >
                    Continue as dev admin
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <h1 className="t-h2" style={{ margin: 0 }}>Check your email</h1>
              <p className="t-sm t-subdued" style={{ margin: "8px 0 20px" }}>
                We sent a six-digit code to <strong style={{ color: "var(--text)" }}>{email}</strong>.
              </p>

              <div style={{ display: "grid", gap: 8 }}>
                <Input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456"
                  aria-label="Six-digit code"
                  value={code}
                  autoFocus
                  style={{ textAlign: "center", letterSpacing: "0.4em", fontFamily: "var(--font-mono)" }}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && code.length === 6) void verify();
                  }}
                />
                <Button
                  block
                  loading={busy === "verify"}
                  disabled={busy !== null || code.length !== 6}
                  onClick={() => void verify()}
                >
                  Verify code
                </Button>
                <Button
                  block
                  variant="quiet"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => {
                    setMode("choose");
                    setCode("");
                    setError(null);
                  }}
                >
                  Use a different email
                </Button>
              </div>
            </>
          )}

          {error ? (
            <p className="t-sm" role="alert" style={{ margin: "16px 0 0", color: "var(--error)" }}>
              {error}
            </p>
          ) : null}
        </div>

        <p className="t-caption" style={{ marginTop: 16, textAlign: "center" }}>
          Sign-in opens your browser and returns here. No password is stored.
        </p>
      </div>
    </main>
  );
}
