import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AppShell from "../components/AppShell";
import ConfirmDialog from "../components/ConfirmDialog";
import { supabase } from "../lib/supabase";
import type { Family } from "../lib/study";
import "./Account.css";

type Saved = {
  id: string;
  name: string;
  family: Family;
  method: string;
  attributes: { label: string }[];
  sample_count: number;
  settings: { target_panel?: number };
  created_at: string;
};

const FAMILY_NAME: Record<Family, string> = {
  affective: "Consumer",
  discriminative: "Difference",
  descriptive: "Descriptive (QDA)",
};

/** The standard methods every researcher starts with. */
const STANDARD: {
  family: Family;
  method: string;
  title: string;
  blurb: string;
  questions: string[];
  panel: string;
}[] = [
  {
    family: "affective",
    method: "9-point hedonic",
    title: "9-point hedonic",
    blurb:
      "The classic consumer acceptance test. Untrained panelists say how much they like each sample.",
    questions: [
      "Appearance",
      "Colour",
      "Aroma",
      "Taste",
      "Texture",
      "Overall acceptability",
    ],
    panel: "60+ consumers",
  },
  {
    family: "affective",
    method: "7-point hedonic",
    title: "7-point hedonic",
    blurb:
      "Fewer steps, quicker to answer. Good when panelists rate many samples.",
    questions: [
      "Appearance",
      "Colour",
      "Aroma",
      "Taste",
      "Texture",
      "Overall acceptability",
    ],
    panel: "60+ consumers",
  },
  {
    family: "affective",
    method: "5-point hedonic",
    title: "5-point hedonic",
    blurb:
      "The shortest scale. Easiest for children, first-time panelists and quick screening.",
    questions: [
      "Appearance",
      "Colour",
      "Aroma",
      "Taste",
      "Texture",
      "Overall acceptability",
    ],
    panel: "60+ consumers",
  },
  {
    family: "discriminative",
    method: "Triangle",
    title: "Triangle test",
    blurb:
      "Can people tell two recipes apart? Three cups, pick the odd one. ISO 4120.",
    questions: ["Which cup is different?", "Comment"],
    panel: "36+ panelists",
  },
  {
    family: "descriptive",
    method: "QDA",
    title: "QDA profile",
    blurb:
      "A trained panel scores how strong each attribute is on a 15 cm line scale.",
    questions: ["Crispness", "Hardness", "Sweetness"],
    panel: "8–12 trained panelists · 3 replicates",
  },
];

function Chips({ items, max = 4 }: { items: string[]; max?: number }) {
  const shown = items.slice(0, max);
  return (
    <ul className="ac-chips" aria-label="Questions">
      {shown.map((q) => (
        <li key={q}>{q}</li>
      ))}
      {items.length > max && <li>+{items.length - max} more</li>}
    </ul>
  );
}

