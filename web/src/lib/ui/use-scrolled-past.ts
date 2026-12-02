'use client';

import { useEffect, useState } from 'react';

/**
 * Distância rolada a partir da qual os botões flutuantes (Topo e WhatsApp) aparecem: 240 px, em todas as páginas. Na
 * home, é quando a segunda seção sobe por cima do banner (retorno de 02/12/2026: esperar o fim do banner fazia os dois
 * aparecerem só na terceira).
 */
export const SHOW_AFTER = 240;

/** `true` depois que a página rolou mais que `SHOW_AFTER`. */
export function useScrolledPast(): boolean {
  const [past, setPast] = useState(false);

  useEffect(() => {
    const check = () => setPast(window.scrollY > SHOW_AFTER);
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, []);

  return past;
}
