'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { Icon } from '@/components/ui/Icon';
import { whatsappUrl } from '@/lib/contact-links';
import { filterWhatsappCities, whatsappStates, type WhatsappCity } from '@/lib/contact/whatsapp-cities';
import { useScrolledPast } from '@/lib/ui/use-scrolled-past';

/** A partir de quantas cidades a lista ganha a busca e os estados (com poucas, eles só atrapalham). */
const SEARCH_FROM = 6;

/**
 * Botão de WhatsApp em todas as páginas (revisão da Franccino, 18/11/2026): abre uma conversa curta, "Em que cidade
 * você está?", e leva ao WhatsApp da loja daquela cidade (com mais de uma loja, a pessoa escolhe). "Outra cidade" vai
 * para o WhatsApp de orçamentos da Franccino. A mensagem já vem escrita, com o nome da loja.
 *
 * Desde 02/12/2026: aparece junto com o botão "Topo" (depois do banner da home ou ao rolar, `useScrolledPast`), e a
 * lista tem um campo para procurar a cidade e os estados como filtro, para ninguém precisar rolar até achar.
 */
export function WhatsappButton({ cities, fallback }: { cities: WhatsappCity[]; fallback: string | null }) {
  const t = useTranslations('whatsapp');
  const common = useTranslations('common');
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<WhatsappCity | null>(null);
  const [query, setQuery] = useState('');
  const [state, setState] = useState<string | null>(null);
  const scrolled = useScrolledPast();
  const states = useMemo(() => whatsappStates(cities), [cities]);
  const shown = useMemo(() => filterWhatsappCities(cities, query, state), [cities, query, state]);
  const searchable = cities.length >= SEARCH_FROM;
  const panelId = useId();
  const toggle = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    panel.current?.querySelector<HTMLElement>('input, button, a')?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, chosen]);

  if (cities.length === 0 && !fallback) {
    return null;
  }

  const central = whatsappUrl(fallback, t('messageCentral'));
  const linkFor = (number: string, name: string) =>
    whatsappUrl(number, t('messageStore', { store: name })) ?? '#';

  return (
    <div
      className={['wa', open ? 'is-open' : '', open || scrolled ? 'is-visible' : '']
        .filter(Boolean)
        .join(' ')}
    >
      {open ? (
        <div ref={panel} id={panelId} className="wa__panel" role="dialog" aria-label={t('title')}>
          <div className="wa__head">
            <p className="wa__title">{t('title')}</p>
            <button
              type="button"
              className="wa__close"
              aria-label={common('close')}
              onClick={() => {
                setOpen(false);
                toggle.current?.focus();
              }}
            >
              <Icon name="close" />
            </button>
          </div>
          <p className="wa__bubble">{chosen ? t('whichStore', { city: chosen.city }) : t('whichCity')}</p>
          {chosen ? (
            <ul className="wa__options">
              {chosen.stores.map((store) => (
                <li key={store.id}>
                  <a href={linkFor(store.number, store.name)} target="_blank" rel="noopener noreferrer">
                    {store.name}
                    <span className="visually-hidden">{common('opensInNewWindow')}</span>
                  </a>
                </li>
              ))}
              <li>
                <button type="button" className="wa__back" onClick={() => setChosen(null)}>
                  {t('otherCity')}
                </button>
              </li>
            </ul>
          ) : (
            <>
              {searchable ? (
                <div className="wa__filter">
                  <label className="visually-hidden" htmlFor={`${panelId}-q`}>
                    {t('search')}
                  </label>
                  <input
                    id={`${panelId}-q`}
                    type="search"
                    className="wa__search"
                    placeholder={t('search')}
                    autoComplete="off"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                  {states.length > 1 ? (
                    <div className="wa__states" role="group" aria-label={t('stateFilter')}>
                      <button type="button" aria-pressed={state === null} onClick={() => setState(null)}>
                        {t('allStates')}
                      </button>
                      {states.map((uf) => (
                        <button
                          key={uf}
                          type="button"
                          aria-pressed={state === uf}
                          onClick={() => setState(state === uf ? null : uf)}
                        >
                          {uf}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
              {shown.length === 0 ? (
                <p className="wa__empty" role="status">
                  {t('noCity')}
                </p>
              ) : null}
              <ul className="wa__options">
                {shown.map((city) =>
                  city.stores.length === 1 ? (
                    <li key={city.key}>
                      <a
                        href={linkFor(city.stores[0].number, city.stores[0].name)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t('city', { city: city.city, state: city.state })}
                        <span className="visually-hidden">{common('opensInNewWindow')}</span>
                      </a>
                    </li>
                  ) : (
                    <li key={city.key}>
                      <button type="button" onClick={() => setChosen(city)}>
                        {t('city', { city: city.city, state: city.state })}
                      </button>
                    </li>
                  ),
                )}
                {central ? (
                  <li>
                    <a href={central} target="_blank" rel="noopener noreferrer">
                      {t('elsewhere')}
                      <span className="visually-hidden">{common('opensInNewWindow')}</span>
                    </a>
                  </li>
                ) : null}
              </ul>
            </>
          )}
        </div>
      ) : null}
      <button
        ref={toggle}
        type="button"
        className="wa__toggle"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? t('close') : t('open')}
        tabIndex={open || scrolled ? undefined : -1}
        aria-hidden={open || scrolled ? undefined : true}
        onClick={() => {
          setOpen((value) => !value);
          // Cada conversa começa com a lista inteira.
          setChosen(null);
          setQuery('');
          setState(null);
        }}
      >
        <BrandIcon name="whatsapp" size={26} />
      </button>
    </div>
  );
}
