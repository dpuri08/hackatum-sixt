import type { CSSProperties } from 'react'
import Markdown from 'react-markdown'
import type { Message } from '../store/chat'
import { ToolCallCard } from './ToolCallCard'
import './idea-cloud.css'

type IdeaCloudProps = {
  message?: Message
  busy: boolean
  prompt: string
  onRetry?: () => void
}

export function IdeaCloud({ message, busy, prompt, onRetry }: IdeaCloudProps) {
  const ideas = !busy && !message?.error
    ? message?.ideas?.length ? message.ideas : message?.text
      ? [{ id: 'response', title: 'Your next direction', description: message.text }] : []
    : []
  return (
    <section className="idea-cloud" aria-label="Your ideas" aria-busy={busy}>
      <header className="idea-cloud__heading">
        <span>ORBIT / EXPLORATION</span>
        <h2>{busy ? 'Connecting the dots' : ideas.length ? 'Your ideas, taking shape.' : message?.error ? 'Let’s try that again.' : 'A little thought. A new direction.'}</h2>
        {prompt && <p className="idea-cloud__prompt">{prompt}</p>}
      </header>
      <div className={`idea-cloud__core${busy ? ' is-thinking' : ''}`} aria-hidden="true">
        <svg viewBox="0 0 440 150" fill="none">
          <path className="idea-cloud__contour" pathLength="1" d="M77 86C30 52 113 3 152 36C173-8 250 12 266 29C332-2 381 44 355 67C417 90 348 144 303 119C272 161 202 123 178 129C103 153 49 119 77 86Z" />
          <path className="idea-cloud__contour idea-cloud__contour--inner" pathLength="1" d="M91 73C62 28 142 28 164 47C190 13 249 33 272 40C337 16 369 65 339 82C372 117 305 131 278 110C242 143 189 109 166 115C112 136 62 100 91 73Z" />
          <path className="idea-cloud__thread" d="M45 82C104 139 161 15 220 73S343 119 396 72M54 94C121 28 157 129 224 77S331 28 389 94" />
          <circle cx="220" cy="76" r="4" fill="#ff9d58" />
        </svg>
        <span>{busy ? 'THINKING' : ideas.length ? 'POSSIBILITIES' : 'YOUR NEXT CHAPTER'}</span>
      </div>
      <p className="idea-cloud__status" role="status">{busy ? 'Reading your plans and finding the connections…' : !message ? 'Speak or write your plans, then send to reveal the ideas.' : !ideas.length && !message.error ? 'No ideas returned yet. Tell ORBIT a little more.' : ''}</p>
      {message?.error && <div className="idea-cloud__error" role="alert"><p>{message.error}</p>{onRetry && <button type="button" onClick={onRetry}>Try again</button>}</div>}
      <div className="idea-cloud__branches">
        {ideas.map((idea, index) => (
          <article key={idea.id} className="idea-cloud__idea" style={{ '--idea-delay': `${Math.min(index, 8) * 130}ms` } as CSSProperties}>
            <svg className="idea-cloud__branch" viewBox="0 0 240 60" preserveAspectRatio="none" aria-hidden="true">
              <path pathLength="1" d="M120 0C143 14 102 19 126 30S112 43 120 58" />
              <circle cx="120" cy="57" r="2" />
            </svg>
            <div className="idea-cloud__card">
              <span className="idea-cloud__number">{String(index + 1).padStart(2, '0')}</span>
              <h3>{idea.title}</h3>
              <div className="prose-chat"><Markdown>{idea.description}</Markdown></div>
            </div>
          </article>
        ))}
      </div>
      {!busy && message && message.toolCalls.length > 0 && <details className="idea-cloud__tools"><summary>Details from ORBIT</summary>{message.toolCalls.map((call) => <ToolCallCard key={call.id} call={call} />)}</details>}
    </section>
  )
}