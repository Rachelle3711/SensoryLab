import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import AppShell from "../components/AppShell";
import { supabase } from "../lib/supabase";
import "./Account.css";
import "./Admin.css";

// Admin: a private page for the SensoryLab owner. The database decides who may see it
// (the admins table and the admin_overview function in 05_admin.sql), so typing /admin is not enough.

type Status = "new" | "read" | "done";
type Kind = "problem" | "idea" | "question";

interface Feedback {
  id: string;
  email: string;
  kind: Kind;
  message: string;
  page: string;
  device: string;
  status: Status;
  created_at: string;
}

interface Researcher {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  provider: string;
  full_name: string | null;
  role: string | null;
  institution: string | null;
  studies: number;
}

interface LiveStudy {
  id: string;
  title: string;
  method: string;
  target_panel: number;
  went_live_at: string | null;
  researcher: string;
  finished: number;
}

interface Overview {
  researchers: number;
  researchers_week: number;
  studies: number;
  studies_live: number;
  studies_draft: number;
  studies_closed: number;
  panelists: number;
  panelists_week: number;
  scores: number;
  feedback_new: number;
  signups: { day: string; n: number }[];
  recent: Researcher[];
  live: LiveStudy[];
}

type Filter = Status | "all";

const KIND_LABEL: Record<Kind, string> = {
  problem: "Problem",
  idea: "Idea",
  question: "Question",
};
const ROLE_LABEL: Record<string, string> = {
  student: "Student",
  lecturer: "Lecturer",
  company: "Company",
};

const nf = new Intl.NumberFormat("en-NG");

function ago(iso: string | null): string {
  if (!iso) return "Never";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) {
    const d = Math.floor(s / 86400);
    return d === 1 ? "Yesterday" : `${d} days ago`;
  }
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function device(ua: string): string {
  if (!ua) return "";
  if (/iPhone|iPad/i.test(ua)) return "iPhone";
  if (/Android/i.test(ua)) {
    const brand = ua.match(/(TECNO|Infinix|itel|SAMSUNG|SM-|Redmi|Xiaomi|Pixel|OPPO|vivo|Nokia)/i);
    return brand ? `Android · ${brand[1].replace("SM-", "Samsung")}` : "Android";
  }
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac OS/i.test(ua)) return "Mac";
  if (/Linux/i.test(ua)) return "Linux";
  return "Other";
}

