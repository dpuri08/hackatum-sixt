/** Header links. Pages that exist have a route; the others go to the home page for now. */
export const navigationLinks = [
  { label: 'Cars', to: '/' },
  { label: 'Vans', to: '/' },
  { label: 'Business', to: '/' },
  { label: 'Protection Pass', to: '/protection-pass' }, // concept page
  { label: 'Dashboard', to: '/dashboard' }, // Miracle's personal rental dashboard
  { label: 'My bookings', to: '/bookings' },
  { label: 'Sign in', to: '/' },
] as const
