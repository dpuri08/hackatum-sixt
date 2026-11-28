// MOCK DATA — not production. Inline SVG so the mock cars need no network or asset files.
// TODO: remove together with MOCK_CARS once cars come with real image URLs.
export function mockCarImage(colour: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="200" viewBox="0 0 360 200">` +
    `<rect width="360" height="200" fill="${colour}"/>` +
    `<path d="M70 130 L95 90 H245 L285 130 Z" fill="#264653"/>` +
    `<rect x="50" y="120" width="260" height="35" rx="10" fill="#264653"/>` +
    `<circle cx="105" cy="158" r="20" fill="#111"/><circle cx="255" cy="158" r="20" fill="#111"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}
