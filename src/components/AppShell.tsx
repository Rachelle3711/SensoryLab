import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import ConfirmDialog from './ConfirmDialog'
import Logo from './Logo'
import { savedTheme, setDarkMode, type Theme } from '../lib/theme'
import { googlePhoto, PROFILE_EVENT, type ProfileEventDetail } from '../lib/avatar'
import './AppShell.css'

type Item = { label: string; to?: string; icon: ReactNode; soon?: boolean; end?: boolean }

const ICONS = {
  studies: <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3" />,
  add: <path d="M12 5v14M5 12h14" />,
  panelists: <path d="M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" />,
  templates: <path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 8h8M8 12h8M8 16h5" />,
  settings: <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />,
  help: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" />,
  home: <path d="M3 11 12 4l9 7M5 10v10h14V10" />,
  signout: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  back: <path d="M15 18l-6-6 6-6" />,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
}

const WORKSPACE: Item[] = [
  { label: 'My studies', to: '/studies', icon: ICONS.studies, end: true },
  { label: 'New study', to: '/studies/new', icon: ICONS.add, end: true },
 { label: 'Panelists', to: '/panelists', icon: ICONS.panelists, end: true },
{ label: 'Templates', to: '/templates', icon: ICONS.templates, end: true },
]
const ACCOUNT: Item[] = [
  { label: 'Settings', to: '/settings', icon: ICONS.settings, end: true },
  { label: 'Help & feedback', to: '/help', icon: ICONS.help, end: true },
  { label: 'SensoryLab website', to: '/', icon: ICONS.home, end: true },
]

