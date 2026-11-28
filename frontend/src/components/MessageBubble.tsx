import clsx from 'clsx'
import Markdown from 'react-markdown'
import type { Message } from '../store/chat'
import { ToolCallCard } from './ToolCallCard'

export function MessageBubble({ message, streaming }: { message: Message; streaming: boolean }) {
  const isUser = message.role === 'user'
  return (
    <div className={clsx('flex', isUser ? 'justify-end' : 'justify-start')}>
      <div className={clsx('max-w-[80%] space-y-2', isUser && 'text-right')}>
        {message.toolCalls.length > 0 && (
          <div className="space-y-1 text-left">
            {message.toolCalls.map((c) => (
              <ToolCallCard key={c.id} call={c} />
            ))}
          </div>
        )}
        {(message.text || (streaming && !message.toolCalls.length)) && (
          <div
            className={clsx(
              'inline-block rounded-2xl px-4 py-2.5 text-left leading-relaxed',
              isUser ? 'bg-sixt-orange text-white' : 'bg-sixt-card text-white/90',
            )}
          >
            {message.text ? (
              <div className="prose-chat">
                <Markdown>{message.text}</Markdown>
              </div>
            ) : (
              <span className="animate-pulse text-sixt-muted">Thinking…</span>
            )}
          </div>
        )}
        {message.error && <p className="text-sm text-red-400">⚠ {message.error}</p>}
      </div>
    </div>
  )
}
