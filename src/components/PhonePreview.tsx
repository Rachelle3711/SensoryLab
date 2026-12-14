import { HEDONIC_LABELS, type DraftAttribute } from '../lib/study'
import './PhonePreview.css'

type Props = {
  attribute?: DraftAttribute
  index: number
  total: number
  sampleCount: number
  codes: (string | undefined)[]
}

/** A small phone showing one question the way a panelist will see it. */
export default function PhonePreview({ attribute, index, total, sampleCount, codes }: Props) {
  const code = codes[0] ?? '•••'
  const pct = total ? Math.round(((index + 1) / total) * 100) : 0
  const points = attribute?.scale.type === 'hedonic' ? attribute.scale.points : 9

  return (
    <div className="pp-phone">
      <div className="pp-screen">
        {!attribute ? (
          <p className="pp-empty">Add an attribute to see the ballot.</p>
        ) : (
          <>
            <div className="pp-top">
              <span>{attribute.scale.type === 'odd' || attribute.scale.type === 'comment' ? 'Set 1 of 1' : `Round 1 of ${Math.max(sampleCount, 1)}`}</span>
              <span>Question {index + 1} of {total}</span>
            </div>
            <div className="pp-bar"><span style={{ width: `${pct}%` }} /></div>

            {attribute.scale.type === 'odd' ? (
              <>
                <p className="pp-question">{attribute.prompt || attribute.label}</p>
                <div className="pp-cups">
                  {[codes[0], codes[1], codes[0]].map((c, i) => (
                    <div key={i} className="pp-cup">
                      <svg width="30" height="34" viewBox="0 0 34 38" aria-hidden="true"><path d="M3 4h28l-4 30a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3z" fill="#E3F0ED" stroke="#0E6B66" strokeWidth="2" /><path d="M6 14h22" stroke="#0E6B66" strokeWidth="2" /></svg>
                      <span>{c ?? '•••'}</span>
                    </div>
                  ))}
                </div>
                <p className="pp-note">Each cup gets its own code when the test goes live.</p>
              </>
            ) : attribute.scale.type === 'comment' ? (
              <>
                <p className="pp-question">{attribute.prompt || attribute.label}</p>
                <div className="pp-textarea">e.g. less sweet, more sour</div>
              </>
            ) : (
              <>
                <div className="pp-code">
                  <span>Taste the cup marked</span>
                  <strong>{code}</strong>
                </div>
                <p className="pp-question">{attribute.prompt || 'Your question appears here'}</p>
                {attribute.scale.type === 'hedonic' && (
                  <div className="pp-options">
                    {HEDONIC_LABELS[attribute.scale.points].slice(0, 4).map((l, i) => <span key={l} className="pp-option">{l}<b>{points - i}</b></span>)}
                    <span className="pp-more">+ {attribute.scale.points - 4} more</span>
                  </div>
                )}
                {attribute.scale.type === 'line' && (
                  <div className="pp-slider">
                    <div className="pp-track"><span className="pp-thumb" /></div>
                    <div className="pp-anchors"><span>{attribute.scale.low || 'Low'}</span><span>{attribute.scale.high || 'High'}</span></div>
                    <p className="pp-note">No numbers are shown to the panelist.</p>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}