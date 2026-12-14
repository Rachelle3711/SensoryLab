// Loads a study's answers and shapes them for the Results page and the exports.
import { SavWriter, type SavVariable } from 'savfilewriter'
import { supabase } from './supabase'
import { HEDONIC_LABELS, type Scale } from './study'
import type { SampleRow, StudyRow } from './useStudy'
import type { Obs } from './stats'

export type AttributeRow = { id: string; label: string; position: number; scale: Scale }
export type SessionRow = {
  id: string
  panelist_no: number
  replicate: number
  age_group: string | null
  sex: string | null
  serving_order: string[]
  consented_at: string
  completed_at: string | null
  /** trained-panel ID the panelist typed (descriptive studies), if any */
  panel_id?: string | null
}
type ResponseRow = {
  session_id: string
  sample_id: string
  attribute_id: string
  score: number | null
  choice: string | null
  comment: string | null
  created_at: string
}

export type Raw = { attributes: AttributeRow[]; sessions: SessionRow[]; responses: ResponseRow[] }

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>

/** Supabase returns at most 1000 rows per request, so ask page by page. */
async function everyRow<T>(page: (from: number, to: number) => Page): Promise<T[]> {
  const size = 1000
  const rows: T[] = []
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1)
    if (error) throw new Error(error.message)
    rows.push(...((data ?? []) as T[]))
    if (!data || data.length < size) return rows
  }
}

export async function fetchRaw(studyId: string): Promise<Raw> {
  const [attributes, sessions, responses] = await Promise.all([
    everyRow<AttributeRow>((a, b) =>
      supabase.from('attributes').select('id, label, position, scale').eq('study_id', studyId).order('position').range(a, b),
    ),
    sessionsWithPanelIds(studyId),
    everyRow<ResponseRow>((a, b) =>
      supabase
        .from('responses')
        .select('session_id, sample_id, attribute_id, score, choice, comment, created_at, panel_sessions!inner(study_id)')
        .eq('panel_sessions.study_id', studyId)
        .order('id')
        .range(a, b),
    ),
  ])
  return { attributes, sessions, responses }
}

const SESSION_FIELDS = 'id, panelist_no, replicate, age_group, sex, serving_order, consented_at, completed_at'

/** Sessions plus the trained-panel ID each one used (from the researcher's own panel list). */
async function sessionsWithPanelIds(studyId: string): Promise<SessionRow[]> {
  const load = (fields: string) =>
    everyRow<SessionRow & { panelists?: { code: string | null } | null }>((a, b) =>
      supabase.from('panel_sessions').select(fields).eq('study_id', studyId).order('replicate').order('panelist_no').range(a, b),
    )
  try {
    const rows = await load(`${SESSION_FIELDS}, panelists(code)`)
    return rows.map(({ panelists, ...s }) => ({ ...s, panel_id: panelists?.code ?? null }))
  } catch {
    // before 03_account.sql adds panel IDs: carry on without them
    return load(SESSION_FIELDS)
  }
}

export const isScored = (a: AttributeRow) => a.scale.type === 'hedonic' || a.scale.type === 'line'

/** One panelist × one sample, with every answer they gave for it. */
export type Row = {
  session: SessionRow
  sample: SampleRow
  sampleNo: number
  servingPosition: number | null
  scores: Record<string, number | null>
  comments: Record<string, string>
}

export type Dataset = {
  rows: Row[]
  sessionsUsed: SessionRow[]
  scored: AttributeRow[]
  commentAttrs: AttributeRow[]
  obs: Record<string, Obs[]>
}

