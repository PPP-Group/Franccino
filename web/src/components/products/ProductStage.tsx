'use client';

import { useTranslations } from 'next-intl';
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { ApiImage } from '@/components/media/ApiImage';
import { MorphImage } from '@/components/media/MorphImage';
import { STAGE_SIZES, stepIndex } from '@/lib/product/gallery';
import { Icon } from '@/components/ui/Icon';
import { waitForImage } from '@/lib/ui/wait-for-image';
import type { Image, ProductDetail } from '@/lib/api/types';
import { ModelViewer } from './ModelViewer';
import { PhotoViewer } from './PhotoViewer';
import { productMorphName } from './ProductPlate';

type Mode = 'photo' | '3d';

const subscribeNoop = () => () => {};
const wants3dFromUrl = () => new URLSearchParams(window.location.search).get('view') === '3d';

/** Largura real do palco (`.product`, 7 de 12 colunas; uma coluna abaixo de 61,25rem; até ~810 px no `--max`). */
/** Miniaturas: 5 por linha ao lado do painel, 4 no celular. */
const THUMB_SIZES = '(max-width: 35rem) 24vw, (max-width: 61.25rem) 18vw, 160px';
/** Cada foto da esteira: metade da tela no computador, quase a tela toda no celular (`--slide-w` em product.css). */
/** Arraste mínimo (px) para trocar de foto, e o deslocamento que decide se o gesto é para o lado. */
const SWIPE_PX = 40;
const SWIPE_SLOP_PX = 8;
const STRIP_SIZES = '(max-width: 35rem) 82vw, (max-width: 61.25rem) 64vw, 52vw';

/**
 * Maior largura que a foto tem de verdade (a maior conversão, ou o original). O palco não amplia além dela: as fotos
 * de origem são pequenas e comprimidas, e ampliadas ficavam mais borradas do que precisavam.
 */
function naturalWidth(image: Image): number | null {
  const widths = image.srcset.map((entry) => entry.width);
  const largest = widths.length > 0 ? Math.max(...widths) : null;
  if (image.width && largest) {
    return Math.min(image.width, largest);
  }
  return image.width ?? largest;
}

type ProductStageProps = {
  images: Image[];
  name: string;
  slug: string;
  model: ProductDetail['model_3d'];
  /**
   * Esteira (página da peça, versão 1 escolhida pela Franccino em 27/11/2026): a foto no centro, as vizinhas cortadas
   * nas laterais, o contador embaixo e Fotos/3D abaixo do palco, sem as miniaturas.
   */
  strip?: boolean;
};

type StartViewTransition = (update: () => Promise<void> | void) => ViewTransition;

/** Nomes do movimento da foto em tela cheia (`motion.css`). */
const VIEWER_MORPH = 'photo-viewer';
const VIEWER_PANEL = 'photo-viewer-panel';

/**
 * Galeria com alternância Fotos/3D. `?view=3d` é lido no cliente (useSyncExternalStore)
 * para a página de produto continuar estática.
 */
