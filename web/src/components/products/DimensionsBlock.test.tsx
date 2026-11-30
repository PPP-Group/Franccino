import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/intl';
import { DimensionsBlock } from './DimensionsBlock';

const chair = { label: null, width: 520, depth: 560, height: 800, seat_height: 460, diameter: null };

describe('DimensionsBlock', () => {
  it('lists the measures in cm, without the computed box drawing (18/11/2026)', () => {
    const html = renderWithIntl(<DimensionsBlock dimensions={[chair]} />);
    expect(html).toContain('>Largura</dt><dd>52</dd>');
    expect(html).toContain('>Altura do assento</dt><dd>46</dd>');
    expect(html).not.toContain('dim-shape');
    expect(html).not.toContain('dims__drawing');
    expect(html).not.toContain('role="tablist"');
  });

  it('switches to diameter for round pieces and offers tabs for variants', () => {
    const round = {
      label: 'Redonda',
      width: null,
      depth: null,
      height: 750,
      seat_height: null,
      diameter: 1300,
    };
    const html = renderWithIntl(<DimensionsBlock dimensions={[round, { ...chair, label: 'Retangular' }]} />);
    expect(html).toContain('role="tablist"');
    expect(html).toContain('>Diâmetro</dt><dd>130</dd>');
    expect(html).toContain('Retangular');
  });

  it('renders nothing when there are no values', () => {
    const empty = { label: null, width: null, depth: null, height: null, seat_height: null, diameter: null };
    expect(renderWithIntl(<DimensionsBlock dimensions={[empty]} />)).toBe('');
  });

  it('shows a flexible measure as a range with the arrow (revisão de 12/11/2026)', () => {
    const html = renderWithIntl(
      <DimensionsBlock dimensions={[{ ...chair, width: 1000, width_max: 1500 }]} />,
    );
    expect(html).toContain('>Largura</dt><dd>100 a 150</dd>');
    expect(html).toContain('class="icon dims__arrow"');
  });

  it('shows the factory drawing when the piece has one, described by the measures', () => {
    const drawing = {
      id: 9,
      src: '/d.svg',
      srcset: [],
      width: 800,
      height: 400,
      alt: '',
      blur_data_url: null,
    };
    const html = renderWithIntl(<DimensionsBlock dimensions={[chair]} drawing={drawing} bare />);
    expect(html).toContain('dims__drawing');
    expect(html).toContain('alt="Desenho técnico com as medidas: largura 52 cm');
    expect(html).not.toContain('<h2');
  });
});
