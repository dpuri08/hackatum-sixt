export type TripSceneMood = 'airport' | 'ski'

export const tripSuggestions = [
  { label: 'Airport pickup', mood: 'airport', prompt: 'I need a car for an airport pickup.' },
  { label: 'Ski weekend', mood: 'ski', prompt: "I'm planning a ski weekend, which car do you recommend?" },
] as const satisfies ReadonlyArray<{ label: string; mood: TripSceneMood; prompt: string }>
