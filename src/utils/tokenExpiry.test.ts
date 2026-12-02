import { describe, expect, it } from 'vitest';
import { isTokenExpired } from './tokenExpiry';

function token(payload: object): string {
  const enc = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${enc({ alg: 'none' })}.${enc(payload)}.sig`;
}

const NOW = 1_800_000_000_000; // ms

describe('isTokenExpired', () => {
  it('is false for a token valid well into the future', () => {
    expect(isTokenExpired(token({ exp: NOW / 1000 + 600 }), NOW)).toBe(false);
  });

  it('is true once exp has passed', () => {
    expect(isTokenExpired(token({ exp: NOW / 1000 - 1 }), NOW)).toBe(true);
  });

  it('treats a token about to expire as expired', () => {
    expect(isTokenExpired(token({ exp: NOW / 1000 + 5 }), NOW)).toBe(true);
  });

  it('fails closed for a token it cannot read', () => {
    expect(isTokenExpired('not-a-jwt', NOW)).toBe(true);
    expect(isTokenExpired(token({ sub: 'x' }), NOW)).toBe(true);
    expect(isTokenExpired('a.%%%.b', NOW)).toBe(true);
  });
});
