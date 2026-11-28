export type Idea = {
  id: string
  title: string
  description: string
}

/** Validate display data only. Interpreting the prompt belongs to the backend. */
export function normalizeIdeas(value: unknown): Idea[] | null {
  if (!Array.isArray(value)) return null
  const ids = new Set<string>()
  const ideas: Idea[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object'
      || typeof item.id !== 'string' || !item.id.trim()
      || typeof item.title !== 'string' || !item.title.trim()
      || typeof item.description !== 'string' || ids.has(item.id)) return null
    ids.add(item.id)
    ideas.push({ id: item.id, title: item.title.trim(), description: item.description })
  }
  return ideas
}