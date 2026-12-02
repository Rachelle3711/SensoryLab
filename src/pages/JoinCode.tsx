import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import './Panel.css'

/** For panelists who can't scan the QR code: type the 6-character code instead. */
export default function JoinCode() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    const clean = code.replace(/[^a-z0-9]/gi, '').toUpperCase()
    if (clean.length !== 6) return setError('The code has 6 letters and numbers, like VBXQ24.')
    navigate(`/join/${clean}`)
  }

  return (
    <div className="pn">
      <form className="pn-page" onSubmit={submit} noValidate>
        <div className="pn-brand"><Logo size={26} /><span>SensoryLab</span></div>
        <div className="pn-intro">
          <h1>Join a taste test</h1>
          <p>Type the code the researcher gave you, or scan the QR code with your phone camera.</p>
        </div>
        <div className="field">
          <label htmlFor="code">Study code</label>
          <input
            id="code"
            className="pn-code-input"
            value={code}
            onChange={(e) => { setCode(e.target.value.toUpperCase()); setError('') }}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={8}
            placeholder="VBXQ24"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'code-error' : undefined}
          />
          {error && <p id="code-error" className="field-error">{error}</p>}
        </div>
        <div className="pn-bottom">
          <button type="submit" className="btn btn-primary pn-wide">Join</button>
        </div>
      </form>
    </div>
  )
}