export function buildDataset(raw: Raw, samples: SampleRow[], completedOnly: boolean): Dataset {
  const sessions = raw.sessions.filter((s) => !completedOnly || s.completed_at)
  const sessionById = new Map(sessions.map((s) => [s.id, s]))
  const sampleById = new Map(samples.map((s) => [s.id, s]))

  // If an answer reached the server twice with different values, keep the newest.
  const latest = new Map<string, ResponseRow>()
  for (const r of raw.responses) {
    const key = `${r.session_id}|${r.sample_id}|${r.attribute_id}`
    const prev = latest.get(key)
    if (!prev || r.created_at >= prev.created_at) latest.set(key, r)
  }

  const rowMap = new Map<string, Row>()
  for (const r of latest.values()) {
    const session = sessionById.get(r.session_id)
    const sample = sampleById.get(r.sample_id)
    if (!session || !sample) continue
    const key = `${session.id}|${sample.id}`
    let row = rowMap.get(key)
    if (!row) {
      const pos = session.serving_order.indexOf(sample.id)
      row = { session, sample, sampleNo: samples.indexOf(sample) + 1, servingPosition: pos >= 0 ? pos + 1 : null, scores: {}, comments: {} }
      rowMap.set(key, row)
    }
    if (r.score !== null && r.score !== undefined) row.scores[r.attribute_id] = Number(r.score)
    if (r.comment?.trim()) row.comments[r.attribute_id] = r.comment.trim()
  }

  const rows = [...rowMap.values()].sort(
    (a, b) => a.session.replicate - b.session.replicate || a.session.panelist_no - b.session.panelist_no || a.sampleNo - b.sampleNo,
  )
  const scored = raw.attributes.filter(isScored)
  const commentAttrs = raw.attributes.filter((a) => a.scale.type === 'comment')
  const obs: Record<string, Obs[]> = {}
  for (const a of scored) {
    obs[a.id] = rows.flatMap((row) => {
      const v = row.scores[a.id]
      return v === undefined || v === null ? [] : [{ sample: row.sample.id, panelist: row.session.id, value: v }]
    })
  }
  const usedIds = new Set(rows.map((r) => r.session.id))
  return { rows, sessionsUsed: sessions.filter((s) => usedIds.has(s.id)), scored, commentAttrs, obs }
}

export const sampleName = (s: SampleRow) => `${s.name} (${s.code})`

// ─────────────────────────── exports ───────────────────────────

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const fileSlug = (title: string) =>
  title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'study'

export function csvCell(v: string | number | null | undefined) {
  if (v === null || v === undefined) return ''
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** One row per panelist × sample. Opens in Excel (the BOM keeps symbols like “–” intact).
 *  withPanelIds adds the trained-panel ID column (descriptive studies). */
export function exportCsv(study: StudyRow, data: Dataset, withPanelIds = false) {
  const head = ['panelist', ...(withPanelIds ? ['panel_id'] : []), 'replicate', 'age_group', 'sex', 'sample_no', 'sample', 'code', 'serving_position', ...data.scored.map((a) => a.label), ...data.commentAttrs.map((a) => a.label)]
  const lines = data.rows.map((r) =>
    [
      r.session.panelist_no,
      ...(withPanelIds ? [r.session.panel_id ?? null] : []),
      r.session.replicate,
      r.session.age_group,
      r.session.sex,
      r.sampleNo,
      r.sample.name,
      r.sample.code,
      r.servingPosition,
      ...data.scored.map((a) => r.scores[a.id] ?? null),
      ...data.commentAttrs.map((a) => r.comments[a.id] ?? null),
    ]
      .map(csvCell)
      .join(','),
  )
  const text = '\uFEFF' + [head.map(csvCell).join(','), ...lines].join('\r\n') + '\r\n'
  download(new Blob([text], { type: 'text/csv;charset=utf-8' }), `${fileSlug(study.title)}-results.csv`)
}

const RESERVED = new Set(['ALL', 'AND', 'BY', 'EQ', 'GE', 'GT', 'LE', 'LT', 'NE', 'NOT', 'OR', 'TO', 'WITH'])

/** SPSS names: start with a letter, letters/digits/underscore only, unique, ≤ 64 characters. */
export function spssNames(labels: string[], taken: string[]) {
  const used = new Set(taken.map((t) => t.toUpperCase()))
  return labels.map((label) => {
    let base = label.normalize('NFKD').replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60)
    if (!/^[A-Za-z]/.test(base)) base = `v_${base}`.replace(/_+$/, '')
    if (RESERVED.has(base.toUpperCase())) base = `${base}_`
    let name = base
    for (let i = 2; used.has(name.toUpperCase()); i++) name = `${base}_${i}`
    used.add(name.toUpperCase())
    return name
  })
}

export const bytes = (s: string) => new TextEncoder().encode(s).length

/** Shorten text so it fits in `max` UTF-8 bytes without cutting a character in half. */
export function fitBytes(s: string, max: number) {
  let out = ''
  for (const ch of s) {
    if (bytes(out + ch) > max) break
    out += ch
  }
  return out
}

