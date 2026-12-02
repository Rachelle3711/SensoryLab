// The panelist's progress lives on the phone (localStorage), so a refresh,
// a dead battery or a dropped network never loses answers. Answers wait in
// a queue and are sent in batches; each has a client_id, so sending the same
// batch twice stores it only once.
import { supabase } from './supabase'
import type { Family, Scale } from './study'
import { uuid } from './uuid'

export type PanelAttribute = { id: string; label: string; prompt: string; scale: Scale }
export type PanelStudy = {
  id: string
  title: string
  family: Family
  method: string
  consent_text: string
  ask_age: boolean
  ask_sex: boolean
  rinse_between: boolean
  sample_count: number
  ask_panel_id?: boolean
  attributes: PanelAttribute[]
}
export type Answer = { client_id: string; sample_id: string; attribute_id: string; score?: number; comment?: string; choice?: string }
export type Draft = Record<string, { score?: number; comment?: string; choice?: string }>

export type PanelState = {
  code: string
  study: PanelStudy
  sessionId: string
  panelistNo: number
  serving: { sample_id: string; code: string }[]
  round: number // which sample (0-based)
  q: number // which question within the sample
  stage: 'tasting' | 'rinse' | 'done'
  draft: Draft // answers for the current sample, not yet queued
  queue: Answer[] // answers waiting to be sent
  sent: number // answers confirmed by the server
  finishedSynced: boolean
  closed: boolean // the researcher closed the study before we could send
}

const key = (code: string) => `sl-panel-${code.toUpperCase()}`

export function loadPanel(code: string): PanelState | null {
  try {
    const raw = localStorage.getItem(key(code))
    return raw ? (JSON.parse(raw) as PanelState) : null
  } catch {
    return null
  }
}

export function savePanel(state: PanelState) {
  try {
    localStorage.setItem(key(state.code), JSON.stringify(state))
  } catch {
    // storage full or blocked: the ballot still works, it just can't survive a refresh
  }
}

export function clearPanel(code: string) {
  try {
    localStorage.removeItem(key(code))
  } catch {
    // ignore
  }
}

export async function fetchStudy(code: string): Promise<{ study: PanelStudy | null; error?: string }> {
  const { data, error } = await supabase.rpc('get_study_by_code', { p_code: code })
  if (error) return { study: null, error: 'network' }
  return { study: (data as PanelStudy | null) ?? null }
}

export async function startSession(code: string, ageGroup: string | null, sex: string | null, panelId?: string) {
  const args: Record<string, string | null> = { p_code: code, p_age_group: ageGroup, p_sex: sex }
  // only sent when asked for, so this still works before 03_account.sql has been run
  if (panelId) args.p_panel_id = panelId
  const { data, error } = await supabase.rpc('start_session', args)
  if (error) return { error: error.message }
  return { data: data as { session_id: string; panelist_no: number; serving_order: { sample_id: string; code: string }[] } }
}

export type FlushResult = { sentIds: Set<string>; finished: boolean; closed: boolean }

/** Sends whatever is queued and reports what the server accepted. Offline = nothing accepted. */
export async function flushPanel(state: PanelState): Promise<FlushResult> {
  const none: FlushResult = { sentIds: new Set(), finished: false, closed: false }
  const needFinish = state.stage === 'done' && !state.finishedSynced
  if (state.closed || (state.queue.length === 0 && !needFinish)) return none
  const batch = state.queue
  const { error } = await supabase.rpc('submit_responses', {
    p_session: state.sessionId,
    p_answers: batch,
    p_finished: needFinish,
  })
  if (error) return /closed/i.test(error.message) ? { ...none, closed: true } : none
  return { sentIds: new Set(batch.map((a) => a.client_id)), finished: needFinish, closed: false }
}

/** Turns the current sample's draft into queued answers (skipping empty comments). */
export function draftToAnswers(state: PanelState): Answer[] {
  // triangle tests: the answers belong to the cup the panelist picked
  const pickedCode = state.study.attributes.map((a) => state.draft[a.id]?.choice).find(Boolean)
  const picked = pickedCode ? state.serving.find((c) => c.code === pickedCode) : undefined
  const sampleId = picked?.sample_id ?? state.serving[state.round].sample_id
  return state.study.attributes.flatMap((a): Answer[] => {
    const d = state.draft[a.id]
    if (!d) return []
    if (a.scale.type === 'odd') {
      return d.choice ? [{ client_id: uuid(), sample_id: sampleId, attribute_id: a.id, choice: d.choice }] : []
    }
    if (a.scale.type === 'comment') {
      const text = d.comment?.trim()
      return text ? [{ client_id: uuid(), sample_id: sampleId, attribute_id: a.id, comment: text }] : []
    }
    return d.score === undefined ? [] : [{ client_id: uuid(), sample_id: sampleId, attribute_id: a.id, score: d.score }]
  })
}
  
