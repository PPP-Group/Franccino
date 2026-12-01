import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/intl';
import { PageHead } from './PageHead';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

describe('PageHead', () => {
  it('renders the small trail of the pages above, then the h1 and the lead (01/12/2026)', () => {
    const html = renderWithIntl(
      <PageHead title="Tempo" lead="Resumo" trail={[{ label: 'Coleções', href: '/collections' }]} />,
    );
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/collections"');
    expect(html).toContain('crumbs--trail');
    expect(html).not.toContain('aria-current="page"');
    expect(html.indexOf('crumbs--trail')).toBeLessThan(html.indexOf('<h1>'));
    expect(html).toContain('<h1>Tempo</h1>');
    expect(html).toContain('<p class="lead">Resumo</p>');
  });

  it('omits an empty lead', () => {
    expect(renderWithIntl(<PageHead title="Lojas" lead={null} />)).not.toContain('class="lead"');
  });
});
