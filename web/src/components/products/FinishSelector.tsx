'use client';

import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { FinishZoom } from '@/components/catalog/FinishZoom';
import { Link } from '@/i18n/navigation';
import { ApiImage } from '@/components/media/ApiImage';
import type { FinishGroup, FinishSelection } from '@/lib/product/finish-selection';
import { nextRovingIndex } from '@/lib/ui/roving';

type FinishSelectorProps = {
  /** Não vazio (o chamador só renderiza quando há acabamentos). */
  groups: FinishGroup[];
  selection: FinishSelection;
  onSelect: (group: string, id: number) => void;
  note: string | null;
};

export function FinishSelector({ groups, selection, onSelect, note }: FinishSelectorProps) {
  const t = useTranslations('product.finishes');
  const baseId = useId();
  const [activeIndex, setActiveIndex] = useState(0);
  // O clique na amostra escolhe e abre a amostra em tela cheia (retorno de 01/12/2026); a seta do teclado só escolhe.
  const [zoom, setZoom] = useState<{ id: number; count: number } | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const swatchRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const group = groups[activeIndex] ?? groups[0]!;
  const selectedId = selection[group.group];
  const selectedItem = group.items.find((item) => item.id === selectedId) ?? null;
  const focusIndex = Math.max(
    0,
    group.items.findIndex((item) => item.id === selectedId),
  );
  const tabbed = groups.length > 1;

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (
      event.key !== 'ArrowLeft' &&
      event.key !== 'ArrowRight' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }
    const next = nextRovingIndex(groups.length, index, event.key);
    if (next === null) {
      return;
    }
    event.preventDefault();
    setActiveIndex(next);
    tabRefs.current[next]?.focus();
  }

  function handleSwatchKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = nextRovingIndex(group.items.length, index, event.key);
    const item = next === null ? undefined : group.items[next];
    if (next === null || !item) {
      return;
    }
    event.preventDefault();
    setZoom(null);
    onSelect(group.group, item.id);
    swatchRefs.current[next]?.focus();
  }

  return (
    <section className="finish-picker block" aria-labelledby={`${baseId}-title`}>
      <div className="block__title">
        <h2 id={`${baseId}-title`}>{t('title')}</h2>
        {tabbed ? (
          <div className="tabs" role="tablist" aria-label={t('groups')}>
            {groups.map((item, index) => (
              <button
                key={item.group}
                ref={(element) => {
                  tabRefs.current[index] = element;
                }}
                id={`${baseId}-tab-${index}`}
                type="button"
                role="tab"
                aria-selected={index === activeIndex}
                aria-controls={`${baseId}-panel`}
                tabIndex={index === activeIndex ? 0 : -1}
                onClick={() => setActiveIndex(index)}
                onKeyDown={(event) => handleTabKey(event, index)}
              >
                {item.group}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div
        id={`${baseId}-panel`}
        role={tabbed ? 'tabpanel' : undefined}
        aria-labelledby={tabbed ? `${baseId}-tab-${activeIndex}` : undefined}
      >
        <div className="swatches" role="radiogroup" aria-label={t('groupLabel', { group: group.group })}>
          {group.items.map((item, index) => (
            <button
              key={item.id}
              ref={(element) => {
                swatchRefs.current[index] = element;
              }}
              type="button"
              role="radio"
              className="swatch"
              aria-checked={item.id === selectedId}
              aria-label={item.code ? t('swatchLabel', { name: item.name, code: item.code }) : item.name}
              tabIndex={index === focusIndex ? 0 : -1}
              onClick={() => {
                onSelect(group.group, item.id);
                if (item.swatch) {
                  setZoom((previous) => ({ id: item.id, count: (previous?.count ?? 0) + 1 }));
                }
              }}
              onKeyDown={(event) => handleSwatchKey(event, index)}
            >
              {item.swatch ? (
                <ApiImage image={item.swatch} sizes="40px" />
              ) : (
                <span className="swatch__fallback" aria-hidden="true">
                  {item.code ?? item.name.slice(0, 2)}
                </span>
              )}
            </button>
          ))}
        </div>
        <p className="swatch-name" aria-live="polite">
          {selectedItem ? (
            <>
              <strong>{selectedItem.name}</strong>
              {selectedItem.code ? (
                <span className="meta">{t('code', { code: selectedItem.code })}</span>
              ) : null}
            </>
          ) : (
            <span className="meta">{t('choose', { group: group.group })}</span>
          )}
        </p>
        {selectedItem?.swatch ? (
          // Acabamento em detalhe (banco de ideias, ideia 9): a amostra digitalizada em alta, fora do aria-live acima.
          <FinishZoom
            key={selectedItem.id}
            name={selectedItem.name}
            code={selectedItem.code}
            description={null}
            swatch={selectedItem.swatch}
            variant="link"
            openRequest={zoom?.id === selectedItem.id ? zoom.count : 0}
            // A foto cresce da amostra escolhida e volta para ela, como na página Acabamentos.
            origin={() => {
              const index = group.items.findIndex((item) => item.id === selectedItem.id);
              const swatch = swatchRefs.current[index] ?? swatchRefs.current[focusIndex];
              return swatch?.querySelector('img') ?? swatch ?? null;
            }}
          />
        ) : null}
      </div>
      {note ? <p className="meta">{note}</p> : null}
      <Link className="link-arrow" href="/finishes">
        <span>{t('seeAll')}</span>
      </Link>
    </section>
  );
}
