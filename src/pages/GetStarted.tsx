import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Logo from '../components/Logo'
import './GetStarted.css'
import EyeIcon from '../components/EyeIcon'

type Mode = 'signup' | 'login' | 'forgot'
type Role = 'student' | 'lecturer' | 'company'
type FieldName = 'name' | 'email' | 'password'
type FieldErrors = Partial<Record<FieldName, string>>

const ROLES: { value: Role; label: string }[] = [
  { value: 'student', label: 'Student' },
  { value: 'lecturer', label: 'Lecturer / researcher' },
  { value: 'company', label: 'Food company' },
]

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Checks one field and returns its error message, or '' when it's fine. */
function checkField(field: FieldName, value: string, isSignup: boolean): string {
  const v = field === 'password' ? value : value.trim()
  if (field === 'name') {
    if (!v) return 'Enter your full name.'
    if (v.length < 2) return 'Your name looks too short.'
  }
  if (field === 'email') {
    if (!v) return 'Enter your email address.'
    if (!EMAIL_PATTERN.test(v)) return 'Enter a valid email address, like name@university.edu.ng'
  }
  if (field === 'password') {
    if (!v) return 'Enter your password.'
    if (isSignup && v.length < 8) return 'Use at least 8 characters.'
  }
  return ''
}

/** Turns Supabase's error messages into plain words, and says which field they belong to. */
function serverError(message: string): { field?: FieldName; text: string } {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return { text: 'That email and password don’t match. Check them and try again.' }
  if (m.includes('email not confirmed')) return { text: 'Please confirm your email first. Check your inbox for the link we sent.' }
  if (m.includes('already registered')) return { field: 'email', text: 'An account with this email already exists. Switch to Log in.' }
  if (m.includes('email') && (m.includes('invalid') || m.includes('validate'))) return { field: 'email', text: 'Enter a valid email address, like name@university.edu.ng' }
  if (m.includes('password')) return { field: 'password', text: 'Use at least 8 characters.' }
  if (m.includes('rate limit')) return { text: 'Too many tries in a short time. Wait a few minutes and try again.' }
  if (m.includes('fetch')) return { text: 'Can’t reach SensoryLab. Check your internet connection.' }
  return { text: message }
}

function ErrorIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5h.01" />
    </svg>
  )
}

/** Asks Supabase whether "Continue with Google" has been switched on, so the button only shows when it works. */
async function googleEnabled(): Promise<boolean> {
  try {
    const url = import.meta.env.VITE_SUPABASE_URL
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: import.meta.env.VITE_SUPABASE_KEY } })
    if (!res.ok) return false
    const settings = (await res.json()) as { external?: Record<string, boolean> }
    return Boolean(settings.external?.google)
  } catch {
    return false
  }
}

