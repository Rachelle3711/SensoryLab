import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import RadarChart, { type RadarSeries } from "../components/RadarChart";
import { useStudy } from "../lib/useStudy";
import { supabase } from "../lib/supabase";
import { HEDONIC_LABELS, sessionsNeeded } from "../lib/study";
import {
  buildDataset,
  exportCsv,
  exportSav,
  fetchRaw,
  personOf,
  sampleName,
  type AttributeRow,
  type Raw,
} from "../lib/results";
import {
  describe,
  formatP,
  oneWay,
  twoWay,
  type Analysis,
  type PostHoc,
  type Summary,
} from "../lib/stats";
import {
  analyseTriangle,
  exportTriangleCsv,
  exportTriangleSav,
  triangleRows,
} from "../lib/triangle";
import type { SampleRow, StudyRow } from "../lib/useStudy";
import "./Results.css";

// First three slots of a colour-blind-checked palette. More than three samples → one small chart each.
const SERIES = ["#257de0", "#f47230", "#00b894"];
const ALPHA = 0.05;

const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : "–");
const f3 = (v: number) => (Number.isFinite(v) ? v.toFixed(3) : "");

function axisRange(a: AttributeRow) {
  if (a.scale.type === "hedonic") return { min: 1, max: a.scale.points };
  if (a.scale.type === "line") return { min: a.scale.min, max: a.scale.max };
  return { min: 0, max: 1 };
}

/** "Taste" → "taste", keeps "pH" or "QDA" as written. */
const inSentence = (label: string) =>
  /^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label;

/** Phones start with these sections folded under their titles; computers start with them open. */
const PHONE = "(max-width: 900px)";

