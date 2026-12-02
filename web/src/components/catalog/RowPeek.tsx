'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiImage } from '@/components/media/ApiImage';
import type { Image } from '@/lib/api/types';
import { PREVIEW_COUNT } from '@/lib/catalog/technical';
import { naturalBox, naturalPhoto, peekBox, peekPosition } from '@/lib/catalog/row-peek';
import { PeekPhotos, peekSize } from './PeekPhotos';
import { REDUCED_MOTION } from '@/lib/ui/use-reduced-motion';
import { useIsClient } from '@/lib/ui/use-is-client';

/** Só com mouse de verdade: no toque não há "passar por cima", e a prévia cobriria a tabela. */
const FINE_POINTER = '(hover: hover) and (pointer: fine)';

/** Quanto a prévia anda por quadro em direção ao ponteiro (segue suave, sem atraso que pareça lento). */
const FOLLOW = 0.2;

/** `colors`: capas das outras cores da peça, na linha de cima (16/11/2026). */
export type RowPeekItem = { id: number; images: Image[]; colors?: Image[] };

/** Ao lado da lista (`beside`), centrada na altura do ponteiro e presa dentro da janela. */
function besidePosition(list: DOMRect, pointerY: number, box: { width: number; height: number }) {
  const gap = 16;
  const x =
    list.right + gap + box.width <= window.innerWidth - gap ? list.right + gap : list.left - gap - box.width;
  const y = Math.min(Math.max(gap, pointerY - box.height / 2), window.innerHeight - box.height - gap);
  return { x, y };
}

/**
 * Fotos da peça que saem da linha da tabela técnica quando o mouse passa por ela (retornos de 06 e 07/11/2026): até
 * quatro fotos que nascem empilhadas e se abrem lado a lado, como cartas que se separam, para dar para ver todas; ao
 * lado do ponteiro (nunca por cima dele), seguindo o movimento com suavidade; trocam ao passar para outra linha. Só
 * desktop com mouse; decorativa (o nome e o link da linha já dizem tudo), sem eventos de ponteiro. Com "menos
 * movimento", a prévia aparece aberta e parada.
 */
