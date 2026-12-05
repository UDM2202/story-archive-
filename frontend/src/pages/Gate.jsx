import { useState } from 'react'
import Sigil from '../components/Sigil'
import { api } from '../lib/api'

export default function Gate({ onEnter }) {
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!key.trim()) return
    setBusy(true)
    setError('')
    try {
      await api.enter(key)
      onEnter()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <main className="gate">
      <div className="gate__haze" aria-hidden="true" />
      <form className={`gate__panel ${error ? 'gate__panel--denied' : ''}`} onSubmit={submit}>
        <Sigil size={74} />
        <h1 className="gate__title">The Obsidian Archive</h1>
        <p className="gate__lede">
          This vault is sealed to uninvited eyes.
          <br />
          Present your access key to enter.
        </p>
        <label htmlFor="access-key" className="sr-only">
          Access key
        </label>
        <input
          id="access-key"
          className="input input--center"
          type="password"
          autoComplete="current-password"
          placeholder="enter access key"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? 'gate-error' : undefined}
          autoFocus
        />
        <button type="submit" className="btn btn--outline btn--block" disabled={busy}>
          {busy ? 'Unsealing…' : 'Enter the Archive'}
        </button>
        <p id="gate-error" className="form-error" role="alert">
          {error}
        </p>
      </form>
    </main>
  )
}