export function ProductStage({ images, name, slug, model, strip = false }: ProductStageProps) {
  const t = useTranslations('product.stage');
  const wants3d = useSyncExternalStore(subscribeNoop, wants3dFromUrl, () => false);
  const [chosen, setChosen] = useState<Mode | null>(null);
  const [index, setIndex] = useState(0);
  // Esteira que dá a volta (01/12/2026, como os carrosséis do site): as fotos vão três vezes na faixa e a da vez fica
  // na cópia do meio; `pos` é o lugar dela na faixa. Andando para fora da cópia do meio, ao fim do deslize a faixa pula,
  // sem animação, para o mesmo lugar na cópia do meio.
  const total = images.length;
  const looping = strip && total > 1;
  const [pos, setPos] = useState(total);
  const [snapping, setSnapping] = useState(false);
  // A foto que está saindo fica por cima e some com um fade quando a nova chega (retorno de 09/11/2026: a troca era de
  // uma vez). A foto de baixo é sempre a mesma `MorphImage`, a da transição de abrir e voltar.
  const [leaving, setLeaving] = useState<{ image: Image; fading: boolean } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // A foto em tela cheia (retorno de 16/11/2026), aberta pelo clique na foto do palco.
  const [viewer, setViewer] = useState(false);
  const mode: Mode = chosen ?? (model && wants3d ? '3d' : 'photo');
  const current = images[index] ?? images[0] ?? null;
  const natural = current ? naturalWidth(current) : null;
  const ratio = current?.width && current.height ? current.width / current.height : null;
  const stageStyle =
    natural || ratio
      ? ({
          ...(natural ? { '--stage-img-max': `${natural}px` } : {}),
          ...(ratio ? { '--stage-ratio': ratio.toFixed(4) } : {}),
        } as CSSProperties)
      : undefined;

  /**
   * Abre ou fecha a foto em tela cheia com a foto do palco crescendo até ela e encolhendo de volta (retorno de
   * 16/11/2026), como a amostra dos acabamentos. Sem o movimento entre estados (ou com movimento reduzido), troca direto.
   */
  function toggleViewer(opening: boolean) {
    const doc = document as Document & { startViewTransition?: StartViewTransition };
    const stagePhoto = () => stageRef.current?.querySelector<HTMLImageElement>('img.stage-photo') ?? null;
    const viewerPhoto = () =>
      document.querySelector<HTMLImageElement>('dialog.photo-viewer[open] .photo-viewer__img');
    const from = opening ? stagePhoto() : viewerPhoto();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!doc.startViewTransition || reduce || !from) {
      setViewer(opening);
      return;
    }
    const panel = document.querySelector<HTMLElement>('dialog.photo-viewer');
    let to: HTMLElement | null = null;
    from.style.viewTransitionName = VIEWER_MORPH;
    if (panel && !opening) panel.style.viewTransitionName = VIEWER_PANEL;
    // Janela por cima da página: o cabeçalho fica fora do movimento (motion.css, `data-vt-dialog`). Com camada própria,
    // ele passava por cima da janela durante a animação e sumia para trás dela no fim (retorno de 04/12/2026).
    const root = document.documentElement;
    root.dataset.vtDialog = '';
    const transition = doc.startViewTransition(async () => {
      from.style.viewTransitionName = '';
      if (panel) panel.style.viewTransitionName = '';
      flushSync(() => setViewer(opening));
      to = opening ? viewerPhoto() : stagePhoto();
      if (to) to.style.viewTransitionName = VIEWER_MORPH;
      if (panel && opening) panel.style.viewTransitionName = VIEWER_PANEL;
      await waitForImage(to as HTMLImageElement | null);
    });
    void transition.finished.finally(() => {
      delete root.dataset.vtDialog;
      from.style.viewTransitionName = '';
      if (to) to.style.viewTransitionName = '';
      if (panel) panel.style.viewTransitionName = '';
    });
  }

  function showImage(next: number) {
    if (next !== index && current && !strip) {
      setLeaving({ image: current, fading: false });
    }
    setIndex(next);
    if (looping) setPos(total + next);
  }

  function step(direction: 1 | -1) {
    if (looping) {
      setPos((value) => value + direction);
      setIndex(stepIndex(index, direction, total));
    } else {
      showImage(stepIndex(index, direction, total));
    }
    setChosen('photo');
  }

  // Arrastar com o dedo troca de foto (pedido de 04/12/2026); com mouse, valem as setas e o clique.
  const swipe = useRef<{ x: number; y: number; dx: number; horizontal: boolean | null } | null>(null);
  const swiped = useRef(false);

  function track(): HTMLElement | null {
    return stageRef.current?.querySelector<HTMLElement>('.strip__track') ?? null;
  }

  function onSwipeStart(event: ReactPointerEvent) {
    if (event.pointerType === 'mouse' || mode !== 'photo' || images.length < 2) return;
    swipe.current = { x: event.clientX, y: event.clientY, dx: 0, horizontal: null };
  }

  function onSwipeMove(event: ReactPointerEvent) {
    const state = swipe.current;
    if (!state) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (state.horizontal === null && Math.abs(dx) + Math.abs(dy) > SWIPE_SLOP_PX) {
      state.horizontal = Math.abs(dx) > Math.abs(dy);
      if (!state.horizontal) {
        swipe.current = null;
        return;
      }
      event.currentTarget.setPointerCapture?.(event.pointerId);
      track()?.classList.add('is-dragging');
    }
    if (!state.horizontal) return;
    state.dx = dx;
    track()?.style.setProperty('--strip-drag', `${dx}px`);
  }

  function onSwipeEnd() {
    const state = swipe.current;
    swipe.current = null;
    if (!state?.horizontal) return;
    swiped.current = true;
    window.setTimeout(() => {
      swiped.current = false;
    }, 400);
    const el = track();
    el?.classList.remove('is-dragging');
    el?.style.removeProperty('--strip-drag');
    if (Math.abs(state.dx) >= SWIPE_PX) step(state.dx < 0 ? 1 : -1);
  }

  function goToSlot(slot: number) {
    setPos(slot);
    setIndex(((slot % total) + total) % total);
    setChosen('photo');
  }

  function settle() {
    if (pos >= total && pos < 2 * total) return;
    setSnapping(true);
    setPos(total + (((pos % total) + total) % total));
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => setSnapping(false)));
  }

  const slots = looping ? [...images, ...images, ...images] : images;
  const activeSlot = looping ? pos : index;

  // Espera a foto nova carregar (até 800 ms) e então apaga a de cima; tira a de cima quando o fade termina.
  const leavingId = leaving?.image.id;
  useEffect(() => {
    if (leavingId === undefined) return undefined;
    const photo = stageRef.current?.querySelector<HTMLImageElement>('img.stage-photo');
    const fade = () => setLeaving((value) => (value ? { ...value, fading: true } : value));
    const timer = window.setTimeout(fade, 800);
    const done = window.setTimeout(() => setLeaving(null), 1400);
    if (!photo || (photo.complete && photo.naturalWidth > 0)) {
      window.requestAnimationFrame(fade);
    } else {
      photo.addEventListener('load', fade, { once: true });
    }
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(done);
      photo?.removeEventListener('load', fade);
    };
  }, [leavingId, index]);

  const toggle = model ? (
    <div className="stage-toggle" role="group" aria-label={t('viewLabel')}>
      <button type="button" aria-pressed={mode === 'photo'} onClick={() => setChosen('photo')}>
        <Icon name="photo" />
        <span>{t('photos')}</span>
      </button>
      <button type="button" aria-pressed={mode === '3d'} onClick={() => setChosen('3d')}>
        <Icon name="cube" />
        <span>{t('model')}</span>
      </button>
    </div>
  ) : null;

  return (
    <div className={strip ? 'gallery gallery--strip' : 'gallery'}>
      {/* Clicar na foto (fora dos botões) abre a foto em tela cheia; o botão do canto faz o mesmo pelo teclado. */}
      <div
        ref={stageRef}
        className={['gallery__stage', strip ? 'strip' : '', mode === '3d' ? 'is-3d' : 'is-zoomable']
          .filter(Boolean)
          .join(' ')}
        style={strip ? undefined : stageStyle}
        onPointerDown={onSwipeStart}
        onPointerMove={onSwipeMove}
        onPointerUp={onSwipeEnd}
        onPointerCancel={onSwipeEnd}
        onClickCapture={(event) => {
          // O toque que terminou um arraste não abre a foto nem troca de slide.
          if (swiped.current) {
            swiped.current = false;
            event.stopPropagation();
            event.preventDefault();
          }
        }}
        onClick={(event) => {
          const target = event.target as Element;
          if (mode === 'photo' && current && target.classList.contains('stage-photo')) toggleViewer(true);
        }}
      >
        {current ? (
          // A foto do palco é sempre a da transição (ideia 10): chega como a foto do card clicado e, na volta, encolhe
          // até o card com a foto que estiver à vista, mesmo que a pessoa tenha trocado de foto (retorno de 09/11/2026).
          strip ? null : (
            <MorphImage
              name={productMorphName(slug)}
              image={current}
              sizes={STAGE_SIZES}
              priority
              fit="contain"
              hero
              className="stage-photo"
            />
          )
        ) : null}
        {strip ? (
          // Esteira de ponta a ponta (01/12/2026): as fotos lado a lado, a da vez no centro e as outras com o véu branco
          // dos carrosséis do site; a troca desliza a faixa. Só a foto do centro é a da transição entre páginas.
          <div
            className={snapping ? 'strip__track is-snapping' : 'strip__track'}
            style={{ '--strip-index': activeSlot } as CSSProperties}
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget && event.propertyName === 'transform') settle();
            }}
          >
            {slots.map((item, i) => (
              <figure
                key={`${i}-${item.id}`}
                className={i === activeSlot ? 'strip__slide is-active' : 'strip__slide'}
                aria-hidden={i === activeSlot ? undefined : true}
                onClick={i === activeSlot ? undefined : () => (looping ? goToSlot(i) : showImage(i))}
              >
                {i === activeSlot ? (
                  <MorphImage
                    name={productMorphName(slug)}
                    image={item}
                    sizes={STRIP_SIZES}
                    priority
                    fit="contain"
                    hero
                    className="stage-photo"
                  />
                ) : (
                  <ApiImage image={{ ...item, alt: '' }} sizes={STRIP_SIZES} fade={false} />
                )}
              </figure>
            ))}
          </div>
        ) : null}
        {leaving && !strip ? (
          <ApiImage
            key={`leaving-${leaving.image.id}`}
            image={{ ...leaving.image, alt: '' }}
            sizes={STAGE_SIZES}
            fade={false}
            className={leaving.fading ? 'gallery__leaving is-fading' : 'gallery__leaving'}
          />
        ) : null}
        {model && mode === '3d' ? (
          <div className="stage-3d">
            <ModelViewer slug={slug} alt={t('modelAlt', { name })} />
          </div>
        ) : null}
        {mode === 'photo' && current ? (
          <button
            type="button"
            className="stage-zoom"
            aria-label={t('zoom')}
            onClick={() => toggleViewer(true)}
          >
            <Icon name="expand" />
          </button>
        ) : null}
        {mode === 'photo' && images.length > 1 ? (
          <>
            <button
              type="button"
              className="photo-arrow is-prev"
              aria-label={t('previousImage')}
              onClick={() => step(-1)}
            >
              <Icon name="arrow" />
            </button>
            <button
              type="button"
              className="photo-arrow is-next"
              aria-label={t('nextImage')}
              onClick={() => step(1)}
            >
              <Icon name="arrow" />
            </button>
          </>
        ) : null}
        {!strip ? toggle : null}
        {strip && mode === 'photo' && images.length > 1 ? (
          <p className="gallery__count num" aria-hidden="true">
            {t('count', { index: index + 1, total: images.length })}
          </p>
        ) : null}
      </div>
      {strip ? toggle : null}
      {!strip && images.length > 1 ? (
        <div className="thumbs" role="group" aria-label={t('thumbsLabel')}>
          {images.map((item, i) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={i === index}
              aria-label={t('showImage', { index: i + 1, total: images.length })}
              onClick={() => {
                showImage(i);
                setChosen('photo');
              }}
            >
              <ApiImage image={item} sizes={THUMB_SIZES} />
            </button>
          ))}
        </div>
      ) : null}
      <PhotoViewer
        images={images}
        index={index}
        open={viewer}
        title={name}
        onIndexChange={(next) => showImage(next)}
        onClose={() => toggleViewer(false)}
      />
    </div>
  );
}
