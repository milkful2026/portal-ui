/** Seconds of slack so a token that expires while a request is in flight is
 * treated as already expired. */
const EXPIRY_SKEW_SECONDS = 10;

/** True when the JWT's `exp` claim is in the past (or about to be). A token
 * that can't be decoded, or has no `exp`, counts as expired, failing closed:
 * the request isn't sent and the admin signs in again.
 *
 * This only decides whether a request is worth sending. The server still
 * verifies the token and the admin's access on every request. */
export function isTokenExpired(token: string, nowMs: number = Date.now()): boolean {
  try {
    const payload = token.split('.')[1];
    if (!payload) return true;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const { exp } = JSON.parse(atob(padded)) as { exp?: unknown };
    if (typeof exp !== 'number') return true;
    return exp - EXPIRY_SKEW_SECONDS <= nowMs / 1000;
  } catch {
    return true;
  }
}
