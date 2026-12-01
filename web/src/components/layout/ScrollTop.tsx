'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';

/** Rola até o topo com animação; com menos movimento pedido, vai direto. */
export function scrollToTop() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, left: 0, behavior: reduce ? 'instant' : 'smooth' });
}

/** Distância rolada a partir da qual o botão aparece. */
const SHOW_AFTER = 240;

/**
 * Botão "Topo" flutuante, logo acima do WhatsApp, do mesmo tamanho (pedido de 01/12/2026). Aparece assim que a pessoa
 * começa a rolar e some quando o rodapé entra na tela, onde já há o "Topo" do rodapé. Também marca o `<html>` com
 * `data-footer-in-view`, para o botão do WhatsApp trocar de cor sobre o rodapé escuro.
 */
export function ScrollTop() {
  const t = useTranslations('footer');
  const [scrolled, setScrolled] = useState(false);
  const [footer, setFooter] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > SHOW_AFTER);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const target = document.querySelector('.site-footer');
    if (!target || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver((entries) => {
      const inView = entries.some((entry) => entry.isIntersecting);
      setFooter(inView);
      document.documentElement.toggleAttribute('data-footer-in-view', inView);
    });
    observer.observe(target);
    return () => {
      observer.disconnect();
      document.documentElement.removeAttribute('data-footer-in-view');
    };
  }, []);

  const visible = scrolled && !footer;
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
