import { describe, expect, it } from 'vitest';
import { clientIp, createRateLimiter } from './rate-limit';

describe('rate limit', () => {
  it('refuses past the limit and opens again in the next window', () => {
    const limit = createRateLimiter(2, 60_000);
    expect(limit('a', 0).allowed).toBe(true);
    expect(limit('a', 1).allowed).toBe(true);
    expect(limit('a', 2)).toEqual({ allowed: false, retryAfter: 60 });
    expect(limit('b', 2).allowed).toBe(true);
    expect(limit('a', 60_000).allowed).toBe(true);
  });

  it('reads the last forwarded address, never the one the visitor writes', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '1.1.1.1, 203.0.113.7' }))).toBe('203.0.113.7');
    expect(clientIp(new Headers())).toBe('sem-ip');
    const headers = new Headers({
      'x-forwarded-for': '1.1.1.1, 172.64.0.1',
      'cf-connecting-ip': '203.0.113.9',
    });
    expect(clientIp(headers)).toBe('172.64.0.1');
    expect(clientIp(headers, 'cf-connecting-ip')).toBe('203.0.113.9');
  });
});
