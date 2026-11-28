export type TripSceneMood = 'airport' | 'ski'

export const tripSuggestions = [
  { label: 'Airport pickup', mood: 'airport', prompt: 'I need a car for an airport pickup.' },
  { label: 'Ski weekend', mood: 'ski', prompt: "I'm planning a ski weekend, which car do you recommend?" },
] as const satisfies ReadonlyArray<{ label: string; mood: TripSceneMood; prompt: string }>

export const chatSuggestions = [
  'What would you suggest for a city break?',
  'I need a car at Munich Airport tomorrow 10:00 for 3 days',
  'Ski trip to Innsbruck with 4 people and skis',
] as const
