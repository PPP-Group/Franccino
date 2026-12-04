import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/intl';
import { Breadcrumbs } from './Breadcrumbs';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

describe('Breadcrumbs', () => {
  it('links every item but the last, which is the current page', () => {
    const html = renderWithIntl(
      <Breadcrumbs
        label="Você está em"
        items={[
          { label: 'Início', href: '/' },
          { label: 'Produtos', href: '/products' },
          { label: 'Cadeira Aura' },
        ]}
      />,
    );
    expect(html).toContain('aria-label="Você está em"');
    expect(html).toContain('<a href="/">Início</a>');
    expect(html).toContain('<a href="/products">Produtos</a>');
    expect(html).toContain('<span aria-current="page">Cadeira Aura</span>');
    // Com até 3 itens, sem o "…".
    expect(html).not.toContain('crumbs__more');
  });

  it('marks the items before the last three as collapsible, behind the "…"', () => {
    const html = renderWithIntl(
      <Breadcrumbs
        label="Você está em"
        items={[
          { label: 'Início', href: '/' },
          { label: 'Área interna', href: '/indoor' },
          { label: 'Mesas laterais', href: '/products' },
          { label: 'Mesa Época' },
        ]}
      />,
    );
    expect(html).toContain('class="crumbs__more-item"');
    expect(html).toContain('aria-label="Mostrar o caminho completo"');
    expect(html.match(/class="is-collapsible"/g)).toHaveLength(1);
    expect(html).toContain('<li class="is-collapsible"><a href="/">Início</a></li>');
  });
});
