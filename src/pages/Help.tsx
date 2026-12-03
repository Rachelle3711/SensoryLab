import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import AppShell from "../components/AppShell";
import { supabase } from "../lib/supabase";
import "./Account.css";
import "./Help.css";

// Your contact details come from .env.local (and Vercel's Environment Variables):
//   VITE_SUPPORT_EMAIL     your email address
//   VITE_SUPPORT_WHATSAPP  your WhatsApp number with country code, digits only
// If one is missing, its button is simply hidden.
const SUPPORT_EMAIL = (import.meta.env.VITE_SUPPORT_EMAIL ?? "").trim();
const SUPPORT_WHATSAPP = (import.meta.env.VITE_SUPPORT_WHATSAPP ?? "").replace(
  /\D/g,
  "",
);

const svg = (d: ReactNode, size = 20) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d}
  </svg>
);

const I = {
  search: svg(<path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4" />),
  flask: svg(
    <path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 14h9" />,
  ),
  print: svg(
    <path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z" />,
  ),
  qr: svg(
    <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18h2v2M18 18h2v2h-2" />,
  ),
  chart: svg(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
  triangle: svg(<path d="M12 4 3 20h18L12 4ZM12 10v4M12 17h.01" />),
  panel: svg(
    <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />,
  ),
  mail: svg(<path d="M3 6h18v12H3zM3 7l9 6 9-6" />),
  chat: svg(<path d="M4 20l1.5-4A8 8 0 1 1 8 19.5L4 20Z" />),
  send: svg(<path d="M4 12 20 4l-6 16-3-7-7-1Z" />),
  bug: svg(
    <path d="M8 8a4 4 0 0 1 8 0v1H8V8ZM6 9h12v5a6 6 0 0 1-12 0V9ZM12 9v11M3 13h3M18 13h3M4 7l2 2M20 7l-2 2M4 19l2-2M20 19l-2-2" />,
  ),
  idea: svg(
    <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.9V16h5v-.2c0-.8.4-1.5 1-1.9A6 6 0 0 0 12 3Z" />,
  ),
  question: svg(
    <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" />,
  ),
  x: svg(<path d="M6 6l12 12M18 6 6 18" />),
  chev: svg(<path d="m6 9 6 6 6-6" />, 18),
  arrow: svg(<path d="M5 12h14M13 6l6 6-6 6" />, 18),
  check: svg(<path d="M5 12.5 10 17l9-10" />, 16),
  done: svg(<path d="M5 12.5 10 17l9-10" />, 32),
};

type Guide = {
  id: string;
  icon: ReactNode;
  tone: "teal" | "amber" | "lilac";
  title: string;
  blurb: string;
  time: string;
  steps: string[];
  go: { to: string; label: string };
};

const GUIDES: Guide[] = [
  {
    id: "first-test",
    icon: I.flask,
    tone: "teal",
    title: "Run your first consumer test",
    blurb: "From a new study to your first answers, in 5 steps.",
    time: "4 min",
    steps: [
      "Press New study, choose Consumer, then the hedonic (liking) test.",
      "Name your study and add your samples, for example Control, 10% sorghum and 20% sorghum.",
      "Choose what panelists rate, such as appearance, taste, texture and overall liking, and set your panel size.",
      "Open Codes & serving order. Each sample gets a random 3-digit code and every panelist a balanced serving order. Print the sheets.",
      "Press Go live and show the QR code. Watch answers arrive on the live dashboard, then close the study and open Results.",
    ],
    go: { to: "/studies/new", label: "Start a new study" },
  },
  {
    id: "codes",
    icon: I.print,
    tone: "amber",
    title: "Print codes and serving sheets",
    blurb: "3-digit codes, cup labels and the serving order for each panelist.",
    time: "2 min",
    steps: [
      "On My studies, open the ⋯ menu on your study and choose Codes & serving order.",
      "The serving sheet lists every panelist number with the order to serve their cups.",
      "Cup labels show only the 3-digit codes, so panelists can’t tell which sample is which.",
      "Press Print. The university or company name from Settings appears at the top of each sheet.",
    ],
    go: { to: "/studies", label: "Go to My studies" },
  },
  {
    id: "qr",
    icon: I.qr,
    tone: "teal",
    title: "Let panelists join with a QR code",
    blurb: "Put the code on a screen or table card; phones need no app.",
    time: "2 min",
    steps: [
      "Open your study and press Go live. A large QR code and a short join code appear.",
      "Show the QR code on a projector or laptop, or print it on a table card.",
      "Panelists scan it with their phone camera. They don’t need an app or an account.",
      "Each panelist reads the consent and allergen note, then rates the samples in their own serving order.",
      "If the network drops, answers wait on the phone and are sent as soon as it comes back.",
    ],
    go: { to: "/studies", label: "Go to My studies" },
  },
  {
    id: "results",
    icon: I.chart,
    tone: "lilac",
    title: "Read your results",
    blurb: "Means, ANOVA and the letters that show which samples differ.",
    time: "5 min",
    steps: [
      "Open Results from the ⋯ menu on your study once answers are in.",
      "For each attribute you see the mean score of every sample.",
      "ANOVA tells you whether the samples differ at all: a p-value below 0.05 means they do.",
      "The letters beside the means come from Duncan or Tukey. Samples that share a letter are not significantly different.",
      "Press Download CSV to take every answer into Excel or SPSS.",
    ],
    go: { to: "/studies", label: "Go to My studies" },
  },
  {
    id: "triangle",
    icon: I.triangle,
    tone: "amber",
    title: "Triangle test",
    blurb:
      "Can people tell two recipes apart? Set-up and what the result means.",
    time: "3 min",
    steps: [
      "Press New study, choose Difference, then add your two samples, for example the old and new recipe.",
      "Each panelist gets three cups: two are the same and one is different. They pick the odd one out.",
      "SensoryLab balances which sample is the odd one and the order of the three cups.",
      "Results show how many people picked correctly and whether that is more than guessing (1 in 3) would give.",
      "It also shows an upper limit for the share of people who can really tell the samples apart.",
    ],
    go: {
      to: "/studies/new?family=discriminative",
      label: "Start a triangle test",
    },
  },
  {
    id: "trained",
    icon: I.panel,
    tone: "lilac",
    title: "Trained panel (QDA)",
    blurb: "Give panelists an ID like T01 and follow them across sessions.",
    time: "3 min",
    steps: [
      "Open Panelists and add each trained panelist to your roster with an ID such as T01.",
      "Create a Descriptive (QDA) study with the attributes your panel was trained on.",
      "When panelists join, they type their ID, so each person’s scores can be followed across sessions.",
      "IDs that aren’t on your roster are turned away, so only your trained panel takes part.",
      "Remove someone from the roster when they leave. Their past scores stay in your results.",
    ],
    go: { to: "/panelists", label: "Open Panelists" },
  },
];

const FAQS = [
  {
    q: "Are my panelists anonymous?",
    a: "Consumer panelists are. SensoryLab never asks their name; it only asks age group and sex if you switch those on. Trained panelists are known by the ID you give them, such as T01.",
  },
  {
    q: "Should I use Duncan or Tukey?",
    a: "Both compare sample means after ANOVA. Duncan finds more differences; Tukey is stricter and gives fewer false alarms. Use the one your department or journal expects. You can switch between them on the Results page, and set your usual choice in Settings.",
  },
  {
    q: "What if a panelist’s network drops?",
    a: "Their answers stay on the phone and are sent as soon as the network comes back. The small badge at the top of their screen shows when everything has been sent.",
  },
  {
    q: "How many panelists do I need?",
    a: "For liking tests, 50 to 100 consumers is common; student projects often use 30 to 50. For a triangle test, more panelists let you detect smaller differences, and the Results page tells you how many correct answers you need.",
  },
  {
    q: "How do I get my data into Excel or SPSS?",
    a: "Open Results and press Download CSV. Every answer comes with its sample code, panelist number and serving position.",
  },
];

type Kind = "problem" | "idea" | "question";
const KINDS: {
  value: Kind;
  label: string;
  icon: ReactNode;
  prompt: string;
  hint: string;
}[] = [
  {
    value: "problem",
    label: "Something’s wrong",
    icon: I.bug,
    prompt: "What happened?",
    hint: "e.g. The QR code page froze after I pressed Go live.",
  },
  {
    value: "idea",
    label: "An idea",
    icon: I.idea,
    prompt: "What would help you?",
    hint: "e.g. Let me add a paired comparison test.",
  },
  {
    value: "question",
    label: "A question",
    icon: I.question,
    prompt: "What would you like to know?",
    hint: "Write as much as you like.",
  },
];

/** A centred window on computers, a sheet from the bottom on phones. Escape or the backdrop closes it. */
function Sheet({
  labelledBy,
  onClose,
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current
      ?.querySelector<HTMLElement>("textarea, button, a[href]")
      ?.focus({ preventScroll: true });
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      back?.focus({ preventScroll: true });
    };
  }, [onClose]);
  return (
    <div className="hp-overlay" onClick={onClose}>
      <div
        ref={box}
        className="hp-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="hp-grab" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

export default function Help() {
  const [query, setQuery] = useState("");
  const [openQ, setOpenQ] = useState<number | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null);

  const [feedback, setFeedback] = useState(false);
  const [kind, setKind] = useState<Kind>("problem");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setEmail(data.session?.user.email ?? ""));
  }, []);

  const q = query.trim().toLowerCase();
  const guides = q
    ? GUIDES.filter((g) =>
        [g.title, g.blurb, ...g.steps].join(" ").toLowerCase().includes(q),
      )
    : GUIDES;
  const faqs = q
    ? FAQS.filter((f) => `${f.q} ${f.a}`.toLowerCase().includes(q))
    : FAQS;
  const nothing = q !== "" && guides.length === 0 && faqs.length === 0;

  function openFeedback(k: Kind = "problem", text = "") {
    setGuide(null);
    setKind(k);
    setMessage(text);
    setSent(false);
    setError("");
    setFeedback(true);
  }

  async function send() {
    const text = message.trim();
    if (!text) return setError("Write a few words first.");
    setSending(true);
    setError("");
    const { error: err } = await supabase.from("feedback").insert({
      kind,
      message: text.slice(0, 5000),
      email,
      page: "/help",
      device: navigator.userAgent.slice(0, 300),
    });
    setSending(false);
    if (err) {
      return setError(
        /relation|feedback|schema/i.test(err.message)
          ? "Feedback isn’t switched on yet. Run 04_feedback.sql in Supabase."
          : "Couldn’t send it. Check your connection and try again.",
      );
    }
    setSent(true);
    setMessage("");
  }

  const k = KINDS.find((x) => x.value === kind)!;
  const whatsappLink = SUPPORT_WHATSAPP
    ? `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent("Hello, I need help with SensoryLab.")}`
    : "";
  const emailLink = SUPPORT_EMAIL
    ? `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("SensoryLab help")}`
    : "";

  return (
    <AppShell>
      <div className="hp-page">
        <section className="hp-hero">
          <h1>How can we help?</h1>
          <p>Guides, quick answers, and a direct line to us.</p>
          <label className="hp-search">
            {I.search}
            <span className="sr-only">Search help</span>
            <input
              type="search"
              placeholder="Search help, e.g. Tukey"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </section>

        {nothing && (
          <div className="hp-empty" role="status">
            <p>
              Nothing matches “{query.trim()}”. Ask us and we’ll answer, usually
              within a day.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openFeedback("question", query.trim())}
            >
              Ask us
            </button>
          </div>
        )}

        {guides.length > 0 && (
          <>
            <h2 className="hp-title">Guides</h2>
            <div className="hp-guides">
              {guides.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="hp-guide"
                  onClick={() => setGuide(g)}
                >
                  <span className={`hp-ico hp-ico-${g.tone}`}>{g.icon}</span>
                  <strong>{g.title}</strong>
                  <span className="hp-guide-blurb">{g.blurb}</span>
                  <small>{g.time} read</small>
                </button>
              ))}
            </div>
          </>
        )}

        {faqs.length > 0 && (
          <>
            <h2 className="hp-title">Quick answers</h2>
            <div className="hp-faq">
              {faqs.map((f, i) => {
                const shown = openQ === i || q !== "";
                return (
                  <div key={f.q} className="hp-faq-item">
                    <button
                      type="button"
                      id={`faq-q-${i}`}
                      aria-expanded={shown}
                      aria-controls={`faq-a-${i}`}
                      onClick={() => setOpenQ(openQ === i ? null : i)}
                    >
                      <span>{f.q}</span>
                      <span className={`hp-chev${shown ? " hp-chev-open" : ""}`}>
                        {I.chev}
                      </span>
                    </button>
                    {shown && (
                      <p
                        id={`faq-a-${i}`}
                        role="region"
                        aria-labelledby={`faq-q-${i}`}
                      >
                        {f.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        <section className="hp-contact">
          <div>
            <h2>Still stuck, or have an idea?</h2>
            <p>Tell us what happened. We read every message.</p>
          </div>
          <div className="hp-contact-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openFeedback()}
            >
              {I.send} Send feedback
            </button>
            {whatsappLink && (
              <a
                href={whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                className="btn hp-light"
              >
                {I.chat} WhatsApp
              </a>
            )}
            {emailLink && (
              <a href={emailLink} className="btn hp-light">
                {I.mail} Email
              </a>
            )}
          </div>
        </section>
      </div>

      {/* ---------- one guide ---------- */}
      {guide && (
        <Sheet labelledBy="guide-title" onClose={() => setGuide(null)}>
          <header className="hp-sheet-head">
            <span className={`hp-ico hp-ico-${guide.tone}`}>{guide.icon}</span>
            <h2 id="guide-title">{guide.title}</h2>
            <button
              type="button"
              className="hp-close"
              aria-label="Close"
              onClick={() => setGuide(null)}
            >
              {I.x}
            </button>
          </header>
          <ol className="hp-steps">
            {guide.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <footer className="hp-sheet-foot">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => openFeedback("question")}
            >
              Still unsure? Ask us
            </button>
            <Link to={guide.go.to} className="btn btn-primary">
              {guide.go.label} {I.arrow}
            </Link>
          </footer>
        </Sheet>
      )}

      {/* ---------- feedback ---------- */}
      {feedback && (
        <Sheet labelledBy="fb-title" onClose={() => setFeedback(false)}>
          <header className="hp-sheet-head">
            <h2 id="fb-title">{sent ? "Thank you!" : "Send feedback"}</h2>
            <button
              type="button"
              className="hp-close"
              aria-label="Close"
              onClick={() => setFeedback(false)}
            >
              {I.x}
            </button>
          </header>

          {sent ? (
            <div className="hp-sent" role="status">
              <span className="hp-sent-icon">{I.done}</span>
              <p>
                We got your message and will reply to <strong>{email}</strong>,
                usually within a day.
              </p>
              <div className="hp-sheet-foot">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setSent(false)}
                >
                  Send another
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setFeedback(false)}
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="hp-form">
              <div
                className="hp-kinds"
                role="radiogroup"
                aria-label="What is it about?"
              >
                {KINDS.map((x) => (
                  <button
                    key={x.value}
                    type="button"
                    role="radio"
                    aria-checked={kind === x.value}
                    onClick={() => setKind(x.value)}
                  >
                    {x.icon}
                    {x.label}
                  </button>
                ))}
              </div>
              <div className="field">
                <label htmlFor="fb-message">{k.prompt}</label>
                <textarea
                  id="fb-message"
                  className="hp-textarea"
                  placeholder={k.hint}
                  maxLength={5000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </div>
              <p className="hp-meta">
                {I.check}
                Sent with your email{email ? ` (${email})` : ""}, so we can
                reply.
              </p>
              {error && (
                <p className="notice notice-error" role="alert">
                  {error}
                </p>
              )}
              <div className="hp-sheet-foot">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={send}
                  disabled={sending}
                >
                  {I.send} {sending ? "Sending…" : "Send"}
                </button>
              </div>
            </div>
          )}
        </Sheet>
      )}
    </AppShell>
  );
}