function Fold({
  title,
  hint,
  children,
}: {
  title: ReactNode;
  hint?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(() => !window.matchMedia(PHONE).matches);
  return (
    <details
      className="rs-card rs-fold"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <span className="rs-fold-titles">
          <h2>{title}</h2>
          {hint && <span className="rs-muted">{hint}</span>}
        </span>
        <span className="rs-fold-chev" aria-hidden="true">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </summary>
      <div className="rs-fold-body">{children}</div>
    </details>
  );
}

function joinList(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

type Loaded = { raw: Raw | null; error: string; loading: boolean };

export default function Results() {
  const { id } = useParams();
  const { study, samples, loading, error } = useStudy(id);
  const [res, setRes] = useState<Loaded>({
    raw: null,
    error: "",
    loading: true,
  });
  const [method, setMethod] = useState<PostHoc>("duncan");
  const [twoWayOn, setTwoWayOn] = useState(false);
  const [withPanelIds, setWithPanelIds] = useState(false);
  const [includePartial, setIncludePartial] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [detailId, setDetailId] = useState("");
  const [copied, setCopied] = useState("");
  const [showAllComments, setShowAllComments] = useState(false);

  // the post-hoc test chosen in Settings
  useEffect(() => {
    let alive = true;
    supabase
      .from("researchers")
      .select("defaults")
      .maybeSingle()
      .then(({ data }) => {
        if (
          alive &&
          (data?.defaults as { posthoc?: string } | undefined)?.posthoc ===
            "tukey"
        )
          setMethod("tukey");
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    fetchRaw(id).then(
      (raw) => {
        if (alive) setRes({ raw, error: "", loading: false });
      },
      () => {
        if (alive)
          setRes({
            raw: null,
            error:
              "We couldn’t load the answers. Check your connection and refresh the page.",
            loading: false,
          });
      },
    );
    return () => {
      alive = false;
    };
  }, [id]);

  const data = useMemo(
    () => (res.raw ? buildDataset(res.raw, samples, !includePartial) : null),
    [res.raw, samples, includePartial],
  );

  const analyses = useMemo(() => {
    const out: Record<string, Analysis | null> = {};
    if (!data) return out;
    const order = samples.map((s) => s.id);
    for (const a of data.scored)
      out[a.id] = (twoWayOn ? twoWay : oneWay)(
        data.obs[a.id],
        order,
        method,
        ALPHA,
      );
    return out;
  }, [data, samples, method, twoWayOn]);

  // Means ± SD are shown even when there are too few scores for an ANOVA.
  const descriptives = useMemo(() => {
    const out: Record<string, Summary[]> = {};
    if (!data) return out;
    for (const a of data.scored) {
      const an = analyses[a.id];
      out[a.id] =
        twoWayOn && an
          ? an.summaries
          : samples
              .map((s) => ({
                sample: s.id,
                ...describe(
                  data.obs[a.id]
                    .filter((o) => o.sample === s.id)
                    .map((o) => o.value),
                ),
              }))
              .filter((m) => m.n > 0);
    }
    return out;
  }, [data, analyses, samples, twoWayOn]);

  async function copy(key: string, text: string, html?: string) {
    try {
      if (
        html &&
        typeof ClipboardItem !== "undefined" &&
        navigator.clipboard.write
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([text], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopied(key);
    } catch {
      setCopied(`${key}-fail`);
    }
    setTimeout(() => setCopied(""), 2500);
  }

  if (loading || (res.loading && !error))
    return (
      <AppShell>
        <p className="rs-muted">Loading results…</p>
      </AppShell>
    );
  if (error || !study) {
    return (
      <AppShell>
        <p className="notice notice-error" role="alert">
          {error}
        </p>
        <Link to="/studies" className="btn btn-ghost" style={{ marginTop: 16 }}>
          ← Back to My studies
        </Link>
      </AppShell>
    );
  }

  const header = (
    <header className="rs-header">
      <div>
        <nav aria-label="Breadcrumb" className="rs-crumbs">
          <Link to="/studies">My studies</Link> /{" "}
          <Link to={`/studies/${study.id}/edit`}>{study.title}</Link> / Results
        </nav>
        <div className="rs-title-row">
          <h1>{study.title}</h1>
          {study.status === "live" && (
            <span className="rs-chip rs-chip-live">Live</span>
          )}
          {study.status === "closed" && <span className="rs-chip">Closed</span>}
        </div>
      </div>
      {study.status !== "draft" && (
        <Link
          to={`/studies/${study.id}/${study.status === "live" ? "dashboard" : "live"}`}
          className="btn btn-ghost"
        >
          {study.status === "live" ? "Live dashboard" : "Study page"}
        </Link>
      )}
    </header>
  );

  const simple = (title: string, body: ReactNode, action?: ReactNode) => (
    <AppShell>
      {header}
      <section className="rs-card rs-empty">
        <img src="/ire/ire-point.webp" alt="" width={120} height={235} />
        <div>
          <h2>{title}</h2>
          <p className="rs-muted">{body}</p>
          {action}
        </div>
      </section>
    </AppShell>
  );

  if (res.error) return simple("Results didn’t load", res.error);
  if (study.status === "draft") {
    return simple(
      "No results yet",
      "Results appear here once the study is live and panelists start finishing their ballots.",
      <Link to={`/studies/${study.id}/live`} className="btn btn-primary">
        Go live
      </Link>,
    );
  }

  if (study.status === "live" && !revealed) {
    return simple(
      "This study is still running",
      "Looking at scores while panelists are still tasting can change how you run the rest of the session, for example how you serve or what you say. Most researchers wait until the study is closed.",
      <div className="rs-gate-actions">
        <Link to={`/studies/${study.id}/dashboard`} className="btn btn-primary">
          Back to the live dashboard
        </Link>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setRevealed(true)}
        >
          Show results anyway
        </button>
      </div>,
    );
  }
  if (!data || !res.raw) return null;
  if (study.family === "discriminative") {
    const rows = triangleRows(res.raw, samples, true);
    if (rows.length === 0) {
      return simple(
        "No finished ballots yet",
        "As soon as the first panelist submits their pick, the triangle result shows up here.",
      );
    }
    return (
      <TriangleResults
        study={study}
        samples={samples}
        rows={rows}
        header={header}
      />
    );
  }
  const partialCount = res.raw.sessions.filter((s) => !s.completed_at).length;
  const finishedCount = res.raw.sessions.length - partialCount;
  if (data.rows.length === 0) {
    return simple(
      "No finished ballots yet",
      partialCount > 0
        ? `${partialCount} panelist${partialCount === 1 ? " has" : "s have"} started but not finished. Results use finished ballots only.`
        : "As soon as the first panelist finishes, their scores show up here.",
      partialCount > 0 ? (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setIncludePartial(true)}
        >
          Include unfinished ballots
        </button>
      ) : undefined,
    );
  }

  // ── numbers for the page ──
  const scored = data.scored;
  const letterOf = (a: AttributeRow, sampleId: string) => {
    const an = analyses[a.id];
    if (!an) return "";
    // Protected: if the ANOVA finds no difference, every sample shares one letter.
    return an.p < ALPHA ? (an.letters[sampleId] ?? "") : "a";
  };
  const summaryOf = (a: AttributeRow, sampleId: string) =>
    descriptives[a.id]?.find((s) => s.sample === sampleId);
  const sigAttrs = scored.filter((a) => (analyses[a.id]?.p ?? 1) < ALPHA);
  const ns = scored.flatMap((a) => descriptives[a.id]?.map((s) => s.n) ?? []);
  const nText = ns.length
    ? Math.min(...ns) === Math.max(...ns)
      ? `n = ${ns[0]}`
      : `n = ${Math.min(...ns)}–${Math.max(...ns)}`
    : "";
  const testName =
    method === "duncan" ? "Duncan’s multiple range test" : "Tukey’s HSD test";

  const headAttr =
    scored.find((a) => /overall/i.test(a.label)) ??
    [...scored].reverse().find((a) => a.scale.type === "hedonic") ??
    scored[0];
  const headAn = headAttr ? analyses[headAttr.id] : null;
  const sampleById = new Map(samples.map((s) => [s.id, s]));
  let headline = "";
  if (headAttr && headAn) {
    const top = [...headAn.summaries].sort((x, y) => y.mean - x.mean)[0];
    const topSample = sampleById.get(top.sample);
    const fText = `F(${headAn.table[0].df}, ${headAn.dfe}) = ${f2(headAn.f)}, ${formatP(headAn.p)}`;
    headline =
      headAn.p < ALPHA
        ? `${topSample ? sampleName(topSample) : "One sample"} scored highest for ${inSentence(headAttr.label)} (${f2(top.mean)} ± ${f2(top.sd)}). The samples differed significantly (${fText}).`
        : `There was no significant difference in ${inSentence(headAttr.label)} between the samples (${fText}).`;
  }

  // ── methods paragraph ──
  // one entry per person: a trained panelist's replicate sessions count once
  const people = [
    ...new Map(data.sessionsUsed.map((s) => [personOf(s), s])).values(),
  ];
  const sessionsPer = people.map(
    (p) =>
      data.sessionsUsed.filter((s) => personOf(s) === personOf(p)).length,
  );
  const maxReps = Math.max(1, ...sessionsPer);
  const repText =
    maxReps > 1
      ? ` in ${sessionsPer.every((c) => c === maxReps) ? "" : "up to "}${maxReps} replicate sessions`
      : "";
  // trained panels: the panel IDs panelists typed when they joined
  const hasPanelIds =
    study.family === "descriptive" && people.some((p) => !!p.panel_id);
  const female = people.filter((p) => p.sex === "Female").length;
  const male = people.filter((p) => p.sex === "Male").length;
  const unsaid = people.filter((p) => p.sex === "Prefer not to say").length;
  const sexPart =
    female + male > 0
      ? ` (${female} female, ${male} male${unsaid ? `, ${unsaid} not stated` : ""})`
      : "";
  const firstScale = scored[0]?.scale;
  const scaleText =
    firstScale?.type === "hedonic"
      ? `a ${firstScale.points}-point hedonic scale (1 = ${HEDONIC_LABELS[firstScale.points][firstScale.points - 1].toLowerCase()}, ${firstScale.points} = ${HEDONIC_LABELS[firstScale.points][0].toLowerCase()})`
      : firstScale?.type === "line"
        ? `a ${firstScale.min}–${firstScale.max} line scale`
        : "the scales shown";
  const methods = [
    `A panel of ${people.length} ${study.family === "descriptive" ? "trained" : "untrained"} panelist${people.length === 1 ? "" : "s"}${sexPart} evaluated ${samples.length} samples${repText} for ${joinList(scored.map((a) => inSentence(a.label)))} on ${scaleText}.`,
    `Samples were coded with three-digit random numbers and presented ${study.serving_mode === "balanced" ? "in a balanced order (Williams Latin square design)" : "in the same order to all panelists"}${study.rinse_between ? ", and panelists rinsed their mouths with water between samples" : ""}.`,
    `Data were subjected to ${twoWayOn ? "two-way analysis of variance (ANOVA) with sample and panelist as factors" : "one-way analysis of variance (ANOVA)"}, and means were separated using ${method === "duncan" ? "Duncan’s Multiple Range Test" : "Tukey’s honestly significant difference (HSD) test"} at p < 0.05.`,
  ].join(" ");

  // ── table for Word ──
  const footnote = `Values are mean ± standard deviation (${nText}). Means in the same column with different superscript letters differ significantly (p < 0.05, ${testName}).`;
  const tableHtml =
    `<table border="1" cellpadding="4" style="border-collapse:collapse"><tr><th>Sample</th>${scored.map((a) => `<th>${esc(a.label)}</th>`).join("")}</tr>` +
    samples
      .map(
        (s) =>
          `<tr><td>${esc(sampleName(s))}</td>${scored
            .map((a) => {
              const m = summaryOf(a, s.id);
              return `<td>${m ? `${f2(m.mean)} ± ${f2(m.sd)}<sup>${letterOf(a, s.id)}</sup>` : "–"}</td>`;
            })
            .join("")}</tr>`,
      )
      .join("") +
    `</table><p><i>${esc(footnote)}</i></p>`;
  const tableText =
    ["Sample", ...scored.map((a) => a.label)].join("\t") +
    "\n" +
    samples
      .map((s) =>
        [
          sampleName(s),
          ...scored.map((a) => {
            const m = summaryOf(a, s.id);
            return m ? `${f2(m.mean)} ± ${f2(m.sd)} ${letterOf(a, s.id)}` : "–";
          }),
        ].join("\t"),
      )
      .join("\n") +
    `\n${footnote}`;

  // ── chart ──
  const axes = scored.map((a) => ({ label: a.label, ...axisRange(a) }));
  const seriesFor = (sampleId: string, color: string): RadarSeries => {
    const s = sampleById.get(sampleId)!;
    return {
      id: sampleId,
      name: sampleName(s),
      color,
      values: scored.map((a) => summaryOf(a, sampleId)?.mean ?? null),
      sds: scored.map((a) => summaryOf(a, sampleId)?.sd ?? null),
    };
  };
  const presentSamples = samples.filter((s) =>
    scored.some((a) => summaryOf(a, s.id)),
  );
  const overlay = presentSamples.length <= SERIES.length;
  const average: RadarSeries = {
    id: "avg",
    name: "Average of all samples",
    color: "#8E9C99",
    reference: true,
    values: scored.map((a) => {
      const sums = descriptives[a.id] ?? [];
      return sums.length
        ? sums.reduce((t, s) => t + s.mean, 0) / sums.length
        : null;
    }),
  };

  const detail = scored.find((a) => a.id === detailId) ?? headAttr;
  const detailAn = detail ? analyses[detail.id] : null;

  const commentRows = data.rows.filter(
    (r) => Object.keys(r.comments).length > 0,
  );
  const shownComments = showAllComments ? commentRows : commentRows.slice(0, 8);

  const ageCounts = countBy(people.map((p) => p.age_group));
  const sexCounts = countBy(people.map((p) => p.sex));

  return (
    <AppShell>
      {header}

      {study.status === "live" && (
        <p className="notice rs-live-note">
          This study is still live, so these numbers will change as more
          panelists finish. Close the study before you report them.
        </p>
      )}

      <div className="rs-toolbar">
        <div className="rs-seg" role="radiogroup" aria-label="Post-hoc test">
          {(["duncan", "tukey"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={method === m}
              className={method === m ? "is-on" : ""}
              onClick={() => setMethod(m)}
            >
              {m === "duncan" ? "Duncan" : "Tukey HSD"}
            </button>
          ))}
        </div>
        {partialCount > 0 && (
          <label className="rs-check">
            <input
              type="checkbox"
              checked={includePartial}
              onChange={(e) => setIncludePartial(e.target.checked)}
            />
            Include {partialCount} unfinished ballot
            {partialCount === 1 ? "" : "s"}
          </label>
        )}
        <details className="rs-advanced">
          <summary>Advanced</summary>
          <label className="rs-check">
            <input
              type="checkbox"
              checked={twoWayOn}
              onChange={(e) => setTwoWayOn(e.target.checked)}
            />
            Two-way ANOVA (sample + panelist)
          </label>
          <p className="rs-muted">
            Removes the difference between generous and strict panelists from
            the error. Uses only panelists who scored every sample.
          </p>
          {hasPanelIds && (
            <>
              <label className="rs-check">
                <input
                  type="checkbox"
                  checked={withPanelIds}
                  onChange={(e) => setWithPanelIds(e.target.checked)}
                />
                Show trained-panel IDs
              </label>
              <p className="rs-muted">
                Adds each panelist’s panel ID (e.g. TP04) to the downloads and
                comments, for checking panel performance. Names are never
                included.
              </p>
            </>
          )}
        </details>
        <div className="rs-exports">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => exportCsv(study, data, withPanelIds && hasPanelIds)}
          >
            Download CSV
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              exportSav(study, data, samples, withPanelIds && hasPanelIds)
            }
          >
            Download SPSS (.sav)
          </button>
        </div>
      </div>

      <ul className="rs-tiles">
        <li>
          <strong>{people.length}</strong>
          <span>
            panelists{includePartial ? " (incl. unfinished)" : " finished"} ·
            target {study.target_panel}
            {maxReps > 1 &&
              ` · ${data.sessionsUsed.length} of ${sessionsNeeded(study)} sessions`}
          </span>
        </li>
        <li>
          <strong>{samples.length}</strong>
          <span>samples</span>
        </li>
        <li>
          <strong>
            {sigAttrs.length}
            <small> of {scored.length}</small>
          </strong>
          <span>attributes differ (p &lt; 0.05)</span>
        </li>
      </ul>

      {headline && (
        <section className="rs-headline" aria-label="Main finding">
          <span className="rs-kicker">Main finding · {headAttr?.label}</span>
          <p>{headline}</p>
        </section>
      )}

      <section className="rs-card">
        <div className="rs-card-head">
          <h2>Mean scores</h2>
          <button
            type="button"
            className="btn btn-ghost rs-small"
            onClick={() => copy("table", tableText, tableHtml)}
            aria-live="polite"
          >
            {copied === "table"
              ? "Copied ✓"
              : copied === "table-fail"
                ? "Copy failed"
                : "Copy table for Word"}
          </button>
        </div>
        <div className="rs-table-wrap">
          <table className="rs-table rs-means">
            <thead>
              <tr>
                <th scope="col">Sample</th>
                {scored.map((a) => (
                  <th key={a.id} scope="col">
                    {a.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {samples.map((s) => (
                <tr key={s.id}>
                  <th scope="row">
                    <span className="rs-sample">{s.name}</span>
                    <span className="rs-code">{s.code}</span>
                  </th>
                  {scored.map((a) => {
                    const m = summaryOf(a, s.id);
                    return (
                      <td key={a.id}>
                        {m ? (
                          <>
                            {f2(m.mean)} ± {f2(m.sd)}
                            <sup>{letterOf(a, s.id)}</sup>
                          </>
                        ) : (
                          "–"
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="rs-foot">{footnote}</p>
      </section>

      {axes.length >= 3 ? (
        <Fold
          title="Sensory profile"
          hint="Mean score on each attribute. Point at a dot for the value."
        >
          {overlay ? (
            <>
              <ul className="rs-legend">
                {presentSamples.map((s, i) => (
                  <li key={s.id}>
                    <span style={{ background: SERIES[i] }} />
                    {sampleName(s)}
                  </li>
                ))}
              </ul>
              <RadarChart
                axes={axes}
                series={presentSamples.map((s, i) =>
                  seriesFor(s.id, SERIES[i]),
                )}
                label={`Radar chart of mean scores for ${presentSamples.length} samples across ${axes.length} attributes`}
              />
            </>
          ) : (
            <>
              <ul className="rs-legend">
                <li>
                  <span style={{ background: SERIES[0] }} />
                  This sample
                </li>
                <li>
                  <span className="rs-legend-dash" />
                  Average of all samples
                </li>
              </ul>
              <div className="rs-multiples">
                {presentSamples.map((s) => (
                  <figure key={s.id}>
                    <figcaption>{sampleName(s)}</figcaption>
                    <RadarChart
                      compact
                      axes={axes}
                      series={[average, seriesFor(s.id, SERIES[0])]}
                      label={`Radar chart for ${sampleName(s)} against the average of all samples`}
                    />
                  </figure>
                ))}
              </div>
            </>
          )}
        </Fold>
      ) : null}

      <div className="rs-grid">
        <Fold
          title="ANOVA table"
          hint="F-test for each attribute; pick one to see its table."
        >
          <div className="rs-attr-chips" role="tablist" aria-label="Attribute">
            {scored.map((a) => (
              <button
                key={a.id}
                type="button"
                role="tab"
                aria-selected={detail?.id === a.id}
                className={detail?.id === a.id ? "is-on" : ""}
                onClick={() => setDetailId(a.id)}
              >
                {a.label}
                {(analyses[a.id]?.p ?? 1) < ALPHA && (
                  <span aria-label="significant"> *</span>
                )}
              </button>
            ))}
          </div>
          {detailAn ? (
            <>
              <div className="rs-table-wrap">
                <table className="rs-table rs-anova">
                  <thead>
                    <tr>
                      <th scope="col">Source</th>
                      <th scope="col">SS</th>
                      <th scope="col">df</th>
                      <th scope="col">MS</th>
                      <th scope="col">F</th>
                      <th scope="col">p</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailAn.table.map((r) => (
                      <tr key={r.source}>
                        <th scope="row">{r.source}</th>
                        <td>{f3(r.ss)}</td>
                        <td>{r.df}</td>
                        <td>{f3(r.ms)}</td>
                        <td>{r.f === null ? "" : f2(r.f)}</td>
                        <td>
                          {r.p === null
                            ? ""
                            : !Number.isFinite(r.p)
                              ? "–"
                              : r.p < 0.001
                                ? "< 0.001"
                                : r.p.toFixed(3)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="rs-foot">
                {twoWayOn
                  ? `${detailAn.panelists} panelists scored every sample and were used${detailAn.dropped ? `; ${detailAn.dropped} with missing samples were left out` : ""}.`
                  : `${detailAn.summaries.reduce((t, s) => t + s.n, 0)} scores from ${detailAn.panelists} panelists.`}{" "}
                * = samples differ at p &lt; 0.05.
              </p>
            </>
          ) : (
            <p className="rs-muted">
              Not enough scores yet for an ANOVA on this attribute (each sample
              needs scores from at least two panelists).
            </p>
          )}
        </Fold>

        <Fold
          title="Methods paragraph"
          hint="Ready to paste into your write-up, plus your panel's make-up."
        >
          <p className="rs-methods">{methods}</p>
          <div className="rs-card-head">
            <p className="rs-muted">
              Check it against what you actually did, then paste it into your
              write-up.
            </p>
            <button
              type="button"
              className="btn btn-ghost rs-small"
              onClick={() => copy("methods", methods)}
              aria-live="polite"
            >
              {copied === "methods"
                ? "Copied ✓"
                : copied === "methods-fail"
                  ? "Copy failed"
                  : "Copy"}
            </button>
          </div>

          <h3>Panel</h3>
          <dl className="rs-panel">
            <div>
              <dt>{maxReps > 1 ? "Sessions finished" : "Finished"}</dt>
              <dd>{finishedCount}</dd>
            </div>
            <div>
              <dt>Started, not finished</dt>
              <dd>{partialCount}</dd>
            </div>
            {ageCounts.length > 0 && (
              <div>
                <dt>Age</dt>
                <dd>{ageCounts.map(([k, v]) => `${k}: ${v}`).join(" · ")}</dd>
              </div>
            )}
            {sexCounts.length > 0 && (
              <div>
                <dt>Sex</dt>
                <dd>{sexCounts.map(([k, v]) => `${k}: ${v}`).join(" · ")}</dd>
              </div>
            )}
          </dl>
        </Fold>
      </div>

      {commentRows.length > 0 && (
        <Fold
          title={
            <>
              Panelist comments{" "}
              <span className="rs-muted">({commentRows.length})</span>
            </>
          }
        >
          <ul className="rs-comments">
            {shownComments.map((r) => (
              <li key={`${r.session.id}-${r.sample.id}`}>
                <span className="rs-comment-meta">
                  P{r.session.panelist_no}
                  {withPanelIds && r.session.panel_id
                    ? ` (${r.session.panel_id})`
                    : ""}{" "}
                  · {r.sample.code}
                </span>
                {Object.values(r.comments).join(" — ")}
              </li>
            ))}
          </ul>
          {commentRows.length > 8 && (
            <button
              type="button"
              className="rs-more"
              onClick={() => setShowAllComments((v) => !v)}
            >
              {showAllComments
                ? "Show fewer"
                : `Show all ${commentRows.length}`}
            </button>
          )}
        </Fold>
      )}
    </AppShell>
  );
}
/* ─────────────────────────── triangle test ─────────────────────────── */

const pct = (v: number) => `${Math.round(v * 100)}%`;
const ORDERS = ["AAB", "BBA", "ABA", "BAB", "BAA", "ABB"];

function TriangleResults({
  study,
  samples,
  rows,
  header,
}: {
  study: StudyRow;
  samples: SampleRow[];
  rows: ReturnType<typeof triangleRows>;
  header: ReactNode;
}) {
  const [copied, setCopied] = useState("");
  const [showAll, setShowAll] = useState(false);
  const r = analyseTriangle(rows);
  const sig = r.p < ALPHA;
  const [a, b] = samples;
  const label = (s: SampleRow | undefined, letter: string) =>
    s ? `${letter} · ${s.name}` : letter;

  const people = rows.map((x) => x.session);
  const female = people.filter((p) => p.sex === "Female").length;
  const male = people.filter((p) => p.sex === "Male").length;
  const unsaid = people.filter((p) => p.sex === "Prefer not to say").length;
  const sexPart =
    female + male > 0
      ? ` (${female} female, ${male} male${unsaid ? `, ${unsaid} not stated` : ""})`
      : "";
  const pText = formatP(r.p);
  const who = `${r.correct} of ${r.n} panelist${r.n === 1 ? "" : "s"}`;
  const headline = sig
    ? `${who} (${pct(r.pc)}) picked the odd sample; at least ${r.need05} were needed. The two samples are perceptibly different (${pText}).`
    : `${who} (${pct(r.pc)}) picked the odd sample. ${r.need05 === null ? "The panel is too small to show a difference" : `At least ${r.need05} were needed`}, so no difference was shown (${pText}).`;

  const methods = [
    `A triangle test (ISO 4120) was carried out with ${r.n} untrained panelist${r.n === 1 ? "" : "s"}${sexPart}.`,
    `Each panelist received three samples coded with three-digit random numbers, two of one sample and one of the other, presented from left to right in one of the six possible orders, balanced across panelists, and was asked to identify the odd sample (forced choice).`,
    `${who} identified the odd sample correctly.`,
    `The number of correct responses was compared with the binomial distribution (chance probability 1/3, one-tailed); the samples were ${sig ? "significantly different" : "not significantly different"} at α = 0.05 (${pText}).`,
  ].join(" ");

  const byOrder = ORDERS.map((o) => {
    const inOrder = rows.filter((x) => x.order === o);
    return {
      o,
      served: inOrder.length,
      right: inOrder.filter((x) => x.correct).length,
    };
  });
  const byOdd = [a, b].filter(Boolean).map((s, i) => {
    const these = rows.filter((x) => x.odd.id === s.id);
    return {
      name: label(s, i === 0 ? "A" : "B"),
      served: these.length,
      right: these.filter((x) => x.correct).length,
    };
  });
  const notes = rows.filter((x) => x.comment);
  const shownNotes = showAll ? notes : notes.slice(0, 8);

  async function copyMethods() {
    try {
      await navigator.clipboard.writeText(methods);
      setCopied("methods");
    } catch {
      setCopied("methods-fail");
    }
    setTimeout(() => setCopied(""), 2500);
  }

  // the bar: correct answers out of n, with the guessing line (1/3) and the 5% line marked
  const at = (x: number) => `${Math.min(100, (x / Math.max(1, r.n)) * 100)}%`;

  return (
    <AppShell>
      {header}

      {study.status === "live" && (
        <p className="notice rs-live-note">
          This study is still live, so the result will change as more panelists
          finish. Close the study before you report it.
        </p>
      )}

      <div className="rs-toolbar">
        <span className="rs-muted">
          Triangle test · {label(a, "A")} vs {label(b, "B")}
        </span>
        <div className="rs-exports">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => exportTriangleCsv(study, rows, samples)}
          >
            Download CSV
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => exportTriangleSav(study, rows, samples)}
          >
            Download SPSS (.sav)
          </button>
        </div>
      </div>

      <ul className="rs-tiles">
        <li>
          <strong>{r.n}</strong>
          <span>
            panelist{r.n === 1 ? "" : "s"} finished · target{" "}
            {study.target_panel}
          </span>
        </li>
        <li>
          <strong>
            {r.correct}
            <small> of {r.n}</small>
          </strong>
          <span>picked the odd sample ({pct(r.pc)})</span>
        </li>
        <li>
          <strong>{r.need05 ?? "–"}</strong>
          <span>
            {r.need05 === null
              ? "too few panelists for p < 0.05"
              : "correct needed for p < 0.05"}
          </span>
        </li>
      </ul>

      <section
        className={sig ? "rs-headline" : "rs-headline rs-headline-quiet"}
        aria-label="Main finding"
      >
        <span className="rs-kicker">
          Main finding · {sig ? "different" : "no difference shown"}
        </span>
        <p>{headline}</p>
      </section>

      <section className="rs-card">
        <h2>Triangle test result</h2>
        <div
          className="rs-tri-bar"
          role="img"
          aria-label={`${r.correct} correct out of ${r.n}. Guessing alone gives about ${Math.round(r.n / 3)}.${r.need05 === null ? "" : ` ${r.need05} needed for p < 0.05.`}`}
        >
          <span
            className={sig ? "rs-tri-fill is-sig" : "rs-tri-fill"}
            style={{ width: at(r.correct) }}
          />
          <span className="rs-tri-mark" style={{ left: at(r.n / 3) }}>
            <i>guessing</i>
          </span>
          {r.need05 !== null && (
            <span
              className="rs-tri-mark is-need"
              style={{ left: at(r.need05) }}
            >
              <i>needed</i>
            </span>
          )}
        </div>
        <dl className="rs-panel rs-tri-stats">
          <div>
            <dt>Correct answers</dt>
            <dd>
              {r.correct} of {r.n} ({pct(r.pc)})
            </dd>
          </div>
          <div>
            <dt>Chance of this by guessing</dt>
            <dd>
              {pText}{" "}
              <span className="rs-muted">
                one-tailed binomial test, guess rate 1/3
              </span>
            </dd>
          </div>
          <div>
            <dt>Correct needed</dt>
            <dd>
              {r.need05 === null
                ? "more panelists needed"
                : `${r.need05} for p < 0.05 · ${r.need01 ?? "–"} for p < 0.01 · ${r.need001 ?? "–"} for p < 0.001`}
            </dd>
          </div>
          <div>
            <dt>Real distinguishers (pd)</dt>
            <dd>
              {pct(r.pd)}{" "}
              <span className="rs-muted">upper 95% limit {pct(r.pdUpper)}</span>
            </dd>
          </div>
          <div>
            <dt>d′ (Thurstonian)</dt>
            <dd>
              {Number.isFinite(r.dPrime)
                ? r.dPrime.toFixed(2)
                : "very large (everyone correct)"}
            </dd>
          </div>
        </dl>
        <p className="rs-muted">
          pd is the share of the panel estimated to truly notice the difference,
          after removing lucky guesses.
          {!sig &&
            " A non-significant triangle test does not prove the samples are the same: for that, plan a similarity test with a larger panel."}
        </p>
      </section>

      <div className="rs-grid">
        <Fold
          title="By serving order"
          hint="A check that no order or sample made the odd cup easier to spot."
        >
          <div className="rs-table-wrap">
            <table className="rs-table">
              <thead>
                <tr>
                  <th scope="col">Odd sample</th>
                  <th scope="col">Served</th>
                  <th scope="col">Correct</th>
                </tr>
              </thead>
              <tbody>
                {byOdd.map((x) => (
                  <tr key={x.name}>
                    <th scope="row">{x.name}</th>
                    <td>{x.served}</td>
                    <td>
                      {x.right} {x.served ? `(${pct(x.right / x.served)})` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rs-table-wrap">
            <table className="rs-table">
              <thead>
                <tr>
                  <th scope="col">Order (left to right)</th>
                  <th scope="col">Served</th>
                  <th scope="col">Correct</th>
                </tr>
              </thead>
              <tbody>
                {byOrder.map((x) => (
                  <tr key={x.o}>
                    <th scope="row">{x.o}</th>
                    <td>{x.served}</td>
                    <td>{x.right}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Fold>

        <Fold
          title="Methods paragraph"
          hint="Ready to paste into your write-up."
        >
          <p className="rs-methods">{methods}</p>
          <div className="rs-card-head">
            <p className="rs-muted">
              Check it against what you actually did, then paste it into your
              write-up.
            </p>
            <button
              type="button"
              className="btn btn-ghost rs-small"
              onClick={copyMethods}
              aria-live="polite"
            >
              {copied === "methods"
                ? "Copied ✓"
                : copied === "methods-fail"
                  ? "Copy failed"
                  : "Copy"}
            </button>
          </div>
        </Fold>
      </div>

      {notes.length > 0 && (
        <Fold
          title={
            <>
              What made it different?{" "}
              <span className="rs-muted">({notes.length})</span>
            </>
          }
        >
          <ul className="rs-comments">
            {shownNotes.map((x) => (
              <li key={x.session.id}>
                <span className="rs-comment-meta">
                  P{x.session.panelist_no} · picked {x.picked} ·{" "}
                  {x.correct ? "correct" : "wrong"}
                </span>
                {x.comment}
              </li>
            ))}
          </ul>
          {notes.length > 8 && (
            <button
              type="button"
              className="rs-more"
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? "Show fewer" : `Show all ${notes.length}`}
            </button>
          )}
        </Fold>
      )}
    </AppShell>
  );
}
function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function countBy(values: (string | null)[]) {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
