import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './PrintSheet.css'

/** Content that only appears on paper, when printSheet(name) is called. */
export default function PrintSheet({ name, children }: { name: string; children: ReactNode }) {
  return createPortal(<div className="print-sheet" data-print-sheet={name}>{children}</div>, document.body)
}