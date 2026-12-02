import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell'
import ConfirmDialog from '../components/ConfirmDialog'
import { supabase } from '../lib/supabase'
import { savedTheme, setDarkMode, type Theme } from '../lib/theme'
import './Account.css'

type Role = 'student' | 'lecturer' | 'company'
type Defaults = {
  hedonic: '9-point hedonic' | '7-point hedonic' | '5-point hedonic'
  target_panel: number
  serving_mode: 'balanced' | 'same'
  posthoc: 'duncan' | 'tukey'
  rinse_between: boolean
  ask_age: boolean
  ask_sex: boolean
  consent_text: string
}
type Profile = { full_name: string; role: Role; institution: string; defaults: Defaults }

const START: Defaults = { hedonic: '9-point hedonic', target_panel: 60, serving_mode: 'balanced', posthoc: 'duncan', rinse_between: true, ask_age: true, ask_sex: true, consent_text: '' }

const ROLES: { value: Role; label: string }[] = [
  { value: 'student', label: 'Student' },
  { value: 'lecturer', label: 'Lecturer / researcher' },
  { value: 'company', label: 'Food company' },
]

const SECTIONS = [
  { id: 'profile', label: 'Profile' },
  { id: 'defaults', label: 'New study defaults' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'sign-in', label: 'Password & sign-in' },
  { id: 'delete', label: 'Delete account' },
]