export function RowPeek({
  items,
  container = 'tbody',
  className,
  beside = false,
  natural = false,
}: {
  items: RowPeekItem[];
  /** Onde ficam as linhas (`[data-row-id]`), entre os irmãos da prévia: o corpo da tabela ou a lista da busca. */
  container?: string;
  className?: string;
  /**
   * Ao lado da lista inteira, não do ponteiro (lista de opções, onde a foto cobriria os nomes de baixo): à direita da
   * lista, ou à esquerda sem espaço, na altura da opção sob o mouse.
   */
  beside?: boolean;
  /** Uma foto só, na proporção dela (lista de opções dos filtros), em vez do quadro 4:3 das fotos da tabela. */
  natural?: boolean;
}) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  // Onde a prévia foi posta na página: as linhas (`container`) são procuradas a partir daqui.
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  // A prévia vai para o fim do `<body>` (02/12/2026): dentro do painel da busca, que rola, a última linha tinha as
  // fotos cortadas; e os painéis com vidro mudam a referência do `position: fixed`.
  const isClient = useIsClient();
  const host = isClient ? document.body : null;
  const [activeId, setActiveId] = useState<number | null>(null);
  const [shownId, setShownId] = useState<number | null>(null);
  // Quantas fotos cada linha abre (a caixa muda de largura com elas).
  const counts = useRef(new Map<number, number>());
  const boxes = useRef(new Map<number, { width: number; height: number }>());
  useEffect(() => {
    counts.current = new Map(items.map((item) => [item.id, Math.min(item.images.length, PREVIEW_COUNT)]));
    boxes.current = new Map(
      items.map((item) => [
        item.id,
        natural ? naturalBox(item.images[0]?.width ?? null, item.images[0]?.height ?? null) : peekSize(item),
      ]),
    );
  }, [items, natural]);

  useEffect(() => {
    const layer = layerRef.current;
    const body = anchorRef.current?.parentElement?.querySelector<HTMLElement>(container);
    if (!layer || !body || !window.matchMedia(FINE_POINTER).matches) {
      return;
    }
    const reduce = window.matchMedia(REDUCED_MOTION).matches;
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    let frame = 0;
    let placed = false;
    // A prévia é `position: fixed`, mas dentro de um painel com vidro (`backdrop-filter`, menu e busca do cabeçalho,
    // 01/12/2026) o fixo passa a contar a partir do painel, não da janela, e a foto ia parar longe do ponteiro.
    // `origin` é onde fica o canto da prévia sem deslocamento; as contas continuam na janela.
    const origin = { x: 0, y: 0 };
    const applied = { x: 0, y: 0 };
    const measureOrigin = () => {
      const rect = layer.getBoundingClientRect();
      origin.x = rect.left - applied.x;
      origin.y = rect.top - applied.y;
    };

    const paint = () => {
      applied.x = current.x - origin.x;
      applied.y = current.y - origin.y;
      layer.style.transform = `translate3d(${applied.x}px, ${applied.y}px, 0)`;
    };
    const step = () => {
      current.x += (target.x - current.x) * FOLLOW;
      current.y += (target.y - current.y) * FOLLOW;
      paint();
      frame =
        Math.abs(target.x - current.x) + Math.abs(target.y - current.y) > 0.5
          ? requestAnimationFrame(step)
          : 0;
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') {
        return;
      }
      const row = (event.target as Element).closest<HTMLElement>('[data-row-id]');
      if (!row) {
        setActiveId(null);
        return;
      }
      const id = Number(row.dataset.rowId);
      setActiveId(id);
      setShownId(id);
      const box = boxes.current.get(id) ?? peekBox(counts.current.get(id) ?? 1);
      const next = beside
        ? besidePosition(body.getBoundingClientRect(), event.clientY, box)
        : peekPosition(event.clientX, event.clientY, window.innerWidth, window.innerHeight, box);
      target.x = next.x;
      target.y = next.y;
      // Primeira entrada (ou sem movimento): a prévia nasce no lugar, sem atravessar a tela.
      if (!placed || reduce) {
        measureOrigin();
        current.x = next.x;
        current.y = next.y;
        placed = true;
        paint();
        return;
      }
      if (!frame) {
        frame = requestAnimationFrame(step);
      }
    };
    const hide = () => {
      setActiveId(null);
      placed = false;
    };

    body.addEventListener('pointermove', onMove);
    body.addEventListener('pointerleave', hide);
    // A página rolou e a linha sob o ponteiro mudou sem evento de ponteiro: some até o próximo movimento.
    window.addEventListener('scroll', hide, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      body.removeEventListener('pointermove', onMove);
      body.removeEventListener('pointerleave', hide);
      window.removeEventListener('scroll', hide);
    };
  }, [container, beside, host]);

  const shown = items.find((item) => item.id === shownId);
  const photos = shown ? shown.images.slice(0, natural ? 1 : PREVIEW_COUNT) : [];
  const photo = natural && photos[0] ? naturalPhoto(photos[0].width, photos[0].height) : null;
  const box = photo ? naturalBox(photos[0].width, photos[0].height) : shown ? peekSize(shown) : peekBox(1);
  const layer = (
    <div
      ref={layerRef}
      className={[
        'row-peek',
        natural ? 'row-peek--natural' : '',
        className,
        activeId !== null && shown ? 'is-visible' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ width: box.width, height: box.height }}
      aria-hidden="true"
    >
      {shown ? (
        // A chave troca o grupo a cada linha: as fotos da peça nova saem de novo da pilha e se abrem.
        natural && photo ? (
          <div key={shown.id} className="row-peek__group">
            <div className="row-peek__photo" style={{ width: photo.width, height: photo.height }}>
              <ApiImage image={photos[0]} sizes={`${photo.width}px`} />
            </div>
          </div>
        ) : (
          <PeekPhotos key={shown.id} images={shown.images} colors={shown.colors} />
        )
      ) : null}
    </div>
  );
  return (
    <>
      <span ref={anchorRef} hidden />
      {host ? createPortal(layer, host) : null}
    </>
  );
}
