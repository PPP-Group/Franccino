'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useScrolledPast } from '@/lib/ui/use-scrolled-past';

/** Rola até o topo com animação; com menos movimento pedido, vai direto. */
export function scrollToTop() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, left: 0, behavior: reduce ? 'instant' : 'smooth' });
}

/**
 * Botão "Topo" flutuante, logo acima do WhatsApp, do mesmo tamanho (pedido de 01/12/2026). Aparece junto com o WhatsApp,
 * a partir de 240 px rolados (`useScrolledPast`; na home, quando a segunda seção sobe). Continua sobre o rodapé, que não
 * tem mais o "Topo" próprio (04/12/2026). Marca o `<html>` com `data-footer-in-view`, para os botões trocarem de cor
 * sobre o rodapé escuro.
 */
export function ScrollTop() {
  const t = useTranslations('footer');
  const scrolled = useScrolledPast();

  useEffect(() => {
    const target = document.querySelector('.site-footer');
    if (!target || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver((entries) => {
      const inView = entries.some((entry) => entry.isIntersecting);
      document.documentElement.toggleAttribute('data-footer-in-view', inView);
    });
    observer.observe(target);
    return () => {
      observer.disconnect();
      document.documentElement.removeAttribute('data-footer-in-view');
    };
  }, []);

  const visible = scrolled;
  return (
    <button
      type="button"
      className={visible ? 'scroll-top is-visible' : 'scroll-top'}
      aria-label={t('backToTopLabel')}
      tabIndex={visible ? undefined : -1}
      aria-hidden={visible ? undefined : true}
      onClick={scrollToTop}
    >
      <Icon name="arrow" />
    </button>
  );
}
