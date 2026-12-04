'use client';

import { useState } from 'react';

/**
 * "…" no começo do caminho encurtado (pedido de 04/12/2026): em tela pequena o caminho mostra só os 3 últimos itens, e
 * o toque aqui abre o caminho inteiro (`data-expanded` no `nav`, components.css).
 */
export function CrumbsMore({ label, text }: { label: string; text: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <button
      type="button"
      className="crumbs__more"
      aria-label={label}
      aria-expanded={expanded}
      onClick={(event) => {
        event.currentTarget.closest('nav')?.setAttribute('data-expanded', '');
        setExpanded(true);
      }}
    >
      {text}
    </button>
  );
}
