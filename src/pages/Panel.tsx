import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { flushSync } from "react-dom";
import { Link, useParams } from "react-router-dom";
import Logo from "../components/Logo";
import { HEDONIC_LABELS } from "../lib/study";
import {
  clearPanel,
  draftToAnswers,
  fetchStudy,
  flushPanel,
  loadPanel,
  savePanel,
  startSession,
  type PanelState,
  type PanelStudy,
} from "../lib/panelist";
import "./Panel.css";

const AGE_GROUPS = ["18–24", "25–34", "35–44", "45+"];
const SEXES = ["Female", "Male", "Prefer not to say"];

export default function Panel() {
  const code = (useParams().code ?? "").toUpperCase();
  const [panel, setPanel] = useState<PanelState | null>(() => loadPanel(code));
  const [study, setStudy] = useState<PanelStudy | null>(null);
  const [phase, setPhase] = useState<
    "loading" | "not-open" | "offline" | "join" | "not-eligible"
  >("loading");
  const flushing = useRef(false);
  const panelRef = useRef(panel);
  useEffect(() => {
    panelRef.current = panel;
  }, [panel]);

  /** Every change to progress is saved on the phone first. */
  const update = useCallback((next: PanelState) => {
    savePanel(next);
    const cur = panelRef.current;
    const newStep =
      cur !== null && (cur.round !== next.round || cur.stage !== next.stage);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (
      newStep &&
      !calm &&
      typeof document.startViewTransition === "function"
    ) {
      document.startViewTransition(() => {
        flushSync(() => setPanel(next));
        panelRef.current = next;
      });
    } else {
      setPanel(next);
    }
  }, []);
  /** Sends queued answers; safe to call often. */
  const sync = useCallback(async () => {
    const state = panelRef.current;
    if (!state || flushing.current) return;
    flushing.current = true;
    const res = await flushPanel(state);
    flushing.current = false;
    if (res.sentIds.size === 0 && !res.finished && !res.closed) return;
    setPanel((cur) => {
      if (!cur) return cur;
      const merged = {
        ...cur,
        queue: cur.queue.filter((a) => !res.sentIds.has(a.client_id)),
        sent: cur.sent + res.sentIds.size,
        finishedSynced: cur.finishedSynced || res.finished,
        closed: cur.closed || res.closed,
      };
      savePanel(merged);
      return merged;
    });
  }, []);

  // fetch the thank-you picture now, while there's network, so it shows even if the end is offline
  const hasPanel = Boolean(panel);
  useEffect(() => {
    if (!hasPanel) return;
    const img = new Image();
    img.src = "/ire/ire-jump.webp";
  }, [hasPanel]);

  // a fresh visit: look the study up
  useEffect(() => {
    if (panel) return;
    let alive = true;
    fetchStudy(code).then(({ study: s, error }) => {
      if (!alive) return;
      if (error) return setPhase("offline");
      if (!s) return setPhase("not-open");
      setStudy(s);
      setPhase("join");
    });
    return () => {
      alive = false;
    };
  }, [code, panel]);

  // keep trying to send while anything is waiting
  const pending = panel
    ? panel.queue.length > 0 ||
      (panel.stage === "done" && !panel.finishedSynced)
    : false;
  const closed = panel?.closed ?? false;
  useEffect(() => {
    if (!pending || closed) return;
    sync();
    const timer = window.setInterval(sync, 15000);
    window.addEventListener("online", sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", sync);
    };
  }, [pending, closed, sync]);

  if (panel) {
    if (panel.stage === "done")
      return (
        <ThankYou
          panel={panel}
          onRetry={sync}
          onNext={() => {
            clearPanel(code);
            setPanel(null);
            setPhase("loading");
          }}
        />
      );
    if (panel.stage === "rinse")
      return (
        <Rinse
          panel={panel}
          pending={pending}
          onDone={() =>
            update({ ...panel, stage: "tasting", round: panel.round + 1, q: 0 })
          }
        />
      );
    if (panel.study.family === "discriminative")
      return <TriangleBallot panel={panel} update={update} pending={pending} />;
    return <Ballot panel={panel} update={update} pending={pending} />;
  }

  if (phase === "loading")
    return (
      <Shell>
        <p className="pn-muted pn-center">Opening the taste test…</p>
      </Shell>
    );
  if (phase === "offline")
    return (
      <Message
        title="No internet connection"
        body="You need internet to join. Once you’ve started, the test keeps working even if the network drops."
        action={
          <button
            type="button"
            className="btn btn-primary pn-wide"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        }
      />
    );
  if (phase === "not-open")
    return (
      <Message
        title="This taste test isn’t open"
        body={`We couldn’t find an open study with the code ${code}. It may have closed, or the code may be mistyped. Check with the researcher.`}
        action={
          <Link to="/join" className="btn btn-primary pn-wide">
            Type a code
          </Link>
        }
      />
    );
  if (phase === "not-eligible")
    return <NotEligible onBack={() => setPhase("join")} />;
  return (
    <Join
      code={code}
      study={study!}
      onAllergic={() => setPhase("not-eligible")}
      onStarted={update}
    />
  );
}

