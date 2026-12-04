'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { Icon } from '@/components/ui/Icon';

/** Tempo da animação para andar um retrato (o mesmo `5s` por item de `.designer-rail__track`, motion.css). */
const STEP_MS = 5000;
/** Duração do deslize de um retrato no clique. */
const NUDGE_MS = 450;

/**
 * Setas da faixa de designers da home (reunião de 27/11/2026: a faixa continua andando sozinha, mas quem viu um designer
 * passar precisa poder voltar até ele sem esperar a volta inteira). A faixa é uma animação de CSS em loop; a seta avança
 * ou recua o tempo dela em um retrato, com um deslize curto. Com movimento reduzido não há animação: a faixa rola para o
 * lado, e a seta rola um retrato.
 */
export function RailArrows({ railId }: { railId: string }) {
  const t = useTranslations('home.designers');
  const frame = useRef(0);
  useRailDrag(railId);

  function nudge(direction: 1 | -1) {
    const rail = document.getElementById(railId);
    const track = rail?.querySelector<HTMLElement>('.designer-rail__track');
    if (!rail || !track) {
      return;
    }
    const animation = track.getAnimations()[0];
    const timing = animation?.effect?.getComputedTiming();
    const duration = typeof timing?.duration === 'number' ? timing.duration : 0;
    if (!animation || duration <= 0) {
      const item = rail.querySelector<HTMLElement>('.designer-rail__item');
      rail.scrollBy({ left: direction * (item?.offsetWidth ?? 240), behavior: 'smooth' });
      return;
    }
    cancelAnimationFrame(frame.current);
    const from = Number(animation.currentTime ?? 0);
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / NUDGE_MS);
      const eased = 1 - (1 - progress) ** 3;
      const time = from + direction * STEP_MS * eased;
      animation.currentTime = ((time % duration) + duration) % duration;
      if (progress < 1) {
        frame.current = requestAnimationFrame(tick);
      }
    };
    frame.current = requestAnimationFrame(tick);
  }

  return (
    <>
      <button
        type="button"
        className="rail-arrow rail-arrow--previous"
        aria-label={t('previous')}
        aria-controls={railId}
        onClick={() => nudge(-1)}
      >
        <Icon name="arrow" />
      </button>
      <button
        type="button"
        className="rail-arrow rail-arrow--next"
        aria-label={t('next')}
        aria-controls={railId}
        onClick={() => nudge(1)}
      >
        <Icon name="arrow" />
      </button>
    </>
  );
}

/** Quanto o dedo anda antes de virar arraste (e o toque deixar de abrir o designer). */
const DRAG_SLOP_PX = 8;

/**
 * Arrastar a faixa com o dedo (pedido de 04/12/2026: as outras esteiras arrastam, a dos designers não). A faixa é a
 * animação de CSS em loop: o arraste pausa a animação e anda o tempo dela na medida do dedo; ao soltar, ela segue de
 * onde ficou. Só para toque e caneta (no computador ficam as setas e a pausa no hover); a rolagem da página para cima e
 * para baixo continua com o navegador (`touch-action: pan-y`, home.css).
 */
function useRailDrag(railId: string) {
  useEffect(() => {
    const rail = document.getElementById(railId);
    const track = rail?.querySelector<HTMLElement>('.designer-rail__track');
    if (!rail || !track) return undefined;
    let drag: { id: number; x: number; time: number; moved: boolean } | null = null;
    let suppressClick = false;
    const animationOf = () => track.getAnimations()[0];

    const onDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return;
      const animation = animationOf();
      if (!animation) return;
      drag = {
        id: event.pointerId,
        x: event.clientX,
        time: Number(animation.currentTime ?? 0),
        moved: false,
      };
    };
    const onMove = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < DRAG_SLOP_PX) return;
      const animation = animationOf();
      const timing = animation?.effect?.getComputedTiming();
      const duration = typeof timing?.duration === 'number' ? timing.duration : 0;
      // A animação anda metade da faixa (uma cópia) no tempo todo.
      const distance = track.scrollWidth / 2;
      if (!animation || duration <= 0 || distance <= 0) return;
      if (!drag.moved) {
        drag.moved = true;
        animation.pause();
        rail.setPointerCapture(event.pointerId);
      }
      const time = drag.time - (dx / distance) * duration;
      animation.currentTime = ((time % duration) + duration) % duration;
    };
    const onUp = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;
      if (drag.moved) {
        // O clique que o navegador manda ao soltar não abre o designer; se não vier, o próximo toque vale.
        suppressClick = true;
        window.setTimeout(() => {
          suppressClick = false;
        }, 400);
        animationOf()?.play();
      }
      drag = null;
    };
    const onClick = (event: MouseEvent) => {
      if (suppressClick) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick = false;
      }
    };
    rail.addEventListener('pointerdown', onDown);
    rail.addEventListener('pointermove', onMove);
    rail.addEventListener('pointerup', onUp);
    rail.addEventListener('pointercancel', onUp);
    rail.addEventListener('click', onClick, true);
    return () => {
      rail.removeEventListener('pointerdown', onDown);
      rail.removeEventListener('pointermove', onMove);
      rail.removeEventListener('pointerup', onUp);
      rail.removeEventListener('pointercancel', onUp);
      rail.removeEventListener('click', onClick, true);
    };
  }, [railId]);
}
