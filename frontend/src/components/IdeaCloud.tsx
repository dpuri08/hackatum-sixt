import { useState } from 'react'
import type { ConversationView } from '../lib/api'
import { CubeLoader } from './cube-loader/CubeLoader'
import { JourneySteps, type JourneyActions } from './journey/JourneySteps'
import { TripFacts } from './journey/TripFacts'
import './idea-cloud.css'

type IdeaCloudProps = JourneyActions & {
  view: ConversationView | null
  busy: boolean
  error: string
  onRetry?: () => void
}

const HEADING: Record<ConversationView['next_step']['type'], string> = {
  describe_trip: 'A little thought. A new direction.',
  ask_question: 'Your trip, taking shape.',
  collect_fields: 'Almost there.',
  show_options: 'Your cars, lined up.',
  no_results: 'Nothing fits just yet.',
  review_quote: 'One last look.',
  handoff_complete: 'Ready for the road.',
  confirm_cancel: 'Are you sure?',
  booking_cancelled: 'Booking cancelled.',
}

export function IdeaCloud({ view, busy, error, onRetry, ...actions }: IdeaCloudProps) {
  const step = view?.next_step
  const heading = busy ? 'Connecting the dots' : error && !view ? 'Let’s try that again.' : step ? HEADING[step.type] : HEADING.describe_trip
  const choosing = step?.type === 'show_options'
  // The cube stays on screen until its fold-away animation ends, then its box collapses.
  const [cubeShown, setCubeShown] = useState(busy)
  if (busy && !cubeShown) setCubeShown(true)

  return (
    <section className={`idea-cloud${busy ? ' is-busy' : ''}${choosing && !busy ? ' is-choosing' : ''}${view ? ' has-facts' : ''}`} aria-label="Your trip" aria-busy={busy}>
      {/* What MATE has understood: left column on wide screens */}
      {view && <TripFacts trip={view.trip} />}
      <div className="idea-cloud__main">
      <header className="idea-cloud__heading">
        <h2>{heading}</h2>
      </header>
      <div className={`idea-cloud__core${busy ? ' is-thinking' : ''}${choosing && !busy ? ' is-collapsed' : ''}`} aria-hidden="true">
        <div className={`idea-cloud__cube${cubeShown ? '' : ' is-hidden'}`}>
          <CubeLoader active={busy} onHidden={() => setCubeShown(false)} />
        </div>
        {/* Label only while the cube is on screen (it belonged to the old cloud drawing) */}
        {busy && <span>THINKING</span>}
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

      {/* Keyed here, not on IdeaCloud, so the cube can fold away when the first answer arrives. */}
      {view && <JourneySteps key={view.conversation_id} view={view} busy={busy} showSummary={false} {...actions} />}
      </div>
    </section>
  )
}
