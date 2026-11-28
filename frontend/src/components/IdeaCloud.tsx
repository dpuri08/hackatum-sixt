import { useState } from 'react'
import type { ConversationView, FieldInput, Suggestion, TripPatch } from '../lib/api'
import { CarDeck } from './deck/CarDeck'
import { CarOptions } from './journey/CarOptions'
import { HandoffDone, QuoteReview } from './journey/QuoteReview'
import { TripFields } from './journey/TripFields'
import { TripSummary, WeatherStrip } from './journey/TripSummary'
import './idea-cloud.css'
import './journey/journey.css'

type IdeaCloudProps = {
  view: ConversationView | null
  busy: boolean
  prompt: string
  error: string
  onRetry?: () => void
  onPatch: (patch: TripPatch) => void
  onSelect: (offerId: string) => Promise<void> | void
  onConfirm: () => void
}

const HEADING: Record<ConversationView['next_step']['type'], string> = {
  describe_trip: 'A little thought. A new direction.',
  ask_question: 'Your trip, taking shape.',
  collect_fields: 'Almost there.',
  show_options: 'Your cars, lined up.',
  no_results: 'Nothing fits just yet.',
  review_quote: 'One last look.',
  handoff_complete: 'Ready for the road.',
}

/** Builds the inputs for a "no results" suggestion that opens a field instead of patching directly. */
function fieldsFor(suggestion: Suggestion, view: ConversationView): FieldInput[] {
  const at = (key: 'pickup_at' | 'return_at', label: string): FieldInput => ({
    field: key, label, input: 'datetime', options: [], value: view.trip[key]?.value ?? null, hint: null,
  })
  if (suggestion.field === 'pickup_at' || suggestion.field === 'return_at') {
    return [at('pickup_at', 'Pickup date and time'), at('return_at', 'Return date and time')]
  }
  return [{ field: suggestion.field ?? 'pickup_location', label: 'Pickup location', input: 'location', options: [], value: null, hint: 'Airport, station or city' }]
}

export function IdeaCloud({ view, busy, prompt, error, onRetry, onPatch, onSelect, onConfirm }: IdeaCloudProps) {
  const [editing, setEditing] = useState<Suggestion | null>(null)
  const [changingCar, setChangingCar] = useState(false)
  const [layout, setLayout] = useState<'deck' | 'list'>('deck')
  const step = view?.next_step
  const heading = busy ? 'Connecting the dots' : error && !view ? 'Let’s try that again.' : step ? HEADING[step.type] : HEADING.describe_trip
  const showWeather = view?.weather && (step?.type === 'show_options' || step?.type === 'review_quote')
  const choosing = step?.type === 'show_options'

  const picker = (selectedId?: string) =>
    view && (
      <div className="journey-picker">
        {/* Swipe / List switch, switched off for now. Uncomment to offer the list view again.
        <div className="picker-switch" role="group" aria-label="How to show the cars">
          <button type="button" aria-pressed={layout === 'deck'} onClick={() => setLayout('deck')}>Swipe</button>
          <button type="button" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}>List</button>
        </div>
        */}
        {layout === 'deck' ? (
          <CarDeck key={view.turn} recommendations={view.recommendations} busy={busy} onChoose={onSelect} onShowList={() => setLayout('list')} />
        ) : (
          <CarOptions recommendations={view.recommendations} busy={busy} selectedId={selectedId} onSelect={onSelect} />
        )}
      </div>
    )

  return (
    <section className={`idea-cloud${busy ? ' is-busy' : ''}${choosing && !busy ? ' is-choosing' : ''}`} aria-label="Your trip" aria-busy={busy}>
      <header className="idea-cloud__heading">
        <span>ORBIT / {view ? `STEP ${view.turn}` : 'EXPLORATION'}</span>
        <h2>{heading}</h2>
        {prompt && <p className="idea-cloud__prompt">{prompt}</p>}
      </header>
      <div className={`idea-cloud__core${busy ? ' is-thinking' : ''}${choosing && !busy ? ' is-collapsed' : ''}`} aria-hidden="true">
        <svg viewBox="0 0 440 150" fill="none">
          <path className="idea-cloud__contour" pathLength="1" d="M77 86C30 52 113 3 152 36C173-8 250 12 266 29C332-2 381 44 355 67C417 90 348 144 303 119C272 161 202 123 178 129C103 153 49 119 77 86Z" />
          <path className="idea-cloud__contour idea-cloud__contour--inner" pathLength="1" d="M91 73C62 28 142 28 164 47C190 13 249 33 272 40C337 16 369 65 339 82C372 117 305 131 278 110C242 143 189 109 166 115C112 136 62 100 91 73Z" />
          <path className="idea-cloud__thread" d="M45 82C104 139 161 15 220 73S343 119 396 72M54 94C121 28 157 129 224 77S331 28 389 94" />
          <circle cx="220" cy="76" r="4" fill="#ff9d58" />
        </svg>
        <span>{busy ? 'THINKING' : step?.type === 'show_options' ? 'POSSIBILITIES' : 'YOUR NEXT CHAPTER'}</span>
      </div>

      <p className="idea-cloud__status" role="status">
        {busy ? 'Reading your plans and checking what SIXT has…' : !view && !error ? 'Speak or write your plans, then send.' : ''}
      </p>

      {error && (
        <div className="idea-cloud__error" role="alert">
          <p>{error}</p>
          {onRetry && <button type="button" onClick={onRetry} disabled={busy}>Try again</button>}
        </div>
      )}

      {view && (
        <div className="journey">
          {view.reply && <p className="journey-reply">{view.reply.text}</p>}
          {choosing && picker()}
          <TripSummary trip={view.trip} />

          {step?.type === 'ask_question' && step.fields.length > 0 && (
            <TripFields key={view.turn} fields={step.fields} busy={busy} onSubmit={onPatch} intro="Answer in your own words, or pick here:" />
          )}
          {step?.type === 'collect_fields' && <TripFields key={view.turn} fields={step.fields} busy={busy} onSubmit={onPatch} />}

          {step?.type === 'no_results' && (
            <div className="journey-fields">
              <div className="journey-fields__choices">
                {step.suggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="journey-chip"
                    disabled={busy}
                    aria-pressed={editing?.id === s.id}
                    onClick={() => (s.patch ? onPatch(s.patch) : setEditing(s))}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              {editing && (
                <TripFields key={editing.id} fields={fieldsFor(editing, view)} busy={busy} onSubmit={onPatch} submitLabel="Search again" />
              )}
            </div>
          )}

          {showWeather && view.weather && <WeatherStrip weather={view.weather} />}

          {step?.type === 'review_quote' && view.quote && (
            <>
              <QuoteReview quote={view.quote} busy={busy} onConfirm={onConfirm} onChangeCar={() => setChangingCar((v) => !v)} />
              {changingCar && picker(view.quote.offer_id)}
            </>
          )}

          {step?.type === 'handoff_complete' && view.booking && <HandoffDone booking={view.booking} />}

          {view.notices.length > 0 && (
            <ul className="journey-notices" aria-label="About this data">
              {view.notices.map((n) => <li key={n}>{n}</li>)}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
