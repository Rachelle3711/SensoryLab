// Statistics for the Results page: means ± SD, ANOVA and post-hoc letters.
// Checked against SciPy/statsmodels and published Duncan tables.
import jstatPkg from 'jstat'

const { jStat } = jstatPkg

export type PostHoc = 'duncan' | 'tukey'

/** One score: which sample, which panelist, what value. */
export type Obs = { sample: string; panelist: string; value: number }

export type Summary = { sample: string; n: number; mean: number; sd: number }

export type AnovaRow = { source: string; ss: number; df: number; ms: number; f: number | null; p: number | null }

export type Analysis = {
  summaries: Summary[]
  table: AnovaRow[]
  /** The row for "Samples": the F test that matters. */
  f: number
  p: number
  /** Error mean square and df used by the post-hoc test. */
  mse: number
  dfe: number
  letters: Record<string, string>
  /** Panelists used (two-way drops panelists who missed a sample). */
  panelists: number
  dropped: number
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

export function describe(values: number[]) {
  const n = values.length
  const mean = n ? sum(values) / n : NaN
  const sd = n > 1 ? Math.sqrt(sum(values.map((v) => (v - mean) ** 2)) / (n - 1)) : 0
  return { n, mean, sd }
}

function fTest(msEffect: number, msError: number, df1: number, df2: number) {
  if (df1 <= 0 || df2 <= 0) return { f: NaN, p: NaN }
  if (msError === 0) return msEffect === 0 ? { f: NaN, p: 1 } : { f: Infinity, p: 0 }
  const f = msEffect / msError
  return { f, p: 1 - jStat.centralF.cdf(f, df1, df2) }
}

function groupBy(obs: Obs[], order: string[]) {
  const map = new Map<string, number[]>(order.map((s) => [s, []]))
  for (const o of obs) map.get(o.sample)?.push(o.value)
  return order.map((s) => ({ sample: s, values: map.get(s) ?? [] })).filter((g) => g.values.length > 0)
}

/** One-way ANOVA: sample is the only factor. Works with unequal group sizes. */
export function oneWay(obs: Obs[], sampleOrder: string[], method: PostHoc, alpha = 0.05): Analysis | null {
  const groups = groupBy(obs, sampleOrder)
  const all = groups.flatMap((g) => g.values)
  const N = all.length
  const k = groups.length
  if (k < 2 || N <= k) return null

  const grand = sum(all) / N
  const summaries = groups.map((g) => ({ sample: g.sample, ...describe(g.values) }))
  const ssb = sum(summaries.map((s) => s.n * (s.mean - grand) ** 2))
  const sst = sum(all.map((v) => (v - grand) ** 2))
  const ssw = Math.max(0, sst - ssb)
  const dfb = k - 1
  const dfw = N - k
  const msb = ssb / dfb
  const msw = ssw / dfw
  const { f, p } = fTest(msb, msw, dfb, dfw)

  return {
    summaries,
    table: [
      { source: 'Samples', ss: ssb, df: dfb, ms: msb, f, p },
      { source: 'Error', ss: ssw, df: dfw, ms: msw, f: null, p: null },
      { source: 'Total', ss: sst, df: N - 1, ms: NaN, f: null, p: null },
    ],
    f,
    p,
    mse: msw,
    dfe: dfw,
    letters: postHocLetters(summaries, msw, dfw, method, alpha),
    panelists: new Set(obs.map((o) => o.panelist)).size,
    dropped: 0,
  }
}

/**
 * Two-way ANOVA without interaction (sample + panelist, randomised complete block).
 * Removes panelist-to-panelist differences from the error. Only panelists who scored
 * every sample are used; if a panelist scored a sample twice, the scores are averaged.
 */
export function twoWay(obs: Obs[], sampleOrder: string[], method: PostHoc, alpha = 0.05): Analysis | null {
  const present = sampleOrder.filter((s) => obs.some((o) => o.sample === s))
  const k = present.length
  const cells = new Map<string, Map<string, number[]>>()
  for (const o of obs) {
    if (!cells.has(o.panelist)) cells.set(o.panelist, new Map())
    const row = cells.get(o.panelist)!
    if (!row.has(o.sample)) row.set(o.sample, [])
    row.get(o.sample)!.push(o.value)
  }
  const complete = [...cells.entries()].filter(([, row]) => present.every((s) => row.has(s)))
  const b = complete.length
  if (k < 2 || b < 2) return null

  // b panelists × k samples, one value per cell.
  const grid = complete.map(([, row]) => present.map((s) => sum(row.get(s)!) / row.get(s)!.length))
  const all = grid.flat()
  const N = all.length
  const grand = sum(all) / N
  const colMeans = present.map((_, j) => sum(grid.map((r) => r[j])) / b)
  const rowMeans = grid.map((r) => sum(r) / k)

  const sst = sum(all.map((v) => (v - grand) ** 2))
  const sss = b * sum(colMeans.map((m) => (m - grand) ** 2))
  const ssp = k * sum(rowMeans.map((m) => (m - grand) ** 2))
  const sse = Math.max(0, sst - sss - ssp)
  const dfs = k - 1
  const dfp = b - 1
  const dfe = dfs * dfp
  const mss = sss / dfs
  const msp = ssp / dfp
  const mse = sse / dfe
  const sTest = fTest(mss, mse, dfs, dfe)
  const pTest = fTest(msp, mse, dfp, dfe)

  const summaries = present.map((s, j) => ({ sample: s, ...describe(grid.map((r) => r[j])) }))

  return {
    summaries,
    table: [
      { source: 'Samples', ss: sss, df: dfs, ms: mss, ...sTest },
      { source: 'Panelists', ss: ssp, df: dfp, ms: msp, ...pTest },
      { source: 'Error', ss: sse, df: dfe, ms: mse, f: null, p: null },
      { source: 'Total', ss: sst, df: N - 1, ms: NaN, f: null, p: null },
    ],
    f: sTest.f,
    p: sTest.p,
    mse,
    dfe,
    letters: postHocLetters(summaries, mse, dfe, method, alpha),
    panelists: b,
    dropped: cells.size - b,
  }
}

/** Critical studentized range for a span of p means (Duncan) or for all k means (Tukey). */
export function criticalQ(method: PostHoc, span: number, k: number, df: number, alpha = 0.05) {
  return method === 'duncan'
    ? jStat.tukey.inv(Math.pow(1 - alpha, span - 1), span, df)
    : jStat.tukey.inv(1 - alpha, k, df)
}

/**
 * Letters for each sample: samples that share a letter are not significantly different.
 * The highest mean gets "a". Unequal group sizes use the Tukey–Kramer standard error.
 * Duncan's protection rule applies: means inside a range that is not significant
 * are not declared different.
 */
export function postHocLetters(summaries: Summary[], mse: number, df: number, method: PostHoc, alpha = 0.05): Record<string, string> {
  const sorted = [...summaries].sort((a, b) => b.mean - a.mean)
  const k = sorted.length
  const out: Record<string, string> = {}
  if (k === 0) return out
  if (k === 1 || !(df > 0)) {
    for (const s of sorted) out[s.sample] = 'a'
    return out
  }

  // sig[i][j] (i < j in sorted order) = means i and j differ.
  const sig: boolean[][] = sorted.map(() => sorted.map(() => false))
  for (let span = k; span >= 2; span--) {
    for (let i = 0; i + span - 1 < k; i++) {
      const j = i + span - 1
      // Protection: if a wider range containing this one was not significant, stop.
      const insideNs = (i > 0 && !sig[i - 1][j]) || (j < k - 1 && !sig[i][j + 1])
      if (method === 'duncan' && span < k && insideNs) continue
      const a = sorted[i]
      const b = sorted[j]
      const se = Math.sqrt((mse / 2) * (1 / a.n + 1 / b.n))
      const q = criticalQ(method, span, k, df, alpha)
      sig[i][j] = a.mean - b.mean > q * se
    }
  }

  // Insert-and-absorb (Piepho 2004): each column is a set of means that share a letter.
  let cols: boolean[][] = [sorted.map(() => true)]
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      if (!sig[i][j]) continue
      const next: boolean[][] = []
      for (const c of cols) {
        if (c[i] && c[j]) {
          const left = [...c]
          const right = [...c]
          left[j] = false
          right[i] = false
          next.push(left, right)
        } else next.push(c)
      }
      cols = absorb(next)
    }
  }
  cols.sort((x, y) => x.indexOf(true) - y.indexOf(true) || y.lastIndexOf(true) - x.lastIndexOf(true))

  sorted.forEach((s, i) => {
    out[s.sample] = cols.map((c, ci) => (c[i] ? letterFor(ci) : '')).join('')
  })
  return out
}

function absorb(cols: boolean[][]) {
  const keep: boolean[][] = []
  cols.forEach((c, ci) => {
    const covered = cols.some((d, di) => {
      if (di === ci) return false
      const subset = c.every((v, i) => !v || d[i])
      const same = c.every((v, i) => v === d[i])
      return subset && (!same || di < ci)
    })
    if (!covered) keep.push(c)
  })
  return keep
}

const letterFor = (i: number) => (i < 26 ? String.fromCharCode(97 + i) : `${String.fromCharCode(97 + (i % 26))}${Math.floor(i / 26)}`)

/** "p < 0.001", "p = 0.032" */
export function formatP(p: number) {
  if (!Number.isFinite(p)) return 'p = –'
  if (p < 0.001) return 'p < 0.001'
  return `p = ${p.toFixed(3)}`
}