function replyLink(f: Feedback): string {
  const subject = `Re: your SensoryLab ${KIND_LABEL[f.kind].toLowerCase()}`;
  const quoted = f.message
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");
  const body = `Hi,\n\nThank you for writing to us.\n\n\n\n—\nYou wrote:\n${quoted}`;
  return `mailto:${f.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

const svg = (d: string) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);
const KIND_ICON: Record<Kind, ReactNode> = {
  problem: svg("M12 9v4M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"),
  idea: svg("M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.9V16h5v-.2c0-.8.4-1.5 1-1.9A6 6 0 0 0 12 3Z"),
  question: svg("M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"),
};
const REFRESH = svg("M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5");

/** Sign-ups per day for the last 30 days: one bar per day, hover or focus for the number. */
function SignupChart({ days }: { days: { day: string; n: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.n));
  const total = days.reduce((a, d) => a + d.n, 0);
  const label = (iso: string) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return (
    <div className="ad-chart">
      <p className="ad-chart-total">
        <strong>{nf.format(total)}</strong> new researchers in 30 days
      </p>
      <div className="ad-bars" role="list" aria-label="Sign-ups per day, last 30 days">
        {days.map((d) => (
          <div
            key={d.day}
            className="ad-bar"
            role="listitem"
            tabIndex={0}
            aria-label={`${label(d.day)}: ${d.n} sign-up${d.n === 1 ? "" : "s"}`}
          >
            <span style={{ height: `${d.n ? Math.max(6, (d.n / max) * 100) : 0}%` }} />
            <em role="tooltip">
              <b>{d.n}</b> {label(d.day)}
            </em>
          </div>
        ))}
      </div>
      <div className="ad-axis" aria-hidden="true">
        <span>{days[0] ? label(days[0].day) : ""}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

export default function Admin() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [filter, setFilter] = useState<Filter>("new");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [ov, fb] = await Promise.all([
      supabase.rpc("admin_overview"),
      supabase
        .from("feedback")
        .select("id, email, kind, message, page, device, status, created_at")
        .order("created_at", { ascending: false })
        .limit(200),
    ]);
    setLoading(false);
    if (ov.error || fb.error) {
      setError("Couldn't load the admin numbers. Check your connection and refresh.");
      return;
    }
    setData(ov.data as Overview);
    setFeedback((fb.data ?? []) as Feedback[]);
    setUpdatedAt(new Date());
  }, []);

  useEffect(() => {
    let active = true;
    supabase.rpc("is_admin").then(({ data: ok, error: err }) => {
      if (!active) return;
      const yes = !err && ok === true;
      setAllowed(yes);
      if (yes) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const setStatus = async (f: Feedback, status: Status) => {
    const before = feedback;
    setBusyId(f.id);
    setFeedback((list) => list.map((x) => (x.id === f.id ? { ...x, status } : x)));
    const { error: err } = await supabase.from("feedback").update({ status }).eq("id", f.id);
    setBusyId("");
    if (err) {
      setFeedback(before);
      setError("That change didn't save. Try again.");
    }
  };

  if (allowed === null) {
    return (
      <AppShell>
        <p className="ad-wait">Checking access…</p>
      </AppShell>
    );
  }

  if (!allowed) {
    return (
      <AppShell>
        <div className="ad-page">
          <section className="ac-card ad-denied">
            <h1>This page isn't available</h1>
            <p className="ac-muted">It's only open to the SensoryLab team.</p>
            <Link className="btn btn-primary" to="/studies">
              Back to my studies
            </Link>
          </section>
        </div>
      </AppShell>
    );
  }

  const counts: Record<Filter, number> = {
    new: feedback.filter((f) => f.status === "new").length,
    read: feedback.filter((f) => f.status === "read").length,
    done: feedback.filter((f) => f.status === "done").length,
    all: feedback.length,
  };
  const shown = filter === "all" ? feedback : feedback.filter((f) => f.status === filter);
  const FILTERS: { key: Filter; label: string }[] = [
    { key: "new", label: "New" },
    { key: "read", label: "Read" },
    { key: "done", label: "Done" },
    { key: "all", label: "All" },
  ];

  return (
    <AppShell>
      <div className="ad-page">
        <header className="ac-header">
          <div>
            <h1>Admin</h1>
            <p>Only you can see this page. The numbers cover everyone using SensoryLab.</p>
          </div>
          <div className="ad-refresh">
            {updatedAt && (
              <span className="ac-muted ac-small">
                Updated {updatedAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => void load()} disabled={loading}>
              {REFRESH}
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </header>

        {error && (
          <p className="notice notice-error" role="alert">
            {error}
          </p>
        )}

        {!data ? (
          <p className="ad-wait">Loading…</p>
        ) : (
          <div className="ac-stack">
            <ul className="ac-tiles">
              <li>
                <small>Researchers</small>
                <strong>{nf.format(data.researchers)}</strong>
                <span>+{nf.format(data.researchers_week)} this week</span>
              </li>
              <li>
                <small>Studies</small>
                <strong>{nf.format(data.studies)}</strong>
                <span>
                  {data.studies_live} live · {data.studies_draft} drafts · {data.studies_closed} closed
                </span>
              </li>
              <li>
                <small>Panelists finished</small>
                <strong>{nf.format(data.panelists)}</strong>
                <span>
                  +{nf.format(data.panelists_week)} this week · {nf.format(data.scores)} scores
                </span>
              </li>
              <li className={counts.new ? "ad-tile-alert" : undefined}>
                <small>New feedback</small>
                <strong>{nf.format(counts.new)}</strong>
                <span>{counts.new ? "Waiting for you" : "All caught up"}</span>
              </li>
            </ul>

            <section className="ac-card" aria-labelledby="ad-fb">
              <div className="ac-card-head">
                <h2 id="ad-fb">Feedback</h2>
                <div className="ac-segs" role="radiogroup" aria-label="Show feedback">
                  {FILTERS.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      role="radio"
                      aria-checked={filter === f.key}
                      onClick={() => setFilter(f.key)}
                    >
                      {f.label} <span className="ad-count">{counts[f.key]}</span>
                    </button>
                  ))}
                </div>
              </div>

              {shown.length === 0 ? (
                <p className="ad-empty">
                  {filter === "new" ? "No new feedback. You're all caught up." : "Nothing here."}
                </p>
              ) : (
                <ul className="ad-feed">
                  {shown.map((f) => (
                    <li key={f.id} className={`ad-item ad-${f.status}`}>
                      <div className="ad-item-top">
                        <span className={`ad-kind ad-kind-${f.kind}`}>
                          {KIND_ICON[f.kind]}
                          {KIND_LABEL[f.kind]}
                        </span>
                        {f.status === "new" && <span className="ad-dot">New</span>}
                        <time className="ac-muted ac-small" dateTime={f.created_at}>
                          {ago(f.created_at)}
                        </time>
                      </div>
                      <p className="ad-msg">{f.message}</p>
                      <div className="ad-item-foot">
                        <span className="ac-muted ac-small">
                          {f.email || "No email"}
                          {device(f.device) && ` · ${device(f.device)}`}
                        </span>
                        <div className="ad-actions">
                          {f.email && (
                            <a className="btn btn-ghost ad-btn" href={replyLink(f)}>
                              Reply
                            </a>
                          )}
                          {f.status === "new" && (
                            <button
                              type="button"
                              className="btn btn-ghost ad-btn"
                              disabled={busyId === f.id}
                              onClick={() => void setStatus(f, "read")}
                            >
                              Mark as read
                            </button>
                          )}
                          {f.status !== "done" ? (
                            <button
                              type="button"
                              className="btn btn-primary ad-btn"
                              disabled={busyId === f.id}
                              onClick={() => void setStatus(f, "done")}
                            >
                              Done
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-ghost ad-btn"
                              disabled={busyId === f.id}
                              onClick={() => void setStatus(f, "new")}
                            >
                              Reopen
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="ac-grid">
              <section className="ac-card" aria-labelledby="ad-su">
                <h2 id="ad-su">Sign-ups</h2>
                <SignupChart days={data.signups} />
              </section>

              <section className="ac-card" aria-labelledby="ad-live">
                <h2 id="ad-live">Live now</h2>
                {data.live.length === 0 ? (
                  <p className="ad-empty">No studies are live right now.</p>
                ) : (
                  <ul className="ad-live">
                    {data.live.map((s) => {
                      const pct = Math.min(100, Math.round((s.finished / Math.max(1, s.target_panel)) * 100));
                      return (
                        <li key={s.id}>
                          <div className="ad-live-top">
                            <strong>{s.title}</strong>
                            <span className="ac-small ad-num">
                              {s.finished} / {s.target_panel}
                            </span>
                          </div>
                          <div className="ac-bar-track" aria-hidden="true">
                            <span style={{ width: `${pct}%` }} />
                          </div>
                          <span className="ac-muted ac-small">
                            {s.researcher} · {s.method} · live {ago(s.went_live_at).toLowerCase()}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <section className="ac-card" aria-labelledby="ad-rs">
              <div className="ac-card-head">
                <h2 id="ad-rs">Researchers</h2>
                <span className="ac-muted ac-small">Newest first · last {data.recent.length}</span>
              </div>
              <div className="ac-table-wrap">
                <table className="ac-table">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Email</th>
                      <th scope="col">Role</th>
                      <th scope="col">Signs in with</th>
                      <th scope="col">Joined</th>
                      <th scope="col">Last seen</th>
                      <th scope="col" className="ac-num">
                        Studies
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((r) => (
                      <tr key={r.id}>
                        <th scope="row">
                          {r.full_name || "—"}
                          {r.institution && <span className="ad-sub">{r.institution}</span>}
                        </th>
                        <td>{r.email}</td>
                        <td>{(r.role && ROLE_LABEL[r.role]) || "—"}</td>
                        <td>{r.provider === "google" ? "Google" : "Email"}</td>
                        <td>{ago(r.created_at)}</td>
                        <td>{ago(r.last_sign_in_at)}</td>
                        <td className="ac-num">{r.studies}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}