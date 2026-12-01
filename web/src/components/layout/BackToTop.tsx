'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@/components/ui/Icon';
import { scrollToTop } from './ScrollTop';

/**
 * Seta "Topo" no canto inferior direito, no fim de cada página (revisão da Franccino, 12/11/2026, como no
 * viccarbe.com). Desde 01/12/2026 sobe com rolagem suave, como o botão flutuante (`ScrollTop`).
 */
export function BackToTop() {
  const t = useTranslations('footer');
  return (
    <button type="button" className="back-to-top" aria-label={t('backToTopLabel')} onClick={scrollToTop}>
      <Icon name="arrow" className="back-to-top__arrow" />
      <span className="back-to-top__label" aria-hidden="true">
        {t('backToTop')}
      </span>
    </button>
  );
}
