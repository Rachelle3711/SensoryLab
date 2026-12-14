import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell'
import ConfirmDialog from '../components/ConfirmDialog'
import { everyRow, supabase } from '../lib/supabase'
import './Account.css'

type StudyLite = { id: string; title: string; family: 'affective' | 'discriminative' | 'descriptive'; status: 'draft' | 'live' | 'closed'; created_at: string }
type SessionLite = { id: string; study_id: string; panelist_id: string | null; age_group: string | null; sex: string | null; consented_at: string; completed_at: string | null }
type Member = { id: string; code: string | null; name: string; note: string }

const FAMILY: Record<StudyLite['family'], string> = { affective: 'Consumer', discriminative: 'Triangle', descriptive: 'QDA' }
const STATUS: Record<StudyLite['status'], string> = { draft: 'Draft', live: 'Live', closed: 'Closed' }

/** Middle value, so one forgotten phone doesn't make everyone look slow. */
function median(values: number[]) {
  if (!values.length) return null
  const v = [...values].sort((a, b) => a - b)
  const m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

/** The next free panel ID: T01, T02 … */
function nextCode(members: Member[]) {
  const used = new Set(members.map((m) => m.code))
  for (let i = 1; i < 1000; i++) {
    const c = `T${String(i).padStart(2, '0')}`
    if (!used.has(c)) return c
  }
  return ''
}

const minutes = (ms: number | null) => (ms === null ? '–' : `${Math.max(1, Math.round(ms / 60000))} min`)

function countBy(values: (string | null)[]) {
  const m = new Map<string, number>()
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1)
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
}

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export default function Panelists() {
  const [studies, setStudies] = useState<StudyLite[] | null>(null)
  const [sessions, setSessions] = useState<SessionLite[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [error, setError] = useState('')
  const [rosterReady, setRosterReady] = useState(true)

  // add / remove a trained panelist
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ code: '', name: '', note: '' })
  const [removing, setRemoving] = useState<Member | null>(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')

  function openAdd() {
    setForm({ code: nextCode(members), name: '', note: '' })
    setFormError('')
    setAdding(true)
  }

  async function addMember() {
    const code = form.code.trim().toUpperCase()
    const name = form.name.trim()
    if (!/^[A-Z0-9]{1,6}$/.test(code)) return setFormError('Use 1 to 6 letters or numbers for the panel ID, like T07.')
    if (!name) return setFormError('Type the panelist’s name.')
    if (members.some((m) => m.code === code)) return setFormError(`${code} is already on your panel. Choose another ID.`)
    setBusy(true)
    setFormError('')
    const { data, error: err } = await supabase.from('panelists').insert({ code, name, note: form.note.trim() }).select('id, code, name, note').single()
    setBusy(false)
    if (err) return setFormError(/code|column/i.test(err.message) ? 'Run the 03_account.sql update in Supabase first.' : 'Couldn’t add them. Check your connection and try again.')
    setMembers((list) => [...list, data as Member].sort((a, b) => (a.code ?? '').localeCompare(b.code ?? '')))
    setAdding(false)
  }

  async function removeMember() {
    if (!removing) return
    setBusy(true)
    // kept in the records (their past sessions still point to them), just taken off the panel
    const { error: err } = await supabase.from('panelists').update({ active: false }).eq('id', removing.id)
    setBusy(false)
    if (err) return setFormError('Couldn’t remove them. Check your connection and try again.')
    setMembers((list) => list.filter((m) => m.id !== removing.id))
    setRemoving(null)
  }

  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('studies').select('id, title, family, status, created_at').order('created_at', { ascending: false }),
      // page by page: Supabase returns at most 1000 rows per request
      everyRow<SessionLite>((a, b) =>
        supabase.from('panel_sessions').select('id, study_id, panelist_id, age_group, sex, consented_at, completed_at').order('id').range(a, b),
      ).then(
        (data) => ({ data, error: null }),
        (error: unknown) => ({ data: [] as SessionLite[], error }),
      ),
      supabase.from('panelists').select('id, code, name, note').eq('active', true).order('code'),
    ]).then(([st, se, me]) => {
      if (!alive) return
      if (st.error || se.error) return setError('We couldn’t load your panelists. Check your connection and refresh the page.')
      setStudies(st.data as StudyLite[])
      setSessions(se.data)
      // before 03_account.sql has been run the roster has no panel IDs yet
      setRosterReady(!me.error)
      setMembers(me.error ? [] : (me.data as Member[]))
    })
    return () => {
      alive = false
    }
  }, [])

  const view = useMemo(() => {
    const finished = sessions.filter((s) => s.completed_at)
    const took = finished.map((s) => Date.parse(s.completed_at!) - Date.parse(s.consented_at)).filter((ms) => ms > 0 && ms < 3 * 3600_000)
    const byStudy = (studies ?? [])
      .filter((st) => st.status !== 'draft')
      .map((st) => {
        const mine = sessions.filter((s) => s.study_id === st.id)
        const done = mine.filter((s) => s.completed_at)
        const t = median(done.map((s) => Date.parse(s.completed_at!) - Date.parse(s.consented_at)).filter((ms) => ms > 0 && ms < 3 * 3600_000))
        return { study: st, joined: mine.length, finished: done.length, time: t }
      })
    const roster = members.map((m) => {
      const mine = sessions.filter((s) => s.panelist_id === m.id)
      const last = mine.map((s) => s.consented_at).sort().at(-1)
      return { ...m, sessions: mine.length, last: last ? shortDate(last) : null }
    })
    return {
      joined: sessions.length,
      finished: finished.length,
      rate: sessions.length ? Math.round((finished.length / sessions.length) * 100) : 0,
      time: median(took),
      ages: countBy(sessions.map((s) => s.age_group)),
      sexes: countBy(sessions.map((s) => s.sex)),
      byStudy,
      roster,
    }
  }, [studies, sessions, members])

  if (error) return <AppShell><p className="notice notice-error" role="alert">{error}</p></AppShell>
  if (!studies) return <AppShell><p className="ac-muted">Loading panelists…</p></AppShell>

  const maxBar = Math.max(1, ...view.ages.map((a) => a[1]), ...view.sexes.map((a) => a[1]))

  return (
    <AppShell>
      <header className="ac-header">
        <div>
          <h1>Panelists</h1>
          <p>Everyone who has tasted for you, across all your studies. Consumer panelists stay anonymous: you see counts, never names.</p>
        </div>
      </header>

      <div className="ac-stack">
        <ul className="ac-tiles">
          <li><strong>{view.joined}</strong><span>joined a study</span></li>
          <li><strong>{view.finished}</strong><span>finished every sample</span></li>
          <li><strong>{view.rate}<small>%</small></strong><span>finish rate</span></li>
          <li><strong>{minutes(view.time)}</strong><span>typical time to finish</span></li>
        </ul>

        <div className="ac-grid">
          <section className="ac-card" aria-labelledby="who-title">
            <h2 id="who-title">Who has taken part</h2>
            {view.ages.length + view.sexes.length === 0 ? (
              <p className="ac-muted">Age and sex appear here once panelists join a study that asks for them.</p>
            ) : (
              [
                { label: 'Age group', rows: view.ages },
                { label: 'Sex', rows: view.sexes },
              ].map((g) =>
                g.rows.length ? (
                  <div key={g.label} className="ac-bars">
                    <h3>{g.label}</h3>
                    {g.rows.map(([name, n]) => (
                      <div key={name} className="ac-bar">
                        <span>{name}</span>
                        <span className="ac-bar-track"><span style={{ width: `${(n / maxBar) * 100}%` }} /></span>
                        <b>{n}</b>
                      </div>
                    ))}
                  </div>
                ) : null,
              )
            )}
            <p className="ac-muted ac-small">Counts people each time they join, so someone who tasted in two studies is counted twice.</p>
          </section>

          <section className="ac-card" aria-labelledby="trained-title">
            <div className="ac-card-head">
              <h2 id="trained-title">Trained panel</h2>
              <button type="button" className="btn btn-ghost" onClick={openAdd} disabled={!rosterReady}>+ Add member</button>
              <p className="ac-muted ac-small">
                For QDA. Each trained panelist gets a panel ID and types it when they join, so their scores line up across sessions and replicates.
              </p>
            </div>
            {!rosterReady ? (
              <p className="ac-muted">Run the 03_account.sql update in Supabase to switch on the trained panel.</p>
            ) : view.roster.length === 0 ? (
              <p className="ac-muted">No trained panel yet. Add the people you train for descriptive tests.</p>
            ) : (
              <div className="ac-table-wrap">
                <table className="ac-table">
                  <thead>
                    <tr><th scope="col">ID</th><th scope="col">Name</th><th scope="col" className="ac-num">Sessions</th><th scope="col" className="ac-hide-phone">Last tasted</th><th scope="col"><span className="sr-only">Remove</span></th></tr>
                  </thead>
                  <tbody>
                    {view.roster.map((m) => (
                      <tr key={m.id}>
                        <td><span className="ac-code">{m.code ?? '–'}</span></td>
                        <th scope="row">{m.name || '–'}{m.note && <span className="ac-muted ac-small"> · {m.note}</span>}</th>
                        <td className="ac-num">{m.sessions}</td>
                        <td className="ac-hide-phone ac-muted">{m.last ?? 'Not yet'}</td>
                        <td className="ac-num">
                          <button type="button" className="ac-row-btn" aria-label={`Remove ${m.name || m.code} from the panel`} title="Remove from the panel" onClick={() => { setFormError(''); setRemoving(m) }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <section className="ac-card" aria-labelledby="by-study-title">
          <h2 id="by-study-title">By study</h2>
          {view.byStudy.length === 0 ? (
            <p className="ac-muted">Once a study goes live, its panel shows up here.</p>
          ) : (
            <div className="ac-table-wrap">
              <table className="ac-table">
                <thead>
                  <tr>
                    <th scope="col">Study</th>
                    <th scope="col" className="ac-hide-phone">Test</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="ac-num">Joined</th>
                    <th scope="col" className="ac-num">Finished</th>
                    <th scope="col" className="ac-num ac-hide-phone">Typical time</th>
                  </tr>
                </thead>
                <tbody>
                  {view.byStudy.map(({ study, joined, finished, time }) => (
                    <tr key={study.id}>
                      <th scope="row"><Link to={`/studies/${study.id}/${study.status === 'live' ? 'dashboard' : 'results'}`}>{study.title}</Link></th>
                      <td className="ac-hide-phone ac-muted">{FAMILY[study.family]}</td>
                      <td><span className={study.status === 'live' ? 'ac-status ac-status-live' : 'ac-status'}>{STATUS[study.status]}</span></td>
                      <td className="ac-num">{joined}</td>
                      <td className="ac-num">{finished}</td>
                      <td className="ac-num ac-hide-phone">{minutes(time)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog open={adding} title="Add to your trained panel" confirmLabel="Add panelist" busy={busy} onConfirm={addMember} onCancel={() => setAdding(false)}>
        <p>Give them this ID. They type it when they join a QDA study, so their scores line up across sessions.</p>
        <div className="field">
          <label htmlFor="m-code">Panel ID</label>
          <input id="m-code" autoComplete="off" maxLength={6} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} />
        </div>
        <div className="field">
          <label htmlFor="m-name">Name</label>
          <input id="m-name" autoComplete="off" placeholder="e.g. Chiamaka Eze" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="m-note">Note <span className="ac-muted">(optional)</span></label>
          <input id="m-note" autoComplete="off" placeholder="e.g. Lead panelist" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </div>
        {formError && <p className="notice notice-error" role="alert">{formError}</p>}
      </ConfirmDialog>

      <ConfirmDialog open={removing !== null} title={`Remove ${removing?.name || removing?.code || ''}?`} confirmLabel="Remove" danger busy={busy} onConfirm={removeMember} onCancel={() => setRemoving(null)}>
        <p>{removing?.code} stops working for new QDA sessions. Their past scores stay in your results.</p>
        {formError && <p className="notice notice-error" role="alert">{formError}</p>}
      </ConfirmDialog>
    </AppShell>
  )
}