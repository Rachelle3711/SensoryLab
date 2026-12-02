// Serving orders. williamsRow must give exactly the same answer as the
// database function public.williams_row, which decides each panelist's real order.

/** Row r (0-based) of a Williams Latin square for n samples, as positions 0..n-1.
 *  Even n: n rows. Odd n: 2n rows, each row followed by its mirror image. */
export function williamsRow(n: number, r: number): number[] {
  const first = [0]
  let lo = 1
  let hi = n - 1
  while (first.length < n) {
    first.push(lo++)
    if (first.length === n) break
    first.push(hi--)
  }
  const rows = n % 2 === 0 ? n : 2 * n
  const rr = ((r % rows) + rows) % rows
  const base = n % 2 === 0 ? rr : Math.floor(rr / 2)
  const row = first.map((k) => (k + base) % n)
  return n % 2 === 1 && rr % 2 === 1 ? row.reverse() : row
}

/** How many panelists before the balanced pattern repeats. */
export const williamsCycle = (n: number) => (n % 2 === 0 ? n : 2 * n)

/** The six triangle orders as positions of sample A (0) and B (1): AAB, BBA, ABA, BAB, BAA, ABB.
 *  Must match public.triangle_row: the odd sample alternates, so an early stop stays near balanced. */
export const TRIANGLE_ROWS: [number, number, number][] = [
  [0, 0, 1], [1, 1, 0], [0, 1, 0],
  [1, 0, 1], [1, 0, 0], [0, 1, 1],
]

export const triangleRow = (r: number) => TRIANGLE_ROWS[((r % 6) + 6) % 6]

/** "AAB", "BAB" … for a triangle row. */
export const triangleName = (row: number[]) => row.map((p) => (p === 0 ? 'A' : 'B')).join('')

type Coded = { code: string; code_b?: string | null }

/** The three cup codes for a triangle row: a sample's first cup carries its code, its second cup code_b. */
export function triangleCups<T extends Coded>(row: number[], samples: T[]): { sample: T; code: string }[] {
  const seen = new Set<number>()
  return row.map((p) => {
    const sample = samples[p]
    const code = seen.has(p) ? (sample?.code_b ?? '') : (sample?.code ?? '')
    seen.add(p)
    return { sample, code }
  })
}

/** Cup codes for a served list of sample ids: a sample's second cup carries code_b. */
export function cupCodes(ids: string[], samples: { id: string; code: string; code_b?: string | null }[]) {
  const seen = new Set<string>()
  return ids.map((id) => {
    const s = samples.find((x) => x.id === id)
    const code = seen.has(id) ? s?.code_b : s?.code
    seen.add(id)
    return code ?? ''
  })
}