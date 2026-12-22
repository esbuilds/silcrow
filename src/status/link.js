// The Forge side of the status link: make or reuse the token for a request, store it, and return the full URL
// for the public reply. Not called from the tests (it needs Forge); the rules are in token.js and page.js.
import { webTrigger } from '@forge/api';
import { kv } from '../forge.js';
import { newStatusToken, tokenShapeOk, statusKey, statusOfKey } from './token.js';

export const STATUS_MODULE = 'responsive-status'; // manifest: webtrigger key

// Reuses the token from the first public reply, so a delay notice and the letter carry the same link.
export async function statusLinkFor(issueKey) {
  const existing = await kv.get(statusOfKey(issueKey));
  const token = tokenShapeOk(existing) ? existing : newStatusToken();
  if (token !== existing) {
    await kv.set(statusKey(token), issueKey);
    await kv.set(statusOfKey(issueKey), token);
  }
  const base = await webTrigger.getUrl(STATUS_MODULE);
  return `${base}?token=${token}`;
}
