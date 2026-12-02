import { useEffect, useRef, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { supabase } from "../lib/supabase";
import AppShell from "../components/AppShell";
import PhonePreview from "../components/PhonePreview";
import {
  FAMILIES,
  autoPrompt,
  blankAttribute,
  defaultsFor,
  hedonicPoints,
  newKey,
  scaleLabel,
  type DraftAttribute,
  type DraftSample,
  type Family,
  type Scale,
  type ServingMode,
  type Status,
} from "../lib/study";
import "./Builder.css";

type Errors = Record<string, string>;

const emptySample = (): DraftSample => ({
  key: newKey(),
  name: "",
  description: "",
});

const BALANCED_BLURB: Record<Family, string> = {
  affective:
    "Williams Latin square. Each panelist gets a different order, which cancels out first-sample and carry-over effects.",
  discriminative:
    "Rotates through all six triangle orders (AAB, ABA, BAA, ABB, BAB, BBA).",
  descriptive: "Williams Latin square, re-shuffled for each replicate session.",
};

export default function Builder() {
  const { id: routeId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const startFamily = (FAMILIES.find((f) => f.id === params.get("family"))
    ?.id ?? "affective") as Family;
  const familyMethods = FAMILIES.find((f) => f.id === startFamily)!.methods;
  const askedMethod = params.get("method");
  const startMethod =
    askedMethod && familyMethods.includes(askedMethod)
      ? askedMethod
      : familyMethods[0];
  const startDefaults = defaultsFor(startFamily, startMethod);
  const templateId = params.get("template");

  const [loading, setLoading] = useState(Boolean(routeId));
  const [loadError, setLoadError] = useState("");
  const [studyId, setStudyId] = useState<string | undefined>(routeId);
  const [status, setStatus] = useState<Status>("draft");

  const [title, setTitle] = useState("");
  const [family, setFamily] = useState<Family>(startFamily);
  const [method, setMethod] = useState(startMethod);
  const [samples, setSamples] = useState<DraftSample[]>([
    emptySample(),
    emptySample(),
  ]);
  const [attributes, setAttributes] = useState<DraftAttribute[]>(
    startDefaults.attributes,
  );
  const [target, setTarget] = useState(String(startDefaults.target));
  const [replicates, setReplicates] = useState(
    String(startDefaults.replicates),
  );
  const [servingMode, setServingMode] = useState<ServingMode>("same");
  const [rinse, setRinse] = useState(true);
  const [consent, setConsent] = useState("");
  const [askAge, setAskAge] = useState(true);
  const [askSex, setAskSex] = useState(true);

  const [previewKey, setPreviewKey] = useState<string | undefined>(undefined);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedAt, setSavedAt] = useState("");
  const [startedFrom, setStartedFrom] = useState("");

  const loadedId = useRef<string | undefined>(undefined);
  const locked = status !== "draft";
  const isTriangle = family === "discriminative";

  // ── a new study: start from the researcher's defaults (Settings), or from a template ──
  useEffect(() => {
    if (routeId) return;
    let alive = true;
    Promise.all([
      supabase.from("researchers").select("defaults").maybeSingle(),
      templateId
        ? supabase
            .from("templates")
            .select("name, family, method, settings, attributes, sample_count")
            .eq("id", templateId)
            .maybeSingle()
        : Promise.resolve(null),
    ]).then(([prof, tpl]) => {
      if (!alive) return;
      const d = (prof.data?.defaults ?? {}) as Partial<{
        hedonic: string;
        target_panel: number;
        serving_mode: ServingMode;
        rinse_between: boolean;
        ask_age: boolean;
        ask_sex: boolean;
        consent_text: string;
      }>;
      if (typeof d.serving_mode === "string") setServingMode(d.serving_mode);
      if (typeof d.rinse_between === "boolean") setRinse(d.rinse_between);
      if (typeof d.ask_age === "boolean") setAskAge(d.ask_age);
      if (typeof d.ask_sex === "boolean") setAskSex(d.ask_sex);
      if (d.consent_text) setConsent(d.consent_text);
      if (
        startFamily === "affective" &&
        !askedMethod &&
        d.hedonic &&
        FAMILIES[0].methods.includes(d.hedonic)
      ) {
        const points = hedonicPoints(d.hedonic);
        setMethod(d.hedonic);
        setAttributes((list) =>
          list.map((a) =>
            a.scale.type === "hedonic"
              ? { ...a, scale: { type: "hedonic", points } }
              : a,
          ),
        );
      }
      if (startFamily === "affective" && d.target_panel)
        setTarget(String(d.target_panel));

      const t = tpl?.data as null | {
        name: string;
        family: Family;
        method: string;
        settings: Record<string, unknown>;
        attributes: { label: string; prompt: string; scale: Scale }[];
        sample_count: number;
      };
      if (!t) return;
      const st = t.settings;
      setFamily(t.family);
      setMethod(t.method);
      setAttributes(
        t.attributes.map((a) => ({
          key: newKey(),
          label: a.label,
          prompt: a.prompt ?? autoPrompt(a.label, a.scale),
          scale: a.scale,
        })),
      );
      if (typeof st.target_panel === "number")
        setTarget(String(st.target_panel));
      if (typeof st.replicates === "number")
        setReplicates(String(st.replicates));
      if (st.serving_mode === "balanced" || st.serving_mode === "same")
        setServingMode(st.serving_mode);
      if (typeof st.rinse_between === "boolean") setRinse(st.rinse_between);
      if (typeof st.ask_age === "boolean") setAskAge(st.ask_age);
      if (typeof st.ask_sex === "boolean") setAskSex(st.ask_sex);
      if (typeof st.consent_text === "string" && st.consent_text)
        setConsent(st.consent_text);
      const count =
        t.family === "discriminative"
          ? 2
          : Math.min(12, Math.max(2, t.sample_count || 2));
      setSamples(Array.from({ length: count }, emptySample));
      setStartedFrom(t.name);
    });
    return () => {
      alive = false;
    };
    // runs once when a new study opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeId, templateId]);

  // ── load an existing study ──
  useEffect(() => {
    // skip when we've just saved a new study and the address changed to its edit page
    if (!routeId || loadedId.current === routeId) return;
    loadStudy(routeId);
  }, [routeId]);

  async function loadStudy(id: string, quiet = false) {
    if (!quiet) setLoading(true);
    const [st, sm, at] = await Promise.all([
      supabase.from("studies").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("samples")
        .select("id, name, description, code")
        .eq("study_id", id)
        .order("position"),
      supabase
        .from("attributes")
        .select("id, label, prompt, scale")
        .eq("study_id", id)
        .order("position"),
    ]);
    setLoading(false);
    if (st.error || !st.data)
      return setLoadError(
        "We couldn’t find this study. It may have been deleted.",
      );
    const s = st.data;
    loadedId.current = s.id;
    setStudyId(s.id);
    setStatus(s.status);
    setTitle(s.title);
    setFamily(s.family);
    setMethod(s.method);
    setTarget(String(s.target_panel));
    setReplicates(String(s.replicates));
    setServingMode(s.serving_mode);
    setRinse(s.rinse_between);
    setConsent(s.consent_text);
    setAskAge(s.ask_age);
    setAskSex(s.ask_sex);
    setSamples(
      (sm.data ?? []).map((r) => ({
        key: r.id,
        id: r.id,
        name: r.name,
        description: r.description,
        code: r.code,
      })),
    );
    setAttributes(
      (at.data ?? []).map((r) => ({
        key: r.id,
        id: r.id,
        label: r.label,
        prompt: r.prompt,
        scale: r.scale as Scale,
      })),
    );
  }

  // ── test type ──
  function pickFamily(next: Family) {
    if (next === family) return;
    const m = FAMILIES.find((f) => f.id === next)!.methods[0];
    const d = defaultsFor(next, m);
    setFamily(next);
    setMethod(m);
    setAttributes(d.attributes);
    setTarget(String(d.target));
    setReplicates(String(d.replicates));
    setPreviewKey(undefined);
    if (next === "discriminative") {
      // a triangle test compares exactly two samples
      setSamples((list) => [...list, emptySample(), emptySample()].slice(0, 2));
    }
    setErrors({});
  }

  function pickMethod(next: string) {
    setMethod(next);
    if (family === "affective") {
      const points = hedonicPoints(next);
      setAttributes((list) =>
        list.map((a) =>
          a.scale.type === "hedonic"
            ? { ...a, scale: { type: "hedonic", points } }
            : a,
        ),
      );
    }
  }

  // ── samples ──
  function updateSample(key: string, patch: Partial<DraftSample>) {
    setSamples((list) =>
      list.map((s) => (s.key === key ? { ...s, ...patch } : s)),
    );
    clearError(`sample-${key}`, "samples");
  }
  const removeSample = (key: string) =>
    setSamples((list) => list.filter((s) => s.key !== key));

  // ── attributes ──
  function updateAttribute(key: string, patch: Partial<DraftAttribute>) {
    setAttributes((list) =>
      list.map((a) => {
        if (a.key !== key) return a;
        const next = { ...a, ...patch };
        // keep the question in step with the name, unless they wrote their own
        if (
          patch.label !== undefined &&
          a.prompt === autoPrompt(a.label, a.scale)
        )
          next.prompt = autoPrompt(patch.label, a.scale);
        return next;
      }),
    );
    clearError(`attr-${key}`, "attributes");
  }
  function updateAnchors(key: string, side: "low" | "high", value: string) {
    setAttributes((list) =>
      list.map((a) =>
        a.key === key && a.scale.type === "line"
          ? { ...a, scale: { ...a.scale, [side]: value } }
          : a,
      ),
    );
  }
  function moveAttribute(index: number, dir: -1 | 1) {
    setAttributes((list) => {
      const next = [...list];
      const j = index + dir;
      if (j < 0 || j >= next.length) return list;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  }
  function addAttribute() {
    const a = blankAttribute(family, method);
    setAttributes((list) => [...list, a]);
    setPreviewKey(a.key);
  }
  const removeAttribute = (key: string) =>
    setAttributes((list) => list.filter((a) => a.key !== key));

  function clearError(...keys: string[]) {
    if (keys.some((k) => errors[k]))
      setErrors((e) =>
        Object.fromEntries(
          Object.entries(e).filter(([k]) => !keys.includes(k)),
        ),
      );
  }

  // ── checks before saving ──
  function validate(): Errors {
    const e: Errors = {};
    if (!title.trim()) e.title = "Give your study a name.";

    const named = samples.filter((s) => s.name.trim());
    if (isTriangle && samples.length !== 2)
      e.samples = "A triangle test compares exactly 2 samples.";
    else if (named.length < 2) e.samples = "Add at least 2 samples to compare.";
    const seen = new Set<string>();
    for (const s of samples) {
      const n = s.name.trim().toLowerCase();
      if (!n) e[`sample-${s.key}`] = "Name this sample, or remove it.";
      else if (seen.has(n))
        e[`sample-${s.key}`] = "Two samples have this name.";
      seen.add(n);
    }

    if (attributes.length === 0)
      e.attributes = "Add at least 1 attribute for panelists to score.";
    for (const a of attributes) {
      if (!a.label.trim())
        e[`attr-${a.key}`] = "Name this attribute, or remove it.";
      else if (
        a.scale.type === "line" &&
        (!a.scale.low.trim() || !a.scale.high.trim())
      )
        e[`attr-${a.key}`] =
          "Add both end anchors, e.g. “Not crisp” and “Very crisp”.";
    }

    const t = Number(target);
    if (!Number.isInteger(t) || t < 1)
      e.target = "Enter a whole number, 1 or more.";
    const r = Number(replicates);
    if (!Number.isInteger(r) || r < 1 || r > 10)
      e.replicates = "Enter a whole number from 1 to 10.";
    return e;
  }

  // ── save ──
  async function save() {
    setSaveError("");
    setSavedAt("");
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      const first = document.querySelector<HTMLElement>(
        '[aria-invalid="true"], .bd-section-error',
      );
      first?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (first instanceof HTMLInputElement)
        first.focus({ preventScroll: true });
      return;
    }

    setSaving(true);
    try {
      const row = {
        title: title.trim(),
        family,
        method,
        target_panel: Number(target),
        replicates: Number(replicates),
        serving_mode: servingMode,
        rinse_between: rinse,
        consent_text: consent.trim(),
        ask_age: askAge,
        ask_sex: askSex,
      };

      let id = studyId;
      if (!id) {
        const { data, error } = await supabase
          .from("studies")
          .insert(row)
          .select("id")
          .single();
        if (error) throw error;
        id = data.id as string;
      } else {
        const { error } = await supabase
          .from("studies")
          .update(row)
          .eq("id", id);
        if (error) throw error;
      }

      await syncRows("samples", id, samples, (s, i) => ({
        name: s.name.trim(),
        description: s.description.trim(),
        position: i,
      }));
      await syncRows("attributes", id, attributes, (a, i) => ({
        label: a.label.trim(),
        prompt: a.prompt.trim() || autoPrompt(a.label, a.scale),
        scale: a.scale,
        position: i,
      }));

      await loadStudy(id, true);
      setSavedAt(
        new Date().toLocaleTimeString("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
      if (!routeId) navigate(`/studies/${id}/edit`, { replace: true });
    } catch (err) {
      setSaveError(
        `Couldn’t save: ${(err as Error).message}. Check your connection and try again.`,
      );
    } finally {
      setSaving(false);
    }
  }

  /** Deletes rows the researcher removed, updates the ones they kept, and inserts new ones. */
  async function syncRows<T extends { id?: string }>(
    table: "samples" | "attributes",
    id: string,
    list: T[],
    toRow: (item: T, i: number) => Record<string, unknown>,
  ) {
    const keep = list.filter((x) => x.id).map((x) => x.id as string);
    let del = supabase.from(table).delete().eq("study_id", id);
    if (keep.length) del = del.not("id", "in", `(${keep.join(",")})`);
    const d = await del;
    if (d.error) throw d.error;

    const updates = list.flatMap((x, i) =>
      x.id ? [supabase.from(table).update(toRow(x, i)).eq("id", x.id)] : [],
    );
    for (const res of await Promise.all(updates))
      if (res.error) throw res.error;

    const inserts = list.flatMap((x, i) =>
      x.id ? [] : [{ ...toRow(x, i), study_id: id }],
    );
    if (inserts.length) {
      const ins = await supabase.from(table).insert(inserts);
      if (ins.error) throw ins.error;
    }
  }

  if (loading)
    return (
      <AppShell>
        <p className="bd-muted">Loading study…</p>
      </AppShell>
    );
  if (loadError) {
    return (
      <AppShell>
        <p className="notice notice-error" role="alert">
          {loadError}
        </p>
        <Link to="/studies" className="btn btn-ghost" style={{ marginTop: 16 }}>
          ← Back to My studies
        </Link>
      </AppShell>
    );
  }

  const previewAttr =
    attributes.find((a) => a.key === previewKey) ?? attributes[0];
  const fam = FAMILIES.find((f) => f.id === family)!;
  const allCoded = samples.length > 0 && samples.every((s) => s.code);

  return (
    <AppShell>
      <header className="bd-header">
        <div className="bd-header-left">
          <nav aria-label="Breadcrumb" className="bd-crumbs">
            <Link to="/studies">My studies</Link> /{" "}
            {studyId ? "Edit study" : "New study"}
          </nav>
          <label htmlFor="title" className="sr-only">
            Study name
          </label>
          <input
            id="title"
            className="bd-title"
            placeholder="Name your study, e.g. Sorghum–sweet potato extrudates"
            value={title}
            disabled={locked}
            onChange={(e) => {
              setTitle(e.target.value);
              clearError("title");
            }}
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={errors.title ? "title-error" : undefined}
          />
          {errors.title && (
            <p id="title-error" className="field-error">
              {errors.title}
            </p>
          )}
        </div>
        <div className="bd-header-actions">
          {savedAt && (
            <span className="bd-saved" role="status">
              Saved at {savedAt}
            </span>
          )}
          {studyId && allCoded && (
            <Link
              to={`/studies/${studyId}/${locked ? "live" : "codes"}`}
              className="btn btn-ghost"
            >
              {locked ? "QR code & status →" : "Codes & serving order →"}
            </Link>
          )}
          {!locked && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={save}
              disabled={saving}
            >
              {saving ? "Saving…" : studyId ? "Save changes" : "Save study"}
            </button>
          )}
        </div>
      </header>

      {locked && (
        <p className="notice notice-ok bd-locked" role="status">
          This study is {status}. Samples, questions and serving order are
          locked so every panelist gets the same test.
        </p>
      )}
      {saveError && (
        <p className="notice notice-error" role="alert">
          {saveError}
        </p>
      )}
      {startedFrom && !studyId && (
        <p className="notice notice-ok bd-locked" role="status">
          Started from your template “{startedFrom}”. Add your samples, check
          the questions, then save.
        </p>
      )}

      <div className="bd-layout">
        <fieldset className="bd-form" disabled={locked}>
          {/* 1 · test type */}
          <section className="bd-card">
            <h2>
              <span className="bd-step">1</span> Test type
            </h2>
            <div
              className="bd-families"
              role="radiogroup"
              aria-label="Test family"
            >
              {FAMILIES.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={family === f.id}
                  className="bd-choice"
                  onClick={() => pickFamily(f.id)}
                >
                  <span className="bd-choice-name">{f.name}</span>
                  <span className="bd-choice-blurb">{f.blurb}</span>
                </button>
              ))}
            </div>
            {fam.methods.length > 1 && (
              <div className="field bd-method">
                <label htmlFor="method">Method</label>
                <select
                  id="method"
                  value={method}
                  onChange={(e) => pickMethod(e.target.value)}
                >
                  {fam.methods.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </div>
            )}
            {studyId && !locked && (
              <p className="bd-hint">
                Changing the test type replaces the questions with that type’s
                defaults.
              </p>
            )}
          </section>

          {/* 2 · samples */}
          <section className="bd-card">
            <h2>
              <span className="bd-step">2</span> Samples
            </h2>
            <p className="bd-hint">
              Real names stay private. Panelists only ever see the 3-digit code
              {allCoded ? "" : ", which is made when you save"}.
            </p>
            {errors.samples && (
              <p className="field-error bd-section-error">{errors.samples}</p>
            )}
            <ol className="bd-list">
              {samples.map((s, i) => (
                <li key={s.key} className="bd-row">
                  <span
                    className={s.code ? "bd-code" : "bd-code is-empty"}
                    aria-label={s.code ? `Code ${s.code}` : "No code yet"}
                  >
                    {s.code ?? "•••"}
                  </span>
                  <div className="bd-row-fields">
                    <label className="sr-only" htmlFor={`sname-${s.key}`}>
                      Sample {i + 1} name
                    </label>
                    <input
                      id={`sname-${s.key}`}
                      className="bd-input"
                      placeholder={
                        isTriangle
                          ? i === 0
                            ? "Sample A, e.g. Current recipe"
                            : "Sample B, e.g. 30% less sugar"
                          : `Sample ${i + 1} name, e.g. MS70:YSP30`
                      }
                      value={s.name}
                      onChange={(e) =>
                        updateSample(s.key, { name: e.target.value })
                      }
                      aria-invalid={
                        errors[`sample-${s.key}`] ? true : undefined
                      }
                    />
                    <label className="sr-only" htmlFor={`sdesc-${s.key}`}>
                      Sample {i + 1} description
                    </label>
                    <input
                      id={`sdesc-${s.key}`}
                      className="bd-input bd-input-soft"
                      placeholder="Description (optional), e.g. 70% sorghum, 30% sweet potato"
                      value={s.description}
                      onChange={(e) =>
                        updateSample(s.key, { description: e.target.value })
                      }
                    />
                    {errors[`sample-${s.key}`] && (
                      <p className="field-error">{errors[`sample-${s.key}`]}</p>
                    )}
                  </div>
                  {!isTriangle && samples.length > 1 && (
                    <button
                      type="button"
                      className="bd-icon-btn"
                      onClick={() => removeSample(s.key)}
                      aria-label={`Remove ${s.name || `sample ${i + 1}`}`}
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                  )}
                </li>
              ))}
            </ol>
            {!isTriangle && samples.length < 12 && (
              <button
                type="button"
                className="bd-add"
                onClick={() => setSamples((l) => [...l, emptySample()])}
              >
                + Add sample
              </button>
            )}
          </section>

          {/* 3 · attributes */}
          <section className="bd-card">
            <h2>
              <span className="bd-step">3</span>{" "}
              {isTriangle ? "Questions" : "Attributes"}
            </h2>
            <p className="bd-hint">
              {isTriangle
                ? "A triangle test always asks which cup is different, then an optional comment."
                : "Panelists answer one attribute at a time, in this order. Tap one to preview it."}
            </p>
            {errors.attributes && (
              <p className="field-error bd-section-error">
                {errors.attributes}
              </p>
            )}
            <ol className="bd-list">
              {attributes.map((a, i) => (
                <li
                  key={a.key}
                  className={`bd-row bd-attr${previewAttr?.key === a.key ? " is-previewing" : ""}`}
                  onFocusCapture={() => setPreviewKey(a.key)}
                  onClick={() => setPreviewKey(a.key)}
                >
                  {!isTriangle && (
                    <div className="bd-move">
                      <button
                        type="button"
                        className="bd-icon-btn bd-icon-sm"
                        onClick={() => moveAttribute(i, -1)}
                        disabled={i === 0}
                        aria-label={`Move ${a.label || "attribute"} up`}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          aria-hidden="true"
                        >
                          <path d="m6 15 6-6 6 6" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        className="bd-icon-btn bd-icon-sm"
                        onClick={() => moveAttribute(i, 1)}
                        disabled={i === attributes.length - 1}
                        aria-label={`Move ${a.label || "attribute"} down`}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          aria-hidden="true"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                    </div>
                  )}
                  <div className="bd-row-fields">
                    <div className="bd-attr-top">
                      <label className="sr-only" htmlFor={`alabel-${a.key}`}>
                        Attribute {i + 1} name
                      </label>
                      <input
                        id={`alabel-${a.key}`}
                        className="bd-input bd-input-strong"
                        placeholder={
                          family === "descriptive"
                            ? "Attribute, e.g. Beany aroma"
                            : "Attribute, e.g. Taste"
                        }
                        value={a.label}
                        readOnly={isTriangle}
                        onChange={(e) =>
                          updateAttribute(a.key, { label: e.target.value })
                        }
                        aria-invalid={
                          errors[`attr-${a.key}`] ? true : undefined
                        }
                      />
                      <span className="bd-chip">{scaleLabel(a.scale)}</span>
                    </div>
                    <label className="sr-only" htmlFor={`aprompt-${a.key}`}>
                      Question panelists read
                    </label>
                    <input
                      id={`aprompt-${a.key}`}
                      className="bd-input bd-input-soft"
                      placeholder="Question panelists read"
                      value={a.prompt}
                      onChange={(e) =>
                        updateAttribute(a.key, { prompt: e.target.value })
                      }
                    />
                    {a.scale.type === "line" && (
                      <div className="bd-anchors">
                        <label>
                          <span>Low end</span>
                          <input
                            className="bd-input bd-input-soft"
                            value={a.scale.low}
                            onChange={(e) =>
                              updateAnchors(a.key, "low", e.target.value)
                            }
                          />
                        </label>
                        <label>
                          <span>High end</span>
                          <input
                            className="bd-input bd-input-soft"
                            value={a.scale.high}
                            onChange={(e) =>
                              updateAnchors(a.key, "high", e.target.value)
                            }
                          />
                        </label>
                      </div>
                    )}
                    {errors[`attr-${a.key}`] && (
                      <p className="field-error">{errors[`attr-${a.key}`]}</p>
                    )}
                  </div>
                  {!isTriangle && (
                    <button
                      type="button"
                      className="bd-icon-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeAttribute(a.key);
                      }}
                      aria-label={`Remove ${a.label || `attribute ${i + 1}`}`}
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                  )}
                </li>
              ))}
            </ol>
            {!isTriangle && (
              <button type="button" className="bd-add" onClick={addAttribute}>
                + Add attribute
              </button>
            )}
          </section>

          {/* 4 · panel and consent */}
          <section className="bd-card">
            <h2>
              <span className="bd-step">4</span> Panel &amp; consent
            </h2>
            <div className="bd-two">
              <div className="field">
                <label htmlFor="target">Target panelists</label>
                <input
                  id="target"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={target}
                  onChange={(e) => {
                    setTarget(e.target.value);
                    clearError("target");
                  }}
                  aria-invalid={errors.target ? true : undefined}
                  aria-describedby={errors.target ? "target-error" : undefined}
                />
                {errors.target && (
                  <p id="target-error" className="field-error">
                    {errors.target}
                  </p>
                )}
              </div>
              <div className="field">
                <label htmlFor="reps">Replicate sessions</label>
                <input
                  id="reps"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={10}
                  value={replicates}
                  onChange={(e) => {
                    setReplicates(e.target.value);
                    clearError("replicates");
                  }}
                  aria-invalid={errors.replicates ? true : undefined}
                  aria-describedby={
                    errors.replicates ? "reps-error" : undefined
                  }
                />
                {errors.replicates && (
                  <p id="reps-error" className="field-error">
                    {errors.replicates}
                  </p>
                )}
              </div>
            </div>

            <fieldset className="bd-subfield">
              <legend>Serving order</legend>
              <div
                className="bd-orders"
                role="radiogroup"
                aria-label="Serving order"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={servingMode === "same"}
                  className="bd-choice"
                  onClick={() => setServingMode("same")}
                >
                  <span className="bd-choice-name">
                    Same order for everyone{" "}
                    <span className="bd-default">Default</span>
                  </span>
                  <span className="bd-choice-blurb">
                    Every panelist tastes the samples in the same sequence, one
                    round at a time. Easiest to serve.
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={servingMode === "balanced"}
                  className="bd-choice"
                  onClick={() => setServingMode("balanced")}
                >
                  <span className="bd-choice-name">Balanced</span>
                  <span className="bd-choice-blurb">
                    {BALANCED_BLURB[family]}
                  </span>
                </button>
              </div>
              <label className="bd-check">
                <input
                  type="checkbox"
                  checked={rinse}
                  onChange={(e) => setRinse(e.target.checked)}
                />
                Rinse with water between samples (adds a rinse screen to the
                ballot)
              </label>
            </fieldset>

            <div className="field">
              <label htmlFor="consent">Consent &amp; allergen notice</label>
              <textarea
                id="consent"
                rows={3}
                className="bd-textarea"
                placeholder="e.g. Samples contain sorghum and sweet potato. Do not take part if you have an allergy to either. Your answers are anonymous and used for research only."
                value={consent}
                onChange={(e) => setConsent(e.target.value)}
              />
            </div>

            <fieldset className="bd-subfield">
              <legend>Ask panelists for</legend>
              <div className="bd-checks">
                <label className="bd-check">
                  <input
                    type="checkbox"
                    checked={askAge}
                    onChange={(e) => setAskAge(e.target.checked)}
                  />
                  Age group
                </label>
                <label className="bd-check">
                  <input
                    type="checkbox"
                    checked={askSex}
                    onChange={(e) => setAskSex(e.target.checked)}
                  />
                  Sex
                </label>
              </div>
            </fieldset>
          </section>

          {!locked && (
            <div className="bd-footer">
              {savedAt && (
                <span className="bd-saved" role="status">
                  Saved at {savedAt}
                  {allCoded ? ". Codes are ready." : ""}
                </span>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={save}
                disabled={saving}
              >
                {saving ? "Saving…" : studyId ? "Save changes" : "Save study"}
              </button>
              {studyId && allCoded && (
                <Link
                  to={`/studies/${studyId}/codes`}
                  className="btn btn-ghost"
                >
                  Next: codes &amp; serving order →
                </Link>
              )}
            </div>
          )}
        </fieldset>

        <aside className="bd-preview" aria-label="Panelist preview">
          <h2 className="bd-preview-title">What panelists see</h2>
          <PhonePreview
            attribute={previewAttr}
            index={Math.max(0, attributes.indexOf(previewAttr))}
            total={attributes.length}
            sampleCount={samples.length}
            codes={samples.map((s) => s.code)}
          />
          <p className="bd-muted bd-preview-note">
            The preview follows the attribute you’re editing.
          </p>
        </aside>
      </div>
    </AppShell>
  );
}