/* ───────────── layout pieces ───────────── */

function Shell({
  children,
  flush,
}: {
  children: React.ReactNode;
  flush?: boolean;
}) {
  return (
    <div className="pn">
      <div className={flush ? "pn-page pn-page-flush" : "pn-page"}>
        {children}
      </div>
    </div>
  );
}

function Brand() {
  return (
    <div className="pn-brand">
      <Logo size={26} />
      <span>SensoryLab</span>
    </div>
  );
}

function Message({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <Shell>
      <Brand />
      <div className="pn-message">
        <h1>{title}</h1>
        <p>{body}</p>
      </div>
      {action && <div className="pn-bottom">{action}</div>}
    </Shell>
  );
}

/* ───────────── join + consent ───────────── */

function Join({
  code,
  study,
  onAllergic,
  onStarted,
}: {
  code: string;
  study: PanelStudy;
  onAllergic: () => void;
  onStarted: (s: PanelState) => void;
}) {
  const [allergic, setAllergic] = useState<"no" | "yes" | null>(null);
  const [age, setAge] = useState<string | null>(null);
  const [sex, setSex] = useState<string | null>(null);
  const [panelId, setPanelId] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");

  const questions = study.attributes.filter(
    (a) => a.scale.type !== "comment",
  ).length;

  async function start() {
    const e: Record<string, string> = {};
    if (allergic === null) e.allergy = "Please answer this question.";
    if (study.ask_age && !age) e.age = "Choose your age group.";
    if (study.ask_sex && !sex) e.sex = "Choose one option.";
    if (study.ask_panel_id && !panelId.trim())
      e.panel = "Type the panel ID the researcher gave you, like T01.";
    if (!consent) e.consent = "Tick the box to agree before you start.";
    setErrors(e);
    if (Object.keys(e).length) {
      document
        .querySelector(".pn-error")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (allergic === "yes") return onAllergic();

    setBusy(true);
    setServerError("");
    const res = await startSession(
      code,
      study.ask_age ? age : null,
      study.ask_sex ? sex : null,
      study.ask_panel_id ? panelId.trim().toUpperCase() : undefined,
    );
    setBusy(false);
    if (res.error && /unknown panel id/i.test(res.error)) {
      setErrors((x) => ({
        ...x,
        panel: `We don’t know the panel ID ${panelId.trim().toUpperCase()}. Check it with the researcher.`,
      }));
      return;
    }
    if (res.error || !res.data) {
      setServerError(
        /not open/i.test(res.error ?? "")
          ? "This taste test has just closed. Please tell the researcher."
          : "Couldn’t start. Check your internet connection and try again.",
      );
      return;
    }
    onStarted({
      code,
      study,
      sessionId: res.data.session_id,
      panelistNo: res.data.panelist_no,
      serving: res.data.serving_order,
      round: 0,
      q: 0,
      stage: "tasting",
      draft: {},
      queue: [],
      sent: 0,
      finishedSynced: false,
      closed: false,
    });
  }

  return (
    <Shell>
      <Brand />
      <div className="pn-intro">
        <h1>Taste test: {study.title}</h1>
        <p>
          {study.family === "discriminative"
            ? "You’ll taste 3 small cups. Two are the same and one is different, and you’ll pick the different one."
            : `You’ll taste ${study.sample_count} small samples and answer ${questions} question${questions === 1 ? "" : "s"} about each one.`}
        </p>{" "}
      </div>

      {study.consent_text && (
        <div className="pn-allergen" role="note">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M12 3 2 20h20L12 3zM12 10v4M12 17.5v.5" />
          </svg>
          <p>{study.consent_text}</p>
        </div>
      )}

      <fieldset className="pn-field">
        <legend>Are you allergic to anything in these samples?</legend>
        <div className="pn-yesno" role="radiogroup" aria-label="Allergy">
          <button
            type="button"
            role="radio"
            aria-checked={allergic === "no"}
            className="pn-choice"
            onClick={() => {
              setAllergic("no");
              setErrors((x) => ({ ...x, allergy: "" }));
            }}
          >
            No
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={allergic === "yes"}
            className="pn-choice"
            onClick={() => {
              setAllergic("yes");
              setErrors((x) => ({ ...x, allergy: "" }));
            }}
          >
            Yes
          </button>
        </div>
        {errors.allergy && <p className="pn-error">{errors.allergy}</p>}
      </fieldset>
      {study.ask_panel_id && (
        <div className="pn-field">
          <label htmlFor="panel-id" className="pn-label">
            Your panel ID
          </label>
          <input
            id="panel-id"
            className="pn-input"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="e.g. T01"
            maxLength={6}
            value={panelId}
            onChange={(e) => {
              setPanelId(
                e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
              );
              setErrors((x) => ({ ...x, panel: "" }));
            }}
            aria-invalid={errors.panel ? true : undefined}
            aria-describedby={errors.panel ? "panel-id-error" : "panel-id-hint"}
          />
          {errors.panel ? (
            <p id="panel-id-error" className="pn-error">
              {errors.panel}
            </p>
          ) : (
            <p id="panel-id-hint" className="pn-muted">
              The trained-panel ID the researcher gave you.
            </p>
          )}
        </div>
      )}
      {study.ask_age && (
        <fieldset className="pn-field">
          <legend>Age group</legend>
          <div className="pn-chips" role="radiogroup" aria-label="Age group">
            {AGE_GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={age === g}
                className="pn-chip"
                onClick={() => {
                  setAge(g);
                  setErrors((x) => ({ ...x, age: "" }));
                }}
              >
                {g}
              </button>
            ))}
          </div>
          {errors.age && <p className="pn-error">{errors.age}</p>}
        </fieldset>
      )}

      {study.ask_sex && (
        <fieldset className="pn-field">
          <legend>Sex</legend>
          <div className="pn-chips" role="radiogroup" aria-label="Sex">
            {SEXES.map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={sex === g}
                className="pn-chip"
                onClick={() => {
                  setSex(g);
                  setErrors((x) => ({ ...x, sex: "" }));
                }}
              >
                {g}
              </button>
            ))}
          </div>
          {errors.sex && <p className="pn-error">{errors.sex}</p>}
        </fieldset>
      )}

      <div className="pn-field">
        <label className="pn-consent">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              setErrors((x) => ({ ...x, consent: "" }));
            }}
          />
         I agree to take part. My answers are{study.ask_panel_id ? " " : " anonymous and "}used for research only.
        </label>
        {errors.consent && <p className="pn-error">{errors.consent}</p>}
      </div>

      {serverError && (
        <p className="notice notice-error" role="alert">
          {serverError}
        </p>
      )}

      <div className="pn-bottom">
        <button
          type="button"
          className="btn btn-primary pn-wide"
          onClick={start}
          disabled={busy}
        >
          {busy ? "Starting…" : "Start tasting"}
        </button>
        <p className="pn-muted pn-center">
          No account needed · keeps working if the network drops
        </p>
      </div>
    </Shell>
  );
}

