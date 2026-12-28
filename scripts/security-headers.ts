import { createHash } from 'node:crypto';

/**
 * The security rules sent with every page, in the form Cloudflare's `_headers` file wants.
 * The main one, the Content-Security-Policy, lets the browser run only the app's own code and
 * contact only the places the app needs. If the app ever needs a new place, add it here.
 */
export function securityHeaders(html: string, syncUrl?: string): string {
  // The page's own small scripts (the theme one) are allowed by their fingerprint.
  const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
    ([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`,
  );
  const sync = syncUrl?.trim().replace(/\/$/, '');
  const list = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' ');

  const policy = [
    "default-src 'self'",
    // wasm is the barcode reader.
    list("script-src 'self' 'wasm-unsafe-eval'", ...inline),
    // Sizes and colours are set on elements directly.
    "style-src 'self' 'unsafe-inline'",
    // Passes and drawings are kept as data; map pictures come from OpenStreetMap.
    list("img-src 'self' data: blob: https://tile.openstreetmap.org", sync),
    list("connect-src 'self'", sync, sync?.replace(/^https:/, 'wss:')),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    // No other site may show the app inside its own page.
    "frame-ancestors 'none'",
  ].join('; ');

  return [
    '/*',
    `  Content-Security-Policy: ${policy}`,
    '  X-Frame-Options: DENY',
    '  X-Content-Type-Options: nosniff',
    // OpenStreetMap asks to be told which site is using its maps.
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(self), geolocation=(self), microphone=(), payment=(), usb=()',
    '',
  ].join('\n');
}