function Icon({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}


/** Where the back button goes: one level up, worked out from the address. */
function parentOf(path: string): { to: string; label: string } | null {
  const m = path.match(/^\/studies\/([^/]+)\/(\w+)/)
  if (m && m[2] === 'codes') return { to: `/studies/${m[1]}/edit`, label: 'Study setup' }
  if (m || path === '/studies/new') return { to: '/studies', label: 'My studies' }
  return null
}

/** Sidebar on computers, a slide-out drawer on phones, and the page itself. */
export default function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const drawer = useRef<HTMLDialogElement>(null)
  const drawerPanel = useRef<HTMLElement>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [photo, setPhoto] = useState('')
  const [photoBroken, setPhotoBroken] = useState(false)
  const [theme, setTheme] = useState<Theme>(savedTheme)
  const [askSignOut, setAskSignOut] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const back = parentOf(pathname)

 function toggleTheme() {
  setDarkMode(theme !== 'dark')
}

// Settings has the same switch: stay in step with it
useEffect(() => {
  const onTheme = (e: Event) => setTheme((e as CustomEvent<Theme>).detail)
  window.addEventListener('sl-theme', onTheme)
  return () => window.removeEventListener('sl-theme', onTheme)
}, [])

  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.auth.getSession(),
      // '*' so this still works before 06_profile_photo.sql adds the photo column
      supabase.from('researchers').select('*').maybeSingle(),
    ]).then(([s, r]) => {
      if (!alive) return
      const user = s.data.session?.user
      const row = r.data as { full_name?: string; avatar_url?: string | null } | null
      setEmail(user?.email ?? '')
      setName(row?.full_name ?? '')
      setPhoto(row?.avatar_url || googlePhoto(user))
    })
    // Settings changed the name or photo: show it straight away
    const onProfile = (e: Event) => {
      const d = (e as CustomEvent<ProfileEventDetail>).detail
      if (d.full_name !== undefined) setName(d.full_name)
      if (d.avatar_url !== undefined) {
        setPhotoBroken(false)
        if (d.avatar_url) setPhoto(d.avatar_url)
        else supabase.auth.getSession().then(({ data }) => alive && setPhoto(googlePhoto(data.session?.user)))
      }
    }
    window.addEventListener(PROFILE_EVENT, onProfile)
    return () => {
      alive = false
      window.removeEventListener(PROFILE_EVENT, onProfile)
    }
  }, [])

  // open the phone menu with focus on the menu itself, so no ring appears around the first link
  function openDrawer() {
    drawer.current?.showModal()
    drawerPanel.current?.focus()
  }

  // a new page always starts with the drawer shut
  useEffect(() => { drawer.current?.close() }, [pathname])

  // ask first, so a stray tap doesn't sign anyone out
  function confirmSignOut() {
    drawer.current?.close()
    setAskSignOut(true)
  }

  async function signOut() {
    setSigningOut(true)
    await supabase.auth.signOut()
    navigate('/get-started?mode=login', { replace: true })
  }

  const initials = (name || email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')

  function renderItems(items: Item[]) {
    return items.map((item) => {
      const inner = (
        <>
          <Icon>{item.icon}</Icon>
          <span>{item.label}</span>
          {item.soon && <span className="shell-soon">Soon</span>}
        </>
      )
      if (item.soon || !item.to) {
        return <span key={item.label} className="shell-link is-soon" aria-disabled="true">{inner}</span>
      }
      if (item.to.startsWith('mailto:')) {
        return <a key={item.label} href={item.to} className="shell-link">{inner}</a>
      }
      return <NavLink key={item.label} to={item.to} end={item.end} className="shell-link">{inner}</NavLink>
    })
  }

  const navBody = (
    <>
      <p className="shell-group">Workspace</p>
      <div className="shell-links">{renderItems(WORKSPACE)}</div>
      <p className="shell-group">Account</p>
      <div className="shell-links">
        <button type="button" role="switch" aria-checked={theme === 'dark'} className="shell-link shell-theme" onClick={toggleTheme}>
          <Icon>{ICONS.moon}</Icon>
          <span>Dark mode</span>
          <span className="shell-switch" aria-hidden="true" />
        </button>
        {renderItems(ACCOUNT)}
      </div>

      <div className="shell-me">
        <span className="shell-avatar" aria-hidden="true">
          {photo && !photoBroken ? (
            <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setPhotoBroken(true)} />
          ) : (
            initials || '•'
          )}
        </span>
        <span className="shell-me-text">
          <strong>{name || 'Researcher'}</strong>
          <span>{email}</span>
        </span>
        <button type="button" className="shell-icon-btn" onClick={confirmSignOut} aria-label="Sign out" title="Sign out">
          <Icon size={19}>{ICONS.signout}</Icon>
        </button>
      </div>
    </>
  )

  return (
    <div className="shell" data-theme={theme}>
      {/* computers: a fixed sidebar */}
      <nav className="shell-side" aria-label="Main">
        <Link to="/studies" className="shell-brand"><Logo /><span>SensoryLab</span></Link>
        {navBody}
      </nav>

      {/* phones: a slim bar with a menu button */}
      <header className="shell-bar">
        <button type="button" className="shell-icon-btn" onClick={openDrawer} aria-label="Open menu" aria-haspopup="dialog">
          <Icon size={22}>{ICONS.menu}</Icon>
        </button>
        <Link to="/studies" className="shell-brand"><Logo /><span>SensoryLab</span></Link>
        <Link to="/studies/new" className="shell-icon-btn shell-bar-add" aria-label="New study" title="New study">
          <Icon size={22}>{ICONS.add}</Icon>
        </Link>
      </header>

      <dialog
        ref={drawer}
        className="shell-drawer"
        aria-label="Menu"
        onClick={(e) => {
          // tapping the dimmed area, or any link inside, closes the drawer
          if (e.target === e.currentTarget || (e.target as HTMLElement).closest('a')) drawer.current?.close()
        }}
      >
        <nav ref={drawerPanel} className="shell-drawer-panel" aria-label="Main" tabIndex={-1}>
          <div className="shell-drawer-top">
            <Link to="/studies" className="shell-brand"><Logo /><span>SensoryLab</span></Link>
            <button type="button" className="shell-icon-btn" onClick={() => drawer.current?.close()} aria-label="Close menu">
              <Icon size={22}>{ICONS.close}</Icon>
            </button>
          </div>
          {navBody}
        </nav>
      </dialog>

      <main className="shell-main">
        {back && (
          <Link to={back.to} className="shell-back">
            <Icon size={18}>{ICONS.back}</Icon>
            {back.label}
          </Link>
        )}
        {children}
      </main>

      <ConfirmDialog
        open={askSignOut}
        title="Sign out of SensoryLab?"
        confirmLabel="Sign out"
        busy={signingOut}
        onConfirm={signOut}
        onCancel={() => setAskSignOut(false)}
      >
        <p>You’ll need your email and password, or Google, to sign back in. Live studies keep collecting answers while you’re away.</p>
      </ConfirmDialog>
    </div>
  )
}