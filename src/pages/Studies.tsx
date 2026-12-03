import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import ConfirmDialog from "../components/ConfirmDialog";
import { supabase } from "../lib/supabase";
import AppShell from "../components/AppShell";
import "./Studies.css";

type Study = {
  id: string;
  title: string;
  family: "affective" | "discriminative" | "descriptive";
  method: string;
  status: "draft" | "live" | "closed";
  created_at: string;
};

const FAMILY_LABEL: Record<Study["family"], string> = {
  affective: "Consumer",
  discriminative: "Difference",
  descriptive: "Descriptive (QDA)",
};

const TEMPLATES = [
  {
    id: "affective",
    family: "Consumer",
    name: "9-point hedonic",
    blurb: "Liking of appearance, taste, texture and overall",
  },
  {
    id: "discriminative",
    family: "Difference",
    name: "Triangle test",
    blurb: "Can panelists tell two recipes apart?",
  },
  {
    id: "descriptive",
    family: "Descriptive",
    name: "QDA profile",
    blurb: "Trained panel scores attribute intensity",
  },
];

const STATUS_LABEL: Record<Study["status"], string> = {
  draft: "Draft",
  live: "Live",
  closed: "Closed",
};

/** The page a study opens on: setup while drafting, the dashboard while live, results once closed. */
function studyHome(s: Study) {
  return `/studies/${s.id}/${s.status === "draft" ? "edit" : s.status === "closed" ? "results" : "dashboard"}`;
}

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const ACTION_ICONS: Record<string, ReactNode> = {
  setup: (
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />
  ),
  codes: <path d="M9 4 7 20M17 4l-2 16M4 9h16M3 15h16" />,
  qr: (
    <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18h2v2M18 18h2v2h-2" />
  ),
  results: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  template: (
    <path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 8h8M8 12h8M8 16h5" />
  ),
  trash: (
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
  ),
};

type Action = { to: string; label: string; icon: string };

/** Everything you can do with a study, in the order a researcher needs it. */
function actions(s: Study): Action[] {
  const list: Action[] = [
    {
      to: `/studies/${s.id}/edit`,
      label: s.status === "draft" ? "Edit study" : "Study setup",
      icon: "setup",
    },
    {
      to: `/studies/${s.id}/codes`,
      label: "Codes & serving order",
      icon: "codes",
    },
    {
      to: `/studies/${s.id}/live`,
      label: s.status === "draft" ? "Go live" : "QR code",
      icon: "qr",
    },
  ];
  if (s.status !== "draft")
    list.push({
      to: `/studies/${s.id}/results`,
      label: "Results",
      icon: "results",
    });
  return list;
}
const MENU_WIDTH = 236;

