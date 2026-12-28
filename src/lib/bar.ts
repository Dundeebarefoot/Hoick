/**
 * The phone's bottom bar: Today, Timer and More are always there, with up to two buttons of your own
 * between. Pure.
 */
export const BAR_KEY = '#bar';
export const BAR_MAX = 2;

/** What can be added, in alphabetical order. `owns` are the screens it stays lit on. */
export const BAR_ITEMS = [
  { key: 'pass', label: 'Gym pass', to: '/pass', owns: /^\/pass/ },
  { key: 'library', label: 'Library', to: '/library', owns: /^\/(library|note\/|exercises|exercise\/)/ },
  { key: 'plan', label: 'Plan', to: '/plan', owns: /^\/(plan|programme\/|classics\/|routine\/)/ },
  { key: 'scan', label: 'QR scanner', to: '/scan', owns: /^\/scan/ },
  { key: 'review', label: 'Review', to: '/review', owns: /^\/(review|progress|history|calendar)/ },
  { key: 'track', label: 'Track', to: '/track/new', owns: /^\/track\// },
] as const;

export type BarKey = (typeof BAR_ITEMS)[number]['key'];

/** The buttons chosen, as saved: only ones this version knows, and no more than fit. */
export const readBar = (value: unknown): BarKey[] =>
  Array.isArray(value) ? BAR_ITEMS.map((i) => i.key).filter((k) => value.includes(k)).slice(0, BAR_MAX) : [];
