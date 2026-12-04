'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/lib/ui/use-reduced-motion';

type NetworkInformation = { saveData?: boolean };

/**
 * Vídeo curto em loop por cima da foto do banner (banco de ideias, ideia 14, retorno de 26/10/2026): sem som, sem
 * controles e sem texto por cima. Só baixa e toca quando o banner está na tela e é o slide visível do carrossel (um
 * slide `hidden` nunca intersecta); pausa com a aba em segundo plano. Quem pediu menos movimento ou economia de dados
 * fica com a foto, que também é o que aparece até o primeiro quadro.
 */
/**
 * Celular: começa depois da abertura com o título "Franccino", que no vídeo horizontal sai pequeno na tela em pé
 * (pedido de 04/12/2026, até chegar o vídeo próprio para o celular). Vale só para o filme do Clara Arte, pelo nome do
 * arquivo: outro vídeo enviado no painel toca do começo. Em segundos: a cena da mulher em pé começa em 7,30 s; com o
 * pulo bem na emenda, o celular mostrava um quadro da vista aérea antes dela (retorno de 04/12/2026), então o começo fica
 * um pouco depois do corte.
 */
const MOBILE_SKIP: Record<string, number> = { 'clara.mp4': 7.6 };
const MOBILE_QUERY = '(max-width: 560px)';

function mobileSkip(src: string): number {
  const file = src.split('?')[0]?.split('/').pop() ?? '';
  return MOBILE_SKIP[file] ?? 0;
}

export function HeroVideo({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const reducedMotion = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  // O ponto de começo (celular): o vídeo só aparece por cima da foto depois de chegar lá, sem mostrar a abertura.
  const startRef = useRef(0);

  useEffect(() => {
    const video = ref.current;
    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
    if (!video || reducedMotion || connection?.saveData) {
      return;
    }
    // O React não escreve `muted` no HTML do servidor nem o aplica ao hidratar: sem isso o navegador trata o vídeo
    // como "com som" e recusa tocar sozinho em parte das visitas (retorno de 01/12/2026: ficava só a capa).
    video.muted = true;
    video.defaultMuted = true;
    // Sem `loop` no HTML: a volta ao começo é feita aqui, para o celular voltar ao ponto depois da abertura.
    const start = window.matchMedia(MOBILE_QUERY).matches ? mobileSkip(src) : 0;
    startRef.current = start;
    const reveal = () => {
      if (!video.paused && video.currentTime >= start - 0.05) {
        setPlaying(true);
      }
    };
    video.addEventListener('seeked', reveal);
    const rewind = () => {
      if (video.currentTime < start) {
        video.currentTime = start;
      }
    };
    const restart = () => {
      video.currentTime = start;
      void video.play().catch(() => undefined);
    };
    if (start > 0) {
      if (video.readyState >= 1) {
        rewind();
      } else {
        video.addEventListener('loadedmetadata', rewind, { once: true });
      }
    }
    video.addEventListener('ended', restart);
    let visible = false;
    let retried = false;
    const sync = () => {
      if (visible && !document.hidden) {
        video.play().catch(() => {
          setPlaying(false);
          // Uma recusa no meio do carregamento (AbortError) tenta de novo quando o vídeo já pode tocar.
          if (!retried) {
            retried = true;
            video.addEventListener('canplay', sync, { once: true });
          }
        });
      } else {
        video.pause();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      sync();
    });
    observer.observe(video);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      video.removeEventListener('ended', restart);
      video.removeEventListener('loadedmetadata', rewind);
      video.removeEventListener('seeked', reveal);
      video.pause();
    };
  }, [reducedMotion, src]);

  if (reducedMotion) {
    return null;
  }

  return (
    <video
      ref={ref}
      className={playing ? 'hero__video is-playing' : 'hero__video'}
      src={src}
      muted
      playsInline
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={(event) => {
        if (event.currentTarget.currentTime >= startRef.current - 0.05) {
          setPlaying(true);
        }
      }}
    />
  );
}
