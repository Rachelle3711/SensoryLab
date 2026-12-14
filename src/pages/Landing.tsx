import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Logo from "../components/Logo";
import { HEDONIC_LABELS } from "../lib/study";
import "./Landing.css";
import { useScrollFallback } from "../lib/landingScroll";


const YEAR = new Date().getFullYear();

// Your contact email comes from .env.local and Vercel (VITE_SUPPORT_EMAIL), as on the Help page.
const SUPPORT_EMAIL = (import.meta.env.VITE_SUPPORT_EMAIL ?? "").trim();
// WhatsApp number with country code, digits only (VITE_SUPPORT_WHATSAPP).
const SUPPORT_WHATSAPP = (import.meta.env.VITE_SUPPORT_WHATSAPP ?? "").replace(/\D/g, "");
const HAS_CONTACT = Boolean(SUPPORT_EMAIL || SUPPORT_WHATSAPP);

// The sentence that lights up word by word as it scrolls into view.
const SENTENCE =
  "Paper ballots, hand-typed scores and a week in SPSS. Or one QR code, and your results before the cups are cleared.";
const WORDS = SENTENCE.split(" ").map((text, i, all) => {
  const start = Math.round((i / all.length) * 75);
  return {
    text,
    teal: i >= 10,
    style: { "--from": `${start}%`, "--to": `${start + 25}%` } as CSSProperties,
  };
});

const MADE_FOR = [
  {
    who: "Students",
    title: "Final-year and postgraduate projects",
    body: "Run the sensory panel for your project without paper, and get the table your supervisor expects.",
    points: [
      "Consumer acceptability tests",
      "Means with Duncan letters, ready for your write-up",
      "An SPSS file for your analysis chapter",
    ],
    icon: (
      <>
        <path d="M22 10 12 5 2 10l10 5 10-5z" />
        <path d="M6 12v5c3 2 9 2 12 0v-5" />
      </>
    ),
  },
  {
    who: "Lecturers and departments",
    title: "Practicals and supervision",
    body: "Run a class practical with real data in one session, and check the statistics behind every result.",
    points: [
      "One QR code for the whole class",
      "Consent and allergen notice on every ballot",
      "Statistics checked against published methods",
    ],
    icon: (
      <>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </>
    ),
  },
  {
    who: "Food companies",
    title: "Product development and R&D",
    body: "Check a new recipe or a cheaper ingredient with consumers or a trained panel before you launch.",
    points: [
      "Consumer and trained-panel (QDA) tests",
      "Watch the panel live as it runs",
      "CSV and SPSS exports for your own analysis",
    ],
    icon: (
      <>
        <path d="M9 3h6M10 3v6L4 19a1 1 0 0 0 .9 1.5h14.2A1 1 0 0 0 20 19L14 9V3" />
        <path d="M7 15h10" />
      </>
    ),
  },
];

const INCLUDED = [
  {
    title: "Tests you can run",
    items: [
      "9, 7 and 5-point hedonic tests for consumers",
      "QDA with line scales for trained panels",
      "Your own attributes and questions",
      "Triangle test to check if people can tell two recipes apart",
    ],
  },
  {
    title: "Running the session",
    items: [
      "3-digit codes and a balanced serving order",
      "Printable cup labels and serving sheet",
      "Live dashboard while panelists taste",
      "Keeps working on a weak network",
    ],
  },
  {
    title: "Results you get",
    items: [
      "Means ± SD with Duncan or Tukey letters",
      "ANOVA table and radar chart",
      "A methods paragraph, drafted for you",
      "SPSS (.sav) and CSV downloads",
    ],
  },
];

const SAMPLES = [
  { name: "Control", code: "150" },
  { name: "10% cassava flour", code: "465" },
  { name: "20% cassava flour", code: "683" },
];

