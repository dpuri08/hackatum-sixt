// Client for the FastAPI backend. /api is proxied to localhost:8000 by Vite in dev.
import type { Idea } from './ideas'

export type AgentEvent =
  | { type: 'ideas'; ideas: Idea[] }
  | { type: 'session'; session_id: string }
  | { type: 'text'; delta: string }
  | { type: 'tool_call'; id: string; name: string; arguments: Record<string, unknown> }
  | { type: 'tool_result'; id: string; name: string; result: unknown }
  | { type: 'done' }
  | { type: 'error'; message: string }

/** POST a chat message and call `onEvent` for each Server-Sent Event the agent streams back. */
export async function streamChat(
  message: string,
  sessionId: string | null,
  onEvent: (e: AgentEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, session_id: sessionId }),
    signal,
  })
  if (!res.ok || !res.body) throw new Error(`Chat request failed: ${res.status}`)

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer = (buffer + value).replace(/\r\n/g, '\n')
    let sep: number
    while ((sep = buffer.indexOf('\n\n')) !== -1) {
      const raw = buffer.slice(0, sep)
      buffer = buffer.slice(sep + 2)
      let event = 'message'
      const data: string[] = []
      for (const line of raw.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim()
        else if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
      }
      if (!data.length) continue
      const payload = JSON.parse(data.join('\n'))
      onEvent({ type: event, ...payload } as AgentEvent)
    }
  }
}

export async function resetChat(sessionId: string): Promise<void> {
  const response = await fetch(`/api/chat/${sessionId}`, { method: 'DELETE' })
  if (!response.ok) throw new Error(`Reset request failed: ${response.status}`)
}
