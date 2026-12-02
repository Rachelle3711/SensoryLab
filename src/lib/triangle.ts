// Triangle test (ISO 4120): who picked the odd cup, and is that more than guessing?
// A guess is right 1 time in 3, so the count of correct answers is compared with the
// binomial distribution for p = 1/3 (one-tailed). Checked against SciPy.
import jstatPkg from 'jstat'
import { SavWriter, type SavVariable } from 'savfilewriter'
import { bytes, codes, csvCell, download, fileSlug, fitBytes, type Raw, type SessionRow } from './results'
import type { SampleRow, StudyRow } from './useStudy'

const { jStat } = jstatPkg
const GUESS = 1 / 3

export type TriangleRow = {
  session: SessionRow
  order: string // "AAB", "BAB" …
  cups: string[] // the three codes, left to right
  odd: SampleRow // the sample served only once
  picked: string | null // the code the panelist tapped
  correct: boolean | null
  comment: string
}

/** One row per panelist: their three cups, the odd sample, what they picked and whether it was right. */
export function triangleRows(raw: Raw, samples: SampleRow[], completedOnly: boolean): TriangleRow[] {
  const oddAttr = raw.attributes.find((a) => a.scale.type === 'odd')
  const noteAttr = raw.attributes.find((a) => a.scale.type === 'comment')
  const byId = new Map(samples.map((s) => [s.id, s]))
  const latest = (sessionId: string, attrId: string | undefined) => {
    if (!attrId) return undefined
    return raw.responses
      .filter((r) => r.session_id === sessionId && r.attribute_id === attrId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  }

  return raw.sessions.flatMap((session): TriangleRow[] => {
    if (completedOnly && !session.completed_at) return []
    const ids = session.serving_order
    if (ids.length !== 3) return []
    const oddId = ids.find((id) => ids.filter((x) => x === id).length === 1)
    const odd = oddId ? byId.get(oddId) : undefined
    if (!odd) return []
    const seen = new Set<string>()
    const cups = ids.map((id) => {
      const s = byId.get(id)
      const code = seen.has(id) ? (s?.code_b ?? '') : (s?.code ?? '')
      seen.add(id)
      return code
    })
    const order = ids.map((id) => (id === samples[0]?.id ? 'A' : 'B')).join('')
    const pick = latest(session.id, oddAttr?.id)
    const picked = pick?.choice ?? null
    // the pick is right when it is the cup of the sample served only once
    const correct = pick ? pick.sample_id === odd.id : null
    if (completedOnly && correct === null) return []
    return [{ session, order, cups, odd, picked, correct, comment: latest(session.id, noteAttr?.id)?.comment?.trim() ?? '' }]
  })
}

/** log of n choose k */
function logChoose(n: number, k: number) {
  return jStat.gammaln(n + 1) - jStat.gammaln(k + 1) - jStat.gammaln(n - k + 1)
}

/** P(X ≥ x) when X ~ Binomial(n, p): the chance of at least x right answers by guessing alone. */
export function binomialUpper(n: number, x: number, p = GUESS) {
  if (x <= 0) return 1
  if (x > n) return 0
  let total = 0
  for (let k = x; k <= n; k++) total += Math.exp(logChoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p))
  return Math.min(1, total)
}

/** Fewest correct answers out of n that would be significant at alpha (ISO 4120 table A.1). */
export function minimumCorrect(n: number, alpha: number, p = GUESS) {
  for (let x = 0; x <= n; x++) if (binomialUpper(n, x, p) <= alpha) return x
  return null // n too small: even all correct isn't enough
}

/** Chance of a correct triangle answer for a Thurstonian d′ (Ennis 1993, numerical integral). */
export function triangleCorrect(d: number) {
  const a = Math.sqrt(3)
  const b = d * Math.sqrt(2 / 3)
  const steps = 800
  const top = 8
  const h = top / steps
  let sum = 0
  for (let i = 0; i <= steps; i++) {
    const z = i * h
    const f = (jStat.normal.cdf(-z * a + b, 0, 1) + jStat.normal.cdf(-z * a - b, 0, 1)) * jStat.normal.pdf(z, 0, 1)
    sum += (i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2) * f
  }
  return 2 * (h / 3) * sum
}

