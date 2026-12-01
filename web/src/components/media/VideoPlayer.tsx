'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Icon } from '@/components/ui/Icon';
import { formatVideoTime } from '@/lib/media/time';

/**
 * Player dos vídeos do próprio site (arquivo MP4 do painel), com os controles no desenho da marca no lugar dos do
 * navegador (retorno de 01/12/2026): tocar e pausar, barra de tempo, som, tela cheia e baixar. Começa tocando (é montado
 * pelo clique na capa); os controles somem depois de alguns segundos parados, e voltam com o mouse, o toque ou o
 * teclado. Espaço toca e pausa; as setas andam 5 segundos.
 */
export function VideoPlayer({ src, title, poster }: { src: string; title: string; poster?: string | null }) {
  const t = useTranslations('mediaLinks');
  const box = useRef<HTMLDivElement | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const hideTimer = useRef(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [full, setFull] = useState(false);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    const element = video.current;
    if (element) {
      element.play().catch(() => setPaused(true));
    }
    const onFull = () => setFull(document.fullscreenElement === box.current);
    // Um vídeo por vez (retorno de 01/12/2026): quando outro começa a tocar, este pausa.
    const onOther = (event: Event) => {
      const other = event.target as HTMLElement | null;
      // Só outro player do site; os vídeos mudos em loop dos banners não contam.
      if (other !== element && other?.closest?.('.player') && element && !element.paused) {
        element.pause();
      }
    };
    document.addEventListener('fullscreenchange', onFull);
    document.addEventListener('play', onOther, true);
    return () => {
      document.removeEventListener('fullscreenchange', onFull);
      document.removeEventListener('play', onOther, true);
      window.clearTimeout(hideTimer.current);
      // Saiu da página (a página anterior pode ficar guardada pelo roteador, sem desmontar o vídeo): o som para.
      element?.pause();
    };
  }, []);

  // Troca de página: o roteador pode manter a página anterior montada e escondida; o vídeo dela pausa.
  const pathname = usePathname();
  const startPath = useRef(pathname);
  useEffect(() => {
    if (pathname !== startPath.current) {
      video.current?.pause();
    }
  }, [pathname]);

  function wake() {
    setIdle(false);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setIdle(true), 2500);
  }

  function toggle() {
    const element = video.current;
    if (!element) return;
    if (element.paused) {
      void element.play();
    } else {
      element.pause();
    }
    wake();
  }

  function seek(value: number) {
    const element = video.current;
    if (!element || !Number.isFinite(value)) return;
    element.currentTime = Math.max(0, Math.min(duration || 0, value));
    setTime(element.currentTime);
  }

  function toggleMute() {
    const element = video.current;
    if (!element) return;
    element.muted = !element.muted;
    setMuted(element.muted);
  }

  function toggleFull() {
    const element = box.current;
    if (!element) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (element.requestFullscreen) {
      void element.requestFullscreen();
    } else {
      // iPhone: só o próprio vídeo entra em tela cheia (com os controles do sistema).
      (video.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void })?.webkitEnterFullscreen?.();
    }
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).tagName === 'INPUT') return;
    if (event.key === ' ' || event.key === 'k') {
      event.preventDefault();
      toggle();
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      seek(time + (event.key === 'ArrowRight' ? 5 : -5));
      wake();
    }
  }

  const progress = duration > 0 ? (time / duration) * 100 : 0;
  const hidden = idle && !paused;

  return (
    <div
      ref={box}
      className={['player', hidden ? 'is-idle' : '', full ? 'is-full' : ''].filter(Boolean).join(' ')}
      onPointerMove={wake}
      onKeyDown={onKey}
    >
      <video
        ref={video}
        src={src}
        poster={poster ?? undefined}
        aria-label={title}
        playsInline
        preload="auto"
        onClick={toggle}
        onPlay={() => {
          setPaused(false);
          wake();
        }}
        onPause={() => {
          setPaused(true);
          setIdle(false);
        }}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
      />
      {paused ? (
        <button type="button" className="player__big" onClick={toggle} aria-label={t('resume')}>
          <Icon name="play" />
        </button>
      ) : null}
      <div className="player__bar" style={{ '--progress': `${progress}%` } as CSSProperties}>
        <button type="button" onClick={toggle} aria-label={paused ? t('resume') : t('pause')}>
          <Icon name={paused ? 'play' : 'pause'} />
        </button>
        <span className="player__time num" aria-hidden="true">
          {formatVideoTime(time)}
        </span>
        <input
          className="player__seek"
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={time}
          aria-label={t('seek')}
          aria-valuetext={`${formatVideoTime(time)} / ${formatVideoTime(duration)}`}
          onChange={(event) => seek(Number(event.target.value))}
        />
        <span className="player__time num" aria-hidden="true">
          {formatVideoTime(duration)}
        </span>
        <button type="button" onClick={toggleMute} aria-label={muted ? t('unmute') : t('mute')}>
          <Icon name={muted ? 'muted' : 'volume'} />
        </button>
        <a href={src} download aria-label={t('download')}>
          <Icon name="download" />
        </a>
        <button type="button" onClick={toggleFull} aria-label={full ? t('exitFullscreen') : t('fullscreen')}>
          <Icon name={full ? 'shrink' : 'expand'} />
        </button>
      </div>
    </div>
  );
}
