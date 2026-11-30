'use client';

import { useTranslations } from 'next-intl';
import { useRef } from 'react';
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
