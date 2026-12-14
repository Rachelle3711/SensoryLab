import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import AppShell from '../components/AppShell'
import ConfirmDialog from '../components/ConfirmDialog'
import { useStudy } from '../lib/useStudy'
import { useLiveRaw } from '../lib/useLiveRaw'
import { buildDataset } from '../lib/results'
import { sessionsNeeded } from '../lib/study'
import { describe } from '../lib/stats'
import { cupCodes } from '../lib/serving'
import { analyseTriangle, triangleRows } from '../lib/triangle'
import './Dashboard.css'

const MIN = 60_000
const QUIET = 10 * MIN // no answers for this long → "check on them"
const GONE = 60 * MIN // no answers for this long → probably left

function ago(ms: number) {
  const m = Math.floor(ms / MIN)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  return `${h} h ${m % 60} min ago`
}

const mins = (ms: number) => Math.max(1, Math.round(ms / MIN))

export default function Dashboard() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { study, samples, loading, error } = useStudy(id)
  const live = useLiveRaw(id, study?.status === 'live')
  const [now, setNow] = useState(() => Date.now())
  const [showScores, setShowScores] = useState(false)
  const [askClose, setAskClose] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  // keeps "3 min ago" honest
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15000)
    return () => window.clearInterval(t)
  }, [])

  const raw = live.raw
  const view = useMemo(() => {
    if (!raw) return null
    const codeOf = new Map(samples.map((s) => [s.id, s.code]))
    const answered = new Map<string, Set<string>>()
    const lastAnswer = new Map<string, number>()
    for (const r of raw.responses) {
      if (!answered.has(r.session_id)) answered.set(r.session_id, new Set())
      answered.get(r.session_id)!.add(r.sample_id)
      const t = Date.parse(r.created_at)
      if (t > (lastAnswer.get(r.session_id) ?? 0)) lastAnswer.set(r.session_id, t)
    }
    const sessions = raw.sessions.map((s) => {
      const done = answered.get(s.id)?.size ?? 0
      const last = Math.max(Date.parse(s.consented_at), lastAnswer.get(s.id) ?? 0)
      return {
        ...s,
        done,
        last,
        nextCode: s.serving_order[done] ? codeOf.get(s.serving_order[done]) : undefined,
      }
    })
    return { sessions }
  }, [raw, samples])

  // triangle tests: the share of finished panelists who picked the odd cup
  const triangle = useMemo(() => {
    if (!raw || !showScores || study?.family !== 'discriminative') return null
    return analyseTriangle(triangleRows(raw, samples, true))
  }, [raw, samples, showScores, study?.family])

  const scores = useMemo(() => {
    if (!raw || !showScores) return null
    const data = buildDataset(raw, samples, true)
    return {
      attrs: data.scored,
      cell: (attrId: string, sampleId: string) => describe(data.obs[attrId].filter((o) => o.sample === sampleId).map((o) => o.value)),
    }
  }, [raw, samples, showScores])

  async function closeStudy() {
    if (!study) return
    setBusy(true)
    setActionError('')
    const { error } = await supabase.from('studies').update({ status: 'closed' }).eq('id', study.id)
    setBusy(false)
    setAskClose(false)
    if (error) return setActionError(`Couldn’t close the study: ${error.message}`)
    navigate(`/studies/${study.id}/results`)
  }

  if (loading) return <AppShell><p className="ds-muted">Loading…</p></AppShell>
  if (error || !study) {
    return (
      <AppShell>
        <p className="notice notice-error" role="alert">{error}</p>
        <Link to="/studies" className="btn btn-ghost" style={{ marginTop: 16 }}>← Back to My studies</Link>
      </AppShell>
    )
  }

  const crumbs = (
    <nav aria-label="Breadcrumb" className="ds-crumbs">
      <Link to="/studies">My studies</Link> / <Link to={`/studies/${study.id}/edit`}>{study.title}</Link> / Live dashboard
    </nav>
  )

  if (study.status !== 'live') {
    return (
      <AppShell>
        {crumbs}
        <section className="ds-card ds-not-live">
          <h1>{study.status === 'draft' ? 'This study isn’t live yet' : 'This study is closed'}</h1>
          <p className="ds-muted">
            {study.status === 'draft' ? 'The live dashboard starts once panelists can join.' : 'No new answers are coming in. The results are ready.'}
          </p>
          <Link to={`/studies/${study.id}/${study.status === 'draft' ? 'live' : 'results'}`} className="btn btn-primary">
            {study.status === 'draft' ? 'Go live' : 'See the results'}
          </Link>
        </section>
      </AppShell>
    )
  }

  const isTriangle = study.family === 'discriminative'
  const k = samples.length
  const all = view?.sessions ?? []
  const finished = all.filter((s) => s.completed_at)
  const open = all.filter((s) => !s.completed_at)
  const tasting = open.filter((s) => now - s.last < GONE).sort((a, b) => a.panelist_no - b.panelist_no)
  const left = open.length - tasting.length
  const target = sessionsNeeded(study)
  const repeats = target > study.target_panel
  const pct = Math.min(100, Math.round((finished.length / target) * 100))

  // pace over the last 30 minutes
  const recent = finished.filter((s) => now - Date.parse(s.completed_at!) < 30 * MIN).length
  const remaining = Math.max(0, target - finished.length)
  const eta = recent >= 3 && remaining > 0 ? Math.round(remaining / (recent / 30)) : null

  const events = all
    .flatMap((s) => [
      { t: Date.parse(s.consented_at), text: `P${s.panelist_no} joined`, kind: 'join' as const },
      ...(s.completed_at ? [{ t: Date.parse(s.completed_at), text: `P${s.panelist_no} finished`, kind: 'done' as const }] : []),
    ])
    .sort((a, b) => b.t - a.t)
    .slice(0, 8)

  const makeup = (key: 'age_group' | 'sex') => {
    const m = new Map<string, number>()
    for (const s of all) if (s[key]) m.set(s[key]!, (m.get(s[key]!) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }
  const ages = makeup('age_group')
  const sexes = makeup('sex')
  const maxBar = Math.max(1, ...ages.map((a) => a[1]), ...sexes.map((a) => a[1]))

  // how often each sample was served in each position (finished panelists)
  const balance = samples.map((smp) => Array.from({ length: k }, (_, pos) => finished.filter((s) => s.serving_order[pos] === smp.id).length))

  const status =
    live.error ? { cls: 'is-off', text: `Offline · last update ${ago(now - live.updatedAt)}` }
    : live.mode === 'live' ? { cls: 'is-live', text: 'Updating live' }
    : live.mode === 'polling' ? { cls: 'is-poll', text: 'Checking every 15 s' }
    : { cls: 'is-poll', text: 'Connecting…' }

  return (
    <AppShell>
      <header className="ds-header">
        <div>
          {crumbs}
          <div className="ds-title-row">
            <h1>{study.title}</h1>
            <span className={`ds-conn ${status.cls}`} role="status"><span aria-hidden="true" />{status.text}</span>
          </div>
        </div>
        <div className="ds-actions">
          <Link to={`/studies/${study.id}/live`} className="btn btn-ghost">QR code</Link>
          <button type="button" className="btn ds-close-btn" onClick={() => setAskClose(true)}>Close study</button>
        </div>
      </header>

      {live.error && <p className="notice notice-error" role="alert">{live.error}</p>}
      {actionError && <p className="notice notice-error" role="alert">{actionError}</p>}

      {!raw ? (
        <p className="ds-muted">Loading the panel…</p>
      ) : (
        <>
          <div className="ds-top">
            <section className="ds-card ds-progress" aria-label="Progress">
              <p className="ds-big"><strong>{finished.length}</strong><span> of {target} {repeats ? 'sessions ' : ''}finished</span></p>
              <div className="ds-bar" role="progressbar" aria-valuenow={finished.length} aria-valuemin={0} aria-valuemax={target} aria-label="Panelists finished">
                <span style={{ width: `${pct}%` }} />
              </div>
              <ul className="ds-counts">
                <li><strong>{tasting.length}</strong> tasting now</li>
                <li><strong>{all.length}</strong> joined in total</li>
                {left > 0 && <li><strong>{left}</strong> left without finishing</li>}
              </ul>
              <p className="ds-muted">
                {finished.length >= target
                  ? 'Target reached. You can close the study whenever you’re ready.'
                  : eta !== null
                    ? `At this pace, about ${eta < 60 ? `${eta} min` : `${Math.floor(eta / 60)} h${eta % 60 ? ` ${eta % 60} min` : ''}`} to reach ${target}.`
                    : 'An estimate of the time left appears once a few panelists have finished.'}
              </p>
            </section>

            <section className="ds-card" aria-labelledby="tasting-title">
              <h2 id="tasting-title">Tasting now <span className="ds-muted">({tasting.length})</span></h2>
              {tasting.length === 0 ? (
                <p className="ds-muted">Nobody is mid-ballot. New panelists appear here as soon as they scan the QR code.</p>
              ) : (
                <ul className="ds-tasting">
                  {tasting.map((s) => {
                    const quiet = now - s.last >= QUIET
                    return (
                      <li key={s.id} className={quiet ? 'is-quiet' : ''}>
                        <span className="ds-pno">P{s.panelist_no}</span>
                        {isTriangle ? (
                          <span className="ds-round">Tasting cups <strong>{cupCodes(s.serving_order, samples).join(' · ')}</strong></span>
                        ) : (
                          <>
                            <span className="ds-round">
                              {s.done >= k ? 'Finishing up' : <>Sample {s.done + 1} of {k}{s.nextCode && <>: cup <strong>{s.nextCode}</strong></>}</>}
                            </span>
                            <span className="ds-dots" aria-hidden="true">
                              {Array.from({ length: k }, (_, i) => <i key={i} className={i < s.done ? 'on' : ''} />)}
                            </span>
                          </>
                        )}
                        <span className="ds-when">
                          {quiet ? `No answers for ${mins(now - s.last)} min. Check on them.` : `active ${ago(now - s.last)}`}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
              {tasting.some((s) => now - s.last >= QUIET) && (
                <p className="ds-muted">A quiet phone may just be offline: answers are saved on it and arrive when it reconnects.</p>
              )}
            </section>
          </div>

          <div className="ds-grid">
            <section className="ds-card" aria-labelledby="activity-title">
              <h2 id="activity-title">Latest activity</h2>
              {events.length === 0 ? (
                <p className="ds-muted">Waiting for the first panelist to scan the QR code.</p>
              ) : (
                <ol className="ds-feed">
                  {events.map((e, i) => (
                    <li key={i} className={e.kind === 'done' ? 'is-done' : ''}>
                      <span>{e.text}</span>
                      <time dateTime={new Date(e.t).toISOString()}>{ago(now - e.t)}</time>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="ds-card" aria-labelledby="makeup-title">
              <h2 id="makeup-title">Who has joined</h2>
              {ages.length + sexes.length === 0 ? (
                <p className="ds-muted">Age and sex counts appear here as people join.</p>
              ) : (
                <>
                  {[
                    { label: 'Age', rows: ages },
                    { label: 'Sex', rows: sexes },
                  ].map((group) =>
                    group.rows.length ? (
                      <div key={group.label} className="ds-makeup">
                        <h3>{group.label}</h3>
                        {group.rows.map(([name, n]) => (
                          <div key={name} className="ds-hbar">
                            <span className="ds-hbar-label">{name}</span>
                            <span className="ds-hbar-track"><span style={{ width: `${(n / maxBar) * 100}%` }} /></span>
                            <span className="ds-hbar-n">{n}</span>
                          </div>
                        ))}
                      </div>
                    ) : null,
                  )}
                  <p className="ds-muted">Use this to spot gaps in your panel while there’s still time to recruit.</p>
                </>
              )}
            </section>
          </div>

          {study.serving_mode === 'balanced' && finished.length > 0 && (
            <section className="ds-card" aria-labelledby="balance-title">
              <h2 id="balance-title">Serving balance</h2>
              <p className="ds-muted">How many finished panelists got each sample in each position. In a balanced design these numbers stay close.</p>
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead>
                    <tr>
                      <th scope="col">Sample</th>
                      {Array.from({ length: k }, (_, i) => <th key={i} scope="col">{['1st', '2nd', '3rd'][i] ?? `${i + 1}th`}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {samples.map((smp, si) => (
                      <tr key={smp.id}>
                        <th scope="row">{smp.name} <span className="ds-code">{smp.code}</span></th>
                        {balance[si].map((n, i) => <td key={i}>{n}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className={`ds-card ds-scores ${showScores ? 'is-open' : ''}`} aria-labelledby="scores-title">
            <div className="ds-card-head">
              <h2 id="scores-title">{isTriangle ? 'Preliminary result' : 'Preliminary scores'}</h2>
              {showScores && <button type="button" className="btn btn-ghost ds-small" onClick={() => setShowScores(false)}>{isTriangle ? 'Hide result' : 'Hide scores'}</button>}
            </div>
            {showScores && isTriangle && triangle ? (
              <p className="ds-triangle">
                <strong>{triangle.correct} of {triangle.n}</strong> finished panelist{triangle.n === 1 ? '' : 's'} picked the odd cup.{' '}
                <span className="ds-muted">
                  {triangle.need05 === null ? 'Too few panelists yet for a significance test.' : `With ${triangle.n} panelists, ${triangle.need05} correct are needed for p < 0.05.`} No final test until the study is closed.
                </span>
              </p>
            ) : !showScores || !scores ? (
              <>
                <p className="ds-muted">
                  Scores are hidden while the study is running. If you know which sample is winning, it can change how you serve, what you say or when you stop, and that can bias your results.
                </p>
                <button type="button" className="btn btn-ghost" onClick={() => setShowScores(true)}>{isTriangle ? 'Show preliminary result' : 'Show preliminary scores'}</button>
              </>
            ) : (
              <>
                <p className="ds-muted">Average scores from the {finished.length} finished panelist{finished.length === 1 ? '' : 's'}. No significance tests until the study is closed.</p>
                <div className="ds-table-wrap">
                  <table className="ds-table">
                    <thead>
                      <tr>
                        <th scope="col">Sample</th>
                        {scores.attrs.map((a) => <th key={a.id} scope="col">{a.label}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {samples.map((smp) => (
                        <tr key={smp.id}>
                          <th scope="row">{smp.name} <span className="ds-code">{smp.code}</span></th>
                          {scores.attrs.map((a) => {
                            const c = scores.cell(a.id, smp.id)
                            return <td key={a.id}>{c.n ? c.mean.toFixed(2) : '–'}</td>
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={askClose}
        title="Close this study?"
        confirmLabel="Close study"
        danger
        busy={busy}
        onConfirm={closeStudy}
        onCancel={() => setAskClose(false)}
      >
        <p>
          {finished.length} of {target} {repeats ? 'sessions' : 'panelists'} have finished{tasting.length ? `, and ${tasting.length} ${tasting.length === 1 ? 'is' : 'are'} still tasting (their remaining answers won’t be saved)` : ''}. After closing, the QR code stops working and no new answers are accepted. This can’t be undone.
        </p>
      </ConfirmDialog>
    </AppShell>
  )
}