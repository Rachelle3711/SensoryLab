import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Logo from "../components/Logo";
import EyeIcon from "../components/EyeIcon";
import "./GetStarted.css";

type Phase = "checking" | "ready" | "expired" | "done";

/** Plain words for what Supabase says when the new password is refused. */
function passwordError(message: string) {
  const m = message.toLowerCase();
  if (m.includes("different from the old"))
    return "That’s your current password. Choose a new one.";
  if (m.includes("at least") || m.includes("weak") || m.includes("short"))
    return "Use at least 8 characters.";
  if (m.includes("session") || m.includes("expired") || m.includes("jwt"))
    return "This reset link has expired. Ask for a new one.";
  if (m.includes("fetch"))
    return "Can’t reach SensoryLab. Check your internet connection.";
  return message;
}

/**
 * Where the "reset your password" email lands. Supabase signs the person in from the link,
 * then they choose a new password here.
 */
export default function ResetPassword() {
  // an expired or already-used link comes back with an error after the #
  const [phase, setPhase] = useState<Phase>(() =>
    new URLSearchParams(window.location.hash.slice(1)).get("error")
      ? "expired"
      : "checking",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (window.location.hash.includes("error")) {
      window.history.replaceState(null, "", window.location.pathname);
      return;
    }
    let alive = true;
    const ready = (userEmail?: string) => {
      if (!alive) return;
      setEmail(userEmail ?? "");
      setPhase((p) => (p === "checking" ? "ready" : p));
    };
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) ready(session?.user.email);
    });
    // getSession waits until Supabase has read the link, so no session here means the link didn't work
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) ready(data.session.user.email);
      else if (alive) setPhase((p) => (p === "checking" ? "expired" : p));
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      const text = passwordError(err.message);
      if (/expired/i.test(text)) return setPhase("expired");
      setError(text);
      input.current?.focus();
      return;
    }
    setPhase("done");
  }

  return (
    <div className="gs">
      <span className="gs-dots" aria-hidden="true" />
      <span className="gs-grain gs-grain-1" aria-hidden="true" />
      <span className="gs-grain gs-grain-3" aria-hidden="true" />

      <header className="gs-bar">
        <div className="gs-header">
          <Link to="/" className="gs-brand" aria-label="SensoryLab home">
            <Logo size={32} onDark />
            <span>SensoryLab</span>
          </Link>
        </div>
      </header>

      <main className="gs-main gs-main-solo">
        {phase === "checking" && (
          <div className="gs-card gs-solo" role="status">
            <div className="gs-titles">
              <h1>Opening your reset link…</h1>
              <p>This only takes a moment.</p>
            </div>
          </div>
        )}

        {phase === "expired" && (
          <div className="gs-card gs-solo">
            <div className="gs-titles">
              <h1>This link has expired</h1>
              <p>
                Reset links work once, for one hour. Ask for a new one and use
                the newest email.
              </p>
            </div>
            <Link to="/get-started?mode=forgot" className="gs-submit">
              Send me a new link
            </Link>
            <p className="gs-foot">
              Remembered your password?{" "}
              <Link to="/get-started?mode=login">Log in</Link>
            </p>
          </div>
        )}

        {phase === "ready" && (
          <form
            className="gs-card gs-solo"
            onSubmit={save}
            noValidate
            aria-label="Choose a new password"
          >
            <div className="gs-titles">
              <h1>Choose a new password</h1>
              <p>
                {email ? (
                  <>
                    For <strong>{email}</strong>.{" "}
                  </>
                ) : null}
                You’ll use it the next time you log in.
              </p>
            </div>
            <div className="field">
              <label htmlFor="new-password">New password</label>
              <div className="gs-password">
                <input
                  ref={input}
                  id="new-password"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "new-password-error" : undefined}
                  autoFocus
                />
                <button
                  type="button"
                  className="gs-show"
                  onClick={() => setShow((v) => !v)}
                  aria-pressed={show}
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  <EyeIcon open={!show} />
                </button>
              </div>
              {error && (
                <p id="new-password-error" className="field-error">
                  {error}
                </p>
              )}
            </div>
            <button type="submit" className="gs-submit" disabled={busy}>
              {busy ? "Saving…" : "Save new password"}
            </button>
          </form>
        )}

        {phase === "done" && (
          <div className="gs-card gs-solo" role="status">
            <span className="gs-done-icon" aria-hidden="true">
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
            <div className="gs-titles">
              <h1>Password changed</h1>
              <p>You’re logged in. Next time, use your new password.</p>
            </div>
            <Link to="/studies" className="gs-submit">
              Go to My studies
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
