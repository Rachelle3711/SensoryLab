import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import PrintSheet from "../components/PrintSheet";
import { printSheet, useStudy } from "../lib/useStudy";
import { sessionsNeeded } from "../lib/study";
import { supabase } from "../lib/supabase";
import {
  triangleCups,
  triangleName,
  triangleRow,
  williamsCycle,
  williamsRow,
} from "../lib/serving";
import "./Codes.css";

export default function Codes() {
  const { id } = useParams();
  const { study, samples, loading, error } = useStudy(id);
  const [copies, setCopies] = useState<string>("");
  const [showAll, setShowAll] = useState(false);
  const [org, setOrg] = useState("");

  // the university or company from Settings, printed at the top of the sheets
  useEffect(() => {
    let alive = true;
    supabase
      .from("researchers")
      .select("institution")
      .maybeSingle()
      .then(({ data }) => {
        if (alive) setOrg(data?.institution ?? "");
      });
    return () => {
      alive = false;
    };
  }, []);
  if (loading)
    return (
      <AppShell>
        <p className="cx-muted">Loading…</p>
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

  const n = samples.length;
  const balanced = study.serving_mode === "balanced";
  const isTriangle = study.family === "discriminative";
  const labelCopies = Math.max(
    1,
    Math.min(500, Number(copies || sessionsNeeded(study)) || 1),
  );
  const cycle = williamsCycle(n || 1);
  const panelRows = Array.from({ length: study.target_panel }, (_, p) => ({
    no: p + 1,
    codes: williamsRow(n, p).map((pos) => samples[pos]?.code),
  }));
  const shownRows = showAll
    ? panelRows
    : panelRows.slice(0, Math.min(cycle * 2, panelRows.length));
  const sameOrderText = samples.map((s) => s.code).join(" → ");

  // triangle: three cups per panelist, two codes per sample
  const triReady = isTriangle && n === 2 && samples.every((s) => s.code_b);
  const triRows = triReady
    ? Array.from({ length: study.target_panel }, (_, p) => {
        const row = triangleRow(p);
        return {
          no: p + 1,
          order: triangleName(row),
          cups: triangleCups(row, samples).map((c) => c.code),
        };
      })
    : [];
  const triShown = showAll
    ? triRows
    : triRows.slice(0, Math.min(12, triRows.length));
  const triCodes = triReady
    ? samples.flatMap((s) => [s.code, s.code_b as string])
    : [];
  const labelsNeeded = (code: string) =>
    triRows.reduce((t, r) => t + r.cups.filter((c) => c === code).length, 0);

  return (
    <AppShell>
      <header className="cx-header">
        <div>
          <nav aria-label="Breadcrumb" className="cx-crumbs">
            <Link to="/studies">My studies</Link> /{" "}
            <Link to={`/studies/${study.id}/edit`}>{study.title}</Link> / Codes
          </nav>
          <h1>Codes &amp; serving order</h1>
        </div>
        <div className="cx-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => printSheet("serving")}
            disabled={n === 0}
          >
            Print serving sheet
          </button>
          <Link to={`/studies/${study.id}/live`} className="btn btn-primary">
            {study.status === "draft" ? "Go live →" : "QR code & status →"}
          </Link>
        </div>
      </header>

      {isTriangle && n !== 2 ? (
        <p className="notice notice-error" role="alert">
          A triangle test compares exactly 2 samples.{" "}
          <Link to={`/studies/${study.id}/edit`}>
            Fix the samples in the study setup.
          </Link>
        </p>
      ) : isTriangle && !triReady ? (
        <p className="notice notice-error" role="alert">
          Triangle tests need a second code for each sample. Run the
          02_triangle.sql update in Supabase, then reload this page.
        </p>
      ) : n < 2 ? (
        <p className="notice notice-error" role="alert">
          This study needs at least 2 samples.{" "}
          <Link to={`/studies/${study.id}/edit`}>
            Add samples in the study setup.
          </Link>
        </p>
      ) : isTriangle ? (
        <p className="notice notice-ok cx-banner">
          4 unique codes made, two for each sample, so the two matching cups
          never share a number. Each panelist gets three cups: two of one sample
          and one of the other, in one of six orders.
        </p>
      ) : (
        <p className="notice notice-ok cx-banner">
          {n} unique codes made.{" "}
          {isTriangle
            ? "Each panelist gets a set of three cups: two of one sample, one of the other."
            : balanced
              ? "Serving order is balanced with a Williams Latin square."
              : `Everyone tastes ${sameOrderText}.`}
          {study.rinse_between ? " Water rinse between samples." : ""}
        </p>
      )}

      <div className="cx-layout">
        {/* sample codes + cup labels */}
        <section className="cx-card cx-codes">
          <h2>Sample codes</h2>
          <ul className="cx-code-list">
            {samples.map((s, i) => (
              <li key={s.id}>
                <span className="cx-code">{s.code}</span>
                {triReady && <span className="cx-code">{s.code_b}</span>}
                <span className="cx-code-name">
                  <strong>
                    {isTriangle ? `${i === 0 ? "A" : "B"} · ${s.name}` : s.name}
                  </strong>
                  {s.description && <span>{s.description}</span>}
                </span>
              </li>
            ))}
          </ul>

          {triReady ? (
            <>
              <h3>Cup labels</h3>
              <div className="cx-label-row" aria-hidden="true">
                {triCodes.map((c) => (
                  <span key={c} className="cx-label">
                    {c}
                  </span>
                ))}
              </div>
              <div className="cx-print-row">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => printSheet("labels")}
                >
                  Print cup labels
                </button>
              </div>
              <p className="cx-muted">
                Prints exactly the labels {study.target_panel} panelists need:{" "}
                {triCodes.map((c) => `${labelsNeeded(c)} × ${c}`).join(", ")}.
                Round labels, 30 mm across, on A4.
              </p>
            </>
          ) : (
            <>
              <h3>Cup labels</h3>
              <div className="cx-label-row" aria-hidden="true">
                {samples.map((s) => (
                  <span key={s.id} className="cx-label">
                    {s.code}
                  </span>
                ))}
              </div>
              <div className="cx-print-row">
                <div className="field cx-copies">
                  <label htmlFor="copies">Labels per sample</label>
                  <input
                    id="copies"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={500}
                    placeholder={String(Math.min(500, sessionsNeeded(study)))}
                    value={copies}
                    onChange={(e) => setCopies(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => printSheet("labels")}
                  disabled={n === 0}
                >
                  Print cup labels
                </button>
              </div>
              <p className="cx-muted">
                Prints {labelCopies * n} round labels ({labelCopies} per
                sample), 30 mm across, on A4. Cut them out and stick one on each
                cup.
                {sessionsNeeded(study) > study.target_panel &&
                  labelCopies === sessionsNeeded(study) &&
                  ` That covers ${study.target_panel} panelists for ${study.replicates} sessions each.`}
              </p>
            </>
          )}
        </section>

        {/* serving order */}
        <section className="cx-card cx-serving">
          <div className="cx-serving-head">
            <h2>Serving order</h2>
            <span className="cx-mode">
              {isTriangle
                ? "Triangle sets"
                : balanced
                  ? "Balanced (Williams)"
                  : "Same for everyone"}
            </span>
          </div>

          {isTriangle ? (
            triReady ? (
              <>
                <p className="cx-muted">
                  Put each panelist’s three cups in a row, left to right, in the
                  order below. The six orders take turns, so every sample is the
                  odd one equally often. Panelists who join by QR code get the
                  next row automatically, and their phone shows the same three
                  codes.
                </p>
                <div className="cx-table-wrap">
                  <table className="cx-table">
                    <thead>
                      <tr>
                        <th scope="col">Panelist</th>
                        <th scope="col">Order</th>
                        <th scope="col">Left</th>
                        <th scope="col">Middle</th>
                        <th scope="col">Right</th>
                      </tr>
                    </thead>
                    <tbody>
                      {triShown.map((r) => (
                        <tr key={r.no}>
                          <td>P{r.no}</td>
                          <td className="cx-order">{r.order}</td>
                          {r.cups.map((c, i) => (
                            <td key={i} className="cx-cell-code">
                              {c}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {triRows.length > triShown.length && (
                  <button
                    type="button"
                    className="cx-more"
                    onClick={() => setShowAll(true)}
                  >
                    Show all {triRows.length} panelists
                  </button>
                )}
              </>
            ) : null
          ) : !balanced ? (
            <>
              <p className="cx-muted">
                Every panelist gets the same sample in each round. Serve one
                round to the whole panel, collect, then move on.
              </p>
              <ol className="cx-rounds">
                {samples.map((s, i) => (
                  <li key={s.id}>
                    <span className="cx-round-no">Round {i + 1}</span>
                    <span className="cx-round-code">{s.code}</span>
                    <span className="cx-round-name">{s.name}</span>
                    {study.rinse_between && (
                      <span className="cx-round-rinse">
                        {i < n - 1 ? "Water rinse after" : "Last sample"}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
              <p className="notice notice-error cx-warn">
                With one fixed order, the first sample can score differently
                just for being first. Fine for class practicals and quick
                checks. For a thesis or publication, choose Balanced in the
                study setup
                {study.status === "draft" ? "" : " of your next study"}.
              </p>
            </>
          ) : (
            <>
              <p className="cx-muted">
                Each sample comes after every other sample equally often. The
                pattern repeats every {cycle} panelists. Panelists who join by
                QR code get the next row automatically.
              </p>
              <div className="cx-table-wrap">
                <table className="cx-table">
                  <thead>
                    <tr>
                      <th scope="col">Panelist</th>
                      {samples.map((_, i) => (
                        <th scope="col" key={i}>
                          {ordinal(i + 1)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shownRows.map((r) => (
                      <tr key={r.no}>
                        <td>P{r.no}</td>
                        {r.codes.map((c, i) => (
                          <td key={i} className="cx-cell-code">
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {panelRows.length > shownRows.length && (
                <button
                  type="button"
                  className="cx-more"
                  onClick={() => setShowAll(true)}
                >
                  Show all {panelRows.length} panelists
                </button>
              )}
            </>
          )}
          {study.status === "draft" && !isTriangle && (
            <p className="cx-muted">
              Want a different order?{" "}
              <Link to={`/studies/${study.id}/edit`}>
                Change it in the study setup
              </Link>{" "}
              before going live.
            </p>
          )}
        </section>
      </div>

      {/* ── paper versions ── */}
      <PrintSheet name="labels">
        {org && <p className="ps-org">{org}</p>}
        <h1>{study.title} · cup labels</h1>
        {triReady
          ? triCodes.map((c) => (
              <div key={c} className="pl-group">
                <h2>
                  {c} · {labelsNeeded(c)} labels
                </h2>
                <div className="pl-grid">
                  {Array.from({ length: labelsNeeded(c) }, (_, i) => (
                    <span key={i} className="pl-label">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            ))
          : samples.map((s) => (
              <div key={s.id} className="pl-group">
                <h2>
                  {s.code} · {labelCopies} labels
                </h2>
                <div className="pl-grid">
                  {Array.from({ length: labelCopies }, (_, i) => (
                    <span key={i} className="pl-label">
                      {s.code}
                    </span>
                  ))}
                </div>
              </div>
            ))}
      </PrintSheet>

      <PrintSheet name="serving">
        {org && <p className="ps-org">{org}</p>}
        <h1>{study.title} · serving sheet</h1>
        {triReady ? (
          <>
            <p>
              Triangle test · 2 samples · target {study.target_panel} panelists
              · three cups each, placed left to right
            </p>
            <p>
              Sample key (keep away from panelists):{" "}
              {samples
                .map(
                  (s, i) =>
                    `${i === 0 ? "A" : "B"} = ${s.name} (${s.code}, ${s.code_b})`,
                )
                .join(" · ")}
            </p>
            <table className="ps-table">
              <thead>
                <tr>
                  <th>Panelist</th>
                  <th>Order</th>
                  <th>Left</th>
                  <th>Middle</th>
                  <th>Right</th>
                  <th>Served ✓</th>
                </tr>
              </thead>
              <tbody>
                {triRows.map((r) => (
                  <tr key={r.no}>
                    <td>P{r.no}</td>
                    <td>{r.order}</td>
                    {r.cups.map((c, i) => (
                      <td key={i} className="ps-code">
                        {c}
                      </td>
                    ))}
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <>
            <p>
              {study.method} · {n} samples · target {study.target_panel}{" "}
              panelists ·{" "}
              {balanced
                ? "balanced order (Williams Latin square)"
                : "same order for everyone"}
            </p>
            <p>
              Sample key (keep away from panelists):{" "}
              {samples.map((s) => `${s.code} = ${s.name}`).join(" · ")}
            </p>
            {!balanced ? (
              <table className="ps-table">
                <thead>
                  <tr>
                    <th>Round</th>
                    <th>Code on cup</th>
                    <th>Served ✓</th>
                  </tr>
                </thead>
                <tbody>
                  {samples.flatMap((s, i) => [
                    <tr key={s.id}>
                      <td>Round {i + 1}</td>
                      <td className="ps-code">{s.code}</td>
                      <td />
                    </tr>,
                    ...(study.rinse_between && i < n - 1
                      ? [
                          <tr key={`${s.id}-r`}>
                            <td colSpan={3} className="ps-rinse">
                              Water rinse
                            </td>
                          </tr>,
                        ]
                      : []),
                  ])}
                </tbody>
              </table>
            ) : (
              <table className="ps-table">
                <thead>
                  <tr>
                    <th>Panelist</th>
                    {samples.map((_, i) => (
                      <th key={i}>{ordinal(i + 1)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {panelRows.map((r) => (
                    <tr key={r.no}>
                      <td>P{r.no}</td>
                      {r.codes.map((c, i) => (
                        <td key={i} className="ps-code">
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </PrintSheet>
    </AppShell>
  );
}

function ordinal(i: number) {
  return i === 1 ? "1st" : i === 2 ? "2nd" : i === 3 ? "3rd" : `${i}th`;
}
