import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_KEY in .env.local')
}

export const supabase = createClient(url, key)

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>

/** Supabase returns at most 1000 rows per request, so ask page by page. */
export async function everyRow<T>(page: (from: number, to: number) => Page): Promise<T[]> {
  const size = 1000
  const rows: T[] = []
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1)
    if (error) throw new Error(error.message)
    rows.push(...((data ?? []) as T[]))
    if (!data || data.length < size) return rows
  }
}
