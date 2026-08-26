const FALLBACK = 'Australia/Melbourne';

/**
 * Hermes ships a reduced Intl and `resolvedOptions().timeZone` is not
 * guaranteed, so this never assumes it exists. The value is stored on every
 * row alongside the instant, which is what lets history render correctly
 * after a user moves. See docs/03-data-model.md §6.
 */
export function deviceTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof zone === 'string' && zone.length > 0 ? zone : FALLBACK;
  } catch {
    return FALLBACK;
  }
}
