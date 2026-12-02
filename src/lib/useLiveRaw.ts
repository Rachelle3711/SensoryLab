import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { fetchRaw, type Raw } from './results'

/** live = Supabase Realtime is connected; polling = checking on a timer instead. */
export type LiveMode = 'connecting' | 'live' | 'polling'

/**
 * Keeps a study's sessions and answers up to date while it is live.
 * Realtime tells us something changed; we then reload (at most every ~1 s).
 * If Realtime can't connect (weak Wi-Fi, blocked websockets), we check every 15 s.
 */
export function useLiveRaw(studyId: string | undefined, enabled: boolean) {
  const [state, setState] = useState<{ raw: Raw | null; error: string; updatedAt: number }>({ raw: null, error: '', updatedAt: 0 })
  const [mode, setMode] = useState<LiveMode>('connecting')

  useEffect(() => {
    if (!studyId || !enabled) return
    let alive = true
    let debounce: number | undefined
    let poll: number | undefined
    let inFlight = false
    let again = false

    const load = async () => {
      if (inFlight) {
        again = true
        return
      }
      inFlight = true
      try {
        const raw = await fetchRaw(studyId)
        if (alive) setState({ raw, error: '', updatedAt: Date.now() })
      } catch {
        if (alive) setState((s) => ({ ...s, error: 'Can’t reach the server right now. These are the last numbers we got.' }))
      } finally {
        inFlight = false
        if (again && alive) {
          again = false
          void load()
        }
      }
    }
    // A finished sample sends several answers at once, so wait a moment and load once.
    const soon = () => {
      window.clearTimeout(debounce)
      debounce = window.setTimeout(load, 1000)
    }
    // Realtime retries on its own and reports each failed attempt; only restart the
    // timer when the interval really changes, or the check keeps getting pushed back.
    let pollMs = 0
    const every = (ms: number) => {
      if (ms === pollMs) return
      pollMs = ms
      window.clearInterval(poll)
      poll = window.setInterval(load, ms)
    }

    void load()
    every(15000)

    const channel = supabase
      .channel(`dashboard-${studyId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'panel_sessions', filter: `study_id=eq.${studyId}` }, soon)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'responses' }, soon)
      .subscribe((status: string) => {
        if (!alive) return
        if (status === 'SUBSCRIBED') {
          setMode('live')
          every(60000) // a slow safety check, in case an event is missed
          soon() // catch anything that happened while connecting
        } else {
          setMode('polling')
          every(15000)
        }
      })
    // If Realtime hasn't answered at all after 8 s, say so instead of "Connecting…".
    const giveUp = window.setTimeout(() => {
      if (alive) setMode((m) => (m === 'connecting' ? 'polling' : m))
    }, 8000)

    const wake = () => {
      if (document.visibilityState === 'visible') soon()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', soon)

    return () => {
      alive = false
      window.clearTimeout(debounce)
      window.clearTimeout(giveUp)
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', soon)
      void supabase.removeChannel(channel)
    }
  }, [studyId, enabled])

  return { ...state, mode }
}