// Pin the official musl CLI and verify its npm integrity before unpacking it.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const integrity = {
  x64: '8hpOy4jogGewFDKDIyh4sLiDKsMKYmP0s6Y5xh2EgVgAkIjvj9sftxw2s9u6Ah4xKoUZ9nbu1Zbf4K03jL4qmg==',
  arm64: 'mEKapEaz3mYXj27b2qXQT0da7whVAMr0hojM1EO7O4wo63XiJnTUVnMj6C3B6vh8yo5Y7ONFwpFq/264+4FCyQ==',
}[process.arch];
if (!integrity) throw new Error('Unsupported OpenCode container architecture');
const name = `opencode-linux-${process.arch}-musl`;
const response = await fetch(`https://registry.npmjs.org/${name}/-/${name}-1.19.6.tgz`, {
  redirect: 'error', signal: AbortSignal.timeout(120_000),
});
if (!response.ok) throw new Error(`OpenCode download failed: ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash('sha512').update(bytes).digest('base64') !== integrity) {
  throw new Error('OpenCode integrity mismatch');
}
writeFileSync('/tmp/opencode.tgz', bytes);