function Segs<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="ac-segs" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="ac-switch">
      <span>{label}{hint && <small>{hint}</small>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

export default function Settings() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [saved, setSaved] = useState<Profile | null>(null)
  const [email, setEmail] = useState('')
  const [google, setGoogle] = useState(false)
  const [dark, setDark] = useState(() => savedTheme() === 'dark')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [askDelete, setAskDelete] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const navigate = useNavigate()

  // the side menu has the same switch: stay in step with it
  useEffect(() => {
    const onTheme = (e: Event) => setDark((e as CustomEvent<Theme>).detail === 'dark')
    window.addEventListener('sl-theme', onTheme)
    return () => window.removeEventListener('sl-theme', onTheme)
  }, [])

  useEffect(() => {
    let alive = true
    Promise.all([supabase.auth.getSession(), supabase.from('researchers').select('full_name, role, institution, defaults').maybeSingle()]).then(([s, r]) => {
      if (!alive) return
      const user = s.data.session?.user
      setEmail(user?.email ?? '')
      setGoogle(user?.app_metadata?.provider === 'google')
      const row = r.data as (Omit<Profile, 'defaults' | 'institution'> & { institution: string | null; defaults?: Partial<Defaults> }) | null
      const p: Profile = { full_name: row?.full_name ?? '', role: row?.role ?? 'student', institution: row?.institution ?? '', defaults: { ...START, ...(row?.defaults ?? {}) } }
      setProfile(p)
      setSaved(p)
    })
    return () => {
      alive = false
    }
  }, [])

  if (!profile) return <AppShell><p className="ac-muted">Loading settings…</p></AppShell>

  const dirty = JSON.stringify(profile) !== JSON.stringify(saved)
  const set = (patch: Partial<Profile>) => {
    setProfile({ ...profile, ...patch })
    setMessage('')
  }
  const setD = (patch: Partial<Defaults>) => set({ defaults: { ...profile.defaults, ...patch } })

  async function save() {
    if (!profile) return
    if (!profile.full_name.trim()) return setMessage('Your name can’t be empty.')
    const panel = Math.round(profile.defaults.target_panel)
    if (!(panel >= 2 && panel <= 2000)) return setMessage('Consumer panel size must be between 2 and 2000.')
    setBusy(true)
    const userId = (await supabase.auth.getSession()).data.session?.user.id ?? ''
    const clean: Profile = { ...profile, full_name: profile.full_name.trim(), institution: profile.institution.trim(), defaults: { ...profile.defaults, target_panel: panel, consent_text: profile.defaults.consent_text.trim() } }
    const { error } = await supabase
      .from('researchers')
      .update({ full_name: clean.full_name, role: clean.role, institution: clean.institution || null, defaults: clean.defaults })
      .eq('id', userId)
    setBusy(false)
    if (error) {
      return setMessage(/defaults/i.test(error.message) ? 'Run the 03_account.sql update in Supabase first, then save again.' : 'Couldn’t save. Check your connection and try again.')
    }
    setProfile(clean)
    setSaved(clean)
    setMessage('Saved ✓')
    window.setTimeout(() => setMessage(''), 2500)
  }

  async function deleteAccount() {
    setBusy(true)
    setDeleteError('')
    const { error } = await supabase.rpc('delete_my_account')
    if (error) {
      setBusy(false)
      return setDeleteError(/function|schema/i.test(error.message) ? 'Run the 03_account.sql update in Supabase first.' : 'Couldn’t delete your account. Check your connection and try again.')
    }
    // the login no longer exists: forget it on this device too
    await supabase.auth.signOut({ scope: 'local' })
    navigate('/', { replace: true })
  }

  return (
    <AppShell>
      <header className="ac-header">
        <div>
          <h1>Settings</h1>
          <p>Your profile, and the starting choices for every new study you create.</p>
        </div>
      </header>

      <div className="ac-settings">
        <nav className="ac-toc" aria-label="Settings sections">
          {SECTIONS.map((s) => <a key={s.id} href={`#${s.id}`}>{s.label}</a>)}
        </nav>

        <div className="ac-stack">
          <section id="profile" className="ac-card" aria-labelledby="profile-title">
            <h2 id="profile-title">Profile</h2>
            <div className="ac-form">
              <div className="field">
                <label htmlFor="full-name">Full name</label>
                <input id="full-name" autoComplete="name" value={profile.full_name} onChange={(e) => set({ full_name: e.target.value })} />
              </div>
              <div className="field">
                <span id="email-label" style={{ fontSize: 14, fontWeight: 600 }}>Email</span>
                <div className="ac-readonly" aria-labelledby="email-label">{email}</div>
              </div>
              <div className="field ac-wide">
                <label htmlFor="institution">University or company <span className="ac-muted">(optional)</span></label>
                <input id="institution" autoComplete="organization" placeholder="e.g. Federal University of Agriculture, Abeokuta" value={profile.institution} onChange={(e) => set({ institution: e.target.value })} />
                <span className="hint">Printed at the top of your serving sheets and cup labels.</span>
              </div>
              <div className="field ac-wide">
                <span style={{ fontSize: 14, fontWeight: 600 }}>I am a…</span>
                <Segs label="Your role" value={profile.role} options={ROLES} onChange={(role) => set({ role })} />
              </div>
            </div>
          </section>

          <section id="defaults" className="ac-card" aria-labelledby="defaults-title">
            <div className="ac-card-head">
              <h2 id="defaults-title">New study defaults</h2>
              <p className="ac-muted ac-small">Every new study starts with these. You can still change them in each study’s setup.</p>
            </div>
            <div className="ac-form">
              <div className="field">
                <label htmlFor="hedonic">Hedonic scale</label>
                <select id="hedonic" value={profile.defaults.hedonic} onChange={(e) => setD({ hedonic: e.target.value as Defaults['hedonic'] })}>
                  <option>9-point hedonic</option>
                  <option>7-point hedonic</option>
                  <option>5-point hedonic</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="panel">Consumer panel size</label>
                <input id="panel" type="number" inputMode="numeric" min={2} max={2000} value={profile.defaults.target_panel} onChange={(e) => setD({ target_panel: Number(e.target.value) || 0 })} />
              </div>
              <div className="field ac-wide">
                <span style={{ fontSize: 14, fontWeight: 600 }}>Serving order</span>
                <Segs label="Serving order" value={profile.defaults.serving_mode} options={[{ value: 'balanced', label: 'Balanced (Williams)' }, { value: 'same', label: 'Same for everyone' }]} onChange={(serving_mode) => setD({ serving_mode })} />
              </div>
              <div className="field ac-wide">
                <span style={{ fontSize: 14, fontWeight: 600 }}>Test for differences between means</span>
                <Segs label="Post-hoc test" value={profile.defaults.posthoc} options={[{ value: 'duncan', label: 'Duncan’s multiple range' }, { value: 'tukey', label: 'Tukey HSD' }]} onChange={(posthoc) => setD({ posthoc })} />
              </div>
              <div className="ac-switches ac-wide">
                <Switch label="Water rinse between samples" hint="Shows a water break screen between samples" checked={profile.defaults.rinse_between} onChange={(rinse_between) => setD({ rinse_between })} />
                <Switch label="Ask panelists’ age group" checked={profile.defaults.ask_age} onChange={(ask_age) => setD({ ask_age })} />
                <Switch label="Ask panelists’ sex" checked={profile.defaults.ask_sex} onChange={(ask_sex) => setD({ ask_sex })} />
              </div>
              <div className="field ac-wide">
                <label htmlFor="consent">Allergen note for panelists</label>
                <textarea id="consent" placeholder="e.g. Samples contain wheat, milk and groundnut." value={profile.defaults.consent_text} onChange={(e) => setD({ consent_text: e.target.value })} />
                <span className="hint">Shown on the phone before panelists agree to take part.</span>
              </div>
            </div>
          </section>

          <section id="appearance" className="ac-card" aria-labelledby="appearance-title">
            <h2 id="appearance-title">Appearance</h2>
            <div className="ac-switches">
              <Switch label="Dark mode" hint="Remembered on this device. Panelists’ phones always stay light." checked={dark} onChange={setDarkMode} />
            </div>
          </section>

          <section id="sign-in" className="ac-card" aria-labelledby="signin-title">
            <h2 id="signin-title">Password &amp; sign-in</h2>
            {google ? (
              <p className="ac-muted">You sign in with Google, so there’s no SensoryLab password to change.</p>
            ) : (
              <div className="ac-card-head">
                <p className="ac-muted" style={{ flexBasis: 'auto' }}>You sign in with your email and a password.</p>
                <Link to="/reset-password" className="btn btn-ghost">Change password</Link>
              </div>
            )}
          </section>

          <section id="delete" className="ac-card ac-danger" aria-labelledby="delete-title">
            <h2 id="delete-title">Delete account</h2>
            <p className="ac-muted">Deletes your account and everything in it: every study, all panelists’ answers and your templates. Download any results you need first. This can’t be undone.</p>
            <div>
              <button type="button" className="btn btn-ghost ac-danger-btn" onClick={() => { setTyped(''); setDeleteError(''); setAskDelete(true) }}>Delete my account…</button>
            </div>
          </section>

          {(dirty || message) && (
            <div className="ac-save" role="status">
              <span className="ac-muted ac-small">{message || 'You have unsaved changes'}</span>
              {dirty && (
                <>
                  <button type="button" className="btn btn-ghost" onClick={() => setProfile(saved)} disabled={busy}>Undo</button>
                  <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={askDelete}
        title="Delete your account?"
        confirmLabel="Delete my account"
        danger
        busy={busy}
        confirmDisabled={typed.trim().toUpperCase() !== 'DELETE'}
        onConfirm={deleteAccount}
        onCancel={() => setAskDelete(false)}
      >
        <p>This deletes <strong>{email}</strong> and everything in it: every study, all panelists’ answers, your templates and your trained panel. Live studies stop working straight away. This can’t be undone.</p>
        <div className="field">
          <label htmlFor="type-delete-account">Type DELETE to confirm</label>
          <input id="type-delete-account" autoComplete="off" autoCapitalize="characters" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </div>
        {deleteError && <p className="notice notice-error" role="alert">{deleteError}</p>}
      </ConfirmDialog>
    </AppShell>
  )
}