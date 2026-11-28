import type { ConversationView } from '../lib/api'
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

  return (
    <section className={`idea-cloud${busy ? ' is-busy' : ''}${choosing && !busy ? ' is-choosing' : ''}${view ? ' has-facts' : ''}`} aria-label="Your trip" aria-busy={busy}>
      {/* What MATE has understood: left column on wide screens */}
      {view && <TripFacts trip={view.trip} />}
      <div className="idea-cloud__main">
      <header className="idea-cloud__heading">
        <h2>{heading}</h2>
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

      {view && <JourneySteps view={view} busy={busy} showSummary={false} {...actions} />}
      </div>
    </section>
  )
}