export default function Templates() {
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<Saved | null>(null);
  const [newName, setNewName] = useState("");
  const [deleting, setDeleting] = useState<Saved | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");

  // a tap anywhere else, or Escape, closes the small ⋯ menu
  useEffect(() => {
    if (!menuFor) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (
        e.type === "pointerdown" &&
        (e.target as Element).closest(".ac-menu, .ac-icon-btn")
      )
        return;
      setMenuFor(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuFor]);

  async function rename() {
    if (!renaming) return;
    const name = newName.trim();
    if (!name) return setDialogError("Give the template a name.");
    setBusy(true);
    const { error } = await supabase
      .from("templates")
      .update({ name })
      .eq("id", renaming.id);
    setBusy(false);
    if (error)
      return setDialogError(
        "Couldn’t rename it. Check your connection and try again.",
      );
    setSaved((list) =>
      (list ?? []).map((t) => (t.id === renaming.id ? { ...t, name } : t)),
    );
    setRenaming(null);
  }

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    const { error } = await supabase
      .from("templates")
      .delete()
      .eq("id", deleting.id);
    setBusy(false);
    if (error)
      return setDialogError(
        "Couldn’t delete it. Check your connection and try again.",
      );
    setSaved((list) => (list ?? []).filter((t) => t.id !== deleting.id));
    setDeleting(null);
  }

  useEffect(() => {
    let alive = true;
    supabase
      .from("templates")
      .select(
        "id, name, family, method, attributes, sample_count, settings, created_at",
      )
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        // before 03_account.sql has been run there is no templates table: show none
        if (alive) setSaved(error ? [] : (data as Saved[]));
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <AppShell>
      <header className="ac-header">
        <div>
          <h1>Templates</h1>
          <p>
            Start a new study from a standard method or one of your own. Only
            the questions and settings are copied: you add the samples each
            time.
          </p>
        </div>
      </header>

      <div className="ac-stack">
        <h2 className="ac-section-title">Standard methods</h2>
        <div className="ac-templates">
          {STANDARD.map((t) => (
            <article key={t.title} className="ac-template">
              <span className={`ac-family ac-family-${t.family}`}>
                {FAMILY_NAME[t.family]}
              </span>
              <h3>{t.title}</h3>
              <p>{t.blurb}</p>
              <Chips items={t.questions} />
              <div className="ac-meta">
                <span>{t.questions.length} questions</span>
                <span>{t.panel}</span>
              </div>
              <div className="ac-template-actions">
                <Link
                  to={`/studies/new?family=${t.family}&method=${encodeURIComponent(t.method)}`}
                  className="btn btn-primary"
                >
                  Use this template
                </Link>
              </div>
            </article>
          ))}
        </div>

        <h2 className="ac-section-title">My templates</h2>
        <div className="ac-templates">
          {saved === null ? (
            <p className="ac-muted">Loading your templates…</p>
          ) : (
            saved.map((t) => (
              <article
                key={t.id}
                className={
                  menuFor === t.id ? "ac-template is-open" : "ac-template"
                }
              >
                <span className={`ac-family ac-family-${t.family}`}>
                  {FAMILY_NAME[t.family]} · {t.method}
                </span>
                <h3>{t.name}</h3>
                <Chips items={t.attributes.map((a) => a.label)} />
                <div className="ac-meta">
                  <span>{t.attributes.length} questions</span>
                  {t.settings.target_panel ? (
                    <span>{t.settings.target_panel} panelists</span>
                  ) : null}
                  {t.sample_count ? (
                    <span>
                      Saved from a study with {t.sample_count} samples
                    </span>
                  ) : null}
                </div>
                <div className="ac-template-actions">
                  <Link
                    to={`/studies/new?template=${t.id}`}
                    className="btn btn-primary"
                  >
                    Use this template
                  </Link>
                  <div className="ac-menu-wrap">
                    <button
                      type="button"
                      className="ac-icon-btn"
                      aria-label={`More actions for ${t.name}`}
                      aria-haspopup="menu"
                      aria-expanded={menuFor === t.id}
                      onClick={() => setMenuFor(menuFor === t.id ? null : t.id)}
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
                    {menuFor === t.id && (
                      <div
                        className="ac-menu"
                        role="menu"
                        aria-label={`Actions for ${t.name}`}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          autoFocus
                          onClick={() => {
                            setMenuFor(null);
                            setDialogError("");
                            setNewName(t.name);
                            setRenaming(t);
                          }}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="ac-menu-danger"
                          onClick={() => {
                            setMenuFor(null);
                            setDialogError("");
                            setDeleting(t);
                          }}
                        >
                          Delete template
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))
          )}
          <div className="ac-tip">
            <strong>Save your own</strong>
            <p>
              On My studies, open a study’s ⋯ menu and choose{" "}
              <b>Save as template</b>. Its questions, scale, serving order,
              panel size and allergen note are kept for next time.
            </p>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={renaming !== null}
        title="Rename template"
        confirmLabel="Save name"
        busy={busy}
        confirmDisabled={!newName.trim()}
        onConfirm={rename}
        onCancel={() => setRenaming(null)}
      >
        <div className="field">
          <label htmlFor="tpl-name">Template name</label>
          <input
            id="tpl-name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        </div>
        {dialogError && (
          <p className="notice notice-error" role="alert">
            {dialogError}
          </p>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete “${deleting?.name ?? ""}”?`}
        confirmLabel="Delete template"
        danger
        busy={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      >
        <p>
          Only the template goes. Studies you already made from it stay as they
          are.
        </p>
        {dialogError && (
          <p className="notice notice-error" role="alert">
            {dialogError}
          </p>
        )}
      </ConfirmDialog>
    </AppShell>
  );
}
