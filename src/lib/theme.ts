export type Theme = 'light' | 'dark'

/** The researcher's last choice on this device; light until they pick dark. */
export function savedTheme(): Theme {
  try {
    return localStorage.getItem('sl-theme') === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

/** Switches dark mode on or off on this device. The side menu and Settings both listen for it. */
export function setDarkMode(on: boolean) {
  const next: Theme = on ? 'dark' : 'light'
  try {
    localStorage.setItem('sl-theme', next)
  } catch {
    // private browsing: still switches for this visit
  }
  window.dispatchEvent(new CustomEvent<Theme>('sl-theme', { detail: next }))
}