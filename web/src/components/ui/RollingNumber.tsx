'use client';

import { useState } from 'react';

type Direction = 'up' | 'down';

/**
 * Número que troca rolando (pedido de 04/12/2026): ao aumentar, o novo sobe por baixo e o antigo sai por cima; ao
 * diminuir, o contrário. O movimento fica em `motion.css`; com movimento reduzido, a troca é direta.
 */
export function RollingNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [previous, setPrevious] = useState<number | null>(null);
  const [direction, setDirection] = useState<Direction | null>(null);

  // Guarda o número anterior na mesma renderização em que o novo chega (padrão do React para estado derivado).
  if (value !== shown) {
    setPrevious(shown);
    setDirection(value > shown ? 'up' : 'down');
    setShown(value);
  }

  return (
    <span className="roll" data-roll={direction ?? undefined}>
      {direction && previous !== null ? (
        <span
          key={`old-${previous}-${shown}`}
          className="roll__old"
          aria-hidden="true"
          onAnimationEnd={() => {
            setDirection(null);
            setPrevious(null);
          }}
        >
          {previous}
        </span>
      ) : null}
      <span key={`new-${shown}`} className="roll__new">
        {shown}
      </span>
    </span>
  );
}
