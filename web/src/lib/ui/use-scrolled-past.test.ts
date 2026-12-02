import { describe, expect, it } from 'vitest';
import { SHOW_AFTER, revealPoint } from './use-scrolled-past';

describe('revealPoint', () => {
  it('waits for the end of the full-screen banner, or 240 px elsewhere', () => {
    expect(revealPoint(null)).toBe(SHOW_AFTER);
    expect(revealPoint(900)).toBe(780);
    expect(revealPoint(200)).toBe(SHOW_AFTER);
  });
});