/** A ⋯ button that opens a study's actions in a small menu. */
type MenuProps = {
  study: Study;
  onSaveTemplate: (s: Study) => void;
  onDelete: (s: Study) => void;
};
function StudyMenu({ study, onSaveTemplate, onDelete }: MenuProps) {
  const items = actions(study);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    host: Element;
  } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  // set when the menu was opened from the keyboard, so focus only moves into it then
  const fromKeyboard = useRef(false);

  function open() {
    const r = button.current!.getBoundingClientRect();
    const height = (items.length + 2) * 46 + 13 + 12;
    const fitsBelow = window.innerHeight - r.bottom > height + 16;
    setPos({
      top: fitsBelow ? r.bottom + 6 : r.top - 6 - height,
      left: Math.max(
        12,
        Math.min(r.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 12),
      ),
      host: button.current!.closest(".shell") ?? document.body,
    });
  }

  // while open: close on a tap outside, Escape, a real scroll or turning the phone.
  // Phones nudge the page by a few pixels when their own toolbars slide in and out;
  // those small shifts must not close the menu before the tap on an item lands.
  useEffect(() => {
    if (!pos) return;
    if (fromKeyboard.current)
      menu.current
        ?.querySelector<HTMLElement>('[role="menuitem"]')
        ?.focus({ preventScroll: true });
    const startY = window.scrollY;
    const startW = window.innerWidth;
    const shut = () => setPos(null);
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !button.current?.contains(t)) shut();
    };
    const onScroll = () => {
      if (Math.abs(window.scrollY - startY) > 40) shut();
    };
    const onResize = () => {
      if (window.innerWidth !== startW) shut();
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [pos]);

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const links = [
      ...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ??
        []),
    ];
    const i = links.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      setPos(null);
      button.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      links[(i + 1) % links.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      links[(i - 1 + links.length) % links.length]?.focus();
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="st-more"
        aria-label={`Actions for ${study.title}`}
        aria-haspopup="menu"
        aria-expanded={pos !== null}
        aria-controls={pos ? id : undefined}
        onClick={(e) => {
          fromKeyboard.current = e.detail === 0; // 0 = Enter or Space, not a tap or click
          if (pos) setPos(null);
          else open();
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle cx="5" cy="12" r="1.9" />
          <circle cx="12" cy="12" r="1.9" />
          <circle cx="19" cy="12" r="1.9" />
        </svg>
      </button>
      {/* the menu is drawn at page level (inside .shell, so dark mode still applies),
          never inside the card, so no card can sit on top of it and catch the tap */}
      {pos &&
        createPortal(
          <div
            ref={menu}
            id={id}
            role="menu"
            aria-label={`Actions for ${study.title}`}
            className="st-menu"
            style={{ top: pos.top, left: pos.left, width: MENU_WIDTH }}
            onKeyDown={onMenuKey}
          >
            {/* 1. the page links, one per line */}
            {items.map((a) => (
              <Link
                key={a.label}
                to={a.to}
                role="menuitem"
                className="st-menu-item"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {ACTION_ICONS[a.icon]}
                </svg>
                {a.label}
              </Link>
            ))}

            {/* 2. then, once, a line and the two extra actions */}
            <div className="st-menu-sep" role="separator" />
            <button
              type="button"
              role="menuitem"
              className="st-menu-item"
              onClick={() => {
                setPos(null);
                onSaveTemplate(study);
              }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {ACTION_ICONS.template}
              </svg>
              Save as template
            </button>
            <button
              type="button"
              role="menuitem"
              className="st-menu-item st-menu-danger"
              onClick={() => {
                setPos(null);
                onDelete(study);
              }}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {ACTION_ICONS.trash}
              </svg>
              {study.status === "draft" ? "Discard draft" : "Delete study"}
            </button>
          </div>,
          pos.host,
        )}
    </>
  );
}

export default function Studies() {
  const [firstName, setFirstName] = useState("");
  const [studies, setStudies] = useState<Study[] | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{
    text: string;
    link?: { to: string; label: string };
  } | null>(null);
  const [toDelete, setToDelete] = useState<Study | null>(null);
  const [answers, setAnswers] = useState<number | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [toTemplate, setToTemplate] = useState<Study | null>(null);
  const [templateName, setTemplateName] = useState("");

  async function askDelete(s: Study) {
    setToDelete(s);
    setTyped("");
    setDialogError("");
    setAnswers(null);
    const { count } = await supabase
      .from("panel_sessions")
      .select("id", { count: "exact", head: true })
      .eq("study_id", s.id);
    setAnswers(count ?? 0);
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    setDialogError("");
    const { error: err } = await supabase
      .from("studies")
      .delete()
      .eq("id", toDelete.id);
    setBusy(false);
    if (err)
      return setDialogError(
        "Couldn’t delete it. Check your connection and try again.",
      );
    setStudies((list) => (list ?? []).filter((x) => x.id !== toDelete.id));
    setDone({
      text: `“${toDelete.title}” was ${toDelete.status === "draft" ? "discarded" : "deleted"}.`,
    });
    setToDelete(null);
  }

  function askTemplate(s: Study) {
    setToTemplate(s);
    setTemplateName(s.title);
    setDialogError("");
  }

  async function confirmTemplate() {
    if (!toTemplate) return;
    const name = templateName.trim();
    if (!name) return setDialogError("Give the template a name.");
    setBusy(true);
    setDialogError("");
    const [st, at, sm] = await Promise.all([
      supabase
        .from("studies")
        .select(
          "family, method, serving_mode, rinse_between, target_panel, replicates, consent_text, ask_age, ask_sex",
        )
        .eq("id", toTemplate.id)
        .single(),
      supabase
        .from("attributes")
        .select("label, prompt, scale")
        .eq("study_id", toTemplate.id)
        .order("position"),
      supabase
        .from("samples")
        .select("id", { count: "exact", head: true })
        .eq("study_id", toTemplate.id),
    ]);
    if (st.error || at.error) {
      setBusy(false);
      return setDialogError(
        "Couldn’t read this study. Check your connection and try again.",
      );
    }
    const { family, method, ...settings } = st.data;
    const { error: err } = await supabase.from("templates").insert({
      name,
      family,
      method,
      settings,
      attributes: at.data,
      sample_count: sm.count ?? 0,
    });
    setBusy(false);
    if (err) {
      return setDialogError(
        /relation|templates/i.test(err.message)
          ? "Templates aren’t switched on yet. Run the 03_account.sql update in Supabase."
          : "Couldn’t save the template. Try again.",
      );
    }
    setDone({
      text: `Saved “${name}” as a template.`,
      link: { to: "/templates", label: "See your templates" },
    });
    setToTemplate(null);
  }

  useEffect(() => {
    async function load() {
      const [profile, list] = await Promise.all([
        supabase.from("researchers").select("full_name").maybeSingle(),
        supabase
          .from("studies")
          .select("id, title, family, method, status, created_at")
          .order("created_at", { ascending: false }),
      ]);
      if (list.error) {
        setError("Couldn’t load your studies. Refresh the page to try again.");
        setStudies([]);
        return;
      }
      setFirstName((profile.data?.full_name ?? "").split(" ")[0]);
      setStudies(list.data as Study[]);
    }
    load();
  }, []);

  const greeting = firstName ? `Welcome, ${firstName}.` : "Welcome.";

  return (
    <AppShell>
      <header className="st-header">
        <div>
          <h1>My studies</h1>
          <p>
            {studies && studies.length === 0
              ? `${greeting} Your lab is ready.`
              : studies
                ? `${greeting} You have ${studies.length} ${studies.length === 1 ? "study" : "studies"}.`
                : greeting}
          </p>
        </div>
        <Link to="/studies/new" className="btn btn-primary st-new">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#7FD6C9"
            strokeWidth="2.6"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          New study
        </Link>
      </header>

      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {done && (
        <p className="notice notice-ok st-done" role="status">
          {done.text}{" "}
          {done.link && <Link to={done.link.to}>{done.link.label}</Link>}
          <button
            type="button"
            className="st-done-x"
            onClick={() => setDone(null)}
            aria-label="Dismiss"
          >
            ×
          </button>
        </p>
      )}

      {studies === null && <p className="st-loading">Loading your studies…</p>}

      {studies !== null && studies.length === 0 && !error && (
        <section className="st-empty" aria-labelledby="empty-title">
          <span className="st-empty-blob" aria-hidden="true" />
          <div className="st-empty-ire">
            <img
              src="/ire/ire-point.webp"
              width={443}
              height={940}
              alt="Ire, SensoryLab's food scientist, holding a clipboard and pointing towards the button to create your first study"
            />
          </div>
          <div className="st-empty-copy">
            <span className="st-pill">No studies yet</span>
            <h2 id="empty-title">Let’s run your first panel.</h2>
            <p>
              Pick a test, add your samples, and SensoryLab makes the codes,
              serving order and QR code for you. Most people finish setup in
              about ten minutes.
            </p>
            <div className="st-actions">
              <Link to="/studies/new" className="btn btn-primary st-cta">
                Create your first study
                <svg
                  className="st-nudge"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#7FD6C9"
                  strokeWidth="2.4"
                  aria-hidden="true"
                >
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
            </div>
            <div className="st-templates">
              {TEMPLATES.map((t) => (
                <Link
                  key={t.name}
                  to={`/studies/new?family=${t.id}`}
                  className="st-template"
                >
                  <span className="st-template-family">{t.family}</span>
                  <span className="st-template-name">{t.name}</span>
                  <span className="st-template-blurb">{t.blurb}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {studies !== null && studies.length > 0 && (
        <>
          {/* computers: a table */}
          <div className="st-table-wrap">
            <table className="st-table">
              <thead>
                <tr>
                  <th scope="col">Study</th>
                  <th scope="col">Type</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {studies.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link to={studyHome(s)} className="st-title">
                        {s.title}
                      </Link>
                      <span className="st-method">{s.method}</span>
                    </td>
                    <td>{FAMILY_LABEL[s.family]}</td>
                    <td>
                      <span className={`st-status st-status-${s.status}`}>
                        {STATUS_LABEL[s.status]}
                      </span>
                    </td>
                    <td>{shortDate(s.created_at)}</td>
                    <td className="st-row-actions">
                      <StudyMenu
                        study={s}
                        onSaveTemplate={askTemplate}
                        onDelete={askDelete}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* phones and tablets: cards you can tap anywhere */}
          <ul className="st-cards">
            {studies.map((s) => (
              <li key={s.id} className="st-card">
                <div className="st-card-top">
                  <span className={`st-status st-status-${s.status}`}>
                    {STATUS_LABEL[s.status]}
                  </span>
                  <span className="st-card-date">
                    {shortDate(s.created_at)}
                  </span>
                  <StudyMenu
                    study={s}
                    onSaveTemplate={askTemplate}
                    onDelete={askDelete}
                  />
                </div>
                <Link to={studyHome(s)} className="st-card-title">
                  {s.title}
                </Link>
                <p className="st-card-meta">
                  {FAMILY_LABEL[s.family]} · {s.method}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title={
          toDelete?.status === "draft"
            ? "Discard this draft?"
            : `Delete “${toDelete?.title ?? ""}”?`
        }
        confirmLabel={
          toDelete?.status === "draft" ? "Discard draft" : "Delete study"
        }
        danger
        busy={busy || answers === null}
        confirmDisabled={
          (answers ?? 0) > 0 && typed.trim().toUpperCase() !== "DELETE"
        }
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      >
        {answers === null ? (
          <p>Checking this study…</p>
        ) : answers === 0 ? (
          <p>
            <strong>{toDelete?.title}</strong>, its samples and questions will
            be removed. No panelist has answered yet, so no results are lost.
          </p>
        ) : (
          <>
            <p>
              This deletes <strong>{toDelete?.title}</strong>, its codes and the
              answers from{" "}
              <strong>
                {answers} panelist{answers === 1 ? "" : "s"}
              </strong>
              .
              {toDelete?.status === "live"
                ? " The QR code stops working straight away."
                : ""}{" "}
              Download the results first if you need them. This can’t be undone.
            </p>
            <div className="field">
              <label htmlFor="type-delete">Type DELETE to confirm</label>
              <input
                id="type-delete"
                autoComplete="off"
                autoCapitalize="characters"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </div>
          </>
        )}
        {dialogError && (
          <p className="notice notice-error" role="alert">
            {dialogError}
          </p>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={toTemplate !== null}
        title="Save as a template"
        confirmLabel="Save template"
        busy={busy}
        confirmDisabled={!templateName.trim()}
        onConfirm={confirmTemplate}
        onCancel={() => setToTemplate(null)}
      >
        <p>
          Keeps this study’s questions, scale, serving order, panel size and
          allergen note, so your next study can start from them. Samples aren’t
          copied.
        </p>
        <div className="field">
          <label htmlFor="template-name">Template name</label>
          <input
            id="template-name"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
          />
        </div>
        {dialogError && (
          <p className="notice notice-error" role="alert">
            {dialogError}
          </p>
        )}
      </ConfirmDialog>
    </AppShell>
  );
}