const Arrow = ({ down = false }: { down?: boolean }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    aria-hidden="true"
  >
    <path d={down ? "M12 5v14M6 13l6 6 6-6" : "M5 12h14M13 6l6 6-6 6"} />
  </svg>
);
const Check = ({ color }: { color: string }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2.6"
    aria-hidden="true"
    className="lp-check"
  >
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
const Spark = ({
  size,
  fill,
  className,
}: {
  size: number;
  fill: string;
  className: string;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"
      fill={fill}
    />
  </svg>
);

/** Ire waving: her body plus a separate hand that waves. */
function IreWaving({ className }: { className?: string }) {
  return (
    <div className={`lp-ire ${className ?? ""}`}>
      <img
        src="/ire/ire-wave-body.webp"
        width={538}
        height={1177}
        alt="Ire, SensoryLab's food scientist, smiling and waving while holding out a small tasting cup"
      />
      <img
        src="/ire/ire-wave-hand.webp"
        width={120}
        height={165}
        alt=""
        aria-hidden="true"
        className="lp-ire-hand"
      />
    </div>
  );
}

/** A messy pile of paper ballots. The sheets fan out and the tick draws itself as it scrolls in. */
function PaperBallots() {
  const lines = Array.from({ length: 9 }, (_, i) => (
    <rect
      key={i}
      x="18"
      y={60 + i * 26}
      width={i % 3 ? 150 : 190}
      height="6"
      rx="3"
      fill="#EEE9E1"
    />
  ));
  return (
    <svg
      viewBox="0 0 470 410"
      role="img"
      aria-label="A messy pile of paper ballots with pen ticks, a coffee ring and a sticky note that says 1,440 scores to type into Excel"
      className="lp-ballots-svg"
    >
      <ellipse
        cx="235"
        cy="378"
        rx="190"
        ry="18"
        fill="#3A1517"
        opacity=".08"
      />
      <g transform="translate(78 62) rotate(-13 115 150)">
        <g className="bl-a">
          <rect
            width="230"
            height="300"
            rx="6"
            fill="#FBF9F5"
            stroke="#E2DACD"
          />
          <rect x="18" y="22" width="120" height="8" rx="4" fill="#E2DACD" />
          {lines}
        </g>
      </g>
      <g transform="translate(150 48) rotate(9 115 150)">
        <g className="bl-b">
          <rect
            width="230"
            height="300"
            rx="6"
            fill="#FDFBF8"
            stroke="#E2DACD"
          />
          <rect x="18" y="22" width="120" height="8" rx="4" fill="#E2DACD" />
          {lines}
          <path
            d="M40 210 l6 7 l12 -16"
            fill="none"
            stroke="#2F4FA3"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>
      <g transform="translate(110 58) rotate(-3 115 150)">
        <g className="bl-c">
          <rect
            width="230"
            height="300"
            rx="6"
            fill="#FFFFFF"
            stroke="#DED5C6"
          />
          <g fontFamily="Plus Jakarta Sans, sans-serif">
            <text
              x="18"
              y="28"
              fontSize="11"
              fontWeight="800"
              fill="#3A1517"
              letterSpacing=".06em"
            >
              SENSORY BALLOT
            </text>
            <line x1="18" y1="36" x2="212" y2="36" stroke="#E2DACD" />
            <text x="18" y="54" fontSize="9" fill="#5E4B4C">
              Name
            </text>
            <path
              d="M46 52 c5 -7 9 4 14 -2 s9 -7 13 0 s8 4 13 -3 s6 -2 9 1"
              fill="none"
              stroke="#2F4FA3"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <text x="128" y="54" fontSize="9" fill="#5E4B4C">
              Sample
            </text>
            <text
              x="164"
              y="56"
              fontSize="15"
              fontStyle="italic"
              fontWeight="700"
              fill="#2F4FA3"
            >
              715
            </text>
            {HEDONIC_LABELS[9].map((label, i) => (
              <g key={label}>
                <rect
                  x="18"
                  y={67 + i * 24}
                  width="11"
                  height="11"
                  rx="2"
                  fill="none"
                  stroke="#A18C8D"
                  strokeWidth="1.2"
                />
                <text x="37" y={76 + i * 24} fontSize="9.5" fill="#3A1517">
                  {label}
                </text>
              </g>
            ))}
          </g>
          <path
            className="bl-tick"
            d="M20 120 l4 5 l9 -12"
            fill="none"
            stroke="#2F4FA3"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M16 167 l16 10 M16 177 l16 -10 M14 172 c6 -3 14 3 20 -1"
            fill="none"
            stroke="#2F4FA3"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle
            cx="182"
            cy="258"
            r="24"
            fill="none"
            stroke="#B88A5C"
            strokeWidth="3"
            opacity=".3"
          />
          <path
            d="M160 250 a24 24 0 0 1 30 -15"
            fill="none"
            stroke="#B88A5C"
            strokeWidth="5"
            opacity=".18"
          />
        </g>
      </g>
      <g transform="translate(318 18) rotate(8 62 52)">
        <g className="bl-d">
          <rect width="124" height="104" rx="4" fill="#FFE58A" />
          <rect width="124" height="16" rx="4" fill="#F6D66A" />
          <g
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontStyle="italic"
            fontWeight="800"
            fill="#3A1517"
            fontSize="15"
          >
            <text x="12" y="44">
              1,440 scores
            </text>
            <text x="12" y="64">
              to type into
            </text>
            <text x="12" y="84">
              Excel…
            </text>
          </g>
        </g>
      </g>
      <g transform="translate(250 318) rotate(-24)">
        <g className="bl-e">
          <rect width="150" height="14" rx="7" fill="#0E6B66" />
          <rect x="112" width="38" height="14" rx="7" fill="#3A1517" />
          <path d="M0 2 L-18 7 L0 12 Z" fill="#E9D9B8" />
          <path d="M-12 5.5 L-18 7 L-12 8.5 Z" fill="#2F4FA3" />
          <rect x="128" y="-5" width="4" height="18" rx="2" fill="#7FD6C9" />
        </g>
      </g>
    </svg>
  );
}

/**
 * Contact options in a small window. A plain mailto link does nothing on computers without
 * an email app (common on Windows), so this offers Gmail on the web, the email app, copy and WhatsApp.
 */
function ContactDialog({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const first = useRef<HTMLAnchorElement | HTMLButtonElement | null>(null);
  const subject = "About SensoryLab";

  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this email address:", SUPPORT_EMAIL);
    }
  }

  return (
    <div className="lp-modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="lp-modal-card" role="dialog" aria-modal="true" aria-labelledby="lp-contact-title">
        <button type="button" className="lp-modal-x" onClick={onClose} aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
        <h2 id="lp-contact-title">Contact SensoryLab</h2>
        <p className="lp-modal-lead">Questions, ideas or a problem? We usually reply within a day.</p>

        {SUPPORT_EMAIL && (
          <div className="lp-contact-block">
            <span className="lp-contact-label">Email</span>
            <div className="lp-contact-email">
              <strong>{SUPPORT_EMAIL}</strong>
              <button type="button" className="lp-copy" onClick={copy} aria-live="polite">
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
            <div className="lp-contact-actions">
              <a
                ref={(el) => { first.current = el; }}
                className="lp-btn lp-btn-dark lp-btn-sm"
                href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(SUPPORT_EMAIL)}&su=${encodeURIComponent(subject)}`}
                target="_blank"
                rel="noreferrer"
              >
                Write in Gmail
              </a>
              <a className="lp-btn lp-btn-line lp-btn-sm" href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`}>
                Open email app
              </a>
            </div>
          </div>
        )}

        {SUPPORT_WHATSAPP && (
          <a
            ref={SUPPORT_EMAIL ? undefined : (el) => { first.current = el; }}
            className="lp-btn lp-btn-wa lp-btn-sm"
            href={`https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent("Hello, I have a question about SensoryLab.")}`}
            target="_blank"
            rel="noreferrer"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3Z" /></svg>
            Chat on WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}

export default function Landing() {
    useScrollFallback();
  const [loggedIn, setLoggedIn] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [counts, setCounts] = useState([0, 0, 1, 1, 2, 3, 6, 7, 3]); // demo panelists per score 1..9
  const [last, setLast] = useState<number | null>(null);
  const [contactOpen, setContactOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      const user = data.session?.user;
      if (!alive || !user) return;
      setLoggedIn(true);
      // Ire greets signed-in researchers by their first name
      const { data: row } = await supabase
        .from("researchers")
        .select("full_name")
        .maybeSingle();
      const full =
        (row?.full_name as string | undefined) ||
        (user.user_metadata?.full_name as string | undefined) ||
        "";
      if (alive) setFirstName(full.trim().split(/\s+/)[0] ?? "");
    });
    return () => {
      alive = false;
    };
  }, []);

  const n = counts.reduce((a, b) => a + b, 0);
  const mean = counts.reduce((a, c, i) => a + c * (i + 1), 0) / n;
  const tallest = Math.max(...counts, 1);
  function score(value: number) {
    setCounts((c) => c.map((x, i) => (i === value - 1 ? x + 1 : x)));
    setLast(value);
  }

  const startLink = loggedIn ? "/studies" : "/get-started";
  const startLabel = loggedIn ? "My studies" : "Get started";

  return (
    <div className="lp">
      {/* ── NAV ── */}
      <header className="lp-nav-bar">
        <nav className="lp-nav" aria-label="Main">
          <Link to="/" className="lp-brand" aria-label="SensoryLab home">
            <Logo size={32} onDark />
            <span>SensoryLab</span>
          </Link>
          <div className="lp-nav-links">
            <a href="#for" className="lp-nl lp-hide-sm">
              Who it’s for
            </a>
            <a href="#how" className="lp-nl lp-hide-sm">
              How it works
            </a>
            {!loggedIn && (
              <Link to="/get-started?mode=login" className="lp-nl">
                Log in
              </Link>
            )}
            <Link to={startLink} className="lp-btn lp-btn-mint lp-btn-sm">
              {startLabel}
            </Link>
          </div>
        </nav>
      </header>

      {/* ── HERO: Ire says hello ── */}
      <section className="lp-hero">
        <span className="lp-dots" aria-hidden="true" />
        <span className="lp-grain lp-grain-1" aria-hidden="true" />
        <span className="lp-grain lp-grain-2" aria-hidden="true" />
        <span className="lp-grain lp-grain-3" aria-hidden="true" />
        <div className="lp-hero-inner">
          <div className="lp-hero-copy">
            <span className="lp-eyebrow lp-rise">
              <span />
              Sensory evaluation on phones
            </span>
            <h1 className="lp-rise lp-d1">
              Run the sensory panel. 
              Get the stats{" "}
              <span>before the cups are cleared.</span>
            </h1>
            
            <div className="lp-actions lp-rise lp-d3">
              <Link
                to={startLink}
                className="lp-btn lp-btn-mint lp-btn-lg lp-shine"
              >
                {startLabel}
                <Arrow />
              </Link>
              <a href="#how" className="lp-btn lp-btn-ghost lp-btn-lg">
                See how it works
                <Arrow down />
              </a>
            </div>
            <p className="lp-free lp-rise lp-d3">
              <span>Free</span>for everyone while SensoryLab is in early access
            </p>
          </div>

          <div className="lp-hero-ire">
            <span className="lp-ire-disc" aria-hidden="true" />
            <div className="lp-parallax">
              <div className="lp-ire-in">
                <div className="lp-bubble-wrap lp-fade-out">
                  <div className="lp-bubble" role="status">
                    {loggedIn
                      ? `Hi${firstName ? `, ${firstName}` : ""}! Good to see you again.`
                      : "Hi, I’m Ire! Let me show you how it works."}
                  </div>
                </div>
                <Spark
                  size={22}
                  fill="#7FD6C9"
                  className="lp-twinkle lp-spark-1"
                />
                <Spark
                  size={14}
                  fill="#F4F1EC"
                  className="lp-twinkle lp-spark-2"
                />
                <IreWaving className="lp-ire-hero" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── MADE FOR ── */}
      <section id="for" className="lp-section lp-for">
        <div className="lp-head lp-rv">
          <span className="lp-kicker">Made for</span>
          <h2>Everyone who runs a sensory panel</h2>
          <p>
            SensoryLab is a web app for sensory evaluation. You build the test
            on a laptop; panelists answer on their phones.
          </p>
        </div>
        <div className="lp-for-grid">
          {MADE_FOR.map((m, i) => (
            <article
              key={m.who}
              className={`lp-card ${i === 1 ? "lp-rv2" : "lp-rv"}`}
            >
              <span className="lp-icon">
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#0E6B66"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {m.icon}
                </svg>
              </span>
              <span className="lp-kicker">{m.who}</span>
              <h3>{m.title}</h3>
              <p>{m.body}</p>
              <ul className="lp-ticks">
                {m.points.map((pt) => (
                  <li key={pt}>
                    <Check color="#0E6B66" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* ── PAPER vs ONE SENTENCE ── */}
      <section className="lp-section lp-say" aria-label="Why SensoryLab">
        <figure className="lp-ballots">
          <PaperBallots />
        </figure>
        <p className="lp-say-text">
          {WORDS.map((w, i) => (
            <span
              key={i}
              className={`lp-word ${w.teal ? "lp-word-teal" : ""}`}
              style={w.style}
            >
              {w.text}{" "}
            </span>
          ))}
        </p>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section id="how" className="lp-section lp-how">
        <div className="lp-head lp-rv">
          <span className="lp-kicker">How it works</span>
          <h2>Three steps. One afternoon.</h2>
        </div>

        <div className="lp-step">
          <div className="lp-step-copy lp-rv">
            <span className="lp-step-no">Step 1</span>
            <h3>Set up your test</h3>
            <p>
              Choose a test, add your samples and questions. SensoryLab gives
              every sample a 3-digit code and plans the serving order.
            </p>
          </div>
          <div className="lp-card lp-study lp-rv2">
            <div className="lp-study-head">
              <strong>Cassava chin-chin</strong>
              <span className="lp-tag">9-point hedonic</span>
            </div>
            {SAMPLES.map((s) => (
              <div key={s.code} className="lp-study-row">
                <span>{s.name}</span>
                <span className="lp-code lp-pop-in">{s.code}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lp-step lp-step-rev">
          <div className="lp-step-copy lp-rv">
            <span className="lp-step-no">Step 2</span>
            <h3>Share one QR code</h3>
            <p>
              Panelists scan it and taste. No app to install. You watch their
              answers arrive live, even when the network is slow.
            </p>
          </div>
          <div className="lp-card lp-flow lp-rv2">
            <div className="lp-flow-people">
              <span className="lp-person lp-bob">
                <Check color="#7FD6C9" />
                P41
              </span>
              <span
                className="lp-person lp-bob"
                style={{ animationDelay: "-1.5s" }}
              >
                <Check color="#7FD6C9" />
                P42
              </span>
              <span
                className="lp-person lp-person-now lp-bob"
                style={{ animationDelay: "-3s" }}
              >
                <span className="lp-dot" />
                P43
              </span>
            </div>
            <svg
              viewBox="0 0 100 150"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="lp-flow-lines"
            >
              {[
                "M0 22 C 50 22, 50 75, 100 75",
                "M0 75 C 50 75, 50 75, 100 75",
                "M0 128 C 50 128, 50 75, 100 75",
              ].map((d, i) => (
                <g key={d}>
                  <path d={d} fill="none" stroke="#D6E5E1" strokeWidth="2" />
                  <path
                    d={d}
                    fill="none"
                    stroke="#0E6B66"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    className="lp-beam"
                    style={{ animationDelay: `${-0.4 * i}s` }}
                  />
                </g>
              ))}
            </svg>
            <div className="lp-live" aria-label="42 of 60 panelists finished">
              <span className="lp-live-tag">
                <span className="lp-pulse" />
                Live
              </span>
              <span className="lp-live-n">
                <span className="lp-count" />
                <small>of 60</small>
              </span>
              <span className="lp-live-bar">
                <span className="lp-bar" />
              </span>
              <span className="lp-live-note">panelists finished</span>
            </div>
          </div>
        </div>

        <div className="lp-step">
          <div className="lp-step-copy lp-rv">
            <span className="lp-step-no">Step 3</span>
            <h3>Get your results</h3>
            <p>
              Close the study and your table is ready: mean scores with Duncan
              letters, the ANOVA and a file that opens in SPSS.
            </p>
          </div>
          <figure className="lp-shot lp-rv2">
            <div className="lp-shot-bar" aria-hidden="true">
              <i />
              <i />
              <i />
              <span>SensoryLab · Results</span>
            </div>
            <img
              src="/Landing/results.webp"
              width={2020}
              height={1800}
              loading="lazy"
              alt="The SensoryLab results page: a main finding, and mean scores with Duncan letters for four malted sorghum extrudate samples"
            />
            <figcaption>
              The real results page in SensoryLab. Test data.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ── TRY IT ── */}
      <section id="demo" className="lp-section lp-demo">
        <div className="lp-head lp-rv">
          <span className="lp-kicker">Try it</span>
          <h2>Tap a score. Watch the stats move.</h2>
          <p>
            Left: what a panelist sees. Right: what you see. Every tap is a new
            panelist.
          </p>
        </div>
        <div
          className="lp-demo-stage lp-rv2"
          role="group"
          aria-label="Live demo"
        >
          <div className="lp-phone">
            <div className="lp-phone-screen">
              <div className="lp-phone-top">
                <span>Sample 2 of 3</span>
                <span>Taste</span>
              </div>
              <div className="lp-phone-cup">
                <span>Taste the cup marked</span>
                <strong>465</strong>
              </div>
              <div
                role="radiogroup"
                aria-label="How much do you like the taste?"
                className="lp-scores"
              >
                {HEDONIC_LABELS[9].map((label, i) => {
                  const value = 9 - i;
                  return (
                    <button
                      key={label}
                      type="button"
                      role="radio"
                      aria-checked={last === value}
                      className={`lp-score ${last === value ? "is-on" : ""}`}
                      onClick={() => score(value)}
                    >
                      <span>{label}</span>
                      <small>{value}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="lp-results" aria-live="polite">
            <div className="lp-results-head">
              <span>Live results · 465</span>
              <span>
                <span className="lp-pulse" />n = {n}
              </span>
            </div>
            <div className="lp-mean">
              <strong>{mean.toFixed(1)}</strong>
              <span>mean liking / 9</span>
            </div>
            <div className="lp-hist" aria-hidden="true">
              {counts.map((c, i) => (
                <span
                  key={i}
                  className={
                    last === i + 1 ? "is-last" : i >= 6 ? "is-high" : ""
                  }
                  style={{
                    height: Math.max(4, Math.round((c / tallest) * 96)),
                  }}
                />
              ))}
            </div>
            <div className="lp-hist-axis">
              <span>1 dislike</span>
              <span>9 like</span>
            </div>
            <p>
              {last === null
                ? "Tap any score on the phone. The mean and the chart update straight away."
                : `You scored ${last}. That makes ${n} panelists, and the stats are already current.`}
            </p>
          </div>
        </div>
      </section>

      {/* ── WHAT'S INCLUDED ── */}
      <section className="lp-section" aria-labelledby="incl-title">
        <div className="lp-included lp-rv">
          <h2 id="incl-title">What’s included</h2>
          <div className="lp-included-grid">
            {INCLUDED.map((g) => (
              <div key={g.title}>
                <h3>{g.title}</h3>
                <ul className="lp-ticks lp-ticks-dark">
                  {g.items.map((it) => (
                    <li key={it}>
                      <Check color="#7FD6C9" />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA: Ire waves goodbye ── */}
      <section className="lp-cta">
        <div className="lp-cta-inner">
          <div className="lp-cta-copy lp-rv">
            <h2>Ready for your next sensory panel?</h2>
            <p>
              Free while we’re in early access. Set up your first study in about
              ten minutes.
            </p>
            <Link
              to={startLink}
              className="lp-btn lp-btn-dark lp-btn-lg lp-shine"
            >
              {startLabel}
              <Arrow />
            </Link>
          </div>
          <div className="lp-cta-ire lp-from-r">
            <div className="lp-cta-bubble lp-hide-sm">See you inside!</div>
            <IreWaving className="lp-ire-cta" />
          </div>
        </div>
      </section>

      <footer className="lp-footer">
        <span className="lp-footer-brand">
          <Logo size={26} />
          <span>SensoryLab</span>
        </span>
        <div>
          <a href="#how">How it works</a>
          <a href="#for">Who it’s for</a>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          {HAS_CONTACT && (
            <button type="button" className="lp-footer-link" onClick={() => setContactOpen(true)}>
              Contact
            </button>
          )}
        </div>
        <span>© {YEAR} SensoryLab</span>
      </footer>
      {contactOpen && <ContactDialog onClose={() => setContactOpen(false)} />}
    </div>
  );
}