/** d′ from the share of correct answers (0 when at or below chance). */
export function dPrime(pc: number) {
  if (!(pc > GUESS)) return 0
  if (pc >= 1) return Infinity
  let lo = 0
  let hi = 12
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (triangleCorrect(mid) < pc) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export type TriangleResult = {
  n: number
  correct: number
  pc: number // share correct
  p: number // one-tailed binomial p
  need05: number | null
  need01: number | null
  need001: number | null
  pd: number // proportion of real distinguishers
  pdUpper: number // one-sided 95% upper limit
  dPrime: number
}

export function analyseTriangle(rows: TriangleRow[]): TriangleResult {
  const n = rows.length
  const correct = rows.filter((r) => r.correct).length
  const pc = n ? correct / n : 0
  const pd = Math.max(0, 1.5 * pc - 0.5)
const pcUpper = n === 0 || correct >= n ? 1 : jStat.beta.inv(0.95, correct + 1, n - correct) 
 return {
    n,
    correct,
    pc,
    p: n ? binomialUpper(n, correct) : 1,
    need05: n ? minimumCorrect(n, 0.05) : null,
    need01: n ? minimumCorrect(n, 0.01) : null,
    need001: n ? minimumCorrect(n, 0.001) : null,
    pd,
    pdUpper: Math.min(1, Math.max(0, 1.5 * pcUpper - 0.5)),
    dPrime: dPrime(pc),
  }
}

// ─────────────────────────── exports ───────────────────────────

/** One row per panelist. Opens in Excel. */
export function exportTriangleCsv(study: StudyRow, rows: TriangleRow[], samples: SampleRow[]) {
  const head = ['panelist', 'age_group', 'sex', 'order', 'left_cup', 'middle_cup', 'right_cup', 'odd_sample', 'picked_cup', 'correct', 'comment']
  const name = (s: SampleRow) => `${s.id === samples[0]?.id ? 'A' : 'B'}: ${s.name}`
  const lines = rows.map((r) =>
    [r.session.panelist_no, r.session.age_group, r.session.sex, r.order, ...r.cups, name(r.odd), r.picked, r.correct === null ? null : r.correct ? 1 : 0, r.comment || null]
      .map(csvCell)
      .join(','),
  )
  const text = '\uFEFF' + [head.map(csvCell).join(','), ...lines].join('\r\n') + '\r\n'
  download(new Blob([text], { type: 'text/csv;charset=utf-8' }), `${fileSlug(study.title)}-triangle.csv`)
}

/** SPSS .sav, one row per panelist; `correct` is 1/0, ready for Analyze › Nonparametric › Binomial (test proportion 0.33). */
export function exportTriangleSav(study: StudyRow, rows: TriangleRow[], samples: SampleRow[]) {
  const age = codes(rows.map((r) => r.session.age_group))
  const sex = codes(rows.map((r) => r.session.sex))
  const orders = ['AAB', 'ABA', 'BAA', 'ABB', 'BAB', 'BBA']
  const orderLabels: Record<string, string> = {}
  orders.forEach((o, i) => (orderLabels[String(i + 1)] = o))
  const oddLabels: Record<string, string> = {}
  samples.forEach((s, i) => (oddLabels[String(i + 1)] = fitBytes(`${i === 0 ? 'A' : 'B'}: ${s.name}`, 120)))
  const commentWidth = Math.min(255, Math.max(1, ...rows.map((r) => bytes(r.comment))))

  const sysvars: SavVariable[] = [
    { name: 'panelist', type: 0, label: 'Panelist number', printFormat: 'F4.0' },
    { name: 'age_group', type: 0, label: 'Age group', printFormat: 'F2.0', values: age.labels },
    { name: 'sex', type: 0, label: 'Sex', printFormat: 'F2.0', values: sex.labels },
    { name: 'serving_order', type: 0, label: 'Serving order, left to right', printFormat: 'F2.0', values: orderLabels },
    { name: 'left_cup', type: 3, label: 'Code of the left cup' },
    { name: 'middle_cup', type: 3, label: 'Code of the middle cup' },
    { name: 'right_cup', type: 3, label: 'Code of the right cup' },
    { name: 'odd_sample', type: 0, label: 'Sample served once (the odd one)', printFormat: 'F2.0', values: oddLabels },
    { name: 'picked_cup', type: 3, label: 'Code the panelist picked as different' },
    { name: 'correct', type: 0, label: 'Picked the odd cup', printFormat: 'F1.0', values: { '0': 'Wrong', '1': 'Correct' } },
    { name: 'comment', type: commentWidth, label: 'What made it different?' },
  ]
  const records = rows.map((r) => ({
    panelist: r.session.panelist_no,
    age_group: age.code(r.session.age_group),
    sex: sex.code(r.session.sex),
    serving_order: orders.indexOf(r.order) + 1 || null,
    left_cup: r.cups[0],
    middle_cup: r.cups[1],
    right_cup: r.cups[2],
    odd_sample: samples.findIndex((s) => s.id === r.odd.id) + 1,
    picked_cup: r.picked ?? '',
    correct: r.correct === null ? null : r.correct ? 1 : 0,
    comment: fitBytes(r.comment, commentWidth),
  }))
  const buffer = SavWriter.write({ encoding: 'UTF-8', fileLabel: fitBytes(`SensoryLab – ${study.title}`, 60), sysvars }, records, { product: 'SensoryLab' })
  download(new Blob([buffer], { type: 'application/octet-stream' }), `${fileSlug(study.title)}-triangle.sav`)
}