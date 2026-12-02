'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

/** Distância rolada a partir da qual os botões flutuantes aparecem nas páginas sem banner em tela cheia. */
export const SHOW_AFTER = 240;

/**
 * Onde os botões flutuantes (Topo e WhatsApp) passam a aparecer (02/12/2026): na home, depois do banner em tela cheia
 * (`.hero--full`), menos um respiro; nas outras páginas, a partir de 240 px rolados.
 */
export function revealPoint(heroBottom: number | null): number {
  return heroBottom === null ? SHOW_AFTER : Math.max(SHOW_AFTER, heroBottom - 120);
}

/** `true` depois que a página rolou além do ponto de `revealPoint`. Revisto a cada troca de página. */
export function useScrolledPast(): boolean {
  const pathname = usePathname();
  const [past, setPast] = useState(false);

  useEffect(() => {
    const check = () => {
      // O banner da home fica preso no topo enquanto o conteúdo sobe: a posição dele na tela não muda ao rolar, e
      // conta a altura (ele abre a página).
      const hero = document.querySelector<HTMLElement>('.hero--full');
      const bottom = hero ? hero.offsetHeight : null;
      setPast(window.scrollY > revealPoint(bottom));
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [pathname]);

  return past;
}
