/**
 * What to do with a file kept both here and online. Each argument is the file's fingerprint, or undefined if it isn't there.
 * `before` is what both sides had after the last sync, which shows who changed it since.
 * @returns {'same' | 'send' | 'fetch' | 'ask'}
 */
export function decide({ here, online, before }) {
  if (here === online) return 'same';
  if (!online) return 'send';
  if (!here) return 'fetch';
  if (online === before) return 'send';
  if (here === before) return 'fetch';
  return 'ask'; // changed on both sides
}

export async function fingerprint(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
