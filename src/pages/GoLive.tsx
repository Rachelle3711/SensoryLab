import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { supabase } from '../lib/supabase'
import AppShell from '../components/AppShell'
import ConfirmDialog from '../components/ConfirmDialog'
import PrintSheet from '../components/PrintSheet'
import { printSheet, useStudy } from '../lib/useStudy'
import { sessionsNeeded } from '../lib/study'
import './GoLive.css'

export default function GoLive() {
  const { id } = useParams()
  const { study, samples, attributeCount, loading, error, reload } = useStudy(id)

  const [qr, setQr] = useState('')
  const [joined, setJoined] = useState(0)
  const [finished, setFinished] = useState(0)
  const [ask, setAsk] = useState<'live' | 'close' | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [copied, setCopied] = useState(false)
  const [bigQr, setBigQr] = useState(false)

  const joinUrl = study?.join_code ? `${window.location.origin}/join/${study.join_code}` : ''

  // draw the QR code once the study has a join code
  useEffect(() => {
    if (!joinUrl) return
    QRCode.toDataURL(joinUrl, { width: 720, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#3A1517', light: '#FFFFFF' } }).then(setQr)
  }, [joinUrl])

  // count panelists every 10 seconds while the study is live
  useEffect(() => {
    if (!study || study.status === 'draft') return
    const count = async () => {
      const [all, done] = await Promise.all([
        supabase.from('panel_sessions').select('id', { count: 'exact', head: true }).eq('study_id', study.id),
        supabase.from('panel_sessions').select('id', { count: 'exact', head: true }).eq('study_id', study.id).not('completed_at', 'is', null),
      ])
      setJoined(all.count ?? 0)
      setFinished(done.count ?? 0)
    }
    count()
    if (study.status !== 'live') return
    const timer = window.setInterval(count, 10000)
    return () => window.clearInterval(timer)
  }, [study])

  // Esc closes the full-screen QR code
  useEffect(() => {
    if (!bigQr) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setBigQr(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [bigQr])

  async function setStatus(next: 'live' | 'closed') {
    if (!study) return
    setBusy(true)
    setActionError('')
    const { error } = await supabase.from('studies').update({ status: next }).eq('id', study.id)
    setBusy(false)
    setAsk(null)
    if (error) return setActionError(`Couldn’t update the study: ${error.message}`)
    await reload()
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(joinUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setActionError('Couldn’t copy. Select the link and copy it by hand.')
    }
  }

  if (loading) return <AppShell><p className="gl-muted">Loading…</p></AppShell>
  if (error || !study) {
    return (
      <AppShell>
        <p className="notice notice-error" role="alert">{error}</p>
        <Link to="/studies" className="btn btn-ghost" style={{ marginTop: 16 }}>← Back to My studies</Link>
      </AppShell>
    )
  }

  const isTriangle = study.family === 'discriminative'
  const coded = isTriangle
    ? samples.length === 2 && samples.every((s) => s.code && s.code_b)
    : samples.length >= 2 && samples.every((s) => s.code)
  const checks = [
    {
      ok: coded,
      text: isTriangle ? '2 samples, each with two blinding codes' : `${samples.length} samples with blinding codes`,
      need: isTriangle
        ? samples.length !== 2 ? 'A triangle test needs exactly 2 samples' : 'Run the 02_triangle.sql update in Supabase to give each sample a second code'
        : 'Add at least 2 samples',
    },
    { ok: attributeCount > 0, text: `${attributeCount} question${attributeCount === 1 ? '' : 's'} for panelists`, need: 'Add at least 1 attribute' },
    { ok: study.consent_text.trim().length > 0, text: 'Consent and allergen notice written', need: 'No consent or allergen notice yet (recommended)', optional: true },
  ]
  const canGoLive = checks.every((c) => c.ok || c.optional)
  const target = sessionsNeeded(study)
  const repeats = target > study.target_panel
  const pct = Math.min(100, Math.round((finished / target) * 100))

  return (
    <AppShell>
      <header className="gl-header">
        <div>
          <nav aria-label="Breadcrumb" className="gl-crumbs">
            <Link to="/studies">My studies</Link> / <Link to={`/studies/${study.id}/edit`}>{study.title}</Link> / {study.status === 'draft' ? 'Go live' : 'QR code'}
          </nav>
          <div className="gl-title-row">
            <h1>{study.status === 'draft' ? 'Ready to go live?' : study.title}</h1>
            {study.status === 'live' && <span className="gl-live"><span className="gl-pulse" />Live</span>}
            {study.status === 'closed' && <span className="gl-closed">Closed</span>}
          </div>
        </div>
        <div className="gl-header-actions">
          <Link to={`/studies/${study.id}/codes`} className="btn btn-ghost">Codes &amp; serving order</Link>
          {study.status === 'live' && <Link to={`/studies/${study.id}/dashboard`} className="btn btn-primary">Live dashboard</Link>}
          {study.status === 'closed' && <Link to={`/studies/${study.id}/results`} className="btn btn-primary">Results</Link>}
        </div>
      </header>

      {actionError && <p className="notice notice-error" role="alert">{actionError}</p>}

      {/* ── draft: checklist and go-live button ── */}
      {study.status === 'draft' && (
        <section className="gl-card gl-ready">
          <ul className="gl-checks">
            {checks.map((c) => (
              <li key={c.text} className={c.ok ? 'is-ok' : c.optional ? 'is-warn' : 'is-bad'}>
                <span className="gl-check-icon" aria-hidden="true">{c.ok ? '✓' : c.optional ? '!' : '×'}</span>
                {c.ok ? c.text : c.need}
              </li>
            ))}
          </ul>
          <p className="gl-muted">
            Going live creates the QR code and join code. From then on, samples, questions and serving order are locked so every panelist gets the same test.
          </p>
          <div className="gl-ready-actions">
            {!canGoLive && <Link to={`/studies/${study.id}/edit`} className="btn btn-ghost">Finish the study setup</Link>}
            <button type="button" className="btn btn-primary" disabled={!canGoLive} onClick={() => setAsk('live')}>Go live</button>
          </div>
        </section>
      )}

      {/* ── live or closed: QR code and progress ── */}
      {study.status !== 'draft' && (
        <div className="gl-layout">
          <section className="gl-card gl-qr-card" aria-label="Join code">
            {study.status === 'live' ? (
              <>
                <h2>Panelists scan this to join</h2>
                <div className="gl-qr" role="img" aria-label={`QR code for ${joinUrl}`}>
                  {qr ? <img src={qr} alt="" /> : <span className="gl-muted">Making QR code…</span>}
                </div>
                <p className="gl-or">or go to <strong>{window.location.host}/join</strong> and type</p>
                <p className="gl-code">{study.join_code}</p>
                <div className="gl-qr-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setBigQr(true)}>Show full screen</button>
                  <button type="button" className="btn btn-ghost" onClick={() => printSheet('poster')}>Print A4 poster</button>
                  <button type="button" className="btn btn-ghost" onClick={copyLink} aria-live="polite">{copied ? 'Link copied ✓' : 'Copy link'}</button>
                </div>
              </>
            ) : (
              <>
                <h2>This study is closed</h2>
                <p className="gl-muted">The QR code no longer works and no new answers are accepted.</p>
                <Link to={`/studies/${study.id}/results`} className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>See the results</Link>
              </>
            )}
          </section>

          <aside className="gl-side">
            <section className="gl-card">
              <h2>Panel progress</h2>
              <p className="gl-big"><strong>{finished}</strong> of {target} {repeats ? 'sessions ' : ''}finished</p>
              <div className="gl-bar" role="progressbar" aria-valuenow={finished} aria-valuemin={0} aria-valuemax={target} aria-label="Panelists finished">
                <span style={{ width: `${pct}%` }} />
              </div>
              <p className="gl-muted">{joined} joined so far{study.status === 'live' ? ' · updates every 10 seconds' : ''}</p>
              {study.status === 'live' && (
                <Link to={`/studies/${study.id}/dashboard`} className="gl-dash-link">Open live dashboard →</Link>
              )}
            </section>

            {study.status === 'live' && (
              <>
                <section className="gl-card">
                  <h2>Before panelists arrive</h2>
                  <ul className="gl-todo">
                    <li><label><input type="checkbox" />Cups labelled with the codes</label></li>
                    <li><label><input type="checkbox" />Serving sheet printed</label></li>
                    {study.rinse_between && <li><label><input type="checkbox" />Water for rinsing between samples</label></li>}
                    <li><label><input type="checkbox" />QR code on the wall or screen</label></li>
                  </ul>
                </section>
                <section className="gl-card gl-close">
                  <p className="gl-muted">Stop accepting answers when your panel is done.</p>
                  <button type="button" className="btn gl-close-btn" onClick={() => setAsk('close')}>Close study</button>
                </section>
              </>
            )}
          </aside>
        </div>
      )}

      {/* ── full-screen QR for a projector ── */}
      {bigQr && (
        <div className="gl-full" role="dialog" aria-modal="true" aria-label="QR code, full screen">
          <button type="button" className="gl-full-close" onClick={() => setBigQr(false)} aria-label="Close full screen">×</button>
          <p className="gl-full-title">{study.title}</p>
          {qr && <img src={qr} alt={`QR code for ${joinUrl}`} />}
          <p className="gl-full-code">{study.join_code}</p>
          <p className="gl-full-hint">Scan with your phone camera to take part</p>
        </div>
      )}

      <ConfirmDialog
        open={ask === 'live'}
        title="Go live now?"
        confirmLabel="Go live"
        busy={busy}
        onConfirm={() => setStatus('live')}
        onCancel={() => setAsk(null)}
      >
        <p>Panelists will be able to join with the QR code straight away.</p>
        <ul>
          <li>Samples, questions and serving order will be locked.</li>
          <li>Print your cup labels and serving sheet first if you haven’t.</li>
        </ul>
      </ConfirmDialog>

      <ConfirmDialog
        open={ask === 'close'}
        title="Close this study?"
        confirmLabel="Close study"
        danger
        busy={busy}
        onConfirm={() => setStatus('closed')}
        onCancel={() => setAsk(null)}
      >
        <p>{finished} of {target} {repeats ? 'sessions' : 'panelists'} have finished. After closing, the QR code stops working and no new answers are accepted. This can’t be undone.</p>
      </ConfirmDialog>

      <PrintSheet name="poster">
        <div className="pst-poster">
          <h1>Taste test: {study.title}</h1>
          {qr && <img src={qr} alt="" />}
          <p className="pst-code">{study.join_code}</p>
          <p>Scan with your phone camera, or go to {window.location.host}/join and type the code.</p>
        </div>
      </PrintSheet>
    </AppShell>
  )
}