function NotEligible({ onBack }: { onBack: () => void }) {
  return (
    <Shell>
      <Brand />
      <div className="pn-message">
        <div className="pn-shield" aria-hidden="true">
          <svg
            width="54"
            height="54"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#0E6B66"
            strokeWidth="1.8"
          >
            <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
        </div>
        <h1>Thanks for telling us</h1>
        <p>
          For your safety, please don’t taste these samples. Let the researcher
          know you can’t take part this time. Nothing has been recorded.
        </p>
      </div>
      <div className="pn-bottom">
        <button
          type="button"
          className="btn btn-ghost pn-wide"
          onClick={onBack}
        >
          I chose the wrong answer
        </button>
      </div>
    </Shell>
  );
}

/* ───────────── the ballot ───────────── */

function Ballot({
  panel,
  update,
  pending,
}: {
  panel: PanelState;
  update: (s: PanelState) => void;
  pending: boolean;
}) {
  const { study, serving, round, q } = panel;
  const attrs = study.attributes;
  const attr = attrs[q];
  const sample = serving[round];
  const answer = panel.draft[attr.id] ?? {};
  const isComment = attr.scale.type === "comment";
  const answered = isComment || answer.score !== undefined;
  const lastQ = q === attrs.length - 1;
  const lastRound = round === serving.length - 1;
  const pct = Math.round(
    ((round * attrs.length + q) / (serving.length * attrs.length)) * 100,
  );

  function setAnswer(patch: { score?: number; comment?: string }) {
    update({
      ...panel,
      draft: { ...panel.draft, [attr.id]: { ...answer, ...patch } },
    });
  }

  function next() {
    if (!answered) return;
    if (!lastQ) return update({ ...panel, q: q + 1 });
    const queued = {
      ...panel,
      queue: [...panel.queue, ...draftToAnswers(panel)],
      draft: {},
    };
    if (lastRound) return update({ ...queued, stage: "done" });
    if (study.rinse_between) return update({ ...queued, stage: "rinse" });
    update({ ...queued, round: round + 1, q: 0 });
  }

  const nextLabel = !answered
    ? "Choose an answer"
    : !lastQ
      ? "Next question →"
      : lastRound
        ? "Finish"
        : "Next sample →";

  return (
    <Shell>
      <div className="pn-top">
        <span>
          Round {round + 1} of {serving.length} · question {q + 1} of{" "}
          {attrs.length}
        </span>
        <SyncBadge pending={pending} />
      </div>
      <div
        className="pn-progress"
        role="progressbar"
        aria-label="Progress"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span style={{ width: `${pct}%` }} />
      </div>

      <div className="pn-question" key={`${round}-${q}`}>
        <div className={q === 0 ? "pn-cup pn-cup-new" : "pn-cup"}>
          <span>{q === 0 ? "Taste the cup marked" : "Cup"}</span>
          <strong>{sample.code}</strong>
        </div>
        <h1 className="pn-prompt">{attr.prompt || attr.label}</h1>

        {attr.scale.type === "hedonic" && (
          <div
            className="pn-options"
            role="radiogroup"
            aria-label={attr.prompt || attr.label}
          >
            {HEDONIC_LABELS[attr.scale.points].map((label, i) => {
              const score =
                (attr.scale.type === "hedonic" ? attr.scale.points : 9) - i;
              return (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={answer.score === score}
                  className="pn-option"
                  onClick={() => setAnswer({ score })}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {attr.scale.type === "line" && (
          <LineScale
            low={attr.scale.low}
            high={attr.scale.high}
            label={attr.label}
            value={answer.score}
            onChange={(score) => setAnswer({ score })}
          />
        )}

        {isComment && (
          <div className="pn-comment">
            <label htmlFor="comment" className="sr-only">
              {attr.prompt || attr.label}
            </label>
            <textarea
              id="comment"
              rows={4}
              placeholder="Type here (optional)"
              value={answer.comment ?? ""}
              onChange={(e) => setAnswer({ comment: e.target.value })}
            />
          </div>
        )}
      </div>

      <div className="pn-bottom">
        <button
          type="button"
          className="btn btn-primary pn-wide"
          onClick={next}
          disabled={!answered}
        >
          {nextLabel}
        </button>
        {q > 0 && (
          <button
            type="button"
            className="pn-back"
            onClick={() => update({ ...panel, q: q - 1 })}
          >
            ← Back to the previous question
          </button>
        )}
      </div>
    </Shell>
  );
}

/* ───────────── triangle test: one screen, three cups ───────────── */

const CUP_PLACE = ["Left", "Middle", "Right"];

function TriangleBallot({
  panel,
  update,
  pending,
}: {
  panel: PanelState;
  update: (s: PanelState) => void;
  pending: boolean;
}) {
  const { study, serving } = panel;
  const odd = study.attributes.find((a) => a.scale.type === "odd");
  const note = study.attributes.find((a) => a.scale.type === "comment");
  const picked = odd ? panel.draft[odd.id]?.choice : undefined;
  const comment = note ? (panel.draft[note.id]?.comment ?? "") : "";
  const [warn, setWarn] = useState(false);

  function pick(code: string) {
    if (!odd) return;
    setWarn(false);
    update({ ...panel, draft: { ...panel.draft, [odd.id]: { choice: code } } });
  }

  function setComment(text: string) {
    if (!note) return;
    update({
      ...panel,
      draft: { ...panel.draft, [note.id]: { comment: text } },
    });
  }

  function submit() {
    if (!picked) {
      setWarn(true);
      return;
    }
    update({
      ...panel,
      queue: [...panel.queue, ...draftToAnswers(panel)],
      draft: {},
      stage: "done",
    });
  }

  return (
    <Shell>
      <div className="pn-top">
        <span>Triangle test</span>
        <SyncBadge pending={pending} />
      </div>

      <div className="pn-question pn-tri">
        <h1 className="pn-prompt">Which cup is different?</h1>
        <p className="pn-muted pn-tri-help">
          Two cups are the same and one is different. Taste them from left to
          right, sipping water between cups, then tap the different one.
        </p>

        <div
          className="pn-tri-cups"
          role="radiogroup"
          aria-label="Pick the cup that is different"
        >
          {serving.map((c, i) => (
            <button
              key={c.code}
              type="button"
              role="radio"
              aria-checked={picked === c.code}
              aria-label={`${CUP_PLACE[i]} cup, ${c.code}`}
              className="pn-tri-cup"
              onClick={() => pick(c.code)}
            >
              <span className="pn-tri-order">{i + 1}</span>
              <svg
                width="46"
                height="52"
                viewBox="0 0 46 52"
                aria-hidden="true"
              >
                <path
                  d="M4 5h38l-5.5 41a4 4 0 0 1-4 3.5h-19a4 4 0 0 1-4-3.5z"
                  fill="var(--surface)"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <path
                  d="M7.3 18h31.4l-4 30h-23.4z"
                  fill="var(--mint)"
                  opacity=".5"
                />
              </svg>
              <strong>{c.code}</strong>
              <span className="pn-tri-tag">
                {picked === c.code ? "Different" : CUP_PLACE[i]}
              </span>
            </button>
          ))}
        </div>
        {warn ? (
          <p className="pn-error" role="alert">
            Tap the cup you think is different. If you’re not sure, make your
            best guess.
          </p>
        ) : (
          <p className="pn-muted pn-center">
            Not sure? Make your best guess. That’s part of the test.
          </p>
        )}

        {note && (
          <div className="pn-comment pn-tri-note">
            <label htmlFor="tri-note">
              {note.prompt || "What made it different?"}
            </label>
            <textarea
              id="tri-note"
              rows={3}
              placeholder="e.g. less sweet, softer, more sour"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>
        )}
      </div>

      <div className="pn-bottom">
        <button
          type="button"
          className="btn btn-primary pn-wide"
          onClick={submit}
          aria-disabled={!picked}
        >
          {picked ? "Submit my answer" : "Pick a cup first"}
        </button>
        <p className="pn-muted pn-center">
          You can’t change your answer after you submit.
        </p>
      </div>
    </Shell>
  );
}
/** "Saved" once the server has the answers; "Saved on phone" while they wait for the network. */
function SyncBadge({ pending }: { pending: boolean }) {
  return (
    <span className={pending ? "pn-sync is-waiting" : "pn-sync"} role="status">
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z" />
        {!pending && <path d="m9.5 13 2 2 3.5-3.5" />}
      </svg>
      {pending ? "Saved on phone" : "Saved"}
    </span>
  );
}
/** Unstructured line scale: no numbers shown, the panelist must move the marker. */
function LineScale({
  low,
  high,
  label,
  value,
  onChange,
}: {
  low: string;
  high: string;
  label: string;
  value?: number;
  onChange: (v: number) => void;
}) {
  const touched = value !== undefined;
  const style = { "--pos": `${((value ?? 7.5) / 15) * 100}%` } as CSSProperties;
  return (
    <div className={touched ? "pn-line is-set" : "pn-line"} style={style}>
      <input
        type="range"
        min={0}
        max={150}
        step={1}
        value={Math.round((value ?? 7.5) * 10)}
        onChange={(e) => onChange(Number(e.target.value) / 10)}
        onClick={(e) =>
          onChange(Number((e.target as HTMLInputElement).value) / 10)
        }
        aria-label={`${label}, from ${low} to ${high}`}
        aria-valuetext={
          touched
            ? `${Math.round(((value ?? 0) / 15) * 100)}% of the way to ${high}`
            : "Not marked yet"
        }
      />
      <div className="pn-anchors">
        <span>{low}</span>
        <span>{high}</span>
      </div>
      <p className="pn-muted pn-center">
        {touched
          ? "Drag again to adjust."
          : "Drag or tap the line to mark the strength."}
      </p>
    </div>
  );
}

/* ───────────── between samples ───────────── */

function Rinse({
  panel,
  pending,
  onDone,
}: {
  panel: PanelState;
  pending: boolean;
  onDone: () => void;
}) {
  const nextCode = panel.serving[panel.round + 1]?.code;
  return (
    <Shell>
      <div className="pn-top">
        <span>Water break</span>
        <SyncBadge pending={pending} />
      </div>
      <div className="pn-rinse">
        <div className="pn-glass" aria-hidden="true">
          <svg width="76" height="86" viewBox="0 0 76 86">
            <path
              d="M6 6h64l-8 70a6 6 0 0 1-6 5H20a6 6 0 0 1-6-5z"
              fill="#FFFFFF"
              stroke="#0E6B66"
              strokeWidth="3"
            />
            <path
              d="M10.5 30h55l-5.6 45.5a3 3 0 0 1-3 2.5H19.1a3 3 0 0 1-3-2.5z"
              fill="#7FD6C9"
              opacity=".55"
            />
            <circle cx="30" cy="50" r="3" fill="#FFFFFF" />
            <circle cx="44" cy="62" r="2.2" fill="#FFFFFF" />
            <circle cx="48" cy="44" r="1.8" fill="#FFFFFF" />
          </svg>
        </div>
        <span className="pn-eyebrow">
          Round {panel.round + 1} of {panel.serving.length} done
        </span>
        <h1>Rinse your mouth with water</h1>
        <p>
          Take a sip, swirl and swallow or spit. Wait a few seconds so the last
          sample doesn’t affect the next one.
        </p>
        {nextCode && (
          <div className="pn-nextup">
            Next up: <strong>{nextCode}</strong>
          </div>
        )}
      </div>
      <div className="pn-bottom">
        <button
          type="button"
          className="btn btn-primary pn-wide"
          onClick={onDone}
        >
          I’ve rinsed, next sample →
        </button>
      </div>
    </Shell>
  );
}

/* ───────────── the end ───────────── */

const GRAIN_COLORS = ["#7FD6C9", "#F4F1EC", "#0E6B66", "#E8B86A"];
const GRAINS = Array.from({ length: 16 }, (_, i) => {
  const ang = (i / 16) * Math.PI * 2;
  const dist = 120 + (i % 3) * 26;
  return {
    background: GRAIN_COLORS[i % GRAIN_COLORS.length],
    "--dx": `${Math.round(Math.cos(ang) * dist)}px`,
    "--dy": `${Math.round(Math.sin(ang) * dist * 0.8)}px`,
    animationDelay: `${500 + i * 18}ms`,
  } as CSSProperties;
});

function ThankYou({
  panel,
  onRetry,
  onNext,
}: {
  panel: PanelState;
  onRetry: () => void;
  onNext: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const waiting = panel.queue.length;
  const synced = waiting === 0 && panel.finishedSynced;
  return (
    <Shell flush>
      <section className="pn-hero">
        <span className="pn-hero-disc" aria-hidden="true" />
        {GRAINS.map((g, i) => (
          <span key={i} className="pn-grain" style={g} aria-hidden="true" />
        ))}
        <div className="pn-jump">
          {!imgFailed && (
            <img
              src="/ire/ire-jump.webp"
              width={388}
              height={760}
              alt="Ire, SensoryLab's food scientist, jumping for joy with a tasting cup in her hand"
              onError={() => setImgFailed(true)}
            />
          )}
        </div>
      </section>
      <div className="pn-thanks">
        <div className="pn-center">
          <h1>Thank you!</h1>
          <p className="pn-muted pn-lead">
            {panel.study.family === "discriminative"
              ? "You finished the triangle test."
              : `You rated all ${panel.serving.length} samples.`}{" "}
            Your answers help make better food.
          </p>{" "}
        </div>

        <div
          className={synced ? "pn-sync-card" : "pn-sync-card is-waiting"}
          role="status"
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z" />
            {synced && <path d="m9.5 13 2 2 3.5-3.5" />}
          </svg>
          <div>
            {panel.closed ? (
              <>
                <strong>
                  The study closed before your last answers arrived
                </strong>
                <span>Please show this screen to the researcher.</span>
              </>
            ) : synced ? (
              <>
                <strong>All {panel.sent} answers uploaded</strong>
                <span>You can close this page now.</span>
              </>
            ) : (
              <>
                <strong>
                  {waiting} answer{waiting === 1 ? "" : "s"} waiting for the
                  network
                </strong>
                <span>
                  They’re safe on this phone and will upload by themselves.
                  Please keep this page open.
                </span>
              </>
            )}
          </div>
        </div>
        {!synced && !panel.closed && (
          <button
            type="button"
            className="btn btn-ghost pn-wide"
            onClick={onRetry}
          >
            Try uploading now
          </button>
        )}

        <p className="pn-muted pn-center">
          Please hand your tray back to the researcher.
        </p>
        {synced && (
          <button type="button" className="pn-back" onClick={onNext}>
            Next panelist on this phone →
          </button>
        )}
      </div>
    </Shell>
  );
}
