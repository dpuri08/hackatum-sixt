import { useState, type FormEvent } from 'react'
import type { FieldInput, TripPatch } from '../../lib/api'
import { toInputValue } from '../../lib/format'

type TripFieldsProps = {
  fields: FieldInput[]
  busy: boolean
  onSubmit: (patch: TripPatch) => void
  /** Shown above the inputs, e.g. "Or fill these in". */
  intro?: string
  submitLabel?: string
}

/** Inline inputs for the details the backend still needs. Sends one PATCH /trip. */
export function TripFields({ fields, busy, onSubmit, intro, submitLabel = 'Find cars' }: TripFieldsProps) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.field, f.input === 'datetime' ? toInputValue(f.value) : ''])),
  )
  const choices = fields.filter((f) => f.input === 'choice')
  const inputs = fields.filter((f) => f.input !== 'choice')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const patch: Record<string, unknown> = {}
    for (const f of inputs) {
      const v = values[f.field]?.trim()
      if (!v) continue
      if (f.input === 'location') patch[f.field] = { text: v }
      else if (f.input === 'datetime') patch[f.field] = `${v}:00`
      else if (f.input === 'number') patch[f.field] = Number(v)
      else patch[f.field] = v
    }
    if (Object.keys(patch).length) onSubmit(patch as TripPatch)
  }

  const canSubmit = inputs.some((f) => values[f.field]?.trim())

  return (
    <div className="journey-fields">
      {intro && <p className="journey-fields__intro">{intro}</p>}
      {choices.map((f) => (
        <div key={f.field} role="group" aria-label={f.label} className="journey-fields__group">
          <span className="journey-fields__label">{f.label}</span>
          <div className="journey-fields__choices">
            {f.options.map((o) => (
              <button
                key={o.value}
                type="button"
                className="journey-chip"
                disabled={busy}
                onClick={() => onSubmit({ [f.field]: { id: o.value } } as TripPatch)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      {inputs.length > 0 && (
        <form className="journey-fields__form" onSubmit={submit}>
          {inputs.map((f) => (
            <label key={f.field} className="journey-fields__group">
              <span className="journey-fields__label">{f.label}</span>
              <input
                className="journey-input"
                type={f.input === 'datetime' ? 'datetime-local' : f.input === 'number' ? 'number' : 'text'}
                placeholder={f.hint ?? undefined}
                value={values[f.field] ?? ''}
                onChange={(e) => setValues((s) => ({ ...s, [f.field]: e.target.value }))}
              />
            </label>
          ))}
          <button type="submit" className="journey-button" disabled={busy || !canSubmit}>
            {submitLabel}
          </button>
        </form>
      )}
    </div>
  )
}
