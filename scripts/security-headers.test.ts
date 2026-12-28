import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { securityHeaders } from './security-headers';

const page = '<script id="a">hello()</script><script type="module" src="x.js"></script>';

describe('securityHeaders', () => {
  it('allows the page’s own small script by its fingerprint, and no other', () => {
    const text = securityHeaders(page);
    const print = createHash('sha256').update('hello()').digest('base64');
    expect(text).toContain(`script-src 'self' 'wasm-unsafe-eval' 'sha256-${print}';`);
    expect(text.match(/sha256-/g)).toHaveLength(1);
  });
  it('lets the app reach the sync database only when there is one', () => {
    expect(securityHeaders(page, 'https://x.dexie.cloud/')).toContain("connect-src 'self' https://x.dexie.cloud wss://x.dexie.cloud;");
    expect(securityHeaders(page)).toContain("connect-src 'self';");
  });
  it('keeps each line within Cloudflare’s 2,000 characters', () => {
    for (const line of securityHeaders(page, 'https://x.dexie.cloud').split('\n')) expect(line.length).toBeLessThan(2000);
  });
});
