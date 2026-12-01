import { describe, expect, it } from 'vitest';
import { formatVideoTime } from './time';

describe('formatVideoTime', () => {
  it('writes minutes and seconds, with hours only when needed', () => {
    expect(formatVideoTime(0)).toBe('0:00');
    expect(formatVideoTime(65.7)).toBe('1:05');
    expect(formatVideoTime(760)).toBe('12:40');
    expect(formatVideoTime(3723)).toBe('1:02:03');
  });

  it('treats an unknown or negative time as zero', () => {
    expect(formatVideoTime(Number.NaN)).toBe('0:00');
    expect(formatVideoTime(-3)).toBe('0:00');
    expect(formatVideoTime(Number.POSITIVE_INFINITY)).toBe('0:00');
  });
});