/** After Google (or an email link) sends someone back with an error, it is in the address after #. */
function errorFromRedirect(): string {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const query = new URLSearchParams(window.location.search)
  const code = hash.get('error') ?? query.get('error')
  if (!code) return ''
  const detail = (hash.get('error_description') ?? query.get('error_description') ?? '').replace(/\+/g, ' ')
  if (code === 'access_denied' && /cancel|denied/i.test(detail)) return 'Google sign-in was cancelled. You can try again or use your email.'
  if (/expired|invalid/i.test(detail)) return 'That link has expired or was already used. Log in, or ask for a new link.'
  return `Sign-in didn’t finish: ${detail || code}. Please try again.`
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

export default function GetStarted() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/studies'

  const asked = params.get('mode')
  const mode: Mode = asked === 'login' || asked === 'forgot' ? asked : 'signup'
  const isSignup = mode === 'signup'
  const isForgot = mode === 'forgot'

  const [values, setValues] = useState<Record<FieldName, string>>({ name: '', email: '', password: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [role, setRole] = useState<Role>('student')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState(errorFromRedirect)
  const [notice, setNotice] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [google, setGoogle] = useState(false)

  useEffect(() => {
    let alive = true
    googleEnabled().then((on) => alive && setGoogle(on))
    // an error from Google sits in the address bar; clear it so a refresh doesn't show it again
    if (window.location.hash.includes('error')) window.history.replaceState(null, '', window.location.pathname + window.location.search)
    return () => {
      alive = false
    }
  }, [])

  const inputs = {
    name: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
  }

  const fields: FieldName[] = isSignup ? ['name', 'email', 'password'] : isForgot ? ['email'] : ['email', 'password']

  function switchMode(next: Mode) {
    setParams(next === 'signup' ? {} : { mode: next }, { replace: true })
    setErrors({})
    setFormError('')
    setNotice('')
  }

  function handleChange(field: FieldName, value: string) {
    setValues((v) => ({ ...v, [field]: value }))
    setFormError('')
    // once a field is showing an error, re-check it as they type so it clears the moment it's fixed
    if (errors[field]) setErrors((e) => ({ ...e, [field]: checkField(field, value, isSignup) }))
  }

  function handleBlur(field: FieldName) {
    // don't nag about a field they haven't typed in yet
    if (values[field] === '') return
    setErrors((e) => ({ ...e, [field]: checkField(field, values[field], isSignup) }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    setNotice('')

    const found: FieldErrors = {}
    for (const f of fields) {
      const msg = checkField(f, values[f], isSignup)
      if (msg) found[f] = msg
    }
    setErrors(found)
    const firstBad = fields.find((f) => found[f])
    if (firstBad) {
      inputs[firstBad].current?.focus()
      return
    }

    setBusy(true)
    const email = values.email.trim()
    if (isForgot) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
      setBusy(false)
      if (error) return showServerError(error.message)
      setNotice(`If there’s a SensoryLab account for ${email}, a reset link is on its way. Check your inbox and spam folder. The link works for one hour.`)
      return
    }
    if (isSignup) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password: values.password,
        options: {
          data: { full_name: values.name.trim(), role },
          emailRedirectTo: `${window.location.origin}/studies`,
        },
      })
      setBusy(false)
      if (error) return showServerError(error.message)
      if (data.session) {
        navigate('/studies', { replace: true })
      } else {
        setNotice(`Almost there. We sent a confirmation link to ${email}. Open it to finish setting up your lab.`)
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password: values.password })
      setBusy(false)
      if (error) return showServerError(error.message)
      navigate(from, { replace: true })
    }
  }

  function showServerError(message: string) {
    const { field, text } = serverError(message)
    if (field) {
      setErrors((e) => ({ ...e, [field]: text }))
      inputs[field].current?.focus()
    } else {
      setFormError(text)
    }
  }

  async function continueWithGoogle() {
    setFormError('')
    setBusy(true)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      // come back to this page; once signed in it moves on to My studies by itself
      options: { redirectTo: `${window.location.origin}/get-started?mode=login` },
    })
    if (error) {
      setBusy(false)
      showServerError(error.message)
    }
  }

  /** Props shared by every text box: wires up the red border and the message underneath. */
  function fieldProps(field: FieldName) {
    return {
      id: field,
      ref: inputs[field],
      value: values[field],
      onChange: (e: ChangeEvent<HTMLInputElement>) => handleChange(field, e.target.value),
      onBlur: () => handleBlur(field),
      'aria-invalid': errors[field] ? true : undefined,
      'aria-describedby': errors[field] ? `${field}-error` : undefined,
    }
  }

  function fieldError(field: FieldName) {
    if (!errors[field]) return null
    return (
      <p id={`${field}-error`} className="field-error">
        <ErrorIcon />
        {errors[field]}
      </p>
    )
  }

  return (
    <div className="gs">
      <span className="gs-dots" aria-hidden="true" />
      <span className="gs-grain gs-grain-1" aria-hidden="true" />
      <span className="gs-grain gs-grain-2" aria-hidden="true" />
      <span className="gs-grain gs-grain-3" aria-hidden="true" />

      <header className="gs-bar">
        <div className="gs-header">
          <Link to="/" className="gs-brand" aria-label="SensoryLab home">
            <Logo size={32} onDark />
            <span>SensoryLab</span>
          </Link>
          <Link to="/" className="gs-back">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            Back to home
          </Link>
        </div>
      </header>

      <main className="gs-main">
        {/* left: why sign up */}
        <section className="gs-pitch" aria-label="Why SensoryLab">
          <span className="gs-free"><span>Free</span>while SensoryLab is in early access</span>
          <p className="gs-pitch-title">{isSignup ? <>Your first taste panel, <em>without the paper.</em></> : <>Your studies are <em>right where you left them.</em></>}</p>
          <ul>
            <li><Tick />Build a test in about ten minutes</li>
            <li><Tick />Panelists join with one QR code</li>
            <li><Tick />Results with Duncan letters and an SPSS file</li>
          </ul>
        </section>

        {/* right: Ire leaning on the form */}
        <div className="gs-stage">
          <div className="gs-ire">
            <div className="gs-bubble" role="status" key={mode}>{isSignup ? 'Welcome to SensoryLab!' : isForgot ? 'No worries, it happens to all of us!' : 'Good to see you again!'}</div>
            <svg className="gs-star gs-star-1" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="#7FD6C9" /></svg>
            <svg className="gs-star gs-star-2" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="#F4F1EC" /></svg>
            <img
              src="/ire/ire-lean.webp"
              width={264}
              height={732}
              alt="Ire, the SensoryLab food scientist, leaning on the sign-up card with her arms folded and a big smile"
            />
          </div>

          <form className="gs-card" onSubmit={handleSubmit} noValidate aria-label={isSignup ? 'Create your account' : isForgot ? 'Reset your password' : 'Log in'}>
            <div className="gs-titles">
              <h1>{isSignup ? 'Let’s set up your lab' : isForgot ? 'Reset your password' : 'Welcome back'}</h1>
              <p>
                {isSignup
                  ? 'Your first study takes about ten minutes.'
                  : isForgot
                    ? 'Type the email you signed up with and we’ll send you a link to choose a new password.'
                    : 'Log in to your studies and results.'}
              </p>
            </div>

            {isForgot ? (
              <button type="button" className="gs-back-link" onClick={() => switchMode('login')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
                Back to log in
              </button>
            ) : (
              <div className="gs-tabs" role="tablist" aria-label="Account" data-mode={mode}>
                <button type="button" role="tab" aria-selected={isSignup} onClick={() => switchMode('signup')}>Get started</button>
                <button type="button" role="tab" aria-selected={!isSignup} onClick={() => switchMode('login')}>Log in</button>
              </div>
            )}

            {google && !isForgot && (
              <>
                <button type="button" className="gs-google" onClick={continueWithGoogle} disabled={busy}>
                  <GoogleIcon />
                  Continue with Google
                </button>
                <p className="gs-or"><span>or use your email</span></p>
              </>
            )}

            {isSignup && (
              <div className="field gs-appear">
                <label htmlFor="name">Full name</label>
                <input {...fieldProps('name')} autoComplete="name" placeholder="Adaeze Okafor" />
                {fieldError('name')}
              </div>
            )}

            <div className="field">
              <label htmlFor="email">Email</label>
              <input {...fieldProps('email')} type="email" inputMode="email" autoComplete="email" placeholder="you@university.edu.ng" />
              {fieldError('email')}
            </div>

            {!isForgot && (
            <div className="field">
              <div className="gs-label-row">
                <label htmlFor="password">Password</label>
                {!isSignup && <button type="button" className="gs-forgot" onClick={() => switchMode('forgot')}>Forgot password?</button>}
              </div>
              <div className="gs-password">
                <input
                  {...fieldProps('password')}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  placeholder={isSignup ? 'At least 8 characters' : 'Your password'}
                />
                <button type="button" className="gs-show" onClick={() => setShowPassword((v) => !v)} aria-pressed={showPassword} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  <EyeIcon open={!showPassword} />
                </button>
              </div>
              {fieldError('password')}
            </div>
            )}

            {isSignup && (
              <fieldset className="gs-roles gs-appear">
                <legend>I am a…</legend>
                <div role="radiogroup" aria-label="Your role">
                  {ROLES.map((r) => (
                    <button key={r.value} type="button" role="radio" aria-checked={role === r.value} onClick={() => setRole(r.value)}>
                      {r.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {formError && <p className="notice notice-error" role="alert">{formError}</p>}
            {notice && <p className="notice notice-ok" role="status">{notice}</p>}

            <button type="submit" className="gs-submit" disabled={busy}>
              {busy ? 'Please wait…' : isSignup ? 'Create account' : isForgot ? 'Send reset link' : 'Log in'}
              {!busy && (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#7FD6C9" strokeWidth="2.4" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              )}
            </button>

            <p className="gs-foot">
              {isSignup ? (
                'By continuing you agree to the Terms and Privacy Policy.'
              ) : isForgot ? (
                google ? 'Signed up with Google? You don’t need a password. Go back and choose Continue with Google.' : 'The link opens a page where you choose a new password.'
              ) : (
                <>New here? <button type="button" className="gs-link" onClick={() => switchMode('signup')}>Get started</button></>
              )}
            </p>
          </form>
        </div>
      </main>
    </div>
  )
}

function Tick() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#7FD6C9" strokeWidth="2.6" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
  )
}