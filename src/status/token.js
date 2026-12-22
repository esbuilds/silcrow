// Tokens for the requester's no-login status link. Pure: makes a token, checks its shape, and names the KV keys.
import { randomBytes } from 'node:crypto';

// 32 random bytes, base64url: 43 characters, nothing that needs escaping in a query string.
export const newStatusToken = () => randomBytes(32).toString('base64url');
export const tokenShapeOk = t => typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t);

// status:<token> -> issue key (the page's lookup); status-of:<issue key> -> token (so a second reply reuses it).
export const statusKey = token => `status:${token}`;
export const statusOfKey = issueKey => `status-of:${issueKey}`;
