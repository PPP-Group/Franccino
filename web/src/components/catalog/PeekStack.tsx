import type { CSSProperties } from 'react';
import { ApiImage } from '@/components/media/ApiImage';
import type { Image } from '@/lib/api/types';

/** Quantas fotos a pilha mostra: duas inteiras e as outras empilhadas atrás da segunda. */
const STACK_COUNT = 4;

/**
 * Fotos da peça empilhadas dentro da própria linha (pedido de 04/12/2026): no celular e no tablet não há o hover que
 * faz as fotos flutuarem ao lado do ponteiro (`RowPeek`), então as mesmas fotos ficam paradas na linha, em leque, com a
 * mesma inclinação leve. Com mouse a pilha some (`catalog.css`), e o hover continua valendo. Decorativa: as fotos estão
 * na página da peça. A capa já está na miniatura da linha, então quem chama passa as fotos sem ela.
 */
export function PeekStack({ images, className }: { images: Image[]; className?: string }) {
  const shown = images.slice(0, STACK_COUNT);
  if (shown.length === 0) return null;
  return (
    <span
      className={className ? `peek-stack ${className}` : 'peek-stack'}
      style={{ '--n': shown.length } as CSSProperties}
      aria-hidden="true"
    >
      {shown.map((image, index) => (
        <span
          key={image.id}
          className="peek-stack__photo"
          style={
            {
              '--i': index,
              '--peek-rotate': index % 2 ? '3deg' : '-3deg',
              zIndex: shown.length - index,
            } as CSSProperties
          }
        >
          <ApiImage image={image} sizes="56px" />
        </span>
      ))}
    </span>
  );
}
