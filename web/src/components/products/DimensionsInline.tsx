import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/config';
import type { Dimension } from '@/lib/api/types';
import { formatCentimeters } from '@/lib/format/dimensions';

/**
 * As medidas numa linha, na ficha da página da peça ("Individual · 90 × 210 × 35 cm"), como na versão 1 da prévia de
 * 19/11/2026: largura × profundidade × altura, ou diâmetro × altura nas peças redondas. As medidas completas (assento,
 * medidas que variam e o desenho) ficam em Medidas e na ficha técnica.
 */
export function dimensionLine(dimension: Dimension, locale: Locale): string | null {
  const values =
    dimension.diameter !== null && dimension.width === null
      ? [dimension.diameter, dimension.height]
      : [dimension.width, dimension.depth, dimension.height];
  const present = values.filter((value): value is number => value !== null);
  if (present.length === 0) return null;
  return present.map((mm) => formatCentimeters(mm, locale)).join(' × ');
}

export function DimensionsInline({ dimensions }: { dimensions: Dimension[] }) {
  const t = useTranslations('product.pdp');
  const locale = useLocale() as Locale;
  const lines = dimensions.flatMap((dimension) => {
    const value = dimensionLine(dimension, locale);
    if (!value) return [];
    const round = dimension.diameter !== null && dimension.width === null;
    return [{ label: dimension.label, value: t(round ? 'dimsRound' : 'dims', { value }) }];
  });
  if (lines.length === 0) return null;
  return (
    <ul className="pdp-dims num">
      {lines.map((line, index) => (
        <li key={index}>
          {line.label ? <span className="pdp-dims__label">{line.label}</span> : null}
          <span>{line.value}</span>
        </li>
      ))}
    </ul>
  );
}
