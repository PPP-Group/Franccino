import { afterEach, describe, expect, it, vi } from 'vitest';
import { summarizeReport } from '@/lib/security/csp-report';
import { POST } from './route';

describe('csp report', () => {
  afterEach(() => vi.restoreAllMocks());

  it('logs the directive, the blocked address and the page of a violation', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const body = {
      'csp-report': {
        'document-uri': 'https://preview.franccino.test/pt/produtos/aura',
        'violated-directive': 'connect-src',
        'blocked-uri': 'https://evil.example',
      },
    };

    const response = await POST(
      new Request('http://site.test/api/csp-report', { method: 'POST', body: JSON.stringify(body) }),
    );

    expect(response.status).toBe(204);
    expect(warn).toHaveBeenCalledWith(
      '[csp] connect-src | https://evil.example | https://preview.franccino.test/pt/produtos/aura',
    );
  });

  it('ignores bodies that are not reports', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(
      (await POST(new Request('http://site.test/api/csp-report', { method: 'POST', body: 'x'.repeat(9000) })))
        .status,
    ).toBe(204);
    expect(summarizeReport(null)).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('stops logging whoever sends more than 60 reports a minute', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const body = JSON.stringify({ 'csp-report': { 'violated-directive': 'img-src', 'blocked-uri': 'x' } });
    const send = () =>
      POST(
        new Request('http://site.test/api/csp-report', {
          method: 'POST',
          body,
          headers: { 'x-forwarded-for': '203.0.113.50' },
        }),
      );
    for (let i = 0; i < 65; i++) {
      expect((await send()).status).toBe(204);
    }
    expect(warn).toHaveBeenCalledTimes(60);
  });
});
