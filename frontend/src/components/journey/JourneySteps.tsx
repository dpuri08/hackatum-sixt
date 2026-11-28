import { useState } from 'react'
import type { ConversationView, FieldInput, Suggestion, TripPatch } from '../../lib/api'
import { dateTime } from '../../lib/format'
import { CarDeck } from '../deck/CarDeck'
import { CarOptions } from './CarOptions'
import { HandoffDone, QuoteReview } from './QuoteReview'
import { TripFields } from './TripFields'
import { TripSummary, WeatherStrip } from './TripSummary'
import './journey.css'

export type JourneyActions = {
  onSend: (text: string) => void
  onPatch: (patch: TripPatch) => void
  onSelect: (offerId: string) => Promise<void> | void
  onConfirm: () => void
  onConfirmCancel: () => void
}

type JourneyStepsProps = JourneyActions & {
  view: ConversationView
  busy: boolean
  /** Hide MATE's reply (the bookings panel already shows it in the transcript). */
  hideReply?: boolean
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

/** Everything MATE offers at the current step: questions, fields, the car deck, the quote, cancellation. */
export function JourneySteps({ view, busy, hideReply, onSend, onPatch, onSelect, onConfirm, onConfirmCancel }: JourneyStepsProps) {
  const [editing, setEditing] = useState<Suggestion | null>(null)
  const [changingCar, setChangingCar] = useState(false)
  const [layout, setLayout] = useState<'deck' | 'list'>('deck')
  const step = view.next_step
  const amend = view.mode === 'amend'
  const showWeather = view.weather && (step.type === 'show_options' || step.type === 'review_quote')

  const picker = (selectedId?: string) => (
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

  // Shortcut chips that send a message, e.g. "Cancel booking" when changing a booking.
  const messageChips = step.suggestions.filter((s) => s.message)

  return (
    <div className="journey">
      {!hideReply && view.reply && <p className="journey-reply">{view.reply.text}</p>}
      {step.type === 'show_options' && picker()}
      {!amend && <TripSummary trip={view.trip} />}

      {messageChips.length > 0 && (
        <div className="journey-fields__choices" role="group" aria-label="What MATE can do">
          {messageChips.map((s) => (
            <button key={s.id} type="button" className="journey-chip" disabled={busy} onClick={() => onSend(s.message!)}>
              {s.label}
            </button>
          ))}
        </div>
      )}

      {step.type === 'ask_question' && step.fields.length > 0 && (
        <TripFields
          key={view.turn}
          fields={step.fields}
          busy={busy}
          onSubmit={onPatch}
          intro="Answer in your own words, or pick here:"
          submitLabel={amend ? 'Check availability' : 'Find cars'}
        />
      )}
      {step.type === 'collect_fields' && <TripFields key={view.turn} fields={step.fields} busy={busy} onSubmit={onPatch} />}

      {step.type === 'no_results' && (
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

      {step.type === 'review_quote' && view.quote && (
        <>
          <QuoteReview
            quote={view.quote}
            busy={busy}
            amending={view.amending}
            onConfirm={onConfirm}
            onChangeCar={() => setChangingCar((v) => !v)}
          />
          {changingCar && picker(view.quote.offer_id)}
        </>
      )}

      {step.type === 'confirm_cancel' && view.amending && (
        <section className="journey-panel" aria-label="Cancel booking">
          <span className="idea-cloud__number">CANCEL BOOKING {view.amending.reference}</span>
          <h3>{view.amending.vehicle_name}</h3>
          <p className="journey-note">
            {view.amending.pickup_location.name} · {dateTime(view.amending.pickup_at)} – {dateTime(view.amending.return_at)}
          </p>
          <div className="journey-actions">
            <button type="button" className="journey-button" disabled={busy} onClick={onConfirmCancel}>
              Yes, cancel booking
            </button>
            <button type="button" className="journey-button journey-button--quiet" disabled={busy} onClick={() => onSend('No, keep my booking')}>
              Keep booking
            </button>
          </div>
        </section>
      )}

      {step.type === 'booking_cancelled' && view.amending && (
        <section className="journey-panel" aria-label="Booking cancelled">
          <span className="idea-cloud__number">BOOKING CANCELLED</span>
          <h3>Reference {view.amending.reference}</h3>
          <p className="journey-note">{view.reply?.text}</p>
        </section>
      )}

      {step.type === 'handoff_complete' && view.booking && <HandoffDone booking={view.booking} amended={amend} />}

      {view.notices.length > 0 && (
        <ul className="journey-notices" aria-label="About this data">
          {view.notices.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
    </div>
  )
}
