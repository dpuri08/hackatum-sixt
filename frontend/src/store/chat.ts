import { create } from 'zustand'
import { resetChat, streamChat, type AgentEvent } from '../lib/api'
import { normalizeIdeas, type Idea } from '../lib/ideas'

export type ToolCall = {
  id: string
  name: string
  arguments: Record<string, unknown>
  result?: unknown
}

export type Message = {
  id: string
  role: 'user' | 'assistant'
  text: string
  toolCalls: ToolCall[]
  ideas?: Idea[]
  error?: string
}

type ChatState = {
  sessionId: string | null
  messages: Message[]
  busy: boolean
  send: (text: string) => Promise<void>
  reset: () => Promise<void>
}

const uid = () => crypto.randomUUID()

export const useChat = create<ChatState>((set, get) => {
  // Apply a change to the assistant message currently being streamed
  const patchLast = (fn: (m: Message) => Message) =>
    set((s) => ({ messages: [...s.messages.slice(0, -1), fn(s.messages[s.messages.length - 1])] }))

  const handle = (e: AgentEvent) => {
    switch (e.type) {
      case 'ideas': {
        const ideas = normalizeIdeas(e.ideas)
        if (ideas) patchLast((m) => ({ ...m, ideas }))
        break
      }
      case 'session':
        set({ sessionId: e.session_id })
        break
      case 'text':
        patchLast((m) => ({ ...m, text: m.text + e.delta }))
        break
      case 'tool_call':
        patchLast((m) => ({ ...m, toolCalls: [...m.toolCalls, { id: e.id, name: e.name, arguments: e.arguments }] }))
        break
      case 'tool_result':
        patchLast((m) => ({
          ...m,
          toolCalls: m.toolCalls.map((t) => (t.id === e.id ? { ...t, result: e.result } : t)),
        }))
        break
      case 'error':
        patchLast((m) => ({ ...m, error: e.message }))
        break
    }
  }

  return {
    sessionId: null,
    messages: [],
    busy: false,

    send: async (text) => {
      if (get().busy) return
      set((s) => ({
        busy: true,
        messages: [
          ...s.messages,
          { id: uid(), role: 'user', text, toolCalls: [] },
          { id: uid(), role: 'assistant', text: '', toolCalls: [] },
        ],
      }))
      try {
        await streamChat(text, get().sessionId, handle)
      } catch (err) {
        patchLast((m) => ({ ...m, error: err instanceof Error ? err.message : String(err) }))
      } finally {
        set({ busy: false })
      }
    },

    reset: async () => {
      if (get().busy) return
      const id = get().sessionId
      if (id) await resetChat(id)
      set({ sessionId: null, messages: [] })
    },
  }
})
