// Sends waiting mass-campaign emails after the page has already answered, so nobody waits for the email provider.
import { waitUntil } from '@vercel/functions';
import { flushQueue } from './mass';
import { logError } from './security';

export function sendSoon(ms = 12_000) {
  const p = flushQueue(ms).then(() => {}, (e) => logError('mass.send', e));
  try { waitUntil(p); } catch { /* not on Vercel: the promise simply runs on */ }
}