export function codes(values: (string | null)[]) {
  const distinct = [...new Set(values.filter((v): v is string => !!v))].sort()
  const labels: Record<string, string> = {}
  distinct.forEach((v, i) => (labels[String(i + 1)] = v))
  return { code: (v: string | null) => (v ? distinct.indexOf(v) + 1 : null), labels }
}

/** SPSS .sav in long format: Analyze › Compare Means › One-Way ANOVA, Factor = sample. */
export function exportSav(study: StudyRow, data: Dataset, samples: SampleRow[], withPanelIds = false) {
  const fixed = ['panelist', 'panel_id', 'replicate', 'age_group', 'sex', 'sample', 'code', 'serving_position']
  const scoreNames = spssNames(data.scored.map((a) => a.label), fixed)
  const commentNames = spssNames(data.commentAttrs.map((a) => `${a.label}_text`), [...fixed, ...scoreNames])
  const age = codes(data.rows.map((r) => r.session.age_group))
  const sex = codes(data.rows.map((r) => r.session.sex))

  const sampleLabels: Record<string, string> = {}
  samples.forEach((s, i) => (sampleLabels[String(i + 1)] = fitBytes(sampleName(s), 120)))

  const sysvars: SavVariable[] = [
    { name: 'panelist', type: 0, label: 'Panelist number', printFormat: 'F4.0' },
    ...(withPanelIds ? [{ name: 'panel_id', type: 6, label: 'Trained-panel ID' } as SavVariable] : []),
    { name: 'replicate', type: 0, label: 'Replicate', printFormat: 'F2.0' },
    { name: 'age_group', type: 0, label: 'Age group', printFormat: 'F2.0', values: age.labels },
    { name: 'sex', type: 0, label: 'Sex', printFormat: 'F2.0', values: sex.labels },
    { name: 'sample', type: 0, label: 'Sample', printFormat: 'F2.0', values: sampleLabels },
    { name: 'code', type: 3, label: 'Blinding code' },
    { name: 'serving_position', type: 0, label: 'Serving position (1 = first)', printFormat: 'F2.0' },
    ...data.scored.map((a, i): SavVariable => {
      if (a.scale.type === 'hedonic') {
        const points = a.scale.points
        const values: Record<string, string> = {}
        HEDONIC_LABELS[points].forEach((w, idx) => (values[String(points - idx)] = w))
        return { name: scoreNames[i], type: 0, label: fitBytes(a.label, 250), printFormat: 'F2.0', values }
      }
      const range = a.scale.type === 'line' ? ` (${a.scale.min}–${a.scale.max} line scale)` : ''
      return { name: scoreNames[i], type: 0, label: fitBytes(a.label + range, 250), printFormat: 'F5.1' }
    }),
  ]

  const commentWidths = data.commentAttrs.map((a) => Math.min(255, Math.max(1, ...data.rows.map((r) => bytes(r.comments[a.id] ?? '')))))
  data.commentAttrs.forEach((a, i) => sysvars.push({ name: commentNames[i], type: commentWidths[i], label: fitBytes(a.label, 250) }))

  const records = data.rows.map((r) => {
    const rec: Record<string, string | number | null> = {
      panelist: r.session.panelist_no,
      ...(withPanelIds ? { panel_id: r.session.panel_id ?? '' } : {}),
      replicate: r.session.replicate,
      age_group: age.code(r.session.age_group),
      sex: sex.code(r.session.sex),
      sample: r.sampleNo,
      code: r.sample.code,
      serving_position: r.servingPosition,
    }
    data.scored.forEach((a, i) => (rec[scoreNames[i]] = r.scores[a.id] ?? null))
    data.commentAttrs.forEach((a, i) => (rec[commentNames[i]] = fitBytes(r.comments[a.id] ?? '', commentWidths[i])))
    return rec
  })

  const buffer = SavWriter.write({ encoding: 'UTF-8', fileLabel: fitBytes(`SensoryLab – ${study.title}`, 60), sysvars }, records, { product: 'SensoryLab' })
  download(new Blob([buffer], { type: 'application/octet-stream' }), `${fileSlug(study.title)}-results.sav`)
}