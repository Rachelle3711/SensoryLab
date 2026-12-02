import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Family, ServingMode, Status } from './study'

export type StudyRow = {
  id: string
  title: string
  family: Family
  method: string
  status: Status
  join_code: string | null
  serving_mode: ServingMode
  rinse_between: boolean
  target_panel: number
  replicates: number
  consent_text: string
  went_live_at: string | null
  closed_at: string | null
}
export type SampleRow = { id: string; name: string; description: string; code: string; code_b: string | null; position: number }

type Loaded = { study: StudyRow | null; samples: SampleRow[]; attributeCount: number; error: string }

async function fetchStudy(id: string): Promise<Loaded> {
  const samplesQuery = (cols: string) => supabase.from('samples').select(cols).eq('study_id', id).order('position')
  const [st, smFull, at] = await Promise.all([
    supabase.from('studies').select('*').eq('id', id).maybeSingle(),
    samplesQuery('id, name, description, code, code_b, position'),
    supabase.from('attributes').select('id', { count: 'exact', head: true }).eq('study_id', id),
  ])
  // before 02_triangle.sql has been run there is no code_b column: load the samples without it
  const sm = smFull.error ? await samplesQuery('id, name, description, code, position') : smFull
  if (st.error || !st.data) return { study: null, samples: [], attributeCount: 0, error: 'We couldn’t find this study. It may have been deleted.' }
  return { study: st.data as StudyRow, samples: (sm.data ?? []) as unknown as SampleRow[], attributeCount: at.count ?? 0, error: '' }
}

/** Loads one study with its samples and the number of attributes. */
export function useStudy(id: string | undefined) {
  const [data, setData] = useState<Loaded & { loading: boolean }>({ study: null, samples: [], attributeCount: 0, error: '', loading: true })

  const reload = useCallback(async () => {
    if (!id) return
    const loaded = await fetchStudy(id)
    setData({ ...loaded, loading: false })
  }, [id])

  useEffect(() => {
    if (!id) return
    let alive = true
    fetchStudy(id).then((loaded) => {
      if (alive) setData({ ...loaded, loading: false })
    })
    return () => {
      alive = false
    }
  }, [id])

  return { ...data, reload }
}

/** Prints only the part of the page marked with data-print-sheet="<name>". */
export function printSheet(name: string) {
  document.body.dataset.print = name
  const clear = () => {
    delete document.body.dataset.print
    window.removeEventListener('afterprint', clear)
  }
  window.addEventListener('afterprint', clear)
  window.print()
}